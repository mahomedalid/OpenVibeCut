import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { getDownloader, ownDownloader } from '../src/server/getDownloader.ts';

test('the downloader is kept only when it matches the published checksum', async () => {
  process.env.RV_BIN = await mkdtemp(join(tmpdir(), 'rv-bin-'));
  const names = ['yt-dlp_macos', 'yt-dlp.exe', 'yt-dlp_linux', 'yt-dlp_linux_aarch64'];
  const serve = (program: string, signed: string) => (async (url: string) => new Response(url.endsWith('SUMS') ? names.map((n) => `${createHash('sha256').update(signed).digest('hex')}  ${n}`).join('\n') : program)) as typeof fetch;
  await assert.rejects(getDownloader(serve('tampered', 'real')), /checksum/);
  await assert.rejects(readFile(ownDownloader()), /ENOENT/);
  assert.equal(String(await readFile(await getDownloader(serve('real', 'real')))), 'real');
  delete process.env.RV_BIN;
});
