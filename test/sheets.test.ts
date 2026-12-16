import assert from 'node:assert/strict';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FFMPEG, run } from '../src/server/exec.ts';
import { layout, sheet, sheetArgs } from '../src/server/sheets.ts';

test('a long video gets at most 150 frames, a short one a frame every half second', () => {
  assert.equal(layout(1500, 3584, 2240).count, 150);
  assert.equal(layout(10, 1920, 1080).count, 20);
  assert.equal(layout(10, 1920, 1080).w, 341);
  assert.match(sheetArgs('in.mov', 'out.jpg', layout(10, 1920, 1080)).join(' '), /-skip_frame nokey/);
});

test('a sheet is cut once and kept', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sheet-'));
  try {
    const video = join(root, 'v.mp4');
    await run(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=6', '-c:v', 'libx264', '-g', '15', video]);
    const made = await sheet(root, video);
    assert.equal(made.info.count, 12);
    assert.ok((await stat(made.image)).size > 1000);
    assert.deepEqual((await sheet(root, video)).info, made.info);
  } finally { await rm(root, { recursive: true, force: true }); }
});
