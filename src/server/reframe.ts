// A wide recording cut to a tall frame keeps only its middle third. A podcast guest sits to one side of it,
// so each shot is moved across to where the speaker is: the face whose mouth moves while they talk, found by the same
// detector on Windows, macOS and Linux. Without it, the part of the picture that moves (skin that moves) stands in.
import { readFile, writeFile } from 'node:fs/promises';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FFMPEG, FFPROBE, run } from './exec.ts';
import { speakerIn as speakerFrom, track } from './faces.ts';

const W = 96, H = 54, FPS = 3, PLANE = W * H;
const FACE_FPS = 4;
type Box = { x: number; y: number; w: number; h: number; energy: number };

/**
 * Faces 4 times a second, each with how much its lower half changed (a mouth moves). The same detector runs on every
 * computer (faces.ts); where it cannot be installed (offline on first use), a Mac falls back to its own face finder.
 * Undefined when neither works, and the speaker is then found from skin that moves.
 */
async function faceTrack(file: string): Promise<Box[][] | undefined> {
  if (process.env.RV_NO_FACES) return undefined;
  try {
    const faces = await track(file, { fps: FACE_FPS });
    if (faces.some((f) => f.length)) return faces;
  } catch (e) { console.error(`[reframe] face finder unavailable (${e instanceof Error ? e.message : e}); ${process.platform === 'darwin' ? 'using the system one' : 'using movement'}`); }
  return process.platform === 'darwin' ? visionTrack(file) : undefined;
}

/** Faces found by macOS Vision, as a fallback. */
async function visionTrack(file: string): Promise<Box[][] | undefined> {
  const dir = await mkdtemp(join(tmpdir(), 'rv-faces-'));
  try {
    await run(FFMPEG, ['-v', 'error', '-i', file, '-vf', `fps=${FACE_FPS},scale=480:-2`, '-q:v', '4', join(dir, 'f%05d.jpg')]);
    const { execFile } = await import('node:child_process');
    const text: string = await new Promise((done, fail) => execFile('swift', [fileURLToPath(new URL('./faces.swift', import.meta.url)), dir], { maxBuffer: 1 << 26, timeout: 180000 }, (e, out) => (e ? fail(e) : done(String(out)))));
    const sharp = (await import('sharp')).default;
    const names = (await readdir(dir)).filter((n) => n.endsWith('.jpg')).sort();
    const rows = new Map(text.split('\n').filter(Boolean).map((l) => [l.split(' ')[0], l.split(' ').slice(1).map((b) => b.split(',').map(Number))] as const));
    const track: Box[][] = [];
    let before: { data: Buffer; width: number; height: number } | undefined;
    for (const name of names) {
      const { data, info } = await sharp(join(dir, name)).resize(160).grayscale().raw().toBuffer({ resolveWithObject: true });
      const now = { data, width: info.width, height: info.height };
      track.push((rows.get(name) ?? []).map(([x, y, w, h]) => {
        // How much the lower half of the face (the mouth and jaw) changed since the last picture.
        let sum = 0, n = 0;
        if (before) for (let py = Math.floor((y + h * 0.5) * now.height); py < Math.min(now.height, Math.ceil((y + h) * now.height)); py++) for (let px = Math.floor(x * now.width); px < Math.min(now.width, Math.ceil((x + w) * now.width)); px++) { sum += Math.abs(now.data[py * now.width + px] - before.data[py * now.width + px]); n++; }
        return { x: x + w / 2, y: y + h / 2, w, h, energy: n ? sum / n : 0 };
      }));
      before = now;
    }
    return track.some((f) => f.length) ? track : undefined;
  } catch { return undefined; } finally { await rm(dir, { recursive: true, force: true }); }
}

/** The speaker between two times: of the faces seen, the one whose mouth moved most, at its median place. */
export const speakerIn = (faces: Box[][], from: number, to: number) => speakerFrom(faces, from, to, FACE_FPS);

/** Every frame of a file, tiny, as Y, Cb and Cr planes one after another, `FPS` a second. */
async function frames(file: string): Promise<Uint8Array[]> {
  const { execFile } = await import('node:child_process');
  const raw: Buffer = await new Promise((done, fail) => execFile(FFMPEG, ['-v', 'error', '-i', file, '-vf', `fps=${FPS},scale=${W}:${H},format=yuv444p`, '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 28 }, (e, out) => (e ? fail(e) : done(out))));
  const out: Uint8Array[] = [];
  for (let at = 0; at + PLANE * 3 <= raw.length; at += PLANE * 3) out.push(raw.subarray(at, at + PLANE * 3));
  return out;
}

/** Where the face is in one frame, 0 to 1 across and down: the strongest band of skin in the head height of the picture. */
function faceIn(f: Uint8Array) {
  const column = new Float64Array(W);
  const skin = (x: number, y: number) => { const i = y * W + x, Y = f[i], cb = f[PLANE + i], cr = f[PLANE * 2 + i]; return Y > 45 && cb >= 77 && cb <= 127 && cr >= 135 && cr <= 175; };
  // Faces sit in the top half of a seated shot; hands and knees mostly lower.
  const top = Math.floor(H * 0.08), bottom = Math.floor(H * 0.5);
  for (let y = top; y < bottom; y++) for (let x = 0; x < W; x++) if (skin(x, y)) column[x] += 1;
  const span = Math.round(W * 0.12);
  let best = 0, at = 0, sum = column.slice(0, span).reduce((s, v) => s + v, 0);
  for (let x = 0; x + span <= W; x++) { if (sum > best) { best = sum; at = x; } sum += (column[x + span] ?? 0) - column[x]; }
  if (best < 6) return undefined;
  let rows = 0, count = 0;
  for (let y = top; y < bottom; y++) for (let x = at; x < at + span; x++) if (skin(x, y)) { rows += y; count++; }
  return { x: (at + span / 2) / W, y: count ? rows / count / H : 0.35 };
}

/** Where the speaker is in the picture, 0 to 1 across and down, between two times. Skin colour alone is fooled by wood and walls, so only skin that also
 *  moves counts (a face and a mouth while someone talks; a door does not). Without any motion it falls back to skin colour alone. */
export function subject(all: Uint8Array[], from: number, to: number) {
  const first = Math.max(1, Math.floor(from * FPS)), last = Math.min(all.length, Math.ceil(to * FPS));
  const top = Math.floor(H * 0.08), bottom = Math.floor(H * 0.5), span = Math.round(W * 0.12);
  const isSkin = (f: Uint8Array, i: number) => f[i] > 45 && f[PLANE + i] >= 77 && f[PLANE + i] <= 127 && f[PLANE * 2 + i] >= 135 && f[PLANE * 2 + i] <= 175;
  const tally = (moving: boolean) => {
    const column = new Float64Array(W), rowSum = new Float64Array(W);
    for (let f = first; f < last; f++) for (let y = top; y < bottom; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!isSkin(all[f], i)) continue;
      if (moving && Math.abs(all[f][i] - all[f - 1][i]) < 5) continue;
      column[x]++; rowSum[x] += y;
    }
    let best = 0, at = 0, sum = column.slice(0, span).reduce((s, v) => s + v, 0);
    for (let x = 0; x + span <= W; x++) { if (sum > best) { best = sum; at = x; } sum += (column[x + span] ?? 0) - column[x]; }
    if (best < (moving ? 8 : 6)) return undefined;
    let rows = 0, count = 0;
    for (let x = at; x < at + span; x++) { rows += rowSum[x]; count += column[x]; }
    return { x: (at + span / 2) / W, y: count ? rows / count / H : 0.35 };
  };
  return last > first ? tally(true) ?? tally(false) : undefined;
}
/** Where across the picture the speaker is, 0 to 1. */
export const subjectX = (all: Uint8Array[], from: number, to: number) => subject(all, from, to)?.x;

/** The object-position that puts a point `x` across a wide picture in the middle of a frame of another shape. */
export function placeFor(x: number, source: { width: number; height: number }, frame: { width: number; height: number }) {
  const seen = Math.min(1, (frame.width / frame.height) / (source.width / source.height));
  if (seen >= 0.999) return 50;
  return Math.round(Math.min(1, Math.max(0, (x - seen / 2) / (1 - seen))) * 1000) / 10;
}

/** Moves every shot of a tall cut across to its speaker. Returns how many shots moved. */
export async function reframe(root: string, take = 'clip.mp4') {
  const file = join(root, 'compositions/cut.html');
  let cut = await readFile(file, 'utf8');
  const index = await readFile(join(root, 'index.html'), 'utf8');
  const frame = /data-width="(\d+)" data-height="(\d+)"/.exec(index);
  if (!frame || Number(frame[1]) >= Number(frame[2])) return 0;
  const stdout = await run(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', join(root, 'assets', take)]).then(String, () => '');
  let [sw, sh] = String(stdout).trim().split(',').map(Number);
  const track = await faceTrack(join(root, 'assets', take));
  const all = track ? [] : await frames(join(root, 'assets', take));
  if (!(sw > 0 && sh > 0)) { sw = 16; sh = 9; }
  let moved = 0;
  const face = new Map<string, string>();
  const tags = [...cut.matchAll(/<video id="[^"]+-footage"[^>]*>/g)].map((m) => m[0]).filter((t) => t.includes(`src="assets/${take}"`));
  const spots = new Map(tags.map((tag) => {
    const from = Number(/data-media-start="([\d.]+)"/.exec(tag)?.[1]), long = Number(/data-duration="([\d.]+)"/.exec(tag)?.[1]);
    return [tag, Number.isFinite(from) && long > 0 ? (track ? speakerIn(track, from, from + long) : subject(all, from, from + long)) : undefined] as const;
  }));
  // One place for the whole clip when the speaker barely moves, so the frame does not twitch from shot to shot.
  const found = [...spots.values()].filter((p): p is { x: number; y: number } => p !== undefined);
  const pick = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
  const middle = found.length ? { x: pick(found.map((p) => p.x)), y: pick(found.map((p) => p.y)) } : undefined;
  const frameShape = { width: Number(frame[1]), height: Number(frame[2]) }, seenWide = Math.min(1, (frameShape.width / frameShape.height) / (sw / sh));
  cut = cut.replace(/<video id="([^"]+)-footage"[^>]*>/g, (tag, shot: string) => {
    if (!spots.has(tag)) return tag;
    let p = spots.get(tag) ?? middle;
    if (!p) return tag;
    if (middle && Math.abs(p.x - middle.x) < 0.12) p = { x: middle.x, y: Math.abs(p.y - middle.y) < 0.1 ? middle.y : p.y };
    moved++;
    const at = placeFor(p.x, { width: sw, height: sh }, frameShape);
    // Where the face lands in the tall frame, so a zoom or a punch-in goes towards it and not towards the middle of the picture.
    const across = seenWide >= 0.999 ? p.x : Math.min(0.9, Math.max(0.1, (p.x - (at / 100) * (1 - seenWide)) / seenWide));
    face.set(shot, `${across.toFixed(3)} ${Math.min(0.7, Math.max(0.2, p.y)).toFixed(3)}`);
    return tag.replace(/;?object-position:[^;"]*/, '').replace(/object-fit:cover/, `object-fit:cover;object-position:${at}% 50%`);
  });
  for (const [shot, spot] of face) cut = cut.replace(new RegExp(`<div id="${shot}"[^>]*>`), (div) => div.replace(/ data-face="[^"]*"/, '').replace(/>$/, ` data-face="${spot}">`));
  await writeFile(file, cut);
  return moved;
}
