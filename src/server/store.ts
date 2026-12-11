import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { blankProject, uid } from '../core/ops.ts';
import { Project, type Asset } from '../core/schema.ts';

export const revision = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 12);

export const kindOf = (file: string): Asset['kind'] | null => {
  const ext = extname(file).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif'].includes(ext)) return 'image';
  if (['.mp4', '.mov', '.webm', '.mkv', '.m4v'].includes(ext)) return 'video';
  if (['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac'].includes(ext)) return 'audio';
  if (['.ttf', '.otf', '.woff', '.woff2'].includes(ext)) return 'font';
  return null;
};

export const safeName = (name: string) => basename(name).replace(/[^\w.\- ]+/g, '_').replace(/^\.+/, '') || 'file';

export function freeName(dir: string, name: string) {
  const clean = safeName(name), ext = extname(clean), stem = clean.slice(0, clean.length - ext.length);
  let candidate = clean;
  for (let i = 2; existsSync(join(dir, candidate)); i++) candidate = `${stem}-${i}${ext}`;
  return candidate;
}

export function store(directory: string) {
  const root = resolve(directory);
  const file = join(root, 'project.json');

  async function init() {
    for (const sub of ['assets', 'exports', 'analysis', 'reference']) await mkdir(join(root, sub), { recursive: true });
    if (!existsSync(file)) await write(blankProject());
  }
  async function read() {
    const text = await readFile(file, 'utf8');
    return { rev: revision(text), project: Project.parse(JSON.parse(text)) };
  }
  async function write(input: unknown) {
    const text = JSON.stringify(Project.parse(input), null, 2) + '\n';
    const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temp, text);
    await rename(temp, file);
    return revision(text);
  }
  /** Copies a file into the project and returns where it landed. */
  async function importFile(path: string, folder: 'assets' | 'reference') {
    const kind = kindOf(path);
    if (!kind) throw new Error(`unsupported file type: ${extname(path) || path}`);
    const name = freeName(join(root, folder), basename(path));
    await copyFile(resolve(path), join(root, folder, name));
    return { id: uid('asset'), kind, src: `${folder}/${name}`, name: basename(path) };
  }
  return { root, init, read, write, importFile };
}
export type Store = ReturnType<typeof store>;
