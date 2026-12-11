import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hasId, hostSlot, readRoot } from './composition.ts';
import { svg } from './socialIcons.ts';
import type { Context } from './context.ts';
import { PLATFORMS, show, type Platform, type Social } from './platforms.ts';

// The closing card: ask for the follow or subscribe, then the like and share. Ordinary clips and text elements, so the timeline, the inspector and the agent edit it like anything else.

export const FILE = 'compositions/endcard.html';
const LENGTH = 3.5;
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export interface Line { place: string; action: string; handle: string; colour: string; icon: string }

/** One line per place the video is going: what to ask there, and the handle to ask for it with. */
export function lines(platforms: Platform[], context: Pick<Context, 'socials' | 'creator' | 'brand' | 'mode'>): Line[] {
  const out: Line[] = [];
  for (const p of platforms) {
    const info = PLATFORMS[p];
    const own = p === 'other' ? '' : show(p as Social, context.socials[p as Social] ?? '') || (context.creator.handle ? show('instagram', context.creator.handle) : '');
    const web = p === 'other' ? show('website', context.socials.website ?? '') : '';
    const name = context.mode === 'brand' ? context.brand.name : context.creator.name;
    out.push({ place: info.name, action: info.action, handle: own || web || (p === 'other' ? '' : name), colour: info.colour, icon: p });
  }
  return out;
}

export function compose(platforms: Platform[], context: Context, size: { width: number; height: number; duration?: number }, at: number, length = LENGTH) {
  const { width: w, height: h } = size, unit = Math.min(w, h) / 1080, px = (v: number) => Math.round(v * unit), tall = h > w;
  const rows = lines(platforms, context).slice(0, 3);
  const extras = [...new Set(platforms.flatMap((p) => PLATFORMS[p].extras))].slice(0, 4);
  const accent = context.brand.colors[0] ?? '#c6f04a';
  const who = (context.mode === 'brand' ? context.brand.name : context.creator.name).trim();
  const pad = px(80), inner = w - pad * 2, titleH = px(250), rowH = px(tall ? 190 : 150), gap = px(26), extraH = extras.length ? px(150) : 0;
  const block = titleH + rows.length * (rowH + gap) + extraH, top = Math.max(px(60), Math.round((h - block) / 2));
  const text = (id: string, css: string, body: string) => `        <div id="${id}" data-added="" style="${css}">${escape(body)}</div>\n`;
  let body = text('end-title', `left:${pad}px;top:${top}px;width:${inner}px;height:${titleH}px;font-size:${px(76)}px;font-weight:900;text-align:center;color:#ffffff;line-height:1.1;display:flex;align-items:center;justify-content:center`, who ? `Enjoyed this? Join ${who}` : 'Enjoyed this?');
  rows.forEach((r, i) => {
    const y = top + titleH + i * (rowH + gap), id = `end-${i + 1}`, ink = '#ffffff';
    const label = r.place === 'Somewhere else' ? r.action : `${r.action} on ${r.place}`;
    const icon = px(72), room = icon + px(48);
    body += `        <div id="${id}-pill" data-added="" style="left:${pad}px;top:${y}px;width:${inner}px;height:${rowH}px;border-radius:${px(36)}px;background:rgba(255,255,255,.12);box-shadow:inset 0 0 0 ${i === 0 ? px(6) : 0}px ${accent}"></div>\n`;
    body += `        ${svg(r.icon, ink, `id="${id}-i" data-added="" style="position:absolute;left:${pad + px(44)}px;top:${y + Math.round((rowH - icon) / 2)}px;width:${icon}px;height:${icon}px"`)}\n`;
    body += text(`${id}-t`, `left:${pad + room}px;top:${y + px(r.handle ? 32 : 60)}px;width:${inner - room * 2}px;font-size:${px(54)}px;font-weight:800;text-align:center;color:${ink};line-height:1.15`, label);
    if (r.handle) body += text(`${id}-h`, `left:${pad + room}px;top:${y + px(104)}px;width:${inner - room * 2}px;font-size:${px(42)}px;font-weight:600;text-align:center;color:${ink};opacity:.78;line-height:1.15`, r.handle);
  });
  // What viewers are asked to do besides following: a glyph over each word, evenly across the width.
  const ey = top + titleH + rows.length * (rowH + gap) + px(10), column = inner / Math.max(1, extras.length), eg = px(64);
  extras.forEach((x, i) => {
    const left = Math.round(pad + i * column);
    body += `        ${svg(x.toLowerCase(), '#ffffff', `id="end-x${i + 1}-i" data-added="" style="position:absolute;left:${Math.round(left + column / 2 - eg / 2)}px;top:${ey}px;width:${eg}px;height:${eg}px"`)}\n`;
    body += text(`end-x${i + 1}`, `left:${left}px;top:${ey + eg + px(8)}px;width:${Math.round(column)}px;font-size:${px(38)}px;font-weight:700;text-align:center;color:#ffffff;opacity:.9;line-height:1.2`, x);
  });
  return `<template>
  <style>
    #end { position:absolute; left:0; top:0; width:${w}px; height:${h}px; overflow:hidden; pointer-events:none; font-family:'Inter',sans-serif; -webkit-font-smoothing:antialiased; }
    #end .clip { left:0; top:0; width:${w}px; height:${h}px; background:rgba(8,9,11,.94); }
    #end .clip div { position:absolute; box-sizing:border-box; }
  </style>
  <div id="root" data-composition-id="endcard" data-width="${w}" data-height="${h}" style="position:absolute;inset:0">
    <div id="end">
      <div id="end-1c" class="clip" data-added="" data-start="${at}" data-duration="${length}" data-track-index="1">
${body}      </div>
    </div>
  </div>
  <script>
    (function () {
      var clip = document.getElementById('end-1c');
      var tl = gsap.timeline({ paused: true });
      tl.fromTo(clip.children, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.08, ease: 'power3.out' }, Number(clip.dataset.start));
      window.__timelines = window.__timelines || {};
      window.__timelines['endcard'] = tl;
    })();
  </script>
</template>
`;
}

/** Adds the closing card after the last scene, making the video that much longer. Refuses when one is already there. */
export async function add(root: string, platforms: Platform[], context: Context, opts: { replace?: boolean } = {}) {
  if (!platforms.length) throw new Error('choose where the video will be posted');
  let index = await readFile(join(root, 'index.html'), 'utf8');
  const had = hasId(index, 'endcard');
  if (had && !opts.replace) throw new Error('this video already has an end card');
  const size = readRoot(index);
  // An end card already there keeps its place; the video is only made longer the first time.
  const old = had ? await readFile(join(root, FILE), 'utf8').catch(() => '') : '';
  const start = had ? Number(/id="end-1c"[^>]*data-start="([\d.]+)"/.exec(old)?.[1] ?? size.duration - LENGTH) : size.duration;
  await mkdir(join(root, 'compositions'), { recursive: true });
  await writeFile(join(root, FILE), compose(platforms, context, size, start));
  if (!had) {
    const { at, indent } = hostSlot(index);
    const host = `${indent}<div id="endcard" data-composition-id="endcard" data-composition-src="${FILE}" data-start="0" data-duration="${(start + LENGTH).toFixed(2)}" data-track-index="4" data-track-kind="graphics" data-width="${size.width}" data-height="${size.height}"></div>\n`;
    index = index.slice(0, at) + host + index.slice(at);
    index = index.replace(/(<div id="main"[^>]*data-duration=")[\d.]+(")/, `$1${(start + LENGTH).toFixed(2)}$2`);
    await writeFile(join(root, 'index.html'), index);
  }
  return { at: start, length: LENGTH, lines: lines(platforms, context).map((l) => `${l.action} on ${l.place}${l.handle ? ` ${l.handle}` : ''}`) };
}

export { missing } from './platforms.ts';
