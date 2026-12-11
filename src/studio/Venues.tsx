import { useEffect, useState } from 'react';
import { PLATFORMS, PLATFORM_IDS, missing, ratioFor, type Platform } from '../server/platforms.ts';
import type { Context } from '../server/context.ts';
import { Icon } from './icons.tsx';
import { Social } from './Social.tsx';

/** Remembered between videos: most people post to the same places every time. */
export function useVenues() {
  const [platforms, set] = useState<Platform[]>(() => { try { return (JSON.parse(localStorage.getItem('venues') ?? '[]') as Platform[]).filter((p) => p in PLATFORMS); } catch { return []; } });
  const [closing, setClosing] = useState(() => localStorage.getItem('closing') !== 'off');
  useEffect(() => { localStorage.setItem('venues', JSON.stringify(platforms)); }, [platforms]);
  useEffect(() => { localStorage.setItem('closing', closing ? 'on' : 'off'); }, [closing]);
  return { platforms, set, closing, setClosing };
}

/** Where the video will be posted, several at once, and whether it ends by asking viewers to follow, like and share. */
export function Venues({ venues, context, onRatio }: { venues: ReturnType<typeof useVenues>; context: Context; onRatio?(ratio: '9:16' | '16:9'): void }) {
  const { platforms, set, closing, setClosing } = venues;
  const toggle = (p: Platform) => {
    const next = platforms.includes(p) ? platforms.filter((x) => x !== p) : PLATFORM_IDS.filter((x) => x === p || platforms.includes(x));
    set(next);
    const ratio = ratioFor(next);
    if (ratio && onRatio) onRatio(ratio);
  };
  const gaps = missing(platforms, context).map((p) => PLATFORMS[p].name);
  return (
    <fieldset className="venues">
      <legend>Where will it be posted?<small>Pick all that apply</small></legend>
      <div className="venue-row">
        {PLATFORM_IDS.map((p) => (
          <button key={p} type="button" aria-pressed={platforms.includes(p)} className={platforms.includes(p) ? 'on' : ''} data-venue={p} onClick={() => toggle(p)}>
            <Social name={p} size={20} /><b>{PLATFORMS[p].name}</b><small>{PLATFORMS[p].format}</small>
          </button>
        ))}
      </div>
      {platforms.length > 0 && (
        <label className="closing">
          <input type="checkbox" checked={closing} onChange={(e) => setClosing(e.target.checked)} />
          <span><b>End with a closing card</b><small>Asks viewers to {[...new Set(platforms.map((p) => PLATFORMS[p].action.toLowerCase()))].join(' or ')}, then {[...new Set(platforms.flatMap((p) => PLATFORMS[p].extras.map((x) => x.toLowerCase())))].slice(0, 3).join(', ')}.</small></span>
        </label>
      )}
      {platforms.length > 0 && closing && gaps.length > 0 && <p className="venue-gap">No handle saved for {gaps.join(', ')}. <a href="/#settings/context">Add it in Settings</a> or the card shows your name.</p>}
    </fieldset>
  );
}
