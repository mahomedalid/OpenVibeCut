import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hasId, hostSlot, readRoot } from './composition.ts';
import type { Graphic } from './direct.ts';

// Motion graphics as an ordinary composition: every piece is a clip with editable text on the timeline.
export const FILE = 'compositions/motion.html';
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export type Theme = 'receipts' | 'halo';
export function compose(list: Graphic[], size: { width: number; height: number; duration: number }, theme?: Theme) {
  const accent = theme ? '#ffffff' : '#c6f24e';
  const { width: w, height: h } = size, unit = Math.min(w, h) / 1080, px = (v: number) => Math.round(v * unit);
  // Halo keeps its words overhead, so its graphics sit below the face.
  const top = Math.round(h * (theme === 'halo' ? 0.64 : h > w ? 0.12 : 0.08));
  const clips = list.map((g, i) => {
    const id = `mg-${i + 1}`, tone = g.mood === 'down' && !theme ? '#ff5a4f' : accent;
    const el = (part: string, anim: string, delay: number, style: string, text: string, dur = 0.45) => `          <div id="${id}-${part}" data-added="" data-anim="${anim}" data-delay="${delay}" data-dur="${dur}" style="${style}">${escape(text)}</div>\n`;
    const full = (y: number, extra: string) => `left:${px(60)}px;top:${y}px;width:${w - px(120)}px;text-align:center;${extra}`;
    const shadow = theme === 'halo' ? `text-shadow:0 0 ${px(30)}px rgba(255,255,255,.4), 0 ${px(4)}px ${px(24)}px rgba(0,0,0,.45)` : `text-shadow:0 ${px(8)}px ${px(36)}px rgba(0,0,0,.55)`;
    const plate = theme === 'halo' ? 'background:transparent' : theme === 'receipts' ? `background:#000000;border-radius:${px(14)}px` : `background:rgba(12,13,16,.82);border-radius:${px(28)}px;box-shadow:0 ${px(18)}px ${px(60)}px rgba(0,0,0,.35)`;
    let body: string;
    if (g.kind === 'stat') {
      body = el('figure', 'slam', 0.05, full(top, `font-size:${px(g.text.length > 6 ? 150 : 230)}px;line-height:1;font-weight:900;letter-spacing:-.04em;color:${tone};${shadow}`), g.text)
        + el('rule', 'grow', 0.25, `left:${Math.round(w / 2 - px(110))}px;top:${top + px(252)}px;width:${px(220)}px;height:${px(10)}px;background:${tone};border-radius:${px(5)}px`, '', 0.5)
        + (g.sub ? el('label', 'rise', 0.3, full(top + px(284), `font-size:${px(54)}px;font-weight:700;color:#ffffff;${shadow}`), g.sub) : '');
    } else if (g.kind === 'heading') {
      body = el('plate', 'pop', 0, `left:${px(90)}px;top:${top}px;width:${w - px(180)}px;height:${px(300)}px;${plate}`, '')
        + el('figure', 'slam', 0.1, full(top + px(20), `font-size:${px(160)}px;line-height:1;font-weight:900;color:${tone}`), g.text)
        + el('label', 'words', 0.25, full(top + px(190), `font-size:${px(70)}px;font-weight:800;text-transform:uppercase;letter-spacing:-.01em;color:#ffffff`), g.sub);
    } else if (g.kind === 'point') {
      body = el('plate', 'left', 0, `left:${px(60)}px;top:${top}px;width:${w - px(120)}px;height:${px(170)}px;${plate}`, '')
        + el('figure', 'pop', 0.2, `left:${px(88)}px;top:${top + px(28)}px;width:${px(114)}px;height:${px(114)}px;border-radius:50%;background:${tone};color:#0c0d10;font-size:${px(66)}px;font-weight:900;line-height:${px(114)}px;text-align:center`, g.text)
        + el('label', 'words', 0.28, `left:${px(232)}px;top:${top + px(52)}px;width:${w - px(310)}px;font-size:${px(50)}px;line-height:1.25;font-weight:800;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis`, g.sub);
    } else {
      body = el('plate', 'spring', 0, `left:${Math.round(w / 2 - px(260))}px;top:${top}px;width:${px(520)}px;height:${px(130)}px;background:${tone};border-radius:${px(65)}px`, '')
        + el('label', 'spring', 0.04, `left:${Math.round(w / 2 - px(260))}px;top:${top}px;width:${px(520)}px;font-size:${px(54)}px;line-height:${px(130)}px;font-weight:900;color:#0c0d10;text-align:center`, g.text);
    }
    // Halo sets its type light, not heavy.
    if (theme === 'halo') body = body.replace(/font-weight:(900|800)/g, 'font-weight:500').replace(/font-weight:700/g, 'font-weight:300');
    return `      <div id="${id}" class="clip" data-added="" data-scene="" data-start="${g.at}" data-duration="${g.length}" data-track-index="1">\n        <div class="stage">\n${body}        </div>\n      </div>\n`;
  }).join('');
  return `<template>
  <style>
    #motion-q { position:absolute; left:0; top:0; width:${w}px; height:${h}px; overflow:hidden; pointer-events:none; font-family:'Inter',sans-serif; -webkit-font-smoothing:antialiased; }
    #motion-q .clip, #motion-q .stage { position:absolute; left:0; top:0; width:${w}px; height:${h}px; }
    #motion-q .stage > div { position:absolute; box-sizing:border-box; }
    #motion-q i { font-style:normal; }
  </style>
  <div id="root" data-composition-id="motion" data-width="${w}" data-height="${h}" style="position:absolute;inset:0">
    <div id="motion-q">
${clips}    </div>
  </div>
  <script>window.FX.motion('motion', ${size.duration});</script>
</template>
`;
}

export async function addMotion(root: string, list: Graphic[], theme?: Theme) {
  if (!list.length) return 0;
  const index = await readFile(join(root, 'index.html'), 'utf8');
  const size = readRoot(index);
  await mkdir(join(root, 'compositions'), { recursive: true });
  await writeFile(join(root, FILE), compose(list, size, theme));
  if (!hasId(index, 'motion')) {
    const { at, indent } = hostSlot(index);
    const host = `${indent}<div id="motion" data-composition-id="motion" data-composition-src="${FILE}" data-start="0" data-duration="${size.duration}" data-track-index="4" data-track-kind="graphics" data-width="${size.width}" data-height="${size.height}"></div>\n`;
    await writeFile(join(root, 'index.html'), index.slice(0, at) + host + index.slice(at));
  }
  return list.length;
}
