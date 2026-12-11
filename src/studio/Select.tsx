import { useEffect, useRef, useState, type ReactNode, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import './select.css';
import { Icon } from './icons.tsx';

export interface Option<T extends string> { value: T; label: string; note?: string; shape?: string; disabled?: boolean; preview?: ReactNode }

/** The frame drawn at its true proportions. */
const Shape = ({ ratio }: { ratio: string }) => { const [w, h] = ratio.split(':').map(Number), k = 18 / Math.max(w, h); return <span className="shape"><i style={{ width: w * k, height: h * k }} /></span>; };

/** A dropdown that can say more than a native one: a note and a shape for each choice. Full keyboard use. */
export function Select<T extends string>({ id, label, value, options, onChange, end, compact, disabled, placeholder }: { id?: string; label: string; value: T; options: Option<NoInfer<T>>[]; onChange(v: NoInfer<T>): void; end?: boolean; compact?: boolean; disabled?: boolean; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 as number | undefined, bottom: undefined as number | undefined, width: 0, maxHeight: 0 });
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const now = options.find((o) => o.value === value) ?? (placeholder ? { label: placeholder, shape: undefined } : options[0]) ?? { label, shape: undefined };
  const close = (focus = true) => { setOpen(false); if (focus) button.current?.focus(); };
  const show = () => {
    const at = button.current!.getBoundingClientRect();
    const below = innerHeight - at.bottom - 12;
    const above = at.top - 12;
    const width = Math.min(innerWidth - 16, Math.max(at.width, 190));
    const height = Math.min(280, options.length * 50 + 12);
    const up = below < height && above > below;
    setPosition({
      left: Math.max(8, Math.min(innerWidth - width - 8, end ? at.right - width : at.left)),
      top: up ? undefined : at.bottom + 6,
      bottom: up ? innerHeight - at.top + 6 : undefined,
      width,
      maxHeight: Math.min(height, up ? above : below),
    });
    setOpen(true);
  };
  useEffect(() => {
    if (!open) return;
    const first = list.current?.querySelector<HTMLElement>('button:not(:disabled)');
    const active = list.current?.querySelector<HTMLElement>('[aria-selected="true"]:not(:disabled)') ?? first;
    active?.focus({ preventScroll: true });
    active?.scrollIntoView({ block: 'nearest' });
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node) && !list.current?.contains(e.target as Node)) setOpen(false); };
    const resize = () => setOpen(false);
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', away, true);
    window.addEventListener('pointerdown', away);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('scroll', away, true); window.removeEventListener('resize', resize); };
  }, [open]);
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Tab') return setOpen(false);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(); }
    const all = [...list.current!.querySelectorAll<HTMLElement>('[role="option"]:not(:disabled)')], at = all.indexOf(document.activeElement as HTMLElement);
    const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (!all.length) return;
    all[(to + all.length) % all.length].focus();
  };
  return (
    <div className={compact ? "select select--compact" : "select"} ref={box} onKeyDown={(e) => e.stopPropagation()}>
      <button type="button" ref={button} id={id} disabled={disabled || !options.length} aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${now.label}`} onClick={() => (open ? close() : show())} onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show(); } }}>
        {now.shape && <Shape ratio={now.shape} />}
        <span>{!compact && <small>{label}</small>}{now.label}</span>
        <Icon name="down" />
      </button>
      {open && createPortal(<div className="listbox select-menu" style={position} onPointerDown={(e) => e.stopPropagation()} role="listbox" aria-label={label} ref={list} onKeyDown={keys}>
        {options.map((o) => (
          <button type="button" key={o.value} role="option" disabled={o.disabled} aria-selected={o.value === value} tabIndex={-1} data-value={o.value} onClick={() => { onChange(o.value); close(); }}>
            {o.shape && <Shape ratio={o.shape} />}
            {o.preview && <span className="select-preview">{o.preview}</span>}
            <span><b>{o.label}</b>{o.note && <small>{o.note}</small>}</span>
            {o.value === value && <Icon name="check" />}
          </button>
        ))}
      </div>, document.body)}
    </div>
  );
}
