import { useEffect, useRef, useState, type RefObject } from 'react';
import type { StageHandle } from './Stage.tsx';

interface Props {
  working: boolean; name: string; step?: string;
  /** What the agent says it is on. */
  element?: string;
  /** Its latest saved edit. */
  edit: { ids: string[]; at: number } | null;
  stage: RefObject<StageHandle | null>;
}

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
const middle = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const shown = (r: DOMRect | undefined) => (r && r.width && r.height && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight ? r : undefined);

/**
 * The agent's cursor over the whole editor. It moves only for something real: what a saved edit touched, or what the
 * agent says it is on, quicker when edits come quicker. In between it rests where it last worked.
 */
export function AgentCursor({ working, name, step, element, edit, stage }: Props) {
  const [at, setAt] = useState<{ x: number; y: number; travel: number; taps: number } | null>(null);
  const [recent, setRecent] = useState(false);
  const [resting, setResting] = useState(false);
  const queue = useRef<string[]>([]);
  const travel = useRef(600);
  const before = useRef(0);
  const active = working || recent;

  useEffect(() => {
    if (!edit) return;
    queue.current = edit.ids.length ? edit.ids.slice(0, 8) : [''];
    travel.current = clamp(((edit.at - before.current) / (queue.current.length + 1)) * 0.6, 140, 650);
    before.current = edit.at;
    setRecent(true);
    const id = setTimeout(() => setRecent(false), 5000);
    return () => clearTimeout(id);
  }, [edit]);
  useEffect(() => { if (element) queue.current.push(element); }, [element]);

  useEffect(() => {
    if (!active) { setAt(null); setResting(false); return; }
    const bar = (id: string) => shown(document.querySelector(`.timeline [data-id="${CSS.escape(id)}"]`)?.getBoundingClientRect());
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      const id = queue.current.shift();
      if (id === undefined) { setResting(true); timer = setTimeout(next, 150); return; }
      // Something with no place of its own, such as a change inside drawing code, is on the video.
      const box = (id ? shown(stage.current?.rect(id)) ?? bar(id) : undefined) ?? document.querySelector('.area .overlay')?.getBoundingClientRect();
      if (box) { const to = middle(box), ms = travel.current; setResting(false); setAt((now) => ({ ...to, travel: ms, taps: (now?.taps ?? 0) + 1 })); }
      timer = setTimeout(next, travel.current + 120);
    };
    next();
    return () => clearTimeout(timer);
  }, [active, element, edit, stage]);

  if (!at) return null;
  return (
    <div className={`agent-cursor${at.x > innerWidth - 260 ? ' flip' : ''}${resting && working ? ' resting' : ''}`} style={{ transform: `translate(${at.x}px, ${at.y}px)`, transitionDuration: `${at.travel}ms` }} aria-hidden>
      {at.taps > 0 && <i key={at.taps} style={{ animationDelay: `${at.travel}ms` }} />}
      <svg viewBox="0 0 16 16"><path d="M1 1l5 14 2.2-5.8L14 7z" /></svg>
      <span><b>{name}</b> {step || (resting && working ? 'is thinking…' : 'is editing')}</span>
    </div>
  );
}
