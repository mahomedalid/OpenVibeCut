import type { AnimProp, Ease, Layer, Motion } from './schema.ts';

export function ease(name: Ease, t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  switch (name) {
    case 'linear': return t;
    case 'in': return t * t * t;
    case 'out': return 1 - (1 - t) ** 3;
    case 'inOut': return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    case 'outBack': return 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
    case 'outExpo': return 1 - 2 ** (-10 * t);
    case 'spring': return 1 - Math.exp(-6 * t) * Math.cos(11 * t);
  }
}

export function keyframed(layer: Layer, prop: AnimProp, t: number, fallback: number): number {
  const list = layer.keyframes[prop];
  if (!list?.length) return fallback;
  const sorted = [...list].sort((a, b) => a.t - b.t);
  if (t <= sorted[0].t) return sorted[0].v;
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1], b = sorted[i];
    if (t <= b.t) return a.v + (b.v - a.v) * ease(b.ease, (t - a.t) / (b.t - a.t || 1));
  }
  return sorted[sorted.length - 1].v;
}

export interface LayerState {
  x: number; y: number; w: number; h: number;
  rotation: number; opacity: number; scale: number; blur: number;
  /** 0..1 share of text characters shown */
  typed: number;
  /** 0..1 share of the layer revealed left to right */
  reveal: number;
}

function applyMotion(state: LayerState, motion: Motion, progress: number) {
  const p = ease(motion.ease, progress);
  const away = 1 - p;
  const fade = Math.min(1, Math.max(0, p));
  switch (motion.type) {
    case 'fade': state.opacity *= fade; break;
    case 'slideUp': state.y += away * state.h * 0.6; state.opacity *= fade; break;
    case 'slideDown': state.y -= away * state.h * 0.6; state.opacity *= fade; break;
    case 'slideLeft': state.x += away * state.w * 0.4; state.opacity *= fade; break;
    case 'slideRight': state.x -= away * state.w * 0.4; state.opacity *= fade; break;
    case 'scale': state.scale *= 0.7 + 0.3 * p; state.opacity *= fade; break;
    case 'blur': state.blur += Math.max(0, away) * 24; state.opacity *= fade; break;
    case 'typewriter': state.typed = Math.min(state.typed, fade); break;
    case 'wipe': state.reveal = Math.min(state.reveal, fade); break;
  }
}

/** Visual state of a layer at `time` (scene-local), or null when it is not on screen. */
export function layerState(layer: Layer, time: number, sceneDuration: number): LayerState | null {
  const end = layer.end ?? sceneDuration;
  if (layer.hidden || time < layer.start || time > end || (time === end && end < sceneDuration)) return null;
  const t = time - layer.start;
  const state: LayerState = {
    x: keyframed(layer, 'x', t, layer.x), y: keyframed(layer, 'y', t, layer.y),
    w: keyframed(layer, 'w', t, layer.w), h: keyframed(layer, 'h', t, layer.h),
    rotation: keyframed(layer, 'rotation', t, layer.rotation),
    opacity: keyframed(layer, 'opacity', t, layer.opacity),
    scale: keyframed(layer, 'scale', t, 1), blur: keyframed(layer, 'blur', t, 0),
    typed: 1, reveal: 1,
  };
  if (layer.enter) applyMotion(state, layer.enter, (t - layer.enter.delay) / layer.enter.duration);
  if (layer.exit) applyMotion(state, { ...layer.exit, ease: 'out' }, 1 - (time - (end - layer.exit.duration)) / layer.exit.duration);
  return state;
}
