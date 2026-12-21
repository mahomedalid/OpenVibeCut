import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { alignToScript, applyWords, clean, DEFAULTS, engines, plan, type CaptionSettings } from './captions.ts';
import { FILLER, phrases, recogniseOnce, type Word } from './autocut.ts';
import { hasId, hostSlot, parse, readRoot, removeElement, setAttributes, setText } from './composition.ts';
import { FONT_CHOICES, isMotion, isStyle, RVCAP } from '../captions/catalogue.ts';
import { dependency } from './pkg.ts';

// Captions for any project: speech in the project's own video clips becomes timed text on its own track.
// Each caption is an ordinary clip with an ordinary text element, so the timeline, the inspector and the agent all edit it.

const STARTER = join(dirname(fileURLToPath(import.meta.url)), '../../templates/starter/assets');
export const FILE = 'compositions/captions.html';
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export interface Source { id: string; src: string; label: string; start: number; duration: number; trim: number; rate: number }
export interface Overview { sources: Source[]; captions: number; spoken: boolean; /** The style and animation of each caption. */ looks: Record<string, [look: string, motion: string]>; own: Record<string, Own>; place?: string }

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '../captions/styles.js');

/** Copies the caption drawing code and its free fonts into the project, and loads them. Returns the main file as it should read. */
async function prepare(root: string, index: string) {
  await mkdir(join(root, 'assets/fonts'), { recursive: true });
  for (const f of RVCAP.files) {
    const from = dependency(`${f.pkg === 'inter' ? '@fontsource-variable/inter' : `@fontsource/${f.pkg}`}/files/${f.file}`);
    await copyFile(from, join(root, 'assets/fonts', f.file), 1).catch((e) => { if (e.code !== 'EEXIST') throw e; });
  }
  await copyFile(join(STARTER, 'gsap.min.js'), join(root, 'assets/gsap.min.js'), 1).catch(() => {});
  await writeEngine(root);
  let out = index;
  // An older project may not load the animation library the captions use.
  if (!/gsap(\.min)?\.js/.test(out)) out = out.replace('</head>', '    <script src="assets/gsap.min.js"></script>\n  </head>');
  if (!out.includes('assets/rvcap.js')) out = out.replace('</head>', '    <script src="assets/rvcap.js"></script>\n  </head>');
  return out;
}
export const writeEngine = async (root: string) => writeFile(join(root, 'assets/rvcap.js'), `${await readFile(ENGINE, 'utf8')}\nwindow.RVCAP.loadFonts('assets/fonts');\n`);

/** The video clips in the project that carry sound, where they play and which part of the file they show. */
export async function sources(root: string): Promise<Source[]> {
  const out: Source[] = [];
  for (const file of ['index.html', ...(await readdir(join(root, 'compositions')).catch(() => [])).filter((f) => f.endsWith('.html') && f !== 'captions.html').map((f) => `compositions/${f}`)]) {
    const source = await readFile(join(root, file), 'utf8');
    for (const c of parse(source).clips) {
      if (c.footage?.kind !== 'video' || !c.footage.sound || !c.footage.src) continue;
      out.push({ id: c.id, src: c.footage.src, label: c.footage.src.split('/').pop()!, start: c.start, duration: c.duration, trim: c.footage.trim, rate: c.rate });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export async function overview(root: string): Promise<Overview> {
  const made = await readFile(join(root, FILE), 'utf8').catch(() => '');
  const cut = await readFile(join(root, 'compositions/cut.html'), 'utf8').catch(() => '');
  const looks = Object.fromEntries(dressed(made).map((c) => [c.id, [c.look, c.motion] as [string, string]]));
  return { sources: await sources(root), captions: parse(made).clips.length, spoken: parse(cut).elements.some((e) => e.spoken), looks, own: Object.fromEntries(dressed(made).map((c) => [c.id, c.own])) };
}

/** Each caption's id with the style, animation and word times written on it. */
const dressed = (made: string) => [...made.matchAll(/<div id="(cap-\d+)"([^>]*)>/g)].map(([, id, rest]) => {
  const get = (name: string) => new RegExp(` data-${name}="([^"]*)"`).exec(rest)?.[1];
  return { id, look: get('look') ?? '', motion: get('motion') ?? '', words: get('words'), own: Object.fromEntries(OWN.flatMap((k) => (get(k) ? [[k, get(k)!]] : []))) as Own };
});

/** Words as the file's own clock has them, moved onto the timeline: trimmed, started late and played faster or slower. */
export function onTimeline(words: Word[], s: Pick<Source, 'start' | 'duration' | 'trim' | 'rate'>): Word[] {
  const from = s.trim, to = s.trim + s.duration * s.rate;
  // A word belongs to the clip holding its middle, so one said across a cut is not written twice.
  return words.filter((w) => (w.start + w.end) / 2 >= from && (w.start + w.end) / 2 < to).map((w) => ({
    text: w.text,
    start: s.start + (Math.max(w.start, from) - from) / s.rate,
    end: s.start + (Math.min(w.end, to) - from) / s.rate,
  }));
}

/** What one caption can have of its own besides its style. */
const OWN = ['colour', 'base', 'spacing', 'font', 'leading', 'gradient'] as const;
export type Own = Partial<Record<(typeof OWN)[number], string>>;
type Spoken = { text: string; start: number; end: number; at?: number[]; look?: string; motion?: string; own?: Own };
type Size = { width: number; height: number; duration: number };

/** How far down the frame captions sit, in pixels, for the place the person chose. */
const topOf = ({ width: w, height: h }: Size, place: string, fontSize: number) => Math.round(h * ({ top: 0.2, middle: 0.46, low: h > w ? 0.66 : 0.78 }[place] ?? 0.66) - fontSize * 0.6);

/** The caption composition: one clip per phrase, each holding its words as plain editable text, drawn in its style on one canvas. */
export function compose(spoken: Spoken[], size: Size, settings: CaptionSettings, light: [number, number][] = []) {
  const { width: w, height: h } = size, st = settings.style, unit = Math.min(w, h) / 1080, px = (v: number) => Math.round(v * unit);
  const clips = spoken.map((p, i) => {
    const id = `cap-${String(i + 1).padStart(3, '0')}`;
    const text = st.letters === 'upper' ? p.text.toUpperCase() : st.letters === 'lower' ? p.text.toLowerCase() : p.text;
    const heard = p.at?.length ? ` data-words="${p.at.map((t) => Math.max(0, t - p.start).toFixed(2)).join(' ')}"` : '';
    // A very short caption is held a moment, but never into the next one.
    const length = Math.max(0.03, Math.min(Math.max(0.15, Math.min(p.end, size.duration) - p.start), (spoken[i + 1]?.start ?? Infinity) - p.start));
    // Quiet white words would vanish on a white screen, so a caption shown mostly over one is drawn dark.
    const middle = p.start + length / 2, dark = light.some(([from, to]) => middle >= from && middle < to);
    const look = p.look || st.look, motion = p.motion ?? st.motion;
    const own = Object.entries(p.own ?? {}).map(([k, v]) => ` data-${k}="${v}"`).join('');
    return `      <div id="${id}" class="clip" data-added="" data-start="${p.start.toFixed(2)}" data-duration="${length.toFixed(2)}" data-track-index="1" data-look="${look}"${motion ? ` data-motion="${motion}"` : ''}${own}${heard}${dark ? ' data-dark=""' : ''}>
        <div id="${id}-t" data-added="" style="left:${px(70)}px;top:${topOf(size, st.place, px(st.size))}px;width:${w - px(140)}px;z-index:50;font-size:${px(st.size)}px;line-height:1.2;text-align:center">${escape(text)}</div>
      </div>
`;
  }).join('');
  return `<template>
  <style>
    #caps { position:absolute; left:0; top:0; width:${w}px; height:${h}px; overflow:hidden; pointer-events:none; font-family:'Inter Variable',sans-serif; }
    #caps .clip { left:0; top:0; width:${w}px; height:${h}px; }
    #caps .clip div { position:absolute; box-sizing:border-box; -webkit-text-fill-color:transparent; }
    #caps canvas { position:absolute; left:0; top:0; width:${w}px; height:${h}px; z-index:60; }
  </style>
  <div id="root" data-composition-id="captions" data-width="${w}" data-height="${h}" style="position:absolute;inset:0">
    <div id="caps" data-captions="">
${clips}      <canvas width="${w}" height="${h}"></canvas>
    </div>
  </div>
  <script>window.RVCAP.mount('captions', ${size.duration});</script>
</template>
`;
}

/** When the cut shows a white screen behind a card. */
export const lightScreens = (cut: string) => [...cut.matchAll(/<div[^>]* data-start="([\d.]+)" data-duration="([\d.]+)"[^>]* data-light=""/g)].map((m): [number, number] => [Number(m[1]), Number(m[1]) + Number(m[2])]);

export interface Made { count: number; from: string[]; notes: string[] }

/** Recognises the speech in the project's clips and writes the captions track. Existing captions are kept unless `replace` is set. */
export async function generate(root: string, opts: { source?: string[]; replace?: boolean; settings?: unknown } = {}, listen = recogniseOnce): Promise<Made> {
  const settings = clean(opts.settings ?? DEFAULTS);
  const index = await readFile(join(root, 'index.html'), 'utf8');
  const size = readRoot(index);
  const made = await readFile(join(root, FILE), 'utf8').catch(() => '');
  if (made && !opts.replace) throw new Error('this video already has captions; replace them or edit them in the timeline');
  const all = await sources(root);
  const chosen = opts.source?.length ? all.filter((s) => opts.source!.includes(s.id) || opts.source!.includes(s.src)) : all;
  if (!chosen.length) throw new Error(all.length ? 'none of those clips was found' : 'add a video with sound first: captions come from the speech in your clips');
  const notes: string[] = [];
  // A recogniser that is missing or not allowed to download is reported before any work starts.
  if (listen === recogniseOnce) plan(settings, await engines());
  const heard = new Map<string, Word[]>();
  const words: Word[] = [];
  for (const s of chosen) {
    if (!heard.has(s.src)) {
      let w = await listen(join(root, s.src), settings);
      if (settings.script.trim() && chosen.length === 1) { const a = alignToScript(w, settings.script); w = a.words; notes.push(...a.notes); }
      const b = applyWords(w, settings.words);
      heard.set(s.src, b.words);
      notes.push(...b.notes);
    }
    words.push(...onTimeline(heard.get(s.src)!, s).filter((w) => !settings.cuts.fillers || !FILLER.test(w.text)));
  }
  if (!words.length) throw new Error('no speech was found in those clips');
  const spoken = phrases(words.sort((a, b) => a.start - b.start), { words: settings.style.words, chars: settings.style.chars, punctuation: settings.style.punctuation, hold: settings.timing.hold })
    .map((p) => ({ ...p, at: words.filter((w) => w.start >= p.start - 0.001 && w.start < p.end - 0.001).map((w) => w.start), start: Math.max(0, p.start - (settings.timing.lead - 0.02)) }));
  await mkdir(join(root, 'compositions'), { recursive: true });
  await writeFile(join(root, FILE), compose(spoken, size, settings, await light(root)));
  let next = await prepare(root, index);
  if (!hasId(next, 'captions')) {
    const { at, indent } = hostSlot(next);
    const host = `${indent}<div id="captions" data-composition-id="captions" data-composition-src="${FILE}" data-start="0" data-duration="${size.duration}" data-track-index="3" data-track-kind="captions" data-width="${size.width}" data-height="${size.height}"></div>\n`;
    next = next.slice(0, at) + host + next.slice(at);
  }
  if (next !== index) await writeFile(join(root, 'index.html'), next);
  await mkdir(join(root, 'production'), { recursive: true });
  await writeFile(join(root, 'production/captions.json'), JSON.stringify(settings, null, 2));
  return { count: spoken.length, from: [...new Set(chosen.map((s) => s.label))], notes };
}

/** The same words at the same times in another look, so nothing the person fixed is lost. */
export function restyle(made: string, size: Size, settings: CaptionSettings, light: [number, number][] = []) {
  const { clips, elements } = parse(made);
  const old = new Map(dressed(made).map((c) => [c.id, c]));
  const spoken = [...clips].sort((a, b) => a.start - b.start).flatMap((c) => {
    const text = elements.find((e) => e.clip === c.id && e.text)?.text;
    return text ? [{ text, own: old.get(c.id)?.own, start: c.start, end: c.start + c.duration, at: old.get(c.id)?.words?.split(' ').map((t) => c.start + Number(t)) }] : [];
  });
  return compose(spoken, size, settings, light);
}

export interface Dress extends Own { ids: string[]; look?: string; motion?: string; place?: string; text?: string }

/** Some captions given their own style, animation, place or words; the rest stay as they are. */
/** Removes every caption but these: for a style that puts words on screen only now and then. */
export function keepOnly(made: string, ids: string[]) {
  const all = parse(made).clips.map((c) => c.id).filter((id) => /^cap-/.test(id));
  const missing = ids.filter((id) => !all.includes(id));
  if (missing.length) throw new Error(`no caption "${missing[0]}"`);
  return all.filter((id) => !ids.includes(id)).reduce((out, id) => removeElement(out, id), made);
}

/** Lights up the chosen words ("cap-002" to "Premiere Pro") and stops every other caption lighting words by itself. */
export function highlight(made: string, picks: Record<string, string>) {
  const { clips, elements } = parse(made);
  const all = clips.map((c) => c.id).filter((id) => /^cap-/.test(id));
  const missing = Object.keys(picks).find((id) => !all.includes(id));
  if (missing) throw new Error(`no caption "${missing}"`);
  const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, '');
  let out = made;
  for (const id of all) {
    const old = elements.find((e) => e.id === `${id}-t`)?.text ?? '', words = old.replaceAll('*', '').split(' ');
    const wanted = (picks[id] ?? '').split(/\s+/).map(bare).filter(Boolean);
    if (wanted.length) {
      const at = words.findIndex((_, i) => wanted.every((w, n) => bare(words[i + n] ?? '') === w));
      if (at < 0) throw new Error(`"${picks[id]}" is not in ${id}: "${words.join(' ')}"`);
      words[at] = `*${words[at]}`;
      words[at + wanted.length - 1] += '*';
    }
    const next = words.join(' ');
    if (next !== old) out = setText(out, `${id}-t`, next);
    out = setAttributes(out, id, { 'data-pick': 'on' });
  }
  return out;
}

export function dressSome(made: string, size: Size, wanted: Dress) {
  const { ids, look, motion, place, text } = wanted;
  if (look !== undefined && !isStyle(look)) throw new Error(`no caption style called "${look}"`);
  if (motion !== undefined && !isMotion(motion)) throw new Error(`no caption animation called "${motion}"`);
  if (place !== undefined && !['top', 'middle', 'low'].includes(place)) throw new Error('place is top, middle or low');
  // An empty value goes back to the style's own.
  for (const k of ['colour', 'base', 'gradient'] as const) if (wanted[k] && !/^#[0-9a-f]{6}$/i.test(wanted[k])) throw new Error(`${k} is a colour like #ffcc1a`);
  if (wanted.spacing && !(Number(wanted.spacing) >= -0.1 && Number(wanted.spacing) <= 0.4)) throw new Error('letter spacing is between -0.1 and 0.4');
  if (wanted.leading && !(Number(wanted.leading) >= 0.5 && Number(wanted.leading) <= 2)) throw new Error('line height is between 0.5 and 2 (1 is as the style was drawn)');
  if (wanted.font && !FONT_CHOICES.some(([f]) => f === wanted.font)) throw new Error(`font is one of: ${FONT_CHOICES.map(([f]) => f).filter(Boolean).join(', ')}`);
  const own = Object.fromEntries(OWN.flatMap((k) => (wanted[k] === undefined ? [] : [[`data-${k}`, wanted[k]]])));
  const here = new Map(parse(made).elements.map((e) => [e.id, e]));
  let out = made;
  for (const id of ids) {
    const element = here.get(`${id}-t`);
    if (!element) throw new Error(`no caption "${id}"`);
    const set = { ...own, ...(look !== undefined && { 'data-look': look }), ...(motion !== undefined && { 'data-motion': motion }) };
    if (Object.keys(set).length) out = setAttributes(out, id, set);
    if (place) {
      // A new place starts from there, whatever it was dragged to before.
      const { translate: _, ...rest } = element.style;
      const style = { ...rest, top: `${topOf(size, place, parseFloat(element.style['font-size']) || 84)}px` };
      out = setAttributes(out, `${id}-t`, { style: Object.entries(style).map(([k, v]) => `${k}:${v}`).join(';') });
    }
    // New words no longer line up with the times that were heard.
    if (text !== undefined) out = setText(out, `${id}-t`, text);
  }
  return out;
}

/** The captions of a project made current: older files are rewritten once so styles can be applied to them. */
export async function current(root: string, settings: CaptionSettings) {
  const made = await readFile(join(root, FILE), 'utf8').catch(() => { throw new Error('make the captions first'); });
  const index = await readFile(join(root, 'index.html'), 'utf8');
  const next = await prepare(root, index);
  if (next !== index) await writeFile(join(root, 'index.html'), next);
  const size = readRoot(index);
  return { made, size, source: made.includes('RVCAP.mount') ? made : restyle(made, size, settings, await light(root)) };
}
export const light = async (root: string) => lightScreens((await Promise.all(['cut', 'motion'].map((n) => readFile(join(root, `compositions/${n}.html`), 'utf8').catch(() => '')))).join('\n'));

/** Takes the captions track out of the project. */
export async function clear(root: string) {
  const index = await readFile(join(root, 'index.html'), 'utf8');
  await rm(join(root, FILE), { force: true });
  const host = /[ \t]*<div id="captions"[^>]*><\/div>\n?/.exec(index);
  if (host) await writeFile(join(root, 'index.html'), index.replace(host[0], ''));
}
