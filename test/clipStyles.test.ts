import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addHeadline, tidyHeadline, CLIP_STYLES, HOOKS, cleanSettings, clipStyle, hookHeadline, resolve, settingsOf } from '../src/server/clipStyles.ts';
import { TEMPLATES } from '../src/server/captionConfig.ts';
import { splitLong } from '../src/server/autocut.ts';
import { placeFor, subject, subjectX } from '../src/server/reframe.ts';
import { parse } from '../src/server/composition.ts';

test('every clip edit names caption and headline looks that exist', async () => {
  const engine = await import('node:fs/promises').then((f) => f.readFile(new URL('../src/captions/styles.js', import.meta.url), 'utf8'));
  for (const s of CLIP_STYLES) {
    assert.ok(TEMPLATES.some((t) => t.id === s.captions && t.clip), `${s.id}: captions ${s.captions}`);
    assert.ok(engine.includes(`"id":"${s.hook!.look}"`), `${s.id}: hook ${s.hook!.look}`);
    assert.ok(s.shot >= 1.5 && s.every >= 1);
  }
  assert.equal(clipStyle('podcast')?.name, 'Podcast');
  assert.equal(clipStyle('nope'), undefined);
});

const captions = (lines: [string, number, number][]) => `<template id="captions"><div id="captions-root" data-composition-id="captions" data-width="1080" data-height="1920" data-duration="20">
${lines.map(([text, start, end], i) => {
  const id = `cap-${String(i + 1).padStart(3, '0')}`;
  return `      <div id="${id}" class="clip" data-added="" data-start="${start}" data-duration="${end - start}" data-track-index="1" data-look="neue">
        <div id="${id}-t" data-added="" style="left:70px;top:1205px;width:940px;z-index:50;font-size:100px;line-height:1.2;text-align:center">${text}</div>
      </div>`;
}).join('\n')}
</div></template>`;

test('the opening words become one large headline that ends with the first sentence', () => {
  const made = captions([['You miss', 0, 0.6], ['a ghost.', 0.6, 1.6], ['Person doesn\'t', 1.6, 2.3], ['exist anymore', 2.3, 3]]);
  const out = hookHeadline(made, { width: 1080, height: 1920, duration: 20 }, clipStyle('podcast')!, 1.6);
  const { clips, elements } = parse(out);
  const caps = clips.filter((c) => c.id.startsWith('cap-'));
  assert.equal(caps.length, 3, 'the two hook captions are one now');
  assert.equal(elements.find((e) => e.id === 'cap-001-t')?.text, 'You miss a ghost.');
  assert.match(out, /id="cap-001"[^>]*data-look="inter-stack"/);
  assert.equal(caps[0].duration, 1.6);
  const px = parseFloat(elements.find((e) => e.id === 'cap-001-t')!.style['font-size']);
  assert.ok(px >= 60 && px <= 100, 'a hook is a modest headline, not a poster');
});

test('long shots split in the gap between words, so a short has something to punch into', () => {
  const words = Array.from({ length: 24 }, (_, i) => ({ text: i === 9 ? 'end.' : 'word', start: i * 0.5, end: i * 0.5 + 0.4 }));
  const parts = splitLong([{ start: 0, end: 12, words }], 3);
  assert.ok(parts.length >= 3);
  assert.equal(parts[0].start, 0);
  assert.equal(parts.at(-1)!.end, 12);
  for (let i = 1; i < parts.length; i++) {
    assert.equal(parts[i].start, parts[i - 1].end, 'nothing is lost between shots');
    // Every cut falls in a gap between two words.
    assert.ok(words.some((w, n) => words[n + 1] && parts[i].start > w.end && parts[i].start < words[n + 1].start));
  }
  assert.equal(splitLong([{ start: 0, end: 12, words }], 0).length, 1, 'no limit, no split');
});

test('the tall frame moves across to the face and stays inside the picture', () => {
  const W = 96, H = 54, P = W * H;
  // A grey room with a skin-toned face at a third of the way across.
  const frame = new Uint8Array(P * 3).fill(128);
  for (let y = 8; y < 24; y++) for (let x = 28; x < 36; x++) { frame[y * W + x] = 150; frame[P + y * W + x] = 105; frame[2 * P + y * W + x] = 155; }
  const x = subjectX([frame, frame, frame, frame], 0, 1)!;
  assert.ok(Math.abs(x - 0.33) < 0.05, String(x));
  const wide = { width: 1920, height: 1080 }, tall = { width: 1080, height: 1920 };
  assert.equal(placeFor(0.5, wide, tall), 50);
  assert.equal(placeFor(0, wide, tall), 0);
  assert.equal(placeFor(1, wide, tall), 100);
  assert.equal(placeFor(0.3, tall, tall), 50, 'nothing to move when the shapes match');
  assert.equal(subjectX([new Uint8Array(P * 3).fill(128)], 0, 1), undefined, 'no face, no move');
});

test('settings: every recipe round-trips, and bad input falls back to the default', () => {
  for (const r of CLIP_STYLES) {
    const settings = settingsOf(r);
    assert.deepEqual(cleanSettings(settings), settings, r.id);
    const edit = resolve(settings);
    assert.equal(edit.captions, r.captions);
    assert.equal(edit.punch, r.punch);
  }
  const bad = cleanSettings({ recipe: 'nope', captions: 7, hook: 'no-such-look', zoom: 'yes' });
  assert.equal(bad.captions, CLIP_STYLES[0].captions);
  assert.equal(bad.hook, CLIP_STYLES[0].hook?.look);
  assert.equal(bad.zoom, true);
  assert.equal(cleanSettings({ captions: 'neue' }, ['other']).captions, CLIP_STYLES[0].captions, 'a look that is not offered is not taken');
});

test('settings: each part off leaves that part out of the edit', () => {
  const off = resolve({ ...settingsOf(CLIP_STYLES[2]), captions: null, hook: null, zoom: false, camera: false, transition: 'none', sfx: false, cleanup: false });
  assert.equal(off.captions, null);
  assert.equal(off.hook, null);
  assert.equal(off.punch, 'off');
  assert.equal(off.move, 'static');
  assert.deepEqual(off.transitions, []);
  assert.equal(off.whoosh || off.boom, false);
  assert.equal(off.cleanup, false);
  const on = resolve({ ...settingsOf(CLIP_STYLES[0]), hook: HOOKS[1][0] });
  assert.equal(on.hook?.look, HOOKS[1][0]);
});

test('a written headline is tidied by the hook rules and set over the opening as its own line', () => {
  assert.equal(tidyHeadline('"Nobody tells you this about hiring."'), 'Nobody tells you this about hiring');
  assert.equal(tidyHeadline('STOP POSTING EVERY DAY'), 'Stop posting every day');
  assert.equal(tidyHeadline('one two three four five six seven eight nine ten eleven twelve').split(' ').length, 10);
  assert.equal(tidyHeadline('Wow'), '', 'one word is not a headline');
  const made = captions([['You miss', 0, 0.6], ['a ghost.', 0.6, 1.6]]).replace('</div></template>', '      <canvas width="1080" height="1920"></canvas>\n</div></template>');
  const out = addHeadline(made, { width: 1080, height: 1920, duration: 20 }, clipStyle('podcast')!, 'Nobody tells you this');
  const { clips, elements } = parse(out);
  assert.equal(clips.filter((c) => c.id.startsWith('cap-')).length, 3, 'the spoken captions stay');
  assert.equal(elements.find((e) => e.id === 'cap-hook-t')?.text, 'Nobody tells you this');
  assert.match(out, /id="cap-hook"[^>]*data-look="inter-stack"/);
  assert.ok(parseFloat(clips.find((c) => c.id === 'cap-hook')!.duration as unknown as string) <= 3.2);
});

test('a still skin-coloured wall loses to a face that moves', () => {
  const W = 96, H = 54, plane = W * H;
  const frame = (n: number) => {
    const f = new Uint8Array(plane * 3).fill(128);
    f.fill(30, 0, plane);
    const patch = (x0: number, x1: number, luma: number) => { for (let y = 10; y < 22; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; f[i] = luma; f[plane + i] = 100; f[plane * 2 + i] = 150; } };
    patch(70, 84, 120);                      // wood: the same every frame
    patch(14, 28, n % 2 ? 150 : 110);        // a face: its light changes as it talks
    return f;
  };
  const all = Array.from({ length: 8 }, (_, n) => frame(n));
  const found = subject(all, 0, 2.5)!;
  assert.ok(found.x < 0.4, `the moving face is on the left, not the wall (${found.x})`);
  assert.ok(found.y > 0.1 && found.y < 0.5);
});
