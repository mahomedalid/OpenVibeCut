import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { connectCommand, idleTooLong, install } from '../src/server/agentCommands.ts';

test('the openvibecut command is added only to agents that are there, and never over someone else\'s', async () => {
  const user = await mkdtemp(join(tmpdir(), 'rv-agents-'));
  assert.equal(connectCommand(user), null);
  await mkdir(join(user, '.claude'), { recursive: true });
  assert.match(await install(user), /Claude Code: added[\s\S]*Codex: not found/);
  const file = join(user, '.claude/skills/openvibecut/SKILL.md');
  assert.match(await readFile(file, 'utf8'), /\$ARGUMENTS[\s\S]*connect/);
  assert.equal(existsSync(join(user, '.codex')), false);
  assert.equal(connectCommand(user), '/openvibecut connect');

  await writeFile(file, 'mine');
  assert.match(await install(user), /left alone/);
  assert.equal(await readFile(file, 'utf8'), 'mine');
});

test('an agent with nothing to do is told to stop after half an hour', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-idle-'));
  const minute = 60_000, wait = 9 * minute;
  const round = (n: number, jobs = 0) => idleTooLong(home, jobs, n * wait, (n + 1) * wait);
  assert.deepEqual([await round(0), await round(1), await round(2), await round(3)], [false, false, false, true]);
  // The next connect starts afresh, and a job restarts the count.
  assert.equal(await round(4), false);
  assert.equal(await round(5, 1), false);
  assert.deepEqual([await round(6), await round(7), await round(8), await round(9)], [false, false, false, true]);
});
