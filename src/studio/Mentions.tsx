import { useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from 'react';
import { nameOf } from '../server/names.ts';
import type { Member } from './api.ts';

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> & { value: string; members: Member[]; onText(text: string): void; onSend(): void };

/** A message box that offers the connected agents as soon as "@" is typed. */
export function Mentions({ value, members, onText, onSend, ...rest }: Props) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [index, setIndex] = useState(0);
  const [closed, setClosed] = useState(false);
  // Put the cursor after an inserted name in the same frame, before the next keystroke lands.
  const place = useRef<number | null>(null);
  useLayoutEffect(() => { if (place.current !== null) { field.current?.focus(); field.current?.setSelectionRange(place.current, place.current); place.current = null; } });
  const typed = /(?:^|\s)@([\w-]*)$/.exec(value.slice(0, caret))?.[1];
  const online = members.filter((m) => m.online);
  const roles = [...new Set(online.flatMap((m) => m.roles))].filter((r) => online.filter((m) => m.roles.includes(r)).length > 1);
  const everyone = online.length ? [
    ...online.map((m) => ({ handle: m.id, label: nameOf(m.id), note: `${m.agent} · ${m.task === null ? 'free' : 'busy'}` })),
    ...roles.map((r) => ({ handle: r, label: `Any ${r}`, note: 'First one free' })),
    { handle: 'all', label: 'Everyone', note: 'Tell all, assign nobody' },
  ] : [];
  const asking = typed !== undefined && !closed;
  const options = asking ? everyone.filter((o) => o.handle.startsWith(typed.toLowerCase()) || o.label.toLowerCase().startsWith(typed.toLowerCase())) : [];
  const at = Math.min(index, options.length - 1);
  const pick = (handle: string) => {
    const head = value.slice(0, caret).replace(/@[\w-]*$/, `@${handle} `);
    place.current = head.length;
    onText(head + value.slice(caret).replace(/^ /, ''));
    setCaret(head.length);
  };
  return (
    <div className="mentions">
      {asking && !everyone.length && <ul><li className="nobody"><b>No agent connected</b><small>Connect the Editor: copy the start command in the Agent tab and run it in a terminal.</small></li></ul>}
      {options.length > 0 && <ul role="listbox" aria-label="Agents">{options.map((o, i) => (
        <li key={o.handle} role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); pick(o.handle); }}><b>{o.label}</b><small title={`@${o.handle}`}>{o.note}</small></li>
      ))}</ul>}
      <textarea {...rest} ref={field} value={value}
        onChange={(e) => { onText(e.target.value); setCaret(e.target.selectionStart); setIndex(0); setClosed(false); }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onKeyDown={(e) => {
          if (options.length) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); return setIndex((at + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length); }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); return pick(options[at].handle); }
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return setClosed(true); }
          }
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend(); }
        }} />
    </div>
  );
}
