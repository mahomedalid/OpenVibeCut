// Frame-by-frame analysis of the reference: every frame of every shot, not samples. A remake is only exact if the person
// building it has seen each frame, so this writes contact sheets that hold every frame and a per-frame record of what changed.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { FFMPEG, run } from './exec.ts';
import { groups, simplify } from './motionmap.ts';
import { referenceOf, shotsOf } from './match.ts';

export interface FrameRecord { i: number; t: number; change: number; regions: { x: number; y: number; w: number; h: number }[] }
export interface Span { start: number; end: number; peak: number; box: { x: number; y: number; w: number; h: number }; path: { t: number; x: number; y: number; w: number; h: number }[] }
export interface ShotFrames { id: string; start: number; end: number; frames: number; sheets: string[]; spans: Span[]; holds: [number, number][]; cuts: number[] }
export interface Frames { at: string; fps: number; width: number; height: number; shots: ShotFrames[]; frames: FrameRecord[] }

const SMALL = 320, COLS = 5, ROWS = 4, MAX = 2400;
const raw = (args: string[]) => run(FFMPEG, ['-v', 'error', '-nostdin', ...args]);
const round = (n: number, d = 3) => +n.toFixed(d);

async function sizeOf(root: string) {
  const index = await readFile(join(root, 'index.html'), 'utf8');
  return { width: +(/data-width="(\d+)"/.exec(index)?.[1] ?? 1920), height: +(/data-height="(\d+)"/.exec(index)?.[1] ?? 1080), duration: +(/data-duration="([\d.]+)"/.exec(index)?.[1] ?? 0) };
}

/** What changed from one frame to the next, as the share of pixels and as the boxes that moved (project pixels). */
export function between(a: Buffer, b: Buffer, w: number, h: number, scale: number) {
  const gw = 48, gh = Math.max(8, Math.round((48 * h) / w)), hot = new Uint8Array(gw * gh), count = new Uint32Array(gw * gh), seen = new Uint32Array(gw * gh);
  let changed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3, cell = Math.min(gh - 1, ((y * gh) / h) | 0) * gw + Math.min(gw - 1, ((x * gw) / w) | 0);
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    seen[cell]++;
    if (d > 24) { changed++; count[cell]++; }
  }
  for (let c = 0; c < hot.length; c++) hot[c] = count[c] / Math.max(1, seen[c]) > 0.08 ? 1 : 0;
  const regions = groups(hot, gw, gh, 2, 1).map((g) => ({ x: Math.round(((g.c0 / gw) * w) * scale), y: Math.round(((g.r0 / gh) * h) * scale), w: Math.round((((g.c1 - g.c0 + 1) / gw) * w) * scale), h: Math.round((((g.r1 - g.r0 + 1) / gh) * h) * scale) }));
  return { change: changed / (w * h), regions };
}

/** Things that move, followed frame to frame: each region of change is matched to the one it continues, so two things moving at once are two tracks. Also the frames that hold still and the frames that cut. */
export function spansOf(frames: FrameRecord[], fps: number, size = 1920) {
  type Live = { points: { t: number; x: number; y: number; w: number; h: number }[]; peak: number; last: number };
  const live: Live[] = [], done: Live[] = [], holds: [number, number][] = [], cuts: number[] = [];
  let still: number | null = null;
  for (const f of frames) {
    if (f.change > 0.45) cuts.push(f.t);
    if (f.change > 0.004) {
      if (still !== null && f.t - still > 0.25) holds.push([round(still), round(f.t - 1 / fps)]);
      still = null;
    } else if (still === null) still = f.t;
    const taken = new Set<Live>();
    for (const r of f.regions) {
      let best: Live | null = null, gap = size * 0.12;
      for (const t of live) {
        if (taken.has(t)) continue;
        const p = t.points.at(-1)!, d = Math.hypot(p.x + p.w / 2 - (r.x + r.w / 2), p.y + p.h / 2 - (r.y + r.h / 2));
        if (d < gap + Math.max(p.w, r.w) * 0.3) { gap = Math.min(gap, d); best = t; }
      }
      if (best) { best.points.push({ t: f.t, ...r }); best.peak = Math.max(best.peak, f.change); best.last = f.t; taken.add(best); }
      else { const t = { points: [{ t: f.t, ...r }], peak: f.change, last: f.t }; live.push(t); taken.add(t); }
    }
    for (let k = live.length - 1; k >= 0; k--) if (f.t - live[k].last > 2.5 / fps) done.push(...live.splice(k, 1));
  }
  done.push(...live);
  const last = frames.at(-1);
  if (still !== null && last && last.t - still > 0.25) holds.push([round(still), round(last.t)]);
  const spans = done.filter((t) => t.points.length >= 3).map((t) => {
    const path = simplify(t.points, size * 0.006);
    const x0 = Math.min(...t.points.map((p) => p.x)), y0 = Math.min(...t.points.map((p) => p.y)), x1 = Math.max(...t.points.map((p) => p.x + p.w)), y1 = Math.max(...t.points.map((p) => p.y + p.h));
    return { start: round(t.points[0].t), end: round(t.points.at(-1)!.t), peak: round(t.peak), box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, path };
  }).sort((a, b) => a.start - b.start).slice(0, 40);
  return { spans, holds, cuts };
}

/** Every frame of the reference (or of one shot), as sheets and a record. */
export async function frames(directory: string, options: { shot?: string; fps?: number; progress?(text: string): void } = {}): Promise<Frames> {
  const root = resolve(directory);
  const reference = await referenceOf(root);
  if (!reference) throw new Error('there is no reference video in references/');
  const { width, height, duration } = await sizeOf(root);
  const all = shotsOf(await readFile(join(root, 'compositions/cut.html'), 'utf8').catch(() => ''));
  const plan = all.length ? all : [{ id: 'cut-shot-01', start: 0, end: duration || 10 }];
  const wanted = options.shot ? plan.filter((s) => s.id === `cut-shot-${String(options.shot).padStart(2, '0')}` || s.id === options.shot) : plan;
  if (!wanted.length) throw new Error(`no shot ${options.shot}`);
  const fps = Math.max(5, Math.min(60, options.fps ?? 30));
  const small = [SMALL, Math.max(2, Math.round((SMALL * height) / width))] as const, scale = width / SMALL;
  const out = join(root, 'production/frames');
  const previous = await readFile(join(root, 'production/frames.json'), 'utf8').then((s) => JSON.parse(s) as Frames, () => null);
  const record: FrameRecord[] = [], shots: ShotFrames[] = [];
  let budget = MAX;
  for (const shot of wanted) {
    const length = Math.max(1 / fps, shot.end - shot.start), count = Math.min(budget, Math.max(1, Math.round(length * fps)));
    budget -= count;
    options.progress?.(`${shot.id}: ${count} frames`);
    const buffer = await raw(['-ss', String(shot.start), '-t', String(count / fps), '-i', reference, '-vf', `fps=${fps},scale=${small[0]}:${small[1]}`, '-frames:v', String(count), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
    const step = small[0] * small[1] * 3, got = Math.floor(buffer.length / step), mine: FrameRecord[] = [];
    for (let i = 0; i < got; i++) {
      const t = round(shot.start + i / fps);
      if (!i) { mine.push({ i: record.length + i, t, change: 0, regions: [] }); continue; }
      const d = between(buffer.subarray((i - 1) * step, i * step), buffer.subarray(i * step, (i + 1) * step), small[0], small[1], scale);
      mine.push({ i: record.length + i, t, change: round(d.change, 4), regions: d.regions });
    }
    // The sheets hold every frame, left to right then down, so the Nth tile is frame N of the shot.
    const dir = join(out, shot.id.replace('cut-', ''));
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    await raw(['-ss', String(shot.start), '-t', String(got / fps), '-i', reference, '-vf', `fps=${fps},scale=384:-1,tile=${COLS}x${ROWS}`, '-frames:v', String(Math.ceil(got / (COLS * ROWS))), '-y', join(dir, 'sheet-%02d.png')]);
    const sheets = (await readdir(dir)).filter((f) => f.endsWith('.png')).sort().map((f) => `production/frames/${shot.id.replace('cut-', '')}/${f}`);
    shots.push({ id: shot.id, start: shot.start, end: shot.end, frames: got, sheets, ...spansOf(mine.slice(1), fps, width) });
    record.push(...mine);
  }
  // A single-shot run keeps the other shots' earlier record.
  const kept = options.shot && previous ? previous.shots.filter((s) => !shots.some((n) => n.id === s.id)) : [];
  const result: Frames = { at: new Date().toISOString(), fps, width, height, shots: [...kept, ...shots].sort((a, b) => a.start - b.start), frames: options.shot && previous ? [...previous.frames.filter((f) => !shots.some((s) => f.t >= s.start && f.t < s.end)), ...record].sort((a, b) => a.t - b.t) : record };
  await mkdir(join(root, 'production'), { recursive: true });
  await writeFile(join(root, 'production/frames.json'), JSON.stringify(result));
  await writeFile(join(root, 'production/frames.md'), words(result));
  return result;
}

const px = (b: { x: number; y: number; w: number; h: number }) => `x ${b.x}-${b.x + b.w}, y ${b.y}-${b.y + b.h}`;

/** The record as words: per shot, what moves when, what holds, where the cuts are, and which sheets to open. */
export function words(r: Frames) {
  const lines = [`# Frame by frame (${r.fps} fps, project ${r.width} x ${r.height})`, '', `Every frame of every shot is on a sheet: ${COLS} columns, ${ROWS} rows, left to right then down; tile N is frame N of the shot, one frame every ${round(1 / r.fps)} s. Open every sheet of a shot before you build it.`, ''];
  for (const s of r.shots) {
    lines.push(`## ${s.id}  ${s.start.toFixed(2)}-${s.end.toFixed(2)} s, ${s.frames} frames`, `Sheets: ${s.sheets.join(', ')}`);
    if (s.cuts.length) lines.push(`Hard changes inside the shot (cut or flash) at: ${s.cuts.map((t) => `${t.toFixed(2)}s`).join(', ')}`);
    const big = [...s.spans].sort((a, b) => (b.end - b.start) * b.box.w * b.box.h - (a.end - a.start) * a.box.w * a.box.h).slice(0, 12).sort((a, b) => a.start - b.start);
    if (s.spans.length > big.length) lines.push(`(${s.spans.length} things changed; the ${big.length} largest and longest are listed, all are in production/frames.json)`);
    big.forEach((m, k) => lines.push(`- m${k + 1} ${m.start.toFixed(3)}-${m.end.toFixed(3)} s (${Math.round((m.end - m.start) * r.fps) + 1} frames): ${(m.path ?? [{ t: m.start, ...m.box }]).map((p) => `${p.t.toFixed(2)}s ${px(p)}`).join(' > ')}`));
    for (const [a, b] of s.holds) lines.push(`- holds still ${a.toFixed(3)}-${b.toFixed(3)} s`);
    lines.push('');
  }
  return lines.join('\n');
}
