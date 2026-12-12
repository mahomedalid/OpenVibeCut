import type { Recipe } from '../server/recipes.ts';
import type { Clip, Element, Sound } from '../server/composition.ts';
import type { Entry, Op } from '../server/studio.ts';
import type { Note, Presence } from '../server/channel.ts';
import type { Activity, Crew, Member, Role } from '../server/crew.ts';

export type { Sound, Activity, Clip, Element, Entry, Op, Note, Presence, Crew, Member, Role };
export interface Panel { file: string; name: string; clips: Clip[]; elements: Element[]; brand?: Record<string, string> }
export interface Model {
  duration: number; width: number; height: number; audio: { src: string; volume: number } | null; sounds: Sound[];
  library: { src: string; name: string; kind: 'video' | 'image' | 'audio'; size: number; used: boolean }[]; style: { id: string; name: string; recipe: Recipe | null } | null;
  panels: Panel[]; reference: string; motionProject?: boolean; home: boolean; history: Entry[]; canUndo: boolean; canRedo: boolean; asked: { time: number; message: string; element?: string; picked: boolean }[]; stopped?: number; notes: Note[]; waiting: number; presence: Presence; crew: Crew; cli: string; name: string; title: string; directory: string;
}

/** Where this project lives: empty for a single-project server, /p/<name> under the homepage. */
export const BASE = location.pathname.match(/^\/p\/[\w-]+/)?.[0] ?? '';
export const url = (path: string) => BASE + path;

export async function post<T = unknown>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(url(path), { method: 'POST', body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? response.statusText);
  return data as T;
}

export const footageOf = (panel: Panel, slot: string) => panel.clips.find((c) => c.footage?.slot === slot);

export async function upload(file: File, to: 'assets' | 'references' = 'assets') {
  const response = await fetch(`${BASE}/api/upload?to=${to}&name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? response.statusText);
  return data as { kind: 'image' | 'audio' | 'video'; src: string };
}

export function find(model: Model, id: string | null) {
  if (!id) return null;
  for (const panel of model.panels) {
    const clip = panel.clips.find((c) => c.id === id);
    if (clip) return { panel, clip, element: null };
    const element = panel.elements.find((e) => e.id === id);
    if (element) return { panel, element, clip: panel.clips.find((c) => c.id === element.clip)! };
  }
  return null;
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Canvas ids are short code names, so name them for what they are. */
export const label = (panel: Panel, id: string) => {
  // A shot, and the footage inside it, are called by their place in the cut.
  const own = panel.clips.find((c) => c.id === id);
  const shot = panel.clips.filter((c) => c.move !== undefined).sort((a, b) => a.start - b.start).findIndex((c) => c.id === (own?.follows ?? id));
  if (shot >= 0 && (own?.footage || panel.name === 'cut')) return `Shot ${shot + 1}`;
  if (own?.footage) return own.footage.src.split('/').pop()!;
  // A caption is named by what it says.
  const said = panel.name === 'captions' ? panel.elements.find((e) => e.clip === id && e.text)?.text : undefined;
  if (said) return said.replace(/\n/g, ' ').slice(0, 48);
  const short = id.replace(`${panel.name}-`, '');
  return panel.elements.some((e) => e.id === id && e.kind === 'canvas') ? 'Animation' : cap(short);
};
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

export const agentName = (p: Presence) => p.agent ?? 'Your agent';
/** The top bar speaks for the whole crew when one is connected, else for the single inbox agent. */
export function status({ crew, presence }: Model): { state: Presence['state']; title: string; detail?: string } {
  const working = crew.members.filter((m) => m.task !== null && m.online), online = crew.members.filter((m) => m.online);
  const many = (n: number) => `${n} agent${n > 1 ? 's' : ''}`;
  // With only the default agent there is no crew to speak of: say who it is and what it does.
  const alone = online.every((m) => m.inbox);
  if (working.length && !alone) return { state: 'working', title: `Crew: ${many(working.length)} working`, detail: working.map((m) => m.role).join(', ') };
  if (online.length && !alone) return { state: 'listening', title: `Crew: ${many(online.length)} waiting` };
  return { state: presence.state, title: presenceTitle(presence), detail: presence.state === 'offline' ? undefined : presence.model };
}
export function presenceTitle(p: Presence) {
  const name = agentName(p);
  return p.state === 'listening' ? `${name} is listening` : p.state === 'working' ? `${name} is working` : p.state === 'quiet' ? `${name} has gone quiet` : 'No agent connected';
}
