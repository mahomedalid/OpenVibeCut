import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FFMPEG, FFPROBE, run } from './exec.ts';

// One picture of small frames per video, cut once with ffmpeg and kept. The timeline and the media library draw from it,
// so neither asks the browser to decode a 4K recording or the server for hundreds of stills.
export interface SheetInfo { step: number; count: number; w: number; h: number; cols: number }
const HEIGHT = 192, COLS = 10, MOST = 150;
const jobs = new Map<string, Promise<{ image: string; info: SheetInfo }>>();
const queue: (() => void)[] = [];
let running = 0;
const LIMIT = 2;

/** Where the frames are in the sheet, from the length and the shape of the video. */
export function layout(duration: number, width: number, height: number): SheetInfo {
  const step = Math.max(0.5, duration / MOST);
  return { step, count: Math.max(1, Math.ceil(duration / step)), w: Math.max(2, Math.round((HEIGHT * width) / height)), h: HEIGHT, cols: COLS };
}

export function sheetArgs(input: string, output: string, info: SheetInfo) {
  // Only key frames are decoded: a minute of 4K takes a second, and the frame nearest each moment is all a thumbnail needs.
  return ['-v', 'error', '-y', '-skip_frame', 'nokey', '-i', input, '-an', '-vf', `fps=1/${info.step},scale=${info.w}:${info.h}:force_original_aspect_ratio=increase,crop=${info.w}:${info.h},tile=${info.cols}x${Math.ceil(info.count / info.cols)}:padding=0`, '-frames:v', '1', '-q:v', '6', output];
}

async function probe(file: string) {
  const data = JSON.parse((await run(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file])).toString());
  const stream = data.streams?.[0];
  if (!stream?.width || !stream?.height) throw new Error('no picture in that file');
  return { duration: Number(data.format?.duration) || 1, width: Number(stream.width), height: Number(stream.height) };
}

/** The sheet for a video file: a JPEG path and where the frames sit. Made on first ask, then kept in `.studio/sheets`. */
export async function sheet(root: string, file: string): Promise<{ image: string; info: SheetInfo }> {
  const stats = await stat(file);
  const key = createHash('sha1').update(`${file}:${stats.mtimeMs}:${stats.size}:${HEIGHT}`).digest('hex').slice(0, 20);
  const folder = join(root, '.studio/sheets'), image = join(folder, `${key}.jpg`), meta = join(folder, `${key}.json`);
  const kept = await readFile(meta, 'utf8').then((t) => JSON.parse(t) as SheetInfo).catch(() => null);
  if (kept) return { image, info: kept };
  const found = jobs.get(key);
  if (found) return found;
  const job = (async () => {
    if (running >= LIMIT) await new Promise<void>((go) => queue.push(go)); else running++;
    const part = `${image}.part.jpg`;
    try {
      await mkdir(folder, { recursive: true });
      const { duration, width, height } = await probe(file);
      const info = layout(duration, width, height);
      await run(FFMPEG, sheetArgs(file, part, info), undefined, undefined, true);
      await rename(part, image);
      await writeFile(meta, JSON.stringify(info));
      return { image, info };
    } catch (error) { await rm(part, { force: true }); throw error; }
    finally { const next = queue.shift(); if (next) next(); else running--; }
  })().finally(() => jobs.delete(key));
  jobs.set(key, job);
  return job;
}
