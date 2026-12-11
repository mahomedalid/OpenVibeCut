import { useEffect, useState } from 'react';
import { post, url, type Model } from './api.ts';
import type { Match } from '../server/match.ts';
import { Icon } from './icons.tsx';

/** How close the rebuild is to the reference, measured in pixels, shot by shot. Click a shot to see where it is off. */
export function MatchTab({ model, onSeek, onAsk }: { model: Model; onSeek(t: number): void; onAsk(message: string): void }) {
  const [result, setResult] = useState<Match | null>(null);
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { fetch(url('/api/match')).then((r) => r.json()).then((m) => setResult(m.shots ? m : null), () => {}); }, [model.name]);
  const run = async (shot?: string) => {
    setRunning(true); setError('');
    try { setResult(await post<Match>('/api/match', shot ? { shot } : {})); } catch (e) { setError((e as Error).message); } finally { setRunning(false); }
  };
  if (!model.reference) return <div className="scroll match"><p className="none">Add a reference video to measure against.</p></div>;
  return (
    <div className="scroll match">
      <div className={`match-sum${result?.pass ? ' pass' : ''}`}>
        {result ? <><b>{result.overall}%</b><span>{result.pass ? 'Matches the reference' : `Target ${result.target}%`}</span></> : <span>Not measured yet.</span>}
        <button className="primary" disabled={running} onClick={() => void run()}>{running ? 'Measuring…' : result ? 'Measure again' : 'Measure match'}</button>
      </div>
      <p className="hint-text">Renders your rebuild without the reference footage standing in, and compares it with the reference at the start, middle and end of every shot.</p>
      {error && <p className="venue-gap" role="alert">{error}</p>}
      <ul className="shots">
        {result?.shots.map((s) => {
          const worst = [...s.samples].sort((a, b) => a.score - b.score)[0];
          return (
            <li key={s.id} className={s.score >= result.target ? 'ok' : ''}>
              <button className="row" onClick={() => { onSeek(s.start + 0.1); setOpen(open === s.id ? '' : s.id); }}>
                <span><b>{s.id.replace(/^cut-/, '')}</b><small>{s.start.toFixed(1)}–{s.end.toFixed(1)}s</small></span>
                <span className="bar"><i style={{ width: `${s.score}%` }} /></span>
                <em>{s.score}%</em>
              </button>
              {open === s.id && worst && <div className="where">
                <img alt={`Reference, rebuild and difference at ${worst.t}s`} src={url(`/match/${worst.image}`)} />
                <small>{worst.regions.length ? worst.regions.map((r) => `off by ${r.error}% at x ${r.x}–${r.x + r.w}, y ${r.y}–${r.y + r.h}`).join('. ') : 'Spread across the frame.'}</small>
                <div className="decide">
                  <button className="pill" disabled={running} onClick={() => void run(s.id)}><Icon name="loop" />Measure this shot</button>
                  {s.score < result.target && <button className="pill" onClick={() => onAsk(`Match ${s.id} to the reference. ${worst.regions.length ? worst.regions.map((r) => `At ${worst.t}s it is off by ${r.error}% in x ${r.x}-${r.x + r.w}, y ${r.y}-${r.y + r.h}.`).join(' ') : ''} Check production/match/${worst.image}, fix it, then run match --shot again.`)}>Ask the agent to fix</button>}
                </div>
              </div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
