import { useEffect, useRef, useState } from 'react';
import { url, type Element, type Entry, type Model } from './api.ts';
import { MatchTab } from './MatchTab.tsx';
import { CaptionsTab } from './CaptionsTab.tsx';
import { CrewTab } from './CrewTab.tsx';
import { Media } from './Media.tsx';
import { StyleTab } from './StyleTab.tsx';
import { Icon, type IconName } from './icons.tsx';
import { clipName, describe, soundName, time as at } from './plain.ts';

interface Props {
  model: Model; selected: string | null; time: number; busy: string; onAddFiles(files: FileList | null): void; onChanged(): void;
  onSelect(id: string): void; onHide(id: string, hidden: boolean): void; onRestore(n: number): void; onShow(entry: Entry): void; onAsk(message: string): void; onCrew(body: unknown): void; onSeek(t: number): void;
}
const KIND: Record<Element['kind'], [IconName, string]> = { text: ['text', 'Text'], image: ['image', 'Image'], canvas: ['motion', 'Animation'], box: ['shape', 'Shape'] };

type Tab = 'library' | 'captions' | 'style' | 'layers' | 'history' | 'match' | 'crew';
const TABS: [Tab, string, IconName][] = [['library', 'Media', 'image'], ['captions', 'Captions', 'text'], ['style', 'Style', 'styles'], ['layers', 'Layers', 'layer'], ['history', 'History', 'history']];

export function Sidebar(props: Props) {
  const { model } = props;
  const [tab, setTab] = useState<Tab>(location.hash === '#crew' ? 'crew' : 'library');
  const [collapsed, setCollapsed] = useState(false);
  const tabs: typeof TABS = [...TABS, ...(model.reference ? [['match', 'Match', 'loop'] as [Tab, string, IconName]] : [])];

  return (
    <>
      <nav className="rail-tabs" aria-label="Panels">
        {tabs.map(([t, text, icon]) => <button type="button" key={t} data-tab={t} className={tab === t ? 'on' : ''} aria-pressed={tab === t} onClick={() => { setTab(t); setCollapsed(false); }}><Icon name={icon} /><span>{text}</span></button>)}
        <button type="button" className="panel-toggle" aria-expanded={!collapsed} title={collapsed ? "Expand tools" : "Collapse tools"} aria-label={collapsed ? "Expand tools" : "Collapse tools"} onClick={() => setCollapsed(!collapsed)}><Icon name={collapsed ? "panelOpen" : "panelClose"} /></button>
      </nav>
      <aside className={collapsed ? "panel panel--collapsed" : "panel"}>
        {tab === 'library' && <Media model={model} busy={props.busy} onAdd={props.onAddFiles} />}
        {tab === 'captions' && <CaptionsTab model={model} time={props.time} onSeek={props.onSeek} onAsk={props.onAsk} onSelect={props.onSelect} />}
        {tab === 'style' && <StyleTab model={model} onChanged={props.onChanged} />}
        {tab === 'layers' && <Layers {...props} />}
        {tab === 'history' && <History {...props} />}
        {tab === 'match' && <MatchTab model={model} onSeek={props.onSeek} onAsk={props.onAsk} />}
        {tab === 'crew' && <><header className="ph"><h2>Crew</h2></header><CrewTab model={model} onCrew={props.onCrew} /></>}
      </aside>
    </>
  );
}

/** What is on screen at this moment (or everything), top layer first, in plain words. */
function Layers({ model, selected, time, onSelect, onHide, onSeek }: Props) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.querySelector('.item.on')?.scrollIntoView({ block: 'nearest' }); }, [selected]);
  const live = (start: number, duration: number) => all || (time >= start && time < start + duration);

  const row = (key: string, id: string | null, picture: React.ReactNode, name: string, kind: string, opts: { hidden?: boolean; hide?: string; inner?: boolean; go?(): void } = {}) => (
    <div key={key} data-id={id ?? key} className={`item${id && selected === id ? ' on' : ''}${opts.hidden ? ' off' : ''}${opts.inner ? ' inner' : ''}`}>
      <button type="button" className="body" onClick={() => (opts.go ? opts.go() : onSelect(id!))}>
        <span className="pic">{picture}</span><span><b>{name}</b><small>{kind}</small></span>
      </button>
      {opts.hide && <button type="button" className="icon-button eye" aria-label={opts.hidden ? `Show ${name}` : `Hide ${name}`} onClick={() => onHide(opts.hide!, !opts.hidden)}><Icon name={opts.hidden ? 'eyeOff' : 'eye'} /></button>}
    </div>
  );

  // Captions sit above graphics, graphics above the picture.
  const order = (name: string) => (name === 'captions' ? 0 : name === 'cut' ? 2 : 1);
  const rows = [...model.panels].sort((a, b) => order(a.name) - order(b.name)).flatMap((panel) => {
    const filled = new Set(panel.clips.map((c) => c.footage?.slot).filter(Boolean));
    return [...panel.clips].sort((a, b) => a.start - b.start).filter((c) => !c.follows && live(c.start, c.duration)).flatMap((clip) => {
      const own = panel.elements.filter((e) => e.clip === clip.id && !(e.slot !== undefined && filled.has(e.id)));
      const when = all ? ` · ${at(clip.start)}` : '';
      if (panel.name === 'captions') {
        const words = own.find((e) => e.text !== undefined);
        return [row(clip.id, clip.id, <Icon name="text" />, clipName(model, panel, clip), `Caption${when}`, { hide: words?.id, hidden: words?.style.display === 'none' })];
      }
      const take = panel.clips.find((c) => c.follows === clip.id && c.footage) ?? (clip.footage ? clip : undefined);
      const head = take
        ? row(clip.id, clip.id, <img src={url(`/api/thumb?src=${encodeURIComponent(take.footage!.src)}&t=${take.footage!.trim.toFixed(1)}`)} alt="" loading="lazy" />, clipName(model, panel, clip), `${take.footage!.src.split('/').pop()}${when}`)
        : row(clip.id, clip.id, <Icon name={clip.effect ? 'wand' : clip.move !== undefined ? 'video' : 'sparkles'} />, clipName(model, panel, clip), `${clip.effect ? 'Effect' : clip.move !== undefined ? 'Shot' : 'Graphic'}${when}`);
      // Boxes with no words are backgrounds and decoration; listing them only buries what matters.
      const parts = own.filter((e) => e.kind !== 'box' || e.added || e.text);
      return [...parts.map((e) => row(e.id, e.id, <Icon name={KIND[e.kind][0]} />, e.text?.replace(/\s+/g, ' ').trim() || KIND[e.kind][1], KIND[e.kind][1], { inner: true, hide: e.id, hidden: e.style.display === 'none' })), head];
    });
  });
  const sounds = model.sounds.filter((s) => live(s.start, Math.max(s.duration, 0.5)))
    .map((s) => row(s.id, null, <Icon name="wave" />, soundName(s.src), `Sound · ${at(s.start)}`, { go: () => onSeek(s.start) }));

  return (
    <>
      <header className="ph"><h2>Layers</h2>
        <div className="segmented"><button type="button" className={all ? '' : 'on'} onClick={() => setAll(false)}>At {at(time)}</button><button type="button" className={all ? 'on' : ''} onClick={() => setAll(true)}>All</button></div>
      </header>
      <div className="scroll" ref={list}>
        {rows.length || sounds.length ? <>{rows}{sounds}</> : <div className="blank"><Icon name="layer" /><b>Nothing here yet</b></div>}
      </div>
    </>
  );
}

const when = (t: number) => (Date.now() - t < 60_000 ? 'Now' : new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

/** Every change, newest first. Any of them can be gone back to. */
function History({ model, onShow, onRestore }: Props) {
  const list = [...model.history].reverse();
  const current = list.find((e) => !e.undone)?.n;
  return (
    <>
      <header className="ph"><h2>History</h2></header>
      <div className="scroll history">
        {!list.length && <div className="blank"><Icon name="history" /><b>No changes yet</b></div>}
        {list.map((e) => (
          <div key={e.n} className={`rev${e.n === current ? ' cur' : ''}${e.undone ? ' undone' : ''}`}>
            <button type="button" onClick={() => onShow(e)}><b>{describe(e)}</b><small>{e.author === 'agent' ? 'Agent' : 'You'} · {when(e.time)}</small></button>
            <button type="button" className="pill restore" title="Go back to how it was before this change" onClick={() => onRestore(e.n)}>Restore</button>
          </div>
        ))}
      </div>
    </>
  );
}
