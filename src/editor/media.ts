import type { Drawable, MediaProvider } from '../core/render.ts';
import type { Asset, Project } from '../core/schema.ts';

export const assetUrl = (a: Asset) => `/${a.src.split('/').map(encodeURIComponent).join('/')}`;
export const fontName = (a: Asset) => a.name.replace(/\.[^.]+$/, '');

const images = new Map<string, ImageBitmap | null>();
const fonts = new Set<string>();

/** Loads every image and font the project needs; cached across calls. */
export async function loadStatic(p: Project) {
  await Promise.all(p.assets.map(async (a) => {
    try {
      if (a.kind === 'image' && !images.has(a.src)) {
        const blob = await (await fetch(assetUrl(a))).blob();
        images.set(a.src, await createImageBitmap(blob));
      }
      if (a.kind === 'font' && !fonts.has(a.src)) {
        const face = new FontFace(fontName(a), `url("${assetUrl(a)}")`);
        document.fonts.add(await face.load());
        fonts.add(a.src);
      }
    } catch (error) {
      console.warn(`could not load ${a.src}`, error);
      if (a.kind === 'image') images.set(a.src, null);
    }
  }));
  await document.fonts.ready;
}

export function imageDrawable(p: Project, id: string): Drawable | null {
  const asset = p.assets.find((a) => a.id === id);
  const bitmap = asset && images.get(asset.src);
  return bitmap ? { source: bitmap, width: bitmap.width, height: bitmap.height } : null;
}

/** Live preview: one <video> element per layer, nudged to follow the playhead. */
export function previewMedia(getProject: () => Project, isPlaying: () => boolean, redraw: () => void) {
  const videos = new Map<string, HTMLVideoElement>();
  const used = new Set<string>();
  const provider: MediaProvider = {
    image: (id) => imageDrawable(getProject(), id),
    video(layerId, assetId, time) {
      const asset = getProject().assets.find((a) => a.id === assetId);
      if (!asset) return null;
      const key = `${layerId}:${asset.src}`;
      let el = videos.get(key);
      if (!el) {
        el = document.createElement('video');
        el.muted = true;
        el.preload = 'auto';
        el.src = assetUrl(asset);
        el.addEventListener('seeked', redraw);
        el.addEventListener('loadeddata', redraw);
        videos.set(key, el);
      }
      used.add(key);
      const target = Math.max(0, Math.min(time, (el.duration || time + 1) - 0.01));
      const drift = Math.abs(el.currentTime - target);
      if (isPlaying()) {
        if (drift > 0.25) el.currentTime = target;
        if (el.paused) void el.play().catch(() => {});
      } else {
        if (!el.paused) el.pause();
        if (drift > 0.02 && !el.seeking) el.currentTime = target;
      }
      return el.readyState >= 2 ? { source: el, width: el.videoWidth, height: el.videoHeight } : null;
    },
  };
  /** Call after each draw to stop videos that left the screen. */
  const sweep = () => {
    for (const [key, el] of videos) if (!used.has(key) && !el.paused) el.pause();
    used.clear();
  };
  return { provider, sweep };
}
