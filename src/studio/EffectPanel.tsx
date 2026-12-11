import { Select } from './Select.tsx';
import { useEffect, useRef, useState } from 'react';
import { around, ownColour, sample } from './effectsLab.ts';
import { Swatches } from './Swatches.tsx';
import { CITIES, effect, type Field } from '../effects/catalogue.ts';
import { post, upload, url, type Clip } from './api.ts';
import { Icon } from './icons.tsx';
import { time as at } from './plain.ts';

interface Props { clip: Clip; marking: boolean; onMark(): void; onColour(colour: string | null): void; onLength(seconds: number): void; onRemove(): void; onAsk(message: string): void; run(work: () => Promise<unknown>): void }

/** What the selected effect says and how it looks. */
export function EffectPanel({ clip, marking, onMark, onColour, onLength, onRemove, onAsk, run }: Props) {
  const applied = clip.effect!, spec = effect(applied.name), content = applied.content;
  const [problem, setProblem] = useState('');
  const background = spec.group === 'Backgrounds';
  // What the picture shows while a colour is being tried, ahead of the video being saved.
  const [draft, setDraft] = useState<string | null | undefined>(undefined);
  const colour = draft !== undefined ? draft : typeof content.colour === 'string' ? content.colour : null;
  const picture = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!background) return;
    const began = performance.now();
    let id = requestAnimationFrame(function step(now) {
      sample(picture.current!, spec, (now - began) / 1000, { colour });
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [spec.id, colour]);
  const set = (change: { content?: Record<string, unknown>; strength?: number }) => { setProblem(''); run(() => post('/api/effects', { action: 'set', id: clip.id, ...change }).catch((e) => { setProblem(e.message); throw e; })); };
  const field = (key: string, value: unknown) => set({ content: { [key]: value } });
  const missing = (spec.needs ?? []).filter((k) => content[k] === undefined);
  const pick = (then: (src: string) => void) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    input.onchange = () => { const f = input.files?.[0]; if (f) run(async () => then((await upload(f)).src)); };
    input.click();
  };

  /** Any file: pictures and videos are shown, the rest only need their names. */
  const pickAny = (list: string[]) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true });
    input.onchange = () => {
      const files = [...(input.files ?? [])], media = files.filter((f) => /^(image|video)\//.test(f.type));
      if (files.length) run(async () => {
        const added: string[] = [];
        for (const f of media) added.push((await upload(f)).src);
        const named = files.filter((f) => !media.includes(f)).map((f) => f.name);
        set({ content: { ...(added.length && { images: [...list, ...added] }), ...(named.length && { items: [...(Array.isArray(content.items) ? content.items : []), ...named] }) } });
      });
    };
    input.click();
  };

  const control = (f: Field) => {
    const value = content[f.key];
    const key = `${f.key}:${JSON.stringify(value ?? '')}`;
    if (f.kind === 'lines') return <textarea key={key} aria-label={f.label} rows={4} placeholder={f.hint} defaultValue={Array.isArray(value) ? value.join('\n') : ''} onBlur={(e) => { if (e.target.value !== (Array.isArray(value) ? value.join('\n') : '')) field(f.key, e.target.value); }} />;
    if (f.kind === 'city') {
      const name = (value as { name?: string } | undefined)?.name ?? '';
      return <Select compact label={f.label} value={name} onChange={(next) => field(f.key, next)}
        options={[{ value: '', label: 'Choose a city' }, ...CITIES.map((value) => ({ value, label: value }))]} />;
    }
    if (f.kind === 'colour') return <Swatches value={colour} own={ownColour(spec.id)} onDraft={(c) => { setDraft(c); onColour(c); }} onPick={(c) => { setDraft(c); onColour(c); field(f.key, c ?? ''); }} />;
    if (f.kind === 'hue') return <input key={key} type="range" aria-label={f.label} min={0} max={359} defaultValue={Number(value ?? 330)} onPointerUp={(e) => field(f.key, +e.currentTarget.value)} />;
    if (f.kind === 'image') return <div className="fx-pictures">{typeof value === 'string' && <button type="button" title="Remove" onClick={() => field(f.key, '')}><img src={url(`/comp/${value}`)} alt="" /></button>}<button type="button" className="pill" onClick={() => pick((src) => field(f.key, src))}>{value ? 'Change' : 'Choose'}</button></div>;
    if (f.kind === 'images') {
      const list = Array.isArray(value) ? (value as string[]) : [];
      return <div className="fx-pictures">{list.map((src) => <button type="button" key={src} title="Remove" onClick={() => field(f.key, list.filter((s) => s !== src))}><img src={url(/\.(mp4|mov|webm|m4v)$/i.test(src) ? `/api/thumb?src=${encodeURIComponent(src)}` : `/comp/${src}`)} alt="" /></button>)}<button type="button" className="pill" onClick={() => (f.any ? pickAny(list) : pick((src) => field(f.key, [...list, src])))}>{f.any ? 'Add files' : 'Add'}</button></div>;
    }
    return <input key={key} aria-label={f.label} placeholder={f.hint} defaultValue={String(value ?? '')} onBlur={(e) => { if (e.target.value !== String(value ?? '')) field(f.key, e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
  };

  return (
    <div className="fx-panel">
      <header><h2>{spec.name}</h2><small>{at(clip.start)} · {clip.duration.toFixed(1)} s</small></header>
      {background && <canvas ref={picture} className="fx-swatchview" width={270} height={480} />}
      {applied.by === 'agent' && applied.why && <p className="fx-why">Added by your agent: {applied.why}</p>}
      {applied.cutout === 'preparing' && <p className="fx-state" role="status"><i className="spin" />{around(spec.id) ? 'Cutting you out of this part. Takes about a minute for each second; keep editing meanwhile.' : 'Getting frames from your video. A few seconds.'}</p>}
      {applied.cutout === 'failed' && <p className="fx-state bad" role="alert">Could not prepare this: {applied.problem} <button type="button" className="pill" onClick={() => run(() => post('/api/effects', { action: 'retry', id: clip.id }))}>Try again</button></p>}
      {missing.length > 0 && <p className="fx-state">Fill in {missing.map((k) => spec.fields.find((f) => f.key === k)!.label.toLowerCase()).join(' and ')}. Until then it shows placeholders.</p>}
      {problem && <p className="fx-state bad" role="alert">{problem}</p>}
      {around(spec.id) && <div className="fx-field"><span>Mic or product fading?</span><div className="fx-pictures"><button type="button" className="pill" aria-pressed={marking} onClick={onMark}>{marking ? 'Done' : 'Keep it in front'}</button>{!!applied.keep?.length && <button type="button" className="pill" onClick={() => run(() => post('/api/effects', { action: 'set', id: clip.id, keep: [] }))}>Clear</button>}</div></div>}
      {spec.fields.map((f) => { const Box = f.kind === 'colour' || f.kind === 'city' ? 'div' : 'label'; return <Box key={f.key} className="fx-field"><span>{f.label}{f.profile && <em>from profile</em>}</span>{control(f)}</Box>; })}
      {spec.strength && <label className="fx-field"><span>{spec.strength}</span><input key={applied.strength} type="range" aria-label={spec.strength} min={0} max={1} step={0.05} defaultValue={applied.strength} onPointerUp={(e) => set({ strength: +e.currentTarget.value })} /></label>}
      <label className="fx-field"><span>Length, seconds</span><input key={clip.duration} type="number" aria-label="Length in seconds" min={1} max={30} step={0.5} defaultValue={+clip.duration.toFixed(1)} onBlur={(e) => { const v = +e.target.value; if (v >= 1 && Math.abs(v - clip.duration) > 0.05) onLength(v); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
      {spec.fields.some((f) => f.kind === 'lines' || ['word', 'label', 'reply', 'value'].includes(f.key)) && <button type="button" className="pill" onClick={() => onAsk(`Fill in the ${spec.name} effect (${clip.id}) at ${at(clip.start)} from what I say there, with effects . --set ${clip.id} --content. Use only my words and facts.`)}><Icon name="wand" />Fill from my words</button>}
      <button type="button" className="pill danger" onClick={onRemove}><Icon name="trash" />Remove effect</button>
    </div>
  );
}
