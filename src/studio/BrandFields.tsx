import { FIELDS, type Field } from '../server/motion.ts';

export type Given = Partial<Record<Field | 'accent' | 'accent2', string>>;

/** The content of a template video: its words. `onChange` fires as you type, `onDone` when you leave a box. */
export function BrandFields({ value, shown, onChange, onDone }: { value: Given; shown: Given; onChange?(next: Given): void; onDone?(field: string, value: string): void }) {
  // Only the words this video shows; the first three stay in view.
  const present = FIELDS.filter(([k]) => shown[k] !== undefined), first = present.slice(0, 3).map(([k]) => k as Field);
  const field = ([key, label, max]: (typeof FIELDS)[number]) => (
    <label key={key} className="brand-field"><span>{label}</span>
      <input data-brand={key} maxLength={max} placeholder={shown[key] ?? ''} {...(onChange ? { value: value[key] ?? '', onChange: (e) => onChange({ ...value, [key]: e.target.value }) }
        : { key: shown[key], defaultValue: shown[key] ?? '', onKeyDown: (e) => e.key === 'Enter' && e.currentTarget.blur(), onBlur: (e) => e.target.value.trim() && e.target.value !== shown[key] && onDone!(key, e.target.value) })} />
    </label>
  );
  return (
    <div className="brand-fields">
      {present.filter(([k]) => first.includes(k)).map(field)}
      <details className="more-words"><summary>All the words</summary>{present.filter(([k]) => !first.includes(k)).map(field)}</details>
    </div>
  );
}
