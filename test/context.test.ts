import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clean, describe, EMPTY, isEmpty } from '../src/server/context.ts';

test('clean keeps only valid, unique colours and trims junk', () => {
  const c = clean({ creator: { name: 'Maya\u0000' }, brand: { colors: ['#C6F24E', '#c6f24e', 'red', '#fff', 12] }, knowledge: 5 });
  assert.deepEqual(c.brand.colors, ['#c6f24e']);
  assert.equal(c.creator.name, 'Maya');
  assert.equal(c.knowledge, '');
  assert.equal(isEmpty(clean(undefined)), true);
  assert.deepEqual(clean('nope'), EMPTY);
});

test('describe leaves out empty parts and includes names and terms', () => {
  assert.equal(describe(EMPTY), '');
  const text = describe(clean({ creator: { name: 'Maya' }, brand: { voice: 'dry', colors: ['#112233'] }, knowledge: 'Launch 12 March' }), 'Grokbot');
  assert.match(text, /## Creator\n- Name: Maya/);
  assert.match(text, /Colours: #112233/);
  assert.doesNotMatch(text, /Tagline/);
  assert.match(text, /## Knowledge\nLaunch 12 March/);
  assert.match(text, /## Names and terms to spell right\nGrokbot/);
});
