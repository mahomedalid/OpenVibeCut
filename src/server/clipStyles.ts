// Edit styles for clips cut from a long video. Each one is a whole edit, done by the app as soon as a clip is cut:
// the opening words become an animated hook, captions in a modern look, punch-ins, camera moves, transitions and sound.
// The agent then finishes the clip from the same recipe (production/EDIT.md).
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, readRoot, removeElement, setAttributes, setMove, setStyle } from './composition.ts';
import { add as addEffect, EFFECTS_FILE } from './effects.ts';
import { placeSound } from './sfx.ts';
import { dressSome, FILE as CAPTIONS } from './subtitles.ts';
import { ALL, isStyle } from '../captions/catalogue.ts';

/** A headline style: one of the editor's Headline looks, not a running-caption look. */
const isHeadline = (id: string) => isStyle(id) && !ALL.find((s) => s.id === id)?.flow;

export interface ClipStyle {
  id: string; name: string; note: string;
  /** A caption template (captionConfig TEMPLATES); none for a clip without captions. */
  captions: string | null;
  /** The headline look the opening words take, and where it sits; none for a clip without a hook headline. */
  hook: { look: string; motion?: string; place: 'top' | 'middle'; tune?: { leading: number; colour: string; gradient: string } } | null;
  /** Pauses and filler words cut out. */
  cleanup: boolean;
  punch: 'off' | 'alternate' | 'every'; punchScale: number;
  /** The longest a shot runs before it is split at a word gap, in seconds. */
  shot: number;
  /** The camera move given to every shot long enough to feel it. */
  move: 'push' | 'pull' | 'zoom' | 'static';
  /** Transitions, used in turn, on one cut in `every`. */
  transitions: string[]; every: number;
  whoosh: boolean; boom: boolean;
  /** What the agent keeps to when it finishes the clip. */
  brief: string;
}

export const CLIP_STYLES: ClipStyle[] = [
  { id: 'podcast', name: 'Podcast', note: 'A written headline over the opening, punch-ins on every other cut, Karaoke captions. The common podcast clip, done well.', captions: 'neue', hook: { look: 'inter-stack', place: 'top' }, punch: 'alternate', punchScale: 1.16, shot: 3, move: 'push', transitions: [], every: 3, whoosh: false, boom: false, cleanup: true,
    brief: 'Podcast clip: open on the hook headline, keep the speaker centred, punch in on every other cut, a soft glide or dissolve only if the person turned transitions on. Captions stay in Neue.' },
  { id: 'story', name: 'Story', note: 'Calm and cinematic: slow push-ins, soft zooms, room to breathe. For personal stories.', captions: 'neue-serif', hook: { look: 'inter-playfair', place: 'top' }, punch: 'off', punchScale: 1.1, shot: 5, move: 'push', transitions: [], every: 4, whoosh: false, boom: false, cleanup: true,
    brief: 'Story clip: slow, steady push-ins, few transitions and only where the story turns, no sound effects on ordinary cuts. Let the key line land; one serif headline at the payoff.' },
  { id: 'hype', name: 'Hype', note: 'Loud and fast: one word at a time, a punch on every cut, a hit on the hook.', captions: 'neue-word', hook: { look: 'druk-anton', place: 'top' }, punch: 'every', punchScale: 1.2, shot: 2, move: 'zoom', transitions: [], every: 2, whoosh: false, boom: true, cleanup: true,
    brief: 'Hype clip: something changes at least every second and a half, a punch on every cut, a boom under the hook and the payoff.' },
  { id: 'clean', name: 'Clean', note: 'Plain and premium: bold captions, a gentle push, transitions only where the idea changes.', captions: 'neue-caps', hook: { look: 'helvetica', place: 'top' }, punch: 'alternate', punchScale: 1.1, shot: 4, move: 'push', transitions: [], every: 5, whoosh: false, boom: false, cleanup: true,
    brief: 'Clean clip: understated, nothing decorative. A gentle push on long shots, a transition only where the idea changes, no sound effects but a soft whoosh on those.' },
];

export const clipStyle = (id?: string) => CLIP_STYLES.find((s) => s.id === id);

/** The transitions on offer. None is the default: a cut is a cut unless the person asks for more. */
export const TRANSITIONS = [
  { id: 'none', name: 'None', note: 'Clean cuts only', effects: [] as string[] },
  { id: 'dissolve', name: 'Dissolve', note: 'A soft dip across the cut', effects: ['tr-dissolve'] },
  { id: 'glide', name: 'Glide', note: 'A gentle eased drift', effects: ['tr-glide'] },
  { id: 'flash', name: 'Flash', note: 'A quick warm flash, for hits', effects: ['tr-flash'] },
] as const;
export type TransitionKind = (typeof TRANSITIONS)[number]['id'];

/** What the person chooses on the setup page: a recipe to start from, then each part of the edit on or off. */
export interface ClipSettings {
  /** The recipe the toggles started from. It sets the pace and the moves. */
  recipe: string;
  /** A caption look id, or null for no captions. */
  captions: string | null;
  /** A hook look id for the headline over the opening, or null for none. */
  hook: string | null;
  /** The headline's own tuning: line height (1 is as the style was drawn), the colour of its main words and a second colour for a gradient. Empty is the style's own. */
  hookLeading: number; hookColour: string; hookGradient: string;
  cleanup: boolean; zoom: boolean; camera: boolean; sfx: boolean;
  transition: TransitionKind;
}

/** The headline styles that suit a clip's opening, best first. Any other headline style of the editor is accepted too. */
export const HOOKS: [string, string][] = [['inter-stack', 'Inter stack'], ['druk-anton', 'Druk + Anton'], ['inter-playfair', 'Inter + Playfair'], ['inter-instrument', 'Inter + Instrument'], ['helvetica', 'Helvetica'], ['hook-red', 'Hook'], ['clean-yellow', 'Clean yellow'], ['clean-gold', 'Clean gold'], ['editorial-gold', 'Editorial gold'], ['ignored-blue', 'Blue statement'], ['new-styles', 'Gold over white'], ['premium', 'Premium']];

/** The recipe's own choices. Transitions start off whatever the recipe, and sound only where the recipe is loud. */
export function settingsOf(recipe: ClipStyle): ClipSettings {
  return { recipe: recipe.id, captions: recipe.captions, hook: recipe.hook?.look ?? null, cleanup: recipe.cleanup, zoom: recipe.punch !== 'off', camera: recipe.move !== 'static', sfx: recipe.boom, transition: 'none', hookLeading: 1, hookColour: '', hookGradient: '' };
}
export const DEFAULT_SETTINGS = settingsOf(CLIP_STYLES[0]);

/** Reads settings from anything, keeping only what is valid; a missing part takes the default. */
export function cleanSettings(raw: unknown, captionIds: string[] = []): ClipSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, d = DEFAULT_SETTINGS;
  const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  const captions = r.captions === null ? null : typeof r.captions === 'string' && (!captionIds.length || captionIds.includes(r.captions)) ? r.captions : d.captions;
  const hook = r.hook === null ? null : typeof r.hook === 'string' && isHeadline(r.hook) ? r.hook : d.hook;
  const colour = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : '');
  const leading = Number(r.hookLeading);
  const transition = TRANSITIONS.find((t) => t.id === r.transition)?.id ?? 'none';
  return { recipe: typeof r.recipe === 'string' && clipStyle(r.recipe) ? r.recipe : d.recipe, captions, hook, cleanup: flag(r.cleanup, d.cleanup), zoom: flag(r.zoom, d.zoom), camera: flag(r.camera, d.camera), sfx: flag(r.sfx, d.sfx), transition, hookLeading: leading >= 0.5 && leading <= 2 ? +leading.toFixed(2) : 1, hookColour: colour(r.hookColour), hookGradient: colour(r.hookGradient) };
}

/** The edit these settings describe: the recipe's pace and moves, with each part left out when it is off. */
export function resolve(settings: ClipSettings): ClipStyle {
  const base = clipStyle(settings.recipe) ?? CLIP_STYLES[0];
  const effects = [...(TRANSITIONS.find((t) => t.id === settings.transition)?.effects ?? [])];
  return {
    ...base, id: settings.recipe, captions: settings.captions, cleanup: settings.cleanup,
    hook: settings.hook ? { look: settings.hook, place: 'top', tune: { leading: settings.hookLeading, colour: settings.hookColour, gradient: settings.hookGradient } } : null,
    punch: settings.zoom ? (base.punch === 'off' ? 'alternate' : base.punch) : 'off',
    move: settings.camera ? (base.move === 'static' ? 'push' : base.move) : 'static',
    transitions: effects, whoosh: settings.sfx && effects.length > 0 && settings.transition !== 'dissolve', boom: settings.sfx && base.boom,
  };
}

/** How long the opening hook may hold, and how many words it may carry, before the running captions take over. */
const HOOK_SECONDS = 4.4, HOOK_WORDS = 11;
/** The headline stays up this long when it is written, and at most this many words. */
const HEADLINE_SECONDS = 3.2, HEADLINE_WORDS = 10;
const headlineSize = (size: { width: number; height: number }) => Math.round(72 * (Math.min(size.width, size.height) / 1080));
/** What the person set on the headline: line height, the colour of its main words and a gradient to a second colour. */
const tuned = (hook: NonNullable<ClipStyle['hook']>) => ({ ...(hook.tune?.leading && hook.tune.leading !== 1 && { leading: String(hook.tune.leading) }), ...(hook.tune?.colour && { colour: hook.tune.colour }), ...(hook.tune?.gradient && { gradient: hook.tune.gradient }) });

/** A written headline cleaned up the way hooks.md asks: sentence case, no full stop, no quotes or hashtags, ten words at most. */
export function tidyHeadline(text: string) {
  const words = text.replace(/#\w+/g, '').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim().replace(/[.]+$/, '').split(' ').filter(Boolean);
  if (words.length < 2) return '';
  const line = words.slice(0, HEADLINE_WORDS).join(' ');
  // Shouted text reads as spam: only the first letter is a capital unless it is a word of its own.
  return line === line.toUpperCase() ? line[0] + line.slice(1).toLowerCase() : line;
}

/** Puts a written headline on the clip as its own caption over the opening, in the hook look at the top of the frame. */
export function addHeadline(made: string, size: { width: number; height: number; duration: number }, style: ClipStyle, line: string) {
  const hook = style.hook;
  if (!hook || !made.includes('<canvas')) return made;
  const px = headlineSize(size), long = Math.min(HEADLINE_SECONDS, Math.max(1, size.duration - 0.6));
  const clip = `      <div id="cap-hook" class="clip" data-added="" data-start="0.15" data-duration="${long.toFixed(2)}" data-track-index="2" data-look="${hook.look}">
        <div id="cap-hook-t" data-added="" style="left:${Math.round(size.width * 0.065)}px;top:0px;width:${Math.round(size.width * 0.87)}px;z-index:50;font-size:${px}px;line-height:1.2;text-align:center">${line.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>
      </div>
`;
  const out = made.replace(/\n(\s*)<canvas/, `\n${clip}$1<canvas`);
  return dressSome(out, size, { ids: ['cap-hook'], place: hook.place, ...tuned(hook) });
}

/** Turns the opening captions into one animated headline: the same words, said at the same time, so nothing shows twice. */
/** `ends` is when the first sentence ends, from the words that were heard: the hook stops there when it can. */
export function hookHeadline(made: string, size: { width: number; height: number; duration: number }, style: ClipStyle, ends?: number) {
  const hook = style.hook;
  if (!hook) return made;
  const { clips, elements } = parse(made);
  const caps = clips.filter((c) => /^cap-/.test(c.id)).sort((a, b) => a.start - b.start);
  const text = (id: string) => (elements.find((e) => e.id === `${id}-t`)?.text ?? '').replaceAll('*', '').trim();
  const taken: typeof caps = [];
  let words = 0;
  for (const c of caps) {
    const n = text(c.id).split(/\s+/).filter(Boolean).length;
    if (taken.length && (c.start + c.duration > HOOK_SECONDS + 0.3 || words + n > HOOK_WORDS || (ends !== undefined && c.start >= ends - 0.05))) break;
    taken.push(c); words += n;
    // A hook ends with its sentence.
    if (/[.!?]$/.test(text(c.id)) && c.start + c.duration > 1.2) break;
  }
  if (!taken.length) return made;
  const [first] = taken, last = taken[taken.length - 1];
  let out = made;
  for (const c of taken.slice(1)) out = removeElement(out, c.id);
  out = setAttributes(out, first.id, { 'data-duration': (last.start + last.duration - first.start).toFixed(2) });
  out = dressSome(out, size, { ids: [first.id], look: hook.look, place: hook.place, text: taken.map((c) => text(c.id)).join(' ').replace(/[,;:]$/, ''), ...tuned(hook), ...(hook.motion && { motion: hook.motion }) });
  // A hook is a headline, set at its own modest size: small enough to leave the picture visible.
  out = setStyle(out, `${first.id}-t`, { 'font-size': `${headlineSize(size)}px` });
  return out;
}

/** The rest of the edit on a clip that is already cut and captioned. Returns what it did, one line each. */
export async function finish(root: string, style: ClipStyle): Promise<string[]> {
  const done: string[] = [];
  const index = await readFile(join(root, 'index.html'), 'utf8');
  const size = readRoot(index);
  // 1. The hook: a short written headline over the opening (the agent's, or one made by the rules in hooks.md), small and tight, shown a few seconds.
  const made = await readFile(join(root, CAPTIONS), 'utf8').catch(() => '');
  const clip = await readFile(join(root, 'production/clip.json'), 'utf8').then((t) => JSON.parse(t) as { headline?: string; hook?: string }, () => ({} as { headline?: string; hook?: string }));
  const line = tidyHeadline(clip.headline ?? '');
  if (style.hook && line) {
    await writeFile(join(root, CAPTIONS), addHeadline(made, size, style, line));
    done.push(`headline “${line}” in ${style.hook.look}`);
  } else if (style.hook) {
    // No written headline: the opening sentence itself, set as the headline, so nothing shows twice.
    const heard = await readFile(join(root, 'production/brain/words/clip.mp4.json'), 'utf8').then((t) => (JSON.parse(t).words ?? []) as { text: string; end: number }[]).catch(() => []);
    const first = Number(/data-media-start="([\d.]+)"/.exec(await readFile(join(root, 'compositions/cut.html'), 'utf8').catch(() => ''))?.[1] ?? 0);
    const ends = heard.map((w) => ({ ...w, end: w.end - first })).find((w) => /[.!?]$/.test(w.text) && w.end > 0.8 && w.end <= HOOK_SECONDS + 0.3)?.end;
    if (made) { await writeFile(join(root, CAPTIONS), hookHeadline(made, size, style, ends)); done.push(`hook headline in ${style.hook.look}`); }
  }
  // 2. The camera: every shot long enough to feel a move gets one, the first always, so the clip opens moving.
  const cutFile = join(root, 'compositions/cut.html');
  let cut = await readFile(cutFile, 'utf8');
  const shots = parse(cut).clips.filter((c) => /^cut-s\d+$/.test(c.id) && c.move !== undefined).sort((a, b) => a.start - b.start);
  let moved = 0;
  if (style.move !== 'static') for (const [i, s] of shots.entries()) if (i === 0 || s.duration >= 2.2) { cut = setMove(cut, s.id, i % 2 && style.move === 'push' ? 'pull' : style.move); moved++; }
  await writeFile(cutFile, cut);
  if (moved) done.push(`${moved} camera moves`);
  // 3. Transitions on one cut in `every`, never in the first second and a half, a whoosh under each.
  const cuts = shots.slice(1).map((s) => s.start).filter((t) => t > 1.5 && t < size.duration - 0.8);
  let n = 0;
  for (const [i, at] of cuts.entries()) {
    if ((i + 1) % style.every) continue;
    const effect = style.transitions[n % style.transitions.length];
    try {
      const before = readRoot(await readFile(join(root, 'index.html'), 'utf8')).sounds.length;
      const placed = await addEffect(root, { effect, at, by: 'agent', why: `${style.name} style: a transition on this cut` });
      let main = placed.index;
      if (style.whoosh && readRoot(main).sounds.length === before) main = (await placeSound(root, main, 'whoosh', Math.max(0, at - 0.15), 0.22)).source;
      await writeFile(join(root, EFFECTS_FILE), placed.effects);
      await writeFile(join(root, 'index.html'), main);
      n++;
    } catch { /* no room on this cut: the next one */ }
  }
  if (n) done.push(`${n} transitions`);
  // 4. A hit under the hook.
  if (style.boom) {
    const main = await readFile(join(root, 'index.html'), 'utf8');
    await writeFile(join(root, 'index.html'), (await placeSound(root, main, 'boom', 0.05, 0.5)).source);
    done.push('a boom under the hook');
  }
  return done;
}
