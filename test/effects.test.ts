import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createFromShots } from '../src/server/starter.ts';
import * as comp from '../src/server/composition.ts';
import * as effects from '../src/server/effects.ts';

const ffmpeg = createRequire(import.meta.url)('ffmpeg-static') as string;
const run = promisify(execFile);

async function project() {
  const home = await mkdtemp(join(tmpdir(), 'rv-fx-')), root = join(home, 'demo');
  const shot = (id: string, cut: 'none' | 'hard') => ({ id, length: 4, size: 'mcu' as const, angle: 'eye level', move: 'static' as const, cut, film: '', footage: { src: 'assets/take.mp4', from: 0 } });
  await createFromShots(root, '9:16', [shot('s01', 'none'), shot('s02', 'hard')], {});
  await mkdir(join(root, 'assets'), { recursive: true });
  await run(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=180x320:rate=30:duration=6', '-pix_fmt', 'yuv420p', join(root, 'assets/take.mp4')]);
  await writeFile(join(home, '.context.json'), JSON.stringify({ creator: { name: 'Sample', handle: '@sample.person', role: 'Makes videos' } }));
  return root;
}
const save = async (root: string, made: Awaited<ReturnType<typeof effects.add>>) => { await writeFile(join(root, effects.EFFECTS_FILE), made.effects); await writeFile(join(root, 'index.html'), made.index); };
const applied = async (root: string) => comp.parse(await readFile(join(root, effects.EFFECTS_FILE), 'utf8')).clips;
/** Stands in for the person cut-out model: a see-through-capable copy of the same stretch. */
const cutter: effects.Cutter = async (input, output) => { await run(ffmpeg, ['-v', 'error', '-i', input, '-vf', 'format=yuva420p', '-c:v', 'libvpx-vp9', '-auto-alt-ref', '0', '-deadline', 'realtime', output]); };

test('a card is filled from the profile and sits above the cut', async () => {
  const root = await project();
  const made = await effects.add(root, { effect: 'follow', at: 1 });
  await save(root, made);
  const [clip] = await applied(root);
  assert.equal(clip.effect!.name, 'follow');
  assert.equal(clip.effect!.content.username, 'sample.person');
  assert.equal(clip.effect!.cutout, undefined);
  assert.ok(made.index.indexOf('id="effects"') > made.index.indexOf('id="cut"'));
  assert.match(made.index, /assets\/rvfx\.js/);
  assert.doesNotMatch(made.index, /rvfx-world/);
  await assert.rejects(effects.add(root, { effect: 'notes', at: 1.5 }), /already an effect/);
  await assert.rejects(effects.add(root, { effect: 'nope', at: 6 }), /effect must be one of/);
});

test('nothing is invented: missing content is reported, and bad content is dropped', async () => {
  const root = await project();
  const made = await effects.add(root, { effect: 'comment', at: 0, content: { reply: '<b>hi</b> "there"', photo: '../../secret.png' } });
  assert.deepEqual(made.missing, ['Who commented', 'Their comment']);
  await save(root, made);
  const [clip] = await applied(root);
  assert.equal(clip.effect!.content.reply, '<b>hi</b> "there"');
  assert.equal(clip.effect!.content.photo, undefined);
  const changed = effects.change(made.effects, clip.id, { content: { viewer: 'a viewer', comment: 'nice', reply: '' } });
  const content = comp.parse(changed).clips[0].effect!.content;
  assert.deepEqual([content.viewer, content.comment, content.reply], ['a viewer', 'nice', undefined]);
  await assert.rejects(effects.add(root, { effect: 'flight-map', at: 6.5, content: { from: 'Nowhereville' } }), /city list/);
});

test('an effect around the person gets a cut-out that follows its footage', async () => {
  const root = await project();
  const made = await effects.add(root, { effect: 'spotlight', at: 3, length: 3 });
  await save(root, made);
  let [clip] = await applied(root);
  // Held inside the first take.
  assert.ok(clip.start + clip.duration <= 4.001);
  assert.equal(clip.effect!.cutout, 'preparing');
  assert.deepEqual(await effects.unfinished(root), ['Spotlight']);
  await effects.sync(root, undefined, cutter);
  [clip] = await applied(root);
  assert.equal(clip.effect!.cutout, 'ready');
  assert.deepEqual(await effects.unfinished(root), []);
  const source = await readFile(join(root, effects.EFFECTS_FILE), 'utf8');
  assert.match(source, /data-follows="fx-1"[^>]*data-track="\[/);
  // The cut-out is part of the effect: not a clip of its own, and removed with it.
  assert.equal((await applied(root)).length, 1);
  assert.doesNotMatch(effects.remove(source, 'fx-1'), /fx-1/);
});

test('a cut-out that cannot be made says why, once', async () => {
  const root = await project();
  await save(root, await effects.add(root, { effect: 'sticker', at: 0 }));
  let tries = 0;
  const failing: effects.Cutter = async () => { tries++; throw new Error('no model'); };
  await effects.sync(root, undefined, failing);
  await effects.sync(root, undefined, failing);
  const [clip] = await applied(root);
  assert.equal(clip.effect!.cutout, 'failed');
  assert.equal(clip.effect!.problem, 'no model');
  assert.equal(tries, 1);
});

test('the globe brings its country shapes with it', async () => {
  const root = await project();
  const made = await effects.add(root, { effect: 'flight-map', at: 0, content: { from: 'london', to: { name: 'Home', lat: 11, lon: 77 } } });
  assert.match(made.index, /assets\/rvfx-world\.js/);
  assert.match(await readFile(join(root, 'assets/rvfx-world.js'), 'utf8'), /^window\.RVFX_WORLD=\[\[\[/);
});

test('a background runs under a card, but not under another background', async () => {
  const root = await project();
  await save(root, await effects.add(root, { effect: 'checklist', at: 1, length: 3 }));
  await save(root, await effects.add(root, { effect: 'aurora', at: 1, length: 3, content: { colour: '#1F5FD6' } }));
  assert.deepEqual((await applied(root)).find((c) => c.effect!.name === 'aurora')!.effect!.content, { colour: '#1f5fd6' });
  const source = await readFile(join(root, effects.EFFECTS_FILE), 'utf8');
  // Painted first, so the card is over it.
  assert.ok(source.indexOf('data-effect="aurora"') < source.indexOf('data-effect="checklist"'));
  assert.deepEqual((await applied(root)).map((c) => [c.start, c.duration]), [[1, 3], [1, 3]]);
  await assert.rejects(effects.add(root, { effect: 'silk', at: 2 }), /already an effect/);
  await assert.rejects(effects.add(root, { effect: 'spotlight', at: 2 }), /already an effect/);
});

test('a card brings its sounds, which move and leave with it', async () => {
  const root = await project();
  const made = await effects.add(root, { effect: 'yt-bell', at: 0 });
  await save(root, made);
  const sounds = async () => comp.readRoot(await readFile(join(root, 'index.html'), 'utf8')).sounds.map((s) => [s.id, s.start]);
  assert.deepEqual(await sounds(), [['sfx-fx-1-click', 2], ['sfx-fx-1-ding', 2.5]]);
  await writeFile(join(root, effects.EFFECTS_FILE), comp.setAttributes(made.effects, 'fx-1', { 'data-start': '1' }));
  await effects.sync(root, undefined, cutter);
  assert.deepEqual(await sounds(), [['sfx-fx-1-click', 3], ['sfx-fx-1-ding', 3.5]]);
  const index = await readFile(join(root, 'index.html'), 'utf8');
  assert.equal(comp.readRoot(effects.unsound(index, 'fx-1')).sounds.length, 0);
});

test('effects that show other moments get a sheet of frames before they are ready', async () => {
  const root = await project();
  for (const [effect, at] of [['spin-ring', 0], ['tape-rewind', 4], ['snapshot', 6]] as const) await save(root, await effects.add(root, { effect, at, length: 1.5 }));
  assert.deepEqual((await applied(root)).map((c) => c.effect!.cutout), ['preparing', 'preparing', 'preparing']);
  await effects.sync(root, undefined, cutter);
  assert.deepEqual((await applied(root)).map((c) => c.effect!.cutout), ['ready', 'ready', 'ready']);
  const once = await readFile(join(root, effects.EFFECTS_FILE), 'utf8');
  await effects.sync(root, undefined, cutter);
  assert.equal(await readFile(join(root, effects.EFFECTS_FILE), 'utf8'), once);
});

test('what is marked to stay in front holds for every effect that cuts you out', async () => {
  const root = await project();
  await save(root, await effects.add(root, { effect: 'frame-breakout', at: 0, length: 1.5 }));
  const source = await readFile(join(root, effects.EFFECTS_FILE), 'utf8');
  await writeFile(join(root, effects.EFFECTS_FILE), effects.change(source, 'fx-1', { keep: [[0.4, 0.6, 0.2, 0.3], [0, 0, 0, 0], 'no'] }));
  await save(root, await effects.add(root, { effect: 'words-behind', at: 2, length: 1.5 }));
  assert.deepEqual((await applied(root)).map((c) => c.effect!.keep), [[[0.4, 0.6, 0.2, 0.3]], [[0.4, 0.6, 0.2, 0.3]]]);
});

test('effects around you wait for the person\'s own figures and words, and cut them out', async () => {
  const root = await project();
  const made = await effects.add(root, { effect: 'glass-chart', at: 0 });
  assert.deepEqual(made.missing, ['Figures']);
  await save(root, made);
  await save(root, await effects.add(root, { effect: 'comment-rise', at: 6, length: 1.5, content: { comments: 'sam: hello\npriya: hi' } }));
  const [chart, comments] = await applied(root);
  assert.equal(chart.effect!.cutout, 'preparing');
  assert.deepEqual(comments.effect!.content.comments, ['sam: hello', 'priya: hi']);
});

test('the editor and the export load the same effect engine, in the same order', async () => {
  const order = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1]);
  const editor = order(await readFile('src/studio/effectsLab.ts', 'utf8'), /import '\.\.\/effects\/(\w+)\.js'/g);
  const exported = order(/const ENGINE = \[(.*?)\]/.exec(await readFile('src/server/effects.ts', 'utf8'))![1], /effects\/(\w+)\.js/g);
  assert.deepEqual(editor, exported);
});

test('a lock left by a stopped command does not hold up the next one', async () => {
  const lock = join(await mkdtemp(join(tmpdir(), 'rv-lock-')), 'a.lock');
  await writeFile(lock, String(process.pid));
  assert.equal(await effects.held(lock), true);
  const gone = spawnSync(process.execPath, ['-e', '']).pid;
  await writeFile(lock, String(gone));
  assert.equal(await effects.held(lock), false);
  assert.equal(await effects.held(`${lock}.none`), false);
});
