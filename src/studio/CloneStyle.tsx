import { useCallback, useEffect, useRef, useState } from 'react';
import type { Style } from '../server/styles.ts';
import { post } from './api.ts';
import { Icon } from './icons.tsx';
import { isVideo } from './Remake.tsx';
import { StyleStage, StyleThumb } from './StyleShow.tsx';
import { AgentLink, online, StudyView, usePoll, type Agent } from './StudyView.tsx';

interface Cloned { styles: Style[]; presets: Style[]; instagram: boolean; downloader: boolean; folder: string }

export function useStyles() {
  const [data, setData] = useState<Cloned>({ styles: [], presets: [], instagram: false, downloader: true, folder: '' });
  const load = useCallback(() => fetch('/api/styles').then((r) => r.json()).then(setData, () => {}), []);
  useEffect(() => { void load(); }, [load]);
  const busy = data.styles.some((s) => s.status === 'fetching' || s.status === 'measuring');
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => void load(), 1500);
    return () => clearInterval(id);
  }, [busy, load]);
  return { ...data, load };
}

/** One line in the list of styles. */
function Entry({ style: s, on, onPick }: { style: Style; on: boolean; onPick(): void }) {
  const busy = s.status === 'fetching' || s.status === 'measuring';
  const says = busy ? `${s.progress}…` : s.status === 'failed' ? s.error : s.recipe || s.builtin ? s.habits && `${s.habits.cuts.shot} s a shot` : 'Waiting for your agent';
  return (
    <button type="button" className="entry" data-style={s.id} aria-pressed={on} onClick={onPick}>
      <span className="still"><StyleThumb style={s} /></span>
      <span><b>{s.name}</b><small role={busy ? 'status' : undefined} className={s.status === 'failed' ? 'bad' : ''}>{says}</small></span>
    </button>
  );
}

type From = 'instagram' | 'channel' | 'files';
const FROM: [From, string][] = [['instagram', 'Instagram'], ['channel', 'YouTube or TikTok'], ['files', 'Video files']];
/** A name from the link, so there is one less thing to type. */
const handle = (link: string) => /(?:instagram\.com\/(?!reel|p\/)|tiktok\.com\/@|youtube\.com\/@)([\w.-]+)/.exec(link)?.[1]?.slice(0, 40) ?? '';

/** Every saved style, and the way to learn a new one. */
export function Styles({ cloned, chosen, fail, onUse }: { cloned: ReturnType<typeof useStyles>; chosen: string; fail(message: string): void; onUse(id: string): void }) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const [from, setFrom] = useState<From>('instagram');
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState('');
  const [fetching, setFetching] = useState(false);
  // Which style is being looked at; a new clone opens straight onto its own progress.
  const [viewing, setViewing] = useState(chosen);
  // The agent does the studying, so nothing is cloned without one.
  const agent = usePoll<Agent>('/api/agent', 2000);
  const connected = !!agent && online(agent);
  const input = useRef<HTMLInputElement>(null);
  const { load } = cloned;
  // An agent may have filled in a style while this page was in the background.
  useEffect(() => { void load(); window.addEventListener('focus', load); return () => window.removeEventListener('focus', load); }, [load]);
  const add = (list: FileList | null) => {
    const videos = [...(list ?? [])].filter(isVideo).slice(0, 10);
    if (!videos.length) return fail('Choose video files.');
    setFiles(videos); setFrom('files'); setOpen(true);
  };
  const called = name.trim() || (from === 'files' ? '' : handle(link));
  const ready = connected && !!called && (from === 'files' ? files.length > 0 : !!link.trim());

  async function go() {
    let id = '';
    try {
      setSending('Starting');
      ({ style: { id } } = await post<{ style: Style }>('/api/styles', { action: 'create', name: called, link: from === 'files' ? '' : link }));
      if (from === 'files') for (const [i, file] of files.entries()) {
        setSending(`Copying video ${i + 1} of ${files.length}`);
        const response = await fetch(`/api/styles/upload?id=${id}&n=${i + 1}&name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
        if (!response.ok) throw new Error((await response.json()).error);
      }
      await post('/api/styles', { action: 'build', id });
      setName(''); setLink(''); setFiles([]); pick(id);
    } catch (error) {
      if (id) await post('/api/styles', { action: 'remove', id }).catch(() => {});
      fail((error as Error).message);
    } finally { setSending(''); await load(); }
  }

  const everything = [...cloned.styles, ...cloned.presets];
  const current = everything.find((s) => s.id === viewing) ?? everything[0];
  const pick = (id: string) => { setViewing(id); setOpen(false); setSure(false); };
  const entry = (s: Style) => <Entry key={s.id} style={s} on={!open && current?.id === s.id} onPick={() => pick(s.id)} />;
  const remove = (id: string) => (sure ? void post('/api/styles', { action: 'remove', id }).then(() => { pick(''); return load(); }, (e) => fail(e.message)) : setSure(true));
  return (
    <section className="styles-page" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}>
      <header className="title">
        <h1>Styles</h1>
        <button type="button" className="white-pill" id="open-clone" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : <><Icon name="plus" />Clone a style</>}</button>
      </header>
      <div className="split">
        <aside className="style-shelf" aria-label="Your styles">
          <h3>Yours</h3>
          {cloned.styles.length ? cloned.styles.map(entry) : <p>None yet. Clone a creator you like, or your own best videos.</p>}
          {cloned.presets.length > 0 && <><h3>Built in</h3>{cloned.presets.map(entry)}</>}
        </aside>
        <div className="showing">
      {open && <form className="clone" onSubmit={(e) => { e.preventDefault(); if (ready && !sending) void go(); }}>
        <h2>Clone a creator, or yourself</h2>
        {agent && <AgentLink agent={agent} note="Connect one first: it is the one that watches the videos and learns the style." />}
        <fieldset disabled={!connected}>
        <div className="from-tabs" role="tablist" aria-label="Where from">
          {FROM.map(([id, text]) => <button type="button" role="tab" key={id} aria-selected={from === id} className={from === id ? 'on' : ''} onClick={() => setFrom(id)}>{text}</button>)}
        </div>
        {from === 'files' ? <>
          <button type="button" className="drop" onClick={() => input.current!.click()}>
            <b>{files.length ? `${files.length} video${files.length > 1 ? 's' : ''} chosen` : 'Drop up to 10 finished videos'}</b>
            <small>{files.length ? files.map((f) => f.name).join(', ').slice(0, 140) : 'Their saved videos, or your own best edits. 3 or more reads better.'}</small>
          </button>
          <input ref={input} type="file" accept="video/*" multiple hidden onChange={(e) => add(e.target.files)} />
        </> : <label>{from === 'instagram' ? 'Profile link, or up to 10 reel links' : 'Channel link, or video links'}
          <textarea id="style-link" rows={from === 'instagram' ? 2 : 1} placeholder={from === 'instagram' ? 'https://www.instagram.com/creator' : 'https://www.youtube.com/@creator'} value={link} onChange={(e) => setLink(e.target.value)} />
        </label>}
        <label>Name<input type="text" id="style-name" maxLength={40} placeholder={(from !== 'files' && handle(link)) || 'e.g. Fast explainer'} value={name} onChange={(e) => setName(e.target.value)} /></label>
        {from !== 'files' && !cloned.downloader && <p className="note">Links need a downloader: yt-dlp, one file of about 35 MB from its GitHub releases. Video files work without it. <button type="button" className="ghost" disabled={fetching} onClick={() => { setFetching(true); post('/api/styles', { action: 'get-downloader' }).then(() => load(), (e) => fail(e.message)).finally(() => setFetching(false)); }}>{fetching ? 'Downloading…' : 'Get downloader'}</button></p>}
        {from === 'instagram' && <p className="note">A profile link opens a separate Chrome window where you sign in once; the sign-in stays on this computer. Instagram’s terms limit automated access, so consider a spare account.
          {cloned.instagram && <> <button type="button" className="ghost" onClick={() => void post('/api/styles', { action: 'forget-instagram' }).then(() => load(), (e) => fail(e.message))}>Forget my sign-in</button></>}</p>}
        </fieldset>
        <div className="send-row">
          <button type="submit" className="primary" id="start-style" disabled={!ready || !!sending}>{sending ? `${sending}…` : 'Clone this style'}</button>
          <span>Copies how they edit, never their footage, music or face.</span>
        </div>
      </form>}

      {!open && current && (current.builtin || current.recipe ? <StyleStage key={current.id} style={current} actions={<>
        <button type="button" className="white-pill" onClick={() => onUse(current.id)}>Make a video with {current.name}</button>
        {!current.builtin && <button type="button" className="quiet-pill" onClick={() => remove(current.id)}>{sure ? 'Delete it and its videos' : 'Remove'}</button>}
      </>} /> : <>
        <StudyView key={current.id} id={current.id} fail={fail} onUse={onUse} />
        <button type="button" className="quiet-pill" onClick={() => remove(current.id)}>{sure ? 'Delete it and its videos' : 'Remove this style'}</button>
      </>)}
        </div>
      </div>
    </section>
  );
}
