import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { change, decide, during, sheetOf, find, findIn, inEdit, overlap, pauses, placed, repeats, screen, sentences, summary, toEditor, at } from '../src/server/brain.ts';

const said = (text: string, start: number, step = 0.3) => text.split(' ').map((t, i) => ({ text: t, start: start + i * step, end: start + i * step + 0.25 }));

test('words become sentences at a full stop or a long pause', () => {
  const words = [...said('Hello there.', 0), ...said('This is a test', 1), ...said('after a pause', 5)];
  assert.deepEqual(sentences('a.mov', words).map((s) => s.text), ['Hello there.', 'This is a test', 'after a pause']);
});

test('a line said twice is found, ordinary phrasing is not', () => {
  assert.ok(overlap('this particular video is completely drawn by the code', 'this particular video is completely generated') > 0.5);
  assert.equal(overlap('you can able to', 'you can able to'), 0);
  const all = sentences('a.mov', [...said('Select the particular portion of the video.', 0), ...said('Instead you can select the particular portion of the video.', 6), ...said('Export it when you are done.', 40)]);
  const found = repeats(all);
  assert.equal(found.length, 1);
  assert.equal(found[0].a.start, 0);
});

test('a note to the editor is told apart from content', () => {
  const all = sentences('a.mov', [...said('Just cut this portion and continue.', 0), ...said('The editor runs locally.', 4)]);
  assert.deepEqual(toEditor(all).map((s) => s.start), [0]);
});

test('long pauses are listed', () => {
  assert.deepEqual(pauses('a.mov', [...said('one two', 0), ...said('three', 4)]), [{ take: 'a.mov', start: 0.55, end: 4 }]);
});

test('a small change is placed where it happens; a whole new picture is wide', () => {
  const a = new Uint8Array(288 * 180), b = new Uint8Array(a);
  for (let y = 100; y < 116; y++) for (let x = 200; x < 216; x++) b[y * 288 + x] = 255;
  const f = change(a, b, 1);
  assert.ok(f.cells > 0 && f.w < 0.1 && f.x > 0.65 && f.y > 0.5);
  assert.equal(change(a, new Uint8Array(a.length).fill(255), 1).w, 1);
  assert.equal(change(a, a, 1).cells, 0);
  assert.match(screen([...Array(50)].map((_, i) => ({ ...f, t: i / 5 })))[0], /^0:00\.0 action middle right/);
});

const CUT = `<video id="cut-s1-footage" src="assets/a.mov" data-start="0" data-duration="2" data-media-start="10"></video>
<video muted id="cut-s1-hold-footage" src="assets/a.mov" data-start="2" data-duration="0.5" data-media-start="12"></video>
<video id="cut-s2-footage" src="assets/a.mov" data-start="2.5" data-duration="3" data-media-start="20"></video>`;

test('the edit maps back to the takes, and the takes to the edit', () => {
  const map = placed(CUT);
  assert.equal(map.length, 2);
  assert.equal(inEdit(map, 'a.mov', 21), 3.5);
  assert.equal(inEdit(map, 'a.mov', 15), undefined);
});

test('a phrase is found where it was said, misheard words aside', () => {
  const hits = find({ 'a.mov': said('so I thought why not build an entire video editor', 30) }, 'build an entire editor');
  assert.equal(hits[0].start, 31.5);
});

test('summary, find, at and the decisions log work on a project', async () => {
  const root = await mkdtemp(join(tmpdir(), 'brain-'));
  try {
    await mkdir(join(root, 'assets'), { recursive: true });
    await mkdir(join(root, 'compositions'), { recursive: true });
    await mkdir(join(root, 'production/brain/words'), { recursive: true });
    await writeFile(join(root, 'assets/a.mov'), '');
    await writeFile(join(root, 'compositions/cut.html'), CUT);
    await writeFile(join(root, 'production/brain/words/a.mov.json'), JSON.stringify({ words: [...said('Hello and welcome.', 10), ...said('Cut this part please.', 14), ...said('Here is the editor.', 20)] }));
    const text = await summary(root);
    assert.match(text, /0:10\.0 \| edit 0:00\.0 \| - \| - \| Hello and welcome\./);
    assert.match(text, /Sounds like a note to the editor\n0:14\.0/);
    assert.match(text, /0:14\.0 \| not in the edit \| -/);
    assert.match(await findIn(root, 'the editor'), /a\.mov 0:20\.6.*edit 0:03\.1/);
    assert.match(await at(root, 3), /a\.mov at 0:20\.5[\s\S]*Said: "Here is the editor\."/);
    await decide(root, 'Removed the note to the editor', 'He tells the editor to cut it', 14);
    assert.match(await readFile(join(root, 'production/brain/decisions.jsonl'), 'utf8'), /"what":"Removed the note to the editor"/);
    await assert.rejects(decide(root, 'x', ''));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('what the screen does while a line is said, and where its picture is', () => {
  const still = { t: 0, cells: 0, x: 0, y: 0, w: 0, h: 0 }, typing = { t: 0, cells: 6, x: 0.2, y: 0.8, w: 0.1, h: 0.05 };
  const frames = [...Array(10)].map((_, i) => ({ ...(i < 5 ? still : typing), t: i / 5 }));
  assert.equal(during(frames, [], 0, 0.9), 'still');
  assert.equal(during(frames, [1.5], 1, 2), 'picture changes 1x, action bottom left');
  assert.equal(during(undefined, undefined, 0, 1), '');
  assert.deepEqual([sheetOf(0), sheetOf(19), sheetOf(20)], [{ sheet: 1, tile: 1 }, { sheet: 1, tile: 20 }, { sheet: 2, tile: 1 }]);
});

test('B-roll is seen, not heard: placed keeps it, holds stay out', () => {
  const cut = '<video id="cut-s01-footage" data-start="0" data-duration="5" data-media-start="2" src="assets/a.mov">'
    + '<video muted id="cut-s01-hold-footage" data-start="5" data-duration="0.3" src="assets/a.mov">'
    + '<video id="broll-1" data-start="1" data-duration="2" data-media-start="0" src="assets/b.mp4" muted playsinline>';
  const map = placed(cut);
  assert.deepEqual(map.map((p) => [p.id, !!p.muted]), [['cut-s01', false], ['broll-1', true]]);
  assert.equal(inEdit(map, 'b.mp4', 0.5), undefined);
  assert.equal(inEdit(map, 'b.mp4', 0.5, true), 1.5);
});
