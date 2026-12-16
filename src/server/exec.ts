import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setPriority } from 'node:os';
import { dependency } from './pkg.ts';

const require = createRequire(import.meta.url);
export const HYPERFRAMES = dependency('hyperframes/bin/hyperframes.mjs');
export const FFMPEG: string = require('ffmpeg-static');
export const FFPROBE: string = require('@ffprobe-installer/ffprobe').path;

/** Runs a program on this computer with telemetry off and our own ffmpeg. Resolves with its output. */
export function run(command: string, args: string[], cwd?: string, signal?: AbortSignal, background = false) {
  return new Promise<Buffer>((done, fail) => {
    const child = spawn(command, args, { cwd, signal, windowsHide: true, env: { ...process.env, DO_NOT_TRACK: '1', HYPERFRAMES_NO_TELEMETRY: '1', HYPERFRAMES_FFMPEG_PATH: FFMPEG, HYPERFRAMES_FFPROBE_PATH: FFPROBE } });
    // Long encodes yield to the editor, so the page stays responsive while they work.
    if (background && child.pid) try { setPriority(child.pid, 19); } catch { /* not allowed here: run at normal priority */ }
    const out: Buffer[] = [];
    let errors = '';
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => { errors = (errors + d).slice(-1500); });
    child.on('error', fail);
    child.on('close', (code) => (code === 0 ? done(Buffer.concat(out)) : fail(new Error((errors + Buffer.concat(out).toString().slice(-600)).trim().split('\n').filter((l) => !l.startsWith('{"type":"progress')).slice(-3).join(' ')))));
  });
}
