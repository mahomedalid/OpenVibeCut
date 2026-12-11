import { useState } from 'react';
import { post, upload, url, type Model } from './api.ts';
import { Icon, type IconName } from './icons.tsx';

export function attach(done: () => void, failed: (message: string) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = 'video/*,image/*,audio/*,.pdf,.txt,.md,.srt,.vtt,.json,.csv,.ttf,.otf,.woff,.woff2';
  input.onchange = async () => {
    try { for (const file of input.files ?? []) await upload(file, 'references'); done(); } catch (e) { failed((e as Error).message); }
  };
  input.click();
}

const kind = (file: string): IconName => (/\.(mp4|mov|webm|mkv|m4v)$/i.test(file) ? 'video' : /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file) ? 'music' : 'file');
const isImage = (file: string) => /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(file);

/** Everything attached, by name, with a picture where there is one. */
export function Attached({ model, onError }: { model: Model; onError(message: string): void }) {
  return (
    <ul className="attached" aria-label="Attached references">
      {model.crew.references.map((path) => {
        const name = path.slice(11), src = url(`/ref/${encodeURIComponent(name)}`);
        return (
          <li key={path}>
            <a href={src} target="_blank" rel="noreferrer" title={`Open ${name}`}>
              {isImage(name) ? <img src={src} alt="" /> : <Icon name={kind(name)} />}
              <span>{name === 'notes.md' ? 'Links and notes' : name}</span>
            </a>
            <button className="icon-button" aria-label={`Remove ${name}`} title="Remove" onClick={() => void post('/api/reference', { remove: path }).catch((e) => onError(e.message))}><Icon name="close" /></button>
          </li>
        );
      })}
    </ul>
  );
}

/** Samples, brand files, links and notes that agents read before they work. */
export function References({ model }: { model: Model }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const add = () => { if (note.trim()) void post('/api/reference', { note }).then(() => { setNote(''); setError(''); }, (e) => setError(e.message)); };
  return (
    <div className="references">
      <h4>References</h4>
      <Attached model={model} onError={setError} />
      <button className="pill" onClick={() => attach(() => setError(''), setError)}><Icon name="attach" />Attach video, image or file</button>
      <input aria-label="Link or note" placeholder="Paste a link or note, then Enter" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
      {error && <small className="error">{error}</small>}
    </div>
  );
}
