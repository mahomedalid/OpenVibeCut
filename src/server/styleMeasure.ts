import { basename } from 'node:path';
import { speechRuns } from './autocut.ts';
import { FFMPEG, FFPROBE, run } from './exec.ts';

// Measures the habits of one finished short video: how it cuts, how the camera behaves, how it sounds.
// Captions and graphics need eyes, so only contact sheets are made for them here.
export const W = 64, H = 112, FPS = 10;
const RATE = 16000, LONGEST = 180;

export interface Measured {
  file: string; seconds: number; width: number; height: number;
  shots: number[]; firstCut: number; punches: number[]; cutCount: number;
  moves: { zoom: number; push: number; pull: number; shake: number };
  pause: number; bed: boolean; hits: number;
}

export interface Fit { scale: number; dx: number; dy: number; error: number }

/** How frame `b` is best made from frame `a`: scaled about the centre, then shifted. */
export function fit(a: Uint8Array, b: Uint8Array, scales: number[], reach = 3): Fit {
  let best: Fit = { scale: 1, dx: 0, dy: 0, error: Infinity };
  const cx = (W - 1) / 2, cy = (H - 1) / 2;
  const cost = (scale: number, dx: number, dy: number) => {
    let sum = 0, n = 0;
    // The edges are left out: they are what a zoom or shift brings in from outside.
    for (let y = 10; y < H - 10; y += 3) for (let x = 8; x < W - 8; x += 2) {
      const sx = (x - cx - dx) / scale + cx, sy = (y - cy - dy) / scale + cy;
      if (sx < 0 || sy < 0 || sx >= W - 1 || sy >= H - 1) continue;
      const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy, at = iy * W + ix;
      const v = (a[at] * (1 - fx) + a[at + 1] * fx) * (1 - fy) + (a[at + W] * (1 - fx) + a[at + W + 1] * fx) * fy;
      sum += Math.abs(v - b[y * W + x]); n++;
    }
    return n ? sum / n : Infinity;
  };
  // Standing still wins ties, so noise is not read as movement.
  best = { scale: 1, dx: 0, dy: 0, error: cost(1, 0, 0) };
  for (const scale of scales) for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    const error = cost(scale, dx, dy);
    if (error < best.error * 0.97) best = { scale, dx, dy, error };
  }
  return best;
}

const SMALL = [0.96, 0.98, 1, 1.02, 1.04, 1.08];
// Creators jump between a wide frame and a chest-up one, so the steps go well past a gentle punch.
const JUMPS = [1.1, 1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.7].flatMap((s) => [s, 1 / s]);

/** Punch cuts on a face can change too little to count as a scene change: the picture suddenly fits only when reframed. */
export function reframes(frames: Uint8Array[], cuts: number[]) {
  const out: number[] = [];
  for (let i = 1; i < frames.length; i++) {
    if (cuts.some((t) => Math.abs(t * FPS - i) < 3) || (out.length && i - out.at(-1)! * FPS < 3)) continue;
    const same = fit(frames[i - 1], frames[i], [1], 2);
    if (same.error < 8) continue;
    const closer = fit(frames[i - 1], frames[i], JUMPS, 2);
    // A zoom animation spreads over several frames; a cut is done in one, with stillness around it.
    if (closer.error < same.error * 0.5 && fit(frames[i], frames[Math.min(i + 1, frames.length - 1)], [1], 2).error < same.error * 0.5) out.push(i / FPS);
  }
  return out;
}

/** Cuts, punch-ins across them, and camera moves inside shots, from small grey frames. */
export function readPicture(frames: Uint8Array[], cuts: number[]) {
  const moves = { zoom: 0, push: 0, pull: 0, shake: 0 }, punches: number[] = [];
  const edges = [0, ...cuts.map((t) => Math.round(t * FPS)).filter((i) => i > 0 && i < frames.length), frames.length];
  for (let s = 0; s + 1 < edges.length; s++) {
    const from = edges[s], to = edges[s + 1];
    // A jump cut that reframes the same picture closer or wider is a punch.
    if (s > 0) {
      // The two frames either side, and one further each way since a cut time is rounded. A reframe about the face also shifts down.
      let same = Infinity, closer: Fit = { scale: 1, dx: 0, dy: 0, error: Infinity };
      for (const [a, b] of [[from - 1, from], [from - 2, from + 1]]) {
        if (a < 0 || b >= frames.length) continue;
        const still = fit(frames[a], frames[b], [1], 2).error, moved = fit(frames[a], frames[b], JUMPS, 8);
        if (same === Infinity || moved.error / still < closer.error / same) { same = still; closer = moved; }
      }
      if (closer.scale !== 1 && closer.error < same * 0.65 && closer.error < 42) punches.push(closer.scale > 1 ? closer.scale : 1 / closer.scale);
    }
    if (to - from < 5) continue;
    const steps: Fit[] = [];
    for (let i = from + 1; i < to; i++) steps.push(fit(frames[i - 1], frames[i], SMALL));
    const total = steps.reduce((n, f) => n * f.scale, 1), early = steps.slice(0, 4).reduce((n, f) => n * f.scale, 1);
    let jolts = 0;
    for (let i = 1; i < Math.min(steps.length, 8); i++) {
      const a = steps[i - 1], b = steps[i];
      if (Math.hypot(b.dx, b.dy) >= 2 && a.dx * b.dx + a.dy * b.dy < 0) jolts++;
    }
    if (jolts >= 2) moves.shake++;
    else if (early >= 1.08) moves.zoom++;
    else if (total >= 1.06) moves.push++;
    else if (total <= 0.94) moves.pull++;
  }
  return { moves, punches };
}

const median = (list: number[]) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/** Pauses left in, whether something plays under the quiet parts, and how many cuts land with a sudden sound. */
export function readSound(samples: Int16Array, cuts: number[], rate = RATE) {
  const runs = speechRuns(samples, rate, { gap: 0.12 });
  const gaps = runs.slice(1).map((r, i) => r.start - runs[i].end).sort((a, b) => a - b);
  const rms = (from: number, to: number) => {
    const a = Math.max(0, Math.round(from * rate)), b = Math.min(samples.length, Math.round(to * rate));
    let sum = 0;
    for (let i = a; i < b; i++) sum += samples[i] * samples[i];
    return b > a ? Math.sqrt(sum / (b - a)) : 0;
  };
  const windows = Array.from({ length: Math.floor((samples.length / rate) * 10) }, (_, i) => rms(i / 10, (i + 1) / 10)).sort((a, b) => a - b);
  const quiet = windows[Math.floor(windows.length * 0.05)] ?? 0;
  const hits = cuts.filter((t) => {
    const before = rms(t - 0.5, t - 0.2), at = Math.max(rms(t - 0.2, t), rms(t, t + 0.2));
    return at > 600 && at > before * 1.8;
  }).length;
  return { pause: gaps.length ? gaps[Math.floor(gaps.length * 0.9)] : 0, bed: quiet > 32768 * 0.006, hits };
}

export async function measureVideo(file: string, sheet?: string): Promise<Measured> {
  const info = JSON.parse(String(await run(FFPROBE, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file])));
  const video = info.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  if (!video) throw new Error('that file has no picture');
  const seconds = Math.min(LONGEST, Number(info.format.duration));
  const limit = ['-t', String(LONGEST)];
  const found = String(await run(FFMPEG, ['-v', 'error', '-nostdin', ...limit, '-i', file, '-an', '-vf', "scale=160:-2,select='gt(scene,0.3)',metadata=print:file=-", '-f', 'null', '-']));
  const cuts: number[] = [];
  for (const m of found.matchAll(/pts_time:([\d.]+)/g)) { const t = Number(m[1]); if (t > 0.2 && t - (cuts.at(-1) ?? 0) > 0.2) cuts.push(t); }
  const raw = await run(FFMPEG, ['-v', 'error', '-nostdin', ...limit, '-i', file, '-an', '-vf', `fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},format=gray`, '-f', 'rawvideo', '-']);
  const frames = Array.from({ length: Math.floor(raw.length / (W * H)) }, (_, i) => raw.subarray(i * W * H, (i + 1) * W * H));
  cuts.push(...reframes(frames, cuts));
  cuts.sort((a, b) => a - b);
  const picture = readPicture(frames, cuts);
  const sound = info.streams.some((s: { codec_type: string }) => s.codec_type === 'audio')
    ? await run(FFMPEG, ['-v', 'error', '-nostdin', ...limit, '-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-']).then((pcm) => readSound(new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength >> 1), cuts))
    : { pause: 0, bed: false, hits: 0 };
  // Twenty stills spread over the video, for whoever studies the captions and graphics.
  if (sheet) await run(FFMPEG, ['-v', 'error', '-nostdin', '-y', ...limit, '-i', file, '-an', '-vf', `fps=${(20 / seconds).toFixed(4)},scale=270:-2,tile=5x4`, '-frames:v', '1', '-q:v', '4', sheet]);
  const edges = [0, ...cuts, seconds];
  return {
    file: basename(file), seconds, width: Number(video.width), height: Number(video.height),
    shots: edges.slice(1).map((e, i) => +(e - edges[i]).toFixed(2)).filter((l) => l > 0), firstCut: +(cuts[0] ?? seconds).toFixed(2), cutCount: cuts.length,
    punches: picture.punches.map((p) => +p.toFixed(2)), moves: picture.moves, ...sound,
  };
}

export interface Habits {
  videos: number; seconds: number;
  cuts: { shot: number; perMinute: number; hook: number; pause: number };
  camera: { punch: number; punchScale: number; zoom: number; push: number; pull: number; shake: number };
  sound: { effects: number; music: boolean };
}

/** The habits shared across the videos. Shares are of all shots or all cuts. */
export function habits(list: Measured[]): Habits {
  const sum = (f: (m: Measured) => number) => list.reduce((n, m) => n + f(m), 0);
  const shots = Math.max(1, sum((m) => m.shots.length)), cuts = sum((m) => m.cutCount), seconds = sum((m) => m.seconds);
  const share = (n: number, of: number) => (of ? +Math.min(1, n / of).toFixed(2) : 0);
  return {
    videos: list.length, seconds: Math.round(seconds / Math.max(1, list.length)),
    cuts: { shot: +median(list.flatMap((m) => m.shots)).toFixed(2), perMinute: Math.round((cuts / Math.max(1, seconds)) * 60), hook: +median(list.map((m) => m.firstCut)).toFixed(2), pause: +median(list.map((m) => m.pause)).toFixed(2) },
    camera: { punch: share(sum((m) => m.punches.length), cuts), punchScale: +(median(list.flatMap((m) => m.punches)) || 1.15).toFixed(2), zoom: share(sum((m) => m.moves.zoom), shots), push: share(sum((m) => m.moves.push), shots), pull: share(sum((m) => m.moves.pull), shots), shake: share(sum((m) => m.moves.shake), shots) },
    sound: { effects: share(sum((m) => m.hits), cuts), music: list.filter((m) => m.bed).length * 2 > list.length },
  };
}
