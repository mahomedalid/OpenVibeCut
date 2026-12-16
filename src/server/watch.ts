// What an agent does before it edits: every frame of the person's footage is measured, sheets of it are drawn to look
// at, and a plan is started. The measuring is done here so the looking costs few tokens.
import { spawn } from 'node:child_process';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { FFMPEG, FFPROBE, run } from './exec.ts';
import { between } from './frames.ts';
import { palette } from './palette.ts';
import { summary } from './brain.ts';

const WIDE = 160, TILES = 20, MOST = 100;
export interface Seen { fps: number; frames: number; cuts: number[]; lively: [number, number][]; bright: number; top: number; low: number }

/** How much fine detail a part of the frame holds, 0 to 1: words read best where there is little. */
function detail(px: Buffer, w: number, h: number, from: number, to: number) {
  let sum = 0, n = 0;
  for (let y = Math.floor(from * h); y < Math.floor(to * h); y++) for (let x = 1; x < w; x++) {
    const i = (y * w + x) * 3;
    sum += Math.abs(px[i + 1] - px[i - 2]); n++;
  }
  return n ? sum / n / 255 : 0;
}

/** Reads every frame, one at a time, so a long take needs no more memory than a short one. */
async function measure(file: string, w: number, h: number, fps: number): Promise<Seen> {
  const size = w * h * 3, cuts: number[] = [], lively: [number, number][] = [];
  let held = Buffer.alloc(0), last: Buffer | null = null, frames = 0, bright = 0, top = 0, low = 0;
  const ffmpeg = spawn(FFMPEG, ['-v', 'error', '-nostdin', '-i', file, '-vf', `fps=${fps},scale=${w}:${h}`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  const ended = new Promise<number | null>((ok, fail) => ffmpeg.on('error', fail).on('close', ok));
  for await (const chunk of ffmpeg.stdout) {
    held = Buffer.concat([held, chunk as Buffer]);
    while (held.length >= size) {
      const frame = Buffer.from(held.subarray(0, size));
      held = held.subarray(size);
      const t = frames / fps;
      if (last) {
        const { change } = between(last, frame, w, h, 1);
        if (change > 0.6) cuts.push(+t.toFixed(2));
        else if (change > 0.2) { const span = lively.at(-1); if (span && t - span[1] < 0.5) span[1] = t; else lively.push([t, t]); }
      }
      let light = 0;
      for (let i = 0; i < size; i += 3) light += frame[i + 1];
      bright += light / (w * h) / 255;
      top += detail(frame, w, h, 0.08, 0.3);
      low += detail(frame, w, h, 0.7, 0.88);
      last = frame;
      frames++;
    }
  }
  if ((await ended) !== 0 || !frames) throw new Error(`could not read ${file}`);
  const mean = (n: number) => +(n / frames).toFixed(3);
  return { fps, frames, cuts, lively: lively.filter(([a, b]) => b - a >= 0.2).map(([a, b]) => [+a.toFixed(2), +b.toFixed(2)]), bright: mean(bright), top: mean(top), low: mean(low) };
}

/** The colour for key words: the footage's own, unless all it offers is yellow. */
export function keyColour(accent: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const hue = !d ? 0 : 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return hue >= 30 && hue <= 65 ? '#ffffff' : accent;
}

const said = (html: string) => [...html.matchAll(/<div id="cap-\d+"[^>]*data-start="([\d.]+)"[^>]*>\s*<div id="cap-\d+-t"[^>]*>([^<]*)</g)].map(([, at, text]) => `- ${(+at).toFixed(2)}s  ${text}`);

const PLAN = `# Edit plan

Fill this in from production/watch.md before changing anything, then show it to the person.

Look: (one line: type, colour, how things move)

| Time | Said | On screen | Captions (style, animation) | Effect, transition or background | Sound | Why |
| --- | --- | --- | --- | --- | --- | --- |
`;

export async function watch(directory: string) {
  const root = resolve(directory), assets = join(root, 'assets'), out = join(root, 'production/watch');
  const videos = (await readdir(assets).catch(() => [] as string[])).filter((f) => /\.(mp4|mov|webm|m4v|mkv)$/i.test(f) && !/^(sfx-|music)/.test(f)).sort();
  if (!videos.length) throw new Error('there is no footage in assets/ to watch');
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const lines = ['# What is in the footage', ''];
  for (const [n, name] of videos.entries()) {
    const file = join(assets, name);
    const { stdout } = await run(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate:format=duration', '-of', 'json', file]).then((b) => ({ stdout: String(b) }));
    const info = JSON.parse(stdout), stream = info.streams[0], duration = Number(info.format.duration);
    const [num, den] = String(stream.r_frame_rate).split('/').map(Number);
    const fps = Math.min(60, Math.max(1, Math.round(num / (den || 1)) || 30)), high = Math.max(2, Math.round((WIDE * stream.height) / stream.width / 2) * 2);
    const seen = await measure(file, WIDE, high, fps);
    const rate = Math.min(2, MOST / Math.max(1, duration));
    await run(FFMPEG, ['-v', 'error', '-nostdin', '-i', file, '-vf', `fps=${rate},scale=270:-2,tile=5x4`, '-q:v', '4', join(out, `v${n + 1}-%02d.jpg`)]);
    const sheets = (await readdir(out)).filter((f) => f.startsWith(`v${n + 1}-`)).sort().map((f) => `production/watch/${f}`);
    const times = (list: number[]) => (list.length ? list.map((t) => `${t.toFixed(2)}s`).join(', ') : 'none');
    lines.push(`## assets/${name}`, '',
      `${stream.width} x ${stream.height}, ${duration.toFixed(2)}s, all ${seen.frames} frames measured.`,
      `Sheets (open every one): ${sheets.join(', ')}. ${TILES} tiles each, left to right then down, one every ${(1 / rate).toFixed(2)}s from 0.`,
      `Cuts already in the footage: ${times(seen.cuts)}`,
      `Big movement (hands, leaning in, camera): ${seen.lively.length ? seen.lively.map(([a, b]) => `${a}-${b}s`).join(', ') : 'none'}`,
      `Light: ${seen.bright > 0.55 ? 'bright, darken it a little behind type' : seen.bright < 0.3 ? 'dark, keep type bright' : 'medium'} (${seen.bright})`,
      `Room for words: ${seen.top <= seen.low ? 'the top is calmer than the bottom' : 'the bottom is calmer than the top'} (detail top ${seen.top}, bottom ${seen.low})`, '');
  }
  const colours = await palette(root);
  lines.push('## Colour', '', `Key words: ${keyColour(colours.accent)}. Text: ${colours.text}. Dark ground: ${colours.ground}. A brand colour wins.`, '');
  const words = said(await readFile(join(root, 'compositions/captions.html'), 'utf8').catch(() => ''));
  // Without captions, the content brain has the words, with a picture for every sentence.
  const heard = words.length ? '' : await summary(root).catch(() => '');
  lines.push('## Said', '', ...(words.length ? words : heard && !heard.startsWith('Nothing heard') ? [heard] : ['Nothing heard yet: run `brain . build`, then `watch` again.']), '');
  await writeFile(join(root, 'production/watch.md'), lines.join('\n'));
  await writeFile(join(root, 'production/plan.md'), PLAN, { flag: 'wx' }).catch((e) => { if (e.code !== 'EEXIST') throw e; });
  return lines.join('\n');
}
