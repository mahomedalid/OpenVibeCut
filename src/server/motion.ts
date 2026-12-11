// Motion templates: finished launch and product videos, written as ordinary compositions.
// Words and colours come from a brand, screens and logos are slots, and every movement is declared in the markup.

export const FIELDS = [
  ['name', 'Product name', 18], ['notifier', 'Who sends the first message', 24], ['notify', 'First message', 44], ['notify2', 'Its second line', 44], ['ask', 'What you ask it', 40], ['reply', 'Its reply', 28], ['agent', 'Assistant on the call', 24], ['claim', 'What it is good at', 40], ['lookup', 'What it does next', 44], ['charttitle', 'Chart title', 32], ['headline', 'Headline', 48], ['line', 'What it does', 60],
  ['feature1', 'Feature 1', 28], ['feature2', 'Feature 2', 28], ['feature3', 'Feature 3', 28], ['answer', 'What it found', 44], ['offer', 'What it offers next', 36],
  ['highlight', 'Big callout', 14], ['highlightsub', 'Under the callout', 28], ['cta', 'Call to action', 24], ['url', 'Web address', 32],
] as const;
export type Field = (typeof FIELDS)[number][0];
/** A template carries only the words it shows. */
export type Brand = Partial<Record<Field, string>> & { name: string; accent: string; accent2: string };

export interface Motion { name: string; about: string; ratio: '16:9' | '9:16'; fixed?: boolean; hard?: boolean; poster: number; brand: Brand; scenes: [id: string, seconds: number][] }

const words = { feature1: 'Works in seconds', feature2: 'Stays on your device', feature3: 'No account needed', highlight: 'ONE TAP', highlightsub: 'from start to finished', url: 'yourproduct.com' };

export const MOTION = {
  teammate: {
    name: 'Teammate launch', about: 'A shot-for-shot remake of the reference: the same cuts, layout, colours and camera moves, carrying your words, logo and footage.', ratio: '16:9', fixed: true, hard: true, poster: 5.4,
    brand: { name: 'Your Bot', notifier: 'Launch Bot', notify: 'New headphones launching in 2 weeks.', notify2: 'I created a channel to keep us on track.', ask: 'Hey, can you join the call at 10?', reply: 'Of course.', agent: 'Research Bot', claim: 'Learns and makes recommendations', lookup: 'Let me look up the latest tester feedback.', charttitle: 'What testers mentioned', feature1: 'Lightness', feature2: 'Comfort', feature3: 'Price', answer: 'Testers love how light the headphones are.', offer: 'Want me to ping marketing?', accent: '#0d84f9', accent2: '#5b36d9' },
    scenes: [['wake', 2], ['notify', 2], ['intro', 3.3], ['voice', 1.7], ['shout', 1], ['request', 2.8], ['admit', 0.85], ['call', 5.65], ['claim', 1.65], ['panel', 0.5], ['lookup', 2.25], ['chart', 3.75], ['answer', 1.55], ['offer', 1]],
  },
  keynote: {
    name: 'Keynote night', about: 'Light on black, words that resolve out of blur, your screen rising, a glowing callout and a chrome end card.', ratio: '16:9', poster: 2.2,
    brand: { name: 'Lumen', headline: 'Meet the faster way.', line: 'Drop it in. Watch it happen.', ...words, cta: 'Available today', accent: '#7b8cff', accent2: '#ff7a59' },
    scenes: [['intro', 2.8], ['headline', 2.4], ['screen', 3.4], ['line', 2.4], ['callout', 2.4], ['features', 3], ['end', 3.2]],
  },
  daylight: {
    name: 'Daylight demo', about: 'Bright and tactile: a marker under the headline, a window flying in, a click, cards that spring up.', ratio: '16:9', poster: 1.8,
    brand: { name: 'Tidy', headline: 'Your files, sorted.', line: 'One click does the boring part.', ...words, cta: 'Try it free', accent: '#2f6bff', accent2: '#ffd23f' },
    scenes: [['intro', 2.6], ['screen', 3.6], ['line', 2.4], ['features', 3.6], ['callout', 2.4], ['end', 3]],
  },
  punch: {
    name: 'Social punch', about: 'Vertical and loud: huge type slamming on the beat, running name bands, your app in a phone.', ratio: '9:16', poster: 1.4,
    brand: { name: 'Snapfit', headline: 'Stop wasting time.', line: 'Do it from your phone.', ...words, cta: 'Get the app', accent: '#d4ff3f', accent2: '#5b2bff' },
    scenes: [['hook', 2], ['name', 1.8], ['screen', 3], ['features', 3], ['callout', 2], ['end', 2.6]],
  },
} satisfies Record<string, Motion>;
export type MotionId = keyof typeof MOTION;
export const isMotion = (id: string): id is MotionId => Object.hasOwn(MOTION, id);
export const motionLength = (id: MotionId) => +(MOTION[id] as Motion).scenes.reduce((n, [, s]) => n + s, 0).toFixed(3);

const BEATS: Record<MotionId, string[]> = {
  teammate: ['a huge sphere rises out of a violet dark, its face turning into view', 'a notification card on lavender with two lines of message', '"Introducing", the name unfolds, a beta tag turns into 1.0 and five coloured marks pop around, then the name folds away', 'a white voice bar: mark, waveform, four controls arriving one by one', 'the request crosses the screen in huge blue type', 'a chat card grows: the request slides up, then the short reply', 'extreme close-up of "View all / Admit" as a hand presses Admit', 'three tall video tiles reflow into a grid of four and the assistant takes the fourth seat, tilting as it listens', 'one centred line sliding in from the right', 'the camera dives from the call into its chat panel', 'its message in close-up; the avatar peels off and becomes a cursor', 'a chart slides in, the camera pushes in, a cursor drags along the line while the tooltip numbers climb', 'the finding as a message, then reactions', 'the offer of a next step'],
  keynote: ['logo and product name resolve out of blur over a light horizon', 'headline lands word by word', 'product screen rises in perspective', 'one line saying what it does, with a thin rule', 'one big number or phrase inside a glowing outline', 'three feature cards arrive in turn', 'chrome product name, call to action and web address'],
  daylight: ['logo and headline with a marker stroke under it', 'product window flies in and a cursor clicks it', 'one line on a solid colour field', 'three cards spring up', 'one big phrase inside a circle', 'logo, name, call to action button and web address'],
  punch: ['headline slams on in huge type', 'logo and name between running name bands', 'the app in a phone', 'three features stacked as colour blocks', 'one big phrase', 'logo, name, call to action button and web address'],
};

/** For a remake: the reference decides everything but the content, and content nobody gave stays as it is. */
function remakePrompt(id: MotionId, given: Partial<Record<string, string>>) {
  const t: Motion = MOTION[id];
  let from = 0;
  const shots = t.scenes.map(([scene, seconds], i) => { const line = `${i + 1}. ${scene} (${from.toFixed(2)}-${(from + seconds).toFixed(2)}s): ${BEATS[id][i]}`; from += seconds; return line; });
  const mine = FIELDS.filter(([key]) => key in t.brand && given[key]?.trim()).map(([key, label]) => `${label}: ${given[key]!.trim()}`);
  return [
    `Remake the reference video exactly, ${Math.round(from)}s ${t.ratio}. It is in references/ (reference.mp4); this project already holds a shot-for-shot build of it.`,
    '',
    'My content (everything not listed stays as in the reference wording):',
    ...(mine.length ? mine : ['(none yet: ask me what my product is)']),
    '',
    'Shots:',
    ...shots,
    '',
    'How: extract reference frames every 0.2s, snapshot the same times, compare side by side and close every difference in position, size, timing, easing and camera. Keep the reference colours. Where it shows its own brand name, logo or character, use mine; where it shows people or product footage, use my files from references/ or assets/ and ask for what is missing. Do not reuse its footage or music. Never invent numbers or customers. Finish with lint and stills next to the reference.',
  ].join('\n');
}

/** What the person hands their agent to turn a template into their own video. Unfilled facts are asked for, never invented. */
export function templatePrompt(id: MotionId, given: Partial<Record<string, string>> = {}) {
  const t: Motion = MOTION[id];
  if (t.hard) return remakePrompt(id, given);
  const value = (key: Field) => given[key]?.trim() || `[${FIELDS.find(([k]) => k === key)![1].toLowerCase()}]`;
  let from = 0;
  const scenes = t.scenes.map(([scene, seconds], i) => { const line = `${i + 1}. ${scene} (${from.toFixed(1)}-${(from + seconds).toFixed(1)}s): ${BEATS[id][i]}`; from += seconds; return line; });
  return [
    `Make a ${Math.round(from)}s ${t.ratio} product video for ${value('name')} from the "${t.name}" template already in this project.`,
    '',
    ...FIELDS.filter(([key]) => key in t.brand).map(([key, label]) => `${label}: ${value(key)}`),
    '',
    `Style: ${t.about}`,
    'Scenes:',
    ...scenes,
    '',
    'Rules: keep the timing and movement unless the content needs otherwise. Ask me for anything in [brackets]; never invent features, numbers, quotes or customers. Put my screenshots and logo from references/ or assets/ into the slots, and ask for them if there are none. Finish with lint and review, and show me stills of every scene.',
  ].join('\n');
}

/** The brand to build with: the template's own, overridden by whatever the person filled in. */
export function brandFor(id: MotionId, given: Partial<Record<string, unknown>> = {}): Brand {
  const out = { ...(MOTION[id] as Motion).brand };
  for (const key of Object.keys(out) as (Field | 'accent' | 'accent2')[]) {
    const value = given[key];
    if (typeof value !== 'string' || !value.trim()) continue;
    if (key.startsWith('accent')) { if (/^#[0-9a-f]{6}$/i.test(value)) out[key] = value; }
    else out[key] = value.trim().slice(0, FIELDS.find(([k]) => k === key)![2]);
  }
  return out;
}

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

interface Kit {
  w: number; h: number; tall: boolean; px(v: number): number; b: Brand;
  /** A brand word, placed. `move` is how it arrives and when. */
  say(scene: string, field: Field, box: Box, size: number, style: string, move: string, extra?: string): string;
  shape(scene: string, name: string, box: Box, style: string, move?: string, inner?: string): string;
  screen(scene: string, box: Box, style: string, move: string): string;
  logo(scene: string, box: Box, style: string, move: string): string;
}
type Box = [x: number, y: number, w: number, h: number];
const at = ([x, y, w, h]: Box) => `left:${Math.round(x)}px;top:${Math.round(y)}px;width:${Math.round(w)}px;height:${Math.round(h)}px`;
/** "rise 0.2 0.9": how, after how long, for how long. */
const moving = (move?: string) => { if (!move) return ''; const [how, delay = '0', length = '0.9'] = move.split(' '); return ` data-anim="${how}" data-delay="${delay}" data-dur="${length}"`; };

function kit(w: number, h: number, b: Brand): Kit {
  const unit = Math.min(w, h) / 1080, px = (v: number) => Math.round(v * unit);
  const shape: Kit['shape'] = (scene, name, box, style, move, inner = '') => `<div id="cut-${scene}-${name}" style="${at(box)};${style}"${moving(move)}>${inner}</div>`;
  return {
    w, h, tall: h > w, px, b, shape,
    say: (scene, field, box, size, style, move, extra = '') => `<div id="cut-${scene}-${field}" data-field="${field}"${extra} style="${at(box)};font-size:${px(size)}px;line-height:1.08;text-align:center;${style}"${moving(move)}>${esc(b[field] ?? '')}</div>`,
    screen(scene, box, style, move) {
      const [, , bw, bh] = box, upright = bh > bw, bar = (x: number, y: number, ww: number, hh: number, c: string) => `<div style="${at([bw * x, bh * y, bw * ww, bh * hh])};border-radius:${px(10)}px;background:${c}"></div>`;
      // A drawn stand-in for the product, so the video reads as finished before a screenshot is added.
      const mock = upright
        ? bar(0.08, 0.07, 0.5, 0.035, '#ffffff2e') + bar(0.08, 0.14, 0.84, 0.22, 'var(--accent)') + [0, 1, 2].map((i) => bar(0.08, 0.4 + i * 0.12, 0.84, 0.095, '#ffffff17') + bar(0.13, 0.425 + i * 0.12, 0.13, 0.045, '#ffffff30') + bar(0.31, 0.437 + i * 0.12, 0.45, 0.018, '#ffffff30')).join('') + bar(0.08, 0.83, 0.84, 0.08, 'var(--accent2)')
        : bar(0.04, 0.05, 0.2, 0.9, '#ffffff10') + bar(0.28, 0.07, 0.34, 0.07, '#ffffff2e') + [0, 1, 2].map((i) => bar(0.28 + i * 0.235, 0.2, 0.215, 0.26, i === 0 ? 'var(--accent)' : '#ffffff17')).join('') + bar(0.28, 0.52, 0.685, 0.4, '#ffffff12') + bar(0.31, 0.58, 0.4, 0.035, '#ffffff30') + bar(0.31, 0.66, 0.54, 0.035, '#ffffff22') + bar(0.31, 0.74, 0.3, 0.035, '#ffffff22') + bar(0.76, 0.79, 0.17, 0.09, 'var(--accent2)');
      return `<div id="cut-${scene}-product-slot" data-slot="Your product screen. A screenshot or screen recording." style="${at(box)};overflow:hidden;background:#14161d;${style}"${moving(move)}>${mock}</div>`;
    },
    logo: (scene, box, style, move) => `<div id="cut-${scene}-logo-slot" data-slot="Your logo. A square picture." data-fit="contain" style="${at(box)};overflow:hidden;${style}"${moving(move)}><div data-initial style="left:0px;top:0px;width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:${Math.round(box[3] * 0.56)}px;font-weight:800">${esc([...b.name][0] ?? '')}</div></div>`,
  };
}

const gradientText = 'background-image:linear-gradient(100deg,var(--accent),#ffffff 45%,var(--accent2));-webkit-background-clip:text;background-clip:text;color:transparent';
const chrome = 'background-image:linear-gradient(180deg,#ffffff 10%,#9aa0ac 48%,#f4f5f8 56%,#6b707c 95%);-webkit-background-clip:text;background-clip:text;color:transparent';

/** Each scene of each template: what is on screen and how it arrives. */
const SCENES: Record<MotionId, Record<string, (k: Kit) => string[]>> = {
  teammate: (() => {
    // A shot-for-shot rebuild on a 1920 by 1080 board. Positions and times are measured from the reference.
    const PAPER = '#fcfcfc', BLUE = '#0d84f9', INK = '#0b0b0c';
    type Keys = string;
    /** Gives the first tag of a piece its own keyframes: "time x y scale rotate opacity; ...". */
    const keys = (html: string, frames: Keys, how = 'keys', origin = '') => html.replace('style="', `data-anim="${how}" data-keys="${frames}" style="${origin}`);
    const all = (list: string[], frames: Keys) => list.map((html) => keys(html, frames));
    const fill = (k: Kit, s: string, background: string, name = 'field') => k.shape(s, name, [0, 0, 1920, 1080], `background:${background}`);
    const box = (k: Kit, s: string, name: string, at: Box, style: string, inner = '') => k.shape(s, name, at, style, undefined, inner);
    const text = (k: Kit, s: string, name: string, at: Box, size: number, style: string, words: string) => k.shape(s, name, at, `font-size:${size}px;line-height:${at[3]}px;white-space:nowrap;${style}`, undefined, esc(words));
    const word = (k: Kit, s: string, field: Field, at: Box, size: number, style: string, extra = '') => k.say(s, field, at, size, `text-align:left;line-height:${at[3]}px;white-space:nowrap;${style}`, '', extra);
    const hug = (k: Kit, s: string, field: Field, x: number, y: number, h: number, size: number, style: string) => word(k, s, field, [x, y, 600, h], size, `width:max-content;padding:0 ${Math.round(size * 0.95)}px;border-radius:${h / 2}px;${style}`);
    const svg = (view: string, body: string) => `<svg viewBox="${view}" width="100%" height="100%" preserveAspectRatio="none">${body}</svg>`;
    const CLOUD = '<path d="M30 84C13 84 3 73 3 60c0-11 8-20 19-22C23 18 38 5 56 5c19 0 33 14 34 32 11 3 18 12 18 23 0 14-11 24-26 24z" fill="COLOUR"/>';
    /** The brand's mark where the reference shows its character: a shape in the same colour carrying your logo. */
    const mark = (k: Kit, s: string, name: string, at: Box, colour: string, frames: Keys, shape: 'cloud' | 'round' = 'cloud') => {
      const [x, y, w, h] = at, size = Math.round(Math.min(w, h) * 0.66);
      return all([
        box(k, s, `${name}-back`, at, shape === 'round' ? `border-radius:50%;background:${colour}` : '', shape === 'cloud' ? svg('0 0 111 89', CLOUD.replace('COLOUR', colour)) : ''),
        k.logo(s, [x + (w - size) / 2, y + (h - size) / 2 + (shape === 'cloud' ? h * 0.07 : 0), size, size], 'color:#ffffff;z-index:2', '').replace(`id="cut-${s}-logo-slot"`, `id="cut-${s}-${name}-logo-slot"`),
      ], frames);
    };
    const icon = (path: string, colour = '#3c3f46') => `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="${colour}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
    const ICONS = {
      gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100"/><circle cx="12" cy="12" r="6.500"/>',
      chat: '<path d="M12 4a8 8 0 1 1-4 15l-4 1 1-4a8 8 0 0 1 7-12z"/><path d="M8.500 12h.100M12 12h.100M15.500 12h.100"/>',
      mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/>',
      close: '<path d="M7 7l10 10M17 7L7 17"/>',
    };
    /** The voice bar's contents: mark, waveform and four controls, around a centre line. */
    const header = (k: Kit, s: string, at: { x: number; y: number; w: number; dots: number; gap: number; buttons: number[]; d: number }, frames: Keys, speaking: string) => [
      ...mark(k, s, 'voice', [at.x, at.y - 52, at.w, 104], BLUE, frames),
      ...Array.from({ length: 14 }, (_, i) => box(k, s, `dot${i + 1}`, [at.dots + i * at.gap, at.y - 5, 10, 10], `border-radius:5px;background:${BLUE}`).replace('style="', `data-anim="voice" data-delay="${i}" data-keys="${speaking}" data-with="${frames}" style="`)),
      ...at.buttons.map((cx, i) => keys(box(k, s, `control${i + 1}`, [cx - at.d / 2, at.y - at.d / 2, at.d, at.d], `border-radius:50%;background:${i === 3 ? '#e5373d' : '#f1f1f3'}`, `<div style="left:${at.d * 0.31}px;top:${at.d * 0.31}px;width:${at.d * 0.38}px;height:${at.d * 0.38}px">${icon(ICONS[(['gear', 'chat', 'mic', 'close'] as const)[i]], i === 3 ? '#ffffff' : '#3c3f46')}</div>`), frames)),
    ];
    const person = (k: Kit, s: string, name: string, slot: string, at: Box, tint: string) => box(k, s, `${name}-slot`, at, `z-index:${name === 'one' ? 1 : name === 'two' ? 2 : 3};overflow:hidden;border-radius:32px;background:linear-gradient(160deg,${tint},#2b211c)`, '<div style="left:41%;top:22%;width:18%;aspect-ratio:1;border-radius:50%;background:#ffffff4d"></div><div style="left:29%;top:62%;width:42%;height:70%;border-radius:45% 45% 0 0;background:#ffffff4d"></div>').replace('style="', `data-slot="${slot}. A video clip of them on the call." style="`);
    const toolbar = (k: Kit, s: string, at: Box) => box(k, s, 'toolbar', at, 'border-radius:40px;background:#ffffff;box-shadow:0 6px 24px #0000001a', svg('0 0 680 64', [40, 110, 180, 250, 320, 390, 460, 530].map((x, i) => `<circle cx="${x}" cy="32" r="19" fill="#eef0f3"/><g transform="translate(${x - 11} 21) scale(.92)" fill="none" stroke="#4a4e55" stroke-width="1.8" stroke-linecap="round">${[ICONS.mic, '<rect x="4" y="7" width="11" height="10" rx="2"/><path d="M15 11l5-3v8l-5-3z"/>', '<rect x="4" y="6" width="16" height="11" rx="2"/><path d="M12 14V9M9.500 11l2.500-2.500 2.500 2.500"/>', '<circle cx="12" cy="12" r="8"/><path d="M8.500 14c2 2 5 2 7 0M9 9.500h.100M15 9.500h.100"/>', ICONS.chat, '<path d="M8 13V6.500M11 12V5M14 12V6M17 13V8c0 8-2 12-6 12-3 0-4-2-6-6"/>', ICONS.gear, '<path d="M12 6h.100M12 12h.100M12 18h.100"/>'][i]}</g>`).join('') + '<rect x="574" y="12" width="90" height="40" rx="20" fill="#d93025"/><path d="M603 35q16-12 32 0" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>'));
    /** A chat message: round mark, who and when, and what they said. */
    const author = (k: Kit, s: string, name: string, y: number) => [box(k, s, `${name}-face`, [220, y + 4, 96, 96], `border-radius:50%;background:${BLUE}`), ...mark(k, s, `${name}-mark`, [232, y + 20, 72, 62], '#ffffff', '0 0 0 1 0 1'),
      box(k, s, `${name}-who`, [356, y, 900, 56], 'display:flex;gap:22px;align-items:center;font-size:42px;color:#1f2128;white-space:nowrap', `<div id="cut-${s}-${name}-agent" data-field="agent" style="position:relative;font-weight:700">${esc(k.b.agent ?? '')}</div><div id="cut-${s}-${name}-when" style="position:relative;font-weight:500">10:02 AM</div>`)];
    const bubble = (k: Kit, s: string, field: Field, y: number, h = 168, size = 60) => hug(k, s, field, 344, y, h, size, 'background:#e6ebf3;color:#16181d;font-weight:400');
    const composer = (k: Kit, s: string, y: number) => [box(k, s, 'plus', [160, y, 152, 232], 'border-radius:76px;background:#edf2fb;font-size:64px;line-height:232px;text-align:center;color:#9aa6bd', '+'),
      text(k, s, 'history', [352, y, 1180, 232], 56, 'border-radius:116px;background:#f6f8fc;color:#c3c8d2;padding-left:100px', 'History is on'), box(k, s, 'sendkey', [1564, y, 180, 232], 'border-radius:90px;background:#f8f9fc')];
    const rails = (k: Kit, s: string) => [box(k, s, 'left-rule', [100, 0, 2, 1080], 'background:#ececf0'), box(k, s, 'right-rule', [1812, 0, 2, 1080], 'background:#ececf0')];
    const camera = (k: Kit, s: string, frames: Keys, pieces: string[]) => keys(box(k, s, 'camera', [0, 0, 1920, 1080], '', pieces.join('\n')), frames, 'keys', 'transform-origin:0 0;');
    return {
      wake: (k) => {
        const rise = '0 0 560 .86 0 1; .2 0 390 .93 0 1; .4 0 310 .97 0 1; .6 0 262 1 0 1; .8 0 236 1 0 1; 1.4 0 196 1 0 1; 1.8 0 250 .93 0 1; 2 0 330 .84 0 1';
        return [fill(k, 'wake', 'linear-gradient(180deg,#05011a,#14093c 45%,#2d1d6a)'), keys(fill(k, 'wake', 'linear-gradient(180deg,#3a2590,#5a3cc9 60%,#9189e2)', 'dawn'), '0 0 0 1 0 0; .8 0 0 1 0 0; 2 0 0 1 0 1'),
          keys(box(k, 'wake', 'orb', [30, 0, 1860, 1860], 'border-radius:50%;background:linear-gradient(40deg,#3a2486 8%,#241659 52%,#1e1249)'), rise),
          keys(box(k, 'wake', 'orb-light', [30, 0, 1860, 1860], 'border-radius:50%;background:linear-gradient(40deg,#5533b0 10%,#5c39bb 40%,#452b99 72%,#4b2c9f)'), rise.replace(/(\S+) (\S+) (\S+) (\S+) 0 1/g, (_, t, x, y, z) => `${t} ${x} ${y} ${z} 0 ${Math.min(1, Number(t) / 1.4).toFixed(2)}`)),
          keys(k.logo('wake', [760, 380, 900, 900], 'color:#fcfcfc;rotate:-24deg', ''), '0 0 900 1 0 0; .25 0 700 1 0 1; .6 0 190 1 0 1; .8 0 0 1 0 1; 1.4 40 -40 1 0 1; 1.8 100 -130 .94 -6 1; 2 190 -200 .86 -10 0')];
      },
      notify: (k) => {
        const drop = '0 0 40 1.01 0 1; .4 0 0 1 0 1; 2 0 -6 .988 0 1';
        return [fill(k, 'notify', 'linear-gradient(180deg,#9d90ef,#c5bff3 58%,#e3e0f5)'), ...all([
          box(k, 'notify', 'card', [258, 388, 1404, 312], 'border-radius:78px;background:#463c624d'),
          word(k, 'notify', 'notifier', [492, 440, 700, 68], 54, 'font-weight:600;color:#ffffff'),
          text(k, 'notify', 'time', [1312, 440, 300, 68], 46, 'text-align:right;color:#ffffff8c', '7:00 AM'),
          word(k, 'notify', 'notify', [492, 513, 1140, 76], 52, 'color:#ffffff'),
          word(k, 'notify', 'notify2', [492, 589, 1140, 76], 52, 'color:#ffffff'),
        ], drop), ...mark(k, 'notify', 'avatar', [304, 476, 136, 136], 'linear-gradient(180deg,#9b86f2,#4b2fb2)', '0 -26 40 1.4 0 1; .4 0 0 1 0 1; 2 0 -6 .99 0 1', 'round')];
      },
      intro: (k) => {
        const around = ([name, colour, cx, cy, d, x0, y0, d0, shape]: readonly [string, string, number, number, number, number, number, number, 'cloud' | 'round']) => mark(k, 'intro', name, [cx - d / 2, cy - d / 2, d, d], colour, `0 0 0 .1 0 0; 1.75 ${(960 - cx) * 0.2} ${(540 - cy) * 0.5} .1 0 0; 2.2 ${x0 - cx} ${y0 - cy} ${(d0 / d).toFixed(2)} 0 1; 2.8 0 0 1 0 1; 3 12 14 1 -8 1; 3.3 -90 50 1.12 -14 1`, shape);
        return [fill(k, 'intro', PAPER), keys(box(k, 'intro', 'row', [0, 486, 1920, 100], `display:flex;justify-content:center;align-items:center;font-size:84px;line-height:100px;letter-spacing:-1px;color:${INK};white-space:nowrap`,
          `<div id="cut-intro-hello" style="position:relative">Introducing</div>`
          + `<div id="cut-intro-grow" data-anim="unfold" data-delay="0.45" data-dur="0.6" data-keys="3.05" style="position:relative;overflow:hidden"><div id="cut-intro-name" data-field="name" style="position:relative;padding-left:24px">${esc(k.b.name)}</div></div>`
          + `<div id="cut-intro-badge" data-anim="unfold" data-delay="0.85" data-dur="0.4" style="position:relative;height:100px;overflow:hidden"><div style="position:relative;width:216px;height:100px"><div id="cut-intro-beta" data-anim="gone" data-delay="1.75" data-dur="0.15" style="left:34px;top:9px;width:182px;height:84px;border-radius:42px;background:#efeff0;font-size:56px;line-height:84px;text-align:center">beta</div><div id="cut-intro-version" data-anim="wipe" data-delay="1.8" data-dur="0.35" style="left:34px;top:11px;width:136px;height:80px;border-radius:40px;background:#000000;color:#ffffff;font-size:50px;line-height:80px;text-align:center">1.0</div></div></div>`), '0 0 0 1 0 1; 3.3 0 8 .965 0 1'),
          ...([['black', '#000000', 1152, 366, 116, 1188, 404, 80, 'round'], ['teal', '#00b8a3', 1344, 358, 120, 1348, 396, 100, 'round'], ['blue', BLUE, 1580, 438, 148, 1544, 400, 120, 'cloud'], ['red', '#fa233b', 1284, 668, 86, 1288, 652, 64, 'round'], ['orange', '#fb6a04', 1462, 700, 108, 1460, 692, 72, 'round']] as const).flatMap(around)];
      },
      voice: (k) => {
        const settle = '0 0 8 .9 0 1; .35 0 0 1 0 1; 1.7 0 0 .985 0 1';
        return [fill(k, 'voice', PAPER), keys(box(k, 'voice', 'pill', [260, 420, 1396, 240], 'border-radius:120px;background:#ffffff;border:2px solid #0000000a;box-shadow:0 30px 70px #00000014'), settle),
          ...header(k, 'voice', { x: 340, y: 540, w: 122, dots: 488, gap: 27, buttons: [1008, 1186, 1362, 1532], d: 136 }, settle, '0-.4').map((html, i, list) => (i >= list.length - 4 ? html.replace(`data-keys="${settle}"`, `data-keys="0 0 0 .4 0 0; ${(0.02 + (i - list.length + 4) * 0.18).toFixed(2)} 0 0 .4 0 0; ${(0.22 + (i - list.length + 4) * 0.18).toFixed(2)} 0 0 1 0 1"`) : html))];
      },
      shout: (k) => [fill(k, 'shout', '#e8f3fc'), keys(k.say('shout', 'ask', [0, 290, 1920, 480], 410, `text-align:left;line-height:480px;white-space:nowrap;width:max-content;letter-spacing:-10px;color:${BLUE}`, '', ' data-repeat="1"'), '0 .2; .45 .375; .75 .535; 1 .56', 'sweep')],
      request: (k) => {
        const lift = '0 0 112 1 0 1; .4 0 86 1 0 1; .8 0 56 1 0 1; 1.6 0 22 1 0 1; 2 0 0 1 0 1; 2.8 0 -4 1 0 1';
        return [fill(k, 'request', '#e8f3fc'), keys(box(k, 'request', 'panel', [152, 192, 1620, 684], 'border-radius:80px;background:#fcfcfc;box-shadow:0 34px 80px #1b4b7a1f'), '0 152 282 1620 470; .4 152 250 1620 534; 1.2 152 224 1620 612; 1.6 152 212 1620 644; 2 152 192 1620 684; 2.8 152 188 1620 686', 'box'),
          ...header(k, 'request', { x: 220, y: 324, w: 116, dots: 392, gap: 28, buttons: [988, 1200, 1416, 1628], d: 176 }, lift, '.5-1.15'),
          keys(hug(k, 'request', 'ask', 880, 532, 128, 54, `left:auto;right:204px;background:${BLUE};color:#ffffff`), '0 0 330 1 0 0; .1 0 300 1 0 1; .45 0 90 1 0 1; .8 0 56 1 0 1; 1.6 0 20 1 0 1; 2 0 0 1 0 1'),
          keys(hug(k, 'request', 'reply', 204, 692, 132, 54, 'background:#f2f2f3;color:#111214'), '0 0 140 1 0 0; 1 0 140 1 0 0; 1.15 0 100 1 0 1; 1.6 0 24 1 0 1; 2 0 0 1 0 1')];
      },
      admit: (k) => [fill(k, 'admit', PAPER), camera(k, 'admit', '0 0 0 1 0 1; .2 62 30 .955 0 1; .45 40 16 .97 0 1; .85 0 0 1 0 1', [
        box(k, 'admit', 'sheet', [-320, -260, 1730, 1072], 'border-radius:96px;background:#ffffff;box-shadow:0 40px 110px #0000001c'),
        text(k, 'admit', 'meeting', [-600, 110, 824, 130], 100, 'text-align:right;color:#5f6368', 'Launch standup'),
        text(k, 'admit', 'view', [48, 480, 480, 130], 126, 'font-weight:600;letter-spacing:-2px;color:#1769d6', 'View all'),
        text(k, 'admit', 'button', [668, 408, 590, 276], 126, 'text-align:center;border-radius:138px;background:#e3eefc;font-weight:600;letter-spacing:-2px;color:#1769d6', 'Admit'),
        keys(box(k, 'admit', 'hand', [850, 520, 210, 260], 'z-index:7', '<svg viewBox="0 0 24 30" width="100%" height="100%" fill="#ffffff" stroke="#000000" stroke-width="1.7" stroke-linejoin="round"><path d="M7 15V4a2.200 2.200 0 0 1 4.400 0v8-1.500a2 2 0 0 1 4 0V12a2 2 0 0 1 4 0v1.500a1.800 1.800 0 0 1 3.600 0V20c0 5-3 9-8 9h-2c-3 0-5-1.500-7-4.500L2.500 18a2 2 0 0 1 3-2.500z"/></svg>'), '0 16 26 1 0 1; .15 0 0 1 0 1; .25 0 0 .9 0 1; .4 0 0 1 0 1')])],
      call: (k) => {
        const fade = '0 0 0 1 0 0; 1 0 0 1 0 0; 1.3 0 0 1 0 1';
        const toast = '0 0 0 1 0 1; .35 -30 0 1 0 1; .55 -150 -20 .96 0 1; .72 -190 -30 .92 0 0';
        return [fill(k, 'call', PAPER), toolbar(k, 'call', [600, 956, 680, 64]).replace('style="', 'data-anim="box" data-keys="0 784 960 480 60; .35 760 960 520 60; .75 600 956 680 64" style="'),
          keys(person(k, 'call', 'one', 'Teammate one', [176, 96, 768, 400], '#b98a52'), '0 20 40 520 864; .2 108 84 520 816; .35 152 108 516 780; .55 168 108 584 676; .75 176 100 724 464; 1 176 96 768 400', 'box'),
          keys(person(k, 'call', 'three', 'Teammate three', [176, 520, 768, 400], '#6d8798'), '0 580 40 524 864; .2 652 84 524 816; .35 668 128 516 788; .55 468 292 680 680; .75 288 528 716 472; .9 200 524 764 404; 1.1 176 520 768 400', 'box'),
          keys(person(k, 'call', 'two', 'Teammate two', [976, 96, 768, 400], '#8d5a6e'), '0 1120 40 524 864; .2 1196 84 524 816; .35 1204 108 516 780; .55 1148 108 572 676; .75 1012 100 720 468; 1 976 96 768 400', 'box'),
          keys(box(k, 'call', 'seat', [976, 520, 768, 400], 'z-index:4;border-radius:32px;background:#e8f3fc;border:2px solid #d7e7f6'), '0 1300 640 520 260 0; .45 1300 640 520 260 0; .75 1120 600 664 316 1; .95 1008 540 740 376 1; 1.15 976 520 768 400 1', 'box'),
          ...mark(k, 'call', 'bot', [1216, 606, 260, 214], BLUE, '0 0 40 .2 0 0; .5 20 40 .4 0 0; .75 -40 20 .6 -10 1; 1.15 0 0 1 0 1; 3 0 0 1 0 1; 3.35 -14 0 1 -12 1; 3.9 14 0 1 14 1; 4.4 22 -4 1 18 1; 4.8 0 6 1 -8 1; 5.1 0 22 1 0 1; 5.65 0 22 1 0 1').map((html) => html.replace(/z-index:2|style="(?![^"]*z-index)/, (found) => (found === 'z-index:2' ? 'z-index:6' : 'style="z-index:5;'))),
          keys(text(k, 'call', 'caption-one', [196, 440, 300, 46], 32, 'font-weight:600;color:#ffffff;z-index:20', 'Alex'), fade),
          keys(text(k, 'call', 'caption-two', [996, 440, 300, 46], 32, 'font-weight:600;color:#ffffff;z-index:20', 'Maya'), fade),
          keys(text(k, 'call', 'caption-three', [196, 864, 300, 46], 32, 'font-weight:600;color:#ffffff;z-index:20', 'Kai'), fade),
          keys(word(k, 'call', 'agent', [1006, 862, 500, 46], 31, 'color:#6b7280;z-index:20'), fade),
          ...all([box(k, 'call', 'toast', [1196, 668, 616, 246], 'border-radius:18px;background:#ffffff;box-shadow:0 14px 44px #00000029;z-index:21'),
            text(k, 'call', 'toast-title', [1236, 690, 540, 40], 28, 'color:#202124;font-weight:500;z-index:22', 'Someone wants to join this call'),
            box(k, 'call', 'toast-face', [1230, 756, 76, 66], 'z-index:22', svg('0 0 111 89', CLOUD.replace('COLOUR', BLUE))),
            word(k, 'call', 'agent', [1334, 752, 440, 40], 31, 'font-weight:700;color:#202124;z-index:22', ' data-repeat="1"').replace('id="cut-call-agent"', 'id="cut-call-toast-agent"'),
            text(k, 'call', 'toast-why', [1334, 794, 440, 34], 25, 'color:#5f6368;z-index:22', 'Asking to join · Launch kickoff'),
            text(k, 'call', 'toast-view', [1560, 846, 120, 46], 27, 'color:#1769d6;font-weight:600;z-index:22', 'View all'),
            text(k, 'call', 'toast-admit', [1688, 846, 104, 46], 27, 'text-align:center;border-radius:23px;background:#e3eefc;color:#1769d6;font-weight:600;z-index:22', 'Admit')], toast)];
      },
      claim: (k) => [fill(k, 'claim', PAPER), keys(k.say('claim', 'claim', [0, 480, 1920, 110], 90, `line-height:110px;letter-spacing:-1.5px;white-space:nowrap;color:${INK}`, ''), '0 118 0 1 0 0; .1 80 0 1 0 1; .3 22 0 1 0 1; .6 0 0 1 0 1; 1.65 -12 0 1 0 1')],
      panel: (k) => [fill(k, 'panel', PAPER), camera(k, 'panel', '0 0 0 1 0 1; .25 -60 -24 1.04 0 1; .36 -300 -90 1.2 0 1; .5 -1378 -330 1.72 0 1', [
        person(k, 'panel', 'one', 'Teammate one', [16, 84, 684, 400], '#b98a52'), person(k, 'panel', 'two', 'Teammate two', [732, 84, 684, 400], '#8d5a6e'), person(k, 'panel', 'three', 'Teammate three', [16, 512, 684, 404], '#6d8798'),
        box(k, 'panel', 'seat', [732, 512, 684, 404], 'border-radius:30px;background:#e8f3fc'), ...mark(k, 'panel', 'bot', [940, 612, 260, 214], BLUE, '0 0 0 1 0 1'), word(k, 'panel', 'agent', [764, 858, 400, 42], 28, 'color:#6b7280'),
        box(k, 'panel', 'chat', [1464, 80, 400, 810], 'border-radius:22px;background:#ffffff;border:2px solid #ececf0'), text(k, 'panel', 'chat-title', [1490, 94, 340, 40], 24, 'font-weight:700;color:#202124', 'Launch kickoff'),
        text(k, 'panel', 'chat-note', [1464, 400, 400, 34], 18, 'text-align:center;font-weight:700;color:#5f6368', 'HISTORY IS ON'), box(k, 'panel', 'chat-field', [1486, 826, 356, 46], 'border-radius:23px;background:#eef1f7'), toolbar(k, 'panel', [584, 956, 680, 60])])],
      lookup: (k) => [fill(k, 'lookup', PAPER), camera(k, 'lookup', '0 164 112 .919 0 1; .2 104 72 .948 0 1; .6 34 26 .982 0 1; 1 0 0 1 0 1; 1.75 0 0 1 0 1; 1.95 -70 0 1 0 1; 2.15 -332 0 1 0 1; 2.25 -470 0 1 0 1', [
        ...rails(k, 'lookup'), ...author(k, 'lookup', 'first', 320).map((html) => (html.includes('first-mark') ? html.replace(/data-keys="[^"]*"/, 'data-keys="0 0 0 1 0 1; 1.05 0 0 1 0 1; 1.3 0 0 .6 0 0"') : html)), bubble(k, 'lookup', 'lookup', 396), ...composer(k, 'lookup', 784),
        ...mark(k, 'lookup', 'flyer', [172, 596, 88, 74], BLUE, '0 40 -200 .8 0 0; 1.1 40 -200 .8 0 0; 1.3 32 -180 .9 -14 1; 1.75 0 0 1 0 1; 1.95 24 40 1 6 1; 2.15 60 92 1 0 1; 2.25 130 106 1 0 1'),
        keys(box(k, 'lookup', 'arrow', [268, 628, 62, 62], 'z-index:7', svg('0 0 24 24', `<path d="M3 4l18 7-8 2.500-3 8z" fill="${BLUE}" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"/>`)), '0 -20 -190 .8 40 0; 1.1 -20 -190 .8 40 0; 1.3 -8 -168 .9 30 1; 1.75 0 0 1 20 1; 2.15 70 74 1 0 1; 2.25 140 80 1 0 1')])],
      chart: (k) => {
        const grid = [364, 520, 676, 828].map((y) => `<path d="M360 ${y}H2700" stroke="#e1e4ea" stroke-width="2"/>`).join('') + [432, 928, 1424, 1920, 2416].map((x) => `<path d="M${x} 330V880" stroke="#e1e4ea" stroke-width="2" stroke-dasharray="10 10"/>`).join('');
        const high = 'M432 772C600 690 760 620 928 576S1240 496 1424 478S1780 440 1920 436S2400 428 2700 424';
        const curves = `<defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BLUE}" stop-opacity=".24"/><stop offset="1" stop-color="${BLUE}" stop-opacity="0"/></linearGradient></defs>${grid}<path d="${high}V860H432z" fill="url(#area)"/><path d="M432 752C640 752 760 756 928 760S1250 770 1424 780S1750 798 1920 802S2400 812 2700 815" fill="none" stroke="#d5d9e0" stroke-width="10"/><path d="M432 676C640 676 760 682 928 690S1250 714 1424 730S1750 774 1920 786S2400 822 2700 830" fill="none" stroke="#b3b8c2" stroke-width="10"/><path d="${high}" fill="none" stroke="${BLUE}" stroke-width="11"/>`;
        const along = '0 -403 42 1 0 0; 1.4 -403 42 1 0 0; 1.5 -403 42 1 0 1; 1.9 -84 9 1 0 1; 2.5 0 0 1 0 1';
        const point = (name: string, y: number, colour: string, frames: Keys) => keys(box(k, 'chart', name, [1659, y - 21, 42, 42], `border-radius:50%;background:#ffffff;border:11px solid ${colour};z-index:4`), frames);
        const row = (i: number, field: Field, colour: string, from: number, to: number) => {
          const y = 88 + i * 75;
          return [box(k, 'chart', `key${i}`, [1448, y + 14, 22, 22], `border-radius:50%;background:${colour};z-index:6`),
            word(k, 'chart', field, [1486, y, 260, 50], 40, 'color:#202124;z-index:6', ' data-repeat="1"').replace(`id="cut-chart-${field}"`, `id="cut-chart-tip-${field}"`),
            box(k, 'chart', `value${i}`, [1720, y, 190, 50], 'font-size:40px;line-height:50px;text-align:right;color:#111214;font-weight:500;z-index:6', `<div id="cut-chart-count${i}" data-anim="count" data-delay="1.5" data-dur="1.1" data-from="${from}" data-to="${to}" style="position:relative">${to}%</div>`)];
        };
        return [fill(k, 'chart', '#f3f5f9'), camera(k, 'chart', '0 1320 0 1 0 1; .12 330 0 1 0 1; .28 24 0 1 0 1; .45 0 0 1 0 1; .9 0 0 1 0 1; 1.1 -598 -30 1.33 0 1; 1.5 -775 -30 1.33 0 1; 1.9 -1167 -30 1.33 0 1; 2.3 -1247 -30 1.33 0 1; 3.75 -1290 -30 1.33 0 1', [
          box(k, 'chart', 'plot', [0, 0, 2700, 1080], '', svg('0 0 2700 1080', curves)),
          word(k, 'chart', 'charttitle', [196, 28, 1500, 116], 94, `letter-spacing:-2px;font-weight:450;color:${INK}`),
          ...(['feature1', 'feature2', 'feature3'] as const).flatMap((f, i) => [box(k, 'chart', `swatch${i + 1}`, [[196, 690, 1156][i], 230, 80, 14], `border-radius:7px;background:${[BLUE, '#b3b8c2', '#d5d9e0'][i]}`), word(k, 'chart', f, [[308, 808, 1268][i], 196, 340, 82], 66, 'color:#5f6470')]),
          ...[100, 75, 50, 25].map((n, i) => text(k, 'chart', `y${n}`, [180, [324, 480, 636, 788][i], 140, 80], 62, 'color:#8a8f99', String(n))),
          ...[20, 40, 60, 80].map((n, i) => text(k, 'chart', `x${n}`, [372 + i * 496, 948, 120, 80], 62, 'text-align:center;color:#8a8f99', String(n))),
          keys(box(k, 'chart', 'cursor-line', [1679, 396, 2, 480], 'background:#d8dce4'), along),
          point('point-high', 450, BLUE, along), point('point-mid', 756, '#b3b8c2', along.replace('-403 42', '-403 -30').replace('-403 42', '-403 -30').replace('-403 42', '-403 -30').replace('-84 9', '-84 -6')),
          ...all([box(k, 'chart', 'tip', [1410, 48, 535, 348], 'border-radius:34px;background:#fcfcfc;border:2px solid #e3e6ec;box-shadow:0 20px 50px #1b2a4a14;z-index:5'), text(k, 'chart', 'tip-title', [1448, 92, 400, 48], 36, 'color:#5f6470;z-index:6', '80 testers'),
            ...row(1, 'feature1', BLUE, 76, 89), ...row(2, 'feature2', '#b3b8c2', 42, 33), ...row(3, 'feature3', '#d5d9e0', 34, 30)], along),
          ...mark(k, 'chart', 'reader', [1108, 556, 104, 88], BLUE, '0 -544 199 .8 0 1; .3 -520 205 .8 0 1; .9 -460 223 .8 0 1; 1.1 -230 110 1 0 1; 1.5 0 0 1 0 1; 1.9 300 -40 1 0 1; 2.3 400 -48 1 0 1; 2.7 400 -48 1 0 1; 3.1 584 27 1 8 1; 3.75 584 27 1 8 1'),
          keys(box(k, 'chart', 'arrow', [1184, 470, 112, 112], 'z-index:8', svg('0 0 24 24', `<path d="M21 3l-7 18-2.500-8-8-3z" fill="${BLUE}" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"/>`)), '0 -590 230 .8 0 1; .3 -564 234 .8 0 1; .9 -492 250 .8 0 1; 1.5 0 0 1 0 1; 1.9 319 -30 1 0 1; 2.3 401 -39 1 0 1; 2.7 401 -39 1 0 1; 3.1 480 6 1 -70 1; 3.75 480 6 1 -70 1')])];
      },
      answer: (k) => [fill(k, 'answer', PAPER), camera(k, 'answer', '0 0 520 1 0 1; .12 0 230 1 0 1; .3 0 56 1 0 1; .55 0 0 1 0 1; 1.55 -10 -18 1.01 0 1', [
        ...rails(k, 'answer'), bubble(k, 'answer', 'lookup', -44), ...author(k, 'answer', 'second', 278), bubble(k, 'answer', 'answer', 354),
        keys(text(k, 'answer', 'heart', [348, 544, 196, 112], 52, 'text-align:center;border-radius:56px;background:#e9eef6;color:#3c4048', '❤️\u00a0\u00a01'), '0 0 0 1 0 0; .4 0 0 .5 0 0; .55 0 0 1 0 1; .75 0 0 1 0 1; .76 0 0 1 0 0'),
        keys(text(k, 'answer', 'heart-two', [348, 544, 196, 112], 52, 'text-align:center;border-radius:56px;background:#e9eef6;color:#3c4048', '❤️\u00a0\u00a02'), '0 0 0 1 0 0; .75 0 0 1 0 0; .76 0 0 1.12 0 1; .95 0 0 1 0 1'),
        keys(text(k, 'answer', 'phones', [576, 544, 188, 112], 52, 'text-align:center;border-radius:56px;background:#eef2f9;color:#3c4048', '🎧\u00a0\u00a01'), '0 0 0 1 0 0; .6 0 0 .5 0 0; .75 0 0 1 0 1'), ...composer(k, 'answer', 768)])],
      offer: (k) => [fill(k, 'offer', PAPER), camera(k, 'offer', '0 0 110 1 0 1; .12 0 44 1 0 1; .35 0 0 1 0 1; 1 -34 -34 1.045 0 1', [
        ...rails(k, 'offer'), bubble(k, 'offer', 'answer', -76), text(k, 'offer', 'heart', [348, 106, 196, 108], 52, 'text-align:center;border-radius:54px;background:#e9eef6;color:#3c4048', '❤️\u00a0\u00a02'), text(k, 'offer', 'phones', [576, 106, 188, 108], 52, 'text-align:center;border-radius:54px;background:#eef2f9;color:#3c4048', '🎧\u00a0\u00a01'),
        ...author(k, 'offer', 'third', 328), keys(bubble(k, 'offer', 'offer', 404, 188, 63), '0 0 46 .96 0 0; .1 0 30 .98 0 1; .35 0 0 1 0 1'), ...composer(k, 'offer', 768)])],
    };
  })(),
  keynote: (() => {
    const horizon = (k: Kit, s: string, strength = 1) => k.shape(s, 'horizon', [-k.w * 0.2, k.h * 0.68, k.w * 1.4, k.h * 0.8], `opacity:${strength};background:radial-gradient(50% 42% at 32% 38%,var(--accent),transparent 70%),radial-gradient(46% 40% at 70% 40%,var(--accent2),transparent 70%),radial-gradient(30% 22% at 50% 30%,#ffffffcc,transparent 70%);filter:blur(${k.px(30)}px)`, 'orb 0 1.6');
    const mid = (k: Kit, offset: number, height: number): Box => [k.px(80), k.h / 2 + k.px(offset), k.w - k.px(160), k.px(height)];
    return {
      intro: (k) => [horizon(k, 'intro'), k.logo('intro', [k.w / 2 - k.px(75), k.h / 2 - k.px(230), k.px(150), k.px(150)], `border-radius:${k.px(38)}px;background:linear-gradient(150deg,var(--accent),var(--accent2))`, 'pop 0.15 0.9'), k.say('intro', 'name', mid(k, -30, 200), k.tall ? 150 : 170, `font-weight:800;letter-spacing:-${k.px(5)}px;${chrome}`, 'blur 0.5 1.1')],
      headline: (k) => [horizon(k, 'headline', 0.45), k.say('headline', 'headline', mid(k, -110, 300), k.tall ? 110 : 144, `font-weight:700;letter-spacing:-${k.px(3)}px;color:#f5f5f7`, 'words 0.05 0.8')],
      screen: (k) => { const sw = k.tall ? k.w * 0.9 : k.w * 0.68, sh = sw * 0.58; return [horizon(k, 'screen', 0.7), k.screen('screen', [(k.w - sw) / 2, (k.h - sh) / 2, sw, sh], `border-radius:${k.px(26)}px;border:${k.px(2)}px solid #ffffff3d;box-shadow:0 ${k.px(50)}px ${k.px(140)}px #000000`, 'screen 0 1.5')]; },
      line: (k) => [k.say('line', 'line', mid(k, -100, 240), k.tall ? 88 : 108, `font-weight:600;letter-spacing:-${k.px(2)}px;${gradientText}`, 'blur 0.05 0.9'), k.shape('line', 'rule', [k.w / 2 - k.px(150), k.h / 2 + k.px(150), k.px(300), k.px(6)], `border-radius:${k.px(3)}px;background:linear-gradient(90deg,var(--accent),var(--accent2))`, 'grow 0.5 0.9')],
      callout: (k) => [k.shape('callout', 'glow', [k.w / 2 - k.px(430), k.h / 2 - k.px(190), k.px(860), k.px(380)], `border-radius:${k.px(190)}px;border:${k.px(5)}px solid var(--accent);box-shadow:0 0 ${k.px(90)}px var(--accent),inset 0 0 ${k.px(90)}px var(--accent)`, 'pop 0 1'), k.say('callout', 'highlight', mid(k, -105, 160), 138, `font-weight:900;letter-spacing:-${k.px(2)}px;color:#ffffff`, 'slam 0.15 0.6'), k.say('callout', 'highlightsub', mid(k, 62, 60), 40, 'font-weight:600;color:#ffffffcc;text-transform:uppercase;letter-spacing:-.01em', 'rise 0.45 0.8')],
      features: (k) => (['feature1', 'feature2', 'feature3'] as const).flatMap((f, i) => {
        const cw = k.tall ? k.w - k.px(160) : k.px(500), ch = k.px(k.tall ? 260 : 340), gap = k.px(34);
        const x = k.tall ? k.px(80) : (k.w - 3 * cw - 2 * gap) / 2 + i * (cw + gap), y = k.tall ? k.h / 2 - 1.5 * ch - gap + i * (ch + gap) : (k.h - ch) / 2;
        return [k.shape('features', `card${i + 1}`, [x, y, cw, ch], `border-radius:${k.px(36)}px;background:linear-gradient(160deg,#ffffff1f,#ffffff08);border:1px solid #ffffff26`, `rise ${0.1 + i * 0.22} 0.9`),
          k.shape('features', `dot${i + 1}`, [x + k.px(44), y + k.px(44), k.px(58), k.px(58)], `border-radius:50%;background:linear-gradient(150deg,var(--accent),var(--accent2))`, `pop ${0.3 + i * 0.22} 0.7`),
          k.say('features', f, [x + k.px(44), y + ch - k.px(150), cw - k.px(88), k.px(110)], 54, 'font-weight:700;text-align:left;color:#ffffff', `rise ${0.25 + i * 0.22} 0.9`)];
      }),
      end: (k) => [horizon(k, 'end'), k.say('end', 'name', mid(k, -200, 200), k.tall ? 150 : 175, `font-weight:900;letter-spacing:-${k.px(6)}px;${chrome}`, 'blur 0 1'), k.say('end', 'cta', mid(k, 20, 70), 48, 'font-weight:600;color:#ffffff', 'rise 0.5 0.8'), k.say('end', 'url', mid(k, 100, 50), 32, 'font-weight:500;color:#ffffff99', 'fade 0.8 0.8')],
    };
  })(),
  daylight: (() => {
    const blob = (k: Kit, s: string, name: string, box: Box, colour: string, delay: number) => k.shape(s, name, box, `border-radius:50%;background:${colour};opacity:.9`, `pop ${delay} 1.1`);
    const mid = (k: Kit, offset: number, height: number): Box => [k.px(90), k.h / 2 + k.px(offset), k.w - k.px(180), k.px(height)];
    const ink = 'color:#10121a';
    return {
      intro: (k) => [blob(k, 'intro', 'sun', [k.w - k.px(380), -k.px(160), k.px(520), k.px(520)], 'var(--accent2)', 0.1), blob(k, 'intro', 'moon', [-k.px(150), k.h - k.px(260), k.px(420), k.px(420)], 'var(--accent)', 0.25),
        k.logo('intro', [k.w / 2 - k.px(65), k.h / 2 - k.px(270), k.px(130), k.px(130)], `border-radius:${k.px(34)}px;background:var(--accent);color:#ffffff`, 'pop 0 0.8'),
        k.shape('intro', 'marker', [k.w / 2 - k.px(480), k.h / 2 + k.px(66), k.px(960), k.px(56)], 'background:var(--accent2)', 'grow 0.75 0.7'),
        k.say('intro', 'headline', mid(k, -90, 240), k.tall ? 104 : 132, `font-weight:850;letter-spacing:-${k.px(4)}px;${ink}`, 'words 0.15 0.8')],
      screen: (k) => { const sw = k.tall ? k.w * 0.9 : k.w * 0.7, sh = sw * 0.57, x = (k.w - sw) / 2, y = (k.h - sh) / 2; return [blob(k, 'screen', 'sun', [x - k.px(130), y - k.px(110), k.px(340), k.px(340)], 'var(--accent2)', 0.2),
        k.screen('screen', [x, y, sw, sh], `border-radius:${k.px(24)}px;box-shadow:0 ${k.px(40)}px ${k.px(100)}px #10121a45`, 'screen 0 1.3'),
        k.shape('screen', 'ripple', [x + sw * 0.8, y + sh * 0.79, k.px(90), k.px(90)], `border-radius:50%;border:${k.px(6)}px solid var(--accent);z-index:6`, 'ripple 2.05 0.8'),
        k.shape('screen', 'cursor', [x + sw * 0.84, y + sh * 0.83, k.px(54), k.px(70)], 'z-index:7', 'cursor 0.9 1.2', '<svg viewBox="0 0 24 31" width="100%" height="100%"><path d="M2 2v24l6.2-5.8 4 9 4.600-2-4-8.800H21z" fill="#10121a" stroke="#ffffff" stroke-width="2"/></svg>')]; },
      line: (k) => [k.shape('line', 'field', [0, 0, k.w, k.h], 'background:var(--accent)', 'wipe 0 0.6'), k.say('line', 'line', mid(k, -110, 300), k.tall ? 96 : 118, `font-weight:800;letter-spacing:-${k.px(3)}px;color:#ffffff`, 'words 0.25 0.8')],
      features: (k) => [k.say('features', 'name', [k.px(80), k.tall ? k.h * 0.1 : k.h * 0.14, k.w - k.px(160), k.px(110)], 76, `font-weight:850;letter-spacing:-${k.px(2)}px;${ink}`, 'rise 0 0.8'), ...(['feature1', 'feature2', 'feature3'] as const).flatMap((f, i) => {
        const cw = k.tall ? k.w - k.px(160) : k.px(520), ch = k.px(k.tall ? 240 : 380), gap = k.px(34);
        const x = k.tall ? k.px(80) : (k.w - 3 * cw - 2 * gap) / 2 + i * (cw + gap), y = k.tall ? k.h * 0.24 + i * (ch + gap) : k.h * 0.36;
        return [k.shape('features', `card${i + 1}`, [x, y, cw, ch], `border-radius:${k.px(38)}px;background:#ffffff;box-shadow:0 ${k.px(26)}px ${k.px(60)}px #10121a1f`, `spring ${0.2 + i * 0.2} 1`),
          k.shape('features', `tile${i + 1}`, [x + k.px(40), y + k.px(40), k.px(84), k.px(84)], `border-radius:${k.px(24)}px;background:${i === 1 ? 'var(--accent2)' : 'var(--accent)'}`, `spring ${0.38 + i * 0.2} 0.9`),
          k.say('features', f, [x + k.px(40), y + ch - k.px(160), cw - k.px(80), k.px(120)], 50, `font-weight:750;text-align:left;${ink}`, `rise ${0.45 + i * 0.2} 0.8`)];
      })],
      callout: (k) => [blob(k, 'callout', 'sun', [k.w / 2 - k.px(390), k.h / 2 - k.px(390), k.px(780), k.px(780)], 'var(--accent2)', 0), k.say('callout', 'highlight', mid(k, -110, 170), 150, `font-weight:900;letter-spacing:-${k.px(4)}px;${ink}`, 'slam 0.2 0.6'), k.say('callout', 'highlightsub', mid(k, 75, 60), 46, `font-weight:600;${ink}`, 'rise 0.5 0.8')],
      end: (k) => [k.logo('end', [k.w / 2 - k.px(70), k.h / 2 - k.px(300), k.px(140), k.px(140)], `border-radius:${k.px(36)}px;background:var(--accent);color:#ffffff`, 'spring 0 1'), k.say('end', 'name', mid(k, -120, 160), 132, `font-weight:900;letter-spacing:-${k.px(4)}px;${ink}`, 'rise 0.15 0.8'),
        k.shape('end', 'button', [k.w / 2 - k.px(250), k.h / 2 + k.px(80), k.px(500), k.px(106)], `border-radius:${k.px(53)}px;background:var(--accent)`, 'spring 0.45 0.9'), k.say('end', 'cta', mid(k, 106, 60), 44, 'font-weight:750;color:#ffffff;z-index:5', 'fade 0.65 0.5'), k.say('end', 'url', mid(k, 230, 50), 34, 'font-weight:500;color:#10121a99', 'fade 0.9 0.6')],
    };
  })(),
  punch: (() => {
    const wide = (k: Kit, y: number, height: number): Box => [k.px(70), y, k.w - k.px(140), k.px(height)];
    const loud = 'font-weight:900;text-transform:uppercase';
    const band = (k: Kit, s: string, name: string, y: number, colour: string, ink: string, speed: number) => [k.shape(s, `${name}-bar`, [-k.px(60), y, k.w + k.px(120), k.px(130)], `background:${colour};rotate:-4deg`, 'wipe 0 0.5'),
      `<div id="cut-${s}-${name}" data-field="name" data-repeat="6" style="${at([0, y + k.px(22), k.w * 4, k.px(90)])};font-size:${k.px(72)}px;${loud};white-space:nowrap;color:${ink};rotate:-4deg;transform-origin:${Math.round(k.w / 2)}px 50%;z-index:5" data-anim="marquee" data-delay="0" data-dur="${speed}">${esc(Array(6).fill(k.b.name).join('  ·  '))}</div>`];
    return {
      hook: (k) => [k.shape('hook', 'field', [0, 0, k.w, k.h], 'background:var(--accent)'), k.say('hook', 'headline', wide(k, k.h * 0.28, 800), 190, `${loud};letter-spacing:-${k.px(6)}px;line-height:.98;color:#0b0b10`, 'slamwords 0 0.45'), ...band(k, 'hook', 'band', k.h * 0.8, '#0b0b10', 'var(--accent)', 260)],
      name: (k) => [k.shape('name', 'field', [0, 0, k.w, k.h], 'background:var(--accent2)'), ...band(k, 'name', 'top', k.h * 0.14, 'var(--accent)', '#0b0b10', 340), k.logo('name', [k.w / 2 - k.px(150), k.h / 2 - k.px(300), k.px(300), k.px(300)], `border-radius:${k.px(70)}px;background:#ffffff;color:#0b0b10`, 'spring 0.05 0.8'), k.say('name', 'name', wide(k, k.h / 2 + k.px(60), 200), 160, `${loud};letter-spacing:-${k.px(4)}px;color:#ffffff`, 'slam 0.25 0.5'), ...band(k, 'name', 'low', k.h * 0.79, '#0b0b10', '#ffffff', 280)],
      screen: (k) => { const sh = k.tall ? k.h * 0.64 : k.h * 0.8, sw = sh * 0.48; return [k.shape('screen', 'field', [0, 0, k.w, k.h], 'background:#0b0b10'), k.shape('screen', 'glow', [k.w / 2 - k.px(500), k.h / 2 - k.px(420), k.px(1000), k.px(1000)], 'border-radius:50%;background:radial-gradient(closest-side,var(--accent2),transparent)', 'orb 0 1.2'),
        k.say('screen', 'line', wide(k, k.h * 0.07, 220), 78, `${loud};line-height:1.05;color:#ffffff`, 'words 0.1 0.6'), k.screen('screen', [(k.w - sw) / 2, k.h * (k.tall ? 0.24 : 0.17), sw, sh], `border-radius:${k.px(86)}px;border:${k.px(16)}px solid #25262e;box-shadow:0 ${k.px(50)}px ${k.px(120)}px #000000`, 'phone 0.15 1.1')]; },
      features: (k) => [k.shape('features', 'field', [0, 0, k.w, k.h], 'background:#f4f3ee'), ...(['feature1', 'feature2', 'feature3'] as const).flatMap((f, i) => {
        const y = k.h * 0.22 + i * k.h * 0.2;
        return [k.shape('features', `bar${i + 1}`, [k.px(60), y, k.w - k.px(120), k.h * 0.165], `border-radius:${k.px(40)}px;background:${['var(--accent)', 'var(--accent2)', '#0b0b10'][i]}`, `${i % 2 ? 'right' : 'left'} ${i * 0.5} 0.55`),
          k.say('features', f, [k.px(100), y + k.h * 0.06, k.w - k.px(200), k.h * 0.09], 72, `${loud};line-height:1.04;color:${i === 0 ? '#0b0b10' : '#ffffff'};z-index:5`, `slam ${0.12 + i * 0.5} 0.45`)];
      })],
      callout: (k) => [k.shape('callout', 'field', [0, 0, k.w, k.h], 'background:var(--accent2)'), k.say('callout', 'highlight', wide(k, k.h / 2 - k.px(330), 520), 230, `${loud};line-height:.98;letter-spacing:-${k.px(6)}px;color:var(--accent)`, 'slamwords 0 0.45'), k.say('callout', 'highlightsub', wide(k, k.h / 2 + k.px(260), 140), 62, 'font-weight:700;color:#ffffff', 'rise 0.7 0.6')],
      end: (k) => [k.shape('end', 'field', [0, 0, k.w, k.h], 'background:var(--accent)'), k.logo('end', [k.w / 2 - k.px(120), k.h * 0.25, k.px(240), k.px(240)], `border-radius:${k.px(58)}px;background:#0b0b10;color:var(--accent)`, 'spring 0 0.9'), k.say('end', 'name', wide(k, k.h * 0.43, 180), 140, `${loud};letter-spacing:-${k.px(4)}px;color:#0b0b10`, 'slam 0.15 0.5'),
        k.shape('end', 'button', [k.px(140), k.h * 0.57, k.w - k.px(280), k.px(170)], `border-radius:${k.px(85)}px;background:#0b0b10`, 'spring 0.4 0.9'), k.say('end', 'cta', wide(k, k.h * 0.57 + k.px(52), 80), 64, `${loud};color:#ffffff;z-index:5`, 'fade 0.6 0.4'), k.say('end', 'url', wide(k, k.h * 0.7, 70), 48, 'font-weight:700;color:#0b0b10', 'rise 0.8 0.6')],
    };
  })(),
};

const BACKGROUND: Record<MotionId, string> = { teammate: '#fbfbfc', keynote: '#000000', daylight: '#f3f1ec', punch: '#0b0b10' };

/** The files of a new video made from a motion template. */
export function buildMotion(id: MotionId, given: Partial<Record<string, unknown>> = {}, ratio?: string) {
  const t = MOTION[id] as Motion, b = brandFor(id, given);
  const [w, h] = ({ '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080] } as Record<string, number[]>)[(!t.fixed && ratio) || t.ratio] ?? [1920, 1080];
  const k = kit(w, h, b), total = motionLength(id);
  let from = 0;
  const clips = t.scenes.map(([scene, seconds], i) => {
    const out = `      <div id="cut-${scene}" class="clip" data-start="${+from.toFixed(3)}" data-duration="${seconds}" data-track-index="1" data-scene="${t.hard ? 'hard' : i === t.scenes.length - 1 ? 'last' : 'cut'}">
        <div class="stage">\n${SCENES[id][scene](k).map((e) => `          ${e}`).join('\n')}\n        </div>
      </div>\n`;
    from += seconds;
    return out;
  }).join('');
  const composition = `<template>
  <style>
    @font-face { font-family:'Brand'; src:url('assets/fonts/inter.woff2') format('woff2'); font-weight:100 900; }
    #cut-q { position:absolute; left:0; top:0; width:${w}px; height:${h}px; overflow:hidden; background:${BACKGROUND[id]}; font-family:'Brand'; -webkit-font-smoothing:antialiased; }
    #cut-q div, #cut-q video, #cut-q img { position:absolute; box-sizing:border-box; }
    #cut-q .clip, #cut-q .stage { left:0; top:0; width:${w}px; height:${h}px; }
    #cut-q i { font-style:normal; display:inline-block; white-space:pre; }
  </style>
  <div id="root" data-composition-id="cut" data-width="${w}" data-height="${h}" style="position:absolute;inset:0">
    <div id="cut-q" data-template="${id}" style="--accent:${b.accent};--accent2:${b.accent2}">
${clips}    </div>
  </div>
  <script>window.FX.motion('cut', ${total});</script>
</template>
`;
  const index = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>new video</title>
    <style>html,body{margin:0;background:#0a0b0d;width:${w}px;height:${h}px;overflow:hidden}</style>
    <script src="assets/gsap.min.js"></script>
    <script src="assets/fx.js"></script>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${w}" data-height="${h}" data-fps="30">
      <div id="cut" data-composition-id="cut" data-composition-src="compositions/cut.html" data-start="0" data-duration="${total}" data-track-index="1" data-track-kind="graphics" data-width="${w}" data-height="${h}"></div>
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`;
  return { 'index.html': index, 'compositions/cut.html': composition } as Record<string, string>;
}

/** An original soundtrack on the video's own cuts: a soft pad, a low hit on every scene and a rise into it. */
export function score(id: MotionId) {
  const rate = 32000, total = motionLength(id), out = new Float32Array(Math.ceil(total * rate));
  const cuts: number[] = [];
  (MOTION[id] as Motion).scenes.reduce((t, [, s]) => { cuts.push(t); return t + s; }, 0);
  const root = { teammate: 130.81, keynote: 110, daylight: 146.83, punch: 98 }[id];
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1);
  const chords = [[1, 1.5, 2.4], [0.8, 1.2, 2], [1.19, 1.5, 2], [0.89, 1.335, 2.245]];
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, scene = cuts.findLastIndex((c) => c <= t), since = t - cuts[scene], next = cuts[scene + 1] ?? total;
    const swell = Math.min(1, since / 0.5, (next - t) / 0.25 + 0.35);
    let v = chords[scene % 4].reduce((n, r) => n + Math.sin(2 * Math.PI * root * r * t) + 0.35 * Math.sin(2 * Math.PI * root * r * 2.003 * t), 0) * 0.035 * swell;
    v += Math.sin(2 * Math.PI * (52 * since + 9 * (1 - Math.exp(-since * 18)))) * Math.exp(-since * 7) * (id === 'teammate' ? 0.28 : 0.5);
    if (id === 'teammate') { const beat = t % 0.6; v += Math.sin(2 * Math.PI * root * 4 * t) * Math.exp(-beat * 22) * 0.05; }
    const before = next - t;
    if (before < 0.35 && next < total) v += noise() * (1 - before / 0.35) ** 3 * 0.12;
    if (id === 'punch') { const beat = t % 0.5; v += Math.sin(2 * Math.PI * 60 * beat) * Math.exp(-beat * 16) * 0.28 + noise() * Math.exp(-((t + 0.25) % 0.5) * 60) * 0.07; }
    out[i] = Math.tanh(v) * Math.min(1, t / 0.05, (total - t) / 0.8);
  }
  const wav = Buffer.alloc(44 + out.length * 2);
  wav.write('RIFF'); wav.writeUInt32LE(36 + out.length * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(out.length * 2, 40);
  out.forEach((v, i) => wav.writeInt16LE(Math.round(v * 30000), 44 + i * 2));
  return wav;
}
