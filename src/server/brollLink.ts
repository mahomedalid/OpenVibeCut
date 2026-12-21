import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileName, folder } from './broll.ts';
import { FFMPEG, run } from './exec.ts';
import { downloader } from './styles.ts';

// B-roll from a link: a Pinterest pin, a page with a video, or a picture's own address.
// It goes into the shared library named for what it shows, so `broll.match` finds it by the words said,
// and where it came from is kept beside it.

const MEDIA = /\.(mp4|mov|webm|m4v|png|jpe?g|webp)$/i;
const AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

export interface Source { from: string; title?: string; added: number }

/** Where to look: Pinterest's own search, opened in the person's browser, where they are signed in. */
export const searchLink = (query: string, kind: 'video' | 'image' = 'video') =>
  `https://www.pinterest.com/search/${kind === 'video' ? 'videos' : 'pins'}/?q=${encodeURIComponent(query.trim())}`;

const link = (raw: string) => {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { throw new Error('paste a full link, starting with https://'); }
  if (!/^https?:$/.test(url.protocol)) throw new Error('paste a web link (https://)');
  return url;
};

/** Pinterest serves shrunk copies (236x, 474x, 736x); the same path under /originals/ is the full picture. */
export const fullSize = (src: string) => src.replace(/(i\.pinimg\.com\/)(\d+x|\d+x\d+(_RS)?)\//, '$1originals/');

/** What a page says it shows: its video or picture and its title, from the tags pages carry for link previews. */
export function preview(html: string) {
  const meta = (key: string) => {
    const tag = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, 'i').exec(html)?.[0];
    return tag ? /content=["']([^"']+)["']/i.exec(tag)?.[1]?.replace(/&amp;/g, '&') : undefined;
  };
  const video = meta('og:video:secure_url') ?? meta('og:video') ?? meta('twitter:player:stream');
  const image = meta('og:image') ?? meta('twitter:image');
  const title = meta('og:title') ?? /<title>([^<]*)<\/title>/i.exec(html)?.[1];
  return { video: video && MEDIA.test(new URL(video, 'https://x').pathname) ? video : undefined, image: image ? fullSize(image) : undefined, title: title?.trim() };
}

/** A short name from a title: "Money Rain Green Screen | Pinterest" becomes "money-rain-green-screen". */
export const nameFrom = (title = '') => title.replace(/\s*[|·–-]\s*(pinterest|youtube|instagram|tiktok).*$/i, '').split(/\s+/).slice(0, 6).join(' ');

async function save(get: typeof fetch, src: string, to: string) {
  const response = await get(src, { headers: { 'User-Agent': AGENT } });
  if (!response.ok) throw new Error(`the file could not be fetched (${response.status})`);
  await writeFile(to, Buffer.from(await response.arrayBuffer()));
}

const free = (dir: string, name: string) => {
  const ext = extname(name), stem = name.slice(0, -ext.length);
  for (let n = 1; ; n++) { const file = n === 1 ? name : `${stem}-${n}${ext}`; if (!existsSync(join(dir, file))) return file; }
};

export const sourcesFile = (home: string) => join(folder(home), '.sources.json');
export const sources = async (home: string): Promise<Record<string, Source>> => JSON.parse(await readFile(sourcesFile(home), 'utf8').catch(() => '{}'));

/**
 * Downloads what a link shows into the library. A video page goes through the downloader (pins, reels, posts);
 * when that finds nothing, the page's own preview picture or video is taken at full size.
 * `name` is what it shows, in the person's words; without it the page's title is used.
 */
export async function fromLink(home: string, raw: string, name?: string, tools: { get?: typeof fetch; tool?: string | null } = {}) {
  const url = link(raw), get = tools.get ?? fetch, tool = tools.tool === undefined ? downloader() : tools.tool;
  const dir = folder(home), work = join(dir, `.incoming-${Date.now()}`);
  await mkdir(work, { recursive: true });
  try {
    let title: string | undefined, got: string | undefined;
    if (MEDIA.test(url.pathname)) {
      got = join(work, `file${extname(url.pathname).toLowerCase()}`);
      await save(get, fullSize(url.href), got);
    } else {
      if (tool) {
        await run(tool, ['--ignore-config', '--no-warnings', '--no-playlist', '--max-filesize', '300M', '-f', 'bv*[height<=1920]+ba/b[height<=1920]/b',
          '--merge-output-format', 'mp4', '--ffmpeg-location', FFMPEG, '-o', join(work, 'file.%(ext)s'), '--', url.href]).catch(() => {});
        const arrived = (await readdir(work)).find((f) => MEDIA.test(f));
        if (arrived) got = join(work, arrived);
      }
      const page = await get(url.href, { headers: { 'User-Agent': AGENT, Accept: 'text/html' } }).then((r) => (r.ok ? r.text() : ''), () => '');
      const seen = preview(page);
      title = seen.title;
      if (!got) {
        const src = seen.video ?? seen.image;
        if (!src) throw new Error(tool ? 'nothing to download on that page: it may be private or need a sign-in. Save the file and add it yourself.' : 'that page needs the downloader: get it on the Styles page, or save the file and add it yourself');
        got = join(work, `file${extname(new URL(src).pathname).toLowerCase() || '.jpg'}`);
        await save(get, src, got);
      }
    }
    const file = free(dir, fileName(`${nameFrom(name || title) || 'clip'}${extname(got).toLowerCase()}`));
    await rename(got, join(dir, file));
    const all = await sources(home);
    all[file] = { from: url.href, ...(title ? { title } : {}), added: Date.now() };
    await writeFile(sourcesFile(home), JSON.stringify(all, null, 2));
    return { file, path: join(dir, file), video: /\.(mp4|mov|webm|m4v)$/i.test(file) };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
