import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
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

test('a long video is one folder on the homepage that holds its clips, takes the answers, and deletes with them', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-clip-'));
  const hub = await startHub(home, 0);
  const send = (body: unknown) => fetch(`${hub.url}/api/projects`, { method: 'POST', body: JSON.stringify(body) });
  const overview = async () => (await fetch(`${hub.url}/api/projects`)).json();
  try {
    assert.equal((await send({ action: 'clip', url: 'javascript:alert(1)', name: 'clips-1' })).status, 400);
    assert.equal((await send({ action: 'clip', url: 'https://youtu.be/abc', name: '../x' })).status, 400);
    const made = await (await send({ action: 'clip', url: 'https://youtu.be/abc', name: 'clips-1' })).json();
    assert.equal(made.name, 'clips-1');
    // A link opens a setup page first: nothing is queued for the agent until the person starts it.
    assert.equal((await overview()).clippings[0].stage, 'setup');
    assert.equal(existsSync(join(home, 'clips-1/CLIP.md')), false);
    assert.equal((await send({ action: 'clipping-start', name: 'nope' })).status, 400);
    assert.equal((await send({ action: 'clipping-start', name: 'clips-1', clips: 5, least: 30, most: 60, settings: { captions: null, hook: 'no-such', zoom: false } })).status, 200);
    assert.equal((await send({ action: 'clipping-start', name: 'clips-1' })).status, 400, 'it starts once');
    const saved = JSON.parse(await readFile(join(home, 'clips-1/clipping.json'), 'utf8'));
    assert.deepEqual([saved.settings.captions, saved.settings.zoom, saved.settings.hook], [null, false, 'inter-stack'], 'what was chosen is kept, what was not valid is not');
    // The folder is not a video: nothing is opened in an editor for it.
    let { projects, clippings } = await overview();
    assert.equal(projects.length, 0);
    assert.deepEqual([clippings[0].name, clippings[0].wish.clips, clippings[0].clips], ['clips-1', 5, []]);
    assert.match(await readFile(join(home, 'clips-1/CLIP.md'), 'utf8'), /never be told to open one/);
    // Its clips are ordinary videos that say which folder they came from.
    for (const id of ['01', '02']) {
      assert.equal((await send({ action: 'create', name: `clips-1-${id}`, ratio: '9:16', template: 'blank' })).status, 200);
      await mkdir(join(home, `clips-1-${id}/production`), { recursive: true });
      await writeFile(join(home, `clips-1-${id}/production/clip.json`), JSON.stringify({ group: 'clips-1', id }));
    }
    ({ projects, clippings } = await overview());
    assert.deepEqual(clippings[0].clips, ['clips-1-01', 'clips-1-02']);
    assert.deepEqual(projects.map((p: { group: string }) => p.group), ['clips-1', 'clips-1']);
    // With no agent running yet, the page says so instead of pretending to work.
    assert.equal((await overview()).clippings[0].stage, 'connect');
    // The agent's question is read from what it said, and answered from the page.
    const { say } = await import('../src/server/channel.ts');
    await say(join(home, 'clips-1'), 'ask: Go with 4? | Use 4 (recommended) | Keep 5');
    assert.deepEqual((await overview()).clippings[0].asking, { question: 'Go with 4?', choices: ['Use 4 (recommended)', 'Keep 5'], sent: false });
    assert.equal((await send({ action: 'clipping-answer', name: 'clips-1', text: '' })).status, 400);
    assert.equal((await send({ action: 'clipping-answer', name: '../x', text: 'yes' })).status, 400);
    assert.equal((await send({ action: 'clipping-answer', name: 'clips-1', text: 'Use 4' })).status, 200);
    assert.match(await readFile(join(home, '.studio/inbox.jsonl'), 'utf8'), /The person answered your question: Use 4/);
    assert.equal((await overview()).clippings[0].asking.sent, true);
    // Once answered, the stage follows what the agent writes: the video's details, then its picks (shown for approval), then the cuts.
    await writeFile(join(home, 'clips-1/source.json'), JSON.stringify({ url: 'https://youtu.be/abc', title: 'A talk', duration: 3000 }));
    assert.equal((await overview()).clippings[0].stage, 'choosing');
    await writeFile(join(home, 'clips-1/picks.txt'), '01 2:10-2:58 | Hire late | why\n02 9:40-10:35 | One metric | why\n03 21:05-21:50 | Almost shut | why\n');
    const staged = (await overview()).clippings[0];
    assert.deepEqual([staged.picks.length, staged.picks[0].hook, staged.duration, staged.stage], [3, 'Hire late', 3000, 'cutting']);
    // Deleting the folder sends the clips to the trash, where they can be restored.
    assert.equal((await send({ action: 'clipping-delete', name: 'clips-1' })).status, 200);
    assert.equal(existsSync(join(home, 'clips-1')), false);
    assert.equal(existsSync(join(home, 'clips-1-01')), false);
    assert.equal((await readdir(join(home, '.trash'))).length, 2);
  } finally { hub.close(); await rm(home, { recursive: true, force: true }); }
});

test('a long video takes the name the person gives it, and can be renamed', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-clipname-'));
  const hub = await startHub(home, 0);
  const send = (body: unknown) => fetch(`${hub.url}/api/projects`, { method: 'POST', body: JSON.stringify(body) });
  const titles = async () => ((await (await fetch(`${hub.url}/api/projects`)).json()).clippings as { name: string; title: string }[]).map((c) => [c.name, c.title]);
  try {
    assert.equal((await (await send({ action: 'clip', url: 'https://youtu.be/abc', name: 'founder-talk', title: 'Founder talk' })).json()).name, 'founder-talk');
    await send({ action: 'clip', url: 'https://youtu.be/def', name: 'second' });
    const byName = Object.fromEntries(await titles());
    assert.equal(byName['founder-talk'], 'Founder talk');
    assert.equal(byName['second'], 'second');
    assert.equal((await send({ action: 'clipping-rename', name: 'founder-talk', title: 'Ep. 12 with Sam' })).status, 200);
    assert.equal(Object.fromEntries(await titles())['founder-talk'], 'Ep. 12 with Sam');
    assert.equal((await send({ action: 'clipping-rename', name: '../x', title: 'no' })).status, 400);
  } finally { hub.close(); await rm(home, { recursive: true, force: true }); }
});
