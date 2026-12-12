import { useEffect, useRef } from 'react';
import { EFFECTS, type Effect, type Group } from '../effects/catalogue.ts';
import { around, loadWorld, ownColour, sample, type Profile, type Still } from './effectsLab.ts';
import { Swatches } from './Swatches.tsx';
import { SKILLS, type Skill } from '../core/skills.ts';

export type Scope = 'efx' | 'bg' | null;
/** The ones whose name, group or description holds what was typed; names that match come first. */
export function matching({ scope, query }: { scope: Scope; query: string }) {
  const q = query.trim().toLowerCase();
  const found = EFFECTS.filter((e) => (!scope || (e.group === 'Backgrounds') === (scope === 'bg')) && (!q || `${e.name} ${e.group} ${e.line}`.toLowerCase().includes(q)));
  // Kept in their groups, which is the order the menu moves through.
  const rank = (e: Effect) => (q && e.name.toLowerCase().startsWith(q) ? 0 : 1);
  return found.sort((a, b) => (a.group === b.group ? rank(a) - rank(b) : 0));
}

/** Skills with a command, matched by the command or the name. */
export const matchingSkills = (query: string) => SKILLS.filter((s) => s.command && `${s.command} ${s.name}`.toLowerCase().includes(query.trim().toLowerCase()));

const TABS = [['', 'Skills'], ['efx', 'Effects'], ['bg', 'Backgrounds']] as const;
function Tabs({ on, onScope }: { on: '' | 'efx' | 'bg'; onScope(scope: Scope): void }) {
  return <div className="segmented">{TABS.map(([id, name]) => <button type="button" key={id} className={on === id ? 'on' : ''} title={`/${id}`} onMouseDown={(ev) => ev.preventDefault()} onClick={() => onScope(id || null)}>{name}</button>)}</div>;
}

/** The "/" menu before an effect is asked for: the skills, one line each. */
export function SkillMenu({ list, active, onScope, onHover, onPick }: { list: Skill[]; active: number; onScope(scope: Scope): void; onHover(i: number): void; onPick(s: Skill): void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [active]);
  return (
    <div className="fx-menu">
      <header className="ph"><Tabs on="" onScope={onScope} /></header>
      <div className="fx-list" role="listbox" aria-label="Skills" ref={box}>
        {list.map((s, i) => (
          <button type="button" key={s.command} className="skill-row" role="option" aria-selected={i === active} onMouseDown={(ev) => ev.preventDefault()} onMouseMove={() => i !== active && onHover(i)} onClick={() => onPick(s)}>
            <b>/{s.command}</b><span>{s.does}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The effect on your own frame. */
function Picture({ spec, still, profile, photo, playing, colour }: { playing: boolean; colour: string | null; spec: Effect; still: Still | null; profile: Profile | null; photo: HTMLImageElement | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const paint = () => {
      if (!live) return;
      const c = canvas.current!, g = c.getContext('2d')!, over = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height });
      sample(over, spec, spec.seconds * (spec.poster ?? 0.6), { still, profile, photo, colour });
      g.clearRect(0, 0, c.width, c.height);
      if (still) g.drawImage(still.base, 0, 0, c.width, c.height);
      g.drawImage(over, 0, 0);
    };
    // One per frame, so opening the menu stays smooth.
    const id = setTimeout(() => (spec.id === 'flight-map' ? void loadWorld().then(paint) : paint()), 16 * EFFECTS.indexOf(spec));
    return () => { live = false; clearTimeout(id); };
  }, [spec.id, still, photo, profile, colour]);
  // The highlighted background moves, since moving is what it is for.
  useEffect(() => {
    if (!playing || spec.group !== 'Backgrounds') return;
    const began = performance.now();
    let id = requestAnimationFrame(function step(now) {
      sample(canvas.current!, spec, (now - began) / 1000, { colour });
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [spec.id, playing, colour]);
  return <canvas ref={canvas} width={270} height={480} />;
}

interface Props { list: Effect[]; active: number; still: Still | null; cutting: boolean; profile: Profile | null; photo: HTMLImageElement | null; pinned: boolean; scope: Scope; colour: string | null; onScope(scope: Scope): void; onColour(colour: string | null): void; onHover(i: number): void; onPick(e: Effect): void; onClearPin(): void }

/** The "/" menu: every effect as a picture of itself, grouped. */
export function EffectMenu({ list, active, still, cutting, profile, photo, pinned, scope, colour, onScope, onColour, onHover, onPick, onClearPin }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [active]);
  const groups = [...new Set(list.map((e) => e.group))] as Group[];
  const chosen = list[active];
  return (
    <div className="fx-menu">
      <header className="ph">
        <Tabs on={scope ?? 'efx'} onScope={onScope} />
        <small>{chosen?.group === 'Backgrounds' ? '' : pinned ? <button type="button" className="link" onClick={onClearPin}>Reset position</button> : 'Click video to place'}</small>
      </header>
      {chosen?.group === 'Backgrounds' && <Swatches value={colour} own={ownColour(chosen.id)} onPick={onColour} onDraft={onColour} />}
      <div className="fx-list" role="listbox" aria-label="Effects" ref={box}>
        {groups.map((group) => (
          <div key={group} role="group" aria-label={group}>
            <h4>{group}</h4>
            <div className="fx-grid">
              {list.map((e, i) => e.group !== group ? null : (
                <button type="button" key={e.id} role="option" data-effect={e.id} aria-selected={i === active} onMouseDown={(ev) => ev.preventDefault()} onMouseMove={() => i !== active && onHover(i)} onClick={() => onPick(e)}>
                  <span className="fx-pic">
                    <Picture spec={e} still={still} profile={profile} photo={photo} playing={i === active} colour={e.group === 'Backgrounds' ? colour : null} />
                    {around(e.id) && !still?.person && <em>{cutting ? <i className="spin" /> : 'Needs your clip'}</em>}
                  </span>
                  <b>{e.name}</b>
                </button>
              ))}
            </div>
          </div>
        ))}
        {!list.length && <p className="why">No effect by that name.</p>}
      </div>
      {chosen && <p className="fx-line"><b>{chosen.name}</b> {chosen.line}{around(chosen.id) ? '. Takes a few minutes to cut you out.' : ''}</p>}
    </div>
  );
}
