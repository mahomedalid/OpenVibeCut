import { ThemeMenu } from './theme.tsx';
import { Select } from './Select.tsx';
import { Premium } from './Sponsors.tsx';
import { Coffee } from './Coffee.tsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AgentCursor } from './AgentCursor.tsx';
import { find, post, upload, url, type Clip, type Entry, type Model, type Op, type Panel, agentName } from './api.ts';
import { Icon, Mark } from './icons.tsx';
import { AgentLink, online as agentOnline, usePoll, type Agent } from './StudyView.tsx';
import { Inspector } from './Inspector.tsx';
import { Sidebar } from './Sidebar.tsx';
import { Director } from './Director.tsx';
import type { Effect } from '../effects/catalogue.ts';
import { EffectPanel } from './EffectPanel.tsx';
import { SideResize } from './SideResize.tsx';
import { time as timecode } from './plain.ts';
import { playhead } from './playhead.ts';
import type { Tab } from './Director.tsx';
import { loadStill, type Profile, type Still } from './effectsLab.ts';
import { EditorSkeleton } from './Skeleton.tsx';
import { Stage, type StageHandle } from './Stage.tsx';
import { useFraming } from './useFraming.ts';
import { Timeline } from './Timeline.tsx';
import { clean as cleanContext, type Context } from '../server/context.ts';
import { ContextChecklist, contextSteps } from './ContextChecklist.tsx';

export function App() {
  const [model, setModel] = useState<Model | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const next: Model = await (await fetch(url('/api/model'))).json();
    setModel(next);
    return next;
  }, []);
  useEffect(() => { load().catch((e) => setError(e.message)); }, [load]);
  if (!model) return <EditorSkeleton error={error} />;
  return <Editor model={model} load={load} />;
}

/** The project's name in the top bar. Double-click it to rename; Enter saves, Escape leaves it as it was. */
function ProjectName({ name, title, editable, onRenamed }: { name: string; title: string; editable: boolean; onRenamed(): void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(title);
  const [error, setError] = useState('');
  const save = async () => {
    const to = text.trim();
    if (!to || to === title) { setEditing(false); setError(''); return; }
    try {
      const response = await fetch('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'rename', name, to }) });
      const sent = await response.json();
      if (!response.ok) throw new Error(sent.error ?? response.statusText);
      setEditing(false);
      onRenamed();
    } catch (e) { setError((e as Error).message); }
  };
  if (!editing) return <h1 className={editable ? 'renamable' : ''} title={editable ? 'Double-click to rename' : undefined} onDoubleClick={() => { if (editable) { setText(title); setError(''); setEditing(true); } }}>{title}</h1>;
  return (
    <form className="rename" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <input autoFocus aria-label="Project name" aria-invalid={!!error} value={text} maxLength={60} onFocus={(e) => e.target.select()} onChange={(e) => { setText(e.target.value); setError(''); }}
        onBlur={() => void save()} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setEditing(false); setError(''); } }} />
      {error && <small role="alert">{error}</small>}
    </form>
  );
}

function Editor({ model, load }: { model: Model; load(): Promise<Model> }) {
  const stage = useRef<StageHandle>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ ids: string[]; until: number } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [follow, setFollow] = useState(true);
  const [guides, setGuides] = useState(false);
  // A project with a reference opens beside it; whatever you pick is remembered for that project.
  const [chosen, setChosen] = useState(() => localStorage.getItem(`compare:${location.pathname}`) as 'off' | 'side' | 'over' | 'diff' | null);
  const setCompare = (v: 'off' | 'side' | 'over' | 'diff') => { localStorage.setItem(`compare:${location.pathname}`, v); setChosen(v); };
  const [opacity, setOpacity] = useState(0.5);
  const [status, setStatus] = useState('ready');
  const [exporting, setExporting] = useState(false);
  const [step, setStep] = useState('');
  // How far the export is, and how the last one ended: shown in the export panel, which stays open.
  const [percent, setPercent] = useState(0);
  const [queued, setQueued] = useState(false);
  const [edit, setEdit] = useState<{ ids: string[]; at: number } | null>(null);
  const [ended, setEnded] = useState<{ ok: boolean; text: string } | null>(null);
  const [options, setOptions] = useState({ format: 'mp4', resolution: 'source', fps: 60, quality: 'high' });
  const [, redraw] = useState(0);
  const [menu, setMenu] = useState<'view' | 'export' | 'agent' | 'setup' | null>(null);
  const [workspaceContext, setWorkspaceContext] = useState<Context | null>(null);
  useEffect(() => { if (model.home) void fetch('/api/context').then((r) => r.json()).then((data) => setWorkspaceContext(cleanContext(data.context)), () => {}); }, [model.home]);
  const linked = usePoll<Agent>('/api/agent', 2000);
  const [slash, setSlash] = useState(0);
  const [tab, setTab] = useState<Tab>('chat');
  // Full screen shows the video alone, to watch it as a viewer would.
  const centre = useRef<HTMLElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const changed = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  const fullScreen = () => void (document.fullscreenElement ? document.exitFullscreen() : centre.current?.requestFullscreen());
  // Selecting something opens its settings; letting go returns to the conversation.
  useEffect(() => { setTab(selected ? 'edit' : 'chat'); }, [selected]);
  const [choosing, setChoosing] = useState<Effect | null>(null);
  const [marking, setMarking] = useState(false);
  useEffect(() => { setMarking(false); }, [selected, choosing]);
  const [pin, setPin] = useState<number[] | null>(null);
  const [tint, setTint] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => { if (!choosing) return; stage.current?.pause(); setPlaying(false); }, [!choosing]);
  useEffect(() => { void fetch(url('/api/effects')).then((r) => r.json()).then((d) => setProfile(d.profile ?? null), () => {}); }, [!choosing]);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!profile?.photo) return setPhoto(null);
    const image = new Image();
    image.onload = () => setPhoto(image);
    image.src = url(`/comp/${profile.photo}`);
  }, [profile?.photo]);
  // The menu pictures every effect on the frame under the playhead: the frame at once, you cut out of it a moment later.
  const [still, setStill] = useState<Still | null>(null);
  const [cutting, setCutting] = useState(false);
  useEffect(() => {
    if (!choosing) return;
    let live = true;
    const at = latest.current.time;
    setCutting(true);
    void loadStill(at, false).then((quick) => { if (live) setStill((had) => had ?? quick); return loadStill(at, true); })
      .then((full) => { if (live) setStill(full); }).catch(() => {}).finally(() => { if (live) setCutting(false); });
    return () => { live = false; };
  }, [!choosing]);
  useEffect(() => { if (!choosing) setStill(null); }, [!choosing]);
  useEffect(() => {
    if (!menu) return;
    const away = (e: Event) => { if (!(e.target as HTMLElement).closest('.menu')) setMenu(null); };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [menu]);
  const latest = useRef({ model, time, playing, selected, follow, loop });
  latest.current = { model, time, playing, selected, follow, loop };

  const seek = useCallback((t: number) => {
    const next = Math.max(0, Math.min(latest.current.model.duration, t));
    stage.current?.pause();
    setPlaying(false);
    setTime(next);
    playhead.set(next);
    latest.current.time = next;
    stage.current?.seek(next);
  }, []);

  const toggle = useCallback(() => {
    const { playing, time, model } = latest.current;
    if (playing) return seek(time);
    const from = time >= model.duration - 0.02 ? 0 : time;
    setTime(from);
    playhead.set(from);
    setPlaying(true);
    stage.current?.play(from);
  }, [seek]);

  useEffect(() => {
    if (!playing) return;
    // React hears the time four times a second; the playhead itself moves every frame.
    let last = performance.now(), id = 0, told = 0;
    const tick = (now: number) => {
      const reported = stage.current?.time();
      let t = reported ?? latest.current.time + (now - last) / 1000;
      last = now;
      const end = latest.current.model.duration;
      if (t >= end - 0.02) {
        if (!latest.current.loop) return seek(end);
        t = 0;
        stage.current?.play(0);
      }
      latest.current.time = t;
      playhead.set(t);
      if (now - told > 250) { told = now; setTime(t); }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, seek]);

  const run = useCallback(async (work: () => Promise<unknown>, done = 'saved') => {
    try { await work(); setStatus(done); } catch (e) { setStatus((e as Error).message); await stage.current?.reload(); }
  }, []);
  const op = useCallback((o: Op) => run(() => post('/api/op', o)), [run]);
  // The selected footage's framing, edited on the canvas and in the inspector alike.
  const frame = useFraming(model, selected, stage, (panel, id, framing, all) => void op({ type: 'framing', file: panel.file, id, framing, all }));
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const findFace = useCallback(async (id: string) => (await post<{ point: { x: number; y: number } | null }>('/api/face', { id, file: find(latest.current.model, id)?.panel.file })).point, []);

  const show = useCallback((id: string) => {
    const found = find(latest.current.model, id);
    setSelected(id);
    if (!found) return;
    const c = found.clip, t = latest.current.time;
    if (t < c.start || t >= c.start + c.duration) seek(c.start + c.duration * 0.6);
  }, [seek]);

  const style = useCallback((id: string, value: Record<string, string>) => {
    const found = find(latest.current.model, id);
    if (!found) return;
    stage.current?.preview(id, value);
    void op({ type: 'style', file: found.panel.file, id, style: value }).then(() => found.clip.footage && load());
  }, [op]);
  const timing = (panel: Panel, c: Clip) => op({ type: 'timing', file: panel.file, id: c.id, start: c.start, duration: c.duration, offset: c.offset, rate: c.rate });

  function pick(accept: string, then: (file: File) => void) {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept });
    input.onchange = () => input.files?.[0] && then(input.files[0]);
    input.click();
  }

  const footage = (panel: Panel, ...slots: string[]) => pick('video/*,image/*', (f) => run(async () => {
    setStatus('adding footage');
    const a = await upload(f);
    for (const id of slots) await post('/api/op', { type: 'footage', file: panel.file, id, src: a.src });
    await load();
  }, 'footage added'));

  /** New elements go into the clip that is selected, or else the one on screen in the focused panel. */
  async function add(type: 'text' | 'box' | 'image', src = '') {
    const found = find(model, selected);
    const panel = found?.panel ?? model.panels.find((p) => p.name === focus) ?? model.panels[0];
    const live = (c: Clip) => time >= c.start && time < c.start + c.duration;
    const target = found && live(found.clip) ? found.clip : panel.clips.find(live);
    if (!target) return setStatus('no clip on screen here');
    const element = type === 'text' ? { type, text: 'New text' } : type === 'box' ? { type } : { type, src };
    await run(async () => {
      const { id } = await post<{ id: string }>('/api/op', { type: 'add', file: panel.file, clip: target.id, element });
      await load();
      setSelected(id);
    }, `added to ${panel.name}`);
  }

  // Server events: edits from any source, agent notes, export progress.
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    const events = new EventSource(url('/api/events'));
    const enqueue = (work: () => Promise<void>) => { queue.current = queue.current.then(work).catch((e) => setStatus(e.message)); };
    events.onmessage = (message) => {
      const e = JSON.parse(message.data);
      if (e.type === 'note' || e.type === 'inbox') enqueue(async () => { await load(); if (e.note?.element) setFlash({ ids: [e.note.element], until: Date.now() + 3000 }); });
      else if (e.type === 'change' || e.type === 'history') enqueue(async () => {
        const next = await load();
        if (e.reload) await stage.current?.reload();
        const entry: Entry | undefined = e.entry;
        if (entry?.author !== 'agent') return;
        setStatus(`agent edited ${entry.file.split('/').pop()}`);
        const ids = entry.ids.filter((id) => find(next, id));
        if (ids[0] && latest.current.follow) {
          const c = find(next, ids[0])!.clip, t = latest.current.time;
          if (t < c.start || t >= c.start + c.duration) seek(c.start + c.duration * 0.6);
        }
        setFlash({ ids, until: Date.now() + 3500 });
        setEdit({ ids, at: Date.now() });
        setTimeout(() => redraw((n) => n + 1), 3600);
      });
      else if (e.error) { setStatus(`export failed: ${e.error}`); setEnded({ ok: false, text: `Export failed: ${e.error}` }); setExporting(false); }
      else if (e.output) {
        setStatus(`exported ${e.output}`); setExporting(false);
        setEnded({ ok: true, text: `Done. ${e.output.split('/').pop()} is in your downloads.` });
        Object.assign(document.createElement('a'), { href: url(`/comp/${e.output}`), download: e.output.split('/').pop() }).click();
      } else { setStatus(e.waiting ? 'waiting for another export' : `exporting ${e.pct}%`); setQueued(!!e.waiting); setPercent(e.pct); setExporting(true); setStep(e.detail ?? ''); }
    };
    return () => events.close();
  }, [load, seek]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      const { time, selected, model } = latest.current;
      if (e.key === '/' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); setSelected(null); return setSlash((n) => n + 1); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return void run(() => post(e.shiftKey ? '/api/redo' : '/api/undo'), e.shiftKey ? 'redone' : 'undone'); }
      if (e.code === 'Space') { e.preventDefault(); return toggle(); }
      if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) return fullScreen();
      if (e.key === 'Escape') {
        setMenu(null);
        // One level at a time: item, then its scene, then the whole video.
        const at = find(model, selected);
        return setSelected(at?.element ? at.clip.id : null);
      }
      if (e.key === 'Home') return seek(0);
      if (e.key === 'End') return seek(model.duration);
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const found = find(model, selected);
      const a = arrows[e.key];
      if (!a) return;
      e.preventDefault();
      if (e.altKey && found?.element) {
        const [x = 0, y = 0] = (found.element.style.translate ?? '').split(' ').map(parseFloat).filter(Number.isFinite);
        const n = e.shiftKey ? 10 : 1;
        return style(selected!, { translate: `${x + a[0] * n}px ${y + a[1] * n}px` });
      }
      // Alt and an arrow nudges the selected footage's picture, as it does any other item.
      const f = frameRef.current;
      if (e.altKey && f) {
        const n = e.shiftKey ? 10 : 1, p = f.value.picture;
        return f.commit({ ...f.value, picture: { ...p, left: p.left + a[0] * n, top: p.top + a[1] * n } });
      }
      if (a[0]) seek(time + a[0] * (e.shiftKey ? 1 : 1 / 30));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [toggle, seek, run, op, style]);

  const choose = (name: keyof typeof options, title: string, values: [string | number, string][]) => (
    <div className="option">
      <span>{title}</span>
      <div className="segmented">{values.map(([v, text]) => <button key={v} data-option={`${name}:${v}`} className={options[name] === v ? 'on' : ''} onClick={() => setOptions({ ...options, [name]: v })}>{text}</button>)}</div>
    </div>
  );
  const [adding, setAdding] = useState('');
  /** Files go to the library; the agent decides what to do with them. */
  async function addFiles(files: FileList | null) {
    const list = [...(files ?? [])];
    try {
      for (const [i, f] of list.entries()) { setAdding(`Adding ${i + 1} of ${list.length}: ${f.name}`); await upload(f); }
    } catch (e) { setStatus((e as Error).message); } finally { setAdding(''); await load(); }
  }
  const ask = (message: string) => void run(async () => {
    await post('/api/ask', { message, element: selected, file: find(model, selected)?.panel.file, at: +time.toFixed(2) });
    await load();
  }, 'sent to your agent');
  const addEffect = (effect: Effect, colour?: string | null) => void run(async () => {
    const { id, missing } = await post<{ id: string; missing: string[] }>('/api/effects', { action: 'add', effect: effect.id, at: +time.toFixed(2), ...(pin && { point: pin }), ...(colour && { content: { colour } }) });
    setPin(null); setChoosing(null); setSlash(0);
    const clip = find(await load(), id)?.clip;
    setSelected(id);
    // Show it: the start of an effect is still arriving.
    if (clip) { await stage.current?.reload(); seek(clip.start + clip.duration * 0.6); }
    if (missing.length) setStatus(`fill in ${missing.join(', ').toLowerCase()}`);
  }, `${effect.name} added`);
  const picked = find(model, selected);
  // Clicking what is already selected brings its settings back, even from the chat.
  const pickClip = (id: string | null) => { setSelected(id); setTab(id ? 'edit' : 'chat'); };
  // A video drawn in code has no files, so anything beyond the blank starter scene counts as something to watch.
  const empty = !model.motionProject && !model.library.some((f) => f.kind === 'video') && model.panels.every((p) => p.clips.every((c) => c.id === 'cut-scene' && !c.footage));
  const insert = (name: 'text' | 'shape' | 'image', title: string, run: () => void) => <button type="button" className="icon-button" aria-label={`Add ${title}`} title={`Add ${title}`} onClick={run}><Icon name={name} /></button>;
  const busy = exporting || /failed|error/i.test(status);

  const online = model.presence.state === 'listening' || model.presence.state === 'working' || (!!linked && agentOnline(linked));
  const shape = model.width * 16 === model.height * 9 ? '9:16' : model.width === model.height ? '1:1' : model.width * 5 === model.height * 4 ? '4:5' : model.width * 9 === model.height * 16 ? '16:9' : `${model.width}×${model.height}`;
  const compare: 'off' | 'side' | 'over' | 'diff' = model.reference ? chosen ?? 'side' : 'off';
  // While an agent works, it is visible: a cursor with its name glides to what it is on, and the timeline lights that clip.
  const working = model.presence.state === 'working';
  const live = working ? { name: agentName(model.presence), element: model.presence.element, step: model.presence.step?.replace(/^ask:\s*([^|]*).*$/is, 'is asking you: $1').trim() } : null;
  const lit = live?.element ? { ids: [live.element], until: Number.MAX_SAFE_INTEGER } : flash;
  const liveClip = live?.element ? find(model, live.element)?.clip : undefined;
  useEffect(() => {
    // Follow the agent: bring the playhead to what it is working on, unless you are playing or scrubbing.
    if (!liveClip || playing) return;
    const t = latest.current.time;
    if (t < liveClip.start || t >= liveClip.start + liveClip.duration) seek(liveClip.start + liveClip.duration * 0.5);
  }, [liveClip?.id, live?.element]);

  return (
    <div className="app ed" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); void addFiles(e.dataTransfer.files); }}>
      <header className="top">
        <b className="wordmark"><Mark />OpenVibeCut</b>
        {model.home && <><a className="crumb" href="/" title="All videos"><Icon name="prev" />Videos</a><span className="crumb-slash" aria-hidden="true">/</span></>}
        <div className="brand">
          <ProjectName name={model.name} title={model.title} editable={!!model.home} onRenamed={() => void load()} />
        </div>
        <span className={`status${busy ? ' busy' : ''}`} role="status">{status === 'ready' ? '' : status[0].toUpperCase() + status.slice(1)}</span>
        <span className="gap" />
        <Premium place="bar" />
        <span className="gap" />
        {workspaceContext && <div className="menu">
          <button type="button" className="editor-setup" aria-expanded={menu === 'setup'} onClick={() => setMenu(menu === 'setup' ? null : 'setup')}><Icon name="check" /> Setup {contextSteps(workspaceContext).filter((step) => step.done).length}/4</button>
          {menu === 'setup' && <div className="popover editor-setup__popover"><ContextChecklist context={workspaceContext} /></div>}
        </div>}
        <div className="menu">
          <button type="button" className={`agent-pill${online ? ' on' : linked ? ' off' : ''}`} id="agent-menu" aria-expanded={menu === 'agent'} onClick={() => setMenu(menu === 'agent' ? null : 'agent')}><i />{online ? `${model.presence.agent ?? linked?.agent ?? 'Agent'} connected` : 'Connect agent'}</button>
          {menu === 'agent' && <div className="popover wide agent-popover" role="dialog" aria-label="Connect your agent">{linked ? <AgentLink agent={linked} note="It edits the video for you." /> : <p>{agentName(model.presence)}</p>}</div>}
        </div>
        <Coffee place="bar" />
        <button className="icon-button" aria-label="Undo" title="Undo (⌘Z)" onClick={() => run(() => post('/api/undo'), 'undone')} disabled={!model.canUndo}><Icon name="undo" /></button>
        <button className="icon-button" aria-label="Redo" title="Redo (⇧⌘Z)" onClick={() => run(() => post('/api/redo'), 'redone')} disabled={!model.canRedo}><Icon name="redo" /></button>
        <div className="menu">
          <button className="icon-button" id="view-menu" aria-label="View options" title="View options" onClick={() => setMenu(menu === 'view' ? null : 'view')} aria-expanded={menu === 'view'}><Icon name="view" /></button>
          {menu === 'view' && <div className="popover">
            <label className="check"><input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} /> Guides and safe area</label>
            <label className="check"><input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Follow agent edits</label>
            <label className="check"><input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} /> Loop playback</label>
            <div className="option"><span>Look closer at</span>
              <Select compact label="Look closer at" value={focus ?? ''} onChange={(value) => setFocus(value || null)} options={[{ value: '', label: 'The whole frame' }, ...model.panels.map((p) => ({ value: p.name, label: p.name }))]} />
            </div>
            <div className="option"><span>Frame</span><b>{shape} · {model.width} × {model.height}</b></div>
          </div>}
        </div>
        <ThemeMenu />
        <div className="menu">
          <button className="primary" id="export-menu" onClick={() => setMenu(menu === 'export' ? null : 'export')} aria-expanded={menu === 'export'}><Icon name="save" />{exporting ? `Exporting ${percent}%` : 'Export'}</button>
          {menu === 'export' && <div className="popover wide">
            {choose('format', 'Format', [['mp4', 'MP4'], ['webm', 'WebM'], ['mov', 'MOV'], ['gif', 'GIF']])}
            {choose('resolution', 'Resolution', model.width / model.height === 0.8 ? [['source', 'Source']] : [['source', 'Source'], ['1080p', '1080p'], ['1440p', '1440p'], ['4k', '4K']])}
            {choose('fps', 'Frame rate', [[24, '24'], [30, '30'], [60, '60']])}
            {choose('quality', 'Quality', [['draft', 'Draft'], ['standard', 'Standard'], ['high', 'High']])}
            <button className="primary block" id="export" disabled={exporting} onClick={() => { setExporting(true); setStep(''); setPercent(0); setQueued(false); setEnded(null); setStatus('exporting…'); post('/api/render', options).catch((e) => { setStatus(e.message); setEnded({ ok: false, text: e.message }); setExporting(false); }); }}>{exporting ? `Exporting ${percent}%` : `Export ${options.format.toUpperCase()}`}</button>
            {exporting && <progress className="export-progress" max={100} value={percent} aria-label="Export progress" />}
            {exporting && !queued && step && <p className="export-ended" role="status">{step}</p>}
            {exporting && queued && <p className="export-ended" role="status">Waiting for another export on this computer to finish. This one starts by itself.</p>}
            {!exporting && ended && <p className={`export-ended${ended.ok ? '' : ' failed'}`} role={ended.ok ? 'status' : 'alert'}>{ended.text}</p>}
            <Premium place="export" />
          </div>}
        </div>
      </header>
      <main>
        <Sidebar model={model} selected={selected} time={time} busy={adding} onAddFiles={(f) => void addFiles(f)} onChanged={() => void load()} onSelect={show}
          onHide={(id, hidden) => void run(async () => { await post('/api/op', { type: 'style', file: find(model, id)!.panel.file, id, style: { display: hidden ? 'none' : '' } }); await load(); await stage.current?.reload(); })}
          onRestore={(n) => run(() => post('/api/restore', { n }), 'restored')}
          onShow={(entry) => { const id = entry.ids.find((i) => find(model, i)); if (id) { show(id); setFlash({ ids: [id], until: Date.now() + 2000 }); setTimeout(() => redraw((n) => n + 1), 2100); } }}
          onSeek={seek} onCrew={(body) => run(async () => { await post('/api/crew', body); await load(); }, 'crew updated')}
          onAsk={ask} />
        <section className="centre" ref={centre}>
          {model.motionProject && model.panels.flatMap((panel) => panel.clips).every((clip) => clip.id === 'cut-scene') && (
            <div className="start-here">
              <Icon name="sparkles" />
              <b>Motion graphics production</b>
              <span>Follow the research, storyboard, and first cut in Chat.</span>
              {!online && <button type="button" className="primary" onClick={() => setMenu('agent')}>Connect agent</button>}
            </div>
          )}
          {empty && <div className="start-here">
            <b>Add your clips to begin</b>
            <span>Drop them anywhere.</span>
            <button type="button" className="primary" onClick={() => { const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: 'video/*,image/*,audio/*' }); input.onchange = () => void addFiles(input.files); input.click(); }}>Choose files</button>
          </div>}
          <div className="tools">
            <div className="pills">
              {insert('text', 'text', () => void add('text'))}
              {insert('shape', 'a shape', () => void add('box'))}
              {insert('image', 'an image', () => pick('image/*', (f) => run(async () => { const a = await upload(f); await add('image', a.src); }, 'image added')))}
              {!model.reference && <button type="button" className="icon-button" aria-label="Add a reference video" title="Add the video you are recreating, to see it beside yours" onClick={() => pick('video/*', (f) => run(async () => { await upload(f, 'references'); await load(); }, 'reference added'))}><Icon name="video" /></button>}
            </div>
            {model.reference && <>
              <div className="segmented compare" title={`Reference: ${model.reference}`}>{([['off', 'Video only'], ['side', 'Side by side'], ['over', 'Overlay'], ['diff', 'Difference']] as const).map(([v, text]) => <button key={v} data-compare={v} className={compare === v ? 'on' : ''} onClick={() => setCompare(v)}>{text}</button>)}</div>
              {compare === 'over' && <input type="range" aria-label="Overlay opacity" min={0} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(+e.target.value)} />}
            </>}
            {focus && <button type="button" className="link" onClick={() => setFocus(null)}>Show whole frame</button>}
          </div>
          <Stage ref={stage} model={model} time={time} playing={playing} framing={full || picked?.clip.effect ? null : frame} selected={full || picked?.clip.effect ? null : selected} flash={flash} live={live} focus={focus} guides={!full && guides} compare={compare} opacity={opacity}
            keep={marking && picked?.clip.effect ? { boxes: picked.clip.effect.keep ?? [], onDone: () => setMarking(false), onBox: (box) => void run(async () => { await post('/api/effects', { action: 'set', id: picked.clip.id, keep: [...(picked.clip.effect!.keep ?? []), box] }); await load(); show(picked.clip.id); }, 'kept in front') } : null}
            effect={choosing ? { spec: choosing, still, profile, photo, point: pin, colour: tint, onPoint: setPin } : null}
            onSelect={pickClip} onStyle={style} onEditText={() => { setTab('edit'); setTimeout(() => document.getElementById('text-field')?.focus(), 50); }} />
          {full ? <>
            <div className="full-catch" onClick={toggle} />
            <div className="full-bar">
              <button type="button" className="icon-button" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} /></button>
              <input type="range" aria-label="Position in the video" min={0} max={model.duration} step={0.01} value={time} onChange={(e) => seek(+e.target.value)} />
              <span>{timecode(time)} / {timecode(model.duration)}</span>
              <button type="button" className="icon-button" aria-label="Leave full screen" title="Leave full screen (Esc)" onClick={fullScreen}><Icon name="unfull" /></button>
            </div>
          </> : <button type="button" className="icon-button full-open" aria-label="Full screen" title="Full screen (F)" onClick={fullScreen}><Icon name="full" /></button>}
        </section>
        <Director tab={tab} onTab={setTab} settings={!picked ? null : picked.clip.effect ? <EffectPanel key={picked.clip.id} clip={picked.clip} marking={marking} onMark={() => { if (!marking) { stage.current?.pause(); setPlaying(false); if (time < picked.clip.start || time >= picked.clip.start + picked.clip.duration) seek(picked.clip.start + picked.clip.duration * 0.6); } setMarking(!marking); }} onColour={(c) => stage.current?.recolour(picked.clip.id, c)} onAsk={ask} run={(work) => void run(async () => { await work(); await load(); show(picked.clip.id); })}
            onLength={(seconds) => void timing(picked.panel, { ...picked.clip, duration: Math.min(seconds, model.duration - picked.clip.start) }).then(() => load())}
            onRemove={() => { setSelected(null); void run(async () => { await post('/api/effects', { action: 'remove', id: picked.clip.id }); await load(); }, 'effect removed'); }} /> : <Inspector model={model} selected={selected} onClear={() => setSelected(null)} onStyle={style} onFootage={footage} onBrand={(panel, brand) => void run(async () => { await post('/api/op', { type: 'brand', file: panel.file, brand }); await load(); }, 'brand updated')} onMedia={(panel, id, change) => op({ type: 'media', file: panel.file, id, ...change })} frame={frame} onFindFace={findFace} look={selected ? stage.current?.look(selected) : undefined} onPreview={(id, value) => stage.current?.preview(id, value)} onTiming={timing} onSelect={show}
            onText={(id, text) => op({ type: 'text', file: find(model, id)!.panel.file, id, text })}
            onRemove={(id) => { setSelected(null); void op({ type: 'remove', file: find(model, id)!.panel.file, id }); }} />} slash={slash} still={still} cutting={cutting} photo={photo} profile={profile} pinned={!!pin} onClearPin={() => setPin(null)} onEffect={addEffect} onPreview={(e, colour) => { setChoosing(e); setTint(colour ?? null); if (!e) setPin(null); }} model={model} selected={selected} onClear={() => setSelected(null)} onSelect={show} fail={setStatus} onAsk={ask} onConnect={() => setTimeout(() => setMenu('agent'))}
          onRestore={(n) => run(() => post('/api/restore', { n }), 'restored')} onShow={(entry) => { const id = entry.ids.find((i) => find(model, i)); if (id) show(id); }}
          onEdit={(passes) => void run(async () => { await post('/api/edit', { passes }); await load(); }, 'sent to your agent')} />
        <SideResize />
        <AgentCursor working={working} name={agentName(model.presence)} step={live?.step} element={live?.element} edit={edit} stage={stage} />
      <Timeline model={model} time={time} playing={playing} selected={selected} flash={lit} onToggle={toggle} onSeek={seek} onSelect={pickClip} onTiming={timing}
        onOp={(change) => void run(async () => { await post('/api/op', change); await load(); })}
        onAudio={() => pick('audio/*,video/mp4', (f) => run(async () => { const a = await upload(f); await post('/api/op', { type: 'audio', src: a.src }); await load(); }, 'soundtrack replaced'))} />
      </main>
    </div>
  );
}
