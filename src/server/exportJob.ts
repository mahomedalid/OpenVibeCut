// What an export needs around HyperFrames: a frame folder of its own that is deleted when it ends, and a plain
// account of which step it is on and how long that step has left.
import { lstat, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const HOOK = pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), 'hfHook.mjs')).href;

const PREFIX = 'openvibecut-frames-';
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code === 'EPERM'; } };

/** Removes frame folders left by an app that was closed mid-export. */
export async function sweepFrames(root = tmpdir()) {
  for (const name of await readdir(root).catch(() => [] as string[])) {
    const pid = name.startsWith(PREFIX) ? Number(name.slice(PREFIX.length).split('-')[0]) : 0;
    if (pid && !alive(pid)) await rm(join(root, name), { recursive: true, force: true }).catch(() => {});
  }
}

/** A new folder for this export's frames, deleted by the caller when the export ends. */
export async function frameFolder(root = tmpdir()) {
  await sweepFrames(root);
  return mkdtemp(join(root, `${PREFIX}${process.pid}-`));
}

/** HyperFrames' own shared frame cache: where exports before 1.6.1, and renders run by hand, leave frames. It only
 *  trims itself when it renders into it again, so the app keeps it to 2 GB, oldest first. Entries used in the last
 *  six hours stay: a render may be reading them. Everything in it can be made again from the footage. */
export async function trimSharedCache(dir = process.getuid ? join(tmpdir(), `hyperframes-extract-cache-${process.getuid()}`) : '', keep = 2 * 1024 ** 3, age = 6 * 3_600_000) {
  if (!dir) return 0;
  const entries = [];
  for (const name of await readdir(dir).catch(() => [] as string[])) {
    const path = join(dir, name), info = await lstat(path).catch(() => null);
    if (!info?.isDirectory()) continue;
    let size = 0;
    for (const file of await readdir(path).catch(() => [] as string[])) size += (await lstat(join(path, file)).catch(() => null))?.size ?? 0;
    entries.push({ path, size, used: info.mtimeMs });
  }
  let total = entries.reduce((n, e) => n + e.size, 0), freed = 0;
  for (const entry of entries.sort((a, b) => a.used - b.used)) {
    if (total <= keep || Date.now() - entry.used < age) break;
    await rm(entry.path, { recursive: true, force: true }).catch(() => {});
    total -= entry.size; freed += entry.size;
  }
  return freed;
}

/** How many frames will be pulled from footage: every video clip's length at the export's rate. */
export async function footageFrames(root: string, fps: number) {
  const pages = ['index.html', ...(await readdir(join(root, 'compositions')).catch(() => [] as string[])).map((f) => `compositions/${f}`)];
  let seconds = 0;
  for (const page of pages) {
    const html = await readFile(join(root, page), 'utf8').catch(() => '');
    for (const [tag] of html.matchAll(/<video\b[^>]*>/g)) seconds += Number(/\sdata-duration="([\d.]+)"/.exec(tag)?.[1] ?? 0);
  }
  return Math.round(seconds * fps);
}

export const framesIn = async (dir: string) => (await readdir(dir, { recursive: true }).catch(() => [] as string[])).filter((f) => /frame_\d+\.(jpg|png)$/.test(String(f))).length;

export interface Step { name: string; done?: number; total?: number }
/** The step HyperFrames last printed, in words a person knows. */
export function renderStep(printed: string): Step | null {
  const last = [...printed.replace(/\x1b\[[0-9;]*m/g, '').matchAll(/\d+%\s+([A-Z][^\r\n]*)/g)].at(-1)?.[1]?.trim();
  if (!last) return null;
  const count = /frame (\d+)\/(\d+)/i.exec(last);
  if (count) return { name: 'Drawing frames', done: Number(count[1]), total: Number(count[2]) };
  if (/extracting video/i.test(last)) return { name: 'Reading your footage' };
  if (/encod|assembl/i.test(last)) return { name: 'Writing the file' };
  return { name: last };
}

/** "Drawing frames · 1,200 of 46,000 · about 40 min left in this step". The time comes from this step's own speed. */
export function stepTimer(now = () => Date.now()) {
  let name = '', since = 0, first = 0;
  return ({ name: step, done, total }: Step) => {
    if (step !== name) { name = step; since = now(); first = done ?? 0; }
    if (done === undefined || !total) return step;
    const parts = [step, `${Math.min(done, total).toLocaleString('en-US')} of ${total.toLocaleString('en-US')} frames`];
    const spent = now() - since;
    if (spent >= 15_000 && done > first && total > done) {
      const left = ((total - done) * spent) / (done - first) / 60_000;
      parts.push(left < 1 ? 'under a minute left in this step' : `about ${Math.ceil(left)} min left in this step`);
    }
    return parts.join(' · ');
  };
}
