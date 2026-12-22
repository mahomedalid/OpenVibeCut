import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

// Plain files carry messages between the editor and whichever agent the user runs in their terminal.
export const channelDir = (root: string) => join(resolve(root), '.studio');
export interface Note { by?: string; time: number; message: string; element?: string; agent?: string; model?: string }
export interface Request { time: number; message: string; element?: string; file?: string; at: number; references?: string[] }

async function lines<T>(file: string): Promise<T[]> {
  const text = await readFile(file, 'utf8').catch(() => '');
  return text.split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l) as T]; } catch { return []; } });
}
async function append(root: string, name: string, value: unknown) {
  await mkdir(channelDir(root), { recursive: true });
  await appendFile(join(channelDir(root), name), JSON.stringify(value) + '\n');
}

/** Every edit the studio sees, kept on disk so agents can catch up later. */
export interface Change { agent?: string; time: number; who: string; file: string; ids: string[]; what: string }
export const changes = (root: string) => lines<Change>(join(channelDir(root), 'journal.jsonl'));
export const journal = (root: string, change: Omit<Change, 'time'>) => append(root, 'journal.jsonl', { time: Date.now(), ...change });

export const notes = (root: string) => lines<Note>(join(channelDir(root), 'log.jsonl'));
export const requests = (root: string) => lines<Request>(join(channelDir(root), 'inbox.jsonl'));
export const ask = (root: string, request: Omit<Request, 'time'>) => append(root, 'inbox.jsonl', { time: Date.now(), ...request });
export const readCount = async (root: string) => Number(await readFile(join(channelDir(root), 'inbox.read'), 'utf8').catch(() => '0'));

/** The person's Stop button: what was asked up to now is dropped, and reports are refused until they ask again. */
export const stopped = async (root: string): Promise<{ at: number; count: number } | null> => readFile(join(channelDir(root), 'stopped'), 'utf8').then((t) => JSON.parse(t) as { at: number; count: number }, () => null);
export async function stopRequests(root: string) {
  const count = (await requests(root)).length;
  await mkdir(channelDir(root), { recursive: true });
  await writeFile(join(channelDir(root), 'stopped'), JSON.stringify({ at: Date.now(), count }));
  await writeFile(join(channelDir(root), 'inbox.read'), String(count));
  await setPresence(root, {}, { state: 'offline', task: undefined, step: undefined });
}
const isStopped = async (root: string) => { const s = await stopped(root); return !!s && (await requests(root)).length <= s.count; };

/** A job in the videos folder's queue names its video, whose Stop button cancels it. */
async function cancelled(root: string, r: Request) {
  const s = await stopped(r.file === 'project' && r.element && /^[\w-]+$/.test(r.element) ? join(root, r.element) : root);
  return !!s && r.time <= s.at;
}

/** Who is on the other end. Names come from the agent itself, so they are labels, not proof. */
export interface Identity { agent?: string; model?: string; by?: string }
export interface Presence extends Identity { state: 'offline' | 'listening' | 'working' | 'quiet'; task?: string; element?: string; step?: string; since: number; seen: number }
const OFFLINE: Presence = { state: 'offline', since: 0, seen: 0 };

export function detectAgent(env: Record<string, string | undefined> = process.env): Identity {
  const agent = env.OPENVIBECUT_AGENT ?? (
    env.CLAUDECODE ? 'Claude Code'
      : env.CODEX_THREAD_ID || env.CODEX_SANDBOX || env.CODEX_SANDBOX_NETWORK_DISABLED ? 'Codex'
        : env.GITHUB_COPILOT || env.GITHUB_COPILOT_AGENT || env.VSCODE_COPILOT_CHAT ? 'GitHub Copilot'
          : env.OPENCODE ? 'OpenCode'
            : undefined
  );
  return { agent, model: env.OPENVIBECUT_MODEL ?? env.ANTHROPIC_MODEL };
}

const presenceFile = (root: string) => join(channelDir(root), 'presence.json');
const stored = async (root: string): Promise<Presence> => { try { return JSON.parse(await readFile(presenceFile(root), 'utf8')) as Presence; } catch { return OFFLINE; } };

/** Listening goes stale within seconds; work may think for a long while between steps. */
export async function presence(root: string, now = Date.now()): Promise<Presence> {
  const p = await stored(root);
  if (p.state === 'listening' && now - p.seen > 4000) return { ...p, state: 'offline' };
  if (p.state === 'working' && now - p.seen > 600_000) return { ...p, state: 'quiet' };
  return p;
}

/** A video's presence, closed once the agent has gone back to waiting at the projects folder, whether or not it said "done". */
export async function projectPresence(root: string): Promise<Presence> {
  const p = await presence(root);
  if (p.state !== 'working') return p;
  const desk = await presence(dirname(resolve(root)));
  return desk.state !== 'working' && desk.since > p.seen ? { ...p, state: 'offline', step: undefined } : p;
}

async function setPresence(root: string, who: Identity, change: Partial<Presence> & { state: Presence['state'] }) {
  const old = await stored(root), now = Date.now();
  const agent = who.agent ?? old.agent;
  // A model name belongs to the agent that gave it.
  const model = who.model ?? (agent === old.agent ? old.model : undefined);
  const keep = old.state === change.state ? old : { ...OFFLINE, since: now };
  await mkdir(channelDir(root), { recursive: true });
  await writeFile(presenceFile(root), JSON.stringify({ ...keep, ...change, agent, model, seen: now }));
}

/** A step report from the agent. A message starting with "done" ends the task. */
export async function say(root: string, message: string, element?: string, who: Identity = {}) {
  if (await isStopped(root)) return false;
  const done = /^done\b/i.test(message);
  await setPresence(root, who, done ? { state: 'offline', task: undefined, step: undefined } : { state: 'working', step: message, ...(element && { element }) });
  const { agent, model } = await stored(root);
  await append(root, 'log.jsonl', { time: Date.now(), message, element, agent, model, by: who.by });
  return true;
}

/** Only one process may mark requests as taken at a time. */
async function locked<T>(root: string, work: () => Promise<T>): Promise<T> {
  const lock = join(channelDir(root), 'inbox.lock');
  for (;;) {
    try { await writeFile(lock, '', { flag: 'wx' }); break; }
    catch {
      const age = Date.now() - (await stat(lock).catch(() => null))?.mtimeMs!;
      if (age > 5000) await unlink(lock).catch(() => {});
      await sleep(20);
    }
  }
  try { return await work(); } finally { await unlink(lock).catch(() => {}); }
}

/** Returns requests the agent has not seen yet, optionally waiting for the first one. */
export async function takeRequests(root: string, waitSeconds = 0, who: Identity = {}, more?: () => Promise<Request[]>): Promise<Request[]> {
  if (!existsSync(resolve(root))) throw new Error(`no such project: ${root}`);
  const until = Date.now() + waitSeconds * 1000;
  await mkdir(channelDir(root), { recursive: true });
  for (;;) {
    if (waitSeconds) await setPresence(root, who, { state: 'listening' });
    const found = await locked(root, async () => {
      const all = await requests(root), seen = await readCount(root);
      if (all.length > seen) await writeFile(join(channelDir(root), 'inbox.read'), String(all.length));
      const fresh: Request[] = [];
      for (const r of all.slice(seen)) if (!await cancelled(root, r)) fresh.push(r);
      return fresh;
    });
    // Only ask for more when the inbox is empty, so nothing taken is ever dropped.
    if (!found.length && more) found.push(...await more());
    if (found.length) {
      await setPresence(root, who, { state: 'working', task: found.map((r) => r.message).join('; '), element: found.at(-1)!.element, step: undefined });
      return found;
    }
    if (Date.now() >= until) { if (waitSeconds) await setPresence(root, who, { state: 'offline' }); return []; }
    await sleep(500);
  }
}
