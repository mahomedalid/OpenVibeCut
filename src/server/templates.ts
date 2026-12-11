import { clean as cleanMap, words } from './motionmap.ts';

// Videos written as shot lists: the blank start, the rebuild of a measured reference, and the frame an edit is built in.
export const RATIOS = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350] } as const;
export type Ratio = keyof typeof RATIOS;

export const SIZES = { ws: 'Wide shot', ms: 'Medium shot', mcu: 'Medium close-up', cu: 'Close-up', ecu: 'Extreme close-up', insert: 'Insert: hands or product', screen: 'Screen recording', split: 'Screen with face cam', card: 'Title card', ref: 'Match the reference' } as const;
export type Size = keyof typeof SIZES;
export const MOVES = { static: 'static', push: 'slow push in', pull: 'pull out', punch: 'punch in', zoom: 'glide zoom in', zoomout: 'glide zoom out', whip: 'whip in with blur', shake: 'impact shake', pan: 'pan', handheld: 'handheld', snap: 'snap back' } as const;
export type Move = keyof typeof MOVES;

export interface Shot { id: string; length: number; size: Size; angle: string; move: Move; cut: string; film: string; title?: string; caption?: string; colour?: string; label?: string; footage?: { src: string; from: number }; plain?: boolean; layers?: { id: string; colour: string; box: Box }[]; texts?: { id: string; ink: string; box: Box }[]; movers?: { id: string; colour: string; keys: [t: number, x: number, y: number, w: number, h: number, o: number][] }[] }
export interface Template { name: string; group: 'Start empty'; ratio: Ratio; about: string; use: string; shots: Shot[] }

const s = (id: string, length: number, size: Size, angle: string, move: Move, cut: string, film: string, words: { title?: string; caption?: string } = {}): Shot => ({ id, length, size, angle, move, cut, film, ...words });

export const TEMPLATES = {
  blank: { name: 'Blank', group: 'Start empty', ratio: '16:9', about: 'One empty scene.', use: 'Anything', shots: [
    s('scene', 6, 'card', 'flat', 'static', 'none', 'Your scene.'),
  ] },
} satisfies Record<string, Template>;
export type TemplateId = keyof typeof TEMPLATES;

export const lengthOf = (shots: Shot[]) => +shots.reduce((n, x) => n + x.length, 0).toFixed(3);

type Box = [x: number, y: number, w: number, h: number];
const place = ([x, y, w, h]: Box) => `left:${Math.round(x)}px;top:${Math.round(y)}px;width:${Math.round(w)}px;height:${Math.round(h)}px`;

/** A drawn stand-in that shows how much of a person or thing the shot should hold. */
function figure(size: Size, w: number, h: number) {
  // How much of the person's width unit each size holds: the narrower the window, the closer the shot.
  const holds: Partial<Record<Size, number>> = { ws: 130, ms: 80, mcu: 62, cu: 46, ecu: 24 };
  const things: Partial<Record<Size, string>> = {
    insert: '<rect x="33" y="26" width="34" height="48" rx="6"/><path d="M14 110c3-24 13-36 25-36v36zM86 110c-3-24-13-36-25-36v36z"/>',
    screen: '<rect x="12" y="24" width="76" height="52" rx="5" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M20 36h28M20 46h54M20 56h40" stroke="currentColor" stroke-width="2.5" fill="none"/>',
  };
  const wide = holds[size];
  let view = '0 0 100 110', art = things[size] ?? '';
  if (wide) {
    const width = Math.max(wide, (size === 'ws' ? 180 : wide) * (w / h)), height = (width * h) / w;
    view = `${(50 - width / 2).toFixed(1)} ${(size === 'ws' ? 88 - height / 2 : 26 - height * 0.34).toFixed(1)} ${width.toFixed(1)} ${height.toFixed(1)}`;
    art = '<circle cx="50" cy="26" r="13"/><path d="M24 78c0-23 11-35 26-35s26 12 26 35v34H24z"/><path d="M32 112h15v62H32zM53 112h15v62H53z"/>';
  }
  if (!art) return '';
  return `<svg viewBox="${view}" width="${Math.round(w)}" height="${Math.round(h)}" preserveAspectRatio="xMidYMid meet" fill="currentColor" style="position:absolute;left:0;top:0;opacity:.14">${art}</svg>`;
}

/** An empty footage slot. It says what to film, and is replaced the moment a clip is dropped in. */
function slot(id: string, size: Size, shot: Shot, box: Box, unit: number) {
  const [, , w, h] = box, px = (v: number) => Math.round(v * unit);
  const what = size === 'ref' ? SIZES.ref : `${SIZES[size]}, ${shot.angle}, ${MOVES[shot.move]}`;
  // A measured reference gives the real background, so no label or drawing sits on it.
  if (shot.plain) return `        <div id="${id}" data-slot="${what}. ${shot.film}" style="${place(box)};overflow:hidden;background:${shot.colour ?? '#1b1e25'}"></div>\n`;
  const note = (top: number, size_: number, text: string, extra = '') => `<div style="left:${px(60)}px;width:${Math.round(w - px(120))}px;top:${Math.round(top)}px;font-size:${px(size_)}px;line-height:1.3;text-align:center;${extra}">${text}</div>`;
  return `        <div id="${id}" data-slot="${what}. ${shot.film}" style="${place(box)};overflow:hidden;color:#ffffff;background:${shot.colour ?? '#1b1e25'}">${figure(size, w, h)}${note(h * 0.46, 52, (shot.label ?? SIZES[size]).toUpperCase(), 'font-weight:800;letter-spacing:-.01em;opacity:.92')}${note(h * 0.46 + px(shot.size === 'insert' || shot.size === 'screen' ? 150 : 140), 36, size === 'ref' ? 'match the reference' : `${shot.angle} · ${MOVES[shot.move]}`, 'opacity:.7')}</div>\n`;
}

function shotMarkup(shot: Shot, start: number, w: number, h: number) {
  const unit = Math.min(w, h) / 1080, px = (v: number) => Math.round(v * unit), tall = h > w;
  const id = `cut-${shot.id}`, full: Box = [0, 0, w, h], margin = px(90);
  let inner = '';
  if (shot.size === 'card') inner += `        <div id="${id}-slot-bg" style="${place(full)};background:radial-gradient(120% 80% at 50% 100%,#2a3312,#0b0c0f 70%)"></div>\n`;
  else if (shot.size === 'split') {
    const cut = Math.round(h * (tall ? 0.58 : 0.5));
    inner += slot(`${id}-screen-slot`, 'screen', shot, tall ? [0, 0, w, cut] : [0, 0, w * 0.62, h], unit);
    inner += slot(`${id}-face-slot`, 'mcu', { ...shot, angle: 'eye level', move: 'static', film: 'You, reacting to the screen.', colour: '#262a33' }, tall ? [0, cut, w, h - cut] : [w * 0.62, 0, w * 0.38, h], unit);
  } else inner += slot(`${id}-slot`, shot.size, shot, full, unit);
  // What the analysis found is drawn where it is, in its colour: an editable layer each. Blocks first, then text lines, then things that move.
  (shot.layers ?? []).forEach((l) => { inner += `        <div id="${id}-${l.id}" style="${place(l.box)};background:${l.colour}"></div>\n`; });
  (shot.texts ?? []).forEach((l) => {
    // A line of ink is about 0.72 of its font size tall (capitals to descenders); the words are the agent's to read, the size and place are measured.
    const [x, y, bw, bh] = l.box, fs = Math.max(8, Math.round(bh / 0.72)), chars = Math.max(2, Math.floor(bw / (fs * 0.5)));
    const words = 'Text '.repeat(Math.ceil(chars / 5)).slice(0, chars).trim();
    const centred = Math.abs(x + bw / 2 - w / 2) < w * 0.03;
    inner += `        <div id="${id}-${l.id}" data-line="${Math.round(bw)}" style="left:${centred ? Math.round(x - bw * 0.1) : Math.round(x)}px;top:${Math.round(y - (fs - bh) / 2)}px;width:${Math.round(centred ? bw * 1.2 : bw * 1.1)}px;height:${fs}px;z-index:5;color:${l.ink};font-weight:700;font-size:${fs}px;line-height:${fs}px;text-align:${centred ? 'center' : 'left'};white-space:nowrap;overflow:hidden">${words}</div>\n`;
  });
  (shot.movers ?? []).forEach((m) => { inner += `        <div id="${id}-${m.id}" data-anim="box" data-keys="${m.keys.map((k) => k.map((v, i) => (i === 0 || i === 5 ? +v.toFixed(3) : Math.round(v))).join(' ')).join('; ')}" style="left:${Math.round(m.keys[0][1])}px;top:${Math.round(m.keys[0][2])}px;width:${Math.round(m.keys[0][3])}px;height:${Math.round(m.keys[0][4])}px;z-index:6;background:${m.colour};opacity:0"></div>\n`; });
  const text = (name: string, value: string, box: Box, size: number, extra: string) => `        <div id="${id}-${name}" style="${place(box)};z-index:5;font-size:${px(size)}px;line-height:1.14;text-align:center;font-weight:800;color:#ffffff;${extra}">${value}</div>\n`;
  if (shot.title) inner += shot.size === 'card'
    ? text('title', shot.title, [margin, h / 2 - px(130), w - 2 * margin, px(260)], tall ? 104 : 112, `letter-spacing:${-px(2)}px`)
    : text('title', shot.title, [margin, h * (tall ? 0.13 : 0.1), w - 2 * margin, px(210)], 82, 'text-shadow:0 4px 22px #000000e6');
  if (shot.caption) inner += text('caption', shot.caption, [margin * 1.4, h * (tall ? 0.66 : 0.78), w - 2.8 * margin, px(140)], 54, 'text-shadow:0 3px 10px #000000,0 0 3px #000000');
  const slotId = shot.size === 'card' ? `${id}-slot-bg` : `${id}-slot`;
  // A measured reference plays in its own slot, on the same clock, so the remake looks like the reference from the first second.
  const footage = shot.footage ? `      <video id="${id}-footage" class="clip" data-added="" data-follows="${id}" data-fills="${slotId}" data-start="${+start.toFixed(3)}" data-duration="${shot.length}" data-track-index="2" data-hf-media-start-basis="global" src="${shot.footage.src}" style="position:absolute;left:0px;top:0px;width:${w}px;height:${h}px;object-fit:cover" playsinline muted data-media-start="${shot.footage.from.toFixed(4)}"></video>\n` : '';
  return `      <div id="${id}" class="clip" data-start="${+start.toFixed(3)}" data-duration="${shot.length}" data-track-index="1" data-move="${shot.move}">
${inner}      </div>\n${footage}`;
}

function composition(plan: Shot[], w: number, h: number) {
  const total = lengthOf(plan);
  const hue = [...plan.map((x) => x.id).join('')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
  const shots = plan.map((x, i) => ({ ...x, colour: x.colour ?? `hsl(${(hue + (i % 2) * 24) % 360} 28% ${i % 2 ? 19 : 14}%)` }));
  let at = 0;
  const markup = shots.map((x) => { const out = shotMarkup(x, at, w, h); at += x.length; return out; }).join('');
  return `<template>
  <style>
    #cut-q { position:absolute; left:0; top:0; width:${w}px; height:${h}px; overflow:hidden; background:#0b0c0f; color:#fff; font-family:-apple-system,BlinkMacSystemFont,sans-serif; -webkit-font-smoothing:antialiased; }
    #cut-q div, #cut-q video, #cut-q img { position:absolute; box-sizing:border-box; }
    #cut-q .clip { left:0; top:0; width:${w}px; height:${h}px; }
    #cut-q video.clip, #cut-q img.clip { object-fit:cover; }
  </style>
  <div id="root" data-composition-id="cut" data-width="${w}" data-height="${h}" style="position:absolute;inset:0">
    <div id="cut-q">
${markup}    </div>
  </div>
  <script>window.FX.shots('cut', ${total});</script>
</template>
`;
}

/** The files of a new video made from a shot list. */
export function build(ratio: Ratio, shots: Shot[]) {
  if (!(ratio in RATIOS)) throw new Error(`ratio must be one of ${Object.keys(RATIOS).join(', ')}`);
  const [w, h] = RATIOS[ratio], total = lengthOf(shots);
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
  return { 'index.html': index, 'compositions/cut.html': composition(shots, w, h) } as Record<string, string>;
}

export function template(id: string) {
  if (!Object.hasOwn(TEMPLATES, id)) throw new Error(`template must be one of ${Object.keys(TEMPLATES).join(', ')}`);
  return TEMPLATES[id as TemplateId] as Template;
}

const row = (cells: (string | number)[]) => `| ${cells.map((c) => String(c).replace(/\|/g, '/')).join(' | ')} |`;

export interface Measured { duration: number; width: number; height: number; fps: number; bpm: number | null; beats: number[]; loud?: number[]; shots: { start: number; end: number; palette: string[]; motion: number[]; map?: unknown }[] }

/** The shape a reference should be rebuilt in. */
export const ratioNear = (w: number, h: number) => (Object.entries(RATIOS) as [Ratio, readonly [number, number]][]).sort(([, a], [, b]) => Math.abs(a[0] / a[1] - w / h) - Math.abs(b[0] / b[1] - w / h))[0][0];

/** Turns measurements of a reference video into one slot per shot, on the same clock, and a report for the agent. */
export function fromReference(m: Measured, topic: string, reference = 'references/reference.mp4') {
  const sane = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  if (!m || !sane(m.duration) || m.duration > 600 || !sane(m.width) || !sane(m.height) || !m.height || !Array.isArray(m.shots) || !m.shots.length || m.shots.length > 150) throw new Error('the reference could not be measured (up to 10 minutes and 150 shots)');
  const colour = (c: unknown) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#1b1e25');
  // Placeholders keep the reference's colour, dimmed so their labels stay readable.
  const dim = (c: string) => `#${[1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.45).toString(16).padStart(2, '0')).join('')}`;
  const [pw, ph] = RATIOS[ratioNear(m.width, m.height)];
  const maps = m.shots.map((x) => cleanMap(x.map));
  const shots: Shot[] = m.shots.map((x, i) => {
    if (!sane(x.start) || !sane(x.end) || x.end <= x.start) throw new Error('bad shot timing');
    const n = String(i + 1).padStart(2, '0');
    return { id: `shot-${n}`, length: +(x.end - x.start).toFixed(3), size: 'ref', angle: 'as the reference', move: 'static', cut: 'hard cut', film: `Match shot ${i + 1} of the reference.`, colour: maps[i] ? maps[i]!.background : dim(colour(x.palette?.[0])), label: `Shot ${i + 1}`, ...(maps[i] ? { plain: true, layers: maps[i]!.stills.filter((s) => s.kind !== 'text').map((s) => ({ id: s.id, colour: s.colour, box: [s.box.x * pw, s.box.y * ph, s.box.w * pw, s.box.h * ph] as [number, number, number, number] })), texts: maps[i]!.stills.filter((s) => s.kind === 'text').map((s) => ({ id: s.id, ink: s.ink ?? s.colour, box: [s.box.x * pw, s.box.y * ph, s.box.w * pw, s.box.h * ph] as [number, number, number, number] })), movers: maps[i]!.tracks.filter((t) => t.kind !== 'changes' && t.path.length >= 2 && t.path.every((q) => q.w * q.h < 0.3)).map((t) => ({ id: t.id, colour: t.colour ?? '#888888', keys: [[0, t.path[0].x * pw, t.path[0].y * ph, t.path[0].w * pw, t.path[0].h * ph, 0], ...t.path.map((p, j) => [Math.max(0, p.t - x.start), p.x * pw, p.y * ph, p.w * pw, p.h * ph, j === 0 || j === t.path.length - 1 ? 1 : 1] as [number, number, number, number, number, number]), [Math.max(0, t.end - x.start) + 0.05, t.path.at(-1)!.x * pw, t.path.at(-1)!.y * ph, t.path.at(-1)!.w * pw, t.path.at(-1)!.h * ph, 0]] as [number, number, number, number, number, number][] })) } : {}) };
  });
  const movement = (v: number[] = []) => { const mean = v.reduce((a, b) => a + (Number(b) || 0), 0) / (v.length || 1); return mean < 1 ? 'still' : mean < 5 ? 'moderate' : 'busy'; };
  const rows = m.shots.map((x, i) => row([i + 1, `${x.start.toFixed(2)}–${x.end.toFixed(2)}`, (x.end - x.start).toFixed(2), movement(x.motion), (x.palette ?? []).slice(0, 3).map(colour).join(' '), `analysis/shot-${String(i + 1).padStart(3, '0')}.jpg`, '', '', '']));
  const measured = m.shots.map((x, i) => maps[i] ? `### Shot ${i + 1}  (${x.start.toFixed(2)}–${x.end.toFixed(2)} s)\n\n${words(maps[i]!, pw, ph).map((l) => `- ${l}`).join('\n')}` : '').filter(Boolean);
  const motion = { frame: { width: pw, height: ph }, duration: m.duration, loud: (m.loud ?? []).slice(0, 6000).map((v) => Math.round(Number(v) || 0)), shots: m.shots.map((x, i) => maps[i] ? { id: `cut-shot-${String(i + 1).padStart(2, '0')}`, start: x.start, end: x.end, background: maps[i]!.background, stills: maps[i]!.stills.map((s) => ({ ...s, px: [Math.round(s.box.x * pw), Math.round(s.box.y * ph), Math.round(s.box.w * pw), Math.round(s.box.h * ph)] })), tracks: maps[i]!.tracks.map((t) => ({ ...t, path: t.path.map((p) => ({ t: p.t, px: [Math.round(p.x * pw), Math.round(p.y * ph), Math.round(p.w * pw), Math.round(p.h * ph)] })) })) } : null) };
  const report = `# Reverse engineering report

**Measured from the reference.** ${m.width} × ${m.height}, ${m.duration.toFixed(2)} s, ${Math.round(m.fps)} fps, ${m.shots.length} shot${m.shots.length === 1 ? '' : 's'}, average ${(m.duration / m.shots.length).toFixed(2)} s${m.bpm ? `, about ${Math.round(m.bpm)} bpm` : ''}.

${topic ? `**Make it about:** ${topic.replace(/\n+/g, ' ')}\n\nKeep the reference's form (timing, framing, motion, hierarchy). Use the person's own words, footage and brand.` : '**Goal:** rebuild the reference closely so the person can study it and swap in their own material.'}

## Shots

The reference is a model to copy, never part of the video: the project is motion graphics built from layers (shapes, text, icons, animation), and the reference footage is not placed in it. Every shot starts with the analysis drawn as layers (blocks, text lines, moving shapes); refine them until they match. The last three columns are for whoever watches the frames.

${row(['#', 'Time', 'Length', 'Movement', 'Colours', 'Frames', 'Size and angle', 'Camera and cut', 'What happens'])}
${row(Array(9).fill('---'))}
${rows.join('\n')}

${measured.length ? `## Measured on screen\n\nFound by the analysis, in project pixels (${pw} x ${ph}). A **block** or **image** is already drawn in the shot as a layer named cut-shot-NN-<id>; move and restyle it. **Text** and **moves** are yours to build: text lines are where words sit, moves are paths to follow as keyframes (data-keys). Full data: production/motion.json.\n\n${measured.join('\n\n')}\n\n` : ''}## Formula

Hook, structure, rhythm, type, colour and signature move go here.
`;
  return { shots, report, motion };
}
