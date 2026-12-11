// Turns raw frame measurements into what a rebuilder needs: what is on screen and where (boxes, colours),
// and what moves and when (paths a keyframe can follow). Pure functions, no browser or Node APIs, so the analyzer
// in the browser and the tests run the same code. All boxes are fractions of the frame (0..1).

export interface Box { x: number; y: number; w: number; h: number }
export interface Still { id: string; box: Box; colour: string; kind: 'text' | 'block' | 'image'; ink?: string }
export interface Point extends Box { t: number }
export interface Track { colour?: string; id: string; start: number; end: number; kind: 'moves' | 'scales' | 'changes'; energy: number; path: Point[] }
export interface ShotMap { background: string; stills: Still[]; tracks: Track[] }

type Cell = { c0: number; c1: number; r0: number; r1: number; cells: number; list: number[] };

const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const dist = (a: number[], b: number[]) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

/** Joined groups of set cells. `reach` 1 also joins cells one apart, so the letters of a line become one thing. */
export function groups(mask: Uint8Array, gw: number, gh: number, reach = 1, minCells = 2): Cell[] {
  const seen = new Uint8Array(mask.length), out: Cell[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const stack = [start], g: Cell = { c0: gw, c1: 0, r0: gh, r1: 0, cells: 0, list: [] };
    seen[start] = 1;
    while (stack.length) {
      const k = stack.pop()!, c = k % gw, r = (k / gw) | 0;
      g.c0 = Math.min(g.c0, c); g.c1 = Math.max(g.c1, c); g.r0 = Math.min(g.r0, r); g.r1 = Math.max(g.r1, r); g.cells++; g.list.push(k);
      for (let dr = -reach; dr <= reach; dr++) for (let dc = -reach; dc <= reach; dc++) {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || cc >= gw || rr < 0 || rr >= gh) continue;
        const kk = rr * gw + cc;
        if (mask[kk] && !seen[kk]) { seen[kk] = 1; stack.push(kk); }
      }
    }
    if (g.cells >= minCells) out.push(g);
  }
  return out;
}

const boxOf = (g: Cell, gw: number, gh: number): Box => ({ x: g.c0 / gw, y: g.r0 / gh, w: (g.c1 - g.c0 + 1) / gw, h: (g.r1 - g.r0 + 1) / gh });
const round = (n: number) => Math.round(n * 1000) / 1000;
const rounded = (b: Box): Box => ({ x: round(b.x), y: round(b.y), w: round(b.w), h: round(b.h) });

/** What stays put in a shot. `frames` are RGBA images of the same shot at different moments, `gw` x `gh` cells are measured on each. */
export function stills(frames: { data: ArrayLike<number>; width: number; height: number }[], gw: number, gh: number): { background: string; stills: Still[] } {
  const n = gw * gh, count = frames.length;
  // Mean colour of every cell, in every frame.
  const colours = frames.map((f) => {
    const out = new Float32Array(n * 3), seen = new Float32Array(n);
    const sx = Math.max(1, Math.floor(f.width / gw / 3)), sy = Math.max(1, Math.floor(f.height / gh / 3));
    for (let y = 0; y < f.height; y += sy) for (let x = 0; x < f.width; x += sx) {
      const cell = Math.min(gh - 1, ((y * gh) / f.height) | 0) * gw + Math.min(gw - 1, ((x * gw) / f.width) | 0), i = (y * f.width + x) * 4;
      out[cell * 3] += f.data[i]; out[cell * 3 + 1] += f.data[i + 1]; out[cell * 3 + 2] += f.data[i + 2]; seen[cell]++;
    }
    for (let c = 0; c < n; c++) if (seen[c]) { out[c * 3] /= seen[c]; out[c * 3 + 1] /= seen[c]; out[c * 3 + 2] /= seen[c]; }
    return out;
  });
  const median = (c: number, ch: number) => { const v = colours.map((f) => f[c * 3 + ch]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const mid = new Float32Array(n * 3), stable = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    for (let ch = 0; ch < 3; ch++) mid[c * 3 + ch] = median(c, ch);
    let spread = 0;
    for (const f of colours) spread = Math.max(spread, dist([f[c * 3], f[c * 3 + 1], f[c * 3 + 2]], [mid[c * 3], mid[c * 3 + 1], mid[c * 3 + 2]]));
    stable[c] = count < 2 || spread < 26 ? 1 : 0;
  }
  // The background is the commonest colour among the cells that do not change.
  const votes = new Map<number, { n: number; sum: number[] }>();
  for (let c = 0; c < n; c++) {
    if (!stable[c]) continue;
    const key = ((mid[c * 3] >> 4) << 8) | ((mid[c * 3 + 1] >> 4) << 4) | (mid[c * 3 + 2] >> 4);
    const v = votes.get(key) ?? { n: 0, sum: [0, 0, 0] };
    v.n++; v.sum[0] += mid[c * 3]; v.sum[1] += mid[c * 3 + 1]; v.sum[2] += mid[c * 3 + 2];
    votes.set(key, v);
  }
  const top = [...votes.values()].sort((a, b) => b.n - a.n)[0];
  const bg = top ? [top.sum[0] / top.n, top.sum[1] / top.n, top.sum[2] / top.n] : [0, 0, 0];
  const front = new Uint8Array(n);
  for (let c = 0; c < n; c++) front[c] = stable[c] && dist([mid[c * 3], mid[c * 3 + 1], mid[c * 3 + 2]], bg) > 38 ? 1 : 0;
  const found: Still[] = [];
  for (const g of groups(front, gw, gh, 2, 2)) {
    const box = boxOf(g, gw, gh), area = (g.c1 - g.c0 + 1) * (g.r1 - g.r0 + 1), fill = g.list.length / area;
    const quant = new Set<number>();
    let r = 0, gr = 0, b = 0;
    for (const k of g.list) quant.add(((mid[k * 3] >> 5) << 6) | ((mid[k * 3 + 1] >> 5) << 3) | (mid[k * 3 + 2] >> 5));
    // Edge cells blend with the background, so the colour is taken from the cells furthest from it.
    const core = [...g.list].sort((p, q) => dist([mid[q * 3], mid[q * 3 + 1], mid[q * 3 + 2]], bg) - dist([mid[p * 3], mid[p * 3 + 1], mid[p * 3 + 2]], bg)).slice(0, Math.max(1, Math.ceil(g.list.length / 2)));
    for (const k of core) { r += mid[k * 3]; gr += mid[k * 3 + 1]; b += mid[k * 3 + 2]; }
    const colour = hex(r / core.length, gr / core.length, b / core.length);
    const wide = box.w / Math.max(0.001, box.h) * (gw / gh);
    // How much of it is one flat colour: a button or panel is, strokes of text and photographs are not.
    const mainColour = [core.reduce((t, k) => t + mid[k * 3], 0) / core.length, core.reduce((t, k) => t + mid[k * 3 + 1], 0) / core.length, core.reduce((t, k) => t + mid[k * 3 + 2], 0) / core.length];
    const solid = g.list.filter((k) => dist([mid[k * 3], mid[k * 3 + 1], mid[k * 3 + 2]], mainColour) < 40).length / g.list.length;
    // A solid area is a block, thin and wide is a line of text, many colours is a picture.
    const rows = g.r1 - g.r0 + 1;
    // Lines of text are thin and wide, however many shades anti-aliasing adds; pictures are big and varied.
    const thin = box.h < 0.09 && wide > 2.2;
    // Solid and filled to the edge is a block, even when thin (a button); gaps between strokes make it text.
    const kind: Still['kind'] = !thin && quant.size > 6 && area > 0.04 * gw * gh && fill < 0.97 ? 'image' : fill >= 0.9 && area >= 4 && solid >= 0.7 ? 'block' : thin || (rows <= 4 && wide > 3) ? 'text' : fill > 0.78 && area > 3 ? 'block' : wide > 2.2 ? 'text' : 'block';
    found.push({ id: '', box: rounded(box), colour, kind, ...(kind === 'text' ? { ink: colour } : {}) });
  }
  // Cells are coarse. Look at the pixels of a middle frame to find the true edges, and split text blocks into their lines.
  const sharp = frames.length ? refine(found, frames[frames.length >> 1], bg) : found;
  sharp.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x).forEach((s, i) => { s.id = `s${i + 1}`; });
  return { background: hex(bg[0], bg[1], bg[2]), stills: sharp.slice(0, 40) };
}

/** Moving things: per time slice the cells that changed, joined into shapes and followed from slice to slice. */
export function tracks(slices: { t: number; energy: Uint8Array }[], gw: number, gh: number, threshold = 22): Track[] {
  type Live = { id: number; points: Point[]; energy: number; last: number };
  const live: Live[] = [], done: Live[] = [];
  let next = 1;
  for (const slice of slices) {
    const mask = new Uint8Array(slice.energy.length);
    for (let i = 0; i < mask.length; i++) mask[i] = slice.energy[i] > threshold ? 1 : 0;
    const now = groups(mask, gw, gh, 1, 3).map((g) => ({ box: boxOf(g, gw, gh), energy: g.list.reduce((a, k) => a + slice.energy[k], 0) / 255 }));
    const taken = new Set<Live>();
    for (const item of now) {
      const cx = item.box.x + item.box.w / 2, cy = item.box.y + item.box.h / 2;
      let best: Live | null = null, gap = 0.22;
      for (const t of live) {
        if (taken.has(t) || slice.t - t.last > 0.35) continue;
        const p = t.points.at(-1)!, d = Math.hypot(p.x + p.w / 2 - cx, p.y + p.h / 2 - cy);
        if (d < gap) { gap = d; best = t; }
      }
      if (best) { best.points.push({ t: slice.t, ...item.box }); best.energy += item.energy; best.last = slice.t; taken.add(best); }
      else { const t: Live = { id: next++, points: [{ t: slice.t, ...item.box }], energy: item.energy, last: slice.t }; live.push(t); taken.add(t); }
    }
    for (let i = live.length - 1; i >= 0; i--) if (slice.t - live[i].last > 0.35) done.push(...live.splice(i, 1));
  }
  done.push(...live);
  return merge(done.filter((t) => t.points.length >= 2 && t.energy > 1.2)).map((t) => {
    const path = simplify(shrink(t.points), 0.012);
    const a = path[0];
    // The furthest the middle travels and the most the size changes, wherever along the path that happens.
    const moved = Math.max(...path.map((p) => Math.hypot(p.x + p.w / 2 - (a.x + a.w / 2), p.y + p.h / 2 - (a.y + a.h / 2)))), grew = Math.max(...path.map((p) => Math.abs(p.w * p.h - a.w * a.h)));
    const kind: Track['kind'] = moved > 0.04 ? 'moves' : grew > 0.01 ? 'scales' : 'changes';
    return { id: '', start: round(t.points[0].t), end: round(t.points.at(-1)!.t), kind, energy: round(t.energy), path: path.map((p) => ({ t: round(p.t), ...rounded(p) })) };
  }).sort((p, q) => p.start - q.start).slice(0, 30).map((t, i) => ({ ...t, id: `m${i + 1}` }));
}

/** Keeps the points a straight line between neighbours would not explain (Douglas-Peucker over time and box). */
export function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;
  const a = points[0], b = points.at(-1)!;
  let worst = 0, at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i], f = (p.t - a.t) / (b.t - a.t || 1);
    const e = Math.max(Math.abs(p.x - (a.x + (b.x - a.x) * f)), Math.abs(p.y - (a.y + (b.y - a.y) * f)), Math.abs(p.w - (a.w + (b.w - a.w) * f)), Math.abs(p.h - (a.h + (b.h - a.h) * f)));
    if (e > worst) { worst = e; at = i; }
  }
  if (worst <= tolerance) return [a, b];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}

/** One shot's map. */
export const mapOf = (framesOfShot: Parameters<typeof stills>[0], slices: Parameters<typeof tracks>[0], gw: number, gh: number): ShotMap => ({ ...stills(framesOfShot, gw, gh), tracks: tracks(slices, gw, gh) });

/** The same, as words an agent can act on, in the project's own pixels. */
export function words(m: ShotMap, width: number, height: number) {
  const px = (b: Box) => `x ${Math.round(b.x * width)}-${Math.round((b.x + b.w) * width)}, y ${Math.round(b.y * height)}-${Math.round((b.y + b.h) * height)}`;
  const lines = [`background ${m.background}`];
  for (const s of m.stills) lines.push(`${s.id} ${s.kind}${s.kind === 'text' ? ` (ink ${s.ink})` : ` ${s.colour}`}: ${px(s.box)}`);
  for (const t of m.tracks) lines.push(`${t.id} ${t.kind} ${t.start.toFixed(2)}-${t.end.toFixed(2)}s: ${t.path.map((p) => `${p.t.toFixed(2)}s ${px(p)}`).join(' > ')}`);
  return lines;
}

const unit = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
const box = (b: any): Box => ({ x: unit(b?.x), y: unit(b?.y), w: unit(b?.w), h: unit(b?.h) });
const colour = (c: unknown) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : '#000000');

/** A map from the browser, brought into range. Anything that is not a map is nothing. */
export function clean(value: unknown): ShotMap | undefined {
  const v = value as ShotMap | undefined;
  if (!v || typeof v !== 'object' || !Array.isArray(v.stills) || !Array.isArray(v.tracks)) return undefined;
  return {
    background: colour(v.background),
    stills: v.stills.slice(0, 40).map((s, i) => ({ id: `s${i + 1}`, box: box(s.box), colour: colour(s.colour), kind: (['text', 'block', 'image'] as const).includes(s.kind) ? s.kind : 'block', ...(s.ink ? { ink: colour(s.ink) } : {}) })),
    tracks: v.tracks.slice(0, 30).map((t, i) => ({ ...(t.colour ? { colour: colour(t.colour) } : {}), id: `m${i + 1}`, start: Math.max(0, Number(t.start) || 0), end: Math.max(0, Number(t.end) || 0), kind: (['moves', 'scales', 'changes'] as const).includes(t.kind) ? t.kind : 'changes', energy: Number(t.energy) || 0, path: (Array.isArray(t.path) ? t.path : []).slice(0, 60).map((p) => ({ t: Math.max(0, Number(p.t) || 0), ...box(p) })) })),
  };
}

const lerp = (path: Point[], t: number): Box => {
  if (t <= path[0].t) return path[0];
  for (let i = 1; i < path.length; i++) if (t <= path[i].t) { const a = path[i - 1], b = path[i], f = (t - a.t) / (b.t - a.t || 1); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, w: a.w + (b.w - a.w) * f, h: a.h + (b.h - a.h) * f }; }
  return path.at(-1)!;
};

/** A flat shape that slides only changes at its edges, so its leading and trailing edge are two tracks. Edges that move together are one thing. */
function merge<T extends { points: Point[]; energy: number }>(list: T[]): T[] {
  const live = [...list];
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < live.length && !again; i++) for (let j = i + 1; j < live.length && !again; j++) {
      const a = live[i], b = live[j];
      const a0 = a.points[0].t, a1 = a.points.at(-1)!.t, b0 = b.points[0].t, b1 = b.points.at(-1)!.t;
      const overlap = Math.min(a1, b1) - Math.max(a0, b0);
      if (overlap < 0.6 * Math.min(a1 - a0, b1 - b0)) continue;
      const times = [...new Set([...a.points, ...b.points].map((p) => p.t))].sort((p, q) => p - q).filter((t) => t >= Math.max(a0, b0) - 1e-6 && t <= Math.min(a1, b1) + 1e-6);
      // Close together at every moment they share, in both directions.
      const near = times.every((t) => { const p = lerp(a.points, t), q = lerp(b.points, t); return p.x < q.x + q.w + 0.3 && q.x < p.x + p.w + 0.3 && p.y < q.y + q.h + 0.3 && q.y < p.y + p.h + 0.3; });
      if (!near) continue;
      // Edges of one shape travel the same way by the same amount; two different things rarely do.
      const t0 = times[0], t1 = times.at(-1)!, pa0 = lerp(a.points, t0), pa1 = lerp(a.points, t1), pb0 = lerp(b.points, t0), pb1 = lerp(b.points, t1);
      if (Math.abs(pa1.x - pa0.x - (pb1.x - pb0.x)) > 0.06 || Math.abs(pa1.y - pa0.y - (pb1.y - pb0.y)) > 0.06) continue;
      const all = [...new Set([...a.points, ...b.points].map((p) => p.t))].sort((p, q) => p - q);
      const points = all.map((t) => {
        const parts = [a, b].filter((s) => t >= s.points[0].t - 1e-6 && t <= s.points.at(-1)!.t + 1e-6).map((s) => lerp(s.points, t));
        const x0 = Math.min(...parts.map((p) => p.x)), y0 = Math.min(...parts.map((p) => p.y)), x1 = Math.max(...parts.map((p) => p.x + p.w)), y1 = Math.max(...parts.map((p) => p.y + p.h));
        return { t, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      });
      live.splice(j, 1);
      live[i] = { ...a, points, energy: a.energy + b.energy };
      again = true;
    }
  }
  return live;
}

const hexRgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** Tight boxes from the pixels: a block is where its colour is, a text block is cut into the lines of ink on the background. */
function refine(list: Still[], f: { data: ArrayLike<number>; width: number; height: number }, bg: number[]): Still[] {
  const out: Still[] = [];
  const at = (x: number, y: number) => { const i = (y * f.width + x) * 4; return [f.data[i], f.data[i + 1], f.data[i + 2]]; };
  for (const s of list) {
    const padX = Math.ceil(f.width / 72), padY = Math.ceil(f.height / 120);
    const x0 = Math.max(0, Math.floor(s.box.x * f.width) - padX), x1 = Math.min(f.width, Math.ceil((s.box.x + s.box.w) * f.width) + padX);
    const y0 = Math.max(0, Math.floor(s.box.y * f.height) - padY), y1 = Math.min(f.height, Math.ceil((s.box.y + s.box.h) * f.height) + padY);
    const target = hexRgb(s.colour);
    const hit = (x: number, y: number) => { const p = at(x, y); return s.kind === 'text' ? dist(p, bg) > 70 : dist(p, target) < 40; };
    const rows: { y: number; l: number; r: number }[] = [];
    for (let y = y0; y < y1; y++) {
      let l = -1, r = -1;
      for (let x = x0; x < x1; x++) if (hit(x, y)) { if (l < 0) l = x; r = x; }
      rows.push({ y, l, r });
    }
    // Runs of rows that hold ink, closed by one empty row: a text line, or the whole block.
    const runs: { y0: number; y1: number; l: number; r: number }[] = [];
    for (const row of rows) {
      if (row.l < 0) continue;
      const last = runs.at(-1);
      if (last && row.y - last.y1 <= (s.kind === 'text' ? 1 : 3)) { last.y1 = row.y; last.l = Math.min(last.l, row.l); last.r = Math.max(last.r, row.r); }
      else runs.push({ y0: row.y, y1: row.y, l: row.l, r: row.r });
    }
    const real = runs.filter((r) => r.y1 - r.y0 >= 1 && r.r - r.l >= 2);
    if (!real.length) { out.push(s); continue; }
    if (s.kind !== 'text') {
      const l = Math.min(...real.map((r) => r.l)), r = Math.max(...real.map((q) => q.r)), t = real[0].y0, b = real.at(-1)!.y1;
      out.push({ ...s, box: rounded({ x: l / f.width, y: t / f.height, w: (r - l + 1) / f.width, h: (b - t + 1) / f.height }) });
      continue;
    }
    for (const r of real) out.push({ ...s, box: rounded({ x: r.l / f.width, y: r.y0 / f.height, w: (r.r - r.l + 1) / f.width, h: (r.y1 - r.y0 + 1) / f.height }) });
  }
  return out;
}

/** Change between slices shows the strip a shape swept, which is the shape plus how far it travelled. Take the travel off, per axis, to get the shape. */
export function shrink(points: Point[], step = 0.1): Point[] {
  if (points.length < 2) return points;
  return points.map((p, i) => {
    const q = i > 0 && Math.abs(p.t - points[i - 1].t - step) < 1e-3 ? points[i - 1] : points[i + 1] && Math.abs(points[i + 1].t - p.t - step) < 1e-3 ? points[i + 1] : null;
    if (!q) return p;
    const out = { ...p };
    for (const [pos, size] of [['x', 'w'], ['y', 'h']] as const) {
      const travel = Math.abs(p[pos] + p[size] / 2 - (q[pos] + q[size] / 2));
      const real = p[size] - travel;
      if (real < p[size] * 0.3 || travel < 1e-6) continue;
      // The shape is at the far end of the strip, in the direction it is going.
      const forward = (q === points[i - 1] ? p[pos] + p[size] / 2 - (q[pos] + q[size] / 2) : q[pos] + q[size] / 2 - (p[pos] + p[size] / 2)) > 0;
      out[size] = real;
      out[pos] = forward ? p[pos] + p[size] - real : p[pos];
    }
    return out;
  });
}
