import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DEFAULTS } from '../src/server/captionConfig.ts';
import { assemble } from '../src/server/autocut.ts';
import { parse, readRoot } from '../src/server/composition.ts';
import { createProject } from '../src/server/starter.ts';
import { cookieFile, profileOf, reelLinks } from '../src/server/instagram.ts';
import { choose } from '../src/server/direct.ts';
import { build, channel, create, cutSettings, downloadArgs, dress, links, list, read, study, type Style } from '../src/server/styles.ts';
import { requests } from '../src/server/channel.ts';
import { compose, lightScreens } from '../src/server/subtitles.ts';
import { H, habits, readPicture, reframes, W, type Measured } from '../src/server/styleMeasure.ts';

// Styles made by these tests stay out of the repo.
process.env.RV_STYLES = await mkdtemp(join(tmpdir(), 'rv-styles-'));

// A blotchy picture, so there is something to line up.
const picture = (x: number, y: number) => 128 + 60 * Math.sin(x / 3.1) * Math.cos(y / 4.3) + 50 * Math.sin((x + 2 * y) / 7);
const frame = (scale = 1, dx = 0, dy = 0) => {
  const out = new Uint8Array(W * H), cx = (W - 1) / 2, cy = (H - 1) / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = picture((x - cx - dx) / scale + cx, (y - cy - dy) / scale + cy);
  return out;
};
const still = (n: number, scale = 1) => Array.from({ length: n }, () => frame(scale));

test('punch cuts, snap zooms and shakes are told apart, and stillness is nothing', () => {
  assert.deepEqual(readPicture(still(20), []), { moves: { zoom: 0, push: 0, pull: 0, shake: 0 }, punches: [] });
  const punched = [...still(10), ...still(10, 1.2)];
  assert.deepEqual(reframes(punched, []), [1], 'found without a scene change');
  assert.equal(readPicture(punched, [1]).punches.length, 1);
  const zoom = [...[1, 1.04, 1.08, 1.12].map((s) => frame(s)), ...still(10, 1.12)];
  assert.equal(readPicture(zoom, []).moves.zoom, 1);
  const shake = [0, 3, -3, 3, -2, 0, 0, 0, 0, 0].map((d) => frame(1, d, 0));
  assert.equal(readPicture(shake, []).moves.shake, 1);
});

const measured = (over: Partial<Measured> = {}): Measured => ({ file: '01.mp4', seconds: 20, width: 1080, height: 1920, shots: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], firstCut: 2, punches: [1.2, 1.2, 1.2, 1.2, 1.2], cutCount: 9, moves: { zoom: 2, push: 0, pull: 0, shake: 1 }, pause: 0.25, bed: true, hits: 4, ...over });

test('habits come from all the videos and become cut settings', () => {
  const h = habits([measured(), measured()]);
  assert.deepEqual([h.videos, h.cuts.shot, h.cuts.perMinute, h.camera.zoom, h.camera.shake, h.sound.music], [2, 2, 27, 0.2, 0.1, true]);
  const s = cutSettings(DEFAULTS, { habits: h } as Style);
  assert.deepEqual([s.cuts.gap, s.cuts.punch, s.cuts.punchScale], [0.25, 'alternate', 1.2]);
});

test('a studied caption look decides how captions are written', () => {
  const captions = { words: 1, chars: 12, letters: 'upper', place: 'middle', size: 120, highlight: false, punctuation: 'none' } as const;
  const settings = cutSettings(DEFAULTS, { habits: habits([measured()]), captions } as unknown as Style);
  const html = compose([{ text: 'stop', start: 0, end: 1 }], { width: 1080, height: 1920, duration: 5 }, settings);
  assert.match(html, />STOP</);
  assert.match(html, /font-size:120px/);
});

test('moves are spread out, skip the opening shot and never double up', () => {
  const taken = new Set<number>();
  const a = choose(10, 0.2, taken), b = choose(10, 0.9, taken);
  assert.equal(a.length, 2);
  assert.equal(new Set([...a, ...b]).size, a.length + b.length);
  assert.ok(![...a, ...b].includes(0));
});

test('only video sites are fetched, and a link can never be read as an option', () => {
  assert.equal(channel('https://www.youtube.com/@someone'), 'https://www.youtube.com/@someone/shorts');
  for (const bad of ['http://youtube.com/@a', 'https://example.com/v', 'https://youtube.com.evil.test/a', '--exec=rm', 'file:///etc/passwd']) assert.throws(() => channel(bad), Error, bad);
  const args = downloadArgs(['https://tiktok.com/@a'], '/x');
  assert.deepEqual(args.slice(-2), ['--', 'https://tiktok.com/@a']);
  assert.ok(args.includes('--ignore-config'));
});

test('a style is built, survives a bad video, dresses a take, and reports failure', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-style-'));
  const made = await create(home, 'Fast Creator!', 'https://tiktok.com/@a');
  assert.equal(made.id, 'fast-creator');
  let n = 0;
  await build(home, made.id, async (_, into) => { for (const f of ['01.mp4', '02.mp4']) await writeFile(join(into, f), 'x'); }, async () => { if (n++) throw new Error('broken'); return measured(); });
  const style = await read(made.id);
  assert.deepEqual([style.status, style.habits!.videos], ['ready', 1]);

  const root = join(home, 'take');
  await createProject(root, '9:16', 'blank');
  const parts = Array.from({ length: 10 }, (_, i) => ({ start: i * 2, end: i * 2 + 2, words: [{ text: 'hi', start: i * 2, end: i * 2 + 1 }] }));
  for (const [file, content] of Object.entries(assemble(parts, 'assets/take.mp4', { width: 1080, height: 1920 }, '', DEFAULTS, false).files)) await writeFile(join(root, file), content);
  const shots = parts.map((p, i) => ({ id: `cut-s${String(i + 1).padStart(2, '0')}`, from: i * 2, length: 2, words: p.words }));
  assert.deepEqual(await dress(root, style, shots), { moves: 3, effects: 4, graphics: 0, broll: 0 });
  const moved = parse(await readFile(join(root, 'compositions/cut.html'), 'utf8')).clips.filter((c) => c.move);
  assert.deepEqual([moved.filter((s) => s.move === 'zoom').length, moved.filter((s) => s.move === 'shake').length, moved[0].move], [2, 1, 'static']);
  assert.equal(readRoot(await readFile(join(root, 'index.html'), 'utf8')).sounds.length, 4);

  const failed = await create(home, 'x', 'https://instagram.com/reel/abc');
  await build(home, failed.id, async () => {});
  assert.match((await list(home)).find((s) => s.id === failed.id)!.error!, /add at least one video/);
});

test('Instagram takes a profile or reel links', () => {
  assert.equal(links('https://www.instagram.com/reel/Cx1_a-b/\nhttps://instagram.com/someone/reel/Zz9/ ').length, 2);
  assert.equal(links('https://www.instagram.com/some.one/').length, 1);
  assert.throws(() => links('https://instagram.com/a https://instagram.com/reel/b'), /one profile link/);
  assert.throws(() => links('https://instagram.com/explore/tags/x'), /profile link or reel/);
  assert.throws(() => links(Array.from({ length: 11 }, (_, i) => `https://instagram.com/reel/a${i}`).join(' ')), /up to 10/);
  // Links pasted with no space between them, with commas, or without https:// all come apart.
  assert.deepEqual(links('https://www.instagram.com/reel/AAA/https://www.instagram.com/reel/BBB/,instagram.com/reel/CCC/'), ['https://www.instagram.com/reel/AAA/', 'https://www.instagram.com/reel/BBB/', 'https://instagram.com/reel/CCC/']);
  assert.equal(links('https://instagram.com/reel/A/ https://instagram.com/reel/A/').length, 1);
});

test('a profile gives its latest reels, and the temporary sign-in file is removed after use', async () => {
  assert.deepEqual([profileOf('https://instagram.com/a_b/reels/'), profileOf('https://instagram.com/reel/x'), profileOf('https://instagram.com.evil.test/a')], ['a_b', null, null]);
  assert.deepEqual(reelLinks(['/a/reel/x1/', '/reel/x1/', '/a/reel/y2/?z', '/p/q/'], 10), ['https://www.instagram.com/reel/x1/', 'https://www.instagram.com/reel/y2/']);
  const jar = cookieFile([{ name: 'sessionid', value: 's', domain: '.instagram.com', path: '/', expires: -1, secure: true }, { name: 'other', value: 'o', domain: '.example.com', path: '/', expires: 1, secure: false }]);
  assert.match(jar, /\.instagram\.com\tTRUE\t\/\tTRUE\t0\tsessionid\ts/);
  assert.doesNotMatch(jar, /example/);

  const home = await mkdtemp(join(tmpdir(), 'rv-ig-'));
  const made = await create(home, 'ig', 'https://instagram.com/someone');
  const cookies = join(home, 'jar.txt');
  await writeFile(cookies, jar);
  let asked: unknown;
  await build(home, made.id, async (urls, into, used) => { asked = [urls, used]; await writeFile(join(into, '01.mp4'), 'x'); }, async () => measured(), async () => ({ links: ['https://www.instagram.com/reel/x1/'], cookies }));
  assert.deepEqual(asked, [['https://www.instagram.com/reel/x1/'], cookies]);
  await assert.rejects(readFile(cookies), /ENOENT/);
  assert.equal((await read(made.id)).status, 'ready');
});

test('a style writes its own captions, dark over a white screen', () => {
  const light = lightScreens('<div id="b" class="clip" data-added="" data-follows="m" data-start="2" data-duration="1" data-track-index="3" data-light="" style="x"></div>');
  assert.deepEqual(light, [[2, 3]]);
  const size = { width: 1080, height: 1920, duration: 5 }, words = [{ text: 'on dark', start: 0, end: 1 }, { text: 'on white', start: 2.1, end: 2.9 }];
  const soft = { ...DEFAULTS, style: { ...DEFAULTS.style, look: 'soft', words: 1 } };
  const made = compose(words, size, soft, light);
  assert.equal(made.match(/ data-dark=""/g)?.length, 1);
  assert.match(made, /data-look="soft"/);
});

test('a very short caption never runs into the next one', () => {
  const html = compose([{ text: 'it', start: 1, end: 1.02 }, { text: 'again', start: 1.05, end: 2 }], { width: 1080, height: 1920, duration: 5 }, DEFAULTS);
  assert.match(html, /data-start="1.00" data-duration="0.05"/);
});

test('a finished clone queues a study for the agent, and what the agent writes is cleaned', async () => {
  const home = await mkdtemp(join(tmpdir(), 'rv-study-'));
  const made = await create(home, 'watched', 'https://tiktok.com/@a');
  await build(home, made.id, async (_, into) => { await writeFile(join(into, '01.mp4'), 'x'); }, async () => measured());
  assert.match((await requests(home))[0].message, /STUDY\.md/);
  assert.equal((await read(made.id)).recipe, null);
  await writeFile(join(process.env.RV_STYLES!, made.id, 'recipe.json'), JSON.stringify({ summary: 'fast', motion: ['cards', 7, 'x'.repeat(999)], captions: { words: 99 } }));
  const style = await read(made.id);
  assert.deepEqual([style.recipe!.summary, style.recipe!.motion.length, style.recipe!.motion[1].length, style.captions!.words], ['fast', 2, 300, 6]);
  assert.deepEqual((await study(made.id)).videos.map((v) => [v.file, v.cuts]), [['01.mp4', 9]]);
});
