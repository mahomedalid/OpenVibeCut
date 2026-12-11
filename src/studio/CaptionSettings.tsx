import { useEffect, useState, type ReactNode } from 'react';
import { clean, DEFAULTS, MIXES, OWN_SCRIPT, parakeetHears, PLAIN, PRESETS, SIZES, spokenCode, WHISPER, type CaptionSettings } from '../server/captionConfig.ts';
import type { Engines } from '../server/captions.ts';
import { post } from './api.ts';
import { checkAudio, type AudioReport } from './audioCheck.ts';
import { Icon } from './icons.tsx';
import { Bar } from './Skeleton.tsx';
import { Select } from './Select.tsx';

const NAMES: Record<string, string> = { auto: 'Detect', en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', nl: 'Dutch', pl: 'Polish', ru: 'Russian', uk: 'Ukrainian', tr: 'Turkish', sv: 'Swedish', da: 'Danish', fi: 'Finnish', cs: 'Czech', ro: 'Romanian', el: 'Greek', hu: 'Hungarian', ja: 'Japanese', ko: 'Korean', zh: 'Chinese', hi: 'Hindi', ar: 'Arabic', id: 'Indonesian', vi: 'Vietnamese', th: 'Thai', ta: 'Tamil', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam', bn: 'Bengali', mr: 'Marathi', pa: 'Punjabi', gu: 'Gujarati', ur: 'Urdu', tl: 'Filipino' };
export const size = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${mb} MB`);
const WHISPER_NOTE: Record<string, string> = { 'tiny.en': 'Fastest, roughest', 'base.en': 'Fast', 'small.en': 'Good all-round', 'medium.en': 'More accurate, slower', small: 'Multilingual, good', medium: 'Multilingual, more accurate', 'large-v3-turbo': 'Very accurate, reasonably quick', 'large-v3': 'Most accurate, slowest' };

/** A settings section: title and help on the left, controls in a flat panel on the right. */
export function Card({ id, title, note, aside, children }: { id: string; title: string; note?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="pref-section card-section" id={id} aria-labelledby={`${id}-title`}>
      <header className="pref-section__lead">
        <h3 id={`${id}-title`}>{title}</h3>
        {note && <p>{note}</p>}
        {aside}
      </header>
      <div className="pref-section__panel">
        <div className="body">{children}</div>
      </div>
    </section>
  );
}

function Switch({ id, label, note, on, set, disabled }: { id: string; label: string; note?: string; on: boolean; set(v: boolean): void; disabled?: boolean }) {
  return (
    <label className={`switch${disabled ? ' off' : ''}`} htmlFor={id}>
      <span><b>{label}</b>{note && <small>{note}</small>}</span>
      <input id={id} type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => set(e.target.checked)} />
      <i aria-hidden />
    </label>
  );
}

function Range({ id, label, value, min, max, step, unit = '', set, note }: { id: string; label: string; value: number; min: number; max: number; step: number; unit?: string; set(v: number): void; note?: string }) {
  return (
    <label className="range" htmlFor={id}>
      <span><b>{label}</b><output>{value}{unit}</output></span>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} />
      {note && <small>{note}</small>}
    </label>
  );
}

function Choice<T extends string>({ id, label, value, options, set }: { id: string; label: string; value: T; options: [T, string][]; set(v: T): void }) {
  return (
    <div className="choice" role="radiogroup" aria-label={label} id={id}>
      <b>{label}</b>
      <span>{options.map(([v, text]) => <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => set(v)}>{text}</button>)}</span>
    </div>
  );
}

export type Setter = <K extends keyof CaptionSettings>(key: K, patch: CaptionSettings[K] extends object ? Partial<CaptionSettings[K]> : CaptionSettings[K]) => void;

/** One change to the settings, brought back into range. */
export const patchSettings = (v: CaptionSettings, key: keyof CaptionSettings, patch: unknown): CaptionSettings =>
  clean({ ...v, [key]: typeof patch === 'object' && patch !== null ? { ...(v[key] as object), ...patch } : patch });

/** The saved caption settings: loaded once, kept as they change, with a plain statement of whether they are safe. */
export function useCaptionSettings() {
  const [value, setValue] = useState<CaptionSettings | null>(null);
  const [state, setState] = useState<'saved' | 'saving' | 'failed'>('saved');
  const [saved, setSaved] = useState('');
  useEffect(() => { fetch('/api/captions').then((r) => r.json()).then((d) => { const v = clean(d.settings); setSaved(JSON.stringify(v)); setValue(v); }, () => { setSaved(JSON.stringify(DEFAULTS)); setValue(DEFAULTS); }); }, []);
  useEffect(() => {
    if (!value || JSON.stringify(value) === saved) return;
    setState('saving');
    const timer = setTimeout(() => { post('/api/projects', { action: 'captions-save', settings: value }).then(() => { setSaved(JSON.stringify(value)); setState('saved'); }, () => setState('failed')); }, 400);
    return () => clearTimeout(timer);
  }, [value, saved]);
  const set: Setter = (key, patch) => setValue((v) => patchSettings(v!, key, patch));
  /** Takes in settings the server changed (a template was chosen), so they are not saved back over again. */
  const adopt = (next: CaptionSettings) => { const v = clean(next); setSaved(JSON.stringify(v)); setValue(v); };
  return { value, set, replace: (next: CaptionSettings) => setValue(clean(next)), adopt, state };
}

const POPULAR = ['auto', 'en', 'hi-en', 'ta-en', 'ml-en', 'kn-en', 'te-en', 'es-en', 'pt-en', 'bn-en'];
const mixOf = (id: string) => MIXES.find(([m]) => m === id);
const nameOf = (id: string) => mixOf(id)?.[1] ?? NAMES[id] ?? id;
const under = (id: string) => (id === 'auto' ? 'English and Europe' : id === 'en' ? 'Only English' : mixOf(id) ? `${mixOf(id)![2]} + English` : NAMES[id]);

/** What is spoken, chosen by the name people use for it. Everything else on the page follows from this. */
export function Language({ value, set }: { value: CaptionSettings; set: Setter }) {
  const popular = POPULAR.includes(value.language);
  const rest = [...MIXES.map(([id]) => id as string), ...PLAIN].filter((l) => !POPULAR.includes(l));
  const pick = (l: string) => { set('language', l); if (value.engine === 'parakeet' && !parakeetHears(l)) set('engine', 'auto'); };
  return (
    <>
      <div className="languages" role="radiogroup" aria-label="What you speak">
        {POPULAR.map((l) => (
          <button key={l} type="button" role="radio" aria-checked={value.language === l} data-language={l} className={value.language === l ? 'on' : ''} onClick={() => pick(l)}>
            <b>{l === 'auto' ? 'Automatic' : nameOf(l)}</b><small>{under(l)}</small>
          </button>
        ))}
      </div>
      <Select id="language" label="Another language" value={popular ? '' : value.language}
        options={[...(popular ? [{ value: '', label: `${rest.length} more to choose from` }] : []), ...rest.map((l) => ({ value: l, label: nameOf(l), note: mixOf(l) ? `${mixOf(l)![2]} + English` : undefined }))]}
        onChange={(v) => v && pick(v)} />
      {value.language.includes('-') && OWN_SCRIPT.includes(spokenCode(value.language)) && (
        <p className="note"><Icon name="info" />Words are first written in {mixOf(value.language)![2]} script. In the editor’s Captions tab, one button asks your agent to rewrite them in English letters.</p>
      )}
    </>
  );
}

/** What this language needs on this computer, each with its own button. Nothing downloads on its own. */
export function Ready({ value, set, have, reload, fail }: { value: CaptionSettings; set: Setter; have: Engines | null; reload(): void; fail(message: string): void }) {
  if (have === null) return <span role="status" aria-label="Checking what is installed"><Bar w={260} h={18} /></span>;
  const english = value.language === 'auto' || value.language === 'en';
  const covered = parakeetHears(value.language);
  const usesWhisper = value.engine === 'whisper' || !covered || (value.engine === 'auto' && !have.parakeet.installed && have.whisper.some((w) => w.installed && (english || !w.model.endsWith('.en'))));
  const models = WHISPER.filter((m) => english || !m.endsWith('.en'));
  const model = models.includes(value.whisperModel) ? value.whisperModel : 'large-v3-turbo';
  const whisper = have.whisper.find((w) => w.model === model)!;
  const running = have.installing?.state === 'running' ? have.installing : null;
  const act = async (action: string, engine?: string) => { try { await post('/api/projects', { action, engine }); reload(); } catch (error) { fail((error as Error).message); } };
  const needs = usesWhisper
    ? [
      { id: 'whisper-runtime', name: 'Whisper', what: 'The program that listens', mb: 0, ok: have.runtime?.installed !== false, manual: have.runtime && !have.runtime.canInstall ? have.runtime.command : '' },
      { id: model, name: `Model ${model}`, what: model === 'large-v3-turbo' ? 'Recommended for this language' : WHISPER_NOTE[model], mb: SIZES[model], ok: whisper.installed, manual: '' },
    ]
    : [{ id: 'parakeet', name: 'Parakeet', what: 'Recommended: fast and accurate for this language', mb: SIZES.parakeet, ok: have.parakeet.installed, manual: '' }];
  const missing = needs.filter((n) => !n.ok).length;
  return (
    <>
      <p className={`verdict${missing ? '' : ' ok'}`} role="status"><Icon name={missing ? 'warn' : 'check'} />{missing ? `${missing === 1 ? 'One download' : `${missing} downloads`} before captions work in ${value.language === 'auto' ? 'English' : nameOf(value.language)}` : 'Ready to make captions'}</p>
      <ul className="needs">
        {needs.map((n) => {
          const busy = running?.engine === n.id, share = busy && running.total ? Math.round((100 * (running.done ?? 0)) / running.total) : null;
          const failed = have.installing?.state === 'failed' && have.installing.engine === n.id ? have.installing.error : '';
          return (
            <li key={n.id}>
              <span className="mark-box"><Icon name={n.mb ? 'save' : 'chip'} /></span>
              <span className="what"><b>{n.name}</b><small>{n.what}{n.mb ? ` · ${size(n.mb)}` : ''}</small></span>
              {n.ok ? <span className="done"><Icon name="check" />Installed</span>
                : busy ? <span className="actions"><span className="percent">{share === null ? 'Installing…' : `${share}%`}</span><button type="button" className="small" onClick={() => void act('captions-cancel')}>Cancel</button></span>
                : n.manual ? <code>{n.manual}</code>
                : <button type="button" className="small go" disabled={!!running} onClick={() => void act('captions-install', n.id)}>{n.mb ? 'Download' : 'Install'}</button>}
              {busy && <progress max={100} value={share ?? undefined} aria-label={`Installing ${n.name}`} />}
              {failed && <small className="bad" role="alert">{failed}</small>}
            </li>
          );
        })}
      </ul>
      <details className="advanced">
        <summary><Icon name="down" />Choose the recogniser yourself</summary>
        <Choice id="engine" label="Recogniser" value={value.engine} options={covered ? [['auto', 'Automatic'], ['parakeet', 'Parakeet'], ['whisper', 'Whisper']] : [['auto', 'Automatic'], ['whisper', 'Whisper']]} set={(v) => set('engine', v)} />
        {usesWhisper && <Select id="whisper-model" label="Whisper model" value={model} options={models.map((m) => ({ value: m, label: m, note: `${WHISPER_NOTE[m]} · ${size(SIZES[m])}${have.whisper.find((w) => w.model === m)?.installed ? ' · installed' : ''}` }))} onChange={(v) => set('whisperModel', v)} />}
      </details>
    </>
  );
}

/** Optional preparation of the sound the recogniser hears. Everything is off until chosen. */
export function SoundPrep({ value, set, fail }: { value: CaptionSettings; set: Setter; fail(message: string): void }) {
  const [sample, setSample] = useState<File | null>(null);
  const [report, setReport] = useState<AudioReport | null>(null);
  const [checking, setChecking] = useState(false);
  const pick = () => { const input = document.createElement('input'); input.type = 'file'; input.accept = 'video/*,audio/*'; input.onchange = () => { setSample(input.files?.[0] ?? null); setReport(null); }; input.click(); };
  const listen = async () => { if (!sample) return; setChecking(true); try { setReport(await checkAudio(sample)); } catch (error) { fail((error as Error).message); } finally { setChecking(false); } };
  return (
    <>
      <div className="presets" role="group" aria-label="Starting points">
        <span>Start from</span>
        {PRESETS.map((p) => <button key={p.id} type="button" className="preset" title={p.note} data-preset={p.id} onClick={() => set('audio', p.set.audio as CaptionSettings['audio'])}>{p.label}</button>)}
        <button type="button" className="preset plain" disabled={JSON.stringify(value.audio) === JSON.stringify(DEFAULTS.audio)} onClick={() => set('audio', DEFAULTS.audio)}>Turn all off</button>
      </div>
      <div className="switches">
        <Switch id="a-rumble" label="Cut low rumble" note="Traffic, air-conditioning and desk thumps below 80 Hz." on={value.audio.rumble} set={(v) => set('audio', { rumble: v })} disabled={value.audio.voiceBand} />
        <Switch id="a-voice" label="Keep the voice range" note="100 Hz to 8 kHz, where speech lives. Includes the rumble cut." on={value.audio.voiceBand} set={(v) => set('audio', { voiceBand: v })} />
        <Switch id="a-noise" label="Reduce background noise" note="Hiss, fans and room tone. Too strong makes words mushy." on={value.audio.denoise} set={(v) => set('audio', { denoise: v })} />
        <Switch id="a-level" label="Even out loudness" note="Brings quiet speech up to a standard level." on={value.audio.level} set={(v) => set('audio', { level: v })} />
      </div>
      {value.audio.denoise && <Range id="a-db" label="Noise reduction strength" value={value.audio.denoiseDb} min={4} max={30} step={1} unit=" dB" set={(v) => set('audio', { denoiseDb: v })} note="10 is gentle, 15 is typical for a fan or street, above 20 can damage the voice." />}
      <div className="tryit">
        <div><b>Not sure what you need?</b><small>Choose a recording of your voice. It is measured here on this computer and only suggests options; nothing changes unless you press the button.</small></div>
        <span className="row">
          <button type="button" className="small" onClick={pick}>{sample ? sample.name : 'Choose a recording'}</button>
          <button type="button" className="small go" disabled={!sample || checking} onClick={() => void listen()}>{checking ? 'Listening…' : 'Check my audio'}</button>
        </span>
      </div>
      {report && <div className="report" role="status">
        <dl><div><dt>Voice</dt><dd>{Math.round(report.speech)} dB</dd></div><div><dt>Background</dt><dd>{Math.round(report.floor)} dB</dd></div><div><dt>Gap</dt><dd>{Math.round(report.gap)} dB</dd></div><div><dt>Peak</dt><dd>{Math.round(report.peak)} dB</dd></div></dl>
        <ul>{report.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        {Object.keys(report.suggest).length > 0 && <button type="button" className="small go" onClick={() => set('audio', report.suggest)}>Use these suggestions</button>}
      </div>}
    </>
  );
}

export function Terms({ value, set }: { value: CaptionSettings; set: Setter }) {
  return (
    <label className="setting"><b>Names and terms to spell right</b>
      <textarea id="cs-words" rows={4} placeholder="Grokbot, Maya, Kubernetes. One per line or separated by commas." value={value.words} onChange={(e) => set('words', e.target.value)} />
      <small>Brand and product names, people, jargon. Close misspellings in captions are fixed, and words split apart are joined. Short words only change when they match exactly.</small></label>
  );
}

export function Cuts({ value, set }: { value: CaptionSettings; set: Setter }) {
  return (
    <>
      <div className="trio">
        <Range id="t-lead" label="Caption appears early by" value={value.timing.lead} min={-0.1} max={0.5} step={0.01} unit=" s" set={(v) => set('timing', { lead: v })} note="Positive shows the words just before they are said." />
        <Range id="t-hold" label="Last caption stays for" value={value.timing.hold} min={0} max={1.5} step={0.05} unit=" s" set={(v) => set('timing', { hold: v })} />
        <Range id="c-gap" label="Cut pauses longer than" value={value.cuts.gap} min={0.1} max={1.5} step={0.05} unit=" s" set={(v) => set('cuts', { gap: v })} />
        <Range id="c-before" label="Room before a cut" value={value.cuts.before} min={0} max={0.4} step={0.01} unit=" s" set={(v) => set('cuts', { before: v })} />
        <Range id="c-after" label="Room after a cut" value={value.cuts.after} min={0} max={0.5} step={0.01} unit=" s" set={(v) => set('cuts', { after: v })} />
        {value.cuts.punch !== 'off' && <Range id="c-scale" label="Punch-in size" value={value.cuts.punchScale} min={1.05} max={1.4} step={0.01} unit="×" set={(v) => set('cuts', { punchScale: v })} />}
      </div>
      <Switch id="c-fillers" label="Cut “um”, “uh” and similar" note="Also left out of captions made in the editor." on={value.cuts.fillers} set={(v) => set('cuts', { fillers: v })} />
      <Choice id="c-sens" label="Speech detection" value={value.cuts.sensitivity} options={[['low', 'Ignore quiet sounds'], ['normal', 'Normal'], ['high', 'Catch soft speech']]} set={(v) => set('cuts', { sensitivity: v })} />
      <Choice id="c-punch" label="Punch-in on cuts" value={value.cuts.punch} options={[['off', 'None'], ['alternate', 'Every other'], ['every', 'Every cut']]} set={(v) => set('cuts', { punch: v })} />
    </>
  );
}
