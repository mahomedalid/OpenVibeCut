import { buildMotion, templatePrompt } from '../src/server/motion.ts';
import { readRoot as rootOf, setAudio } from '../src/server/composition.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addElement, parse, removeElement, setBrand, setFootage, setMedia, setStyle, setText, setTiming } from '../src/server/composition.ts';

const SOURCE = `<template>
  <div id="root"><div id="p-q">
    <div id="a" class="clip" data-start="1" data-duration="2">
      <div id="a-title" class="t wide" style="top:4px"><span>Hello</span></div>
      <div id="a-box"></div>
    </div>
  </div></div>
  <script>
    const x = 1 < 2; css('a-box', {});
  </script>
</template>
`;

test('gradient paint can be written to an element, scripts and urls cannot', () => {
  const html = '<template><div id="s" class="clip" data-start="0" data-duration="1"><div id="t">Hello</div></div></template>';
  const out = setStyle(html, 't', { 'background-image': 'linear-gradient(135deg, #c6f24e, #0a84ff)', '-webkit-background-clip': 'text', 'background-clip': 'text', color: 'transparent', 'text-align': 'center' });
  assert.match(out, /background-image:linear-gradient\(135deg, #c6f24e, #0a84ff\)/);
  assert.throws(() => setStyle(html, 't', { 'background-image': 'url(https://x.test/a.png)' }), /not allowed/);
});

test('parses clips and elements', () => {
  const c = parse(SOURCE);
  assert.deepEqual(c.clips, [{ id: 'a', start: 1, duration: 2, offset: 1, rate: 1 }]);
  assert.deepEqual(c.elements.map((e) => [e.id, e.kind, e.text]), [['a-title', 'text', 'Hello'], ['a-box', 'box', undefined]]);
});

test('text edit keeps wrapper and escapes markup', () => {
  const out = setText(SOURCE, 'a-title', 'A <b>\nB');
  assert.match(out, /<span>A &lt;b&gt;<br>B<\/span>/);
  assert.equal(parse(out).elements[0].text, 'A <b>\nB');
  assert.equal(out.split('<script>')[1], SOURCE.split('<script>')[1]);
});

test('style merges, removes and refuses injection', () => {
  const out = setStyle(SOURCE, 'a-title', { translate: '5px 6px' });
  assert.deepEqual(parse(out).elements[0].style, { top: '4px', translate: '5px 6px' });
  assert.deepEqual(parse(setStyle(out, 'a-title', { translate: '' })).elements[0].style, { top: '4px' });
  for (const bad of [{ color: 'red;top:0' }, { background: 'url(http://x)' }, { position: 'fixed' }]) assert.throws(() => setStyle(SOURCE, 'a-title', bad as unknown as Record<string, string>));
});

test('timing records which part of the animation to show', () => {
  const out = setTiming(SOURCE, 'a', { start: 3, duration: 1, offset: 1.5, rate: 2 });
  assert.deepEqual(parse(out).clips[0], { id: 'a', start: 3, duration: 1, offset: 1.5, rate: 2 });
  assert.throws(() => setTiming(SOURCE, 'a', { start: -1, duration: 1, offset: 0, rate: 1 }));
});

test('added elements can be removed, originals cannot', () => {
  const out = addElement(SOURCE, 'a', 'added-1', { type: 'text', text: 'New' });
  assert.equal(parse(out).elements.at(-1)!.added, true);
  assert.equal(parse(removeElement(out, 'added-1')).elements.length, 2);
  assert.throws(() => removeElement(SOURCE, 'a-box'));
  assert.throws(() => addElement(SOURCE, 'a', 'x', { type: 'image', src: 'assets/../../x' }));
});

test('music can be added to a video that has none', () => {
  const index = '<body>\n    <div id="main" data-composition-id="main" data-duration="9" data-width="1280" data-height="720">\n    </div>\n</body>';
  const added = setAudio(index, { src: 'assets/song.m4a' });
  assert.deepEqual(rootOf(added).audio, { src: 'assets/song.m4a', volume: 1 });
  assert.equal(rootOf(setAudio(added, { volume: 0.5 })).audio!.volume, 0.5);
  assert.throws(() => setAudio(index, { volume: 1 }), /add a music file/);
});

test('footage sits beside its shot, follows it, and can be trimmed, heard and removed', () => {
  const html = '<template><div id="root"><div id="a-s" class="clip" data-start="1" data-duration="2"><div id="a-s-slot" data-slot="Close-up. Film it." style="left:0px;top:0px;width:100px;height:200px"></div></div></div></template>';
  let out = setFootage(html, 'a-s-slot', 'assets/me.mp4');
  let clip = parse(out).clips.find((c) => c.id === 'a-s-footage')!;
  assert.deepEqual([clip.start, clip.duration, clip.footage!.kind, clip.footage!.sound], [1, 2, 'video', false]);
  assert.match(out, /<\/div>\s*<video id="a-s-footage"/);
  out = setTiming(out, 'a-s', { start: 3, duration: 1, offset: 3, rate: 1 });
  assert.equal(parse(out).clips.find((c) => c.id === 'a-s-footage')!.start, 3);
  out = setMedia(out, 'a-s-footage', { trim: 4.5, sound: true });
  clip = parse(out).clips.find((c) => c.id === 'a-s-footage')!;
  assert.deepEqual([clip.footage!.trim, clip.footage!.sound], [4.5, true]);
  assert.doesNotMatch(out, /\smuted/);
  out = setFootage(out, 'a-s-slot', 'assets/other.jpg');
  assert.equal(parse(out).clips.filter((c) => c.footage).length, 1);
  assert.equal(parse(removeElement(out, 'a-s-footage')).clips.length, 1);
  assert.throws(() => setFootage(out, 'a-s-slot', 'https://x.test/a.mp4'), /path/);
});

test('a brand change reaches every place the words and colours appear', () => {
  const source = buildMotion('punch')['compositions/cut.html'];
  const out = setBrand(source, { name: 'Orbit', cta: 'Join', accent: '#ff0000' });
  const made = parse(out);
  assert.deepEqual([made.brand!.name, made.brand!.cta, made.brand!.accent], ['Orbit', 'Join', '#ff0000']);
  assert.doesNotMatch(out, /Snapfit/);
  assert.match(out, /Orbit {2}· {2}Orbit/);
  assert.match(out, /<div data-initial[^>]*>O<\/div>/);
  assert.throws(() => setBrand(source, { accent: 'red;}' }), /colours/);
});

test('a template prompt carries the brand and asks for what is missing', () => {
  const prompt = templatePrompt('punch', { name: 'Orbit' });
  assert.match(prompt, /9:16 product video for Orbit/);
  assert.match(prompt, /Headline: \[headline\]/);
  assert.doesNotMatch(prompt, /Snapfit/);
});
