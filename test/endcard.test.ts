import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { clean, describe } from '../src/server/context.ts';
import { add, lines, missing } from '../src/server/endcard.ts';
import { ratioFor, show, cleanPlatforms } from '../src/server/platforms.ts';
import { createProject } from '../src/server/starter.ts';

test('handles read the way people say them', () => {
  assert.equal(show('instagram', 'mayamakes'), '@mayamakes');
  assert.equal(show('tiktok', 'https://www.tiktok.com/@maya?lang=en'), '@maya');
  assert.equal(show('website', 'https://www.mayamakes.com/'), 'mayamakes.com');
  assert.equal(ratioFor(['youtube']), '16:9');
  assert.equal(ratioFor(['youtube', 'tiktok']), '9:16');
  assert.equal(ratioFor(['other']), null);
  assert.deepEqual(cleanPlatforms(['tiktok', 'bad', 'instagram', 'tiktok']), ['instagram', 'tiktok']);
});

test('socials are saved, cleaned and described for the agent', () => {
  const c = clean({ mode: 'creator', creator: { name: 'Maya' }, socials: { instagram: 'mayamakes', nope: 'x', website: '  ' } });
  assert.deepEqual(c.socials, { instagram: 'mayamakes' });
  assert.match(describe(c, '', 'assets/brand'), /Instagram: @mayamakes/);
});

test('end card: right asks per place, added once, makes the video longer', async () => {
  const root = join(await mkdtemp(join(tmpdir(), 'rv-end-')), 'p');
  await createProject(root, '9:16', 'blank');
  const c = clean({ mode: 'creator', creator: { name: 'Maya' }, socials: { instagram: 'mayamakes', youtube: '@maya' } });
  assert.deepEqual(missing(['instagram', 'tiktok'], c), ['tiktok']);
  assert.deepEqual(lines(['instagram', 'youtube'], c).map((l) => `${l.action} ${l.handle}`), ['Follow @mayamakes', 'Subscribe @maya']);
  const before = Number(/id="main"[^>]*data-duration="([\d.]+)"/.exec(await readFile(join(root, 'index.html'), 'utf8'))![1]);
  const made = await add(root, ['instagram', 'youtube'], c);
  assert.equal(made.at, before);
  const index = await readFile(join(root, 'index.html'), 'utf8');
  assert.match(index, /id="endcard"/);
  assert.equal(Number(/id="main"[^>]*data-duration="([\d.]+)"/.exec(index)![1]), before + 3.5);
  const html = await readFile(join(root, 'compositions/endcard.html'), 'utf8');
  assert.match(html, />Follow on Instagram</);
  assert.match(html, />@mayamakes</);
  assert.match(html, />Subscribe on YouTube</);
  assert.match(html, /id="end-x1"[^>]*>Like</);
  assert.match(html, /id="end-x1-i"/);
  assert.match(html, /id="end-1-i"/);
  await assert.rejects(add(root, ['instagram'], c), /already has an end card/);
  await add(root, ['tiktok'], c, { replace: true });
  assert.equal(Number(/id="main"[^>]*data-duration="([\d.]+)"/.exec(await readFile(join(root, 'index.html'), 'utf8'))![1]), before + 3.5, 'replace does not grow it again');
});
