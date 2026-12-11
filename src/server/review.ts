import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parse, readRoot } from './composition.ts';

/** An editor's first pass done by measurement: pacing, reading time, safe areas, missing footage and sound. */
export async function review(directory: string) {
  const root = resolve(directory);
  const video = readRoot(await readFile(join(root, 'index.html'), 'utf8'));
  const files = (await readdir(join(root, 'compositions'))).filter((f) => f.endsWith('.html') && f !== 'captions.html').sort(); // captions are speech, not shots
  const parts = await Promise.all(files.map(async (f) => parse(await readFile(join(root, 'compositions', f), 'utf8'))));
  const footage = parts.flatMap((p) => p.clips.filter((c) => c.footage));
  const shots = parts.flatMap((p) => p.clips.filter((c) => !c.footage).map((c) => ({ ...c, elements: p.elements.filter((e) => e.clip === c.id) }))).sort((a, b) => a.start - b.start);
  const tall = video.height > video.width;
  const limit = tall ? 4 : 6, notes: string[] = [];
  const name = (id: string) => id.replace(/^[a-z]+-/, '');

  if (!shots.length) return { shots: [], notes: ['No timed shots found.'] };
  if (tall && shots[0].duration > 3) notes.push(`Hook: the first shot runs ${shots[0].duration.toFixed(1)}s. Get to the second idea within 3s.`);
  let before = '';
  for (const shot of shots) {
    const words = shot.elements.filter((e) => e.text && !e.slot && !e.spoken && e.style.display !== 'none').flatMap((e) => e.text!.split(/\s+/)).filter(Boolean).length;
    const needs = Math.max(1, words * 0.3);
    if (words && shot.duration + 0.001 < needs) notes.push(`${name(shot.id)}: ${words} words need ${needs.toFixed(1)}s, it has ${shot.duration.toFixed(1)}s.`);
    const slots = shot.elements.filter((e) => e.slot);
    for (const s of slots) if (!footage.some((f) => f.footage!.slot === s.id)) notes.push(`${name(shot.id)}: empty footage slot (${s.slot!.split('. ')[0].toLowerCase()}).`);
    if (shot.duration > limit) notes.push(`${name(shot.id)}: ${shot.duration.toFixed(1)}s without a cut. Over ${limit}s needs a punch-in, insert or new graphic.`);
    // A logo or product screen is not a camera shot.
    const size = slots.length === 1 && !slots[0].slot!.startsWith('Your ') ? slots[0].slot!.split(',')[0] : '';
    // A punch-in is itself the change of size.
    if (size && size === before && size !== 'Match the reference' && !slots[0].slot!.split('.')[0].endsWith('punch in')) notes.push(`${name(shot.id)}: same shot size as the one before (${size.toLowerCase()}). Change size by a clear step.`);
    before = size;
    if (tall) for (const e of shot.elements) {
      const top = parseFloat(e.style.top ?? ''), height = parseFloat(e.style.height ?? '');
      if (e.kind === 'text' && top + height > video.height * 0.8) notes.push(`${name(e.id)}: text sits in the bottom 20%, under the app interface.`);
    }
  }
  const lengths = shots.map((s) => s.duration);
  if (shots.length > 3 && Math.max(...lengths) - Math.min(...lengths) < 0.15) notes.push('Every shot is the same length. Vary the rhythm.');
  if (!video.audio && !footage.some((f) => f.footage!.sound)) notes.push('No sound. Add original or licensed music, or turn on the sound of a clip.');
  // Looks that read as cheap, whoever wrote them.
  for (const f of files) {
    const text = await readFile(join(root, 'compositions', f), 'utf8');
    if (/letter-spacing:\s*(?:\+?0?\.0*[1-9]|[1-9])/.test(text)) notes.push(`${f}: widened letter spacing. Keep type tight (-0.01 to -0.04em) unless the person asked for tracking.`);
    if (f !== 'effects.html' && /backdrop-filter/.test(text)) notes.push(`${f}: frosted glass card. Use a solid surface, or put the type straight on the picture.`);
  }
  return { shots: shots.map((s) => ({ shot: name(s.id), start: +s.start.toFixed(2), length: +s.duration.toFixed(2) })), notes };
}
