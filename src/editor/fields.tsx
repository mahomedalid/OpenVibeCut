import { Select } from '../studio/Select.tsx';
import { useEffect, useState, type ReactNode } from 'react';
import type { Paint } from '../core/schema.ts';

export const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="row"><span>{label}</span>{children}</label>
);

/** Number input that only reports complete, in-range values, so typing is never fought. */
export function Num({ value, onChange, min = -100000, max = 100000, step = 1 }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => setDraft(null), [value]);
  return (
    <input type="number" min={min} max={max} step={step} value={draft ?? Math.round(value * 1000) / 1000}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== '' && n >= min && n <= max) onChange(n);
      }} />
  );
}

export function Pick<T extends string>({ value, options, onChange }: { value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return <Select compact label="Option" value={value} onChange={(value) => onChange(value)} options={options.map((value) => ({ value, label: value }))} />;
}

const hex = (value: string) => (/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000');
const Colour = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <span className="colour">
    <input type="color" value={hex(value)} onChange={(e) => onChange(e.target.value)} />
    <input value={value} onChange={(e) => onChange(e.target.value)} />
  </span>
);

export function PaintField({ label, value, onChange }: { label: string; value: Paint; onChange: (v: Paint) => void }) {
  const gradient = typeof value !== 'string';
  return (
    <>
      <Row label={label}>
        {gradient ? <Colour value={value.from} onChange={(from) => onChange({ ...value, from })} /> : <Colour value={value} onChange={onChange} />}
      </Row>
      {gradient && <>
        <Row label="to"><Colour value={value.to} onChange={(to) => onChange({ ...value, to })} /></Row>
        <Row label="angle"><Num value={value.angle} onChange={(angle) => onChange({ ...value, angle })} /></Row>
      </>}
      <button className="link" onClick={() => onChange(gradient ? value.from : { from: value, to: '#6d5dfc', angle: 135 })}>{gradient ? 'Use solid colour' : 'Use gradient'}</button>
    </>
  );
}
