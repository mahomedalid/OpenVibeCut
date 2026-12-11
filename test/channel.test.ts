import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ask, detectAgent, notes, presence, say, takeRequests } from '../src/server/channel.ts';

test('detects the agent from its environment', () => {
  assert.equal(detectAgent({ CLAUDECODE: '1' }).agent, 'Claude Code');
  assert.equal(detectAgent({ CODEX_SANDBOX: 'x' }).agent, 'Codex');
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
