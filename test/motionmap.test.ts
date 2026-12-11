import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groups, simplify, stills, tracks, words } from '../src/server/motionmap.ts';

const W = 200, H = 360, GW = 40, GH = 72;
/** A solid frame with white rectangles (fractions of the frame) painted on it. */
function frame(bg: [number, number, number], rects: { x: number; y: number; w: number; h: number; c: [number, number, number] }[]) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { data[i * 4] = bg[0]; data[i * 4 + 1] = bg[1]; data[i * 4 + 2] = bg[2]; data[i * 4 + 3] = 255; }
  for (const r of rects) for (let y = Math.round(r.y * H); y < Math.round((r.y + r.h) * H); y++) for (let x = Math.round(r.x * W); x < Math.round((r.x + r.w) * W); x++) { const i = (y * W + x) * 4; data[i] = r.c[0]; data[i + 1] = r.c[1]; data[i + 2] = r.c[2]; }
  return { data, width: W, height: H };
}

test('cells are joined into groups, with a wider reach joining a gap', () => {
  const mask = new Uint8Array(10 * 10);
  for (const k of [11, 12, 14, 15, 77, 78, 87, 88]) mask[k] = 1;
  assert.equal(groups(mask, 10, 10, 1, 2).length, 3);
  assert.equal(groups(mask, 10, 10, 2, 2).length, 2);
});

test('stills: background, a line of text, a solid block, and nothing for what moves', () => {
  // Text is strokes with gaps between them, so it is painted as stripes; the orange area is solid.
  const letters = Array.from({ length: 10 }, (_, i) => ({ x: 0.1 + i * 0.08, y: 0.45, w: 0.045, h: 0.04, c: [255, 255, 255] as [number, number, number] }));
  const still = [...letters, { x: 0.2, y: 0.7, w: 0.6, h: 0.12, c: [249, 115, 22] as [number, number, number] }];
  const frames = [0, 1, 2, 3].map((i) => frame([29, 78, 216], [...still, { x: 0.05 + i * 0.2, y: 0.1, w: 0.1, h: 0.05, c: [255, 0, 0] }]));
  const m = stills(frames, GW, GH);
  assert.match(m.background, /^#1[cd]4[de][dc][0-9a-f]$/);
  const text = m.stills.find((s) => s.kind === 'text')!, block = m.stills.find((s) => s.kind === 'block')!;
  assert.ok(text && Math.abs(text.box.y - 0.45) < 0.04 && text.box.w > 0.7, JSON.stringify(m.stills));
  assert.equal(m.stills.filter((s) => s.kind === 'block').length, 1, 'only the solid area is a block');
  assert.ok(block && Math.abs(block.box.y - 0.7) < 0.04 && /^#f[0-9a-f]7[0-9a-f]/.test(block.colour), JSON.stringify(block));
  assert.ok(!m.stills.some((s) => s.box.y < 0.2), 'the red square moves, so it is not a still');
});

test('tracks: a box sliding right is followed as one mover with a path', () => {
  const slices = Array.from({ length: 10 }, (_, i) => {
    const energy = new Uint8Array(GW * GH);
    const c0 = 4 + i * 3;
    for (let r = 20; r < 26; r++) for (let c = c0; c < c0 + 5; c++) energy[r * GW + c] = 200;
    return { t: 0.1 * (i + 1), energy };
  });
  const t = tracks(slices, GW, GH);
  assert.equal(t.length, 1);
  assert.equal(t[0].kind, 'moves');
  assert.ok(t[0].path.length >= 2 && t[0].path.at(-1)!.x > t[0].path[0].x + 0.4);
  assert.ok(t[0].end - t[0].start > 0.7);
});

test('tracks: the two edges of a flat shape sliding are one mover, and a growing shape is scaling', () => {
  const edges = Array.from({ length: 10 }, (_, i) => {
    const energy = new Uint8Array(GW * GH), c0 = 4 + i * 3;
    for (let r = 20; r < 26; r++) { energy[r * GW + c0] = 200; energy[r * GW + c0 + 1] = 200; energy[r * GW + c0 + 7] = 200; energy[r * GW + c0 + 8] = 200; }
    return { t: 0.1 * (i + 1), energy };
  });
  const t = tracks(edges, GW, GH);
  assert.equal(t.length, 1, JSON.stringify(t.map((x) => x.path[0])));
  assert.ok(t[0].path[0].w > 0.12, 'the box spans both edges');
  const grow = Array.from({ length: 8 }, (_, i) => {
    const energy = new Uint8Array(GW * GH), r = 3 + i;
    for (let y = 36 - r; y <= 36 + r; y++) for (let x = 20 - r; x <= 20 + r; x++) if (Math.max(Math.abs(y - 36), Math.abs(x - 20)) >= r - 1) energy[y * GW + x] = 200;
    return { t: 0.1 * (i + 1), energy };
  });
  assert.equal(tracks(grow, GW, GH)[0].kind, 'scales');
});

test('a straight path keeps two points, a corner keeps three', () => {
  const p = (t: number, x: number) => ({ t, x, y: 0.5, w: 0.1, h: 0.1 });
  assert.equal(simplify([p(0, 0), p(1, 0.1), p(2, 0.2), p(3, 0.3)], 0.01).length, 2);
  assert.equal(simplify([p(0, 0), p(1, 0.3), p(2, 0.3), p(3, 0.3)], 0.01).length, 3);
});

test('words name positions in project pixels', () => {
  const lines = words({ background: '#111111', stills: [{ id: 's1', box: { x: 0.1, y: 0.2, w: 0.5, h: 0.1 }, colour: '#ffffff', kind: 'text', ink: '#ffffff' }], tracks: [] }, 1080, 1920);
  assert.equal(lines[1], 's1 text (ink #ffffff): x 108-648, y 384-576');
});
