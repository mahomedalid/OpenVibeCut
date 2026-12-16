import { useEffect, useRef, useState } from 'react';
import { url } from './api.ts';
import { drawFrame, useSheet } from './sprites.ts';
import type { Clip } from '../server/composition.ts';

const HEIGHT = 58;

/** Frames along a footage clip, drawn on one canvas from the video's sprite sheet. */
export function Filmstrip({ clip, px, shape }: { clip: Clip; px: number; shape: number }) {
  const f = clip.footage!;
  const width = clip.duration * px;
  const step = Math.max(32, Math.round(HEIGHT * shape));
  const canvas = useRef<HTMLCanvasElement>(null);
  const { sheet, failed } = useSheet(f.kind === 'video' ? url(`/comp/${f.src}`) : undefined);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !sheet) return;
    c.width = Math.max(1, Math.min(8000, Math.round(width))); c.height = HEIGHT;
    const g = c.getContext('2d')!;
    for (let x = 0; x < c.width; x += step) drawFrame(g, sheet, f.trim + Math.min(clip.duration, x / px) * clip.rate, x, 0, step, HEIGHT);
  }, [sheet, width, px, step, f.trim, clip.rate, clip.duration]);
  // Pictures, and videos this browser cannot decode, fall back to a still from the server.
  const still = f.kind !== 'video' || failed;
  return (
    <div className="filmstrip">
      {still ? <img loading="lazy" decoding="async" draggable={false} alt="" style={{ left: 0, width: step }} src={url(`/api/thumb?src=${encodeURIComponent(f.src)}&t=${(f.kind === 'video' ? f.trim : 0).toFixed(1)}`)} />
        : <canvas ref={canvas} style={{ width, height: HEIGHT }} />}
    </div>
  );
}

// Loudness measured by the server, a hundred values a second: never the whole file decoded here.
interface Peaks { data: Uint8Array; rate: number; duration: number }
const decoded = new Map<string, Promise<Peaks>>();
const decode = (src: string) => {
  let found = decoded.get(src);
  if (!found) {
    decoded.set(src, found = fetch(url(`/api/peaks?src=${encodeURIComponent(src)}`)).then(async (r) => {
      if (!r.ok) throw new Error('no peaks');
      const rate = Number(r.headers.get('x-rate')) || 100, data = new Uint8Array(await r.arrayBuffer());
      return { data, rate, duration: data.length / rate };
    }));
    found.catch(() => decoded.delete(src));
  }
  return found;
};

/** The loudness of one stretch of a file. */
export function Waveform({ src, width, from = 0, length, height = 34, colour = '#84888d' }: { src: string; width: number; from?: number; length?: number; height?: number; colour?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [buffer, setBuffer] = useState<Peaks | null>(null);
  useEffect(() => {
    let live = true;
    decode(src).then((b) => live && setBuffer(b)).catch(() => {});
    return () => { live = false; };
  }, [src]);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !buffer) return;
    c.width = Math.max(1, Math.min(8000, Math.round(width))); c.height = height;
    const g = c.getContext('2d')!, { data, rate } = buffer;
    const first = from * rate, per = ((length ?? buffer.duration) * rate) / c.width, middle = height / 2;
    g.fillStyle = colour;
    for (let x = 0; x < c.width; x++) {
      let peak = 0;
      for (let i = Math.floor(first + x * per), end = Math.max(i + 1, first + (x + 1) * per); i < end; i++) peak = Math.max(peak, data[i] ?? 0);
      peak /= 255;
      g.fillRect(x, middle - peak * (middle - 1), 1, Math.max(1, peak * (height - 2)));
    }
  }, [buffer, width, from, length, height, colour]);
  return <canvas ref={canvas} style={{ width, height }} />;
}
