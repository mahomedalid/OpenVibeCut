import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { outline } from '../src/server/outline.ts';

test('the outline names every clip with its time on the video and its words', async () => {
  const root = await mkdtemp(join(tmpdir(), 'rv-outline-'));
  await mkdir(join(root, 'compositions'));
  await writeFile(join(root, 'index.html'), '<div id="main" data-duration="10" data-width="1080" data-height="1920"><div data-composition-src="compositions/a.html" data-start="2"></div><audio id="sfx-1" data-start="3" data-volume="0.2"></audio></div>');
  await writeFile(join(root, 'compositions/a.html'), '<template><style>.x{}</style><div id="s1" class="clip" data-start="1" data-duration="2" data-move="push"><b>Big</b><i>news</i><video id="f" class="clip" data-follows="s1"></video></div></template>');
  const text = await outline(root);
  assert.match(text, /^s1 3-5 move=push "Big news"$/m);
  assert.match(text, /^sfx-1 3 volume=0.2$/m);
  assert.doesNotMatch(text, /^f /m);
});
