import { useCallback, useEffect, useState } from 'react';
import type { Engines } from '../server/captions.ts';
import type { Held, Location } from '../server/models.ts';
import { post } from './api.ts';
import { Card, Language, Ready, SoundPrep, Terms, useCaptionSettings } from './CaptionSettings.tsx';
import type { Context } from '../server/context.ts';
import { Identity, ModePicker, Profile, useWorkspaceContext } from './ContextPanel.tsx';
import { bytes } from './format.ts';
import { Icon } from './icons.tsx';
import { CardSkeleton, Lines } from './Skeleton.tsx';
import { ContextChecklist } from './ContextChecklist.tsx';

interface Models { root: string; places: Location[]; held: Held[]; engines: Engines }
const tidy = (path: string) => path.replace(/^\/Users\/[^/]+/, '~');

/** What is installed and where, refreshed while a download runs. */
function useModels() {
  const [data, setData] = useState<Models | null>(null);
  const load = useCallback(() => fetch('/api/models').then((r) => r.json()).then(setData, () => {}), []);
  useEffect(() => { void load(); }, [load]);
  const running = data?.engines.installing?.state === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void load(), 1500);
    return () => clearInterval(timer);
  }, [running, load]);
  return { data, setData, load };
}

/** Where the speech models are kept, what is installed, and what to do about space. */
function ModelsPanel({ data, setData, fail }: { data: Models | null; setData(next: Models): void; fail(message: string): void }) {
  const [busy, setBusy] = useState('');
  const [sure, setSure] = useState('');
  const [moving, setMoving] = useState(false);
  const [folder, setFolder] = useState('');
  if (!data) return <Lines count={4} label="Looking at what is installed" />;

  const act = async (action: string, body: object, text: string) => {
    setBusy(text);
    try { setData(await post<Models>('/api/projects', { action, ...body })); setSure(''); setMoving(false); } catch (error) { fail((error as Error).message); } finally { setBusy(''); }
  };
  const choose = async () => { try { setFolder((await post<{ path: string }>('/api/projects', { action: 'models-choose' })).path); } catch (error) { fail((error as Error).message); } };
  const total = data.places.reduce((n, p) => n + p.bytes, 0);
  const linked = data.places.some((p) => p.linked);
  const running = data.engines.installing?.state === 'running';
  const home = tidy(linked ? data.places[0].real.replace(/\/parakeet$/, '') : data.root);

  return (
    <>
      <div className="place">
        <div>
          <small>{linked ? 'Your folder' : 'Default cache'}</small>
          <code title={data.places[0].real}>{home}</code>
          <small>{bytes(total)} on disk · {linked ? 'Linked into HyperFrames.' : 'HyperFrames reads models here.'}</small>
        </div>
        <span className="actions">
          <button type="button" className="small" onClick={() => void post('/api/projects', { action: 'models-reveal', id: 'parakeet' }).catch((e) => fail(e.message))}>Show in Finder</button>
          <button type="button" className="small" disabled={running || !!busy} onClick={() => setMoving(!moving)}>Move…</button>
          {linked && <button type="button" className="small" disabled={running || !!busy} onClick={() => void act('models-default', {}, 'Moving the models back')}>Use default</button>}
        </span>
      </div>
      {moving && <div className="move">
        <label htmlFor="models-folder"><b>New parent folder</b><small>Creates openvibecut-models inside it. Models copy over, verify, then the old copy is removed.</small></label>
        <div className="row">
          <input id="models-folder" value={folder} placeholder="/Volumes/Fast/models" onChange={(e) => setFolder(e.target.value)} spellCheck={false} />
          <button type="button" className="small" onClick={() => void choose()}>Choose…</button>
          <button type="button" className="small go" disabled={!folder.trim() || !!busy} onClick={() => void act('models-move', { to: folder.trim() }, `Copying ${bytes(total)}`)}>{busy ? `${busy}…` : `Move ${bytes(total)}`}</button>
        </div>
      </div>}
      {busy && !moving && <p className="hint-text" role="status">{busy}…</p>}
      {running && <p className="hint-text" role="status">Download in progress — move and delete stay disabled until it finishes.</p>}
      <ul className="held" aria-label="Installed models">
        {data.held.length === 0 && <li className="none">No speech model installed. Pick one under On this computer.</li>}
        {data.held.map((m) => (
          <li key={m.id}>
            <span><b>{m.label}</b><small>{bytes(m.bytes)}</small></span>
            {sure === m.id
              ? <span className="actions">Remove {m.label}? <button type="button" className="small danger" disabled={!!busy} onClick={() => void act('models-remove', { id: m.id }, 'Deleting')}>Delete</button><button type="button" className="small" onClick={() => setSure('')}>Keep</button></span>
              : <button type="button" className="small" disabled={running || !!busy} aria-label={`Delete ${m.label}`} onClick={() => setSure(m.id)}>Remove</button>}
          </li>
        ))}
      </ul>
    </>
  );
}

const TABS = [
  { id: 'context', name: 'Profile', note: 'Who the videos are for. Your agent reads this at the start of every video.' },
  { id: 'brand', name: 'Brand kit', note: 'Colours, fonts, logos and spellings. Your agent uses them as they are.' },
  { id: 'speech', name: 'Language & speech', note: 'What you speak, and what turns it into words. Everything runs on this computer.' },
] as const;
type Tab = (typeof TABS)[number]['id'];
const tabOf = (): Tab => (TABS.find((t) => t.id === location.hash.split('/')[1])?.id ?? 'context');

function SpeechStrip({ models }: { models: Models | null }) {
  if (!models) return null;
  const total = models.places.reduce((n, p) => n + p.bytes, 0);
  const hasWhisper = models.engines.whisper?.some((w) => w.installed);
  const engine = models.engines.parakeet?.installed ? 'Parakeet' : hasWhisper ? 'Whisper' : 'None';
  return (
    <dl className="settings-strip" aria-label="Speech on this computer">
      <div><dt>Models</dt><dd>{models.held.length || '—'}</dd></div>
      <div><dt>Disk</dt><dd>{total ? bytes(total) : '—'}</dd></div>
      <div><dt>Recognizer</dt><dd>{engine}</dd></div>
    </dl>
  );
}

/** Settings for the whole workspace, one page per topic. Saved as you change them. */
export function Settings({ fail, identity }: { fail(message: string): void; identity(context: Context): void }) {
  const caps = useCaptionSettings();
  const ctx = useWorkspaceContext();
  const models = useModels();
  const [tab, setTab] = useState<Tab>(tabOf);
  useEffect(() => { if (ctx.value) identity(ctx.value); }, [ctx.value]);
  useEffect(() => { const on = () => setTab(tabOf()); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  const open = (id: Tab) => { setTab(id); history.replaceState(null, '', `/#settings/${id}`); };
  const { value, set } = caps;
  const cx = ctx.value;
  const states = [caps.state, ctx.state];
  const worst = states.includes('failed') ? 'failed' : states.includes('saving') ? 'saving' : 'saved';
  const now = TABS.find((t) => t.id === tab)!;

  return (
    <div className="settings" data-ui>
      <div className="settings__main">
        <header className="settings__head">
          <div>
            <h1>Settings</h1>
            <p>Make every video feel like yours.</p>
          </div>
          <div className="settings__head-actions">{value && cx && (
            <span className={`saved ${worst}`} role="status">
              <Icon name={worst === 'failed' ? 'warn' : 'check'} />
              {worst === 'saving' ? 'Saving…' : worst === 'failed' ? 'Could not save' : 'All changes saved'}
            </span>
          )}</div>
        </header>
        <nav className="settings__tabs" aria-label="Settings" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls="settings-panel" onClick={() => open(t.id)}>{t.name}</button>
          ))}
        </nav>
        <div className="settings__body">
        <p className="settings__intro">{now.note}</p>
        {tab === 'speech' && <SpeechStrip models={models.data} />}
        <div className="settings__content">
        <div className="settings__sections" id="settings-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {!value || !cx ? <CardSkeleton rows={tab === 'context' ? 5 : 3} /> : <>
            {tab === 'context' && <>
              <Card id="context" title="Who are these videos for?" note="Choose whether you're creating as an individual or for a brand.">
                <ModePicker value={cx.mode} edit={ctx.edit} />
              </Card>
              <Profile value={cx} edit={ctx.edit} />
            </>}
            {tab === 'brand' && <Identity value={cx} edit={ctx.edit} adopt={ctx.adopt} fail={fail} terms={<Terms value={value} set={set} />} />}
            {tab === 'speech' && <>
              <Card id="language-card" title="What do you speak?" note="Pick the mix you actually talk in.">
                <Language value={value} set={set} />
              </Card>
              <Card id="recognition" title="On this computer" note="Speech-to-text models download and stay on disk until you remove them.">
                <Ready value={value} set={set} have={models.data?.engines ?? null} reload={() => void models.load()} fail={fail} />
              </Card>
              <Card id="sound" title="Sound clean-up" note="Only for what the recogniser hears. Your video’s sound is not changed.">
                <SoundPrep value={value} set={set} fail={fail} />
              </Card>
              <Card id="models" title="Storage" note="Speech models are large. You choose where they live and when they go.">
                <ModelsPanel data={models.data} setData={models.setData} fail={fail} />
              </Card>
            </>}
          </>}
        </div>
        {tab === 'context' && cx && <aside className="settings__aside"><ContextChecklist context={cx} /></aside>}
        </div>
        </div>
      </div>
    </div>
  );
}
