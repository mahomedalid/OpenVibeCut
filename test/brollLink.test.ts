import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromLink, fullSize, nameFrom, preview, searchLink } from '../src/server/brollLink.ts';

const page = (html: string) => new Response(html, { status: 200, headers: { 'content-type': 'text/html' } });
const bytes = () => new Response(new Uint8Array([1, 2, 3]), { status: 200 });

test('Pinterest search opens videos or pins', () => {
  assert.equal(searchLink(' money rain '), 'https://www.pinterest.com/search/videos/?q=money%20rain');
  assert.equal(searchLink('desk', 'image'), 'https://www.pinterest.com/search/pins/?q=desk');
});

test('shrunk Pinterest pictures are taken at full size', () => {
  assert.equal(fullSize('https://i.pinimg.com/736x/ab/cd/ef.jpg'), 'https://i.pinimg.com/originals/ab/cd/ef.jpg');
  assert.equal(fullSize('https://example.com/736x/a.jpg'), 'https://example.com/736x/a.jpg');
});

test('a page preview gives its picture, video and title', () => {
  const p = preview('<title>x</title><meta property="og:image" content="https://i.pinimg.com/236x/a/b.jpg"><meta property="og:title" content="Money Rain | Pinterest"><meta property="og:video" content="https://v.pinimg.com/a/b.mp4">');
  assert.equal(p.image, 'https://i.pinimg.com/originals/a/b.jpg');
  assert.equal(p.video, 'https://v.pinimg.com/a/b.mp4');
  assert.equal(nameFrom(p.title), 'Money Rain');
});

test('a pin without the downloader is saved from its preview, named and traced', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-broll-'));
  const asked: string[] = [];
  const get = (async (u: string) => { asked.push(String(u)); return String(u).includes('/pin/') ? page('<meta property="og:image" content="https://i.pinimg.com/474x/a/b.jpg"><meta property="og:title" content="Cash Stack Close Up">') : bytes(); }) as typeof fetch;
  const got = await fromLink(home, 'https://www.pinterest.com/pin/123/', undefined, { get, tool: null });
  assert.equal(got.file, 'cash-stack-close-up.jpg');
  assert.ok(asked.includes('https://i.pinimg.com/originals/a/b.jpg'));
  const traced = JSON.parse(await readFile(join(home, '.broll', '.sources.json'), 'utf8'));
  assert.equal(traced[got.file].from, 'https://www.pinterest.com/pin/123/');
  const again = await fromLink(home, 'https://www.pinterest.com/pin/123/', undefined, { get, tool: null });
  assert.equal(again.file, 'cash-stack-close-up-2.jpg');
});

test('a direct picture link is saved under the name given', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-broll-'));
  const got = await fromLink(home, 'https://i.pinimg.com/736x/x/y.png', 'gold coins', { get: (async () => bytes()) as typeof fetch, tool: null });
  assert.equal(got.file, 'gold-coins.png');
  assert.ok(existsSync(got.path));
});

test('bad links and empty pages fail with a plain reason', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-broll-'));
  await assert.rejects(fromLink(home, 'not a link', undefined, { tool: null }), /full link/);
  await assert.rejects(fromLink(home, 'https://example.com/page', undefined, { get: (async () => page('<p>hi</p>')) as typeof fetch, tool: null }), /downloader/);
});
