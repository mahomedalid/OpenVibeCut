import { useEffect, useRef, useState } from 'react';
import type { ProjectCard } from '../server/hub.ts';
import type { Role } from '../server/crew.ts';
import { Icon } from './icons.tsx';
import { KINDS, PROMPT, startCommand, type AgentKind } from './starters.ts';

export interface Waiting { name: string; roles: Role[] }

export function Copy({ text, label, id }: { text: string; label: string; id?: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="pill" id={id} onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); })}><Icon name={done ? 'check' : 'copy'} />{done ? 'Copied' : label}</button>;
}

/** The project exists and the request is queued: this is how your agent gets to it. */
export function Handoff({ waiting, folder, cli, project, onClose }: { waiting: Waiting; folder: string; cli: string; project?: ProjectCard; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<AgentKind>(() => (localStorage.getItem('agent') as AgentKind) || 'Claude Code');
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => localStorage.setItem('agent', kind), [kind]);
  const directory = `${folder}/${waiting.name}`;
  const others = waiting.roles.filter((r) => r !== 'editor');
  const commands = [
    { title: waiting.roles.length ? 'Your editor, in one terminal' : 'Paste in your terminal', text: startCommand(kind, directory, `read AGENTS.md, then ${PROMPT}`) },
    ...(others.length ? [{ title: 'The rest of the crew, in another terminal', text: startCommand(kind, directory, `read AGENTS.md, join the video crew: run node '${cli}' crew . join --role ${others.join(',')} --model '<your model>' and follow what it prints, until I dismiss the crew`) }] : []),
  ];
  const agents = project?.agents ?? [];
  return (
    <dialog className="sheet handoff" ref={dialog} onClose={onClose}>
      <header><div><h2>Connect your agent</h2><p><b>{waiting.name}</b> is made and your prompt is waiting for it.</p></div><button className="icon-button" aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" /></button></header>
      <div className="segmented" role="group" aria-label="Your agent">{KINDS.map((k) => <button key={k} data-agent={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k}</button>)}</div>
      {commands.map((c, i) => <div className="command" key={c.title}><h4>{c.title}</h4><pre tabIndex={0}>{c.text}</pre><Copy id={`copy-command-${i}`} text={c.text} label="Copy" /></div>)}
      <div className={`arrival${agents.length ? ' here' : ''}`} role="status"><i />{agents.length ? `${[...new Set(agents.map((a) => a.name))].join(', ')} connected` : 'Waiting for your agent to connect'}</div>
      <footer><span>It runs on your own subscription. Watch every change land in the editor.</span><a className="primary" id="open-editor" href={`/p/${waiting.name}/${waiting.roles.length ? '#crew' : '#agent'}`}>Open editor</a></footer>
    </dialog>
  );
}
