import { useEffect, useMemo, useRef, useState } from 'react';
import { layerState } from '../core/animate.ts';
import { sceneAt, updateLayer } from '../core/ops.ts';
import { renderFrame } from '../core/render.ts';
import type { Layer, Project } from '../core/schema.ts';
import { loadStatic, previewMedia } from './media.ts';

interface Props {
  project: Project; time: number; playing: boolean; selected: string | null;
  onSelect: (id: string | null) => void;
  onEdit: (change: (p: Project) => Project, key: string) => void;
}

/** Moves a layer, carrying its position keyframes along. */
function moved(layer: Layer, x: number, y: number) {
  const dx = x - layer.x, dy = y - layer.y;
  const keyframes = { ...layer.keyframes };
  if (keyframes.x) keyframes.x = keyframes.x.map((f) => ({ ...f, v: f.v + dx }));
  if (keyframes.y) keyframes.y = keyframes.y.map((f) => ({ ...f, v: f.v + dy }));
  return { x, y, keyframes };
}

export function Preview({ project, time, playing, selected, onSelect, onEdit }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  const live = useRef({ project, playing });
  live.current = { project, playing };
  const media = useMemo(() => previewMedia(() => live.current.project, () => live.current.playing, () => setTick((n) => n + 1)), []);
  const pixelScale = Math.min(1, 1280 / Math.max(project.width, project.height));

  useEffect(() => { void loadStatic(project).then(() => setTick((n) => n + 1)); }, [project.assets]);
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    renderFrame(ctx, project, time, media.provider, pixelScale);
    media.sweep();
  }, [project, time, playing, tick, pixelScale, media]);

  const { scene, local } = sceneAt(project, time);
  const current = scene.layers.find((l) => l.id === selected);
  const box = current && layerState(current, local, scene.duration);

  function down(event: React.PointerEvent) {
    const rect = canvas.current!.getBoundingClientRect();
    const k = project.width / rect.width;
    const px = (event.clientX - rect.left) * k, py = (event.clientY - rect.top) * k;
    const hit = [...scene.layers].reverse().find((l) => {
      const s = layerState(l, local, scene.duration);
      return s && px >= s.x && px <= s.x + s.w && py >= s.y && py <= s.y + s.h;
    });
    onSelect(hit?.id ?? null);
    if (!hit) return;
    const key = `drag-${hit.id}-${event.timeStamp}`;
    const move = (e: PointerEvent) => {
      const x = Math.round(hit.x + (e.clientX - event.clientX) * k), y = Math.round(hit.y + (e.clientY - event.clientY) * k);
      onEdit((p) => updateLayer(p, hit.id, moved(hit, x, y)), key);
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  const pct = (v: number, of: number) => `${(100 * v) / of}%`;
  return (
    <div className="frame" style={{ aspectRatio: `${project.width} / ${project.height}`, ['--ratio' as string]: project.width / project.height }}>
      <canvas ref={canvas} width={Math.round(project.width * pixelScale)} height={Math.round(project.height * pixelScale)} onPointerDown={down} />
      {box && !playing && (
        <div className="outline" style={{ left: pct(box.x, project.width), top: pct(box.y, project.height), width: pct(box.w, project.width), height: pct(box.h, project.height), transform: `rotate(${box.rotation}deg)` }} />
      )}
    </div>
  );
}
