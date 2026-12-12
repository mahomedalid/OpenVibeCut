import { useEffect, useRef, useState } from 'react';
import { nameOf, seatOf } from '../server/names.ts';
import type { Entry, Model } from './api.ts';
import { Markdown } from './Markdown.tsx';
import { describe } from './plain.ts';
import { Face } from './Team.tsx';

type Welcome = {
  hasClip: boolean;
  connected: boolean;
  working: boolean;
  onEditAll(): void;
  onConnect(): void;
};

type Live = { working: boolean };

type Tone = 'wait' | 'busy' | 'done' | 'stopped';
type Item = { time: number } & (
  | { kind: 'you'; text: string; element?: string; tone: Tone }
  | { kind: 'agent'; who: string; name: string; model?: string; text: string; element?: string; done?: boolean }
  | { kind: 'edit'; entry: Entry }
);

type ThreadBlock = Item | { kind: 'steps'; time: number; steps: Item[] };

const when = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const reply = (text: string) => ({ text: text.replace(/^done:?\s*/i, ''), done: /^done\b/i.test(text) });

function conversation(model: Model): Item[] {
  const items: Item[] = [];
  for (const r of model.asked) {
    const done = model.notes.some((n) => n.time > r.time && /^done\b/i.test(n.message));
    items.push({
      time: r.time, kind: 'you', text: r.message, element: r.element,
      tone: done ? 'done' : r.time <= (model.stopped ?? 0) ? 'stopped' : r.picked ? 'busy' : 'wait',
    });
  }
  for (const t of model.crew.tasks.filter((t) => t.request)) {
    const doer = t.assignee ?? t.target;
    const name = doer ? nameOf(doer) : `any ${t.role}`;
    const tone: Tone = t.status === 'done' ? 'done' : t.status === 'working' ? 'busy' : t.status === 'cancelled' ? 'stopped' : 'wait';
    items.push({ time: t.created, kind: 'you', text: t.brief.split('\nAbout element ')[0], tone });
    if (t.status === 'done' && t.summary) items.push({ time: t.updated, kind: 'agent', who: doer!, name, model: model.crew.members.find((m) => m.id === doer)?.agent, text: t.summary, done: true });
  }
  const by = (agent?: string, model?: string) => [agent, model].filter(Boolean).join(' · ') || undefined;
  for (const n of model.notes) { const seat = seatOf(model.crew.members, n.agent, n.by); items.push({ time: n.time, kind: 'agent', who: seat, name: nameOf(seat), model: by(n.agent, n.model), element: n.element, ...reply(n.message) }); }
  for (const a of model.crew.activity.filter((a) => a.kind === 'message' && a.who !== 'person' && a.to?.split(',').includes('person'))) items.push({ time: a.time, kind: 'agent', who: a.who, name: nameOf(a.who), model: a.name, text: a.text });
  for (const entry of model.history.filter((e) => e.author === 'agent')) items.push({ time: entry.time, kind: 'edit', entry });
  return items.sort((a, b) => a.time - b.time);
}

const question = (text: string) => { const m = /^ask:\s*([\s\S]*)$/i.exec(text); if (!m) return null; const [q, ...choices] = m[1].split('|').map((s) => s.trim()).filter(Boolean); return { q, choices }; };

const isStep = (item: Item) => item.kind === 'edit' || (item.kind === 'agent' && !item.done && !question(item.text));
function threadBlocks(items: Item[]): ThreadBlock[] {
  const out: ThreadBlock[] = [];
  for (const item of items) {
    const last = out[out.length - 1];
    if (!isStep(item)) out.push(item);
    else if (last?.kind === 'steps') last.steps.push(item);
    else out.push({ kind: 'steps', time: item.time, steps: [item] });
  }
  return out;
}

/** Each of your messages plus everything that followed until the next one. */
function sessions(blocks: ThreadBlock[]) {
  const out: { request?: Item & { kind: 'you' }; blocks: ThreadBlock[] }[] = [];
  let cur: { request?: Item & { kind: 'you' }; blocks: ThreadBlock[] } = { blocks: [] };
  for (const block of blocks) {
    if (block.kind === 'you') {
      if (cur.request || cur.blocks.length) out.push(cur);
      cur = { request: block, blocks: [] };
    } else cur.blocks.push(block);
  }
  if (cur.request || cur.blocks.length) out.push(cur);
  return out;
}

const statusWord: Record<Tone, string> = { wait: 'Queued', busy: 'In progress', done: 'Done', stopped: 'Stopped' };

function Question({ time, text, name, answered, onAnswer }: { time: number; text: string; name: string; answered: boolean; onAnswer(reply: string): void }) {
  const [replyText, setReplyText] = useState('');
  const ask = question(text)!;
  return (
    <div className={`line message to-you ask-card${answered ? ' answered' : ''}`} role="group" aria-label="Your agent asks">
      <Face who="agent" name={name} />
      <div>
        <small><b>{name}</b> · Question · {when(time)}</small>
        <div className="body"><Markdown text={ask.q} /></div>
        {!answered && <>
          {ask.choices.length > 0 && <div className="chat-choices">{ask.choices.map((c) => <button key={c} type="button" className="pill" onClick={() => onAnswer(`Answer to "${ask.q}": ${c}`)}>{c}</button>)}</div>}
          <textarea rows={2} aria-label="Your answer" placeholder="Your answer" value={replyText} onChange={(e) => setReplyText(e.target.value)} />
          <button type="button" className="primary" disabled={!replyText.trim()} onClick={() => { onAnswer(`Answer to "${ask.q}": ${replyText.trim()}`); setReplyText(''); }}>Send answer</button>
        </>}
      </div>
    </div>
  );
}

function StepList({ steps, open, onToggle, onSelect, onShow, onRestore }: {
  steps: Item[]; open: boolean; onToggle(): void;
  onSelect(id: string): void; onShow(entry: Entry): void; onRestore(n: number): void;
}) {
  const agents = steps.flatMap((s) => (s.kind === 'agent' ? [s] : []));
  const name = agents[agents.length - 1]?.name ?? 'Agent';
  const shown = open ? steps : steps.slice(-2);
  return (
    <div className="how agent-steps">
      <ol aria-label={`${name}, ${steps.length} update${steps.length === 1 ? '' : 's'}`}>
        {shown.map((s, i) => (
          <li key={i}>
            {s.kind === 'edit' ? (
              <>
                <button type="button" className="link" onClick={() => onShow(s.entry)}>{describe(s.entry)}</button>
                <button type="button" className="link" onClick={() => onRestore(s.entry.n)}>Restore</button>
              </>
            ) : s.kind === 'agent' ? (
              <button type="button" className="link" onClick={() => s.element && onSelect(s.element)}>{s.text}</button>
            ) : null}
            <time>{when(s.time)}</time>
          </li>
        ))}
      </ol>
      {steps.length > 2 && <button type="button" className="link agent-steps-more" onClick={onToggle}>{open ? 'Show less' : `Show all ${steps.length}`}</button>}
    </div>
  );
}

function renderBlock(
  block: ThreadBlock, i: number,
  opts: { open: boolean; onToggle(): void; lastYou(after: number): boolean; onSelect(id: string): void; onShow(e: Entry): void; onRestore(n: number): void; onAnswer(m: string): void },
) {
  if (block.kind === 'steps') {
    return <StepList key={i} steps={block.steps} open={opts.open} onToggle={opts.onToggle} onSelect={opts.onSelect} onShow={opts.onShow} onRestore={opts.onRestore} />;
  }
  if (block.kind === 'agent' && question(block.text)) {
    return <Question key={i} time={block.time} text={block.text} name={block.name} answered={opts.lastYou(block.time)} onAnswer={opts.onAnswer} />;
  }
  if (block.kind === 'agent' && block.done) {
    return (
      <div key={i} className="line message to-you" onClick={() => block.element && opts.onSelect(block.element)}>
        <Face who="agent" name={block.name} />
        <div>
          <small><b>{block.name}</b>{block.model ? <> · {block.model}</> : null} · {when(block.time)}</small>
          <div className="body"><Markdown text={block.text} /></div>
        </div>
      </div>
    );
  }
  if (block.kind === 'agent') {
    return (
      <div key={i} className="line note" onClick={() => block.element && opts.onSelect(block.element)}>
        <Face who="agent" name={block.name} />
        <div>
          <small><b>{block.name}</b> · {when(block.time)}</small>
          <div className="body"><Markdown text={block.text} /></div>
        </div>
      </div>
    );
  }
  return null;
}

export function AgentChat({ model, onSelect, onShow, onRestore, onAnswer, welcome, live }: {
  model: Model; onSelect(id: string): void; onShow(entry: Entry): void; onRestore(n: number): void; onAnswer(message: string): void;
  welcome?: Welcome; live?: Live;
}) {
  const items = conversation(model);
  const blocks = threadBlocks(items);
  const groups = sessions(blocks);
  const lastYou = (after: number) => after <= (model.stopped ?? 0) || items.some((x) => x.kind === 'you' && x.time > after);
  const thread = useRef<HTMLDivElement>(null);
  const followThread = useRef(true);
  const [openSteps, setOpenSteps] = useState<number | null>(null);
  const flatIndex = (g: number, b: number) => groups.slice(0, g).reduce((n, s) => n + s.blocks.length, 0) + b;
  const lastStepKey = (() => {
    let k = -1;
    groups.forEach((g, gi) => g.blocks.forEach((b, bi) => { if (b.kind === 'steps') k = flatIndex(gi, bi); }));
    return k;
  })();
  useEffect(() => { if (live?.working && lastStepKey >= 0) setOpenSteps(lastStepKey); }, [live?.working, lastStepKey]);
  useEffect(() => {
    if (followThread.current && thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [items.length, openSteps]);

  return (
    <div className="scroll talk agent-talk" ref={thread} onScroll={(event) => {
      const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
      followThread.current = scrollHeight - scrollTop - clientHeight < 48;
    }}>
      {welcome && !items.length && (
        <p className="tab-note">
          {welcome.hasClip ? 'Type below or run a full edit from the Edit tab.' : 'Add a clip, then tell your agent what to change.'}
          {welcome.hasClip && welcome.connected && <> <button type="button" className="link" disabled={welcome.working} onClick={welcome.onEditAll}>Full edit</button></>}
          {welcome.hasClip && !welcome.connected && <> <button type="button" className="link" onClick={welcome.onConnect}>Connect</button></>}
          {model.home && <> <a className="link" href="/#skills">What your agent can do</a></>}
        </p>
      )}
      {!items.length && !welcome && <p className="empty">No messages yet.</p>}
      {groups.map((group, gi) => (
        <section key={gi} className="chat-block">
          {group.request && (
            <div className="mine">
              <small>You · {when(group.request.time)}</small>
              <p>{group.request.text}</p>
              <span className={`status ${group.request.tone}`}><i aria-hidden />{statusWord[group.request.tone]}</span>
            </div>
          )}
          {group.blocks.map((block, bi) => renderBlock(block, flatIndex(gi, bi), {
            open: openSteps === flatIndex(gi, bi),
            onToggle: () => setOpenSteps(openSteps === flatIndex(gi, bi) ? null : flatIndex(gi, bi)),
            lastYou, onSelect, onShow, onRestore, onAnswer,
          }))}
        </section>
      ))}
    </div>
  );
}