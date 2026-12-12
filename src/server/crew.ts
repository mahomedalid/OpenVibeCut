import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync } from 'node:fs';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';
import { changes, channelDir, notes, presence, requests, takeRequests, type Identity, type Presence, type Request } from './channel.ts';
import { nameOf, seatOf } from './names.ts';
import { mentions, namesOf, route, type Seat } from './routing.ts';
import { skillNotes } from './skillNotes.ts';
import { PROMPT_LIMIT } from '../core/limits.ts';

// A production crew: several of the user's own agents share one task board. SQLite makes claiming atomic.
export const ROLES = ['writer', 'director', 'builder', 'editor', 'critic'] as const;
export type Role = (typeof ROLES)[number];
export type Status = 'open' | 'working' | 'review' | 'done' | 'cancelled';
export interface Task { id: number; role: Role; title: string; brief: string; files: string[]; depends: number[]; status: Status; assignee: string | null; summary: string; notes: string; gate: boolean; rounds: number; updated: number; target: string | null; request: boolean; created: number }
export interface Member { inbox: boolean; id: string; role: string; roles: Role[]; agent: string; model: string; seen: number; online: boolean; task: number | null }
export interface Message { id: number; sender: string; recipient: string; text: string; time: number }
export interface Activity { name?: string; time: number; who: string; to?: string; kind: 'message' | 'task' | 'edit' | 'note'; text: string }
export interface Crew { activity: Activity[]; documents: { name: string; text: string }[]; references: string[]; brief: string; tasks: (Task & { ready: boolean; document?: string })[]; members: Member[]; messages: Message[] }

const MAX_ROUNDS = 3;
const DOCUMENTS: Partial<Record<Role, string>> = { writer: 'production/script.md', director: 'production/direction.md', critic: 'production/review.md' };

export const SKILL = fileURLToPath(new URL('../../skills/pro-editor/SKILL.md', import.meta.url));
const CRAFT = ` Edit like a professional: read ${SKILL} and the references it points to, and production/shotlist.md or production/reverse.md if present.`;

export const GUIDES: Record<Role, string> = {
  writer: 'Write production/script.md: audience, one message, then a table of scenes with time range, on-screen words and sound. Match the video length in index.html. No scene files.' + CRAFT,
  director: 'Read the script. Write production/direction.md: look, colour, type, motion, and per scene what changes. Then split the work into builder tasks with `add`, one per scene file, so builders can work in parallel. Add them BEFORE you finish.' + CRAFT,
  builder: 'Build only the files listed in your task, following the brief, plus the script and direction if they exist. Snapshot your scene and compare before finishing. Follow AGENTS.md.' + CRAFT,
  editor: 'You are the default agent. If the task is titled "Make the video", build the whole video from the brief. You have all scene files. If the task is titled "Apply your changes", do exactly what its brief asks and nothing else. Otherwise fix timing, cuts, overlaps and the soundtrack across the whole video. Run lint.' + CRAFT,
  critic: 'Snapshot key times and compare with the script, direction and reference. Write production/review.md. Use `back` on a finished task that needs rework, saying exactly what is wrong. Finish when it passes.' + CRAFT,
};

const REQUEST_GUIDE = 'The person asked for exactly this. Do it and nothing else, only in your task files. If it is unclear, ask with `msg --to person`. Finish with one line saying what changed.' + CRAFT;

const SCHEMA = `
PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT, title TEXT, brief TEXT, files TEXT, depends TEXT, status TEXT, assignee TEXT, summary TEXT DEFAULT '', notes TEXT DEFAULT '', gate INTEGER DEFAULT 0, rounds INTEGER DEFAULT 0, updated INTEGER, target TEXT, request INTEGER DEFAULT 0, created INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, role TEXT, agent TEXT, model TEXT, seen INTEGER, waiting INTEGER DEFAULT 0, gone INTEGER DEFAULT 0, read INTEGER DEFAULT 0, inbox INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, who TEXT, recipient TEXT, text TEXT, time INTEGER);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, sender TEXT, recipient TEXT, text TEXT, time INTEGER, seen TEXT DEFAULT '[]');
`;

const toTask = (r: any): Task => ({ ...r, files: JSON.parse(r.files), depends: JSON.parse(r.depends), gate: !!r.gate, request: !!r.request });

function using<T>(root: string, work: (db: DatabaseSync) => T): T {
  if (!existsSync(resolve(root))) throw new Error(`no such project: ${root}`);
  mkdirSync(channelDir(root), { recursive: true });
  const db = new DatabaseSync(join(channelDir(root), 'crew.db'));
  try {
    db.exec(SCHEMA);
    for (const column of ['gone', 'read', 'inbox']) if (!db.prepare("SELECT 1 FROM pragma_table_info('members') WHERE name = ?").get(column)) db.exec(`ALTER TABLE members ADD COLUMN ${column} INTEGER DEFAULT 0`);
    for (const [column, type] of [['target', 'TEXT'], ['request', 'INTEGER DEFAULT 0'], ['created', 'INTEGER DEFAULT 0']]) if (!db.prepare("SELECT 1 FROM pragma_table_info('tasks') WHERE name = ?").get(column)) db.exec(`ALTER TABLE tasks ADD COLUMN ${column} ${type}`);
    return work(db);
  } finally { db.close(); }
}
/** One writer at a time across every process, so two agents can never take the same task. */
const atomic = <T>(root: string, work: (db: DatabaseSync) => T) => using(root, (db) => {
  db.exec('BEGIN IMMEDIATE');
  try { const result = work(db); db.exec('COMMIT'); return result; } catch (e) { db.exec('ROLLBACK'); throw e; }
});

const all = (db: DatabaseSync) => db.prepare('SELECT * FROM tasks ORDER BY id').all().map(toTask);
function get(db: DatabaseSync, id: number) {
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!row) throw new Error(`no task ${id}`);
  return toTask(row);
}
function set(db: DatabaseSync, id: number, change: Partial<Record<'status' | 'assignee' | 'summary' | 'notes' | 'rounds' | 'depends', string | number | null>>) {
  const keys = Object.keys(change);
  db.prepare(`UPDATE tasks SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated = ? WHERE id = ?`).run(...Object.values(change), Date.now(), id);
}
function insert(db: DatabaseSync, t: { role: Role; title: string; brief: string; files: string[]; depends: number[]; gate?: boolean }) {
  return Number(db.prepare('INSERT INTO tasks (role, title, brief, files, depends, status, gate, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(t.role, t.title, t.brief, JSON.stringify(t.files), JSON.stringify(t.depends), 'open', t.gate ? 1 : 0, Date.now()).lastInsertRowid);
}
const rolesOf = (m: { role: string }) => m.role.split(',') as Role[];
function member(db: DatabaseSync, id: string) {
  const row = db.prepare('SELECT * FROM members WHERE id = ?').get(id) as unknown as Member | undefined;
  if (!row) throw new Error(`unknown crew member "${id}": join first`);
  db.prepare('UPDATE members SET seen = ? WHERE id = ?').run(Date.now(), id);
  return row;
}
const post = (db: DatabaseSync, sender: string, recipient: string, text: string) => db.prepare('INSERT INTO messages (sender, recipient, text, time) VALUES (?, ?, ?, ?)').run(sender, recipient, text.slice(0, 2000), Date.now());

const log = (db: DatabaseSync, who: string, text: string, recipient: string | null = null) => db.prepare('INSERT INTO events (who, recipient, text, time) VALUES (?, ?, ?, ?)').run(who, recipient, text.slice(0, 600), Date.now());

const ready = (task: Task, tasks: Task[]) => task.status === 'open' && task.depends.every((d) => ['done', 'cancelled'].includes(tasks.find((t) => t.id === d)?.status ?? 'done'));
const clashes = (task: Task, tasks: Task[]) => tasks.some((o) => o.id !== task.id && o.status === 'working' && o.files.some((f) => task.files.includes(f)));

/** What the crew wrote: script, direction and review. */
async function documents(root: string) {
  const found = await Promise.all(['production/transcript.md', 'production/reverse.md', 'production/shotlist.md', ...Object.values(DOCUMENTS)].map(async (file) => ({ name: file.split('/')[1].replace('.md', ''), text: (await readFile(join(resolve(root), file), 'utf8').catch(() => '')).slice(0, 20_000) })));
  return found.filter((d) => d.text);
}

/** Files and notes the person attached for agents to work from. */
export const references = async (root: string) => (await readdir(join(resolve(root), 'references')).catch(() => [])).filter((f) => !f.startsWith('.') && !f.endsWith('.part')).sort().map((f) => `references/${f}`);

async function sceneFiles(root: string) {
  return ['index.html', ...(await readdir(join(resolve(root), 'compositions'))).filter((f) => f.endsWith('.html')).sort().map((f) => `compositions/${f}`)];
}

/** Lays out a pipeline using only the roles this job needs. */
export async function startProduction(root: string, brief: string, chosen: readonly string[] = ROLES) {
  if (!brief.trim()) throw new Error('describe the video first');
  const want = new Set<Role>(ROLES.filter((r) => chosen.includes(r)));
  if (!want.size) throw new Error('pick at least one role');
  // A director only plans, so someone has to build.
  if (want.has('director')) want.add('builder');
  const files = await sceneFiles(root);
  await mkdir(join(resolve(root), 'production'), { recursive: true });
  atomic(root, (db) => {
    if (all(db).some((t) => !['done', 'cancelled'].includes(t.status))) throw new Error('a production is already running; cancel it first');
    db.exec("DELETE FROM tasks WHERE request = 0 OR status IN ('done', 'cancelled'); DELETE FROM messages;");
    db.prepare("INSERT OR REPLACE INTO meta VALUES ('brief', ?)").run(brief.trim().slice(0, PROMPT_LIMIT));
    log(db, 'person', `started a production: ${brief.trim()}`);
    let before: number[] = [];
    const step = (role: Role, title: string, owns: string[], gate = false) => insert(db, { role, title, brief, files: owns, depends: before, gate });
    if (want.has('writer')) before = [step('writer', 'Write the script', [DOCUMENTS.writer!], true)];
    if (want.has('director')) before = [step('director', 'Direct it and plan the scenes', [DOCUMENTS.director!], true)];
    else if (want.has('builder')) before = files.filter((f) => f !== 'index.html').map((f) => step('builder', `Build ${f.slice(13, -5)}`, [f]));
    if (want.has('editor')) before = [step('editor', want.has('builder') ? 'Edit timing and sound' : 'Make the video', files)];
    if (want.has('critic')) step('critic', 'Review the whole video', [DOCUMENTS.critic!]);
  });
}

/** A change request after delivery: one task with every file, so nothing is rebuilt from scratch. */
export async function revise(root: string, change: string) {
  if (!change.trim()) throw new Error('say what should change');
  const files = await sceneFiles(root);
  atomic(root, (db) => {
    if (all(db).some((t) => !['done', 'cancelled'].includes(t.status))) throw new Error('a production is already running; cancel it first');
    db.exec("DELETE FROM tasks WHERE status = 'cancelled'");
    log(db, 'person', `asked for changes: ${change.trim()}`);
    insert(db, { role: 'editor', title: 'Apply your changes', brief: change.trim().slice(0, PROMPT_LIMIT), files, depends: [] });
  });
}

/** One agent can hold one role, several, or all of them. */
export function enlist(root: string, wanted: string, who: { agent?: string; model?: string }) {
  const roles = wanted === 'all' ? [...ROLES] : wanted.split(',').map((r) => r.trim()) as Role[];
  if (!roles.every((r) => ROLES.includes(r))) throw new Error(`role must be "all" or any of ${ROLES.join(', ')}`);
  return atomic(root, (db) => {
    const base = roles.length > 1 ? 'crew' : roles[0];
    let n = 1;
    while (db.prepare('SELECT 1 FROM members WHERE id = ?').get(`${base}-${n}`)) n++;
    const id = `${base}-${n}`;
    db.prepare('INSERT INTO members (id, role, agent, model, seen) VALUES (?, ?, ?, ?, ?)').run(id, roles.join(','), who.agent ?? 'Agent', who.model ?? '', Date.now());
    log(db, id, `joined (${who.agent ?? 'Agent'}${who.model ? `, ${who.model}` : ''})`);
    return { id, roles, guides: Object.fromEntries(roles.map((r) => [r, GUIDES[r]])) };
  });
}

type Row = Member & { gone: number; waiting: number };
/** How long silence still counts as connected. The inbox listener beats twice a second, so it drops quickly. */
const patience = (m: { inbox: number | boolean }, task: number | null) => (task ? 600_000 : m.inbox ? 5_000 : 30_000);
/** The default agent reports its work through the inbox channel rather than a crew task. */
const busyInInbox = (m: Row, p?: Presence) => !!m.inbox && p?.state === 'working' && p.agent === m.agent;
function seats(db: DatabaseSync, now = Date.now(), p?: Presence): Seat[] {
  const tasks = all(db);
  return (db.prepare('SELECT * FROM members WHERE gone = 0 ORDER BY id').all() as unknown as Row[]).map((m) => {
    const task = tasks.find((t) => t.status === 'working' && t.assignee === m.id)?.id ?? null;
    const busy = busyInInbox(m, p);
    return { id: m.id, roles: rolesOf(m), task: task ?? (busy ? 0 : null), online: busy || now - m.seen < patience(m, task) };
  });
}

/** A change typed to the agents while a crew is connected: one task with one doer. False when no crew is there. */
export async function request(root: string, r: { message: string; file?: string; element?: string; at?: number }) {
  if (!existsSync(join(channelDir(root), 'crew.db'))) return false;
  const scenes = await sceneFiles(root), now = await presence(root);
  return atomic(root, (db) => {
    const here = seats(db, Date.now(), now);
    if (!here.some((s) => s.online)) return false;
    const to = route(r.message, here);
    if (to.broadcast) { post(db, 'person', 'all', r.message); return 'every agent' as const; }
    const files = r.file && scenes.includes(r.file) ? [r.file] : scenes;
    const about = r.element ? `\nAbout element ${r.element} in ${r.file} at ${r.at ?? 0}s.` : '';
    const title = `Your request: ${r.message.replace(/\s+/g, ' ').slice(0, 80)}`;
    const id = insert(db, { role: to.role as Role, title, brief: `${r.message.slice(0, PROMPT_LIMIT)}${about}${skillNotes(resolve(root), r.message)}`, files, depends: [] });
    db.prepare('UPDATE tasks SET request = 1, target = ?, created = ? WHERE id = ?').run(to.target, Date.now(), id);
    const doer = to.target ? nameOf(to.target) : `any ${to.role}`;
    log(db, 'person', `asked ${doer}: ${r.message}`);
    if (to.told.length) post(db, 'person', to.told.join(','), `For your information, ${doer} is handling this: ${r.message}`);
    return doer;
  });
}

function take(root: string, id: string) {
  return atomic(root, (db) => {
    const me = member(db, id) as Member & { gone: number };
    if (me.gone) return { dismissed: true, task: null, messages: [], finished: false };
    const tasks = all(db), roles = rolesOf(me);
    const mine = tasks.find((t) => t.status === 'working' && t.assignee === id);
    // A request addressed to someone waits for them while they are connected; if they leave, their role can take it.
    const here = seats(db);
    const open = (t: Task) => (t.target === id || (roles.includes(t.role) && !here.some((s) => s.id === t.target && s.online))) && ready(t, tasks) && !clashes(t, tasks);
    const task = mine ?? tasks.find((t) => t.target === id && open(t)) ?? tasks.find(open);
    const unread = (db.prepare('SELECT * FROM messages ORDER BY id').all() as any[]).filter((m) => String(m.recipient).split(',').some((to) => [id, ...roles, 'all'].includes(to)) && m.sender !== id && !JSON.parse(m.seen).includes(id));
    for (const m of unread) db.prepare('UPDATE messages SET seen = ? WHERE id = ?').run(JSON.stringify([...JSON.parse(m.seen), id]), m.id);
    db.prepare('UPDATE members SET waiting = ? WHERE id = ?').run(task ? 0 : 1, id);
    if (task && !mine) { set(db, task.id, { status: 'working', assignee: id }); log(db, id, `started “${task.title}”`); }
    return { dismissed: false, task: task ? get(db, task.id) : null, messages: unread.map((m) => ({ from: m.sender, text: m.text })), finished: tasks.length > 0 && tasks.every((t) => ['done', 'cancelled'].includes(t.status)) };
  });
}

/** Waits for a task or message. A finished production does not end the wait: only dismissal does. */
export async function next(root: string, id: string, waitSeconds = 0) {
  const until = Date.now() + waitSeconds * 1000;
  for (;;) {
    const found = take(root, id);
    if (found.task || found.messages.length || found.dismissed || Date.now() >= until) {
      using(root, (db) => db.prepare('UPDATE members SET waiting = 0 WHERE id = ?').run(id));
      const updates = found.dismissed ? [] : await catchUp(root, id);
      const documents = ['production/transcript.md', 'production/reverse.md', 'production/shotlist.md', ...Object.values(DOCUMENTS)].filter((f) => existsSync(join(resolve(root), f)));
      return { ...found, updates, inputs: [...documents, ...await references(root)], guide: found.task ? (found.task.request ? REQUEST_GUIDE : GUIDES[found.task.role]) : undefined };
    }
    await sleep(700);
  }
}

/** Everything that happened, oldest first: what was said, done and edited. */
export async function activity(root: string): Promise<Activity[]> {
  const members = existsSync(join(channelDir(root), 'crew.db')) ? using(root, (db) => db.prepare('SELECT id, agent, inbox FROM members').all() as unknown as { id: string; agent: string; inbox: number }[]) : [];
  const agentOf = (id: string) => members.find((m) => m.id === id)?.agent;
  const stored = existsSync(join(channelDir(root), 'crew.db')) ? using(root, (db) => [
    ...(db.prepare('SELECT sender AS who, recipient AS "to", text, time FROM messages').all() as unknown as Activity[]).map((m) => ({ ...m, kind: 'message' as const })),
    ...(db.prepare('SELECT who, recipient AS "to", text, time FROM events').all() as unknown as Activity[]).map((e) => ({ ...e, to: e.to ?? undefined, kind: 'task' as const })),
  ]) : [];
  const edits: Activity[] = [];
  for (const c of await changes(root)) {
    const text = `edited ${c.file.replace('compositions/', '').replace('.html', '')}: ${c.what}`;
    const last = edits.at(-1);
    // A run of saves to one file reads as one edit.
    if (last && last.who === c.who && last.text.split(':')[0] === text.split(':')[0] && c.time - last.time < 60_000) Object.assign(last, { text, time: c.time });
    else edits.push({ time: c.time, who: c.who === 'agent' && c.agent ? seatOf(members, c.agent) : c.who, name: c.agent ?? agentOf(c.who), kind: 'edit', text });
  }
  const said: Activity[] = (await notes(root)).map((n) => ({ time: n.time, who: seatOf(members, n.agent, n.by), name: n.agent, kind: 'note', text: n.message }));
  const asked: Activity[] = (await requests(root)).map((r) => ({ time: r.time, who: 'person', kind: 'note', text: `asked: ${r.message}` }));
  return [...stored.map((a) => ({ ...a, name: agentOf(a.who) })), ...edits, ...said, ...asked].sort((a, b) => a.time - b.time);
}

/** What this member has not seen yet. A newcomer gets the recent story of the project. */
export async function catchUp(root: string, id: string): Promise<string[]> {
  const since = atomic(root, (db) => {
    const me = member(db, id) as Member & { read: number };
    db.prepare('UPDATE members SET read = ? WHERE id = ?').run(Date.now(), id);
    return me.read;
  });
  return story((await activity(root)).filter((a) => a.time > since && a.who !== id && !(a.kind === 'message')));
}
export const story = (list: Activity[]) => list.slice(-40).map((a) => `${new Date(a.time).toTimeString().slice(0, 5)} ${a.who === 'person' ? 'The person' : a.who === 'agent' ? a.name ?? nameOf(a.who) : nameOf(a.who)} ${a.kind === 'message' ? `to ${namesOf(a.to ?? 'all')}: ` : ''}${a.text}`.slice(0, 400));

export function addTask(root: string, id: string, title: string, brief: string, files: string[]) {
  if (!title || !files.length) throw new Error('a build task needs a title and at least one file');
  for (const f of files) if (!/^(compositions\/[\w-]+\.html|assets\/[\w.\- ]+)$/.test(f)) throw new Error(`not a scene or asset file: ${f}`);
  return atomic(root, (db) => {
    if (!rolesOf(member(db, id)).includes('director')) throw new Error('only the director adds build tasks');
    const tasks = all(db);
    const direction = tasks.find((t) => !t.request && t.role === 'director' && t.status === 'working' && t.assignee === id);
    if (!direction) throw new Error('claim the direction task before adding build tasks');
    if (tasks.length >= 30) throw new Error('task limit reached; ask the person');
    const created = insert(db, { role: 'builder', title: title.slice(0, 200), brief: brief.slice(0, 4000), files, depends: [direction.id] });
    const editors = tasks.filter((t) => !t.request && t.role === 'editor');
    log(db, id, `planned “${title}” (${files.join(', ')})`);
    for (const later of editors.length ? editors : tasks.filter((t) => !t.request && t.role === 'critic')) set(db, later.id, { depends: JSON.stringify([...later.depends, created]) });
    return created;
  });
}

function owned(db: DatabaseSync, id: string, taskId: number) {
  member(db, id);
  const task = get(db, taskId);
  if (task.status !== 'working' || task.assignee !== id) throw new Error(`task ${taskId} is not yours`);
  return task;
}

export function finish(root: string, id: string, taskId: number, summary: string) {
  return atomic(root, (db) => {
    const task = owned(db, id, taskId);
    if (task.role === 'director' && !task.request && !all(db).some((t) => !t.request && t.role === 'builder')) throw new Error('add at least one build task with `add` before finishing');
    const status: Status = task.gate ? 'review' : 'done';
    set(db, taskId, { status, summary: summary.slice(0, 2000), notes: '' });
    log(db, id, status === 'review' ? `finished “${task.title}” and needs your approval` : `finished “${task.title}”: ${summary}`);
    return status;
  });
}

function reopen(db: DatabaseSync, task: Task, notes: string, from: string) {
  if (task.rounds >= MAX_ROUNDS) { post(db, from, 'person', `"${task.title}" failed ${MAX_ROUNDS} rounds. Your call: ${notes}`); throw new Error('round limit reached; the person has been told'); }
  set(db, task.id, { status: 'open', assignee: null, notes: notes.slice(0, 2000), rounds: task.rounds + 1 });
}

/** The critic returns finished work. Its own review waits until the rework is done. */
export function sendBack(root: string, id: string, taskId: number, notes: string) {
  atomic(root, (db) => {
    if (!rolesOf(member(db, id)).includes('critic')) throw new Error('only the critic sends work back');
    const task = get(db, taskId);
    if (task.status !== 'done' || !['builder', 'editor'].includes(task.role)) throw new Error('only finished build or edit tasks can be sent back');
    reopen(db, task, notes, id);
    log(db, id, `sent “${task.title}” back: ${notes}`, task.assignee);
    const review = all(db).find((t) => t.role === 'critic' && t.assignee === id && t.status === 'working');
    if (review) set(db, review.id, { status: 'open', assignee: null, depends: JSON.stringify([...new Set([...review.depends, taskId])]) });
  });
}

/**
 * The default agent: whoever runs `inbox`. It holds the editor seat, so it shows up in every list,
 * can be tagged, and receives requests, tasks and team messages through that one waiting command.
 */
export async function listen(root: string, waitSeconds = 0, who: Identity = {}): Promise<Request[]> {
  if (!existsSync(resolve(root))) throw new Error(`no such project: ${root}`);
  const agent = who.agent ?? 'Agent';
  const id = atomic(root, (db) => {
    const old = db.prepare('SELECT id FROM members WHERE inbox = 1 AND agent = ?').get(agent) as { id: string } | undefined;
    if (old) { db.prepare("UPDATE members SET gone = 0, seen = ?, model = COALESCE(NULLIF(?, ''), model) WHERE id = ?").run(Date.now(), who.model ?? '', old.id); return old.id; }
    // The default seat is plain "Editor": take it over when whoever sat there before has left.
    const busy = new Set(seats(db).filter((s) => s.online).map((s) => s.id));
    let n = 1;
    while (busy.has(`editor-${n}`)) n++;
    const mine = `editor-${n}`;
    db.prepare("INSERT OR REPLACE INTO members (id, role, agent, model, seen, inbox) VALUES (?, 'editor', ?, ?, ?, 1)").run(mine, agent, who.model ?? '', Date.now());
    // Old talk between agents is history, not something to act on. What the person wrote still arrives.
    for (const m of db.prepare("SELECT id, seen FROM messages WHERE sender != 'person'").all() as { id: number; seen: string }[]) db.prepare('UPDATE messages SET seen = ? WHERE id = ?').run(JSON.stringify([...new Set([...JSON.parse(m.seen), mine])]), m.id);
    log(db, mine, `joined (${agent}${who.model ? `, ${who.model}` : ''})`);
    return mine;
  });
  return takeRequests(root, waitSeconds, who, async () => {
    const { task, messages } = take(root, id);
    const cli = `crew . %s --id ${id}`;
    return [
      ...messages.map((m) => ({ time: Date.now(), at: 0, message: `Team chat, from ${nameOf(m.from)}: ${m.text}\n(Talk only. To answer: ${cli.replace('%s', 'msg')} --to person "your answer")` })),
      ...(task ? [{ time: Date.now(), at: 0, message: `Task ${task.id} "${task.title}": ${task.brief}\nYour files: ${task.files.join(', ')}\n${task.request ? REQUEST_GUIDE : GUIDES[task.role]}${task.notes ? `\nSent back: ${task.notes}` : ''}\nWhen finished run both: crew . done --id ${id} --task ${task.id} "what changed"  and  say . "done: what changed"` }] : []),
    ];
  });
}

/** A "done" report from the default agent closes the task it was holding. */
export function closeListenerTask(root: string, agent: string, report: string) {
  if (!existsSync(join(channelDir(root), 'crew.db'))) return;
  // With other agents of the same kind around, a bare "done" could be any of them; then only `crew done` counts.
  const held = using(root, (db) => seats(db).some((s) => s.online && !(db.prepare('SELECT inbox FROM members WHERE id = ?').get(s.id) as { inbox: number }).inbox) ? undefined : db.prepare("SELECT t.id AS task, m.id AS member FROM tasks t JOIN members m ON m.id = t.assignee WHERE t.status = 'working' AND m.inbox = 1 AND m.agent = ?").get(agent) as { task: number; member: string } | undefined);
  if (held) finish(root, held.member, held.task, report.replace(/^done:?\s*/i, ''));
}

export function message(root: string, id: string, recipient: string, text: string) {
  atomic(root, (db) => { member(db, id); post(db, id, recipient, text); });
}

export type Decision = { action: 'approve' | 'reject' | 'release' | 'cancel' | 'dismiss' | 'message'; task?: number; notes?: string; to?: string; text?: string };
/** Only the person, through the studio, passes gates, frees stuck tasks or stops the production. */
export function decide(root: string, d: Decision) {
  atomic(root, (db) => {
    if (d.action === 'message') {
      const text = String(d.text ?? '').trim();
      if (!text) throw new Error('write a message first');
      const named = mentions(text, seats(db));
      const to = String(d.to ?? (named.includes('all') || !named.length ? 'all' : named.join(',')));
      if (!to.split(',').every((one) => one === 'all' || ROLES.includes(one as Role) || db.prepare('SELECT 1 FROM members WHERE id = ?').get(one))) throw new Error('no such recipient');
      post(db, 'person', to, text);
      return;
    }
    if (d.action === 'cancel') { db.prepare("UPDATE tasks SET status = 'cancelled' WHERE status != 'done'").run(); log(db, 'person', 'stopped the production'); return; }
    if (d.action === 'dismiss') { db.exec('UPDATE members SET gone = 1 WHERE inbox = 0'); log(db, 'person', 'dismissed the extra agents'); return; }
    const task = get(db, Number(d.task));
    if (d.action === 'release') { if (task.status === 'working') { set(db, task.id, { status: 'open', assignee: null }); log(db, 'person', `took “${task.title}” back`, task.assignee); } return; }
    if (task.status !== 'review') throw new Error('that task is not waiting for you');
    if (d.action === 'approve') { set(db, task.id, { status: 'done' }); log(db, 'person', `approved “${task.title}”`, task.assignee); }
    else { reopen(db, task, d.notes || 'Please revise.', 'person'); log(db, 'person', `sent “${task.title}” back: ${d.notes || 'Please revise.'}`, task.assignee); }
  });
}

export async function crew(root: string, now = Date.now()): Promise<Crew> {
  const p = await presence(root, now);
  if (!existsSync(join(channelDir(root), 'crew.db'))) return { activity: (await activity(root)).slice(-80), documents: await documents(root), references: await references(root), brief: '', tasks: [], members: [], messages: [] };
  const state = using(root, (db) => {
    const tasks = all(db);
    return {
      brief: (db.prepare("SELECT value FROM meta WHERE key = 'brief'").get() as { value?: string } | undefined)?.value ?? '',
      tasks: tasks.map((t) => ({ ...t, ready: ready(t, tasks) })),
      members: (db.prepare('SELECT * FROM members WHERE gone = 0 ORDER BY id').all() as any[]).map((m): Member => {
        const task = tasks.find((t) => t.status === 'working' && t.assignee === m.id)?.id ?? null;
        // Waiting members check in every second and may pause between waits; working ones may think for minutes.
        const busy = busyInInbox(m, p);
        return { ...m, inbox: !!m.inbox, roles: rolesOf(m), task: task ?? (busy ? 0 : null), online: busy || now - m.seen < patience(m, task) };
      }),
      messages: (db.prepare('SELECT id, sender, recipient, text, time FROM messages ORDER BY id DESC LIMIT 30').all() as unknown as Message[]).reverse(),
    };
  });
  const tasks = await Promise.all(state.tasks.map(async (t) => (t.status === 'review' && DOCUMENTS[t.role] ? { ...t, document: await readFile(join(resolve(root), DOCUMENTS[t.role]!), 'utf8').catch(() => '') } : t)));
  return { ...state, tasks, activity: (await activity(root)).slice(-80), documents: await documents(root), references: await references(root) };
}
