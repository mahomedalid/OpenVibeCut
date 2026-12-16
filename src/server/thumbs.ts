import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { FFMPEG, run } from './exec.ts';

// Small stills for the timeline's filmstrip, cut from the footage once and kept.
let busy = 0;
const waiting: (() => void)[] = [];

export async function thumbnail(root: string, file: string, at: number, height = 96) {
  const info = await stat(file);
  const time = Math.max(0, Math.round(at * 10) / 10);
  const folder = join(root, '.studio/thumbs');
  const out = join(folder, `${createHash('sha1').update(`${file}:${info.mtimeMs}:${time}:${height}`).digest('hex').slice(0, 20)}.jpg`);
  if (existsSync(out)) return out;
  // A long timeline asks for many at once; only a few decoders run together.
  if (busy >= 4) await new Promise<void>((go) => waiting.push(go)); else busy++;
  try {
    await mkdir(folder, { recursive: true });
    const part = `${out}.${process.pid}.${Math.random().toString(36).slice(2)}.jpg`;
    const still = /\.(png|jpe?g|webp|gif|avif)$/i.test(file);
    await run(FFMPEG, ['-v', 'error', '-y', ...(still ? [] : ['-noaccurate_seek', '-ss', String(time)]), '-i', file, '-frames:v', '1', '-vf', `scale=-2:${height}`, '-q:v', '5', part]);
    await rename(part, out);
  } finally { const next = waiting.shift(); if (next) next(); else busy--; }
  return out;
}
