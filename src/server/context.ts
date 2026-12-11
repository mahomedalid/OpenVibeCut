// Who is making the videos, what the brand looks and sounds like, and what the agent should know.
// Saved once for the workspace and read by the person's agent, so every project starts from the same facts.

import { SOCIALS, show, type Social } from './platforms.ts';

export type Role = 'logo' | 'image' | 'font' | 'other';
export const ROLES: Role[] = ['logo', 'image', 'font', 'other'];
/** A file kept for the brand: a logo, a product shot, a typeface. `file` is its name inside the brand folder. */
export interface Asset { file: string; role: Role; label: string }
export interface Brand { name: string; tagline: string; about: string; colors: string[]; fonts: string; voice: string; avoid: string; assets: Asset[] }
export interface Creator { name: string; handle: string; role: string; about: string; audience: string; /** A file in the brand folder. */ photo: string }
/** Who the videos are for: a person on camera, or a brand that speaks. It decides which questions Settings asks. */
export type Mode = 'creator' | 'brand';
export interface Context { mode: Mode; creator: Creator; brand: Brand; /** Handles and links, by place. */ socials: Partial<Record<Social, string>>; knowledge: string }

export const EMPTY: Context = {
  mode: 'creator',
  socials: {},
  creator: { name: '', handle: '', role: '', about: '', audience: '', photo: '' },
  brand: { name: '', tagline: '', about: '', colors: [], fonts: '', voice: '', avoid: '', assets: [] },
  knowledge: '',
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\u0000/g, '').slice(0, max) : '');
export const SAFE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}\.(png|jpe?g|webp|gif|svg|woff2?|ttf|otf)$/i;
const HEX = /^#[0-9a-f]{6}$/i;

export function clean(raw: unknown): Context {
  const r = obj(raw), c = obj(r.creator), b = obj(r.brand);
  const colors = Array.isArray(b.colors) ? b.colors.filter((x): x is string => typeof x === 'string' && HEX.test(x)).map((x) => x.toLowerCase()).filter((x, i, all) => all.indexOf(x) === i).slice(0, 8) : [];
  const assets: Asset[] = [];
  for (const a of Array.isArray(b.assets) ? b.assets : []) {
    const x = obj(a), file = typeof x.file === 'string' ? x.file : '';
    if (!SAFE_FILE.test(file) || assets.some((y) => y.file === file)) continue;
    assets.push({ file, role: (ROLES as unknown[]).includes(x.role) ? (x.role as Role) : 'other', label: text(x.label, 80) });
  }
  const given = obj(r.socials), socials: Partial<Record<Social, string>> = {};
  for (const { id } of SOCIALS) { const v = text(given[id], 200).trim(); if (v) socials[id] = v; }
  return {
    mode: r.mode === 'brand' ? 'brand' : 'creator',
    creator: { name: text(c.name, 120), handle: text(c.handle, 120), role: text(c.role, 160), about: text(c.about, 2000), audience: text(c.audience, 1000), photo: typeof c.photo === 'string' && SAFE_FILE.test(c.photo) ? c.photo : '' },
    brand: { name: text(b.name, 120), tagline: text(b.tagline, 200), about: text(b.about, 2000), colors, assets: assets.slice(0, 60), fonts: text(b.fonts, 300), voice: text(b.voice, 1000), avoid: text(b.avoid, 1000) },
    socials,
    knowledge: text(r.knowledge, 20000),
  };
}

export const isEmpty = (c: Context) => JSON.stringify(clean({ ...c, mode: 'creator' })) === JSON.stringify(clean(EMPTY));

/** The context as plain notes for an agent to read. Empty parts are left out. `where` is the folder the brand files were copied to, relative to the project. */
export function describe(c: Context, words = '', where = 'assets/brand'): string {
  const line = (label: string, value: string) => (value.trim() ? `- ${label}: ${value.trim()}` : '');
  const part = (title: string, lines: string[]) => { const kept = lines.filter(Boolean); return kept.length ? `## ${title}\n${kept.join('\n')}` : ''; };
  const files = c.brand.assets.map((a) => `- ${a.role}${a.label ? ` (${a.label})` : ''}: ${where}/${a.file}`);
  const brand = c.mode === 'brand';
  const sections = [
    part('Creator', [line('Name', c.creator.name), line('Handle', c.creator.handle), line('What they do', c.creator.role), line('About', c.creator.about), line('Audience', c.creator.audience)]),
    part('Brand', [line('Name', c.brand.name), line('Tagline', c.brand.tagline), line('About', c.brand.about), line('Colours', c.brand.colors.join(', ')), line('Fonts', c.brand.fonts), line('Voice and style', c.brand.voice), line('Never', c.brand.avoid)]),
    part('Where to find them', SOCIALS.map((x) => line(x.name, show(x.id, c.socials[x.id] ?? '')))),
    files.length ? `## Brand files (already in this project)\n${files.join('\n')}` : '',
    c.knowledge.trim() ? `## Knowledge\n${c.knowledge.trim()}` : '',
    words.trim() ? `## Names and terms to spell right\n${words.trim()}` : '',
  ].filter(Boolean);
  return sections.length ? [`Videos here are made ${brand ? 'for a brand, which speaks as itself' : 'by a creator, who is the face and voice'}.`, ...sections].join('\n\n') : '';
}
