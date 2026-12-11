import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse, readRoot } from '../src/server/composition.ts';
import { nameFrom, startHub } from '../src/server/hub.ts';
import { fromReference } from '../src/server/templates.ts';
import { buildMotion, MOTION, type MotionId } from '../src/server/motion.ts';
import { presetFor } from '../src/server/studio.ts';

test('every motion template builds in its brand, with words marked and slots to fill', () => {
  for (const id of Object.keys(MOTION) as MotionId[]) {
    const made = parse(buildMotion(id, { name: 'Acme <b>', accent: '#123456', accent2: 'nope' })['compositions/cut.html']);
    assert.equal(made.clips.length, MOTION[id].scenes.length);
    assert.deepEqual([made.brand!.name, made.brand!.accent, made.brand!.accent2], ['Acme &lt;b>'.replace('&lt;', '<'), '#123456', MOTION[id].brand.accent2]);
    assert.ok(made.elements.some((e) => e.slot?.startsWith('Your logo')) && made.elements.some((e) => e.slot && !e.slot.startsWith('Your logo')), id);
  }
});

test('a measured reference becomes one slot per shot and a report', () => {
  const measured = { duration: 3, width: 1080, height: 1920, fps: 30, bpm: 120, beats: [], shots: [{ start: 0, end: 1.2, palette: ['#112233', 'bad'], motion: [0.2] }, { start: 1.2, end: 3, palette: [], motion: [9] }] };
  const { shots, report } = fromReference(measured, 'my app');
  assert.deepEqual(shots.map((x) => x.length), [1.2, 1.8]);
  assert.match(report, /Make it about:\*\* my app/);
  assert.match(report, /analysis\/shot-002\.jpg/);
  assert.throws(() => fromReference({ ...measured, shots: [] }, ''), /measured/);
});

test('the homepage creates, opens and deletes projects, and refuses bad names', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-hub-'));
  const hub = await startHub(home, 0);
  const send = (body: unknown) => fetch(`${hub.url}/api/projects`, { method: 'POST', body: JSON.stringify(body) });
  try {
    assert.equal((await send({ action: 'create', name: 'reel', ratio: '9:16', template: 'keynote' })).status, 200);
    assert.equal((await send({ action: 'create', name: 'reel', ratio: '9:16', template: 'keynote' })).status, 400);
    assert.equal((await send({ action: 'create', name: '../out', ratio: '1:1', template: 'blank' })).status, 400);
    assert.equal((await send({ action: 'delete', name: '..' })).status, 400);
    const { projects } = await (await fetch(`${hub.url}/api/projects`)).json();
    assert.deepEqual(projects.map((p: { name: string; height: number }) => [p.name, p.height]), [['reel', 1920]]);
    const model = await (await fetch(`${hub.url}/p/reel/api/model`)).json();
    assert.deepEqual([model.name, model.home, model.width], ['reel', true, 1080]);
    assert.equal((await fetch(`${hub.url}/api/projects`, { headers: { origin: 'https://example.com' } })).status, 403);
    assert.equal((await send({ action: 'delete', name: 'reel' })).status, 200);
    assert.equal(existsSync(join(home, 'reel')), false);
    assert.equal((await readdir(join(home, '.trash'))).length, 1);
    assert.equal((await fetch(`${hub.url}/p/reel/api/model`)).status, 404);
  } finally { hub.close(); await rm(home, { recursive: true, force: true }); }
});

test('a brief becomes a project with work queued; copies, renames and restores keep it safe', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-hub2-'));
  const hub = await startHub(home, 0);
  const send = async (body: unknown) => (await fetch(`${hub.url}/api/projects`, { method: 'POST', body: JSON.stringify(body) })).json();
  const overview = async () => (await fetch(`${hub.url}/api/projects`)).json();
  try {
    assert.equal(nameFrom('Make a 15 second launch video for https://x.io Druppy app'), 'launch-druppy-app');
    assert.deepEqual(await send({ action: 'create', brief: 'Launch Druppy', ratio: '1:1', template: 'keynote', roles: ['director', 'builder'] }), { url: '/p/launch-druppy/#crew' });
    assert.deepEqual(await send({ action: 'create', brief: 'Launch Druppy', ratio: '1:1', template: 'blank', roles: [] }), { url: '/p/launch-druppy-2/#agent' });
    let now = await overview();
    const card = (n: string) => now.projects.find((p: { name: string }) => p.name === n);
    assert.equal(card('launch-druppy').tasks.total, 1);
    assert.equal(card('launch-druppy-2').waiting, 1);
    assert.equal(card('launch-druppy').scenes.length, 7);
    assert.deepEqual(await send({ action: 'duplicate', name: 'launch-druppy' }), { name: 'launch-druppy-copy' });
    now = await overview();
    assert.equal(card('launch-druppy-copy').tasks.total, 0, 'agents and history are not copied');
    // Renaming never moves the folder: a connected agent holds paths into it.
    assert.deepEqual(await send({ action: 'rename', name: 'launch-druppy-copy', to: 'Second take' }), { name: 'launch-druppy-copy', title: 'Second take' });
    now = await overview();
    assert.equal(card('launch-druppy-copy').title, 'Second take');
    assert.ok((await send({ action: 'rename', name: 'launch-druppy-copy', to: 'launch-druppy' })).error);
    assert.ok((await send({ action: 'rename', name: 'launch-druppy-copy', to: '../x' })).error);
    await send({ action: 'delete', name: 'launch-druppy-copy' });
    now = await overview();
    assert.equal(now.trash.length, 1);
    assert.deepEqual(await send({ action: 'restore', entry: now.trash[0].entry }), { name: 'launch-druppy-copy' });
    assert.ok((await send({ action: 'restore', entry: '../launch-druppy' })).error);
    assert.equal((await fetch(`${hub.url}/template/punch/9x16/-/compositions/cut.html`)).status, 200);
    assert.equal((await fetch(`${hub.url}/template/punch/9x16/-/../../package.json`)).status, 404);
  } finally { hub.close(); await rm(home, { recursive: true, force: true }); }
});

test('exports and trash: delete, look, restore and destroy, only what the trash lists', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-trash-'));
  const hub = await startHub(home, 0);
  const send = async (body: unknown) => { const r = await fetch(`${hub.url}/api/projects`, { method: 'POST', body: JSON.stringify(body) }); return { status: r.status, ...await r.json() }; };
  const now = async () => (await fetch(`${hub.url}/api/projects`)).json();
  try {
    await send({ action: 'create', name: 'clip', ratio: '16:9', template: 'blank' });
    await mkdir(join(home, 'clip', 'renders'), { recursive: true });
    await writeFile(join(home, 'clip', 'renders', 'export-1.mp4'), 'video');
    assert.equal((await send({ action: 'delete-export', name: 'clip', file: '../index.html' })).status, 400);
    assert.equal((await send({ action: 'delete-export', name: 'clip', file: 'export-1.mp4' })).status, 200);
    let { exports, trash } = await now();
    assert.deepEqual([exports.length, trash[0].kind, trash[0].name, trash[0].project, trash[0].size], [0, 'export', 'export-1.mp4', 'clip', 5]);
    const seen = await fetch(`${hub.url}/trash/${encodeURIComponent(trash[0].entry)}`);
    assert.deepEqual([seen.headers.get('content-type'), await seen.text()], ['video/mp4', 'video']);
    assert.equal((await send({ action: 'restore', entry: trash[0].entry })).name, 'export-1.mp4');
    assert.equal((await now()).exports.length, 1);
    await send({ action: 'delete', name: 'clip' });
    ({ trash } = await now());
    assert.deepEqual([trash[0].kind, trash[0].video.width, trash[0].size > 100], ['project', 1920, true]);
    const shown = `${hub.url}/trash/${trash[0].entry}`;
    assert.match(await (await fetch(`${shown}/index.html`)).text(), /hf-runtime/);
    assert.equal((await fetch(`${shown}/..%2F..%2Findex.html`)).status, 404);
    assert.equal((await send({ action: 'purge', entry: '..' })).status, 400);
    assert.equal((await send({ action: 'empty-trash', entries: [trash[0].entry] })).status, 200);
    assert.deepEqual(await readdir(join(home, '.trash')), []);
  } finally { hub.close(); await rm(home, { recursive: true, force: true }); }
});
