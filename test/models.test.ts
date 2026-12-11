import assert from 'node:assert/strict';
import { existsSync, lstatSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { held, locations, relocate, removeModel, restoreDefault } from '../src/server/models.ts';

async function fakeCache() {
  const base = await mkdtemp(join(tmpdir(), 'rv-models-'));
  const root = join(base, 'cache');
  await mkdir(join(root, 'parakeet/parakeet-tdt-0.6b-v3-int8'), { recursive: true });
  await mkdir(join(root, 'whisper/models'), { recursive: true });
  await writeFile(join(root, 'parakeet/parakeet-tdt-0.6b-v3-int8/model.onnx'), 'p'.repeat(5000));
  await writeFile(join(root, 'whisper/models/ggml-small.en.bin'), 'w'.repeat(3000));
  await writeFile(join(root, 'whisper/models/notes.txt'), 'keep me');
  return { base, root };
}

test('models are listed with their sizes, and one can be removed without touching anything else', async () => {
  const { root } = await fakeCache();
  assert.deepEqual((await held(root)).map((m) => [m.id, m.bytes]), [['parakeet', 5000], ['small.en', 3000]]);
  await removeModel(root, 'small.en');
  assert.deepEqual((await held(root)).map((m) => m.id), ['parakeet']);
  assert.equal(await readFile(join(root, 'whisper/models/notes.txt'), 'utf8'), 'keep me');
  await assert.rejects(removeModel(root, '../../etc'), /unknown model/);
});

test('moving the models keeps them where HyperFrames looks, and moving back leaves nothing behind', async () => {
  const { base, root } = await fakeCache();
  const elsewhere = join(base, 'drive');
  await mkdir(elsewhere);
  const moved = await relocate(root, elsewhere);
  assert.ok(moved.every((p) => p.linked), 'both places are links now');
  assert.ok(lstatSync(join(root, 'parakeet')).isSymbolicLink());
  assert.equal((await held(root)).length, 2);
  assert.equal(await readFile(join(root, 'parakeet/parakeet-tdt-0.6b-v3-int8/model.onnx'), 'utf8'), 'p'.repeat(5000));
  assert.ok(moved[0].real.startsWith(await realpath(elsewhere)));

  // A second move goes from the first location to the next, and clears the first.
  const other = join(base, 'second');
  await mkdir(other);
  await relocate(root, other);
  assert.equal(existsSync(join(elsewhere, 'openvibecut-models/parakeet')), false);
  assert.equal((await held(root)).length, 2);

  const back = await restoreDefault(root);
  assert.ok(back.every((p) => !p.linked));
  assert.equal(lstatSync(join(root, 'parakeet')).isSymbolicLink(), false);
  assert.equal(existsSync(join(other, 'openvibecut-models/parakeet')), false);
  assert.equal(existsSync(join(other, 'openvibecut-models')), false, 'the folder we made is tidied away');
  assert.equal(await readFile(join(root, 'whisper/models/notes.txt'), 'utf8'), 'keep me');
});

test('a bad destination changes nothing', async () => {
  const { base, root } = await fakeCache();
  await assert.rejects(relocate(root, 'relative/path'), /full path/);
  await assert.rejects(relocate(root, join(base, 'missing')), /does not exist/);
  await assert.rejects(relocate(root, join(root, 'whisper')), /outside the HyperFrames cache/);
  assert.ok((await locations(root)).every((p) => !p.linked));
  assert.equal((await held(root)).length, 2);
});
