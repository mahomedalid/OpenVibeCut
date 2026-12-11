import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { DEFAULTS, TEMPLATES, lookOf, withLook } from '../src/server/captionConfig.ts';
import * as looks from '../src/server/captionTemplates.ts';
import * as brand from '../src/server/brandAssets.ts';
import { clean, describe } from '../src/server/context.ts';

test('built-in templates are distinct, and applying one changes only the look', () => {
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length);
  const bold = TEMPLATES.find((t) => t.id === 'bold')!;
  const next = withLook({ ...DEFAULTS, words: 'Grokbot', language: 'fr' }, bold.id, bold.look);
  assert.equal(next.style.words, 2);
  assert.equal(next.template, 'bold');
  assert.equal(next.words, 'Grokbot');
  assert.equal(next.language, 'fr');
});

test('own templates: create, edit, refuse built-ins, bring bad values into range, delete', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-tpl-'));
  const look = lookOf(DEFAULTS);
  const made = await looks.save(home, { name: 'My brand look', look: { ...look, style: { ...look.style, words: 99, size: 5 } } });
  assert.equal(made.look.style.words, 6, 'clamped');
  assert.equal(made.look.style.size, 40, 'clamped');
  assert.equal((await looks.find(home, made.id))?.name, 'My brand look');
  const renamed = await looks.save(home, { id: made.id, name: 'Renamed', look: made.look });
  assert.equal(renamed.id, made.id);
  assert.equal((await looks.mine(home)).length, 1);
  await assert.rejects(looks.save(home, { id: 'bold', name: 'x', look }), /built-in/);
  await assert.rejects(looks.save(home, { name: '   ', look }), /name/);
  await looks.remove(home, made.id);
  assert.equal((await looks.mine(home)).length, 0);
  assert.equal((await looks.find(home, 'quiet'))?.id, 'quiet');
});

test('brand files: safe names, refused when wrong or empty, copied into a project, described to the agent', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-brand-'));
  const project = await mkdtemp(join(tmpdir(), 'rv-proj-'));
  const a = await brand.add(home, 'My Logo!.png', Readable.from([Buffer.from('png-bytes')]));
  assert.equal(a.role, 'logo');
  assert.match(a.file, /^My-Logo.*\.png$/);
  const b = await brand.add(home, 'My Logo!.png', Readable.from([Buffer.from('other')]));
  assert.notEqual(b.file, a.file, 'a second file with the same name is kept, not overwritten');
  assert.equal((await brand.add(home, 'Display.woff2', Readable.from([Buffer.from('f')]))).role, 'font');
  await assert.rejects(brand.add(home, 'run.sh', Readable.from([Buffer.from('x')])), /png, jpg/);
  await assert.rejects(brand.add(home, 'evil.png', Readable.from([Buffer.alloc(0)])), /empty/);
  assert.equal(existsSync(join(brand.dir(home), 'evil.png')), false);
  const context = clean({ mode: 'brand', brand: { name: 'Grokbot', assets: [a, b, { file: '../x.png', role: 'logo' }, { file: 'bad.exe' }] } });
  assert.equal(context.brand.assets.length, 2, 'unsafe names are dropped');
  const where = await brand.copyInto(home, project, context.brand.assets);
  assert.equal(await readFile(join(project, where, a.file), 'utf8'), 'png-bytes');
  const text = describe(context, '', where);
  assert.match(text, /for a brand/);
  assert.ok(text.includes(`logo: assets/brand/${a.file}`));
  await brand.remove(home, a.file);
  assert.equal((await brand.present(home)).has(a.file), false);
});

test('a look from a partial measurement keeps defaults for what was not measured', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-tpl-'));
  const made = await looks.save(home, { name: 'From a reference', note: 'Big, middle of the frame', look: { style: { size: 140, place: 'middle', letters: 'upper' } } });
  assert.equal(made.look.style.size, 140);
  assert.equal(made.look.style.place, 'middle');
  assert.equal(made.look.style.letters, 'upper');
  assert.equal(made.look.style.words, DEFAULTS.style.words, 'not measured, so the default');
  assert.deepEqual(made.look.timing, DEFAULTS.timing);
});

test('a remake is motion graphics: no reference footage in the composition, and the map becomes layers', async () => {
  const { fromReference, build } = await import('../src/server/templates.ts');
  const map = { background: '#101927', stills: [{ id: 's1', box: { x: 0.1, y: 0.4, w: 0.8, h: 0.05 }, colour: '#ffffff', kind: 'text', ink: '#ffffff' }, { id: 's2', box: { x: 0.2, y: 0.7, w: 0.6, h: 0.1 }, colour: '#f97316', kind: 'block' }], tracks: [{ id: 'm1', start: 0.4, end: 1.4, kind: 'moves', energy: 5, colour: '#38bdf8', path: [{ t: 0.4, x: 0.1, y: 0.1, w: 0.2, h: 0.1 }, { t: 1.4, x: 0.7, y: 0.1, w: 0.2, h: 0.1 }] }] };
  const { shots } = fromReference({ duration: 6, width: 1080, height: 1920, fps: 30, bpm: null, beats: [], shots: [{ start: 0, end: 2.5, palette: ['#334455'], motion: [], map }, { start: 2.5, end: 6, palette: ['#774433'], motion: [] }] }, '', 'references/reference.mov');
  const html = build('9:16', shots)['compositions/cut.html'];
  assert.doesNotMatch(html, /<video|reference\.mov/);
  assert.match(html, /id="cut-shot-01-s2"[^>]*background:#f97316/);
  assert.match(html, /id="cut-shot-01-s1"[^>]*font-size:\d+px[^>]*>Text/);
  assert.match(html, /id="cut-shot-01-m1" data-anim="box" data-keys="0 108 192 216 192 0; 0.4 108 192 216 192 1; 1.4 756 192 216 192 1; 1.45 /);
});
