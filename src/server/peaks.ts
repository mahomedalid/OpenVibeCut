import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FFMPEG } from './exec.ts';

// The loudness of a file, a hundred values a second, for the waveforms on the timeline. Measured once with ffmpeg and kept,
// so the browser never downloads a whole video and decodes its sound (several hundred megabytes for a long recording).
export const RATE = 100;
const SAMPLES = 8000, PER = SAMPLES / RATE;
const jobs = new Map<string, Promise<Buffer>>();

/** Peaks from 16-bit mono samples: one byte, 0 to 255, for every `PER` samples. */
export function peaksOf(pcm: Int16Array) {
  const out = Buffer.alloc(Math.ceil(pcm.length / PER));
  for (let i = 0; i < out.length; i++) {
    let peak = 0;
    for (let j = i * PER, end = Math.min(pcm.length, j + PER); j < end; j++) { const v = Math.abs(pcm[j]); if (v > peak) peak = v; }
    out[i] = Math.min(255, Math.round((peak / 32768) * 255));
  }
  return out;
}

function measure(file: string) {
  return new Promise<Buffer>((done, fail) => {
    const child = spawn(FFMPEG, ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(SAMPLES), '-f', 's16le', '-'], { windowsHide: true });
    const parts: Buffer[] = [];
    child.stdout.on('data', (d: Buffer) => parts.push(d));
    child.on('error', fail);
    child.on('close', (code) => {
      if (code !== 0) return fail(new Error('no sound in that file'));
      const raw = Buffer.concat(parts);
      done(peaksOf(new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 2))));
    });
  });
}

/** The peaks of a sound or video file, from `.studio/peaks` when they were measured before. */
export async function peaks(root: string, file: string): Promise<Buffer> {
  const info = await stat(file);
  const key = createHash('sha1').update(`${file}:${info.mtimeMs}:${info.size}:${RATE}`).digest('hex').slice(0, 20);
  const folder = join(root, '.studio/peaks'), out = join(folder, `${key}.bin`);
  const kept = await readFile(out).catch(() => null);
  if (kept) return kept;
  let job = jobs.get(key);
  if (!job) {
    job = (async () => {
      const data = await measure(file);
      await mkdir(folder, { recursive: true });
      await writeFile(`${out}.part`, data);
      await rename(`${out}.part`, out);
      return data;
    })().finally(() => jobs.delete(key));
    jobs.set(key, job);
  }
  return job;
}
