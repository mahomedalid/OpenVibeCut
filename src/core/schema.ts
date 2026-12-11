import { z } from 'zod';

export const Ease = z.enum(['linear', 'in', 'out', 'inOut', 'outBack', 'outExpo', 'spring']);
export const AnimProp = z.enum(['x', 'y', 'w', 'h', 'rotation', 'opacity', 'scale', 'blur']);
export const Keyframe = z.object({ t: z.number(), v: z.number(), ease: Ease.default('inOut') });

export const Paint = z.union([
  z.string(),
  z.object({ from: z.string(), to: z.string(), angle: z.number().default(90) }),
]);

export const Motion = z.object({
  type: z.enum(['fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'scale', 'blur', 'typewriter', 'wipe']),
  duration: z.number().positive().default(0.5),
  delay: z.number().min(0).default(0),
  ease: Ease.default('outExpo'),
});

const base = {
  id: z.string().min(1),
  name: z.string().default(''),
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
  rotation: z.number().default(0),
  opacity: z.number().min(0).max(1).default(1),
  start: z.number().default(0),
  end: z.number().optional(),
  hidden: z.boolean().default(false),
  enter: Motion.optional(),
  exit: Motion.optional(),
  keyframes: z.partialRecord(AnimProp, z.array(Keyframe)).default({}),
};

export const Layer = z.discriminatedUnion('type', [
  z.object({
    ...base,
    type: z.literal('text'),
    text: z.string(),
    fontFamily: z.string().default('Helvetica Neue'),
    fontSize: z.number().positive().default(96),
    fontWeight: z.number().default(700),
    color: Paint.default('#ffffff'),
    align: z.enum(['left', 'center', 'right']).default('center'),
    lineHeight: z.number().positive().default(1.15),
    letterSpacing: z.number().default(0),
  }),
  z.object({ ...base, type: z.literal('rect'), fill: Paint, radius: z.number().min(0).default(0) }),
  z.object({ ...base, type: z.literal('ellipse'), fill: Paint }),
  z.object({
    ...base, type: z.literal('image'), asset: z.string(),
    fit: z.enum(['cover', 'contain']).default('cover'), radius: z.number().min(0).default(0),
  }),
  z.object({
    ...base, type: z.literal('video'), asset: z.string(),
    fit: z.enum(['cover', 'contain']).default('cover'), radius: z.number().min(0).default(0),
    trimStart: z.number().min(0).default(0),
    volume: z.number().min(0).max(2).default(1),
  }),
]);

export const Scene = z.object({
  id: z.string().min(1),
  name: z.string().default('Scene'),
  duration: z.number().positive(),
  background: Paint.default('#000000'),
  transition: z.object({
    type: z.enum(['cut', 'fade', 'slide', 'zoom', 'wipe']),
    duration: z.number().min(0).default(0.4),
  }).default({ type: 'cut', duration: 0 }),
  layers: z.array(Layer).default([]),
});

export const Asset = z.object({
  id: z.string().min(1),
  kind: z.enum(['image', 'video', 'audio', 'font']),
  src: z.string().regex(/^assets\/[^/\\]+$/, 'src must be assets/<file>'),
  name: z.string().default(''),
});

export const AudioTrack = z.object({
  id: z.string().min(1),
  asset: z.string(),
  start: z.number().min(0).default(0),
  trimStart: z.number().min(0).default(0),
  duration: z.number().positive().optional(),
  volume: z.number().min(0).max(2).default(1),
  fadeIn: z.number().min(0).default(0),
  fadeOut: z.number().min(0).default(0),
});

export const Project = z.object({
  version: z.literal(1).default(1),
  name: z.string().default('Untitled'),
  width: z.number().int().min(16).max(7680),
  height: z.number().int().min(16).max(7680),
  fps: z.number().min(1).max(120).default(30),
  assets: z.array(Asset).default([]),
  scenes: z.array(Scene).min(1),
  audio: z.array(AudioTrack).default([]),
}).superRefine((p, ctx) => {
  const seen = new Set<string>();
  const unique = (id: string) => {
    if (seen.has(id)) ctx.addIssue({ code: 'custom', message: `duplicate id "${id}"` });
    seen.add(id);
  };
  const assets = new Map(p.assets.map((a) => [a.id, a.kind]));
  const need = (id: string, kind: string) => {
    if (assets.get(id) !== kind) ctx.addIssue({ code: 'custom', message: `missing ${kind} asset "${id}"` });
  };
  p.assets.forEach((a) => unique(a.id));
  for (const s of p.scenes) {
    unique(s.id);
    for (const l of s.layers) {
      unique(l.id);
      if (l.type === 'image' || l.type === 'video') need(l.asset, l.type);
    }
  }
  for (const a of p.audio) { unique(a.id); need(a.asset, 'audio'); }
});

export type Project = z.infer<typeof Project>;
export type Scene = z.infer<typeof Scene>;
export type Layer = z.infer<typeof Layer>;
export type Asset = z.infer<typeof Asset>;
export type AudioTrack = z.infer<typeof AudioTrack>;
export type Paint = z.infer<typeof Paint>;
export type Motion = z.infer<typeof Motion>;
export type Ease = z.infer<typeof Ease>;
export type AnimProp = z.infer<typeof AnimProp>;
