import { ease, layerState, type LayerState } from './animate.ts';
import { sceneAt } from './ops.ts';
import type { Layer, Paint, Project, Scene } from './schema.ts';

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface Drawable { source: CanvasImageSource; width: number; height: number }
export interface MediaProvider {
  image(assetId: string): Drawable | null;
  video(layerId: string, assetId: string, time: number): Drawable | null;
}

function paint(ctx: Ctx, value: Paint, x: number, y: number, w: number, h: number): string | CanvasGradient {
  if (typeof value === 'string') return value;
  const a = ((value.angle - 90) * Math.PI) / 180;
  const cx = x + w / 2, cy = y + h / 2;
  const r = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2;
  const g = ctx.createLinearGradient(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  g.addColorStop(0, value.from);
  g.addColorStop(1, value.to);
  return g;
}

export function wrapText(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; }
      else line = next;
    }
    lines.push(line);
  }
  return lines;
}

function drawText(ctx: Ctx, layer: Extract<Layer, { type: 'text' }>, s: LayerState) {
  ctx.font = `${layer.fontWeight} ${layer.fontSize}px "${layer.fontFamily.replaceAll('"', '')}", sans-serif`;
  ctx.letterSpacing = `${layer.letterSpacing}px`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = paint(ctx, layer.color, -s.w / 2, -s.h / 2, s.w, s.h);
  const lines = wrapText(ctx, layer.text, s.w);
  const step = layer.fontSize * layer.lineHeight;
  let budget = Math.round(lines.join('').length * s.typed);
  lines.forEach((line, i) => {
    const shown = line.slice(0, Math.max(0, budget));
    budget -= line.length;
    // Anchor on the full line so typed text does not drift while it appears.
    const full = ctx.measureText(line).width;
    const x = layer.align === 'left' ? -s.w / 2 : layer.align === 'right' ? s.w / 2 - full : -full / 2;
    ctx.fillText(shown, x, (i - (lines.length - 1) / 2) * step);
  });
}

function drawMedia(ctx: Ctx, d: Drawable, fit: 'cover' | 'contain', w: number, h: number) {
  const scale = fit === 'cover' ? Math.max(w / d.width, h / d.height) : Math.min(w / d.width, h / d.height);
  const dw = d.width * scale, dh = d.height * scale;
  ctx.drawImage(d.source, -dw / 2, -dh / 2, dw, dh);
}

function drawLayer(ctx: Ctx, layer: Layer, time: number, sceneDuration: number, media: MediaProvider, pixelScale: number) {
  const s = layerState(layer, time, sceneDuration);
  if (!s || s.opacity <= 0.001 || s.w <= 0 || s.h <= 0) return;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, s.opacity);
  // Canvas filters ignore the transform, so blur is scaled by hand.
  if (s.blur > 0.1) ctx.filter = `blur(${s.blur * pixelScale}px)`;
  ctx.translate(s.x + s.w / 2, s.y + s.h / 2);
  ctx.rotate((s.rotation * Math.PI) / 180);
  ctx.scale(s.scale, s.scale);
  if (s.reveal < 1) {
    ctx.beginPath();
    ctx.rect(-s.w / 2, -s.h / 2, s.w * s.reveal, s.h);
    ctx.clip();
  }
  const box = () => {
    ctx.beginPath();
    if (layer.type === 'ellipse') ctx.ellipse(0, 0, s.w / 2, s.h / 2, 0, 0, Math.PI * 2);
    else ctx.roundRect(-s.w / 2, -s.h / 2, s.w, s.h, 'radius' in layer ? Math.min(layer.radius, s.w / 2, s.h / 2) : 0);
  };
  if (layer.type === 'text') drawText(ctx, layer, s);
  else if (layer.type === 'rect' || layer.type === 'ellipse') {
    box();
    ctx.fillStyle = paint(ctx, layer.fill, -s.w / 2, -s.h / 2, s.w, s.h);
    ctx.fill();
  } else {
    const d = layer.type === 'image'
      ? media.image(layer.asset)
      : media.video(layer.id, layer.asset, layer.trimStart + time - layer.start);
    box();
    ctx.clip();
    if (d) drawMedia(ctx, d, layer.fit, s.w, s.h);
    else { ctx.fillStyle = '#333'; ctx.fill(); }
  }
  ctx.restore();
}

function drawScene(ctx: Ctx, p: Project, scene: Scene, time: number, media: MediaProvider, pixelScale: number) {
  ctx.fillStyle = paint(ctx, scene.background, 0, 0, p.width, p.height);
  ctx.fillRect(0, 0, p.width, p.height);
  for (const layer of scene.layers) drawLayer(ctx, layer, time, scene.duration, media, pixelScale);
}

/** Draws one frame. `pixelScale` is output pixels per project pixel. */
export function renderFrame(ctx: Ctx, p: Project, time: number, media: MediaProvider, pixelScale = 1) {
  const { scene, index, local } = sceneAt(p, time);
  ctx.save();
  ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
  ctx.beginPath();
  ctx.rect(0, 0, p.width, p.height);
  ctx.clip();
  const { type, duration } = scene.transition;
  if (index > 0 && type !== 'cut' && local < duration) {
    const previous = p.scenes[index - 1];
    drawScene(ctx, p, previous, previous.duration, media, pixelScale);
    const q = ease('inOut', local / duration);
    if (type === 'fade') ctx.globalAlpha = q;
    if (type === 'slide') ctx.translate((1 - q) * p.width, 0);
    if (type === 'zoom') {
      ctx.globalAlpha = q;
      ctx.translate(p.width / 2, p.height / 2);
      ctx.scale(1.25 - 0.25 * q, 1.25 - 0.25 * q);
      ctx.translate(-p.width / 2, -p.height / 2);
    }
    if (type === 'wipe') { ctx.beginPath(); ctx.rect(0, 0, p.width * q, p.height); ctx.clip(); }
  }
  drawScene(ctx, p, scene, local, media, pixelScale);
  ctx.restore();
}
