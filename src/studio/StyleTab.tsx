import { useEffect, useState } from 'react';
import { post, type Model } from './api.ts';
import { useStyles } from './CloneStyle.tsx';
import { Icon, type IconName } from './icons.tsx';
import { facts, namesFor, StyleThumb } from './StyleShow.tsx';

const ICONS: IconName[] = ['text', 'cut', 'camera', 'sparkles', 'music'];

/** The style this video is edited in: how it looks, one line per skill, and a way to swap it. */
export function StyleTab({ model, onChanged }: { model: Model; onChanged(): void }) {
  const { styles, presets, load } = useStyles();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const all = [...styles.filter((s) => s.status === 'ready'), ...presets];
  const current = all.find((s) => s.id === model.style?.id) ?? styles.find((s) => s.id === model.style?.id);
  useEffect(() => { void load(); }, [model.style?.id, load]);
  const choose = (id: string) => void post('/api/style', { id }).then(() => { setOpen(false); setError(''); onChanged(); }, (e) => setError(e.message));
  return (
    <>
      <header className="ph"><h2>Style</h2></header>
      <div className="scroll style-tab">
        <div className="chosen">
          <span className="still">{current && <StyleThumb style={current} />}</span>
          <div>
            <b>{model.style?.name ?? 'No style'}</b>
            {model.home && <button type="button" className="pill" id="change-style" aria-expanded={open} onClick={() => setOpen(!open)}>{model.style ? 'Change' : 'Choose'}<Icon name="down" /></button>}
          </div>
        </div>
        {error && <p className="result" role="alert">{error}</p>}
        {open ? <div className="choices" role="listbox" aria-label="Style">
          <button type="button" role="option" data-style="" aria-selected={!model.style} onClick={() => choose('')}><span className="still" /><b>No style</b></button>
          {all.map((s) => <button type="button" role="option" key={s.id} data-style={s.id} aria-selected={s.id === model.style?.id} onClick={() => choose(s.id)}>
            <span className="still"><StyleThumb style={s} /></span><b>{s.name}</b>
          </button>)}
          <a href="/#styles" target="_blank" rel="noreferrer">Clone a new one</a>
        </div> : current && <dl>
          {facts(current).map((line, i) => <div key={namesFor(current)[i]}><Icon name={ICONS[i]} /><dt>{namesFor(current)[i]}</dt><dd title={line}>{line}</dd></div>)}
        </dl>}
      </div>
    </>
  );
}
