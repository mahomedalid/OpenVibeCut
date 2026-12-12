import { useRef, useState, type ReactNode } from 'react';
import type { Style } from '../server/styles.ts';
import { CaptionArt } from './CaptionArt.tsx';
import { Look } from './StyleLook.tsx';

const source = (s: Style) => `/api/styles/preview?id=${encodeURIComponent(s.id)}`;

/** A style as a small picture that plays when pointed at. Without footage it is drawn. */
export function StyleThumb({ style: s }: { style: Style }) {
  const video = useRef<HTMLVideoElement>(null);
  if (!s.preview) return <Look style={s} />;
  return <video ref={video} className="style-thumb" src={`${source(s)}#t=1.2`} muted loop playsInline preload="metadata"
    onPointerEnter={() => void video.current?.play().catch(() => {})} onPointerLeave={() => video.current?.pause()} />;
}

export const NAMES = ['Captions', 'Cuts', 'Camera', 'Graphics', 'Sound'];
/** The five one-line facts mean different things for footage and for motion graphics. */
export const namesFor = (s: Style) => (s.kind === 'motion' ? ['Beats', 'Motion', 'Colour', 'Content', 'Close'] : NAMES);
export const KIND_NAME = { ugc: 'UGC and footage', motion: 'Motion graphics' } as const;
/** One line each. A cloned style has no short form, so the first of its agent's rules stands in. */
export const facts = (s: Style) => s.brief ?? (s.recipe ? [s.recipe.type, s.recipe.cuts, s.recipe.camera, s.recipe.motion, s.recipe.sound].map((lines) => lines[0] ?? '') : []);

function Specimen({ style: s }: { style: Style }) {
  const c = s.captions;
  if (!c) return null;
  // The built-in looks only changes a word the editor marked, so its sample marks one.
  const word = c.words === 1 ? 'everything' : (c.look === 'style-1' || c.look === 'style-2') ? 'say it *once*' : 'say it once';
  return <span className="specimen"><CaptionArt look={c.look} motion={c.motion} text={c.letters === 'upper' ? word.toUpperCase() : word} w={160} h={60} size={3.4} /></span>;
}

/** The style playing, how it edits beside it, and where its sample edit put graphics underneath. */
export function StyleStage({ style: s, actions }: { style: Style; actions: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState(0);
  const sample = s.sample;
  const rules = s.recipe ? [['Cuts', s.recipe.cuts], ['Camera', s.recipe.camera], ['Type', s.recipe.type], ['Motion', s.recipe.motion], ['Sound', s.recipe.sound], ['Caption styles', s.recipe.captionStyles ?? []], ['Effects', s.recipe.effects ?? []]] as const : [];
  const jump = (to: number) => { const v = video.current; if (v) { v.currentTime = to; void v.play().catch(() => {}); } };
  return (
    <section className="stage">
      <div className="showreel">
        {s.preview ? <video ref={video} src={source(s)} autoPlay loop muted={muted} playsInline onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onClick={(e) => (e.currentTarget.paused ? void e.currentTarget.play() : e.currentTarget.pause())} />
          : <Look style={s} />}
      </div>
      <div className="sheet">
        <span className="kind-badge">{KIND_NAME[s.kind === 'motion' ? 'motion' : 'ugc']}{s.builtin ? ' · built in' : ''}</span>
        <h2>{s.name}</h2>
        <p>{s.about ?? s.recipe?.summary}</p>
        <div className="acts">{actions}{s.preview && <button type="button" className="quiet-pill" aria-pressed={!muted} onClick={() => setMuted(!muted)}>{muted ? 'Turn sound on' : 'Turn sound off'}</button>}</div>
        <dl>
          {facts(s).map((line, i) => <div key={namesFor(s)[i]}><dt>{namesFor(s)[i]}</dt><dd>{i === 0 && <Specimen style={s} />}{line}</dd></div>)}
        </dl>
        {rules.length > 0 && <details className="rules"><summary>Every rule your agent follows</summary>
          {rules.map(([name, lines]) => lines.length > 0 && <section key={name}><h3>{name}</h3><ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul></section>)}
        </details>}
      </div>
      {sample && s.preview && <div className="rhythm">
        <div className="legend">
          <span><i className="you" />You on screen</span><span><i className="over" />Words over you</span><span><i className="full" />Full-screen graphic</span>
          <em>This sample only. Your video gets graphics where your words call for them.</em>
        </div>
        <button type="button" className="cut-strip" aria-label="Where this sample shows graphics. Click to jump."
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); jump(((e.clientX - r.left) / r.width) * sample.length); }}>
          {sample.marks.map(([start, length, kind]) => <i key={start} className={kind ? 'over' : 'full'} style={{ left: `${(start / sample.length) * 100}%`, width: `${(length / sample.length) * 100}%` }} />)}
          <s style={{ left: `${(time / sample.length) * 100}%` }} />
        </button>
      </div>}
    </section>
  );
}
