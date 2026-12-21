// Framing footage, the way a traditional editor does it, shared by the editor (to show and drag it), the server
// (to write it), the `frame` command and the clipper's reframe (to place it automatically).
//
// The picture is a rectangle with the footage's own shape, placed in the same space as its slot: moving it pans,
// resizing it zooms, and a rectangle bigger than the slot is simply a closer framing. This is also how an agent
// frames a shot by hand (left, top, width and height in px), so the editor reads what the agent wrote, and the other
// way round. One more thing is kept: the anchor, the point of the picture that camera moves and punch-ins zoom
// toward (put it on the face). What shows is simply the part of the picture inside the slot.

export interface Box { left: number; top: number; width: number; height: number }
/** A point of the picture, 0 to 1 across and down. */
export interface Point { x: number; y: number }
export interface Framing { picture: Box; anchor: Point }

/** Zoom is measured against the picture just covering the slot; it may go below 1 (fit, with bars) and up to this. */
export const ZOOM = { least: 0.2, most: 6 } as const;

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const r = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;

/** A box written as left, top, width and height in px, or nothing. */
export function boxOf(style: Record<string, string>): Box | undefined {
  const n = (k: string) => (/^-?[\d.]+(px)?$/.test((style[k] ?? '').trim()) ? parseFloat(style[k]) : NaN);
  const box = { left: n('left'), top: n('top'), width: n('width'), height: n('height') };
  return box.width > 0 && box.height > 0 ? { ...box, left: Number.isFinite(box.left) ? box.left : 0, top: Number.isFinite(box.top) ? box.top : 0 } : undefined;
}

/** Two percentages written as "x% y%" (keywords too); the default where one is missing. */
export function percents(value: string | undefined, fallback: [number, number]): [number, number] {
  const word: Record<string, number> = { left: 0, top: 0, center: 50, right: 100, bottom: 100 };
  const parts = (value ?? '').trim().split(/\s+/).filter(Boolean).map((p) => (/^-?[\d.]+%$/.test(p) ? parseFloat(p) : word[p] ?? NaN));
  return [Number.isFinite(parts[0]) ? parts[0] : fallback[0], Number.isFinite(parts[1]) ? parts[1] : fallback[1]];
}

/** The picture just covering the slot (zoom 1), centred on a point of the picture as far as covering allows. */
export function fill(slot: Box, aspect: number, zoom = 1, on: Point = { x: 0.5, y: 0.5 }): Box {
  const width = Math.max(slot.width, slot.height * aspect) * zoom, height = width / aspect;
  return centreOn({ left: 0, top: 0, width, height }, slot, on);
}

/** The whole picture inside the slot, with bars where the shapes differ. */
export function fit(slot: Box, aspect: number): Box {
  const width = Math.min(slot.width, slot.height * aspect), height = width / aspect;
  return { left: slot.left + (slot.width - width) / 2, top: slot.top + (slot.height - height) / 2, width, height };
}

/** Moves a picture so a point of it sits in the middle of the slot, without opening a gap where it covers the slot. */
export function centreOn(picture: Box, slot: Box, on: Point): Box {
  const axis = (start: number, size: number, length: number, u: number) => {
    const want = start + size / 2 - u * length;
    // A picture larger than the slot along this axis must keep covering it; a smaller one stays centred.
    return length >= size ? clamp(want, start + size - length, start) : start + (size - length) / 2;
  };
  return { ...picture, left: axis(slot.left, slot.width, picture.width, on.x), top: axis(slot.top, slot.height, picture.height, on.y) };
}

/** How close a picture is, against it just covering the slot. */
export const zoomOf = (picture: Box, slot: Box, aspect: number) => picture.width / Math.max(slot.width, slot.height * aspect);

/** Resizes a picture about a point of the screen, so that point stays put, as a pinch or a corner drag does. */
export function zoomAbout(picture: Box, zoom: number, slot: Box, aspect: number, at: { x: number; y: number }): Box {
  const width = Math.max(slot.width, slot.height * aspect) * clamp(zoom, ZOOM.least, ZOOM.most), height = width / aspect;
  const k = width / picture.width;
  return { left: at.x - (at.x - picture.left) * k, top: at.y - (at.y - picture.top) * k, width, height };
}

/** Pulls a picture's edges onto the slot's edges and middle when they come within `near` px. */
export function snap(picture: Box, slot: Box, near: number): { picture: Box; lines: { x?: number; y?: number } } {
  const lines: { x?: number; y?: number } = {};
  let { left, top } = picture;
  const xs = [[left, slot.left], [left + picture.width, slot.left + slot.width], [left + picture.width / 2, slot.left + slot.width / 2]];
  const ys = [[top, slot.top], [top + picture.height, slot.top + slot.height], [top + picture.height / 2, slot.top + slot.height / 2]];
  const bestX = xs.map(([a, b]) => b - a).filter((d) => Math.abs(d) < near).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  const bestY = ys.map(([a, b]) => b - a).filter((d) => Math.abs(d) < near).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  if (bestX !== undefined) { left += bestX; lines.x = xs.find(([a, b]) => b - a === bestX)![1]; }
  if (bestY !== undefined) { top += bestY; lines.y = ys.find(([a, b]) => b - a === bestY)![1]; }
  return { picture: { ...picture, left, top }, lines };
}

/** The picture as footage is written now, however it was written: a plain box, object-fit with object-position, a CSS scale, or a mix. */
export function pictureOf(style: Record<string, string>, slot: Box, aspect: number): Box {
  const box = boxOf(style) ?? slot;
  const contain = (style['object-fit'] ?? '').trim() === 'contain';
  const width = contain ? Math.min(box.width, box.height * aspect) : Math.max(box.width, box.height * aspect), height = width / aspect;
  const [px, py] = percents(style['object-position'], [50, 50]);
  let left = box.left + (box.width - width) * (px / 100), top = box.top + (box.height - height) * (py / 100);
  // A CSS scale grows the whole box about its transform origin.
  const scale = Number(style.scale) || 1;
  if (scale !== 1) {
    const [ox, oy] = percents(style['transform-origin'], [50, 50]);
    const cx = box.left + (ox / 100) * box.width, cy = box.top + (oy / 100) * box.height;
    left = cx + (left - cx) * scale; top = cy + (top - cy) * scale;
    return { left, top, width: width * scale, height: height * scale };
  }
  return { left, top, width, height };
}

/** The anchor as written: data-anchor (a point of the picture), else the transform origin read against the picture, else a talking-head default. */
export function anchorOf(style: Record<string, string>, attribute: string | undefined, picture: Box, slot: Box): Point {
  const [ax, ay] = (attribute ?? '').trim().split(/\s+/).map(Number);
  if ([ax, ay].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) return { x: ax, y: ay };
  if (style['transform-origin']) {
    const box = boxOf(style) ?? slot;
    const [ox, oy] = percents(style['transform-origin'], [50, 35]);
    const x = box.left + (ox / 100) * box.width, y = box.top + (oy / 100) * box.height;
    return { x: r(clamp((x - picture.left) / picture.width, 0, 1), 3), y: r(clamp((y - picture.top) / picture.height, 0, 1), 3) };
  }
  // Where a face usually is in a talking shot: the middle of what shows, a third of the way down.
  return { x: r(clamp((slot.left + slot.width / 2 - picture.left) / picture.width, 0, 1), 3), y: r(clamp((slot.top + slot.height * 0.35 - picture.top) / picture.height, 0, 1), 3) };
}

/** Checks a framing before it is written. Returns why it cannot be, or nothing. */
export function problemWith(f: Framing, slot: Box): string | undefined {
  const { picture, anchor } = f;
  if (![picture.left, picture.top, picture.width, picture.height].every(Number.isFinite) || picture.width <= 0 || picture.height <= 0) return 'the picture needs a size';
  if (picture.width > slot.width * 40 || picture.height > slot.height * 40) return 'the picture is too large';
  if (picture.left + picture.width < slot.left || picture.left > slot.left + slot.width || picture.top + picture.height < slot.top || picture.top > slot.top + slot.height) return 'the picture would be entirely out of the frame';
  if (![anchor.x, anchor.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) return 'the anchor is a point of the picture, 0 to 1';
  return undefined;
}

/** How footage is written for a framing: its box is the picture (object-fit cover is then exact), and the transform origin is the anchor, so a zoom grows toward it. */
export function styleFor(f: Framing): Record<string, string> {
  const { picture: p, anchor: a } = f;
  return {
    left: `${r(p.left, 1)}px`, top: `${r(p.top, 1)}px`, width: `${r(p.width, 1)}px`, height: `${r(p.height, 1)}px`,
    'object-fit': 'cover', 'object-position': '', scale: '',
    'transform-origin': `${r(a.x * 100)}% ${r(a.y * 100)}%`,
  };
}

/** The anchor as a point of the slot (0 to 1), which the shot's camera moves aim at (data-face on the shot). */
export const anchorInSlot = (f: Framing, slot: Box): Point => ({
  x: r(clamp((f.picture.left + f.anchor.x * f.picture.width - slot.left) / slot.width, 0, 1), 3),
  y: r(clamp((f.picture.top + f.anchor.y * f.picture.height - slot.top) / slot.height, 0, 1), 3),
});
