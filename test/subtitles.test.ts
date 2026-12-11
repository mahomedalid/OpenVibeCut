import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { addCaption, hostSlot, parse, removeClip, setText, setTiming } from '../src/server/composition.ts';
import { DEFAULTS } from '../src/server/captionConfig.ts';
import { createProject } from '../src/server/starter.ts';
import { clear, generate, onTimeline, overview } from '../src/server/subtitles.ts';

const say = (text: string, start: number, end: number) => ({ text, start, end });

test('words move onto the timeline with the clip: trimmed, started late and at its speed', () => {
  const words = [say('a', 0.5, 1), say('b', 2, 2.5), say('c', 5, 5.5)];
  assert.deepEqual(onTimeline(words, { start: 10, duration: 2, trim: 1.5, rate: 1 }).map((w) => [w.text, w.start, w.end]), [['b', 10.5, 11]]);
  assert.deepEqual(onTimeline(words, { start: 0, duration: 2, trim: 0, rate: 2 }).map((w) => [w.text, w.start, w.end]), [['a', 0.25, 0.5], ['b', 1, 1.25]]);
  // A word the trim cuts in half is kept for the part that plays.
  assert.deepEqual(onTimeline([say('x', 1, 2)], { start: 0, duration: 5, trim: 1.5, rate: 1 }).map((w) => [w.start, w.end]), [[0, 0.5]]);
});

test('captions are written as a track of editable clips, and can be replaced or removed', async () => {
  const root = join(await mkdtemp(join(tmpdir(), 'rv-captions-')), 'project');
  await createProject(root, '9:16', 'blank');
  await writeFile(join(root, 'assets/take.mp4'), 'x');
  assert.equal((await overview(root)).sources.length, 0);
  await assert.rejects(generate(root, { settings: DEFAULTS }, async () => []), /add a video with sound/);

  // Put a talking clip into the project.
  const index = await readFile(join(root, 'index.html'), 'utf8');
  const { at, indent } = hostSlot(index);
  await writeFile(join(root, 'index.html'), index.slice(0, at) + `${indent}<video id="take" class="clip" data-start="0" data-duration="5" data-track-index="2" data-has-audio="true" data-media-start="0" src="assets/take.mp4"></video>\n` + index.slice(at));
  assert.equal((await overview(root)).sources.length, 1);

  const heard = async () => [say('Free', 0.2, 0.6), say('stuff', 0.6, 1), say('for', 1.1, 1.3), say('everyone.', 1.3, 2)];
  const made = await generate(root, { settings: { style: { words: 2 } } }, heard);
  assert.equal(made.count, 2);
  const file = await readFile(join(root, 'compositions/captions.html'), 'utf8');
  const parsed = parse(file);
  assert.deepEqual(parsed.clips.map((c) => c.id), ['cap-001', 'cap-002']);
  assert.deepEqual(parsed.elements.map((e) => e.text), ['Free stuff', 'for everyone']);
  assert.match(await readFile(join(root, 'index.html'), 'utf8'), /id="captions"[^>]*data-track-kind="captions"/);
  await assert.rejects(generate(root, { settings: DEFAULTS }, heard), /already has captions/);

  // The usual edits work on them.
  let edited = setText(file, 'cap-001-t', 'Free stuff!');
  edited = setTiming(edited, 'cap-002', { start: 3, duration: 1, offset: 3, rate: 1 });
  assert.deepEqual(parse(edited).clips.map((c) => [c.start, c.duration]), [[0.2, 0.9], [3, 1]]);
  const added = addCaption(edited, 5, 'New <one>');
  assert.equal(added.id, 'cap-003');
  assert.deepEqual(parse(added.source).elements.map((e) => e.text).slice(-1), ['New <one>']);
  assert.equal(parse(added.source).elements.find((e) => e.id === 'cap-003-t')!.style['font-size'], parse(file).elements[0].style['font-size']);
  assert.deepEqual(parse(removeClip(added.source, 'cap-001')).clips.map((c) => c.id), ['cap-002', 'cap-003']);
  assert.throws(() => removeClip(file.replace(' data-added=""', ''), 'cap-001'), /added by the editor|no element/);

  await generate(root, { settings: DEFAULTS, replace: true }, heard);
  assert.equal(parse(await readFile(join(root, 'compositions/captions.html'), 'utf8')).clips.length, 2);
  await clear(root);
  assert.equal((await overview(root)).captions, 0);
  assert.doesNotMatch(await readFile(join(root, 'index.html'), 'utf8'), /id="captions"/);
});

test('"um" is left out of captions when fillers are being cut, and kept when they are not', async () => {
  const root = join(await mkdtemp(join(tmpdir(), 'rv-captions-')), 'project');
  await createProject(root, '9:16', 'blank');
  const index = await readFile(join(root, 'index.html'), 'utf8');
  const { at, indent } = hostSlot(index);
  await writeFile(join(root, 'index.html'), index.slice(0, at) + `${indent}<video id="take" class="clip" data-start="0" data-duration="5" data-track-index="2" data-has-audio="true" data-media-start="0" src="assets/take.mp4"></video>\n` + index.slice(at));
  const heard = async () => [say('Um,', 0, 0.3), say('hello', 0.4, 0.9), say('there.', 0.9, 1.3)];
  await generate(root, { settings: {} }, heard);
  assert.deepEqual(parse(await readFile(join(root, 'compositions/captions.html'), 'utf8')).elements.map((e) => e.text), ['hello there']);
  await generate(root, { settings: { cuts: { fillers: false } }, replace: true }, heard);
  assert.deepEqual(parse(await readFile(join(root, 'compositions/captions.html'), 'utf8')).elements.map((e) => e.text), ['Um', 'hello there']);
});
