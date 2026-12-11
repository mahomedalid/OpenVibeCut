import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layerState } from '../src/core/animate.ts';
import { blankProject, splitScene, totalDuration, updateLayer, addLayer } from '../src/core/ops.ts';
import { Layer, Project } from '../src/core/schema.ts';

const base = () => {
  const p = blankProject();
  const layer = Layer.parse({
    id: 'a', type: 'text', text: 'Hi', x: 0, y: 0, w: 100, h: 100,
    keyframes: { x: [{ t: 0, v: 0, ease: 'linear' }, { t: 3, v: 300, ease: 'linear' }] },
  });
  return addLayer(p, p.scenes[0].id, layer);
};

test('blank project is valid', () => { Project.parse(blankProject()); });

test('split keeps total duration and motion continuous', () => {
  const p = base();
  const out = splitScene(p, p.scenes[0].id, 1);
  Project.parse(out);
  assert.equal(totalDuration(out), totalDuration(p));
  const [first, second] = out.scenes;
  assert.equal(layerState(first.layers[0], 1, first.duration)!.x, 100);
  assert.equal(layerState(second.layers[0], 0, second.duration)!.x, 100);
  assert.equal(layerState(second.layers[0], 1, second.duration)!.x, 200);
});

test('updateLayer cannot change id', () => {
  assert.equal(updateLayer(base(), 'a', { id: 'zzz', x: 5 }).scenes[0].layers[0].id, 'a');
});

test('schema rejects missing asset, duplicate id and path escape', () => {
  const p = base();
  const bad = addLayer(p, p.scenes[0].id, Layer.parse({ id: 'a', type: 'image', asset: 'nope', x: 0, y: 0, w: 1, h: 1 }));
  assert.equal(Project.safeParse(bad).success, false);
  assert.equal(Project.safeParse({ ...p, assets: [{ id: 'q', kind: 'image', src: 'assets/../../etc' + '/passwd' }] }).success, false);
});
