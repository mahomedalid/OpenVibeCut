import { Select } from './Select.tsx';
import { useEffect, useState } from 'react';
import { ABOUT, FONT_CHOICES, RVCAP, type CaptionStyle } from '../captions/catalogue.ts';
import type { Own } from '../server/subtitles.ts';
import { post, url } from './api.ts';
import { CaptionArt } from './CaptionArt.tsx';

/** Every caption style on a frame of your own video; pick one for the whole video or for the line under the playhead. */
export function CaptionStyles({ looks, own, line, words, time, onFail, onApplied }: { looks: Record<string, [string, string]>; own: Record<string, Own>; line?: string; words: string; time: number; onFail(message: string): void; onApplied(): void }) {
  const [group, setGroup] = useState<'everyday' | 'headline'>('everyday');
  const [scope, setScope] = useState<'all' | 'line'>('all');
  const [over, setOver] = useState('');
  const [still, setStill] = useState('');
  const [busy, setBusy] = useState(false);
  // The frame behind the samples is taken once, where the playhead was when the styles were opened.
  useEffect(() => { void fetch(url(`/api/effects/still?at=${time.toFixed(2)}`)).then((r) => r.json()).then((d) => setStill(d.still?.base ?? ''), () => {}); }, []);

  const one = scope === 'line' ? line : undefined;
  const used = (index: 0 | 1) => (one ? looks[one]?.[index] : new Set(Object.values(looks).map((l) => l[index])).size === 1 ? Object.values(looks)[0][index] : undefined);
  const look = used(0), motion = used(1);
  // What the chosen line, or every line alike, has of its own.
  const shared = (key: keyof Own) => { const all = (one ? [own[one]] : Object.values(own)).map((o) => o?.[key] ?? ''); return new Set(all).size === 1 ? all[0] : ''; };
  const apply = (change: { look?: string; motion?: string } & Own) => {
    setBusy(true); onFail('');
    void post('/api/captions', { action: 'look', ...change, ...(one && { ids: [one] }) }).then(onApplied).catch((e) => onFail(e.message)).finally(() => setBusy(false));
  };
  const card = (s: CaptionStyle) => (
    <button type="button" key={s.id} data-look={s.id} className="cap-card" aria-pressed={look === s.id} disabled={busy || (scope === 'line' && !line)} title={ABOUT[s.id]?.[1]}
      onClick={() => apply({ look: s.id })} onPointerEnter={() => setOver(s.id)} onPointerLeave={() => setOver('')} onFocus={() => setOver(s.id)} onBlur={() => setOver('')}>
      <span className="shot">{still && <img src={url(`/comp/${still}`)} alt="" />}<CaptionArt look={s.id} text={words} motion={motion} play={over === s.id} w={150} h={96} size={s.flow ? 1.8 : 1.12} /></span>
      <span className="cap-name">{s.name}</span>
    </button>
  );

  return (
    <>
      <div className="cap-bar">
        <div className="segmented">{(['everyday', 'headline'] as const).map((g) => <button type="button" key={g} data-group={g} className={group === g ? 'on' : ''} onClick={() => setGroup(g)}>{g === 'everyday' ? 'Everyday' : 'Headline'}</button>)}</div>
        <div className="segmented" role="group" aria-label="Apply to">{(['all', 'line'] as const).map((v) => <button type="button" key={v} data-scope={v} className={scope === v ? 'on' : ''} onClick={() => setScope(v)}>{v === 'all' ? 'All lines' : 'This line'}</button>)}</div>
        <Select compact label="Animation" value={motion ?? 'mixed'} onChange={(value) => apply({ motion: value })} options={[...(motion === undefined ? [{ value: 'mixed', label: 'Mixed animations', disabled: true }] : []), ...RVCAP.motions.map(([value, name]) => ({ value, label: value ? name : 'Style’s own' }))]} id="caption-motion" disabled={busy || (scope === 'line' && !line)}/>
      </div>
      <div className="cap-own">
        {([['colour', 'Accent', '#ffcc1a'], ['base', 'Text', '#ffffff']] as const).map(([key, name, fallback]) => (
          <label key={key}>{name}<input type="color" id={`caption-${key}`} key={shared(key)} defaultValue={shared(key) || fallback} disabled={busy || (scope === 'line' && !line)}
            onBlur={(e) => { if (e.target.value !== (shared(key) || fallback)) apply({ [key]: e.target.value }); }} /></label>
        ))}
        <Select compact label="Font" value={shared('font')} onChange={(value) => apply({ font: value })} options={FONT_CHOICES.map(([value, label]) => ({ value, label }))} id="caption-font" disabled={busy || (scope === 'line' && !line)}/>
        <label className="gap">Spacing<input type="range" id="caption-spacing" min={-0.08} max={0.2} step={0.005} key={shared('spacing')} defaultValue={shared('spacing') || 0} disabled={busy || (scope === 'line' && !line)}
          onPointerUp={(e) => apply({ spacing: e.currentTarget.value })} onKeyUp={(e) => apply({ spacing: e.currentTarget.value })} /></label>
        <label className="gap">Line height<input type="range" id="caption-leading" min={0.6} max={1.6} step={0.02} key={shared('leading')} defaultValue={shared('leading') || 1} disabled={busy || (scope === 'line' && !line)}
          onPointerUp={(e) => apply({ leading: e.currentTarget.value })} onKeyUp={(e) => apply({ leading: e.currentTarget.value })} /></label>
        <label>Gradient<input type="color" id="caption-gradient" key={shared('gradient')} defaultValue={shared('gradient') || '#ff7a1a'} disabled={busy || (scope === 'line' && !line)}
          onBlur={(e) => { if (e.target.value !== (shared('gradient') || '#ff7a1a')) apply({ gradient: e.target.value }); }} /></label>
        {(['colour', 'base', 'font', 'spacing', 'leading', 'gradient'] as const).some((k) => (one ? [own[one]] : Object.values(own)).some((o) => o?.[k])) && <button type="button" className="pill" disabled={busy} onClick={() => apply({ colour: '', base: '', font: '', spacing: '', leading: '', gradient: '' })}>Reset</button>}
      </div>
      {scope === 'line' && !line && <p className="result">Move the playhead onto a caption.</p>}
      <div className="cap-grid">{(group === 'everyday' ? RVCAP.everyday : RVCAP.styles).map(card)}</div>
    </>
  );
}
