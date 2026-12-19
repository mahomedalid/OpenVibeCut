import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidatesText, fit, fitText, cutArgs, heatOver, parseCaptions, rangeArgs, readPicks, safeLink, seconds, streamsOf, transcript, windows } from '../src/server/clipper.ts';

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

test('the downloader fallback fetches only the picked seconds, with the link after `--`', () => {
  const args = rangeArgs('https://youtu.be/x', { id: '01', start: 750, end: 800, hook: '', why: '' }, 'o.mp4', 3600);
  assert.equal(args[args.indexOf('--download-sections') + 1], '*749.00-801.00');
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
