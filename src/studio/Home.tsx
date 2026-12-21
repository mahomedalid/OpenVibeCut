import { ThemeMenu } from './theme.tsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Overview, ProjectCard } from '../server/hub.ts';
import { post } from './api.ts';
import { Social } from './Social.tsx';
import { Icon, Mark, type IconName } from './icons.tsx';
import { Preview } from './Preview.tsx';
import { Exports, Trash } from './Library.tsx';
import { Styles, useStyles } from './CloneStyle.tsx';
import { Create } from './Create.tsx';
import { ClipFolder, ClippingView } from './Clipping.tsx';
import { Skills } from './Skills.tsx';
import { Sponsors } from './Sponsors.tsx';
import { Coffee } from './Coffee.tsx';
import { clean as cleanContext, EMPTY, type Context } from '../server/context.ts';
import { Settings } from './Settings.tsx';
import { HubSkeleton } from './Skeleton.tsx';
import { ago, ratioOf, seconds } from './format.ts';

type View = 'home' | 'styles' | 'skills' | 'exports' | 'trash' | 'settings' | 'clipping';
const preview = (p: ProjectCard) => `/p/${p.name}/comp/index.html?v=${Math.round(p.modified)}`;

function Card({ project, say }: { project: ProjectCard; say(message: string): void }) {
  const [hover, setHover] = useState(false);
  const [mode, setMode] = useState<'idle' | 'menu' | 'rename' | 'delete'>('idle');
  const [to, setTo] = useState(project.title);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mode !== 'menu') return;
    const away = (e: Event) => { if (!box.current?.querySelector('.menu')?.contains(e.target as Node)) setMode('idle'); };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [mode]);
  const act = (body: object, done: (r: { name?: string; title?: string; moved?: string }) => string) => void post<{ name?: string; title?: string; moved?: string }>('/api/projects', { name: project.name, ...body }).then((r) => { setMode('idle'); say(done(r)); }, (e) => say(e.message));
  return (
    <article className={project.exporting ? 'video exporting' : 'video'} data-project={project.name} ref={box} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <a className="thumb" href={`/p/${project.name}/`} tabIndex={-1} aria-hidden="true">
        {/* One still until pointed at: loading every video at once is what made this page heavy. */}
        {hover && mode === 'idle' ? <Preview src={preview(project)} width={project.width} height={project.height} duration={project.duration} playing />
          : <><span className="blank">No clips yet</span><img src={`/api/poster/${project.name}?v=${Math.round(project.modified)}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /></>}
        <span className="badge">{seconds(project.duration)}</span>
        {project.exporting && <span className="badge export-state">Exporting {project.exporting.pct}%</span>}
      </a>
      {mode === 'delete' ? (
        <div className="confirm">
          <p>Delete <b>{project.title}</b>?{project.agents.length ? ' An agent is connected to it right now.' : ' You can restore it from Trash.'}</p>
          <div className="decide"><button className="primary danger" onClick={() => act({ action: 'delete' }, () => `${project.title} moved to Trash.`)}>Delete</button><button className="pill" onClick={() => setMode('idle')}>Keep</button></div>
        </div>
      ) : mode === 'rename' ? (
        <form className="confirm" onSubmit={(e) => { e.preventDefault(); act({ action: 'rename', to }, (r) => `Renamed to ${r.title}.`); }}>
          <input autoFocus aria-label="New name" maxLength={60} value={to} onChange={(e) => setTo(e.target.value)} />
          <div className="decide"><button className="primary" type="submit" disabled={!to.trim() || to.trim() === project.title}>Rename</button><button className="pill" type="button" onClick={() => setMode('idle')}>Cancel</button></div>
        </form>
      ) : (
        <div className="about">
          <div>
            <a href={`/p/${project.name}/`}>{project.title}</a>
            {project.exporting?.detail && <small className="export-detail">{project.exporting.detail}</small>}
            <small>{project.style ?? ratioOf(project.width, project.height)}{project.platforms.length > 0 && <>{' · '}<span className="where" title={`For ${project.platforms.join(', ')}`}>{project.platforms.map((p) => <Social key={p} name={p} size={12} />)}</span></>} · {ago(project.modified)}{project.approvals.length > 0 ? <em> · needs approval</em> : project.agents.some((a) => a.working) ? <em> · editing</em> : project.waiting > 0 && !project.agents.length && <em> · queued</em>}</small>
          </div>
          <div className="menu">
            <button className="icon-button" aria-label={`Options for ${project.title}`} aria-expanded={mode === 'menu'} onClick={() => setMode(mode === 'menu' ? 'idle' : 'menu')}><Icon name="more" /></button>
            {mode === 'menu' && <div className="popover options-menu">
              <button onClick={() => setMode('rename')}>Rename</button>
              <button onClick={() => act({ action: 'duplicate' }, () => 'Made a copy.')}>Duplicate</button>
              <button className="negative" onClick={() => setMode('delete')}>Delete</button>
            </div>}
          </div>
        </div>
      )}
    </article>
  );
}

export function Home() {
  const [data, setData] = useState<Overview | null>(null);
  const [identity, setIdentity] = useState<Context>(EMPTY);
  const [view, setView] = useState<View>((location.hash.slice(1).split('/')[0] as View) || 'home');
  // A long video's page is #clipping/<folder>; everything else is one word.
  const [folder, setFolder] = useState(() => (location.hash.startsWith('#clipping/') ? location.hash.slice(10) : ''));
  const [folded, setFolded] = useState(() => localStorage.getItem('openvibecut-sidebar-folded') === 'true');
  useEffect(() => { localStorage.setItem('openvibecut-sidebar-folded', String(folded)); }, [folded]);
  // The name beside the settings button comes from the saved context. Settings reports every change, so it follows along as you type.
  useEffect(() => { fetch('/api/context').then((r) => r.json()).then((d) => setIdentity(cleanContext(d.context)), () => {}); }, [view]);
  const cloned = useStyles();
  // No style until one is picked for this video.
  const [style, setStyle] = useState('');
  const choose = (id: string) => setStyle(id);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const load = useCallback(() => fetch('/api/projects').then((r) => r.json()).then(setData, () => setMessage('The studio server is not answering.')), []);
  useEffect(() => { void load(); const id = setInterval(() => void load(), 4000); window.addEventListener('pageshow', load); return () => { clearInterval(id); window.removeEventListener('pageshow', load); }; }, [load]);
  // An export can end while its editor is closed, so the home page says how it went.
  const exporting = useRef(new Map<string, number>());
  useEffect(() => {
    for (const p of data?.projects ?? []) {
      const since = exporting.current.get(p.name);
      if (p.exporting && since === undefined) exporting.current.set(p.name, Date.now() - 1000);
      if (!p.exporting && since !== undefined) {
        exporting.current.delete(p.name);
        setMessage(data!.exports.some((e) => e.project === p.name && e.time >= since) ? `${p.title} is exported. It is in Exports.` : `The export of ${p.title} did not finish. Open the video to try again.`);
      }
    }
  }, [data]);
  useEffect(() => { if (!message) return; const id = setTimeout(() => setMessage(''), 5000); return () => clearTimeout(id); }, [message]);
  if (!data) return message ? <p className="boot">{message}</p> : <HubSkeleton />;

  const say = (m: string) => { setMessage(m); void load(); };
  // A clip belongs to its long video's folder, so it is not listed on its own.
  const shown = data.projects.filter((p) => !p.group && p.title.toLowerCase().includes(search.toLowerCase())).sort((a, b) => b.modified - a.modified);
  const folders = data.clippings.filter((c) => c.title.toLowerCase().includes(search.toLowerCase()));
  const mark = (identity.mode === 'brand' ? identity.brand.name || identity.creator.name : identity.creator.name || identity.brand.name).trim();
  const avatarFile = identity.creator.photo || (identity.mode === 'brand' ? identity.brand.assets.find((asset) => asset.role === 'logo')?.file : '') || '';
  const needs = data.projects.reduce((n, p) => n + p.approvals.length, 0);
  const nav: [View, string, IconName, number][] = [['home', 'Videos', 'video', needs], ['styles', 'Styles', 'styles', cloned.styles.length], ['skills', 'Skills', 'sparkles', 0], ['exports', 'Exports', 'save', data.exports.length], ['trash', 'Trash', 'trash', data.trash.length]];
  const go = (v: View) => { setView(v); history.replaceState(null, '', v === 'home' ? '/' : `/#${v}`); };
  // The list is fetched again first: a folder made a moment ago is not in the one on screen yet.
  const openClipping = (name: string) => { void load().then(() => { setFolder(name); setView('clipping'); history.replaceState(null, '', `/#clipping/${name}`); }); };

  return (
    <div className={`hub${folded ? ' hub--folded' : ''}`}>
      <nav className="rail">
        <button type="button" className="rail__brand" aria-label="OpenVibeCut, go to Videos" title="OpenVibeCut" onClick={() => go('home')}><Mark /><b>OpenVibeCut</b></button>
        {nav.map(([v, text, icon, count]) => <button key={v} data-view={v} className={`item${view === v || (v === 'home' && view === 'clipping') ? ' on' : ''}`} title={folded ? text : undefined} aria-label={text} onClick={() => go(v)}><Icon name={icon} /><span>{text}</span>{count > 0 && <small>{count}</small>}</button>)}
        <span className="gap" />
        <ThemeMenu row />
        <Coffee place="rail" />
        <button data-view="settings" className={`profile${view === 'settings' ? ' on' : ''}`} title={`Settings. Projects are kept in ${data.folder}`} onClick={() => go('settings')}>
          <span className="avatar" aria-hidden>{mark ? mark[0].toUpperCase() : <Icon name="person" />}{avatarFile && <img src={`/api/brand/file/${encodeURIComponent(avatarFile)}`} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />}</span>
          <span className="who"><b>{mark || 'Set up profile'}</b><small>{mark ? (identity.mode === 'brand' ? 'Brand' : 'Creator') : 'Settings'}</small></span>
          <Icon name="settings" />
        </button>
      </nav>
      <div className={`page view-${view}`}>
        <button type="button" className="icon-button page__fold" aria-label={folded ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!folded} title={folded ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setFolded(!folded)}><Icon name={folded ? 'panelOpen' : 'panelClose'} /></button>
        <div className="home-cols">
          <div className="home-main">
        {view === 'home' && <>
          <Create taken={data.projects.map((p) => p.name)} cloned={cloned} style={style} onStyle={choose} onStyles={() => go('styles')} fail={say} onClip={openClipping} />
          {(data.projects.length > 0 || data.clippings.length > 0) && <section className="recent">
            <div className="section-head">
              <h2>Recent <small>{shown.length + folders.length}</small></h2>
              <span className="gap" />
              <input type="search" aria-label="Search videos" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {!shown.length && !folders.length && <p className="none">No video matches.</p>}
            <div className="grid">{folders.map((c) => <ClipFolder key={c.name} folder={c} clips={data.projects.filter((p) => p.group === c.name)} onOpen={openClipping} say={say} />)}{shown.map((p) => <Card key={p.name} project={p} say={say} />)}</div>
          </section>}
        </>}
        {view === 'clipping' && <ClippingView folder={data.clippings.find((c) => c.name === folder)} clips={data.projects.filter((p) => p.group === folder).sort((a, b) => a.name.localeCompare(b.name))} onBack={() => go('home')} say={say} />}
        {view === 'styles' && <Styles cloned={cloned} chosen={style} fail={setMessage} onUse={(id) => { choose(id); go('home'); }} />}
        {view === 'skills' && <Skills />}
        {view === 'exports' && <Exports list={data.exports} say={say} onHome={() => go('home')} />}
        {view === 'trash' && <Trash list={data.trash} folder={data.folder} say={say} />}
        {view === 'settings' && <Settings fail={setMessage} identity={setIdentity} />}
          </div>
          <Sponsors />
        </div>
      </div>
      {message && <div className="toast" role="status">{message}</div>}
    </div>
  );
}
