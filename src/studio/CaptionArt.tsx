import { useEffect, useRef } from 'react';
import { ALL, RVCAP } from '../captions/catalogue.ts';
import './captionFonts.ts';

/** The words a style is shown with when the video has none of its own yet. */
export const sampleFor = (id: string) => ALL.find((s) => s.id === id)?.lines?.map((l) => l.sample).join(' | ') ?? 'say it once';

/** One caption drawn by the same code as the video: finished while still, moving when `play` is on. */
export function CaptionArt({ look, text, motion, play, w = 300, h = 168, size = 1, at, leading, colour, gradient }: { look: string; text?: string; motion?: string; play?: boolean; w?: number; h?: number; size?: number; at?: [number, number]; leading?: number; colour?: string; gradient?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = canvas.current!.getContext('2d')!;
    const words = text || sampleFor(look);
    const count = words.replaceAll('|', ' ').trim().split(/\s+/).length;
    const spoken = (each: number) => Array.from({ length: count }, (_, i) => i * each);
    // Still, the second word is the one being said, so what a style does to it can be seen.
    const mode = (ALL.find((s) => s.id === look) as { mode?: string } | undefined)?.mode;
    const paused = mode === 'reveal' || mode === 'type' ? spoken(0) : Array.from({ length: count }, (_, i) => (i < 2 ? i * 0.3 : 99));
    const draw = (t: number, heard: number[]) => {
      g.clearRect(0, 0, g.canvas.width, g.canvas.height);
      RVCAP.draw(g, look, g.canvas.width, g.canvas.height, t, words, { motion: motion || undefined, size, at, heard, leading: leading || 1, colour, gradient });
    };
    let frame = 0;
    if (play) {
      const start = performance.now();
      const loop = (now: number) => { draw((Math.max(0, now - start) / 1000) % (count * 0.34 + 1.4), spoken(0.34)); frame = requestAnimationFrame(loop); };
      frame = requestAnimationFrame(loop);
    } else draw(2.5, paused);
    const again = () => { if (!play) draw(2.5, paused); };
    document.fonts.addEventListener('loadingdone', again);
    return () => { cancelAnimationFrame(frame); document.fonts.removeEventListener('loadingdone', again); };
  }, [look, text, motion, play, size, at?.[0], at?.[1], leading, colour, gradient]);
  return <canvas ref={canvas} className="caption-art" width={w * 2} height={h * 2} aria-hidden="true" />;
}
