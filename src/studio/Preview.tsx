import { useEffect, useRef, useState } from 'react';

interface Player { play(): void; pause(): void; seek(t: number): void; renderSeek?(t: number): void; getTime?(): number }
type Frame = HTMLIFrameElement & { contentWindow: (Window & { __player?: Player; __renderReady?: boolean }) | null };

/** The real video, fitted into its box: a still until pointed at, then it plays without sound. */
export function Preview({ src, width, height, duration, playing, onTime, poster }: { src: string; width: number; height: number; duration: number; playing: boolean; onTime?(t: number): void; poster?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<Frame>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [ready, setReady] = useState(false);
  const still = poster ?? Math.min(1.6, duration / 2);
  useEffect(() => { const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(box.current!); return () => o.disconnect(); }, []);
  const k = Math.max(0, Math.min(size.w / width, size.h / height));

  const loaded = () => {
    setReady(false);
    let tries = 0;
    const wait = setInterval(() => {
      const w = frame.current?.contentWindow;
      if ((w?.__player && w.__renderReady !== false) || ++tries > 100 || !frame.current) {
        clearInterval(wait);
        if (!w?.__player) return;
        frame.current!.contentDocument?.querySelectorAll<HTMLMediaElement>('audio, video').forEach((m) => { m.muted = true; });
        setTimeout(() => { const p = w.__player!; (p.renderSeek ?? p.seek).call(p, still); setReady(true); }, 250);
      }
    }, 100);
  };

  useEffect(() => {
    const p = frame.current?.contentWindow?.__player;
    if (!ready || !p || !playing) return;
    // Seek frame by frame, so nothing depends on the runtime being allowed to start audio.
    const began = performance.now();
    let handle = requestAnimationFrame(function step(now) {
      const t = ((now - began) / 1000) % duration;
      (p.renderSeek ?? p.seek).call(p, t);
      onTime?.(t);
      handle = requestAnimationFrame(step);
    });
    return () => { cancelAnimationFrame(handle); (p.renderSeek ?? p.seek).call(p, still); onTime?.(still); };
  }, [playing, ready]);

  return (
    <div className="preview" ref={box}>
      <div className={`frame${ready ? ' ready' : ''}`} style={{ width: width * k, height: height * k }}>
        <iframe ref={frame} title="video preview" loading="lazy" tabIndex={-1} aria-hidden="true" src={src} onLoad={loaded} style={{ width, height, transform: `scale(${k})` }} />
      </div>
    </div>
  );
}
