import { useEffect, useRef, useState } from 'react';
import type { ClippingCard, ProjectCard } from '../server/hub.ts';
import { post } from './api.ts';
import { seconds } from './format.ts';
import { Icon } from './icons.tsx';
import { AgentLink } from './StudyView.tsx';
import type { ClipSettings } from '../server/clipStyles.ts';
import { RecipePanel, RecipePreview } from './ClipRecipe.tsx';

const plain = (choice: string) => choice.replace(/\s*\(recommended\)\s*$/i, '');
const host = (url: string) => URL.parse(url)?.hostname.replace(/^www\./, '') ?? url;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

type Stage = ClippingCard['stage'];
/** The five steps of clipping a long video, in the order they happen. */
const STEPS = ['Read the video', 'Choose moments', 'You approve', 'Cut and caption', 'Done'] as const;
const AT: Record<Stage, number> = { setup: 0, connect: 0, reading: 0, choosing: 1, review: 2, cutting: 3, finishing: 3, done: 4 };

/** What is happening now, and what, if anything, the person has to do. */
function now(folder: ClippingCard, made: number): { title: string; body: string; you: boolean } {
  const total = folder.picks.length;
  switch (folder.stage) {
    case 'setup': return { you: true, title: 'Choose how the clips look', body: 'Nothing has started yet.' };
    case 'connect': return { you: true, title: 'Connect your agent to start', body: 'Your clipping job is saved and waiting. Your agent does the reading and cutting on this computer, with your own subscription. Connect it once and this page moves on by itself.' };
    case 'reading': return { you: false, title: 'Reading the video', body: 'Your agent is getting the transcript and the replay heatmap. It does not download the whole video. About a minute. Nothing is needed from you.' };
    case 'choosing': return { you: false, title: 'Choosing the best moments', body: 'Your agent is reading everything that was said and picking self-contained moments. It will tell you how well the video fits what you asked for, and show you its picks before cutting anything.' };
    case 'review': return { you: true, title: 'Check the moments, then answer', body: 'These are the moments your agent wants to cut. Say yes to make them, or tell it what to change. Nothing has been cut yet.' };
    case 'cutting': return { you: false, title: `Cutting clip ${Math.min(made + 1, total)} of ${total}`, body: 'Each moment becomes its own vertical video with pauses removed, the hook on screen and captions. They appear below as they finish.' };
    case 'finishing': return { you: false, title: 'Polishing the clips', body: 'Your agent is checking cuts and captions and adding motion where it helps. The clips below are already usable, and you can open any of them.' };
    default: return { you: false, title: `${made} ${made === 1 ? 'clip is' : 'clips are'} ready`, body: 'Open a clip to change it, or export it. Each one is its own video, so editing one never touches the others.' };
  }
}

/** What the person has to do, in a few words, for the card; nothing when the agent has it. */
function todo(folder: ClippingCard): string | undefined {
  if (folder.stage === 'setup') return 'Choose the look';
  if (folder.stage === 'connect') return 'Connect your agent';
  if (folder.stage !== 'review') return undefined;
  return folder.picks.length ? `Approve ${folder.picks.length} ${folder.picks.length === 1 ? 'moment' : 'moments'}` : 'Answer your agent';
}

/** The folder picture: the clips' first frames fanned out behind a front panel with a tab, in the app's own surfaces. */
function FolderArt({ posters, count, step }: { posters: string[]; count: number; step: number }) {
  return (
    <span className="vfolder__art">
      {!posters.length && <span className="vfolder__empty" aria-hidden><Icon name="folder" /></span>}
      <span className="vfolder__fan" aria-hidden>
        {posters.slice(0, 3).map((src, i) => <span key={src} className={`vfolder__sheet s${posters.length === 1 ? 1 : posters.length === 2 ? i * 2 : i}`}><img src={src} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /></span>)}
      </span>
      <span className="vfolder__front">
        <span className="vfolder__count"><Icon name="folder" /> {count} {count === 1 ? 'clip' : 'clips'}</span>
        <span className="vfolder__steps" aria-hidden>{STEPS.map((s, i) => <i key={s} className={i < step ? 'is-done' : i === step ? 'is-here' : ''} />)}</span>
      </span>
    </span>
  );
}

/** One long video on the homepage: a folder card like the video cards, with its clips inside and how far along it is. */
export function ClipFolder({ folder, clips, onOpen, say }: { folder: ClippingCard; clips: ProjectCard[]; onOpen(name: string): void; say(message: string): void }) {
  const [mode, setMode] = useState<'idle' | 'menu' | 'delete'>('idle');
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mode !== 'menu') return;
    const away = (e: Event) => { if (!box.current?.querySelector('.menu')?.contains(e.target as Node)) setMode('idle'); };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [mode]);
  const step = AT[folder.stage];
  const remove = () => void post('/api/projects', { action: 'clipping-delete', name: folder.name }).then(() => { setMode('idle'); say(`${folder.title} and its clips moved to Trash.`); }, (e) => say(e.message));
  const ask = todo(folder), sub = ask ?? (folder.stage === 'done' ? 'Done' : `Step ${step + 1} of ${STEPS.length} · ${STEPS[step]}`);
  return (
    <article className={`video vfolder${ask ? ' needs' : ''}`} ref={box} data-clipping={folder.name}>
      <button type="button" className="thumb" aria-label={`Open ${folder.title}`} onClick={() => onOpen(folder.name)}>
        <FolderArt posters={clips.slice(0, 3).map((c) => `/api/poster/${c.name}?v=${Math.round(c.modified)}`)} count={clips.length} step={step} />
      </button>
      {mode === 'delete' ? (
        <div className="confirm">
          <p>Delete <b>{folder.title}</b> and its {clips.length} {clips.length === 1 ? 'clip' : 'clips'}? You can restore the clips from Trash.</p>
          <div className="decide"><button className="primary danger" onClick={remove}>Delete</button><button className="pill" onClick={() => setMode('idle')}>Keep</button></div>
        </div>
      ) : (
        <div className="about">
          <div>
            <button type="button" className="link-title" onClick={() => onOpen(folder.name)}>{folder.title}</button>
            <small className={ask ? 'you' : ''}>{ask && <i aria-hidden />}{sub}</small>
          </div>
          <div className="menu">
            <button className="icon-button" aria-label={`Options for ${folder.title}`} aria-expanded={mode === 'menu'} onClick={() => setMode(mode === 'menu' ? 'idle' : 'menu')}><Icon name="more" /></button>
            {mode === 'menu' && <div className="popover options-menu"><button className="negative" onClick={() => setMode('delete')}>Delete</button></div>}
          </div>
        </div>
      )}
    </article>
  );
}

/** The agent's question, with its choices as buttons and a box for any other answer. */
function Question({ folder, say, sent }: { folder: ClippingCard; say(message: string): void; sent(question: string): void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const asking = folder.asking!;
  const answer = (value: string) => {
    if (busy || !value.trim()) return;
    setBusy(true);
    post('/api/projects', { action: 'clipping-answer', name: folder.name, text: value.trim() }).then(() => { setText(''); sent(asking.question); }, (e) => say(e.message)).finally(() => setBusy(false));
  };
  return (
    <div className="clip-ask" aria-live="polite">
      <p>{asking.question}</p>
      {asking.choices.length > 0 && <div className="clip-ask__choices">
        {asking.choices.map((c, i) => <button type="button" key={c} className={i === 0 ? 'primary' : 'pill'} disabled={busy} onClick={() => answer(plain(c))}>{c}</button>)}
      </div>}
      <form onSubmit={(e) => { e.preventDefault(); answer(text); }}>
        <input aria-label="Your own answer" placeholder="Or write your own answer, for example: only the first three" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="pill" disabled={busy || !text.trim()}>Send</button>
      </form>
    </div>
  );
}


/** The same choices as the setup page, for clips that already exist: apply them to every clip of the long video in one go. */
function StyleTab({ folder, say }: { folder: ClippingCard; say(message: string): void }) {
  const [settings, setSettings] = useState<ClipSettings>(folder.settings);
  const [busy, setBusy] = useState(false);
  const still = folder.clips[0] ? `/api/poster/${folder.clips[0]}` : undefined;
  const changing = folder.restyling && folder.restyling.done < folder.restyling.total ? folder.restyling : undefined;
  const same = JSON.stringify(settings) === JSON.stringify(folder.settings);
  const apply = () => {
    if (busy || changing) return;
    setBusy(true);
    post('/api/projects', { action: 'clipping-style', name: folder.name, settings }).catch((e) => say(e.message)).finally(() => setBusy(false));
  };
  return (
    <div role="tabpanel" className="clip-style">
      <div className="recipe-layout">
        <RecipePanel settings={settings} onChange={setSettings} still={still} />
        <RecipePreview settings={settings} still={still} />
      </div>
      <div className="clip-apply">
        {changing
          ? <><p role="status">Changing clip {Math.min(changing.done + 1, changing.total)} of {changing.total}. You can leave this page.</p><div className="clip-bar" aria-hidden><i style={{ width: `${Math.round(100 * changing.done / changing.total)}%` }} /></div></>
          : <><p>{folder.restyling?.error ? `Done, but one clip said: ${folder.restyling.error}` : `Redoes the hook, captions, camera, transitions and sound on all ${folder.clips.length} ${folder.clips.length === 1 ? 'clip' : 'clips'}. The cuts stay.`}</p>
            <button type="button" className="primary" disabled={same || busy || !folder.clips.length} onClick={apply}>{same ? 'Already applied' : `Apply to ${folder.clips.length} ${folder.clips.length === 1 ? 'clip' : 'clips'}`}</button></>}
      </div>
    </div>
  );
}

/** Chosen from a few buttons side by side, so nothing hides in a menu. */
function Choice({ label, value, onChange, options }: { label: string; value: string; onChange(v: string): void; options: [string, string][] }) {
  return <div className="chips" role="radiogroup" aria-label={label}>
    <span className="chips__label">{label}</span>
    <div>{options.map(([v, text]) => <button type="button" key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{text}</button>)}</div>
  </div>;
}

/** What comes after a link: the video, what to take from it, and how every clip should look, with a preview, before anything starts. */
function ClipSetup({ folder, onBack, say }: { folder: ClippingCard; onBack(): void; say(message: string): void }) {
  const [settings, setSettings] = useState<ClipSettings>(folder.settings);
  const [count, setCount] = useState('');
  const [length, setLength] = useState('');
  const [format, setFormat] = useState<'9:16' | '16:9'>(folder.format);
  const [brief, setBrief] = useState('');
  const [busy, setBusy] = useState(false);
  const still = folder.thumb ? `/api/clip-thumb/${folder.name}` : undefined;
  const start = () => {
    if (busy) return;
    setBusy(true);
    const [least, most] = length ? length.split('-').map(Number) : [undefined, undefined];
    post('/api/projects', { action: 'clipping-start', name: folder.name, settings, clips: count ? Number(count) : undefined, least, most, brief, format }).catch((e) => { setBusy(false); say(e.message); });
  };
  return (
    <section className="capp capp--setup" aria-label={`Set up ${folder.title}`}>
      <div className="setup">
        <button type="button" className="link back" onClick={onBack}><Icon name="prev" /> Videos</button>
        <header className="setup-source">
          <span className="setup-source__thumb">{still ? <img src={still} alt="" /> : <Icon name="link" />}</span>
          <div><h1>{folder.title}</h1><p><a href={folder.url} target="_blank" rel="noreferrer">{host(folder.url)}</a></p></div>
        </header>
        <div className="recipe-layout">
          <div className="recipe-main">
            <RecipePanel settings={settings} onChange={setSettings} still={still} extra={
            <section className="recipe-card on"><div className="recipe-card__head"><b>Clipping</b><small>What your agent takes from the video</small></div>
              <div className="recipe-card__body recipe-wants">
                <Choice label="How many" value={count} onChange={setCount} options={[['', 'Auto'], ['3', '3'], ['5', '5'], ['8', '8'], ['10', '10'], ['15', '15']]} />
                <Choice label="Length of each" value={length} onChange={setLength} options={[['', 'Auto'], ['15-30', '15–30 s'], ['30-60', '30–60 s'], ['60-90', '60–90 s']]} />
                <Choice label="Shape" value={format} onChange={(v) => setFormat(v as '9:16' | '16:9')} options={[['9:16', 'Short form · 9:16'], ['16:9', 'Wide · 16:9']]} />
                <label className="recipe-prompt"><span className="chips__label">Moments to include <small>Optional</small></span>
                  <textarea rows={2} maxLength={500} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="For example: every time he talks about his first company" /></label>
              </div>
            </section>
            } />
          </div>
          <RecipePreview settings={settings} still={still} />
        </div>
        <div className="clip-apply">
          <p>Your agent reads the video and shows its picks before it cuts anything. The look you chose is applied to every clip, and you can change it afterwards.</p>
          <button type="button" className="primary" disabled={busy} onClick={start}>{busy ? 'Starting…' : 'Get clips'}</button>
        </div>
      </div>
    </section>
  );
}

/** One long video's workspace: the folder and its steps on the left, what is happening and the moments and clips on the right. */
export function ClippingView({ folder, clips, onBack, say }: { folder: ClippingCard | undefined; clips: ProjectCard[]; onBack(): void; say(message: string): void }) {
  const [answered, setAnswered] = useState('');
  const [tab, setTab] = useState<'moments' | 'clips' | 'style' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  // A folder made a moment ago can take a refresh to appear, so it is only called gone after a few seconds.
  const [waited, setWaited] = useState(false);
  useEffect(() => { if (folder) return; const id = setTimeout(() => setWaited(true), 6000); return () => clearTimeout(id); }, [folder]);
  if (folder?.stage === 'setup') return <ClipSetup folder={folder} onBack={onBack} say={say} />;
  if (!folder) return <section className="capp"><button type="button" className="link back" onClick={onBack}><Icon name="prev" /> Videos</button><p className="none">{waited ? 'This clipping is gone.' : 'Opening your clipping…'}</p></section>;
  const wish = [folder.wish.clips ? `${folder.wish.clips} clips` : '', folder.wish.least || folder.wish.most ? `${folder.wish.least ?? 25}–${folder.wish.most ?? 75} s each` : ''].filter(Boolean).join(', ');
  const step = AT[folder.stage], need = now(folder, clips.length);
  const live = !need.you && folder.stage !== 'done';
  const waiting = !!folder.asking && !folder.asking.sent && folder.asking.question !== answered;
  const byId = new Map(clips.map((c) => [c.name.slice(c.name.lastIndexOf('-') + 1), c]));
  const shown = tab ?? (['cutting', 'finishing', 'done'].includes(folder.stage) ? 'clips' : 'moments');
  const note = (i: number) => i < step ? 'Done' : i > step ? '' : need.you ? 'Needs you' : folder.stage === 'done' ? 'Done' : folder.stage === 'cutting' ? `${clips.length} of ${folder.picks.length}` : 'In progress';
  const remove = () => void post('/api/projects', { action: 'clipping-delete', name: folder.name }).then(onBack, (e) => say(e.message));
  return (
    <section className="capp capp--run" aria-label={folder.title}>
      <div className="setup">
      <button type="button" className="link back" onClick={onBack}><Icon name="prev" /> Videos</button>
      <header className="setup-source run-head">
        <span className="setup-source__thumb">{folder.thumb ? <img src={`/api/clip-thumb/${folder.name}`} alt="" /> : clips[0] ? <img src={`/api/poster/${clips[0].name}`} alt="" /> : <Icon name="link" />}</span>
        <div className="run-head__id">
          <h1>{editing === null
            ? <button type="button" className="capp__title" title="Rename this project" onClick={() => setEditing(folder.title)}>{folder.title}</button>
            : <input className="capp__title" autoFocus aria-label="Project name" maxLength={80} value={editing} onChange={(e) => setEditing(e.target.value)} onFocus={(e) => e.currentTarget.select()}
                onKeyDown={(e) => { if (e.key === 'Escape') setEditing(null); if (e.key === 'Enter') e.currentTarget.blur(); }}
                onBlur={() => { const title = editing.trim(); setEditing(null); if (title && title !== folder.title) void post('/api/projects', { action: 'clipping-rename', name: folder.name, title }).catch((e) => say(e.message)); }} />}</h1>
          <p><a href={folder.url} target="_blank" rel="noreferrer">{host(folder.url)}</a>{folder.duration > 0 && <> · {folder.duration >= 90 ? `${Math.round(folder.duration / 60)} min` : seconds(folder.duration)}</>}{wish && <> · {wish}</>}</p>
        </div>
        {confirm
          ? <div className="run-head__confirm"><span>Delete this and its {clips.length} {clips.length === 1 ? 'clip' : 'clips'}?</span><button className="primary danger" onClick={remove}>Delete</button><button className="pill" onClick={() => setConfirm(false)}>Keep</button></div>
          : <button type="button" className="icon-button" aria-label="Delete this folder" title="Delete folder" onClick={() => setConfirm(true)}><Icon name="trash" /></button>}
      </header>
      <ol className="run-steps" aria-label="Progress">
        {STEPS.map((st, i) => <li key={st} className={i < step ? 'done' : i === step ? 'now' : ''} aria-current={i === step ? 'step' : undefined}>
          <span>{i < step ? <Icon name="check" /> : i + 1}</span>
          <div><b>{st}</b>{note(i) && <small className={i === step && need.you ? 'you' : ''}>{note(i)}</small>}</div>
        </li>)}
      </ol>

      <div className="capp__main">
        <div className={`clip-now${need.you ? ' you' : ''}`} role="status">
          <span className="clip-now__tag">{need.you ? 'Needs you' : live ? 'Happening now' : 'Finished'}{live && <i aria-hidden />}</span>
          <h2>{need.title}</h2>
          <p>{need.body}</p>
          {folder.stage === 'cutting' && folder.picks.length > 0 && <div className="clip-bar" aria-hidden><i style={{ width: `${Math.round(100 * clips.length / folder.picks.length)}%` }} /></div>}
          {folder.stage === 'connect' && <AgentLink installed note="It reads the video, picks the moments and cuts the clips." />}
        {waiting && folder.stage !== 'review' && <Question folder={folder} say={say} sent={setAnswered} />}
          {folder.asking && !waiting && ['connect', 'reading', 'choosing', 'review'].includes(folder.stage) && <p className="clip-sent"><Icon name="check" /> Answer sent. Waiting for your agent.</p>}
        </div>

        {folder.stage !== 'connect' && <div className="capp__tabs" role="tablist">
          <button role="tab" aria-selected={shown === 'moments'} onClick={() => setTab('moments')}>Moments <small>{folder.picks.length}</small></button>
          <button role="tab" aria-selected={shown === 'clips'} onClick={() => setTab('clips')}>Clips <small>{clips.length}{folder.picks.length ? `/${folder.picks.length}` : ''}</small></button>
          {clips.length > 0 && <button role="tab" aria-selected={shown === 'style'} onClick={() => setTab('style')}>Style</button>}
        </div>}

        {folder.stage !== 'connect' && shown === 'moments' && <div role="tabpanel">
          {!folder.picks.length && <p className="none">Your agent's picks appear here for your approval, before anything is cut.</p>}
          <ol className="clip-picks">
            {folder.picks.map((p) => <li key={p.id} className={byId.has(p.id) ? 'made' : ''}>
              <b>{p.id}</b>
              <div><q>{p.hook || 'No opening words'}</q><small>{clock(p.start)}–{clock(p.end)} · {seconds(p.end - p.start)}{p.why ? ` · ${p.why}` : ''}</small></div>
              {byId.has(p.id) && <span className="clip-picks__ok"><Icon name="check" /> Cut</span>}
            </li>)}
          </ol>
          {folder.stage === 'review' && waiting && <Question folder={folder} say={say} sent={setAnswered} />}
        </div>}

        {folder.stage !== 'connect' && shown === 'style' && <StyleTab folder={folder} say={say} />}
        {folder.stage !== 'connect' && shown === 'clips' && <div role="tabpanel">
          {!clips.length && !folder.picks.length && <p className="none">Clips appear here as they are made. Each one is its own video you can open, change and export.</p>}
          <div className="grid">
            {clips.map((p) => (
              <article className="video" key={p.name} data-project={p.name}>
                <a className="thumb" href={`/p/${p.name}/`} tabIndex={-1} aria-hidden="true">
                  <img src={`/api/poster/${p.name}?v=${Math.round(p.modified)}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                  <span className="badge">{seconds(p.duration)}</span>
                  {p.exporting && <span className="badge export-state">Exporting {p.exporting.pct}%</span>}
                </a>
                <div className="about"><div><a href={`/p/${p.name}/`}>{p.title}</a><small>{p.agents.some((a) => a.working) ? 'Being polished' : 'Cut and captioned · open to edit'}</small></div></div>
              </article>
            ))}
            {folder.picks.filter((p) => !byId.has(p.id)).map((p) => {
              const failure = folder.failed?.find((f) => f.id === p.id);
              return <article className={`video pending${failure ? ' failed' : ''}`} key={p.id}><div className="thumb"><span className="blank">{failure ? 'Could not be cut' : folder.stage === 'cutting' ? 'Cutting…' : 'Waiting for your yes'}</span></div><div className="about"><div><b>Clip {p.id}</b><small title={failure?.error}>{failure ? failure.error : `${clock(p.start)}–${clock(p.end)}`}</small></div></div></article>;
            })}
          </div>
        </div>}
      </div>
      </div>
    </section>
  );
}
