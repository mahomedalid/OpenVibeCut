import { useEffect, useRef, useState } from 'react';
import { MOTION, motionLength, templatePrompt, type Motion, type MotionId } from '../server/motion.ts';
import { RATIOS } from '../server/templates.ts';
import { BrandFields, type Given } from './BrandFields.tsx';
import { Copy } from './Handoff.tsx';
import { Icon } from './icons.tsx';
import { Preview } from './Preview.tsx';

/** What the homepage offers. The other motion templates still build from the command line. */
export const SHOWN: MotionId[] = ['teammate'];
const encode = (given: Given) => {
  const filled = Object.fromEntries(Object.entries(given).filter(([, v]) => v?.trim()));
  return Object.keys(filled).length ? btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(filled)))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') : '-';
};
export const source = (id: string, ratio: string, brand: Given = {}) => `/template/${id}/${ratio.replace(':', 'x')}/${encode(brand)}/index.html`;

function useSettled<T>(value: T, after = 450) {
  const [settled, set] = useState(value);
  useEffect(() => { const t = setTimeout(() => set(value), after); return () => clearTimeout(t); }, [JSON.stringify(value)]);
  return settled;
}

/** The template running, in your brand. */
function Screen({ id, brand = {}, playing }: { id: MotionId; brand?: Given; playing: boolean }) {
  const t = MOTION[id] as Motion;
  const [w, h] = RATIOS[t.ratio];
  const src = source(id, t.ratio, brand);
  return <Preview key={src} src={src} width={w} height={h} duration={motionLength(id)} poster={t.poster} playing={playing} />;
}
const about = (id: MotionId) => `${MOTION[id].ratio} · ${Math.round(motionLength(id))}s · ${MOTION[id].scenes.length} scenes`;

/** The attached reference itself: still until pointed at. */
function Reference({ id, playing, controls }: { id: MotionId; playing?: boolean; controls?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => { const v = video.current!; if (playing) void v.play().catch(() => {}); else if (!controls) { v.pause(); v.currentTime = (MOTION[id] as Motion).poster; } }, [playing]);
  return <video ref={video} className="reference" src={`/inspiration/${id}.mp4#t=${(MOTION[id] as Motion).poster}`} muted loop playsInline preload="metadata" controls={controls} autoPlay={controls} />;
}

/** Videos to remake. Each shows its reference and comes with the prompt that makes it yours. */
export function Inspiration({ references, onPick }: { references: string[]; onPick(id: MotionId): void }) {
  const [hover, setHover] = useState('');
  return (
    <div className="inspire">
      {SHOWN.map((id) => (
        <article key={id} data-template={id} onPointerEnter={() => setHover(id)} onPointerLeave={() => setHover('')}>
          <button className="thumb" aria-label={`Preview ${MOTION[id].name}`} onClick={() => onPick(id)}>{references.includes(id) ? <Reference id={id} playing={hover === id} /> : <Screen id={id} playing={hover === id} />}</button>
          <div className="about"><b>{MOTION[id].name}</b><small>{about(id)}</small><p>{MOTION[id].about}</p></div>
          <button className="pill" data-prompt={id} onClick={() => onPick(id)}><Icon name="loop" />Remake this</button>
        </article>
      ))}
    </div>
  );
}

/** One template up close: watch it in your brand, read and change its prompt, then start. */
export function TemplateSheet({ id, reference, brand, onBrand, onStart, onClose, busy }: { id: MotionId; reference: boolean; brand: Given; onBrand(b: Given): void; onStart(prompt: string): void; onClose(): void; busy: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [edited, setEdited] = useState<string | null>(null);
  const [playing, setPlaying] = useState(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  const settled = useSettled(brand);
  const [watching, setWatching] = useState<'reference' | 'mine'>(reference ? 'reference' : 'mine');
  const prompt = edited ?? templatePrompt(id, brand);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog className="sheet template" ref={dialog} onClose={onClose}>
      <header><div><h2>{MOTION[id].name}</h2><p>{about(id)}</p></div><button className="icon-button" aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" /></button></header>
      <div className="columns">
        <div className="watch">
          {reference && <div className="segmented" role="group" aria-label="What to watch">{([['reference', 'Reference'], ['mine', 'With your content']] as const).map(([v, text]) => <button type="button" key={v} data-watch={v} className={watching === v ? 'on' : ''} onClick={() => setWatching(v)}>{text}</button>)}</div>}
          {watching === 'reference' ? <div className="screen-box"><Reference id={id} controls /></div>
            : <button className="screen-box" aria-label={playing ? 'Pause preview' : 'Play preview'} onClick={() => setPlaying(!playing)}><Screen id={id} brand={settled} playing={playing} /></button>}
          <BrandFields value={brand} shown={MOTION[id].brand} onChange={(b) => { setWatching('mine'); onBrand(b); }} />
        </div>
        <div className="prompt">
          <div className="prompt-head"><h4>Prompt</h4>{edited !== null && <button type="button" className="link" onClick={() => setEdited(null)}>Reset to template</button>}</div>
          <textarea id="template-prompt" aria-label="Template prompt" value={prompt} onChange={(e) => setEdited(e.target.value)} />
          <div className="decide"><Copy id="copy-prompt" text={prompt} label="Copy prompt" /><span className="gap" /><button className="primary" id="use-template" disabled={busy || !prompt.trim()} onClick={() => onStart(prompt)}>Create and connect my agent</button></div>
        </div>
      </div>
    </dialog>
  );
}
