import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { BASE, find, type Model } from './api.ts';
import type { Effect } from '../effects/catalogue.ts';
import { EffectOverlay } from './EffectOverlay.tsx';
import { KeepMarker } from './KeepMarker.tsx';
import type { Profile, Still } from './effectsLab.ts';
import type { FrameEdit } from './useFraming.ts';
import { snap as snapTo, zoomAbout, zoomOf, ZOOM, type Framing } from '../core/framing.ts';

interface Player { play(): void; pause(): void; seek(t: number): void; renderSeek?(t: number): void; getTime?(): number }
type Frame = HTMLIFrameElement & { contentWindow: Window & { __player?: Player; __renderReady?: boolean } };

export interface StageHandle {
  reload(): Promise<void>;
  seek(t: number): void;
  play(t: number): void;
  pause(): void;
  time(): number | undefined;
  /** Where an element is on the screen now, if it is showing. */
  rect(id: string): DOMRect | undefined;
  preview(id: string, style: Record<string, string>): void;
  /** Repaints a background in another colour at once, ahead of it being saved. */
  recolour(id: string, colour: string | null): void;
  has(id: string): boolean;
  look(id: string): Look | undefined;
  /** A piece of footage's own shape, width over height, once its picture has loaded. */
  aspect(id: string): number | undefined;
}
export interface Look { color: string; background: string; image: string; size: number; align: string }
interface Props {
  model: Model; time: number; selected: string | null; flash: { ids: string[]; until: number } | null;
  focus: string | null; guides: boolean; compare: 'off' | 'side' | 'over' | 'diff'; opacity: number; playing: boolean;
  live?: { name: string; element?: string; step?: string } | null;
  /** Marking what stays in front of the person, for effects that cut them out. */
  keep?: { boxes: number[][]; onBox(box: number[]): void; onDone(): void } | null;
  /** The effect being chosen from the "/" menu, playing over the video. */
  effect?: { spec: Effect; still: Still | null; profile: Profile | null; photo: HTMLImageElement | null; point: number[] | null; colour?: string | null; onPoint(point: number[]): void } | null;
  /** The selected footage's framing: drawn on the canvas with handles to move, zoom and aim it. */
  framing?: FrameEdit | null;
  onSelect(id: string | null): void; onStyle(id: string, style: Record<string, string>): void; onEditText(): void;
}
interface FrameDrag { mode: 'move' | 'corner' | 'anchor'; x: number; y: number; start: Framing; next?: Framing }
interface Box { x: number; y: number; w: number; h: number }
interface Drag { mode: 'move' | 'scale' | 'rotate'; id: string; x: number; y: number; start: { tx: number; ty: number; scale: number; rotate: number }; ratio: { x: number; y: number }; box: Box; next?: Record<string, string> }

const OFFSETS: Record<string, [number, number]> = {};

export const Stage = forwardRef<StageHandle, Props>(function Stage(props, ref) {
  const { model, time, selected } = props;
  const frames = [useRef<Frame>(null), useRef<Frame>(null)];
  const [front, setFront] = useState(0);
  const frontRef = useRef(0);
  const area = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const timeRef = useRef(time);
  timeRef.current = time;
  const [size, setSize] = useState({ w: 800, h: 450 });
  const [, setTick] = useState(0);
  const drag = useRef<Drag | null>(null);
  const frameDrag = useRef<FrameDrag | null>(null);
  const framing = props.framing && !props.playing ? props.framing : null;
  const framingRef = useRef(framing);
  framingRef.current = framing;
  const [snap, setSnap] = useState<{ x?: number; y?: number }>({});

  const frame = () => frames[frontRef.current].current!;
  const player = () => frame()?.contentWindow?.__player;
  const doc = () => frame()?.contentDocument;
  const seek = (t: number) => {
    const p = player();
    if (p) (p.renderSeek ?? p.seek).call(p, t);
    setTick((n) => n + 1);
  };

  /** Loads the new version behind the current one, then swaps, so edits appear without a flash. */
  const loading = useRef(Promise.resolve());
  // One at a time: a second load of the hidden frame would leave the first waiting for ever.
  const reload = () => (loading.current = loading.current.then(load, load));
  const load = () => new Promise<void>((done) => {
    const back = 1 - frontRef.current;
    const next = frames[back].current!;
    next.onload = () => {
      let tries = 0;
      const wait = setInterval(() => {
        const w = next.contentWindow;
        const mounted = model.panels.every((p) => next.contentDocument?.getElementById(p.name === 'captions' ? 'caps' : `${p.name}-q`));
        if ((w.__player && w.__renderReady !== false && mounted) || ++tries > 150) {
          clearInterval(wait);
          const p = w.__player;
          if (p) (p.renderSeek ?? p.seek).call(p, timeRef.current);
          setTimeout(() => { frontRef.current = back; setFront(back); setTick((n) => n + 1); done(); }, 200);
        }
      }, 80);
    };
    next.src = `${BASE}/comp/index.html?v=${Date.now()}`;
  });

  useImperativeHandle(ref, () => ({
    reload,
    seek,
    play: (t) => { const p = player(); p?.seek(t); p?.play(); void video.current?.play().catch(() => {}); },
    pause: () => { player()?.pause(); video.current?.pause(); },
    time: () => player()?.getTime?.(),
    rect: (id) => {
      const box = boxOf(id), on = area.current?.querySelector('.overlay')?.getBoundingClientRect();
      return box && on ? new DOMRect(on.left + box.x, on.top + box.y, box.w, box.h) : undefined;
    },
    recolour: (id, colour) => {
      const clip = doc()?.getElementById(id), view = doc()?.defaultView;
      if (!clip || !view) return;
      const content = JSON.parse(clip.dataset.content || '{}');
      clip.dataset.content = JSON.stringify({ ...content, colour: colour ?? undefined });
      view.dispatchEvent(new view.CustomEvent('hf-seek', { detail: { time: player()?.getTime?.() ?? 0 } }));
    },
    preview: (id, style) => {
      const element = doc()?.getElementById(id);
      for (const [k, v] of Object.entries(style)) element?.style.setProperty(k, v);
      seek(timeRef.current);
    },
    has: (id) => !!doc()?.getElementById(id),
    aspect: (id) => {
      // The element lives in the preview's own document, so it is told apart by its tag, not by instanceof.
      const media = doc()?.getElementById(id);
      const [w, h] = media?.tagName === 'VIDEO' ? [(media as HTMLVideoElement).videoWidth, (media as HTMLVideoElement).videoHeight] : media?.tagName === 'IMG' ? [(media as HTMLImageElement).naturalWidth, (media as HTMLImageElement).naturalHeight] : [0, 0];
      return w > 0 && h > 0 ? w / h : undefined;
    },
    look: (id) => {
      const element = doc()?.getElementById(id);
      if (!element) return undefined;
      const s = element.ownerDocument.defaultView!.getComputedStyle(element);
      return { color: s.color, background: s.backgroundColor, image: s.backgroundImage === 'none' ? '' : s.backgroundImage, size: parseFloat(s.fontSize), align: s.textAlign };
    },
  }));

  useEffect(() => { void reload(); }, []);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const v = video.current;
    // While playing, React hears the time only a few times a second: only a real drift is corrected.
    if (v && Math.abs(v.currentTime - time) > (props.playing ? 0.6 : 0.01)) v.currentTime = time;
  }, [time, props.compare, props.playing]);

  // Which part of the frame is shown: everything, or one panel.
  model.panels.forEach((p) => {
    const q = doc()?.getElementById(`${p.name}-q`);
    if (q?.offsetWidth) OFFSETS[p.name] = [q.offsetLeft, q.offsetTop];
  });
  const focused = props.focus ? doc()?.getElementById(`${props.focus}-q`) : null;
  const view = focused ? { x: focused.offsetLeft, y: focused.offsetTop, w: focused.offsetWidth, h: focused.offsetHeight } : { x: 0, y: 0, w: model.width, h: model.height };
  const columns = props.compare === 'side' ? 2 : 1;
  const k = Math.max(0.05, Math.min((size.w - 28 - (columns - 1) * 14) / columns / view.w, (size.h - 28) / view.h));
  const screen = { width: view.w * k, height: view.h * k };
  const inner = { transform: `scale(${k}) translate(${-view.x}px, ${-view.y}px)`, width: model.width, height: model.height };
  const kRef = useRef(k), viewRef = useRef(view);
  kRef.current = k; viewRef.current = view;

  function boxOf(id: string): Box | null {
    const element = doc()?.getElementById(id);
    if (!element) return null;
    const clip = element.closest('.clip');
    if (clip && element.ownerDocument.defaultView!.getComputedStyle(clip).visibility === 'hidden') return null;
    const r = element.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { x: (r.left - view.x) * k, y: (r.top - view.y) * k, w: r.width * k, h: r.height * k };
  }

  const point = (e: React.PointerEvent) => {
    const r = e.currentTarget.closest('.screen')!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / k + view.x, y: (e.clientY - r.top) / k + view.y };
  };

  /** Where the footage's own coordinates start, in the frame: its slot's numbers are measured from there. */
  function originOf(id: string) {
    const element = doc()?.getElementById(id);
    const parent = element?.offsetParent as HTMLElement | null | undefined;
    if (!element) return null;
    if (!parent) return { x: 0, y: 0 };
    const r = parent.getBoundingClientRect();
    return { x: r.left + parent.clientLeft, y: r.top + parent.clientTop };
  }

  function beginFrame(e: React.PointerEvent, mode: FrameDrag['mode']) {
    const f = framingRef.current;
    if (!f) return;
    e.stopPropagation();
    e.currentTarget.closest('.screen')!.setPointerCapture(e.pointerId);
    const p = point(e);
    frameDrag.current = { mode, x: p.x, y: p.y, start: f.value };
  }

  function moveFrame(e: React.PointerEvent) {
    const d = frameDrag.current, f = framingRef.current, o = f && originOf(f.id);
    if (!d || !f || !o) return;
    const p = point(e), dx = p.x - d.x, dy = p.y - d.y;
    if (!d.next && Math.hypot(dx, dy) * k < 3) return;
    const { picture } = d.start, slot = f.slot;
    // The pointer in the slot's own coordinates.
    const at = { x: p.x - o.x, y: p.y - o.y };
    let next: Framing = d.start, lines: { x?: number; y?: number } = {};
    if (d.mode === 'move') {
      let mx = dx, my = dy;
      if (e.shiftKey) Math.abs(mx) > Math.abs(my) ? (my = 0) : (mx = 0);
      const moved = { ...picture, left: picture.left + mx, top: picture.top + my };
      const snapped = e.altKey ? { picture: moved, lines: {} } : snapTo(moved, slot, 8 / k);
      next = { ...d.start, picture: snapped.picture };
      lines = { x: snapped.lines.x === undefined ? undefined : snapped.lines.x + o.x, y: snapped.lines.y === undefined ? undefined : snapped.lines.y + o.y };
    } else if (d.mode === 'corner') {
      // Corners zoom about the middle of the picture, keeping its shape.
      const cx = picture.left + picture.width / 2, cy = picture.top + picture.height / 2;
      const factor = Math.hypot(at.x - cx, at.y - cy) / Math.max(1, Math.hypot(d.x - o.x - cx, d.y - o.y - cy));
      const zoom = Math.min(ZOOM.most, Math.max(ZOOM.least, zoomOf(picture, slot, f.aspect) * factor));
      next = { ...d.start, picture: zoomAbout(picture, zoom, slot, f.aspect, { x: cx, y: cy }) };
    } else if (d.mode === 'anchor') {
      const clamp01 = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
      next = { ...d.start, anchor: { x: clamp01((at.x - picture.left) / picture.width), y: clamp01((at.y - picture.top) / picture.height) } };
    }
    d.next = next;
    setSnap(lines);
    f.preview(next);
  }

  function endFrame() {
    const d = frameDrag.current;
    frameDrag.current = null;
    setSnap({});
    if (d?.next) framingRef.current?.commit(d.next);
  }

  // Scrolling over the selected footage zooms it about the pointer; it is saved once the wheel rests.
  useEffect(() => {
    const element = area.current;
    if (!element) return;
    let rest: ReturnType<typeof setTimeout> | undefined, pending: Framing | undefined;
    const wheel = (e: WheelEvent) => {
      const f = framingRef.current, o = f && originOf(f.id), on = element.querySelector('.screen:last-child')?.getBoundingClientRect();
      if (!f || !o || !on || !(e.target as HTMLElement).closest('.screen')) return;
      e.preventDefault();
      const kk = kRef.current, v = viewRef.current;
      const at = { x: (e.clientX - on.left) / kk + v.x - o.x, y: (e.clientY - on.top) / kk + v.y - o.y };
      const base = pending ?? f.value;
      const zoom = zoomOf(base.picture, f.slot, f.aspect) * Math.exp(-e.deltaY * 0.0015);
      pending = { ...base, picture: zoomAbout(base.picture, zoom, f.slot, f.aspect, at) };
      f.preview(pending);
      clearTimeout(rest);
      rest = setTimeout(() => { if (pending) framingRef.current?.commit(pending); pending = undefined; }, 350);
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => { element.removeEventListener('wheel', wheel); clearTimeout(rest); };
  }, []);

  function hits(x: number, y: number) {
    const d = doc();
    if (!d) return [];
    const ids: string[] = [];
    // Invisible and full-frame layers must not swallow clicks, so test boxes rather than paint.
    for (const panel of model.panels) for (const e of panel.elements) {
      const element = d.getElementById(e.id);
      const clip = d.getElementById(e.clip);
      if (!element || !clip || d.defaultView!.getComputedStyle(clip).visibility === 'hidden' || d.defaultView!.getComputedStyle(clip).display === 'none') continue;
      const style = d.defaultView!.getComputedStyle(element);
      if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) < 0.05) continue;
      const r = element.getBoundingClientRect();
      // Captions live in #caps; a panel without its container on the page is not shown, so nothing in it is hit.
      const root = d.getElementById(panel.name === 'captions' ? 'caps' : `${panel.name}-q`) ?? d.getElementById(`${panel.name}-q`);
      if (!root) continue;
      const q = root.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom || x < q.left || x > q.right || y < q.top || y > q.bottom) continue;
      ids.push(e.id);
    }
    const area = (id: string) => { const r = d.getElementById(id)!.getBoundingClientRect(); return r.width * r.height; };
    return ids.sort((a, b) => area(a) - area(b));
  }

  function begin(e: React.PointerEvent, mode: Drag['mode'], id: string) {
    const element = doc()?.getElementById(id);
    const found = find(model, id);
    if (!element || !found?.element) return;
    e.stopPropagation();
    e.currentTarget.closest('.screen')!.setPointerCapture(e.pointerId);
    const style = found.element.style;
    const [tx = 0, ty = 0] = (style.translate ?? '').split(' ').map(parseFloat).filter(Number.isFinite);
    const before = element.getBoundingClientRect(), old = element.style.translate;
    // Parents may be scaled, so measure how far one pixel of translate really moves the element.
    element.style.translate = `${tx + 100}px ${ty + 100}px`;
    const after = element.getBoundingClientRect();
    element.style.translate = old;
    const ratio = { x: (after.left - before.left) / 100 || 1, y: (after.top - before.top) / 100 || 1 };
    const p = point(e);
    drag.current = { mode, id, x: p.x, y: p.y, ratio, box: { x: before.left, y: before.top, w: before.width, h: before.height }, start: { tx, ty, scale: parseFloat(style.scale ?? '1') || 1, rotate: parseFloat(style.rotate ?? '0') || 0 } };
  }

  function move(e: React.PointerEvent) {
    if (frameDrag.current) return moveFrame(e);
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    const element = doc()!.getElementById(d.id)!;
    const cx = d.box.x + d.box.w / 2, cy = d.box.y + d.box.h / 2;
    if (d.mode === 'move') {
      let dx = p.x - d.x, dy = p.y - d.y;
      if (Math.hypot(dx, dy) * k < 3 && !d.next) return;
      if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
      const panel = find(model, d.id)!.panel;
      const q = (doc()!.getElementById(panel.name === 'captions' ? 'caps' : `${panel.name}-q`) ?? doc()!.getElementById(`${panel.name}-q`) ?? doc()!.body).getBoundingClientRect();
      const guide: { x?: number; y?: number } = {};
      if (!e.altKey) {
        const centreX = q.left + q.width / 2, centreY = q.top + q.height / 2;
        if (Math.abs(cx + dx - centreX) < 6 / k) { dx = centreX - cx; guide.x = centreX; }
        if (Math.abs(cy + dy - centreY) < 6 / k) { dy = centreY - cy; guide.y = centreY; }
      }
      setSnap(guide);
      d.next = { translate: `${Math.round(d.start.tx + dx / d.ratio.x)}px ${Math.round(d.start.ty + dy / d.ratio.y)}px` };
    } else if (d.mode === 'scale') {
      const factor = Math.hypot(p.x - cx, p.y - cy) / Math.max(1, Math.hypot(d.x - cx, d.y - cy));
      d.next = { scale: String(Math.round(Math.max(0.05, d.start.scale * factor) * 100) / 100) };
    } else {
      let angle = d.start.rotate + ((Math.atan2(p.y - cy, p.x - cx) - Math.atan2(d.y - cy, d.x - cx)) * 180) / Math.PI;
      if (e.shiftKey) angle = Math.round(angle / 15) * 15;
      d.next = { rotate: `${Math.round(angle * 10) / 10}deg` };
    }
    for (const [name, value] of Object.entries(d.next)) element.style.setProperty(name, value);
    setTick((n) => n + 1);
  }

  function end() {
    if (frameDrag.current) return endFrame();
    const d = drag.current;
    drag.current = null;
    setSnap({});
    if (d?.next) props.onStyle(d.id, d.next);
  }

  function down(e: React.PointerEvent) {
    const p = point(e);
    const found = hits(p.x, p.y);
    if (e.metaKey && selected) return props.onSelect(found[(found.indexOf(selected) + 1) % Math.max(1, found.length)] ?? null);
    // Footage is not a layout element, so a press inside its slot is taken as on it, unless an item sits on top.
    const f = framing, o = f && originOf(f.id);
    if (f && o && !e.metaKey) {
      const x = p.x - o.x, y = p.y - o.y, s = f.slot;
      // Layers as big as the shot (a caption track, an effect over the frame) do not count as on top of it.
      const small = (id: string) => { const r = doc()!.getElementById(id)!.getBoundingClientRect(); return r.width * r.height < s.width * s.height * 0.5; };
      const onTop = found.find((id) => id !== f.clip.footage?.slot && small(id));
      if (x >= s.left && x <= s.left + s.width && y >= s.top && y <= s.top + s.height && !onTop) return beginFrame(e, 'move');
    }
    const id = selected && found.includes(selected) ? selected : found[0] ?? null;
    props.onSelect(id);
    if (id && framing && id === framing.id) return beginFrame(e, 'move');
    if (id) begin(e, 'move', id);
  }

  const box = selected && !props.playing && !framing ? boxOf(selected) : null;
  const origin = framing ? originOf(framing.id) : null;
  // The framing in screen pixels, over the player.
  const onScreen = (x: number, y: number) => ({ x: (origin!.x + x - view.x) * k, y: (origin!.y + y - view.y) * k });
  const tool = framing && origin ? (() => {
    const { picture: p, anchor: a } = framing.value;
    const pic = onScreen(p.left, p.top), dot = onScreen(p.left + a.x * p.width, p.top + a.y * p.height);
    // Corners past the edge of the view are pinned to it, so a zoomed-in picture can still be grabbed.
    const shown = area.current?.getBoundingClientRect(), own = area.current?.querySelector('.screen:last-child')?.getBoundingClientRect();
    const pin = (x: number, y: number) => !shown || !own ? { x, y } : {
      x: Math.min(shown.right - own.left - 10, Math.max(shown.left - own.left + 10, x)),
      y: Math.min(shown.bottom - own.top - 10, Math.max(shown.top - own.top + 10, y)),
    };
    const w = p.width * k, h = p.height * k;
    return {
      corners: { nw: pin(pic.x, pic.y), ne: pin(pic.x + w, pic.y), sw: pin(pic.x, pic.y + h), se: pin(pic.x + w, pic.y + h) },
      picture: { left: pic.x, top: pic.y, width: w, height: h },
      dot,
    };
  })() : null;
  const editable = !!find(model, selected)?.element;
  const live = props.live ?? null;
  const liveBox = live?.element ? boxOf(live.element) : null;
  const flashing = props.flash && Date.now() < props.flash.until ? props.flash.ids.map((id) => [id, boxOf(id)] as const).filter(([, b]) => b).slice(0, 4) : [];

  return (
    <div className="area" ref={area}>
      {props.compare === 'side' && (
        <div className="screen" style={screen}>
          <video ref={video} key={props.model.reference} src={`${BASE}/reference.mp4?v=${encodeURIComponent(props.model.reference)}`} muted playsInline style={inner} />
          <span className="tag">reference</span>
        </div>
      )}
      <div className={`screen${tool ? ' framing' : ''}`} style={screen} onPointerDown={down} onPointerMove={move} onPointerUp={end} onDoubleClick={props.onEditText}>
        {frames.map((f, i) => <iframe key={i} ref={f} title={`composition ${i}`} style={{ ...inner, opacity: i === front ? 1 : 0, ...(tool && { clipPath: `inset(${view.y}px ${model.width - view.x - view.w}px ${model.height - view.y - view.h}px ${view.x}px)` }) }} />)}
        {(props.compare === 'over' || props.compare === 'diff') && <video ref={video} key={props.model.reference} src={`${BASE}/reference.mp4?v=${encodeURIComponent(props.model.reference)}`} muted playsInline style={{ ...inner, opacity: props.compare === 'diff' ? 1 : props.opacity, zIndex: 2, ...(props.compare === 'diff' ? { mixBlendMode: 'difference' as const } : {}) }} />}
        {props.effect && !props.playing && <EffectOverlay key={props.effect.spec.id} {...props.effect} frame={() => [...(doc()?.querySelectorAll<HTMLVideoElement>('#cut-q video.clip') ?? [])].find((v) => v.ownerDocument.defaultView!.getComputedStyle(v).visibility !== 'hidden') ?? null} />}
        {props.keep && !props.playing && <KeepMarker {...props.keep} />}
        <div className="overlay">
          {props.guides && !props.focus && <><i className="guide v" style={{ left: '50%' }} /><i className="guide h" style={{ top: '50%' }} /><i className="safe" /></>}
          {snap.x !== undefined && <i className="snap v" style={{ left: (snap.x - view.x) * k }} />}
          {snap.y !== undefined && <i className="snap h" style={{ top: (snap.y - view.y) * k }} />}
          {box && (
            <div className="selection" style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
              <span className="tag">{selected}</span>
              {editable && <>
                <b className="handle rotate" onPointerDown={(e) => begin(e, 'rotate', selected!)} />
                <b className="handle corner" onPointerDown={(e) => begin(e, 'scale', selected!)} />
              </>}
            </div>
          )}
          {tool && <div className="frame-tool">
            <div className="frame-tool__picture" style={tool.picture} />
            {(['nw', 'ne', 'sw', 'se'] as const).map((c) => <b key={c} className={`frame-tool__corner ${c}`} style={{ left: tool.corners[c].x, top: tool.corners[c].y }} title="Drag to zoom" onPointerDown={(e) => beginFrame(e, 'corner')} />)}
            <b className="frame-tool__anchor" style={{ left: tool.dot.x, top: tool.dot.y }} title="Where zooms and camera moves aim: put it on the face" onPointerDown={(e) => beginFrame(e, 'anchor')} />
            <span className="tag">{Math.round(framing!.zoom * 100)}%</span>
          </div>}
          {flashing.map(([id, b]) => (
            <div key={id} className="agent-box" style={{ left: b!.x, top: b!.y, width: b!.w, height: b!.h }}><span className="tag">agent edited {id}</span></div>
          ))}
          {liveBox && <div className="agent-live" style={{ left: liveBox.x, top: liveBox.y, width: liveBox.w, height: liveBox.h }} />}
        </div>
      </div>
    </div>
  );
});
