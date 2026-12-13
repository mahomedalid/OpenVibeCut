// "/" effects in a video: they live in compositions/effects.html as ordinary clips, so trimming, cutting,
// undo and export treat them like everything else. Effects that go around the person get a cut-out of just
// the stretch of footage they cover, made on this computer.
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { city, clash, effect, type Effect } from '../effects/catalogue.ts';
import { copyInto } from './brandAssets.ts';
import * as comp from './composition.ts';
import { clean as cleanContext } from './context.ts';
import { soundFile } from './sfx.ts';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
/** The project's copy of the engine: the backgrounds, then what draws everything. */
const ENGINE = ['src/effects/backgrounds.js', 'src/effects/more.js', 'src/effects/around.js', 'src/effects/pack.js', 'src/effects/paper.js', 'src/effects/runtime.js'].map((f) => join(ROOT, f));
const FILE = 'compositions/effects.html';
/** Effects that go around or behind the person. Kept in step with the runtime's own list. */
export const CUTOUT = new Set(['depth-room', 'folder-around', 'spotlight', 'behind-text', 'glass-widgets', 'orbit', 'silk-ribbon', 'colour-pop', 'sticker', 'paper-world', 'wall-captions', 'disappear', 'dolly-zoom', 'frame-breakout', 'phone-breakout', 'echo-clones', 'words-behind', 'pop-3d', 'word-ring', 'screens', 'comment-rise', 'doodles', 'voice-aura', 'glass-chart', 'big-number', 'fine-bars', 'before-after', 'window-light', 'quote-behind']);
/**
 * Effects that show other moments than the one playing get them as one sheet of frames, made from the footage:
 * stills from across the video, the seconds before the effect, one frozen frame, or the person a beat behind.
 */
/** Transitions that move the shot before against the shot after: they start on the cut and need its last frame. */
const OVER_CUT = ['tr-paper-tear', 'tr-paper-drop', 'tr-paper-strips', 'tr-slide-in', 'tr-slide-out', 'tr-push-up', 'tr-split-doors'];
const CAROUSELS = ['coverflow', 'arc-carousel', 'tilted-trio', 'drum-roll', 'rising-column', 'collage-open', 'stack-burst', 'triple-panels'];
export const REEL: Record<string, 'moments' | 'before' | 'shot' | 'trail' | 'prev'> = { ...Object.fromEntries([...OVER_CUT.map((id) => [id, 'prev' as const]), ...CAROUSELS.map((id) => [id, 'moments' as const])]), 'spin-ring': 'moments', 'gallery-wall': 'moments', 'slice-in': 'moments', 'tape-rewind': 'before', snapshot: 'shot', 'echo-clones': 'trail' };
/** Effects made from the footage right under them, so they stay within one clip of it. */
const onTake = (id: string) => CUTOUT.has(id) || REEL[id] === 'before' || REEL[id] === 'shot';

let atlas: Promise<string> | undefined;
/** Country shapes for the globe, from Natural Earth (public domain), as plain longitude and latitude rings. */
export const worldScript = () => (atlas ??= readFile(require.resolve('world-atlas/countries-50m.json'), 'utf8').then((raw) => {
  const topo = JSON.parse(raw) as { transform: { scale: number[]; translate: number[] }; arcs: number[][][]; objects: { countries: { geometries: { type: string; arcs: any }[] } } };
  const { scale, translate } = topo.transform;
  const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [+(x * scale[0] + translate[0]).toFixed(2), +(y * scale[1] + translate[1]).toFixed(2)]; }); });
  const ring = (ids: number[]) => ids.flatMap((i, n) => { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; return n ? a.slice(1) : a; });
  const rings = topo.objects.countries.geometries.flatMap((g) => ((g.type === 'Polygon' ? g.arcs : g.type === 'MultiPolygon' ? g.arcs.flat() : []) as number[][]).map(ring));
  return `window.RVFX_WORLD=${JSON.stringify(rings)};`;
}));

/** What the person saved about themselves, in the shape cards use. Their photo is copied into the project. */
export async function profile(root: string) {
  const home = dirname(resolve(root));
  const saved = cleanContext(await readFile(join(home, '.context.json'), 'utf8').then(JSON.parse).catch(() => undefined));
  const brand = saved.mode === 'brand';
  const handle = (saved.creator.handle || saved.socials.instagram || '').trim().replace(/^https?:\/\/(www\.)?[^/]+\//, '').replace(/[/?].*$/, '').replace(/^@/, '');
  let photo = '';
  // A brand without a face of its own uses its logo.
  const file = saved.creator.photo || (brand ? saved.brand.assets.find((a) => a.role === 'logo')?.file : '');
  if (file) {
    const asset = { file, role: 'image' as const, label: 'Profile photo' };
    await copyInto(home, root, [asset]);
    if (existsSync(join(root, 'assets/brand', asset.file))) photo = `assets/brand/${asset.file}`;
  }
  return { username: handle, name: (brand ? saved.brand.name : saved.creator.name).trim(), bio: (brand ? saved.brand.tagline : saved.creator.role).trim(), photo };
}

const ASSET = /^assets\/[\w.\- /]+\.(png|jpe?g|webp|gif|svg)$/i;
const VIDEO = /^assets\/[^"<>]+\.(mp4|mov|webm|m4v)$/i;
const moving = (v: unknown) => typeof v === 'string' && VIDEO.test(v) && !v.includes('..');
const picture = (v: unknown) => (typeof v === 'string' && ASSET.test(v) && !v.includes('..') ? v : '');
const line = (v: unknown, max = 140) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max) : '');

/** Only what an effect can show, in the right shapes. */
export function cleanContent(spec: Effect, raw: unknown): Record<string, unknown> {
  const given = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, out: Record<string, unknown> = {};
  for (const f of spec.fields) {
    const v = given[f.key];
    if (v === undefined) continue;
    if (f.kind === 'lines') { const list = (Array.isArray(v) ? v : String(v).split('\n')).map((x) => line(x, 80)).filter(Boolean).slice(0, f.max ?? 6); if (list.length) out[f.key] = list; }
    else if (f.kind === 'city') { const found = city(v); if (found) out[f.key] = found; else if (line(v)) throw new Error(`"${line(v, 40)}" is not in the city list; give {"name","lat","lon"}`); }
    else if (f.kind === 'image') { if (picture(v)) out[f.key] = picture(v); }
    else if (f.kind === 'images') { const list = (Array.isArray(v) ? v : []).map((x) => (f.any && moving(x) ? String(x) : picture(x))).filter(Boolean).slice(0, f.max ?? 8); if (list.length) out[f.key] = list; }
    else if (f.kind === 'colour') { if (/^#[0-9a-f]{6}$/i.test(line(v))) out[f.key] = line(v).toLowerCase(); }
    else if (f.kind === 'hue') { const n = Number(v); if (v !== '' && Number.isFinite(n)) out[f.key] = ((n % 360) + 360) % 360; }
    else if (line(v)) out[f.key] = line(v);
  }
  if (Array.isArray(given.at)) out.at = given.at.map(Number).filter((n) => Number.isFinite(n) && n >= 0).slice(0, 6);
  return out;
}

/** What an effect still needs before the video can honestly be exported. */
export const missing = (spec: Effect, content: Record<string, unknown>) => (spec.needs ?? []).filter((key) => content[key] === undefined).map((key) => spec.fields.find((f) => f.key === key)!.label);

const read = (root: string, file: string) => readFile(join(root, file), 'utf8').catch(() => '');
async function write(root: string, file: string, content: string) {
  await mkdir(dirname(join(root, file)), { recursive: true });
  await writeFile(join(root, `${file}.tmp`), content);
  await rename(join(root, `${file}.tmp`), join(root, file));
}

const blank = (w: number, h: number, duration: number) => `<template>
  <style>
    #effects-q { position:absolute; left:0; top:0; width:${w}px; height:${h}px; overflow:hidden; }
    #effects-q .clip, #effects-q canvas, #effects-q video { position:absolute; left:0; top:0; width:${w}px; height:${h}px; }
    #effects-q video, #effects-q img { opacity:0; }
    #effects-q img { position:absolute; left:0; top:0; width:2px; height:2px; }
  </style>
  <div id="root" data-composition-id="effects" data-width="${w}" data-height="${h}" style="position:absolute;inset:0">
    <div id="effects-q">
    </div>
  </div>
  <script>window.RVFX.mount('effects', ${duration});</script>
</template>
`;

/** The main file with the effects layer on it: the engine loaded, and the layer straight above the cut. */
function host(index: string, globe: boolean) {
  let out = index;
  const script = (src: string) => { if (!out.includes(`src="${src}"`)) out = out.replace('</head>', `  <script src="${src}"></script>\n  </head>`); };
  script('assets/rvfx.js');
  if (globe) script('assets/rvfx-world.js');
  // B-roll is brought to the front of the footage with z-index; kept inside the footage, so effects still play over it.
  if (!out.includes('#cut{isolation:isolate}')) out = out.replace('</head>', '  <style>#cut{isolation:isolate}</style>\n  </head>');
  if (comp.hasId(out, 'effects')) return out;
  const { duration, width, height } = comp.readRoot(out);
  const used = [...out.matchAll(/data-track-index="(\d+)"/g)].map((m) => Number(m[1])).filter((n) => n < 20);
  const element = `      <div id="effects" data-composition-id="effects" data-composition-src="compositions/effects.html" data-start="0" data-duration="${duration}" data-track-index="${Math.max(1, ...used) + 1}" data-track-kind="graphics" data-width="${width}" data-height="${height}"></div>\n`;
  const cut = /^[ \t]*<div id="cut"[^\n]*<\/div>\n/m.exec(out);
  const at = cut ? cut.index + cut[0].length : comp.hostSlot(out).at;
  return out.slice(0, at) + element + out.slice(at);
}

export const writeEngine = async (root: string) => writeFile(join(root, 'assets/rvfx.js'), (await Promise.all(ENGINE.map((f) => readFile(f, 'utf8')))).join('\n'));

/** The faces the paper effects are set in, copied beside the video so an export has them. */
async function addFonts(root: string) {
  await mkdir(join(root, 'assets/fonts'), { recursive: true });
  const faces = [['Instrument Serif', 'instrument-serif', 400], ['Roboto Condensed', 'roboto-condensed', 500], ['Roboto Condensed', 'roboto-condensed', 700]] as const;
  return (await Promise.all(faces.map(async ([family, pkg, weight]) => {
    const file = `${pkg}-latin-${weight}-normal.woff2`;
    await copyFile(join(ROOT, 'node_modules/@fontsource', pkg, 'files', file), join(root, 'assets/fonts', file));
    return `@font-face{font-family:'${family}';font-weight:${weight};src:url('assets/fonts/${file}') format('woff2')}`;
  }))).join('');
}

/** Copies the engine into the project, and loads it. Returns the main file as it should read. */
export async function prepareProject(root: string, index: string, globe: boolean) {
  await mkdir(join(root, 'assets'), { recursive: true });
  await writeEngine(root);
  const face = await addFonts(root);
  if (!index.includes('data-rvfx-fonts')) index = index.replace('</head>', `  <style data-rvfx-fonts>${face}</style>\n  </head>`);
  if (globe && !existsSync(join(root, 'assets/rvfx-world.js'))) await writeFile(join(root, 'assets/rvfx-world.js'), await worldScript());
  return host(index, globe);
}

/** The takes of the cut, in order. */
async function takes(root: string) {
  const source = await read(root, 'compositions/cut.html');
  return source ? comp.parse(source).clips.filter((c) => c.footage).sort((a, b) => a.start - b.start) : [];
}
const takeAt = <T extends { start: number; duration: number }>(list: T[], at: number) => list.find((c) => at >= c.start - 1e-3 && at < c.start + c.duration - 1e-3);

/** The words being said around a moment, from the captions. */
async function spoken(root: string, from: number, to: number) {
  const source = await read(root, 'compositions/captions.html');
  if (!source) return [];
  const { clips, elements } = comp.parse(source);
  return clips.filter((c) => c.start < to && c.start + c.duration > from).sort((a, b) => a.start - b.start)
    .map((c) => elements.find((e) => e.clip === c.id && e.text)?.text?.replace(/[|\s]+/g, ' ').trim() ?? '').filter(Boolean);
}

const clipsOf = (source: string) => (source ? comp.parse(source).clips.filter((c) => c.effect) : []);
const r = (n: number) => String(Math.round(n * 1000) / 1000);
const attr = (v: string) => v.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** The pictures an effect draws, as elements inside its clip so the export loads them first. */
const images = (content: Record<string, unknown>, id: string) => [
  content.photo ? `<img data-role="photo" src="${attr(String(content.photo))}" alt="">` : '',
  ...(Array.isArray(content.images) ? content.images : []).map((src) => (moving(src) ? `<img data-role="item" data-video="${attr(String(src))}" data-wait="${id}" alt="">` : `<img data-role="item" src="${attr(String(src))}" alt="">`)),
  content.plate ? `<img data-role="plate" src="${attr(String(content.plate))}" alt="">` : '',
].join('');

export interface Add { effect: string; at: number; length?: number; content?: unknown; strength?: number; point?: [number, number]; by?: 'you' | 'agent'; why?: string }

/** The cut a transition asked for near `at` belongs on. */
async function cutNear(root: string, at: number) {
  const cuts = (await takes(root)).map((t) => t.start).filter((t) => t > 0.2);
  const best = cuts.sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
  if (best === undefined || Math.abs(best - at) > 1.5) throw new Error('a transition goes on a cut, and there is none near there');
  return best;
}

/** The two files with one more effect in them. Nothing is written but the engine. */
export async function add(root: string, wanted: Add) {
  const spec = effect(String(wanted.effect));
  const index = await read(root, 'index.html');
  const { duration, width, height } = comp.readRoot(index);
  // The empty layer is written first, so undoing the first effect leaves a layer with nothing on it.
  if (!(await read(root, FILE))) await write(root, FILE, blank(width, height, duration));
  const source = await read(root, FILE);
  const others = clipsOf(source).filter((c) => clash(spec.id, c.effect!.name));
  const cut = spec.group === 'Transitions' ? await cutNear(root, Number(wanted.at)) : undefined;
  let start = cut ?? Number(wanted.at);
  if (!Number.isFinite(start) || start < 0 || start >= duration) throw new Error('that time is outside the video');
  if (others.some((c) => c.start < start + 1e-3 && c.start + c.duration > start + 1e-3)) throw new Error('there is already an effect there; move the playhead or remove it first');
  // The room it may use: the whole video, or one take for an effect that cuts you out, less the effects either side.
  let low = 0, high = duration;
  if (onTake(spec.id)) {
    const take = takeAt(await takes(root), start);
    if (!take?.footage || take.footage.kind !== 'video') throw new Error('put a video clip of yourself there first: this effect is made from you on screen');
    low = take.start; high = Math.min(duration, take.start + take.duration);
  }
  for (const c of others) { if (c.start > start) high = Math.min(high, c.start); else low = Math.max(low, c.start + c.duration); }
  const length = cut !== undefined ? Math.min(1.2, Math.max(0.2, Number(wanted.length) || spec.seconds)) : Math.min(30, Math.max(1.5, Number(wanted.length) || spec.seconds));
  // Near the end of its room it starts a little earlier, so it still plays in full.
  // A transition sits on its cut: across the middle of it, or starting on it when it needs the shot before.
  start = cut !== undefined ? Math.max(0, OVER_CUT.includes(spec.id) ? cut : cut - length / 2) : Math.max(low, Math.min(start, high - length));
  const end = Math.min(high, start + length);
  if (end - start < (cut !== undefined ? 0.15 : 1)) throw new Error('there is not enough room for an effect there');

  const own: Record<string, unknown> = {};
  if (spec.fields.some((f) => f.profile)) {
    const me = await profile(root);
    for (const f of spec.fields) if (f.profile && me[f.key as keyof typeof me]) own[f.key] = me[f.key as keyof typeof me];
  }
  const said = await spoken(root, start, end);
  if (spec.id === 'word-zoom' || spec.id === 'words-behind') { const words = said[0]?.split(' ').slice(0, 2).join(' ').replace(/[^\p{L}\p{N} ]/gu, ''); if (words) own.word = words; }
  if (spec.id === 'behind-text') { const word = said.join(' ').split(' ').map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).sort((a, b) => b.length - a.length)[0]; if (word) own.word = word; }
  if ((spec.id === 'wall-captions' || spec.id === 'quote-behind') && said.length) own.lines = said.slice(0, 3);
  if (spec.id === 'word-ring') { const words = said.join(' ').split(' ').slice(0, 4).join(' ').replace(/[^\p{L}\p{M}\p{N} ]/gu, '').trim(); if (words) own.word = words; }
  const content = cleanContent(spec, { ...own, ...(wanted.content as object) });

  let n = 1;
  while (source.includes(`id="fx-${n}"`)) n++;
  const id = `fx-${n}`;
  const strength = Math.min(1, Math.max(0, Number.isFinite(Number(wanted.strength)) ? Number(wanted.strength) : 0.7));
  const point = wanted.point?.map((v) => Math.min(1, Math.max(0, Number(v))));
  // What the person marked to stay in front of them holds for every effect that cuts them out.
  const marked = CUTOUT.has(spec.id) ? /data-keep="([^"]+)"/.exec(source)?.[1] : undefined;
  const sounds = (spec.sounds ?? []).filter(([, at]) => at < end - start);
  const extra = `${marked ? ` data-keep="${marked}"` : ''}${REEL[spec.id] ? ' data-needs-reel=""' : ''}${sounds.length ? ` data-sounds-at="${r(start)}"` : ''}`;
  const clip = `      <div id="${id}" class="clip" data-added="" data-start="${r(start)}" data-duration="${r(end - start)}" data-track-index="${spec.group === 'Backgrounds' ? 3 : 1}" data-effect="${spec.id}" data-strength="${r(strength)}" data-by="${wanted.by === 'agent' ? 'agent' : 'you'}" data-why="${attr(line(wanted.why))}"${point?.length === 2 ? ` data-point="${point.map(r).join(' ')}"` : ''}${CUTOUT.has(spec.id) ? ' data-needs-cutout=""' : ''}${extra} data-content="${attr(JSON.stringify(content))}"><canvas width="${width}" height="${height}"></canvas>${images(content, id)}</div>\n`;
  const close = source.indexOf('\n  </div>\n  <script>'), end_ = source.lastIndexOf('</div>', close);
  // A background goes first in the layer, so cards that share its time are painted over it.
  const open = '<div id="effects-q">\n', first = source.indexOf(open) + open.length;
  const updated = spec.group === 'Backgrounds' ? source.slice(0, first) + clip + source.slice(first) : source.slice(0, end_).replace(/[ \t]*$/, '') + clip + '    ' + source.slice(end_);
  let main = await prepareProject(root, index, spec.id === 'flight-map');
  for (const [kind, at] of sounds) {
    const { src, seconds } = await soundFile(root, kind);
    main = comp.addSound(main, { id: `sfx-${id}-${kind}`, src, start: start + at, duration: seconds, volume: 0.6 });
  }
  return { id, spec, before: source, effects: updated, indexBefore: index, index: main, missing: missing(spec, content) };
}

const soundsOf = (index: string, id: string) => comp.readRoot(index).sounds.filter((s) => s.id.startsWith(`sfx-${id}-`));
/** The main file without the sounds that came with an effect. */
export const unsound = (index: string, id: string) => soundsOf(index, id).reduce((out, s) => comp.removeSound(out, s.id), index);

/** What to write when an effect changes how many layers the main file needs: nothing else. */
export const EFFECTS_FILE = FILE;
/** Effects that cannot be exported yet. */
export async function unfinished(root: string) {
  return clipsOf(await read(root, FILE)).filter((c) => c.effect!.cutout === 'preparing').map((c) => effect(c.effect!.name).name);
}

/** The effects file with one effect changed. */
export function change(source: string, id: string, what: { content?: unknown; strength?: number; keep?: unknown }) {
  const clip = clipsOf(source).find((c) => c.id === id);
  if (!clip?.effect) throw new Error(`no effect "${id}"`);
  const spec = effect(clip.effect.name);
  let out = source;
  if (what.keep !== undefined) {
    const boxes = (Array.isArray(what.keep) ? what.keep : []).slice(0, 4)
      .map((b) => (Array.isArray(b) ? b.map((n) => Math.min(1, Math.max(0, Number(n) || 0))) : []))
      .filter((b) => b.length === 4 && b[2] > 0.01 && b[3] > 0.01);
    const value = boxes.map((b) => b.map(r).join(' ')).join(';');
    for (const c of clipsOf(out)) if (CUTOUT.has(c.effect!.name)) out = comp.setAttributes(out, c.id, { 'data-keep': value });
  }
  if (what.strength !== undefined) out = comp.setAttributes(out, id, { 'data-strength': r(Math.min(1, Math.max(0, Number(what.strength) || 0))) });
  if (what.content !== undefined) {
    // What is sent replaces what was there, field by field; an emptied field is cleared.
    const given = what.content as Record<string, unknown>, kept = Object.fromEntries(Object.entries(clip.effect.content).filter(([k]) => !(k in given)));
    const content = cleanContent(spec, { ...kept, ...given });
    // The empty-room picture made from the footage stays unless the person gave their own.
    out = comp.setAttributes(out, id, { 'data-content': JSON.stringify(content) });
    const start = out.indexOf('<canvas', out.indexOf(`id="${id}"`)), end = out.indexOf('</div>', start);
    const canvas = out.slice(start, out.indexOf('</canvas>', start) + 9);
    const rough = /<img data-role="plate" data-rough[^>]*>/.exec(out.slice(start, end))?.[0] ?? '';
    const reel = /<img data-role="reel"[^>]*>/.exec(out.slice(start, end))?.[0] ?? '';
    out = out.slice(0, start) + canvas + images(content, id) + (content.plate ? '' : rough) + reel + out.slice(end);
  }
  return out;
}

export function remove(source: string, id: string) {
  if (!clipsOf(source).some((c) => c.id === id)) throw new Error(`no effect "${id}"`);
  return comp.removeClip(source, id);
}

// ---- Cut-outs ----

const exec = promisify(execFile);
/** Every program starts hidden: on Windows each one would otherwise flash a console window. */
const run = ((file: string, args: string[], options?: object) => exec(file, args, { windowsHide: true, ...options })) as unknown as typeof exec;
const ffmpeg = () => require('ffmpeg-static') as string;

/** Transparent video needs the decoder named, or its alpha is dropped. */
const VP9 = ['-c:v', 'libvpx-vp9'];
async function head(file: string, decode = VP9) {
  const W = 180, H = 320;
  const { stdout } = await run(ffmpeg(), ['-v', 'error', ...decode, '-i', file, '-vf', `fps=10,alphaextract,scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { encoding: 'buffer', maxBuffer: 1 << 28 });
  const frames: number[][] = [];
  let last = [0.5, 0.25, 0.3];
  for (let f = 0; f + W * H <= stdout.length; f += W * H) {
    const on = (x: number, y: number) => stdout[f + y * W + x] > 128;
    let top = 0;
    for (; top < H; top++) { let n = 0; for (let x = 0; x < W; x++) if (on(x, top)) n++; if (n >= 4) break; }
    let sum = 0, count = 0, min = W, max = 0;
    for (let y = top; y < Math.min(H, top + 36); y++) for (let x = 0; x < W; x++) if (on(x, y)) { sum += x; count++; min = Math.min(min, x); max = Math.max(max, x); }
    if (count) last = [sum / count / W, top / H, (max - min) / W];
    frames.push(last);
  }
  // Smoothed, so cards do not jitter with the mask.
  return frames.map((_, i) => [0, 1, 2].map((k) => { const near = frames.slice(Math.max(0, i - 3), i + 4); return +(near.reduce((a, b) => a + b[k], 0) / near.length).toFixed(3); }));
}

/** A rough picture of the room with nobody in it: real background where the person ever moved aside, a guess elsewhere. */
async function plate(video: string, cut: string, target: string, decode = VP9) {
  const W = 360, H = 640, grow = Array(6).fill('dilation').join(',');
  const raw = async (args: string[]) => (await run(ffmpeg(), ['-v', 'error', ...args, '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 29 })).stdout;
  const rgb = await raw(['-i', video, '-vf', `fps=5,scale=${W}:${H}`, '-pix_fmt', 'rgb24']);
  const alpha = await raw([...decode, '-i', cut, '-vf', `fps=5,alphaextract,scale=${W}:${H},${grow}`, '-pix_fmt', 'gray']);
  const n = Math.min(Math.floor(rgb.length / (W * H * 3)), Math.floor(alpha.length / (W * H)));
  const out = Buffer.alloc(W * H * 3), known = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p++) for (let f = 0; f < n; f++) if (alpha[f * W * H + p] < 20) { rgb.copy(out, p * 3, (f * W * H + p) * 3, (f * W * H + p) * 3 + 3); known[p] = 1; break; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    if (known[p]) continue;
    let l = x, right = x;
    while (l >= 0 && !known[y * W + l]) l--;
    while (right < W && !known[y * W + right]) right++;
    for (let c = 0; c < 3; c++) {
      const a = l >= 0 ? out[(y * W + l) * 3 + c] : null, b = right < W ? out[(y * W + right) * 3 + c] : null;
      out[p * 3 + c] = a === null ? b ?? 90 : b === null ? a : a + ((b - a) * (x - l)) / (right - l);
    }
  }
  await writeFile(`${target}.raw`, out);
  const size = await run(require('@ffprobe-installer/ffprobe').path, ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', video]);
  const [vw, vh] = size.stdout.trim().split(',').map(Number);
  await run(ffmpeg(), ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', `${target}.raw`, '-vf', `scale=${vw}:${vh}`, '-frames:v', '1', '-q:v', '3', target]);
  await rm(`${target}.raw`);
}

const making = new Map<string, Promise<void>>();
let queue: Promise<unknown> = Promise.resolve();
export type Cutter = (input: string, output: string) => Promise<void>;
const cutPerson: Cutter = async (input, output) => {
  await run(process.execPath, [join(ROOT, 'node_modules/hyperframes/bin/hyperframes.mjs'), 'remove-background', input, '-o', output, '--json'], {
    maxBuffer: 1 << 24, timeout: 45 * 60_000,
    env: { ...process.env, DO_NOT_TRACK: '1', HYPERFRAMES_NO_TELEMETRY: '1', HYPERFRAMES_FFMPEG_PATH: ffmpeg(), HYPERFRAMES_FFPROBE_PATH: require('@ffprobe-installer/ffprobe').path, PATH: `${dirname(ffmpeg())}:${dirname(require('@ffprobe-installer/ffprobe').path)}:${process.env.PATH}` },
  });
};

/** Whether a command that is still running holds this lock. One left behind by a stopped command is ignored. */
export async function held(lock: string) {
  const age = Date.now() - (await stat(lock).then((s) => s.mtimeMs, () => 0));
  if (age >= 45 * 60_000) return false;
  const pid = Number(await readFile(lock, 'utf8').catch(() => ''));
  // A lock just made may not have its number written yet.
  if (!pid) return age < 10_000;
  try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; }
}

/** Makes (once) the cut-out of one stretch of a take. Two cut-outs never run at the same time. */
async function cutout(root: string, src: string, from: number, to: number, cutter: Cutter) {
  const info = await stat(join(root, src));
  const key = createHash('sha1').update(`${src} ${info.size} ${info.mtimeMs} ${from.toFixed(2)} ${to.toFixed(2)}`).digest('hex').slice(0, 12);
  const folder = join(root, 'assets/cutouts'), base = join(folder, key);
  const files = { video: `assets/cutouts/${key}.webm`, track: `${base}.json`, plate: `assets/cutouts/${key}.jpg` };
  const done = () => existsSync(join(root, files.video)) && existsSync(files.track);
  if (!done()) {
    let job = making.get(base);
    if (!job) {
      job = (queue = queue.catch(() => {}).then(async () => {
        await mkdir(folder, { recursive: true });
        // Another process (the agent's command, or the editor) may already be on this one.
        const lock = `${base}.lock`;
        while (!done() && await held(lock)) await new Promise((ok) => setTimeout(ok, 2000));
        if (done()) return;
        await writeFile(lock, String(process.pid));
        try {
          const take = `${base}.take.mp4`;
          await run(ffmpeg(), ['-v', 'error', '-y', '-ss', String(from), '-t', String(to - from), '-i', join(root, src), '-an', '-r', '30', '-vf', "scale=w='if(gt(iw,ih),-2,min(720,iw))':h='if(gt(iw,ih),min(720,ih),-2)'", '-c:v', 'libx264', '-crf', '18', take]);
          await cutter(take, `${base}.part.webm`);
          await rename(`${base}.part.webm`, join(root, files.video));
          await plate(take, join(root, files.video), join(root, files.plate)).catch(() => {});
          await writeFile(files.track, JSON.stringify(await head(join(root, files.video))));
          await rm(take, { force: true });
        } finally { await rm(lock, { force: true }); }
      })) as Promise<void>;
      making.set(base, job);
      job.finally(() => making.delete(base)).catch(() => {});
    }
    await job;
  }
  return { ...files, track: await readFile(files.track, 'utf8') };
}

const stills = new Map<string, Promise<unknown>>();
export interface Still { base: string; person?: string; plate?: string; head?: number[] }
/**
 * One frame from under the playhead, with you cut out of it, so the "/" menu can show every effect on your own video.
 * Without `cut` it only takes the frame, which is quick; the cut-out of a single picture takes a few seconds.
 */
export async function still(root: string, at: number, cut: boolean, cutter: Cutter = cutPerson): Promise<Still | null> {
  const list = await takes(root), take = takeAt(list, at) ?? list[0];
  if (!take?.footage) return null;
  const { src, trim, kind } = take.footage;
  const from = kind === 'video' ? Math.round((trim + Math.max(0, Math.min(take.duration - 0.1, at - take.start)) * (take.rate || 1)) * 2) / 2 : 0;
  const info = await stat(join(root, src));
  const key = `still-${createHash('sha1').update(`${src} ${info.size} ${info.mtimeMs} ${from}`).digest('hex').slice(0, 12)}`;
  const files = { base: `assets/cutouts/${key}.jpg`, person: `assets/cutouts/${key}.png`, plate: `assets/cutouts/${key}.room.jpg`, head: join(root, `assets/cutouts/${key}.json`) };
  const once = (name: string, done: () => boolean, work: () => Promise<void>) => {
    if (done()) return Promise.resolve();
    let job = stills.get(name);
    if (!job) { stills.set(name, (job = work())); job.finally(() => stills.delete(name)).catch(() => {}); }
    return job;
  };
  await mkdir(join(root, 'assets/cutouts'), { recursive: true });
  await once(join(root, files.base), () => existsSync(join(root, files.base)), async () => {
    await run(ffmpeg(), ['-v', 'error', '-y', '-ss', String(from), '-i', join(root, src), '-frames:v', '1', '-vf', "scale=w='if(gt(iw,ih),-2,min(720,iw))':h='if(gt(iw,ih),min(720,ih),-2)'", '-q:v', '3', join(root, files.base)]);
  });
  if (!cut) return { base: files.base };
  await once(files.head, () => existsSync(files.head), async () => {
    await cutter(join(root, files.base), join(root, files.person));
    await plate(join(root, files.base), join(root, files.person), join(root, files.plate), []).catch(() => {});
    await writeFile(files.head, JSON.stringify((await head(join(root, files.person), []))[0] ?? [0.5, 0.25, 0.3]));
  });
  return { base: files.base, person: files.person, ...(existsSync(join(root, files.plate)) && { plate: files.plate }), head: JSON.parse(await readFile(files.head, 'utf8')) };
}

/** How a change to the effects file is written: the editor records it, the command line just saves it. */
export type Commit = (edit: (source: string) => string, file?: string) => Promise<void>;
const save = (root: string): Commit => async (edit, file = FILE) => { const before = await read(root, file), after = edit(before); if (after !== before) await write(root, file, after); };

/** A card's sounds move with it, and go when it goes. */
async function follow(root: string, commit: Commit) {
  const source = await read(root, FILE), index = await read(root, 'index.html');
  if (!source || !index) return;
  const clips = clipsOf(source);
  const gone = comp.readRoot(index).sounds.map((s) => /^sfx-(fx-\d+)-/.exec(s.id)?.[1]).filter((id): id is string => !!id && !clips.some((c) => c.id === id));
  if (gone.length) await commit((s) => gone.reduce(unsound, s), 'index.html');
  for (const clip of clips) {
    const was = new RegExp(`<div id="${clip.id}"[^>]*data-sounds-at="([\\d.]+)"`).exec(source)?.[1];
    if (was === undefined || Math.abs(clip.start - Number(was)) < 0.001) continue;
    const by = clip.start - Number(was);
    await commit((s) => soundsOf(s, clip.id).reduce((out, x) => comp.setSound(out, x.id, { start: Math.max(0, x.start + by) }), s), 'index.html');
    await commit((s) => comp.setAttributes(s, clip.id, { 'data-sounds-at': r(clip.start) }));
  }
}

type Take = Awaited<ReturnType<typeof takes>>[number];
/** Frames of the footage side by side in one picture. `grab` is where each comes from. */
async function tile(inputs: string[], filter: string, cols: number, rows: number, target: string) {
  const still = target.endsWith('.webp') ? ['-c:v', 'libwebp', '-quality', '80'] : ['-q:v', '3'];
  await run(ffmpeg(), ['-v', 'error', '-y', ...inputs, '-filter_complex', `${filter}tile=${cols}x${rows}[out]`, '-map', '[out]', '-frames:v', '1', ...still, target]);
}

/** Makes (once) the sheet of frames one effect draws from, and puts it in the effect's clip. */
async function reel(root: string, clip: comp.Clip, list: Take[], commit: Commit, changed: () => void) {
  const kind = REEL[clip.effect!.name], source = await read(root, FILE);
  const video = list.filter((t) => t.footage?.kind === 'video');
  const take = takeAt(video, clip.start + 0.01);
  const shape = /<canvas width="(\d+)" height="(\d+)"/.exec(source);
  const wide_ = Number(shape?.[1] ?? 1080), tall = Number(shape?.[2] ?? 1920);
  const cell = (long: number) => { const k = long / Math.max(wide_, tall); return [Math.round((wide_ * k) / 2) * 2, Math.round((tall * k) / 2) * 2]; };
  const fill = (w: number, h: number) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`;
  const timing: { fps: number; offset: number } = { fps: 0, offset: 0 };
  let inputs: string[], filter: string, count: number, cols: number, size: number[], ext = 'jpg', made: string;
  const from = take?.footage ? take.footage.trim + Math.max(0, clip.start - take.start) * (take.rate || 1) : 0;
  if (kind === 'moments') {
    if (!video.length) return;
    count = 12; cols = 4; size = cell(640);
    // Evenly through everything of the person's that is in the video.
    const total = video.reduce((n, t) => n + t.duration, 0);
    const grabs = [...Array(count).keys()].map((i) => {
      let at = (total * (i + 0.5)) / count, k = 0;
      while (k < video.length - 1 && at >= video[k].duration) at -= video[k++].duration;
      return { src: video[k].footage!.src, at: +(video[k].footage!.trim + at * (video[k].rate || 1)).toFixed(2) };
    });
    inputs = grabs.flatMap((x) => ['-ss', String(x.at), '-t', '1', '-i', join(root, x.src)]);
    filter = grabs.map((_, i) => `[${i}:v]trim=end_frame=1,setpts=PTS-STARTPTS,${fill(size[0], size[1])}[f${i}];`).join('') + `${grabs.map((_, i) => `[f${i}]`).join('')}concat=n=${count}:v=1,`;
    made = JSON.stringify(grabs);
  } else if (kind === 'trail') {
    // Cut from the cut-out, which has to be there first.
    const tag = new RegExp(`<video id="${clip.id}-cut"[^>]*>`).exec(source)?.[0];
    const has = (name: string) => new RegExp(`${name}="([^"]*)"`).exec(tag ?? '')?.[1];
    if (!tag) return;
    const length = Number(has('data-to')) - Number(has('data-from')), rate = Number(has('data-playback-rate')) || 1, fps = Math.min(12, 90 / length);
    count = Math.max(1, Math.floor(length * fps)); cols = 8; size = cell(640); ext = 'webp';
    timing.fps = fps * rate; timing.offset = -Number(has('data-media-start')) / rate;
    inputs = [...VP9, '-i', join(root, has('src')!)];
    filter = `[0:v]fps=${fps},format=yuva420p,${fill(size[0], size[1])},`;
    made = `${has('src')} ${has('data-media-start')} ${rate}`;
  } else if (kind === 'prev') {
    // The last frame of the shot that ends where this begins.
    const ended = video.find((t) => Math.abs(t.start + t.duration - clip.start) < 0.1);
    if (!ended?.footage) return;
    const at = Math.max(0, ended.footage.trim + ended.duration * (ended.rate || 1) - 0.06);
    count = 1; cols = 1; size = cell(960);
    inputs = ['-ss', at.toFixed(2), '-i', join(root, ended.footage.src)]; filter = `[0:v]${fill(size[0], size[1])},`; made = `${ended.footage.src} ${at.toFixed(2)}`;
  } else {
    if (!take?.footage) return;
    const src = take.footage.src;
    if (kind === 'shot') {
      const at = from + Math.min(0.6, clip.duration / 2) * (take.rate || 1);
      count = 1; cols = 1; size = cell(960);
      inputs = ['-ss', at.toFixed(2), '-i', join(root, src)]; filter = `[0:v]${fill(size[0], size[1])},`; made = `${src} ${at.toFixed(2)}`;
    } else {
      // Up to four seconds leading to the effect; at the very start of a file, the seconds after it instead.
      const start = from >= 1 ? Math.max(0, from - 4) : from, length = from >= 1 ? from - start : 3, fps = 8;
      count = Math.max(1, Math.floor(length * fps)); cols = 8; size = cell(854);
      inputs = ['-ss', start.toFixed(2), '-t', length.toFixed(2), '-i', join(root, src)]; filter = `[0:v]fps=${fps},${fill(size[0], size[1])},`; made = `${src} ${start.toFixed(2)} ${length.toFixed(2)}`;
    }
  }
  const key = createHash('sha1').update(`${kind} ${size.join('x')} ${made}`).digest('hex').slice(0, 12);
  if (source.includes(`data-reel-of="${clip.id}" data-key="${key}"`)) return;
  const src = `assets/cutouts/reel-${key}.${ext}`, rows = Math.ceil(count / cols);
  changed();
  try {
    await mkdir(join(root, 'assets/cutouts'), { recursive: true });
    if (!existsSync(join(root, src))) await tile(inputs, filter, cols, rows, join(root, src));
    const img = `<img data-role="reel" data-reel-of="${clip.id}" data-key="${key}" data-cols="${cols}" data-rows="${rows}" data-count="${count}" data-fps="${r(timing.fps)}" data-offset="${r(timing.offset)}" src="${src}" alt="">`;
    await commit((s) => s.replace(new RegExp(`(<div id="${clip.id}"[^\\n]*?)(<img data-role="reel"[^>]*>)?</div>\\n`), (_, head_) => `${head_}${img}</div>\n`));
  } catch (error) {
    const problem = (error as Error).message.split('\n')[0].slice(0, 160);
    await commit((s) => (clipsOf(s).some((c) => c.id === clip.id) ? comp.setAttributes(s, clip.id, { 'data-problem': problem }) : s));
  }
  changed();
}

/** A video in a folder plays from a sheet of its first three seconds, made once. */
async function clips(root: string, commit: Commit, changed: () => void) {
  const waiting = [...(await read(root, FILE)).matchAll(/<img data-role="item" data-video="([^"]+)" data-wait="([^"]+)" alt="">/g)];
  for (const [tag, source, id] of waiting) {
    const src = source.replaceAll('&amp;', '&');
    changed();
    try {
      const probe = await run(require('@ffprobe-installer/ffprobe').path as string, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(root, src)]);
      const fps = 8, count = Math.max(1, Math.min(24, Math.floor((Number(probe.stdout) || 3) * fps)));
      const key = createHash('sha1').update(`${src} ${(await stat(join(root, src))).size}`).digest('hex').slice(0, 12), sheet = `assets/cutouts/clip-${key}.jpg`;
      await mkdir(join(root, 'assets/cutouts'), { recursive: true });
      if (!existsSync(join(root, sheet))) await tile(['-t', '3', '-i', join(root, src)], `[0:v]fps=${fps},scale=306:402:force_original_aspect_ratio=increase,crop=306:402,setsar=1,`, 6, 4, join(root, sheet));
      await commit((s) => s.replace(tag, () => `<img data-role="item" data-video="${source}" data-cols="6" data-rows="4" data-count="${count}" data-fps="${fps}" src="${sheet}" alt="">`));
    } catch (error) {
      const problem = (error as Error).message.split('\n')[0].slice(0, 160);
      await commit((s) => (clipsOf(s).some((c) => c.id === id) ? comp.setAttributes(s, id, { 'data-problem': problem }) : s));
    }
    changed();
  }
}

/** Brings every cut-out in step with the footage under its effect: after adding, moving, trimming or cutting. */
export async function sync(root: string, commit: Commit = save(root), cutter: Cutter = cutPerson, changed: () => void = () => {}) {
  const list = await takes(root);
  await follow(root, commit);
  await clips(root, commit, changed);
  // Sheets of frames take seconds, so they are made before the slow cut-outs; a trail is cut from one, so after.
  for (const clip of clipsOf(await read(root, FILE))) if (REEL[clip.effect!.name] && REEL[clip.effect!.name] !== 'trail' && !clip.effect!.problem) await reel(root, clip, list, commit, changed);
  for (const clip of clipsOf(await read(root, FILE))) {
    if (!CUTOUT.has(clip.effect!.name)) continue;
    const take = takeAt(list, clip.start + 0.01);
    if (!take?.footage || take.footage.kind !== 'video') continue;
    const { src, trim } = take.footage, rate = take.rate || 1;
    const from = trim + Math.max(0, clip.start - take.start) * rate, to = from + clip.duration * rate;
    const source = await read(root, FILE);
    const tag = new RegExp(`<video id="${clip.id}-cut"[^>]*>`).exec(source)?.[0];
    const has = (name: string) => new RegExp(`${name}="([^"]*)"`).exec(tag ?? '')?.[1];
    if (tag && has('data-source') === attr(src) && Number(has('data-from')) <= from + 0.05 && Number(has('data-to')) >= to - 0.2) {
      const media = from - Number(has('data-from'));
      if (Math.abs(media - Number(has('data-media-start'))) > 0.03) await commit((s) => comp.setAttributes(s, `${clip.id}-cut`, { 'data-media-start': r(media), 'data-playback-rate': r(rate) }));
      continue;
    }
    if (clip.effect!.problem) continue;
    // Out of step: what is there no longer matches, so it comes off while the new one is made.
    if (tag) await commit((s) => comp.cutElement(s, `${clip.id}-cut`));
    changed();
    const segment = { from: Math.max(0, from - 0.5), to: to + 0.5 };
    try {
      const made = await cutout(root, src, +segment.from.toFixed(2), +segment.to.toFixed(2), cutter);
      await commit((s) => {
        const now = clipsOf(s).find((c) => c.id === clip.id);
        if (!now || s.includes(`id="${clip.id}-cut"`)) return s;
        const { width, height } = { width: /<canvas width="(\d+)"/.exec(s)?.[1], height: /<canvas width="\d+" height="(\d+)"/.exec(s)?.[1] };
        const video = `      <video id="${clip.id}-cut" class="clip" data-added="" data-cutout="" data-follows="${clip.id}" data-start="${r(now.start)}" data-duration="${r(now.duration)}" data-track-index="2" data-hf-media-start-basis="global" data-media-start="${r(from - segment.from)}" data-playback-rate="${r(rate)}" data-source="${attr(src)}" data-from="${r(+segment.from.toFixed(2))}" data-to="${r(+segment.to.toFixed(2))}" data-track="${attr(made.track)}" src="${made.video}" style="width:${width}px;height:${height}px" muted playsinline></video>\n`;
        let out = s;
        // The picture of the empty room, for effects that remove or stretch it.
        if (['depth-room', 'disappear', 'dolly-zoom'].includes(now.effect!.name) && !now.effect!.content.plate && existsSync(join(root, made.plate))) {
          out = out.replace(new RegExp(`(<div id="${clip.id}"[^\\n]*?)(<img data-role="plate"[^>]*>)?</div>\\n`), (_, head_) => `${head_}<img data-role="plate" data-rough="" src="${made.plate}" alt=""></div>\n`);
        }
        const close = out.indexOf('\n  </div>\n  <script>'), at = out.lastIndexOf('</div>', close);
        return out.slice(0, at).replace(/[ \t]*$/, '') + video + '    ' + out.slice(at);
      });
    } catch (error) {
      const problem = (error as Error).message.split('\n')[0].slice(0, 160);
      await commit((s) => (clipsOf(s).some((c) => c.id === clip.id) ? comp.setAttributes(s, clip.id, { 'data-problem': problem }) : s));
    }
    changed();
  }
  for (const clip of clipsOf(await read(root, FILE))) if (REEL[clip.effect!.name] === 'trail' && !clip.effect!.problem) await reel(root, clip, list, commit, changed);
}
