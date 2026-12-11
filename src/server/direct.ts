import type { Word } from './autocut.ts';

// Reads what is said in each shot and decides where the camera, graphics and sounds belong.
export interface Shot { id: string; from: number; length: number; words: Word[] }
export interface Graphic { kind: 'stat' | 'heading' | 'point' | 'cta'; at: number; length: number; text: string; sub: string; mood: 'up' | 'down' | 'plain' }

const NUMBERS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const DOWN = /\b(stop|never|wrong|mistakes?|worst|fail(ed|ing)?|lose|losing|lost|kill(s|ing)?|costs?|waste|broke|problem|scam|warning|don'?t)\b/i;
const UP = /\b(best|win|won|grow(th|ing)?|doubled?|tripled?|free|easy|secret|finally|works?|success|profit|love|amazing)\b/i;
const STRONG = /\b(never|always|everyone|nobody|biggest|only|exactly|huge|crazy|insane|every|zero|one thing|truth)\b/i;
const ORDINAL: [RegExp, number][] = [[/^(first|firstly|number one|step one)\b/i, 1], [/^(second|secondly|number two|step two)\b/i, 2], [/^(third|thirdly|number three|step three)\b/i, 3], [/^(fourth|number four|step four)\b/i, 4], [/^(fifth|number five|step five)\b/i, 5]];

export const mood = (text: string): Graphic['mood'] => (DOWN.test(text) ? 'down' : UP.test(text) ? 'up' : 'plain');
/** How much a line asks to be stressed. */
export const weight = (text: string) => (DOWN.test(text) ? 2 : 0) + (STRONG.test(text) ? 2 : 0) + (UP.test(text) ? 1 : 0) + (/[\d%$₹€£]/.test(text) ? 2 : 0) + (/[!?]/.test(text) ? 1 : 0);

const plain = (w: string) => w.replace(/^[^\p{L}\p{N}$₹€£]+|[^\p{L}\p{N}%+]+$/gu, '');
const few = (words: string[], n: number) => words.slice(0, n).map(plain).filter(Boolean).join(' ');

/** A figure worth showing large, with the words that explain it. */
function stat(words: Word[]) {
  for (let i = 0; i < words.length; i++) {
    const w = plain(words[i].text), next = plain(words[i + 1]?.text ?? '').toLowerCase();
    let figure = '', used = 1;
    if (/^[$₹€£]?\d[\d,.]*[%kKmMxX+]?$/.test(w)) {
      figure = w;
      if (/^(percent|percentage)$/.test(next)) { figure += '%'; used = 2; }
      else if (/^(x|times)$/.test(next)) { figure += 'x'; used = 2; }
      else if (/^(thousand|million|billion|lakh|crore)$/.test(next)) { figure += ` ${next}`; used = 2; }
    } else if (/^(doubled?|tripled?)$/i.test(w)) figure = /^d/i.test(w) ? '2x' : '3x';
    // A lone small count or a year says nothing on its own.
    if (!figure || /^[1-9]$/.test(figure) || /^(19|20)\d\d$/.test(figure)) continue;
    const after = words.slice(i + used).map((x) => x.text);
    return { at: words[i].start, text: figure.toUpperCase(), sub: few(after.length >= 2 ? after : words.slice(Math.max(0, i - 3), i).map((x) => x.text), 4) };
  }
  return null;
}

/** What could be shown for one shot, at the moment the words are heard (in the take's own clock). */
function offer(words: Word[], next: Word[] = []): (Omit<Graphic, 'length' | 'mood' | 'at'> & { at: number; rank: number }) | null {
  const line = words.map((w) => w.text).join(' ');
  const counted = /\b(two|three|four|five|six|seven|eight|nine|ten|[2-9]|10)\s+(\w+\s+)?(mistakes|tips|things|ways|reasons|steps|rules|tools|habits|secrets|lessons)\b/i.exec(line);
  if (counted) {
    const n = NUMBERS[counted[1].toLowerCase()] ?? Number(counted[1]);
    return { kind: 'heading', rank: 4, at: words[0].start, text: String(n), sub: `${counted[2] ?? ''}${counted[3]}`.trim() };
  }
  for (const [pattern, n] of ORDINAL) {
    const m = pattern.exec(line);
    if (!m) continue;
    // "First," may be a shot of its own: what it announces is in the next one.
    const rest = line.slice(m[0].length).replace(/^[\s,:.]+/, '') || next.map((w) => w.text).join(' ');
    if (rest) return { kind: 'point', rank: 3, at: words[0].start, text: String(n), sub: few(rest.split(/\s+/), 5) };
  }
  const found = stat(words);
  if (found) return { kind: 'stat', rank: 3, ...found };
  const ask = /\b(follow|subscribe|save this|share this|comment|link in)\b/i.exec(line);
  if (ask) return { kind: 'cta', rank: 2, at: words[0].start, text: ask[1].toLowerCase().replace(/^\w/, (c) => c.toUpperCase()), sub: '' };
  return null;
}

/** The graphics for a cut take, at least `apart` seconds from one another. */
export function graphics(shots: Shot[], apart: number): Graphic[] {
  const out: Graphic[] = [];
  const total = shots.reduce((n, s) => Math.max(n, s.from + s.length), 0);
  for (const [i, shot] of shots.entries()) {
    if (!shot.words.length) continue;
    const found = offer(shot.words, shots[i + 1]?.words);
    if (!found) continue;
    // From the take's clock to the edit's.
    const heard = shot.from + Math.max(0, found.at - shot.words[0].start);
    const at = +Math.max(0, Math.min(total - 1, heard)).toFixed(2);
    const last = out.at(-1);
    if (last && at - last.at < Math.max(apart, last.length) && !(found.kind === 'point' && at >= last.at + last.length)) continue;
    const length = +Math.min(total - at, Math.max(1.4, 0.35 * (found.sub.split(' ').length + 2), Math.min(2.8, shot.from + shot.length - at))).toFixed(2);
    out.push({ kind: found.kind, at, length, text: found.text, sub: found.sub, mood: mood(shot.words.map((w) => w.text).join(' ')) });
  }
  return out;
}

/** `share` of the items: the heaviest first, then spread evenly. The opening shot is left alone and nothing is taken twice. */
export function choose(count: number, share: number, taken: Set<number>, heavy: number[] = []) {
  const wanted = Math.round(count * share), out: number[] = [];
  const take = (i: number) => { if (i > 0 && i < count && !taken.has(i) && out.length < wanted) { taken.add(i); out.push(i); } };
  [...heavy.keys()].filter((i) => heavy[i] >= 2).sort((a, b) => heavy[b] - heavy[a]).forEach(take);
  for (let k = 0; k < wanted; k++) take(Math.floor(((k + 0.5) * count) / wanted));
  for (let i = 1; i < count; i++) take(i);
  return out;
}
