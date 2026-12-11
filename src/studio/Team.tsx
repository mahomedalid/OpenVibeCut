import { useEffect, useRef, useState } from 'react';
import { nameOf } from '../server/names.ts';
import { mentions, namesOf } from '../server/routing.ts';
import { Markdown } from './Markdown.tsx';
import { Mentions } from './Mentions.tsx';
import type { Activity, Model } from './api.ts';
import { Icon } from './icons.tsx';

const clockOf = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
// One letter and one quiet tint per role, so a voice is recognised at a glance.
const HUE: Record<string, number> = { writer: 35, director: 275, builder: 200, editor: 150, critic: 350, crew: 80, agent: 220 };
export function Face({ who, name = nameOf(who) }: { who: string; name?: string }) {
  const role = who.split('-')[0];
  if (who === 'person') return <i className="face you">You</i>;
  return <i className="face" style={{ background: `hsl(${HUE[role] ?? 220} 35% 26%)`, color: `hsl(${HUE[role] ?? 220} 80% 82%)` }}>{(who === 'agent' ? name : nameOf(who)).slice(0, 1)}{/-([2-9])$/.exec(who)?.[1]}</i>;
}

// The role leads and the agent's own name follows; an edit nobody claimed is called what it is.
const label = (a: Activity) => (a.who !== 'agent' ? nameOf(a.who) : a.name ?? (a.kind === 'edit' ? 'File changed outside the studio' : 'Unnamed agent'));
const behind = (a: Activity) => (a.who !== 'agent' && a.who !== 'person' ? a.name : undefined);

type Filter = 'all' | 'message' | 'task' | 'edit';
const FILTERS: [Filter, string][] = [['all', 'Everything'], ['message', 'Messages'], ['task', 'Progress'], ['edit', 'Edits']];

/** The whole conversation of a project, in plain sentences, with a way to join it. */
export function Team({ model, onCrew }: { model: Model; onCrew(body: unknown): void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const list: Activity[] = model.crew.activity.filter((a) => filter === 'all' || a.kind === filter || (filter === 'task' && a.kind === 'note'));
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [list.length]);
  const online = model.crew.members.filter((m) => m.online);
  const named = mentions(text, model.crew.members);
  const send = () => { if (text.trim()) { onCrew({ action: 'message', text }); setText(''); } };
  return (
    <>
      <div className="segmented filters">{FILTERS.map(([v, label]) => <button key={v} data-feed={v} className={filter === v ? 'on' : ''} onClick={() => setFilter(v)}>{label}</button>)}</div>
      <div className="scroll talk">
        {!list.length && <p className="empty">Nothing yet. Messages between agents, their progress and every edit appear here.</p>}
        {list.map((a, i) => (
          <div key={`${a.time}${i}`} className={`line ${a.kind}${a.kind === 'message' && a.to === 'person' ? ' to-you' : ''}`}>
            <Face who={a.who} name={label(a)} />
            <div>
              <small><b>{label(a)}</b>{behind(a) && <> · {behind(a)}</>}{a.kind === 'message' && <> to <b>{namesOf(a.to ?? 'all')}</b></>} · {clockOf(a.time)}</small>
              <div className="body"><Markdown text={a.text} /></div>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="composer">
        <Mentions id="team-field" rows={2} aria-label="Message the team" placeholder="Message the team, @ to tag" value={text} members={model.crew.members} onText={setText} onSend={send} />
        <div className="composer-foot"><span title="Team chat is talk only. Ask for edits in the Agent tab.">{!online.length ? 'No agent connected' : `To ${named.length && !named.includes('all') ? namesOf(named.join(',')) : 'everyone'} · talk only`}</span><button className="send" aria-label="Send message" onClick={send} disabled={!text.trim()}><Icon name="send" /></button></div>
      </div>
    </>
  );
}

/** One sentence on what is going on and one on what the person should do. */
export function now(model: Model): [string, string] {
  const { members, activity } = model.crew;
  const tasks = model.crew.tasks.filter((t) => !t.request || t.status !== 'done');
  const review = tasks.find((t) => t.status === 'review');
  const working = tasks.filter((t) => t.status === 'working');
  const question = [...activity].reverse().find((a) => a.kind === 'message' && a.to === 'person');
  const replied = question && activity.some((a) => a.who === 'person' && a.kind === 'message' && a.time > question.time);
  if (review) return [`“${review.title}” is ready.`, 'Your turn: read it below, then Approve or Send back.'];
  if (question && !replied) return [`${nameOf(question.who)} asked you something.`, 'Your turn: open Team chat and answer.'];
  if (working.length) return [working.map((t) => `${nameOf(t.assignee!)} is on “${t.title}”`).join('. ') + '.', 'Nothing for you to do. Watch the preview change.'];
  if (tasks.some((t) => t.status === 'open')) return members.some((m) => m.online) ? ['Agents are picking up the next task.', 'Nothing for you to do.'] : ['The production is waiting.', 'Your turn: start an agent with the copy button.'];
  return tasks.length ? ['The production is finished.', 'Play it, export it, or ask for changes.'] : ['No production yet.', 'Describe your video and press Start production.'];
}

const STEPS: [string, string][] = [
  ['Describe', 'Write what the video should be. Attach logos, samples or links.'],
  ['Connect', 'Copy the start command into a terminal. Your own agent does the work.'],
  ['Approve', 'Read the script and the plan, then approve or send back.'],
  ['Finish', 'Watch it, ask for changes or edit by hand, then Export.'],
];
export function HowItWorks({ open }: { open?: boolean }) {
  return (
    <details className="how" open={open}>
      <summary>How it works</summary>
      <ol>{STEPS.map(([title, text]) => <li key={title}><b>{title}.</b> {text}</li>)}</ol>
    </details>
  );
}
