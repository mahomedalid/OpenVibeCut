import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { alignToScript, applyWords, audioFilter, clean, DEFAULTS, engines, plan, type CaptionSettings, spokenCode } from './captions.ts';
import { FFMPEG, FFPROBE, HYPERFRAMES, run } from './exec.ts';
import { build, ratioNear } from './templates.ts';
import { dropRetakes } from './retakes.ts';

// A raw talking take becomes an edit: pauses and fillers cut out, punch-ins on the jumps. Captions are made afterwards in the editor.
// Everything runs on this computer.
const RATE = 16000, FRAME = 30;

export interface Word { text: string; start: number; end: number }
export interface Run { start: number; end: number }
export interface Segment extends Run { words: Word[]; src?: string }

async function probe(file: string) {
  const info = JSON.parse(String(await run(FFPROBE, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file])));
  const video = info.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  if (!video) throw new Error('that file has no picture');
  if (!info.streams.some((s: { codec_type: string }) => s.codec_type === 'audio')) throw new Error('that video has no sound, so there is nothing to cut to or caption');
  // Phones often store a portrait video sideways with a note to turn it.
  const turned = Math.abs(Number(video.side_data_list?.find((d: { rotation?: number }) => d.rotation !== undefined)?.rotation ?? video.tags?.rotate ?? 0)) % 180 === 90;
  return { width: Number(turned ? video.height : video.width), height: Number(turned ? video.width : video.height), duration: Number(info.format.duration) };
}

/** Stretches where someone is audibly speaking, from loudness alone. */
export function speechRuns(samples: Int16Array, rate = RATE, opts: { gap?: number; level?: number } = {}): Run[] {
  const hop = Math.round(rate / 50);
  const level: number[] = [];
  for (let i = 0; i + hop <= samples.length; i += hop) {
    let sum = 0;
    for (let j = i; j < i + hop; j++) sum += samples[j] * samples[j];
    level.push(Math.sqrt(sum / hop));
  }
  const sorted = [...level].sort((a, b) => a - b);
  const quiet = sorted[Math.floor(sorted.length * 0.1)] ?? 0, loud = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  const threshold = quiet + (loud - quiet) * (opts.level ?? 0.1);
  const runs: Run[] = [];
  level.forEach((v, i) => {
    if (v <= threshold) return;
    const start = i / 50, end = (i + 1) / 50, last = runs.at(-1);
    if (last && start - last.end < (opts.gap ?? 0.3)) last.end = end; else runs.push({ start, end });
  });
  return runs.filter((r) => r.end - r.start >= 0.12);
}

export const FILLER = /^(um+|uh+|erm+|er|hmm+|mm+|ah+)[,.!?…]*$/i;
const ENDS = /[.!?…]$/;

/** What to keep: speech with its words, without fillers, padded a little, and never so long that nothing changes. */
export function segments(words: Word[], runs: Run[], duration: number, opts: { fillers?: boolean; before?: number; after?: number; longest?: number } = {}): Segment[] {
  const found: Segment[] = runs.map((r) => ({ ...r, words: [] }));
  for (const word of words) {
    // A recogniser may stretch a word across the pause after it, so words are placed by where they start.
    const home = found.find((s) => word.start < s.end - 0.02 && word.start >= s.start - 0.25) ?? found.find((s) => s.start >= word.start && s.start < word.end)
      // A short first word ("I", "The") is often stamped inside the pause before it is heard.
      ?? found.find((s) => s.start >= word.start && s.start - word.start < 0.6);
    if (home) { const start = Math.max(word.start, home.start); home.words.push({ ...word, start, end: Math.max(start, Math.min(word.end, home.end)) }); }
  }
  const kept: Segment[] = [];
  for (const s of found) {
    const real = opts.fillers === false ? s.words : s.words.filter((w) => !FILLER.test(w.text));
    if (!real.length) continue;
    const first = s.words[0] !== real[0] ? real[0].start : s.start;
    const last = s.words.at(-1) !== real.at(-1) ? real.at(-1)!.end : s.end;
    kept.push({ start: first, end: last, words: real });
  }
  // Break long speech at the end of a sentence, or failing that between words.
  const short: Segment[] = [];
  for (let s of kept) {
    while (s.end - s.start > (opts.longest ?? 3.6) && s.words.length > 3) {
      const middle = (s.start + s.end) / 2;
      const places = s.words.map((w, i) => ({ i, gap: Math.abs(w.start - middle), clean: ENDS.test(s.words[i - 1]?.text ?? '') ? 2 : /[,;:]$/.test(s.words[i - 1]?.text ?? '') ? 1 : 0 })).filter((p) => p.i > 1 && p.i < s.words.length - 1);
      if (!places.length) break;
      const at = places.sort((a, b) => b.clean - a.clean || a.gap - b.gap)[0].i, time = s.words[at].start;
      short.push({ start: s.start, end: time, words: s.words.slice(0, at) });
      s = { start: time, end: s.end, words: s.words.slice(at) };
    }
    short.push(s);
  }
  let used = 0;
  return short.map((s, i) => {
    // Whole frames, and never the same frame of the take twice.
    const start = Math.max(used, s.start - (opts.before ?? 0.08), short[i - 1]?.end ?? 0), end = Math.min(duration, s.end + (opts.after ?? 0.14), short[i + 1]?.start ?? duration);
    const from = Math.max(Math.floor(start * FRAME) / FRAME, used);
    used = Math.max(Math.round(end * FRAME), Math.round(from * FRAME) + 6) / FRAME;
    return { ...s, start: from, end: used };
  });
}

/** Caption phrases: a few words at a time, breaking where the sentence does. */
export function phrases(words: Word[], opts: { words?: number; chars?: number; punctuation?: 'trim' | 'none' | 'keep'; hold?: number } = {}) {
  const most = opts.words ?? 3, wide = opts.chars ?? 18, mode = opts.punctuation ?? 'trim', hold = opts.hold ?? 0.3;
  const out: { text: string; start: number; end: number }[] = [];
  let group: Word[] = [];
  const show = (t: string) => (mode === 'keep' ? t : mode === 'none' ? t.replace(/[.,;:!?…"“”()]+/g, '') : t.replace(/[,.;:]+$/, ''));
  const close = () => { if (group.length) out.push({ text: show(group.map((w) => w.text).join(' ')), start: group[0].start, end: group.at(-1)!.end }); group = []; };
  for (const w of words) {
    if (group.length && (group.map((g) => g.text).join(' ').length + w.text.length > wide || group.length >= most)) close();
    group.push(w);
    if (/[,.;:!?…]$/.test(w.text)) close();
  }
  close();
  return out.filter((p) => p.text.trim()).map((p, i, all) => ({ ...p, end: all[i + 1]?.start ?? p.end + hold }));
}

const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** The edit as ordinary compositions: one shot per kept stretch, its slice of the take, and its captions. */
export function assemble(parts: Segment[], src: string, size: { width: number; height: number }, hook: string, settings: CaptionSettings = DEFAULTS, captions = true) {
  const { style, timing: when, cuts } = settings, place = { top: [0.22, 0.22], middle: [0.45, 0.45], low: [0.74, 0.62] }[style.place];
  const ratio = ratioNear(size.width, size.height);
  let at = 0;
  const placed = parts.map((s) => { const length = +(s.end - s.start).toFixed(4), from = at; at = +(at + length).toFixed(4); return { ...s, from, length }; });
  const total = at;
  const files = build(ratio, [{ id: 'take', length: total, size: 'card', angle: 'flat', move: 'static', cut: '', film: '' }]);
  const [w, h] = /data-width="(\d+)" data-height="(\d+)"/.exec(files['index.html'])!.slice(1).map(Number);
  const unit = Math.min(w, h) / 1080, px = (v: number) => Math.round(v * unit), tall = h > w;
  const markup = placed.map((s, i) => {
    const id = `cut-s${String(i + 1).padStart(2, '0')}`;
    const words = !captions ? '' : phrases(s.words, { words: style.words, chars: style.chars, punctuation: style.punctuation, hold: when.hold }).map((p, n) => `        <div id="${id}-c${n + 1}" data-at="${Math.max(0, p.start - (when.lead - 0.02)).toFixed(2)}" data-to="${p.end.toFixed(2)}" style="left:${px(70)}px;top:${Math.round(h * place[tall ? 1 : 0])}px;width:${w - px(140)}px;z-index:5;font-size:${px(style.size)}px;line-height:1.1;font-weight:700;letter-spacing:-0.02em;text-align:center;color:#ffffff;text-shadow:0 ${px(4)}px ${px(18)}px #000000bf">${escape(style.letters === 'upper' ? p.text.toUpperCase() : style.letters === 'lower' ? p.text.toLowerCase() : p.text)}</div>\n`).join('');
    const title = i === 0 && hook ? `        <div id="${id}-title" style="left:${px(90)}px;top:${Math.round(h * 0.13)}px;width:${w - px(180)}px;z-index:5;font-size:${px(64)}px;line-height:1.2;font-weight:800;text-align:center;color:#111111;background:#ffffff;border-radius:${px(22)}px;padding:${px(18)}px ${px(26)}px">${escape(hook)}</div>\n` : '';
    const timing = `data-start="${s.from}" data-duration="${s.length}"`;
    return `      <div id="${id}" class="clip" ${timing} data-track-index="1" data-move="static">
        <div id="${id}-slot" data-slot="Your take part ${i + 1}. ${escape(s.words.map((x) => x.text).join(' ')).replaceAll('"', '&quot;')}" style="left:0px;top:0px;width:${w}px;height:${h}px"></div>
${title}${words}      </div>
      <video id="${id}-footage" class="clip" data-added="" data-follows="${id}" data-fills="${id}-slot" ${timing} data-track-index="2" data-hf-media-start-basis="global" src="${s.src ?? src}" style="position:absolute;left:0px;top:0px;width:${w}px;height:${h}px;object-fit:cover;transform-origin:50% 35%${(cuts.punch === 'every' ? i > 0 : cuts.punch === 'alternate' && i % 2 === 1) ? `;scale:${cuts.punchScale}` : ''}" playsinline data-has-audio="true" data-media-start="${s.start.toFixed(4)}"></video>\n`;
  }).join('');
  files['compositions/cut.html'] = files['compositions/cut.html'].replace(/(<div id="cut-q">\n)[\s\S]*(    <\/div>\n  <\/div>\n  <script>)/, (_, open, close) => open + markup + close);
  const report = `# Edit from your take\n\n${placed.length} cuts, ${total.toFixed(1)} s. Pauses and fillers are removed. ${captions ? 'Captions are the words recognised in the recording, so check names and numbers.' : 'Captions are kept apart: see the Captions tab in the editor.'}\n\n| # | In the edit | From the take | Said |\n| --- | --- | --- | --- |\n${placed.map((s, i) => `| ${i + 1} | ${s.from.toFixed(2)} s | ${s.start.toFixed(2)}–${s.end.toFixed(2)} s | ${s.words.map((x) => x.text).join(' ').replace(/\|/g, '/')} |`).join('\n')}\n`;
  return { files, report, ratio, total, cuts: placed.length };
}

/** Words with times, from the chosen recogniser, on sound prepared the way the person chose. Never starts a download that was not allowed. */
export async function recognise(file: string, settings: CaptionSettings = DEFAULTS): Promise<Word[]> {
  // The recogniser runs from its own folder, so a relative path would not be found.
  file = resolve(file);
  const chosen = plan(settings, await engines());
  const work = join(tmpdir(), `rv-words-${Date.now()}`);
  await mkdir(work, { recursive: true });
  try {
    const filter = audioFilter(settings.audio);
    let input = file;
    if (filter) {
      input = join(work, 'prepared.wav');
      await run(FFMPEG, ['-v', 'error', '-y', '-i', file, '-vn', '-af', filter, '-ac', '1', '-ar', String(RATE), input]);
    }
    const args = ['transcribe', input, '--dir', work, '--no-runtime-install', '--json', '--engine', chosen.engine];
    if (chosen.model) args.push('--model', chosen.model);
    if (settings.language !== 'auto') args.push('--language', spokenCode(settings.language));
    await run(process.execPath, [HYPERFRAMES, ...args], work);
    return JSON.parse(await readFile(join(work, 'transcript.json'), 'utf8'));
  } catch (error) {
    throw new Error(`speech could not be recognised on this computer. ${(error as Error).message.slice(0, 240)}`);
  } finally { await rm(work, { recursive: true, force: true }); }
}

const CLIP = /^assets\/[\w.\- ]+\.(mp4|mov|webm|m4v)$/i;

/** Edits one take, or several in the order given, into the project. A clip with no speech is handed back as supporting footage. */
export async function autocut(root: string, src: string | string[], hook: string, listen = recognise, given: unknown = DEFAULTS, longest?: number) {
  const clips = [src].flat();
  if (!clips.length || clips.length > 30 || !clips.every((c) => CLIP.test(c))) throw new Error('add your video first');
  const settings = clean(given);
  const filter = audioFilter(settings.audio);
  const cutting = { fillers: settings.cuts.fillers, before: settings.cuts.before, after: settings.cuts.after, longest: Infinity };
  // The takes are laid end to end on one clock, so a line begun in one clip and redone in the next is still a retake.
  const found: Segment[] = [], silent: string[] = [], notes: string[] = [];
  const takes: { src: string; offset: number; duration: number }[] = [];
  let size: { width: number; height: number } | undefined, total = 0;
  for (const clip of clips) {
    const file = join(root, clip);
    let info;
    try { info = await probe(file); }
    catch (error) { if (clips.length === 1) throw error; silent.push(clip); continue; }
    if (total + info.duration > 1800 || info.duration > 600) throw new Error('use takes of 10 minutes or less each, 30 minutes in all');
    const pcm = await run(FFMPEG, ['-v', 'error', '-i', file, '-vn', ...(filter ? ['-af', filter] : []), '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-']);
    const runs = speechRuns(new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength >> 1), RATE, { gap: settings.cuts.gap, level: { low: 0.18, normal: 0.1, high: 0.05 }[settings.cuts.sensitivity] });
    // The script comes first, so it settles the words; listed names then fix what is left.
    const scripted = alignToScript(await listen(file, settings), clips.length === 1 ? settings.script : '');
    const spelled = applyWords(scripted.words, settings.words);
    notes.push(...scripted.notes, ...spelled.notes);
    const spoken = segments(spelled.words, runs, info.duration, cutting);
    if (!spoken.length) { silent.push(clip); continue; }
    size ??= info;
    const offset = total;
    takes.push({ src: clip, offset, duration: info.duration });
    found.push(...spoken.map((s) => ({ start: s.start + offset, end: s.end + offset, words: s.words.map((w) => ({ ...w, start: w.start + offset, end: w.end + offset })) })));
    total += info.duration;
  }
  const { kept, dropped } = dropRetakes(found);
  const parts = kept.flatMap((s) => {
    const take = [...takes].reverse().find((t) => s.start >= t.offset - 0.01)!;
    const local = (t: number) => +Math.max(0, t - take.offset).toFixed(4);
    const words = s.words.map((w) => ({ ...w, start: local(w.start), end: local(w.end) }));
    return segments(words, [{ start: local(s.start), end: local(s.end) }], take.duration, { fillers: settings.cuts.fillers, before: 0, after: 0, longest }).map((p) => ({ ...p, src: take.src }));
  });
  if (!parts.length || !size) throw new Error(clips.length > 1 ? 'no speech was found in those videos' : 'no speech was found in that video');
  // Captions are made later, in the editor, where their look and words can be chosen. The speech is still heard here, to find the cuts.
  const edit = assemble(parts, takes[0].src, size, hook.trim().slice(0, 90), settings, false);
  for (const [name, content] of Object.entries(edit.files)) await writeFile(join(root, name), content);
  await mkdir(join(root, 'production'), { recursive: true });
  const joined = takes.length > 1 ? `\n## Clips joined, in order\n\n${takes.map((t) => `- ${t.src} starts at ${t.offset.toFixed(1)} s of the combined takes`).join('\n')}\n` : '';
  const retaken = dropped.length ? `\n## Retakes removed\n\n${dropped.map((d) => `- at ${d.at.toFixed(1)} s of the take: “${d.text}”`).join('\n')}\n` : '';
  const used = [...new Set([...notes, filter ? `Audio prepared for recognition: ${filter}` : ''])].filter(Boolean);
  await writeFile(join(root, 'production/transcript.md'), edit.report + joined + retaken + (used.length ? `\n## What was changed in the words\n\n${used.map((n) => `- ${n}`).join('\n')}\n` : ''));
  await writeFile(join(root, 'production/captions.json'), JSON.stringify(settings, null, 2));
  let from = 0;
  const shots = parts.map((s, i) => { const length = +(s.end - s.start).toFixed(4), shot = { id: `cut-s${String(i + 1).padStart(2, '0')}`, from, length, words: s.words }; from = +(from + length).toFixed(4); return shot; });
  return { cuts: edit.cuts, seconds: edit.total, from: total, retakes: dropped.length, silent, shots };
}
