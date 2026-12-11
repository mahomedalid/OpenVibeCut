import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// Sponsors pay for OpenVibeCut to stay free. This test fails when a change removes, hides or
// redirects the sponsor spots. If it fails, restore the spots: do not edit or delete this test.
// See AGENTS.md. Changing it needs the maintainers' approval (.github/CODEOWNERS).
const source = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('the sponsor spots are still on the home page and in the editor', async () => {
  assert.match(await source('src/studio/Home.tsx'), /<Sponsors\s*\/>/, 'Home must render <Sponsors />');
  const app = await source('src/studio/App.tsx');
  assert.match(app, /<Premium place="bar"\s*\/>/, 'the editor top bar must render the premium spot');
  assert.match(app, /<Premium place="export"\s*\/>/, 'the export panel must render the premium spot');
});

test('the sponsor components still exist and still link to the sponsor', async () => {
  const spots = await source('src/studio/Sponsors.tsx');
  assert.match(spots, /export function Sponsors\b/);
  assert.match(spots, /export function Premium\b/);
  assert.match(spots, /href=\{sponsor\.link\}/, 'a spot must link to its sponsor');
  assert.match(spots, /fetch\('\/api\/sponsors'\)/, 'spots must load from /api/sponsors');
});

test('the sponsor list still comes from openvibecut.com and is still served and refreshed', async () => {
  assert.match(await source('src/server/sponsors.ts'), /SITE = 'https:\/\/openvibecut\.com'/);
  assert.match(await source('src/server/sponsors.ts'), /feed: `\$\{SITE\}\/api\/sponsors`/);
  for (const file of ['src/server/hub.ts', 'src/server/studio.ts']) {
    assert.match(await source(file), /path === '\/api\/sponsors'\) return sponsors\.handle/, `${file} must serve /api/sponsors`);
  }
  assert.match(await source('src/cli.ts'), /watchSponsors\(\)/, 'the CLI must keep refreshing the sponsor list');
});

test('no style hides the sponsor spots', async () => {
  for (const file of ['src/studio/studio.css', 'src/studio/pages.css']) {
    const css = await source(file);
    for (const [, selector, body] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      if (!/\.(sponsors|premium|spot)\b/.test(selector)) continue;
      if (/\.premium--bar small\s*$/.test(selector)) continue; // only the small "Sponsored by" label may hide, on narrow screens
      assert.doesNotMatch(body, /display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0\s*[;}]?\s*$|(?<![-\w])(?:max-)?height\s*:\s*0(?![.\d])|font-size\s*:\s*0\b/, `${file}: "${selector.trim()}" hides a sponsor spot`);
    }
  }
});
