import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clipName } from './plain.ts';
import type { Effect } from '../effects/catalogue.ts';
import { EffectMenu, matching, matchingSkills, SkillMenu } from './EffectMenu.tsx';
import { slashAt, type Skill } from '../core/skills.ts';
import type { Profile, Still } from './effectsLab.ts';
import { find, label, post, upload, type Entry, type Model } from './api.ts';
import { AgentChat } from './AgentChat.tsx';
import { Icon, type IconName } from './icons.tsx';
import { online, usePoll, type Agent } from './StudyView.tsx';
import { PROMPT_LIMIT } from '../core/limits.ts';

type Pass = 'cuts' | 'captions' | 'camera' | 'motion' | 'sound';
export type Tab = 'chat' | 'edit';

/** The five things that make an edit, with how much of each is on the timeline now. */
function passes(model: Model): { id: Pass; name: string; icon: IconName; count: number; unit: string }[] {
  const panel = (name: string) => model.panels.find((p) => p.name === name)?.clips ?? [];
  return [
    { id: 'cuts', name: 'Cuts', icon: 'cut', count: panel('cut').filter((c) => c.footage).length, unit: 'shot' },
    { id: 'captions', name: 'Captions', icon: 'text', count: panel('captions').length, unit: 'caption' },
    { id: 'camera', name: 'Camera', icon: 'camera', count: model.panels.flatMap((p) => p.clips).filter((c) => c.move && c.move !== 'static').length, unit: 'move' },
    { id: 'motion', name: 'Graphics', icon: 'sparkles', count: panel('motion').length + panel('effects').length, unit: 'graphic' },
    { id: 'sound', name: 'Sound', icon: 'music', count: model.sounds.length + (model.audio ? 1 : 0), unit: 'sound' },
  ];
}

interface Props {
  model: Model; selected: string | null; onClear(): void;
  /** The settings of what is selected, shown under Edit. */
  settings: ReactNode; tab: Tab; onTab(tab: Tab): void; onSelect(id: string): void; onShow(entry: Entry): void; onRestore(n: number): void;
  onAsk(message: string): void; onEdit(passes: Pass[]): void; fail(message: string): void; onConnect(): void;
  /** Counts presses of "/" outside the box. */
  slash: number; still: Still | null; cutting: boolean; photo: HTMLImageElement | null; profile: Profile | null; pinned: boolean; onPreview(effect: Effect | null, colour?: string | null): void; onEffect(effect: Effect, colour?: string | null): void; onClearPin(): void;
}

/** Where the person directs: one button for the whole edit, a row for each part, and a conversation. */
export function Director(props: Props) {
  const { model, selected } = props;
  const [message, setMessage] = useState('');
  const agent = usePoll<Agent>('/api/agent', 2000);
  const working = model.presence.state === 'working';
  const connected = working || model.presence.state === 'listening' || (!!agent && online(agent));
  const hasClip = model.library.some((f) => f.kind === 'video');
  const ready = connected && hasClip && !working;
  // Nothing said yet: one button gets a first edit going.
  const fresh = !model.asked.length && !model.notes.length && !model.crew.tasks.length;
  const found = find(model, selected);
  const name = !found ? '' : found.element ? label(found.panel, selected!) : clipName(model, found.panel, found.clip);
  const [active, setActive] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  // The "/" being typed can be anywhere in the message, so it is read from where the caret is.
  const [caret, setCaret] = useState(0);
  const [dismissed, setDismissed] = useState(-1);
  const typed = slashAt(message, caret);
  // Whether the command is the whole message: then picking an effect adds it at once, otherwise it joins the sentence.
  const alone = !!typed && !message.slice(0, typed.start).trim() && !message.slice(typed.end).trim();
  const skills = typed && !typed.scope ? matchingSkills(typed.query) : [];
  const choices = typed && !skills.length ? matching(typed) : [];
  const menu = !!typed && typed.start !== dismissed && (alone || skills.length > 0 || choices.length > 0);
  const fx = menu && !skills.length;
  const count = skills.length || choices.length;
  const at = Math.max(0, Math.min(active, count - 1));
  // The colour picked for backgrounds, kept while the menu is open; none means each keeps its own.
  const [colour, setColour] = useState<string | null>(null);
  useEffect(() => { if (!menu) setColour(null); }, [menu]);
  useEffect(() => { if (!typed) setDismissed(-1); }, [!typed]);
  const chosen = fx ? choices[at] ?? null : null;
  const tint = chosen?.group === 'Backgrounds' ? colour : null;
  useEffect(() => { props.onPreview(chosen, tint); }, [chosen?.id, tint]);
  useEffect(() => () => props.onPreview(null), []);
  /** Puts text in place of start..end and leaves the caret after it. */
  const write = (text: string, start: number, end: number) => {
    const before = message.slice(0, start), space = before && !/\s$/.test(before) ? ' ' : '';
    const next = before + space + text + message.slice(end), to = before.length + space.length + text.length;
    setMessage(next); setCaret(to); setActive(0); setDismissed(-1);
    requestAnimationFrame(() => { field.current?.focus(); field.current?.setSelectionRange(to, to); });
  };
  /** Opens the menu on a command, replacing the one being typed or adding it where the caret is. */
  const open = (scope: 'efx' | 'bg' | null) => write(scope ? `/${scope} ` : '/', typed?.start ?? caret, typed?.end ?? caret);
  useEffect(() => { if (props.slash) open(null); }, [props.slash]);
  const pickSkill = (skill: Skill) => write(`/${skill.command} `, typed!.start, typed!.end);
  const pickEffect = (effect: Effect) => {
    const wanted = effect.group === 'Backgrounds' ? colour : null;
    if (!alone) return write(`/${effect.group === 'Backgrounds' ? 'bg' : 'efx'}:${effect.id}${wanted ? `:${wanted}` : ''} `, typed!.start, typed!.end);
    setMessage(''); setCaret(0); props.onEffect(effect, wanted); field.current?.blur();
  };
  const pick = () => { if (skills.length) pickSkill(skills[at]); else if (chosen) pickEffect(chosen); };
  const send = () => { if (message.trim()) { props.onAsk(message.trim()); setMessage(''); setCaret(0); props.onTab('chat'); } };
  // A question waiting in the conversation is flagged while the person is under Edit.
  const asking = /^ask:/i.test(model.presence.step ?? '');
  const step = model.presence.step?.replace(/^ask:\s*([^|]*).*$/is, 'Asking you: $1');
  // A message nobody has taken yet. After a while the person is told what to do about it.
  const pending = model.asked.filter((r) => !r.picked && r.time > (model.stopped ?? 0));
  const unheard = pending.length > 0 && agent?.state !== 'listening' && Date.now() - pending[0].time > 15_000;
  const stop = () => void post('/api/stop').catch((e) => props.fail(e.message));
  const passList = passes(model);
  const passesDone = passList.filter((p) => p.count > 0).length;

  return (
    <aside className={`agent-panel${menu ? ' choosing' : ''}`} aria-label="Agent">
      <div className="tabs" role="tablist" aria-label="Agent workspace" onKeyDown={(event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        const next = event.key === "Home" ? "chat" : event.key === "End" ? "edit" : props.tab === "chat" ? "edit" : "chat";
        props.onTab(next);
        event.currentTarget.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus();
      }}>
        {([['chat', 'Chat', asking && props.tab !== 'chat'], ['edit', 'Edit', !!found]] as const).map(([id, title, dot]) => <button type="button" role="tab" key={id} data-tab={id} tabIndex={props.tab === id ? 0 : -1} aria-selected={props.tab === id} onClick={() => props.onTab(id)}><Icon name={id === "chat" ? "sparkles" : "view"} />{title}{dot && <i aria-hidden="true" />}</button>)}
      </div>
      {props.tab === "chat" && <div className="under" role="status" data-connection={working ? 'working' : connected ? 'on' : 'off'}>
        <span className="under__label">{working && step ? step : working ? `${model.presence.agent ?? 'Agent'} is editing` : connected ? `Listening · ${model.presence.agent ?? agent?.agent ?? 'Agent'}` : 'Agent disconnected'}{pending.length > 0 && ` · ${pending.length} queued`}</span>
        {working && <i className="spin" />}
        {!working && !connected && <button type="button" className="connect-now" onClick={props.onConnect}>Connect</button>}
        {(working || asking || pending.length > 0) && <button type="button" className="link stop-job" onClick={stop}>Stop</button>}
      </div>}
      {props.tab === "chat" && unheard && agent && <p className="unheard" role="alert">{agent.state === 'working' ? 'Waiting behind the current job. If your agent has stopped, send it this:' : 'Your agent is not watching, so this is still queued. Send it this:'} <code>{agent.connect}</code></p>}
      {props.tab === 'edit' ? (found && props.settings ? <div className="adjust">{props.settings}</div> : model.motionProject ? (
        <div className="edit-lab">
          <h2 className="edit-lab__title">Motion graphics</h2>
          <p className="motion-edit-note">Select a scene or layer on the timeline to inspect it. Use Chat to direct the agent or request revisions.</p>
        </div>
      ) : (() => {
        const list = passList;
        const done = passesDone;
        return (
          <div className="edit-lab">
            <div className="edit-lab__head">
              <h2 className="edit-lab__title">Edit passes</h2>
              <span className="edit-lab__meta">{done}/{list.length} on timeline</span>
            </div>
            {!ready && <div className="edit-lab__notice"><span>{!hasClip ? "Add footage to start editing." : working ? "Your agent is working on this video." : "Connect an agent to run edit passes."}</span>{hasClip && !connected && !working && <button type="button" className="link" onClick={props.onConnect}>Connect</button>}</div>}
            {hasClip && (
              <button type="button" className="edit-lab__all" disabled={!ready} title={ready ? undefined : 'Connect your agent first'} onClick={() => { props.onEdit([]); props.onTab('chat'); }}>
                <Icon name="wand" />Run full edit
              </button>
            )}
            <ul className="edit-pass-list">
              {list.map((p) => (
                <li key={p.id} className="edit-pass" data-pass={p.id} data-state={p.count ? 'ready' : 'empty'}>
                  <span className="edit-pass__icon" aria-hidden><Icon name={p.icon} /></span>
                  <div className="edit-pass__copy">
                    <span className="edit-pass__name">{p.name}</span>
                    <span className="edit-pass__stat">{p.count ? `${p.count} ${p.unit}${p.count > 1 ? 's' : ''}` : 'Not on timeline'}</span>
                  </div>
                  <button type="button" className="edit-pass__run" disabled={!ready} title={ready ? undefined : 'Connect your agent first'} onClick={() => { props.onEdit([p.id]); props.onTab('chat'); }}>
                    {p.count ? 'Redo' : 'Run'}
                  </button>
                </li>
              ))}
            </ul>
            <p className="edit-lab__hint">Select a clip or caption on the timeline to adjust it here.</p>
          </div>
        );
      })()) : (
        <AgentChat
          model={model}
          onSelect={props.onSelect}
          onShow={props.onShow}
          onRestore={props.onRestore}
          onAnswer={props.onAsk}
          welcome={fresh ? { hasClip, connected, working, onEditAll: () => props.onEdit([]), onConnect: props.onConnect } : undefined}
          live={{ working }}
        />
      )}
      {menu && (skills.length ? <SkillMenu list={skills} active={at} onScope={open} onHover={setActive} onPick={pickSkill} />
        : <EffectMenu list={choices} active={at} still={props.still} cutting={props.cutting} profile={props.profile} photo={props.photo} pinned={props.pinned} scope={typed!.scope} colour={colour} onColour={setColour} onScope={open} onHover={setActive} onPick={pickEffect} onClearPin={props.onClearPin} />)}
      {props.tab === "edit" && !menu ? <button type="button" className="edit-chat-link" onClick={() => { props.onTab("chat"); requestAnimationFrame(() => field.current?.focus()); }}>
        <Icon name="sparkles" />{found ? "Ask about this selection" : "Ask the agent"}<Icon name="next" />
      </button> : <>{!menu && <div className="asks">
        {([[null, '', 'Skills'], ['efx', 'efx', 'Effects'], ['bg', 'bg', 'Backgrounds']] as const).map(([scope, word, name]) => <button key={name} type="button" onClick={() => open(scope)}><b>/{word}</b> {name}</button>)}
      </div>}<div className="askbox">
        {found && <div className="context">
          <span className="about" title={name}>About {name}</span>
          <button type="button" className="icon-button" aria-label="Clear selection" onClick={props.onClear}><Icon name="close" /></button>
        </div>}
        <textarea ref={field} id="ask-field" rows={2} maxLength={PROMPT_LIMIT} aria-label="Ask for a change. Type / for skills, effects and backgrounds" placeholder={found ? 'Ask about this, / for skills' : 'Ask for a change, / for skills'} value={message} onChange={(e) => { setMessage(e.target.value); setCaret(e.target.selectionStart); setActive(0); }} onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onKeyDown={(e) => {
            // Up and down move by a row of pictures (as many as the panel is wide), left and right by one.
            const grid = e.currentTarget.closest('.agent-panel')?.querySelector('.fx-grid');
            const row = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 2;
            // The skills are one column, so left and right stay with the text.
            const steps: Record<string, number> = fx ? { ArrowDown: row, ArrowUp: -row, ArrowRight: 1, ArrowLeft: -1 } : { ArrowDown: 1, ArrowUp: -1 };
            const step = steps[e.key];
            if (menu && step) { e.preventDefault(); return setActive(Math.max(0, Math.min(count - 1, at + step))); }
            if (menu && e.key === 'Escape') { e.preventDefault(); if (alone) { setCaret(0); return setMessage(''); } return setDismissed(typed!.start); }
            if (menu && e.key === 'Tab' && count) { e.preventDefault(); return pick(); }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (menu) pick(); else send(); }
          }} />
        {message.length > PROMPT_LIMIT * 0.8 && <small className="ask-count" role="status">{message.length.toLocaleString()} / {PROMPT_LIMIT.toLocaleString()}{message.length >= PROMPT_LIMIT && ' · limit reached'}</small>}
        <div className="foot">
          <button type="button" className="icon-button" aria-label="Add a reference file" title="Add a reference for your agent" onClick={() => {
            const input = Object.assign(document.createElement('input'), { type: 'file' });
            input.onchange = () => { const f = input.files?.[0]; if (f) void upload(f, 'references').then(() => props.fail(`${f.name} added for your agent.`), (e) => props.fail(e.message)); };
            input.click();
          }}><Icon name="attach" /></button>
          <button type="button" className="send" aria-label="Send to agent" onClick={send} disabled={!message.trim()}><Icon name="send" /></button>
        </div>
      </div></>}
    </aside>
  );
}
