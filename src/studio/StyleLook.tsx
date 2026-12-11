import type { Style } from '../server/styles.ts';
import { CaptionArt } from './CaptionArt.tsx';

/** What sets a style apart, in a few words. */
export function traits(s: Style) {
  const h = s.habits;
  if (!h) return s.about ?? '';
  const camera = h.camera.shake >= 0.05 ? 'shakes' : h.camera.zoom >= 0.15 ? 'zooms' : h.camera.punch >= 0.3 ? 'punch-ins' : h.camera.push >= 0.1 ? 'slow push' : 'still camera';
  return [`cut every ${h.cuts.shot} s`, camera, h.sound.effects >= 0.25 ? 'sound hits' : h.sound.music ? 'music' : 'quiet'].join(', ');
}

const SAMPLE = ['this', 'changes', 'everything', 'today', 'for', 'you'];

/** A small picture of the style: its captions where it puts them, over their own footage when there is some. */
export function Look({ style: s, small }: { style: Style; small?: boolean }) {
  const c = s.captions;
  const words = SAMPLE.slice(0, Math.max(1, Math.min(small ? 2 : 3, c?.words ?? 3)));
  const letters = c?.letters ?? 'spoken';
  return (
    <span className={`look${small ? ' small' : ''} ${s.builtin ? s.id : 'cloned'} at-${c?.place ?? 'low'}`} aria-hidden="true">
      {!s.builtin && s.status === 'ready' && <img src={`/api/styles/poster?id=${s.id}`} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />}
      {/* Built-ins have no footage to show, so the frame is drawn: a speaker, and the graphic each one is known for. */}
      {s.builtin && <><span className="who" />{s.id === 'preset-receipts'
        ? <span className="proof"><em>3.4×</em><span><u /><u /><u /></span></span>
        : <span className="proof"><u /><u /><u /></span>}</>}
      {/* A clone shows sample words only once its captions have been studied; before that, just their picture. */}
      {(s.builtin || c) && <CaptionArt look={c?.look ?? 'modern'} motion={c?.motion} text={letters === 'upper' ? words.join(' ').toUpperCase() : words.join(' ')} w={150} h={266} size={1.15} at={[0.5, { top: 0.18, middle: 0.5, low: 0.74 }[c?.place ?? 'low']]} />}
    </span>
  );
}
