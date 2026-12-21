// What a person can choose about recognition, audio preparation, caption words and style, and the cuts.
// Pure data and checks, so the browser can use it too. Nothing here is switched on for them: the defaults are the plain behaviour.
import { isMotion, isStyle } from '../captions/catalogue.ts';

export const WHISPER = ['tiny.en', 'base.en', 'small.en', 'medium.en', 'small', 'medium', 'large-v3-turbo', 'large-v3'] as const;
export type WhisperModel = (typeof WHISPER)[number];
/** Download sizes in MB, shown before anything is fetched. */
export const SIZES: Record<string, number> = { parakeet: 640, 'tiny.en': 78, 'base.en': 148, 'small.en': 488, 'medium.en': 1530, small: 488, medium: 1530, 'large-v3-turbo': 1620, 'large-v3': 3100 };
/** Languages Parakeet v3 recognises itself. Others need a multilingual Whisper model. */
export const PARAKEET_LANGUAGES = ['bg', 'hr', 'cs', 'da', 'nl', 'en', 'et', 'fi', 'fr', 'de', 'el', 'hu', 'it', 'lv', 'lt', 'mt', 'pl', 'pt', 'ro', 'sk', 'sl', 'es', 'sv', 'ru', 'uk'];

/** Mixed speech people name as one thing: what it is called, and the two languages in it. The first one is what the recogniser is told. */
export const MIXES = [
  ['hi-en', 'Hinglish', 'Hindi'], ['ta-en', 'Tanglish', 'Tamil'], ['ml-en', 'Manglish', 'Malayalam'], ['kn-en', 'Kannaglish', 'Kannada'], ['te-en', 'Tenglish', 'Telugu'],
  ['es-en', 'Spanglish', 'Spanish'], ['pt-en', 'Portuglish', 'Portuguese'],
  ['bn-en', 'Banglish', 'Bengali'], ['mr-en', 'Marathi mix', 'Marathi'], ['pa-en', 'Punglish', 'Punjabi'], ['gu-en', 'Gujlish', 'Gujarati'], ['ur-en', 'Urdu mix', 'Urdu'],
  ['tl-en', 'Taglish', 'Filipino'], ['ar-en', 'Arabic mix', 'Arabic'], ['id-en', 'Indonesian mix', 'Indonesian'], ['fr-en', 'Franglais', 'French'], ['de-en', 'Denglisch', 'German'],
] as const;
export const PLAIN = ['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'pl', 'ru', 'uk', 'tr', 'sv', 'da', 'fi', 'cs', 'ro', 'el', 'hu', 'ja', 'ko', 'zh', 'hi', 'ta', 'te', 'kn', 'ml', 'bn', 'mr', 'pa', 'gu', 'ur', 'tl', 'ar', 'id', 'vi', 'th'];
export const LANGUAGES: string[] = ['auto', ...PLAIN, ...MIXES.map(([id]) => id)];
/** The code the recogniser understands: "ta-en" is heard as Tamil. */
export const spokenCode = (language: string) => language.split('-')[0];
/** Languages whose words arrive in their own script, which captions for a mix usually want in English letters. */
export const OWN_SCRIPT = ['hi', 'ta', 'te', 'kn', 'ml', 'bn', 'mr', 'pa', 'gu', 'ur', 'ar'];
/** Whether Parakeet hears this language itself. */
export const parakeetHears = (language: string) => language === 'auto' || PARAKEET_LANGUAGES.includes(spokenCode(language));

export interface CaptionSettings {
  engine: 'auto' | 'parakeet' | 'whisper';
  whisperModel: WhisperModel;
  language: string;
  /** Whisper models are fetched the first time they run. Off means a model that is not here yet is refused. */
  allowDownload: boolean;
  /** Applied to the sound the recogniser hears and the loudness used to find speech. The video's own sound is never changed. */
  audio: { rumble: boolean; voiceBand: boolean; denoise: boolean; denoiseDb: number; level: boolean };
  /** Names and terms to spell right, one per line or separated by commas. */
  words: string;
  /** Which caption template the look below came from. Empty when it was set by hand. */
  template: string;
  /** What was meant to be said. Words are corrected to it, keeping the times of what was heard. */
  script: string;
  /** `look` is a caption style from the library; `motion` an animation, empty for the style's own. */
  style: { words: number; chars: number; letters: 'spoken' | 'upper' | 'lower'; place: 'top' | 'middle' | 'low'; size: number; punctuation: 'trim' | 'none' | 'keep'; look: string; motion: string };
  timing: { lead: number; hold: number };
  cuts: { fillers: boolean; gap: number; sensitivity: 'low' | 'normal' | 'high'; before: number; after: number; punch: 'off' | 'alternate' | 'every'; punchScale: number };
}

export const DEFAULTS: CaptionSettings = {
  engine: 'auto', whisperModel: 'small.en', language: 'auto', allowDownload: false,
  audio: { rumble: false, voiceBand: false, denoise: false, denoiseDb: 12, level: false },
  words: '', template: '', script: '',
  style: { words: 3, chars: 18, letters: 'spoken', place: 'low', size: 84, punctuation: 'trim', look: 'modern', motion: '' },
  timing: { lead: 0.02, hold: 0.3 },
  cuts: { fillers: true, gap: 0.3, sensitivity: 'normal', before: 0.08, after: 0.14, punch: 'off', punchScale: 1.18 },
};

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed as readonly string[]).includes(v as string) ? (v as T) : fallback;
const num = (v: unknown, min: number, max: number, fallback: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };
const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\u0000/g, '').slice(0, max) : '');
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Anything that arrives from outside is brought back into range, so a bad file or request can only mean defaults. */
export function clean(raw: unknown): CaptionSettings {
  const r = obj(raw), a = obj(r.audio), s = obj(r.style), t = obj(r.timing), c = obj(r.cuts), d = DEFAULTS;
  const language = typeof r.language === 'string' && LANGUAGES.includes(r.language) ? r.language : d.language;
  return {
    engine: pick(r.engine, ['auto', 'parakeet', 'whisper'], d.engine),
    whisperModel: pick(r.whisperModel, WHISPER, d.whisperModel),
    language,
    allowDownload: flag(r.allowDownload, d.allowDownload),
    audio: { rumble: flag(a.rumble, false), voiceBand: flag(a.voiceBand, false), denoise: flag(a.denoise, false), denoiseDb: Math.round(num(a.denoiseDb, 4, 30, d.audio.denoiseDb)), level: flag(a.level, false) },
    words: text(r.words, 4000),
    template: typeof r.template === 'string' ? text(r.template, 60) : d.template,
    script: text(r.script, 40000),
    style: {
      words: Math.round(num(s.words, 1, 6, d.style.words)), chars: Math.round(num(s.chars, 6, 40, d.style.chars)),
      letters: pick(s.letters, ['spoken', 'upper', 'lower'], d.style.letters), place: pick(s.place, ['top', 'middle', 'low'], d.style.place),
      size: Math.round(num(s.size, 40, 140, d.style.size)), punctuation: pick(s.punctuation, ['trim', 'none', 'keep'], d.style.punctuation),
      // Settings saved before the style library said how the letters were dressed instead.
      look: isStyle(s.look) ? s.look : s.face === 'box' || s.face === 'soft' ? s.face : d.style.look,
      motion: isMotion(s.motion) ? s.motion : '',
    },
    timing: { lead: +num(t.lead, -0.1, 0.5, d.timing.lead).toFixed(2), hold: +num(t.hold, 0, 1.5, d.timing.hold).toFixed(2) },
    cuts: {
      fillers: flag(c.fillers, d.cuts.fillers), gap: +num(c.gap, 0.1, 1.5, d.cuts.gap).toFixed(2), sensitivity: pick(c.sensitivity, ['low', 'normal', 'high'], d.cuts.sensitivity),
      before: +num(c.before, 0, 0.4, d.cuts.before).toFixed(2), after: +num(c.after, 0, 0.5, d.cuts.after).toFixed(2),
      punch: pick(c.punch, ['off', 'alternate', 'every'], d.cuts.punch), punchScale: +num(c.punchScale, 1.05, 1.7, d.cuts.punchScale).toFixed(2),
    },
  };
}

/** The ffmpeg filters for the sound the recogniser hears. Empty when nothing is chosen. */
export function audioFilter(a: CaptionSettings['audio']) {
  const chain: string[] = [];
  const high = a.voiceBand ? 100 : a.rumble ? 80 : 0;
  if (high) chain.push(`highpass=f=${high}`);
  if (a.denoise) chain.push(`afftdn=nr=${a.denoiseDb}:nf=-45:tn=1`);
  if (a.voiceBand) chain.push('lowpass=f=8000');
  if (a.level) chain.push('loudnorm=I=-16:TP=-1.5:LRA=11');
  return chain.join(',');
}


/** Starting points for the sound preparation. Each replaces only the groups it names. */
export const PRESETS: { id: string; label: string; note: string; set: { [K in keyof CaptionSettings]?: Partial<CaptionSettings[K]> | CaptionSettings[K] } }[] = [
  { id: 'clean', label: 'Clean voice', note: 'Rumble cut and even loudness. Safe for most takes.', set: { audio: { rumble: true, voiceBand: false, denoise: false, denoiseDb: 12, level: true } } },
  { id: 'noisy', label: 'Noisy room', note: 'Rumble cut, voice range, noise reduction and even loudness.', set: { audio: { rumble: true, voiceBand: true, denoise: true, denoiseDb: 15, level: true } } },
];

export interface AudioReport {
  /** Levels in dBFS: the quiet between words, normal speech, and the loudest moment. */
  floor: number; speech: number; peak: number;
  /** How far speech stands above the quiet, in dB. */
  gap: number;
  /** Share of samples at the very top, which is distortion no cleaning can undo. */
  clipped: number;
  suggest: Partial<CaptionSettings['audio']>;
  notes: string[];
}

/** What the measured sound suggests, in plain words. Nothing is applied from here. */
export function advise(m: { floor: number; speech: number; peak: number; clipped: number }): AudioReport {
  const gap = m.speech - m.floor, notes: string[] = [], suggest: AudioReport['suggest'] = {};
  if (gap >= 30) notes.push('The voice stands well above the background. Recognition should be fine as it is.');
  if (gap < 30) { suggest.rumble = true; notes.push('A low rumble cut is safe for any voice and helps when the room is not silent.'); }
  if (gap < 22) { suggest.denoise = true; suggest.denoiseDb = gap < 12 ? 20 : gap < 17 ? 15 : 10; notes.push(`Background noise is only ${Math.round(gap)} dB under the voice. Noise reduction may help recognition, and can blur soft consonants if set too high.`); }
  if (gap < 14) { suggest.voiceBand = true; notes.push('Very noisy: keeping only the range of the human voice can help.'); }
  if (m.speech < -30) { suggest.level = true; notes.push(`The voice is quiet (${Math.round(m.speech)} dB). Evening out the loudness helps the recogniser hear it.`); }
  if (m.clipped > 0.001) notes.push(`${(m.clipped * 100).toFixed(1)}% of the sound is clipped (too loud for the microphone). Cleaning cannot repair that, so expect some wrong words.`);
  return { ...m, gap, suggest, notes };
}

/** How captions look and move. A caption template is a name for one of these. */
export interface Look { style: CaptionSettings['style']; timing: CaptionSettings['timing']; cuts: CaptionSettings['cuts'] }
/** `clip` marks the modern short-form looks the clipper offers. */
export interface Template { id: string; name: string; note: string; look: Look; clip?: boolean }

export const lookOf = (s: CaptionSettings): Look => ({ style: { ...s.style }, timing: { ...s.timing }, cuts: { ...s.cuts } });
const base = lookOf(DEFAULTS);
const make = (id: string, name: string, note: string, style: Partial<Look['style']>, cuts: Partial<Look['cuts']> = {}, timing: Partial<Look['timing']> = {}): Template => ({
  id, name, note, look: { style: { ...base.style, ...style }, timing: { ...base.timing, ...timing }, cuts: { ...base.cuts, ...cuts } },
});

/** Ready-made looks that come with the app. They cannot be changed; a copy can. */
export const TEMPLATES: Template[] = [
  // Short-form looks in Helvetica Neue: three words or fewer, the word being said lifting out of the line.
  ...[
    make('neue', 'Karaoke', 'Helvetica Neue Bold, three words; the word being said turns yellow and lifts.', { words: 3, chars: 18, size: 104, look: 'neue' }, { gap: 0.25, before: 0.05, after: 0.1 }),
    make('neue-caps', 'Bold caps', 'Bold capitals, two words at a time; the word being said turns green. Loud and fast.', { words: 2, chars: 14, letters: 'upper', size: 108, look: 'neue-caps' }, { gap: 0.22, before: 0.05, after: 0.08 }),
    make('neue-pill', 'Pill', 'A colour pill jumps behind the word being said. Tips and lists.', { words: 3, chars: 18, size: 100, look: 'neue-pill' }, { gap: 0.25, before: 0.05, after: 0.1 }),
    make('neue-serif', 'Editorial', 'The key word turns into a large serif italic. Premium, thoughtful.', { words: 4, chars: 22, size: 96, look: 'neue-serif' }, { gap: 0.3 }),
    make('neue-word', 'One word', 'One huge capital word at a time. Hooks and punchlines.', { words: 1, chars: 12, letters: 'upper', place: 'middle', size: 124, look: 'neue-word' }, { gap: 0.2, before: 0.04, after: 0.08 }),
  ].map((t) => ({ ...t, clip: true })),
  make('clean', 'Clean', 'Three words at a time, low on the screen. Works on anything.', {}),
  make('bold', 'Bold short-form', 'Two words, tall capitals, big and in the middle. Fast cuts with punch-ins.', { words: 2, chars: 14, place: 'middle', size: 96, look: 'punch' }, { gap: 0.25, before: 0.06, after: 0.1, punch: 'every' }),
  make('pop', 'One word pop', 'One huge word at a time. High energy.', { words: 1, chars: 12, place: 'middle', size: 96, look: 'one-word' }, { punch: 'every' }),
  make('subtitles', 'Subtitles', 'Full sentences along the bottom, like a film. Calm and readable.', { words: 6, chars: 38, punctuation: 'keep', look: 'subtitle' }, { punch: 'off', gap: 0.5 }, { hold: 0.5 }),
  make('headline', 'Headline', 'Four words near the top. Good over footage with action at the bottom.', { words: 4, chars: 26, place: 'top', size: 76, look: 'clean' }),
  make('quiet', 'Quiet', 'Lowercase, dim until said. Understated.', { words: 4, chars: 24, letters: 'lower', size: 70, punctuation: 'none', look: 'soft' }, { punch: 'off' }),
];

/** Brings a look from outside back into range, using the same checks as the settings. */
export function cleanLook(raw: unknown): Look {
  const c = clean({ style: obj(raw).style, timing: obj(raw).timing, cuts: obj(raw).cuts });
  return lookOf(c);
}

/** The settings with a look applied. Everything else is left as it was. */
export const withLook = (s: CaptionSettings, template: string, look: Look): CaptionSettings => ({ ...s, template, style: { ...look.style }, timing: { ...look.timing }, cuts: { ...look.cuts } });
