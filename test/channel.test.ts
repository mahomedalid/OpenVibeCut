import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { ask, detectAgent, notes, presence, say, stopRequests, takeRequests } from '../src/server/channel.ts';

test('detects the agent from its environment', () => {
  assert.equal(detectAgent({ CLAUDECODE: '1' }).agent, 'Claude Code');
  assert.equal(detectAgent({ CODEX_SANDBOX: 'x' }).agent, 'Codex');
  assert.equal(detectAgent({ GITHUB_COPILOT: '1' }).agent, 'GitHub Copilot');
  assert.equal(detectAgent({ VSCODE_COPILOT_CHAT: '1' }).agent, 'GitHub Copilot');
  assert.equal(detectAgent({ OPENVIBECUT_AGENT: 'My Agent' }).agent, 'My Agent');
  assert.equal(detectAgent({}).agent, undefined);
});

test('presence goes from working to done and keeps who it was', async () => {
  const root = await mkdtemp(join(tmpdir(), 'rv-'));
  try {
    assert.equal((await presence(root)).state, 'offline');
    await ask(root, { message: 'make it bigger', at: 1 });
    await takeRequests(root, 0, { agent: 'Codex', model: 'm1' });
    let p = await presence(root);
    assert.deepEqual([p.state, p.agent, p.model, p.task], ['working', 'Codex', 'm1', 'make it bigger']);
    await say(root, 'resizing');
    p = await presence(root);
    assert.deepEqual([p.state, p.step, p.task], ['working', 'resizing', 'make it bigger']);
    assert.equal((await presence(root, Date.now() + 700_000)).state, 'quiet');
    await say(root, 'Done: bigger');
    assert.equal((await presence(root)).state, 'offline');
    assert.equal((await notes(root)).at(-1)!.agent, 'Codex');
    await say(root, 'hello', undefined, { agent: 'OpenCode' });
    assert.equal((await presence(root)).model, undefined);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('stop drops what was queued and refuses reports until the person asks again', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-'));
  const root = join(home, 'clip');
  try {
    await mkdir(root);
    await ask(root, { message: 'cut it', at: 0 });
    await ask(home, { message: 'cut it', at: 0, element: 'clip', file: 'project' });
    await stopRequests(root);
    assert.deepEqual(await takeRequests(home), []);
    assert.deepEqual(await takeRequests(root), []);
    assert.equal(await say(root, 'cutting'), false);
    assert.deepEqual(await notes(root), []);
    await sleep(5);
    await ask(root, { message: 'caption it', at: 0 });
    await ask(home, { message: 'caption it', at: 0, element: 'clip', file: 'project' });
    assert.equal((await takeRequests(home)).length, 1);
    assert.equal(await say(root, 'captioning'), true);
  } finally { await rm(home, { recursive: true, force: true }); }
});
