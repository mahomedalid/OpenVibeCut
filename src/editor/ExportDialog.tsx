import { Select } from '../studio/Select.tsx';
import { useRef, useState } from 'react';
import type { Project } from '../core/schema.ts';
import { Pick, Row } from './fields.tsx';
import { exportVideo, outputSize, type ExportOptions } from './export.ts';

export function ExportDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const [options, setOptions] = useState<ExportOptions>({ format: 'mp4', height: project.height, fps: project.fps, quality: 'high' });
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [link, setLink] = useState<{ url: string; name: string } | null>(null);
  const abort = useRef<AbortController>(null);
  const set = (patch: Partial<ExportOptions>) => { setOptions({ ...options, ...patch }); setLink(null); setMessage(''); };
  // "p" names the short side, as in 1080p for both landscape and portrait.
  const short = Math.min(project.width, project.height);
  const heights = [...new Map([720, 1080, 1440, 2160].map((p) => [Math.round((p * project.height) / short), `${p}p`]).concat([[project.height, 'project size']]) as [number, string][])];
  const size = outputSize(project, options.height);

  async function run() {
    abort.current = new AbortController();
    setProgress(0); setLink(null); setMessage('');
    try {
      const result = await exportVideo(project, options, setProgress, abort.current.signal);
      const name = `export-${Date.now()}.${options.format}`;
      const saved = await fetch(`/api/files/exports/${name}`, { method: 'PUT', body: result.blob });
      setLink({ url: URL.createObjectURL(result.blob), name });
      setMessage(`${result.width}×${result.height}, ${result.frames} frames in ${result.seconds.toFixed(1)}s, ${(result.blob.size / 1e6).toFixed(1)} MB${saved.ok ? '. Also saved in the project exports folder.' : ''}`);
    } catch (error) {
      setMessage(abort.current.signal.aborted ? 'Export cancelled.' : `Export failed: ${(error as Error).message}`);
    } finally { setProgress(null); }
  }

  return (
    <div className="backdrop">
      <div className="dialog">
        <h3>Export</h3>
        <Row label="format"><Pick value={options.format} options={['mp4', 'webm']} onChange={(format) => set({ format })} /></Row>
        <Row label="resolution">
          <Select compact label="Resolution" value={String(options.height)} onChange={(value) => set({ height: Number(value) })} options={heights.map(([h, label]) => ({ value: String(h), label }))} />
        </Row>
        <Row label="frames per second"><Pick value={String(options.fps)} options={[...new Set(['24', '30', '60', String(project.fps)])]} onChange={(v) => set({ fps: Number(v) })} /></Row>
        <Row label="quality"><Pick value={options.quality} options={['medium', 'high', 'max']} onChange={(quality) => set({ quality })} /></Row>
        <p className="hint">Output: {size.width}×{size.height}</p>
        {progress !== null && <progress value={progress} />}
        {message && <p>{message}</p>}
        {link && <a className="download" href={link.url} download={link.name}>Download {link.name}</a>}
        <div className="buttons">
          {progress === null
            ? <><button className="primary" onClick={() => void run()}>Export</button><button onClick={onClose}>Close</button></>
            : <button onClick={() => abort.current?.abort()}>Cancel</button>}
        </div>
      </div>
    </div>
  );
}
