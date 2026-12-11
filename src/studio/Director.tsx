import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clipName } from './plain.ts';
import type { Effect } from '../effects/catalogue.ts';
import { command, EffectMenu, matching } from './EffectMenu.tsx';
import type { Profile, Still } from './effectsLab.ts';
import { find, label, upload, type Entry, type Model } from './api.ts';
import { AgentChat } from './AgentChat.tsx';
import { Icon, type IconName } from './icons.tsx';
import { online, usePoll, type Agent } from './StudyView.tsx';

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
  const menu = message.startsWith('/');
  const typed = command(message);
  const choices = menu ? matching(typed) : [];
  // The colour picked for backgrounds, kept while the menu is open; none means each keeps its own.
  const [colour, setColour] = useState<string | null>(null);
  useEffect(() => { if (!menu) setColour(null); }, [menu]);
  const chosen = choices[Math.min(active, choices.length - 1)] ?? null;
  const tint = chosen?.group === 'Backgrounds' ? colour : null;
  useEffect(() => { props.onPreview(menu ? chosen : null, tint); }, [menu, chosen?.id, tint]);
  useEffect(() => () => props.onPreview(null), []);
  useEffect(() => { if (props.slash) { setMessage('/'); setActive(0); field.current?.focus(); } }, [props.slash]);
  const pickEffect = (effect: Effect) => { setMessage(''); props.onEffect(effect, effect.group === 'Backgrounds' ? colour : null); field.current?.blur(); };
  const send = () => { if (message.trim()) { props.onAsk(message.trim()); setMessage(''); props.onTab('chat'); } };
  // A question waiting in the conversation is flagged while the person is under Edit.
  const asking = /^ask:/i.test(model.presence.step ?? '');
  const step = model.presence.step?.replace(/^ask:\s*([^|]*).*$/is, 'Asking you: $1');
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
      {props.tab === "chat" && (working || !connected) && <div className="under" data-connection={props.tab === 'chat' ? (working ? 'working' : connected ? 'on' : 'off') : undefined}>
        <span className="under__label">{working && step ? step : working ? `${model.presence.agent ?? 'Agent'} is editing` : connected ? `Listening · ${model.presence.agent ?? agent?.agent ?? 'Agent'}` : 'Agent disconnected'}</span>
        {props.tab === 'chat' && working ? <i className="spin" /> : props.tab === 'chat' && !connected && !working ? <button type="button" className="connect-now" onClick={props.onConnect}>Connect</button> : null}
      </div>}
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
      {menu && <EffectMenu list={choices} active={Math.min(active, choices.length - 1)} still={props.still} cutting={props.cutting} profile={props.profile} photo={props.photo} pinned={props.pinned} scope={typed.scope} colour={colour} onColour={setColour} onScope={(s) => { setMessage(`/${s} `); setActive(0); field.current?.focus(); }} onHover={setActive} onPick={pickEffect} onClearPin={props.onClearPin} />}
      {props.tab === "edit" && !menu ? <button type="button" className="edit-chat-link" onClick={() => { props.onTab("chat"); requestAnimationFrame(() => field.current?.focus()); }}>
        <Icon name="sparkles" />{found ? "Ask about this selection" : "Ask the agent"}<Icon name="next" />
      </button> : <>{!menu && <div className="asks">
        {([['efx', 'Effects'], ['bg', 'Backgrounds']] as const).map(([scope, name]) => <button key={scope} type="button" onClick={() => { setMessage(`/${scope} `); setActive(0); field.current?.focus(); }}><b>/{scope}</b> {name}</button>)}
      </div>}<div className="askbox">
        {found && <div className="context">
          <span className="about" title={name}>About {name}</span>
          <button type="button" className="icon-button" aria-label="Clear selection" onClick={props.onClear}><Icon name="close" /></button>
        </div>}
        <textarea ref={field} id="ask-field" rows={2} aria-label="Ask for a change, /efx for effects or /bg for backgrounds" placeholder={found ? 'Ask about this, /efx or /bg' : 'Ask for a change, /efx or /bg'} value={message} onChange={(e) => { setMessage(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            // Up and down move by a row of pictures (as many as the panel is wide), left and right by one.
            const grid = e.currentTarget.closest('.agent-panel')?.querySelector('.fx-grid');
            const row = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 2;
            const step = { ArrowDown: row, ArrowUp: -row, ArrowRight: 1, ArrowLeft: -1 }[e.key];
            if (menu && step) { e.preventDefault(); return setActive((a) => Math.max(0, Math.min(choices.length - 1, Math.min(a, choices.length - 1) + step))); }
            if (menu && e.key === 'Escape') { e.preventDefault(); return setMessage(''); }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (menu) { if (chosen) pickEffect(chosen); } else send(); }
          }} />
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
