import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { FFMPEG, HYPERFRAMES, run } from './exec.ts';

// The check that makes a remake honest: render the rebuilt project (without the reference's own footage standing in),
// take the reference's frame at the same instant, and measure the difference. Nothing here guesses; it reports pixels.

export interface Region { x: number; y: number; w: number; h: number; error: number }
export interface Sample { t: number; score: number; regions: Region[]; image: string }
export interface ShotScore { id: string; start: number; end: number; score: number; samples: Sample[] }
export interface Match { at: string; reference: string; width: number; height: number; overall: number; target: number; pass: boolean; shots: ShotScore[] }

export const TARGET = 96;
const VIDEO = /\.(mp4|mov|webm|m4v|mkv)$/i;
const SMALL = 320;

export const referenceOf = async (root: string) => {
  const dir = join(root, 'references');
  const found = (await readdir(dir).catch(() => [] as string[])).filter((f) => /^reference\./i.test(f) && VIDEO.test(f))[0]
    ?? (await readdir(dir).catch(() => [] as string[])).find((f) => VIDEO.test(f));
  return found ? join(dir, found) : null;
};

/** The shots as the composition declares them. */
export function shotsOf(cut: string) {
  return [...cut.matchAll(/<div id="(cut-[\w-]+)" class="clip" data-start="([\d.]+)" data-duration="([\d.]+)"/g)].map((m) => ({ id: m[1], start: +m[2], end: +m[2] + +m[3] }));
}

/** Where to look: the start, middle and end of every shot, and a steady beat in between. */
export function sampleTimes(shots: { start: number; end: number }[], duration: number, every = 0.5, cap = 60) {
  const set = new Set<number>();
  const add = (t: number) => { if (t >= 0 && t < duration - 0.03) set.add(+t.toFixed(3)); };
  for (const s of shots) { add(s.start + 0.08); add((s.start + s.end) / 2); add(s.end - 0.08); }
  for (let t = 0; t < duration; t += every) add(t + 0.02);
  const all = [...set].sort((a, b) => a - b);
  if (all.length <= cap) return all;
  const keep = Math.ceil(all.length / cap);
  return all.filter((_, i) => i % keep === 0);
}

const stripStandIns = (html: string) => html.replace(/[ \t]*<video id="cut-shot-\d+-footage"[^>]*data-added=""[^>]*><\/video>\n?/g, '');

/** What the rebuild looks like with the reference's footage taken out. */
async function rebuilt(root: string) {
  const copy = await mkdtemp(join(tmpdir(), 'rv-match-'));
  const skip = new Set(['references', '.hyperframes', 'renders', 'exports', 'node_modules', 'production', '.git']);
  await cp(root, copy, { recursive: true, filter: (from) => { const rel = from.slice(root.length + 1).split(sep)[0]; return !skip.has(rel); } });
  const dir = join(copy, 'compositions');
  for (const f of await readdir(dir).catch(() => [] as string[])) if (f.endsWith('.html')) await writeFile(join(dir, f), stripStandIns(await readFile(join(dir, f), 'utf8')));
  return copy;
}

const raw = (args: string[]) => run(FFMPEG, ['-v', 'error', '-nostdin', ...args]);

/** The mean-difference grid, and the regions where the two frames really differ. */
export function compare(a: Buffer, b: Buffer, w: number, h: number, scale: number) {
  const cols = 8, rows = Math.max(2, Math.round((cols * h) / w));
  const cell = new Float64Array(cols * rows), count = new Float64Array(cols * rows);
  let close = 0;
  const diff = Buffer.alloc(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3;
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    if (d < 28) close++;
    const c = Math.min(rows - 1, Math.floor((y * rows) / h)) * cols + Math.min(cols - 1, Math.floor((x * cols) / w));
    cell[c] += d; count[c]++;
    const v = Math.min(255, d * 3);
    diff[i] = v; diff[i + 1] = Math.round(v * 0.4); diff[i + 2] = Math.round(v * 0.2);
  }
  const hot = Array.from(cell, (sum, i) => sum / (count[i] || 1) / 255 > 0.1);
  const seen = new Set<number>(), regions: Region[] = [];
  for (let start = 0; start < hot.length; start++) {
    if (!hot[start] || seen.has(start)) continue;
    const stack = [start]; seen.add(start);
    let c0 = cols, c1 = 0, r0 = rows, r1 = 0, sum = 0, n = 0;
    while (stack.length) {
      const k = stack.pop()!, c = k % cols, r = Math.floor(k / cols);
      c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r);
      sum += cell[k] / (count[k] || 1) / 255; n++;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr, kk = rr * cols + cc;
        if (cc >= 0 && cc < cols && rr >= 0 && rr < rows && hot[kk] && !seen.has(kk)) { seen.add(kk); stack.push(kk); }
      }
    }
    regions.push({ x: Math.round((c0 / cols) * w * scale), y: Math.round((r0 / rows) * h * scale), w: Math.round(((c1 - c0 + 1) / cols) * w * scale), h: Math.round(((r1 - r0 + 1) / rows) * h * scale), error: Math.round((sum / n) * 100) });
  }
  regions.sort((p, q) => q.w * q.h * q.error - p.w * p.h * p.error);
  return { score: Math.round((1000 * close) / (w * h)) / 10, regions: regions.slice(0, 4), diff };
}

/** Measures how close the rebuild is to the reference, writes production/match.json and a reference | rebuild | difference image for every sample. */
export async function match(directory: string, options: { every?: number; at?: number[]; shot?: string; progress?(done: number, total: number): void } = {}): Promise<Match> {
  const root = resolve(directory);
  const reference = await referenceOf(root);
  if (!reference) throw new Error('there is no reference video in references/');
  const cutFile = join(root, 'compositions/cut.html');
  const indexHtml = await readFile(join(root, 'index.html'), 'utf8');
  const width = +(/data-width="(\d+)"/.exec(indexHtml)?.[1] ?? 1920), height = +(/data-height="(\d+)"/.exec(indexHtml)?.[1] ?? 1080);
  const duration = +(/id="main"[^>]*data-duration="([\d.]+)"/.exec(indexHtml)?.[1] ?? 0);
  const shots = existsSync(cutFile) ? shotsOf(await readFile(cutFile, 'utf8')) : [];
  const pick = options.shot ? shots.filter((s) => s.id === options.shot || s.id.endsWith(`-${options.shot!.padStart(2, '0')}`)) : shots;
  if (options.shot && !pick.length) throw new Error(`no shot "${options.shot}"; shots are ${shots.map((s) => s.id).join(', ')}`);
  const times = options.at?.length ? options.at : sampleTimes(pick.length ? pick : [{ start: 0, end: duration }], duration, options.every ?? 0.5).filter((t) => !options.shot || pick.some((s) => t >= s.start && t < s.end));
  if (!times.length) throw new Error('nothing to measure');

  const copy = await rebuilt(root);
  const out = join(root, 'production/match');
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const work = await mkdtemp(join(tmpdir(), 'rv-frames-'));
  try {
    const snaps = join(work, 'snaps');
    await run(process.execPath, [HYPERFRAMES, 'snapshot', '--at', times.join(','), '--no-end', '--keep', '--out', snaps], copy);
    const w = SMALL, h = Math.round((SMALL * height) / width), scale = width / w;
    const samples: Sample[] = [];
    let n = 0;
    for (const t of times) {
      const file = join(snaps, `at-${+t.toFixed(3)}s.png`);
      if (!existsSync(file)) throw new Error(`the render at ${t}s was not made`);
      const frame = ['-vf', `scale=${w}:${h}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24'];
      const [mine, theirs] = await Promise.all([raw(['-i', file, ...frame, 'pipe:1']), raw(['-ss', String(t), '-i', reference, ...frame, 'pipe:1'])]);
      if (mine.length !== w * h * 3 || theirs.length !== w * h * 3) throw new Error(`could not read the frames at ${t}s`);
      const { score, regions, diff } = compare(theirs, mine, w, h, scale);
      const image = `at-${+t.toFixed(3)}s.png`;
      const parts = [theirs, mine, diff].map((b, i) => join(work, `p${n}-${i}.rgb`));
      await Promise.all([theirs, mine, diff].map((b, i) => writeFile(parts[i], b)));
      await raw([...parts.flatMap((p) => ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', p]), '-filter_complex', 'hstack=inputs=3', '-y', join(out, image)]);
      samples.push({ t, score, regions, image });
      options.progress?.(++n, times.length);
    }
    const scored: ShotScore[] = (pick.length ? pick : [{ id: 'video', start: 0, end: duration }]).map((s) => {
      const mine = samples.filter((x) => x.t >= s.start && x.t < s.end);
      return { id: s.id, start: s.start, end: s.end, score: mine.length ? Math.round((10 * mine.reduce((a, x) => a + x.score, 0)) / mine.length) / 10 : 0, samples: mine };
    }).filter((s) => s.samples.length);
    const total = scored.reduce((a, s) => a + (s.end - s.start), 0) || 1;
    const overall = Math.round((10 * scored.reduce((a, s) => a + s.score * (s.end - s.start), 0)) / total) / 10;
    const result: Match = { at: new Date().toISOString(), reference: reference.slice(root.length + 1), width, height, overall, target: TARGET, pass: overall >= TARGET && scored.every((s) => s.score >= TARGET - 6), shots: scored };
    await writeFile(join(root, 'production/match.json'), JSON.stringify(result, null, 1));
    return result;
  } finally { await rm(copy, { recursive: true, force: true }); await rm(work, { recursive: true, force: true }); }
}

interface Found { shots: ({ id: string; stills: { id: string; kind: string; px: number[] }[]; tracks: { id: string; kind: string; start: number; end: number; path: { t: number; px: number[] }[] }[] } | null)[] }

/** Which measured things a region of difference sits on, so the agent knows what to fix and not just where. */
export function hints(found: Found | undefined, shot: string, t: number, r: Region) {
  const s = found?.shots.find((x) => x?.id === shot);
  if (!s) return '';
  const overlap = (px: number[]) => px[0] < r.x + r.w && px[0] + px[2] > r.x && px[1] < r.y + r.h && px[1] + px[3] > r.y;
  const names = [
    ...s.stills.filter((x) => overlap(x.px)).map((x) => `${x.id} (${x.kind})`),
    ...s.tracks.filter((x) => t >= x.start - 0.15 && t <= x.end + 0.15).filter((x) => { const p = [...x.path].sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0]; return p && overlap(p.px); }).map((x) => `${x.id} (${x.kind})`),
  ];
  return names.length ? ` on ${names.join(', ')}` : '';
}

/** What an agent should read: where it is off, in the project's own pixels. */
export function describe(m: Match, found?: Found) {
  const lines = [`Match ${m.overall}% against ${m.reference} (target ${m.target}%): ${m.pass ? 'PASS' : 'not there yet'}. Frame ${m.width}x${m.height}. Closeness counts pixels within a small tolerance, so only a real difference lowers it.`, ''];
  for (const s of m.shots) {
    lines.push(`${s.id}  ${s.start.toFixed(2)}-${s.end.toFixed(2)}s  ${s.score}%${s.score >= m.target ? '' : '  <- fix'}`);
    for (const x of s.samples.filter((x) => x.score < m.target).sort((a, b) => a.score - b.score).slice(0, 2)) {
      lines.push(`  at ${x.t}s ${x.score}%: ${x.regions.length ? x.regions.map((r) => `off by ${r.error}% in x ${r.x}-${r.x + r.w}, y ${r.y}-${r.y + r.h}${hints(found, s.id, x.t, r)}`).join('; ') : 'spread across the frame'}  (production/match/${x.image}: reference | rebuild | difference)`);
    }
  }
  return lines.join('\n');
}

/** An exact frame of the reference at the project's size, or a crop of one (a logo, an icon, a phone) to use as an asset. */
export async function grab(directory: string, times: number[], crop?: { x: number; y: number; w: number; h: number }, out?: string) {
  const root = resolve(directory);
  const reference = await referenceOf(root);
  if (!reference) throw new Error('there is no reference video in references/');
  const index = await readFile(join(root, 'index.html'), 'utf8');
  const width = +(/data-width="(\d+)"/.exec(index)?.[1] ?? 1920), height = +(/data-height="(\d+)"/.exec(index)?.[1] ?? 1080);
  const dir = out ? resolve(root, out, '..') : join(root, 'production/frames');
  await mkdir(dir, { recursive: true });
  const files: string[] = [];
  for (const t of times) {
    const file = out && times.length === 1 ? resolve(root, out) : join(dir, `ref-${+t.toFixed(3)}s${crop ? `-${crop.x}-${crop.y}` : ''}.png`);
    if (!file.startsWith(root)) throw new Error('write inside the project');
    const filter = `scale=${width}:${height}${crop ? `,crop=${crop.w}:${crop.h}:${crop.x}:${crop.y}` : ''}`;
    await raw(['-ss', String(t), '-i', reference, '-vf', filter, '-frames:v', '1', '-y', file]);
    files.push(file.slice(root.length + 1));
  }
  return files;
}
