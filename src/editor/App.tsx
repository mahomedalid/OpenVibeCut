import { useCallback, useEffect, useRef, useState } from 'react';
import { addLayer, sceneAt, splitScene, totalDuration, uid, removeLayer, blankProject } from '../core/ops.ts';
import { Layer, type Asset, type Project } from '../core/schema.ts';
import type { Analysis } from './analyze.ts';
import { playAudio } from './audio.ts';
import { ExportDialog } from './ExportDialog.tsx';
import { Inspector } from './Inspector.tsx';
import { Preview } from './Preview.tsx';
import { Timeline } from './Timeline.tsx';
import { useProject } from './useProject.ts';

const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

function Reference({ analysis, time, playing }: { analysis: Analysis; time: number; playing: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current!;
    if (Math.abs(el.currentTime - time) > (playing ? 0.25 : 0.02)) el.currentTime = Math.min(time, analysis.duration);
    if (playing && time < analysis.duration) void el.play().catch(() => {});
    else el.pause();
  }, [time, playing, analysis]);
  return <div className="frame" style={{ aspectRatio: `${analysis.width} / ${analysis.height}`, ['--ratio' as string]: analysis.width / analysis.height }}><video ref={video} muted playsInline src={`/${analysis.source}`} /></div>;
}

export function App() {
  const { project, canUndo, canRedo, edit, step, status, setStatus } = useProject();
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(90);
  const [exporting, setExporting] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [compare, setCompare] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const total = project ? totalDuration(project) : 0;
  const at = Math.min(time, total);
  const now = useRef(at);
  now.current = at;

  const seek = useCallback((t: number) => { setPlaying(false); setTime(t); }, []);

  useEffect(() => {
    if (!playing || !project) return;
    let frame = 0, stop: (() => void) | undefined, cancelled = false;
    const from = now.current >= totalDuration(project) - 0.01 ? 0 : now.current;
    void playAudio(project, from).then((s) => {
      if (cancelled) return s();
      stop = s;
      const started = performance.now();
      const run = () => {
        const t = from + (performance.now() - started) / 1000;
        if (t >= totalDuration(project)) { setTime(totalDuration(project)); setPlaying(false); return; }
        setTime(t);
        frame = requestAnimationFrame(run);
      };
      run();
    });
    return () => { cancelled = true; cancelAnimationFrame(frame); stop?.(); };
  }, [playing, project]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      const command = e.metaKey || e.ctrlKey;
      if (command && e.key.toLowerCase() === 'z') { e.preventDefault(); step(e.shiftKey ? 'redo' : 'undo'); }
      else if (e.code === 'Space') { e.preventDefault(); setPlaying((p) => !p); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const d = (e.shiftKey ? 1 : 1 / (project?.fps ?? 30)) * (e.key === 'ArrowLeft' ? -1 : 1);
        seek(Math.max(0, Math.min(total, now.current + d)));
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { edit((p) => removeLayer(p, selected)); setSelected(null); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [step, edit, seek, selected, total, project?.fps]);

  useEffect(() => { void fetch('/analysis/latest.json').then((r) => (r.ok ? r.json() : null)).then(setAnalysis).catch(() => {}); }, [project]);

  if (!project) return <div className="loading">{status || 'Loading project…'}</div>;
  const { scene, local } = sceneAt(project, at);
  const layer = scene.layers.find((l) => l.id === selected);

  function add(input: Record<string, unknown>, asset?: Asset) {
    const id = uid('layer');
    const w = Math.round(project!.width * 0.6), h = Math.round(project!.height * (input.type === 'text' ? 0.2 : 0.5));
    const next = Layer.parse({ id, x: Math.round((project!.width - w) / 2), y: Math.round((project!.height - h) / 2), w, h, ...input });
    edit((p) => addLayer(asset ? { ...p, assets: [...p.assets, asset] } : p, scene.id, next));
    setSelected(id);
  }

  async function upload(files: FileList) {
    for (const f of files) {
      setStatus(`Uploading ${f.name}…`);
      const response = await fetch(`/api/assets?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f });
      const data = await response.json();
      if (!response.ok) { setStatus(data.error); continue; }
      const asset: Asset = { id: uid('asset'), ...data };
      if (asset.kind === 'image' || asset.kind === 'video') add({ type: asset.kind, asset: asset.id, name: f.name }, asset);
      else if (asset.kind === 'audio') edit((p) => ({ ...p, assets: [...p.assets, asset], audio: [...p.audio, { id: uid('audio'), asset: asset.id, start: 0, trimStart: 0, volume: 1, fadeIn: 0, fadeOut: 0.5 }] }));
      else edit((p) => ({ ...p, assets: [...p.assets, asset] }));
    }
  }

  return (
    <div className="app" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void upload(e.dataTransfer.files); } }}>
      <header>
        <b>OpenVibeCut</b>
        <input className="title" value={project.name} onChange={(e) => edit((p) => ({ ...p, name: e.target.value }), 'name')} />
        <button disabled={!canUndo} onClick={() => step('undo')}>Undo</button>
        <button disabled={!canRedo} onClick={() => step('redo')}>Redo</button>
        <span className="gap" />
        <button onClick={() => add({ type: 'text', text: 'Your headline', fontSize: Math.round(Math.min(project.width, project.height) / 11) })}>+ Text</button>
        <button onClick={() => add({ type: 'rect', fill: '#6d5dfc', radius: 24 })}>+ Box</button>
        <button onClick={() => add({ type: 'ellipse', fill: '#ff6b4a' })}>+ Circle</button>
        <button onClick={() => file.current!.click()}>+ Media, music, font</button>
        <input ref={file} type="file" multiple hidden accept="image/*,video/*,audio/*,.ttf,.otf,.woff,.woff2" onChange={(e) => { void upload(e.target.files!); e.target.value = ''; }} />
        <span className="gap" />
        <span className="status">{status}</span>
        {analysis && <button onClick={() => setCompare(!compare)}>{compare ? 'Hide reference' : 'Compare reference'}</button>}
        <button className="primary" onClick={() => { setPlaying(false); setExporting(true); }}>Export</button>
      </header>
      <main>
        <div className="stage">
          {compare && analysis && <Reference analysis={analysis} time={at} playing={playing} />}
          <Preview project={project} time={at} playing={playing} selected={selected} onSelect={setSelected} onEdit={edit} />
        </div>
        <Inspector project={project} scene={scene} layer={layer} edit={edit} onSelect={setSelected} />
      </main>
      <div className="transport">
        <button onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
        <span className="clock">{clock(at)} / {clock(total)}</span>
        <button onClick={() => { setPlaying(false); edit((p: Project) => splitScene(p, scene.id, local)); }}>Split scene</button>
        <button onClick={() => { const next = blankProject(project.width, project.height).scenes[0]; edit((p) => ({ ...p, scenes: [...p.scenes, { ...next, name: `Scene ${p.scenes.length + 1}` }] })); seek(total + 0.001); }}>+ Scene</button>
        <span className="gap" />
        <label>Zoom <input type="range" min={15} max={300} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
      </div>
      <Timeline project={project} scene={scene} time={at} zoom={zoom} selected={selected} onSeek={seek} onSelect={setSelected} edit={edit} />
      {exporting && <ExportDialog project={project} onClose={() => setExporting(false)} />}
    </div>
  );
}
