import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, sampleTimes, shotsOf } from '../src/server/match.ts';
import { build, fromReference } from '../src/server/templates.ts';

const frame = (w: number, h: number, rgb: [number, number, number]) => Buffer.from(Array.from({ length: w * h }, () => rgb).flat());

test('identical frames match fully, and a changed band is found where it is', () => {
  const w = 64, h = 112, a = frame(w, h, [20, 80, 200]), b = Buffer.from(a);
  assert.equal(compare(a, b, w, h, 1).score, 100);
  for (let y = 40; y < 70; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; b[i] = 255; b[i + 1] = 255; b[i + 2] = 255; }
  const { score, regions } = compare(a, b, w, h, 10);
  assert.ok(score < 80 && score > 40, `score ${score}`);
  assert.ok(regions.length >= 1);
  const r = regions[0];
  assert.ok(r.y >= 300 && r.y + r.h <= 800, `region y ${r.y}-${r.y + r.h} (frame 1120 tall, band 400-700)`);
});

test('sampling looks at the start, middle and end of every shot, without repeats, within the video', () => {
  const shots = [{ start: 0, end: 2 }, { start: 2, end: 5 }];
  const times = sampleTimes(shots, 5, 1);
  assert.ok(times.includes(0.08) && times.includes(1) && times.includes(1.92) && times.includes(2.08) && times.includes(3.5) && times.includes(4.92));
  assert.equal(new Set(times).size, times.length);
  assert.ok(times.every((t) => t >= 0 && t < 5));
  assert.ok(sampleTimes(shots, 500, 0.1, 40).length <= 40);
});

test('shots are read from the composition the remake builds, and carry no reference footage', () => {
  const { shots } = fromReference({ duration: 4, width: 1080, height: 1920, fps: 30, bpm: null, beats: [], shots: [{ start: 0, end: 1.5, palette: ['#223344'], motion: [] }, { start: 1.5, end: 4, palette: ['#443322'], motion: [] }] }, '');
  const html = build('9:16', shots)['compositions/cut.html'];
  assert.deepEqual(shotsOf(html).map((s) => [s.id, s.start, s.end]), [['cut-shot-01', 0, 1.5], ['cut-shot-02', 1.5, 4]]);
  assert.doesNotMatch(html, /<video/);
  assert.doesNotMatch(html, /data-has-audio/);
});

test('frames: a sliding block is followed with a path, and a still stretch is a hold', async () => {
  const { between, spansOf } = await import('../src/server/frames.ts');
  const W = 64, H = 36, paint = (x: number) => { const b = Buffer.alloc(W * H * 3, 20); for (let y = 10; y < 20; y++) for (let k = x; k < x + 10; k++) { const i = (y * W + k) * 3; b[i] = 255; b[i + 1] = 255; b[i + 2] = 255; } return b; };
  const xs = [0, 0, 3, 6, 9, 12, 15, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18, 18];
  const records = xs.map((x, i) => i ? { i, t: i / 30, ...between(paint(xs[i - 1]), paint(x), W, H, 30) } : { i, t: 0, change: 0, regions: [] });
  const { spans, holds } = spansOf(records.slice(1), 30, 1920);
  assert.ok(spans.length >= 1 && spans.length <= 2, 'the shape, or its two edges');
  assert.ok(spans.every((s) => s.path.length >= 2 && s.end > s.start));
  assert.ok(Math.max(...spans.map((s) => s.box.x + s.box.w)) > 300, 'reaches where the block ended up');
  assert.equal(holds.length, 1);
});
