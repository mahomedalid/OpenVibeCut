import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { sentences, clock, type Sentence } from './brain.ts';
import type { Word } from './autocut.ts';
import { FFMPEG, run } from './exec.ts';
import { downloader } from './styles.ts';

// Long video to short clips, without downloading the long video.
//   scan:  the page's own metadata and captions (a few KB): words with times, chapters, the "most replayed" curve.
//   pick:  the agent reads the transcript and chooses the moments. The app never chooses.
//   fetch: only the chosen seconds are downloaded, several at once, each into its own 9:16 project.
// Exact word times come later, from the usual `cut`, on the clip alone (about 5 % of the audio).

export interface Heat { start: number; end: number; value: number }
export interface Chapter { start: number; end: number; title: string }
export interface Stream { url: string; height?: number }
export interface Streams { video: Stream; audio?: Stream; headers: Record<string, string>; got: number }
export interface Source { url: string; id: string; title: string; duration: number; chapters: Chapter[]; heat: Heat[]; words: Word[]; captions: 'platform' | 'none' }
export interface Wish { clips?: number; least?: number; most?: number }
export interface Window { start: number; end: number; heat: number; wordsPerSecond: number; first: string }
export interface Chosen { id: string; start: number; end: number; hook: string; why: string }

/** Only https links; the link is always passed after `--` so it is never read as an option. */
export function safeLink(link: string) {
  let url: URL;
  try { url = new URL(link.trim()); } catch { throw new Error('paste the full link, starting with https://'); }
  if (url.protocol !== 'https:') throw new Error('paste the full link, starting with https://');
  return url.href;
}

/** "1:02:03", "12:30", "750" or "750.5" as seconds. */
export function seconds(text: string) {
  const parts = text.trim().split(':').map(Number);
  if (!parts.length || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) throw new Error(`not a time: ${text}`);
  return parts.reduce((total, n) => total * 60 + n, 0);
}

/** Platform captions (json3) as words with times. Each word ends where the next begins, or a little after it at a pause. */
export function parseCaptions(text: string): Word[] {
  const events = (JSON.parse(text).events ?? []) as { tStartMs?: number; dDurationMs?: number; segs?: { utf8?: string; tOffsetMs?: number }[] }[];
  const raw: { text: string; start: number; limit: number }[] = [];
  for (const e of events) {
    if (e.tStartMs === undefined || !e.segs) continue;
    const limit = (e.tStartMs + (e.dDurationMs ?? 0)) / 1000;
    for (const s of e.segs) {
      const word = (s.utf8 ?? '').replace(/\s+/g, ' ').trim();
      if (word) raw.push({ text: word, start: (e.tStartMs + (s.tOffsetMs ?? 0)) / 1000, limit });
    }
  }
  raw.sort((a, b) => a.start - b.start);
  return raw.map((w, i) => ({ text: w.text, start: w.start, end: Math.round(Math.min(raw[i + 1]?.start ?? w.limit, w.start + 0.7, Math.max(w.limit, w.start + 0.1)) * 1000) / 1000 }));
}

/** Mean "most replayed" value across a stretch, weighted by overlap. 0 when the curve is unknown. */
export function heatOver(heat: Heat[], from: number, to: number) {
  let sum = 0;
  for (const h of heat) sum += h.value * Math.max(0, Math.min(h.end, to) - Math.max(h.start, from));
  return to > from ? sum / (to - from) : 0;
}

/**
 * Stretches that start and end on a sentence edge, `least` to `most` seconds long, best measured first, none overlapping.
 * Measures only: replay heat, then how densely it is spoken. The agent still reads and chooses.
 */
export function windows(words: Word[], heat: Heat[], opts: { least?: number; most?: number; count?: number } = {}): Window[] {
  const { least = 25, most = 75, count = 12 } = opts;
  const all = sentences('source', words);
  const found: Window[] = [];
  for (let i = 0; i < all.length; i++) {
    let j = i;
    while (j < all.length - 1 && all[j].end - all[i].start < least) j++;
    const start = all[i].start, end = all[j].end;
    if (end - start < least || end - start > most) continue;
    const spoken = words.filter((w) => w.start >= start && w.end <= end).length;
    found.push({ start, end, heat: heatOver(heat, start, end), wordsPerSecond: spoken / (end - start), first: all[i].text.slice(0, 90) });
  }
  const rank = (w: Window) => (heat.length ? w.heat : 0) + w.wordsPerSecond / 100;
  const chosen: Window[] = [];
  for (const w of found.sort((a, b) => rank(b) - rank(a))) if (chosen.length < count && !chosen.some((c) => w.start < c.end && w.end > c.start)) chosen.push(w);
  return chosen.sort((a, b) => a.start - b.start);
}

interface Format { url?: string; vcodec?: string; acodec?: string; height?: number; abr?: number; tbr?: number; ext?: string; protocol?: string; http_headers?: Record<string, string> }
/** Direct stream addresses from the page data, so clips can be cut without starting the downloader again. */
export function streamsOf(info: { formats?: Format[] }, got = Date.now()): Streams | undefined {
  const all = (info.formats ?? []).filter((f) => f.url && /^https:/.test(f.url) && !/storyboard|mhtml/.test(f.ext ?? ''));
  const video = (f: Format) => f.vcodec && f.vcodec !== 'none';
  const audio = (f: Format) => f.acodec && f.acodec !== 'none';
  const best = (list: Format[], key: (f: Format) => number) => [...list].sort((a, b) => key(b) - key(a))[0];
  const picture = best(all.filter((f) => video(f) && !audio(f) && (f.height ?? 0) <= 1080 && /^https?$/.test(f.protocol ?? '')), (f) => (f.height ?? 0) * 10 + (/mp4/.test(f.ext ?? '') ? 5 : 0) + (f.tbr ?? 0) / 1e4);
  const sound = best(all.filter((f) => audio(f) && !video(f) && /^https?$/.test(f.protocol ?? '')), (f) => (f.abr ?? 0) + (/m4a/.test(f.ext ?? '') ? 1 : 0));
  if (picture && sound) return { video: { url: picture.url!, height: picture.height }, audio: { url: sound.url! }, headers: picture.http_headers ?? {}, got };
  const whole = best(all.filter((f) => video(f) && audio(f) && (f.height ?? 0) <= 1080), (f) => (f.height ?? 0));
  return whole ? { video: { url: whole.url!, height: whole.height }, headers: whole.http_headers ?? {}, got } : undefined;
}

export const cutArgs = (streams: Streams, from: number, length: number, out: string) => {
  const head = ['-v', 'error', '-y', ...(Object.keys(streams.headers).length ? ['-headers', Object.entries(streams.headers).map(([k, v]) => `${k}: ${v}\r\n`).join('')] : [])];
  const inputs = [streams.video, ...(streams.audio ? [streams.audio] : [])].flatMap((x) => ['-ss', from.toFixed(2), '-i', x.url]);
  return [...head, ...inputs, '-t', length.toFixed(2), '-map', '0:v:0', '-map', streams.audio ? '1:a:0' : '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out];
};

/** Facts about whether the video can give what was asked. Measures only: the agent judges quality and tells the person. */
export function fit(words: Word[], heat: Heat[], wish: Wish) {
  const least = wish.least ?? 25, most = wish.most ?? 75;
  const room = windows(words, heat, { least, most, count: 500 });
  const hot = heat.length ? room.filter((w) => w.heat >= 0.5) : [];
  const spoken = words.length ? words.at(-1)!.end - words[0].start : 0;
  return { least, most, wanted: wish.clips, room: room.length, hot: hot.length, hasHeat: heat.length > 0, spoken: Math.round(spoken) };
}

export function fitText(f: ReturnType<typeof fit>) {
  const ask = `${f.wanted ?? 'any number of'} clips of ${f.least}–${f.most} s`;
  const lines = [`## Fit with the request (${ask})`, '', `- Non-overlapping stretches of that length that start and end on sentence edges: **${f.room}**${f.hasHeat ? `, of which ${f.hot} are above half the peak replay` : ''}.`];
  if (f.wanted !== undefined) lines.push(f.room >= f.wanted ? `- Enough room for ${f.wanted}. Whether ${f.wanted} are *good* is for you to judge from the transcript.` : `- **Short by ${f.wanted - f.room}.** Tell the person, and offer: fewer clips, a wider length range, or a longer source.`);
  lines.push('', 'Tell the person the result after reading the transcript: how many good clips you found, how that compares with what they asked for, and any change you suggest. Never pad to reach a number.', '');
  return lines.join('\n');
}

const level = (v: number) => ' ▁▂▃▄▅▆▇█'[Math.min(8, Math.round(v * 8))];

/** The transcript the agent reads: a time on each sentence, and the replay curve beside every minute. */
export function transcript(source: Pick<Source, 'title' | 'duration' | 'heat' | 'chapters' | 'words'>) {
  const lines: string[] = [`# ${source.title}`, '', `${clock(source.duration)} long. Heat ▁ to █ is how often viewers replay that minute${source.heat.length ? '' : ' (not published for this video)'}.`, ''];
  if (source.chapters.length) lines.push('Chapters: ' + source.chapters.map((c) => `${clock(c.start)} ${c.title}`).join(' · '), '');
  let minute = -1;
  const all: Sentence[] = sentences('source', source.words);
  for (const s of all) {
    const m = Math.floor(s.start / 60);
    if (m !== minute) { minute = m; lines.push('', `## ${clock(m * 60)}  ${source.heat.length ? level(heatOver(source.heat, m * 60, m * 60 + 60)) : ''}`.trimEnd(), ''); }
    lines.push(`[${clock(s.start)}] ${s.text}`);
  }
  return lines.join('\n') + '\n';
}

const run3 = (tool: string, args: string[]) => run(tool, ['--ignore-config', '--no-warnings', '--no-playlist', ...args]);
const tool = () => {
  const found = downloader();
  if (!found) throw new Error('the downloader is missing: get it on the Styles page first, or set RV_YTDLP');
  return found;
};

/** Reads what the page publishes about the video. No media is downloaded. */
export async function scan(work: string, link: string, language = 'en', wish: Wish = {}): Promise<Source & { windows: Window[]; fit?: ReturnType<typeof fit> }> {
  const url = safeLink(link);
  const dir = resolve(work);
  await mkdir(dir, { recursive: true });
  const yt = tool();
  // One extraction gets the metadata and the captions. Exact languages only: a pattern also fetches machine translations, which get rate limited.
  const staging = join(dir, '.page');
  await rm(staging, { recursive: true, force: true });
  const langs = language === 'auto' ? 'en,en-orig' : `${language},${language}-orig`;
  await run3(yt, ['--ignore-errors', '--skip-download', '--write-info-json', '--write-subs', '--write-auto-subs', '--sub-langs', langs, '--sub-format', 'json3', '-o', join(staging, 's'), '--', url]).catch(() => undefined);
  const info = JSON.parse(await readFile(join(staging, 's.info.json'), 'utf8').catch(() => { throw new Error('the page could not be read: it may be private, age-restricted or need a sign-in'); }));
  const file = (await readdir(staging)).filter((f) => f.endsWith('.json3')).sort((a, b) => Number(/-orig\./.test(b)) - Number(/-orig\./.test(a)))[0];
  const words = file ? parseCaptions(await readFile(join(staging, file), 'utf8')) : [];
  await rm(staging, { recursive: true, force: true });
  const source: Source = {
    url, id: String(info.id ?? ''), title: String(info.title ?? 'Untitled'), duration: Number(info.duration ?? 0),
    chapters: ((info.chapters ?? []) as { start_time: number; end_time: number; title: string }[]).map((c) => ({ start: c.start_time, end: c.end_time, title: c.title })),
    heat: ((info.heatmap ?? []) as { start_time: number; end_time: number; value: number }[]).map((h) => ({ start: h.start_time, end: h.end_time, value: h.value })),
    words, captions: words.length ? 'platform' : 'none',
  };
  const found = words.length ? windows(words, source.heat, { least: wish.least, most: wish.most }) : [];
  await writeFile(join(dir, 'source.json'), JSON.stringify(source));
  const direct = streamsOf(info);
  if (direct) await writeFile(join(dir, 'streams.json'), JSON.stringify(direct)); else await rm(join(dir, 'streams.json'), { force: true });
  if (words.length) await writeFile(join(dir, 'transcript.md'), transcript(source));
  await writeFile(join(dir, 'candidates.md'), candidatesText(found, source, words.length ? fit(words, source.heat, wish) : undefined));
  await writeFile(join(dir, 'wish.json'), JSON.stringify(wish));
  return { ...source, windows: found, fit: words.length ? fit(words, source.heat, wish) : undefined };
}

export function candidatesText(found: Window[], source: Pick<Source, 'heat' | 'captions'>, measured?: ReturnType<typeof fit>) {
  if (source.captions === 'none') return 'This video publishes no captions. Run `clip <dir> listen` to hear the audio (audio only, small), then read transcript.md.\n';
  return [
    '# Measured stretches (not choices)', '', `Each starts and ends on a sentence edge. Ranked by ${source.heat.length ? 'replay heat, then' : ''} how densely it is spoken. Read transcript.md and choose yourself; these only show where to look first.`, '',
    '| From | To | Length | Heat | Words/s | Starts with |', '| --- | --- | --- | --- | --- | --- |',
    ...found.map((w) => `| ${clock(w.start)} | ${clock(w.end)} | ${Math.round(w.end - w.start)} s | ${source.heat.length ? w.heat.toFixed(2) : '–'} | ${w.wordsPerSecond.toFixed(1)} | ${w.first.replace(/\|/g, '/')} |`), '',
    ...(measured ? [fitText(measured)] : []),
  ].join('\n');
}

/** For videos without captions: audio only, small, then the usual recogniser. Slower, so only when needed. */
export async function listen(work: string) {
  const dir = resolve(work);
  const source = JSON.parse(await readFile(join(dir, 'source.json'), 'utf8')) as Source;
  const { recognise } = await import('./autocut.ts');
  const audio = join(dir, 'audio.m4a');
  await run3(tool(), ['-f', 'worstaudio/worst', '--ffmpeg-location', FFMPEG, '-o', audio, '--', source.url]);
  source.words = await recognise(audio);
  source.captions = source.words.length ? 'platform' : 'none';
  await rm(audio, { force: true });
  await writeFile(join(dir, 'source.json'), JSON.stringify(source));
  await writeFile(join(dir, 'transcript.md'), transcript(source));
  const wish = JSON.parse(await readFile(join(dir, 'wish.json'), 'utf8').catch(() => '{}')) as Wish;
  await writeFile(join(dir, 'candidates.md'), candidatesText(windows(source.words, source.heat, { least: wish.least, most: wish.most }), source, source.words.length ? fit(source.words, source.heat, wish) : undefined));
  return source.words.length;
}

/** One pick a line: `01 12:30-13:20 | the opening words | why it works`. */
export function readPicks(text: string): Chosen[] {
  return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((line, n) => {
    const [head, hook = '', why = ''] = line.split('|').map((p) => p.trim());
    const m = /^(?:(\S+)\s+)?([\d:.]+)\s*[-–]\s*([\d:.]+)$/.exec(head);
    if (!m) throw new Error(`pick ${n + 1}: write it as  01 12:30-13:20 | hook | why`);
    const start = seconds(m[2]), end = seconds(m[3]);
    if (end - start < 5 || end - start > 180) throw new Error(`pick ${n + 1}: ${Math.round(end - start)} s is not a short (5 to 180 s)`);
    return { id: (m[1] ?? String(n + 1)).replace(/[^\w-]/g, '').padStart(2, '0'), start, end, hook, why };
  });
}

const PAD = 1;
export const rangeArgs = (url: string, pick: Chosen, out: string, duration: number) => [
  '--download-sections', `*${Math.max(0, pick.start - PAD).toFixed(2)}-${Math.min(duration || Infinity, pick.end + PAD).toFixed(2)}`, '--force-keyframes-at-cuts',
  '--concurrent-fragments', '4', '-f', 'bv*[height<=1080]+ba/b[height<=1080]/b', '--merge-output-format', 'mp4', '--ffmpeg-location', FFMPEG, '-o', out, '--', url,
];

/** Downloads only the picked seconds, a few at a time, and makes a 9:16 project for each. */
export async function fetchPicks(work: string, picks: Chosen[], say: (line: string) => void = () => {}, at = 3, where: { into?: string; prefix?: string } = {}) {
  const dir = resolve(work);
  const source = JSON.parse(await readFile(join(dir, 'source.json'), 'utf8')) as Source;
  const { createProject } = await import('./starter.ts');
  const streams = JSON.parse(await readFile(join(dir, 'streams.json'), 'utf8').catch(() => 'null')) as Streams | null;
  await writeFile(join(dir, 'picks.json'), JSON.stringify(picks, null, 2));
  const made: string[] = [];
  const queue = [...picks];
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const project = join(where.into ? resolve(where.into) : dir, `${where.prefix ?? 'clip'}-${p.id}`.replace(/[^\w-]/g, ''));
      const temporary = join(dir, `.fetch-${p.id}.mp4`);
      const from = Math.max(0, p.start - PAD), to = Math.min(source.duration || Infinity, p.end + PAD);
      // Direct range reads first (no downloader start-up, about 20 to 40 s each on some computers). Expired or refused: the downloader.
      const direct = streams && Date.now() - streams.got < 4 * 3600e3
        ? await run(FFMPEG, cutArgs(streams, from, to - from, temporary)).then(() => true, () => false) : false;
      if (!direct) await run3(tool(), rangeArgs(source.url, p, temporary, source.duration));
      if (!existsSync(project)) await createProject(project, '9:16');
      await mkdir(join(project, 'assets'), { recursive: true });
      await copyFile(temporary, join(project, 'assets', 'clip.mp4'));
      await rm(temporary, { force: true });
      await mkdir(join(project, 'production'), { recursive: true });
      await writeFile(join(project, 'production', 'clip.md'), `# Clip ${p.id}\n\nFrom ${source.title} (${source.url}), ${clock(p.start)}–${clock(p.end)} (the file holds ${PAD} s extra each side).\n\nHook: ${p.hook}\n\nWhy: ${p.why}\n`);
      made.push(project);
      say(`clip ${p.id} ready: ${project}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(at, picks.length) }, worker));
  return made.sort();
}
