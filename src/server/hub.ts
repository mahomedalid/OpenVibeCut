import { createWriteStream, existsSync } from 'node:fs';
import { sweepFrames } from './exportJob.ts';
import { cp, lstat, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pipeline } from 'node:stream/promises';
import { basename, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentState, queueClip, queueEdit, queueStudy } from './agentJobs.ts';
import { ask, notes, presence, projectPresence, readCount, requests } from './channel.ts';
import { parse, readRoot, setAudio } from './composition.ts';
import { FFMPEG, run } from './exec.ts';
import { referenceOf } from './match.ts';
import { frames } from './frames.ts';
import { add as addEnd } from './endcard.ts';
import { PLATFORMS, cleanPlatforms, postedNote, type Platform } from './platforms.ts';
import { crew, startProduction } from './crew.ts';
import { build, fromReference, template as templateOf, type Measured, type Ratio, ratioNear } from './templates.ts';
import { autocut } from './autocut.ts';
import { TEMPLATES, withLook } from './captionConfig.ts';
import { setup } from './setup.ts';
import { clean as cleanCaptions, DEFAULTS as CAPTION_DEFAULTS, engines as captionEngines, install as installCaptionModel, cancelInstall, measure } from './captions.ts';
import { cacheRoot, chooseFolder, held, locations, relocate, removeModel, restoreDefault, reveal } from './models.ts';
import { clean as cleanContext, EMPTY as CONTEXT_EMPTY, ROLES, type Role } from './context.ts';
import * as brand from './brandAssets.ts';
import * as looks from './captionTemplates.ts';
import * as styles from './styles.ts';
import * as sponsors from './sponsors.ts';
import { setTitle, titleOf } from './title.ts';
import { thumbnail } from './thumbs.ts';
import * as broll from './broll.ts';
import * as brollLink from './brollLink.ts';
import * as music from './music.ts';
import { getDownloader } from './getDownloader.ts';
import { forget as forgetInstagram, signedIn } from './instagram.ts';
import { generate as generateCaptions } from './subtitles.ts';
import { readPicks, type FetchState } from './clipper.ts';
import { cleanSettings, type ClipSettings } from './clipStyles.ts';
import { ALL } from '../captions/catalogue.ts';
import { createProject, createFromShots, FONT } from './starter.ts';
import { buildMotion, isMotion } from './motion.ts';
import { assets, body, json, listen, openStudio, page, serve } from './studio.ts';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
import { within } from './server.ts';
import { PROMPT_LIMIT } from '../core/limits.ts';
import { CLI } from './pkg.ts';

// The homepage: every video in one folder, each opened as its own studio under /p/<name>/.
export interface Scene { name: string; start: number; duration: number }
export interface ProjectCard {
  name: string; title: string; width: number; height: number; duration: number; modified: number; sound: boolean; scenes: Scene[];
  agents: { name: string; role: string; working: boolean }[]; tasks: { done: number; total: number }; approvals: string[]; waiting: number; platforms: Platform[]; style?: string;
  /** Set while the video is being exported. */
  exporting?: { pct: number; detail?: string };
  /** The long video this clip was cut from (a clipping folder), if it is a clip. */
  group?: string;
}
/** One long video being clipped: a folder on the homepage that holds its clips. */
export interface ClippingCard {
  name: string; title: string; url: string; created: number; state: 'offline' | 'listening' | 'working' | 'quiet';
  step?: string; asking?: { question: string; choices: string[]; sent: boolean }; wish: { clips?: number; least?: number; most?: number }; clips: string[];
  /** Where the work is: waiting for an agent, reading, choosing, waiting for the person's yes, cutting, finishing, done. */
  stage: 'setup' | 'connect' | 'reading' | 'choosing' | 'review' | 'cutting' | 'finishing' | 'done';
  /** The moments the agent chose, shown for approval before anything is cut. */
  picks: { id: string; start: number; end: number; hook: string; why: string }[]; duration: number;
  /** The edit style and caption look the clips have, and a change to them that is under way. */
  settings: import('./clipStyles.ts').ClipSettings; format: '9:16' | '16:9'; thumb: boolean; restyling?: { done: number; total: number; error?: string };
  /** Clips that could not be cut, and why. The agent retries them; the page shows them so nothing fails silently. */
  failed: { id: string; error: string }[];
}
export interface Export { project: string; title?: string; file: string; size: number; time: number }
export interface Trashed { entry: string; name: string; title?: string; time: number; kind: 'project' | 'export'; project?: string; size: number; video?: { width: number; height: number; duration: number } }
export interface Overview { folder: string; cli: string; references: string[]; projects: ProjectCard[]; clippings: ClippingCard[]; exports: Export[]; trash: Trashed[] }
const NAME = /^[A-Za-z0-9][\w-]{0,40}$/;
const RENDER = /^[\w][\w .()-]{0,120}\.(mp4|webm|mov|gif)$/;
const STARTER = fileURLToPath(new URL('../../templates/starter', import.meta.url));

/** A folder name made from the first words of a brief. */
export const nameFrom = (brief: string) => brief.toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
  .filter((w) => w && !['a', 'an', 'the', 'for', 'of', 'to', 'video', 'make', 'create', 'second', 'seconds'].includes(w) && !/^\d+$/.test(w)).slice(0, 3).join('-').slice(0, 32) || 'untitled';

export async function startHub(directory: string, port = 4500) {
  const home = resolve(directory);
  await mkdir(home, { recursive: true });
  const open = new Map<string, ReturnType<typeof openStudio>>();

  const isProject = (name: string) => NAME.test(name) && existsSync(join(home, name, 'index.html')) && existsSync(join(home, name, 'compositions'));
  const studio = (name: string) => {
    let found = open.get(name);
    if (!found) {
      found = openStudio(join(home, name), undefined, true);
      open.set(name, found);
      found.catch(() => open.delete(name));
    }
    return found;
  };

  async function card(name: string): Promise<ProjectCard> {
    const root = join(home, name);
    const index = readRoot(await readFile(join(root, 'index.html'), 'utf8'));
    const files = (await readdir(join(root, 'compositions'))).filter((f) => f.endsWith('.html')).sort();
    const stamps = await Promise.all(['index.html', ...files.map((f) => `compositions/${f}`)].map(async (f) => (await stat(join(root, f)).catch(() => null))?.mtimeMs ?? 0));
    const scenes = (await Promise.all(files.map(async (f) => parse(await readFile(join(root, 'compositions', f), 'utf8')).clips.filter((c) => !c.footage).map((c) => ({ name: c.id, start: c.start, duration: c.duration }))))).flat().sort((a, b) => a.start - b.start);
    const inbox = await projectPresence(root), team = await crew(root);
    const agents = team.members.filter((m) => m.online).map((m) => ({ name: m.agent, role: m.roles.length > 1 ? 'crew' : m.role, working: m.task !== null }));
    if ((inbox.state === 'listening' || inbox.state === 'working') && !team.members.some((m) => m.inbox && m.online)) agents.push({ name: inbox.agent ?? 'Agent', role: 'requests', working: inbox.state === 'working' });
    const tasks = team.tasks.filter((t) => t.status !== 'cancelled');
    const running = await open.get(name)?.catch(() => undefined);
    return {
      exporting: running?.exporting() ?? undefined,
      name, title: await titleOf(root), width: index.width, height: index.height, duration: index.duration, modified: Math.max(...stamps), sound: !!index.audio, scenes, agents,
      tasks: { done: tasks.filter((t) => t.status === 'done').length, total: tasks.length }, approvals: tasks.filter((t) => t.status === 'review').map((t) => t.title),
      waiting: (await requests(root)).length - (await readCount(root)),
      group: (await readFile(join(root, 'production/clip.json'), 'utf8').then(JSON.parse, () => ({}))).group,
      style: (await styles.read((await readFile(join(root, 'production/style.json'), 'utf8').then(JSON.parse, () => ({}))).id ?? '').catch(() => undefined))?.name,
      platforms: cleanPlatforms((await readFile(join(root, 'production/platforms.json'), 'utf8').then(JSON.parse, () => ({}))).platforms),
    };
  }
  // Frames left by an app that was closed mid-export are removed when the app starts again.
  void sweepFrames();
  async function list() {
    const names = (await readdir(home)).filter(isProject);
    const cards = await Promise.all(names.map((n) => card(n).catch(() => null)));
    return cards.filter((c) => c !== null).sort((a, b) => b.modified - a.modified);
  }
  const isClipping = (name: string) => NAME.test(name) && existsSync(join(home, name, 'clipping.json'));
  /** Long videos being clipped, each with the clips already made from it and what the agent is doing or asking. */
  async function clippings(projects: ProjectCard[]): Promise<ClippingCard[]> {
    // The agent that takes this job waits at the home, so whether it is there decides whether the job can start.
    const homeAgent = await presence(home);
    const found = await Promise.all((await readdir(home)).filter(isClipping).map(async (name) => {
      const root = join(home, name), json = (file: string) => readFile(join(root, file), 'utf8').then(JSON.parse, () => ({}));
      const [meta, source, here, written] = await Promise.all([json('clipping.json'), json('source.json'), presence(root), readFile(join(root, 'picks.txt'), 'utf8').catch(() => '')]);
      const picks = (() => { try { return readPicks(written); } catch { return []; } })();
      // Each clip's own record from the fetch: cutting, editing, done or failed. Older folders have none.
      const fetched = Object.entries((await json('fetch.json')) as FetchState).filter(([id]) => picks.some((p) => p.id === id));
      // An entry left "cutting" for half an hour belongs to a fetch that was stopped.
      const pending = fetched.some(([, f]) => (f.state === 'cutting' || f.state === 'editing') && Date.now() - Number(f.at ?? 0) < 1_800_000);
      const failed = fetched.filter(([, f]) => f.state === 'failed').map(([id, f]) => ({ id, error: String(f.error ?? 'unknown error') }));
      const step = here.state === 'working' ? here.step : undefined;
      const asked = step && /^ask:\s*([\s\S]*)$/i.exec(step);
      const [question, ...choices] = asked ? asked[1].split('|').map((s) => s.trim()).filter(Boolean) : [];
      // A question the person has already answered stays marked, even after a reload.
      const sent = !!question && (await json('answered.json')).question === question;
      return {
        name, url: String(meta.url ?? ''), title: String(meta.title || source.title || (URL.parse(String(meta.url ?? ''))?.hostname ?? name)), created: Number(meta.created ?? 0), state: here.state,
        step: asked ? undefined : step, asking: question ? { question, choices, sent } : undefined, wish: meta.wish ?? {},
        clips: projects.filter((p) => p.group === name).map((p) => p.name).sort(), picks, duration: Number(source.duration ?? 0),
        settings: cleanSettings(meta.settings), format: meta.format === '16:9' ? '16:9' : '9:16', thumb: existsSync(join(root, 'thumb.jpg')),
        restyling: await (async () => {
          const r = (await json('restyle.json')) as { total?: number; done?: number; error?: string; at?: number };
          const total = r.total ?? 0, done = r.done ?? 0;
          // Under way for less than an hour, or finished with something to say.
          if (total && done < total && Date.now() - Number(r.at ?? 0) < 3600_000) return { done, total, error: r.error };
          return total && done >= total && r.error ? { done: total, total, error: r.error } : undefined;
        })(),
        stage: meta.setup ? 'setup' : !source.title && !source.url ? (!['listening', 'working'].includes(homeAgent.state) && !['listening', 'working'].includes(here.state) ? 'connect' : 'reading')
          : !picks.length ? 'choosing'
          : question && !sent ? 'review'
          : fetched.length ? (pending ? 'cutting' : here.state === 'working' ? 'finishing' : 'done')
          : projects.filter((p) => p.group === name).length < picks.length ? 'cutting'
          : here.state === 'working' ? 'finishing' : 'done',
        failed,
      } satisfies ClippingCard;
    }));
    return found.sort((a, b) => b.created - a.created);
  }
  async function exports(names: string[]): Promise<Export[]> {
    const found = await Promise.all(names.map(async (project) => Promise.all((await readdir(join(home, project, 'renders')).catch(() => []))
      .filter((f) => /\.(mp4|webm|mov|gif)$/.test(f)).map(async (file) => { const info = await stat(join(home, project, 'renders', file)); return { project, file, size: info.size, time: info.mtimeMs }; }))));
    return found.flat().sort((a, b) => b.time - a.time).slice(0, 100);
  }
  /** Disk use of a folder, without following links out of it. */
  async function weigh(path: string): Promise<number> {
    const info = await lstat(path).catch(() => null);
    if (!info) return 0;
    if (!info.isDirectory()) return info.size;
    return (await Promise.all((await readdir(path).catch(() => [])).map((f) => weigh(join(path, f))))).reduce((n, x) => n + x, 0);
  }
  // What is in the trash never changes, so each entry is measured once.
  const measured = new Map<string, Trashed>();
  async function trashed(entry: string): Promise<Trashed | null> {
    const exported = /^export~([\w-]+)~(.+)-(\d{13})$/.exec(entry), project = /^([\w-]+)-(\d{13})$/.exec(entry);
    if (!exported && !project) return null;
    const known = measured.get(entry);
    if (known) return known;
    const path = join(home, '.trash', entry);
    const found: Trashed = exported ? { entry, kind: 'export', project: exported[1], name: exported[2], time: Number(exported[3]), size: await weigh(path) }
      : { entry, kind: 'project', name: project![1], title: await titleOf(path).then((t) => (t === entry ? undefined : t)), time: Number(project![2]), size: await weigh(path) };
    if (!exported) {
      const index = await readFile(join(path, 'index.html'), 'utf8').then(readRoot).catch(() => null);
      if (index) found.video = { width: index.width, height: index.height, duration: index.duration };
    }
    measured.set(entry, found);
    return found;
  }
  async function trash(): Promise<Trashed[]> {
    const entries = await readdir(join(home, '.trash')).catch(() => []);
    return (await Promise.all(entries.map(trashed))).filter((t) => t !== null).sort((a, b) => b.time - a.time);
  }
  /** Only something the trash itself lists can be restored, shown or destroyed. */
  async function listed(entry: unknown) {
    const found = (await trash()).find((t) => t.entry === entry);
    if (!found) throw new Error('that is not in the trash');
    return found;
  }
  async function purge(entry: unknown) {
    const found = await listed(entry);
    await rm(join(home, '.trash', found.entry), { recursive: true, force: true });
    measured.delete(found.entry);
  }
  async function removeExport(name: string, file: string) {
    if (!isProject(name) || !RENDER.test(file) || !existsSync(join(home, name, 'renders', file))) throw new Error('no such export');
    if ((await open.get(name))?.busy()) throw new Error('an export is running for this project');
    await mkdir(join(home, '.trash'), { recursive: true });
    await rename(join(home, name, 'renders', file), join(home, '.trash', `export~${name}~${file}-${Date.now()}`));
  }
  async function restore(entry: unknown) {
    const found = await listed(entry), from = join(home, '.trash', found.entry);
    measured.delete(found.entry);
    if (found.kind === 'project') { const back = free(found.name); await rename(from, join(home, back)); return back; }
    if (!isProject(found.project!)) throw new Error(`restore the project ${found.project} first`);
    const folder = join(home, found.project!, 'renders');
    await mkdir(folder, { recursive: true });
    let back = found.name;
    for (let i = 2; existsSync(join(folder, back)); i++) back = found.name.replace(/(\.\w+)$/, `-${i}$1`);
    await rename(from, join(folder, back));
    return back;
  }
  /** Deleted things can still be looked at before deciding. */
  async function deleted(req: Parameters<typeof serve>[0], res: Parameters<typeof serve>[1], path: string) {
    const m = /^\/trash\/([^/]+)(?:\/(.+))?$/.exec(path);
    const found = m && (await trash()).find((t) => t.entry === m[1]);
    if (!found) return json(res, 404, { error: 'not found' });
    const root = join(home, '.trash', found.entry);
    if (found.kind === 'export') return m[2] ? json(res, 404, { error: 'not found' }) : serve(req, res, root, extname(found.name));
    const file = m[2] ? within(root, m[2]) : null;
    if (!file) return json(res, 404, { error: 'not found' });
    if (m[2] !== 'index.html') return serve(req, res, file);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end((await readFile(file, 'utf8')).replace('</body>', '<script src="/hf-runtime.js"></script></body>'));
  }
  /** The wanted name, or the next free one. */
  const free = (wanted: string) => { let name = wanted; for (let i = 2; existsSync(join(home, name)); i++) name = `${wanted.slice(0, 36)}-${i}`; return name; };
  const fresh = (name: string) => { if (!NAME.test(name)) throw new Error('use letters, numbers, - or _ in the name'); if (existsSync(join(home, name))) throw new Error('a project with that name already exists'); return join(home, name); };
  async function close(name: string) {
    if (!isProject(name)) throw new Error('no such project');
    const running = await open.get(name);
    if (running?.busy()) throw new Error('an export is running for this project');
    running?.close();
    open.delete(name);
  }

  /** Deleting moves the folder aside, so a mistake can be undone by moving it back. */
  async function remove(name: string) {
    await close(name);
    await mkdir(join(home, '.trash'), { recursive: true });
    const target = join(home, '.trash', `${name}-${Date.now()}`);
    await rename(join(home, name), target);
    return target;
  }

  /** Copies the video itself, not its agents, history or exports. */
  async function duplicate(name: string) {
    if (!isProject(name)) throw new Error('no such project');
    const copy = free(`${name.slice(0, 34)}-copy`), from = join(home, name);
    await cp(from, join(home, copy), { recursive: true, filter: (path) => !['.studio', '.hyperframes', 'renders'].includes(relative(from, path).split(sep)[0]) });
    const title = await titleOf(from);
    if (title !== name) await setTitle(join(home, copy), `${title.slice(0, 34)} copy`);
    else await rm(join(home, copy, 'production/title.txt'), { force: true });
    return copy;
  }

  /** The connected agent reads only the videos folder's queue; the video's own copy is what its chat shows. */
  async function askAgent(name: string, message: string) {
    const root = join(home, name);
    await ask(root, { message, at: 0 });
    await ask(home, { at: 0, element: name, file: 'project', message: `${message}\n(Video “${name}”: work in ${root} and read its AGENTS.md.)` });
  }

  /** A new project can start from a brief: it goes to a crew, or waits in the inbox for one agent. */
  async function create(data: { name?: unknown; ratio?: unknown; template?: unknown; brief?: unknown; roles?: unknown; brand?: unknown; platforms?: unknown; closing?: unknown }) {
    const platforms = cleanPlatforms(data.platforms), closing = data.closing !== false && platforms.length > 0;
    const written = String(data.brief ?? '').trim().slice(0, PROMPT_LIMIT);
    const brief = (written + (written && platforms.length ? `\n\n${postedNote(platforms, closing)}` : '')).trim();
    const name = String(data.name ?? '').trim() || free(nameFrom(brief || String((data.brand as { name?: unknown })?.name ?? '')));
    const root = fresh(name);
    await createProject(root, data.ratio as Ratio, data.template as string, (data.brand ?? {}) as Record<string, unknown>);
    const reference = join(home, '.inspiration', `${String(data.template)}.mp4`);
    if (NAME.test(String(data.template)) && existsSync(reference)) { await mkdir(join(root, 'references'), { recursive: true }); await cp(reference, join(root, 'references', 'reference.mp4')); }
    if (platforms.length) { await mkdir(join(root, 'production'), { recursive: true }); await writeFile(join(root, 'production/platforms.json'), JSON.stringify({ platforms, closing })); }
    const roles = Array.isArray(data.roles) ? data.roles.map(String) : [];
    if (brief && roles.length) await startProduction(root, brief, roles);
    else if (brief) await askAgent(name, brief);
    return `/p/${name}/${brief ? (roles.length ? '#crew' : '#agent') : ''}`;
  }

  /** Caption settings the person last saved; anything unreadable means the plain defaults. */
  async function workspaceContext() {
    try { return cleanContext(JSON.parse(await readFile(join(home, '.context.json'), 'utf8'))); } catch { return CONTEXT_EMPTY; }
  }
  async function writeCaptionSettings(settings: ReturnType<typeof cleanCaptions>) { await writeFile(join(home, '.captions.json'), JSON.stringify(settings, null, 2)); return settings; }
  async function captionSettings() {
    // A script belongs to one video, so a saved one is never carried into the next.
    try { return { ...cleanCaptions(JSON.parse(await readFile(join(home, '.captions.json'), 'utf8'))), script: '' }; } catch { return CAPTION_DEFAULTS; }
  }

  /** An empty project waiting for a take, then the take edited into it. */
  async function take(data: { name?: unknown; hook?: unknown; source?: unknown }) {
    const name = String(data.name ?? '').trim() || free(nameFrom(String(data.hook || String(data.source ?? '').replace(/\.\w+$/, ''))) || 'take');
    await createProject(fresh(name), '9:16', 'blank');
    return name;
  }

  /** A project that rebuilds a reference: the same cuts on the same clock, and a request waiting for the agent. */
  async function remake(data: { name?: unknown; topic?: unknown; measured?: unknown; source?: unknown; platforms?: unknown; closing?: unknown }) {
    const platforms = cleanPlatforms(data.platforms), closing = data.closing !== false && platforms.length > 0;
    const topic = String(data.topic ?? '').trim().slice(0, PROMPT_LIMIT);
    const measured = data.measured as Measured;
    const ext = /\.(mp4|mov|webm|m4v|mkv)$/i.exec(String(data.source ?? ''))?.[1].toLowerCase() ?? 'mp4';
    const { shots, report, motion } = fromReference(measured, topic, `references/reference.${ext}`);
    const name = String(data.name ?? '').trim() || free(nameFrom(topic.replace(/^make it (about|for)\s+/i, '') || String(data.source ?? '').replace(/\.\w+$/, '')) || 'remake');
    const root = fresh(name);
    await createFromShots(root, ratioNear(measured.width, measured.height), shots, { 'production/reverse.md': report, 'production/motion.json': JSON.stringify(motion) });
    await writeFile(join(root, 'production/assets.md'), '# Assets the clone needs\n\n| What | Shot | Mockup used | Real file |\n| --- | --- | --- | --- |\n');
    await askAgent(name, `Start by asking, one question at a time with say "ask: question | choice | choice" and waiting for each answer: what this clone is for, whose brand, colours and words to use, and which of the things on screen they have files for. Then list every asset the reference uses in production/assets.md. Only where the reference really uses an asset and I have no file for it, stand a mockup in its exact place, size and motion: copy just that one into assets/ from ${join(ROOT, 'templates/mockups')} (mockup-phone, mockup-browser, mockup-product, mockup-logo or mockup-photo .svg), or draw your own if none fits, and swap in the real file when it arrives. Add no mockup the reference does not call for. Recreate every scene, shot by shot and frame by frame. Reverse engineer the reference video in references/ and rebuild it${topic ? ` for: ${topic}` : ''}. This is a motion-graphics remake: the result is built from editable layers (shapes, text, icons, animation) and never contains the reference footage. Every shot already holds the analysis drawn as layers (blocks, text lines, moving shapes) and the reference's sound. Follow production/reverse.md: open every frame sheet in production/analysis/, fill the empty columns, then rebuild each shot as editable layers (text, shapes, images, motion) placed exactly as in the reference, using the pro-editor skill. The goal is the same frame at the same time. Follow the exact-remake loop in AGENTS.md: grab reference frames with the frame command, rebuild each shot, then check it with match --shot N until it reaches 96%. List every asset the reference uses (logos, photos, product screens, fonts, music) and ask me with an "ask:" message before you substitute or download anything; do not decide for me. Name which element you are on in every say. When a shot's layers match, delete that shot's footage clip (cut-shot-NN-footage) so the result is your own build, not the reference.${platforms.length ? ` ${postedNote(platforms, closing)}` : ''}`);
    if (platforms.length) { await mkdir(join(root, 'production'), { recursive: true }); await writeFile(join(root, 'production/platforms.json'), JSON.stringify({ platforms, closing })); }
    return name;
  }

  /** The reference's sound becomes the video's own soundtrack, as the reference's own sound; the picture is rebuilt, not copied. */
  async function keepSound(name: string) {
    const root = join(home, name), ref = await referenceOf(root);
    if (!ref) return false;
    await mkdir(join(root, 'assets'), { recursive: true });
    try { await run(FFMPEG, ['-v', 'error', '-nostdin', '-i', ref, '-vn', '-ac', '2', '-ar', '44100', '-y', join(root, 'assets/reference-audio.wav')]); }
    catch { return false; }
    const index = join(root, 'index.html');
    await writeFile(index, setAudio(await readFile(index, 'utf8'), { src: 'assets/reference-audio.wav', volume: 1 }));
    return true;
  }

  /** Template previews are generated on request, never written to disk. */
  function preview(req: Parameters<typeof serve>[0], res: Parameters<typeof serve>[1], path: string) {
    // The brand travels in the address, so the scenes the preview loads are branded too.
    const m = /^\/template\/([\w-]+)\/(\d+x\d+)\/([\w-]+)\/(.+)$/.exec(path);
    if (!m) return json(res, 404, { error: 'not found' });
    const [, id, ratio, key, file] = m;
    if (file === 'assets/fonts/inter.woff2') return serve(req, res, FONT);
    if (file === 'assets/fx.js' || file === 'assets/gsap.min.js') return serve(req, res, join(STARTER, file));
    const brand = key === '-' ? {} : JSON.parse(Buffer.from(key, 'base64url').toString('utf8'));
    const shape = ratio.replace('x', ':') as Ratio;
    let content = (isMotion(id) ? buildMotion(id, brand, shape) : build(shape, templateOf(id).shots))[file];
    if (content === undefined) return json(res, 404, { error: 'not found' });
    if (file === 'index.html') content = content.replace('</body>', '<script src="/hf-runtime.js"></script></body>');
    res.writeHead(200, { 'content-type': `${extname(file) === '.html' ? 'text/html' : 'text/plain'}; charset=utf-8`, 'cache-control': 'no-store' });
    res.end(content);
  }

  const server = await listen(port, async (req, res, url, path) => {
    if (path === '/') return page(req, res);
    if (path.startsWith('/assets/') || path === '/hf-runtime.js') return assets(req, res, path);
    if (path.startsWith('/template/')) return preview(req, res, path);
    const inspired = /^\/inspiration\/([A-Za-z0-9_-]+)\.mp4$/.exec(path);
    if (inspired) { const file = join(home, '.inspiration', `${inspired[1]}.mp4`); return existsSync(file) ? serve(req, res, file) : json(res, 404, { error: 'not found' }); }
    if (path.startsWith('/trash/')) return deleted(req, res, path);
    if (path === '/api/captions/check' && req.method === 'POST') {
      // The upload only lives long enough to be measured.
      const temporary = join(tmpdir(), `rv-check-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      try {
        let size = 0;
        await pipeline(req, async function* (source) { for await (const chunk of source) { size += chunk.length; if (size > 2e9) throw new Error('that file is too large to check'); yield chunk; } }, createWriteStream(temporary));
        return json(res, 200, await measure(temporary));
      } finally { await rm(temporary, { force: true }); }
    }
    if (path === '/api/setup' && req.method !== 'POST') return json(res, 200, await setup(home));
    if (path === '/api/models' && req.method !== 'POST') return json(res, 200, { root: cacheRoot(), places: await locations(), held: await held(), engines: await captionEngines() });
    if (path === '/api/clip-styles') { const m = await import('./clipStyles.ts'); return json(res, 200, { recipes: m.CLIP_STYLES.map((r) => ({ id: r.id, name: r.name, note: r.note, settings: m.settingsOf(r) })), hooks: [...m.HOOKS.map(([id, name]) => ({ id, name, top: true })), ...ALL.filter((x) => !x.flow && !m.HOOKS.some(([id]) => id === x.id)).map((x) => ({ id: x.id, name: x.name, top: false }))], transitions: m.TRANSITIONS.map(({ id, name, note }) => ({ id, name, note })) }); }
    if (path === '/api/caption-templates' && req.method !== 'POST') return json(res, 200, { builtin: TEMPLATES, mine: await looks.mine(home), active: (await captionSettings()).template });
    const brandFile = /^\/api\/brand\/file\/([^/]+)$/.exec(path);
    if (brandFile && req.method === 'GET') {
      const name = decodeURIComponent(brandFile[1]), type = brand.TYPES[extname(name).toLowerCase()];
      if (!type || !(await brand.present(home)).has(name)) return json(res, 404, { error: 'not found' });
      // An svg can carry script, so it is only ever shown as a picture: never as a page of its own.
      res.setHeader('content-security-policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");
      res.setHeader('x-content-type-options', 'nosniff');
      res.setHeader('content-type', type);
      return serve(req, res, join(brand.dir(home), name), extname(name));
    }
    if (path === '/api/brand/upload' && req.method === 'POST') {
      const wanted = basename(String(url.searchParams.get('name') ?? '')), role = url.searchParams.get('role') as Role | null;
      const added = await brand.add(home, wanted, req, role && (ROLES as string[]).includes(role) ? role : undefined);
      const context = await workspaceContext();
      context.brand.assets = [...context.brand.assets, added];
      await writeFile(join(home, '.context.json'), JSON.stringify(context, null, 2));
      return json(res, 200, { context });
    }
    if (path === '/api/sponsors') return sponsors.handle(res, json);
    if (path === '/api/context' && req.method !== 'POST') return json(res, 200, { context: await workspaceContext() });
    if (path === '/api/captions' && req.method !== 'POST') return json(res, 200, { settings: await captionSettings(), engines: await captionEngines(), defaults: CAPTION_DEFAULTS });
    if (path === '/api/broll' && req.method !== 'POST') return json(res, 200, { files: await broll.list(home), folder: broll.folder(home) });
    if (path === '/api/broll' && req.method === 'POST') {
      const name = broll.fileName(basename(String(url.searchParams.get('name') ?? '')));
      await mkdir(broll.folder(home), { recursive: true });
      await pipeline(req, createWriteStream(join(broll.folder(home), name)));
      return json(res, 200, { files: await broll.list(home) });
    }
    if (path === '/api/broll/link' && req.method === 'POST') {
      const data = await body(req);
      try {
        const got = await brollLink.fromLink(home, String(data.url ?? ''), data.name ? String(data.name).slice(0, 80) : undefined);
        return json(res, 200, { ...got, files: await broll.list(home) });
      } catch (e) { return json(res, 400, { error: (e as Error).message }); }
    }
    if (path === '/api/broll/search' && req.method !== 'POST') return json(res, 200, { url: brollLink.searchLink(String(url.searchParams.get('q') ?? ''), url.searchParams.get('kind') === 'image' ? 'image' : 'video') });
    if (path === '/api/styles/poster') {
      const file = await styles.poster(String(url.searchParams.get('id') ?? ''));
      if (!file) return json(res, 404, { error: 'no picture yet' });
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=3600' });
      return void res.end(await readFile(file));
    }
    if (path === '/api/agent') return json(res, 200, await agentState(home));
    if (path === '/api/styles/preview') {
      const file = await styles.previewFile(String(url.searchParams.get('id') ?? ''));
      return file ? serve(req, res, file) : json(res, 404, { error: 'no preview' });
    }
    if (path === '/api/styles/study') {
      const id = String(url.searchParams.get('id') ?? '');
      const steps = (await notes(home)).filter((n) => n.element === id).slice(-40).map((n) => ({ time: n.time, message: n.message, agent: n.agent }));
      return json(res, 200, { ...await styles.study(id), steps, agent: await agentState(home) });
    }
    if (path === '/api/styles/video' || path === '/api/styles/still') {
      const file = await styles.media(String(url.searchParams.get('id') ?? ''), String(url.searchParams.get('file') ?? ''), path.endsWith('still'));
      return file ? serve(req, res, file) : json(res, 404, { error: 'not found' });
    }
    if (path === '/api/styles' && req.method !== 'POST') return json(res, 200,{ styles: await styles.shown(await styles.list(home)), presets: await styles.shown(styles.PRESETS), instagram: signedIn(home), downloader: !!styles.downloader(), folder: styles.stylesDir() });
    if (path === '/api/styles/upload' && req.method === 'POST') {
      const id = String(url.searchParams.get('id') ?? ''), n = Number(url.searchParams.get('n'));
      const ext = /\.(mp4|mov|webm|m4v|mkv)$/i.exec(String(url.searchParams.get('name') ?? ''))?.[1].toLowerCase();
      if (!ext || !Number.isInteger(n) || n < 1 || n > styles.MOST) return json(res, 415, { error: `add up to ${styles.MOST} video files` });
      await styles.read(id);
      await pipeline(req, createWriteStream(join(styles.folder(id), 'videos', `${String(n).padStart(2, '0')}.${ext}`)));
      return json(res, 200, {});
    }
    if (path === '/api/styles') {
      const data = await body(req);
      if (data.action === 'create') {
        // Learning a style is the agent's work, so there has to be one before a clone starts.
        if (!['listening', 'working', 'quiet'].includes((await agentState(home)).state)) return json(res, 409, { error: 'connect your agent first: it is the one that watches the videos' });
        const source = styles.links(String(data.link ?? '')).join('\n');
        return json(res, 200, { style: await styles.create(home, String(data.name ?? ''), source, data.kind === 'motion' ? 'motion' : 'ugc') });
      }
      // Measuring takes minutes, so it carries on after this answer and the page follows it.
      if (data.action === 'build') { await styles.read(String(data.id)); void styles.build(home, String(data.id)); return json(res, 200, {}); }
      if (data.action === 'study') { const style = await styles.read(String(data.id)); if (style.builtin) throw new Error('built-in styles are already written'); await queueStudy(home, style, styles.folder(style.id)); return json(res, 200, {}); }
      if (data.action === 'get-downloader') { await getDownloader(); return json(res, 200, {}); }
      if (data.action === 'forget-instagram') { await forgetInstagram(home); return json(res, 200, {}); }
      if (data.action === 'remove') { await styles.remove(home, String(data.id)); return json(res, 200, {}); }
      throw new Error('unknown action');
    }
    if (path === '/api/projects') {
      if (req.method !== 'POST') {
        const projects = await list();
        return json(res, 200, { folder: home, cli: CLI, clippings: await clippings(projects), references: (await readdir(join(home, '.inspiration')).catch(() => [])).filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4)), projects, exports: (await exports(projects.map((p) => p.name))).map((e) => ({ ...e, title: projects.find((p) => p.name === e.project)?.title })), trash: await trash() });
      }
      const data = await body(req);
      const name = String(data.name ?? '').trim();
      if (data.action === 'create') return json(res, 200, { url: await create(data) });
      if (data.action === 'take') return json(res, 200, { name: await take(data) });
      // An empty video in a shape and a style. Files are added in the editor, and the agent does the rest there.
      if (data.action === 'blank') {
        const style = data.style ? await styles.read(String(data.style)) : undefined;
        // A name that is taken gets a number rather than an error; no name at all is the next free untitled-N.
        let n = 1;
        while (existsSync(join(home, `untitled-${n}`))) n++;
        const made = name ? free(name) : `untitled-${n}`;
        await createProject(fresh(made), data.ratio as Ratio, 'blank');
        await mkdir(join(home, made, 'production'), { recursive: true });
        if (style) await writeFile(join(home, made, 'production/style.json'), JSON.stringify({ id: style.id }));
        return json(res, 200, { name: made });
      }
      // A long video link: a folder for the work and its clips on the homepage. It opens on a setup page; nothing starts until the person says so.
      if (data.action === 'clip') {
        const { safeLink, previewOf } = await import('./clipper.ts');
        const url = safeLink(String(data.url ?? ''));
        const seen = await previewOf(url);
        // A name the person typed is the project's folder; without one the video's own title is used.
        const wanted = String(data.name ?? '').trim() || nameFrom(seen.title ?? '') || 'clips';
        if (!NAME.test(wanted)) throw new Error('name this project: letters, numbers, - or _');
        const made = free(wanted);
        const title = String(data.title ?? '').trim().slice(0, 80) || seen.title?.slice(0, 80) || wanted;
        await mkdir(join(home, made), { recursive: true });
        if (seen.image) await writeFile(join(home, made, 'thumb.jpg'), seen.image);
        await writeFile(join(home, made, 'clipping.json'), JSON.stringify({ url, created: Date.now(), title, setup: true, format: '9:16', wish: {} }));
        return json(res, 200, { name: made });
      }
      // The setup page's button: what the person chose is saved, and the agent is given the job.
      if (data.action === 'clipping-start') {
        if (!isClipping(name)) throw new Error('no such clipping');
        const file = join(home, name, 'clipping.json'), meta = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
        if (!meta.setup) throw new Error('this video is already being clipped');
        const num = (v: unknown, low: number, high: number) => { const x = Number(v); return Number.isFinite(x) && x >= low && x <= high ? Math.round(x) : undefined; };
        const wish = { clips: num(data.clips, 1, 30), least: num(data.least, 5, 170), most: num(data.most, 10, 180) };
        const brief = String(data.brief ?? '').trim().slice(0, PROMPT_LIMIT);
        const format = data.format === '16:9' ? '16:9' : '9:16';
        const ids = [...TEMPLATES.filter((t) => t.clip).map((t) => t.id), ...(await looks.mine(home)).map((t: { id: string }) => t.id)];
        const settings = cleanSettings(data.settings, ids);
        await writeFile(file, JSON.stringify({ ...meta, setup: false, format, wish, settings, brief }));
        const message = await queueClip(home, name, { url: String(meta.url), ...wish, brief, format, style: settings.recipe, template: settings.captions ?? '' });
        await ask(join(home, name), { message, at: 0 });
        await ask(home, { at: 0, element: name, file: 'project', message });
        return json(res, 200, { name });
      }
      // Other settings for every clip of one long video, changed on its page after the clips exist.
      if (data.action === 'clipping-style') {
        if (!isClipping(name)) throw new Error('no such clipping');
        const ids = [...TEMPLATES.filter((t) => t.clip).map((t) => t.id), ...(await looks.mine(home)).map((t: { id: string }) => t.id)];
        const settings: ClipSettings = cleanSettings(data.settings, ids);
        const clips = (await list()).filter((p) => p.group === name).map((p) => p.name).sort();
        if (!clips.length) throw new Error('there are no clips to change yet');
        const state = await readFile(join(home, name, 'restyle.json'), 'utf8').then(JSON.parse, () => ({}));
        if (state.total && state.done < state.total && Date.now() - state.at < 3600_000) throw new Error('the clips are still being changed');
        const file = join(home, name, 'clipping.json'), meta = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
        await writeFile(file, JSON.stringify({ ...meta, settings }));
        const { restyleClips } = await import('./clipper.ts');
        void restyleClips(home, name, settings, clips).catch(() => {});
        return json(res, 200, { clips: clips.length });
      }
      // A long video's project can be renamed; its folder and its clips keep their names.
      if (data.action === 'clipping-rename') {
        if (!isClipping(name)) throw new Error('no such clipping');
        const title = String(data.title ?? '').trim().slice(0, 80);
        const file = join(home, name, 'clipping.json'), meta = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
        await writeFile(file, JSON.stringify({ ...meta, title: title || undefined }));
        return json(res, 200, { title });
      }
      // The person's answer to the agent's question, from the homepage.
      if (data.action === 'clipping-answer') {
        if (!isClipping(name)) throw new Error('no such clipping');
        const text = String(data.text ?? '').trim().slice(0, PROMPT_LIMIT);
        if (!text) throw new Error('write an answer');
        const message = `The person answered your question: ${text}\n(Clipping “${name}”: continue in ${join(home, name)}, following CLIP.md there.)`;
        // Remember which question this answers, so the page knows it is answered even after a reload.
        const pending = (await presence(join(home, name))).step ?? '';
        await writeFile(join(home, name, 'answered.json'), JSON.stringify({ question: /^ask:\s*([^|]*)/i.exec(pending)?.[1].trim() ?? '', at: Date.now() }));
        await ask(join(home, name), { message: text, at: 0 });
        await ask(home, { at: 0, element: name, file: 'project', message });
        return json(res, 200, {});
      }
      // Deleting a long video's folder moves its clips to the trash, where they can be restored, and removes the working notes.
      if (data.action === 'clipping-delete') {
        if (!isClipping(name)) throw new Error('no such clipping');
        for (const c of (await list()).filter((p) => p.group === name)) await remove(c.name);
        await rm(join(home, name), { recursive: true, force: true });
        return json(res, 200, {});
      }
      if (data.action === 'autocut') {
        if (!isProject(name)) throw new Error('no such project');
        const style = data.style ? await styles.read(String(data.style)) : undefined;
        const chosen = cleanCaptions(data.settings ?? await captionSettings());
        const settings = style ? styles.cutSettings(chosen, style) : chosen;
        const takes: string[] = Array.isArray(data.clips) ? data.clips.map(String) : [String(data.src ?? '')];
        // Supporting files named here are ones this project already holds.
        const support: broll.Item[] = (Array.isArray(data.support) ? data.support : []).slice(0, 30).map((s: { src?: unknown; shows?: unknown }) => ({ file: String(s?.src ?? ''), shows: String(s?.shows ?? '').slice(0, 120) })).filter((s: broll.Item) => /^assets\/[\w.\- ]+\.(mp4|mov|webm|m4v|png|jpe?g|webp)$/i.test(s.file) && existsSync(join(home, name, s.file)));
        const made = await autocut(join(home, name), takes, String(data.hook ?? ''), undefined, settings, style && styles.longest(style));
        if (style) {
          await styles.dress(join(home, name), style, made.shots, home, [...support, ...made.silent.map((file) => ({ file }))]);
          // The edit arrives captioned; the cut stands even if captions cannot be made.
          if (style.recipe?.runningCaptions !== false) await generateCaptions(join(home, name), { settings, source: takes.filter((t) => !made.silent.includes(t)) }).catch(() => {});
        }
        if (data.music) await music.bed(join(home, name), String(data.music));
        const platforms = cleanPlatforms(data.platforms);
        if (platforms.length && data.closing !== false) { await mkdir(join(home, name, 'production'), { recursive: true }); await writeFile(join(home, name, 'production/platforms.json'), JSON.stringify({ platforms, closing: true })); await addEnd(join(home, name), platforms, await workspaceContext()); }
        // What the person wrote about this video is the agent's first request, with where it will be posted.
        const brief = String(data.brief ?? '').trim().slice(0, PROMPT_LIMIT);
        const where = platforms.length ? ` It will be posted on ${platforms.map((p) => PLATFORMS[p].name).join(', ')}.${data.closing !== false ? ' A closing card asking viewers to follow or subscribe, like and share is already at the end; check its words and handles.' : ''}` : '';
        // Nothing is asked of the agent until the person writes something. With a style, the app's cut is a draft for it to edit.
        if (style && brief) await queueEdit(home, name, style, { brief: `${brief}${where}`.trim() });
        else if (brief) await askAgent(name, `This video was cut from the person's own take (see production/transcript.md for what was said). In their words: ${brief}${where} If there are no captions yet, the person makes them in the editor's Captions tab, or ask first if you should run the captions command.`);
        const { shots: _, ...summary } = made;
        return json(res, 200, { ...summary, brief: !!brief });
      }
      if (data.action === 'brand-remove') {
        const file = String(data.file ?? ''), context = await workspaceContext();
        await brand.remove(home, file);
        context.brand.assets = context.brand.assets.filter((a) => a.file !== file);
        await writeFile(join(home, '.context.json'), JSON.stringify(context, null, 2));
        return json(res, 200, { context });
      }
      if (data.action === 'template-use') {
        const found = await looks.find(home, String(data.id ?? ''));
        if (!found) throw new Error('that template does not exist');
        return json(res, 200, { settings: await writeCaptionSettings(withLook(await captionSettings(), found.id, found.look)) });
      }
      if (data.action === 'template-save') {
        const made = await looks.save(home, { id: typeof data.id === 'string' ? data.id : undefined, name: data.name, note: data.note, look: data.look });
        const now = await captionSettings();
        const settings = now.template === made.id ? await writeCaptionSettings(withLook(now, made.id, made.look)) : now;
        return json(res, 200, { template: made, mine: await looks.mine(home), settings });
      }
      if (data.action === 'template-delete') {
        const id = String(data.id ?? '');
        await looks.remove(home, id);
        const now = await captionSettings();
        const settings = now.template === id ? await writeCaptionSettings(withLook(now, TEMPLATES[0].id, TEMPLATES[0].look)) : now;
        return json(res, 200, { mine: await looks.mine(home), settings });
      }
      if (data.action === 'context-save') {
        // Files are added and removed through their own requests; saving only keeps the ones that are really there.
        const context = cleanContext(data.context), have = await brand.present(home);
        context.brand.assets = context.brand.assets.filter((a) => have.has(a.file));
        await writeFile(join(home, '.context.json'), JSON.stringify(context, null, 2));
        return json(res, 200, { context });
      }
      if (data.action === 'captions-save') { const settings = cleanCaptions(data.settings); await writeFile(join(home, '.captions.json'), JSON.stringify(settings, null, 2)); return json(res, 200, { settings }); }
      if (String(data.action).startsWith('models-')) {
        // Nothing moves or goes while a model is being downloaded.
        if (data.action !== 'models-reveal' && data.action !== 'models-choose' && (await captionEngines()).installing?.state === 'running') throw new Error('wait for the download to finish');
        const overview = async () => ({ root: cacheRoot(), places: await locations(), held: await held(), engines: await captionEngines() });
        if (data.action === 'models-choose') return json(res, 200, { path: await chooseFolder() });
        if (data.action === 'models-reveal') { const place = (await locations()).find((p) => p.id === data.id); if (!place) throw new Error('unknown location'); reveal(place.real); return json(res, 200, {}); }
        if (data.action === 'models-remove') await removeModel(cacheRoot(), String(data.id));
        else if (data.action === 'models-move') await relocate(cacheRoot(), String(data.to ?? ''));
        else if (data.action === 'models-default') await restoreDefault(cacheRoot());
        else throw new Error('unknown action');
        return json(res, 200, await overview());
      }
      if (data.action === 'captions-cancel') { cancelInstall(); return json(res, 200, { engines: await captionEngines() }); }
      if (data.action === 'captions-install') { installCaptionModel(data.engine); return json(res, 200, { engines: await captionEngines() }); }
      if (data.action === 'remake') return json(res, 200, { name: await remake(data) });
      if (data.action === 'remake-finish') {
        const sound = await keepSound(String(data.name ?? ''));
        // Every frame of every shot, as sheets and a record, so the rebuild starts from having seen all of it.
        const seen = await frames(join(home, String(data.name ?? ''))).then((r) => r.frames.length, () => 0);
        return json(res, 200, { sound, frames: seen });
      }
      if (data.action === 'delete') return json(res, 200, { moved: `.trash/${basename(await remove(name))}` });
      if (data.action === 'duplicate') return json(res, 200, { name: await duplicate(name) });
      if (data.action === 'rename') {
        if (!isProject(name)) throw new Error('no such project');
        const to = String(data.to ?? '').trim();
        if (!to || to.length > 60 || /[\\/\u0000-\u001f]/.test(to)) throw new Error('use up to 60 characters, without slashes');
        for (const other of await list()) if (other.name !== name && other.title.toLowerCase() === to.toLowerCase()) throw new Error('a video with that name already exists');
        await setTitle(join(home, name), to);
        return json(res, 200, { name, title: to });
      }
      if (data.action === 'restore') return json(res, 200, { name: await restore(data.entry) });
      if (data.action === 'delete-export') { await removeExport(name, String(data.file ?? '')); return json(res, 200, {}); }
      if (data.action === 'purge') { await purge(data.entry); return json(res, 200, {}); }
      if (data.action === 'empty-trash') {
        // Only what the person was shown: anything deleted since stays.
        for (const entry of Array.isArray(data.entries) ? data.entries : []) await purge(entry);
        return json(res, 200, {});
      }
      throw new Error('unknown action');
    }
    const thumbed = /^\/api\/clip-thumb\/([\w-]+)$/.exec(path);
    if (thumbed && isClipping(thumbed[1])) return existsSync(join(home, thumbed[1], 'thumb.jpg')) ? serve(req, res, join(home, thumbed[1], 'thumb.jpg')) : json(res, 404, { error: 'no picture' });
    const posted = /^\/api\/poster\/([\w-]+)$/.exec(path);
    if (posted && isProject(posted[1])) {
      // One still stands for a video on the homepage, which is far lighter than loading the video itself.
      const root = join(home, posted[1]);
      const take = (await readdir(join(root, 'assets')).catch(() => [])).filter((f) => /\.(mp4|mov|webm|m4v|png|jpe?g|webp)$/i.test(f)).sort()[0];
      return take ? serve(req, res, await thumbnail(root, join(root, 'assets', take), 1, 640)) : json(res, 404, { error: 'nothing in it yet' });
    }
    const match = /^\/p\/([\w-]+)(\/.*)?$/.exec(path);
    if (!match || !isProject(match[1])) return json(res, 404, { error: 'not found' });
    if (!match[2]) { res.writeHead(302, { location: `/p/${match[1]}/` }); return void res.end(); }
    if (match[2] === '/') return page(req, res);
    return (await studio(match[1])).handle(req, res, url, match[2]);
  });
  return { url: server.url, close: () => { open.forEach((s) => void s.then((x) => x.close())); server.close(); } };
}
