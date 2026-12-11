import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons.tsx';

type Style = Record<string, string>;
interface Props {
  name: string; mode: 'text' | 'fill'; style: Style;
  /** What the preview is actually painting, for an element nobody has recoloured yet. */
  shown?: { color: string; background: string; image: string };
  used: string[]; onPreview(style: Style): void; onCommit(style: Style): void;
}
const SWATCHES = ['#ffffff', '#f5f5f7', '#8e8e93', '#1d1d1f', '#000000', '#c6f24e', '#30d158', '#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#ff9f0a'];
const GRADIENTS: [number, string[]][] = [[135, ['#c6f24e', '#30d158']], [135, ['#0a84ff', '#bf5af2']], [90, ['#ff9f0a', '#ff375f']], [180, ['#ffffff', '#9a9aa0']], [135, ['#5e5ce6', '#0a84ff', '#64d2ff']], [180, ['#1d1d1f', '#000000']]];

export function toHex(value = '') {
  const v = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) return `#${[...v.slice(1)].map((c) => c + c).join('')}`.toLowerCase();
  const rgb = /^rgba?\(\s*(\d+)[, ]+(\d+)[, ]+(\d+)(?:[,/ ]+([\d.]+))?/.exec(v);
  return rgb && rgb[4] !== '0' ? `#${rgb.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}` : '';
}

interface Gradient { kind: 'linear' | 'radial'; angle: number; stops: string[] }
const paint = (g: Gradient) => (g.kind === 'linear' ? `linear-gradient(${g.angle}deg, ${g.stops.join(', ')})` : `radial-gradient(circle, ${g.stops.join(', ')})`);
function read(value = ''): Gradient | null {
  const m = /^(linear|radial)-gradient\((.*)\)$/s.exec(value.trim());
  if (!m) return null;
  const stops = m[2].match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi)?.map((c) => toHex(c) || c) ?? [];
  const angle = Number(/(-?[\d.]+)deg/.exec(m[2])?.[1] ?? 180);
  return stops.length > 1 ? { kind: m[1] as Gradient['kind'], angle, stops: stops.slice(0, 4) } : null;
}

/** A native colour picker that previews while dragging and saves once. */
function Picker({ value, label, onMove, onDone }: { value: string; label: string; onMove(v: string): void; onDone(v: string): void }) {
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef({ onMove, onDone });
  latest.current = { onMove, onDone };
  useEffect(() => {
    const el = input.current!;
    el.value = value;
    const move = () => latest.current.onMove(el.value), done = () => latest.current.onDone(el.value);
    el.addEventListener('input', move);
    el.addEventListener('change', done);
    return () => { el.removeEventListener('input', move); el.removeEventListener('change', done); };
  }, [value]);
  return <input ref={input} type="color" aria-label={label} title={label} defaultValue={value} />;
}

export function Colour({ name, mode, style, shown, used, onPreview, onCommit }: Props) {
  const own = mode === 'text' ? style.color : style.background;
  const image = (mode === 'text' ? style['background-image'] : style.background) ?? '';
  const current = read(image) ?? (shown ? read(shown.image) : null);
  const solid = toHex(own) || toHex(mode === 'text' ? shown?.color : shown?.background);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'solid' | 'gradient'>(current ? 'gradient' : 'solid');
  const [draft, setDraft] = useState<Gradient>(current ?? { kind: 'linear', angle: 135, stops: [solid || '#c6f24e', '#0a84ff'] });

  const flat = (c: string): Style => mode === 'text' ? { color: c, 'background-image': '', 'background-clip': '', '-webkit-background-clip': '' } : { background: c };
  const blended = (g: Gradient): Style => mode === 'text' ? { 'background-image': paint(g), '-webkit-background-clip': 'text', 'background-clip': 'text', color: 'transparent' } : { background: paint(g) };
  const blend = (g: Gradient, save = true) => { setDraft(g); (save ? onCommit : onPreview)(blended(g)); };
  const changed = mode === 'text' ? !!(style.color || style['background-image']) : !!style.background;
  const label = current ? `${current.kind === 'linear' ? 'Linear' : 'Radial'} gradient` : solid ? solid.toUpperCase() : 'None';
  const colours = [...new Set([...used, ...SWATCHES])].slice(0, 18);

  return (
    <div className={`paint${open ? ' open' : ''}`}>
      <button className="paint-row" aria-expanded={open} aria-label={`${name}: ${label}`} onClick={() => setOpen(!open)}>
        <i className="chip"><i style={{ background: current ? paint(current) : solid || 'transparent' }} /></i>
        <span><b>{name}</b><small>{label}{changed ? '' : ' · original'}</small></span>
        <Icon name="down" />
      </button>
      {open && <div className="paint-body">
        <div className="segmented">{(['solid', 'gradient'] as const).map((t) => <button key={t} data-paint={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'solid' ? 'Solid' : 'Gradient'}</button>)}</div>
        {tab === 'solid' ? <>
          <div className="swatches">{colours.map((c) => <button key={c} aria-label={c} title={c} className={!current && solid === c ? 'on' : ''} style={{ background: c }} onClick={() => onCommit(flat(c))} />)}</div>
          <div className="custom">
            <Picker label="Pick any colour" value={solid || '#ffffff'} onMove={(c) => onPreview(flat(c))} onDone={(c) => onCommit(flat(c))} />
            <input key={solid} aria-label={`${name} hex code`} placeholder="#RRGGBB" defaultValue={solid.toUpperCase()} spellCheck={false}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onBlur={(e) => { const c = toHex(e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`); if (c && c !== solid) onCommit(flat(c)); }} />
          </div>
        </> : <>
          <div className="gradients">{GRADIENTS.map(([angle, stops]) => <button key={stops.join()} aria-label={`Gradient ${stops.join(' to ')}`} style={{ background: paint({ kind: 'linear', angle, stops }) }} onClick={() => blend({ kind: 'linear', angle, stops })} />)}</div>
          <button className="preview-bar" title="Apply this gradient" aria-label="Apply this gradient" style={{ background: paint({ ...draft, kind: 'linear', angle: 90 }) }} onClick={() => blend(draft)} />
          <div className="stops">
            {draft.stops.map((c, i) => <span key={i}><Picker label={`Colour ${i + 1}`} value={toHex(c) || '#ffffff'} onMove={(v) => onPreview(blended({ ...draft, stops: draft.stops.map((x, n) => (n === i ? v : x)) }))} onDone={(v) => blend({ ...draft, stops: draft.stops.map((x, n) => (n === i ? v : x)) })} />
              {draft.stops.length > 2 && <button className="icon-button" aria-label={`Remove colour ${i + 1}`} onClick={() => blend({ ...draft, stops: draft.stops.filter((_, n) => n !== i) })}><Icon name="close" /></button>}</span>)}
            {draft.stops.length < 4 && <button className="icon-button" aria-label="Add a colour" title="Add a colour" onClick={() => blend({ ...draft, stops: [...draft.stops, '#ffffff'] })}><Icon name="plus" /></button>}
          </div>
          <div className="segmented">{(['linear', 'radial'] as const).map((k) => <button key={k} className={draft.kind === k ? 'on' : ''} onClick={() => blend({ ...draft, kind: k })}>{k === 'linear' ? 'Linear' : 'Radial'}</button>)}</div>
          {draft.kind === 'linear' && <label className="slider"><span>Angle</span><input type="range" min={0} max={360} step={5} value={draft.angle} onChange={(e) => blend({ ...draft, angle: +e.target.value }, false)} onPointerUp={(e) => blend({ ...draft, angle: +e.currentTarget.value })} onKeyUp={(e) => blend({ ...draft, angle: +e.currentTarget.value })} /><em>{draft.angle}°</em></label>}
        </>}
        {changed && <button className="link" onClick={() => onCommit(mode === 'text' ? flat('') : { background: '' })}>Back to original</button>}
      </div>}
    </div>
  );
}
