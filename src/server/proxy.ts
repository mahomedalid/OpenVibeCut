import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { basename, join } from 'node:path';
import { FFMPEG, run } from './exec.ts';

// Big footage (a 600 MB talking head) is slow to scrub and slow to cut thumbnails from.
// We make one light copy beside the project and use it for everything on screen. Rendering still reads the original.
const FOLDER = '.studio/proxy';
const jobs = new Map<string, Promise<string | null>>();
const queue: (() => void)[] = [];
let running = 0;
// One encode at a time: each one already uses every core.
const LIMIT = 1;
/** Small files play fine as they are. */
export const HEAVY = 40 * 1024 * 1024;

export const proxyPath = (root: string, src: string) => join(root, FOLDER, `${basename(src)}.mp4`);

/** The light copy of a video if it exists and is newer than the original, else null. */
export async function proxyFor(root: string, src: string): Promise<string | null> {
  const out = proxyPath(root, src);
  const [a, b] = await Promise.all([stat(join(root, src)).catch(() => null), stat(out).catch(() => null)]);
  return a && b && b.mtimeMs >= a.mtimeMs && b.size > 0 ? out : null;
}

const cores = () => Math.max(2, Math.floor(availableParallelism() / 2));

/** ffmpeg arguments for the preview copy: 720p and 30 frames a second at most, a key frame every half second so scrubbing is instant, audio kept.
 * Halving a 4K 60 fps recording is what makes this fast: the Mac's hardware encoder did not help, decoding is the cost. */
export function proxyArgs(input: string, output: string) {
  // Leave room for the browser: at most half the cores.
  return ['-v', 'error', '-y', '-threads', String(cores()), '-i', input, '-map', '0:v:0', '-map', '0:a:0?', '-fpsmax', '30', '-vf', "scale=-2:'min(720,ih)'", '-c:v', 'libx264', '-threads', String(cores()), '-preset', 'veryfast', '-crf', '26', '-sc_threshold', '0', '-pix_fmt', 'yuv420p', '-g', '15', '-keyint_min', '15', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', output];
}

/** Starts making the light copy in the background. Safe to call again: the same file is only encoded once. */
export function makeProxy(root: string, src: string, done?: () => void): Promise<string | null> {
  const key = join(root, src);
  const running_ = jobs.get(key);
  if (running_) return running_;
  const job = (async () => {
    if (await proxyFor(root, src)) return proxyPath(root, src);
    if (((await stat(key).catch(() => null))?.size ?? 0) < HEAVY) return null;
    if (running >= LIMIT) await new Promise<void>((go) => queue.push(go)); else running++;
    const out = proxyPath(root, src), part = `${out}.part.mp4`;
    try {
      await mkdir(join(root, FOLDER), { recursive: true });
      await run(FFMPEG, proxyArgs(key, part), undefined, undefined, true);
      await rename(part, out);
      done?.();
      return out;
    } catch {
      await rm(part, { force: true });
      return null;
    } finally { const next = queue.shift(); if (next) next(); else running--; }
  })().finally(() => jobs.delete(key));
  jobs.set(key, job);
  return job;
}

/** Light copies for every video already in the project, newest work first is not needed: they are made one by one. */
export async function warm(root: string, done?: () => void) {
  const names = await readdir(join(root, 'assets')).catch(() => [] as string[]);
  for (const name of names) if (/\.(mp4|mov|m4v|webm|mkv)$/i.test(name) && existsSync(join(root, 'assets', name))) void makeProxy(root, `assets/${name}`, done);
}
