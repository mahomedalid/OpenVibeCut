import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { review } from '../src/server/review.ts';
import { createProject } from '../src/server/starter.ts';
import { MOTION, motionLength } from '../src/server/motion.ts';

test('the pacing check reads a new template honestly', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rv-'));
  try {
    const { shots, notes } = await review(await createProject(join(dir, 'p'), undefined, 'keynote'));
    assert.equal(shots.length, MOTION.keynote.scenes.length);
    assert.ok(notes.some((n) => /empty footage slot/.test(n)));
    assert.ok(!notes.some((n) => /words need|bottom 20%|Hook:/.test(n)), notes.join('\n'));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('every template passes the pacing check apart from what the person has yet to supply', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rv-'));
  try {
    // A remake keeps the pace of its reference, so only original templates are held to ours.
    for (const id of Object.keys(MOTION).filter((id) => id !== 'teammate')) {
      const { notes } = await review(await createProject(join(dir, id), undefined, id));
      assert.deepEqual(notes.filter((n) => !/empty footage slot|without a cut|bottom 20%/.test(n)), [], id);
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('the remake keeps the reference clock', async () => {
  assert.equal(motionLength('teammate'), 30);
});
