import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { existsSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { FFMPEG, HYPERFRAMES, run } from './exec.ts';
import { cacheRoot } from './models.ts';
import type { Word } from './autocut.ts';
import { advise, parakeetHears, PARAKEET_LANGUAGES, SIZES, spokenCode, WHISPER, type AudioReport, type CaptionSettings, type WhisperModel } from './captionConfig.ts';

export * from './captionConfig.ts';

// ---------- words ----------

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
const tail = (s: string) => /[,.;:!?…]+$/.exec(s)?.[0] ?? '';

export function distance(a: string, b: string) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/** Corrects what was heard to what was meant, keeping the heard timings. Returns the words and a note for each thing it changed. */
export function alignToScript(words: Word[], script: string): { words: Word[]; notes: string[] } {
  const target = script.split(/\s+/).filter((w) => norm(w));
  const heard = words.map((w) => norm(w.text));
  if (!target.length || !words.length) return { words, notes: [] };
  const want = target.map(norm), n = heard.length, m = want.length, gap = 0.7;
  if (n * m > 9_000_000) return { words, notes: ['The script is too long to line up with this take, so it was not used.'] };
  const cost = (i: number, j: number) => (heard[i] === want[j] ? 0 : distance(heard[i], want[j]) / Math.max(heard[i].length, want[j].length, 1));
  const table = Array.from({ length: n + 1 }, () => new Float32Array(m + 1));
  for (let i = 1; i <= n; i++) table[i][0] = i * gap;
  for (let j = 1; j <= m; j++) table[0][j] = j * gap;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) table[i][j] = Math.min(table[i - 1][j - 1] + cost(i - 1, j - 1), table[i - 1][j] + gap, table[i][j - 1] + gap);
  const pairs: { i: number; j: number; d: number }[] = [];
  for (let i = n, j = m; i > 0 && j > 0;) {
    const d = cost(i - 1, j - 1);
    if (Math.abs(table[i][j] - (table[i - 1][j - 1] + d)) < 1e-4) { pairs.unshift({ i: i - 1, j: j - 1, d }); i--; j--; }
    else if (Math.abs(table[i][j] - (table[i - 1][j] + gap)) < 1e-4) i--;
    else j--;
  }
  const exact = (k: number) => pairs[k]?.d === 0;
  const accepted = pairs.filter((p, k) => p.d <= 0.5 || (exact(k - 1) && exact(k + 1)));
  if (accepted.length < n * 0.5) return { words, notes: ['The script did not match what was said, so it was not used.'] };
  // Between two settled words, a few heard words that sound like a few meant words ("Solio" for "So Leo") become the meant words.
  const out: Word[] = [];
  let changed = 0, previous = { i: -1, j: -1 };
  for (const next of [...accepted, { i: n, j: m }]) {
    const heardGap = words.slice(previous.i + 1, next.i), meant = target.slice(previous.j + 1, next.j);
    const joined = meant.join(' ');
    if (heardGap.length && meant.length && heardGap.length <= 3 && meant.length <= 4 && distance(heardGap.map((w) => norm(w.text)).join(''), norm(joined)) / Math.max(norm(joined).length, 1) <= 0.4) {
      if (heardGap.map((w) => w.text).join(' ') !== joined) changed++;
      // The heard time is shared out by length, so each meant word keeps its own place in the captions.
      const from = heardGap[0].start, span = heardGap.at(-1)!.end - from, total = meant.reduce((k, w) => k + w.length, 0);
      let at = from;
      for (const w of meant) { const end = at + (span * w.length) / total; out.push({ text: w, start: at, end }); at = end; }
    } else out.push(...heardGap.map((w) => ({ ...w })));
    if (next.i < n) {
      const word = { ...words[next.i] };
      if (word.text !== target[next.j]) { word.text = target[next.j]; changed++; }
      out.push(word);
    }
    previous = next;
  }
  return { words: out, notes: changed ? [`Script: ${changed} word${changed === 1 ? '' : 's'} corrected to your script.`] : [] };
}

/** Respells names and terms the recogniser got close but not right, and joins words it split ("grok bot" to "Grokbot"). */
export function applyWords(words: Word[], list: string): { words: Word[]; notes: string[] } {
  const terms = [...new Set(list.split(/[\n,;]+/).map((t) => t.trim()).filter((t) => t.length >= 2 && t.length <= 60))].slice(0, 200).map((term) => ({ term, key: norm(term) })).filter((t) => t.key);
  if (!terms.length) return { words, notes: [] };
  const out: Word[] = [], notes: string[] = [];
  for (let i = 0; i < words.length;) {
    let best: { term: string; size: number; edits: number } | undefined;
    for (const { term, key } of terms) {
      const allowed = key.length <= 3 ? 0 : key.length <= 6 ? 1 : 2;
      for (let size = 1; size <= 3 && i + size <= words.length; size++) {
        const heard = norm(words.slice(i, i + size).map((w) => w.text).join(''));
        if (!heard || Math.abs(heard.length - key.length) > allowed) continue;
        const edits = distance(heard, key);
        if (edits <= allowed && (!best || edits < best.edits || (edits === best.edits && size < best.size))) best = { term, size, edits };
      }
    }
    if (!best) { out.push(words[i]); i++; continue; }
    const group = words.slice(i, i + best.size), text = best.term + tail(group.at(-1)!.text);
    if (best.size > 1 || group[0].text !== text) notes.push(`${group.map((w) => w.text).join(' ')} → ${text}`);
    out.push({ text, start: group[0].start, end: group.at(-1)!.end });
    i += best.size;
  }
  return { words: out, notes: notes.length ? [`Spelling: ${[...new Set(notes)].slice(0, 12).join(', ')}${notes.length > 12 ? ', …' : ''}`] : [] };
}

// ---------- models ----------

export interface Installing { engine: string; state: 'running' | 'failed'; error?: string; done?: number; total?: number }
export interface Engines {
  /** `unsupported` says why Parakeet cannot run on this computer at all, so the app offers Whisper instead. */
  parakeet: { installed: boolean; size: number; unsupported?: string };
  whisper: { model: WhisperModel; installed: boolean; size: number }[];
  /** The whisper.cpp program the models run in. `command` is how to get it by hand when it cannot be installed from here. */
  runtime?: { installed: boolean; canInstall: boolean; command: string };
  installing?: Installing | null;
}

let installing: Installing | null = null;
let stop: AbortController | null = null;

async function listed(): Promise<{ engine: string; installed: boolean; path: string }[]> {
  try {
    return JSON.parse((await run(process.execPath, [HYPERFRAMES, 'models', 'list', '--json'])).toString()).models;
  } catch { return []; }
}

const EXE = process.platform === 'win32' ? '.exe' : '';
/** A program on PATH. Windows also finds the .cmd and .exe forms, as its shell does. */
const onPath = (name: string, kinds = process.platform === 'win32' ? ['.exe', '.cmd'] : ['']) => [...(process.env.PATH ?? '').split(delimiter).filter(Boolean), ...(process.platform === 'win32' ? [] : ['/opt/homebrew/bin', '/usr/local/bin'])]
  .flatMap((dir) => kinds.map((kind) => join(dir, `${name}${kind}`))).find((file) => existsSync(file));

/** The computers Parakeet's engine (sherpa-onnx) is built for, as HyperFrames lists them. */
const PARAKEET_TARGETS = ['darwin-arm64', 'darwin-x64', 'linux-x64', 'linux-arm64', 'win32-x64', 'win32-ia32'];
export function parakeetUnsupported(platform = process.platform, arch = process.arch) {
  const target = `${platform}-${arch}`;
  if (PARAKEET_TARGETS.includes(target)) return undefined;
  return platform === 'win32' && arch === 'arm64' ? 'Parakeet is not built for Windows on ARM yet. Use Whisper, which the app can install for this computer.' : `Parakeet is not built for ${target}. Use Whisper.`;
}

/** The Microsoft C++ runtime that the Windows speech engines are built against. Missing on some fresh or trimmed installs. */
const msvcMissing = () => process.platform === 'win32' && !['vcruntime140.dll', 'msvcp140.dll'].every((dll) => existsSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', dll)));
const MSVC = 'Install the Microsoft Visual C++ Redistributable (x64) from https://aka.ms/vs/17/release/vc_redist.x64.exe, then restart OpenVibeCut and try again.';

/**
 * Turns a failed install's raw output into what happened and what the person can do. Most failures on Windows are one
 * of these: no npm, the C++ runtime missing, a proxy or firewall, or antivirus holding the files.
 */
export function explainInstallError(raw: string, platform = process.platform) {
  const text = raw.replace(/\x1b\[[0-9;]*m/g, '').replace(/\s+/g, ' ').trim();
  const reason = text.length > 600 ? `${text.slice(0, 600)}…` : text || 'the installer stopped without saying why';
  const fix =
    /npm(\.cmd)?['"]? is not recognized|spawn npm|npm: (command )?not found|ENOENT.*npm/i.test(text) ? 'Parakeet needs npm to fetch its speech engine. Install Node.js from https://nodejs.org (npm comes with it), restart OpenVibeCut, and try again. Or choose Whisper in Settings.'
    : platform === 'win32' && /specified module could not be found|still does not load|dlopen|\.node\b.*(not|fail)|ERR_DLOPEN_FAILED/i.test(text) ? MSVC
    : /UNABLE_TO_GET_ISSUER_CERT|SELF_SIGNED_CERT|CERT_|certificate/i.test(text) ? 'A network filter (often a company proxy or antivirus HTTPS scanning) is replacing the download\'s certificate. Set NODE_EXTRA_CA_CERTS to your company\'s certificate file, or try on another network.'
    : /ENOTFOUND|ETIMEDOUT|EAI_AGAIN|ECONNRESET|ECONNREFUSED|fetch failed|network|socket hang up|proxy|\b40[37]\b|\b5\d\d\b/i.test(text) ? 'The download could not reach huggingface.co or registry.npmjs.org. Check the connection; behind a company proxy set HTTPS_PROXY, or try another network.'
    : /EPERM|EBUSY|EACCES|operation not permitted|resource busy|access is denied/i.test(text) ? `Another program is holding the model folder${platform === 'win32' ? ' (often antivirus or OneDrive)' : ''}. Allow OpenVibeCut's folder ${cacheRoot()} in your antivirus, or move the models elsewhere in Settings, then try again.`
    : /ENOSPC|no space/i.test(text) ? 'The disk is full. Free about 1 GB, or move the models to another drive in Settings.'
    : /sha256|did not match/i.test(text) ? 'The download arrived damaged. Try again; if it keeps happening, something on the network is changing the file.'
    : '';
  return fix ? `${reason} — ${fix}` : reason;
}

/** HyperFrames' own `--json` answer: the last line that parses. Its error message keeps every line the plain output cuts off. */
export function jsonAnswer(out: string): { ok?: boolean; error?: { message?: string } } | undefined {
  for (const line of out.split('\n').reverse()) { try { const j = JSON.parse(line.trim()); if (j && typeof j === 'object') return j; } catch { /* not this line */ } }
  return undefined;
}

/**
 * PATH with this Node's own folder first. npm sits beside node (npm.cmd on Windows), and an app started from a shortcut
 * or a service often has a PATH without it, which makes HyperFrames' "npm install" of the Parakeet engine fail.
 */
export function envWithNode(env: NodeJS.ProcessEnv = process.env, node = process.execPath): NodeJS.ProcessEnv {
  // Windows spells it Path and treats names without case: drop every spelling, then set one.
  const key = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'PATH';
  const rest = Object.fromEntries(Object.entries(env).filter(([k]) => k.toLowerCase() !== 'path'));
  return { ...rest, [key]: [dirname(node), env[key] ?? ''].filter(Boolean).join(delimiter) };
}

/** Runs a HyperFrames command with --json, failing with its own full message. */
function hyperframesJson(args: string[], signal: AbortSignal) {
  return new Promise<void>((done, fail) => {
    const child = spawn(process.execPath, [HYPERFRAMES, ...args, '--json'], { signal, windowsHide: true, env: { ...envWithNode(), DO_NOT_TRACK: '1', HYPERFRAMES_NO_TELEMETRY: '1', ...((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY ? { NODE_USE_ENV_PROXY: '1' } : {}) } });
    let out = '', errors = '';
    child.stdout.on('data', (d) => { out = (out + d).slice(-20000); });
    child.stderr.on('data', (d) => { errors = (errors + d).slice(-4000); });
    child.on('error', fail);
    child.on('close', (code) => {
      const answer = jsonAnswer(out);
      if (code === 0 && answer?.ok !== false) return done();
      fail(new Error(answer?.error?.message ?? (errors.trim() || `the installer exited with code ${code}`)));
    });
  });
}

/** Looks where HyperFrames looks for whisper.cpp. */
const whisperBuild = () => join(cacheRoot(), 'whisper', 'whisper.cpp', 'build');
function runtime() {
  const given = process.env.HYPERFRAMES_WHISPER_PATH, built = whisperBuild();
  const installed = !!(given && existsSync(given)) || !!onPath('whisper-cli', [EXE]) || ['bin/Release/whisper-cli', 'bin/whisper-cli', 'whisper-cli'].some((f) => existsSync(join(built, `${f}${EXE}`)));
  const prebuilt = WHISPER_BUILDS[`${process.platform}-${process.arch}`];
  const command = process.platform === 'darwin' ? 'brew install whisper-cpp'
    : process.platform === 'win32' ? 'Unzip whisper-bin-x64.zip from github.com/ggml-org/whisper.cpp/releases, then set HYPERFRAMES_WHISPER_PATH to its whisper-cli.exe'
    : 'See github.com/ggml-org/whisper.cpp#building';
  return { installed, canInstall: !!prebuilt || (process.platform === 'darwin' && !!onPath('brew')), command };
}

/**
 * whisper.cpp's own prebuilt Windows programs, pinned to one release by size and SHA-256, so Windows needs no compiler
 * and no manual unzip. Other systems use Homebrew or a build, as before.
 */
const WHISPER_RELEASE = 'b5130';
const WHISPER_BUILDS: Record<string, [file: string, bytes: number, sha256: string]> = {
  'win32-x64': ['whisper-bin-x64.zip', 8573270, 'f9ec6c52a2e949b62ab51fa21d0d497958f9e41c3010c157c4e42932d5316f3c'],
  'win32-arm64': ['whisper-bin-win-cpu-arm64.zip', 4361895, '799543b926ab5b6c2d60cab269a2092e0ae8d27820e9e15429e59de3699546fc'],
};

/** Finds a file by name anywhere under a folder. */
async function findFile(dir: string, name: string): Promise<string | undefined> {
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const path = join(dir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === name.toLowerCase()) return path;
    if (entry.isDirectory()) { const found = await findFile(path, name); if (found) return found; }
  }
  return undefined;
}

/** Downloads a file whole, checking its size and SHA-256 before it takes its name. */
async function download(url: string, file: string, bytes: number, sha: string, engine: string, signal: AbortSignal) {
  const part = `${file}.part`;
  await mkdir(dirname(file), { recursive: true });
  try {
    const response = await fetch(url, { signal });
    if (!response.ok || !response.body) throw new Error(`the download site answered ${response.status}`);
    const hash = createHash('sha256');
    let done = 0;
    await pipeline(Readable.fromWeb(response.body as never), async function* (chunks: AsyncIterable<Buffer>) {
      for await (const chunk of chunks) { hash.update(chunk); done += chunk.length; installing = { engine, state: 'running', done, total: bytes }; yield chunk; }
    }, createWriteStream(part), { signal });
    if (done !== bytes || hash.digest('hex') !== sha) throw new Error('the file arrived damaged (sha256 did not match), so it was thrown away. Try again.');
    await rename(part, file);
  } finally { await rm(part, { force: true }); }
}

/** Puts whisper.cpp's prebuilt program where HyperFrames looks for it (build/bin/Release/whisper-cli.exe). */
async function installWhisperBuild(signal: AbortSignal) {
  const pinned = WHISPER_BUILDS[`${process.platform}-${process.arch}`];
  if (!pinned) throw new Error(`install it yourself: ${runtime().command}`);
  const [name, bytes, sha] = pinned;
  const build = whisperBuild(), staging = `${build}.unpack-${process.pid}`, archive = join(dirname(build), name);
  await rm(staging, { recursive: true, force: true });
  try {
    await download(`https://github.com/ggml-org/whisper.cpp/releases/download/${WHISPER_RELEASE}/${name}`, archive, bytes, sha, 'whisper-runtime', signal);
    await mkdir(staging, { recursive: true });
    // Windows 10 and 11 ship tar.exe, which opens zip files; PowerShell's Expand-Archive is the fallback.
    const windowsTar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
    await run(existsSync(windowsTar) ? windowsTar : 'tar', ['-xf', archive, '-C', staging], undefined, signal)
      .catch(() => run('powershell.exe', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${archive.replaceAll("'", "''")}' -DestinationPath '${staging.replaceAll("'", "''")}' -Force`], undefined, signal));
    const cli = await findFile(staging, `whisper-cli${EXE}`);
    if (!cli) throw new Error(`${name} did not contain whisper-cli`);
    // The program and the libraries beside it move together.
    const target = join(build, 'bin', 'Release');
    await rm(target, { recursive: true, force: true });
    await mkdir(dirname(target), { recursive: true });
    await rename(dirname(cli), target);
    await run(join(target, `whisper-cli${EXE}`), ['--help'], undefined, signal).catch((error: Error) => {
      throw new Error(`whisper-cli was installed but does not start (${error.message.slice(0, 200)})${msvcMissing() ? `. ${MSVC}` : ''}`);
    });
  } finally {
    await rm(staging, { recursive: true, force: true });
    await rm(archive, { force: true });
  }
}

/** Bytes of Parakeet on disk so far, for the progress bar: HyperFrames downloads into this folder and reports nothing while it runs. */
async function parakeetProgress() {
  if (installing?.engine !== 'parakeet' || installing.state !== 'running') return;
  const { bytesOf } = await import('./models.ts');
  const done = await bytesOf(join(cacheRoot(), 'parakeet')).catch(() => 0);
  installing = { ...installing, done: Math.min(done, SIZES.parakeet * 1e6), total: SIZES.parakeet * 1e6 };
}

export async function engines(): Promise<Engines> {
  await parakeetProgress();
  const found = await listed();
  const parakeet = found.find((m) => m.engine === 'parakeet');
  const dir = found.find((m) => m.engine === 'whisper')?.path ? dirname(found.find((m) => m.engine === 'whisper')!.path) : whisperFolder();
  const unsupported = parakeetUnsupported();
  return {
    parakeet: { installed: !unsupported && !!parakeet?.installed, size: SIZES.parakeet, ...(unsupported && { unsupported }) },
    whisper: WHISPER.map((model) => ({ model, installed: existsSync(join(dir, `ggml-${model}.bin`)), size: SIZES[model] })),
    runtime: runtime(),
    installing,
  };
}

const whisperFolder = () => join(cacheRoot(), 'whisper', 'models');

/** The exact files HyperFrames expects, as it pins them: size in bytes and SHA-256. */
const REVISION = '5359861c739e955e79d9a303bcbc70fb988958b1';
const PINNED: Record<WhisperModel, [number, string]> = {
  'tiny.en': [77704715, '921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f'],
  'base.en': [147964211, 'a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002'],
  'small.en': [487614201, 'c6138d6d58ecc8322097e0f987c32f1be8bb0a18532a3f88f734d1bbf9c41e5d'],
  'medium.en': [1533774781, 'cc37e93478338ec7700281a7ac30a10128929eb8f427dda2e865faa8f6da4356'],
  small: [487601967, '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b'],
  medium: [1533763059, '6c14d5adee5f86394037b4e4e8b59f1673b6cee10e3cf0b11bbdbee79c156208'],
  'large-v3-turbo': [1624555275, '1fc70f774d38eb169993ac391eea357ef47c88757ef72ee5943879b7e8e2bc69'],
  'large-v3': [3095033483, '64d182b440b98d5203c4f9bd541544d84c605196c4f7b845dfa11fb23594d1e2'],
};

/** Fetches one model, counting as it goes. It only takes its name once its size and checksum are right. */
function fetchModel(model: WhisperModel, signal: AbortSignal) {
  const [size, sha] = PINNED[model];
  return download(`https://huggingface.co/ggerganov/whisper.cpp/resolve/${REVISION}/ggml-${model}.bin`, join(whisperFolder(), `ggml-${model}.bin`), size, sha, model, signal);
}

/** Checks what Parakeet needs before a 640 MB download starts, so a missing piece is named up front, not after it. */
async function installParakeet(signal: AbortSignal) {
  const unsupported = parakeetUnsupported();
  if (unsupported) throw new Error(unsupported);
  if (msvcMissing()) throw new Error(`the Microsoft C++ runtime is missing — ${MSVC}`);
  await hyperframesJson(['models', 'install', 'parakeet'], signal);
}

/** Downloads one thing the recogniser needs, only when asked. The page polls `engines()` for progress. */
export function install(engine: unknown) {
  const model = (WHISPER as readonly string[]).includes(engine as string) ? (engine as WhisperModel) : null;
  if (engine !== 'parakeet' && engine !== 'whisper-runtime' && !model) throw new Error('nothing by that name can be installed');
  if (installing?.state === 'running') throw new Error('a download is already running');
  const name = String(engine), control = new AbortController();
  stop = control;
  installing = { engine: name, state: 'running' };
  const work: Promise<unknown> = model ? fetchModel(model, control.signal)
    : name === 'parakeet' ? installParakeet(control.signal)
    : WHISPER_BUILDS[`${process.platform}-${process.arch}`] ? installWhisperBuild(control.signal)
    : runtime().canInstall ? run(onPath('brew')!, ['install', 'whisper-cpp'], undefined, control.signal)
    : Promise.reject(new Error(`install it yourself: ${runtime().command}`));
  work.then(() => { installing = null; })
    .catch((error: Error) => {
      if (control.signal.aborted) { installing = null; return; }
      const message = explainInstallError(error.message);
      installing = { engine: name, state: 'failed', error: message };
      // The full reason, for a bug report: the page shows the short form.
      console.error(`[install ${name}] ${error.message}`);
    });
}

export const cancelInstall = () => stop?.abort();

export interface Plan { engine: 'parakeet' | 'whisper'; model?: WhisperModel }

/** Which recogniser will run, or why it cannot. Never starts a download on its own. */
export function plan(s: CaptionSettings, have: Engines): Plan {
  const spoken = parakeetHears(s.language) && !have.parakeet.unsupported;
  const english = s.language === 'en' || s.language === 'auto';
  const whisper = (): Plan => {
    // `.en` models only know English.
    // An English-only choice cannot hear another language; turbo is the one that does Indian languages justice at a sensible size.
    const model: WhisperModel = !english && s.whisperModel.endsWith('.en') ? 'large-v3-turbo' : s.whisperModel;
    if (have.runtime && !have.runtime.installed) throw new Error('Whisper is not installed on this computer yet. Install it in Settings, under Language and speech.');
    const here = have.whisper.find((w) => w.model === model);
    if (!here?.installed && !s.allowDownload) throw new Error(`The Whisper ${model} model is not on this computer (${here?.size ?? '?'} MB). Allow the download in caption settings, or choose a model that is installed.`);
    return { engine: 'whisper', model };
  };
  if (s.engine === 'whisper') return whisper();
  if (s.engine === 'parakeet') {
    if (have.parakeet.unsupported) throw new Error(have.parakeet.unsupported);
    if (!spoken) throw new Error(`Parakeet does not cover "${s.language}". Choose Whisper for this language.`);
    if (!have.parakeet.installed) throw new Error(`The Parakeet model is not on this computer (${SIZES.parakeet} MB). Install it in caption settings first.`);
    return { engine: 'parakeet' };
  }
  return spoken && have.parakeet.installed ? { engine: 'parakeet' } : whisper();
}

const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-6));

/** Listens to a file's sound with ffmpeg and says what is wrong with it. Nothing is changed. */
export async function measure(file: string): Promise<AudioReport> {
  const pcm = await run(FFMPEG, ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-']).catch(() => { throw new Error('this file has no sound that can be read'); });
  const samples = new Int16Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + (pcm.byteLength & ~1)));
  const hop = 320, levels: number[] = [];
  let peak = 0, clipped = 0;
  for (let i = 0; i + hop <= samples.length; i += hop) {
    let sum = 0;
    for (let j = i; j < i + hop; j++) { const v = samples[j] / 32768; sum += v * v; const a = Math.abs(v); if (a > peak) peak = a; if (a >= 0.99) clipped++; }
    levels.push(db(Math.sqrt(sum / hop)));
  }
  if (levels.length < 50) throw new Error('that sound is too short to check');
  const sorted = levels.sort((a, b) => a - b), at = (p: number) => sorted[Math.floor((sorted.length - 1) * p)];
  return advise({ floor: at(0.1), speech: at(0.9), peak: db(peak), clipped: clipped / (levels.length * hop) });
}
