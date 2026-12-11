import { useEffect, useRef, useState } from 'react';
import { post, url, type Model } from './api.ts';
import { Icon } from './icons.tsx';
import { drawFrame, useSheet } from './sprites.ts';

type File_ = Model['library'][number];

/** A video's tile: still until pointed at, then scrubbed by moving across it. Nothing plays and nothing else loads. */
function Tile({ file }: { file: File_ }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { sheet, failed } = useSheet(url(`/comp/${file.src}`));
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !sheet) return;
    c.width = sheet.w; c.height = sheet.h;
    const length = sheet.step * sheet.count;
    drawFrame(c.getContext('2d')!, sheet, at === null ? Math.min(1, length / 2) : at * length, 0, 0, c.width, c.height);
  }, [sheet, at]);
  if (failed) return <img src={url(`/api/thumb?src=${encodeURIComponent(file.src)}&t=1`)} alt="" />;
  return <>
    <canvas ref={canvas} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt((e.clientX - r.left) / r.width); }} onPointerLeave={() => setAt(null)} />
    {sheet && <time>{Math.floor((sheet.step * sheet.count) / 60)}:{String(Math.floor((sheet.step * sheet.count) % 60)).padStart(2, '0')}</time>}
  </>;
}

/** Everything the person brought for this video. The agent chooses from here. */
export function Media({ model, busy, onAdd }: { model: Model; busy: string; onAdd(files: FileList | null): void }) {
  const input = useRef<HTMLInputElement>(null);
  const open = () => input.current!.click();
  const [error, setError] = useState('');
  const remove = (src: string) => void post('/api/media', { action: 'remove', src }).then(() => setError(''), (e) => setError(e.message));
  return (
    <>
      <header className="ph"><h2>Media</h2><button type="button" className="pill" id="add-media" onClick={open}><Icon name="plus" />Add</button></header>
      <input ref={input} id="media-input" type="file" multiple hidden accept="video/*,image/*,audio/*" onChange={(e) => { onAdd(e.target.files); e.target.value = ''; }} />
      <div className="scroll media">
        {busy && <p className="adding" role="status">{busy}</p>}
        {error && <p className="result" role="alert">{error}</p>}
        <ul>
          {model.library.map((f) => <li key={f.src} data-file={f.name}>
            <div className="tile">
              {f.kind === 'video' ? <Tile file={f} /> : f.kind === 'image' ? <img src={url(`/comp/${f.src}`)} alt="" loading="lazy" /> : <Icon name="music" />}
              {f.used ? <em title="Used in the video"><Icon name="check" /></em>
                : <button type="button" className="drop" aria-label={`Remove ${f.name}`} title="Remove" onClick={() => remove(f.src)}><Icon name="trash" /></button>}
            </div>
            <span title={f.name}>{f.name}</span>
          </li>)}
          <li><button type="button" className="tile add" aria-label="Add clips, recordings, screenshots or music" title="Clips, recordings, screenshots, music" onClick={open}><Icon name="plus" /></button></li>
        </ul>
      </div>
    </>
  );
}
