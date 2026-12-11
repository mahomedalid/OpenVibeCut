import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Segment, Word } from '../src/server/autocut.ts';
import { match, tags } from '../src/server/broll.ts';
import { choose, graphics, type Shot } from '../src/server/direct.ts';
import { compose } from '../src/server/motionLayer.ts';
import { dropRetakes } from '../src/server/retakes.ts';

const say = (at: number, text: string): Word[] => text.split(' ').map((w, i) => ({ text: w, start: at + i * 0.3, end: at + i * 0.3 + 0.25 }));
const seg = (at: number, text: string): Segment => { const words = say(at, text); return { start: at, end: words.at(-1)!.end, words }; };
const kept = (list: Segment[]) => dropRetakes(list).kept.map((s) => s.words.map((w) => w.text).join(' '));

test('abandoned starts, repeats and stumbles go; the later attempt stays', () => {
  assert.deepEqual(kept([seg(0, 'The thing about'), seg(3, 'The thing about hooks is simple.')]), ['The thing about hooks is simple.']);
  assert.deepEqual(kept([seg(0, 'This change doubled my watch time.'), seg(4, 'This change doubled my watch time.')]).length, 1);
  assert.deepEqual(kept([seg(0, 'so the first thing so the first thing is light')]), ['so the first thing is light']);
});

test('lines that only sound alike are all kept', () => {
  for (const pair of [['I want you to run.', 'I want you to jump.'], ['Yes.', 'Yes.'], ['Open with the result.', 'Then explain it.']]) {
    assert.deepEqual(kept([seg(0, pair[0]), seg(4, pair[1])]), pair);
  }
});

const shots = (...lines: string[]): Shot[] => lines.map((line, i) => ({ id: `cut-s${i + 1}`, from: i * 3, length: 3, words: say(i * 3 + 10, line) }));

test('graphics come from what is said, spaced apart, timed to the edit', () => {
  const found = graphics(shots('Here are three big mistakes.', 'First, you start too slow.', 'That costs you 40 percent of viewers.', 'Nothing special here.', 'Follow for more.'), 2.5);
  assert.deepEqual(found.map((g) => [g.kind, g.text, g.sub, g.mood]), [
    ['heading', '3', 'big mistakes', 'down'], ['point', '1', 'you start too slow', 'plain'], ['stat', '40%', 'of viewers', 'down'], ['cta', 'Follow', '', 'plain'],
  ]);
  assert.ok(found[2].at > 6 && found[2].at < 9, `at the shot it is said in, not the take's clock: ${found[2].at}`);
  assert.ok(found.every((g) => g.at + g.length <= 15));
  assert.deepEqual(graphics(shots('In 2024 I had one idea.'), 2), []);
  assert.equal(graphics(shots('First,', 'you open too slowly.'), 2)[0].sub, 'you open too slowly');
});

test('the heaviest lines get the strongest moves first', () => {
  assert.deepEqual(choose(6, 1 / 6, new Set(), [0, 0, 0, 0, 5, 0]), [4]);
  assert.deepEqual(choose(6, 1 / 6, new Set(), [9, 0, 0, 0, 0, 0]), [3], 'never the opening shot');
});

test('b-roll is matched by file name, not on the opening and not back to back', () => {
  assert.deepEqual(tags('IMG-coffee_laptops-final.mp4'), ['coffee', 'laptop']);
  const found = match(shots('My laptop is old.', 'I open my laptop daily.', 'Then coffee.', 'More coffee please.'), ['coffee.mp4', 'laptop.jpg']);
  assert.deepEqual(found.map((p) => [p.file, p.word]), [['laptop.jpg', 'laptop'], ['coffee.mp4', 'coffee']]);
  assert.ok(found.every((p) => p.length >= 1 && p.at >= 3));
});

test('graphics are written as editable clips', () => {
  const html = compose([{ kind: 'stat', at: 1, length: 2, text: '<40%', sub: 'of viewers', mood: 'up' }], { width: 1080, height: 1920, duration: 10 });
  assert.match(html, /class="clip" data-added="" data-scene="" data-start="1" data-duration="2"/);
  assert.match(html, /&lt;40%/);
});
