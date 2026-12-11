import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from './icons.tsx';

type Choice = 'system' | 'dark' | 'light';
const KEY = 'openvibecut-theme';
const OPTIONS: [Choice, string, IconName][] = [['system', 'System', 'system'], ['dark', 'Dark', 'moon'], ['light', 'Light', 'sun']];
const lightSystem = matchMedia('(prefers-color-scheme: light)');
const saved = (): Choice => OPTIONS.find(([id]) => id === localStorage.getItem(KEY))?.[0] ?? 'dark';
const apply = () => {
  const choice = saved();
  document.documentElement.dataset.theme = choice === 'system' ? (lightSystem.matches ? 'light' : 'dark') : choice;
};

/** Called once, before anything is drawn. "System" keeps following the computer afterwards. */
export const startTheme = () => { apply(); lightSystem.addEventListener('change', apply); };

/** System, dark or light. In the sidebar all three show, switched like the editor's tabs; elsewhere one icon opens them. */
export function ThemeMenu({ row }: { row?: boolean }) {
  const [choice, setChoice] = useState(saved);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [, name, icon] = OPTIONS.find(([id]) => id === choice)!;
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', escape);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', escape); };
  }, [open]);
  const pick = (next: Choice) => { localStorage.setItem(KEY, next); apply(); setChoice(next); setOpen(false); };
  if (row) return (
    <div className="theme-tabs" role="group" aria-label="Theme">
      {OPTIONS.map(([id, text, mark]) => <button type="button" key={id} data-theme-choice={id} aria-pressed={choice === id} aria-label={text} title={`Theme: ${text}`} onClick={() => pick(id)}><Icon name={mark} /></button>)}
    </div>
  );
  return (
    <div className="theme-menu" ref={box}>
      <button type="button" className="icon-button" aria-haspopup="true" aria-expanded={open} aria-label={`Theme: ${name}`} title={`Theme: ${name}`} onClick={() => setOpen(!open)}>
        <Icon name={icon} />
      </button>
      {open && <div className="theme-menu__list" role="group" aria-label="Theme">
        {OPTIONS.map(([id, text, mark]) => <button type="button" key={id} data-theme-choice={id} aria-pressed={choice === id} onClick={() => pick(id)}><Icon name={mark} /><span>{text}</span>{choice === id && <Icon name="check" />}</button>)}
      </div>}
    </div>
  );
}
