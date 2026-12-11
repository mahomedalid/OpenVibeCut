import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ABOUT, ALL, library, RVCAP } from '../src/captions/catalogue.ts';
import { clean, DEFAULTS, TEMPLATES } from '../src/server/captionConfig.ts';
import { addCaption, parse } from '../src/server/composition.ts';
import { cleanRecipe } from '../src/server/recipes.ts';
import { compose, dressSome, keepOnly, restyle } from '../src/server/subtitles.ts';

const size = { width: 1080, height: 1920, duration: 6 };
const spoken = [{ text: 'stop doing this', start: 0, end: 1, at: [0, 0.3, 0.6] }, { text: 'it costs you', start: 1, end: 2 }];

test('every style is described for the agent, has its own id, and its free fonts are installed', () => {
  assert.equal(new Set(ALL.map((s) => s.id)).size, ALL.length);
  assert.deepEqual(ALL.filter((s) => !ABOUT[s.id]).map((s) => s.id), []);
  assert.deepEqual(TEMPLATES.filter((t) => !ALL.some((s) => s.id === t.look.style.look)).map((t) => t.id), []);
  for (const s of ALL) assert.match(library(), new RegExp(`^- ${s.id}: `, 'm'));
  for (const f of RVCAP.files) assert.ok(existsSync(fileURLToPath(new URL(`../node_modules/${f.pkg === 'inter' ? '@fontsource-variable/inter' : `@fontsource/${f.pkg}`}/files/${f.file}`, import.meta.url))), f.file);
});

test('words are shared over a stacked style without losing or reordering any', () => {
  for (const s of RVCAP.styles) {
    const lines = RVCAP.split(s.id, 'this one habit costs you money');
    assert.equal(lines.length, s.lines!.length, s.id);
    assert.equal(lines.filter(Boolean).join(' ').toLowerCase(), 'this one habit costs you money', s.id);
  }
  assert.deepEqual(RVCAP.split('red-alert', 'do not | do this'), ['DO NOT', 'DO THIS']);
  assert.deepEqual(RVCAP.split('big-number', '3 mistakes to avoid'), ['3', 'mistakes to', 'avoid']);
});

test('captions saved before the style library keep a matching look', () => {
  assert.equal(clean({ style: { face: 'box', highlight: false } }).style.look, 'box');
  assert.equal(clean({ style: { look: 'outline' } }).style.look, 'modern');
  assert.ok(RVCAP.has('outline'), 'captions already written in a removed look still draw');
  assert.equal(clean({ style: { look: 'no-such', motion: 'no-such' } }).style.look, DEFAULTS.style.look);
});

test('single captions take their own style, and the rest are left alone', () => {
  const made = compose(spoken, size, DEFAULTS);
  const mixed = dressSome(made, size, { ids: ['cap-002'], look: 'red-alert', motion: 'bounce', text: 'IT COSTS | YOU' });
  assert.match(mixed, /id="cap-001"[^>]*data-look="modern"/);
  assert.match(mixed, /id="cap-002"[^>]*data-look="red-alert"[^>]*data-motion="bounce"|id="cap-002"[^>]*data-motion="bounce"[^>]*data-look="red-alert"/);
  assert.equal(parse(mixed).elements.find((e) => e.id === 'cap-002-t')!.text, 'IT COSTS | YOU');
  assert.throws(() => dressSome(made, size, { ids: ['cap-002'], look: 'nope' }), /no caption style/);
  const moved = dressSome(made, size, { ids: ['cap-001'], place: 'top' });
  assert.notEqual(parse(moved).elements[0].style.top, parse(made).elements[0].style.top);
  assert.throws(() => dressSome(made, size, { ids: ['cap-009'], look: 'box' }), /no caption/);
  // A new line follows the one before it, and the drawing canvas stays last.
  const added = addCaption(mixed, 3, 'and more').source;
  assert.match(added, /id="cap-003"[^>]*data-look="red-alert"/);
  assert.ok(added.indexOf('id="cap-003"') < added.indexOf('<canvas'));
  // One style for everything keeps the words and the times they were heard.
  const all = restyle(mixed, size, clean({ style: { look: 'reveal' } }));
  assert.equal(all.match(/data-look="reveal"/g)?.length, 2);
  assert.match(all, /data-words="0.00 0.30 0.60"/);
});

test('a studied style keeps the caption styles it matched', () => {
  assert.deepEqual(cleanRecipe({ captionStyles: ['hook-red pop: the hook', 3] }).captionStyles, ['hook-red pop: the hook']);
});

test('a style without running captions keeps only the chosen lines', () => {
  assert.equal(cleanRecipe({ runningCaptions: false }).runningCaptions, false);
  assert.equal(cleanRecipe({}).runningCaptions, undefined);
  const made = compose([{ text: 'one', start: 0, end: 1 }, { text: 'two', start: 1.2, end: 2 }, { text: 'three', start: 2.2, end: 3 }], { width: 1080, height: 1920, duration: 4 }, DEFAULTS);
  const kept = keepOnly(made, ['cap-002']);
  assert.doesNotMatch(kept, /id="cap-00[13]/);
  assert.match(kept, /id="cap-002-t"/);
  assert.throws(() => keepOnly(made, ['cap-009']), /no caption/);
});

test('a caption keeps its own colour, font and spacing through a change of style', () => {
  const made = dressSome(compose(spoken, size, DEFAULTS), size, { ids: ['cap-001'], look: 'gold-script', colour: '#ff0000', font: 'druk', spacing: '0.05' });
  assert.match(made, /id="cap-001"[^>]*data-colour="#ff0000"[^>]*data-spacing="0.05"[^>]*data-font="druk"/);
  assert.doesNotMatch(/<div id="cap-002"[^>]*>/.exec(made)![0], /data-colour/);
  assert.match(restyle(made, size, clean({ style: { look: 'white-gold' } })), /id="cap-001"[^>]*data-colour="#ff0000"/);
  assert.throws(() => dressSome(made, size, { ids: ['cap-001'], colour: 'red' }), /colour like/);
  assert.throws(() => dressSome(made, size, { ids: ['cap-001'], font: 'comic' }), /font is one of/);
});

test('each style sits in the list that matches how it is drawn', () => {
  assert.deepEqual(RVCAP.styles.filter((s) => !s.lines || s.flow).map((s) => s.id), []);
  assert.deepEqual(RVCAP.everyday.filter((s) => !s.flow).map((s) => s.id), []);
});
