import { Select } from './Select.tsx';
import { cap, clock, find, label, type Clip, type Element, type Model, type Panel, footageOf } from './api.ts';
import { useEffect, useState } from 'react';
import { ZOOM } from '../core/framing.ts';
import type { FrameEdit } from './useFraming.ts';
import { clipName } from './plain.ts';
import { Colour, toHex } from './Colour.tsx';
import { BrandFields } from './BrandFields.tsx';
import { Icon } from './icons.tsx';
import type { Look } from './Stage.tsx';

interface Props {
  model: Model; selected: string | null; look?: Look;
  onPreview(id: string, style: Record<string, string>): void;
  onStyle(id: string, style: Record<string, string>): void; onText(id: string, text: string): void;
  onTiming(panel: Panel, clip: Clip): void; onRemove(id: string): void; onSelect(id: string): void; onClear(): void;
  onFootage(panel: Panel, ...slots: string[]): void; onBrand(panel: Panel, change: Record<string, string>): void; onMedia(panel: Panel, id: string, change: { trim?: number; sound?: boolean }): void;
  /** The selected footage's framing, shared with the canvas. */
  frame?: FrameEdit | null;
  /** Looks for the speaker's face in a shot: a point of its picture, or null. */
  onFindFace?(id: string): Promise<{ x: number; y: number } | null>;
}

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const pct = (v: number) => String(Math.round(v * 1000) / 10);

/** Framing typed in: the canvas does the same by hand (see Stage). */
function FramingControls({ frame, clip, onFindFace }: { frame: FrameEdit | null | undefined; clip: Clip; onFindFace?(id: string): Promise<{ x: number; y: number } | null> }) {
  const [finding, setFinding] = useState<string>('');
  if (!frame || frame.id !== clip.id) return <><h4>Framing</h4><p className="frame-note">Loading the picture…</p></>;
  const { value: v, slot, commit } = frame;
  const zoom = Math.round(frame.zoom * 100) / 100;
  // Position is where the middle of the picture is, from the middle of the slot, in px of the video.
  const across = Math.round(v.picture.left + v.picture.width / 2 - (slot.left + slot.width / 2));
  const down = Math.round(v.picture.top + v.picture.height / 2 - (slot.top + slot.height / 2));
  const at = (x: number, y: number) => commit({ ...v, picture: { ...v.picture, left: slot.left + slot.width / 2 + x - v.picture.width / 2, top: slot.top + slot.height / 2 + y - v.picture.height / 2 } });
  const moving = clip.move && clip.move !== 'static';
  const find = async () => {
    if (!onFindFace) return;
    setFinding('Looking for the face…');
    try { const point = await onFindFace(clip.id); setFinding(point ? '' : 'No face found in this shot.'); if (point) commit(frame.aimAt(point)); }
    catch (e) { setFinding(e instanceof Error ? e.message : String(e)); }
  };
  return <>
    <h4>Framing</h4>
    <p className="frame-note">On the video: drag to move it, drag a corner or scroll to zoom. What is inside the frame is what shows. The dot is where zooms and camera moves aim: put it on the face.{moving ? ' This shot has a camera move, which zooms toward the dot.' : ''}</p>
    <div className="segmented" role="group" aria-label="Framing presets">
      <button className={Math.abs(frame.zoom - 1) < 0.005 ? 'on' : ''} onClick={() => commit(frame.filled())}>Fill</button>
      <button onClick={() => commit(frame.fitted())}>Fit</button>
      <button className={Math.abs(frame.zoom - 1.25) < 0.005 ? 'on' : ''} onClick={() => commit(frame.zoomTo(1.25))}>Closer</button>
      <button className={Math.abs(frame.zoom - 1.5) < 0.005 ? 'on' : ''} onClick={() => commit(frame.zoomTo(1.5))}>Detail</button>
    </div>
    <Slider key={`zoom${clip.id}${zoom}`} title="Zoom" min={ZOOM.least} max={ZOOM.most} step={0.01} value={zoom} onMove={(z) => frame.preview(frame.zoomTo(z))} onDone={(z) => commit(frame.zoomTo(z))} />
    <div className="pairs">
      <Field name="X" unit="px" value={String(across)} onCommit={(x) => at(+x || 0, down)} />
      <Field name="Y" unit="px" value={String(down)} onCommit={(y) => at(across, +y || 0)} />
    </div>
    {frame.siblings.length > 1 && <label className="check"><input type="checkbox" checked={frame.all} onChange={(e) => frame.setAll(e.target.checked)} />Apply to all {frame.siblings.length} shots from this footage</label>}
    <div className="actions">
      {onFindFace && <button className="pill" onClick={() => void find()} disabled={finding === 'Looking for the face…'}>Find the face</button>}
      <button className="pill" onClick={() => commit(frame.reset())}>Reset framing</button>
    </div>
    {finding && <p className="frame-note" role="status">{finding}</p>}
  </>;
}
const FONTS = ['', '-apple-system', 'Helvetica Neue', 'Arial Black', 'Avenir Next', 'Futura', 'Gill Sans', 'Georgia', 'Times New Roman', 'Menlo', 'Impact'];
const WEIGHTS = ['', '100', '200', '300', '400', '500', '600', '700', '800', '900'];
const KINDS = { text: 'Text', image: 'Image', canvas: 'Drawn animation', box: 'Shape' };

function Field({ name, value, onCommit, type = 'number', step, placeholder, unit }: { name: string; value: string; onCommit(v: string): void; type?: string; step?: number; placeholder?: string; unit?: string }) {
  return (
    <label className="field">
      <span>{name}</span>
      <input key={value} type={type} step={step} defaultValue={value} placeholder={placeholder}
        onBlur={(e) => e.target.value !== value && onCommit(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      {unit && <em>{unit}</em>}
    </label>
  );
}

function Slider({ title, min, max, step, value, onMove, onDone }: { title: string; min: number; max: number; step: number; value: number; onMove(v: number): void; onDone(v: number): void }) {
  const [live, setLive] = useState(value);
  const done = (e: { currentTarget: HTMLInputElement }) => +e.currentTarget.value !== value && onDone(+e.currentTarget.value);
  return (
    <label className="slider">
      <span>{title}</span>
      <input type="range" min={min} max={max} step={step} value={live} onChange={(e) => { setLive(+e.target.value); onMove(+e.target.value); }} onPointerUp={done} onKeyUp={done} />
      <em>{live}</em>
    </label>
  );
}

function Filter({ style, onPreview, onCommit }: { style: Record<string, string>; onPreview(v: string): void; onCommit(v: string): void }) {
  const read = (name: string, fallback: number) => Number(new RegExp(`${name}\\(([\\d.-]+)`).exec(style.filter ?? '')?.[1] ?? fallback);
  const values = { blur: read('blur', 0), brightness: read('brightness', 1), saturate: read('saturate', 1), 'hue-rotate': read('hue-rotate', 0) };
  const ranges = { blur: ['Blur', 0, 30, 0.5], brightness: ['Brightness', 0, 2, 0.05], saturate: ['Saturation', 0, 3, 0.05], 'hue-rotate': ['Hue', -180, 180, 1] } as const;
  const write = (name: string, v: number) => {
    const next = { ...values, [name]: v };
    return [next.blur && `blur(${next.blur}px)`, next.brightness !== 1 && `brightness(${next.brightness})`, next.saturate !== 1 && `saturate(${next.saturate})`, next['hue-rotate'] && `hue-rotate(${next['hue-rotate']}deg)`].filter(Boolean).join(' ');
  };
  return <>{(Object.keys(ranges) as (keyof typeof ranges)[]).map((name) => {
    const [title, min, max, step] = ranges[name];
    return <Slider key={`${name}${values[name]}`} title={title} min={min} max={max} step={step} value={values[name]} onMove={(v) => onPreview(write(name, v))} onDone={(v) => onCommit(write(name, v))} />;
  })}</>;
}

function Group({ title, open = true, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  return <details className="group-box" open={open}><summary><h3>{title}</h3><Icon name="down" /></summary><div>{children}</div></details>;
}

const ALIGN = [['left', 'alignLeft'], ['center', 'alignCenter'], ['right', 'alignRight']] as const;

function ElementPanel({ element, ...props }: Props & { element: Element }) {
  const s = element.style;
  const set = (style: Record<string, string>) => props.onStyle(element.id, style);
  const preview = (style: Record<string, string>) => props.onPreview(element.id, style);
  const [x = '0', y = '0'] = (s.translate ?? '').split(' ').map((v) => String(parseFloat(v) || 0));
  const px = (name: string, title: string, auto = 'Auto') => <Field name={title} value={s[name] ? String(parseFloat(s[name])) : ''} placeholder={auto} onCommit={(v) => set({ [name]: v === '' ? '' : `${+v}px` })} />;
  // Colours already in the video come first, so a change stays on brand.
  const used = [...new Set(props.model.panels.flatMap((p) => p.elements.flatMap((e) => [e.style.color, e.style.background])).map((c) => toHex(c)).filter(Boolean))].slice(0, 6);
  const colour = (name: string, mode: 'text' | 'fill') => <Colour key={element.id + mode} name={name} mode={mode} style={s} shown={props.look} used={used} onPreview={preview} onCommit={set} />;
  const align = s['text-align'] ?? props.look?.align ?? '';
  const panel = props.model.panels.find((p) => p.elements.includes(element))!;
  if (element.slot) {
    const filled = footageOf(panel, element.id);
    const [size, ...film] = element.slot.split('. ');
    return <Group title="Footage">
      <p className="direction"><b>{size}</b>{film.join('. ')}</p>
      <button className="primary" id="add-footage" onClick={() => props.onFootage(panel, element.id)}><Icon name="video" />{filled ? 'Replace clip or photo' : 'Add your clip or photo'}</button>
      {filled && <button className="pill" onClick={() => props.onSelect(filled.id)}>Adjust framing, start and sound</button>}
    </Group>;
  }
  return <>
    {element.text !== undefined && <Group title="Content">
      <textarea id="text-field" aria-label="Text" key={element.id + element.text} rows={3} defaultValue={element.text} disabled={element.scripted} onBlur={(e) => e.target.value !== element.text && props.onText(element.id, e.target.value)} />
      {element.scripted && <p>The animation rewrites this text every frame. Ask your agent to change it.</p>}
    </Group>}
    {element.kind === 'text' && <Group title="Type">
      <Select compact label="Font" value={s['font-family'] ?? ''} onChange={(value) => set({ 'font-family': value })} options={FONTS.map((value) => ({ value, label: value || 'Original font' }))} />
      <div className="pairs">
        <div className="field"><span>Weight</span><Select compact label="Weight" value={s['font-weight'] ?? ''} onChange={(value) => set({ 'font-weight': value })} options={WEIGHTS.map((value) => ({ value, label: value || 'Auto' }))} /></div>
        {px('font-size', 'Size', props.look ? String(Math.round(props.look.size)) : 'Auto')}
        {px('letter-spacing', 'Spacing')}
        <Field name="Line" step={0.05} value={s['line-height'] ?? ''} placeholder="Auto" onCommit={(v) => set({ 'line-height': v })} />
      </div>
      <div className="segmented" role="group" aria-label="Alignment">{ALIGN.map(([v, icon]) => <button key={v} aria-label={`Align ${v}`} title={`Align ${v}`} className={align === v || (v === 'left' && align === 'start') ? 'on' : ''} onClick={() => set({ 'text-align': v })}><Icon name={icon} /></button>)}</div>
    </Group>}
    <Group title="Colour">
      {element.kind === 'text' ? colour('Text', 'text') : element.kind === 'box' ? colour('Fill', 'fill') : <p>{element.kind === 'image' ? 'Pictures keep their own colours. Adjust them under Effects.' : 'This animation draws its own colours. Ask your agent to change them.'}</p>}
    </Group>
    <Group title="Layout">
      <div className="pairs">
        <Field name="X" value={x} onCommit={(v) => set({ translate: `${+v}px ${+y}px` })} />
        <Field name="Y" value={y} onCommit={(v) => set({ translate: `${+x}px ${+v}px` })} />
        {px('width', 'W')}{px('height', 'H')}
        <Field name="Scale" step={0.05} value={s.scale ?? '1'} onCommit={(v) => set({ scale: v === '1' ? '' : v })} />
        <Field name="Rotate" unit="°" value={String(parseFloat(s.rotate ?? '0'))} onCommit={(v) => set({ rotate: +v ? `${+v}deg` : '' })} />
        <Field name="Layer" value={s['z-index'] ?? ''} placeholder="Auto" onCommit={(v) => set({ 'z-index': v })} />
        {element.kind !== 'text' && px('border-radius', 'Radius')}
      </div>
    </Group>
    <Group title="Effects" open={!!s.filter}>
      <Filter style={s} onPreview={(filter) => preview({ filter })} onCommit={(filter) => set({ filter })} />
    </Group>
    <section className="actions">
      <button className="pill" onClick={() => set({ display: s.display === 'none' ? '' : 'none' })}><Icon name={s.display === 'none' ? 'eye' : 'eyeOff'} />{s.display === 'none' ? 'Show' : 'Hide'}</button>
      <button className="pill" onClick={() => set({ translate: '', scale: '', rotate: '', filter: '' })}>Reset layout</button>
      {element.added && <button className="pill danger" onClick={() => props.onRemove(element.id)}>Delete</button>}
    </section>
  </>;
}

function ClipPanel({ clip, panel, ...props }: Props & { clip: Clip; panel: Panel }) {
  const n = (name: string, unit: string, value: number, apply: (v: number) => Clip) => <Field name={name} unit={unit} step={0.05} value={String(+value.toFixed(3))} onCommit={(v) => props.onTiming(panel, apply(+v))} />;
  const inside = panel.elements.filter((e) => e.clip === clip.id);
  const media = clip.footage;
  return <>
    {media && <section>
      <h3>Footage</h3>
      <p>{media.src.replace('assets/', '')}</p>
      <FramingControls key={clip.id} frame={props.frame} clip={clip} onFindFace={props.onFindFace} />
      {media.kind === 'video' && <>
        <div className="pairs"><Field name="Start at" unit="s" step={0.1} value={String(media.trim)} onCommit={(v) => props.onMedia(panel, clip.id, { trim: Math.max(0, +v || 0) })} /></div>
        <label className="check"><input type="checkbox" checked={media.sound} onChange={(e) => props.onMedia(panel, clip.id, { sound: e.target.checked })} />Play this clip's sound</label>
      </>}
      <div className="actions"><button className="pill" onClick={() => props.onFootage(panel, media.slot)}>Replace</button><button className="pill danger" onClick={() => props.onRemove(clip.id)}>Remove</button></div>
    </section>}
    {!media && inside.length > 0 && <section className="scene-items">
      <h3>In this scene <small>{inside.length}</small></h3>
      <ul>
        {inside.map((element) => {
          const kind = element.slot ? 'Footage slot' : KINDS[element.kind];
          const icon = element.slot ? 'video' : element.text ? 'text' : element.kind === 'image' ? 'image' : 'layer';
          return <li key={element.id}>
            <button type="button" className="scene-item" onClick={() => props.onSelect(element.id)}>
              <Icon name={icon} />
              <span><strong>{nameIn(panel, element)}</strong><small>{kind}</small></span>
              <Icon name="next" />
            </button>
          </li>;
        })}
      </ul>
    </section>}
    <section>
      <h3>Timing</h3>
      <div className="pairs">
        {n('Start', 's', clip.start, (v) => ({ ...clip, start: Math.max(0, v) }))}
        {n('Length', 's', clip.duration, (v) => ({ ...clip, duration: Math.max(0.05, v) }))}
        {n('Speed', '×', clip.rate, (v) => { const rate = Math.max(0.1, Math.min(10, v || 1)); return { ...clip, rate, duration: (clip.duration * clip.rate) / rate }; })}
        {n('From', 's', clip.offset, (v) => ({ ...clip, offset: v }))}
      </div>
      <p>Drag the clip in the timeline to move it, or its edges to trim.</p>
    </section>
    {!media && !inside.length && <p className="hint">Ask below to change its words or look.</p>}

  </>;
}

const nameIn = (panel: Panel, e: Element) => (e.slot ? e.slot.split(/[,.]/)[0] : e.text?.replace(/\n/g, ' ') || label(panel, e.id));

/** Where you are, a way up, and a way to the neighbours. */
function Trail({ found, ...props }: Props & { found: NonNullable<ReturnType<typeof find>> }) {
  const { panel, clip, element } = found;
  const shot = clip.footage ? panel.elements.find((e) => e.id === clip.footage!.slot)?.clip : undefined;
  const row = element ? panel.elements.filter((e) => e.clip === clip.id) : props.model.panels.flatMap((p) => p.clips).filter((c) => !c.footage === !clip.footage).sort((a, b) => a.start - b.start);
  const at = row.findIndex((x) => x.id === (element ?? clip).id);
  const step = (by: number) => props.onSelect(row[(at + by + row.length) % row.length].id);
  const what = element ? 'item' : clip.footage ? 'clip' : 'scene';
  return (
    <nav className="trail" aria-label="Where you are">
      <button className="back" id="inspect-back" title="Back (Esc)" onClick={() => (element ? props.onSelect(clip.id) : shot ? props.onSelect(shot) : props.onClear())}><Icon name="prev" />{element ? label(panel, clip.id) : shot ? label(panel, shot) : 'All scenes'}</button>
      <span className="gap" />
      <small>{at + 1} of {row.length}</small>
      <button className="icon-button" aria-label={`Previous ${what}`} title={`Previous ${what}`} disabled={row.length < 2} onClick={() => step(-1)}><Icon name="prev" /></button>
      <button className="icon-button" aria-label={`Next ${what}`} title={`Next ${what}`} disabled={row.length < 2} onClick={() => step(1)}><Icon name="next" /></button>
    </nav>
  );
}

/** With nothing selected the panel describes the whole video. */
function Overview(props: Props) {
  const { model } = props;
  const facts = [['Length', clock(model.duration)], ['Frame', `${model.width} × ${model.height}`], ['Scenes', String(model.panels.reduce((n, p) => n + p.clips.filter((c) => !c.footage).length, 0))], ['Layers', String(model.panels.reduce((n, p) => n + p.elements.length, 0))], ['Changes this session', String(model.history.length)]];
  const keys = [['Play or pause', 'Space'], ['Step a frame', '← →'], ['Nudge layer', '⌥ arrows'], ['Pick layer beneath', '⌘ click'], ['Go back a level', 'Esc'], ['Undo', '⌘ Z'], ['Redo', '⇧ ⌘ Z']];
  return <>
    <header className="inspect-head"><h2>{model.name}</h2><small>Nothing selected</small></header>
    {model.panels.filter((p) => p.brand).map((panel) => {
      // One logo or screen may appear in several scenes, so it is added once for all of them.
      const pictures = new Map<string, Element[]>();
      for (const e of panel.elements) if (e.slot) pictures.set(e.slot, [...(pictures.get(e.slot) ?? []), e]);
      return <section key={panel.file} className="brand-panel"><h3>Brand</h3>
        <BrandFields value={{}} shown={panel.brand!} onDone={(field, value) => props.onBrand(panel, { [field]: value })} />
        {[...pictures].map(([slot, list]) => <button key={slot} className="pill" data-picture={list[0].id} onClick={() => props.onFootage(panel, ...list.map((e) => e.id))}><Icon name={footageOf(panel, list[0].id) ? 'check' : 'image'} />{footageOf(panel, list[0].id) ? 'Replace' : 'Add'} {slot.split('. ')[0].replace(/^Your /, '').toLowerCase()}</button>)}
      </section>;
    })}
    <section className="scene-list"><h3>Scenes</h3>
      {model.panels.flatMap((panel) => panel.clips.filter((c) => !c.footage).map((clip) => ({ panel, clip }))).sort((a, b) => a.clip.start - b.clip.start).map(({ panel, clip }) => (
        <button key={clip.id} className="layer" data-scene={clip.id} onClick={() => props.onSelect(clip.id)}><span>{label(panel, clip.id)}<em>{cap(panel.name)}</em></span><small>{clock(clip.start)}</small></button>
      ))}
    </section>
    <section><h3>Video</h3><dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
    <section><h3>Shortcuts</h3><dl>{keys.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><kbd>{v}</kbd></dd></div>)}</dl></section>
  </>;
}

export function Inspector(props: Props) {
  const found = find(props.model, props.selected);
  return (
    <aside className="card right">
      {!found ? <Overview {...props} /> : <>
        <header className="inspect-head">
          <Trail {...props} found={found} />
          <h2>{found.element ? nameIn(found.panel, found.element) : clipName(props.model, found.panel, found.clip)}</h2><small>{found.element ? (found.element.slot ? 'Footage slot' : KINDS[found.element.kind]) : found.clip.footage ? 'Footage' : 'Scene'} in {cap(found.panel.name)}</small>
        </header>
        {found.element ? <ElementPanel {...props} element={found.element} /> : <ClipPanel {...props} clip={found.clip} panel={found.panel} />}
      </>}
    </aside>
  );
}
