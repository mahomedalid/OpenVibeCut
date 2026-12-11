import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlight } from '../src/server/subtitles.ts';

const caption = (n: number, text: string) => `<div id="cap-00${n}" class="clip" data-start="${n}" data-duration="1" data-look="outline"><div id="cap-00${n}-t">${text}</div></div>`;
const made = `<template><div>${caption(1, 'made in Premiere Pro.')}${caption(2, 'and *so* on')}</div></template>`;

test('marks only the chosen words and stops the rest lighting up', () => {
  const out = highlight(made, { 'cap-001': 'premiere pro' });
  assert.match(out, />made in \*Premiere Pro\.\*</);
  assert.match(out, />and so on</);
  assert.equal(out.match(/data-pick="on"/g)?.length, 2);
});

test('refuses words that are not in the caption', () => {
  assert.throws(() => highlight(made, { 'cap-001': 'secret' }), /not in cap-001/);
  assert.throws(() => highlight(made, { 'cap-009': 'x' }), /no caption/);
});
