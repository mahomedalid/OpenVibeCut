import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readRoot, setAudio } from './composition.ts';
import { FFMPEG, run } from './exec.ts';

/** The person's own track, repeated to the length of the video, faded at both ends and set well under the voice. */
export async function bed(root: string, src: string) {
  if (!/^assets\/[\w.\- ]+\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(src)) throw new Error('add a music file');
  const index = join(root, 'index.html');
  const { duration } = readRoot(await readFile(index, 'utf8'));
  const out = 'assets/music-bed.m4a';
  // Levelled first, so a loud master and a quiet one end up equally far under the voice.
  await run(FFMPEG, ['-v', 'error', '-y', '-stream_loop', '-1', '-i', join(root, src), '-t', String(duration), '-vn', '-af', `loudnorm=I=-18:TP=-2,afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, duration - 1.2).toFixed(2)}:d=1.2`, '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', join(root, out)]);
  await writeFile(index, setAudio(await readFile(index, 'utf8'), { src: out, volume: 0.14 }));
}
