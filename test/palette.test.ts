import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paletteOf } from '../src/server/palette.ts';

test('takes a light text, a dark ground and an accent from the picture', () => {
  const p = paletteOf([...Array(60).fill([20, 12, 8]), ...Array(30).fill([30, 90, 200]), ...Array(10).fill([240, 236, 230])]);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.accent.slice(i, i + 2), 16));
  assert.ok(b > r && b > g, `a blue picture gives a blue accent, got ${p.accent}`);
  assert.ok(parseInt(p.ground.slice(1, 3), 16) < 40 && parseInt(p.text.slice(1, 3), 16) > 230);
});

test('a grey picture gets the warm gold', () => {
  assert.match(paletteOf(Array(50).fill([128, 128, 128])).accent, /^#e/);
});
