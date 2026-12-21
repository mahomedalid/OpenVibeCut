import { useState, type ReactNode } from 'react';
import type { Style } from '../server/styles.ts';
import { CaptionArt } from './CaptionArt.tsx';
import { StyleThumb } from './StyleShow.tsx';

/** A caption look from the Captions page: its id, its name, one line on when to use it, and how it is drawn. */
export interface CaptionLook { id: string; name: string; note?: string; clip?: boolean; mine?: boolean; look: { style: { look: string; motion?: string; letters?: string; place?: string } } }

/** A style's own footage, so a caption is judged over a real talking head, not over a blank frame or a designed thumbnail. */
export const footageOf = (s?: Style) => (s?.preview ? `/api/styles/preview?id=${encodeURIComponent(s.id)}#t=1.2` : undefined);

/** Where on the frame a look sits, the same as the Styles page draws it. */
export const heightOf = (place?: string) => ({ top: 0.18, middle: 0.5, low: 0.74 } as Record<string, number>)[place ?? 'low'] ?? 0.74;

/** As many columns as fit, but spread so the last row is never a lone tile: 7 tall tiles stay one row, 6 wide ones make two rows of 3. */
const columns = (count: number, wide: boolean) => { const most = wide ? 4 : 8; return Math.ceil(count / Math.ceil(count / most)); };
const gridStyle = (count: number, wide: boolean) => ({ '--n': columns(count, wide) }) as React.CSSProperties;

/** The words a look is drawn with, in the letter case it sets. */
export const sample = (letters?: string) => { const words = 'You miss a ghost'; return letters === 'upper' ? words.toUpperCase() : letters === 'lower' ? words.toLowerCase() : words; };

export function Tile({ on, wide, label, note, onPick, onHover, children }: { on: boolean; wide: boolean; label: string; note?: string; onPick(): void; onHover?(over: boolean): void; children: ReactNode }) {
  return <button type="button" role="radio" aria-checked={on} className={`look-tile${on ? ' on' : ''}`} title={note} onClick={onPick}
    onPointerEnter={() => onHover?.(true)} onPointerLeave={() => onHover?.(false)} onFocus={() => onHover?.(true)} onBlur={() => onHover?.(false)}>
    <span className={`look-tile__frame${wide ? ' wide' : ''}`}>{children}</span>
    <span className="look-tile__name">{label}</span>
    {note && <span className="look-tile__note">{note}</span>}
  </button>;
}

/** Each video style as its own footage, playing when pointed at, so styles are told apart by sight, not by name. */
export function StylePicker({ styles, value, onChange, onAdd, wide }: { styles: Style[]; value: string; onChange(id: string): void; onAdd(): void; wide: boolean }) {
  return <div className={`look-grid${wide ? ' wide' : ''}`} style={gridStyle(styles.length + 2, wide)} role="radiogroup" aria-labelledby="clip-style-heading">
    <Tile on={!value} wide={wide} label="Plain" note="Clean cuts, captions and smooth transitions, without a house look" onPick={() => onChange('')}>
      <span className="look-tile__plain">No house look.<br />Your footage, cut clean.</span>
    </Tile>
    {styles.map((s) => <Tile key={s.id} on={value === s.id} wide={wide} label={s.name} note={s.about ?? s.recipe?.summary} onPick={() => onChange(s.id)}>
      <StyleThumb style={s} />
    </Tile>)}
    <button type="button" className="look-tile look-tile--add" onClick={onAdd}>
      <span className={`look-tile__frame${wide ? ' wide' : ''}`}><span className="look-tile__plain">+<br />Learn a style from videos you like</span></span>
      <span className="look-tile__name">Add a style</span>
    </button>
  </div>;
}

/** Each caption look drawn by the same code as the finished clips, over real talking-head footage; it plays when pointed at. */
export function CaptionPicker({ looks, value, onChange, wide, style, footage, still }: { looks: CaptionLook[]; value: string; onChange(id: string): void; wide: boolean; style?: Style; footage?: string; still?: string }) {
  const [over, setOver] = useState('');
  const [w, h] = wide ? [176, 99] : [120, 213];
  const own = style?.captions;
  const tile = (id: string, label: string, note: string | undefined, look: string, motion?: string, letters?: string, place?: string) =>
    <Tile key={id} on={value === id} wide={wide} label={label} note={note} onPick={() => onChange(id)} onHover={(o) => setOver(o ? id : '')}>
      {footage ? <video className="look-tile__ground" src={footage} muted playsInline preload="auto" aria-hidden /> : still && <img className="look-tile__ground" src={still} alt="" aria-hidden />}
      <CaptionArt look={look} motion={motion} text={sample(letters)} play={over === id} w={w} h={h} size={wide ? 1.5 : 2.2} at={[0.5, heightOf(place)]} />
    </Tile>;
  return <div className={`look-grid${wide ? ' wide' : ''}`} style={gridStyle(looks.length + (own ? 1 : 0), wide)} role="radiogroup" aria-labelledby="clip-captions-heading">
    {own && tile('style', `${style!.name}'s own`, 'The captions that come with the video style', own.look, own.motion, own.letters, own.place)}
    {looks.map((t) => tile(t.id, t.name, t.note, t.look.style.look, t.look.style.motion, t.look.style.letters, t.look.style.place))}
  </div>;
}
