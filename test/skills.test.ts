import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SKILLS, slashAt, tags } from '../src/core/skills.ts';
import { skillNotes } from '../src/server/skillNotes.ts';

test('every listed skill has its files, and no two share a command', () => {
  for (const file of SKILLS.flatMap((s) => s.files)) assert.ok(existsSync(fileURLToPath(new URL(`../${file}`, import.meta.url))), file);
  const commands = SKILLS.flatMap((s) => (s.command ? [s.command] : []));
  assert.equal(new Set(commands).size, commands.length);
  assert.ok(!commands.includes('efx') && !commands.includes('bg'));
});

test('a "/" is found anywhere in the message, at the caret', () => {
  assert.deepEqual(slashAt('/tas', 4), { start: 0, end: 4, scope: null, query: 'tas' });
  assert.deepEqual(slashAt('add /efx zoom in', 16), { start: 4, end: 16, scope: 'efx', query: 'zoom in' });
  assert.equal(slashAt('make /taste now', 11)?.query, 'taste');
  assert.equal(slashAt('make /taste now', 15), null);
  assert.equal(slashAt('and/or', 6), null);
});

test('commands and effect tags become notes for the agent', () => {
  const message = 'use /taste, then /bg:nope and /efx:tr-whip at the cut, not /Users/me or /efx';
  assert.deepEqual(tags(message).skills.map((s) => s.command), ['taste']);
  assert.deepEqual(tags(message).effects, [{ id: 'tr-whip', colour: undefined }]);
  assert.match(skillNotes('/p', message), /skills[\\/]taste[\\/]SKILL\.md[\s\S]*--add tr-whip/);
  assert.equal(skillNotes('/p', 'make it faster'), '');
});
