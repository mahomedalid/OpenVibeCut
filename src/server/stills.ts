import { readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { HYPERFRAMES, run } from './exec.ts';
import { review } from './review.ts';

const MOST = 9; // one sheet; more are split over several

/** The middle of each shot, with near-identical moments merged and no more than fit on one readable sheet. */
export function moments(shots: { start: number; length: number }[]) {
  const middles = shots.map((s) => +(s.start + s.length / 2).toFixed(2)).sort((a, b) => a - b).filter((t, i, all) => !i || t - all[i - 1] > 0.5);
  return middles.length <= MOST ? middles : Array.from({ length: MOST }, (_, i) => middles[Math.round((i * (middles.length - 1)) / (MOST - 1))]);
}

/** Pictures of chosen moments on one sheet, without rendering the video: that is Export's job. */
export async function stills(directory: string, at: number[] = []) {
  const root = resolve(directory), out = join(root, '.studio/stills');
  const times = at.length ? at : moments((await review(root)).shots);
  if (!times.length) throw new Error('there is nothing on the timeline yet');
  await run(process.execPath, [HYPERFRAMES, 'snapshot', root, '-o', out, '--at', times.join(','), '--no-end']);
  const sheets = (await readdir(out)).filter((f) => f.startsWith('contact-sheet')).sort().map((f) => join(out, f));
  return { sheets, times };
}
