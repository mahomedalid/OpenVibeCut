#!/usr/bin/env node
import { watch as watchSponsors } from './server/sponsors.ts';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { headless } from './server/browser.ts';
import { startServer } from './server/server.ts';

const HELP = `OpenVibeCut

  openvibecut edit <project-dir> [--port 4400]      open the browser editor
  openvibecut analyze <project-dir> <video>         measure a reference video
  openvibecut export <project-dir> [--height 2160] [--fps 60] [--format mp4|webm] [--quality high]
  openvibecut studio <composition-dir> [video]      live editor for HTML compositions (video = reference)
  openvibecut say <composition-dir> "message" [element-id]   tell the studio what you are doing
  openvibecut agent <projects-dir> [--wait 600]      connect your agent: take style-study and editing jobs
  openvibecut cut <project-dir> [--clips a,b]        join talking clips and remove pauses, fillers and retakes
  openvibecut cut <project-dir> --spans "part-1.mov 24.0-38.9 +0.5; ..." (or @file)   cut to your paper edit, on word edges, in that order
  openvibecut inbox <composition-dir> [--wait 600]  read requests typed in the studio
      say and inbox accept --agent "name" --model "name" (agent is auto-detected for Claude Code and Codex)
  openvibecut crew <composition-dir> join --role all | writer,director,builder,editor,critic
  openvibecut crew <composition-dir> next --id ID [--wait 110]
  openvibecut crew <composition-dir> add --id ID --title T --brief B --files a.html,b.html   (director)
  openvibecut crew <composition-dir> done|back --id ID --task N "summary or notes"
  openvibecut crew <composition-dir> msg --id ID --to role|all|person "text"
  openvibecut crew <composition-dir> news [--id ID]       edits, messages and progress you have not seen
  openvibecut crew <composition-dir> status
  openvibecut install                                add /openvibecut to Claude Code and Codex
  openvibecut connect|status|open|stop|doctor        what /openvibecut runs
  openvibecut home [projects-dir] [--port 4500]      homepage: list, create and delete videos
  openvibecut endcard <project-dir> [--platform instagram,youtube,tiktok,other] [--replace]   add the follow / like / share closing card
  openvibecut new <dir> [--ratio 16:9|9:16|1:1|4:5] [--template teammate|blank]
  openvibecut captions <composition-dir> [--source clip-id] [--replace] [--clear] [--style id] [--animation id] [--template id]   caption the speech in the project's clips
  openvibecut palette <composition-dir>             colours taken from the footage
  openvibecut captions <composition-dir> --mark "cap-002=secret; cap-009=Premiere Pro"   highlight only these words
  openvibecut captions <composition-dir> --set cap-001,cap-002 [--style id] [--animation id] [--place top|middle|low] [--text "A | B"] [--colour #hex] [--base #hex] [--font id] [--spacing em] [--leading 0.5-2] [--gradient #hex]   restyle some captions
  openvibecut captions-styles <composition-dir>   every caption style and animation, and when to use each
  openvibecut captions-templates <composition-dir> [--save --name N --note N --look '{json}' | --delete id]   list, make or remove caption looks
  openvibecut context <composition-dir>             print who the videos are for and the brand, and copy the brand files into the project
  openvibecut watch  <project-dir>                  first step: every frame of the footage measured, sheets to look at, a plan to fill in
  openvibecut focus <project-dir> --focus "t zoom x y; ..." (or @file; empty to clear)   where the camera looks over the whole cut, from what is said and seen
  openvibecut brain <project-dir> [build|summary|find "words"|at T|decide --what W --why Y [--at T]] [--take FILE]   what was said and shown, with times; the decisions log
  openvibecut clip <work-dir> scan <url> [--lang en] [--clips 5] [--min 25] [--max 60]   read a long video's captions and replay curve (no video downloaded)
  openvibecut clip <work-dir> listen                hear the audio when the video has no captions
  openvibecut clip <work-dir> fetch --spans "01 12:30-13:20 | hook | why" (or @file) [--into <projects-dir> --prefix name]   download only those seconds into 9:16 projects
  openvibecut outline <composition-dir>            every clip with its times and words, in a few lines
  openvibecut review <composition-dir>             pacing, reading time, safe areas, empty slots, sound
  openvibecut stills <composition-dir> [--at 3,8.5]  one sheet of pictures of the edit, without rendering it
  openvibecut camera <dir> [--shot ID --move M]    list shots, or set a camera move
  openvibecut broll <project-dir> [--what "money rain" --kind video|image] [--add <link> --name "what it shows"]   find B-roll on Pinterest in your browser, download a pin or page into the library and this project
  openvibecut sfx    <dir> [--add KIND --at S] [--volume V] [--remove ID]
  openvibecut effects <dir> [--add ID --at S --length S --content '{json}' --why "..."] [--set CLIP --content '{json}'] [--remove CLIP]   the "/" effects
  openvibecut frame <composition-dir> --at T[,T] [--crop x,y,w,h] [--out assets/x.png]   exact frame of the reference, or a crop of it to use as an asset
  openvibecut frames <composition-dir> [--shot N] [--fps N]   every frame of the reference as sheets, plus what moves when (production/frames.md)
  openvibecut match <composition-dir> [--shot N] [--every S] [--at T,T]   how close the rebuild is to references/reference.*, in pixels, with where it is off
  openvibecut mcp <project-dir>                     MCP server for coding agents
`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { style: { type: 'string' }, animation: { type: 'string' }, place: { type: 'string' }, text: { type: 'string' }, set: { type: 'string' }, mark: { type: 'string' }, content: { type: 'string' }, why: { type: 'string' }, length: { type: 'string' }, strength: { type: 'string' }, clips: { type: 'string' }, move: { type: 'string' }, scale: { type: 'string' }, keep: { type: 'string' }, colour: { type: 'string' }, base: { type: 'string' }, font: { type: 'string' }, spacing: { type: 'string' }, leading: { type: 'string' }, gradient: { type: 'string' }, add: { type: 'string' }, remove: { type: 'string' }, volume: { type: 'string' }, file: { type: 'string' }, crop: { type: 'string' }, out: { type: 'string' }, every: { type: 'string' }, shot: { type: 'string' }, at: { type: 'string' }, save: { type: 'boolean' }, delete: { type: 'string' }, name: { type: 'string' }, note: { type: 'string' }, look: { type: 'string' }, source: { type: 'string', multiple: true }, replace: { type: 'boolean' }, platform: { type: 'string' }, clear: { type: 'boolean' }, ratio: { type: 'string' }, template: { type: 'string' }, port: { type: 'string' }, height: { type: 'string' }, fps: { type: 'string' }, format: { type: 'string' }, quality: { type: 'string' }, wait: { type: 'string' }, agent: { type: 'string' }, model: { type: 'string' }, role: { type: 'string' }, id: { type: 'string' }, task: { type: 'string' }, title: { type: 'string' }, brief: { type: 'string' }, files: { type: 'string' }, to: { type: 'string' }, what: { type: 'string' }, take: { type: 'string' }, spans: { type: 'string' }, lang: { type: 'string' }, into: { type: 'string' }, prefix: { type: 'string' }, min: { type: 'string' }, max: { type: 'string' }, focus: { type: 'string' }, kind: { type: 'string' } },
});
const [command, directory, input, extra] = positionals;

const SIMPLE = ['connect', 'status', 'open', 'stop', 'doctor', 'install'];
if (command && SIMPLE.includes(command)) {
  const commands = await import('./server/agentCommands.ts');
  const wait = Number(values.wait ?? 540);
  console.log(command === 'connect' ? await commands.connect(wait) : await commands[command as 'status' | 'open' | 'stop' | 'doctor' | 'install']());
  process.exit(0);
}

if (!command || (!directory && command !== 'home')) { console.log(HELP); process.exit(command ? 1 : 0); }
if (!existsSync(join(dirname(fileURLToPath(import.meta.url)), '../dist/index.html'))) {
  console.error('Editor is not built. Run: npm run build');
  process.exit(1);
}

if (command === 'home' || command === 'studio') watchSponsors();

if (command === 'home') {
  const { startHub } = await import('./server/hub.ts');
  const app = await startHub(directory ?? 'projects', Number(values.port ?? 4500));
  const { remember } = await import('./server/agentCommands.ts');
  await remember(directory ?? 'projects', app.url);
  console.log(`openvibecut home at ${app.url}`);
} else if (command === 'new') {
  const { createProject } = await import('./server/starter.ts');
  console.log(await createProject(directory, values.ratio as never, values.template));
} else if (command === 'cut') {
  const root = resolve(directory);
  const { autocut } = await import('./server/autocut.ts');
  const { projectStyle, cutSettings, longest } = await import('./server/styles.ts');
  const { clean } = await import('./server/captionConfig.ts');
  const { readFile, readdir } = await import('node:fs/promises');
  try {
    const saved = clean(await readFile(join(dirname(root), '.captions.json'), 'utf8').then(JSON.parse, () => undefined));
    if (values.spans) {
      const { cutTo } = await import('./server/autocut.ts');
      const made = await cutTo(root, values.spans.startsWith('@') ? await readFile(resolve(values.spans.slice(1)), 'utf8') : values.spans, saved);
      console.log(`${made.cuts} clips on word edges, ${made.seconds}s. Graphics, sounds and captions were kept; check captions still sit on their words.${made.moved.length ? ` B-roll moved with its words: ${made.moved.join(', ')}.` : ''}${made.dropped.length ? ` B-roll removed because its words were cut: ${made.dropped.join(', ')}.` : ''}${made.cameraCleared ? ' The camera moves were timed to the old cut and were cleared: set them again with focus.' : ''}`);
      process.exit(0);
    }
    const style = await projectStyle(root);
    const clips = values.clips ? values.clips.split(',').filter(Boolean) : (await readdir(join(root, 'assets'))).filter((f) => /\.(mp4|mov|webm|m4v|mkv)$/i.test(f)).sort().map((f) => `assets/${f}`);
    if (!clips.length) throw new Error('there are no video clips in assets/');
    const made = await autocut(root, clips, '', undefined, style ? cutSettings(saved, style) : saved, style && longest(style));
    console.log(`${made.cuts} cuts, ${made.seconds}s from ${made.from}s; ${made.retakes} retakes removed.${made.silent.length ? ` No speech in ${made.silent.join(', ')}: use as supporting material.` : ''} See production/transcript.md.`);
  } catch (e) { console.error((e as Error).message); process.exit(1); }
} else if (command === 'broll') {
  const { searchLink, fromLink, sources } = await import('./server/brollLink.ts');
  const { list, folder } = await import('./server/broll.ts');
  const { copyFile, mkdir } = await import('node:fs/promises');
  const root = resolve(directory), home = dirname(root);
  try {
    if (values.what) {
      const kind = values.kind === 'image' ? 'image' : 'video', url = searchLink(values.what, kind);
      // The person's own browser, where they are signed in: they pick, the agent downloads what they pick.
      const opener = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
      await import('node:child_process').then(({ spawn }) => spawn(opener[0] as string, opener[1] as string[], { stdio: 'ignore', detached: true }).unref());
      console.log(`Opened ${url}\nPick pins there and add each with: broll . --add <pin link> --name "what it shows"`);
    } else if (values.add) {
      const got = await fromLink(home, values.add, values.name);
      const into = join(root, 'assets', `broll-${got.file}`);
      if (existsSync(join(root, 'compositions'))) { await mkdir(join(root, 'assets'), { recursive: true }); await copyFile(got.path, into); }
      console.log(`${got.video ? 'Video' : 'Picture'} saved as ${got.file} in ${folder(home)}${existsSync(into) ? ` and assets/broll-${got.file} in this project` : ''}. Source kept in .sources.json.`);
    } else {
      const files = await list(home), from = await sources(home);
      console.log(files.length ? files.map((f) => `${f}${from[f] ? `  <- ${from[f].from}` : ''}`).join('\n') : `The B-roll library (${folder(home)}) is empty.`);
    }
  } catch (e) { console.error((e as Error).message); process.exit(1); }
} else if (command === 'sfx' || command === 'camera') {
  const { readFile, writeFile } = await import('node:fs/promises');
  const comp = await import('./server/composition.ts');
  const { SOUNDS, placeSound, refreshHelpers } = await import('./server/sfx.ts');
  const root = resolve(directory);
  const index = join(root, 'index.html');
  if (command === 'camera') {
    const { shot, move } = values, file = join(root, values.file ?? 'compositions/cut.html');
    const source = await readFile(file, 'utf8');
    if (shot && move) { await writeFile(file, comp.setMove(source, shot, move, values.scale === undefined ? undefined : Number(values.scale))); await refreshHelpers(root); console.log(`${shot}: ${move}`); }
    else console.log([`Moves: ${comp.CAMERA.join(', ')}`, ...comp.parse(source).clips.filter((c) => c.move !== undefined).map((c) => `${c.id}  ${c.start.toFixed(2)}s +${c.duration.toFixed(2)}s  ${c.move}`)].join('\n'));
  } else {
    const { add: kind, remove } = values;
    if (kind) {
      const made = await placeSound(root, await readFile(index, 'utf8'), kind, Number(values.at ?? NaN), Number(values.volume ?? 0.6));
      await writeFile(index, made.source); console.log(`added ${made.id}`);
    } else if (remove) { await writeFile(index, comp.removeSound(await readFile(index, 'utf8'), remove)); console.log(`removed ${remove}`); }
    else console.log([...Object.entries(SOUNDS).map(([name, s]) => `${name}  ${s.use}`), '', ...comp.readRoot(await readFile(index, 'utf8')).sounds.map((s) => `${s.id}  at ${s.start}s  volume ${s.volume}`)].join('\n'));
  }
} else if (command === 'watch') {
  const { watch } = await import('./server/watch.ts');
  try { console.log(await watch(directory)); } catch (e) { console.error((e as Error).message); process.exit(1); }
} else if (command === 'focus') {
  const { camera } = await import('./server/camera.ts'), { readFile } = await import('node:fs/promises');
  try {
    const text = values.focus ?? '';
    const n = await camera(resolve(positionals[1] ?? '.'), text.startsWith('@') ? await readFile(resolve(text.slice(1)), 'utf8') : text);
    console.log(n ? `${n} camera keys on the cut.` : 'The camera holds the full picture.');
  } catch (error) { console.error((error as Error).message); process.exit(1); }
} else if (command === 'brain') {
  const brain = await import('./server/brain.ts');
  const [action = 'summary', ...rest] = positionals.slice(2);
  try {
    if (action === 'build') console.log(await brain.build(directory, (line) => console.error(line)));
    else if (action === 'summary') console.log(await brain.summary(directory, { take: values.take }));
    else if (action === 'find') console.log(await brain.findIn(directory, rest.join(' ')));
    else if (action === 'at') console.log(await brain.at(directory, Number(rest[0] ?? values.at)));
    else if (action === 'decide') console.log(await brain.decide(directory, values.what ?? '', values.why ?? '', values.at === undefined ? undefined : Number(values.at)));
    else throw new Error('brain build | summary | find "words" | at SECONDS | decide --what "..." --why "..."');
  } catch (e) { console.error((e as Error).message); process.exit(1); }
} else if (command === 'clip') {
  const clipper = await import('./server/clipper.ts');
  const [action, link] = positionals.slice(2);
  try {
    if (action === 'scan') {
      const found = await clipper.scan(directory, link ?? '', values.lang, { clips: values.clips ? Number(values.clips) : undefined, least: values.min ? Number(values.min) : undefined, most: values.max ? Number(values.max) : undefined });
      console.log(`${found.title}, ${Math.round(found.duration / 60)} min. ${found.words.length ? `${found.words.length} words read` : 'no captions published: run clip listen'}; ${found.heat.length ? 'replay curve found' : 'no replay curve'}; ${found.chapters.length} chapters.${found.fit ? ` ${found.fit.room} stretches of ${found.fit.least}-${found.fit.most} s fit${found.fit.wanted === undefined ? '' : found.fit.room >= found.fit.wanted ? `, enough for the ${found.fit.wanted} asked` : `, SHORT of the ${found.fit.wanted} asked`}.` : ''}\nRead ${directory}/transcript.md and ${directory}/candidates.md.`);
    } else if (action === 'listen') console.log(`${await clipper.listen(directory)} words heard. Read ${directory}/transcript.md.`);
    else if (action === 'fetch') {
      const { readFile } = await import('node:fs/promises');
      const text = values.spans ?? '';
      const { made, failed } = await clipper.fetchPicks(directory, clipper.readPicks(text.startsWith('@') ? await readFile(resolve(text.slice(1)), 'utf8') : text), (line) => console.error(line), 3, { into: values.into, prefix: values.prefix, ratio: values.ratio, style: values.style, template: values.template, brief: values.brief });
      console.log(`${made.length} clips made:\n${made.join('\n')}\nNext: finish each one by following its production/EDIT.md. Do not re-cut them.`);
      if (failed.length) {
        console.log(`\n${failed.length} failed:\n${failed.map((f) => `- clip ${f.id}: ${f.error}`).join('\n')}\nRun the same command again to retry only these.`);
        process.exitCode = 1;
      }
    } else throw new Error('clip <dir> scan URL | listen | fetch --spans "01 12:30-13:20 | hook | why"');
  } catch (e) { console.error((e as Error).message); process.exit(1); }
} else if (command === 'outline') {
  const { outline } = await import('./server/outline.ts');
  console.log(await outline(resolve(directory)));
} else if (command === 'review') {
  const { review } = await import('./server/review.ts');
  const { shots, notes } = await review(directory);
  console.log(`${shots.length} shots: ${shots.map((s) => `${s.shot} ${s.length}s`).join(', ')}`);
  console.log(notes.length ? notes.map((n) => `- ${n}`).join('\n') : 'Nothing flagged. Now look at the stills sheet.');
} else if (command === 'stills') {
  const { stills } = await import('./server/stills.ts');
  const made = await stills(directory, (values.at ?? '').split(',').filter(Boolean).map(Number).filter(Number.isFinite));
  console.log(`${made.sheets.join('\n')}\nAt ${made.times.join(', ')} s, left to right, top to bottom.`);
} else if (command === 'frame') {
  const { grab } = await import('./server/match.ts');
  const at = (values.at ?? '').split(',').map(Number).filter(Number.isFinite);
  const [x, y, w, h] = (values.crop ?? '').split(',').map(Number);
  if (!at.length) { console.error('give --at <seconds>'); process.exit(1); }
  console.log((await grab(directory, at, values.crop ? { x, y, w, h } : undefined, values.out)).join('\n'));
} else if (command === 'frames') {
  const { frames, words } = await import('./server/frames.ts');
  console.log(words(await frames(directory, { shot: values.shot, fps: values.fps ? Number(values.fps) : undefined, progress: (t) => console.error(t) })));
} else if (command === 'match') {
  const { match, describe } = await import('./server/match.ts');
  const result = await match(directory, { every: values.every ? Number(values.every) : undefined, shot: values.shot, at: values.at?.split(',').map(Number).filter(Number.isFinite), progress: (n, total) => console.error(`measured ${n}/${total}`) });
  const found = await (await import('node:fs/promises')).readFile(join(directory, 'production/motion.json'), 'utf8').then(JSON.parse, () => undefined);
  console.log(describe(result, found));
} else if (command === 'palette') {
  const { palette } = await import('./server/palette.ts');
  const p = await palette(directory);
  console.log(`Colours from the footage:\n  text   ${p.text}\n  accent ${p.accent}\n  soft   ${p.soft}   (second tone of the same hue)\n  ground ${p.ground}   (full-screen scenes)\nBrand colours from \`context\` or the style document come first.`);
} else if (command === 'captions') {
  const { generate, clear } = await import('./server/subtitles.ts');
  try {
    if (values.clear) { await clear(directory); console.log('captions removed'); }
    else if (values.keep) {
      const { keepOnly, FILE } = await import('./server/subtitles.ts');
      const { readFile, writeFile } = await import('node:fs/promises');
      const ids = values.keep.split(',').map((s) => s.trim()).filter(Boolean);
      await writeFile(join(directory, FILE), keepOnly(await readFile(join(directory, FILE), 'utf8'), ids));
      console.log(`kept ${ids.join(', ')}, removed the rest`);
    }
    else if (values.mark !== undefined) {
      const { current, highlight, FILE } = await import('./server/subtitles.ts');
      const { clean } = await import('./server/captionConfig.ts');
      const { readFile, writeFile } = await import('node:fs/promises');
      const used = clean(await readFile(join(directory, 'production/captions.json'), 'utf8').then(JSON.parse).catch(() => undefined));
      const picks = Object.fromEntries(values.mark.split(';').map((p) => p.split('=').map((s) => s.trim())).filter(([id, words]) => id && words));
      await writeFile(join(directory, FILE), highlight((await current(resolve(directory), used)).source, picks));
      console.log(`highlighting ${Object.keys(picks).length} captions; the rest stay plain`);
    }
    // A colour with no --set is for every caption.
    else if (values.set || (values.colour !== undefined && !values.replace)) {
      const { current, dressSome, FILE } = await import('./server/subtitles.ts');
      const { clean } = await import('./server/captionConfig.ts');
      const used = clean(await import('node:fs/promises').then((f) => f.readFile(join(directory, 'production/captions.json'), 'utf8')).then(JSON.parse).catch(() => undefined));
      const { size, source } = await current(resolve(directory), used);
      const ids = values.set ? values.set.split(',').map((s) => s.trim()).filter(Boolean) : [...source.matchAll(/<div id="(cap-\d+)"/g)].map((m) => m[1]);
      const after = dressSome(source, size, { ids, look: values.style, motion: values.animation, place: values.place, text: values.text, colour: values.colour, base: values.base, font: values.font, spacing: values.spacing, leading: values.leading, gradient: values.gradient });
      await (await import('node:fs/promises')).writeFile(join(directory, FILE), after);
      console.log(`changed ${ids.join(', ')}`);
    }
    else {
      const settings = await import('node:fs/promises').then((f) => f.readFile(join(dirname(resolve(directory)), '.captions.json'), 'utf8')).then(JSON.parse).catch(() => undefined);
      const { find } = await import('./server/captionTemplates.ts');
      const { clean: cleanSettings, withLook } = await import('./server/captionConfig.ts');
      let use = { ...cleanSettings(settings), script: '' };
      const { projectStyle, cutSettings } = await import('./server/styles.ts');
      const style = values.template || values.style ? undefined : await projectStyle(resolve(directory));
      if (style) use = cutSettings(use, style);
      if (values.template) {
        const picked = await find(dirname(resolve(directory)), values.template);
        if (!picked) throw new Error(`no caption template called ${values.template}. Run: captions-templates`);
        use = withLook(use, picked.id, picked.look);
      }
      if (values.style || values.animation) {
        const { isStyle, isMotion } = await import('./captions/catalogue.ts');
        if (values.style && !isStyle(values.style)) throw new Error(`no caption style called ${values.style}. Run: captions-styles`);
        if (values.animation && !isMotion(values.animation)) throw new Error(`no caption animation called ${values.animation}. Run: captions-styles`);
        use = { ...use, style: { ...use.style, ...(values.style && { look: values.style }), ...(values.animation !== undefined && { motion: values.animation }) } };
      }
      const made = await generate(directory, { source: values.source, replace: !!values.replace, settings: use });
      console.log(`${made.count} captions from ${made.from.join(', ')}. Each is a clip cap-NNN with a text element cap-NNN-t in compositions/captions.html: edit the words and timing there. ${made.notes.join(' ')}`);
    }
  } catch (e) { console.error((e as Error).message); process.exit(1); }
} else if (command === 'captions-styles') {
  console.log((await import('./captions/catalogue.ts')).library());
} else if (command === 'captions-templates') {
  const { TEMPLATES } = await import('./server/captionConfig.ts');
  const { mine, save, remove } = await import('./server/captionTemplates.ts');
  const home = dirname(resolve(directory));
  try {
    if (values.delete) { await remove(home, values.delete); console.log(`deleted ${values.delete}`); process.exit(0); }
    if (values.save) {
      // The look is whatever the agent measured from a reference; anything left out keeps the plain default, and values are brought into range.
      const made = await save(home, { name: values.name, note: values.note ?? '', look: values.look ? JSON.parse(values.look) : {} });
      console.log(`saved ${made.id}: ${made.name}. Look: ${JSON.stringify(made.look)}\nTry it: captions <dir> --replace --template ${made.id}`);
      process.exit(0);
    }
  } catch (e) { console.error((e as Error).message); process.exit(1); }
  const all = [...TEMPLATES, ...(await mine(dirname(resolve(directory))))];
  const active = ((await import('node:fs/promises').then((f) => f.readFile(join(dirname(resolve(directory)), '.captions.json'), 'utf8')).then(JSON.parse).catch(() => ({}))) as { template?: string }).template ?? 'clean';
  for (const t of all) console.log(`${t.id}${t.id === active ? ' (the person\'s choice)' : ''}: ${t.name}. ${t.note}`);
} else if (command === 'effects') {
  const { readFile, writeFile } = await import('node:fs/promises');
  const comp = await import('./server/composition.ts');
  const effects = await import('./server/effects.ts');
  const { EFFECTS, GLASS, effect } = await import('./effects/catalogue.ts');
  const root = resolve(directory), file = join(root, effects.EFFECTS_FILE);
  const current = async () => readFile(file, 'utf8').then((s) => comp.parse(s).clips.filter((c) => c.effect), () => []);
  const content = values.content ? JSON.parse(values.content) : undefined;
  const strength = values.strength === undefined ? undefined : Number(values.strength);
  const prepare = async () => {
    console.log('preparing cut-outs if any effect needs one (about a minute for each second of footage)…');
    await effects.sync(root);
    for (const c of await current()) if (c.effect!.cutout !== undefined && c.effect!.cutout !== 'ready') console.log(`${c.id}: ${c.effect!.problem ?? 'not prepared'}`);
  };
  if (values.add) {
    const made = await effects.add(root, { effect: values.add, at: Number(values.at ?? NaN), length: Number(values.length) || undefined, content, strength, why: values.why, by: 'agent' });
    await writeFile(file, made.effects);
    await writeFile(join(root, 'index.html'), made.index);
    console.log(`added ${made.id} (${made.spec.name})${made.missing.length ? `. Still empty: ${made.missing.join(', ')} — get it from the person and set it` : ''}`);
    if (effects.CUTOUT.has(made.spec.id) || effects.REEL[made.spec.id] || (await current()).some((c) => c.effect!.cutout === 'preparing')) await prepare();
  } else if (values.set) {
    await writeFile(file, effects.change(await readFile(file, 'utf8'), values.set, { content, strength }));
    console.log(`changed ${values.set}`);
    if ((await current()).some((c) => c.effect!.cutout === 'preparing')) await prepare();
  } else if (values.remove) {
    await writeFile(file, effects.remove(await readFile(file, 'utf8'), values.remove));
    await writeFile(join(root, 'index.html'), effects.unsound(await readFile(join(root, 'index.html'), 'utf8'), values.remove));
    console.log(`removed ${values.remove}`);
  } else {
    const me = await effects.profile(root);
    console.log(['Effects (content keys in brackets):', ...EFFECTS.filter((e) => !GLASS.has(e.id)).map((e) => `${e.id}  ${e.fields.length ? `[${e.fields.map((f) => f.key).join(', ')}] ` : ''}${effects.CUTOUT.has(e.id) ? '(cut-out) ' : ''}${e.use}`),
      '', `Profile used by cards: ${Object.entries(me).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(', ') || 'nothing saved yet (Settings on the homepage)'}`,
      '', 'In this video:', ...(await current()).map((c) => `${c.id}  ${effect(c.effect!.name).name} at ${c.start.toFixed(2)}s +${c.duration.toFixed(2)}s  ${JSON.stringify(c.effect!.content)}`)].join('\n'));
  }
} else if (command === 'context') {
  const { clean, describe, isEmpty } = await import('./server/context.ts');
  const { readFile } = await import('node:fs/promises');
  const parent = dirname(resolve(directory));
  const read = (name: string) => readFile(join(parent, name), 'utf8').then(JSON.parse).catch(() => undefined);
  const context = clean(await read('.context.json'));
  const words = ((await read('.captions.json')) as { words?: string } | undefined)?.words ?? '';
  const { copyInto } = await import('./server/brandAssets.ts');
  const where = await copyInto(parent, resolve(directory), context.brand.assets);
  console.log(isEmpty(context) && !words.trim() ? 'No context saved. The person can add who they are, their brand and what you should know under Settings > Context.' : describe(context, words, where));
} else if (command === 'endcard') {
  const { add } = await import('./server/endcard.ts');
  const { clean } = await import('./server/context.ts');
  const { cleanPlatforms } = await import('./server/platforms.ts');
  const { readFile } = await import('node:fs/promises');
  const read = (path: string) => readFile(path, 'utf8').then(JSON.parse).catch(() => undefined);
  try {
    const saved = await read(join(resolve(directory), 'production/platforms.json'));
    const platforms = cleanPlatforms(values.platform ? values.platform.split(',') : saved?.platforms);
    const made = await add(resolve(directory), platforms, clean(await read(join(dirname(resolve(directory)), '.context.json'))), { replace: !!values.replace });
    console.log(`End card added at ${made.at}s for ${made.length}s: ${made.lines.join('; ')}. Edit the words in compositions/endcard.html (end-title, end-1-t…). Missing a handle? Tell the person to add it under Settings > Context.`);
  } catch (e) { console.error((e as Error).message); process.exit(1); }
} else if (command === 'crew') {
  const crew = await import('./server/crew.ts');
  const { detectAgent } = await import('./server/channel.ts');
  const who = detectAgent();
  const id = values.id ?? '', task = Number(values.task);
  const print = (v: unknown) => console.log(JSON.stringify(v, null, 2));
  try {
    if (input === 'join') {
      const me = crew.enlist(directory, values.role ?? '', { agent: values.agent ?? who.agent, model: values.model ?? who.model });
      print({ ...me, then: `Stay current: every next returns "updates" (what the person and other agents changed). Run crew ${directory} news --id ${me.id} before editing a file; never undo the person's edits. Tell others what they need with msg. Report steps with: say ${directory} "..." --id ${me.id}. Loop: crew ${directory} next --id ${me.id} --wait 3600 ; do the task ; done --id ${me.id} --task N "summary" ; run next again. Stay connected after the production finishes: stop only when dismissed is true or the person tells you to. If your tool can run a command in the background, run next there and end your turn, you are woken when work arrives; otherwise use --wait 110 and repeat, an empty result is normal.` });
    } else if (input === 'next') print(await crew.next(directory, id, Number(values.wait ?? 0)));
    else if (input === 'add') print({ task: crew.addTask(directory, id, values.title ?? '', values.brief ?? '', (values.files ?? '').split(',').filter(Boolean)) });
    else if (input === 'done') print({ status: crew.finish(directory, id, task, extra ?? '') });
    else if (input === 'back') { crew.sendBack(directory, id, task, extra ?? ''); print({ sent: true }); }
    else if (input === 'msg') { crew.message(directory, id, values.to ?? 'all', extra ?? ''); print({ sent: true }); }
    else if (input === 'news') print({ updates: id ? await crew.catchUp(directory, id) : crew.story(await crew.activity(directory)) });
    else if (input === 'status') print(await crew.crew(directory));
    else throw new Error('use join, next, add, done, back, msg, news or status');
  } catch (e) { console.error((e as Error).message); process.exit(1); }
} else if (command === 'say') {
  const { say, detectAgent } = await import('./server/channel.ts');
  const found = detectAgent();
  if (!input) { console.error('give a message'); process.exit(1); }
  const heard = await say(directory, input, extra, { agent: values.agent ?? found.agent, model: values.model ?? found.model, by: values.id });
  if (!heard) { console.error('STOP: the person pressed Stop. Change nothing more in this video. Go back to waiting for jobs.'); process.exit(1); }
  if (/^ask:/i.test(input)) {
    // A question is only answered if somebody is waiting for the answer, so say exactly how to wait.
    const home = dirname(resolve(directory));
    const [verb, folder] = existsSync(join(home, '.studio')) ? ['agent', home] : ['inbox', resolve(directory)];
    console.log(`Question sent. Do not end your turn and change nothing until the answer arrives. Wait for it now (600 second timeout), and again if nothing arrives:\nnode "${fileURLToPath(import.meta.url)}" ${verb} "${folder}" --wait 600`);
  }
  if (/^done\b/i.test(input)) {
    const { closeListenerTask } = await import('./server/crew.ts');
    closeListenerTask(directory, values.agent ?? found.agent ?? 'Agent', input);
  }
} else if (command === 'inbox') {
  const { detectAgent } = await import('./server/channel.ts');
  const { listen } = await import('./server/crew.ts');
  const who = detectAgent();
  const found = await listen(directory, Number(values.wait ?? 0), { agent: values.agent ?? who.agent, model: values.model ?? who.model });
  if (values.wait) console.error('Stay connected: after handling this (or if nothing arrived), run this inbox command again until the person tells you to stop.');
  console.log(found.length ? JSON.stringify(found, null, 2) : 'no new requests');
} else if (command === 'agent') {
  const { takeRequests, detectAgent } = await import('./server/channel.ts');
  const who = detectAgent();
  const found = await takeRequests(directory, Number(values.wait ?? 0), { agent: values.agent ?? who.agent, model: values.model ?? who.model });
  if (values.wait) console.error('Stay connected: after each job (or if nothing arrived), run this command again until the person tells you to stop.');
  // A job about one video also shows in that video's editor as picked up.
  for (const r of found) if (r.file === 'project' && r.element && /^[\w-]+$/.test(r.element) && existsSync(join(directory, r.element))) await takeRequests(join(directory, r.element), 0, { agent: values.agent ?? who.agent, model: values.model ?? who.model });
  console.log(found.length ? found.map((r) => r.message).join('\n') : 'no new jobs');
} else if (command === 'studio') {
  const { startStudio } = await import('./server/studio.ts');
  const app = await startStudio(directory, Number(values.port ?? 4500), input);
  console.log(`Studio: ${app.url}`);
} else if (command === 'mcp') {
  const { runMcp } = await import('./mcp/mcp.ts');
  await runMcp(directory);
} else if (command === 'edit') {
  const app = await startServer(directory, Number(values.port ?? 4400));
  console.log(`Editor: ${app.url}\nProject: ${app.store.root}`);
} else if (command === 'analyze' || command === 'export') {
  const app = await startServer(directory);
  const chrome = headless(app.url);
  try {
    if (command === 'analyze') {
      if (!input) throw new Error('give a video file');
      const copied = await app.store.importFile(resolve(input), 'reference');
      const result = await chrome.call('analyze', copied.src);
      console.log(`${result.shots.length} shots, ${result.duration.toFixed(2)}s, bpm ${result.bpm ?? 'n/a'}, took ${result.tookSeconds.toFixed(2)}s`);
      for (const s of result.shots) console.log(`  ${s.index}. ${s.start.toFixed(2)}-${s.end.toFixed(2)}s  ${s.palette.slice(0, 3).join(' ')}  ${s.sheet}`);
    } else {
      const format = values.format === 'webm' ? 'webm' : 'mp4';
      const options = {
        format: format as 'mp4' | 'webm',
        ...(values.height && { height: Number(values.height) }), ...(values.fps && { fps: Number(values.fps) }),
        ...(values.quality && { quality: values.quality as 'medium' | 'high' | 'max' }),
      };
      const r = await chrome.call('export', options, `export-${Date.now()}.${format}`);
      console.log(`${join(app.store.root, r.path)}\n${r.width}x${r.height}, ${r.frames} frames in ${r.seconds.toFixed(2)}s (${(r.frames / r.seconds).toFixed(0)} fps), ${(r.bytes / 1e6).toFixed(1)} MB, ${r.encoder}`);
    }
  } finally { await chrome.close(); app.close(); }
} else {
  console.log(HELP);
  process.exit(1);
}
