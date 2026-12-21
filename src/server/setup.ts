// What this computer still needs before a video can be edited. Required things block the app until they are there;
// the rest are shown so nothing fails by surprise later.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromePath } from './browser.ts';
import { clean, parakeetHears, SIZES, type CaptionSettings } from './captionConfig.ts';
import { engines, type Engines } from './captions.ts';
import { FFMPEG, FFPROBE } from './exec.ts';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

export interface Need {
  id: string; name: string; why: string; ok: boolean; required: boolean;
  /** Set when the app can fetch it itself: the name to ask for, and its size in MB. */
  install?: string; mb?: number;
  /** What the person does when the app cannot. */
  manual?: string;
}

/** The recogniser the person's language and choices call for, as the things it is made of. */
function speech(s: CaptionSettings, have: Engines): Need[] {
  const english = s.language === 'en' || s.language === 'auto';
  const model = !english && s.whisperModel.endsWith('.en') ? 'large-v3-turbo' : s.whisperModel;
  const held = !!have.whisper.find((w) => w.model === model)?.installed;
  const runtime = have.runtime?.installed !== false;
  // Where Parakeet cannot run at all (Windows on ARM), Whisper is the recogniser, whatever was chosen.
  const covered = parakeetHears(s.language) && !have.parakeet.unsupported;
  const whisper = s.engine === 'whisper' || !covered || (s.engine === 'auto' && !have.parakeet.installed && runtime && held);
  const why = 'Hears what is said: needed for cutting and captions.';
  if (!whisper) return [{ id: 'parakeet', name: 'Parakeet speech model', why, ok: have.parakeet.installed, required: true, install: 'parakeet', mb: SIZES.parakeet }];
  return [
    { id: 'whisper-runtime', name: 'Whisper', why, ok: runtime, required: true, ...(have.runtime?.canInstall ? { install: 'whisper-runtime' } : { manual: have.runtime?.command }) },
    { id: model, name: `Whisper model ${model}`, why: 'The words it knows, for your language.', ok: held, required: true, install: model, mb: SIZES[model] },
  ];
}

export function needs(s: CaptionSettings, have: Engines, found: { ffmpeg: boolean; chrome: boolean }): Need[] {
  return [
    { id: 'ffmpeg', name: 'ffmpeg', why: 'Reads and writes video.', ok: found.ffmpeg, required: true, manual: `cd "${ROOT}" && npm install` },
    ...speech(s, have),
    { id: 'chrome', name: 'Google Chrome', why: 'Lets your agent export and study videos.', ok: found.chrome, required: false, manual: 'Install it from google.com/chrome' },
  ];
}

export async function setup(home: string) {
  const saved = await readFile(join(home, '.captions.json'), 'utf8').then(JSON.parse, () => undefined);
  const have = await engines();
  const list = needs(clean(saved), have, { ffmpeg: existsSync(FFMPEG) && existsSync(FFPROBE), chrome: !!chromePath() });
  return { needs: list, installing: have.installing ?? null };
}

/** For the terminal and the agent: nothing to say when the computer is ready. */
export async function setupWarning(home: string) {
  const missing = (await setup(home)).needs.filter((n) => n.required && !n.ok);
  if (!missing.length) return '';
  return `\n!! SETUP NEEDED before editing. Tell the person, and do not edit until it is done:\n${missing.map((n) => `!!  - ${n.name}${n.mb ? ` (${n.mb} MB)` : ''}: ${n.manual ?? 'click Download in the app'}`).join('\n')}\n`;
}
