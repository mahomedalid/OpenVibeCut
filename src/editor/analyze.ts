import { ALL_FORMATS, BlobSource, Input, UrlSource, VideoSampleSink } from 'mediabunny';
import { decodeAudio } from './audio.ts';
import { mapOf, type ShotMap } from '../server/motionmap.ts';

export interface Shot { index: number; start: number; end: number; sheet: string; palette: string[]; motion: number[]; map?: ShotMap }
export interface Analysis {
  source: string; duration: number; width: number; height: number; fps: number;
  shots: Shot[]; beats: number[]; bpm: number | null; tookSeconds: number;
  /** Loudness of the sound every tenth of a second, 0 to 100. */
  loud?: number[];
}

/** Cells measured across the frame, for what is on screen and what moves. */
export const gridFor = (width: number, height: number) => ({ gw: 96, gh: Math.max(32, Math.min(180, Math.round((96 * height) / width))) });
const SLICE = 0.1;

/** Brightness of each cell, from the plane that carries it. */
function luma(data: Uint8Array, layout: { offset: number; stride: number }[], width: number, height: number, gw: number, gh: number) {
  const out = new Uint8Array(gw * gh), packed = layout.length === 1, plane = layout[0];
  for (let y = 0; y < gh; y++) {
    const row = plane.offset + Math.floor(((y + 0.5) * height) / gh) * plane.stride;
    for (let x = 0; x < gw; x++) {
      const column = Math.floor(((x + 0.5) * width) / gw);
      out[y * gw + x] = packed ? (data[row + column * 4] + data[row + column * 4 + 1] + data[row + column * 4 + 2]) / 3 : data[row + column];
    }
  }
  return out;
}

function loudness(buffer: AudioBuffer) {
  const data = buffer.getChannelData(0), hop = Math.round(buffer.sampleRate * SLICE), out: number[] = [];
  for (let i = 0; i + hop <= data.length && out.length < 6000; i += hop) { let sum = 0; for (let j = i; j < i + hop; j += 4) sum += data[j] * data[j]; out.push(Math.sqrt(sum / (hop / 4))); }
  const peak = Math.max(...out, 1e-6);
  return out.map((v) => Math.round((100 * v) / peak));
}

// Analysis reads every frame back to the CPU, where software decoding avoids a slow GPU round trip.
const DECODE = { hardwareAcceleration: 'prefer-software' } as const;

type Put = (path: string, body: Blob | string) => Promise<void>;
const put: Put = (path, body) => fetch(`/api/files/${path}`, { method: 'PUT', body }).then((r) => { if (!r.ok) throw new Error(`save failed: ${path}`); });

/** 64x36 samples of every plane (or of every channel for packed formats). */
function thumbnail(data: Uint8Array, layout: { offset: number; stride: number }[], width: number, height: number, format: string) {
  const packed = layout.length === 1;
  const planes = layout.map((plane, i) => {
    const half = i > 0, tall = half && !format.startsWith('I444') && !format.startsWith('I422');
    return { ...plane, w: half && !format.startsWith('I444') && format !== 'NV12' ? width >> 1 : width, h: tall ? height >> 1 : height };
  });
  const out = new Uint8Array(64 * 36 * (packed ? 3 : planes.length));
  let n = 0;
  for (const plane of planes) {
    for (let y = 0; y < 36; y++) {
      const row = plane.offset + Math.floor(((y + 0.5) * plane.h) / 36) * plane.stride;
      for (let x = 0; x < 64; x++) {
        const column = Math.floor(((x + 0.5) * plane.w) / 64);
        if (packed) for (let c = 0; c < 3; c++) out[n++] = data[row + column * 4 + c];
        else out[n++] = data[row + column];
      }
    }
  }
  return out;
}

function findCuts(times: number[], diffs: number[]) {
  const cuts: number[] = [];
  for (let i = 1; i < diffs.length; i++) {
    const near = diffs.slice(Math.max(1, i - 8), i + 9).filter((_, k, a) => a.length > 1).sort((a, b) => a - b);
    const median = near[Math.floor(near.length / 2)] ?? 0;
    // A cut is a jump that stands well above the movement around it.
    if (diffs[i] > 14 && diffs[i] > median * 3 + 6 && times[i] - (cuts.at(-1) ?? 0) > 0.25) cuts.push(times[i]);
  }
  return cuts;
}

export function findBeats(buffer: AudioBuffer) {
  const data = buffer.getChannelData(0);
  const hop = Math.round(buffer.sampleRate / 100);
  const energy: number[] = [];
  for (let i = 0; i + hop <= data.length; i += hop) {
    let sum = 0;
    for (let j = i; j < i + hop; j++) sum += data[j] * data[j];
    energy.push(Math.sqrt(sum / hop));
  }
  const rise = energy.map((e, i) => Math.max(0, e - (energy[i - 1] ?? 0)));
  const mean = rise.reduce((a, b) => a + b, 0) / (rise.length || 1);
  const std = Math.sqrt(rise.reduce((a, b) => a + (b - mean) ** 2, 0) / (rise.length || 1));
  const beats: number[] = [];
  rise.forEach((v, i) => {
    if (v > mean + 2 * std && v >= (rise[i - 1] ?? 0) && v >= (rise[i + 1] ?? 0) && i / 100 - (beats.at(-1) ?? -1) > 0.12) beats.push(i / 100);
  });
  let best = 0, lag = 0;
  for (let l = 33; l <= 100 && l < rise.length / 2; l++) {
    let score = 0;
    for (let i = l; i < rise.length; i++) score += rise[i] * rise[i - l];
    score /= rise.length - l;
    if (score > best) { best = score; lag = l; }
  }
  return { beats, bpm: lag ? Math.round(6000 / lag) : null };
}

function palette(counts: Map<number, number>) {
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([key]) => '#' + [key >> 8, (key >> 4) & 15, key & 15].map((n) => (n * 17).toString(16).padStart(2, '0')).join(''));
}

/** Measures a reference video: cuts, per-shot frame sheets, colours, movement and beats. */
export async function analyzeVideo(path: string, onProgress: (share: number) => void = () => {}, file?: Blob, save: Put = put): Promise<Analysis> {
  const started = performance.now();
  const url = file ? URL.createObjectURL(file) : '/' + path.split('/').map(encodeURIComponent).join('/');
  const input = new Input({ source: file ? new BlobSource(file) : new UrlSource(url), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error('this video format cannot be decoded');
    const duration = await track.computeDuration();
    const width = await track.getDisplayWidth(), height = await track.getDisplayHeight();

    // Reading the raw planes of software-decoded frames is far faster than drawing them.
    const times: number[] = [], diffs: number[] = [];
    const { gw, gh } = gridFor(width, height);
    // Per tenth of a second, how much each cell changed: the raw material of the motion map. Kept only for short videos.
    const keepMotion = duration <= 150;
    const slices = new Map<number, Uint8Array>();
    let before: Uint8Array | null = null;
    let previous: Uint8Array | null = null, buffer = new Uint8Array(0);
    for await (const sample of new VideoSampleSink(track, DECODE).samples()) {
      const timestamp = sample.timestamp;
      const size = sample.allocationSize();
      if (buffer.length < size) buffer = new Uint8Array(size);
      const layout = await sample.copyTo(buffer);
      const grid = thumbnail(buffer, layout, sample.codedWidth, sample.codedHeight, String(sample.format));
      if (keepMotion) {
        const now = luma(buffer, layout, sample.codedWidth, sample.codedHeight, gw, gh);
        if (before) {
          const bin = Math.floor(timestamp / SLICE);
          const cells = slices.get(bin) ?? new Uint8Array(gw * gh);
          for (let i = 0; i < now.length; i++) { const d = Math.abs(now[i] - before[i]); if (d > cells[i]) cells[i] = d; }
          slices.set(bin, cells);
        }
        before = now;
      }
      sample.close();
      let sum = 0;
      // Packed formats carry three channels per position; average those so both layouts score alike.
      if (previous) for (let i = 0; i < grid.length; i++) sum += Math.abs(grid[i] - previous[i]) / (layout.length === 1 ? 3 : 1);
      times.push(timestamp);
      // Per sample position, so colour planes add to the brightness change instead of diluting it.
      diffs.push(sum / (64 * 36));
      previous = grid;
      if (times.length % 30 === 0) onProgress(0.6 * Math.min(1, timestamp / duration));
    }

    const bounds = [0, ...findCuts(times, diffs), duration];
    const cell = { w: 480, h: Math.max(2, Math.round((480 * height) / width)) };
    const folder = path.split('/').pop()!.replace(/\.[^.]+$/, '');
    const shotStamps = bounds.slice(0, -1).map((start, i) =>
      Array.from({ length: 8 }, (_, k) => Math.max(start, start + ((bounds[i + 1] - start - 0.04) * k) / 7)));
    // One ascending request decodes each packet at most once.
    const samples = new VideoSampleSink(track, DECODE).samplesAtTimestamps(shotStamps.flat());
    const shots: Shot[] = [];
    for (let index = 0; index < bounds.length - 1; index++) {
      const start = bounds[index], end = bounds[index + 1];
      const stamps = shotStamps[index];
      const sheet = new OffscreenCanvas(cell.w * 4, (cell.h + 24) * 2);
      const ctx = sheet.getContext('2d', { willReadFrequently: true })!;
      const colours = new Map<number, number>();
      const pictures: { data: Uint8ClampedArray; width: number; height: number }[] = [];
      for (let n = 0; n < stamps.length; n++) {
        const sample = (await samples.next()).value;
        const x = (n % 4) * cell.w, y = Math.floor(n / 4) * (cell.h + 24);
        ctx.fillStyle = '#000';
        ctx.fillRect(x, y, cell.w, 24);
        ctx.fillStyle = '#fff';
        ctx.font = '16px monospace';
        ctx.fillText(`${stamps[n].toFixed(2)}s`, x + 6, y + 17);
        if (sample) {
          sample.draw(ctx, x, y + 24, cell.w, cell.h);
          sample.close();
          const picture = ctx.getImageData(x, y + 24, cell.w, cell.h);
          const data = picture.data;
          pictures.push({ data, width: cell.w, height: cell.h });
          for (let i = 0; i < data.length; i += 4 * 97) {
            const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
            colours.set(key, (colours.get(key) ?? 0) + 1);
          }
        }
      }
      const name = `analysis/${folder}/shot-${String(index + 1).padStart(3, '0')}.jpg`;
      await save(name, await sheet.convertToBlob({ type: 'image/jpeg', quality: 0.85 }));
      // Movement per tenth of a second, skipping the cut frame itself.
      const motion: number[] = [];
      for (let t = start; t < end; t += 0.1) {
        const values = diffs.filter((_, i) => times[i] > start && times[i] >= t && times[i] < Math.min(end, t + 0.1));
        motion.push(Math.round(10 * (values.reduce((a, b) => a + b, 0) / (values.length || 1))) / 10);
      }
      let map: ShotMap | undefined;
      if (keepMotion && pictures.length) {
        // The cut frame itself changes everything, so the first and last slices of a shot are left out.
        const mine = [...slices].filter(([bin]) => bin * SLICE >= start + 0.12 && bin * SLICE + SLICE <= end - 0.04).sort((a, b) => a[0] - b[0]).map(([bin, energy]) => ({ t: bin * SLICE, energy }));
        map = mapOf(pictures, mine, gw, gh);
        // What colour each mover is: read from the frame nearest its middle, at the middle of its box.
        for (const t of map.tracks) {
          const p = t.path[Math.floor(t.path.length / 2)], pic = pictures[Math.max(0, Math.min(pictures.length - 1, Math.round(((p.t - start) / Math.max(0.01, end - start)) * (pictures.length - 1))))];
          const px = Math.min(pic.width - 1, Math.max(0, Math.round((p.x + p.w / 2) * pic.width))), py = Math.min(pic.height - 1, Math.max(0, Math.round((p.y + p.h / 2) * pic.height))), i = (py * pic.width + px) * 4;
          t.colour = '#' + [0, 1, 2].map((k) => pic.data[i + k].toString(16).padStart(2, '0')).join('');
        }
      }
      shots.push({ index: index + 1, start, end, sheet: name, palette: palette(colours), motion, ...(map ? { map } : {}) });
      onProgress(0.6 + (0.4 * (index + 1)) / (bounds.length - 1));
    }

    const sound = await decodeAudio(url);
    const analysis: Analysis = {
      source: path, duration, width, height,
      fps: times.length > 1 ? Math.round((100 * (times.length - 1)) / (times.at(-1)! - times[0])) / 100 : 30,
      shots, ...(sound ? { ...findBeats(sound), loud: loudness(sound) } : { beats: [], bpm: null }),
      tookSeconds: (performance.now() - started) / 1000,
    };
    const json = JSON.stringify(analysis, null, 2);
    await save(`analysis/${folder}/analysis.json`, json);
    await save('analysis/latest.json', json);
    return analysis;
  } finally { input.dispose(); if (file) URL.revokeObjectURL(url); }
}
