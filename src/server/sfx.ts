import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addSound, readRoot } from './composition.ts';
import { FFMPEG, run } from './exec.ts';

// Sound effects made on this computer from tones and noise, so there is no licence to worry about.
const noise = (d: number, colour = 'pink') => `anoisesrc=d=${d}:c=${colour}:a=0.6:r=48000:seed=7`;
const tone = (expr: string, d: number) => `aevalsrc='${expr}':d=${d}:s=48000`;

export const SOUNDS = {
  whoosh: { use: 'a cut or something sliding in', seconds: 0.45, source: noise(0.45), filter: 'highpass=f=300,lowpass=f=4500,afade=t=in:d=0.28:curve=exp,afade=t=out:st=0.28:d=0.17,volume=3' },
  pop: { use: 'a word or sticker appearing', seconds: 0.12, source: tone('0.8*sin(2*PI*(420*t+2600*t*t))*exp(-28*t)', 0.12), filter: 'anull' },
  click: { use: 'a tap, selection or list item', seconds: 0.05, source: tone('0.7*sin(2*PI*2200*t)*exp(-140*t)', 0.05), filter: 'anull' },
  ding: { use: 'a win, a tip or the answer', seconds: 0.9, source: tone('(0.45*sin(2*PI*1320*t)+0.25*sin(2*PI*1980*t))*exp(-5*t)', 0.9), filter: 'anull' },
  boom: { use: 'a shocking line or a big number', seconds: 0.8, source: tone('0.95*sin(2*PI*(78*t-20*t*t))*exp(-4.5*t)', 0.8), filter: 'anull' },
  riser: { use: 'tension just before a reveal', seconds: 1.4, source: tone('0.35*sin(2*PI*(180*t+260*t*t))', 1.4), filter: 'afade=t=in:d=1.3,afade=t=out:st=1.33:d=0.07' },
} as const;
export type SoundKind = keyof typeof SOUNDS;

/** Writes the effect into the project once and returns where it is. */
export async function soundFile(root: string, kind: string) {
  if (!Object.hasOwn(SOUNDS, kind)) throw new Error(`sound must be one of ${Object.keys(SOUNDS).join(', ')}`);
  const sound = SOUNDS[kind as SoundKind], src = `assets/sfx-${kind}.wav`;
  if (!existsSync(join(root, src))) {
    await mkdir(join(root, 'assets'), { recursive: true });
    await run(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', sound.source, '-af', sound.filter, '-ac', '2', join(root, src)]);
  }
  return { src, seconds: sound.seconds };
}

/** The index with one more effect at `at` seconds. */
export async function placeSound(root: string, index: string, kind: string, at: number, volume = 0.6) {
  const { src, seconds } = await soundFile(root, kind);
  const taken = new Set(readRoot(index).sounds.map((s) => s.id));
  let n = 1;
  while (taken.has(`sfx-${kind}-${n}`)) n++;
  const id = `sfx-${kind}-${n}`;
  return { id, source: addSound(index, { id, src, start: at, duration: seconds, volume }) };
}

const STOCK = join(dirname(fileURLToPath(import.meta.url)), '../../templates/starter/assets/fx.js');
/** Projects made before a camera move existed carry an older helper file. The old one is kept beside it. */
export async function refreshHelpers(root: string) {
  const file = join(root, 'assets/fx.js');
  const current = await readFile(file, 'utf8').catch(() => null);
  if (current === null || current.includes("move === 'zoomout'")) return;
  await writeFile(`${file}.bak`, current);
  await copyFile(STOCK, file);
}
