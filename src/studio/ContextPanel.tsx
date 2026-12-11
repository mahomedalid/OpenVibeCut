import { Select } from './Select.tsx';
import { SOCIALS } from '../server/platforms.ts';
import { Social } from './Social.tsx';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clean, EMPTY, ROLES, type Asset, type Context, type Mode, type Role } from '../server/context.ts';
import { post } from './api.ts';
import { Card } from './CaptionSettings.tsx';
import { Icon } from './icons.tsx';

/** The workspace context: loaded once, saved as it changes. Uploading or removing a brand file replaces it with what the server now holds. */
export function useWorkspaceContext() {
  const [value, setValue] = useState<Context | null>(null);
  const [saved, setSaved] = useState('');
  const [state, setState] = useState<'saved' | 'saving' | 'failed'>('saved');
  useEffect(() => { fetch('/api/context').then((r) => r.json()).then((d) => { const v = clean(d.context); setSaved(JSON.stringify(v)); setValue(v); }, () => { setSaved(JSON.stringify(EMPTY)); setValue(EMPTY); }); }, []);
  useEffect(() => {
    if (!value || JSON.stringify(value) === saved) return;
    setState('saving');
    const timer = setTimeout(() => { post('/api/projects', { action: 'context-save', context: value }).then(() => { setSaved(JSON.stringify(value)); setState('saved'); }, () => setState('failed')); }, 500);
    return () => clearTimeout(timer);
  }, [value, saved]);
  const adopt = (next: unknown) => { const v = clean(next); setSaved(JSON.stringify(v)); setValue(v); };
  return { value, state, adopt, edit: (next: (c: Context) => Context) => setValue((v) => (v ? clean(next(v)) : v)) };
}

export type Edit = (next: (c: Context) => Context) => void;

function Line({ id, label, value, placeholder, set, area, note }: { id: string; label: string; value: string; placeholder?: string; set(v: string): void; area?: number; note?: string }) {
  return (
    <label className="setting" htmlFor={id}><b>{label}</b>
      {area ? <textarea id={id} rows={area} value={value} placeholder={placeholder} onChange={(e) => set(e.target.value)} />
        : <input id={id} value={value} placeholder={placeholder} onChange={(e) => set(e.target.value)} spellCheck={false} />}
      {note && <small>{note}</small>}
    </label>
  );
}

const MODES: [Mode, string, string, string][] = [
  ['creator', 'Creator', 'A person on camera: your face and voice.', 'person'],
  ['brand', 'Brand', 'A company or product speaking as itself.', 'brand'],
];

/** The first question: whose videos these are. It decides what is asked next, and how the agent writes. */
export function ModePicker({ value, edit }: { value: Mode; edit: Edit }) {
  return (
    <div className="mode-switch" role="radiogroup" aria-label="Who are the videos for">
      {MODES.map(([id, name, text, icon]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'on' : ''} onClick={() => edit((c) => ({ ...c, mode: id }))}>
          <i className="mode-switch__mark" aria-hidden><Icon name={icon as 'person'} /></i>
          <span className="mode-switch__copy">
            <b>{name}</b>
            <small>{text}</small>
          </span>
          <span className="mode-switch__tick" aria-hidden>{value === id ? <Icon name="check" /> : null}</span>
        </button>
      ))}
    </div>
  );
}

/** The face on follow cards and replies. Kept with the brand files. */
function Photo({ value, edit }: { value: Context; edit: Edit }) {
  const [problem, setProblem] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const photo = value.creator.photo;
  const choose = async (file?: File) => {
    if (!file) return;
    setProblem('');
    try {
      const response = await fetch(`/api/brand/upload?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'could not add that picture');
      const had = new Set(value.brand.assets.map((a) => a.file));
      const added = clean(data.context).brand.assets.find((a) => !had.has(a.file))?.file;
      // The upload added one file to what the server holds; everything typed here stays.
      if (added) edit((c) => ({ ...c, creator: { ...c.creator, photo: added }, brand: { ...c.brand, assets: [...c.brand.assets, { file: added, role: 'image', label: 'Profile photo' }] } }));
    } catch (error) { setProblem((error as Error).message); }
  };
  return (
    <div className="avatar-pick">
      <button type="button" onClick={() => input.current?.click()} aria-label={photo ? 'Change profile photo' : 'Add a profile photo'}>
        {photo ? <img src={`/api/brand/file/${encodeURIComponent(photo)}`} alt="Your profile photo" /> : <Icon name="person" />}
        <i><Icon name={photo ? 'camera' : 'plus'} /></i>
      </button>
      {photo ? <button type="button" className="link" onClick={() => edit((c) => ({ ...c, creator: { ...c.creator, photo: '' } }))}>Remove</button> : <small>Add photo</small>}
      <input ref={input} type="file" hidden accept=".png,.jpg,.jpeg,.webp" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} />
      {problem && <small role="alert">{problem}</small>}
    </div>
  );
}

function Suggestions({ label, options, value, onChange, single = false }: {
  label: string; options: string[]; value: string; onChange(value: string): void; single?: boolean;
}) {
  const selected = value.split('\n').map((line) => line.trim());
  return (
    <div className="context-suggestions" role="group" aria-label={label}>
      {options.map((option) => {
        const active = selected.includes(option);
        return <button key={option} type="button" aria-pressed={active} onClick={() => {
          if (active) onChange(value.split('\n').filter((line) => line.trim() !== option).join('\n'));
          else if (single && (!value.trim() || options.includes(value.trim()))) onChange(option);
          else if (!single) onChange([value.trimEnd(), option].filter(Boolean).join('\n'));
        }} disabled={single && !!value.trim() && !options.includes(value.trim())}>{option}</button>;
      })}
    </div>
  );
}

export function Profile({ value, edit }: { value: Context; edit: Edit }) {
  const creator = (key: keyof Context['creator']) => (v: string) => edit((c) => ({ ...c, creator: { ...c.creator, [key]: v } }));
  const brand = (key: 'name' | 'tagline' | 'about' | 'voice' | 'avoid') => (v: string) => edit((c) => ({ ...c, brand: { ...c.brand, [key]: v } }));
  const { creator: me, brand: b, mode } = value;
  return (
    <>
      {mode === 'creator' ? (
        <Card id="you" title="About you" note="Used on name and follow cards.">
          <div className="identity">
            <Photo value={value} edit={edit} />
            <div className="pair">
              <Line id="cx-name" label="Your name" value={me.name} placeholder="Maya Rao" set={creator('name')} />
              <Line id="cx-handle" label="Default username" note="Used in profile effects and as a fallback on follow cards. Add platform-specific handles below when they differ." value={me.handle} placeholder="maya.makes" set={creator('handle')} />
            </div>
          </div>
          <Line id="cx-role" label="What you do" value={me.role} placeholder="Solo founder making a note-taking app" set={creator('role')} />
          <Suggestions label="Role suggestions" value={me.role} onChange={creator('role')} single options={['Creator', 'Founder', 'Educator', 'Marketer', 'Designer', 'Filmmaker', 'Coach', 'Developer']} />
          <Line id="cx-about" label="Your story" value={me.about} area={3} placeholder="A few lines in your own words: where you come from, what you stand for." set={creator('about')} />
        </Card>
      ) : (
        <Card id="you" title="About the brand">
          <div className="pair">
            <Line id="br-name" label="Brand name" value={b.name} placeholder="Grokbot" set={brand('name')} />
            <Line id="br-tag" label="Tagline" value={b.tagline} placeholder="Notes that answer back" set={brand('tagline')} />
          </div>
          <Line id="br-about" label="What the brand is" value={b.about} area={3} placeholder="What it makes, who it is for, why it exists, in plain words." set={brand('about')} />
          <Suggestions label="Brand description suggestions" value={b.about} onChange={brand('about')} options={['Software product', 'Online store', 'Local business', 'Creative studio', 'Professional services', 'Nonprofit', 'Media brand']} />
        </Card>
      )}
      <Card id="socials" title={`Where people find ${mode === 'creator' ? 'you' : 'the brand'}`} note="Shown on the closing card that asks viewers to follow and subscribe.">
        <ul className="socials">
          {SOCIALS.map((x) => (
            <li key={x.id}>
              <label htmlFor={`so-${x.id}`}><Social name={x.id} size={18} />{x.name}</label>
              <input id={`so-${x.id}`} value={value.socials[x.id] ?? ''} placeholder={x.placeholder} onChange={(e) => edit((c) => ({ ...c, socials: { ...c.socials, [x.id]: e.target.value } }))} spellCheck={false} />
            </li>
          ))}
        </ul>
      </Card>
      <Card id="voice" title="Audience and voice" note="Pick suggestions or write your own. Your agent uses these notes when writing and editing.">
        <Line id="cx-audience" label="Who watches" value={me.audience} area={2} placeholder="Indie developers who ship on weekends. They know the jargon and hate hype." set={creator('audience')} />
        <Suggestions label="Audience suggestions" value={me.audience} onChange={creator('audience')} options={['Beginners', 'Industry professionals', 'Founders', 'Students', 'Customers', 'Creators', 'Local community', 'General audience']} />
        <Line id="br-voice" label="How it sounds and moves" value={b.voice} area={3} placeholder="Plain and warm. Short sentences. Dry humour. Fast cuts, big type, no stock music." set={brand('voice')} />
        <Suggestions label="Voice and pacing suggestions" value={b.voice} onChange={brand('voice')} options={['Conversational', 'Warm', 'Direct', 'Playful', 'Educational', 'Documentary', 'Fast cuts', 'Unhurried pacing', 'Minimal graphics', 'Bold captions']} />
        <Line id="br-avoid" label="Never" value={b.avoid} area={2} placeholder="No emojis. Never say “revolutionary”. No red." set={brand('avoid')} />
        <Suggestions label="Things to avoid" value={b.avoid} onChange={brand('avoid')} options={['Avoid jargon', 'Avoid hype', 'No emojis', 'No stock music', 'No flashy transitions', 'No unverified claims']} />
      </Card>
      <Card id="knowledge" title="Knowledge">
        <Line id="kn-text" label="Facts your agent should know" value={value.knowledge} area={8} note="Pricing, dates, claims you can make, competitors you never name, past videos that worked."
          placeholder={'Pricing: free for 3 notebooks, $8/month after.\nLaunch date: 12 March.\nOur main competitor is Notion; we never name them in videos.'} set={(v) => edit((c) => ({ ...c, knowledge: v }))} />
      </Card>
    </>
  );
}

/** Colour swatches: added from a picker and removed with one click. */
export function Colors({ value, edit }: { value: string[]; edit: Edit }) {
  const [pick, setPick] = useState('#d97757');
  return (
    <div className="setting"><b>Colours</b>
      <div className="brand-colors">
        {value.map((c) => <span key={c} className="swatch" title={c}><i style={{ background: c }} /><code>{c}</code><button type="button" aria-label={`Remove ${c}`} onClick={() => edit((x) => ({ ...x, brand: { ...x.brand, colors: x.brand.colors.filter((y) => y !== c) } }))}><Icon name="close" /></button></span>)}
        <span className="add">
          <input type="color" aria-label="Pick a colour" value={pick} onChange={(e) => setPick(e.target.value)} />
          <button type="button" className="small" disabled={value.includes(pick) || value.length >= 8} onClick={() => edit((x) => ({ ...x, brand: { ...x.brand, colors: [...x.brand.colors, pick] } }))}>Add {pick}</button>
        </span>
      </div>
      <small>Up to eight. List the main colour first. Your agent uses them for text, shapes and backgrounds.</small>
    </div>
  );
}

const ROLE_NAMES: Record<Role, string> = { logo: 'Logo', image: 'Image', font: 'Font', other: 'Other' };

/** The brand's own files. Dropped or chosen, stored on this computer, and copied into a project when an agent needs them. */
export function Files({ assets, adopt, edit, fail }: { assets: Asset[]; adopt(context: unknown): void; edit: Edit; fail(message: string): void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(0);
  const [sure, setSure] = useState('');
  const upload = async (files: FileList | File[]) => {
    for (const file of Array.from(files)) {
      setBusy((n) => n + 1);
      try {
        const response = await fetch(`/api/brand/upload?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? 'could not add that file');
        adopt(data.context);
      } catch (error) { fail(`${file.name}: ${(error as Error).message}`); } finally { setBusy((n) => n - 1); }
    }
  };
  const remove = async (file: string) => { try { adopt((await post<{ context: unknown }>('/api/projects', { action: 'brand-remove', file })).context); setSure(''); } catch (error) { fail((error as Error).message); } };
  const retype = (file: string, role: Role) => edit((c) => ({ ...c, brand: { ...c.brand, assets: c.brand.assets.map((a) => (a.file === file ? { ...a, role } : a)) } }));
  return (
    <div className="setting">
      <button type="button" className={`dropzone${over ? ' over' : ''}`} onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files); }}>
        <Icon name="image" /><span><b>{busy ? 'Adding…' : 'Drop logos, images and fonts here'}</b><small>or click to choose. PNG, JPG, WebP, GIF, SVG, WOFF, WOFF2, TTF, OTF. Up to 30 MB each.</small></span>
      </button>
      <input ref={input} type="file" multiple hidden accept=".png,.jpg,.jpeg,.webp,.gif,.svg,.woff,.woff2,.ttf,.otf" onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = ''; }} />
      {assets.length > 0 && <ul className="files" aria-label="Brand files">
        {assets.map((a) => (
          <li key={a.file}>
            <span className="thumb">{a.role === 'font' ? <b>Aa</b> : <img src={`/api/brand/file/${encodeURIComponent(a.file)}`} alt="" />}</span>
            <span className="fname" title={a.file}>{a.file}</span>
            <Select compact label={`What ${a.file} is`} value={a.role} onChange={(value) => retype(a.file, value)} options={ROLES.map((value) => ({ value, label: ROLE_NAMES[value] }))} />
            {sure === a.file
              ? <span className="actions"><button type="button" className="small danger" onClick={() => void remove(a.file)}>Delete</button><button type="button" className="small" onClick={() => setSure('')}>Keep</button></span>
              : <button type="button" className="small" aria-label={`Delete ${a.file}`} onClick={() => setSure(a.file)}><Icon name="trash" /></button>}
          </li>
        ))}
      </ul>}
      <small>Your agent copies these into each project and uses them as they are, instead of redrawing a logo or guessing a font.</small>
    </div>
  );
}

export function Identity({ value, edit, adopt, fail, terms }: { value: Context; edit: Edit; adopt(context: unknown): void; fail(message: string): void; terms: ReactNode }) {
  return (
    <>
      <Card id="brand" title="Colours and type">
        <Colors value={value.brand.colors} edit={edit} />
        <Line id="br-fonts" label="Fonts" value={value.brand.fonts} placeholder="Inter for text, Space Grotesk for titles" set={(v) => edit((c) => ({ ...c, brand: { ...c.brand, fonts: v } }))} />
      </Card>
      <Card id="files" title="Logos, images and fonts"><Files assets={value.brand.assets} adopt={adopt} edit={edit} fail={fail} /></Card>
      <Card id="terms" title="Spellings">{terms}</Card>
    </>
  );
}
