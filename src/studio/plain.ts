import { EFFECTS } from '../effects/catalogue.ts';
import type { Clip, Entry, Model, Panel } from './api.ts';

// What things are called on screen. Nobody editing a video should meet an id like "S01-slot".

export const time = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export const MOVES: [string, string][] = [['static', 'Still'], ['push', 'Push in'], ['pull', 'Pull out'], ['punch', 'Punch in'], ['snap', 'Snap back'], ['zoom', 'Zoom in'], ['zoomout', 'Zoom out'], ['whip', 'Whip in'], ['pan', 'Pan'], ['shake', 'Shake'], ['handheld', 'Handheld']];
export const moveName = (move: string) => MOVES.find(([id]) => id === move)?.[1] ?? move;

const tidy = (s: string) => { const t = s.replace(/[-_]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const words = (s?: string) => s?.replace(/\s+/g, ' ').trim() ?? '';

/** A shot is a clip with a camera; its number is its place in the cut. */
export const shots = (model: Model) => model.panels.flatMap((panel) => panel.clips.filter((c) => c.move !== undefined).map((clip) => ({ panel, clip }))).sort((a, b) => a.clip.start - b.clip.start);

/** What a block on the timeline or a row in the layer list is called. */
export function clipName(model: Model, panel: Panel, clip: Clip) {
  const own = panel.elements.filter((e) => e.clip === clip.id);
  const said = words(own.find((e) => e.text?.trim())?.text);
  if (clip.effect) return EFFECTS.find((e) => e.id === clip.effect!.name)?.name ?? 'Effect';
  if (panel.name === 'captions') return said || 'Caption';
  const shot = shots(model).findIndex((s) => s.clip.id === (clip.follows ?? clip.id));
  if (shot >= 0 && (clip.footage || panel.name === 'cut')) return said && !clip.footage ? said : `Shot ${shot + 1}`;
  if (clip.footage) return clip.footage.src.split('/').pop()!;
  return said || tidy(clip.id.replace(`${panel.name}-`, ''));
}

export const soundName = (src: string) => tidy(src.split('/').pop()!.replace(/^sfx-|\.\w+$/g, ''));

const AREA: Record<string, string> = { cut: 'the cut', captions: 'the captions', motion: 'the graphics', effects: 'the effects', index: 'sound and layout' };

/** One history entry as a sentence. */
export function describe(e: Entry) {
  if (e.note) return e.note;
  const area = e.file.split('/').pop()!.replace('.html', '');
  if (e.author === 'agent') return `Changed ${AREA[area] ?? area}`;
  const l = e.label;
  const move = /^camera of .*: (\w+)$/.exec(l)?.[1];
  if (move) return `Camera: ${moveName(move)}`;
  const sound = /^added (\w+) sound$/.exec(l)?.[1];
  if (sound) return `Added a ${sound}`;
  if (l.startsWith('restored')) return 'Went back to an earlier version';
  if (l.startsWith('text of')) return area === 'captions' ? 'Fixed a caption' : 'Changed some words';
  if (area === 'effects' && l.startsWith('timing of')) return 'Moved an effect';
  if (area === 'effects' && l.startsWith('deleted')) return 'Removed an effect';
  if (l.startsWith('timing of')) return area === 'captions' ? 'Moved a caption' : area === 'cut' ? 'Trimmed a shot' : 'Moved a graphic';
  if (l.startsWith('sound of')) return 'Switched clip sound';
  if (l.startsWith('sound ')) return 'Changed a sound';
  if (l === 'soundtrack') return 'Changed the music';
  if (l.startsWith('footage in')) return 'Swapped footage';
  if (l === 'deleted a shot') return 'Deleted a shot';
  if (l.startsWith('deleted sfx')) return 'Removed a sound';
  if (l.startsWith('deleted')) return area === 'captions' ? 'Removed a caption' : 'Deleted a layer';
  if (l.startsWith('brand')) return 'Changed the brand';
  if (l.startsWith('display of')) return 'Hid or showed a layer';
  if (l.startsWith('start point')) return 'Slipped a clip';
  if (/ of /.test(l)) return 'Restyled a layer';
  return tidy(l);
}
