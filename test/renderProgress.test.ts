import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderProgress } from '../src/server/studio.ts';

test('reads how far a render is from every way it is printed', () => {
  assert.deepEqual(renderProgress('  \x1b[36m█████\x1b[0m░░░░  \x1b[1m42%\x1b[0m  Capturing frames\n'), { pct: 42 });
  assert.deepEqual(renderProgress('@hf-progress {"stage":"capture","pct":57}\n'), { pct: 57 });
  assert.deepEqual(renderProgress('  Waiting for another render to finish (pid 1)'), { pct: 0, waiting: true });
  assert.equal(renderProgress('Rendering with 6 workers'), null);
});
