import { useEffect, useRef } from 'react';

const COLOURS = ['#7c3aed', '#2563eb', '#0891b2', '#16a34a', '#eab308', '#ea580c', '#dc2626', '#db2777', '#3f3f46'];

/** The background's own colour, a few ready ones, or any other. `onDraft` follows the picker while it is open. */
export function Swatches({ value, own, onPick, onDraft }: { value: string | null; own?: string; onPick(colour: string | null): void; onDraft?(colour: string): void }) {
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef({ onPick, onDraft });
  latest.current = { onPick, onDraft };
  // React's onChange fires on every move in the picker; the choice is made when it closes.
  useEffect(() => {
    const el = input.current!;
    const draft = () => latest.current.onDraft?.(el.value), pick = () => latest.current.onPick(el.value);
    el.addEventListener('input', draft); el.addEventListener('change', pick);
    return () => { el.removeEventListener('input', draft); el.removeEventListener('change', pick); };
  }, []);
  useEffect(() => { input.current!.value = value ?? own ?? '#7c3aed'; }, [value, own]);
  const custom = value && !COLOURS.includes(value);
  return (
    <div className="swatches" role="group" aria-label="Colour">
      <button type="button" className="own" aria-pressed={!value} onClick={() => onPick(null)}>Own</button>
      {COLOURS.map((c) => <button type="button" key={c} aria-label={c} aria-pressed={value === c} style={{ background: c }} onClick={() => onPick(c)} />)}
      <label className={custom ? 'any on' : 'any'} title="Any colour" style={custom ? { background: value } : undefined}><input ref={input} type="color" aria-label="Any colour" /></label>
    </div>
  );
}
