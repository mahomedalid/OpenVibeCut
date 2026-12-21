import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean } from '../src/server/captionConfig.ts';
import type { Engines } from '../src/server/captions.ts';
import { needs } from '../src/server/setup.ts';

const have = (parakeet: boolean, runtime: boolean, model: boolean): Engines => ({
  parakeet: { installed: parakeet, size: 1 },
  whisper: ['small', 'small.en', 'large-v3-turbo'].map((m) => ({ model: m as never, installed: model, size: 1 })),
  runtime: { installed: runtime, canInstall: false, command: 'brew install whisper-cpp' },
});
const missing = (s: object, e: Engines) => needs(clean(s), e, { ffmpeg: true, chrome: true }).filter((n) => !n.ok).map((n) => n.id);

test('a bare computer needs a speech model before editing', () => {
  assert.deepEqual(missing({}, have(false, false, false)), ['parakeet']);
});

test('either recogniser that is there is enough', () => {
  assert.deepEqual(missing({}, have(true, false, false)), []);
  assert.deepEqual(missing({}, have(false, true, true)), []);
});

test('a language Parakeet does not hear needs Whisper and its model', () => {
  const list = needs(clean({ language: 'ta', engine: 'auto' }), have(true, false, false), { ffmpeg: true, chrome: true }).filter((n) => !n.ok);
  assert.equal(list.length, 2);
  assert.equal(list[0].manual, 'brew install whisper-cpp');
});

test('a missing browser is shown but does not block', () => {
  assert.equal(needs(clean({}), have(true, true, true), { ffmpeg: true, chrome: false }).filter((n) => !n.ok && n.required).length, 0);
});

test('where Parakeet cannot run, Whisper is asked for instead, even if Parakeet was chosen', () => {
  const e: Engines = { parakeet: { installed: false, size: 640, unsupported: 'Parakeet is not built for Windows on ARM yet.' }, whisper: [{ model: 'base.en', installed: false, size: 148 }], runtime: { installed: false, canInstall: true, command: '' } };
  const ids = missing({ language: 'en', engine: 'parakeet', whisperModel: 'base.en' }, e);
  assert.ok(!ids.includes('parakeet'));
  assert.ok(ids.includes('whisper-runtime'));
});
