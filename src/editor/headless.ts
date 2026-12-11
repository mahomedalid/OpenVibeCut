import { ALL_FORMATS, Input, UrlSource, VideoSampleSink } from 'mediabunny';
import type { Project } from '../core/schema.ts';
import { analyzeVideo } from './analyze.ts';
import { exportVideo, stillFrame, type ExportOptions } from './export.ts';

const loadProject = async (): Promise<Project> => (await (await fetch('/api/project')).json()).project;

const dataUrl = async (canvas: OffscreenCanvas) => {
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
  return new Promise<string>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as string); r.readAsDataURL(blob); });
};

/** Functions the CLI and MCP server call inside a headless browser. Same code as the editor. */
export const api = {
  analyze: (path: string) => analyzeVideo(path),

  async frame(time: number, height = 540) {
    return dataUrl(await stillFrame(await loadProject(), time, height));
  },

  /** Reference on the left, our render on the right, with a 0..100 pixel similarity. */
  async compare(time: number, referencePath: string) {
    const p = await loadProject();
    const mine = await stillFrame(p, time, 360);
    const reference: Project = {
      ...p, audio: [], assets: [{ id: 'ref', kind: 'video', src: 'assets/ref', name: '' }],
      scenes: [{ id: 's', name: '', duration: time + 1, background: '#000', transition: { type: 'cut', duration: 0 }, layers: [
        { id: 'l', name: '', type: 'video', asset: 'ref', fit: 'contain', radius: 0, trimStart: 0, volume: 0, x: 0, y: 0, w: p.width, h: p.height, rotation: 0, opacity: 1, start: 0, hidden: false, keyframes: {} },
      ] }],
    };
    reference.assets[0].src = referencePath;
    const theirs = await stillFrame(reference, time, 360);
    const sheet = new OffscreenCanvas(mine.width * 2 + 8, mine.height);
    const ctx = sheet.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(theirs, 0, 0);
    ctx.drawImage(mine, mine.width + 8, 0);
    const a = ctx.getImageData(0, 0, mine.width, mine.height).data;
    const b = ctx.getImageData(mine.width + 8, 0, mine.width, mine.height).data;
    let sum = 0;
    for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    return { image: await dataUrl(sheet), similarity: Math.round(1000 * (1 - sum / ((a.length / 4) * 765))) / 10 };
  },

  /** A contact sheet of one region of a video at the given times, for close study. */
  async sheet(path: string, times: number[], crop: { x: number; y: number; w: number; h: number }, cell = 320, columns = 6) {
    const input = new Input({ source: new UrlSource('/' + path), formats: ALL_FORMATS });
    try {
      const track = (await input.getPrimaryVideoTrack())!;
      const height = Math.round((cell * crop.h) / crop.w);
      const canvas = new OffscreenCanvas(cell * columns, (height + 16) * Math.ceil(times.length / columns));
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      let i = 0;
      for await (const sample of new VideoSampleSink(track, { hardwareAcceleration: 'prefer-software' }).samplesAtTimestamps(times)) {
        const x = (i % columns) * cell, y = Math.floor(i / columns) * (height + 16);
        ctx.fillStyle = '#400';
        ctx.fillRect(x, y, cell, 16);
        ctx.fillStyle = '#fff';
        ctx.font = '12px monospace';
        ctx.fillText(`${times[i].toFixed(2)}s`, x + 4, y + 12);
        if (sample) { sample.draw(ctx, crop.x, crop.y, crop.w, crop.h, x, y + 16, cell, height); sample.close(); }
        i++;
      }
      return dataUrl(canvas);
    } finally { input.dispose(); }
  },

  async export(options: Partial<ExportOptions>, name: string) {
    const p = await loadProject();
    const full: ExportOptions = { format: 'mp4', height: p.height, fps: p.fps, quality: 'high', ...options };
    const result = await exportVideo(p, full);
    const saved = await fetch(`/api/files/exports/${encodeURIComponent(name)}`, { method: 'PUT', body: result.blob });
    if (!saved.ok) throw new Error('could not save export');
    return { encoder: result.encoder, path: `exports/${name}`, seconds: result.seconds, frames: result.frames, width: result.width, height: result.height, bytes: result.blob.size };
  },
};

export type HeadlessApi = typeof api;
declare global { interface Window { openvibecut?: HeadlessApi } }
