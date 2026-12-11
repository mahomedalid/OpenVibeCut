import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cleanLook, TEMPLATES, type Template } from './captionConfig.ts';

// The person's own caption templates, kept beside their projects. The built-in ones live in code and cannot be changed.

const file = (home: string) => join(home, '.caption-templates.json');
const label = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
const MAX = 40;

function sound(raw: unknown): Template[] {
  const list = Array.isArray((raw as { mine?: unknown })?.mine) ? (raw as { mine: unknown[] }).mine : [];
  const seen = new Set(TEMPLATES.map((t) => t.id));
  const out: Template[] = [];
  for (const item of list) {
    const t = item as Partial<Template>;
    const id = typeof t.id === 'string' && /^[a-z0-9-]{3,40}$/.test(t.id) ? t.id : '';
    const name = label(t.name, 60);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, note: label(t.note, 160), look: cleanLook(t.look) });
  }
  return out.slice(0, MAX);
}

export async function mine(home: string): Promise<Template[]> {
  try { return sound(JSON.parse(await readFile(file(home), 'utf8'))); } catch { return []; }
}

async function write(home: string, list: Template[]) {
  await mkdir(home, { recursive: true });
  const temp = `${file(home)}.part`;
  await writeFile(temp, JSON.stringify({ mine: list }, null, 2));
  await rename(temp, file(home));
}

/** A built-in or one of the person's own. */
export async function find(home: string, id: string): Promise<Template | undefined> {
  return TEMPLATES.find((t) => t.id === id) ?? (await mine(home)).find((t) => t.id === id);
}

/** Creates a template, or changes one of the person's own when it has an id they already have. */
export async function save(home: string, input: { id?: string; name?: unknown; note?: unknown; look?: unknown }): Promise<Template> {
  const list = await mine(home);
  const name = label(input.name, 60);
  if (!name) throw new Error('give the template a name');
  const existing = input.id ? list.find((t) => t.id === input.id) : undefined;
  if (input.id && !existing) throw new Error(TEMPLATES.some((t) => t.id === input.id) ? 'the built-in templates cannot be changed: make a copy instead' : 'that template does not exist');
  if (!existing && list.length >= MAX) throw new Error(`keep it to ${MAX} templates`);
  const made: Template = { id: existing?.id ?? `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'look'}-${Math.random().toString(36).slice(2, 7)}`, name, note: label(input.note, 160), look: cleanLook(input.look) };
  await write(home, existing ? list.map((t) => (t.id === made.id ? made : t)) : [...list, made]);
  return made;
}

export async function remove(home: string, id: string) {
  const list = await mine(home);
  if (!list.some((t) => t.id === id)) throw new Error('that template does not exist');
  await write(home, list.filter((t) => t.id !== id));
}
