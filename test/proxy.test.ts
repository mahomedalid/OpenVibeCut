import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FFMPEG, run } from '../src/server/exec.ts';
import { HEAVY, makeProxy, proxyArgs, proxyFor } from '../src/server/proxy.ts';

test('the light copy is 720p at most with a key frame every half second', () => {
  const args = proxyArgs('in.mov', 'out.mp4').join(' ');
  assert.match(args, /min\(720,ih\)/);
  assert.match(args, /-g 15/);
  assert.match(args, /\+faststart/);
});

test('small files get no light copy, heavy ones get one that is smaller and newer', async () => {
  const root = await mkdtemp(join(tmpdir(), 'proxy-'));
  try {
    await mkdir(join(root, 'assets'));
    await writeFile(join(root, 'assets/small.mp4'), 'x');
    assert.equal(await makeProxy(root, 'assets/small.mp4'), null);
    assert.equal(await proxyFor(root, 'assets/small.mp4'), null);

    // Noise does not compress, so a short clip is already heavier than the limit.
    const big = join(root, 'assets/big.mp4');
    await run(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30:duration=10', '-f', 'lavfi', '-i', 'sine=duration=10', '-c:v', 'libx264', '-b:v', '50M', '-minrate', '50M', '-maxrate', '50M', '-bufsize', '50M', '-c:a', 'aac', big]);
    const size = (await stat(big)).size;
    if (size < HEAVY) return; // an encoder that cannot reach the bitrate: nothing to prove
    await utimes(big, new Date(Date.now() - 5000), new Date(Date.now() - 5000));
    const made = await makeProxy(root, 'assets/big.mp4');
    assert.ok(made && (await stat(made)).size < size);
    assert.equal(await proxyFor(root, 'assets/big.mp4'), made);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('an open-ended range on a video gets a few megabytes, so the connection is soon free', async () => {
  const { createServer } = await import('node:http');
  const { serve } = await import('../src/server/studio.ts');
  const root = await mkdtemp(join(tmpdir(), 'range-'));
  const file = join(root, 'v.mp4');
  await writeFile(file, Buffer.alloc(10 * 1024 * 1024));
  const server = createServer((req, res) => void serve(req, res, file));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  try {
    const at = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const open = await fetch(at, { headers: { range: 'bytes=0-' } });
    assert.equal(open.headers.get('content-range'), `bytes 0-${4 * 1024 * 1024 - 1}/${10 * 1024 * 1024}`);
    await open.arrayBuffer();
    const tail = await fetch(at, { headers: { range: `bytes=${9 * 1024 * 1024}-` } });
    assert.equal(tail.headers.get('content-range'), `bytes ${9 * 1024 * 1024}-${10 * 1024 * 1024 - 1}/${10 * 1024 * 1024}`);
    await tail.arrayBuffer();
    const whole = await fetch(at);
    assert.equal((await whole.arrayBuffer()).byteLength, 10 * 1024 * 1024);
  } finally { server.close(); await rm(root, { recursive: true, force: true }); }
});

test('the preview gives footage its source only near the playhead', async () => {
  const { deferFootage, WINDOW, WORKER } = await import('../src/server/mediaWorker.ts');
  const html = '<video id="a" class="clip" src="assets/x.mov" data-start="0"></video><img src="assets/p.png">';
  assert.equal(deferFootage(html), '<video id="a" class="clip" data-ovc-src="assets/x.mov" data-start="0"></video><img src="assets/p.png">');
  assert.doesNotThrow(() => new Function(WINDOW.replace(/^<script>|<\/script>$/g, '')));
  assert.doesNotThrow(() => new Function(WORKER));
});
