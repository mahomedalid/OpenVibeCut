import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { autocut, type Word } from '../src/server/autocut.ts';
import { match } from '../src/server/broll.ts';
import { DEFAULTS } from '../src/server/captionConfig.ts';
import { FFMPEG, run } from '../src/server/exec.ts';
import { createProject } from '../src/server/starter.ts';

const say = (at: number, text: string): Word[] => text.split(' ').map((w, i) => ({ text: w, start: at + i * 0.3, end: at + i * 0.3 + 0.25 }));

test('clips are joined in order, a retake across two of them goes, and a silent one is handed back', async () => {
  const root = join(await mkdtemp(join(tmpdir(), 'rv-multi-')), 'v');
  await createProject(root, '9:16', 'blank');
  const make = (name: string, sound: boolean) => run(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=s=180x320:d=3:r=30', ...(sound ? ['-f', 'lavfi', '-i', "aevalsrc=0.5*sin(2*PI*300*t)*between(t\\,0.2\\,2.2):d=3", '-shortest'] : []), '-pix_fmt', 'yuv420p', join(root, 'assets', name)]);
  await make('a.mp4', true); await make('b.mp4', true); await make('screen.mp4', false);
  const lines: Record<string, string> = { 'a.mp4': 'The thing about', 'b.mp4': 'The thing about hooks is simple.' };
  const made = await autocut(root, ['assets/a.mp4', 'assets/screen.mp4', 'assets/b.mp4'], '', async (file) => say(0.2, lines[basename(file)]), DEFAULTS);
  assert.deepEqual([made.silent, made.retakes], [['assets/screen.mp4'], 1]);
  const cut = await readFile(join(root, 'compositions/cut.html'), 'utf8');
  assert.ok(cut.includes('src="assets/b.mp4"') && !cut.includes('src="assets/a.mp4"'));
  assert.ok(Number(/data-media-start="([\d.]+)"/.exec(cut)![1]) < 1, 'times are the clip’s own, not the joined clock');
});

test('a file added for this video is used even when never mentioned, and its description is matched', () => {
  const shots = Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, from: i * 2, length: 2, words: say(i * 2, i === 3 ? 'open the dashboard' : 'hello there') }));
  const found = match(shots, [{ file: 'assets/IMG_1.mp4', shows: 'dashboard', always: true }, { file: 'assets/IMG_2.png', always: true }, 'unused.mp4']);
  assert.deepEqual(found.map((p) => p.file).sort(), ['assets/IMG_1.mp4', 'assets/IMG_2.png']);
  assert.equal(found.find((p) => p.file === 'assets/IMG_1.mp4')!.word, 'dashboard');
  assert.ok(found.every((p) => p.at >= 2));
});
