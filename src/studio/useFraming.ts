// The framing of the selected footage, shared by the canvas (where it is dragged and zoomed) and the
// inspector (where it is typed). It is previewed at once in the player and saved as one undoable change on release.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { anchorOf, boxOf, centreOn, fill, fit, pictureOf, styleFor, zoomAbout, zoomOf, type Box, type Framing, type Point } from '../core/framing.ts';
import { find, type Clip, type Model, type Panel } from './api.ts';
import type { StageHandle } from './Stage.tsx';

export interface FrameEdit {
  id: string; panel: Panel; clip: Clip; slot: Box; aspect: number;
  saved: Framing; value: Framing;
  /** Other shots cut from the same footage, which can take the same framing. */
  siblings: Clip[]; all: boolean; setAll(all: boolean): void;
  preview(f: Framing): void; commit(f: Framing): void;
  /** How close the picture is: 1 just covers the slot. */
  zoom: number;
  /** Zooms keeping the anchor where it is on the screen, as a slider should. */
  zoomTo(zoom: number): Framing;
  /** Presets: cover the slot, show the whole picture, or the starting framing. */
  filled(): Framing; fitted(): Framing; reset(): Framing;
  /** Puts a point of the picture in the middle of the slot and makes it the anchor. */
  aimAt(point: Point): Framing;
}

/** The slot a piece of footage covers: its own box when it has one, else the whole frame. */
export const slotOf = (model: Model, panel: Panel, clip: Clip): Box => boxOf(panel.elements.find((e) => e.id === clip.footage?.slot)?.style ?? {}) ?? { left: 0, top: 0, width: model.width, height: model.height };

/** The same framing on another slot: the picture keeps its place and size relative to the slot. */
const onSlot = (f: Framing, from: Box, to: Box): Framing => {
  const k = to.width / from.width;
  return { ...f, picture: { left: to.left + (f.picture.left - from.left) * k, top: to.top + (f.picture.top - from.top) * k, width: f.picture.width * k, height: f.picture.height * k } };
};

const same = (a: Framing, b: Framing) => JSON.stringify(a) === JSON.stringify(b);

export function useFraming(model: Model, selected: string | null, stage: RefObject<StageHandle | null>, save: (panel: Panel, id: string, f: Framing, all: boolean) => void): FrameEdit | null {
  const found = find(model, selected);
  const clip = found && !found.element && found.clip.footage ? found.clip : null;
  const panel = found?.panel;
  const media = clip?.footage;
  // The picture's shape is only known once the player has loaded it.
  const [aspect, setAspect] = useState<number | undefined>();
  useEffect(() => {
    setAspect(undefined);
    if (!clip) return;
    let tries = 0;
    const ask = () => { const a = stage.current?.aspect(clip.id); if (a) { setAspect(a); return true; } return ++tries > 60; };
    if (ask()) return;
    const timer = setInterval(() => ask() && clearInterval(timer), 250);
    return () => clearInterval(timer);
  }, [clip?.id, media?.src]);

  const slot = clip && panel ? slotOf(model, panel, clip) : null;
  const key = JSON.stringify([media?.style, media?.anchor, slot, aspect]);
  const saved = useMemo<Framing | null>(() => {
    if (!media || !slot || !aspect) return null;
    const picture = pictureOf(media.style, slot, aspect);
    return { picture, anchor: anchorOf(media.style, media.anchor, picture, slot) };
  }, [key]);
  const [value, setValue] = useState<Framing | null>(saved);
  useEffect(() => setValue(saved), [saved]);
  const [all, setAll] = useState(false);
  useEffect(() => setAll(false), [clip?.id]);
  const live = useRef(value);
  live.current = value;

  if (!clip || !panel || !slot || !aspect || !saved || !value) return null;
  const siblings = panel.clips.filter((c) => c.footage?.src === media!.src);
  const targets = all ? siblings : [clip];
  const preview = (f: Framing) => {
    setValue(f);
    for (const c of targets) { const s = slotOf(model, panel, c); stage.current?.preview(c.id, styleFor(onSlot(f, slot, s))); }
  };
  const commit = (f: Framing) => { preview(f); if (!same(f, saved) || all) save(panel, clip.id, f, all); };
  const v = live.current ?? value;
  // The anchor on the screen: what stays put while zooming.
  const anchorAt = (f: Framing) => ({ x: f.picture.left + f.anchor.x * f.picture.width, y: f.picture.top + f.anchor.y * f.picture.height });
  return {
    id: clip.id, panel, clip, slot, aspect, saved, value, siblings, all, setAll, preview, commit,
    zoom: zoomOf(value.picture, slot, aspect),
    zoomTo: (zoom) => ({ ...v, picture: zoomAbout(v.picture, zoom, slot, aspect, anchorAt(v)) }),
    filled: () => ({ ...v, picture: fill(slot, aspect, 1, v.anchor) }),
    fitted: () => ({ ...v, picture: fit(slot, aspect) }),
    reset: () => ({ picture: fill(slot, aspect), anchor: { x: 0.5, y: 0.35 } }),
    aimAt: (point) => ({ ...v, anchor: point, picture: centreOn(v.picture, slot, point) }),
  };
}
