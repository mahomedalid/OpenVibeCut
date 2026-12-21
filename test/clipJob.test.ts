import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipJob } from '../src/server/agentJobs.ts';

test('a clip job never asks, plans for approval or re-cuts', () => {
  const job = clipJob('/v/talk-01', '/v', { brief: 'Podcast edit', template: 'neue' });
  assert.doesNotMatch(job, /--wait/);
  assert.doesNotMatch(job, /Go ahead|Change the plan|plan\.md/);
  assert.match(job, /Ask nothing/);
  assert.match(job, /Never run `cut`/);
  assert.match(job, /Never run `captions --replace`/);
  // The long video's own job reports at the end, so a clip never says done to the videos folder.
  assert.doesNotMatch(job, /say "\/v" "done/);
  assert.match(job, /neue/);
});

test('a clip the app could not edit tells the agent how to make the first cut', () => {
  const job = clipJob('/v/talk-02', '/v', { template: 'neue', raw: { reason: 'no speech heard', from: 5, to: 47.5 } });
  assert.match(job, /could not finish its edit \(no speech heard\)/);
  assert.match(job, /--spans "clip\.mp4 5\.00-47\.50"/);
  assert.match(job, /captions "\/v\/talk-02" --template neue/);
  assert.match(job, /After that first cut, never run `cut`/);
});

test('sound is ruled out when the person turned it off', () => {
  assert.match(clipJob('/v/a', '/v', { sound: false }), /turned sound effects off/);
  assert.doesNotMatch(clipJob('/v/a', '/v', { sound: true }), /turned sound effects off/);
});
