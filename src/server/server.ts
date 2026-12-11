import { createReadStream, createWriteStream, existsSync, watch } from 'node:fs';
import { mkdir, rename, stat, unlink } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { freeName, kindOf, store, type Store } from './store.ts';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '../../dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.flac': 'audio/flac',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2',
};

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

/** Joins `path` under `root`, refusing anything that would escape it. */
export function within(root: string, path: string) {
  const full = normalize(join(root, path));
  return full.startsWith(root + sep) ? full : null;
}

async function readBody(req: IncomingMessage, limit = 20_000_000) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('request too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function save(req: IncomingMessage, target: string) {
  await mkdir(dirname(target), { recursive: true });
  const temp = `${target}.part`;
  try { await pipeline(req, createWriteStream(temp)); await rename(temp, target); }
  catch (error) { await unlink(temp).catch(() => {}); throw error; }
}

async function serveFile(req: IncomingMessage, res: ServerResponse, file: string) {
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return send(res, 404, { error: 'not found' });
  const headers: Record<string, string | number> = {
    'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'accept-ranges': 'bytes', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff',
    // An imported SVG must never run script on this origin.
    ...(extname(file).toLowerCase() === '.svg' ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } : {}),
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let start = 0, end = info.size - 1, status = 200;
  if (range && (range[1] || range[2])) {
    if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(end, Number(range[2])); }
    else start = Math.max(0, info.size - Number(range[2]));
    if (start > end) { res.writeHead(416, { 'content-range': `bytes */${info.size}` }); return res.end(); }
    status = 206;
    headers['content-range'] = `bytes ${start}-${end}/${info.size}`;
  }
  headers['content-length'] = Math.max(0, end - start + 1);
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || info.size === 0) return res.end();
  await pipeline(createReadStream(file, { start, end }), res).catch(() => {});
}

async function handle(req: IncomingMessage, res: ServerResponse, project: Store, listeners: Set<ServerResponse>, port: number) {
  // Local only: reject other host names (DNS rebinding) and cross-site pages.
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!hosts.includes(req.headers.host ?? '')) return send(res, 403, { error: 'bad host' });
  if (req.headers.origin && !hosts.map((h) => `http://${h}`).includes(req.headers.origin)) return send(res, 403, { error: 'bad origin' });

  const url = new URL(req.url ?? '/', `http://${hosts[0]}`);
  const path = decodeURIComponent(url.pathname);
  const method = req.method ?? 'GET';

  if (path === '/api/project' && method === 'GET') return send(res, 200, await project.read());
  if (path === '/api/project' && method === 'PUT') {
    const body = JSON.parse(await readBody(req));
    const current = await project.read().catch(() => null);
    if (current && body.rev !== current.rev) return send(res, 409, current);
    return send(res, 200, { rev: await project.write(body.project) });
  }
  if (path === '/api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    res.write(':ok\n\n');
    listeners.add(res);
    return void req.on('close', () => listeners.delete(res));
  }
  if (path === '/api/assets' && method === 'POST') {
    const original = url.searchParams.get('name') ?? '';
    const kind = kindOf(original);
    if (!kind) return send(res, 415, { error: 'unsupported file type' });
    const name = freeName(join(project.root, 'assets'), original);
    await save(req, join(project.root, 'assets', name));
    return send(res, 200, { kind, src: `assets/${name}`, name: original });
  }
  if (path.startsWith('/api/files/') && method === 'PUT') {
    const relative = path.slice('/api/files/'.length);
    const target = /^(exports|analysis)\//.test(relative) ? within(project.root, relative) : null;
    if (!target || !/\.(mp4|webm|jpg|json)$/.test(target)) return send(res, 400, { error: 'bad path' });
    await save(req, target);
    return send(res, 200, { path: relative });
  }
  if (method !== 'GET' && method !== 'HEAD') return send(res, 405, { error: 'method not allowed' });
  if (/^\/(assets|exports|analysis|reference)\//.test(path)) {
    const file = within(project.root, path);
    // Vite also emits into /assets/, so fall back to the built app.
    if (file && existsSync(file)) return serveFile(req, res, file);
  }
  const app = within(DIST, path === '/' ? 'index.html' : path);
  return app ? serveFile(req, res, app) : send(res, 404, { error: 'not found' });
}

export async function startServer(directory: string, port = 0) {
  const project = store(directory);
  await project.init();
  const listeners = new Set<ServerResponse>();
  let actual = port;
  const server = createServer((req, res) => {
    handle(req, res, project, listeners, actual).catch((error) => {
      if (!res.headersSent) send(res, 400, { error: String(error?.message ?? error) });
      else res.destroy();
    });
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  actual = (server.address() as { port: number }).port;

  // Edits made by an agent land on disk; push them to open editors.
  let timer: NodeJS.Timeout | undefined;
  const watcher = watch(project.root, (_, name) => {
    if (name !== 'project.json') return;
    clearTimeout(timer);
    timer = setTimeout(() => listeners.forEach((res) => res.write('data: project\n\n')), 60);
  });

  return {
    url: `http://127.0.0.1:${actual}`,
    store: project,
    close: () => { watcher.close(); clearTimeout(timer); listeners.forEach((r) => r.end()); server.closeAllConnections(); server.close(); },
  };
}
