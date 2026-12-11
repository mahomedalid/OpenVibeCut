import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { ask, journal, takeRequests } from '../src/server/channel.ts';
import { addTask, catchUp, crew, decide, enlist, finish, message, closeListenerTask, listen, next, request, revise, sendBack, startProduction } from '../src/server/crew.ts';

async function project() {
  const root = await mkdtemp(join(tmpdir(), 'rv-crew-'));
  await mkdir(join(root, 'compositions'));
  for (const f of ['a', 'b']) await writeFile(join(root, 'compositions', `${f}.html`), '<template></template>');
  return root;
}

test('a production runs from script to review, with gates and rework', async () => {
  const root = await project();
  try {
    await startProduction(root, 'launch video');
    const join_ = (role: string) => enlist(root, role, { agent: 'X' }).id;
    const writer = join_('writer'), director = join_('director'), b1 = join_('builder'), b2 = join_('builder'), editor = join_('editor'), critic = join_('critic');
    assert.equal((await next(root, director)).task, null, 'direction waits for the script');
    const script = (await next(root, writer)).task!;
    assert.equal(finish(root, writer, script.id, 'drafted'), 'review');
    assert.equal((await next(root, director)).task, null, 'script needs approval');
    decide(root, { action: 'approve', task: script.id });
    const direction = (await next(root, director)).task!;
    assert.throws(() => addTask(root, b1, 't', 'b', ['compositions/a.html']), /only the director/);
    assert.throws(() => addTask(root, director, 't', 'b', ['../x']), /not a scene/);
    for (const f of ['a', 'b', 'a']) addTask(root, director, `scene ${f}`, 'build', [`compositions/${f}.html`]);
    finish(root, director, direction.id, 'planned');
    assert.equal((await next(root, b1)).task, null);
    decide(root, { action: 'approve', task: direction.id });
    const first = (await next(root, b1)).task!, second = (await next(root, b2)).task!;
    assert.deepEqual([first.files[0], second.files[0]], ['compositions/a.html', 'compositions/b.html'], 'parallel on different files');
    assert.throws(() => finish(root, b2, first.id, 'x'), /not yours/);
    assert.equal((await next(root, editor)).task, null, 'editor waits for builders');
    finish(root, b2, second.id, 'b built');
    assert.equal((await next(root, b2)).task, null, 'same file is locked while another builder holds it');
    finish(root, b1, first.id, 'a built');
    const third = (await next(root, b2)).task!;
    finish(root, b2, third.id, 'a polished');
    const edit = (await next(root, editor)).task!;
    finish(root, editor, edit.id, 'cut');
    const review = (await next(root, critic)).task!;
    sendBack(root, critic, first.id, 'text clipped');
    assert.equal((await next(root, critic)).task, null, 'review waits for the rework');
    const again = (await next(root, b1)).task!;
    assert.equal(again.notes, 'text clipped');
    message(root, b1, 'critic', 'fixed it');
    finish(root, b1, again.id, 'fixed');
    const recheck = await next(root, critic);
    assert.equal(recheck.task!.id, review.id);
    assert.equal(recheck.messages[0].text, 'fixed it');
    finish(root, critic, review.id, 'pass');
    assert.equal((await next(root, writer)).finished, true);
    assert.equal((await crew(root)).tasks.every((t) => t.status === 'done'), true);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('a smaller crew, one agent for everything, stays connected until dismissed', async () => {
  const root = await project();
  try {
    await startProduction(root, 'quick', ['builder', 'critic']);
    assert.deepEqual((await crew(root)).tasks.map((t) => t.role), ['builder', 'builder', 'critic']);
    const solo = enlist(root, 'all', {}).id;
    for (let i = 0; i < 3; i++) finish(root, solo, (await next(root, solo)).task!.id, 'ok');
    const idle = await next(root, solo);
    assert.deepEqual([idle.finished, idle.dismissed, idle.task], [true, false, null]);
    await startProduction(root, 'again', ['director']);
    const direction = (await next(root, solo)).task!;
    assert.equal(direction.role, 'director', 'the same agent picks up the next production');
    assert.deepEqual((await crew(root)).tasks.map((t) => t.role), ['director']);
    decide(root, { action: 'cancel' });
    assert.equal((await crew(root)).members.length, 1);
    decide(root, { action: 'dismiss' });
    assert.equal((await next(root, solo)).dismissed, true);
    assert.equal((await crew(root)).members.length, 0);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('changes after delivery become one task, and crew documents are listed', async () => {
  const root = await project();
  try {
    await startProduction(root, 'x', ['writer']);
    await writeFile(join(root, 'production/script.md'), '# Script');
    await assert.rejects(() => revise(root, 'bigger'), /already running/);
    decide(root, { action: 'cancel' });
    await revise(root, 'bigger headline');
    const state = await crew(root);
    assert.deepEqual(state.tasks.map((t) => [t.role, t.title, t.brief]), [['editor', 'Apply your changes', 'bigger headline']]);
    assert.deepEqual(state.documents.map((d) => d.name), ['script']);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('members catch up on edits and progress, and hear from the person', async () => {
  const root = await project();
  try {
    await startProduction(root, 'teaser', ['builder']);
    const a = enlist(root, 'builder', {}).id, b = enlist(root, 'builder', {}).id;
    const first = await next(root, a);
    assert.ok(first.updates.some((u) => /started a production: teaser/.test(u)), 'a newcomer gets the story');
    const task = (await next(root, b)).task!;
    await new Promise((ok) => setTimeout(ok, 5));
    await journal(root, { who: 'person', file: 'compositions/a.html', ids: ['a-title'], what: 'text (a-title)' });
    finish(root, b, task.id, 'done b');
    decide(root, { action: 'message', to: 'builder', text: 'use the lime colour' });
    assert.throws(() => decide(root, { action: 'message', to: 'nobody', text: 'x' }), /no such/);
    const news = await next(root, a);
    assert.ok(news.updates.some((u) => /The person edited a: text/.test(u)));
    assert.ok(news.updates.some((u) => /Builder 2 finished “Build b”: done b/.test(u)));
    assert.deepEqual(news.messages, [{ from: 'person', text: 'use the lime colour' }]);
    assert.deepEqual(await catchUp(root, a), [], 'nothing is repeated');
    assert.ok((await crew(root)).activity.some((x) => x.kind === 'message' && x.who === 'person'));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('with five agents connected a request has exactly one doer', async () => {
  const root = await project();
  try {
    assert.equal(await request(root, { message: 'bigger' }), false, 'no crew: the inbox keeps it');
    const [director, b1, b2, editor, critic] = ['director', 'builder', 'builder', 'editor', 'critic'].map((r) => enlist(root, r, {}).id);
    const everyone = [director, b1, b2, editor, critic];
    for (const id of everyone) await next(root, id);

    assert.equal(await request(root, { message: 'make it bigger' }), 'Editor');
    const got = [];
    for (const id of everyone) got.push(await next(root, id));
    assert.deepEqual(got.map((g) => !!g.task), [false, false, false, true, false]);
    finish(root, editor, got[3].task!.id, 'ok');

    assert.equal(await request(root, { message: '@builder-2 recolour it, tell @critic. Follow @druppyapp' }), 'Builder 2');
    assert.equal((await next(root, b1)).task, null);
    assert.match((await next(root, critic)).messages[0].text, /Builder 2 is handling/);
    const mine = await next(root, b2);
    assert.match(mine.guide!, /exactly this/);
    finish(root, b2, mine.task!.id, 'ok');

    assert.equal(await request(root, { message: '@all brand colour is lime' }), 'every agent');
    for (const id of everyone) { const t = await next(root, id); assert.ok(!t.task && t.messages.length === 1, id); }

    decide(root, { action: 'message', text: '@builder-1 @critic look at scene 2' });
    assert.equal((await next(root, b1)).messages.length, 1);
    assert.equal((await next(root, critic)).messages.length, 1);
    assert.equal((await next(root, b2)).messages.length, 0);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('the agent on the inbox is the default editor: listed, tagged, given work and messages', async () => {
  const root = await project();
  try {
    const who = { agent: 'Claude Code', model: 'Sonnet' };
    assert.deepEqual(await listen(root, 0, who), []);
    let state = await crew(root);
    assert.deepEqual(state.members.map((m) => [m.id, m.inbox, m.online]), [['editor-1', true, true]]);

    assert.equal(await request(root, { message: '@editor-1 bigger' }), 'Editor');
    const [work] = await listen(root, 0, who);
    assert.match(work.message, /Task \d+ "Your request: @editor-1 bigger"/);
    assert.match(work.message, /crew \. done --id editor-1 --task \d+ "what changed"/);
    closeListenerTask(root, 'Claude Code', 'done: made it bigger');
    state = await crew(root);
    assert.deepEqual(state.tasks.map((t) => [t.status, t.summary]), [['done', 'made it bigger']]);

    decide(root, { action: 'message', text: 'brand colour is lime' });
    assert.match((await listen(root, 0, who))[0].message, /Team chat, from You: brand colour is lime/);
    decide(root, { action: 'dismiss' });
    assert.equal((await crew(root)).members.length, 1, 'the default agent is never dismissed');

    await startProduction(root, 'teaser', ['editor']);
    assert.match((await listen(root, 0, who))[0].message, /Make the video/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('the default editor takes the plain seat and is not handed old agent talk', async () => {
  const root = await project();
  try {
    await startProduction(root, 'x', ['editor']);
    const old = enlist(root, 'builder', {}).id;
    message(root, old, 'all', 'stale chatter');
    enlist(root, 'editor', {});
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(root, '.studio/crew.db')); db.exec('UPDATE members SET seen = 0'); db.close();
    const got = await listen(root, 0, { agent: 'Claude Code' });
    assert.ok(got.every((g) => !/stale chatter/.test(g.message)));
    assert.deepEqual((await crew(root)).members.filter((m) => m.online).map((m) => m.id), ['editor-1']);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('separate processes never claim the same task or request', async () => {
  const root = await project();
  try {
    await startProduction(root, 'race');
    const ids = Array.from({ length: 6 }, () => enlist(root, 'writer', {}).id);
    const cli = join(import.meta.dirname, '../src/cli.ts');
    const results = await Promise.all(ids.map((id) => promisify(execFile)(process.execPath, [cli, 'crew', root, 'next', '--id', id])));
    assert.equal(results.filter((r) => JSON.parse(r.stdout).task).length, 1);
    for (let i = 0; i < 10; i++) {
      await ask(root, { message: `job ${i}`, at: 0 });
      const both = await Promise.all([takeRequests(root), takeRequests(root)]);
      assert.equal(both.flat().length, 1);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});
