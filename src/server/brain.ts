import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { recogniseOnce, type Word } from './autocut.ts';
import { applyWords, clean } from './captions.ts';
import { FFMPEG, FFPROBE, run } from './exec.ts';
import { proxyFor } from './proxy.ts';

// The content brain: what was said and shown in each take, with times, so the agent can understand a video before editing it.
// It measures and finds. Every editing decision stays with the agent (docs/content-brain.md).

export const DIR = 'production/brain';
const VIDEO = /\.(mp4|mov|m4v|webm|mkv)$/i;

export interface Sentence { take: string; start: number; end: number; text: string }
export interface Frame { t: number; cells: number; x: number; y: number; w: number; h: number }
export interface Activity { take: string; fps: number; frames: Frame[] }
/** One piece of a take placed in the edit. */
export interface Placed { id: string; take: string; from: number; to: number; at: number; muted?: boolean }

const fixed = (n: number, d = 2) => +n.toFixed(d);
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ').split(/\s+/).filter(Boolean);

/** Words grouped into sentences: at a full stop, a question or a pause of `pause` seconds. */
export function sentences(take: string, words: Word[], pause = 0.7): Sentence[] {
  const out: Sentence[] = [];
  let cur: Word[] = [];
  const flush = () => { if (cur.length) out.push({ take, start: fixed(cur[0].start), end: fixed(cur.at(-1)!.end), text: cur.map((w) => w.text).join(' ') }); cur = []; };
  words.forEach((w, i) => {
    if (cur.length && w.start - Math.min(cur.at(-1)!.end, cur.at(-1)!.start + 0.9) > pause) flush();
    cur.push(w);
    if (/[.?!]$/.test(w.text) && words[i + 1]) flush();
  });
  flush();
  return out;
}

const STOP = new Set("the a an and so you to of it is that this i i'm can be in on for if just like over there gonna okay yeah um uh".split(' '));
const pairs = (w: string[]) => new Set(w.slice(1).map((x, i) => `${w[i]} ${x}`));
/** How much of the shorter line the longer one repeats, word pair by word pair (0 to 1). */
export function overlap(a: string, b: string) {
  const wa = norm(a), wb = norm(b);
  if (wa.filter((w) => !STOP.has(w)).length < 2 || wb.filter((w) => !STOP.has(w)).length < 2) return 0;
  const pa = pairs(wa), pb = pairs(wb);
  let shared = 0;
  for (const p of pa) if (pb.has(p)) shared++;
  return shared / Math.max(1, Math.min(pa.size, pb.size));
}

/** Lines said more than once close together: likely retakes. The agent decides which take is best. */
export function repeats(all: Sentence[], within = 45, least = 0.6) {
  const out: { a: Sentence; b: Sentence; score: number }[] = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length && all[j].take === all[i].take && all[j].start - all[i].start < within; j++) {
    const score = overlap(all[i].text, all[j].text);
    if (score >= least) out.push({ a: all[i], b: all[j], score: fixed(score) });
  }
  return out;
}

const TO_EDITOR = /\b(cut (this|that|it|here)|cut (this|that) (portion|part)|don'?t show|remove (this|that)|edit (this|that) out|let me (redo|do (it|that) again|start again)|one more time|take two|from the top|sorry,? (let me|i)|wait,? (let me|no)|scratch that)\b/i;
/** Lines that sound like the speaker talking to whoever edits: instructions, not content. */
export const toEditor = (all: Sentence[]) => all.filter((s) => TO_EDITOR.test(s.text));

/** Silences longer than `least` seconds between words. */
export function pauses(take: string, words: Word[], least = 2) {
  const out: { take: string; start: number; end: number }[] = [];
  for (let i = 1; i < words.length; i++) {
    const from = Math.min(words[i - 1].end, words[i - 1].start + 0.9);
    if (words[i].start - from >= least) out.push({ take, start: fixed(from), end: fixed(words[i].start) });
  }
  return out;
}

const W = 288, H = 180, FPS = 5, CELL = 8, GW = W / CELL, GH = Math.ceil(H / CELL);
/** Where the picture changes between two small grey frames, as cells of 8 px: centre and extent in 0..1. */
export function change(a: Uint8Array, b: Uint8Array, t: number): Frame {
  const hit = new Uint16Array(GW * GH);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x; if (Math.abs(a[k] - b[k]) > 24) hit[((y / CELL) | 0) * GW + ((x / CELL) | 0)]++; }
  let n = 0, sx = 0, sy = 0, x0 = GW, y0 = GH, x1 = -1, y1 = -1;
  for (let c = 0; c < hit.length; c++) if (hit[c] >= 3) { const cx = c % GW, cy = (c / GW) | 0; n++; sx += cx; sy += cy; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy); }
  if (!n) return { t, cells: 0, x: 0, y: 0, w: 0, h: 0 };
  return { t, cells: n, x: fixed((sx / n + 0.5) / GW, 3), y: fixed((sy / n + 0.5) / GH, 3), w: fixed((x1 - x0 + 1) / GW, 3), h: fixed((y1 - y0 + 1) / GH, 3) };
}

/** Every frame read, at the footage's own rate. Kept five times a second (the busiest frame of each fifth),
 *  plus the exact time of every whole-picture change: a cut, a new page, a window opening. */
export async function activity(file: string): Promise<{ frames: Frame[]; changes: number[]; measured: number }> {
  const child = spawn(FFMPEG, ['-v', 'error', '-i', file, '-an', '-vf', `scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-']);
  const rate = await frameRate(file);
  const frames: Frame[] = [], changes: number[] = [];
  let buf = Buffer.alloc(0), prev: Uint8Array | null = null, i = 0, bucket: Frame | null = null;
  for await (const chunk of child.stdout) {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= W * H) {
      const f = new Uint8Array(buf.subarray(0, W * H)); buf = buf.subarray(W * H);
      if (prev) {
        const t = i / rate, slot = Math.floor(t * FPS), c = change(prev, f, fixed(slot / FPS));
        if (wholePicture(c) && (!changes.length || t - changes.at(-1)! > 0.3)) changes.push(fixed(t));
        if (bucket && Math.round(bucket.t * FPS) !== slot) { frames.push(bucket); bucket = null; }
        if (!bucket || c.cells > bucket.cells) bucket = c;
      }
      prev = f; i++;
    }
  }
  if (bucket) frames.push(bucket);
  return { frames, changes, measured: i };
}

const wholePicture = (f: Frame) => f.w > 0.6 && f.h > 0.6 && f.cells > 120;

async function frameRate(file: string) {
  const out = String(await run(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', file]));
  const [n, d] = out.trim().split('/').map(Number);
  return n && d ? n / d : 30;
}

/** What the screen does while a line is said: still, action in one place (and where), or the picture changing. */
export function during(frames: Frame[] | undefined, changes: number[] | undefined, from: number, to: number) {
  if (!frames) return '';
  const part = frames.slice(Math.floor(from * FPS), Math.ceil(to * FPS)), moving = part.filter((f) => f.cells);
  const turns = (changes ?? []).filter((t) => t >= from && t <= to).length;
  const local = moving.filter((f) => f.w < 0.45 && f.h < 0.45);
  const parts: string[] = [];
  if (turns) parts.push(`picture changes ${turns}x`);
  if (local.length >= Math.max(2, part.length * 0.15)) {
    const x = local.reduce((a, f) => a + f.x, 0) / local.length, y = local.reduce((a, f) => a + f.y, 0) / local.length;
    parts.push(`action ${REGION(x, y)}`);
  }
  return parts.join(', ') || (moving.length ? 'small changes' : 'still');
}

/** Where the pictures are taken: the middle of every sentence, or every 2 s of a take with no speech (B-roll). */
export const pictureTimes = (all: Sentence[], length: number) =>
  all.length ? all.map((s) => fixed((s.start + s.end) / 2)) : Array.from({ length: Math.min(60, Math.floor(length / 2)) }, (_, i) => i * 2 + 1).filter((t) => t < length);

/** One picture from the middle of every sentence, twenty to a sheet (5 x 4, left to right, then down). */
export const TILE = 20;
export const sheetOf = (n: number) => ({ sheet: Math.floor(n / TILE) + 1, tile: (n % TILE) + 1 });
async function stills(file: string, times: number[], dir: string, take: string) {
  if (!times.length) return;
  const work = join(dir, `.${take}-work`);
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  try {
    for (const [n, t] of times.entries()) {
      await run(FFMPEG, ['-v', 'error', '-y', '-ss', String(fixed(t)), '-i', file, '-frames:v', '1', '-vf', 'scale=384:-2', '-q:v', '5', join(work, `${String(n + 1).padStart(4, '0')}.jpg`)]);
    }
    await run(FFMPEG, ['-v', 'error', '-y', '-i', join(work, '%04d.jpg'), '-vf', 'tile=5x4:padding=4:color=white', '-q:v', '4', join(dir, `${take}-%02d.jpg`)]);
  } finally { await rm(work, { recursive: true, force: true }); }
}

const REGION = (x: number, y: number) => `${y < 0.34 ? 'top' : y > 0.66 ? 'bottom' : 'middle'}${x < 0.34 ? ' left' : x > 0.66 ? ' right' : ''}`;
/** The screen in stretches of `step` seconds: still, local action (and where), or the whole picture changing. */
export function screen(frames: Frame[], step = 10) {
  const out: string[] = [];
  for (let s = 0; s * FPS < frames.length; s += step) {
    const part = frames.slice(s * FPS, (s + step) * FPS), moving = part.filter((f) => f.cells);
    const local = moving.filter((f) => f.w < 0.45 && f.h < 0.45), wide = moving.length - local.length;
    let what = 'still';
    if (wide > part.length * 0.25) what = 'the whole picture changes';
    else if (local.length > part.length * 0.15) {
      const x = local.reduce((a, f) => a + f.x, 0) / local.length, y = local.reduce((a, f) => a + f.y, 0) / local.length;
      what = `action ${REGION(x, y)} (${x.toFixed(2)}, ${y.toFixed(2)})`;
    } else if (moving.length) what = 'small changes';
    out.push(`${clock(s)} ${what}`);
  }
  return out;
}

/** The pieces of each take in the edit, read from the cut's video clips. */
export function placed(cut: string): Placed[] {
  const out: Placed[] = [];
  for (const m of cut.matchAll(/<video\b[^>]*>/g)) {
    const a = (n: string) => new RegExp(`\\s${n}="([^"]*)"`).exec(m[0])?.[1];
    const src = a('src'), start = Number(a('data-start')), dur = Number(a('data-duration')), from = Number(a('data-media-start') ?? 0);
    const id = (a('id') ?? '').replace(/-footage$/, ''), muted = /\smuted[\s>=]/.test(m[0]);
    // A silent hold repeats the frame after a line; B-roll is muted too, but it is seen.
    if (!src || !Number.isFinite(start) || !Number.isFinite(dur) || (muted && /-hold$/.test(id))) continue;
    out.push({ id, take: basename(src), from: fixed(from, 3), to: fixed(from + dur, 3), at: fixed(start, 3), ...(muted ? { muted: true } : {}) });
  }
  return out.sort((x, y) => x.at - y.at);
}
/** Where a moment of a take is in the edit, if it is used. */
/** Where a moment of a take plays in the edit: heard (the default), or only seen, as B-roll is. */
export const inEdit = (map: Placed[], take: string, t: number, seen = false) => { const p = map.find((p) => p.take === take && (seen || !p.muted) && t >= p.from - 0.05 && t < p.to); return p ? fixed(p.at + (t - p.from)) : undefined; };

/** Where a phrase was said: every take, best match first. */
export function find(words: Record<string, Word[]>, phrase: string) {
  const want = norm(phrase);
  if (!want.length) return [];
  const hits: { take: string; start: number; end: number; score: number; text: string }[] = [];
  for (const [take, list] of Object.entries(words)) {
    const said = list.map((w) => norm(w.text).join(' '));
    for (let i = 0; i < said.length; i++) {
      let got = 0;
      for (let k = 0; k < want.length && i + k < said.length; k++) if (said[i + k] === want[k]) got++;
      const score = got / want.length;
      if (score >= 0.6 && said[i] === want[0]) {
        const end = list[Math.min(list.length - 1, i + want.length - 1)];
        hits.push({ take, start: list[i].start, end: end.end, score: fixed(score), text: list.slice(Math.max(0, i - 4), i + want.length + 6).map((w) => w.text).join(' ') });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score || a.start - b.start).slice(0, 8);
}

// --- On disk ---------------------------------------------------------------

const fresh = async (made: string, from: string) => existsSync(made) && (await stat(made)).mtimeMs >= (await stat(from)).mtimeMs;

async function takes(root: string) {
  return (await readdir(join(root, 'assets')).catch(() => [] as string[])).filter((f) => VIDEO.test(f)).sort();
}

async function load(root: string) {
  // The names the person listed (Settings) fix misheard words when the words are read.
  const names = clean(await readFile(join(dirname(root), '.captions.json'), 'utf8').then(JSON.parse, () => undefined)).words;
  const words: Record<string, Word[]> = {}, shown: Record<string, Frame[]> = {}, turns: Record<string, number[]> = {};
  for (const take of await takes(root)) {
    const w = join(root, DIR, 'words', `${take}.json`), a = join(root, DIR, 'activity', `${take}.json`);
    if (existsSync(w)) words[take] = applyWords(JSON.parse(await readFile(w, 'utf8')).words, names).words;
    if (existsSync(a)) { const seen = JSON.parse(await readFile(a, 'utf8')); shown[take] = seen.frames; turns[take] = seen.changes ?? []; }
  }
  const cut = join(root, 'compositions/cut.html');
  return { words, shown, turns, map: existsSync(cut) ? placed(await readFile(cut, 'utf8')) : [] };
}

/** Hears and watches every take once; later runs reuse what is still current. */
export async function build(directory: string, log: (line: string) => void = () => {}) {
  const root = resolve(directory);
  const settings = clean(await readFile(join(dirname(root), '.captions.json'), 'utf8').then(JSON.parse, () => undefined));
  await mkdir(join(root, DIR, 'words'), { recursive: true });
  await mkdir(join(root, DIR, 'activity'), { recursive: true });
  await mkdir(join(root, DIR, 'stills'), { recursive: true });
  const list = await takes(root);
  if (!list.length) throw new Error('there are no videos in assets/');
  for (const take of list) {
    const source = join(root, 'assets', take);
    // The light copy hears and looks the same, faster.
    const file = (await proxyFor(root, `assets/${take}`)) ?? source;
    const w = join(root, DIR, 'words', `${take}.json`), a = join(root, DIR, 'activity', `${take}.json`);
    // Shared with cut and captions: heard once, kept with the take.
    if (!(await fresh(w, source))) log(`hearing ${take}`);
    await recogniseOnce(source, settings);
    if (!(await fresh(a, source)) || !JSON.parse(await readFile(a, 'utf8')).measured) {
      log(`watching every frame of ${take}`);
      const seen = await activity(file);
      await writeFile(a, JSON.stringify({ take, fps: FPS, measured: seen.measured, changes: seen.changes, frames: seen.frames }));
    }
    const sheet = join(root, DIR, 'stills', `${take}-01.jpg`);
    if (!(await fresh(sheet, w))) {
      log(`a picture for every sentence of ${take}`);
      await mkdir(join(root, DIR, 'stills'), { recursive: true });
      await stills(file, pictureTimes(sentences(take, JSON.parse(await readFile(w, 'utf8')).words), JSON.parse(await readFile(a, 'utf8')).frames.length / FPS), join(root, DIR, 'stills'), take);
    }
  }
  return summary(root);
}

/** What the agent reads before planning: facts with times, nothing decided. */
export async function summary(directory: string, opts: { take?: string } = {}) {
  const root = resolve(directory);
  const { words, shown, turns, map } = await load(root);
  const names = Object.keys(words).filter((t) => !opts.take || t === opts.take);
  if (!names.length) return `Nothing heard yet. Run: openvibecut brain ${directory} build`;
  const lines: string[] = [];
  // A sentence is in the edit if any of its words plays there; part of it may have been cut.
  const where = (take: string, s: Sentence) => {
    const inside = words[take].filter((w) => w.start >= s.start - 0.01 && w.start <= s.end), used = inside.map((w) => inEdit(map, take, w.start)).filter((e) => e !== undefined);
    if (!used.length) { const seen = inside.map((w) => inEdit(map, take, w.start, true)).find((e) => e !== undefined); return seen === undefined ? 'not in the edit' : `seen muted at edit ${clock(seen)}`; }
    return `edit ${clock(used[0]!)}${used.length < inside.length ? ' (part)' : ''}`;
  };
  // Takes not used in the edit get one line, so the agent reads each thing once; --take shows one in full.
  const used = new Set(map.map((p) => p.take));
  for (const take of names) {
    const all = sentences(take, words[take]), length = all.length ? words[take].at(-1)?.end ?? 0 : (shown[take]?.length ?? 0) / FPS;
    if (!opts.take && used.size && !used.has(take)) {
      lines.push(`## ${take}: ${clock(length)}, ${all.length} sentences, not used in the edit. In full: brain . summary --take "${take}"`, '');
      continue;
    }
    if (!all.length) {
      // No speech: B-roll, a screen without voice, music. What it shows is all there is, so it is all pictures.
      const long = (shown[take]?.length ?? 0) / FPS, times = pictureTimes([], long);
      lines.push(`## ${take}: ${clock(long)}, no speech (B-roll or silent footage)`, '');
      if (shown[take]) {
        lines.push(`Pictures: one every 2 s, ${TILE} to a sheet: ${[...new Set(times.map((_, n) => sheetOf(n).sheet))].map((n) => `${DIR}/stills/${take}-${String(n).padStart(2, '0')}.jpg`).join(', ')}. Open them: what it shows decides which line it can cover.`);
        lines.push('### Seen (take time | in the edit | on screen | picture)');
        for (const [n, t] of times.entries()) { const { sheet, tile } = sheetOf(n); lines.push(`${clock(t - 1)} | ${inEdit(map, take, t, true) === undefined ? 'not in the edit' : `edit ${clock(inEdit(map, take, t, true)!)}`} | ${during(shown[take], turns[take], t - 1, t + 1)} | ${take}-${String(sheet).padStart(2, '0')}.jpg #${tile}`); }
        if (turns[take]?.length) lines.push(`Whole-picture changes (cuts inside the clip): ${turns[take].map(clock).join(', ')}`);
      }
      lines.push('');
      continue;
    }
    lines.push(`## ${take}: ${clock(length)}, ${words[take].length} words, ${all.length} sentences`, '');
    const pic = (s: Sentence) => { const { sheet, tile } = sheetOf(all.indexOf(s)); return `${DIR}/stills/${take}-${String(sheet).padStart(2, '0')}.jpg #${tile}`; };
    const seen = (s: Sentence) => during(shown[take], turns[take], s.start, s.end);
    lines.push(`Pictures: one from the middle of each sentence, ${TILE} to a sheet in ${DIR}/stills/ (5 across, 4 down). Open them: judge every line by what is heard and what is seen.`, '');
    lines.push('### Said and seen (take time | in the edit | screen while said | picture | words)');
    for (const s of all) lines.push(`${clock(s.start)} | ${where(take, s)} | ${seen(s) || '-'} | ${shown[take] ? pic(s).replace(`${DIR}/stills/`, '') : '-'} | ${s.text.length > 100 ? `${s.text.slice(0, 97)}…` : s.text}`);
    const again = repeats(all);
    if (again.length) lines.push('', '### Said more than once: compare the words and the pictures, keep the better take', ...again.map((r) => `${clock(r.a.start)} "${r.a.text.slice(0, 56)}" [${seen(r.a)}; ${pic(r.a)}] ~ ${clock(r.b.start)} "${r.b.text.slice(0, 56)}" [${seen(r.b)}; ${pic(r.b)}] (${Math.round(r.score * 100)}%)`));
    const notes = toEditor(all);
    if (notes.length) lines.push('', '### Sounds like a note to the editor', ...notes.map((s) => `${clock(s.start)}-${clock(s.end)} "${s.text.slice(0, 100)}"`));
    const quiet = pauses(take, words[take]);
    if (quiet.length) lines.push('', `### Pauses of 2 s or more: ${quiet.length}`, quiet.slice(0, 30).map((p) => `${clock(p.start)} ${(p.end - p.start).toFixed(1)}s`).join(', '));
    if (shown[take]) lines.push('', '### On screen, every 10 s', screen(shown[take]).join(' · '));
    if (turns[take]?.length) lines.push(`Whole-picture changes (every frame measured): ${turns[take].length}, at ${turns[take].slice(0, 40).map(clock).join(', ')}${turns[take].length > 40 ? '…' : ''}`);
    lines.push('');
  }
  if (map.length) {
    const over = map.filter((p) => p.muted), end = Math.max(...map.map((p) => p.at + p.to - p.from));
    lines.push(`## The edit: ${map.length - over.length} pieces heard${over.length ? `, ${over.length} seen over them (B-roll: ${over.map((p) => `${p.take} at edit ${clock(p.at)}`).join(', ')})` : ''}, ${clock(end)}`);
  }
  return lines.join('\n');
}

/** What is said and shown at a moment of the edit. */
export async function at(directory: string, t: number) {
  const { words, shown, map } = await load(resolve(directory));
  const playing = map.filter((p) => t >= p.at && t < p.at + (p.to - p.from));
  if (!playing.length) return `Nothing from a take plays at ${clock(t)}.`;
  const screen = (p: Placed) => { const f = shown[p.take]?.[Math.floor((p.from + t - p.at) * FPS)]; return f ? (f.cells ? (f.w < 0.45 && f.h < 0.45 ? `action ${REGION(f.x, f.y)} (${f.x}, ${f.y})` : 'the whole picture changes') : 'still') : ''; };
  const out: string[] = [];
  const heard = playing.find((p) => !p.muted), over = playing.filter((p) => p.muted).at(-1);
  if (heard) {
    const src = heard.from + (t - heard.at), s = sentences(heard.take, words[heard.take] ?? []).find((s) => src >= s.start - 0.3 && src <= s.end + 0.3);
    out.push(`${clock(t)} in the edit is ${heard.take} at ${clock(src)} (clip ${heard.id}, ${clock(heard.from)}-${clock(heard.to)} of the take)`, s ? `Said: "${s.text}"` : 'Said: nothing');
  }
  if (over) out.push(`Seen on top: ${over.take} at ${clock(over.from + t - over.at)} (B-roll ${over.id}, muted)`);
  const shownNow = screen(over ?? heard!);
  if (shownNow) out.push(`Screen: ${shownNow}`);
  return out.join('\n');
}

/** Where a phrase was said, in the take and in the edit. */
export async function findIn(directory: string, phrase: string) {
  const { words, map } = await load(resolve(directory));
  const hits = find(words, phrase);
  if (!hits.length) return `"${phrase}" was not heard. Try fewer or other words: names are often misheard.`;
  return hits.map((h) => { const e = inEdit(map, h.take, h.start); return `${h.take} ${clock(h.start)}-${clock(h.end)} | ${e === undefined ? 'not in the edit' : `edit ${clock(e)}`} | ${Math.round(h.score * 100)}% | …${h.text}…`; }).join('\n');
}

/** Writes down a decision and why, so the person can see the reasoning and undo it. */
export async function decide(directory: string, what: string, why: string, when?: number) {
  if (!what.trim() || !why.trim()) throw new Error('say what you decided (--what) and why (--why)');
  const root = resolve(directory);
  await mkdir(join(root, DIR), { recursive: true });
  await appendFile(join(root, DIR, 'decisions.jsonl'), JSON.stringify({ at: new Date().toISOString().slice(0, 19), by: 'agent', ...(when !== undefined && Number.isFinite(when) ? { time: when } : {}), what: what.trim(), why: why.trim() }) + '\n');
  return 'noted';
}
