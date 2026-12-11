import type { Segment, Word } from './autocut.ts';

// Finds lines said again: abandoned starts, repeated sentences and stumbles. The later attempt is the one kept.
const norm = (w: Word) => w.text.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
const finished = (words: Word[]) => /[.!?…]$/.test(words.at(-1)?.text ?? '');

/** How many words of `a` appear in `b` in the same order. */
function shared(a: string[], b: string[]) {
  let row = new Array(b.length + 1).fill(0);
  for (const x of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j++) next[j] = x === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
    row = next;
  }
  return row[b.length] as number;
}

/** Is `first` an attempt that `later` replaces? Careful: "I want you to run. I want you to jump." is not a retake. */
export function replaces(first: Word[], later: Word[]) {
  const a = first.map(norm).filter(Boolean), b = later.map(norm).filter(Boolean);
  if (a.length < 2 || !b.length) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  const same = shared(a, b);
  // Broken off: it never finished, and it begins the way the next attempt does.
  if (!finished(first) && start >= 2 && same / a.length >= 0.6 && a.length <= b.length) return true;
  return a.length >= 4 && same / Math.max(a.length, b.length) >= 0.85;
}

/** A stumble inside one stretch: "so the thing is, so the thing is". The first copy goes. */
function stumble(s: Segment): [Segment[], string] | null {
  const w = s.words.map(norm);
  for (let n = Math.floor(w.length / 2); n >= 3; n--) {
    for (let i = 0; i + 2 * n <= w.length; i++) {
      if (!w.slice(i, i + n).every((x, k) => x === w[i + n + k])) continue;
      const resume = s.words[i + n], before = s.words.slice(0, i);
      const parts: Segment[] = [];
      if (before.length) parts.push({ start: s.start, end: before.at(-1)!.end, words: before });
      parts.push({ start: Math.max(s.start, resume.start - 0.04), end: s.end, words: s.words.slice(i + n) });
      return [parts, s.words.slice(i, i + n).map((x) => x.text).join(' ')];
    }
  }
  return null;
}

export function dropRetakes(segments: Segment[]) {
  const dropped: { at: number; text: string }[] = [];
  const kept: Segment[] = [];
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    // Only the next few stretches: a line repeated much later is usually meant.
    if (segments.slice(i + 1, i + 3).some((later) => later.start - s.end < 20 && replaces(s.words, later.words))) { dropped.push({ at: s.start, text: s.words.map((w) => w.text).join(' ') }); continue; }
    const split = stumble(s);
    if (split) { kept.push(...split[0]); dropped.push({ at: s.start, text: split[1] }); } else kept.push(s);
  }
  return { kept, dropped };
}
