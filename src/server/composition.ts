import { anchorInSlot, boxOf, problemWith, styleFor, type Box, type Framing } from '../core/framing.ts';
import { parseFragment, type DefaultTreeAdapterTypes as T } from 'parse5';

/** Reads and surgically edits HyperFrames composition files, leaving everything else byte for byte. */

/** `style` is how the footage is written, which the editor reads its framing from (see core/framing.ts). */
export interface Footage { kind: 'video' | 'image'; src: string; trim: number; sound: boolean; slot: string; scale: string; style: Record<string, string>; anchor?: string }
/** A "/" effect on a clip: which one, what it says, and who added it. */
export interface Applied { name: string; content: Record<string, unknown>; strength: number; by: 'you' | 'agent'; why: string; point?: [number, number]; cutout?: 'preparing' | 'ready' | 'failed'; problem?: string; keep?: number[][] }
export interface Clip { id: string; start: number; duration: number; offset: number; rate: number; footage?: Footage; move?: string; follows?: string; effect?: Applied }
export type Kind = 'text' | 'image' | 'canvas' | 'box';
export interface Element { id: string; clip: string; kind: Kind; text?: string; scripted: boolean; added: boolean; style: Record<string, string>; slot?: string; spoken?: boolean; anim?: { how: string; delay: number; duration: number }; said?: { at: number; to: number } }
export interface Composition { clips: Clip[]; elements: Element[]; brand?: Record<string, string> }

const STYLE_PROPERTIES = ['translate', 'scale', 'rotate', 'color', 'font-size', 'font-family', 'font-weight', 'letter-spacing', 'filter', 'display', 'width', 'height', 'background', 'border-radius', 'z-index', 'background-image', 'background-clip', '-webkit-background-clip', 'text-align', 'line-height'];

const isElement = (n: T.Node): n is T.Element => 'tagName' in n;
const attr = (e: T.Element, name: string) => e.attrs.find((a) => a.name === name)?.value;
const children = (n: T.Node): T.ChildNode[] => ('content' in n ? (n as T.Template).content.childNodes : 'childNodes' in n ? n.childNodes : []);

function walk(node: T.Node, visit: (e: T.Element, clip: T.Element | null) => void, clip: T.Element | null = null) {
  for (const child of children(node)) {
    if (!isElement(child) || child.tagName === 'script' || child.tagName === 'style') continue;
    visit(child, clip);
    if (child.tagName !== 'svg') walk(child, visit, attr(child, 'class')?.split(' ').includes('clip') ? child : clip);
  }
}

const tree = (source: string) => parseFragment(source, { sourceCodeLocationInfo: true });

function find(source: string, id: string) {
  let found: T.Element | null = null;
  walk(tree(source), (e) => { if (!found && attr(e, 'id') === id) found = e; });
  if (!found) throw new Error(`no element "${id}"`);
  return found as T.Element;
}

const plainText = (e: T.Element) => children(e).every((c) => c.nodeName === '#text' || c.nodeName === 'br');

/** The node whose content is the element's editable text: itself, or a single styling span inside it. */
function textNode(e: T.Element): T.Element | null {
  const read = (n: T.Element) => children(n).map((c) => (c.nodeName === 'br' ? '\n' : (c as T.TextNode).value ?? '')).join('').trim();
  if (plainText(e)) return read(e) ? e : null;
  const inner = children(e).filter((c) => isElement(c) || (c as T.TextNode).value?.trim());
  const only = inner[0];
  return inner.length === 1 && isElement(only) && only.tagName === 'span' && !attr(only, 'id') && plainText(only) && read(only) ? only : null;
}

const textOf = (e: T.Element) => children(e).map((c) => (c.nodeName === 'br' ? '\n' : (c as T.TextNode).value ?? '')).join('').trim();

export const parseStyle = (value: string) => Object.fromEntries(value.split(';').map((d) => {
  const at = d.indexOf(':');
  return [d.slice(0, at).trim(), d.slice(at + 1).trim()];
}).filter(([k, v]) => k && v));

export function parse(source: string): Composition {
  const scripts = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  const clips: Clip[] = [], elements: Element[] = [];
  walk(tree(source), (e, clip) => {
    const id = attr(e, 'id');
    if (!id) return;
    // A cut-out is part of its effect, not a clip of its own.
    if (attr(e, 'data-cutout') !== undefined) return;
    if (attr(e, 'class')?.split(' ').includes('clip')) {
      const media = e.tagName === 'video' ? 'video' : e.tagName === 'img' ? 'image' : null;
      const move = attr(e, 'data-move'), follows = attr(e, 'data-follows');
      const name = attr(e, 'data-effect');
      clips.push({ id, ...(name !== undefined && { effect: appliedOf(source, e, name) }), ...(move !== undefined && { move }), ...(follows !== undefined && { follows }), start: Number(attr(e, 'data-start') ?? 0), duration: Number(attr(e, 'data-duration') ?? 0), offset: Number(attr(e, 'data-anim-in') ?? attr(e, 'data-start') ?? 0), rate: Number(attr(e, 'data-anim-rate') ?? 1),
        ...(media && { footage: { kind: media, src: attr(e, 'src') ?? '', trim: Number(attr(e, 'data-media-start') ?? 0), sound: attr(e, 'data-has-audio') === 'true', slot: attr(e, 'data-fills') ?? '', scale: parseStyle(attr(e, 'style') ?? '').scale ?? '1', style: parseStyle(attr(e, 'style') ?? ''), anchor: attr(e, 'data-anchor') } }) });
      return;
    }
    if (!clip) return;
    const node = textNode(e);
    const text = node ? textOf(node) : undefined;
    // Single letters belong to letter-by-letter animations, not to the layer list.
    if (text !== undefined && [...text].length < 2) return;
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    elements.push({
      id, clip: attr(clip, 'id') ?? '',
      kind: e.tagName === 'img' ? 'image' : e.tagName === 'canvas' ? 'canvas' : node ? 'text' : 'box',
      text, added: attr(e, 'data-added') !== undefined,
      // Text the script rewrites every frame cannot be edited in the markup.
      scripted: new RegExp(`\\$\\('${escaped}'\\)\\.textContent|\\['${escaped}',\\s*'`).test(scripts),
      style: parseStyle(attr(e, 'style') ?? ''),
      ...(attr(e, 'data-slot') !== undefined && { slot: attr(e, 'data-slot') }),
      ...((attr(e, 'data-at') ?? attr(e, 'data-repeat')) !== undefined && { spoken: true }),
      ...(attr(e, 'data-anim') !== undefined && { anim: { how: attr(e, 'data-anim')!, delay: Number(attr(e, 'data-delay') ?? 0), duration: Number(attr(e, 'data-dur') ?? 0.9) } }),
      ...(attr(e, 'data-at') !== undefined && { said: { at: Number(attr(e, 'data-at')), to: Number(attr(e, 'data-to')) } }),
    });
  });
  // A template video can be re-branded: its words are marked, and its two colours live on the frame.
  let brand: Record<string, string> | undefined;
  walk(tree(source), (e) => {
    if (attr(e, 'data-template') !== undefined) {
      const style = parseStyle(attr(e, 'style') ?? '');
      brand = { accent: style['--accent'] ?? '', accent2: style['--accent2'] ?? '', ...brand };
    }
    const field = attr(e, 'data-field');
    if (brand && field && brand[field] === undefined && !attr(e, 'data-repeat')) brand[field] = textOf(e);
  });
  return { clips, elements, ...(brand && { brand }) };
}

function appliedOf(source: string, e: T.Element, name: string): Applied {
  let content: Record<string, unknown> = {};
  try { content = JSON.parse(attr(e, 'data-content') ?? '{}'); } catch { /* hand-edited */ }
  const point = attr(e, 'data-point')?.split(' ').map(Number) as [number, number] | undefined;
  // An effect may wait on a cut-out of the person, on a sheet of frames from the footage, or both.
  const cut = attr(e, 'data-needs-cutout') !== undefined, reel = attr(e, 'data-needs-reel') !== undefined;
  const wait = source.includes(`data-wait="${attr(e, 'id')}"`);
  const ready = !wait && (!cut || source.includes(`data-follows="${attr(e, 'id')}"`)) && (!reel || source.includes(`data-reel-of="${attr(e, 'id')}"`));
  const state = !cut && !reel && !wait ? undefined : attr(e, 'data-problem') ? 'failed' : ready ? 'ready' : 'preparing';
  const keep = attr(e, 'data-keep')?.split(';').filter(Boolean).map((b) => b.split(' ').map(Number));
  return { name, content, strength: Number(attr(e, 'data-strength') ?? 0.7), by: attr(e, 'data-by') === 'agent' ? 'agent' : 'you', why: attr(e, 'data-why') ?? '', ...(point && { point }), ...(state && { cutout: state }), ...(keep?.length && { keep }), ...(attr(e, 'data-problem') && { problem: attr(e, 'data-problem') }) };
}

const escapeText = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const escapeAttr = (s: string) => escapeText(s).replaceAll('"', '&quot;');

const round = (n: number) => String(Math.round(n * 1000) / 1000);

export function setAttributes(source: string, id: string, values: Record<string, string>) {
  let out = source;
  for (const [name, value] of Object.entries(values)) {
    const location = find(out, id).sourceCodeLocation!;
    const existing = location.attrs?.[name];
    const written = `${name}="${escapeAttr(value)}"`;
    if (existing) out = out.slice(0, existing.startOffset) + written + out.slice(existing.endOffset);
    else {
      const end = location.startTag!.endOffset - (out[location.startTag!.endOffset - 2] === '/' ? 2 : 1);
      out = `${out.slice(0, end)} ${written}${out.slice(end)}`;
    }
  }
  return out;
}

/** Sets or (with an empty value) removes inline style properties. */
export function setStyle(source: string, id: string, style: Record<string, string>) {
  const current = parseStyle(attr(find(source, id), 'style') ?? '');
  for (const [property, value] of Object.entries(style)) {
    if (!STYLE_PROPERTIES.includes(property) || !/^[^;"<>{}\\]{0,200}$/.test(value) || /url\s*\(/i.test(value)) throw new Error(`style not allowed: ${property}`);
    if (value) current[property] = value;
    else delete current[property];
  }
  return setAttributes(source, id, { style: Object.entries(current).map(([k, v]) => `${k}:${v}`).join(';') });
}

/** The slot a piece of footage covers: its own box when it has one, else the whole frame. */
export function slotBoxOf(source: string, footageId: string, frame: { width: number; height: number }): Box {
  const slotId = attr(find(source, footageId), 'data-fills');
  if (slotId) try { const box = boxOf(parseStyle(attr(find(source, slotId), 'style') ?? '')); if (box) return box; } catch { /* the slot is in another file */ }
  return { left: 0, top: 0, width: frame.width, height: frame.height };
}

/**
 * Frames footage the way a traditional editor does (see core/framing.ts): the picture's box in the slot's space and
 * the anchor that zooms aim at. The shot it follows gets the anchor as data-face, so its camera moves and
 * punch-ins aim at the same place. `all` puts the same framing, relative to each slot, on every clip of the same footage.
 */
export function setFraming(source: string, id: string, framing: Framing, frame: { width: number; height: number }, all = false) {
  const clips = parse(source).clips;
  const target = clips.find((c) => c.id === id);
  if (!target?.footage) throw new Error(`no footage "${id}"`);
  const home = slotBoxOf(source, id, frame);
  const problem = problemWith(framing, home);
  if (problem) throw new Error(problem);
  const ids = all ? clips.filter((c) => c.footage?.src === target.footage!.src).map((c) => c.id) : [id];
  let out = source;
  for (const one of ids) {
    // The same framing on another slot: the picture keeps its place and size relative to that slot.
    const slot = slotBoxOf(out, one, frame), k = slot.width / home.width;
    const picture = { left: slot.left + (framing.picture.left - home.left) * k, top: slot.top + (framing.picture.top - home.top) * k, width: framing.picture.width * k, height: framing.picture.height * k };
    const here: Framing = { ...framing, picture };
    const style = { ...parseStyle(attr(find(out, one), 'style') ?? ''), position: 'absolute' };
    for (const [k2, v] of Object.entries(styleFor(here))) { if (v) style[k2] = v; else delete style[k2]; }
    const { anchor } = here;
    out = setAttributes(out, one, { style: Object.entries(style).map(([k2, v]) => `${k2}:${v}`).join(';'), 'data-anchor': `${anchor.x} ${anchor.y}` });
    const shot = attr(find(out, one), 'data-follows');
    const face = anchorInSlot(here, slot);
    if (shot) try { out = setAttributes(out, shot, { 'data-face': `${face.x} ${face.y}` }); } catch { /* the shot is in another file: the footage alone is framed */ }
  }
  return { source: out, ids };
}

/** Changes the words and colours of a template video everywhere they appear. */
export function setBrand(source: string, change: Record<string, string>) {
  let out = source;
  const marked = () => { const found: { id: string; field: string; repeat: number }[] = []; let frame = ''; walk(tree(out), (e) => { const id = attr(e, 'id'); if (!id) return; if (attr(e, 'data-template') !== undefined) frame = id; const field = attr(e, 'data-field'); if (field) found.push({ id, field, repeat: Number(attr(e, 'data-repeat') ?? 1) }); }); return { found, frame }; };
  const { found, frame } = marked();
  if (!frame) throw new Error('this video was not made from a template');
  for (const colour of ['accent', 'accent2']) {
    if (change[colour] === undefined) continue;
    if (!/^#[0-9a-f]{6}$/i.test(change[colour])) throw new Error('colours are written like #2f6bff');
    const style = { ...parseStyle(attr(find(out, frame), 'style') ?? ''), [`--${colour}`]: change[colour] };
    out = setAttributes(out, frame, { style: Object.entries(style).map(([k, v]) => `${k}:${v}`).join(';') });
  }
  for (const { id, field, repeat } of found) {
    const value = change[field]?.trim().slice(0, 80);
    if (value) out = setText(out, id, Array(repeat).fill(value).join('  ·  '));
  }
  // The stand-in logo is the first letter of the name, until a picture replaces it.
  const initial = change.name?.trim() ? [...change.name.trim()][0] : '';
  if (initial) out = out.replace(/(<div data-initial[^>]*>)[^<]*(<\/div>)/g, (_, a, b) => a + escapeText(initial) + b);
  return out;
}

export function setText(source: string, id: string, text: string) {
  const node = textNode(find(source, id));
  const location = node?.sourceCodeLocation;
  if (!location?.startTag || !location.endTag) throw new Error(`"${id}" has no editable text`);
  return source.slice(0, location.startTag.endOffset) + escapeText(text).replaceAll('\n', '<br>') + source.slice(location.endTag.startOffset);
}

/** Moves, trims or retimes a clip. `offset` and `rate` tell the animation which part of itself to show. */
export function setTiming(source: string, id: string, t: { start: number; duration: number; offset: number; rate: number }) {
  if (![t.start, t.duration, t.offset, t.rate].every(Number.isFinite) || t.start < 0 || t.duration < 0.05 || t.rate < 0.1 || t.rate > 10) throw new Error('bad timing');
  const element = find(source, id);
  let out = setAttributes(source, id, { 'data-start': round(t.start), 'data-duration': round(t.duration), 'data-anim-in': round(t.offset), 'data-anim-rate': round(t.rate) });
  if (element.tagName === 'video') {
    // Trimming the head of footage starts it later in the file, so the picture does not slide.
    const skipped = t.offset - Number(attr(element, 'data-anim-in') ?? attr(element, 'data-start') ?? 0);
    out = setAttributes(out, id, { 'data-media-start': round(Math.max(0, Number(attr(element, 'data-media-start') ?? 0) + skipped)), 'data-playback-rate': round(t.rate) });
  }
  // Footage dropped into a shot stays with it.
  const cut = t.offset - Number(attr(element, 'data-anim-in') ?? attr(element, 'data-start') ?? 0);
  for (const f of followers(out, id)) {
    const follower = find(out, f);
    out = setAttributes(out, f, { 'data-start': round(t.start), 'data-duration': round(t.duration), ...(follower.tagName === 'video' && {
      'data-media-start': round(Math.max(0, Number(attr(follower, 'data-media-start') ?? 0) + cut)),
      ...((t.rate !== 1 || attr(follower, 'data-playback-rate') !== undefined) && { 'data-playback-rate': round(t.rate) }),
    }) });
  }
  return out;
}

function followers(source: string, id: string) {
  const found: string[] = [];
  walk(tree(source), (e) => { if (attr(e, 'data-follows') === id) found.push(attr(e, 'id')!); });
  return found;
}

const footageId = (slot: string) => `${slot.replace(/-slot$/, '')}-footage`;

/** Puts a clip or photo into a slot. It sits beside the shot, not inside it, which is how timed video must be written. */
export function setFootage(source: string, slotId: string, src: string) {
  if (!/^assets\/[\w.\- ]+$/.test(src)) throw new Error('bad footage path');
  const kind = /\.(mp4|mov|webm|m4v)$/i.test(src) ? 'video' : /\.(png|jpe?g|webp|gif|avif)$/i.test(src) ? 'image' : null;
  if (!kind) throw new Error('footage must be a video or a picture');
  const id = footageId(slotId);
  let out = source;
  try { out = removeElement(out, id); } catch { /* the slot was empty */ }
  const target = find(out, slotId);
  if (attr(target, 'data-slot') === undefined) throw new Error('not a footage slot');
  let shot = target.parentNode as T.Element | null;
  while (shot && !(isElement(shot) && attr(shot, 'class')?.split(' ').includes('clip'))) shot = (shot as T.Element).parentNode as T.Element | null;
  const end = shot?.sourceCodeLocation?.endTag?.endOffset;
  if (!shot || !end) throw new Error('the slot is not inside a shot');
  const style = parseStyle(attr(target, 'style') ?? '');
  const placed = ['left', 'top', 'width', 'height', 'z-index', 'border-radius', 'border', 'box-shadow'].filter((k) => style[k]).map((k) => `${k}:${style[k]}`).join(';');
  const common = `id="${id}" class="clip" data-added="" data-follows="${escapeAttr(attr(shot, 'id') ?? '')}" data-fills="${escapeAttr(slotId)}" data-start="${escapeAttr(attr(shot, 'data-start') ?? '0')}" data-duration="${escapeAttr(attr(shot, 'data-duration') ?? '1')}" data-track-index="2" data-hf-media-start-basis="global" src="${escapeAttr(src)}" style="position:absolute;${placed};object-fit:${attr(target, 'data-fit') === 'contain' ? 'contain' : 'cover'}"`;
  const tag = kind === 'video' ? `<video ${common} muted playsinline data-media-start="0"></video>` : `<img ${common} alt="">`;
  return `${out.slice(0, end)}\n      ${tag}${out.slice(end)}`;
}

/** Where in the file a clip starts, and whether its own sound is heard. */
export function setMedia(source: string, id: string, change: { trim?: number; sound?: boolean }) {
  const element = find(source, id);
  if (element.tagName !== 'video') throw new Error('not a video');
  let out = source;
  if (change.trim !== undefined) {
    if (!Number.isFinite(change.trim) || change.trim < 0) throw new Error('bad start time');
    out = setAttributes(out, id, { 'data-media-start': round(change.trim) });
  }
  if (change.sound !== undefined) {
    const { startOffset, endOffset } = find(out, id).sourceCodeLocation!.startTag!;
    const tag = out.slice(startOffset, endOffset).replace(/\s(muted|data-has-audio="true")(?=[\s>/])/g, '').replace(/^<video/, change.sound ? '<video data-has-audio="true"' : '<video muted');
    out = out.slice(0, startOffset) + tag + out.slice(endOffset);
  }
  return out;
}

export type NewElement = { type: 'text'; text: string } | { type: 'box' } | { type: 'image'; src: string };

export function addElement(source: string, clipId: string, id: string, spec: NewElement) {
  const location = find(source, clipId).sourceCodeLocation!;
  if (!location.endTag) throw new Error('clip is not closed');
  const base = `id="${id}" data-added=""`;
  let html: string;
  if (spec.type === 'text') html = `<div ${base} style="position:absolute;left:170px;top:150px;width:300px;font-size:34px;font-weight:700;color:#ffffff;text-align:center;z-index:5">${escapeText(spec.text)}</div>`;
  else if (spec.type === 'box') html = `<div ${base} style="position:absolute;left:220px;top:120px;width:200px;height:120px;background:#7c6cff;border-radius:18px;z-index:5"></div>`;
  else {
    if (!/^assets\/[\w.\- ]+$/.test(spec.src)) throw new Error('bad image path');
    html = `<img ${base} src="${escapeAttr(spec.src)}" alt="" style="position:absolute;left:220px;top:80px;width:200px;z-index:5">`;
  }
  const at = location.endTag.startOffset;
  return `${source.slice(0, at)}  ${html}\n      ${source.slice(at)}`;
}

export function removeElement(source: string, id: string) {
  const element = find(source, id);
  if (attr(element, 'data-added') === undefined) throw new Error('only elements added in the editor can be deleted; hide this one instead');
  const { startOffset, endOffset } = element.sourceCodeLocation!;
  return source.slice(0, startOffset).replace(/[ \t]+$/, '') + source.slice(endOffset).replace(/^\n/, '');
}

export function setAudio(source: string, change: { src?: string | null; volume?: number }) {
  if (change.src === null) {
    if (!hasId(source, 'soundtrack')) return source;
    const { startOffset, endOffset } = find(source, 'soundtrack').sourceCodeLocation!;
    return source.slice(0, startOffset) + source.slice(endOffset);
  }
  const values: Record<string, string> = {};
  if (change.src !== undefined) {
    if (!/^assets\/[\w.\- ]+$/.test(change.src)) throw new Error('bad audio path');
    values.src = change.src;
  }
  if (change.volume !== undefined) {
    if (!Number.isFinite(change.volume)) throw new Error('bad sound volume');
    values['data-volume'] = round(Math.max(0, Math.min(3.9, change.volume)));
  }
  try { find(source, 'soundtrack'); }
  catch {
    // A video without music yet gets its soundtrack element on the first upload.
    if (!values.src) throw new Error('add a music file first');
    const main = find(source, 'main'), end = main.sourceCodeLocation!.endTag!.startOffset, at = source.lastIndexOf('\n', end) + 1;
    const element = `      <audio id="soundtrack" src="" data-start="0" data-duration="${attr(main, 'data-duration')}" data-track-index="20" data-volume="1"></audio>\n`;
    return setAttributes(source.slice(0, at) + element + source.slice(at), 'soundtrack', values);
  }
  return setAttributes(source, 'soundtrack', values);
}

export function readRoot(index: string) {
  const main = find(index, 'main');
  let audio: { src: string; volume: number } | null = null;
  try { const a = find(index, 'soundtrack'); audio = { src: attr(a, 'src') ?? '', volume: Number(attr(a, 'data-volume') ?? 1) }; } catch { /* no soundtrack */ }
  const sounds: Sound[] = [];
  walk(tree(index), (e) => {
    const id = attr(e, 'id');
    if (e.tagName === 'audio' && id && id !== 'soundtrack') sounds.push({ id, src: attr(e, 'src') ?? '', start: Number(attr(e, 'data-start') ?? 0), duration: Number(attr(e, 'data-duration') ?? 0), volume: Number(attr(e, 'data-volume') ?? 1) });
  });
  return { duration: Number(attr(main, 'data-duration')), width: Number(attr(main, 'data-width')), height: Number(attr(main, 'data-height')), audio, sounds: sounds.sort((a, b) => a.start - b.start) };
}

/** Where a new scene host goes: the line the main composition closes on. */
export function hostSlot(index: string) {
  const main = find(index, 'main');
  return { at: index.lastIndexOf('\n', main.sourceCodeLocation!.endTag!.startOffset) + 1, indent: '      ' };
}

export function hasId(source: string, id: string) {
  try { find(source, id); return true; } catch { return false; }
}

/** Deletes a whole clip that was added by the editor or by captions, with everything inside it. */
export function removeClip(source: string, id: string) {
  const element = find(source, id);
  if (!attr(element, 'class')?.split(' ').includes('clip') || attr(element, 'data-added') === undefined) throw new Error('only clips added by the editor can be deleted');
  let out = source;
  // What follows a clip goes with it.
  for (const f of [...followers(source, id), id]) out = cutElement(out, f);
  return out;
}

export function cutElement(source: string, id: string) {
  const { startOffset, endOffset } = find(source, id).sourceCodeLocation!;
  return source.slice(0, startOffset).replace(/[ \t]+$/, '') + source.slice(endOffset).replace(/^\n/, '');
}

/** A new caption at a time, looking like the last one. */
export function addCaption(source: string, at: number, text: string, length = 1.2) {
  const holder = find(source, 'caps'), end = holder.sourceCodeLocation?.endTag?.startOffset;
  if (end === undefined) throw new Error('this video has no captions yet');
  const parsed = parse(source);
  const number = Math.max(0, ...parsed.clips.map((c) => Number(/^cap-(\d+)$/.exec(c.id)?.[1] ?? 0))) + 1;
  const id = `cap-${String(number).padStart(3, '0')}`;
  const last = [...parsed.elements].reverse().find((e) => /^cap-\d+-t$/.test(e.id));
  const style = Object.entries(last?.style ?? { left: '70px', top: '1400px', width: '940px', 'z-index': '50', 'font-size': '84px', 'text-align': 'center' }).map(([k, v]) => `${k}:${v}`).join(';');
  const start = Math.max(0, Math.round(at * 100) / 100);
  // It takes the style and animation of the caption before it.
  const dress = [...source.matchAll(/<div id="cap-\d+"[^>]*>/g)].at(-1)?.[0].match(/ data-(look|motion|colour|base|spacing|font)="[^"]*"/g)?.join('') ?? '';
  const html = `      <div id="${id}" class="clip" data-added="" data-start="${start}" data-duration="${length}" data-track-index="1"${dress}>\n        <div id="${id}-t" data-added="" style="${escapeAttr(style)}">${escapeText(text)}</div>\n      </div>\n    `;
  // The canvas the captions are drawn on stays last.
  const canvas = source.lastIndexOf('<canvas', end), into = canvas > 0 ? canvas : end;
  return { source: source.slice(0, into).replace(/[ \t]*$/, '') + html.replace(/    $/, '') + (canvas > 0 ? '      ' : '') + source.slice(into), id };
}

export interface Sound { id: string; src: string; start: number; duration: number; volume: number }

/** A sound effect on the timeline. Each has its own track, so effects may overlap. */
export function addSound(index: string, sound: Sound) {
  if (!/^assets\/[\w.\- ]+$/.test(sound.src)) throw new Error('bad audio path');
  const { duration, sounds } = readRoot(index);
  if (![sound.start, sound.duration, sound.volume].every(Number.isFinite) || sound.duration <= 0 || sound.start < 0 || sound.start >= duration) throw new Error('bad sound time');
  const used = [...index.matchAll(/data-track-index="(\d+)"/g)].map((m) => Number(m[1]));
  if (sounds.some((s) => s.id === sound.id)) throw new Error('that sound id is taken');
  const { at, indent } = hostSlot(index);
  const element = `${indent}<audio id="${escapeAttr(sound.id)}" data-added="" src="${escapeAttr(sound.src)}" data-start="${round(sound.start)}" data-duration="${round(Math.min(sound.duration, duration - sound.start))}" data-track-index="${Math.max(29, ...used) + 1}" data-volume="${round(sound.volume)}"></audio>\n`;
  return index.slice(0, at) + element + index.slice(at);
}

export function setSound(index: string, id: string, change: { start?: number; volume?: number }) {
  const { duration, sounds } = readRoot(index);
  const sound = sounds.find((s) => s.id === id);
  if (!sound) throw new Error(`no sound "${id}"`);
  const values: Record<string, string> = {};
  if (change.start !== undefined) {
    if (!Number.isFinite(change.start)) throw new Error('bad sound time');
    values['data-start'] = round(Math.max(0, Math.min(duration - sound.duration, change.start)));
  }
  if (change.volume !== undefined) {
    if (!Number.isFinite(change.volume)) throw new Error('bad sound volume');
    values['data-volume'] = round(Math.max(0, Math.min(3.9, change.volume)));
  }
  return setAttributes(index, id, values);
}

export function removeSound(index: string, id: string) {
  if (!readRoot(index).sounds.some((s) => s.id === id)) throw new Error(`no sound "${id}"`);
  return removeElement(index, id);
}

export const CAMERA = ['static', 'push', 'pull', 'punch', 'zoom', 'zoomout', 'whip', 'shake', 'pan', 'handheld', 'snap'];

/** The camera move of one shot, and for a zoom or punch how close it goes. */
export function setMove(source: string, id: string, move: string, scale?: number) {
  if (scale !== undefined && !(scale >= 1.05 && scale <= 2)) throw new Error('scale must be between 1.05 and 2');
  if (!CAMERA.includes(move)) throw new Error(`camera move must be one of ${CAMERA.join(', ')}`);
  if (attr(find(source, id), 'data-move') === undefined) throw new Error(`"${id}" is not a shot`);
  return setAttributes(source, id, { 'data-move': move, ...(scale !== undefined && { 'data-scale': String(scale) }) });
}

/** Cuts one shot in two at a time inside it. Only a shot that is plain footage can be: anything drawn inside would restart. */
export function splitShot(source: string, id: string, at: number) {
  const { clips, elements } = parse(source);
  const shot = clips.find((c) => c.id === id);
  if (shot?.move === undefined) throw new Error('select a shot to split');
  if (elements.some((e) => e.clip === id && !e.slot && e.slot !== '')) throw new Error('this shot has graphics drawn into it; ask your agent to split it');
  const first = at - shot.start, second = shot.duration - first;
  if (first < 0.2 || second < 0.2) throw new Error('move the playhead further inside the shot');
  let next = `${id}b`;
  while (hasId(source, next)) next += 'b';
  // The copy takes new names everywhere the old shot's name starts one.
  const rename = (html: string) => html.replace(/(\s(?:id|data-follows|data-fills)=")([^"]*)"/g, (all, head, value) => (value === id || value.startsWith(`${id}-`) ? `${head}${next}${value.slice(id.length)}"` : all));
  const parts = [id, ...followers(source, id)].map((n) => find(source, n).sourceCodeLocation!);
  let out = source;
  for (const part of [...parts].sort((a, b) => b.startOffset - a.startOffset)) {
    const html = rename(source.slice(part.startOffset, part.endOffset));
    out = `${out.slice(0, part.endOffset)}\n      ${html}${out.slice(part.endOffset)}`;
  }
  const skipped = first * shot.rate;
  for (const f of followers(out, next)) {
    const e = find(out, f);
    out = setAttributes(out, f, { 'data-start': round(at), 'data-duration': round(second), ...(e.tagName === 'video' && { 'data-media-start': round(Number(attr(e, 'data-media-start') ?? 0) + skipped) }) });
  }
  out = setAttributes(out, next, { 'data-start': round(at), 'data-duration': round(second), 'data-move': 'static' });
  for (const f of followers(out, id)) out = setAttributes(out, f, { 'data-duration': round(first) });
  return { source: setAttributes(out, id, { 'data-duration': round(first) }), id: next };
}

/** Takes a stretch of time out of one composition: what was inside goes, what came after moves up. */
export function cutOut(source: string, from: number, to: number) {
  const length = to - from;
  let out = source;
  for (const clip of parse(source).clips) {
    // Footage inside a shot is carried by its shot.
    if (clip.follows !== undefined) continue;
    const end = clip.start + clip.duration;
    if (end <= from + 0.001) continue;
    if (clip.start >= from - 0.001 && end <= to + 0.001) {
      for (const f of [...followers(out, clip.id), clip.id]) {
        const { startOffset, endOffset } = find(out, f).sourceCodeLocation!;
        out = out.slice(0, startOffset).replace(/[ \t]+$/, '') + out.slice(endOffset).replace(/^\n/, '');
      }
      continue;
    }
    const head = Math.max(0, Math.min(end, to) - Math.max(clip.start, from));
    const start = clip.start < from ? clip.start : Math.max(from, clip.start - length);
    // Losing the front of a clip starts its picture and animation later.
    const offset = clip.offset + (clip.start >= from ? head * clip.rate : 0);
    out = setTiming(out, clip.id, { start, duration: Math.max(0.05, clip.duration - head), offset, rate: clip.rate });
  }
  return out;
}

/** The same for the main file: the video gets shorter, and so does everything that runs its whole length. */
export function cutOutRoot(index: string, from: number, to: number) {
  const { duration, sounds } = readRoot(index);
  const length = to - from;
  let out = index;
  const ids: string[] = [];
  walk(tree(index), (e) => { const id = attr(e, 'id'); if (id && attr(e, 'data-duration') !== undefined && !sounds.some((s) => s.id === id)) ids.push(id); });
  for (const id of ids) {
    const e = find(out, id), start = Number(attr(e, 'data-start') ?? 0), lasts = Number(attr(e, 'data-duration'));
    if (start === 0 && lasts >= duration - 0.001) out = setAttributes(out, id, { 'data-duration': round(lasts - length) });
  }
  for (const s of sounds) {
    if (s.start >= from && s.start < to) out = removeElement(out, s.id);
    else if (s.start >= to) out = setAttributes(out, s.id, { 'data-start': round(s.start - length) });
  }
  return out;
}
