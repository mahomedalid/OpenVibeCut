// One command for development: rebuilds the UI on every save and restarts the server when server code changes.
import { spawn } from 'node:child_process';

const run = (name, cmd, args) => {
  const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false });
  const tag = (stream, out) => stream.on('data', (d) => String(d).split('\n').filter(Boolean).forEach((l) => out.write(`[${name}] ${l}\n`)));
  tag(child.stdout, process.stdout);
  tag(child.stderr, process.stderr);
  child.on('exit', (code) => { if (code) { console.error(`[${name}] stopped (${code})`); stop(code); } });
  return child;
};

const children = [
  run('ui', 'npx', ['vite', 'build', '--watch']),
  run('server', process.execPath, ['--watch', 'src/cli.ts', 'home', 'projects', ...process.argv.slice(2)]),
];
let ending = false;
function stop(code = 0) { if (ending) return; ending = true; children.forEach((c) => c.kill('SIGTERM')); process.exit(code); }
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
console.log('Dev mode: edit src/ and refresh the browser. UI rebuilds on save; the server restarts on server changes. Ctrl+C stops both.');
