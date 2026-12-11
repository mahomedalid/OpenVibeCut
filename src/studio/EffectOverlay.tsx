import { useEffect, useRef } from 'react';
import type { Effect } from '../effects/catalogue.ts';
import { around, fill, loadWorld, sample, type Profile, type Still } from './effectsLab.ts';

/** The highlighted effect playing on the video. Cards play over the frame as it is; the rest over you, cut out of it. */
export function EffectOverlay({ spec, still, profile, photo, point, colour, frame, onPoint }: { colour?: string | null; spec: Effect; still: Still | null; profile: Profile | null; photo: HTMLImageElement | null; point: number[] | null; frame(): HTMLVideoElement | null; onPoint(point: number[]): void }) {
  const under = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null);
  const needs = around(spec.id);
  useEffect(() => {
    const top = over.current!, bottom = under.current!;
    const video = needs ? null : frame();
    // An effect around you plays over the same frame you were cut out of, so the two line up.
    const base = video?.videoWidth ? fill(video, video.videoWidth, video.videoHeight, top.width, top.height) : undefined;
    const b = bottom.getContext('2d')!;
    b.clearRect(0, 0, bottom.width, bottom.height);
    // The clean frame goes underneath, so effects already on the video do not show through the one being tried.
    const clean = base ?? still?.base;
    if (clean) b.drawImage(clean, 0, 0, bottom.width, bottom.height);
    if (spec.id === 'flight-map') void loadWorld();
    const began = performance.now();
    let id = requestAnimationFrame(function step(now) {
      sample(top, spec, ((now - began) / 1000) % spec.seconds, { still, base, profile, photo, at: point, colour });
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [spec.id, point?.join(), still, photo, colour]);
  return (
    <div className="fx-over" onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); onPoint([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]); }} onDoubleClick={(e) => e.stopPropagation()}>
      <canvas ref={under} width={405} height={720} />
      <canvas ref={over} width={405} height={720} />
      {point && <i className="fx-pin" style={{ left: `${point[0] * 100}%`, top: `${point[1] * 100}%` }} />}
      <span className="fx-tag">{needs && !still?.person ? 'Cutting you out of this frame…' : `Preview · ${spec.name}`}</span>
    </div>
  );
}
