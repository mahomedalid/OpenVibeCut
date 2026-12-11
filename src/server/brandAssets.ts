import { createWriteStream, existsSync } from 'node:fs';
import { cp, mkdir, readdir, rename, rm, stat, unlink } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import { SAFE_FILE, type Asset, type Role } from './context.ts';

// The brand's own files (logos, product shots, typefaces), kept beside the person's projects and copied into a project when an agent needs them.

export const MAX_BYTES = 30e6;
export const dir = (home: string) => join(home, '.brand');
export const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf' };

/** What a file is likely for, from its name. The person can change it. */
export function guess(name: string): Role {
  const ext = extname(name).toLowerCase();
  if (['.woff', '.woff2', '.ttf', '.otf'].includes(ext)) return 'font';
  return /logo|mark|wordmark|icon/i.test(name) ? 'logo' : 'image';
}

/** A name that is safe as a file and not already taken. */
export function safeName(wanted: string, taken: (name: string) => boolean): string {
  const ext = extname(wanted).toLowerCase();
  const stem = wanted.slice(0, wanted.length - ext.length).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 60) || 'file';
  let name = `${stem}${ext}`;
  for (let i = 2; taken(name); i++) name = `${stem}-${i}${ext}`;
  if (!SAFE_FILE.test(name)) throw new Error('use a png, jpg, webp, gif, svg, woff, woff2, ttf or otf file');
  return name;
}

/** Stores an upload under a safe name. Refuses anything over the size limit and cleans up after itself. */
export async function add(home: string, wanted: string, source: Readable, role?: Role): Promise<Asset> {
  const folder = dir(home);
  await mkdir(folder, { recursive: true });
  const name = safeName(wanted, (n) => existsSync(join(folder, n)));
  const target = join(folder, name), part = `${target}.part`;
  let size = 0;
  try {
    await pipeline(source, async function* (chunks) { for await (const chunk of chunks) { size += chunk.length; if (size > MAX_BYTES) throw new Error(`keep each file under ${MAX_BYTES / 1e6} MB`); yield chunk; } }, createWriteStream(part));
    if (!size) throw new Error('that file is empty');
    await rename(part, target);
  } catch (error) { await unlink(part).catch(() => {}); throw error; }
  return { file: name, role: role ?? guess(name), label: '' };
}

export async function remove(home: string, file: string) {
  if (!SAFE_FILE.test(file)) throw new Error('unknown file');
  await rm(join(dir(home), file), { force: true });
}

/** The files that are really there, with their sizes. */
export async function present(home: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const name of await readdir(dir(home)).catch(() => [] as string[])) if (SAFE_FILE.test(name)) out.set(name, (await stat(join(dir(home), name))).size);
  return out;
}

/** Copies the brand files into the project, so compositions can use them by a relative path. Skips files that are already there. */
export async function copyInto(home: string, project: string, assets: Asset[]): Promise<string> {
  const target = join(project, 'assets', 'brand');
  if (assets.length) await mkdir(target, { recursive: true });
  for (const a of assets) {
    const from = join(dir(home), a.file), to = join(target, a.file);
    if (!existsSync(from) || !SAFE_FILE.test(a.file)) continue;
    const have = await stat(to).catch(() => null), want = await stat(from);
    if (!have || have.size !== want.size) await cp(from, to);
  }
  return 'assets/brand';
}
