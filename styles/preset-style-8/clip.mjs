// One piece of b-roll, cut to length and graded towards this video's own light so different sources sit together.
//   node <this folder>/clip.mjs <project-dir> <video> <start seconds> <length seconds> <name> [accent, such as #ffae3d]
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const [project, video, start, length, name, accent = '#808080'] = process.argv.slice(2);
if (!name) throw new Error('usage: node clip.mjs <project-dir> <video> <start> <length> <name> [accent]');
const dir = join(resolve(project), 'assets/broll'), rgb = accent.slice(1).match(/../g).map((c) => parseInt(c, 16) / 255), mid = (rgb[0] + rgb[1] + rgb[2]) / 3;
const [r, g, b] = rgb.map((c) => ((c - mid) * 0.22).toFixed(3));
mkdirSync(dir, { recursive: true });
execFileSync(createRequire(import.meta.url)('ffmpeg-static'), ['-v', 'error', '-ss', start, '-t', length, '-i', resolve(video), '-an', '-vf',
  `eq=saturation=0.65:contrast=1.05,colorbalance=rs=${r}:gs=${g}:bs=${b}:rm=${r}:gm=${g}:bm=${b},fps=30`, '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', '-g', '15', '-pix_fmt', 'yuv420p', '-y', join(dir, `${name}.mp4`)]);
console.log(`<video id="c-${name}" class="clip" data-start="…" data-duration="${length}" data-track-index="…" src="assets/broll/${name}.mp4" muted playsinline></video>`);
