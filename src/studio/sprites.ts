import { ALL_FORMATS, CanvasSink, Input, UrlSource } from 'mediabunny';
import { useEffect, useState } from 'react';
import { url } from './api.ts';

// One sheet of small frames per video, decoded once with WebCodecs and kept by the browser.
// The timeline and the library then draw from that single picture instead of asking for hundreds of stills.
export interface Sheet { image: ImageBitmap; step: number; count: number; w: number; h: number; cols: number }

const HEIGHT = 192, COLS = 10, MOST = 150;
const sheets = new Map<string, Promise<Sheet>>();
/** One video is decoded at a time, so opening a project does not stall the page. */
let queue: Promise<unknown> = Promise.resolve();

/** `/comp/assets/x.mov` is asked of `/api/sheet?src=assets/x.mov` in the same studio. */
async function fromServer(from: string) {
  const src = new URL(from, location.href).pathname.split('/comp/')[1];
  if (!src) return null;
  const response = await fetch(url(`/api/sheet?src=${encodeURIComponent(decodeURIComponent(src))}`));
  const about = response.ok && response.headers.get('x-sheet');
  return about ? { about: JSON.parse(about) as Omit<Sheet, 'image'>, blob: response.blob() } : null;
}

async function decode(from: string): Promise<Sheet> {
  // The file's length is part of the name, so a replaced file gets a new sheet.
  const probe = await fetch(from, { headers: { range: 'bytes=0-0' } });
  const size = probe.headers.get('content-range')?.split('/')[1] ?? '';
  const key = `${from}:${size}:${HEIGHT}`;
  const store = await caches.open('sprites').catch(() => null);
  const name = `/sprite/${encodeURIComponent(key)}`;
  const kept = await store?.match(name);
  if (kept) return { ...(JSON.parse(kept.headers.get('x-sheet')!) as Omit<Sheet, 'image'>), image: await createImageBitmap(await kept.blob()) };

  // The server cuts one sheet per video with ffmpeg, from the light copy when there is one. Decoding in the browser is the way out when it cannot.
  const made = await fromServer(from).catch(() => null);
  if (made) {
    const blob = await made.blob;
    await store?.put(name, new Response(blob, { headers: { 'x-sheet': JSON.stringify(made.about) } })).catch(() => {});
    return { ...made.about, image: await createImageBitmap(blob) };
  }

  const input = new Input({ source: new UrlSource(new URL(from, location.href)), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error('this browser cannot decode the video');
    const first = await track.getFirstTimestamp(), duration = await input.computeDuration();
    const step = Math.max(0.5, (duration - first) / MOST), count = Math.max(1, Math.ceil((duration - first) / step));
    const w = Math.max(2, Math.round((HEIGHT * (await track.getDisplayWidth())) / (await track.getDisplayHeight())));
    const canvas = new OffscreenCanvas(w * Math.min(count, COLS), HEIGHT * Math.ceil(count / COLS));
    const draw = canvas.getContext('2d')!;
    const sink = new CanvasSink(track, { width: w, height: HEIGHT, fit: 'cover', poolSize: 1 });
    let i = 0;
    for await (const frame of sink.canvasesAtTimestamps(Array.from({ length: count }, (_, n) => first + n * step))) {
      if (frame) draw.drawImage(frame.canvas, (i % COLS) * w, Math.floor(i / COLS) * HEIGHT);
      i++;
    }
    const about = { step, count, w, h: HEIGHT, cols: COLS };
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.7 });
    await store?.put(name, new Response(blob, { headers: { 'x-sheet': JSON.stringify(about) } })).catch(() => {});
    return { ...about, image: await createImageBitmap(blob) };
  } finally { input.dispose(); }
}

function sheet(src: string) {
  let found = sheets.get(src);
  if (!found) {
    sheets.set(src, found = queue.then(() => decode(src)));
    queue = found.catch(() => {});
  }
  return found;
}

/** `src` is the address of a video. `failed` means the browser cannot decode this file, and the caller should show stills from the server. */
export function useSheet(src: string | undefined) {
  const [state, setState] = useState<{ sheet: Sheet | null; failed: boolean }>({ sheet: null, failed: false });
  useEffect(() => {
    if (!src) return;
    let live = true;
    sheet(src).then((s) => live && setState({ sheet: s, failed: false }), () => live && setState({ sheet: null, failed: true }));
    return () => { live = false; };
  }, [src]);
  return state;
}

/** Draws the frame for a moment of the video, filling the given box. */
export function drawFrame(g: CanvasRenderingContext2D, s: Sheet, time: number, x: number, y: number, w: number, h: number) {
  const i = Math.max(0, Math.min(s.count - 1, Math.round(time / s.step)));
  g.drawImage(s.image, (i % s.cols) * s.w, Math.floor(i / s.cols) * s.h, s.w, s.h, x, y, w, h);
}
