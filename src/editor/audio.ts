import { totalDuration } from '../core/ops.ts';
import { audioClips } from '../core/timeline.ts';
import type { Project } from '../core/schema.ts';
import { assetUrl } from './media.ts';

const RATE = 48000;
const cache = new Map<string, Promise<AudioBuffer | null>>();

export function decodeAudio(url: string) {
  let hit = cache.get(url);
  if (!hit) {
    hit = fetch(url)
      .then((r) => r.arrayBuffer())
      .then((data) => new OfflineAudioContext(2, 1, RATE).decodeAudioData(data))
      .catch(() => null); // silent video or unsupported codec
    cache.set(url, hit);
  }
  return hit;
}

async function schedule(ctx: BaseAudioContext, p: Project, from: number) {
  const decoded = await Promise.all(audioClips(p).map(async (clip) => {
    const asset = p.assets.find((a) => a.id === clip.asset);
    return { clip, buffer: asset ? await decodeAudio(assetUrl(asset)) : null };
  }));
  const total = totalDuration(p);
  const now = ctx.currentTime;
  let count = 0;
  for (const { clip, buffer } of decoded) {
    if (!buffer) continue;
    const length = Math.min(clip.duration ?? Infinity, buffer.duration - clip.trimStart, total - clip.start);
    const end = clip.start + length;
    if (length <= 0 || end <= from) continue;
    const begin = Math.max(clip.start, from);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    const level = (t: number) => clip.volume
      * Math.min(1, clip.fadeIn ? (t - clip.start) / clip.fadeIn : 1)
      * Math.min(1, clip.fadeOut ? (end - t) / clip.fadeOut : 1);
    const points = [begin, clip.start + clip.fadeIn, end - clip.fadeOut, end].filter((t) => t >= begin && t <= end).sort((a, b) => a - b);
    gain.gain.setValueAtTime(Math.max(0, level(begin)), now + begin - from);
    for (const t of points) gain.gain.linearRampToValueAtTime(Math.max(0, level(t)), now + t - from);
    source.connect(gain).connect(ctx.destination);
    source.start(now + begin - from, clip.trimStart + begin - clip.start, end - begin);
    count++;
  }
  return count;
}

export async function mixDown(p: Project): Promise<AudioBuffer | null> {
  if (!audioClips(p).length) return null;
  const ctx = new OfflineAudioContext(2, Math.ceil(totalDuration(p) * RATE), RATE);
  return (await schedule(ctx, p, 0)) ? ctx.startRendering() : null;
}

export async function playAudio(p: Project, from: number): Promise<() => void> {
  const ctx = new AudioContext({ sampleRate: RATE });
  await schedule(ctx, p, from);
  return () => void ctx.close();
}
