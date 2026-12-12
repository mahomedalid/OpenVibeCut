import { existsSync } from 'node:fs';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import type { HeadlessApi } from '../editor/headless.ts';

const CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  // Chrome installed for one person, without administrator rights.
  process.env.LOCALAPPDATA && `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
];

export const chromePath = () => CANDIDATES.find((p) => p && existsSync(p));

/** Runs the editor's own engine in a hidden Chrome, so headless output matches the preview. */
export function headless(url: string) {
  let browser: Browser | null = null;
  let page: Page | null = null;
  async function open() {
    if (page && !page.isClosed()) return page;
    const executablePath = chromePath();
    if (!executablePath) throw new Error('Google Chrome not found. Set CHROME_PATH.');
    browser ??= await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 30 * 60_000, args: ['--autoplay-policy=no-user-gesture-required'] });
    page = await browser.newPage();
    if (process.env.OPENVIBECUT_DEBUG) page.on('console', (m) => console.error('[chrome]', m.text()));
    await page.goto(`${url}/?headless=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction('window.openvibecut !== undefined', { timeout: 20_000 });
    return page;
  }
  return {
    async call<K extends keyof HeadlessApi>(method: K, ...args: Parameters<HeadlessApi[K]>): Promise<Awaited<ReturnType<HeadlessApi[K]>>> {
      const target = await open();
      return target.evaluate((m, a) => (window.openvibecut as any)[m](...a), method, args as unknown[]) as any;
    },
    close: async () => { await browser?.close(); browser = null; page = null; },
  };
}
