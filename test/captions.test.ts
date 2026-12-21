import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assemble, phrases, segments } from '../src/server/autocut.ts';
import { advise, alignToScript, applyWords, audioFilter, clean, DEFAULTS, plan, type Engines } from '../src/server/captions.ts';

const say = (text: string, start: number, end: number) => ({ text, start, end });
const line = (...words: string[]) => words.map((w, i) => say(w, i * 0.4, i * 0.4 + 0.35));
const have = (parakeet: boolean, models: string[] = ['small.en']): Engines => ({ parakeet: { installed: parakeet, size: 640 }, whisper: ['tiny.en', 'base.en', 'small.en', 'medium.en', 'small', 'medium', 'large-v3'].map((model) => ({ model: model as 'small', installed: models.includes(model), size: 1 })), installing: null });

test('nothing is switched on by default, and bad input falls back to the defaults', () => {
  assert.deepEqual(clean(undefined), DEFAULTS);
  assert.equal(audioFilter(DEFAULTS.audio), '');
  const odd = clean({ engine: 'cloud', language: 'xx', audio: { denoise: 'yes', denoiseDb: 999 }, style: { words: 50, size: -3, letters: 'shout' }, cuts: { gap: 'x', punch: 'wild' }, words: 5 });
  assert.equal(odd.engine, 'auto');
  assert.equal(odd.language, 'auto');
  assert.equal(odd.audio.denoise, false);
  assert.equal(odd.audio.denoiseDb, 30);
  assert.deepEqual([odd.style.words, odd.style.size, odd.style.letters, odd.cuts.gap, odd.cuts.punch, odd.words], [6, 40, 'spoken', 0.3, 'off', '']);
});

test('only the chosen audio steps are in the filter, in a safe order', () => {
  assert.equal(audioFilter({ ...DEFAULTS.audio, rumble: true }), 'highpass=f=80');
  assert.equal(audioFilter({ rumble: true, voiceBand: true, denoise: true, denoiseDb: 15, level: true }), 'highpass=f=100,afftdn=nr=15:nf=-45:tn=1,lowpass=f=8000,loudnorm=I=-16:TP=-1.5:LRA=11');
});

test('a model that is missing is never downloaded unless allowed', () => {
  assert.deepEqual(plan(DEFAULTS, have(true)), { engine: 'parakeet' });
  assert.deepEqual(plan(DEFAULTS, have(false)), { engine: 'whisper', model: 'small.en' });
  assert.throws(() => plan({ ...DEFAULTS, engine: 'parakeet' }, have(false)), /Install it in caption settings/);
  assert.throws(() => plan({ ...DEFAULTS, engine: 'whisper', whisperModel: 'large-v3' }, have(true)), /Allow the download/);
  assert.deepEqual(plan({ ...DEFAULTS, engine: 'whisper', whisperModel: 'large-v3', allowDownload: true }, have(true)), { engine: 'whisper', model: 'large-v3' });
  // Japanese is not a Parakeet language, and an English-only Whisper model cannot do it.
  assert.throws(() => plan({ ...DEFAULTS, engine: 'parakeet', language: 'ja' }, have(true)), /does not cover/);
  assert.deepEqual(plan({ ...DEFAULTS, language: 'ja', allowDownload: true }, have(true)), { engine: 'whisper', model: 'large-v3-turbo' });
  // A mix is heard as its first language: Parakeet for Spanglish, Whisper for Tanglish, which also needs its program.
  assert.deepEqual(plan({ ...DEFAULTS, language: 'es-en' }, have(true)), { engine: 'parakeet' });
  assert.deepEqual(plan({ ...DEFAULTS, language: 'ta-en', allowDownload: true }, have(true)), { engine: 'whisper', model: 'large-v3-turbo' });
  assert.throws(() => plan({ ...DEFAULTS, language: 'ta-en' }, { ...have(true), runtime: { installed: false, canInstall: true, command: '' } }), /not installed/);
  assert.equal(clean({ language: 'ml-en' }).language, 'ml-en');
});

test('a script settles the spelling and keeps what was heard on time', () => {
  const heard = line('so', 'leo', 'sells', 'grok', 'bot', 'today');
  const { words, notes } = alignToScript(heard, 'So Leo sells Grokbot today.');
  assert.equal(words[1].text, 'Leo');
  assert.equal(words[0].text, 'So');
  assert.equal(words.at(-1)!.text, 'today.');
  assert.deepEqual(words.map((w) => w.start), heard.map((w) => w.start));
  assert.match(notes[0], /corrected/);
  // A script about something else is ignored rather than forced onto the take.
  const other = alignToScript(heard, 'completely different words here that match nothing at all in the take');
  assert.deepEqual(other.words, heard);
  assert.match(other.notes[0], /did not match/);
});

test('listed names are respelled and split words are joined', () => {
  const heard = [say('try', 0, 0.3), say('grok', 0.3, 0.6), say('bot,', 0.6, 0.9), say('with', 1, 1.2), say('Maia', 1.2, 1.5)];
  const { words, notes } = applyWords(heard, 'Grokbot\nMaya');
  assert.deepEqual(words.map((w) => [w.text, w.start, w.end]), [['try', 0, 0.3], ['Grokbot,', 0.3, 0.9], ['with', 1, 1.2], ['Maya', 1.2, 1.5]]);
  assert.match(notes[0], /grok bot, → Grokbot,/);
  // Short ordinary words are only ever matched exactly.
  assert.deepEqual(applyWords([say('can', 0, 1)], 'Kai').words.map((w) => w.text), ['can']);
});

test('caption style, timing and punch-ins follow the settings', () => {
  assert.deepEqual(phrases(line('one', 'two', 'three', 'four'), { words: 2 }).map((p) => p.text), ['one two', 'three four']);
  assert.deepEqual(phrases([say('Hi,', 0, 1), say('you.', 1, 2)], { punctuation: 'none', hold: 0.5 }).map((p) => [p.text, p.end]), [['Hi', 1], ['you', 2.5]]);
  const parts = [{ start: 0, end: 1, words: [say('Free', 0, 0.5), say('now', 0.5, 0.9)] }, { start: 2, end: 3, words: [say('Hello', 2, 2.5)] }];
  const plain = assemble(parts, 'assets/a.mp4', { width: 1080, height: 1920 }, '').files['compositions/cut.html'];
  const styled = assemble(parts, 'assets/a.mp4', { width: 1080, height: 1920 }, '', clean({ style: { letters: 'upper', size: 100, highlight: false, place: 'middle' }, timing: { lead: 0.1 }, cuts: { punch: 'every', punchScale: 1.3 } })).files['compositions/cut.html'];
  assert.match(plain, /font-size:84px/);
  assert.doesNotMatch(plain, /#ffe14d|text-stroke/);
  assert.doesNotMatch(plain, /scale:/, 'nothing zooms unless the person or their style asks');
  assert.match(styled, /FREE NOW/);
  assert.match(styled, /font-size:100px/);
  assert.match(styled, /top:864px/);
  assert.match(styled, /data-at="-?0\.\d\d"|data-at="0\.00"/);
  assert.match(styled, /scale:1\.3/);
});

test('keeping fillers, a wider gap and room around cuts change the edit', () => {
  const runs = [{ start: 0, end: 1 }, { start: 1.2, end: 2.4 }];
  const said = [say('Um,', 0, 0.4), say('stop', 0.4, 1), say('that', 1.2, 2.4)];
  assert.equal(segments(said, runs, 3)[0].words.length, 1);
  assert.equal(segments(said, runs, 3, { fillers: false })[0].words.length, 2);
  const roomy = segments(said, runs, 3, { before: 0, after: 0 });
  assert.ok(roomy[0].end <= 1.001);
});

test('words heard as one that were meant as two are fixed from the script', () => {
  const heard = [say('Solio', 0, 0.5), say('is', 0.5, 0.7), say('selling', 0.7, 1.2), say('today', 1.2, 1.6)];
  const { words } = alignToScript(heard, 'So Leo is selling today.');
  assert.deepEqual(words.map((w) => [w.text, +w.start.toFixed(2), +w.end.toFixed(2)]), [['So', 0, 0.2], ['Leo', 0.2, 0.5], ['is', 0.5, 0.7], ['selling', 0.7, 1.2], ['today.', 1.2, 1.6]]);
});

test('advice depends on how far the voice stands above the noise, and applies nothing', () => {
  assert.deepEqual(advise({ floor: -70, speech: -20, peak: -3, clipped: 0 }).suggest, {});
  assert.deepEqual(advise({ floor: -45, speech: -20, peak: -3, clipped: 0 }).suggest, { rumble: true });
  assert.deepEqual(advise({ floor: -35, speech: -24, peak: -13, clipped: 0 }).suggest, { rumble: true, denoise: true, denoiseDb: 20, voiceBand: true });
  assert.deepEqual(advise({ floor: -70, speech: -40, peak: -20, clipped: 0 }).suggest, { level: true });
  assert.match(advise({ floor: -70, speech: -20, peak: 0, clipped: 0.02 }).notes.join(' '), /clipped/);
});

test('install failures name the cause and the fix, Windows ones included', async () => {
  const { explainInstallError } = await import('../src/server/captions.ts');
  assert.match(explainInstallError("'npm.cmd' is not recognized as an internal or external command", 'win32'), /Install Node\.js/);
  assert.match(explainInstallError('The sherpa-onnx runtime was reinstalled but still does not load (The specified module could not be found.)', 'win32'), /Visual C\+\+ Redistributable/);
  assert.match(explainInstallError('Could not download encoder.int8.onnx from huggingface.co (fetch failed)', 'win32'), /HTTPS_PROXY/);
  assert.match(explainInstallError('unable to get local issuer certificate UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'win32'), /NODE_EXTRA_CA_CERTS/);
  assert.match(explainInstallError('EPERM: operation not permitted, rename', 'win32'), /antivirus or OneDrive/);
  assert.match(explainInstallError('encoder.int8.onnx did not match its pinned size and sha256', 'linux'), /arrived damaged/);
  // An unknown failure keeps its own words, without colour codes, and is never empty.
  assert.equal(explainInstallError('\x1b[31msomething odd\x1b[0m'), 'something odd');
  assert.match(explainInstallError(''), /without saying why/);
});

test('Parakeet is offered only where its engine is built', async () => {
  const { parakeetUnsupported } = await import('../src/server/captions.ts');
  assert.equal(parakeetUnsupported('win32', 'x64'), undefined);
  assert.equal(parakeetUnsupported('darwin', 'arm64'), undefined);
  assert.match(parakeetUnsupported('win32', 'arm64')!, /Windows on ARM/);
});

test("HyperFrames' JSON answer is read from the last line that parses", async () => {
  const { jsonAnswer } = await import('../src/server/captions.ts');
  assert.deepEqual(jsonAnswer('noise\n{"ok":false,"error":{"code":"runtime_error","message":"full reason\\nsecond line"}}\n'), { ok: false, error: { code: 'runtime_error', message: 'full reason\nsecond line' } });
  assert.equal(jsonAnswer('no json here'), undefined);
});

test("Node's own folder leads the PATH given to the installer, with one spelling of PATH", async () => {
  const { envWithNode } = await import('../src/server/captions.ts');
  const { delimiter } = await import('node:path');
  const env = envWithNode({ Path: 'C:\\Windows', OTHER: '1' }, 'C:\\Program Files\\nodejs\\node.exe');
  assert.deepEqual(Object.keys(env).filter((k) => k.toLowerCase() === 'path'), ['Path']);
  assert.ok(env.Path!.endsWith(`${delimiter}C:\\Windows`));
  assert.equal(env.OTHER, '1');
});
