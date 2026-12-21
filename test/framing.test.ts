import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anchorInSlot, anchorOf, fill, fit, pictureOf, problemWith, snap, styleFor, zoomAbout, zoomOf, type Framing } from '../src/core/framing.ts';
import { parse, setFraming, setStyle } from '../src/server/composition.ts';
import { decode } from '../src/server/faces.ts';

const FRAME = { width: 1080, height: 1920 };
const SLOT = { left: 0, top: 0, ...FRAME };
const WIDE = 16 / 9;
const near = (a: number, b: number, d = 0.6) => assert.ok(Math.abs(a - b) <= d, `${a} is not near ${b}`);
const shot = (n: number, src = 'assets/clip.mp4', style = 'position:absolute;left:0px;top:0px;width:1080px;height:1920px;object-fit:cover') => `<div id="cut-s0${n}" class="clip" data-start="${n}" data-duration="1"><div id="cut-s0${n}-slot" data-slot="Your clip" style="left:0px;top:0px;width:1080px;height:1920px"></div></div>
<video id="cut-s0${n}-footage" class="clip" data-follows="cut-s0${n}" data-fills="cut-s0${n}-slot" data-start="${n}" data-duration="1" src="${src}" style="${style}"></video>`;
const cut = `<div id="cut-q">${shot(1)}${shot(2)}${shot(3, 'assets/other.mp4')}</div>`;

test('a wide picture fills a tall slot edge to edge, or fits inside it with bars', () => {
  const p = fill(SLOT, WIDE);
  near(p.height, 1920); near(p.width, 3413.3); near(p.left, (1080 - 3413.3) / 2);
  const f = fit(SLOT, WIDE);
  near(f.width, 1080); near(f.top, (1920 - 607.5) / 2);
  assert.ok(zoomOf(f, SLOT, WIDE) < 0.35);
  // Centring on a point at the very edge stops where the picture would leave a gap.
  assert.equal(fill(SLOT, WIDE, 1, { x: 0, y: 0.5 }).left, 0);
});

test('every way footage has been written reads as the picture it shows', () => {
  // As an agent writes it: a box bigger than the slot (the Alex demo).
  const agent = pictureOf({ left: '-1338px', top: '-216px', width: '3446px', height: '2240px', 'object-fit': 'cover' }, SLOT, 2560 / 1664);
  near(agent.left, -1338); near(agent.width, 3446); near(agent.height, 2240);
  // As the clipper writes it: the slot, covered, slid across with object-position.
  const slid = pictureOf({ left: '0px', top: '0px', width: '1080px', height: '1920px', 'object-fit': 'cover', 'object-position': '25% 50%' }, SLOT, WIDE);
  near(slid.left, (1080 - 3413.3) * 0.25);
  // With a CSS scale about a point, the box grows about it.
  const scaled = pictureOf({ 'object-fit': 'cover', scale: '2', 'transform-origin': '50% 50%' }, SLOT, WIDE);
  near(scaled.width, 6826.7, 1); near(scaled.left + scaled.width / 2, 540);
});

test('the anchor is read from data-anchor first, then the transform origin', () => {
  const picture = { left: -1338, top: -216, width: 3446, height: 2240 };
  assert.deepEqual(anchorOf({}, '0.4 0.3', picture, SLOT), { x: 0.4, y: 0.3 });
  const a = anchorOf({ left: '-1338px', top: '-216px', width: '3446px', height: '2240px', 'transform-origin': '54.5% 40%' }, undefined, picture, SLOT);
  assert.deepEqual(a, { x: 0.545, y: 0.4 });
});

test('zooming about a point keeps that point still, and snapping pulls edges onto the slot', () => {
  const p = fill(SLOT, WIDE);
  const z = zoomAbout(p, 2, SLOT, WIDE, { x: 300, y: 600 });
  near(zoomOf(z, SLOT, WIDE), 2, 0.001);
  near((300 - z.left) / z.width, (300 - p.left) / p.width, 0.0001);
  const s = snap({ ...p, left: 4 }, SLOT, 8);
  assert.equal(s.picture.left, 0); assert.equal(s.lines.x, 0);
});

test('footage is written as its picture box, aimed at its anchor', () => {
  const f: Framing = { picture: { left: -100, top: 0, width: 3413.3, height: 1920 }, anchor: { x: 0.5, y: 0.35 } };
  const style = styleFor(f);
  assert.equal(style.left, '-100px'); assert.equal(style.width, '3413.3px');
  assert.equal(style['transform-origin'], '50% 35%');
  assert.equal(style['clip-path'], undefined);
  // The anchor seen in the slot is clamped to it: a point off screen aims at the nearest edge.
  assert.equal(anchorInSlot(f, SLOT).x, 1);
  near(anchorInSlot({ ...f, anchor: { x: 0.2, y: 0.35 } }, SLOT).x, (-100 + 0.2 * 3413.3) / 1080, 0.001);
});

test('framing a shot writes its picture, anchor and crop, and aims its camera at the anchor', () => {
  const f: Framing = { picture: { left: -1200, top: -200, width: 3600, height: 2340 }, anchor: { x: 0.52, y: 0.3 } };
  const { source } = setFraming(cut, 'cut-s01-footage', f, FRAME);
  const footage = parse(source).clips.find((c) => c.id === 'cut-s01-footage')!.footage!;
  assert.equal(footage.style.left, '-1200px'); assert.equal(footage.style.width, '3600px');
  assert.equal(footage.style['object-fit'], 'cover');
  assert.equal(footage.anchor, '0.52 0.3');
  const back = pictureOf(footage.style, SLOT, 3600 / 2340);
  near(back.left, -1200); near(back.width, 3600);
  assert.match(source, /<div id="cut-s01"[^>]*data-face="0\.622 0\.261"/);
});

test('one framing can go on every shot of the same footage, and nowhere else', () => {
  const f: Framing = { picture: fill(SLOT, WIDE, 1.2, { x: 0.3, y: 0.4 }), anchor: { x: 0.3, y: 0.4 } };
  const { source, ids } = setFraming(cut, 'cut-s02-footage', f, FRAME, true);
  assert.deepEqual(ids.sort(), ['cut-s01-footage', 'cut-s02-footage']);
  assert.match(source, /<div id="cut-s01"[^>]*data-face/);
  assert.doesNotMatch(source, /<div id="cut-s03"[^>]*data-face/);
});

test('impossible framings are refused, and plain style edits cannot move footage', () => {
  const ok: Framing = { picture: fill(SLOT, WIDE), anchor: { x: 0.5, y: 0.35 } };
  assert.equal(problemWith(ok, SLOT), undefined);
  assert.throws(() => setFraming(cut, 'cut-s01-footage', { ...ok, picture: { ...ok.picture, left: 5000 } }, FRAME), /out of the frame/);
  assert.throws(() => setFraming(cut, 'cut-s01-footage', { ...ok, anchor: { x: 2, y: 0 } }, FRAME), /anchor/);
  assert.throws(() => setFraming(cut, 'cut-s01-footage', { ...ok, picture: { ...ok.picture, width: NaN } }, FRAME), /size/);
  assert.throws(() => setFraming(cut, 'cut-s01', ok, FRAME), /no footage/);
  assert.throws(() => setStyle(cut, 'cut-s01-footage', { 'object-position': '10% 10%' }), /not allowed/);
});

test('face guesses that overlap are counted once, and weak ones not at all', () => {
  const scores = [0, 0.95, 0, 0.9, 0, 0.3, 0, 0.8];
  const boxes = [0.4, 0.2, 0.6, 0.5, 0.41, 0.21, 0.61, 0.5, 0.1, 0.1, 0.2, 0.2, 0.7, 0.2, 0.8, 0.4];
  const faces = decode(scores, boxes);
  assert.equal(faces.length, 2);
  assert.deepEqual(faces.map((f) => f[4]), [0.95, 0.8]);
});
