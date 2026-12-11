import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { startHub } from '../src/server/hub.ts';
import * as sponsors from '../src/server/sponsors.ts';

const spot = (n: number) => ({ name: `S${n}`, link: 'https://s.example/', image: `https://cdn.example/s${n}.png` });

test('one premium and three standard sponsors come from the website, and a bad answer changes nothing', async () => {
  let answer = JSON.stringify({ premium: { ...spot(0), wide: 'https://cdn.example/w.png' }, spots: [{ ...spot(8), link: 'javascript:alert(1)' }, { ...spot(9), image: 'http://cdn.example/x.png' }, ...[1, 2, 3, 4].map(spot)] });
  const site = createServer((_req, res) => res.end(answer));
  await new Promise<void>((done) => site.listen(0, '127.0.0.1', done));
  const home = await mkdtemp(join(tmpdir(), 'rv-home-'));
  const hub = await startHub(home, 0);
  sponsors.at.feed = `http://127.0.0.1:${(site.address() as { port: number }).port}/`;
  try {
    assert.equal(await sponsors.refresh(), true);
    const listed = await (await fetch(`${hub.url}/api/sponsors`)).json();
    assert.equal(listed.contact, 'https://openvibecut.com');
    assert.equal(listed.premium.link, 'https://s.example/?ref=openvibecut');
    assert.deepEqual(listed.spots.map((s: { name: string }) => s.name), ['S1', 'S2', 'S3']);
    answer = 'down for maintenance';
    assert.equal(await sponsors.refresh(), false);
    assert.equal((await sponsors.list()).premium?.name, 'S0');
  } finally {
    hub.close();
    site.close();
    await rm(home, { recursive: true, force: true });
  }
});
