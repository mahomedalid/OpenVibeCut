import { Icon, Mark } from './icons.tsx';
import { useEffect, useState } from 'react';
import type { Recipe, Style } from '../server/styles.ts';
import { post } from './api.ts';

export interface Agent { state: 'offline' | 'listening' | 'working' | 'quiet'; agent?: string; step?: string; waiting: number; connect: string }
interface Study { style: Style; videos: { file: string; seconds?: number; cuts?: number; shot?: number }[]; steps: { time: number; message: string; agent?: string }[]; agent: Agent }

/** Asks again and again while the page is open, so work done elsewhere shows up by itself. */
export function usePoll<T>(url: string, every = 1500) {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => fetch(url).then((r) => (r.ok ? r.json() : null)).then((d) => { if (live && d) setData(d); }, () => {});
    void load();
    const id = setInterval(load, every);
    return () => { live = false; clearInterval(id); };
  }, [url, every]);
  return data;
}

export const online = (a: Agent) => a.state !== 'offline';

/** Whether an agent is there to do the looking, and how to bring one if not. */
export function AgentLink({ agent: given, note }: { agent?: Agent; note?: string }) {
  const fetched = usePoll<Agent>('/api/agent', 2000), agent = given ?? fetched;
  const [copied, setCopied] = useState(false);
  if (!agent) return null;
  if (online(agent)) return <p className="agent-link on" role="status"><i />{agent.agent ?? 'Your agent'} is connected{agent.state === 'working' ? ' and working' : ''}.</p>;
  return (
    <div className="agent-link off">
      <div className="agent-link__head">
        <Mark />
        <div><h3>Connect your agent</h3><p>{note ?? 'Your agent does the watching and the editing.'}</p></div>
      </div>
      <p className="agent-link__how">Paste this into Claude Code or Codex and leave it running.</p>
      <pre>{agent.connect}</pre>
      <button type="button" className="agent-link__copy" onClick={() => void navigator.clipboard.writeText(agent.connect).then(() => setCopied(true))}><Icon name={copied ? 'check' : 'copy'} />{copied ? 'Copied. Now paste it in your agent' : 'Copy prompt'}</button>
      <p className="agent-link__wait" role="status"><i />Waiting for your agent{agent.waiting > 0 && ` · ${agent.waiting} job${agent.waiting > 1 ? 's' : ''} queued`}</p>
    </div>
  );
}

const PARTS: [keyof Omit<Recipe, 'summary' | 'runningCaptions'>, string][] = [['cuts', 'Cuts'], ['camera', 'Camera'], ['type', 'Type'], ['motion', 'Motion'], ['sound', 'Sound'], ['captionStyles', 'Matching caption styles'], ['effects', 'Matching effects and backgrounds']];

/** One style, from the videos arriving to the finished description of how it edits. */
export function StudyView({ id, fail, onUse }: { id: string; fail(message: string): void; onUse(id: string): void }) {
  const data = usePoll<Study>(`/api/styles/study?id=${encodeURIComponent(id)}`);
  const [playing, setPlaying] = useState('');
  if (!data) return <section className="study" />;
  const { style: s, videos, steps, agent } = data, h = s.habits, recipe = s.recipe;
  const src = (kind: 'video' | 'still', file: string) => `/api/styles/${kind}?id=${s.id}&file=${file}`;
  const stages: [string, boolean, string][] = [
    ['Videos', videos.length > 0 && s.status !== 'fetching', s.status === 'fetching' ? s.progress : `${videos.length} found`],
    ['Measure', !!h, s.status === 'measuring' ? s.progress : h ? `shots about ${h.cuts.shot} s` : 'waiting'],
    ['Watch', !!recipe, recipe ? 'studied' : !h ? 'waiting' : agent.state === 'working' ? 'your agent is watching' : online(agent) ? 'starting' : 'needs your agent'],
    ['Ready', !!recipe, recipe ? 'use it on a take' : h ? 'rough cuts only, until studied' : 'waiting'],
  ];
  const now = stages.findIndex(([, done]) => !done);
  return (
    <section className="study">
      <header className="title">
        <div>
          <h1>{s.name}</h1>
          <p>{recipe?.summary || s.about || (s.status === 'failed' ? s.error : 'Learning how these videos are edited.')}</p>
        </div>
        {s.status === 'ready' && <button type="button" className="primary" onClick={() => onUse(s.id)}>Make a video with it</button>}
      </header>

      {!s.builtin && <ol className="stages">
        {stages.map(([name, done, detail], i) => <li key={name} className={done ? 'done' : i === now && s.status !== 'failed' ? 'current' : ''} aria-current={i === now ? 'step' : undefined}><b>{name}</b><small>{detail}</small></li>)}
      </ol>}
      {s.status === 'failed' && <p className="bad" role="alert">{s.error}</p>}

      {videos.length > 0 && <div className="reel">
        {videos.map((v) => <figure key={v.file}>
          {playing === v.file
            ? <video src={src('video', v.file)} autoPlay controls playsInline />
            : <button type="button" aria-label={`Play video ${v.file}`} onClick={() => setPlaying(v.file)}><img src={src('still', v.file)} alt="" loading="lazy" /></button>}
          <figcaption>{v.seconds ? `${Math.round(v.seconds)} s, ${v.cuts} cut${v.cuts === 1 ? '' : 's'}` : 'not measured yet'}</figcaption>
        </figure>)}
      </div>}

      {!s.builtin && !recipe && h && <AgentLink agent={agent} note="The numbers are measured; your agent watches the videos and writes down the style." />}
      {!s.builtin && !recipe && steps.length > 0 && <ul className="watching" aria-live="polite">
        {steps.slice(-8).reverse().map((n) => <li key={n.time}>{n.message}</li>)}
      </ul>}

      {recipe && <div className="recipe">
        {PARTS.map(([key, name]) => recipe[key].length > 0 && <section key={key} className={key === 'motion' ? 'wide' : ''}>
          <h2>{name}</h2>
          <ul>{recipe[key].map((line) => <li key={line}>{line}</li>)}</ul>
        </section>)}
      </div>}
      {!s.builtin && recipe && <button type="button" className="ghost" onClick={() => void post('/api/styles', { action: 'study', id: s.id }).then(() => fail('Queued. Your agent will watch the videos again.'), (e) => fail(e.message))}>Study again</button>}
    </section>
  );
}
