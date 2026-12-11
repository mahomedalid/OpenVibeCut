import { useEffect, useRef, useState } from 'react';
import type { Template } from '../server/captionConfig.ts';
import type { Overview } from '../server/subtitles.ts';
import { ALL } from '../captions/catalogue.ts';
import { CaptionStyles } from './CaptionStyles.tsx';
import { post, upload, url, type Model } from './api.ts';
import { Icon } from './icons.tsx';
import { time as at } from './plain.ts';
import { Lines } from './Skeleton.tsx';

/** Captions for this video: the words as a list you can fix, and how they look. */
export function CaptionsTab({ model, time, onSeek, onAsk, onSelect }: { model: Model; time: number; onSeek(t: number): void; onAsk(message: string): void; onSelect(id: string): void }) {
  const [info, setInfo] = useState<Overview | null>(null);
  const [view, setView] = useState<'words' | 'style' | 'more'>('words');
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [mine, setMine] = useState<Template[]>([]);
  const loadLooks = () => fetch(url('/api/caption-templates')).then((r) => r.json()).then((d) => setMine(d.mine), () => {});
  const [template, setTemplate] = useState('');
  const [script, setScript] = useState('');
  const [sure, setSure] = useState<'' | 'replace' | 'clear'>('');
  const list = useRef<HTMLUListElement>(null);
  const panel = model.panels.find((p) => p.name === 'captions');
  const clips = [...(panel?.clips ?? [])].sort((a, b) => a.start - b.start);
  // To the person, any words on screen are captions, wherever the edit put them: headlines and labels drawn as graphics are listed with the rest.
  const lines = model.panels.filter((p) => p.name !== 'effects').flatMap((p) => p.clips.flatMap((c) => {
    const found = p.elements.filter((e) => e.clip === c.id && e.text?.trim() && !e.scripted);
    return (p === panel ? found.slice(0, 1) : found).map((element) => ({ panel: p, clip: c, element, spoken: p === panel, start: c.start + (element.anim?.delay ?? 0) }));
  })).sort((a, b) => a.start - b.start);
  const key = model.panels.map((p) => `${p.file}${p.clips.length}`).join() + model.history.length;
  const now = clips.find((c) => time >= c.start && time < c.start + c.duration)?.id;
  const current = [...lines].reverse().find((l) => time >= l.start && time < l.clip.start + l.clip.duration)?.element.id;
  useEffect(() => { void loadLooks(); }, []);
  useEffect(() => { void fetch(url('/api/captions')).then((r) => r.json()).then(setInfo, () => {}); }, [key]);
  // The line being said stays in view, unless it is being typed into.
  useEffect(() => { if (!list.current?.contains(document.activeElement)) list.current?.querySelector('.cur')?.scrollIntoView({ block: 'nearest' }); }, [current, view]);

  const sources = info?.sources ?? [], use = chosen ?? sources.map((s) => s.id);
  const run = async (action: 'generate' | 'clear', replace = false) => {
    setBusy(action); setMessage(''); setSure('');
    try {
      const made = await post<{ notes?: string[] }>('/api/captions', { action, replace, source: use, ...(template && { template }), ...(script.trim() && { script }) });
      if (action === 'generate') setView('style');
      setMessage(made.notes?.join(' ') ?? '');
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(''); }
  };
  const send = (body: object) => void post('/api/op', body).catch((e) => setMessage(e.message));
  // Words that arrived in an Indian or Arabic script, which people who talk in a mix usually want in English letters.
  const foreign = lines.filter((l) => l.spoken && /[\u0600-\u06ff\u0900-\u0d7f]/.test(l.element.text!)).length;
  const romanise = () => onAsk(`${foreign} captions are written in their own script. Rewrite them in English letters, the way people type this mix in chat (Hinglish, Tanglish and so on): keep English words in their normal English spelling, do not translate, and keep the same number of words in each caption so the timing still fits. Read the words from compositions/captions.html and save them with: openvibecut captions <this project> --set cap-001 --text "new words" (several ids take texts separated by "|").`);
  // The style most lines use; a line in another one is marked with its name.
  const counts = Object.values(info?.looks ?? {}).reduce<Record<string, number>>((n, [look]) => ({ ...n, [look]: (n[look] ?? 0) + 1 }), {});
  const usual = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const said = clips.find((c) => c.id === now) ?? clips[0];
  const words = panel?.elements.find((e) => e.clip === said?.id && e.text !== undefined)?.text ?? '';

  return (
    <>
      <header className="ph"><h2>Captions</h2>
        {panel && <div className="segmented">{([['words', 'Words'], ['style', 'Style'], ['more', 'More']] as const).map(([v, name]) => <button type="button" key={v} data-view={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{name}</button>)}</div>}
      </header>
      {message && <p className="result" role="status">{message}</p>}
      {!info ? <div className="scroll"><Lines count={5} label="Looking at your clips" /></div> : !panel && !lines.length ? <div className="scroll">
        <div className="blank">
          <Icon name="captions" />
          <b>{info.spoken ? 'Captions are part of the cut' : 'No captions yet'}</b>
          <button type="button" className="primary" id="make-captions" disabled={!!busy || !sources.length} onClick={() => void run('generate')}>{busy ? 'Listening…' : 'Make captions'}</button>
          {!sources.length && <small>Put a clip with speech on the timeline first.</small>}
        </div>
      </div> : view === 'words' || !panel ? <ul className="scroll lines" ref={list}>
        {foreign > 0 && <li className="make"><button type="button" className="pill" id="romanise" onClick={romanise}>Write in English letters</button></li>}
        {lines.map((l) => {
          const { clip: c, element, spoken, start } = l;
          const go = () => { if (spoken) return onSeek(start + 0.05); onSelect(element.id); onSeek(Math.min(start + 0.6, c.start + c.duration - 0.05)); };
          return (
            <li key={element.id} className={current === element.id ? 'cur' : ''}>
              <button type="button" className="when" aria-label={`Go to ${at(start)}`} onClick={go}>{at(start)}</button>
              <input key={element.text} aria-label={`Words at ${at(start)}`} defaultValue={element.text} onFocus={go}
                onBlur={(e) => { const text = e.target.value; if (text.trim() && text !== element.text) send({ type: 'text', file: l.panel.file, id: element.id, text }); }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
              <button type="button" className="icon-button" aria-label={`Delete the words at ${at(start)}`} onClick={() => send(spoken ? { type: 'remove-clip', file: l.panel.file, id: c.id } : { type: 'remove', file: l.panel.file, id: element.id })}><Icon name="trash" /></button>
              {spoken && info.looks[c.id] && info.looks[c.id][0] !== usual && <button type="button" className="own-look" title="This line has its own style" onClick={() => { onSeek(start + 0.05); setView('style'); }}>{ALL.find((s) => s.id === info.looks[c.id][0])?.name}</button>}
            </li>
          );
        })}
        {panel ? <li><button type="button" className="add-line" onClick={() => send({ type: 'caption-add', file: panel.file, at: time, text: 'New caption' })}><Icon name="plus" />Add at {at(time)}</button></li>
          : sources.length > 0 && <li className="make"><button type="button" className="pill" id="make-captions" disabled={!!busy} onClick={() => void run('generate')}>{busy ? 'Listening…' : 'Caption all the speech'}</button></li>}
      </ul> : view === 'style' ? <div className="scroll"><CaptionStyles looks={info.looks} own={info.own ?? {}} line={now} words={words} time={time} onFail={setMessage} onApplied={() => { if (said) onSeek(said.start + Math.min(1, said.duration * 0.8)); }} /></div> : <div className="scroll more">
        {/* Shots cut from one take are one source; the choice only matters between files. */}
        {new Set(sources.map((s) => s.label)).size > 1 && <fieldset><legend>From</legend>
          {sources.map((s) => <label key={s.id} className="check"><input type="checkbox" checked={use.includes(s.id)} onChange={(e) => setChosen(e.target.checked ? [...use, s.id] : use.filter((x) => x !== s.id))} />{s.label} · {at(s.start)}</label>)}
        </fieldset>}
        <fieldset><legend>Script (optional)</legend>
          <textarea id="caption-script" aria-label="Script" rows={3} value={script} placeholder="Paste what you meant to say" onChange={(e) => setScript(e.target.value)} />
        </fieldset>
        {sure === 'replace'
          ? <div className="row-of">Replace all {clips.length}? <button type="button" className="pill danger" onClick={() => void run('generate', true)}>Replace</button><button type="button" className="pill" onClick={() => setSure('')}>Keep</button></div>
          : sure === 'clear'
            ? <div className="row-of">Remove all {clips.length}? <button type="button" className="pill danger" onClick={() => void run('clear')}>Remove</button><button type="button" className="pill" onClick={() => setSure('')}>Keep</button></div>
            : <div className="row-of">
              <button type="button" className="primary" id="make-captions" disabled={!!busy || !use.length} onClick={() => setSure('replace')}>{busy ? 'Listening…' : 'Make again'}</button>
              <button type="button" className="pill" onClick={() => setSure('clear')}>Remove all</button>
              {model.home && <a href="/#settings/speech" target="_blank" rel="noreferrer">Speech settings</a>}
            </div>}
        <Looks mine={mine} chosen={template} choose={setTemplate} changed={() => void loadLooks()} onAsk={onAsk} />
      </div>}
    </>
  );
}

/** Looks made from a reference: the person drops a video or picture whose captions they like, and their agent measures it and saves a look. */
function Looks({ mine, chosen, choose, changed, onAsk }: { mine: Template[]; chosen: string; choose(id: string): void; changed(): void; onAsk(message: string): void }) {
  const [sending, setSending] = useState(false);
  const [sure, setSure] = useState('');
  const [message, setMessage] = useState('');
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const fromReference = async (file?: File) => {
    if (!file) return;
    setSending(true); setMessage('');
    try {
      const { src } = await upload(file, 'references');
      const title = file.name.replace(/\.[^.]+$/, '').slice(0, 40);
      onAsk(`Make a caption look from the reference ${src}. Open it (for a video, pull frames with ffmpeg where captions show) and measure the captions: type size against the frame, position, letter case, words per caption, how long each stays. Pick the closest style and animation from captions-styles . and put them in the look. Then save it with: captions-templates . --save --name "${title}" --note "<one line about the look>" --look '<json>' (see AGENTS.md for the fields) and try it with: captions . --replace --template <the id it prints>. Do not copy words from the reference, only the look.`);
      setMessage('Sent to your agent.');
    } catch (error) { setMessage((error as Error).message); } finally { setSending(false); }
  };
  const remove = async (id: string) => {
    try { await post('/api/caption-templates', { action: 'delete', id }); if (chosen === id) choose(''); changed(); } catch (error) { setMessage((error as Error).message); }
    setSure('');
  };

  return (
    <fieldset><legend>Copy a look you like</legend>
      <button type="button" className={`drop-look${over ? ' over' : ''}`} id="look-reference" disabled={sending} onClick={() => input.current!.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); void fromReference(e.dataTransfer.files[0]); }}>
        <Icon name="video" />{sending ? 'Sending…' : 'Drop a video or screenshot'}
      </button>
      <input ref={input} type="file" accept="video/*,image/*" hidden onChange={(e) => { void fromReference(e.target.files?.[0]); e.target.value = ''; }} />
      {message && <p className="result" role="status">{message}</p>}
      {mine.map((t) => (
        <div key={t.id} className="saved-look">
          <span title={t.note}>{t.name}</span>
          {sure === t.id
            ? <><button type="button" className="pill danger" onClick={() => void remove(t.id)}>Delete</button><button type="button" className="pill" onClick={() => setSure('')}>Keep</button></>
            : <><button type="button" className={`pill${chosen === t.id ? ' on' : ''}`} onClick={() => choose(chosen === t.id ? '' : t.id)}>{chosen === t.id ? 'In use' : 'Use'}</button><button type="button" className="icon-button" aria-label={`Delete ${t.name}`} onClick={() => setSure(t.id)}><Icon name="trash" /></button></>}
        </div>
      ))}
    </fieldset>
  );
}
