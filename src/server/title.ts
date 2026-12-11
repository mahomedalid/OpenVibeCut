import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

// A video's folder never moves once made: a connected agent holds paths into it. Renaming only changes this.
const file = (root: string) => join(root, 'production/title.txt');
export const titleOf = async (root: string) => (await readFile(file(root), 'utf8').catch(() => '')).trim() || basename(root);

export async function setTitle(root: string, title: string) {
  await mkdir(join(root, 'production'), { recursive: true });
  await writeFile(file(root), title);
}
