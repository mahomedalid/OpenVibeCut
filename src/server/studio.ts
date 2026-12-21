import * as sponsors from './sponsors.ts';
import { titleOf } from './title.ts';
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync, watch } from 'node:fs';
import { appendFile, mkdir, readFile, readdir, rename, rm, stat, unlink, writeFile, copyFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { ask, channelDir, journal, notes, presence, projectPresence, readCount, requests, stopped, stopRequests } from './channel.ts';
import type { Framing } from '../core/framing.ts';
import * as comp from './composition.ts';
import { placeSound, refreshHelpers } from './sfx.ts';
import * as effects from './effects.ts';
import { effect as effectOf, EFFECTS } from '../effects/catalogue.ts';
import { thumbnail } from './thumbs.ts';
import { makeProxy, proxyFor, warm } from './proxy.ts';
import { sheet as makeSheet } from './sheets.ts';
import { peaks, RATE as PEAK_RATE } from './peaks.ts';
import { deferFootage, REGISTER, WINDOW, WORKER } from './mediaWorker.ts';
import { forward, queueEdit, queueMotion, PASSES } from './agentJobs.ts';
import { projectStyle, read as readStyle } from './styles.ts';
import { match as measureMatch } from './match.ts';
import { crew, decide, references, request, revise, startProduction } from './crew.ts';
import { within } from './server.ts';
import { freeName, kindOf } from './store.ts';
import { clean as cleanCaptions, TEMPLATES, withLook } from './captionConfig.ts';
import * as looks from './captionTemplates.ts';
import { clear as clearCaptions, generate as generateCaptions, overview as captionOverview, restyle, current as currentCaptions, dressSome, light as lightCaptions, writeEngine as writeCaptions } from './subtitles.ts';
import { PROMPT_LIMIT } from '../core/limits.ts';
import { FFPROBE, HYPERFRAMES } from './exec.ts';
import { footageFrames, frameFolder, framesIn, HOOK, renderStep, stepTimer, trimSharedCache, type Step } from './exportJob.ts';
import { CLI } from './pkg.ts';

// Studio: our editor for HTML (HyperFrames) compositions. Agents edit the files; this shows it live.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = join(ROOT, 'dist');
const require = createRequire(import.meta.url);
const RUNTIME = join(dirname(require.resolve('@hyperframes/player')), 'hyperframe.runtime.iife.js');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.gif': 'image/gif', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.srt': 'text/plain; charset=utf-8', '.vtt': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8', '.json': 'application/json' };

export interface Entry { n: number; file: string; author: 'you' | 'agent'; label: string; ids: string[]; time: number; undone: boolean; note?: string }
interface Stored extends Entry { before: string; after: string; more?: { file: string; before: string; after: string }[] }

export type Op =
  | { type: 'style'; file: string; id: string; style: Record<string, string> }
  | { type: 'text'; file: string; id: string; text: string }
  | { type: 'timing'; file: string; id: string; start: number; duration: number; offset: number; rate: number }
  | { type: 'add'; file: string; clip: string; element: comp.NewElement }
  | { type: 'remove'; file: string; id: string }
  | { type: 'split'; file: string; id: string; at: number }
  | { type: 'cut-shot'; file: string; id: string }
  | { type: 'audio'; src?: string | null; volume?: number }
  | { type: 'brand'; file: string; brand: Record<string, string> }
  | { type: 'footage'; file: string; id: string; src: string }
  | { type: 'media'; file: string; id: string; trim?: number; sound?: boolean }
  | { type: 'framing'; file: string; id: string; framing: Framing; all?: boolean }
  | { type: 'caption-add'; file: string; at: number; text: string }
  | { type: 'remove-clip'; file: string; id: string }
  | { type: 'move'; file: string; id: string; move: string }
  | { type: 'sound-add'; kind: string; at: number }
  | { type: 'sound-set'; id: string; start?: number; volume?: number }
  | { type: 'sound-remove'; id: string };

/** How far a render is, from what it printed: a machine line, a bar with a percentage, or a wait for another render. */
export function renderProgress(printed: string): { pct: number; waiting?: boolean } | null {
  const text = printed.replace(/\x1b\[[0-9;]*m/g, '');
  const last = [...text.matchAll(/"pct":(\d+)|[█░]\s+(\d+)%/g)].at(-1);
  if (last) return { pct: Number(last[1] ?? last[2]) };
  return text.includes('Waiting for another render') ? { pct: 0, waiting: true } : null;
}

/** HyperFrames only scales to a preset with the same shape; other shapes export at their own size. */
export function presetFor(width: number, height: number, wanted: string) {
  const shape = width * 9 === height * 16 ? 0 : width * 16 === height * 9 ? 1 : width === height ? 2 : -1;
  const table: Record<string, string[]> = { '1080p': ['landscape', 'portrait', 'square'], '1440p': ['landscape-1440p', 'portrait-1440p', 'square-1440p'], '4k': ['landscape-4k', 'portrait-4k', 'square-4k'] };
  return shape < 0 ? undefined : table[wanted]?.[shape];
}

const publicEntry = ({ before, after, more, ...entry }: Stored): Entry => entry;
/** Every file one change touched. */
const parts = (e: Stored) => [{ file: e.file, before: e.before, after: e.after }, ...(e.more ?? [])];

/** What an agent's save did, in the words a person would use. */
function whatChanged(file: string, previous: string, next: string) {
  const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  if (file === effects.EFFECTS_FILE) {
    const [was, is] = [previous, next].map((s) => comp.parse(s).clips.filter((c) => c.effect));
    const named = (list: typeof was, other: typeof was) => list.filter((c) => !other.some((o) => o.id === c.id)).map((c) => EFFECTS.find((e) => e.id === c.effect!.name)?.name ?? c.effect!.name);
    const added = named(is, was), removed = named(was, is);
    return added.length ? `Added ${added.join(', ')}` : removed.length ? `Removed ${removed.join(', ')}` : 'Changed an effect';
  }
  if (file === 'index.html') {
    const [a, b] = [previous, next].map((s) => comp.readRoot(s).sounds.length);
    return b > a ? `Added ${many(b - a, 'sound')}` : b < a ? `Removed ${many(a - b, 'sound')}` : undefined;
  }
  const [a, b] = [previous, next].map((s) => comp.parse(s).clips.filter((c) => !c.follows));
  const moves = (clips: typeof a) => clips.filter((c) => c.move && c.move !== 'static');
  if (file.endsWith('captions.html')) return a.length !== b.length ? many(b.length, 'caption') : 'Fixed the captions';
  if (file.endsWith('motion.html')) return a.length !== b.length ? many(b.length, 'graphic') : 'Changed the graphics';
  if (file.endsWith('cut.html')) {
    if (a.length !== b.length) return `Cut into ${many(b.length, 'shot')}`;
    return JSON.stringify(moves(a).map((c) => c.move)) !== JSON.stringify(moves(b).map((c) => c.move)) ? many(moves(b).length, 'camera move') : 'Changed the cut';
  }
}

/** Which elements a set of changed lines belongs to. */
function touched(previous: string, next: string) {
  const before = new Set(previous.split('\n'));
  const all = next.split('\n');
  const found: string[] = [], changedLines: string[] = [];
  all.forEach((line, i) => {
    if (before.has(line)) return;
    changedLines.push(line);
    const own = [...line.matchAll(/\bid="([\w-]+)"|\$\('([\w-]+)'\)|css\('([\w-]+)'/g)].map((m) => m[1] ?? m[2] ?? m[3]);
    if (own.length) found.push(...own);
    else for (let j = i - 1; j >= 0; j--) { const m = /<[a-z][^<>]*\sid="([\w-]+)"/.exec(all[j]); if (m) { found.push(m[1]); break; } }
  });
  return { ids: [...new Set(found)].slice(0, 12), sample: changedLines[0]?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) ?? '' };
}

const hasSound = (file: string) => new Promise<boolean>((done) => {
  const probe = spawn(FFPROBE, ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file], { windowsHide: true });
  let out = '';
  probe.stdout.on('data', (d) => { out += d; });
  probe.on('error', () => done(false));
  probe.on('close', () => done(out.trim() !== ''));
});

export const json = (res: ServerResponse, status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };

const CHUNK = 4 * 1024 * 1024;
export async function serve(req: IncomingMessage, res: ServerResponse, file: string, kind = extname(file)) {
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return json(res, 404, { error: 'not found' });
  const headers: Record<string, string | number> = { 'content-type': TYPES[kind.toLowerCase()] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(kind.toLowerCase() === '.svg' ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } : {}) };
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  // An open-ended range on sound or video gets a few megabytes, not the rest of the file. The browser asks again as it plays,
  // and the connection is free in between: it only has six for this host, and a cut with many clips would otherwise hold them all.
  const media = /^(video|audio)\//.test(TYPES[kind.toLowerCase()] ?? '');
  const start = range ? Number(range[1]) : 0, end = range?.[2] ? Math.min(Number(range[2]), info.size - 1) : range && media ? Math.min(start + CHUNK - 1, info.size - 1) : info.size - 1;
  if (range && start > end) { res.writeHead(416); return res.end(); }
  if (range) headers['content-range'] = `bytes ${start}-${end}/${info.size}`;
  headers['content-length'] = Math.max(0, end - start + 1);
  res.writeHead(range ? 206 : 200, headers);
  if (!info.size) return res.end();
  await pipeline(createReadStream(file, { start, end }), res).catch(() => {});
}
export const page = (req: IncomingMessage, res: ServerResponse) => serve(req, res, join(DIST, 'studio.html'));
export function assets(req: IncomingMessage, res: ServerResponse, path: string) {
  if (path === '/hf-runtime.js') return serve(req, res, RUNTIME);
  const f = within(DIST, path);
  return f ? serve(req, res, f) : json(res, 404, {});
}
export async function body(req: IncomingMessage) {
  let text = '';
  for await (const chunk of req) { text += chunk; if (text.length > 100_000) throw new Error('too large'); }
  return JSON.parse(text || '{}');
}

type Handler = (req: IncomingMessage, res: ServerResponse, url: URL, path: string) => unknown;
/** A server for this computer only: other hosts and other websites are refused. */
export async function listen(port: number, handler: Handler) {
  let actual = port;
  const server = createServer((req, res) => {
    void (async () => {
      const hosts = [`127.0.0.1:${actual}`, `localhost:${actual}`];
      if (!hosts.includes(req.headers.host ?? '') || (req.headers.origin && !hosts.map((h) => `http://${h}`).includes(req.headers.origin))) return json(res, 403, { error: 'forbidden' });
      const url = new URL(req.url!, `http://${hosts[0]}`);
      await handler(req, res, url, decodeURIComponent(url.pathname));
    })().catch((e) => (res.headersSent ? res.destroy() : json(res, 400, { error: String(e.message ?? e) })));
  });
  await new Promise<void>((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok); });
  actual = (server.address() as { port: number }).port;
  return { url: `http://127.0.0.1:${actual}`, close: () => { server.closeAllConnections(); server.close(); } };
}

export async function openStudio(directory: string, reference?: string, hosted = false) {
  const root = resolve(directory);
  const referenceVideo = async () => reference ? resolve(reference) : (await references(root)).filter((f) => kindOf(f) === 'video').map((f) => join(root, f))[0];
  await mkdir(channelDir(root), { recursive: true });
  await mkdir(join(root, 'assets'), { recursive: true });
  const listeners = new Set<ServerResponse>();
  const emit = (event: unknown) => listeners.forEach((r) => r.write(`data: ${JSON.stringify(event)}\n\n`));
  void warm(root, () => emit({ type: 'inbox' }));
  const files = async () => (await readdir(join(root, 'compositions'))).filter((f) => f.endsWith('.html')).sort().map((f) => `compositions/${f}`);
  const known = new Map<string, string>();
  for (const f of ['index.html', ...(await files())]) known.set(f, await readFile(join(root, f), 'utf8'));
  const history: Stored[] = [];
  const redoable: Stored[] = [];
  let counter = 0;
  // A project carries its own copy of the effects engine; opening it brings that copy up to date.
  if (existsSync(join(root, 'assets/rvfx.js'))) await effects.writeEngine(root);
  if (existsSync(join(root, 'assets/rvcap.js'))) await writeCaptions(root);

  async function put(file: string, content: string) {
    known.set(file, content);
    const temp = join(root, `${file}.tmp`);
    await writeFile(temp, content);
    await rename(temp, join(root, file));
  }
  /** Writes the edit to the project's journal, naming the crew member whose task owns the file. */
  async function share(entry: Stored) {
    const who = entry.author === 'you' ? 'person' : (await crew(root)).tasks.find((t) => t.status === 'working' && t.files.includes(entry.file))?.assignee ?? 'agent';
    // New wording is worth quoting, so nobody has to open the file to learn it.
    const words = comp.parse(entry.after).elements.filter((e) => entry.ids.includes(e.id) && e.text && !entry.before.includes(`>${e.text}<`)).map((e) => `${e.id} now reads “${e.text!.replace(/\n/g, ' ')}”`);
    // For an agent's own save the label is only a sample of the new text, so quoted wording replaces it.
    const label = `${entry.label}${entry.ids.length && !entry.label.includes(entry.ids[0]) ? ` (${entry.ids.slice(0, 4).join(', ')})` : ''}`;
    const what = words.length && entry.author === 'agent' ? words.slice(0, 3) : [label, ...words.slice(0, 3)];
    // An edit no task accounts for is credited to whichever agent says it is working right now.
    const seen = who === 'agent' ? await presence(root) : undefined;
    await journal(root, { who, agent: seen?.state === 'working' ? seen.agent : undefined, file: entry.file, ids: entry.ids, what: what.join('; ').slice(0, 240) });
  }
  function record(file: string, before: string, after: string, author: Entry['author'], label: string, ids: string[], more?: Stored['more']) {
    const entry: Stored = { n: ++counter, file, before, after, more, author, label, ids, time: Date.now(), undone: false };
    history.push(entry);
    if (history.length > 200) history.shift();
    redoable.length = 0;
    void share(entry).catch(() => {});
    return entry;
  }

  /** Writes are serialised so two edits can never read the same old file. */
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>) => { const next = chain.then(work); chain = next.catch(() => {}); return next; };

  /** Removing a shot closes the gap everywhere: picture, captions, graphics and sound. */
  const cutShot = (file: string, id: string) => serial(async () => {
    if (!known.has(file)) throw new Error('unknown file');
    const shot = comp.parse(await readFile(join(root, file), 'utf8')).clips.find((c) => c.id === id);
    if (shot?.move === undefined) throw new Error('select a shot to delete');
    const whole = comp.readRoot(await readFile(join(root, 'index.html'), 'utf8')).duration;
    if (whole - shot.duration < 0.2) throw new Error('that is the whole video');
    const changed: { file: string; before: string; after: string }[] = [];
    for (const f of ['index.html', ...(await files())]) {
      const before = await readFile(join(root, f), 'utf8');
      const after = (f === 'index.html' ? comp.cutOutRoot : comp.cutOut)(before, shot.start, shot.start + shot.duration);
      if (after !== before) changed.push({ file: f, before, after });
    }
    for (const c of changed) await put(c.file, c.after);
    const [one, ...more] = changed;
    const entry = record(one.file, one.before, one.after, 'you', 'deleted a shot', [id], more);
    emit({ type: 'change', entry: publicEntry(entry), reload: true });
    prepare();
    return { id };
  });

  /** Writes to the effects layer that are not the person's edits (a cut-out arriving) join the change they belong to. */
  const commit = (edit: (source: string) => string, file: string = effects.EFFECTS_FILE) => serial(async () => {
    const before = await readFile(join(root, file), 'utf8'), after = edit(before);
    if (after === before) return;
    await put(file, after);
    for (const e of [...history, ...redoable]) for (const part of [e, ...(e.more ?? [])]) {
      if (part.file !== file) continue;
      if (part.after === before) part.after = after;
      else if (part.before === before) part.before = after;
    }
    emit({ type: 'change', reload: true });
  });
  let preparing = false, again = false;
  /** Makes any cut-out an effect is waiting for, one pass at a time. */
  function prepare() {
    if (preparing) { again = true; return; }
    preparing = true;
    void effects.sync(root, commit, undefined, () => emit({ type: 'inbox' }))
      .catch((error) => emit({ type: 'note', note: { time: Date.now(), text: `Effect: ${(error as Error).message}` } }))
      .finally(() => { preparing = false; if (again) { again = false; prepare(); } });
  }

  const effectAction = (data: { action?: string; id?: string } & Record<string, unknown>) => serial(async () => {
    const file = effects.EFFECTS_FILE;
    if (data.action === 'retry') {
      await put(file, comp.setAttributes(await readFile(join(root, file), 'utf8'), String(data.id), { 'data-problem': '' }));
      emit({ type: 'change', reload: true });
      prepare();
      return { id: String(data.id), missing: [] };
    }
    let id = String(data.id ?? ''), label: string, missing: string[] = [];
    const changes: { file: string; before: string; after: string }[] = [];
    if (data.action === 'add') {
      const made = await effects.add(root, { effect: String(data.effect), at: Number(data.at), point: data.point as [number, number] | undefined, content: data.content });
      id = made.id; missing = made.missing; label = `added ${made.spec.name}`;
      changes.push({ file, before: made.before, after: made.effects });
      if (made.index !== made.indexBefore) changes.push({ file: 'index.html', before: made.indexBefore, after: made.index });
    } else {
      const before = await readFile(join(root, file), 'utf8');
      const name = comp.parse(before).clips.find((c) => c.id === id)?.effect?.name;
      if (!name) throw new Error('that effect is not there any more');
      if (data.action === 'set') { label = `changed ${effectOf(name).name}`; changes.push({ file, before, after: effects.change(before, id, data as { content?: unknown; strength?: number; keep?: unknown }) }); }
      else if (data.action === 'remove') {
        label = `removed ${effectOf(name).name}`; changes.push({ file, before, after: effects.remove(before, id) });
        const index = await readFile(join(root, 'index.html'), 'utf8');
        changes.push({ file: 'index.html', before: index, after: effects.unsound(index, id) });
      }
      else throw new Error('unknown action');
    }
    const real = changes.filter((c) => c.after !== c.before);
    for (const c of real) await put(c.file, c.after);
    const [one, ...more] = real;
    if (one) emit({ type: 'change', entry: publicEntry(record(one.file, one.before, one.after, 'you', label, [id], more)), reload: true });
    prepare();
    return { id, missing };
  });

  /** A framing from the page, as plain numbers only. */
  const cleanFraming = (f: unknown): Framing => {
    const o = (f ?? {}) as Record<string, Record<string, unknown>>, n = (v: unknown) => Number(v);
    return { picture: { left: n(o.picture?.left), top: n(o.picture?.top), width: n(o.picture?.width), height: n(o.picture?.height) }, anchor: { x: n(o.anchor?.x), y: n(o.anchor?.y) } };
  };
  /** The video's frame, which a slot without its own size fills. */
  const frameSize = async () => { const { width, height } = comp.readRoot(await readFile(join(root, 'index.html'), 'utf8')); return { width: width || 1080, height: height || 1920 }; };

  const apply = (op: Op) => op.type === 'cut-shot' ? cutShot(op.file, op.id) : serial(async () => {
    const file = op.type === 'audio' || op.type === 'sound-add' || op.type === 'sound-set' || op.type === 'sound-remove' ? 'index.html' : op.file;
    if (!known.has(file)) throw new Error('unknown file');
    const before = await readFile(join(root, file), 'utf8');
    let after: string, label: string, id = 'id' in op ? op.id : 'soundtrack';
    if (op.type === 'style') { after = comp.setStyle(before, op.id, op.style); label = `${Object.keys(op.style).join(', ')} of ${op.id}`; }
    else if (op.type === 'text') { after = comp.setText(before, op.id, op.text); label = `text of ${op.id}`; }
    else if (op.type === 'timing') { after = comp.setTiming(before, op.id, op); label = `timing of ${op.id}`; }
    else if (op.type === 'add') { id = `added-${Date.now().toString(36)}`; after = comp.addElement(before, op.clip, id, op.element); label = `added ${op.element.type}`; }
    else if (op.type === 'remove') { after = comp.removeElement(before, op.id); label = `deleted ${op.id}`; }
    else if (op.type === 'split') { const made = comp.splitShot(before, op.id, Number(op.at)); after = made.source; id = made.id; label = 'split a shot'; }
    else if (op.type === 'audio') { after = comp.setAudio(before, op); label = op.src === null ? 'Removed music' : 'soundtrack'; }
    else if (op.type === 'brand') { after = comp.setBrand(before, op.brand); label = `brand: ${Object.keys(op.brand).join(', ')}`; id = 'cut-q'; }
    else if (op.type === 'caption-add') { const made = comp.addCaption(before, Number(op.at) || 0, String(op.text ?? 'New caption').slice(0, 200)); after = made.source; id = made.id; label = 'added caption'; }
    else if (op.type === 'remove-clip') { after = comp.removeClip(before, op.id); label = `deleted ${op.id}`; }
    else if (op.type === 'move') { after = comp.setMove(before, op.id, op.move); await refreshHelpers(root); label = `camera of ${op.id}: ${op.move}`; }
    else if (op.type === 'sound-add') { const made = await placeSound(root, before, op.kind, Number(op.at)); after = made.source; id = made.id; label = `added ${op.kind} sound`; }
    else if (op.type === 'sound-set') { after = comp.setSound(before, op.id, op); label = `sound ${op.id}`; }
    else if (op.type === 'sound-remove') { after = comp.removeSound(before, op.id); label = `deleted ${op.id}`; }
    else if (op.type === 'framing') { const made = comp.setFraming(before, op.id, cleanFraming(op.framing), await frameSize(), !!op.all); await refreshHelpers(root); after = made.source; label = made.ids.length > 1 ? `framing of ${made.ids.length} shots` : `framing of ${op.id}`; }
    else if (op.type === 'footage') { after = comp.setFootage(before, op.id, op.src); label = `footage in ${op.id}`; }
    else if (op.type === 'media') {
      // The export refuses a clip that claims sound it does not have.
      const src = comp.parse(before).clips.find((c) => c.id === op.id)?.footage?.src;
      if (op.sound && src && !(await hasSound(join(root, src)))) throw new Error('this clip has no sound');
      after = comp.setMedia(before, op.id, op); label = op.sound === undefined ? `start point of ${op.id}` : `sound of ${op.id}`; }
    else throw new Error('unknown operation');
    if (after === before) return { id };
    await put(file, after);
    const entry = record(file, before, after, 'you', label, [id]);
    // Style edits are already visible in the open preview, so it need not reload.
    emit({ type: 'change', entry: publicEntry(entry), reload: op.type !== 'style' });
    if (op.type !== 'style' && op.type !== 'text') prepare();
    return { id };
  });

  const step = (direction: 'undo' | 'redo') => serial(async () => {
    const entry = direction === 'undo' ? [...history].reverse().find((e) => !e.undone) : redoable.at(-1);
    if (!entry) return;
    const back = direction === 'undo';
    for (const p of parts(entry)) if ((await readFile(join(root, p.file), 'utf8')) !== (back ? p.after : p.before)) throw new Error('that file changed since; use "restore" on an entry instead');
    for (const p of parts(entry)) await put(p.file, back ? p.before : p.after);
    entry.undone = direction === 'undo';
    void journal(root, { who: 'person', file: entry.file, ids: entry.ids, what: `${direction === 'undo' ? 'undid' : 'redid'}: ${entry.label}` });
    if (direction === 'undo') redoable.push(entry); else redoable.pop();
    emit({ type: 'history', reload: true });
    prepare();
  });

  const restore = (n: number) => serial(async () => {
    const entry = history.find((e) => e.n === n);
    if (!entry) throw new Error('no such change');
    const changed = await Promise.all(parts(entry).map(async (p) => ({ file: p.file, before: await readFile(join(root, p.file), 'utf8'), after: p.before })));
    for (const c of changed) await put(c.file, c.after);
    const [one, ...more] = changed;
    const added = record(one.file, one.before, one.after, 'you', `restored to before #${n}`, entry.ids, more);
    emit({ type: 'change', entry: publicEntry(added), reload: true });
    prepare();
  });

  async function external(file: string) {
    await serial(async () => {
      const next = await readFile(join(root, file), 'utf8').catch(() => null);
      const previous = known.get(file);
      if (next === null || next === previous) return;
      known.set(file, next);
      if (previous === undefined) return emit({ type: 'history', reload: true });
      const { ids, sample } = touched(previous, next);
      const entry = record(file, previous, next, 'agent', sample || 'animation code', ids);
      const note = whatChanged(file, previous, next);
      if (note) entry.note = note;
      emit({ type: 'change', entry: publicEntry(entry), reload: true });
      prepare();
    });
  }
  const timers = new Map<string, NodeJS.Timeout>();
  const later = (key: string, work: () => void) => { clearTimeout(timers.get(key)); timers.set(key, setTimeout(work, 150)); };
  let noteCount = (await notes(root)).length;
  const watchers = [
    watch(join(root, 'compositions'), (_, name) => { if (name?.endsWith('.html')) later(name, () => void external(`compositions/${name}`)); }),
    watch(root, (_, name) => { if (name === 'index.html') later(name, () => void external(name)); }),
    watch(channelDir(root), () => later('.studio', async () => {
      const all = await notes(root);
      for (const note of all.slice(noteCount)) emit({ type: 'note', note });
      noteCount = all.length;
      emit({ type: 'inbox', waiting: (await requests(root)).length - (await readCount(root)) });
    })),
  ];

  // An effect added before the editor was open still needs its cut-out.
  void effects.unfinished(root).then((waiting) => { if (waiting.length) prepare(); }, () => {});

  /** What the person typed into the inbox, and whether anyone has taken it yet. */
  const asked = async () => {
    const [list, taken] = [await requests(root), await readCount(root)];
    return list.map((r, i) => ({ time: r.time, message: r.message, element: r.element, picked: i < taken })).slice(-30);
  };
  const current = () => (hosted ? projectPresence(root) : presence(root));
  const summary = async () => {
    const p = await current(), c = await crew(root);
    return JSON.stringify([p.state, p.agent, p.model, p.task, p.step, c.tasks.map((t) => [t.status, t.assignee, t.ready]), c.members.map((m) => [m.id, m.online]), c.messages.length, c.activity.at(-1)?.time]);
  };
  let heard = await summary();
  const pulse = setInterval(() => void summary().then((now) => { if (now !== heard) { heard = now; emit({ type: 'inbox' }); } }), 1000);

  let rendering = false;
  let progress: { pct: number; detail?: string } | null = null;
  let matching = false;
  async function render(o: { fps: number; quality: string; format: string; resolution: string }) {
    const size = comp.readRoot(await readFile(join(root, 'index.html'), 'utf8'));
    if (rendering) throw new Error('a render is already running');
    const waiting = await effects.unfinished(root);
    if (waiting.length) { prepare(); throw new Error(`still preparing ${waiting.join(', ')}; export once it is ready`); }
    const fps = [24, 30, 60].includes(o.fps) ? o.fps : 30;
    const quality = ['draft', 'standard', 'high'].includes(o.quality) ? o.quality : 'high';
    const format = ['mp4', 'webm', 'mov', 'gif'].includes(o.format) ? o.format : 'mp4';
    const preset = presetFor(size.width, size.height, o.resolution);
    const resolution = preset ? ['--resolution', preset] : [];
    rendering = true;
    progress = { pct: 0 };
    const output = `renders/export-${Date.now()}.${format}`;
    const rate = format === 'gif' ? 24 : fps;
    // This export's frames go in a folder of their own, deleted when it ends: a long video needs many gigabytes.
    let frames: string, total: number;
    try { frames = await frameFolder(); total = await footageFrames(root, rate); } catch (error) { rendering = false; progress = null; throw error; }
    void trimSharedCache();
    const child = spawn(process.execPath, ['--import', HOOK, HYPERFRAMES, 'render', '-o', output, '--fps', String(rate), '--quality', quality, '--format', format, ...resolution], {
      cwd: root,
      windowsHide: true,
      env: { ...process.env, DO_NOT_TRACK: '1', HYPERFRAMES_NO_TELEMETRY: '1', HYPERFRAMES_FFMPEG_PATH: require('ffmpeg-static'), HYPERFRAMES_FFPROBE_PATH: FFPROBE, HYPERFRAMES_EXTRACT_CACHE_DIR: frames },
    });
    let tail = '', pct = 0, queued = false, step: Step | null = null, counting = false;
    const timed = stepTimer();
    const report = () => {
      progress = { pct, ...(step ? { detail: timed(step) } : {}) };
      emit({ type: 'render', ...progress, ...(queued ? { waiting: true } : {}) });
    };
    const read = (data: Buffer) => {
      tail = (tail + data).slice(-2000);
      const now = renderProgress(String(data)), next = renderStep(String(data));
      // While footage is read HyperFrames prints nothing more, so that step is counted from the frame folder.
      if (next && !(step?.name === next.name && next.done === undefined)) step = next;
      if (now) { pct = now.pct; queued = !!now.waiting; }
      if (now || next) report();
    };
    const count = setInterval(async () => {
      if (step?.name !== 'Reading your footage' || counting || !total) return;
      counting = true;
      const done = await framesIn(frames);
      if (step?.name === 'Reading your footage') { step = { name: step.name, done, total }; report(); }
      counting = false;
    }, 3000);
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('close', (code) => {
      clearInterval(count);
      void rm(frames, { recursive: true, force: true }).catch(() => {});
      rendering = false;
      progress = null;
      emit(code === 0 ? { type: 'render', pct: 100, output } : { type: 'render', error: tail.slice(-300) });
    });
  }

  /** Whether any page of the video names this file: footage, music, or a picture inside a graphic. */
  const written = async () => {
    const pages = ['index.html', ...(await readdir(join(root, 'compositions')).catch(() => [])).map((f) => `compositions/${f}`)];
    return (await Promise.all(pages.map((page) => readFile(join(root, page), 'utf8').catch(() => '')))).join('\n');
  };

  /** The person's own files in this video. Generated sounds are not theirs to manage. */
  const library = async (pages = '') => Promise.all((await readdir(join(root, 'assets')).catch(() => []))
    .filter((f) => ['video', 'image', 'audio'].includes(kindOf(f) ?? '') && !/^(sfx-|music-bed)/.test(f)).sort()
    .map(async (f) => ({ src: `assets/${f}`, name: f, kind: kindOf(f) as 'video' | 'image' | 'audio', size: (await stat(join(root, 'assets', f))).size, used: pages.includes(`assets/${f}`) })));

  async function handle(req: IncomingMessage, res: ServerResponse, url: URL, path: string) {
    if (path === '/') return page(req, res);
    if (path === '/api/sponsors') return sponsors.handle(res, json);
    if (path.startsWith('/assets/') || path === '/hf-runtime.js') return assets(req, res, path);
    if (path === '/api/model') {
      const main = comp.readRoot(await readFile(join(root, 'index.html'), 'utf8'));
      const panels = await Promise.all((await files()).map(async (file) => ({ file, name: file.split('/')[1].replace('.html', ''), ...comp.parse(await readFile(join(root, file), 'utf8')) })));
      return json(res, 200, {
        ...main, panels, reference: basename(await referenceVideo() ?? ''), home: hosted, motionProject: ["MOTION.md", "reverse.md"].some((f) => existsSync(join(root, "production", f))),
        library: await library(await written()), style: await projectStyle(root).then((s) => (s ? { id: s.id, name: s.name, recipe: s.recipe ?? null } : null)),
        history: history.map(publicEntry), canUndo: history.some((e) => !e.undone), canRedo: redoable.length > 0,
        asked: await asked(), stopped: (await stopped(root))?.at, notes: (await notes(root)).slice(-50), waiting: (await requests(root)).length - (await readCount(root)),
        presence: await current(), crew: await crew(root), cli: CLI, name: basename(root), title: await titleOf(root), directory: root,
      });
    }
    if (path === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      res.write(':ok\n\n');
      listeners.add(res);
      return void req.on('close', () => listeners.delete(res));
    }
    if (path === '/api/upload' && req.method === 'POST') {
      const original = url.searchParams.get('name') ?? '';
      const kind = kindOf(original);
      const attaching = url.searchParams.get('to') === 'references';
      // Frame sheets measured from a reference are working material, not attachments.
      const measuring = url.searchParams.get('to') === 'analysis';
      if (measuring ? kind !== 'image' : attaching ? !kind && !/\.(pdf|txt|md|srt|vtt|json|csv)$/i.test(original) : kind !== 'image' && kind !== 'audio' && kind !== 'video') return json(res, 415, { error: attaching ? 'attach a video, image, audio, font, PDF or text file' : 'add a video, image or audio file' });
      const folder = measuring ? 'production/analysis' : attaching ? 'references' : 'assets';
      await mkdir(join(root, folder), { recursive: true });
      const name = freeName(join(root, folder), original);
      const target = join(root, folder, name);
      try { await pipeline(req, createWriteStream(`${target}.part`)); await rename(`${target}.part`, target); }
      catch (error) { await unlink(`${target}.part`).catch(() => {}); throw error; }
      emit({ type: 'inbox' });
      if (kind === 'video' && folder === 'assets') void makeProxy(root, `${folder}/${name}`, () => emit({ type: 'inbox' }));
      return json(res, 200, { kind, src: `${folder}/${name}` });
    }
    if (path === '/api/caption-templates' && req.method !== 'POST') {
      const home = dirname(root);
      return json(res, 200, { builtin: TEMPLATES, mine: await looks.mine(home), active: cleanCaptions(await readFile(join(home, '.captions.json'), 'utf8').then(JSON.parse).catch(() => undefined)).template });
    }
    if (path === '/api/captions' && req.method !== 'POST') {
      // The settings a person keeps on the homepage; a project outside the homepage uses the plain defaults.
      const settings = cleanCaptions(await readFile(join(dirname(root), '.captions.json'), 'utf8').then(JSON.parse).catch(() => undefined));
      return json(res, 200, { ...(await captionOverview(root)), settings });
    }
    if (req.method === 'POST') {
      const data = await body(req);
      if (path === '/api/caption-templates') {
        if (data.action !== 'delete') throw new Error('unknown action');
        await looks.remove(dirname(root), String(data.id ?? ''));
        return json(res, 200, { mine: await looks.mine(dirname(root)) });
      }
      if (path === '/api/style') {
        if (!hosted) throw new Error('open this project from the homepage to change its style');
        const file = join(root, 'production/style.json');
        if (!data.id) await unlink(file).catch(() => {});
        else {
          const style = await readStyle(String(data.id));
          await mkdir(join(root, 'production'), { recursive: true });
          await writeFile(file, JSON.stringify({ id: style.id }));
        }
        emit({ type: 'inbox' });
        return json(res, 200, {});
      }
      if (path === '/api/media') {
        const src = String(data.src ?? ''), file = within(root, src);
        if (data.action !== 'remove' || !file || !/^assets\/[^/]+$/.test(src) || !kindOf(src)) throw new Error('that file is not in this video\'s media');
        if ((await written()).includes(src)) throw new Error('that file is used in the video: delete its clip from the timeline first');
        // Kept beside the video, so a mistake can be put back.
        await mkdir(join(root, '.studio/trash'), { recursive: true });
        await rename(file, join(root, '.studio/trash', `${Date.now()}-${basename(file)}`));
        emit({ type: 'inbox' });
        return json(res, 200, {});
      }
      if (path === '/api/captions') {
        let settings = { ...cleanCaptions(await readFile(join(dirname(root), '.captions.json'), 'utf8').then(JSON.parse).catch(() => undefined)), script: '' };
        // This one run can use another look and its own script, without changing what is saved.
        const chosen = typeof data.template === 'string' && data.template ? await looks.find(dirname(root), data.template) : undefined;
        if (data.template && !chosen) return json(res, 400, { error: 'that caption template does not exist' });
        if (chosen) settings = withLook(settings, chosen.id, chosen.look);
        if (typeof data.script === 'string') settings = { ...settings, script: data.script.slice(0, 40000) };
        if (data.action === 'look') {
          await serial(async () => {
            // Size, place and letters stay as this video's captions were made.
            const used = cleanCaptions(await readFile(join(root, 'production/captions.json'), 'utf8').then(JSON.parse).catch(() => settings));
            const index = await readFile(join(root, 'index.html'), 'utf8');
            const { made, size, source } = await currentCaptions(root, used);
            const look = typeof data.look === 'string' ? data.look : undefined, motion = typeof data.motion === 'string' ? data.motion : undefined;
            const ids = Array.isArray(data.ids) ? data.ids.map(String) : [];
            const own = Object.fromEntries(['colour', 'base', 'spacing', 'font', 'leading', 'gradient'].flatMap((k) => (typeof data[k] === 'string' ? [[k, data[k]]] : [])));
            const every = ids.length ? ids : comp.parse(source).clips.map((c) => c.id);
            let after: string;
            if (ids.length || Object.keys(own).length) after = dressSome(source, size, { ids: every, look, motion, ...own });
            else {
              // The whole video: every caption takes the choice, and new captions will too.
              settings = cleanCaptions({ ...used, style: { ...used.style, ...(look !== undefined && { look }), ...(motion !== undefined && { motion }) } });
              if (look !== undefined && settings.style.look !== look) throw new Error('no such caption style');
              await mkdir(join(root, 'production'), { recursive: true });
              await writeFile(join(root, 'production/captions.json'), JSON.stringify(settings, null, 2));
              after = restyle(source, size, settings, await lightCaptions(root));
            }
            if (after === made && index === await readFile(join(root, 'index.html'), 'utf8')) return;
            await put('compositions/captions.html', after);
            known.set('index.html', await readFile(join(root, 'index.html'), 'utf8'));
            const entry = record('compositions/captions.html', made, after, 'you', ids.length ? 'changed a caption’s style' : 'changed the caption style', ['captions']);
            emit({ type: 'change', entry: publicEntry(entry), reload: true });
          });
          return json(res, 200, {});
        }
        const done = await serial(async () => {
          const before = await readFile(join(root, 'index.html'), 'utf8');
          let made = { count: 0, from: [] as string[], notes: [] as string[] };
          if (data.action === 'clear') await clearCaptions(root);
          else if (data.action === 'generate') made = await generateCaptions(root, { source: Array.isArray(data.source) ? data.source.map(String) : undefined, replace: data.replace === true, settings });
          else throw new Error('unknown action');
          const after = await readFile(join(root, 'index.html'), 'utf8');
          const now = ['index.html', ...(await files())];
          for (const f of now) known.set(f, await readFile(join(root, f), 'utf8'));
          for (const f of [...known.keys()]) if (!now.includes(f)) known.delete(f);
          const entry = before !== after ? record('index.html', before, after, 'you', data.action === 'clear' ? 'removed captions' : 'added captions', ['captions']) : undefined;
          emit({ type: 'change', ...(entry && { entry: publicEntry(entry) }), reload: true });
          return made;
        });
        return json(res, 200, done);
      }
      if (path === '/api/face') {
        // Where the speaker's face is in one shot's footage, as a point of its picture: found the same way on every computer.
        const file = String(data.file ?? '');
        if (!known.has(file)) throw new Error('unknown file');
        const source = await readFile(join(root, file), 'utf8');
        const clip = comp.parse(source).clips.find((c) => c.id === String(data.id ?? ''));
        if (!clip?.footage || clip.footage.kind !== 'video') throw new Error('Pick a video shot first.');
        const media = resolve(root, clip.footage.src);
        if (!media.startsWith(resolve(root) + sep) || !existsSync(media)) throw new Error('The footage file is missing.');
        const rate = Number(new RegExp(`id="${clip.id}"[^>]*data-playback-rate="([\\d.]+)"`).exec(source)?.[1]) || 1;
        const from = clip.footage.trim, to = from + Math.max(0.5, clip.duration * rate);
        const { track, speakerIn } = await import('./faces.ts');
        const point = speakerIn(await track(media, { from, to }), 0, to - from) ?? null;
        return json(res, 200, { point: point && { x: Math.round(point.x * 1000) / 1000, y: Math.round(point.y * 1000) / 1000 } });
      }
      if (path === '/api/op') return json(res, 200, await apply(data));
      if (path === '/api/effects') return json(res, 200, await effectAction(data));
      if (path === '/api/undo' || path === '/api/redo') { await step(path === '/api/undo' ? 'undo' : 'redo'); return json(res, 200, {}); }
      if (path === '/api/restore') { await restore(Number(data.n)); return json(res, 200, {}); }
      if (path === '/api/stop') {
        await stopRequests(root);
        if (existsSync(join(channelDir(root), 'crew.db'))) decide(root, { action: 'cancel' });
        // An agent already on the job hears it from the videos folder's queue, the one it waits on.
        if (hosted && (await presence(dirname(root))).state !== 'offline') await ask(dirname(root), { at: 0, element: basename(root), message: `The person pressed Stop on video “${basename(root)}”. Change nothing more in it, and wait for the next job.` });
        emit({ type: 'inbox' });
        return json(res, 200, {});
      }
      if (path === '/api/ask') {
        const message = String(data.message ?? '').trim().slice(0, PROMPT_LIMIT);
        if (!message) throw new Error('empty request');
        const attached = await references(root);
        const asked = { message, element: data.element || undefined, file: data.file || undefined, at: Number(data.at) || 0 };
        // With a crew connected the request goes to one of its members; otherwise it waits in the inbox.
        const sentTo = await request(root, asked);
        if (sentTo === false) {
          await ask(root, { ...asked, ...(attached.length && { references: attached }) });
          if (hosted) await forward(dirname(root), basename(root), message, asked.at, asked.element);
        } else emit({ type: 'inbox' });
        return json(res, 200, { sentTo: sentTo || null });
      }
      if (path === '/api/motion') {
        if (!hosted) throw new Error('Open this project from the homepage to send it to your agent.');
        await queueMotion(dirname(root), basename(root), data, (await library()).length > 0 || (await references(root)).length > 0, await projectStyle(root));
        emit({ type: 'inbox' });
        return json(res, 200, {});
      }
      if (path === '/api/edit') {
        if (!hosted) throw new Error('open this project from the homepage to send it to your agent');
        if (!(await library()).some((f) => f.kind === 'video')) throw new Error('add a video clip to the library first');
        const passes = (Array.isArray(data.passes) ? data.passes : []).filter((p: unknown) => (PASSES as readonly unknown[]).includes(p));
        await queueEdit(dirname(root), basename(root), await projectStyle(root), { brief: String(data.brief ?? '').slice(0, PROMPT_LIMIT), passes });
        emit({ type: 'inbox' });
        return json(res, 200, {});
      }
      if (path === '/api/crew') {
        if (data.action === 'start') await startProduction(root, String(data.brief ?? ''), Array.isArray(data.roles) ? data.roles : undefined);
        else if (data.action === 'revise') await revise(root, String(data.change ?? ''));
        else if (['approve', 'reject', 'release', 'cancel', 'dismiss', 'message'].includes(data.action)) decide(root, data);
        else throw new Error('unknown action');
        emit({ type: 'inbox' });
        return json(res, 200, {});
      }
      if (path === '/api/reference') {
        const folder = join(root, 'references');
        await mkdir(folder, { recursive: true });
        if (data.remove) {
          const found = (await references(root)).find((f) => f === data.remove);
          if (!found) throw new Error('no such reference');
          await unlink(join(root, found));
        } else {
          const note = String(data.note ?? '').trim().slice(0, 4000);
          if (!note) throw new Error('empty note');
          await appendFile(join(folder, 'notes.md'), `- ${note}\n`);
        }
        emit({ type: 'inbox' });
        return json(res, 200, {});
      }
      if (path === '/api/render') { await render(data); return json(res, 200, {}); }
      if (path === '/api/match') {
        if (matching) throw new Error('a match is already being measured');
        matching = true;
        try { return json(res, 200, await measureMatch(root, { shot: data.shot ? String(data.shot) : undefined })); } finally { matching = false; }
      }
      return json(res, 404, { error: 'not found' });
    }
    if (path === '/api/effects' && req.method !== 'POST') return json(res, 200, { profile: await effects.profile(root) });
    if (path === '/api/effects/still') {
      const query = new URL(req.url ?? '', 'http://local').searchParams;
      return json(res, 200, { still: await effects.still(root, Number(query.get('at')) || 0, query.get('cut') === '1') });
    }
    if (path === '/api/effects/world.js') { res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'max-age=86400' }); return res.end(await effects.worldScript()); }
    if (path === '/api/peaks') {
      const src = url.searchParams.get('src') ?? '', file = within(root, src);
      if (!file || !existsSync(file) || !['video', 'audio'].includes(kindOf(file) ?? '')) return json(res, 404, { error: 'not found' });
      // The light copy has the same sound and is quicker to read.
      const data = await peaks(root, (kindOf(file) === 'video' && await proxyFor(root, src)) || file);
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': data.length, 'x-rate': String(PEAK_RATE), 'access-control-expose-headers': 'x-rate', 'cache-control': 'no-store' });
      return void res.end(data);
    }
    if (path === '/api/sheet') {
      const src = url.searchParams.get('src') ?? '', file = within(root, src);
      if (!file || !existsSync(file) || kindOf(file) !== 'video') return json(res, 404, { error: 'not found' });
      // The same file the preview plays, so the sheet matches what is on screen.
      const made = await makeSheet(root, (await proxyFor(root, src)) ?? file);
      const image = await readFile(made.image);
      res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': image.length, 'x-sheet': JSON.stringify(made.info), 'access-control-expose-headers': 'x-sheet', 'cache-control': 'no-store' });
      return void res.end(image);
    }
    if (path === '/api/thumb') {
      const file = within(root, url.searchParams.get('src') ?? '');
      if (!file || !existsSync(file) || !['video', 'image'].includes(kindOf(file) ?? '')) return json(res, 404, { error: 'not found' });
      const light = kindOf(file) === 'video' ? await proxyFor(root, url.searchParams.get('src') ?? '') : null;
      return serve(req, res, await thumbnail(root, light ?? file, Number(url.searchParams.get('t')) || 0));
    }
    if (path.startsWith('/ref/')) {
      const found = (await references(root)).find((f) => f === `references/${path.slice(5)}`);
      return found ? serve(req, res, join(root, found)) : json(res, 404, { error: 'not found' });
    }
    if (path === '/api/match') { try { return json(res, 200, JSON.parse(await readFile(join(root, 'production/match.json'), 'utf8'))); } catch { return json(res, 200, {}); } }
    if (path.startsWith('/match/')) { const file = within(root, `production/match/${path.slice('/match/'.length)}`); return file ? serve(req, res, file) : json(res, 404, { error: 'not found' }); }
    if (path === '/reference.mp4') { const video = await referenceVideo(); return video ? serve(req, res, video) : json(res, 404, {}); }
    if (path === '/comp/sw.js') {
      res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-cache' });
      return void res.end(WORKER);
    }
    if (path.startsWith('/comp/')) {
      const file = within(root, path.slice('/comp/'.length));
      if (!file || !existsSync(file)) return json(res, 404, { error: 'not found' });
      if (path === '/comp/index.html') {
        const page = (await readFile(file, 'utf8')).replace(/<head>/i, (h) => h + (REGISTER)).replace('</body>', '<script src="/hf-runtime.js"></script>' + WINDOW + '</body>');
        res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' });
        return void res.end(page);
      }
      const rel = path.slice('/comp/'.length);
      if (/^compositions\/[^/]+\.html$/.test(rel)) {
        res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' });
        return void res.end(deferFootage(await readFile(file, 'utf8')));
      }
      // Heavy footage plays from its light copy; the original is only read when rendering.
      if (/^assets\/[^/]+\.(mp4|mov|m4v|webm|mkv)$/i.test(rel)) {
        const light = await proxyFor(root, rel);
        if (light) return serve(req, res, light, '.mp4');
        void makeProxy(root, rel, () => emit({ type: 'inbox' }));
      }
      return serve(req, res, file);
    }
    return json(res, 404, { error: 'not found' });
  }

  return {
    handle,
    busy: () => rendering,
    exporting: () => progress,
    close: () => { clearInterval(pulse); watchers.forEach((w) => w.close()); timers.forEach(clearTimeout); listeners.forEach((r) => r.end()); },
  };
}

/** One project on its own port; the homepage (hub.ts) serves many. */
export async function startStudio(directory: string, port = 4500, reference?: string) {
  const studio = await openStudio(directory, reference);
  const server = await listen(port, studio.handle);
  return { url: server.url, close: () => { studio.close(); server.close(); } };
}
