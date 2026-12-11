import { useEffect, useState } from 'react';

const KEY = 'rv.side', NARROW = 272, WIDE = 380, USUAL = 320;
const within = (w: number) => Math.round(Math.max(NARROW, Math.min(w, WIDE, window.innerWidth * 0.4)));

/** The left edge of the right-hand panel: drag it, use the arrow keys, or double-click for the usual width. */
export function SideResize() {
  const [width, setWidth] = useState(() => within(Number(localStorage.getItem(KEY)) || USUAL));
  useEffect(() => {
    document.documentElement.style.setProperty('--side', `${width}px`);
    localStorage.setItem(KEY, String(width));
  }, [width]);
  return (
    <div className="side-resize" role="separator" aria-orientation="vertical" aria-label="Width of the right panel" aria-valuemin={NARROW} aria-valuemax={WIDE} aria-valuenow={width} tabIndex={0}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) setWidth(within(window.innerWidth - e.clientX)); }}
      onDoubleClick={() => setWidth(USUAL)}
      onKeyDown={(e) => { const by = e.key === 'ArrowLeft' ? 16 : e.key === 'ArrowRight' ? -16 : 0; if (by) { e.preventDefault(); e.stopPropagation(); setWidth((w) => within(w + by)); } }} />
  );
}
