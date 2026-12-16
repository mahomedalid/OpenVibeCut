import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assemble, phrases, segments, speechRuns } from '../src/server/autocut.ts';
import { parse } from '../src/server/composition.ts';
import { clean } from '../src/server/captions.ts';

const say = (text: string, start: number, end: number) => ({ text, start, end });

test('pauses and fillers go, speech and its words stay', () => {
  const pcm = new Int16Array(16000 * 5);
  for (const [from, to] of [[0.2, 1.2], [2, 2.4], [3, 4.5]]) for (let i = from * 16000; i < to * 16000; i++) pcm[i] = i % 2 ? 9000 : -9000;
  const runs = speechRuns(pcm);
  assert.equal(runs.length, 3);
  const kept = segments([say('Stop', 0.2, 0.6), say('that.', 0.6, 2), say('Um,', 2, 3), say('Try', 3, 3.4), say('this.', 3.4, 5)], runs, 5);
  assert.deepEqual(kept.map((s) => s.words.map((w) => w.text).join(' ')), ['Stop that.', 'Try this.']);
  assert.ok(kept[0].end < 1.5 && kept[1].start > 2.8, 'the pause and the filler are left out');
});

test('the edit is ordinary compositions with sound, punch-ins and editable captions', () => {
  const parts = [{ start: 0, end: 1, words: [say('Hello', 0, 0.4), say('there.', 0.4, 0.9)] }, { start: 2, end: 3.5, words: [say('Try', 2, 2.3), say('<this>', 2.3, 3.4)] }];
  const edit = assemble(parts, 'assets/me.mp4', { width: 720, height: 1280 }, 'A hook', clean({ cuts: { punch: 'alternate' } }));
  const made = parse(edit.files['compositions/cut.html']);
  assert.equal(edit.total, 2.5);
  const footage = made.clips.filter((c) => c.footage);
  assert.deepEqual(footage.map((c) => [c.start, c.footage!.trim, c.footage!.sound, c.footage!.scale]), [[0, 0, true, '1'], [1, 2, true, '1.18']]);
  assert.ok(made.elements.some((e) => e.spoken && e.text === 'Hello there'));
  assert.match(edit.files['compositions/cut.html'], /&lt;this&gt;/);
  const bare = parse(assemble(parts, 'assets/me.mp4', { width: 720, height: 1280 }, 'A hook', undefined, false).files['compositions/cut.html']);
  assert.equal(bare.elements.filter((e) => e.spoken).length, 0, 'no captions are made while the project is made');
  assert.ok(bare.elements.some((e) => e.text === 'A hook'), 'the hook is still there');
  assert.deepEqual(phrases([say('one', 0, 1), say('two,', 1, 2), say('three', 2, 3)]).map((p) => p.text), ['one two', 'three']);
});

test('a short first word stamped in the pause before it is kept', () => {
  const kept = segments([say('I', 1.5, 1.74), say('write.', 1.74, 2.4)], [{ start: 1.8, end: 2.5 }], 3);
  assert.deepEqual(kept[0].words.map((w) => w.text), ['I', 'write.']);
  assert.ok(kept[0].words.every((w) => w.end >= w.start));
});
