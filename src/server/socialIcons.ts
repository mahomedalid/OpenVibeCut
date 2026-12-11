// Small glyphs for the places people post to, and for what viewers are asked to do. Plain data on a 24 by 24 grid, so the
// browser draws them as components and the end card writes them into the video as inline SVG.

export interface Glyph { fill?: string[]; stroke?: string[] }

export const GLYPHS: Record<string, Glyph> = {
  instagram: { stroke: ['M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M17.5 6.5h.01'] },
  youtube: { fill: ['M22.5 7.2a2.8 2.8 0 0 0-2-2C18.8 4.7 12 4.7 12 4.7s-6.8 0-8.5.5a2.8 2.8 0 0 0-2 2C1 8.9 1 12 1 12s0 3.1.5 4.8a2.8 2.8 0 0 0 2 2c1.7.5 8.5.5 8.5.5s6.8 0 8.5-.5a2.8 2.8 0 0 0 2-2C23 15.1 23 12 23 12s0-3.1-.5-4.8zM9.8 15.2V8.8l5.6 3.2z'] },
  tiktok: { fill: ['M19.6 6.8a4.6 4.6 0 0 1-3.6-4.1V2h-3.3v13.1a2.7 2.7 0 1 1-2.7-2.7c.3 0 .5 0 .8.1V9.1a6 6 0 1 0 5.2 5.9V9a7.8 7.8 0 0 0 3.6 1V6.8z'] },
  x: { fill: ['M18.2 2.5h3.3l-7.2 8.2 8.5 11.3h-6.7l-5.2-6.8-6 6.8H1.6l7.7-8.8L1.2 2.5H8l4.7 6.2zm-1.2 17.6h1.8L7 4.4H5z'] },
  linkedin: { fill: ['M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3zM9.5 9.5h3.8v1.6c.6-1 1.9-1.9 3.8-1.9 4 0 4.9 2.6 4.9 6V21h-4v-5.2c0-1.3 0-2.9-1.8-2.9s-2 1.4-2 2.8V21h-4z'] },
  facebook: { fill: ['M14 8V6.2c0-.8.2-1.2 1.4-1.2H17V2h-2.5C11.4 2 10 3.6 10 6v2H7.5v3H10v11h4V11h2.7l.4-3z'] },
  website: { stroke: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18', 'M12 3c2.5 2.5 3.8 5.5 3.8 9S14.5 18.5 12 21c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z'] },
  other: { stroke: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18', 'M12 3c2.5 2.5 3.8 5.5 3.8 9S14.5 18.5 12 21c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z'] },
  like: { stroke: ['M12 20.5s-8-4.7-8-10.2A4.6 4.6 0 0 1 12 7.5a4.6 4.6 0 0 1 8 2.8c0 5.5-8 10.2-8 10.2z'] },
  share: { stroke: ['M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7', 'M12 15V3', 'M12 3 8 7', 'M12 3l4 4'] },
  save: { stroke: ['M6 3h12v18l-6-4.5L6 21z'] },
  comment: { stroke: ['M21 12a8 8 0 0 1-11.8 7L3 21l2-5.5A8 8 0 1 1 21 12z'] },
};

const TILE = 'M6 1h12a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5H6a5 5 0 0 1-5-5V6a5 5 0 0 1 5-5z';
const DISC = 'M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22z';
const mono = (colour: string, g: Glyph, transform = '') => {
  const paths = [...(g.fill ?? []).map((d) => `<path d="${d}" fill="${colour}"/>`), ...(g.stroke ?? []).map((d) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`)].join('');
  return transform ? `<g transform="${transform}">${paths}</g>` : paths;
};

/** The marks as the platforms draw them: their own colours, with a light or dark variant where the mark itself is black or white. */
const BRANDS: Record<string, (on: 'dark' | 'light', uid: string) => string> = {
  instagram: (_on, uid) => `<defs><radialGradient id="ig-${uid}" cx="0.3" cy="1.05" r="1.25"><stop offset="0" stop-color="#FED576"/><stop offset="0.26" stop-color="#F47133"/><stop offset="0.61" stop-color="#BC3081"/><stop offset="1" stop-color="#4C63D2"/></radialGradient></defs><path d="${TILE}" fill="url(#ig-${uid})"/>${mono('#ffffff', { stroke: GLYPHS.instagram.stroke }, 'translate(4.2 4.2) scale(.65)')}`,
  youtube: () => `<path d="${GLYPHS.youtube.fill![0]}" fill="#FF0000"/><path d="M9.8 8.8v6.4l5.6-3.2z" fill="#ffffff"/>`,
  tiktok: (on) => `<g transform="translate(-.7 -.6)"><path d="${GLYPHS.tiktok.fill![0]}" fill="#25F4EE"/></g><g transform="translate(.7 .6)"><path d="${GLYPHS.tiktok.fill![0]}" fill="#FE2C55"/></g><path d="${GLYPHS.tiktok.fill![0]}" fill="${on === 'dark' ? '#ffffff' : '#000000'}"/>`,
  x: (on) => `<path d="${TILE}" fill="${on === 'dark' ? '#ffffff' : '#000000'}"/>${mono(on === 'dark' ? '#000000' : '#ffffff', { fill: GLYPHS.x.fill }, 'translate(4.9 4.7) scale(.6)')}`,
  linkedin: () => `<path d="${TILE}" fill="#0A66C2"/>${mono('#ffffff', { fill: GLYPHS.linkedin.fill }, 'translate(4.5 4.5) scale(.62)')}`,
  facebook: () => `<path d="${DISC}" fill="#1877F2"/>${mono('#ffffff', { fill: GLYPHS.facebook.fill }, 'translate(3.5 3.6) scale(.7)')}`,
};

/** The glyph's inner SVG markup. Platform marks keep their own colours; everything else is drawn in `colour`. `uid` keeps gradient ids apart when several are on one page. */
export function inner(name: string, colour: string, on: 'dark' | 'light' = 'dark', uid = '0'): string {
  return BRANDS[name]?.(on, uid) ?? mono(colour, GLYPHS[name] ?? GLYPHS.other);
}

/** The glyph as inline SVG markup. */
export function svg(name: string, colour: string, attributes = '', on: 'dark' | 'light' = 'dark', uid = Math.random().toString(36).slice(2, 8)): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" ${attributes}>${inner(name, colour, on, uid)}</svg>`;
}
