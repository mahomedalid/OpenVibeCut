import type { Model } from './api.ts';
import type { Clip, Element } from '../server/composition.ts';
import type { Panel } from './api.ts';

// Turns the project into timeline rows by what an editor thinks in: picture, camera, captions, layers, sound.
export interface Bar { key: string; panel: Panel; clip: Clip; element?: Element; start: number; duration: number; text: string; enter?: number }

/** Footage that follows a shot also follows its camera. */
export const shotOf = (panel: Panel, clip: Clip) => panel.clips.find((c) => c.id === clip.follows);

/** Puts bars that overlap on separate rows. */
export function pack<T extends { start: number; duration: number }>(items: T[]): T[][] {
  const rows: T[][] = [];
  for (const item of [...items].sort((a, b) => a.start - b.start)) {
    const free = rows.find((row) => { const last = row.at(-1)!; return item.start >= last.start + last.duration - 0.001; });
    if (free) free.push(item); else rows.push([item]);
  }
  return rows;
}

const words = (s = '') => s.replace(/\s+/g, ' ').trim();

export function rows(model: Model) {
  const effects: Bar[] = [], video: Bar[] = [], scenes: Bar[] = [], camera: Bar[] = [], captions: Bar[] = [], layers: Bar[] = [];
  for (const panel of model.panels) {
    const filled = new Set(panel.clips.map((c) => c.footage?.slot).filter(Boolean));
    const isCaptions = panel.name === 'captions';
    for (const clip of panel.clips) {
      const base = { panel, clip, start: clip.start, duration: clip.duration };
      if (clip.effect) { effects.push({ ...base, key: clip.id, text: clip.effect.name }); continue; }
      const own = panel.elements.filter((e) => e.clip === clip.id);
      if (clip.footage) video.push({ ...base, key: clip.id, text: clip.footage.src.split('/').pop() ?? clip.id });
      else if (isCaptions) { captions.push({ ...base, key: clip.id, text: words(own.find((e) => e.text)?.text) || clip.id }); continue; }
      else scenes.push({ ...base, key: clip.id, text: clip.id.replace(`${panel.name}-`, '') });
      const punched = clip.footage && Number(clip.footage.scale) > 1;
      if (clip.move && clip.move !== 'static') camera.push({ ...base, key: `${clip.id}:move`, text: clip.move });
      else if (punched) camera.push({ ...base, key: `${clip.id}:scale`, text: `punch ${clip.footage!.scale}x` });
      // Footage plays on its own clock; what was said is placed by where it sits in the recording.
      const take = panel.clips.find((c) => c.follows === clip.id && c.footage?.kind === 'video');
      for (const element of own) {
        if (element.style.display === 'none' || (element.slot !== undefined && filled.has(element.id))) continue;
        if (element.said) {
          const trim = take?.footage?.trim ?? 0, rate = take?.rate ?? 1;
          const from = Math.max(clip.start, clip.start + (element.said.at - trim) / rate), to = Math.min(clip.start + clip.duration, clip.start + (element.said.to - trim) / rate);
          if (to > from) captions.push({ key: element.id, panel, clip, element, start: from, duration: to - from, text: words(element.text) });
          continue;
        }
        const delay = Math.min(element.anim?.delay ?? 0, Math.max(0, clip.duration - 0.05));
        // Some motions use delay as a place in a row, not as seconds.
        const timed = element.anim && !['wave', 'voice', 'marquee'].includes(element.anim.how) ? element.anim : undefined;
        const start = clip.start + (timed ? delay : 0);
        layers.push({ key: element.id, panel, clip, element, start, duration: clip.start + clip.duration - start, enter: timed?.duration, text: words(element.text) || element.id.replace(`${panel.name}-`, '') });
      }
    }
  }
  const cuts = [...new Set(video.map((v) => +v.start.toFixed(3)))].filter((t) => t > 0).sort((a, b) => a - b);
  return { effects: pack(effects), video: pack(video), scenes: pack(scenes), camera: pack(camera), captions: pack(captions), layers: pack(layers), cuts };
}
