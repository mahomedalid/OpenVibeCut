// The camera over the whole cut: the agent writes where to look ("time zoom x y; ..."), this puts it on #cut-q so cuts
// never interrupt a move. The agent decides every move from what is said and seen (brain . at T); nothing here moves on its own.
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export interface Key { t: number; zoom: number; x: number; y: number }
/** "12.5 1.5 0.3 0.7; 15 1 0.5 0.5" in time order, zoom 1 to 4, x and y 0 to 1 across the picture. */
export function readKeys(text: string): Key[] {
  const keys = text.split(/[;\n]/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const n = p.split(/\s+/).map(Number);
    if (n.length !== 4 || n.some((v) => !Number.isFinite(v)) || n[1] < 1 || n[1] > 4 || n[2] < 0 || n[2] > 1 || n[3] < 0 || n[3] > 1) throw new Error(`cannot read "${p}": write time zoom x y, like 12.5 1.5 0.3 0.7 (zoom 1 to 4, x and y 0 to 1)`);
    return { t: n[0], zoom: n[1], x: n[2], y: n[3] };
  });
  return keys.sort((a, b) => a.t - b.t);
}

const SCRIPT = `
  <script>
    // The camera: focus keyframes on #cut-q ("time zoom x y; ..."), eased between, over every clip at once so cuts do not interrupt it.
    (() => {
      const q = document.getElementById('cut-q'), W = __W__, H = __H__;
      const keys = (q.dataset.focus || '').split(';').map((f) => f.trim()).filter(Boolean).map((f) => f.split(/\\s+/).map(Number));
      if (!keys.length || !window.__timelines || !window.__timelines.cut) return;
      const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
      const at = (t) => {
        let i = 0; while (i < keys.length && keys[i][0] < t) i++;
        if (i === 0) return keys[0]; if (i === keys.length) return keys[keys.length - 1];
        const a = keys[i - 1], b = keys[i], p = ease((t - a[0]) / (b[0] - a[0] || 1));
        return a.map((v, j) => v + (b[j] - v) * p);
      };
      const draw = (t) => {
        const [, z, x, y] = at(t);
        const tx = Math.min(0, Math.max(W - W * z, W / 2 - x * W * z)), ty = Math.min(0, Math.max(H - H * z, H / 2 - y * H * z));
        const move = z > 1.001 ? 'translate(' + tx + 'px, ' + ty + 'px) scale(' + z + ')' : 'none';
        q.style.transformOrigin = '0 0'; q.style.transform = move;
      };
      Object.assign(q.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' });
      const root = q.parentElement; if (root) root.style.overflow = 'hidden';
      const tl = window.__timelines.cut;
      tl.to({}, { duration: tl.duration(), ease: 'none', onUpdate: () => draw(tl.time()) }, 0);
      draw(0);
    })();
  </script>`;
const OLD = /\n  <script>\n    \/\/ The camera:[\s\S]*?<\/script>/;

/** Puts the moves on the cut, or takes them off when there are none. */
export async function camera(directory: string, text: string) {
  const root = resolve(directory), file = join(root, 'compositions/cut.html');
  let html = await readFile(file, 'utf8');
  if (!html.includes('<div id="cut-q"')) throw new Error('this project has no cut (compositions/cut.html with #cut-q)');
  const keys = readKeys(text), index = await readFile(join(root, 'index.html'), 'utf8').catch(() => '');
  const size = /data-width="(\d+)" data-height="(\d+)"/.exec(index), w = size?.[1] ?? '1920', h = size?.[2] ?? '1080';
  html = html.replace(OLD, '').replace(/<div id="cut-q"( data-focus="[^"]*")?/, keys.length ? `<div id="cut-q" data-focus="${keys.map((k) => `${k.t} ${k.zoom} ${k.x} ${k.y}`).join('; ')}"` : '<div id="cut-q"');
  if (keys.length) {
    const at = html.lastIndexOf('</template>') >= 0 ? html.lastIndexOf('</template>') : html.lastIndexOf('</body>');
    const script = SCRIPT.replace('__W__', w).replace('__H__', h);
    html = at >= 0 ? html.slice(0, at) + script.slice(1) + '\n' + html.slice(at) : html + script;
  }
  await writeFile(file, html);
  return keys.length;
}
