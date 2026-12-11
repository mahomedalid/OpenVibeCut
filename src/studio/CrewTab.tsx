import { useState } from 'react';
import { cap, type Model, type Role } from './api.ts';
import { Icon } from './icons.tsx';
import { nameOf } from '../server/names.ts';
import { Markdown, Reader } from './Markdown.tsx';
import { References } from './References.tsx';
import { Face, HowItWorks, now, Team } from './Team.tsx';

const ROLES: [Role, string][] = [['writer', 'Script'], ['director', 'Direction and plan'], ['builder', 'Builds scenes'], ['editor', 'Timing and sound'], ['critic', 'Review']];
const PRESETS: [string, Role[]][] = [['Editor only', ['editor']], ['Directed', ['director', 'builder', 'editor', 'critic']], ['Full', ['writer', 'director', 'builder', 'editor', 'critic']]];
// The editor is the default agent: it simply waits on the inbox. Everyone else joins the crew for a role.
const prompt = (role: Role | 'all', cli: string) => role === 'editor' ? 'watch the studio inbox and handle my requests; after each one keep watching until I tell you to stop' : `Join the video crew as ${role}: run node "${cli}" crew . join --role ${role} --model "<your model>" and follow what it prints. Stay connected until I dismiss the crew.`;

/** Tasks in the order they happen: what a task waits for comes before it. */
function inOrder<T extends { id: number; depends: number[] }>(tasks: T[]) {
  // `path` guards against a loop without hiding a task that two others both wait for.
  const depth = (t: T, path: number[] = []): number => Math.max(0, ...t.depends.map((d) => { const before = tasks.find((x) => x.id === d); return before && !path.includes(d) ? 1 + depth(before, [...path, t.id]) : 0; }));
  return [...tasks].sort((a, b) => depth(a) - depth(b) || a.id - b.id);
}

export function CrewTab({ model, onCrew }: { model: Model; onCrew(body: unknown): void }) {
  const { crew } = model;
  const [brief, setBrief] = useState('');
  const [change, setChange] = useState('');
  const [fresh, setFresh] = useState(false);
  const [reading, setReading] = useState<string | null>(null);
  const [view, setView] = useState<'overview' | 'chat'>('overview');
  const [seen, setSeen] = useState(() => Date.now());
  const unread = crew.activity.filter((a) => a.kind === 'message' && a.who !== 'person' && a.time > seen).length;
  const [roles, setRoles] = useState<Role[]>(PRESETS[0][1]);
  const [notes, setNotes] = useState('');
  const [agent, setAgent] = useState<'claude' | 'codex'>('claude');
  const [copied, setCopied] = useState('');
  const running = crew.tasks.some((t) => t.status !== 'done' && t.status !== 'cancelled');
  const connected = crew.members.some((m) => m.online);
  const extras = crew.members.some((m) => m.online && !m.inbox);
  const finished = crew.tasks.length > 0 && !running;
  const delivered = finished && crew.tasks.some((t) => !t.request && t.status === 'done');
  // Ready work that nobody connected can take: the usual reason a production sits still.
  const stuck = [...new Set(crew.tasks.filter((t) => t.status === 'open' && t.ready && !crew.members.some((m) => m.online && m.roles.includes(t.role))).map((t) => t.role))];
  const needed = new Set<Role>(crew.tasks.map((t) => t.role));
  if (needed.has('director')) needed.add('builder');
  const copy = (role: Role | 'all') => void navigator.clipboard.writeText(`cd "${model.directory}" && ${agent} '${prompt(role, model.cli)}'`).then(() => { setCopied(role); setTimeout(() => setCopied(''), 2000); });

  const [happening, todo] = now(model);
  const switcher = (
    <div className="segmented crew-views">
      <button className={view === 'overview' ? 'on' : ''} onClick={() => setView('overview')}>Overview</button>
      <button id="team-chat" className={view === 'chat' ? 'on' : ''} onClick={() => { setView('chat'); setSeen(Date.now()); }}>Team chat{unread > 0 && view !== 'chat' && <b>{unread}</b>}</button>
    </div>
  );
  if (view === 'chat') return <>{switcher}<Team model={model} onCrew={onCrew} /></>;

  const total = crew.tasks.filter((t) => t.status !== 'cancelled').length, done = crew.tasks.filter((t) => t.status === 'done').length;
  const here = crew.members.filter((m) => m.online);
  const editorHere = here.some((m) => m.roles.includes('editor'));
  const asking = todo.includes('open Team chat');
  const missing = ROLES.filter(([role]) => role !== 'editor' && !here.some((m) => m.roles.includes(role)));
  const copyButton = (role: Role, label: string) => <button className="primary block" onClick={() => copy(role)}><Icon name={copied === role ? 'check' : 'copy'} />{copied === role ? 'Copied. Paste it in a terminal' : label}</button>;
  const openChat = () => { setView('chat'); setSeen(Date.now()); };

  return (
    <>
    {switcher}
    <div className="scroll crew">
      <div className={`now${stuck.length || asking || !editorHere ? ' needs' : ''}`} role="status">
        <b>{happening}</b><span>{todo}</span>
        {running && stuck.length > 0 ? copyButton(stuck[0], `Copy ${stuck[0]} command`) : !editorHere ? copyButton('editor', 'Copy the Editor command') : asking && <button className="primary block" onClick={openChat}>Open Team chat</button>}
      </div>

      {delivered && <div className="connection result">
        <div className="state"><Icon name="check" />Ready to watch</div>
        <textarea rows={2} aria-label="Changes you want" placeholder="Want changes? Say what" value={change} onChange={(e) => setChange(e.target.value)} />
        <button className="primary block" id="revise" disabled={!change.trim()} onClick={() => { onCrew({ action: 'revise', change }); setChange(''); }}>Ask for changes</button>
        <div className="decide">
          <button className="pill" onClick={() => { document.getElementById('play')?.click(); }}><Icon name="play" />Play</button>
          <button className="pill" onClick={() => document.getElementById('export-menu')?.click()}><Icon name="save" />Export</button>
        </div>
      </div>}

      <section>
        <h4>Your agents<small>{here.length} connected</small></h4>
        <ul className="roster">
          {here.map((m) => <li key={m.id}><Face who={m.id} /><span><b>{nameOf(m.id)}</b><small>{m.agent}{m.model ? ` · ${m.model}` : ''}</small></span><em className={m.task === null ? '' : 'busy'}>{m.task === null ? 'Free' : 'Working'}</em></li>)}
          {!editorHere && <li className="away"><Face who="editor-1" /><span><b>Editor</b><small>Default agent, not connected</small></span><button className="icon-button" aria-label="Copy editor command" onClick={() => copy('editor')}><Icon name={copied === 'editor' ? 'check' : 'copy'} /></button></li>}
        </ul>
        <details className="add">
          <summary><Icon name="plus" />Add another agent</summary>
          <div className="segmented">{(['claude', 'codex'] as const).map((a) => <button key={a} className={agent === a ? 'on' : ''} onClick={() => setAgent(a)}>{a === 'claude' ? 'Claude Code' : 'Codex'}</button>)}</div>
          <ul className="roster">{missing.map(([role, job]) => <li key={role}><Face who={role} /><span><b>{cap(role)}</b><small>{running && needed.has(role) ? 'Needed: ' : ''}{job}</small></span><button className="icon-button" title={`Copy the command that starts a ${role}`} aria-label={`Copy ${role} command`} onClick={() => copy(role)}><Icon name={copied === role ? 'check' : 'copy'} /></button></li>)}</ul>
          <small>Copy, paste in a new terminal, press Enter.</small>
        </details>
        {extras && !running && <button className="link stop" onClick={() => onCrew({ action: 'dismiss' })}>Dismiss extra agents</button>}
      </section>

      {crew.tasks.length > 0 && <details className="progress" key={running ? 'running' : 'rest'} open={running}>
        <summary><h4>Progress<small>{done} of {total} done {running ? '' : '· show'}</small></h4></summary>
        <div className="bar" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}><i style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
        <ol className="steps">{inOrder(crew.tasks).map((t, i) => {
          const state = t.status === 'open' ? (t.ready ? 'Ready' : 'Waiting') : t.status === 'review' ? 'Your approval' : cap(t.status);
          const head = <><i>{t.status === 'done' ? <Icon name="check" /> : i + 1}</i><span><b>{t.title.replace('Your request: ', '')}</b><small>{t.assignee ? nameOf(t.assignee) : cap(t.role)} · {state}{t.rounds ? ` · round ${t.rounds + 1}` : ''}</small></span></>;
          if (t.status === 'done') return <li key={t.id} className="done"><details><summary>{head}</summary><div className="said"><Markdown text={t.summary || 'No summary.'} /></div></details></li>;
          return (
            <li key={t.id} className={t.status}>
              <div className="head">{head}</div>
              {t.notes && <p>Rework: {t.notes}</p>}
              {t.status === 'working' && <button className="link" onClick={() => onCrew({ action: 'release', task: t.id })}>Take it back from this agent</button>}
              {t.status === 'review' && <>
                <div className="review"><Markdown text={t.document || t.summary} /></div>
                {t.document && <button className="link" onClick={() => setReading(`approval-${t.id}`)}>Read full page</button>}
                <textarea rows={2} aria-label="Notes for rework" placeholder="Notes, if it needs another round" value={notes} onChange={(e) => setNotes(e.target.value)} />
                <div className="decide">
                  <button className="primary" onClick={() => onCrew({ action: 'approve', task: t.id })}>Approve</button>
                  <button className="pill" onClick={() => { onCrew({ action: 'reject', task: t.id, notes }); setNotes(''); }}>Send back</button>
                </div>
              </>}
            </li>
          );
        })}</ol>
        {running && <button className="link stop" onClick={() => onCrew({ action: 'cancel' })}>Stop production</button>}
      </details>}

      {!running && (!crew.tasks.length || fresh ? <div className="connection">
        <div className="state">New production</div>
        <textarea rows={3} aria-label="Video brief" placeholder="A 9 second launch video for our product. Calm, premium, dark." value={brief} onChange={(e) => setBrief(e.target.value)} />
        <div className="segmented">{PRESETS.map(([name, set]) => <button key={name} className={set.join() === roles.join() ? 'on' : ''} onClick={() => setRoles(set)}>{name}</button>)}</div>
        <div className="roles">{ROLES.map(([r]) => <label key={r} className="check"><input type="checkbox" disabled={r === 'editor'} checked={roles.includes(r)} onChange={() => setRoles(ROLES.map(([x]) => x).filter((x) => (x === r) !== roles.includes(x)))} />{cap(r)}</label>)}</div>
        <button className="primary block" disabled={!brief.trim() || !roles.length} onClick={() => { onCrew({ action: 'start', brief, roles }); setBrief(''); setFresh(false); }}>Start production</button>
      </div> : <button className="pill" id="new-production" onClick={() => setFresh(true)}><Icon name="plus" />New production</button>)}

      <References model={model} />

      {crew.documents.length > 0 && <section>
        <h4>What the crew wrote</h4>
        <ul className="roster">{crew.documents.map((d) => <li key={d.name}><button className="doc" data-doc={d.name} onClick={() => setReading(d.name)}><Icon name="file" /><span><b>{cap(d.name)}</b><small>{d.text.replace(/[#*_`>|-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)}</small></span></button></li>)}</ul>
      </section>}

      <HowItWorks />
      {reading && <Reader open={reading} onOpen={setReading} documents={[...crew.documents, ...crew.tasks.filter((t) => t.status === 'review' && t.document).map((t) => ({ name: `approval-${t.id}`, text: t.document! }))].filter((d) => reading.startsWith('approval') ? d.name === reading : !d.name.startsWith('approval'))} />}
    </div>
    </>
  );
}
