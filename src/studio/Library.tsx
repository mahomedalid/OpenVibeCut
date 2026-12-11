import { useEffect, useRef, useState } from 'react';
import type { Export, Trashed } from '../server/hub.ts';
import { post } from './api.ts';
import { ago, bytes, ratioOf, seconds } from './format.ts';
import { Icon, type IconName } from './icons.tsx';
import { Preview } from './Preview.tsx';
import { Select } from './Select.tsx';

type Say = (message: string) => void;
const fileOf = (e: Export) => `/p/${e.project}/comp/renders/${encodeURIComponent(e.file)}`;
const isGif = (file: string) => file.endsWith('.gif');
const send = (body: object, say: Say, done: (r: { name?: string }) => string) => post<{ name?: string }>('/api/projects', body).then((r) => say(done(r)), (e) => say(e.message));

function Empty({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return <div className="empty"><span><Icon name={icon} /></span><b>{title}</b>{children}</div>;
}

/** A finished file: still until pointed at. Reports its true size and length once the browser has read them. */
function Footage({ src, gif, playing, onFacts }: { src: string; gif: boolean; playing: boolean; onFacts?(facts: string): void }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => { const v = video.current; if (!v) return; if (playing) void v.play().catch(() => {}); else { v.pause(); if (v.readyState) v.currentTime = Math.min(1, v.duration / 2); } }, [playing]);
  if (gif) return <img src={src} alt="" loading="lazy" onLoad={(e) => onFacts?.(`${e.currentTarget.naturalWidth}×${e.currentTarget.naturalHeight}`)} />;
  return <video ref={video} src={`${src}#t=1`} muted loop playsInline preload="metadata" onLoadedMetadata={(e) => { const v = e.currentTarget; onFacts?.(`${ratioOf(v.videoWidth, v.videoHeight)} · ${Math.min(v.videoWidth, v.videoHeight)}p · ${seconds(v.duration)}`); }} />;
}

function Player({ item, onClose }: { item: Export; onClose(): void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current!.showModal(); }, []);
  return (
    <dialog className="sheet player" ref={box} onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current.close(); }}>
      <header><div><h2>{item.title ?? item.project}</h2><p>{item.file} · {bytes(item.size)} · {ago(item.time)}</p></div><button className="icon-button" aria-label="Close" onClick={() => box.current!.close()}><Icon name="close" /></button></header>
      {isGif(item.file) ? <img src={fileOf(item)} alt="" /> : <video src={fileOf(item)} controls autoPlay playsInline />}
      <footer><a className="primary" href={fileOf(item)} download={`${item.project}-${item.file}`}><Icon name="save" />Download</a><a className="pill" href={`/p/${item.project}/`}>Open project</a></footer>
    </dialog>
  );
}

function ExportCard({ item, say, onPlay }: { item: Export; say: Say; onPlay(): void }) {
  const [hover, setHover] = useState(false);
  const [facts, setFacts] = useState('');
  const [asking, setAsking] = useState(false);
  return (
    <article className="shelf-card" data-export={item.file} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <button className="frame-box" aria-label={`Play ${item.project}, ${item.file}`} onClick={onPlay}>
        <Footage src={fileOf(item)} gif={isGif(item.file)} playing={hover} onFacts={setFacts} />
        <span className="badge">{item.file.split('.').pop()!.toUpperCase()}</span>
        <span className="play-mark"><Icon name="play" /></span>
      </button>
      <div className="about"><b title={item.file}>{item.title ?? item.project}</b><small>{facts || '\u00a0'}</small><small>{bytes(item.size)} · {ago(item.time)}</small></div>
      {asking ? (
        <div className="decide"><button className="primary danger" data-confirm="delete" onClick={() => void send({ action: 'delete-export', name: item.project, file: item.file }, say, () => 'Export moved to Trash.')}>Move to Trash</button><button className="pill" onClick={() => setAsking(false)}>Keep</button></div>
      ) : (
        <div className="decide"><a className="pill grow" href={fileOf(item)} download={`${item.project}-${item.file}`}><Icon name="save" />Download</a><a className="icon-button" href={`/p/${item.project}/`} aria-label={`Open project ${item.project}`} title="Open project"><Icon name="open" /></a><button className="icon-button" aria-label={`Delete ${item.file}`} title="Delete" onClick={() => setAsking(true)}><Icon name="trash" /></button></div>
      )}
    </article>
  );
}

export function Exports({ list, say, onHome }: { list: Export[]; say: Say; onHome(): void }) {
  const [search, setSearch] = useState('');
  const [project, setProject] = useState('all');
  const [sort, setSort] = useState<'new' | 'large'>('new');
  const [playing, setPlaying] = useState<Export | null>(null);
  const projects = [...new Set(list.map((e) => e.project))].sort();
  const chosen = projects.includes(project) ? project : 'all';
  const shown = list.filter((e) => `${e.title ?? e.project} ${e.file}`.toLowerCase().includes(search.toLowerCase()) && (chosen === 'all' || e.project === chosen))
    .sort((a, b) => (sort === 'large' ? b.size - a.size : b.time - a.time));
  return (
    <>
      <div className="section-head library-head">
        <div><h1>Exports</h1><p>{list.length ? `${list.length} file${list.length > 1 ? 's' : ''} · ${bytes(list.reduce((n, e) => n + e.size, 0))}` : 'Finished videos from every project.'}</p></div>
        <span className="gap" />
        {list.length > 0 && <>
          <input type="search" aria-label="Search exports" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          {projects.length > 1 && <Select id="pick-export-project" label="Project" value={chosen} onChange={setProject} options={['all', ...projects].map((p) => ({ value: p, label: p === 'all' ? 'All' : p }))} end />}
          <Select id="pick-export-sort" label="Sort" value={sort} onChange={setSort} options={[{ value: 'new', label: 'Newest' }, { value: 'large', label: 'Largest' }]} end />
        </>}
      </div>
      {!list.length ? <Empty icon="save" title="No exports yet"><p>Open a project and press Export. The file shows up here.</p><button className="pill" onClick={onHome}>Go to your videos</button></Empty>
        : !shown.length ? <p className="none">No export matches.</p>
          : <div className="shelf">{shown.map((e) => <ExportCard key={e.project + e.file} item={e} say={say} onPlay={() => setPlaying(e)} />)}</div>}
      {playing && <Player item={playing} onClose={() => setPlaying(null)} />}
    </>
  );
}

function TrashCard({ item, say }: { item: Trashed; say: Say }) {
  const [hover, setHover] = useState(false);
  const [asking, setAsking] = useState(false);
  const base = `/trash/${encodeURIComponent(item.entry)}`;
  return (
    <article className="shelf-card" data-trashed={item.name} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <div className="frame-box">
        {item.kind === 'export' ? <Footage src={base} gif={isGif(item.name)} playing={hover} />
          : item.video ? <Preview src={`${base}/index.html`} width={item.video.width} height={item.video.height} duration={item.video.duration} playing={hover} />
            : <Icon name="file" />}
        <span className="badge">{item.kind === 'export' ? 'Export' : 'Project'}</span>
      </div>
      <div className="about"><b title={item.title ?? item.name}>{item.title ?? item.name}</b>
        <small>{item.kind === 'export' ? `from ${item.project}` : item.video ? `${ratioOf(item.video.width, item.video.height)} · ${seconds(item.video.duration)}` : 'Cannot be previewed'}</small>
        <small>{bytes(item.size)} · deleted {ago(item.time)}</small></div>
      {asking ? (
        <div className="asking"><p>Delete for good? This cannot be undone.</p>
          <div className="decide"><button className="primary danger" data-confirm="purge" onClick={() => void send({ action: 'purge', entry: item.entry }, say, () => `${item.title ?? item.name} deleted for good.`)}>Delete</button><button className="pill" onClick={() => setAsking(false)}>Keep</button></div></div>
      ) : (
        <div className="decide"><button className="pill grow" data-restore={item.name} onClick={() => void send({ action: 'restore', entry: item.entry }, say, () => `${item.title ?? item.name} restored.`)}><Icon name="undo" />Restore</button><button className="icon-button" aria-label={`Delete ${item.name} for good`} title="Delete for good" onClick={() => setAsking(true)}><Icon name="trash" /></button></div>
      )}
    </article>
  );
}

export function Trash({ list, folder, say }: { list: Trashed[]; folder: string; say: Say }) {
  const [asking, setAsking] = useState(false);
  const size = bytes(list.reduce((n, t) => n + t.size, 0));
  return (
    <>
      <div className="section-head library-head">
        <div><h1>Trash</h1><p>{list.length ? `${list.length} item${list.length > 1 ? 's' : ''} · ${size}` : 'Deleted projects and exports wait here.'}</p></div>
        <span className="gap" />
        {list.length > 0 && !asking && <button className="pill" id="empty-trash" onClick={() => setAsking(true)}><Icon name="trash" />Empty trash</button>}
      </div>
      {asking && list.length > 0 && <div className="warning" role="alert">
        <p><b>Delete all {list.length} item{list.length > 1 ? 's' : ''} ({size}) for good?</b> Their files are removed from your disk. This cannot be undone.</p>
        <div className="decide"><button className="primary danger" id="confirm-empty" onClick={() => { setAsking(false); void send({ action: 'empty-trash', entries: list.map((t) => t.entry) }, say, () => 'Trash emptied.'); }}>Delete all</button><button className="pill" onClick={() => setAsking(false)}>Keep</button></div>
      </div>}
      {!list.length ? <Empty icon="trash" title="Trash is empty"><p>Nothing is removed from your disk until you delete it here.</p></Empty>
        : <><div className="shelf">{list.map((t) => <TrashCard key={t.entry} item={t} say={say} />)}</div><p className="quiet foot">Kept in {folder}/.trash until you delete them.</p></>}
    </>
  );
}
