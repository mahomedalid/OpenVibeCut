import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMotion, isMotion, MOTION, score } from './motion.ts';
import { setAudio } from './composition.ts';
import { build, template, type Ratio, type Shot } from './templates.ts';
import { CLI, dependency } from './pkg.ts';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export const FONT = dependency('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2');

async function scaffold(root: string, files: Record<string, string | Buffer>) {
  if (existsSync(root)) throw new Error(`a project with that name already exists`);
  await cp(at('../../templates/starter'), root, { recursive: true });
  for (const [file, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), content);
  }
  const rules = join(root, 'AGENTS.md');
  await writeFile(rules, (await readFile(rules, 'utf8')).replaceAll('{{CLI}}', CLI).replaceAll('{{SKILL}}', at('../../skills/pro-editor/SKILL.md')));
  return root;
}

/** Creates a new video folder from a template and tells its agents where this install lives. */
export async function createProject(directory: string, ratio?: Ratio, id = 'teammate', brand: Record<string, unknown> = {}) {
  if (!isMotion(id)) { const t = template(id); return scaffold(resolve(directory), build(ratio ?? t.ratio, t.shots)); }
  const files = buildMotion(id, brand, ratio ?? MOTION[id].ratio);
  files['index.html'] = setAudio(files['index.html'], { src: 'assets/score.wav', volume: 1 });
  return scaffold(resolve(directory), { ...files, 'assets/fonts/inter.woff2': await readFile(FONT), 'assets/score.wav': score(id) });
}

/** The same, from a shot list measured elsewhere. */
export const createFromShots = (directory: string, ratio: Ratio, shots: Shot[], extra: Record<string, string>) => scaffold(resolve(directory), { ...build(ratio, shots), ...extra });
