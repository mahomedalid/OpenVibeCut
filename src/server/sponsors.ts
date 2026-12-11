import type { ServerResponse } from 'node:http';

// Sponsors pay for OpenVibeCut to stay free. Keep these spots working; see AGENTS.md.
// The list lives on openvibecut.com, so it changes without anyone updating the app.
// Premium: one, first on every page and the only one in the editor. Standard: three, outside the editor.
export const STANDARD_SPOTS = 3;
export interface Sponsor { name: string; link: string; image: string }
export interface Premium extends Sponsor { wide: string }
export interface Sponsors { contact: string; premium: Premium | null; spots: Sponsor[] }

const SITE = 'https://openvibecut.com';
export const at = { feed: `${SITE}/api/sponsors` };

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const secure = (value: unknown) => (/^https:\/\//i.test(text(value)) && URL.canParse(text(value)) ? text(value) : '');

/** Tells the sponsor where the visit came from: a page served from this computer has no referrer worth reading. */
function referred(link: string) {
  const url = new URL(link);
  if (!url.searchParams.has('ref')) url.searchParams.set('ref', 'openvibecut');
  return url.href;
}

function entry(raw: Record<string, unknown> | null | undefined): Premium | null {
  const name = text(raw?.name).trim().slice(0, 60), link = secure(raw?.link), image = secure(raw?.image);
  return name && link && image ? { name, link: referred(link), image, wide: secure(raw?.wide) } : null;
}

export function parse(raw: any): Sponsors {
  const spots = (Array.isArray(raw?.spots) ? raw.spots : []).map(entry).filter((s: Premium | null) => s !== null).slice(0, STANDARD_SPOTS).map(({ name, link, image }: Premium) => ({ name, link, image }));
  return { contact: secure(raw?.contact) || SITE, premium: entry(raw?.premium), spots };
}

// Held in memory only: nothing about sponsors is written to this computer.
let current = parse(null);
let asking: Promise<unknown> = Promise.resolve();

async function ask() {
  try {
    const response = await fetch(at.feed, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
    const body = response.ok ? await response.text() : '';
    const raw = body.length < 100_000 ? JSON.parse(body) : null;
    if (!Array.isArray(raw?.spots)) return false;
    current = parse(raw);
    return true;
  } catch {
    return false;
  }
}

/** Offline or a bad answer keeps the last list. Nothing about the user is sent. */
export function refresh() {
  const done = ask();
  asking = done;
  return done;
}

/** Run once when the app starts; asks again every hour for an app left open. */
export function watch() {
  void refresh();
  setInterval(() => void refresh(), 3_600_000).unref();
}

export const list = async () => (await asking, current);

export const handle = async (res: ServerResponse, json: (res: ServerResponse, status: number, body: unknown) => unknown) => json(res, 200, await list());
