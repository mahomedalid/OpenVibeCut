import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { Shot } from './direct.ts';
import { FFPROBE, run } from './exec.ts';

// The person's own b-roll, kept beside their projects and named for what it shows: "coffee-laptop.mp4".
export const folder = (home: string) => join(home, '.broll');
const MEDIA = /\.(mp4|mov|webm|m4v|png|jpe?g|webp)$/i;
const VAGUE = new Set(['img', 'vid', 'video', 'image', 'clip', 'shot', 'broll', 'roll', 'final', 'copy', 'screen', 'recording', 'the', 'and', 'for', 'with']);

export const list = async (home: string) => (await readdir(folder(home)).catch(() => [])).filter((f) => MEDIA.test(f)).sort();
export const fileName = (name: string) => {
  if (!MEDIA.test(name)) throw new Error('add a video or a picture');
  const ext = extname(name).toLowerCase();
  return `${name.slice(0, -ext.length).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'clip'}${ext}`;
};

const stem = (w: string) => w.toLowerCase().replace(/[^\p{L}]/gu, '').replace(/(ing|ies|es|s)$/, '');
export const tags = (file: string) => file.replace(/\.\w+$/, '').split(/[^\p{L}]+/u).filter((t) => t.length > 2 && !VAGUE.has(t.toLowerCase())).map(stem).filter((t) => t.length > 1);

export interface Placement { file: string; at: number; length: number; word: string }
/** `shows` is what the person says is in it; `always` is a file added for this video, used even if no word matches. */
export interface Item { file: string; shows?: string; always?: boolean }

/** Which file goes over which shot. Never the opening, never two shots running, each file once. */
export function match(shots: Shot[], files: (string | Item)[]) {
  const items = files.map((f) => (typeof f === 'string' ? { file: f } as Item : f)).map((i) => ({ ...i, tags: tags(i.shows?.trim() ? i.shows : i.file.split('/').pop()!) }));
  const out: Placement[] = [];
  const used = new Set<string>(), covered: number[] = [];
  const free = (i: number) => i > 0 && shots[i].length >= 1 && covered.every((c) => Math.abs(c - i) >= 2);
  const put = (i: number, file: string, offset: number, word: string) => {
    out.push({ file, at: +(shots[i].from + offset).toFixed(3), length: +Math.min(3, shots[i].length - offset).toFixed(3), word });
    used.add(file); covered.push(i);
  };
  shots.forEach((shot, i) => {
    if (!free(i)) return;
    for (const word of shot.words) {
      const said = stem(word.text);
      const item = said.length > 1 ? items.find((f) => !used.has(f.file) && f.tags.includes(said)) : undefined;
      if (!item) continue;
      // It comes in as the word is said, and leaves with the shot.
      return put(i, item.file, Math.min(Math.max(0, word.start - shot.words[0].start), Math.max(0, shot.length - 1)), word.text);
    }
  });
  // What was added for this video and never mentioned is still shown, spread through the middle.
  const left = items.filter((f) => f.always && !used.has(f.file));
  left.forEach((item, n) => {
    const aim = Math.round(((n + 0.5) * shots.length) / left.length);
    const place = shots.map((_, i) => i).filter(free).sort((a, b) => Math.abs(a - aim) - Math.abs(b - aim))[0];
    if (place !== undefined) put(place, item.file, 0, '');
  });
  return out.sort((a, b) => a.at - b.at);
}

const MOVING = /\.(mp4|mov|webm|m4v)$/i;
async function measure(file: string) {
  const info = JSON.parse(String(await run(FFPROBE, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file])));
  const v = info.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  return { width: Number(v?.width) || 0, height: Number(v?.height) || 0, duration: Number(info.format.duration) || 0 };
}

/** `own` are files already in the project (assets/…); the rest come from the shared library, only when named. */
export async function place(root: string, home: string | undefined, shots: Shot[], own: Item[] = [], theme?: 'receipts' | 'halo') {
  const found = match(shots, [...own.map((i) => ({ ...i, always: true })), ...(home ? await list(home) : [])]);
  if (!found.length) return found;
  const file = join(root, 'compositions/cut.html');
  const source = await readFile(file, 'utf8');
  const size = /data-width="(\d+)" data-height="(\d+)"/.exec(source);
  if (!size) return [];
  await mkdir(join(root, 'assets'), { recursive: true });
  const markup = [];
  for (const [i, p] of found.entries()) {
    const mine = p.file.startsWith('assets/');
    const src = mine ? p.file : `assets/broll-${p.file}`;
    if (!mine && !existsSync(join(root, src))) await copyFile(join(folder(home!), p.file), join(root, src));
    const seen = await measure(join(root, src)).catch(() => ({ width: 0, height: 0, duration: 0 }));
    const video = MOVING.test(src);
    // A wide screen recording in a tall video is shown whole, not cropped to its middle.
    const wide = seen.width && seen.height ? (seen.width / seen.height) / (Number(size[1]) / Number(size[2])) : 1;
    const length = video && seen.duration ? +Math.min(p.length, seen.duration).toFixed(3) : p.length;
    // A theme shows it as a card on a plain screen, clear of where that theme puts its words.
    const w = Number(size[1]), h = Number(size[2]);
    const box = theme ? `left:${Math.round(w * 0.06)}px;top:${Math.round(h * (theme === 'halo' ? 0.32 : 0.13))}px;width:${Math.round(w * 0.88)}px;height:${Math.round(h * (theme === 'halo' ? 0.42 : 0.46))}px;object-fit:contain;border-radius:${Math.round(w * 0.025)}px`
      : `left:0px;top:0px;width:${w}px;height:${h}px;object-fit:${wide > 1.4 || wide < 0.7 ? 'contain;background:#0c0d10' : 'cover'}`;
    const common = `id="broll-${i + 1}" class="clip" data-added="" data-start="${p.at}" data-duration="${length}" data-track-index="4" data-hf-media-start-basis="global" src="${src}" style="position:absolute;${box};z-index:3"`;
    if (theme) markup.push(`      <div id="broll-${i + 1}-back" class="clip" data-added="" data-follows="broll-${i + 1}" data-start="${p.at}" data-duration="${length}" data-track-index="3"${theme === 'halo' ? ' data-light=""' : ''} style="position:absolute;left:0px;top:0px;width:${w}px;height:${h}px;background:${theme === 'halo' ? '#ffffff' : '#000000'};z-index:3"></div>\n`);
    markup.push(video ? `      <video ${common} muted playsinline data-media-start="0"></video>\n` : `      <img ${common} alt="">\n`);
  }
  // After the take, so it covers the face while the voice carries on.
  const at = source.search(/ {4}<\/div>\n {2}<\/div>\n {2}<script>/);
  if (at < 0) return [];
  await writeFile(file, source.slice(0, at) + markup.join('') + source.slice(at));
  return found;
}
