import { layerState } from './animate.ts';
import { sceneAt } from './ops.ts';
import type { Project, Scene } from './schema.ts';

export interface VideoRequest { layerId: string; asset: string; time: number }

/** Source video frames that `renderFrame` will ask for at `time`. */
export function videoRequests(p: Project, time: number): VideoRequest[] {
  const { scene, index, local } = sceneAt(p, time);
  const collect = (s: Scene, t: number) => s.layers.flatMap((l) =>
    l.type === 'video' && layerState(l, t, s.duration) ? [{ layerId: l.id, asset: l.asset, time: l.trimStart + t - l.start }] : []);
  const inTransition = index > 0 && scene.transition.type !== 'cut' && local < scene.transition.duration;
  return [...(inTransition ? collect(p.scenes[index - 1], p.scenes[index - 1].duration) : []), ...collect(scene, local)];
}

export interface AudioClip { asset: string; start: number; trimStart: number; duration?: number; volume: number; fadeIn: number; fadeOut: number }

/** Every audible clip, from music tracks and from video layers. */
export function audioClips(p: Project): AudioClip[] {
  const clips: AudioClip[] = [...p.audio];
  let start = 0;
  for (const s of p.scenes) {
    for (const l of s.layers) {
      if (l.type !== 'video' || l.hidden || l.volume <= 0) continue;
      const from = Math.max(0, l.start);
      const length = Math.min(l.end ?? s.duration, s.duration) - from;
      if (length > 0) clips.push({ asset: l.asset, start: start + from, trimStart: l.trimStart + from - l.start, duration: length, volume: l.volume, fadeIn: 0, fadeOut: 0 });
    }
    start += s.duration;
  }
  return clips;
}
