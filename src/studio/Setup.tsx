// The gate: while something needed for editing is missing, it is highlighted over the app and has to be finished first.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Installing } from '../server/captions.ts';
import type { Need } from '../server/setup.ts';
import { post } from './api.ts';

interface State { needs: Need[]; installing: Installing | null }

export function Setup() {
  const [data, setData] = useState<State | null>(null);
  const [error, setError] = useState('');
  const [settings, setSettings] = useState(() => location.hash.startsWith('#settings'));
  const panel = useRef<HTMLDivElement>(null);
  const load = useCallback(() => fetch('/api/setup').then((r) => (r.ok ? r.json() : null)).then(setData, () => {}), []);
  const missing = data?.needs.filter((n) => !n.ok) ?? [];
  // Settings stays reachable, so the language and recogniser can be changed.
  const blocking = missing.some((n) => n.required) && !settings;
  const running = data?.installing?.state === 'running' ? data.installing : null;

  useEffect(() => {
    void load();
    const changed = () => { setSettings(location.hash.startsWith('#settings')); void load(); };
    addEventListener('hashchange', changed);
    addEventListener('focus', changed);
    return () => { removeEventListener('hashchange', changed); removeEventListener('focus', changed); };
  }, [load]);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void load(), 1500);
    return () => clearInterval(timer);
  }, [!!running, load]);
  useEffect(() => {
    if (!blocking) return;
    // Keyboard focus stays in the panel, except on the sponsor spots, which are never covered.
    const keep = (e?: FocusEvent) => { if (!(e?.target as Element | undefined)?.closest?.('.setup-panel, .sponsors, .premium')) panel.current?.focus(); };
    keep();
    document.addEventListener('focusin', keep);
    return () => document.removeEventListener('focusin', keep);
  }, [blocking]);

  if (!blocking) return null;
  const install = (engine: string) => { setError(''); void post('/api/projects', { action: 'captions-install', engine }).then(load, (e: Error) => setError(e.message)); };

  return createPortal(
    <div className="setup-gate">
      <div className="setup-panel" role="dialog" aria-modal="true" aria-labelledby="setup-title" tabIndex={-1} ref={panel}>
        <h2 id="setup-title">Finish setup to start editing</h2>
        <ul>
          {missing.map((n) => {
            const mine = data!.installing?.engine === n.install ? data!.installing : null;
            const share = mine?.total ? Math.round(((mine.done ?? 0) / mine.total) * 100) : null;
            return (
              <li key={n.id} className={n.required ? 'required' : ''}>
                <div>
                  <b>{n.name}</b> <small>{n.required ? 'Required' : 'Optional'}{n.mb ? ` · ${n.mb} MB` : ''}</small>
                  <p>{n.why}</p>
                  {n.manual && <code>{n.manual}</code>}
                  {mine?.state === 'failed' && <p role="alert">{mine.error}</p>}
                </div>
                {n.install && (running?.engine === n.install
                  ? <span role="status">{share === null ? 'Downloading…' : `${share}%`}</span>
                  : <button type="button" className="small go" disabled={!!running} onClick={() => install(n.install!)}>Download</button>)}
              </li>
            );
          })}
        </ul>
        {error && <p role="alert">{error}</p>}
        <div className="setup-foot">
          <a href="/#settings">Use another language or recogniser</a>
          <button type="button" className="small" onClick={() => void load()}>Check again</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
