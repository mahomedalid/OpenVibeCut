import { useState } from 'react';

type Box = number[];
/** Drag on the video to mark what stays in front of you when an effect cuts you out: a microphone, a product. */
export function KeepMarker({ boxes, onBox, onDone }: { boxes: Box[]; onBox(box: Box): void; onDone(): void }) {
  const [drag, setDrag] = useState<{ x: number; y: number; box: Box } | null>(null);
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const place = ([x, y, w, h]: Box) => ({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
  return (
    <div className="keep-mark" onDoubleClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); const [x, y] = at(e); setDrag({ x, y, box: [x, y, 0, 0] }); }}
      onPointerMove={(e) => { e.stopPropagation(); if (!drag) return; const [x, y] = at(e); setDrag({ ...drag, box: [Math.min(x, drag.x), Math.min(y, drag.y), Math.abs(x - drag.x), Math.abs(y - drag.y)] }); }}
      onPointerUp={(e) => { e.stopPropagation(); if (drag && drag.box[2] > 0.02 && drag.box[3] > 0.02) onBox(drag.box); setDrag(null); }}>
      {boxes.map((b, i) => <i key={i} style={place(b)} />)}
      {drag && <i style={place(drag.box)} />}
      <span>Drag around the mic or product <button type="button" className="pill" onPointerDown={(e) => e.stopPropagation()} onClick={onDone}>Done</button></span>
    </div>
  );
}
