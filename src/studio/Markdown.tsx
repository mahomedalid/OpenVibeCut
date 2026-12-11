import { useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Icon } from './icons.tsx';

/** What agents write, set as text. Raw HTML is never run, and nothing is loaded from elsewhere. */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
        a: ({ node: _, ...p }) => <a {...p} target="_blank" rel="noreferrer noopener" />,
        img: ({ alt, src }) => <em>[image: {alt || String(src ?? '')}]</em>,
        table: ({ node: _, ...p }) => <div className="table"><table {...p} /></div>,
      }}>{text}</ReactMarkdown>
    </div>
  );
}

/** A wide page for reading a script or a review, which the narrow side panel cannot hold. */
export function Reader({ documents, open, onOpen }: { documents: { name: string; text: string }[]; open: string; onOpen(name: string | null): void }) {
  const box = useRef<HTMLDialogElement>(null);
  const shown = documents.find((d) => d.name === open);
  useEffect(() => { if (shown && !box.current?.open) box.current?.showModal(); }, [shown]);
  if (!shown) return null;
  return (
    <dialog ref={box} className="reader" aria-label={shown.name} onClose={() => onOpen(null)} onClick={(e) => e.target === box.current && box.current.close()} onKeyDown={(e) => e.stopPropagation()}>
      <header>
        <div className="segmented">{documents.map((d) => <button key={d.name} className={d.name === open ? 'on' : ''} onClick={() => onOpen(d.name)}>{d.name[0].toUpperCase() + d.name.slice(1)}</button>)}</div>
        <button className="icon-button" aria-label="Close" onClick={() => box.current?.close()}><Icon name="close" /></button>
      </header>
      <article key={open}><Markdown text={shown.text} /></article>
    </dialog>
  );
}
