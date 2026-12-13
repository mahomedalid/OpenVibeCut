// Turns the server's TypeScript into lib/, for the npm package: Node will not run .ts files inside node_modules.
// lib/ mirrors src/, so paths relative to a file work the same from either.
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'src'), lib = join(root, 'lib');
await rm(lib, { recursive: true, force: true });
const files = ['cli.ts'];
for (const dir of ['captions', 'core', 'effects', 'mcp', 'server']) files.push(...(await readdir(join(src, dir))).map((f) => join(dir, f)));
for (const file of files) {
  const out = join(lib, file.replace(/\.ts$/, '.js'));
  await mkdir(dirname(out), { recursive: true });
  if (!file.endsWith('.ts')) { await copyFile(join(src, file), out); continue; }
  const code = stripTypeScriptTypes(await readFile(join(src, file), 'utf8'));
  await writeFile(out, code.replace(/(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]+)\.ts\2/g, '$1$2$3.js$2'));
}
