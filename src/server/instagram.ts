import { existsSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { chromePath } from './browser.ts';

// Reading a profile needs an Instagram sign-in. The person signs in themselves, on Instagram's own page, in a window
// with its own browser profile kept beside their projects. Their everyday browser is never read.
export const session = (home: string) => join(home, '.instagram');
export const signedIn = (home: string) => existsSync(session(home));
export const forget = (home: string) => rm(session(home), { recursive: true, force: true });

/** The account name when a link points at a profile, not at one post. */
export function profileOf(link: string) {
  try {
    const url = new URL(link);
    if (url.hostname.replace(/^(www|m)\./, '') !== 'instagram.com') return null;
    const m = /^\/([A-Za-z0-9._]{1,30})(\/reels)?\/?$/.exec(url.pathname);
    return m && !['reel', 'reels', 'p', 'tv', 'explore', 'accounts'].includes(m[1]) ? m[1] : null;
  } catch { return null; }
}

export const reelLinks = (hrefs: string[], most: number) => [...new Set(hrefs.map((h) => /\/reel\/([\w-]+)/.exec(h)?.[1]).filter(Boolean))].slice(0, most).map((id) => `https://www.instagram.com/reel/${id}/`);

export interface Cookie { name: string; value: string; domain: string; path: string; expires: number; secure: boolean }
/** The format downloaders read. */
export const cookieFile = (cookies: Cookie[]) => `# Netscape HTTP Cookie File\n${cookies.filter((c) => /(^|\.)instagram\.com$/.test(c.domain.replace(/^\./, ''))).map((c) => [c.domain, c.domain.startsWith('.') ? 'TRUE' : 'FALSE', c.path, c.secure ? 'TRUE' : 'FALSE', Math.max(0, Math.round(c.expires)), c.name, c.value].join('\t')).join('\n')}\n`;

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Opens the profile, waits for a sign-in if one is needed, and returns its latest reels with a temporary cookie file. */
export async function reels(home: string, account: string, most: number, say: (text: string) => void) {
  const executablePath = chromePath();
  if (!executablePath) throw new Error('Google Chrome not found. Set CHROME_PATH.');
  const browser = await puppeteer.launch({ executablePath, headless: false, userDataDir: session(home), defaultViewport: null, args: ['--window-size=520,820', '--no-first-run', '--no-default-browser-check'] });
  try {
    const page = (await browser.pages())[0] ?? await browser.newPage();
    const profile = `https://www.instagram.com/${account}/reels/`;
    const entered = async () => (await browser.cookies()).some((c) => c.name === 'sessionid' && c.value);
    await page.goto(profile, { waitUntil: 'domcontentloaded' });
    if (!await entered()) {
      say('Sign in to Instagram in the window that opened');
      await page.goto('https://www.instagram.com/accounts/login/', { waitUntil: 'domcontentloaded' });
      for (let i = 0; !await entered(); i++) {
        if (i > 300) throw new Error('no sign-in within five minutes');
        await pause(1000);
      }
      await pause(3000);
      await page.goto(profile, { waitUntil: 'domcontentloaded' });
    }
    say(`Reading @${account}'s reels`);
    let hrefs: string[] = [];
    for (let i = 0; i < 8 && reelLinks(hrefs, most).length < most; i++) {
      await pause(2000);
      hrefs = hrefs.concat(await page.$$eval('a[href*="/reel/"]', (a) => a.map((x) => x.getAttribute('href') ?? '')));
      await page.evaluate(() => window.scrollBy(0, window.innerHeight));
    }
    const links = reelLinks(hrefs, most);
    if (!links.length) throw new Error(`no reels could be read from @${account}. The account may be private or have none.`);
    const cookies = join(tmpdir(), `rv-ig-${process.pid}-${Date.now()}.txt`);
    await writeFile(cookies, cookieFile(await browser.cookies() as Cookie[]), { mode: 0o600 });
    return { links, cookies };
  } finally { await browser.close().catch(() => {}); }
}
