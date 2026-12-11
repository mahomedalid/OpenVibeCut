import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { keyColour, watch } from '../src/server/watch.ts';

const ffmpeg = createRequire(import.meta.url)('ffmpeg-static') as string;

test('every frame is measured, a cut is found, and a plan is started but never overwritten', async () => {
  const root = await mkdtemp(join(tmpdir(), 'rv-watch-'));
  await mkdir(join(root, 'assets'));
  await promisify(execFile)(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=180x320:r=30:d=1', '-f', 'lavfi', '-i', 'color=c=blue:s=180x320:r=30:d=1', '-filter_complex', 'concat=n=2:v=1:a=0', '-pix_fmt', 'yuv420p', join(root, 'assets/take.mp4')]);
  const report = await watch(root);
  assert.match(report, /all 60 frames measured/);
  assert.match(report, /Cuts already in the footage: 1\.00s/);
  assert.match(report, /production\/watch\/v1-01\.jpg/);
  await writeFile(join(root, 'production/plan.md'), 'mine');
  await watch(root);
  assert.equal(await readFile(join(root, 'production/plan.md'), 'utf8'), 'mine');
});

test('a footage that only offers yellow gets white key words', () => {
  assert.equal(keyColour('#e5b86c'), '#ffffff');
  assert.equal(keyColour('#6ce58a'), '#6ce58a');
});
