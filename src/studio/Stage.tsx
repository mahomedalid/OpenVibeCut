import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { BASE, find, type Model } from './api.ts';
import type { Effect } from '../effects/catalogue.ts';
import { EffectOverlay } from './EffectOverlay.tsx';
import { KeepMarker } from './KeepMarker.tsx';
import type { Profile, Still } from './effectsLab.ts';

interface Player { play(): void; pause(): void; seek(t: number): void; renderSeek?(t: number): void; getTime?(): number }
type Frame = HTMLIFrameElement & { contentWindow: Window & { __player?: Player; __renderReady?: boolean } };

export interface StageHandle {
  reload(): Promise<void>;
  seek(t: number): void;
  play(t: number): void;
  pause(): void;
  time(): number | undefined;
  preview(id: string, style: Record<string, string>): void;
  /** Repaints a background in another colour at once, ahead of it being saved. */
  recolour(id: string, colour: string | null): void;
  has(id: string): boolean;
  look(id: string): Look | undefined;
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
  onSelect(id: string | null): void; onStyle(id: string, style: Record<string, string>): void; onEditText(): void;
}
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
    if (v && Math.abs(v.currentTime - time) > (props.playing ? 0.15 : 0.01)) v.currentTime = time;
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
      const q = d.getElementById(`${panel.name}-q`)!.getBoundingClientRect();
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
      const q = doc()!.getElementById(`${panel.name}-q`)!.getBoundingClientRect();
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
    const d = drag.current;
    drag.current = null;
    setSnap({});
    if (d?.next) props.onStyle(d.id, d.next);
  }

  function down(e: React.PointerEvent) {
    const p = point(e);
    const found = hits(p.x, p.y);
    if (e.metaKey && selected) return props.onSelect(found[(found.indexOf(selected) + 1) % Math.max(1, found.length)] ?? null);
    const id = selected && found.includes(selected) ? selected : found[0] ?? null;
    props.onSelect(id);
    if (id) begin(e, 'move', id);
  }

  const box = selected && !props.playing ? boxOf(selected) : null;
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
      <div className="screen" style={screen} onPointerDown={down} onPointerMove={move} onPointerUp={end} onDoubleClick={props.onEditText}>
        {frames.map((f, i) => <iframe key={i} ref={f} title={`composition ${i}`} style={{ ...inner, opacity: i === front ? 1 : 0 }} />)}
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
          {flashing.map(([id, b]) => (
            <div key={id} className="agent-box" style={{ left: b!.x, top: b!.y, width: b!.w, height: b!.h }}><span className="tag">agent edited {id}</span></div>
          ))}
          {live && <div className={`agent-live${liveBox ? '' : ' idle'}`} style={liveBox ? { left: liveBox.x, top: liveBox.y, width: liveBox.w, height: liveBox.h } : undefined} aria-live="polite">
            <svg className="pointer" viewBox="0 0 16 16"><path d="M1 1l5 14 2.2-5.8L14 7z" /></svg>
            <span className="label"><b>{live.name}</b>{live.step ? ` ${live.step}` : ' is working'}</span>
          </div>}
          {!live && flashing[0] && <svg className="cursor" style={{ left: flashing[0][1]!.x + flashing[0][1]!.w, top: flashing[0][1]!.y + flashing[0][1]!.h }} viewBox="0 0 16 16"><path d="M1 1l5 14 2.2-5.8L14 7z" /></svg>}
        </div>
      </div>
    </div>
  );
});
