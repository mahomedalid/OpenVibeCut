import { moveScene, sceneStart, totalDuration, updateLayer, updateScene } from '../core/ops.ts';
import type { Project, Scene } from '../core/schema.ts';

interface Props {
  project: Project; scene: Scene; time: number; zoom: number; selected: string | null;
  onSeek: (t: number) => void; onSelect: (id: string | null) => void;
  edit: (change: (p: Project) => Project, key?: string) => void;
}

const snap = (v: number) => Math.round(v * 20) / 20;

/** Pointer drag that reports the distance moved, in seconds. */
function drag(event: React.PointerEvent, zoom: number, apply: (seconds: number, key: string) => void) {
  event.stopPropagation();
  event.preventDefault();
  const key = `timeline-${event.timeStamp}`;
  const move = (e: PointerEvent) => apply((e.clientX - event.clientX) / zoom, key);
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

export function Timeline({ project, scene, time, zoom, selected, onSeek, onSelect, edit }: Props) {
  const total = totalDuration(project);
  const offset = sceneStart(project, scene.id);
  const width = total * zoom;
  const tick = zoom > 60 ? 1 : zoom > 25 ? 5 : 10;

  function scrub(event: React.PointerEvent) {
    const left = event.currentTarget.getBoundingClientRect().left;
    const at = (x: number) => onSeek(Math.max(0, Math.min(total, (x - left) / zoom)));
    at(event.clientX);
    drag(event, zoom, (s) => at(event.clientX + s * zoom));
  }

  return (
    <div className="timeline">
      <div className="lanes" style={{ width: width + 40 }}>
        <div className="ruler" onPointerDown={scrub}>
          {Array.from({ length: Math.floor(total / tick) + 1 }, (_, i) => <span key={i} style={{ left: i * tick * zoom }}>{i * tick}s</span>)}
        </div>
        <div className="lane scenes">
          {project.scenes.map((s, index) => (
            <div key={s.id} draggable className={`clip scene ${s.id === scene.id ? 'active' : ''}`}
              style={{ left: sceneStart(project, s.id) * zoom, width: s.duration * zoom }}
              onClick={() => { onSelect(null); onSeek(sceneStart(project, s.id) + 0.001); }}
              onDragStart={(e) => e.dataTransfer.setData('text/scene', s.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { const id = e.dataTransfer.getData('text/scene'); if (id) edit((p) => moveScene(p, id, index)); }}>
              {s.name} · {s.duration.toFixed(1)}s
              <i className="grip right" draggable={false} onPointerDown={(e) => drag(e, zoom, (d, key) => edit((p) => updateScene(p, s.id, { duration: Math.max(0.2, snap(s.duration + d)) }), key))} />
            </div>
          ))}
        </div>
        {[...scene.layers].reverse().map((layer) => {
          const end = Math.min(layer.end ?? scene.duration, scene.duration);
          const set = (patch: object, key: string) => edit((p) => updateLayer(p, layer.id, patch as Record<string, unknown>), key);
          return (
            <div className="lane" key={layer.id}>
              <div className={`clip layer ${layer.id === selected ? 'active' : ''}`}
                style={{ left: (offset + layer.start) * zoom, width: Math.max(6, (end - layer.start) * zoom) }}
                onPointerDown={(e) => {
                  onSelect(layer.id);
                  const length = end - layer.start;
                  drag(e, zoom, (d, key) => {
                    const start = snap(Math.max(0, Math.min(scene.duration - length, layer.start + d)));
                    set({ start, end: layer.end === undefined && start + length >= scene.duration - 0.01 ? undefined : start + length }, key);
                  });
                }}>
                <i className="grip left" onPointerDown={(e) => { onSelect(layer.id); drag(e, zoom, (d, key) => set({ start: snap(Math.max(0, Math.min(end - 0.1, layer.start + d))) }, key)); }} />
                {layer.name || (layer.type === 'text' ? layer.text : layer.type)}
                <i className="grip right" onPointerDown={(e) => { onSelect(layer.id); drag(e, zoom, (d, key) => { const next = snap(Math.max(layer.start + 0.1, end + d)); set({ end: next >= scene.duration ? undefined : next }, key); }); }} />
              </div>
            </div>
          );
        })}
        {project.audio.map((track) => {
          const length = Math.max(0.2, Math.min(track.duration ?? total - track.start, total - track.start));
          return (
            <div className="lane" key={track.id}>
              <div className="clip audio" style={{ left: track.start * zoom, width: length * zoom }}
                onPointerDown={(e) => { onSelect(null); drag(e, zoom, (d, key) => edit((p) => ({ ...p, audio: p.audio.map((a) => (a.id === track.id ? { ...a, start: snap(Math.max(0, track.start + d)) } : a)) }), key)); }}>
                ♪ {project.assets.find((a) => a.id === track.asset)?.name}
                <i className="grip right" onPointerDown={(e) => drag(e, zoom, (d, key) => edit((p) => ({ ...p, audio: p.audio.map((a) => (a.id === track.id ? { ...a, duration: Math.max(0.2, snap(length + d)) } : a)) }), key))} />
              </div>
            </div>
          );
        })}
        <div className="playhead" style={{ left: time * zoom }} />
      </div>
    </div>
  );
}
