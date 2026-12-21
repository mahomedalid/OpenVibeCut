// Finds faces in footage the same way on every computer: a small face detector (UltraFace RFB-320, MIT, 1.2 MB) run
// by onnxruntime-node on the CPU. The runtime is the copy HyperFrames installs for its own on-device features, kept in
// its cache, and ships ready-built for Windows, macOS and Linux on x64 and arm64; it is installed once when missing.
// Frames come from our own ffmpeg, so nothing here depends on the system.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { FFMPEG } from './exec.ts';
import { cacheRoot } from './models.ts';

export interface Face { x: number; y: number; w: number; h: number; energy: number }
/** One list of faces per picture looked at, `fps` a second: centres and sizes are 0 to 1 of the picture. */
export type Track = Face[][];

const RUNTIME = { name: 'onnxruntime-node', version: '1.21.1' };
export const MODEL = {
  file: 'ultraface-rfb-320.onnx',
  url: 'https://github.com/onnx/models/raw/main/validated/vision/body_analysis/ultraface/models/version-RFB-320.onnx',
  bytes: 1270727,
  sha256: '34cd7e60aeff28744c657de7a3dc64e872d506741de66987f3426f2b79f88017',
};
const W = 320, H = 240, PICTURE = W * H * 3;

/** The little of onnxruntime-node used here (it is loaded from the cache, so it has no types in this project). */
interface Session { inputNames: readonly string[]; run(feeds: Record<string, unknown>): Promise<Record<string, { data: ArrayLike<number> }>> }
interface Ort {
  InferenceSession: { create(path: string, options?: { logSeverityLevel?: number; executionProviders?: string[] }): Promise<Session> };
  Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => unknown;
}
const runtimeDir = () => join(cacheRoot(), 'optional', `${RUNTIME.name}@${RUNTIME.version}`);
export const modelPath = () => join(cacheRoot(), 'openvibecut', 'faces', MODEL.file);

function loadRuntime(): Ort | undefined {
  const dir = runtimeDir();
  if (!existsSync(join(dir, 'node_modules', RUNTIME.name, 'package.json'))) return undefined;
  try { return createRequire(join(dir, 'package.json'))(RUNTIME.name) as Ort; } catch { return undefined; }
}

/** npm, run by this same Node, so it works the same on Windows (no npm.cmd, no shell quoting) and elsewhere. */
function npm(args: string[], cwd: string) {
  const beside = [process.env.npm_execpath, join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), join(dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js')]
    .find((p) => p && /npm-cli\.js$/.test(p) && existsSync(p));
  const [command, all] = beside ? [process.execPath, [beside, ...args]] : process.platform === 'win32' ? ['cmd.exe', ['/d', '/s', '/c', 'npm.cmd', ...args]] : ['npm', args];
  return new Promise<void>((done, fail) => {
    const child = spawn(command, all, { cwd, windowsHide: true, env: { ...process.env, ONNXRUNTIME_NODE_INSTALL_CUDA: 'skip' } });
    let said = '';
    child.stdout.on('data', (d) => { said = (said + d).slice(-2000); });
    child.stderr.on('data', (d) => { said = (said + d).slice(-2000); });
    child.on('error', fail);
    child.on('close', (code) => (code === 0 ? done() : fail(new Error(said.trim().split('\n').slice(-3).join(' ') || `npm stopped (${code})`))));
  });
}

async function fileHash(file: string) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

let preparing: Promise<{ ort: Ort; model: string }> | undefined;
/** The runtime and the model, installed and downloaded on first use. */
export function prepare(): Promise<{ ort: Ort; model: string }> {
  return (preparing ??= (async () => {
    let ort = loadRuntime();
    if (!ort) {
      const dir = runtimeDir();
      await mkdir(dir, { recursive: true });
      if (!existsSync(join(dir, 'package.json'))) await writeFile(join(dir, 'package.json'), JSON.stringify({ private: true, dependencies: { [RUNTIME.name]: RUNTIME.version } }, null, 2));
      // Its install script only fetches optional CUDA files; the CPU builds are inside the package.
      await npm(['install', `${RUNTIME.name}@${RUNTIME.version}`, '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', '--loglevel=error'], dir);
      ort = loadRuntime();
      if (!ort) throw new Error(`the face finder's runtime (${RUNTIME.name}) installed but does not load on ${process.platform}-${process.arch}`);
    }
    const model = modelPath();
    if (!existsSync(model) || (await fileHash(model)) !== MODEL.sha256) {
      await mkdir(dirname(model), { recursive: true });
      const response = await fetch(MODEL.url);
      if (!response.ok) throw new Error(`could not download the face finder (${response.status})`);
      const data = Buffer.from(await response.arrayBuffer());
      if (data.length !== MODEL.bytes || createHash('sha256').update(data).digest('hex') !== MODEL.sha256) throw new Error('the face finder arrived damaged (sha256 did not match)');
      await writeFile(`${model}.part`, data);
      await rename(`${model}.part`, model);
    }
    return { ort, model };
  })().catch((e) => { preparing = undefined; throw e; }));
}

const iou = (a: number[], b: number[]) => {
  const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = w * h;
  return inter / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter || 1);
};

/** Faces in one picture: [x1, y1, x2, y2, score], 0 to 1, after dropping overlapping guesses. */
export function decode(scores: ArrayLike<number>, boxes: ArrayLike<number>, threshold = 0.7) {
  const found: number[][] = [];
  for (let i = 0; i < scores.length / 2; i++) if (scores[i * 2 + 1] > threshold) found.push([boxes[i * 4], boxes[i * 4 + 1], boxes[i * 4 + 2], boxes[i * 4 + 3], scores[i * 2 + 1]]);
  found.sort((a, b) => b[4] - a[4]);
  const kept: number[][] = [];
  for (const f of found) if (kept.every((k) => iou(k, f) < 0.3)) kept.push(f);
  return kept.filter((f) => f[2] > f[0] && f[3] > f[1]);
}

/**
 * Faces in a stretch of a video, `fps` pictures a second, each with how much its lower half (the mouth and jaw)
 * changed since the picture before, so the one talking can be told from the one listening.
 */
export async function track(file: string, options: { from?: number; to?: number; fps?: number; signal?: AbortSignal } = {}): Promise<Track> {
  const { ort, model } = await prepare();
  const session = await ort.InferenceSession.create(model, { logSeverityLevel: 3, executionProviders: ['cpu'] });
  const fps = options.fps ?? 4;
  const range = [...(options.from ? ['-ss', String(options.from)] : []), ...(options.to !== undefined ? ['-t', String(Math.max(0.1, options.to - (options.from ?? 0)))] : [])];
  const child = spawn(FFMPEG, ['-v', 'error', '-nostdin', ...range, '-i', file, '-an', '-vf', `fps=${fps},scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { windowsHide: true, signal: options.signal });
  const out: Track = [];
  const input = new Float32Array(PICTURE);
  let before: Uint8Array | undefined, held: Buffer = Buffer.alloc(0), errors = '';
  child.stderr.on('data', (d) => { errors = (errors + d).slice(-800); });
  const grey = (rgb: Uint8Array, i: number) => (rgb[i * 3] * 77 + rgb[i * 3 + 1] * 150 + rgb[i * 3 + 2] * 29) >> 8;
  for await (const chunk of child.stdout) {
    held = held.length ? Buffer.concat([held, chunk as Buffer]) : (chunk as Buffer);
    while (held.length >= PICTURE) {
      const rgb = new Uint8Array(held.subarray(0, PICTURE));
      held = held.subarray(PICTURE);
      const plane = W * H;
      for (let i = 0; i < plane; i++) { input[i] = (rgb[i * 3] - 127) / 128; input[plane + i] = (rgb[i * 3 + 1] - 127) / 128; input[plane * 2 + i] = (rgb[i * 3 + 2] - 127) / 128; }
      const result = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, H, W]) });
      const faces = decode(result.scores.data, result.boxes.data).map(([x1, y1, x2, y2]) => {
        let sum = 0, n = 0;
        if (before) for (let y = Math.max(0, Math.floor((y1 + (y2 - y1) * 0.5) * H)); y < Math.min(H, Math.ceil(y2 * H)); y++) for (let x = Math.max(0, Math.floor(x1 * W)); x < Math.min(W, Math.ceil(x2 * W)); x++) { sum += Math.abs(grey(rgb, y * W + x) - grey(before, y * W + x)); n++; }
        return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, w: x2 - x1, h: y2 - y1, energy: n ? sum / n : 0 };
      });
      out.push(faces);
      before = rgb;
    }
  }
  const code: number | null = child.exitCode ?? await new Promise((done) => child.on('close', done));
  if (code !== 0 && !out.length) throw new Error(`could not read the video for faces: ${errors.trim() || `ffmpeg stopped (${code})`}`);
  return out;
}

/** The speaker between two times of a track: of the faces seen, the one whose mouth moved most, at its median place. */
export function speakerIn(faces: Track, from: number, to: number, fps = 4) {
  const groups = new Map<number, Face[]>();
  for (let f = Math.max(0, Math.floor(from * fps)); f < Math.min(faces.length, Math.ceil(to * fps)); f++) for (const b of faces[f]) { const k = Math.round(b.x * 6); groups.set(k, [...(groups.get(k) ?? []), b]); }
  if (!groups.size) return undefined;
  const mouth = (g: Face[]) => g.reduce((s, b) => s + b.energy, 0) + g.length * 0.5;
  const best = [...groups.values()].sort((a, b) => mouth(b) - mouth(a))[0];
  const middle = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
  return { x: middle(best.map((b) => b.x)), y: middle(best.map((b) => b.y)) };
}
