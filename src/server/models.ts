import { spawn } from 'node:child_process';
import { cp, lstat, mkdir, readdir, realpath, rename, rm, rmdir, stat, statfs, symlink, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { WHISPER } from './captionConfig.ts';

// Where the speech models live and how to look after them. HyperFrames keeps them in one fixed cache folder, so a
// different location is a real folder elsewhere with a link left behind where HyperFrames looks.

/** Where HyperFrames keeps its models: HYPERFRAMES_CACHE_DIR when set (as HyperFrames itself reads it), else ~/.cache/hyperframes on every system. */
export const cacheRoot = (home?: string) => home ? join(home, '.cache', 'hyperframes')
  : process.env.HYPERFRAMES_CACHE_DIR ? resolve(process.env.HYPERFRAMES_CACHE_DIR) : join(homedir(), '.cache', 'hyperframes');
/** The folder we create inside a chosen location. Only folders named like this are ever deleted by a move. */
export const OURS = 'openvibecut-models';
const PLACES = { parakeet: 'parakeet', whisper: join('whisper', 'models') } as const;
type Place = keyof typeof PLACES;
const PARAKEET_DIR = 'parakeet-tdt-0.6b-v3-int8';

export interface Location { id: Place; label: string; path: string; real: string; linked: boolean; exists: boolean; bytes: number }
export interface Held { id: string; label: string; bytes: number }

/** Total size of a folder or file, following nothing outside it. */
export async function bytesOf(path: string): Promise<number> {
  const info = await lstat(path).catch(() => null);
  if (!info) return 0;
  if (!info.isDirectory()) return info.size;
  let total = 0;
  for (const name of await readdir(path)) total += await bytesOf(join(path, name));
  return total;
}

export async function locations(root = cacheRoot()): Promise<Location[]> {
  const out: Location[] = [];
  for (const id of Object.keys(PLACES) as Place[]) {
    const path = join(root, PLACES[id]), info = await lstat(path).catch(() => null);
    const real = info ? await realpath(path).catch(() => path) : path;
    out.push({ id, label: id === 'parakeet' ? 'Parakeet' : 'Whisper', path, real, linked: !!info?.isSymbolicLink(), exists: !!info, bytes: info ? await bytesOf(real) : 0 });
  }
  return out;
}

/** What is installed, model by model. */
export async function held(root = cacheRoot()): Promise<Held[]> {
  const [parakeet, whisper] = await locations(root);
  const out: Held[] = [];
  const dir = join(parakeet.real, PARAKEET_DIR);
  if (await stat(dir).catch(() => null)) out.push({ id: 'parakeet', label: 'Parakeet v3 (int8)', bytes: await bytesOf(dir) });
  for (const model of WHISPER) {
    const file = join(whisper.real, `ggml-${model}.bin`);
    const info = await stat(file).catch(() => null);
    if (info) out.push({ id: model, label: `Whisper ${model}`, bytes: info.size });
  }
  return out;
}

/** Deletes one model to free its space. Only models we know by name; nothing else in the folder is touched. */
export async function removeModel(root: string, id: string) {
  const [parakeet, whisper] = await locations(root);
  if (id === 'parakeet') return rm(join(parakeet.real, PARAKEET_DIR), { recursive: true, force: true });
  if (!(WHISPER as readonly string[]).includes(id)) throw new Error('unknown model');
  return rm(join(whisper.real, `ggml-${id}.bin`), { force: true });
}

/** Removes a place we made, and the folder around it when nothing else is left in it. */
async function discard(real: string) {
  await rm(real, { recursive: true, force: true });
  if (basename(dirname(real)) === OURS) await rmdir(dirname(real)).catch(() => {});
}

const inside = (child: string, parent: string) => { const r = relative(parent, child); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); };

/** Keeps the models in a folder the person chose, copying first and checking sizes before anything is removed. */
export async function relocate(root: string, destination: string) {
  if (!isAbsolute(destination)) throw new Error('give the full path of a folder');
  const target = resolve(destination);
  const info = await stat(target).catch(() => null);
  if (!info?.isDirectory()) throw new Error('that folder does not exist');
  const base = join(await realpath(target), OURS);
  if (inside(base, await realpath(root).catch(() => root))) throw new Error('choose a folder outside the HyperFrames cache');
  const now = await locations(root);
  const need = now.filter((p) => p.exists && !inside(p.real, base)).reduce((n, p) => n + p.bytes, 0);
  const space = await statfs(target).catch(() => null);
  if (space && space.bavail * space.bsize < need * 1.1 + 50e6) throw new Error(`not enough free space there: ${(need / 1e9).toFixed(1)} GB needed`);
  await mkdir(base, { recursive: true });
  for (const place of now) {
    if (inside(place.real, base)) continue;
    const to = join(base, place.id);
    if ((await readdir(to).catch(() => [])).length) throw new Error(`${to} already has files in it`);
    await mkdir(dirname(place.path), { recursive: true });
    if (place.exists) {
      await cp(place.real, to, { recursive: true });
      if ((await bytesOf(to)) !== place.bytes) { await rm(to, { recursive: true, force: true }); throw new Error('the copy did not match, nothing was changed'); }
    } else await mkdir(to, { recursive: true });
    // The old place is removed only after the copy is verified. A previous custom location is ours to tidy as well.
    if (place.linked) await unlink(place.path);
    else if (place.exists) await rm(place.path, { recursive: true, force: true });
    // A junction on Windows, which needs no administrator rights. Ignored elsewhere.
    await symlink(to, place.path, 'junction');
    if (place.linked && basename(dirname(place.real)) === OURS) await discard(place.real);
  }
  return locations(root);
}

/** Brings the models back into the HyperFrames cache and removes the link. */
export async function restoreDefault(root: string) {
  for (const place of await locations(root)) {
    if (!place.linked) continue;
    const staging = `${place.path}.restoring`;
    await rm(staging, { recursive: true, force: true });
    if (place.exists) await cp(place.real, staging, { recursive: true });
    else await mkdir(staging, { recursive: true });
    if (place.exists && (await bytesOf(staging)) !== place.bytes) { await rm(staging, { recursive: true, force: true }); throw new Error('the copy did not match, nothing was changed'); }
    await unlink(place.path);
    await rename(staging, place.path);
    if (basename(dirname(place.real)) === OURS) await discard(place.real);
  }
  return locations(root);
}

/** Shows a folder in the system file manager. */
export function reveal(path: string) {
  const [command, args] = process.platform === 'darwin' ? ['open', [path]] : process.platform === 'win32' ? ['explorer', [path]] : ['xdg-open', [path]];
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

/** The system's folder chooser, where there is one. */
export function chooseFolder() {
  return new Promise<string>((done, fail) => {
    const prompt = 'Where should the speech models be kept?';
    // The system's own folder picker: AppleScript on a Mac, the Windows folder dialog through PowerShell, zenity on Linux desktops.
    const [command, args] = process.platform === 'darwin' ? ['osascript', ['-e', `POSIX path of (choose folder with prompt "${prompt}")`]]
      : process.platform === 'win32' ? ['powershell.exe', ['-NoProfile', '-STA', '-Command', `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = '${prompt}'; if ($d.ShowDialog() -eq 'OK') { [Console]::Out.Write($d.SelectedPath) }`]]
      : ['zenity', ['--file-selection', '--directory', `--title=${prompt}`]];
    const child = spawn(command, args, { windowsHide: false });
    child.on('error', () => fail(new Error('type the full path of the folder instead')));
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('close', (code) => {
      const chosen = out.trim();
      if (code !== 0 || !chosen) return fail(new Error('no folder was chosen'));
      // A drive root keeps its separator ("C:\\", "/"); any other folder loses a trailing one.
      done(/^[A-Za-z]:[\\/]?$/.test(chosen) ? `${chosen.slice(0, 2)}${sep}` : chosen.replace(/[\\/]+$/, '') || sep);
    });
  });
}
