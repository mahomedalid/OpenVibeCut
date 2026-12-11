import {
  ALL_FORMATS, AudioBufferSource, BufferTarget, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output,
  NullTarget, QUALITY_HIGH, QUALITY_MEDIUM, QUALITY_VERY_HIGH, UrlSource, WebMOutputFormat, canEncodeAudio, canEncodeVideo, type Quality, type WrappedCanvas,
} from 'mediabunny';
import { totalDuration } from '../core/ops.ts';
import { renderFrame, type Drawable, type MediaProvider } from '../core/render.ts';
import { videoRequests } from '../core/timeline.ts';
import type { Project } from '../core/schema.ts';
import { mixDown } from './audio.ts';
import { assetUrl, imageDrawable, loadStatic } from './media.ts';

export interface ExportOptions { format: 'mp4' | 'webm'; height: number; fps: number; quality: 'medium' | 'high' | 'max' }
export interface ExportResult { encoder: string; blob: Blob; seconds: number; frames: number; width: number; height: number }

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
export const outputSize = (p: Project, height: number) => ({ width: even((p.width * height) / p.height), height: even(height) });

/** Decodes source video sequentially, one decoder per layer, which is far faster than seeking per frame. */
async function videoFrames(p: Project, times: number[]) {
  const wanted = new Map<string, { asset: string; times: number[] }>();
  for (const t of times) {
    for (const r of videoRequests(p, t)) {
      const entry = wanted.get(r.layerId) ?? { asset: r.asset, times: [] };
      entry.times.push(Math.max(0, r.time));
      wanted.set(r.layerId, entry);
    }
  }
  const streams = new Map<string, AsyncGenerator<WrappedCanvas | null>>();
  const inputs: Input[] = [];
  for (const [layerId, { asset, times: list }] of wanted) {
    const found = p.assets.find((a) => a.id === asset)!;
    const input = new Input({ source: new UrlSource(assetUrl(found)), formats: ALL_FORMATS });
    inputs.push(input);
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error(`cannot decode video "${found.name || found.src}"`);
    streams.set(layerId, new CanvasSink(track, { poolSize: 3 }).canvasesAtTimestamps(list));
  }
  const current = new Map<string, Drawable>();
  return {
    async advance(t: number) {
      for (const r of videoRequests(p, t)) {
        const next = await streams.get(r.layerId)!.next();
        const frame = next.value?.canvas;
        if (frame) current.set(r.layerId, { source: frame, width: frame.width, height: frame.height });
      }
    },
    provider: { image: (id) => imageDrawable(p, id), video: (layerId) => current.get(layerId) ?? null } satisfies MediaProvider,
    async dispose() {
      for (const s of streams.values()) await s.return(undefined);
      for (const i of inputs) i.dispose();
    },
  };
}

export interface Pipeline { cpuCanvas: boolean; hardwareAcceleration: 'prefer-hardware' | 'prefer-software' }
const PIPELINES: Pipeline[] = [
  { cpuCanvas: false, hardwareAcceleration: 'prefer-hardware' },
  { cpuCanvas: true, hardwareAcceleration: 'prefer-software' },
];
const chosen = new Map<string, Pipeline>();

/**
 * Which is faster, GPU canvas with the hardware encoder or CPU canvas with the software one,
 * differs several-fold between machines, so time a few frames of each and keep the winner.
 */
async function pickPipeline(codec: 'avc' | 'vp9', width: number, height: number, bitrate: Quality): Promise<Pipeline> {
  const key = `${codec}:${width}x${height}`;
  const known = chosen.get(key);
  if (known) return known;
  let best: Pipeline | null = null, bestTime = Infinity;
  for (const pipeline of PIPELINES) {
    if (!(await canEncodeVideo(codec, { width, height, bitrate, hardwareAcceleration: pipeline.hardwareAcceleration }))) continue;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: pipeline.cpuCanvas })!;
    const output = new Output({ format: codec === 'avc' ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new NullTarget() });
    const source = new CanvasSource(canvas, { codec, bitrate, hardwareAcceleration: pipeline.hardwareAcceleration });
    output.addVideoTrack(source);
    try {
      await output.start();
      const began = performance.now();
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = `hsl(${i * 30} 50% 40%)`;
        ctx.fillRect(0, 0, width, height);
        await source.add(i / 30, 1 / 30);
      }
      await output.finalize();
      const took = performance.now() - began;
      if (took < bestTime) { best = pipeline; bestTime = took; }
    } catch { await output.cancel().catch(() => {}); }
  }
  if (!best) throw new Error(`this machine cannot encode ${codec} at ${width}x${height}; try a lower resolution or WebM`);
  chosen.set(key, best);
  return best;
}

/** Renders one frame at any time to a canvas. */
export async function stillFrame(p: Project, time: number, height: number) {
  await loadStatic(p);
  const { width, height: h } = outputSize(p, height);
  const canvas = new OffscreenCanvas(width, h);
  const frames = await videoFrames(p, [time]);
  try {
    await frames.advance(time);
    renderFrame(canvas.getContext('2d', { alpha: false })!, p, time, frames.provider, h / p.height);
  } finally { await frames.dispose(); }
  return canvas;
}

export async function exportVideo(p: Project, options: ExportOptions, onProgress: (share: number) => void = () => {}, signal?: AbortSignal): Promise<ExportResult> {
  const started = performance.now();
  await loadStatic(p);
  const { width, height } = outputSize(p, options.height);
  const bitrate = { medium: QUALITY_MEDIUM, high: QUALITY_HIGH, max: QUALITY_VERY_HIGH }[options.quality];
  const mp4 = options.format === 'mp4';
  const codec = mp4 ? 'avc' : 'vp9';
  const pipeline = await pickPipeline(codec, width, height, bitrate);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: pipeline.cpuCanvas })!;
  const target = new BufferTarget();
  const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target });
  const video = new CanvasSource(canvas, { codec, bitrate, hardwareAcceleration: pipeline.hardwareAcceleration });
  output.addVideoTrack(video, { frameRate: options.fps });

  const mix = await mixDown(p);
  let audio: AudioBufferSource | null = null;
  if (mix) {
    const audioCodec = mp4 && (await canEncodeAudio('aac')) ? 'aac' : 'opus';
    audio = new AudioBufferSource({ codec: audioCodec, bitrate: QUALITY_HIGH });
    output.addAudioTrack(audio);
  }

  const count = Math.max(1, Math.round(totalDuration(p) * options.fps));
  const times = Array.from({ length: count }, (_, i) => i / options.fps);
  const frames = await videoFrames(p, times);
  try {
    await output.start();
    const audioDone = audio && mix ? audio.add(mix).then(() => audio.close()) : Promise.resolve();
    for (let i = 0; i < count; i++) {
      signal?.throwIfAborted();
      await frames.advance(times[i]);
      renderFrame(ctx, p, times[i], frames.provider, height / p.height);
      await video.add(times[i], 1 / options.fps);
      if (i % 15 === 0) onProgress(i / count);
    }
    video.close();
    await audioDone;
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally { await frames.dispose(); }

  onProgress(1);
  return { encoder: pipeline.hardwareAcceleration, blob: new Blob([target.buffer!], { type: mp4 ? 'video/mp4' : 'video/webm' }), seconds: (performance.now() - started) / 1000, frames: count, width, height };
}
