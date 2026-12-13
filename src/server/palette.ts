import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { FFMPEG } from './exec.ts';

type RGB = [number, number, number];
const hex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const mean = (list: RGB[]) => [0, 1, 2].map((i) => list.reduce((n, c) => n + c[i], 0) / (list.length || 1));
const mix = (a: number[], b: number[], p: number) => a.map((v, i) => v + (b[i] - v) * p);

function hsl([r, g, b]: RGB) {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === r / 255 ? ((g - b) / 255 / d + 6) % 6 : max === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
  return { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l };
}
function rgb(h: number, s: number, l: number): RGB {
  const f = (n: number) => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
}

/** Colours that belong to this picture: a text white, a dark ground and one calm accent. */
export function paletteOf(pixels: RGB[]) {
  const byLight = [...pixels].sort((a, b) => hsl(a).l - hsl(b).l), part = Math.max(1, Math.floor(pixels.length * 0.15));
  const dark = mean(byLight.slice(0, part)), light = mean(byLight.slice(-part));
  // The hue that carries the most colour in the middle tones.
  const hues = new Array<number>(12).fill(0);
  for (const p of pixels) { const c = hsl(p); if (c.s > 0.3 && c.l > 0.2 && c.l < 0.8) hues[Math.floor(c.h / 30) % 12] += c.s; }
  const best = hues.indexOf(Math.max(...hues));
  // Too little colour, or only skin and warm walls (which would give salmon): a warm gold sits well on both.
  const accent = hues[best] > pixels.length * 0.01 && best > 1 ? rgb(best * 30 + 15, 0.68, 0.66) : rgb(38, 0.7, 0.66);
  return { text: hex(mix(light, [255, 255, 255], 0.85)), ground: hex(mix(dark, [0, 0, 0], 0.45)), accent: hex(accent), soft: hex(mix(accent, [255, 255, 255], 0.55)) };
}

/** Samples the person's own footage. */
export async function palette(directory: string) {
  const assets = join(resolve(directory), 'assets');
  const videos = (await readdir(assets).catch(() => [] as string[])).filter((f) => /\.(mp4|mov|webm|m4v|mkv)$/i.test(f) && !/^(sfx-|music)/.test(f)).slice(0, 3);
  if (!videos.length) throw new Error('no footage in assets/ to take colours from');
  const pixels: RGB[] = [];
  for (const video of videos) {
    const { stdout } = await promisify(execFile)(FFMPEG, ['-v', 'error', '-nostdin', '-i', join(assets, video), '-vf', 'fps=1/3,scale=32:32', '-frames:v', '10', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer', maxBuffer: 1 << 22, windowsHide: true });
    for (let i = 0; i + 2 < stdout.length; i += 3) pixels.push([stdout[i], stdout[i + 1], stdout[i + 2]]);
  }
  return paletteOf(pixels);
}
