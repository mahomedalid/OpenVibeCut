import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { footageFrames, frameFolder, renderStep, stepTimer, trimSharedCache } from '../src/server/exportJob.ts';
import { rework, SHRINK, SLOTS } from '../src/server/hfHook.mjs';

const require = createRequire(import.meta.url);
const dist = join(dirname(require.resolve('hyperframes/package.json')), 'dist');
const chunks = readdirSync(dist).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(dist, f), 'utf8'));

test('the installed HyperFrames still has the two lines the export changes', () => {
  assert.equal(chunks.filter((c) => SHRINK.test(c)).length >= 1, true, 'frame shrinking moved: update hfHook.mjs');
  assert.equal(chunks.filter((c) => SLOTS.test(c)).length >= 1, true, 'footage reader count moved: update hfHook.mjs');
});

test('frames are shrunk to just cover what is shown, and never enlarged', () => {
  const source = chunks.find((c) => SHRINK.test(c))!;
  const fn = new Function(`${SHRINK.exec(rework(source))![0]}; return halveToCoverScaleFilter;`)() as (box: { width: number; height: number }) => string;
  const shown = (w: number, h: number, box: { width: number; height: number }) => {
    const out = join(mkdtempSync(join(tmpdir(), 'ov-scale-')), 'f.png');
    execFileSync(require('ffmpeg-static'), ['-v', 'error', '-f', 'lavfi', '-i', `color=s=${w}x${h}:d=0.1`, '-vf', fn(box), '-frames:v', '1', out]);
    const png = readFileSync(out);
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
  };
  assert.deepEqual(shown(3584, 2240, { width: 1920, height: 1080 }), [1920, 1200]);
  assert.deepEqual(shown(1280, 720, { width: 1920, height: 1080 }), [1280, 720]);
});

test('the export says which step it is on and how long that step has left', () => {
  assert.deepEqual(renderStep('  ██░░  10%  Extracting video frames\n'), { name: 'Reading your footage' });
  assert.deepEqual(renderStep('  ██░░  40%  Capturing frame 120/900 (3 workers)\n'), { name: 'Drawing frames', done: 120, total: 900 });
  assert.equal(renderStep('@hf-progress {"pct":40}\n'), null);
  let at = 0;
  const timed = stepTimer(() => at);
  assert.equal(timed({ name: 'Drawing frames', done: 0, total: 1000 }), 'Drawing frames · 0 of 1,000 frames');
  at = 60_000;
  assert.equal(timed({ name: 'Drawing frames', done: 100, total: 1000 }), 'Drawing frames · 100 of 1,000 frames · about 9 min left in this step');
  assert.equal(timed({ name: 'Writing the file' }), 'Writing the file');
});

test('each export gets its own frame folder, and folders of closed apps are removed', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ov-frames-'));
  mkdirSync(join(root, 'openvibecut-frames-999999999-old'));
  mkdirSync(join(root, `openvibecut-frames-${process.pid}-busy`));
  const made = await frameFolder(root);
  assert.ok(existsSync(made));
  assert.equal(existsSync(join(root, 'openvibecut-frames-999999999-old')), false);
  assert.ok(existsSync(join(root, `openvibecut-frames-${process.pid}-busy`)));
  writeFileSync(join(root, 'index.html'), '<video data-duration="2"></video><video muted data-duration="0.5"></video>');
  assert.equal(await footageFrames(root, 60), 150);
  rmSync(root, { recursive: true, force: true });
});

test('the shared frame cache is kept to its size, oldest first, and what was just used stays', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ov-shared-'));
  for (const [name, hours] of [['old', 48], ['older', 72], ['fresh', 0]] as const) {
    mkdirSync(join(dir, name));
    writeFileSync(join(dir, name, 'frame_00001.jpg'), Buffer.alloc(100));
    const at = new Date(Date.now() - hours * 3_600_000);
    utimesSync(join(dir, name), at, at);
  }
  assert.equal(await trimSharedCache(dir, 150), 200);
  assert.deepEqual(readdirSync(dir), ['fresh']);
  assert.equal(await trimSharedCache(dir, 0), 0);
  rmSync(dir, { recursive: true, force: true });
});
