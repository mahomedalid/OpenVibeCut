import { RATIOS } from '../server/templates.ts';

export const ratioOf = (w: number, h: number) => (Object.entries(RATIOS).find(([, [a, b]]) => a * h === b * w)?.[0]) ?? `${w}×${h}`;
export const seconds = (t: number) => `${+t.toFixed(1)}s`;
export function ago(time: number) {
  const s = Math.max(0, (Date.now() - time) / 1000);
  return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(time).toLocaleDateString([], { day: 'numeric', month: 'short' });
}
export const bytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

/** A folder-safe project name from whatever was typed. */
export const slugOf = (s: string) => s.replace(/\s+/g, '-').replace(/[^\w-]/g, '').replace(/^[-_]+/, '').slice(0, 40);
