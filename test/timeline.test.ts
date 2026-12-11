import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { addSound, cutOut, cutOutRoot, parse, readRoot, removeSound, setAudio, setMove, setSound, setTiming, splitShot } from '../src/server/composition.ts';
import { placeSound, SOUNDS } from '../src/server/sfx.ts';
import { rows } from '../src/studio/timelineModel.ts';

const INDEX = `<div id="main" data-composition-id="main" data-start="0" data-duration="10" data-width="1080" data-height="1920">
      <div id="cut" data-composition-src="compositions/cut.html" data-start="0" data-duration="10" data-track-index="1"></div>
    </div>`;
const CUT = `<div id="q">
  <div id="s1" class="clip" data-start="0" data-duration="4" data-move="static">
    <div id="s1-slot" data-slot="take" style="left:0"></div>
    <div id="s1-w" data-at="2.5" data-to="3">hello</div>
    <div id="s1-title" data-anim="pop" data-delay="1" data-dur="0.5">Title</div>
  </div>
  <video id="s1-footage" class="clip" data-follows="s1" data-fills="s1-slot" data-start="0" data-duration="4" data-media-start="2" src="assets/take.mp4" data-has-audio="true"></video>
</div>`;

test('sound effects are added, moved, quietened and removed', () => {
  let index = addSound(INDEX, { id: 'sfx-pop-1', src: 'assets/sfx-pop.wav', start: 2, duration: 0.12, volume: 0.6 });
  index = addSound(index, { id: 'sfx-pop-2', src: 'assets/sfx-pop.wav', start: 2, duration: 0.12, volume: 0.6 });
  assert.deepEqual(readRoot(index).sounds.map((s) => s.id), ['sfx-pop-1', 'sfx-pop-2']);
  assert.equal(new Set([...index.matchAll(/data-track-index="(\d+)"/g)].map((m) => m[1])).size, 3, 'overlapping effects need their own tracks');
  index = setSound(index, 'sfx-pop-1', { start: 99, volume: 0.2 });
  assert.deepEqual(readRoot(index).sounds.find((s) => s.id === 'sfx-pop-1'), { id: 'sfx-pop-1', src: 'assets/sfx-pop.wav', start: 9.88, duration: 0.12, volume: 0.2 });
  assert.throws(() => setSound(index, 'sfx-pop-1', { volume: NaN }), /bad sound volume/);
  index = removeSound(removeSound(index, 'sfx-pop-1'), 'sfx-pop-2');
  assert.equal(index, INDEX);
  assert.throws(() => removeSound(INDEX, 'cut'), /no sound/);
  assert.throws(() => addSound(INDEX, { id: 'a', src: '../x.wav', start: 0, duration: 1, volume: 1 }), /bad audio/);
});

test('every effect can be made on this computer', async () => {
  const root = await mkdtemp(join(tmpdir(), 'rv-sfx-'));
  await writeFile(join(root, 'index.html'), INDEX);
  let index = INDEX;
  for (const kind of Object.keys(SOUNDS)) index = (await placeSound(root, index, kind, 1)).source;
  for (const s of readRoot(index).sounds) assert.ok((await stat(join(root, s.src))).size > 1000, s.src);
  await assert.rejects(placeSound(root, index, 'nope', 1), /sound must be one of/);
  assert.equal(await readFile(join(root, 'index.html'), 'utf8'), INDEX);
});

test('camera moves apply to shots only', () => {
  assert.equal(parse(setMove(CUT, 's1', 'shake')).clips[0].move, 'shake');
  assert.throws(() => setMove(CUT, 's1', 'spin'), /camera move/);
  assert.throws(() => setMove(CUT, 's1-footage', 'push'), /not a shot/);
});

test('trimming the head of a shot starts its footage later; moving it does not', () => {
  const trimmed = parse(setTiming(CUT, 's1', { start: 1, duration: 3, offset: 1, rate: 1 })).clips[1];
  assert.deepEqual([trimmed.start, trimmed.duration, trimmed.footage!.trim], [1, 3, 3]);
  assert.equal(parse(setTiming(CUT, 's1', { start: 5, duration: 4, offset: 0, rate: 1 })).clips[1].footage!.trim, 2);
});

test('the timeline places picture, camera, words and layers by the second', () => {
  const panel = { file: 'compositions/cut.html', name: 'cut', ...parse(setMove(CUT, 's1', 'push')) };
  const t = rows({ panels: [panel] } as never);
  assert.deepEqual(t.video[0].map((b) => b.key), ['s1-footage']);
  assert.deepEqual(t.camera[0].map((b) => b.text), ['push']);
  assert.deepEqual([t.captions[0][0].start, t.captions[0][0].duration], [0.5, 0.5], 'words follow the recording, 2 s trimmed off');
  const title = t.layers.flat().find((b) => b.key === 's1-title')!;
  assert.deepEqual([title.start, title.enter], [1, 0.5]);
  assert.ok(!t.layers.flat().some((b) => b.key === 's1-slot'), 'a filled slot is not a layer');
});

test('a shot splits in two, and its footage carries on where the first part stopped', () => {
  const plain = CUT.replace(/    <div id="s1-w"[\s\S]*?Title<\/div>\n/, '');
  const { source, id } = splitShot(plain, 's1', 1);
  const clips = parse(source).clips;
  assert.deepEqual(clips.filter((c) => c.move !== undefined).map((c) => [c.id, c.start, c.duration]), [['s1', 0, 1], [id, 1, 3]]);
  assert.deepEqual(clips.filter((c) => c.footage).map((c) => [c.follows, c.start, c.duration, c.footage!.trim]), [['s1', 0, 1, 2], [id, 1, 3, 3]]);
  assert.throws(() => splitShot(plain, 's1', 3.95), /further inside/);
  assert.throws(() => splitShot(CUT, 's1', 1), /graphics/);
});

test('cutting a stretch out closes the gap in clips, sounds and the length of the video', () => {
  const two = splitShot(CUT.replace(/    <div id="s1-w"[\s\S]*?Title<\/div>\n/, ''), 's1', 1);
  const left = parse(cutOut(two.source, 0, 1)).clips;
  assert.deepEqual(left.map((c) => [c.id, c.start, c.duration]), [[two.id, 0, 3], [`${two.id}-footage`, 0, 3]]);
  assert.equal(left[1].footage!.trim, 3, 'the picture does not slide');
  let index = addSound(INDEX, { id: 'sfx-pop-1', src: 'assets/sfx-pop.wav', start: 0.5, duration: 0.12, volume: 0.6 });
  index = addSound(index, { id: 'sfx-pop-2', src: 'assets/sfx-pop.wav', start: 5, duration: 0.12, volume: 0.6 });
  const shorter = readRoot(cutOutRoot(index, 0, 1));
  assert.equal(shorter.duration, 9);
  assert.deepEqual(shorter.sounds.map((s) => [s.id, s.start]), [['sfx-pop-2', 4]]);
});


test('removing music clears the soundtrack while preserving sound effects', () => {
  const withMusic = setAudio(INDEX, { src: 'assets/music.mp3' });
  const withEffect = addSound(withMusic, { id: 'pop', src: 'assets/pop.wav', start: 1, duration: 0.2, volume: 1 });
  const removed = setAudio(withEffect, { src: null });
  assert.equal(readRoot(removed).audio, null);
  assert.equal(readRoot(removed).sounds.length, 1);
  assert.equal(setAudio(removed, { src: null }), removed);
  assert.equal(readRoot(setAudio(removed, { src: 'assets/next.mp3' })).audio?.src, 'assets/next.mp3');
});
