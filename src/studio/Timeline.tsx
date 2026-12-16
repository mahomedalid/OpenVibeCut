import { Select } from './Select.tsx';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { clock, type Clip, type Model, type Op, type Panel, type Sound } from './api.ts';
import { EFFECTS } from '../effects/catalogue.ts';
import { Filmstrip, Waveform } from './Filmstrip.tsx';
import { Icon, type IconName } from './icons.tsx';
import { clipName, MOVES, shots, soundName, time as at } from './plain.ts';
import { playhead } from './playhead.ts';
import { pack, rows, shotOf, type Bar } from './timelineModel.ts';

const SFX = ['whoosh', 'pop', 'click', 'ding', 'boom', 'riser'];
/** The width of the column of track icons. */
const HEAD = 96;

interface Props {
  model: Model; time: number; playing: boolean; selected: string | null; flash: { ids: string[]; until: number } | null;
  onToggle(): void; onSeek(t: number): void; onSelect(id: string | null): void; onTiming(panel: Panel, clip: Clip): void;
  onOp(op: Op | { type: 'sound-add'; kind: string; at: number } | { type: 'sound-set'; id: string; start?: number; volume?: number } | { type: 'sound-remove'; id: string }): void;
  onAudio(): void;
}
/** Pixels for each second when a video is too long to fit: wide enough to see a cut and its thumbnails. */
const READABLE = 60;
type Mode = 'move' | 'left' | 'right';
interface Drag { panel: Panel; clip: Clip; mode: Mode; x: number; next: Clip }

/** While playing, a new time alone does not draw the timeline again: the playhead moves by itself (see playhead.ts).
 * Callbacks are compared by kind, not by identity: the editor makes new ones on every draw. */
export const Timeline = memo(TimelineView, (a, b) => {
  for (const key of Object.keys(b) as (keyof Props)[]) {
    if (key === 'time' || typeof b[key] === 'function') continue;
    if (key === 'flash') { if (a.flash?.ids.join() !== b.flash?.ids.join() || a.flash?.until !== b.flash?.until) return false; continue; }
    if (a[key] !== b[key]) return false;
  }
  return b.playing || a.time === b.time;
});

function TimelineView(props: Props) {
  const { model, time } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [slide, setSlide] = useState<{ id: string; x: number; from: number; start: number } | null>(null);
  // Sound effects and music are not clips in a composition, so they are picked here.
  const [heard, setHeard] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    observer.observe(scroller.current!);
    return () => observer.disconnect();
  }, []);
  // At zoom 1 a short video fills the width, and a long one keeps a readable size and scrolls, instead of squeezing everything in.
  // "Fit" is the one way to see all of it at once.
  const fit = Math.max(100, width - HEAD - 14) / model.duration;
  const base = Math.max(READABLE, fit);
  const least = fit / base;
  const px = base * zoom;
  const span = px * model.duration;
  const tracks = useMemo(() => rows(model), [model]);

  // Only the bars in view, and a screen either side, are drawn: a long cut has hundreds, each with its own filmstrip.
  const [view, setView] = useState({ left: 0, width: 2000 });
  useEffect(() => {
    const el = scroller.current!;
    let id = 0;
    const read = () => { id = 0; setView((v) => (Math.abs(v.left - el.scrollLeft) < el.clientWidth / 4 && v.width === el.clientWidth ? v : { left: el.scrollLeft, width: el.clientWidth })); };
    const later = () => { if (!id) id = requestAnimationFrame(read); };
    read();
    el.addEventListener('scroll', later, { passive: true });
    return () => { el.removeEventListener('scroll', later); cancelAnimationFrame(id); };
  }, [width]);

  // The playhead, the clock and the view follow the time every frame, drawn by hand: React only hears it a few times a second.
  // The view turns the page while playing, and goes to wherever a click elsewhere sent it.
  const line = useRef<HTMLDivElement>(null), shown = useRef<HTMLElement>(null);
  const follow = useRef({ px, playing: props.playing });
  follow.current = { px, playing: props.playing };
  useLayoutEffect(() => {
    const draw = (t: number, scroll = true) => {
      const el = scroller.current, { px, playing } = follow.current;
      if (line.current) line.current.style.transform = `translateX(${t * px}px)`;
      if (shown.current) shown.current.textContent = at(t);
      if (!el || !scroll) return;
      const x = t * px, seen = el.clientWidth - HEAD - 40;
      if (x < el.scrollLeft || x > el.scrollLeft + seen) el.scrollLeft = Math.max(0, x - (playing ? 40 : seen / 2));
    };
    draw(playhead.get(), false);
    return playhead.on((t) => draw(t));
  }, [px, props.playing]);

  // Pinch, or Ctrl/Cmd with the wheel, zooms about the moment under the cursor.
  const anchor = useRef<{ t: number; x: number } | null>(null);
  const scale = useRef(px), floor = useRef(least);
  scale.current = px;
  floor.current = least;
  useEffect(() => {
    const el = scroller.current!;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const x = e.clientX - el.getBoundingClientRect().left - HEAD;
      anchor.current = { t: (el.scrollLeft + x) / scale.current, x };
      setZoom((z) => Math.max(floor.current, Math.min(20, z * Math.exp(-Math.max(-30, Math.min(30, e.deltaY)) * 0.01))));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  useLayoutEffect(() => {
    if (anchor.current) scroller.current!.scrollLeft = anchor.current.t * px - anchor.current.x;
    anchor.current = null;
  }, [px]);

  // A faint line follows the mouse and says what time a click would go to. Moved by hand, so hovering redraws nothing.
  const ghost = useRef<HTMLDivElement>(null);
  const hover = (e: React.PointerEvent) => {
    const el = scroller.current!, line = ghost.current!;
    const x = e.clientX - el.getBoundingClientRect().left - HEAD, t = (el.scrollLeft + x) / px;
    line.hidden = x < 0 || t > model.duration;
    line.style.left = `${HEAD + t * px}px`;
    line.firstElementChild!.textContent = clock(Math.max(0, t));
  };

  const timeAt = (e: React.PointerEvent) => (e.clientX - e.currentTarget.getBoundingClientRect().left) / px;
  const scrub = {
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); setHeard(null); props.onSeek(timeAt(e)); },
    onPointerMove: (e: React.PointerEvent) => {
      if (!e.buttons) return;
      // Scrubbing to either edge brings the rest of the video into view.
      const el = scroller.current!, box = el.getBoundingClientRect();
      if (e.clientX > box.right - 30) el.scrollLeft += 16;
      else if (e.clientX < box.left + HEAD + 30) el.scrollLeft -= 16;
      props.onSeek(timeAt(e));
    },
  };
  // Blocks keep their own presses for dragging and trimming; a press that did not move also takes the playhead there.
  const pressed = useRef<number | null>(null);
  const goTo = {
    onPointerDownCapture: (e: React.PointerEvent) => { pressed.current = (e.target as Element).closest('.chunk, .sfx, .song') ? e.clientX : null; },
    onPointerUpCapture: (e: React.PointerEvent) => { if (pressed.current !== null && Math.abs(e.clientX - pressed.current) <= 2) props.onSeek(timeAt(e)); pressed.current = null; },
  };
  // Escape puts a dragged block back.
  useEffect(() => {
    if (!drag) return;
    const press = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrag(null); };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [!!drag]);

  const edges = (skip: string) => [0, model.duration, playhead.get(), ...model.panels.flatMap((p) => p.clips.filter((c) => c.id !== skip).flatMap((c) => [c.start, c.start + c.duration]))];
  const snapped = (t: number, skip: string) => edges(skip).find((e) => Math.abs(e - t) * px < 7) ?? Math.round(t * 60) / 60;

  function move(e: React.PointerEvent) {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x) < 3 && drag.next === drag.clip) return;
    const d = (e.clientX - drag.x) / px, c = drag.clip, end = c.start + c.duration;
    let next: Clip;
    if (drag.mode === 'move') {
      let start = snapped(c.start + d, c.id);
      if (start === Math.round((c.start + d) * 60) / 60) start = snapped(end + d, c.id) - c.duration;
      next = { ...c, start: Math.max(0, Math.min(model.duration - 0.05, start)) };
    } else if (drag.mode === 'right') next = { ...c, duration: Math.max(0.05, Math.min(model.duration, snapped(end + d, c.id)) - c.start) };
    else {
      // Trimming the head keeps the same moment of the animation at the same point on the timeline.
      const start = Math.max(0, c.start - c.offset / c.rate, Math.min(end - 0.05, snapped(c.start + d, c.id)));
      next = { ...c, start, duration: end - start, offset: c.offset + (start - c.start) * c.rate };
    }
    setDrag({ ...drag, next });
  }
  function finish() {
    if (drag && drag.next !== drag.clip) props.onTiming(drag.panel, drag.next);
    setDrag(null);
  }

  const all = shots(model);
  const live = (c: { start: number; duration: number }) => time >= c.start && time < c.start + c.duration;
  const owner = (id: string | null) => all.find((s) => s.clip.id === id || s.panel.clips.some((c) => c.id === id && c.follows === s.clip.id));
  /** Split acts on the selected shot when the playhead is in it, otherwise on the shot under the playhead. */
  const picked = owner(props.selected);
  const under = (t: number) => { const on = (c: Clip) => t >= c.start && t < c.start + c.duration; return picked && on(picked.clip) ? picked : all.find((s) => on(s.clip)); };
  const toSplit = under(time);
  const sound = model.sounds.find((s) => !props.selected && s.id === heard);
  const captions = model.panels.find((p) => p.name === 'captions');
  const added = model.panels.flatMap((panel) => panel.elements.filter((e) => e.id === props.selected && e.added).map((e) => ({ panel, e })))[0];
  const clipPicked = model.panels.flatMap((panel) => panel.clips.filter((c) => c.id === props.selected && c.move === undefined && !c.follows).map((c) => ({ panel, c })))[0];

  const musicSelected = heard === "music" && !!model.audio && !props.selected;

  function remove() {
    if (musicSelected) {
      setHeard(null);
      return props.onOp({ type: "audio", src: null });
    }
    if (sound) { setHeard(null); return props.onOp({ type: 'sound-remove', id: sound.id }); }
    const op: Op | null = picked ? { type: 'cut-shot', file: picked.panel.file, id: picked.clip.id }
      : added ? { type: 'remove', file: added.panel.file, id: added.e.id }
      : clipPicked ? { type: 'remove-clip', file: clipPicked.panel.file, id: clipPicked.c.id } : null;
    if (op) { props.onSelect(null); props.onOp(op); }
  }
  // Asked at the moment of the split: while playing, this view is not drawn again for every new time.
  const split = () => { const t = playhead.get(), s = under(t); if (s) props.onOp({ type: 'split', file: s.panel.file, id: s.clip.id, at: +t.toFixed(2) }); };
  const removable = !!(musicSelected || sound || picked || added || clipPicked);

  const keys = useRef({ split, remove, removable });
  keys.current = { split, remove, removable };
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === 's') keys.current.split();
      if ((e.key === 'Delete' || e.key === 'Backspace') && keys.current.removable) { e.preventDefault(); keys.current.remove(); }
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const stops = [0, ...tracks.cuts, model.duration];
  const previous = () => props.onSeek([...stops].reverse().find((t) => t < playhead.get() - 0.15) ?? 0);
  const following = () => props.onSeek(stops.find((t) => t > playhead.get() + 0.05) ?? model.duration);

  const step = [0.25, 0.5, 1, 2, 5, 10, 30].find((s) => s * px > 64) ?? 60;
  const flashing = props.flash && Date.now() < props.flash.until ? props.flash.ids : [];
  const state = (id: string, panel?: Panel) => `${props.selected === id ? ' on' : ''}${flashing.some((f) => f === id || panel?.elements.some((e) => e.id === f && e.clip === id)) ? ' hot' : ''}`;

  /** A block that can be dragged to move it, or by an edge to trim it. */
  const grab = (bar: Bar) => {
    const c = drag?.clip.id === bar.clip.id ? drag.next : bar.clip;
    // While its shot is dragged, footage previews the same change.
    const shown: Clip = drag && drag.clip.id === bar.clip.follows && c.footage
      ? { ...c, start: drag.next.start, duration: drag.next.duration, footage: { ...c.footage, trim: Math.max(0, c.footage.trim + drag.next.offset - drag.clip.offset) } }
      : c;
    const start = (mode: Mode) => (e: React.PointerEvent) => {
      e.stopPropagation();
      e.currentTarget.closest('.chunk')!.setPointerCapture(e.pointerId);
      setHeard(null);
      props.onSelect(c.id);
      // Footage that follows a shot is retimed through the shot, so the two stay together.
      const target = shotOf(bar.panel, bar.clip) ?? bar.clip;
      setDrag({ panel: bar.panel, clip: target, mode, x: e.clientX, next: target });
    };
    return {
      shown,
      props: {
        'data-id': c.id, style: { left: shown.start * px, width: Math.max(3, shown.duration * px) },
        onPointerDown: start('move'), onPointerMove: (e: React.PointerEvent) => { e.stopPropagation(); move(e); }, onPointerUp: finish,
      },
      handles: <><i className="trim l" onPointerDown={start('left')} /><i className="trim r" onPointerDown={start('right')} /></>,
    };
  };

  /** Something that lives inside a clip: click to select it. */
  const inside = (bar: Bar, kind: string) => {
    const id = bar.element?.id ?? bar.clip.id;
    return <div key={bar.key} data-id={id} className={`chunk ${kind} fixed${state(id)}`} style={{ left: bar.start * px, width: Math.max(3, bar.duration * px) }} title={bar.text}
      onPointerDown={(e) => { e.stopPropagation(); setHeard(null); props.onSelect(id); }}>{bar.duration * px > bar.text.length * 6.4 + 12 && bar.text}</div>;
  };

  const captionBar = (bar: Bar) => {
    if (bar.element?.said) return inside(bar, 'cap');
    const { shown, props: at_, handles } = grab(bar);
    // A word is only written where it can be read; narrow ones are plain blocks.
    return <div key={bar.key} {...at_} className={`chunk cap${state(shown.id, bar.panel)}${live(shown) ? ' cur' : ''}`} title={bar.text}>
      {shown.duration * px > bar.text.length * 6.4 + 12 && bar.text}{handles}</div>;
  };

  const graphicBar = (bar: Bar) => {
    const { shown, props: at_, handles } = grab(bar);
    return <div key={bar.key} {...at_} className={`chunk gfx${state(shown.id, bar.panel)}`} title={bar.text}>{bar.text}{handles}</div>;
  };

  const effectBar = (bar: Bar) => {
    const { shown, props: at_, handles } = grab(bar);
    const applied = bar.clip.effect!, name = EFFECTS.find((e) => e.id === applied.name)?.name ?? applied.name;
    const note = applied.cutout === 'preparing' ? ' · preparing' : applied.cutout === 'failed' ? ' · failed' : '';
    return <div key={bar.key} {...at_} className={`chunk fx${applied.by === 'agent' ? ' by-agent' : ''}${applied.cutout && applied.cutout !== 'ready' ? ` ${applied.cutout}` : ''}${state(shown.id, bar.panel)}`}
      title={`${name}${note}${applied.by === 'agent' && applied.why ? `\nYour agent: ${applied.why}` : ''}`}>{name}{note}{handles}</div>;
  };

  const shotFor = (bar: Bar) => all.find((s) => s.panel === bar.panel && s.clip.id === bar.clip.follows);

  const videoBar = (bar: Bar) => {
    const { shown, props: at_, handles } = grab(bar);
    const shot = shotFor(bar);
    return (
      <div key={bar.key} {...at_} className={`chunk shot${state(shown.id)}${shot && props.selected === shot.clip.id ? ' on' : ''}`} title={`${clipName(model, bar.panel, bar.clip)}, ${shown.duration.toFixed(1)} s`}>
        <div className="frames"><Filmstrip clip={shown} px={px} shape={model.width / model.height} /></div>
        {handles}
      </div>
    );
  };

  /** The camera of each shot, on a row of its own: held still until a move is picked. */
  const cameraBar = (bar: Bar) => {
    const shot = shotFor(bar);
    if (!shot) return null;
    const { shown } = grab(bar), wide = shown.duration * px, move = shot.clip.move ?? 'static';
    return (
      <div key={bar.key} className={`chunk cam${move === 'static' ? ' still' : ''}`} title={MOVES.find(([value]) => value === move)?.[1]} style={{ left: shown.start * px, width: Math.max(3, wide) }} onPointerDown={(e) => e.stopPropagation()}>
        {wide > 56 && <Select compact label={`Camera of ${clipName(model, bar.panel, bar.clip)}`} value={move} onChange={(value) => props.onOp({ type: 'move', file: shot.panel.file, id: shot.clip.id, move: value })} options={MOVES.map(([value, label]) => ({ value, label }))} />}
      </div>
    );
  };

  /** The sound of the footage, under the shot it belongs to. */
  const voiceBar = (bar: Bar) => {
    const { shown } = grab(bar), wide = shown.duration * px;
    if (!shown.footage!.sound) return null;
    return <div key={bar.key} className="voice" style={{ left: shown.start * px, width: Math.max(3, wide) }}><Waveform src={shown.footage!.src} width={wide} from={shown.footage!.trim} length={shown.duration * shown.rate} height={22} /></div>;
  };

  // A shot that only holds footage is already on the video row; what is left are the graphics.
  const graphics = pack(tracks.scenes.flat().filter((b) => !b.panel.clips.some((c) => c.follows === b.clip.id && c.footage) && (b.panel.name !== 'cut' || b.panel.elements.some((e) => e.clip === b.clip.id && e.text?.trim())))
    .map((b) => ({ ...b, text: clipName(model, b.panel, b.clip) })));

  const seen = (b: { start: number; duration: number; clip?: Clip }) => {
    if (b.clip && (b.clip.id === drag?.clip.id || b.clip.id === props.selected)) return true;
    const from = (view.left - view.width) / px - 1, to = (view.left + 2 * view.width) / px + 1;
    return b.start + b.duration >= from && b.start <= to;
  };
  const lane = (key: string, kind: string, head: React.ReactNode, children: React.ReactNode) => (
    <div className={`lane row-${kind}`} key={key}>
      <div className="head" style={{ width: HEAD }}>{head}</div>
      <div className="track" style={{ width: span }} {...scrub} {...goTo}>{children}</div>
    </div>
  );
  const group = (kind: string, icon: IconName, name: string, list: Bar[][], draw: (b: Bar) => React.ReactNode, head?: React.ReactNode) =>
    (list.length ? list : [[]]).map((row, i) => lane(`${kind}${i}`, kind, i ? null : head ?? <span title={name}><Icon name={icon} />{name}</span>, row.filter(seen).map(draw)));

  const sfx = (s: Sound) => {
    const start = slide?.id === s.id ? slide.start : s.start;
    return <button key={s.id} type="button" data-id={s.id} className={`sfx${heard === s.id ? ' on' : ''}`} style={{ left: start * px, width: Math.max(4, s.duration * px) }} aria-label={`${soundName(s.src)} at ${at(start)}`} title={`${soundName(s.src)} at ${at(start)}`}
      onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); props.onSelect(null); setHeard(s.id); setSlide({ id: s.id, x: e.clientX, from: s.start, start: s.start }); }}
      onPointerMove={(e) => { e.stopPropagation(); if (slide?.id === s.id && Math.abs(e.clientX - slide.x) > 2) setSlide({ ...slide, start: Math.max(0, Math.min(model.duration - s.duration, snapped(slide.from + (e.clientX - slide.x) / px, ''))) }); }}
      onPointerCancel={() => setSlide(null)}
      onPointerUp={() => { if (slide && slide.start !== slide.from) props.onOp({ type: 'sound-set', id: slide.id, start: slide.start }); setSlide(null); }}>{soundName(s.src)}</button>;
  };

  const level = (name: string, value: number, save: (v: number) => void) =>
    <label className="level">{name}<input type="range" aria-label={`${name} volume`} min={0} max={1.5} step={0.05} defaultValue={value} key={`${name}${value}`} onPointerUp={(e) => save(+e.currentTarget.value)} /></label>;

  return (
    <footer className="deck">
      <div className="tl-bar">
        <div>
          <button type="button" className="tool" id="split" disabled={!toSplit} title="Split the shot at the playhead (S)" onClick={split}><Icon name="cut" />Split</button>
          <button type="button" className="tool" id="delete" disabled={!removable} title={picked ? 'Delete the shot and close the gap (Delete)' : 'Delete (Delete)'} onClick={remove}><Icon name="trash" />{musicSelected ? "Delete music" : "Delete"}</button>
          {sound && level(soundName(sound.src), sound.volume, (volume) => props.onOp({ type: 'sound-set', id: sound.id, volume }))}
          {musicSelected && model.audio && <>{level('Music', model.audio.volume, (volume) => props.onOp({ type: 'audio', volume }))}<button type="button" className="tool" onClick={props.onAudio}>Replace</button></>}
        </div>
        <div>
          <button type="button" className="icon-button" aria-label="Previous cut" title="Previous cut" onClick={previous}><Icon name="start" /></button>
          <button type="button" className="play" id="play" aria-label={props.playing ? 'Pause' : 'Play'} onClick={props.onToggle}><Icon name={props.playing ? 'pause' : 'play'} /></button>
          <button type="button" className="icon-button" aria-label="Next cut" title="Next cut" onClick={following}><Icon name="end" /></button>
          <span id="clock"><b ref={shown}>{at(playhead.get())}</b> / {at(model.duration)}</span>
        </div>
        <div>
          <button type="button" className="icon-button" aria-label="Zoom out" disabled={zoom <= least} onClick={() => setZoom(Math.max(least, zoom / 1.6))}><Icon name="minus" /></button>
          <input type="range" className="zoom" aria-label="Zoom" min={0} max={1} step={0.01} value={Math.max(0, Math.log(zoom) / Math.log(20))} onChange={(e) => setZoom(20 ** +e.target.value)} />
          <button type="button" className="icon-button" aria-label="Zoom in" disabled={zoom >= 20} onClick={() => setZoom(Math.min(20, zoom * 1.6))}><Icon name="plus" /></button>
          <button type="button" className="tool" onClick={() => setZoom(least)}>Fit</button>

        </div>
      </div>
      <div className={`timeline${drag ? (drag.mode === 'move' ? ' moving' : ' trimming') : slide ? ' moving' : ''}`} ref={scroller}>
        <div className="sheet-of-tracks" style={{ width: HEAD + span + 14 }} onPointerMoveCapture={hover} onPointerLeave={() => { ghost.current!.hidden = true; }}>
          {lane('ruler', 'ruler', null, Array.from({ length: Math.floor(model.duration / step) }, (_, i) => <span key={i} style={{ left: (i + 1) * step * px }}>{step < 1 ? `${+((i + 1) * step).toFixed(2)}s` : at((i + 1) * step)}</span>))}
          {group('captions', 'text', 'Captions', tracks.captions, captionBar)}
          {(graphics.length > 0 || tracks.layers.length > 0 || !tracks.effects.length) && group('graphics', 'sparkles', 'Graphics', graphics, graphicBar, tracks.layers.length
            ? <button type="button" aria-expanded={open} title={open ? 'Hide layers' : 'Graphics. Click to see every layer.'} onClick={() => setOpen(!open)}><Icon name="sparkles" />Graphics</button> : undefined)}
          {tracks.effects.length > 0 && group('effects', 'wand', 'Effects', tracks.effects, effectBar)}
          {open && tracks.layers.map((row, i) => lane(`layer${i}`, 'layers', null, row.map((b) => inside(b, 'ly'))))}
          {group('video', 'video', 'Video', tracks.video, videoBar)}
          {tracks.video.flat().some(shotFor) && lane('camera', 'camera', <span title="Camera"><Icon name="camera" />Camera</span>, tracks.video.flat().filter(seen).map(cameraBar))}
          {lane('sfx', 'sounds', <div className="add-sound">
            <Icon name="wave" />Sound
            <Select compact label="Add a sound effect at the playhead" value={"" as string} onChange={(value) => props.onOp({ type: "sound-add", kind: value, at: +playhead.get().toFixed(2) })} options={SFX.map((value) => ({ value, label: value }))} placeholder="Sounds"/></div>, <>{tracks.video.flat().map(voiceBar)}{model.sounds.map(sfx)}</>)}
          {lane('music', 'music', <span title="Music"><Icon name="music" />Music</span>, model.audio
            ? <button type="button" className={`song${heard === 'music' ? ' on' : ''}`} aria-label="Select music track" aria-pressed={musicSelected} onPointerDown={(e) => e.stopPropagation()} onClick={() => { props.onSelect(null); setHeard('music'); }}><Waveform src={model.audio.src} width={span} height={22} /><span className="song__name">{soundName(model.audio.src)}</span></button>
            : <button type="button" className="no-song" onPointerDown={(e) => e.stopPropagation()} onClick={props.onAudio}><Icon name="plus" />Add music</button>)}
          <div className="playhead" ref={line} style={{ left: HEAD, transform: `translateX(${playhead.get() * px}px)` }} />
          <div className="ghost" ref={ghost} hidden><b /></div>
          {drag && drag.next !== drag.clip && <div className="guide" style={{ left: HEAD + (drag.mode === 'right' ? drag.next.start + drag.next.duration : drag.next.start) * px }}>
            <b>{drag.mode === 'move' ? clock(drag.next.start) : `${drag.next.duration.toFixed(2)} s`}</b></div>}
          {slide && slide.start !== slide.from && <div className="guide" style={{ left: HEAD + slide.start * px }}><b>{clock(slide.start)}</b></div>}
        </div>
      </div>
    </footer>
  );
}
