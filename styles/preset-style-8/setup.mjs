// Puts everything a Night Class video needs into a project's assets:
//   node <this folder>/setup.mjs <project-dir> [<footage> [seconds]]
// With footage, the stage takes its colours: a still for the backdrop, the room's own accent, and a dark or light ground.
import { copyFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const need = createRequire(import.meta.url);
const [project, footage, seconds = '1'] = process.argv.slice(2);
if (!project) throw new Error('say which project: node setup.mjs <project-dir>');
const assets = join(resolve(project), 'assets');
await mkdir(join(assets, 'fonts'), { recursive: true });

const font = (pkg, file) => [join(dirname(need.resolve(`${pkg}/package.json`)), 'files', file), join('fonts', file)];
for (const [from, to] of [
  [join(here, 'kit.js'), 'nightclass.js'],
  [join(here, '../../templates/starter/assets/gsap.min.js'), 'gsap.min.js'],
  font('@fontsource-variable/geist', 'geist-latin-wght-normal.woff2'),
  font('@fontsource-variable/inter', 'inter-latin-wght-normal.woff2'),
  font('@fontsource/instrument-serif', 'instrument-serif-latin-400-italic.woff2'),
  font('@fontsource/instrument-serif', 'instrument-serif-latin-400-normal.woff2'),
]) await copyFile(from, join(assets, to));

if (footage) {
  const ffmpeg = need('ffmpeg-static'), grab = ['-v', 'error', '-ss', seconds, '-i', resolve(footage), '-frames:v', '1'];
  execFileSync(ffmpeg, [...grab, '-vf', 'scale=480:-2', '-y', join(assets, 'room.jpg')]);
  const pixels = execFileSync(ffmpeg, [...grab, '-vf', 'scale=96:-2', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  const accent = accentOf(pixels), ground = pixels.reduce((a, b) => a + b, 0) / pixels.length > 140 ? 'light' : 'dark';
  const light = `#${accent.slice(1).match(/../g).map((c) => Math.round(parseInt(c, 16) * 0.4 + 153).toString(16).padStart(2, '0')).join('')}`;
  console.log(`theme: { accent: '${accent}', room: 'assets/room.jpg', ground: '${ground}' }`);
  console.log(`captions: data-look="neon-serif" data-colour="${light}" data-gradient="${accent}"`);
}

/** The strongest coloured light in the frame, lifted so it reads on a dark stage. Skin and walls are dull, lamps are not. */
function accentOf(rgb) {
  const bins = Array.from({ length: 24 }, () => ({ weight: 0, hue: 0 }));
  for (let i = 0; i < rgb.length; i += 3) {
    const [r, g, b] = [rgb[i], rgb[i + 1], rgb[i + 2]].map((v) => v / 255);
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    if (!d || max < 0.3 || d / max < 0.45) continue;
    const hue = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
    const bin = bins[Math.floor(hue / 15) % 24], weight = (d / max) ** 3 * max ** 3;
    bin.weight += weight;
    bin.hue += hue * weight;
  }
  const best = bins.reduce((a, b) => (b.weight > a.weight ? b : a));
  const hue = best.weight ? best.hue / best.weight : 34; // a warm light when the footage has no colour
  const channel = (n) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (0.62 - 0.38 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

console.log(`Night Class is in ${assets}. Next: the cut-out (assets/cutout.webm), then the scene list. See SKILL.md.`);
