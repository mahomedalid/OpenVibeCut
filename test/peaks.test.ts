import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FFMPEG, run } from '../src/server/exec.ts';
import { peaks, peaksOf, RATE } from '../src/server/peaks.ts';

test('one byte of loudness for every hundredth of a second', () => {
  const pcm = new Int16Array(160);
  pcm[10] = -32768; pcm[100] = 16384;
  assert.deepEqual([...peaksOf(pcm)], [255, 128]);
});

test('a file is measured once and kept', async () => {
  const root = await mkdtemp(join(tmpdir(), 'peaks-'));
  try {
    const file = join(root, 'a.wav');
    await run(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', file]);
    const first = await peaks(root, file);
    assert.equal(first.length, 2 * RATE);
    assert.ok(first[50] > 20); // the test tone plays at an eighth of full volume
    assert.deepEqual(await peaks(root, file), first);
  } finally { await rm(root, { recursive: true, force: true }); }
});
