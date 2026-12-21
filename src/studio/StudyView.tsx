import { Icon, Mark, type IconName } from './icons.tsx';
import { useEffect, useState } from 'react';
import type { Recipe, Style } from '../server/styles.ts';
import { post } from './api.ts';

export interface Agent { state: 'offline' | 'listening' | 'working' | 'quiet'; agent?: string; step?: string; waiting: number; connect: string; choices: { name: string; text: string; added: boolean }[]; install: string }
interface Study { style: Style; expected: number; videos: { file: string; seconds?: number; cuts?: number; shot?: number }[]; steps: { time: number; message: string; agent?: string }[]; agent: Agent }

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

/** Listening or working. An agent that has said nothing for ten minutes has gone quiet: it may be gone, so it is not shown as connected. */
export const online = (a: Agent) => a.state === 'listening' || a.state === 'working';
/** The time now, ticking each second while something is running, so the page can say how long it has taken. */
function useClock(on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!on) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [on]);
  return now;
}
const span = (n: number) => (n < 60 ? `${n} s` : `${Math.floor(n / 60)} min ${n % 60} s`);
/** How long ago something happened, for the live feed. */
const ago = (t: number) => { const n = Math.max(0, Math.round((Date.now() - t) / 1000)); return n < 5 ? 'just now' : n < 60 ? `${n} s ago` : `${Math.round(n / 60)} min ago`; };

/** Whether an agent is there to do the looking, and how to bring one if not. */
export function AgentLink({ agent: given, note, installed }: { agent?: Agent; note?: string; installed?: boolean }) {
  const fetched = usePoll<Agent>('/api/agent', 2000), agent = given ?? fetched;
  const [copied, setCopied] = useState('');
  const [tab, setTab] = useState(() => localStorage.getItem('agent') ?? 'Claude Code');
  if (!agent) return null;
  if (online(agent)) return <p className="agent-link on" role="status"><i />{agent.agent ?? 'Your agent'} is connected{agent.state === 'working' ? ' and working' : ''}.</p>;
  const choice = agent.choices.find((c) => c.name === tab) ?? agent.choices[0];
  const other = choice.name === 'Other';
  const pick = (name: string) => { setTab(name); setCopied(''); localStorage.setItem('agent', name); };
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => setCopied(text));
  return (
    <div className="agent-link off">
      <div className="agent-link__head">
        <Mark />
        <div><h3>Connect your agent</h3><p>{agent.state === 'quiet' ? 'No agent is listening right now. Pick yours and run the command below.' : note ?? 'Your agent does the watching and the editing.'}</p></div>
      </div>
      <div className="segmented" role="tablist" aria-label="Your agent">{agent.choices.map((c) => <button type="button" role="tab" key={c.name} aria-selected={c === choice} className={c === choice ? 'on' : ''} onClick={() => pick(c.name)}>{c.name}</button>)}</div>
      {!choice.added && !installed && <>
        <p className="agent-link__how">The command is not added to {choice.name} yet. Run this once in a terminal, then restart {choice.name}.</p>
        <pre>{agent.install}</pre>
        <button type="button" className="ghost" onClick={() => copy(agent.install)}><Icon name={copied === agent.install ? 'check' : 'copy'} />{copied === agent.install ? 'Copied' : 'Copy setup command'}</button>
      </>}
      <ol className="agent-link__steps">
        <li>{other ? 'Open your agent on this computer. It must be able to run commands.' : `Open ${choice.name} on this computer.`}</li>
        <li>{other ? 'Paste this prompt and send it.' : 'Type this command and send it.'}</li>
        <li>Leave it running. Your requests from here reach it.</li>
      </ol>
      <pre>{choice.text}</pre>
      <button type="button" className="agent-link__copy" onClick={() => copy(choice.text)}><Icon name={copied === choice.text ? 'check' : 'copy'} />{copied === choice.text ? 'Copied. Now paste it in your agent' : other ? 'Copy prompt' : 'Copy command'}</button>
      <p className="agent-link__wait" role="status"><i />Waiting for your agent{agent.waiting > 0 && ` · ${agent.waiting} job${agent.waiting > 1 ? 's' : ''} queued`}</p>
    </div>
  );
}

const PARTS: [keyof Omit<Recipe, 'summary' | 'runningCaptions'>, string][] = [['cuts', 'Cuts'], ['camera', 'Camera'], ['type', 'Type'], ['motion', 'Motion'], ['sound', 'Sound'], ['captionStyles', 'Matching caption styles'], ['effects', 'Matching effects and backgrounds']];

/** One style, from the videos arriving to the finished description of how it edits. */
export function StudyView({ id, fail, onUse }: { id: string; fail(message: string): void; onUse(id: string): void }) {
  const data = usePoll<Study>(`/api/styles/study?id=${encodeURIComponent(id)}`);
  const [playing, setPlaying] = useState('');
  const clock = useClock(true);
  if (!data) return <section className="study" />;
  const { style: s, videos, steps, agent, expected } = data, h = s.habits, recipe = s.recipe;
  const src = (kind: 'video' | 'still', file: string) => `/api/styles/${kind}?id=${s.id}&file=${file}`;
  const failed = s.status === 'failed';
  const stages: { name: string; icon: IconName; says: string; done: boolean; detail: string }[] = [
    { name: 'Collect', icon: 'video', says: 'Gathering the videos', done: videos.length > 0 && s.status !== 'fetching', detail: s.status === 'fetching' ? s.progress || 'Fetching…' : `${videos.length} video${videos.length === 1 ? '' : 's'}` },
    { name: 'Measure', icon: 'cut', says: 'Counting cuts, pace, camera moves and sound, frame by frame', done: !!h, detail: s.status === 'measuring' ? (s.total ? `Video ${Math.min(s.total, (s.done ?? 0) + 1)} of ${s.total}` : 'Measuring…') : h ? `${h.cuts.shot} s a shot` : 'Waiting' },
    { name: 'Study', icon: 'eye', says: 'Your agent watches every video and writes down the rules', done: !!recipe, detail: recipe ? 'Rules written' : !h ? 'Waiting' : agent.state === 'working' ? 'Watching now' : online(agent) ? 'Starting' : 'Needs your agent' },
    { name: 'Ready', icon: 'sparkles', says: 'The style is ready to use on a video', done: !!recipe, detail: recipe ? 'Use it on a take' : h ? 'Rough cuts only' : 'Waiting' },
  ];
  const now = stages.findIndex((x) => !x.done);
  // Collect is the first fifth, measuring the next third, the agent's study the rest; each fills as its work does.
  const measuring = s.total ? (s.done ?? 0) / s.total : 0;
  const percent = recipe ? 100 : h ? Math.min(95, 50 + Math.min(steps.length * 5, 40)) : s.status === 'measuring' ? Math.round(20 + measuring * 30) : Math.round(Math.min(videos.length / Math.max(1, expected), 1) * 20);
  const took = Math.max(0, Math.round((clock - s.made) / 1000));
  const slots = Math.max(expected, videos.length);
  return (
    <section className="study">
      <header className="title">
        <div>
          <h1>{s.name}</h1>
          <p>{recipe?.summary || s.about || (s.status === 'failed' ? s.error : 'Learning how these videos are edited.')}</p>
        </div>
        {s.status === 'ready' && <button type="button" className="primary" onClick={() => onUse(s.id)}>Make a video with it</button>}
      </header>

      {!s.builtin && <div className={`process${failed ? ' failed' : ''}${recipe ? ' finished' : ''}`}>
        <div className="process__head">
          <b className="process__pct">{percent}<small>%</small></b>
          <div><strong>{recipe ? 'Style learned' : failed ? 'Something went wrong' : stages[Math.max(0, now)].says}</strong>
            <span>{recipe ? `Took ${span(took)}` : failed ? 'See the message below' : `${span(took)} so far`}</span></div>
        </div>
        <div className="process__bar" role="progressbar" aria-label="Cloning progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><i style={{ width: `${percent}%` }} /></div>
        <ol className="steps">
          {stages.map((x, i) => {
            const state = x.done ? 'done' : i === now ? (failed ? 'bad' : 'now') : 'wait';
            return <li key={x.name} className={state} aria-current={i === now ? 'step' : undefined}>
              <span className="node">{state === 'done' ? <Icon name="check" /> : <Icon name={x.icon} />}</span>
              <div><b>{x.name}</b><small>{x.detail}</small></div>
            </li>;
          })}
        </ol>
        {now === 2 && !failed && !online(agent) && <p className="now-says" role="status"><i />Waiting for your agent to connect: copy the prompt below.</p>}
      </div>}
      {s.status === 'failed' && <p className="bad" role="alert">{s.error}</p>}

      {!s.builtin && slots > 0 && <div className="slots" aria-label="Videos">
        {Array.from({ length: slots }, (_, i) => {
          const v = videos[i];
          const state = !v ? 'waiting' : v.seconds ? (recipe ? 'done' : h ? (agent.state === 'working' ? 'studying' : 'measured') : 'measured') : s.status === 'measuring' && (s.done ?? 0) === i ? 'measuring' : 'queued';
          const label = { waiting: s.status === 'fetching' ? 'Downloading' : 'Waiting', queued: 'Queued', measuring: 'Measuring', measured: 'Measured', studying: 'Being watched', done: 'Studied' }[state];
          return <figure key={i} className={`slot is-${state}`}>
            <div className="slot__frame">
              {v ? (playing === v.file
                ? <video src={src('video', v.file)} autoPlay controls playsInline />
                : <button type="button" aria-label={`Play video ${i + 1}`} onClick={() => setPlaying(v.file)}><img src={src('still', v.file)} alt="" loading="lazy" /></button>) : <span className="slot__ghost" />}
              <span className="slot__n">{i + 1}</span>
              {(state === 'measuring' || state === 'studying') && <i className="slot__scan" />}
              {state === 'done' && <span className="slot__tick"><Icon name="check" /></span>}
            </div>
            <figcaption><b>{label}</b>{v?.seconds ? <span>{Math.round(v.seconds)} s · {v.cuts} cut{v.cuts === 1 ? '' : 's'}{v.shot ? ` · ${v.shot} s a shot` : ''}</span> : <span>{state === 'waiting' ? 'Not here yet' : 'Not measured yet'}</span>}</figcaption>
          </figure>;
        })}
      </div>}
      {s.builtin && videos.length > 0 && <div className="reel">
        {videos.map((v) => <figure key={v.file}>
          {playing === v.file
            ? <video src={src('video', v.file)} autoPlay controls playsInline />
            : <button type="button" aria-label={`Play video ${v.file}`} onClick={() => setPlaying(v.file)}><img src={src('still', v.file)} alt="" loading="lazy" /></button>}
          <figcaption>{v.seconds ? <><b>{Math.round(v.seconds)} s</b><span>{v.cuts} cut{v.cuts === 1 ? '' : 's'}</span></> : <em>Measuring…</em>}</figcaption>
        </figure>)}
      </div>}

      {!s.builtin && !recipe && h && <AgentLink agent={agent} note="The numbers are measured; your agent watches the videos and writes down the style." />}
      {!s.builtin && !recipe && steps.length > 0 && <div className="activity">
        <h3>Live from your agent</h3>
        <ul aria-live="polite">{steps.slice(-8).reverse().map((n) => <li key={n.time}><span>{ago(n.time)}</span>{n.message}</li>)}</ul>
      </div>}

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
