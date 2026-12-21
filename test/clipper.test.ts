import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closeAt, openAt, candidatesText, fit, fitText, cutArgs, heatOver, parseCaptions, rangeArgs, readPicks, safeLink, seconds, streamsOf, transcript, windows } from '../src/server/clipper.ts';

const talk = (from: number, to: number, step = 0.5) => Array.from({ length: Math.floor((to - from) / step) }, (_, i) => ({ text: `w${i}${i % 8 === 7 ? '.' : ''}`, start: from + i * step, end: from + i * step + 0.4 }));

test('times are read in every common form', () => {
  assert.equal(seconds('750'), 750);
  assert.equal(seconds('12:30'), 750);
  assert.equal(seconds('1:02:03.5'), 3723.5);
  assert.throws(() => seconds('soon'));
});

test('only https links are accepted', () => {
  assert.equal(safeLink(' https://youtu.be/abc '), 'https://youtu.be/abc');
  assert.throws(() => safeLink('file:///etc/passwd'));
  assert.throws(() => safeLink('--exec=rm'));
});

test('platform captions become words, each ending where the next begins', () => {
  const json = JSON.stringify({ events: [{ tStartMs: 1000, dDurationMs: 3000, segs: [{ utf8: 'hello' }, { utf8: ' there', tOffsetMs: 400 }, { utf8: ' friend', tOffsetMs: 900 }] }, { tStartMs: 4000, segs: [{ utf8: '\n' }] }] });
  assert.deepEqual(parseCaptions(json), [
    { text: 'hello', start: 1, end: 1.4 },
    { text: 'there', start: 1.4, end: 1.9 },
    { text: 'friend', start: 1.9, end: 2.6 },
  ]);
});

test('heat is averaged over the stretch asked for', () => {
  const heat = [{ start: 0, end: 10, value: 0.2 }, { start: 10, end: 20, value: 1 }];
  assert.equal(heatOver(heat, 5, 15), 0.6);
  assert.equal(heatOver([], 0, 10), 0);
});

test('stretches start and end on sentence edges, hottest first, never overlapping', () => {
  const words = talk(0, 300);
  const heat = [{ start: 0, end: 300, value: 0.1 }, { start: 120, end: 180, value: 0.9 }];
  const found = windows(words, heat, { count: 3 });
  assert.ok(found.length >= 2);
  for (const w of found) { assert.ok(w.end - w.start >= 25 && w.end - w.start <= 75); assert.ok(words.some((x) => x.start === w.start)); }
  for (const [i, a] of found.entries()) for (const b of found.slice(i + 1)) assert.ok(a.end <= b.start || b.end <= a.start);
  assert.ok(found.some((w) => w.start >= 100 && w.end <= 200 && w.heat > 0.5));
});

test('the transcript carries a time on every sentence, and says when there is no replay curve', () => {
  const words = talk(0, 70);
  const text = transcript({ title: 'Talk', duration: 70, heat: [], chapters: [{ start: 0, end: 70, title: 'Intro' }], words });
  assert.match(text, /\[0:00\.0\] w0 w1/);
  assert.match(text, /not published/);
  assert.match(text, /Chapters: 0:00\.0 Intro/);
  assert.match(candidatesText([], { heat: [], captions: 'none' }), /no captions/);
});

test('picks are read one a line, and must be short enough', () => {
  const picks = readPicks('# my picks\n01 12:30-13:20 | I never told anyone | the confession\n14:00-14:45 | second one');
  assert.deepEqual(picks.map((p) => [p.id, p.start, p.end, p.hook]), [['01', 750, 800, 'I never told anyone'], ['02', 840, 885, 'second one']]);
  assert.throws(() => readPicks('01 0:00-0:02 | too short'), /not a short/);
  assert.throws(() => readPicks('01 0:00-9:00 | too long'), /not a short/);
  assert.throws(() => readPicks('nonsense'), /write it as/);
});

test('direct streams are chosen from the page data, and clips are cut from them', () => {
  const info = { formats: [
    { url: 'https://v/720', vcodec: 'avc1', acodec: 'none', height: 720, ext: 'mp4', protocol: 'https' },
    { url: 'https://v/2160', vcodec: 'vp9', acodec: 'none', height: 2160, ext: 'webm', protocol: 'https' },
    { url: 'https://v/1080', vcodec: 'avc1', acodec: 'none', height: 1080, ext: 'mp4', protocol: 'https' },
    { url: 'https://a/low', vcodec: 'none', acodec: 'mp4a', abr: 48, ext: 'm4a', protocol: 'https' },
    { url: 'https://a/high', vcodec: 'none', acodec: 'mp4a', abr: 128, ext: 'm4a', protocol: 'https' },
    { url: 'https://s/board', vcodec: 'none', acodec: 'none', ext: 'mhtml', protocol: 'mhtml' },
  ] };
  const streams = streamsOf(info, 1)!;
  assert.equal(streams.video.url, 'https://v/1080');
  assert.equal(streams.audio?.url, 'https://a/high');
  const args = cutArgs(streams, 11, 52, 'out.mp4');
  assert.deepEqual(args.slice(args.indexOf('-ss'), args.indexOf('-ss') + 4), ['-ss', '11.00', '-i', 'https://v/1080']);
  assert.ok(args.includes('-t') && args.at(-1) === 'out.mp4');
  assert.equal(streamsOf({ formats: [] }), undefined);
});

test('a dubbed audio track is never chosen, even when it has the best bitrate', () => {
  const info = { formats: [
    { url: 'https://v/1080', vcodec: 'avc1', acodec: 'none', height: 1080, ext: 'mp4', protocol: 'https' },
    { url: 'https://a/hindi?xtags=acont%3Ddubbed%3Alang%3Dhi', vcodec: 'none', acodec: 'opus', abr: 160, ext: 'webm', protocol: 'https' },
    { url: 'https://a/german', vcodec: 'none', acodec: 'mp4a', abr: 130, ext: 'm4a', protocol: 'https', format_note: 'German (Germany), dubbed-auto, medium' },
    { url: 'https://a/english', vcodec: 'none', acodec: 'mp4a', abr: 128, ext: 'm4a', protocol: 'https', format_note: 'English (US) original (default), medium' },
  ] };
  assert.equal(streamsOf(info, 1)?.audio?.url, 'https://a/english');
});

test('the downloader fallback fetches only the picked seconds, with the link after `--`', () => {
  const args = rangeArgs('https://youtu.be/x', { id: '01', start: 750, end: 800, hook: '', why: '' }, 'o.mp4', 3600);
  assert.equal(args[args.indexOf('--download-sections') + 1], '*745.00-805.00');
  assert.deepEqual(args.slice(-2), ['--', 'https://youtu.be/x']);
});

test('the fit says whether the video can give the clips asked for', () => {
  const words = talk(0, 300);
  const enough = fit(words, [], { clips: 3, least: 30, most: 60 });
  assert.ok(enough.room >= 3);
  assert.match(fitText(enough), /Enough room for 3/);
  const short = fit(talk(0, 90), [], { clips: 8, least: 30, most: 60 });
  assert.ok(short.room < 8);
  assert.match(fitText(short), /Short by \d+/);
  assert.match(fitText(fit(words, [], {})), /any number of clips of 25–75 s/);
});

test('the format, video style and caption look chosen on the home page reach every clip', async () => {
  const { mkdtemp, readFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { queueClip } = await import('../src/server/agentJobs.ts');
  const home = await mkdtemp(join(tmpdir(), 'rv-clip-'));
  await queueClip(home, 'talk', { url: 'https://youtu.be/abc', format: '9:16', style: 'my-style', template: 'clean' });
  const job = await readFile(join(home, 'talk/CLIP.md'), 'utf8');
  assert.match(job, /--ratio 9:16 --style "my-style" --template "clean"/);
  assert.match(job, /production\/EDIT\.md/);
  await queueClip(home, 'wide', { url: 'https://youtu.be/abc', format: '16:9' });
  assert.match(await readFile(join(home, 'wide/CLIP.md'), 'utf8'), /--ratio 16:9/);
});

test('the clip opens where the picked opening words are said, not where the published captions say', () => {
  const w = (text: string, start: number) => ({ text, start, end: start + 0.3 });
  const heard = [w('love', 0.2), w('life.', 0.6), w('For', 1.5), w('so', 1.8), w('many', 2.1), w('of', 2.4), w('us', 2.7)];
  assert.ok(Math.abs(openAt(heard, "For so many of us, it's that", 0.9) - 1.38) < 0.01, 'found by the words');
  assert.ok(Math.abs(openAt(heard, 'something else entirely', 1.3) - 1.38) < 0.01, 'else the nearest sentence start');
  assert.ok(Math.abs(openAt([], 'nothing heard', 0.85) - 0.7) < 0.01, 'else the plan');
});

test('the clip ends where the sentence nearest the planned end ends', () => {
  const w = (text: string, end: number) => ({ text, start: end - 0.3, end });
  const heard = [w('one.', 10), w('two', 12), w('three.', 14.5), w('four.', 20)];
  assert.ok(Math.abs(closeAt(heard, 13) - 14.65) < 0.01, 'the closer sentence end');
  assert.ok(Math.abs(closeAt(heard, 40) - 40.2) < 0.01, 'no sentence near: the plan');
});

test('a pick list that would clash is refused before anything is fetched', async () => {
  const { checkPicks } = await import('../src/server/clipper.ts');
  const pick = (id: string, start: number, end: number) => ({ id, start, end, hook: '', why: '' });
  assert.throws(() => checkPicks([]), /no picks/);
  assert.throws(() => checkPicks([pick('01', 0, 30), pick('01', 60, 90)]), /two picks are numbered 01/);
  assert.throws(() => checkPicks([pick('01', 0, 40), pick('02', 30, 70)]), /overlap/);
  assert.throws(() => checkPicks([pick('01', 700, 730)], 600), /after the video ends/);
  // A pick that runs a little past the end is trimmed to it, and touching picks are fine.
  assert.equal(checkPicks([pick('01', 570, 610)], 600)[0].end, 600);
  assert.equal(checkPicks([pick('01', 0, 30), pick('02', 30, 60)]).length, 2);
});

test('one clip failing to download never stops the others, and is recorded with its reason', async () => {
  const { mkdtemp, writeFile, readFile, readdir } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fetchPicks } = await import('../src/server/clipper.ts');
  const work = await mkdtemp(join(tmpdir(), 'rv-fetch-'));
  // Nothing answers on this address, and no downloader is found: every cut fails fast and without the network.
  await writeFile(join(work, 'source.json'), JSON.stringify({ url: 'https://127.0.0.1:9/v', id: 'v', title: 'T', duration: 600, chapters: [], heat: [], words: [], captions: 'none' }));
  await writeFile(join(work, 'streams.json'), JSON.stringify({ video: { url: 'https://127.0.0.1:9/video' }, headers: {}, got: Date.now() }));
  const before = process.env.RV_YTDLP;
  process.env.RV_YTDLP = join(work, 'no-such-downloader');
  try {
    const lines: string[] = [];
    const result = await fetchPicks(work, [{ id: '01', start: 10, end: 40, hook: '', why: '' }, { id: '02', start: 100, end: 130, hook: '', why: '' }], (l) => lines.push(l));
    assert.deepEqual(result.made, []);
    assert.deepEqual(result.failed.map((f) => f.id).sort(), ['01', '02']);
    assert.match(result.failed[0].error, /downloader is missing/);
    const state = JSON.parse(await readFile(join(work, 'fetch.json'), 'utf8'));
    assert.equal(state['01'].state, 'failed');
    assert.equal(state['02'].state, 'failed');
    // No half-written cut is left behind for a retry to mistake for a finished one.
    assert.deepEqual((await readdir(work)).filter((f) => f.startsWith('.fetch-')), []);
  } finally {
    if (before === undefined) delete process.env.RV_YTDLP; else process.env.RV_YTDLP = before;
  }
});

test('a fetch only reuses clips from the same source video', async (t) => {
  const { mkdir, mkdtemp, readFile, rm, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fetchPicks } = await import('../src/server/clipper.ts');
  const home = await mkdtemp(join(tmpdir(), 'rv-clip-ownership-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const work = join(home, 'work'), project = join(home, 'talk-01');
  const metadata = join(project, 'production', 'clip.json');
  const media = join(project, 'assets', 'clip.mp4');
  const url = 'https://youtu.be/original';
  const pick = { id: '01', start: 10, end: 40, hook: '', why: '' };
  await mkdir(work);
  await mkdir(join(project, 'production'), { recursive: true });
  await mkdir(join(project, 'assets'));
  await writeFile(media, 'existing clip');
  const scan = (source: string) => writeFile(join(work, 'source.json'), JSON.stringify({ url: source, duration: 600 }));
  const fetch = (p = pick) => fetchPicks(work, [p], undefined, 1, { into: home, prefix: 'talk' });

  await scan(url);
  await writeFile(metadata, JSON.stringify({ start: 10, end: 40, group: 'talk' }));
  await writeFile(join(project, 'production', 'clip.md'), `# Clip 01\n\nFrom Original (${url}), 0:10.0–0:40.0 (the file holds 5 s extra each side).\n\nHook: \n\nWhy: \n`);
  assert.deepEqual(await fetch(), { made: [project], failed: [] });

  await writeFile(metadata, JSON.stringify({ start: 10, end: 40, group: 'talk', source: url }));
  assert.deepEqual(await fetch(), { made: [project], failed: [] });

  await scan('https://youtu.be/another');
  for (const selection of [pick, { ...pick, start: 20 }]) {
    const { made, failed } = await fetch(selection);
    assert.deepEqual(made, []);
    assert.match(failed[0]?.error ?? '', /already exists and is not a clip of this video/);
  }
  assert.equal(await readFile(media, 'utf8'), 'existing clip');
});
