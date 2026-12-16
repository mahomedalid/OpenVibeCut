import assert from 'node:assert/strict';
import test from 'node:test';
import { keepOverlays, partsFor, readSpans } from '../src/server/autocut.ts';
import { readKeys } from '../src/server/camera.ts';

const w = (text: string, start: number, end: number) => ({ text, start, end });
const words = { 'a.mov': [w('Hello', 1, 1.4), w('there.', 1.5, 1.9), w('uh', 2.0, 2.2), w('Sorry,', 3, 3.3), w('again.', 3.4, 3.8), w('Done.', 6, 6.4)] };

test('the paper edit is read in its own order, with room after a line', () => {
  assert.deepEqual(readSpans('a.mov 6-7; assets/a.mov 1-2 +0.5'), [{ take: 'a.mov', from: 6, to: 7 }, { take: 'a.mov', from: 1, to: 2, room: 0.5 }]);
  assert.throws(() => readSpans('a.mov 5-2'), /take from-to/);
});

test('spans become clips on word edges, and long pauses inside a span close up', () => {
  const parts = partsFor(readSpans('a.mov 0.9-4; a.mov 6-6.5'), words, { gap: 0.45, fillers: true, before: 0.08, after: 0.14 });
  assert.deepEqual(parts.map((p) => p.words.map((x) => x.text).join(' ')), ['Hello there.', 'Sorry, again.', 'Done.']);
  assert.ok(parts[0].start < 1 && parts[0].end > 1.9 && parts[0].end < 3);
  assert.equal(parts[2].src, 'assets/a.mov');
});

test('camera keys are checked and put in time order', () => {
  assert.deepEqual(readKeys('5 1 0.5 0.5; 2 1.5 0.2 0.8'), [{ t: 2, zoom: 1.5, x: 0.2, y: 0.8 }, { t: 5, zoom: 1, x: 0.5, y: 0.5 }]);
  assert.throws(() => readKeys('2 9 0.5 0.5'), /zoom 1 to 4/);
  assert.deepEqual(readKeys(''), []);
});

test('short form: the person\'s tighter pause closes smaller gaps, and fillers stay when they asked', () => {
  const tight = partsFor(readSpans('a.mov 0.9-2.3'), words, { gap: 0.05, fillers: false, before: 0.03, after: 0.05 });
  assert.deepEqual(tight.map((p) => p.words.map((x) => x.text).join(' ')), ['Hello', 'there.', 'uh']);
  assert.equal(tight[0].start, 0.97);
});

test('B-roll moves with the words under it, and goes when they are cut', () => {
  const close = '    </div>\n  </div>\n  <script>';
  const before = '<video id="cut-s01-footage" data-start="0" data-duration="2" data-media-start="1" src="assets/a.mov"></video>\n'
    + '<video id="cut-s02-footage" data-start="2" data-duration="2" data-media-start="5" src="assets/a.mov"></video>\n'
    + '      <video id="broll-1" data-start="0.5" data-duration="1" data-media-start="0" src="assets/b.mp4" muted playsinline></video>\n'
    + '      <video id="broll-2" data-start="2.5" data-duration="1" data-media-start="0" src="assets/b.mp4" muted playsinline></video>\n' + close;
  // The new cut keeps only the second line (take 5-7), first.
  const parts = [{ src: 'assets/a.mov', start: 5, end: 7, words: [] }];
  const { html, moved, dropped } = keepOverlays(before, close, parts);
  assert.deepEqual([moved, dropped], [['broll-2'], ['broll-1']]);
  assert.match(html, /id="broll-2" data-start="0.5"/);
});
