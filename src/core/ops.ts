import type { Layer, Project, Scene } from './schema.ts';

export const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 8)}`;

export const totalDuration = (p: Project) => p.scenes.reduce((sum, s) => sum + s.duration, 0);

export function sceneAt(p: Project, time: number) {
  let start = 0;
  for (let index = 0; index < p.scenes.length; index++) {
    const scene = p.scenes[index];
    if (time < start + scene.duration || index === p.scenes.length - 1) {
      return { scene, index, start, local: Math.min(Math.max(0, time - start), scene.duration) };
    }
    start += scene.duration;
  }
  throw new Error('project has no scenes');
}

export const sceneStart = (p: Project, id: string) => {
  let start = 0;
  for (const s of p.scenes) { if (s.id === id) return start; start += s.duration; }
  return 0;
};

const mapScenes = (p: Project, fn: (s: Scene) => Scene): Project => ({ ...p, scenes: p.scenes.map(fn) });

export const updateScene = (p: Project, id: string, patch: Partial<Scene>) =>
  mapScenes(p, (s) => (s.id === id ? { ...s, ...patch } : s));

export const updateLayer = (p: Project, id: string, patch: Record<string, unknown>) =>
  mapScenes(p, (s) => ({ ...s, layers: s.layers.map((l) => (l.id === id ? ({ ...l, ...patch, id } as Layer) : l)) }));

export const addLayer = (p: Project, sceneId: string, layer: Layer) =>
  mapScenes(p, (s) => (s.id === sceneId ? { ...s, layers: [...s.layers, layer] } : s));

export const removeLayer = (p: Project, id: string) =>
  mapScenes(p, (s) => ({ ...s, layers: s.layers.filter((l) => l.id !== id) }));

export function moveLayer(p: Project, id: string, delta: number) {
  return mapScenes(p, (s) => {
    const from = s.layers.findIndex((l) => l.id === id);
    if (from < 0) return s;
    const layers = [...s.layers];
    const [layer] = layers.splice(from, 1);
    layers.splice(Math.max(0, Math.min(layers.length, from + delta)), 0, layer);
    return { ...s, layers };
  });
}

export function moveScene(p: Project, id: string, toIndex: number): Project {
  const scenes = [...p.scenes];
  const from = scenes.findIndex((s) => s.id === id);
  if (from < 0) return p;
  const [scene] = scenes.splice(from, 1);
  scenes.splice(Math.max(0, Math.min(scenes.length, toIndex)), 0, scene);
  return { ...p, scenes };
}

export const removeScene = (p: Project, id: string): Project =>
  p.scenes.length < 2 ? p : { ...p, scenes: p.scenes.filter((s) => s.id !== id) };

const freshIds = (s: Scene): Scene => ({ ...s, id: uid('scene'), layers: s.layers.map((l) => ({ ...l, id: uid('layer') })) });

export function duplicateScene(p: Project, id: string): Project {
  const index = p.scenes.findIndex((s) => s.id === id);
  if (index < 0) return p;
  const scenes = [...p.scenes];
  scenes.splice(index + 1, 0, freshIds(structuredClone(scenes[index])));
  return { ...p, scenes };
}

/** Cut one scene into two at `at` seconds (scene-local). Playback across the cut is unchanged. */
export function splitScene(p: Project, id: string, at: number): Project {
  const index = p.scenes.findIndex((s) => s.id === id);
  const scene = p.scenes[index];
  if (!scene || at <= 0.05 || at >= scene.duration - 0.05) return p;

  const first: Scene = {
    ...scene,
    duration: at,
    layers: scene.layers.filter((l) => l.start < at).map((l) => {
      const end = l.end ?? scene.duration;
      // A layer that continues past the cut must not play its exit early.
      return end > at ? { ...l, end: undefined, exit: undefined } : l;
    }),
  };
  const second: Scene = {
    ...scene,
    id: uid('scene'),
    name: `${scene.name} (2)`,
    duration: scene.duration - at,
    transition: { type: 'cut', duration: 0 },
    layers: scene.layers.filter((l) => (l.end ?? scene.duration) > at).map((l) => {
      const shifted = {
        ...l,
        id: uid('layer'),
        start: Math.max(0, l.start - at),
        end: l.end === undefined ? undefined : l.end - at,
        enter: l.start < at ? undefined : l.enter,
        keyframes: Object.fromEntries(
          Object.entries(l.keyframes).map(([k, list]) => [k, list.map((f) => ({ ...f, t: f.t - Math.max(0, at - l.start) }))]),
        ),
      } as Layer;
      if (shifted.type === 'video') shifted.trimStart += Math.max(0, at - l.start);
      return shifted;
    }),
  };
  const scenes = [...p.scenes];
  scenes.splice(index, 1, first, second);
  return { ...p, scenes };
}

/** Changes the canvas size, scaling layers to fit and keeping them centred (backgrounds keep filling). */
export function resizeProject(p: Project, width: number, height: number): Project {
  const k = Math.min(width / p.width, height / p.height);
  const dx = (width - p.width * k) / 2, dy = (height - p.height * k) / 2;
  const fit = (l: Layer): Layer => {
    const full = l.x <= 0 && l.y <= 0 && l.x + l.w >= p.width && l.y + l.h >= p.height;
    if (full) return { ...l, x: 0, y: 0, w: width, h: height, keyframes: {} };
    const factor: Record<string, (v: number) => number> = { x: (v) => v * k + dx, y: (v) => v * k + dy, w: (v) => v * k, h: (v) => v * k };
    const keyframes = Object.fromEntries(Object.entries(l.keyframes).map(([name, list]) =>
      [name, factor[name] ? list.map((f) => ({ ...f, v: factor[name](f.v) })) : list]));
    const next = { ...l, x: l.x * k + dx, y: l.y * k + dy, w: l.w * k, h: l.h * k, keyframes } as Layer;
    if (next.type === 'text') { next.fontSize *= k; next.letterSpacing *= k; }
    if ('radius' in next) next.radius *= k;
    return next;
  };
  return { ...p, width, height, scenes: p.scenes.map((s) => ({ ...s, layers: s.layers.map(fit) })) };
}

export function blankProject(width = 1920, height = 1080): Project {
  return {
    version: 1, name: 'Untitled', width, height, fps: 30, assets: [], audio: [],
    scenes: [{ id: uid('scene'), name: 'Scene 1', duration: 3, background: '#0b0b0f', transition: { type: 'cut', duration: 0 }, layers: [] }],
  };
}
