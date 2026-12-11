// Effects drawn inside the editor, for the menu and the preview, by the same engine the video uses,
// on a frame of the person's own video.
import '../effects/backgrounds.js';
import '../effects/more.js';
import '../effects/around.js';
import '../effects/pack.js';
import '../effects/paper.js';
import '../effects/runtime.js';
import type { Effect } from '../effects/catalogue.ts';
import { url } from './api.ts';

interface Scene { t: number; d: number; strength?: number; content: Record<string, unknown>; base: CanvasImageSource; person: CanvasImageSource | null; photo?: HTMLImageElement | null; plate?: HTMLImageElement | null; head?: number[]; at?: number[] | null }
declare global { interface Window { RVFX: { draw(canvas: HTMLCanvasElement, id: string, scene: Scene): void; needsCutout(id: string): boolean }; RVBG: { colour(id: string): string | undefined }; RVFX_WORLD?: unknown } }

export interface Profile { username: string; name: string; bio: string; photo: string }
export const ownColour = (id: string) => window.RVBG.colour(id);
export const around = (id: string) => window.RVFX.needsCutout(id);

let world: Promise<void> | undefined;
/** The globe's country shapes, fetched the first time they are needed. */
export const loadWorld = () => (world ??= new Promise((done) => {
  if (window.RVFX_WORLD) return done();
  document.head.append(Object.assign(document.createElement('script'), { src: url('/api/effects/world.js'), onload: () => done(), onerror: () => { world = undefined; done(); } }));
}));

/** A frame of the person's own video: as shot, with them cut out of it, and the room without them. */
export interface Still { base: HTMLCanvasElement; person: HTMLCanvasElement | null; plate: HTMLImageElement | null; head?: number[] }

const load = (src: string) => new Promise<HTMLImageElement>((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = () => fail(new Error('picture did not load')); image.src = url(`/comp/${src}`); });
/** A picture filling a 9:16 canvas, the way footage fills the frame. */
export function fill(picture: CanvasImageSource, w: number, h: number, width = 720, height = 1280) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height }), s = Math.max(width / w, height / h);
  canvas.getContext('2d')!.drawImage(picture, (width - w * s) / 2, (height - h * s) / 2, w * s, h * s);
  return canvas;
}
const filled = (image: HTMLImageElement) => fill(image, image.naturalWidth, image.naturalHeight);
let blank: HTMLCanvasElement | undefined;
const nothing = () => {
  if (blank) return blank;
  blank = Object.assign(document.createElement('canvas'), { width: 720, height: 1280 });
  const g = blank.getContext('2d')!;
  g.fillStyle = '#1c1f25'; g.fillRect(0, 0, 720, 1280);
  return blank;
};

/** Asks for the frame under the playhead; without the cut-out first, since that is instant. */
export async function loadStill(at: number, cut: boolean): Promise<Still | null> {
  const response = await fetch(url(`/api/effects/still?at=${at.toFixed(2)}${cut ? '&cut=1' : ''}`));
  const { still } = (await response.json()) as { still?: { base: string; person?: string; plate?: string; head?: number[] } | null };
  if (!still) return null;
  const [base, person, plate] = await Promise.all([load(still.base), still.person ? load(still.person) : null, still.plate ? load(still.plate).catch(() => null) : null]);
  // The head position is in the picture's own frame; the canvases here are cropped to fill 9:16.
  let head = still.head;
  if (head) {
    const s = Math.max(720 / base.naturalWidth, 1280 / base.naturalHeight), w = base.naturalWidth * s, h = base.naturalHeight * s;
    head = [(head[0] * w + (720 - w) / 2) / 720, (head[1] * h + (1280 - h) / 2) / 1280, (head[2] * w) / 720];
  }
  return { base: filled(base), person: person && filled(person), plate, head };
}

const SAMPLE: Record<string, Record<string, unknown>> = {
  imessage: { items: ['Alex | did you see this?', 'Mum | so proud of you'] },
  'gmail-alert': { items: ['Priya | Loved your video | Can we talk this week?', 'Billing | Receipt ready | Thanks for your order'] },
  'folder-burst': { count: '7' },
  'folder-around': { count: '7' },
  checklist: { title: 'Before you post', items: ['Hook first', 'Cut the pauses', 'Add captions'] },
  comment: { viewer: 'viewer', comment: 'Their comment appears here', reply: 'Your reply' },
  notes: { title: 'Notes', lines: ['One line', 'Then another', 'And one more'] },
  follow: { username: 'yourname', name: 'Your name', bio: 'What you make' },
  'flight-map': { from: { name: 'London', lat: 51.51, lon: -0.13 }, to: { name: 'New York', lat: 40.71, lon: -74 } },
  'liquid-glass': { username: 'yourname', line: 'Follow for part 2' },
  'behind-text': { word: 'FOCUS' },
  'glass-widgets': { items: ['10 | tips', '2 min | watch'] },
  'select-box': { label: 'You' },
  'wall-captions': { lines: ['Your words', 'on the wall'] },
  'yt-glass': { name: 'Your channel' },
  'yt-island': { name: 'Your channel' },
  'yt-channel': { name: 'Your channel' },
  'comment-word': { word: 'GUIDE' },
  'comment-glass': { word: 'GUIDE' },
  snapshot: { caption: 'day one' },
  'word-ring': { word: 'your words' },
  'comment-rise': { comments: ['viewer: their comment', 'another: shows here', 'someone: and here'] },
  doodles: { note: 'this', second: 'and this' },
  'quote-behind': { lines: ['Your line,', 'large behind', 'you.'] },
  'glass-chart': { title: 'Your figure', points: ['Jan | 20', 'Apr | 35', 'Jul | 60', 'Oct | 100'] },
  'big-number': { value: '100', label: 'your number' },
  'fine-bars': { title: 'Your figure', points: ['Jan | 20', 'Dec | 100'] },
  'before-after': { points: ['Before | 20', 'After | 100'] },
  'paper-band': { says: ['your words, as you say them'] },
  'paper-shrink': { says: ['the last line'] },
  'paper-photo': { word: 'WHO?', says: ['your words, as you say them'] },
  'paper-card': { title: 'Your point', word: 'The line that matters', says: ['your words, as you say them'] },
  'paper-player': { items: ['Your first question | 0.5', 'Your second | 1.4'], says: ['your words, as you say them'] },
  'serif-type': { line: 'it’s all been', word: 'SAID BEFORE' },
};

/** One moment of an effect on a canvas, over the person's own frame. `base` replaces the picture under it. */
export function sample(canvas: HTMLCanvasElement, spec: Effect, t: number, options: { still?: Still | null; base?: HTMLCanvasElement; profile?: Profile | null; photo?: HTMLImageElement | null; at?: number[] | null; colour?: string | null } = {}) {
  const own = Object.fromEntries(Object.entries(options.profile ?? {}).filter(([k, v]) => v && k !== 'photo'));
  const base = options.base ?? options.still?.base ?? nothing();
  window.RVFX.draw(canvas, spec.id, { t, d: spec.seconds, content: { ...SAMPLE[spec.id], ...own, ...(options.colour && { colour: options.colour }) }, base, person: around(spec.id) ? options.still?.person ?? null : null, plate: options.still?.plate, photo: options.photo, head: options.still?.head, at: options.at });
}
