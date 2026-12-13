#!/usr/bin/env node
// The "openvibecut" command of the npm package. "openvibecut" alone opens your videos.
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`OpenVibeCut: Node ${process.versions.node} is too old. 22.18 or newer is needed.`);
  process.exit(1);
}

const command = process.argv[2];
if (command === 'update') {
  console.log('Update with the tool you installed with:\n  npm i -g openvibecut@latest\n  pnpm add -g openvibecut@latest\n  bun add -g openvibecut@latest');
  process.exit(0);
}

// pnpm and bun skip install scripts unless told otherwise, so ffmpeg may not have been downloaded yet.
const require = createRequire(import.meta.url);
const ffmpeg = require('ffmpeg-static');
if (ffmpeg && !existsSync(ffmpeg)) {
  console.error('OpenVibeCut: downloading ffmpeg (first run only)...');
  const done = spawnSync(process.execPath, [join(dirname(require.resolve('ffmpeg-static')), 'install.js')], { stdio: ['ignore', 2, 2] });
  if (done.status !== 0) { console.error('OpenVibeCut: could not download ffmpeg. Check your connection and run this again.'); process.exit(1); }
}

// The same goes for the step that makes ffprobe runnable.
if (process.platform !== 'win32') try { chmodSync(require('@ffprobe-installer/ffprobe').path, 0o755); } catch { /* not ours to change: "doctor" reports a broken one */ }

if (!command) {
  const { install } = await import('../lib/server/agentCommands.js');
  console.log(await install());
  console.log('OpenVibeCut: open http://127.0.0.1:4500 (Ctrl+C to stop)');
  process.argv.push('home', join(homedir(), 'OpenVibeCut'));
}
await import('../lib/cli.js');
