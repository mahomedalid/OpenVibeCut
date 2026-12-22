import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeRecipe, queueStudy } from './agentJobs.ts';
import { cleanLook, type CaptionSettings, type Look } from './captionConfig.ts';
import { setMove } from './composition.ts';
import { FFMPEG, run } from './exec.ts';
import { placeSound } from './sfx.ts';
import { place as placeBroll, type Item } from './broll.ts';
import { choose, graphics, weight, type Shot } from './direct.ts';
import { addMotion } from './motionLayer.ts';
import { profileOf, reels } from './instagram.ts';
import { ownDownloader } from './getDownloader.ts';
import { cleanRecipe, type Recipe } from './recipes.ts';
export type { Recipe };
import { habits, measureVideo, type Habits, type Measured } from './styleMeasure.ts';
import { splitLinks } from '../core/links.ts';
import { homedir } from 'node:os';

// A style is a folder in styles/. A built-in one holds its guide and sample; a cloned one holds the videos studied,
// what was measured, and what to do with it.
export const MOST = 10;
export type Kind = 'ugc' | 'motion';
export const kindOf = (s: Pick<Style, 'kind'>): Kind => (s.kind === 'motion' ? 'motion' : 'ugc');
export interface Style {
  id: string; name: string; source: string; made: number; /** How many videos were asked for, and how many have been measured, while a style is being learned. */ total?: number; done?: number; /** Footage and UGC edits, or motion graphics built from layers. Missing means footage. */ kind?: Kind; status: 'fetching' | 'measuring' | 'ready' | 'failed'; progress: string; error?: string;
  habits?: Habits;
  /** Written by the person's agent after watching the videos (recipe.json). */
  captions?: Look['style'] | null; recipe?: Recipe | null;
  /** A guide the agent adapts to each video: nothing is added by rule or by rhythm, and the person is asked first. */
  guide?: boolean;
  /** A folder in styles/ holding the full guide (SKILL.md) the editing agent reads. */
  skill?: string;
  /** What a built-in style is for. */
  about?: string; builtin?: boolean; theme?: 'receipts' | 'halo';
  /** One line each for captions, cuts, camera, graphics and sound. */
  brief?: string[];
  /** There is footage to show what it looks like. Set when the style is sent to the page, not saved. */
  preview?: boolean;
  /** Where the sample edit shows graphics: [start, seconds, 'o' when over the speaker]. Read from beside the preview. */
  sample?: { length: number; marks: [number, number, string?][] };
}

/** Styles that ship with the app. Their sample videos are not part of it: see previewFile. */
export const PRESETS: Style[] = [{
  id: 'preset-style-6', name: 'Editor’s Cut', kind: 'ugc', source: '', made: 0, status: 'ready', progress: '', builtin: true, theme: 'receipts', guide: true, skill: 'preset-style-6',
  about: 'One italic serif word glowing lime, design-tool selections on what you define, numbers that count, and B-roll that turns your ideas into objects.',
  brief: [
    'Small white words; the word a line turns on in a glowing italic serif, the topic word selected like in a design tool.',
    'Numbers you say count up on screen. Nothing invented.',
    'B-roll on dark fields and white editorial pages, or your own second angle, entered with light flashes.',
    'Your agent asks you for screens, clips and a second angle line by line, and designs the rest in the theme.',
    'Your voice first; a whoosh into B-roll, ticks while a number climbs.',
  ],
  habits: { videos: 1, seconds: 26, cuts: { shot: 2.4, perMinute: 25, hook: 1.6, pause: 0.22 }, camera: { punch: 0.35, punchScale: 1.12, zoom: 0.1, push: 0.4, pull: 0.05, shake: 0 }, sound: { effects: 0.4, music: false } },
  captions: { words: 4, chars: 20, letters: 'spoken', place: 'middle', size: 90, punctuation: 'trim', look: 'neon-serif', motion: '' },
  recipe: {
    summary: 'A design system, not a template: read the full guide skill named at the top of the job. Editor’s Cut: one glowing italic serif word, selections on what is defined, numbers that count to what was said, B-roll that turns ideas into objects. Every device is chosen by what the line means and what is in the frame.',
    cuts: ['Remove pauses, fillers and retakes.', 'Cut on the idea; into and out of B-roll through a lime light leak or a white blur flash.'],
    camera: ['Punch in (1.08 to 1.15) inside a flash; a second angle to reset attention when they have one.'],
    type: ['Inter 500 white for small words; Instrument Serif italic in a lime gradient with a soft glow for the key word; Inter 900 italic for numbers.'],
    motion: [
      'neon-select on the word that names or defines the subject, at most every 8 to 10 s.',
      'neon-number on any number they say: it counts up to that value; an icon for what is counted.',
      'A soft lime spotlight disk behind the head for a result or a win.',
      'Dark concept field B-roll for an abstract idea with an object (a tool, money, growth).',
      'White editorial page B-roll for a named platform or category: huge olive headline, a cut-out rising into it.',
    ],
    sound: ['A whoosh into and out of B-roll, a riser under a light leak, ticks while a counter climbs.'],
    effects: [],
    captionStyles: ['Captions in "neon-serif": write "small | KEY | tail".', 'neon-select for the defining word.', 'neon-number for numbers said.', 'modern for connecting lines with no key word.'],
  },
}, {
  id: 'preset-style-8', name: 'Night Class', kind: 'ugc', source: '', made: 0, status: 'ready', progress: '', builtin: true, theme: 'receipts', guide: true, skill: 'preset-style-8',
  about: 'Premium storytelling: footage picked for each line fills the frame, and the ideas build on a stage lit from your own room while your head breaks out of your window.',
  brief: [
    'You full screen, footage of what you are saying, or a stage that builds the idea with you in a window below.',
    'The stage takes your footage’s colours, so every video looks like itself.',
    'B-roll is planned from your words, line by line, and graphics are drawn for your video. Nothing you did not say.',
    'One frame that opens, closes and changes shape, hard punch-ins on your short lines, one glowing serif word per line.',
    'Voice first; swipes, pops and a low hit, kept quiet.',
  ],
  habits: { videos: 2, seconds: 87, cuts: { shot: 3, perMinute: 20, hook: 1, pause: 0.22 }, camera: { punch: 0.3, punchScale: 1.2, zoom: 0.05, push: 0.5, pull: 0, shake: 0 }, sound: { effects: 0.4, music: false } },
  captions: { words: 4, chars: 26, letters: 'spoken', place: 'top', size: 108, punctuation: 'trim', look: 'neon-serif', motion: '' },
  recipe: {
    summary: 'A design system with a scene kit: read the full guide skill named at the top of the job and build with its kit.js. Night Class: plan the b-roll from this video’s own words, then show the speaker, footage or a stage by what each line does. Two videos never share a set of pictures.',
    cuts: ['Remove pauses, fillers and retakes.', 'Change between the speaker, a cover and the stage on the turn of the argument.'],
    camera: ['The frame moves between full and window in one motion; hard punch-ins on short verdict lines.'],
    type: ['Small white Inter and one glowing Instrument Serif italic word, in the room’s own colour.'],
    motion: ['Run setup.mjs with the footage, make the cut-out, then write the scene list for NIGHT.build.', 'Write production/beats.md first: what each line does, what is shown, why, and its source.', 'Draw a graphic for this video with NIGHT.define when no block says it.', 'Ask before downloading footage or photos, and check each licence.'],
    sound: ['A swipe as the frame moves, a pop as an object lands, a low hit on a punch-in.'],
    effects: [],
    captionStyles: ['Captions in "neon-serif" with data-colour and data-gradient from setup: small | KEY | small.'],
  },
}, {
  id: 'preset-style-5', name: 'Afterglow', kind: 'ugc', source: '', made: 0, status: 'ready', progress: '', builtin: true, theme: 'receipts', guide: true, skill: 'preset-style-5',
  about: 'Neon-lime type that lands on the word that matters, red glass notifications, and dark designed B-roll drawn in glowing line art. Punchy and premium.',
  brief: [
    'Small white words around one huge glowing lime word, each arriving as it is said.',
    'Pauses and fillers out; punch-ins hidden inside a blur, a slow push into the payoff.',
    'Devices chosen by what you mean: red glass cards for lists, a callout on what you hold up, the topic behind your head.',
    'B-roll your agent asks you for line by line, or designed in the theme when you have none.',
    'Your voice first; a soft whoosh on a change of idea.',
  ],
  habits: { videos: 1, seconds: 17, cuts: { shot: 4, perMinute: 12, hook: 3, pause: 0.25 }, camera: { punch: 0.3, punchScale: 1.12, zoom: 0, push: 0.4, pull: 0.1, shake: 0 }, sound: { effects: 0.3, music: false } },
  captions: { words: 4, chars: 18, letters: 'spoken', place: 'middle', size: 96, punctuation: 'trim', look: 'lime-glow', motion: '' },
  recipe: {
    summary: 'A design system, not a template: read the full guide skill named at the top of the job. Afterglow: type sandwiches with one glowing lime key word, red glass for negatives, dark designed B-roll. Every device is chosen for what the line means and what is in the frame; never copy the sample.',
    cuts: ['Remove pauses, fillers and retakes.', 'Cut when the idea changes, not on a timer.'],
    camera: ['Punch in (1.08 to 1.15) inside a blur pulse; a slow push into the payoff. No shake.'],
    type: ['Montserrat 800 set tight for captions, Montserrat 300 inside cards.', 'Lime #E0FD55 with a soft glow for the key word only; white for the rest; red only for negatives.'],
    motion: [
      'Red glass notification cards for a list of things that pile up or go wrong: one per item, typed as said.',
      'An object callout (a lime ring that follows it) when the speaker shows something real in frame.',
      'The topic word behind the head when the line names the subject of the video.',
      'Blur pulse where the idea changes; ribbed glass where the video turns.',
      'Designed B-roll: one subject in glowing lime line art on a dark field that performs the line.',
    ],
    sound: ['A soft whoosh on a blur pulse or the ribbed glass, a tick per typed card. Nothing on captions.'],
    effects: ['behind-text for the topic word when the head leaves room.'],
    captionStyles: ['Captions in "lime-glow": write "small | KEY | tail".', 'lime-glow-fill for a payoff said slowly.'],
  },
}, {
  id: 'preset-style-1', name: 'Midnight Talk', kind: 'ugc', source: '', made: 0, status: 'ready', progress: '', builtin: true, theme: 'receipts', guide: true, skill: 'preset-style-1',
  about: 'Dark, cinematic talking head. A look and a way of deciding, fitted to what you say and the footage you have.',
  brief: [
    'Small quiet captions; the word a line turns on becomes a large italic.',
    'Pauses and fillers out. The pace follows how you speak and what the line needs.',
    'Punches in on the lines that matter and holds still when words or graphics need room.',
    'Designed around your script. Your agent asks for clips, screenshots and numbers before building.',
    'Sound only where something happens on screen.',
  ],
  habits: { videos: 3, seconds: 41, cuts: { shot: 2.2, perMinute: 27, hook: 1.2, pause: 0.22 }, camera: { punch: 0.5, punchScale: 1.2, zoom: 0.1, push: 0.4, pull: 0.1, shake: 0 }, sound: { effects: 0.45, music: false } },
  captions: { words: 3, chars: 16, letters: 'spoken', place: 'low', size: 84, punctuation: 'trim', look: 'style-1', motion: 'none' },
  recipe: {
    summary: 'A guide, not a template. The sample on the Styles page is one video edited this way: never copy its scenes, timings or order. Keep the look; decide every moment from this script, this footage and what the person gives you.',
    cuts: ['Remove pauses, fillers and retakes. Keep a breath where the meaning needs one.', 'Open on the strongest line when it can stand first.', 'Change what is on screen when the idea changes, not on a timer.'],
    camera: ['Frame by this footage: where the head is, how much room is above it.', 'Punch in (1.1 to 1.3) when a line matters, a slow push when it builds, still while words or a graphic need room.', 'A pull back from close suits an opening that starts mid-thought. Use it only then.'],
    type: ['Playfair Display italic for the word that matters, Inter for everything else. No other fonts. Tight letter spacing.', 'Captions in the "style-1" look. Mark a word only where the line turns; most captions get none.', 'Words stay off the face and the product. Colours come from this footage; one accent, white otherwise.'],
    motion: [
      'Pick the device by what the line is doing. Most lines need none: stay on the person.',
      'Naming the big idea, with room above the head: a large title behind the speaker.',
      'A decision, a turn or a short list: the picture shrinks to a card on plain paper with the words large above it.',
      'A number, goal, process or comparison: split screen, a graphic above that explains it, the speaker below. Lit, dimensional, one finish.',
      'Numbered steps: a quiet marker with the number. Their own product, place or work: show their clip or screenshot full screen.',
      'Design each graphic for its content; do not reuse one from the sample. No glass cards, no invented figures.',
    ],
    sound: ['A whoosh on a change of scene, a low hit on the biggest line, a riser before it when it is earned.', 'Nothing on punch-ins or ordinary caption changes.'],
    effects: ['behind-text for a big idea when the head leaves room.', 'tr-flash or tr-zoom-in where the idea changes; other cuts stay plain.'],
    captionStyles: ['inter-playfair for a hook, number or payoff that earns it.'],
  },
}, {
  id: 'preset-style-2', name: 'Soft Focus', kind: 'ugc', source: '', made: 0, status: 'ready', progress: '', builtin: true, theme: 'receipts', guide: true, skill: 'preset-style-2',
  about: 'Premium depth: you in a soft out-of-focus room, big close-set type, and your clips framed so people step out of them.',
  brief: [
    'Small close-set captions; the word a line turns on grows heavy.',
    'Pauses and fillers out. The pace follows how you speak and what the line needs.',
    'Gentle punch-ins and slow pushes. Fast transitions only where the idea changes.',
    'Your clips and screenshots framed, split or full screen. Your agent asks for them before building.',
    'A soft whoosh on a change of scene, little else.',
  ],
  habits: { videos: 1, seconds: 56, cuts: { shot: 2.6, perMinute: 23, hook: 2.1, pause: 0.22 }, camera: { punch: 0.4, punchScale: 1.15, zoom: 0.1, push: 0.45, pull: 0.1, shake: 0 }, sound: { effects: 0.4, music: false } },
  captions: { words: 3, chars: 18, letters: 'spoken', place: 'low', size: 84, punctuation: 'trim', look: 'style-2', motion: 'none' },
  recipe: {
    summary: 'A guide, not a template: read the full guide skill named at the top of the job. Premium depth. Decide every moment from this script, this footage and what the person gives you; never copy the sample’s scenes or timings.',
    cuts: ['Remove pauses, fillers and retakes.', 'Change the picture when the idea changes, not on a timer.'],
    camera: ['A slow push as the default; a punch (1.1 to 1.2) on the line that matters; still under titles.'],
    type: ['Inter only, set very close. Solid warm white: never a gradient, glow or outline on letters.', 'Hierarchy by size and weight: a quiet small line over one huge heavy line.'],
    motion: ['depth-room behind the speaker where their own wall is flat or busy.', 'Their clips: framed with heads breaking out, split screen for two things, full screen close for a feeling.'],
    sound: ['A whoosh on a change of scene, a low hit on a point title. Nothing on punch-ins or captions.'],
    effects: ['depth-room for speaker shots.', 'tr-zoom-in into a clip, tr-split-doors into a comparison, tr-whip to a new point, tr-flash into the payoff.'],
    captionStyles: ['Captions in "style-2"; mark a word only where the line turns.', 'inter-stack for the hook, a point title or the payoff.'],
  },
}, {
  id: 'preset-style-3', name: 'Handwritten', kind: 'ugc', source: '', made: 0, status: 'ready', progress: '', builtin: true, theme: 'receipts', guide: true, skill: 'preset-style-3',
  about: 'Paper and type: warm film footage that steps onto off-white paper, a tall serif typed for what is felt, quiet and personal.',
  brief: [
    'Small condensed words as you say them; the word a line turns on typed tall in serif.',
    'Cut to the story: the doubt, the turn, what you know now. Pauses and fillers out.',
    'Slow push-ins on you; hard cuts between full screen and paper.',
    'Photo, video card, old player and your own clips, chosen line by line. Your agent asks for footage first.',
    'Your voice first, soft clicks and whooshes only.',
  ],
  habits: { videos: 1, seconds: 45, cuts: { shot: 3, perMinute: 20, hook: 3.5, pause: 0.25 }, camera: { punch: 0.25, punchScale: 1.12, zoom: 0.1, push: 0.6, pull: 0.05, shake: 0 }, sound: { effects: 0.3, music: false } },
  captions: { words: 5, chars: 30, letters: 'spoken', place: 'low', size: 84, punctuation: 'keep', look: 'style-3', motion: 'none' },
  recipe: {
    summary: 'A guide, not a template: read the full guide skill named at the top of the job. Paper and type. Graphics, words and timing come from this script and footage; the theme stays. Never copy the sample’s scenes.',
    cuts: ['Keep the arc: old belief, turn, what they know now, in the order said.', 'Remove pauses, fillers and retakes.'],
    camera: ['Slow push on talking shots; a closer crop for the hardest line. No shake.'],
    type: ['Instrument Serif capitals for the felt word; Roboto Condensed for speech. Cream on footage, ink on paper.'],
    motion: ['Tall words type on; cards grow, windows come into focus, strips wipe, pen lines draw.', 'Hard cuts between full screen and paper. Fine lines over both.'],
    sound: ['A soft click on a typed word, a quiet whoosh on a card. Nothing loud.'],
    effects: ['serif-type on the turning word; paper-band to open; paper-shrink to end.', 'paper-photo, paper-card, paper-player where the line calls for them; none twice in a row.'],
    captionStyles: ['Captions in "style-3", plain, no highlighted words.'],
  },
}, {
  id: 'preset-style-7', name: 'Paper Trail', kind: 'ugc', source: '', made: 0, status: 'ready', progress: '', builtin: true, theme: 'receipts', guide: true, skill: 'preset-style-7',
  about: 'You, cut out onto a paper desk: words on torn strips, a receipt that prints as you list things, red stamps and blue pen loops.',
  brief: [
    'Ink words on torn paper strips, each arriving as it is said; one word circled in pen.',
    'A list you say feeds out as a receipt, item by item. No price you did not say.',
    'Your room drops away to a paper desk, you stay as a cut-out, and come back for the lines said to the viewer.',
    'Your agent asks for photos and screenshots to tape down, line by line.',
    'Your voice first; a paper swipe, a stamp thud, a tick per receipt line.',
  ],
  habits: { videos: 1, seconds: 27, cuts: { shot: 2.7, perMinute: 22, hook: 1.7, pause: 0.22 }, camera: { punch: 0.25, punchScale: 1.12, zoom: 0.1, push: 0.5, pull: 0.05, shake: 0 }, sound: { effects: 0.4, music: false } },
  captions: { words: 4, chars: 22, letters: 'spoken', place: 'low', size: 90, punctuation: 'trim', look: 'trail-strip', motion: '' },
  recipe: {
    summary: 'A design system, not a template: read the full guide skill named at the top of the job. Paper Trail: every claim leaves a piece of paper. Strips for lines, a receipt for a list, a stamp for a verdict, a pen loop for the point, the speaker cut out onto a desk. Chosen by what each line means and what is in the frame.',
    cuts: ['Remove pauses, fillers and retakes.', 'Change the field when the idea changes: room, paper desk, carbon ledger.'],
    camera: ['A slow push on the real footage; the cut-out drifts, shrinks to a corner to give the page away.'],
    type: ['Anton for the carrying word, Roboto Condensed 700 for the rest, ink on paper. Blue pen #2447E0 for loops and ticks, red #C42B1C for stamps only.'],
    motion: [
      'Desk drop: paper wipes down behind a cut-out of the speaker when the hook turns to the explanation.',
      'A carbon-blue ledger with the receipt when three or more things are listed.',
      'A rubber stamp on a no or a warning; a pen loop on the point. Never both at once.',
      'Their photo or screenshot taped to the desk when a line points at something real.',
    ],
    sound: ['A paper swipe for the desk drop, a thud under a stamp, a tick per receipt item.'],
    effects: [],
    captionStyles: ['Captions in "trail-strip": write "lead-in | KEY WORDS".', 'trail-receipt for a list: "title | item | item | item | item | item".', 'trail-stamp for a verdict; trail-circle once for the point.'],
  },
}, {
  id: 'preset-style-4', name: 'Product Drop', kind: 'motion', source: '', made: 0, status: 'ready', progress: '', builtin: true, theme: 'receipts', guide: true, skill: 'preset-style-4',
  about: 'Fast, premium motion graphics for brands, products and launches. A structure, a tempo and a motion language that adapt to your brand, assets and details.',
  brief: ["One idea per beat, with a mix of short punch beats and one longer beat where something builds up.", "Entrances are fast and eased: things arrive with motion or blur and settle sharp within a third of a second.", "One accent colour and one neutral pair, taken from the brand. Dark and light fields alternate.", "The objects shown are the person's own: their product, screens, logo, numbers. Nothing generic stands in.", "A clear closing beat with one call to action, then a short held tail."],
  habits: { videos: 1, seconds: 12, cuts: { shot: 2, perMinute: 30, hook: 2.8, pause: 0 }, camera: { punch: 0, punchScale: 1.1, zoom: 0.3, push: 0.2, pull: 0, shake: 0 }, sound: { effects: 0.5, music: true } },
  recipe: {
    summary: "Fast, premium brand video built from short beats: one idea per beat, introduced with light or motion, resolved sharp, and closed on a clear call to action. The structure, tempo and motion language are the style; the colours, objects, words and logos come from the person's brand, assets and brief.",
    cuts: ["Plan the video as beats, each with a job: open (a mark or small element, not a title), reveal (the name or promise), build (how it works, one thing at a time), proof (a product, screen or real number), close (one call to action).", "Vary beat length on purpose: mostly 1.5 to 3 s, one or two short punch beats (about 0.5 s), at most one long build (4 to 5 s). Never a row of equal beats.", "Cut on motion: let a wipe, slide or object move hide the cut, and land cuts on the beat of the sound.", "Alternate dark and light fields between sections; no more than two beats in a row on the same field.", "Open the first cut around 2 to 3 s for a launch or reveal; sooner for ads and UGC where the hook must land fast."],
    camera: ["Treat the frame as a stage: a slow push or drift on held objects, a hard zoom in only to show detail that earns it.", "Objects enter rotated, offset or blurred and settle level within about 0.3 s.", "No shake. Perspective tilt is allowed on cards, grids and devices when it helps depth."],
    type: ["One clean sans family from the brand's own font when they have one, otherwise a neutral grotesk. Bold for the hero word, regular for labels, tight tracking.", "The hero word is huge, filling most of the width; supporting labels are small and sit at an edge, not centred.", "Words arrive by a sweep, type-on or blur-in, never a plain fade. Keep copy to a few words per beat.", "Colour comes from the brand: one accent, plus a deep neutral and a pale neutral. Ask for the brand colours; if none exist, pick one accent from their logo or product and tell them which.", "Data shown (numbers, names, specs) must be real and readable, supplied by the person. Never invent figures."],
    motion: ["Light or motion reveal: the opening mark appears small, then the name sweeps in with a streak or blur and sharpens. Use a glow only in the brand's accent, and only if it suits the brand.", "Construction: show how something is made or organised by assembling it from parts (outlines, grid tiles, icons resolving from blur into place). Build from the person's own icons, shapes and words.", "Wipe transition: coloured and neutral panels slide across fast to change fields. Use the brand's accent and neutrals.", "Proof beat: the person's real product, screen or number enters with motion (a device or card flying in, a figure counting up), lands level, and holds long enough to read. Use their screenshots or recordings, not a drawn imitation.", "Call to action: the brand name or mark becomes one clear action (the CTA the person gives you) in a pill, card or line; ambient shapes in the brand colour may drift in and out. Hold briefly, then fade to an empty field.", "Entrances ease out fast and settle in 0.2 to 0.4 s. Stagger groups by about 0.05 to 0.1 s per item.", "On footage (UGC, talking head): the person stays the main picture and the style supplies what is around them: cards for products and numbers, one hero word for a line that turns, a wipe or a 0.5 s punch cut at section changes, and the closing action. Never cover the face. Their pauses, fillers and retakes come out."],
    sound: ["Tight and cinematic: a low hit on the reveal and at section changes, light whooshes on wipes, small ticks for typing and items landing.", "Hits fall on cuts. If there is music, it has a driving pulse; ask the person for a track they may use, or make a simple synthesized bed and say so.", "A soft tail or silence on the last beat."],
    effects: [],
    captionStyles: [],
    runningCaptions: false,
  },
}];

const SHIPPED = fileURLToPath(new URL('../../styles', import.meta.url));
// Updating an npm package replaces its folder, so styles cloned from an installed package are kept in the home folder.
const STYLES = /[\\/]node_modules[\\/]/.test(SHIPPED) ? join(homedir(), '.openvibecut', 'styles') : SHIPPED;
/** Cloned styles live here. RV_STYLES points tests somewhere else. */
export const stylesDir = () => process.env.RV_STYLES || STYLES;
export const folder = (id: string) => {
  if (!/^[a-z0-9-]{1,40}$/.test(id)) throw new Error('no such style');
  return join(stylesDir(), id);
};
const video = (f: string) => /\.(mp4|mov|webm|m4v|mkv)$/i.test(f);

async function save(style: Style) {
  const file = join(folder(style.id), 'style.json');
  await writeFile(`${file}.part`, JSON.stringify(style, null, 2));
  await rename(`${file}.part`, file);
}

export async function read(id: string): Promise<Style> {
  const built = PRESETS.find((s) => s.id === id);
  if (built) return built;
  const style = JSON.parse(await readFile(join(folder(id), 'style.json'), 'utf8')) as Style;
  // What an agent wrote is brought into range like anything else from outside. A half-written file reads as not there yet.
  const written = await readFile(join(folder(id), 'recipe.json'), 'utf8').then((t) => JSON.parse(t) as Record<string, unknown>).catch(() => null);
  const captions = written?.captions ?? style.captions;
  return { ...style, id, recipe: written ? cleanRecipe(written) : null, captions: captions ? cleanLook({ style: captions }).style : null };
}

/** Jobs running in this process. A saved "measuring" without one means the app was closed part way. */
const running = new Set<string>();

/** The footage that shows a style: its sample edit (preview.mp4), or else the first video it was learned from. Neither is committed. */
export async function previewFile(id: string) {
  const dir = folder(id), made = join(dir, 'preview.mp4');
  if (existsSync(made)) return made;
  const first = (await readdir(join(dir, 'videos')).catch(() => [])).filter(video).sort()[0];
  return first ? join(dir, 'videos', first) : undefined;
}
export const shown = (all: Style[]) => Promise.all(all.map(async (s) => {
  const sample = await readFile(join(folder(s.id), 'preview.json'), 'utf8').then(JSON.parse).catch(() => undefined);
  return { ...s, preview: !!(await previewFile(s.id)), ...(Array.isArray(sample?.marks) && sample.length > 0 && { sample }) };
}));

export async function list(home: string): Promise<Style[]> {
  // Built-in folders hold no style.json: they are listed from PRESETS.
  const ids = await readdir(stylesDir()).catch(() => []);
  const found = await Promise.all(ids.filter((id) => !PRESETS.some((p) => p.id === id)).map((id) => read(id).catch(() => null)));
  return found.filter((s) => s !== null).map((s) => (['fetching', 'measuring'].includes(s.status) && !running.has(join(home, s.id)) ? { ...s, status: 'failed' as const, error: 'it was interrupted: remove it and start again' } : s)).sort((a, b) => b.made - a.made);
}

export async function create(home: string, name: string, source: string, kind: Kind = 'ugc'): Promise<Style> {
  const label = name.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40);
  if (!label) throw new Error('give the style a name');
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'style';
  let id = base;
  for (let i = 2; existsSync(join(stylesDir(), id)) || PRESETS.some((p) => p.id === id); i++) id = `${base}-${i}`;
  await mkdir(join(folder(id), 'videos'), { recursive: true });
  const style: Style = { id, name: label, kind, source, made: Date.now(), status: 'fetching', progress: 'Waiting for videos' };
  await save(style);
  running.add(join(home, id));
  return style;
}

export async function remove(home: string, id: string) {
  if (PRESETS.some((p) => p.id === id)) throw new Error('built-in styles stay');
  await rm(folder(id), { recursive: true, force: true });
  running.delete(join(home, id));
}

/** Several links, one a line or spaced: reels, shorts or a channel. */
export function links(text: string) {
  const found = splitLinks(text);
  if (found.length > MOST) throw new Error(`paste up to ${MOST} links`);
  if (found.length > 1 && found.some(profileOf)) throw new Error('paste one profile link, or up to 10 reel links');
  return found.map(channel);
}

/** Only the places short videos are posted, and never anything the downloader could read as an option. */
export function channel(link: string) {
  let url: URL;
  try { url = new URL(link.trim()); } catch { throw new Error('paste the full link to the creator\'s page, starting with https://'); }
  const host = url.hostname.replace(/^(www|m)\./, '');
  if (url.protocol !== 'https:' || !['youtube.com', 'youtu.be', 'tiktok.com', 'instagram.com'].includes(host)) throw new Error('use a YouTube, TikTok or Instagram link');
  if (host === 'instagram.com' && !profileOf(url.href) && !/^\/([\w.]+\/)?(reel|reels|p|tv)\/[\w-]+/.test(url.pathname)) throw new Error('paste an Instagram profile link or reel links');
  // A YouTube channel's front page lists tabs, not videos.
  if (host === 'youtube.com' && /^\/(@[^/]+|(c|channel|user)\/[^/]+)\/?$/.test(url.pathname)) url.pathname = `${url.pathname.replace(/\/$/, '')}/shorts`;
  return url.href;
}

export function downloader(): string | null {
  const names = process.env.RV_YTDLP ? [process.env.RV_YTDLP] : [ownDownloader(), ...(process.env.PATH ?? '').split(delimiter).map((d) => join(d, 'yt-dlp'))];
  return names.find((p) => p && existsSync(p)) ?? null;
}

export const downloadArgs = (urls: string[], into: string, cookies?: string) => [
  ...(cookies ? ['--cookies', cookies] : []),
  '--ignore-config', '--no-warnings', '--ignore-errors', '--playlist-end', String(MOST), '--max-downloads', String(MOST), '--max-filesize', '200M', '--match-filter', 'duration <=? 300',
  '-f', 'bv*[height<=1280]+ba/b[height<=1280]/b', '--merge-output-format', 'mp4', '--ffmpeg-location', FFMPEG, '-o', join(into, '%(autonumber)02d.%(ext)s'), '--', ...urls,
];

async function download(urls: string[], into: string, cookies?: string) {
  const tool = downloader();
  if (!tool) throw new Error('to fetch from a link, get the downloader on the Styles page first, or add the video files yourself');
  // It exits with an error when it stops at the limit or one video fails, so what arrived is what counts.
  const failure = await run(tool, downloadArgs(urls, into, cookies)).then(() => '', (e: Error) => e.message);
  if (!(await readdir(into)).some(video)) throw new Error(`nothing could be downloaded. Some videos need a sign-in or are private: save them yourself and add the files. ${failure.slice(0, 200)}`);
}

/** What the page shows while a style is being learned: each video as it arrives, with what was measured in it. */
export async function study(id: string) {
  const dir = folder(id), style = { ...await read(id), preview: !!(await previewFile(id)) };
  const files = style.builtin ? [] : (await readdir(join(dir, 'videos')).catch(() => [])).filter(video).sort().slice(0, MOST);
  const measured = await readFile(join(dir, 'measured.json'), 'utf8').then((t) => JSON.parse(t) as Measured[]).catch(() => []);
  return {
    style,
    /** How many videos are on their way, so the page can show a place for each before it arrives. */
    expected: Math.min(MOST, Math.max(style.total ?? 0, files.length)),
    videos: files.map((file) => {
      const m = measured.find((x) => x.file.endsWith(file));
      return { file, seconds: m?.seconds, cuts: m?.cutCount, shot: m ? +(m.seconds / Math.max(1, m.shots.length)).toFixed(1) : undefined };
    }),
  };
}

/** One of a style's own videos or a still from it, for showing on this computer only. */
export async function media(id: string, file: string, still: boolean) {
  if (!/^\d{2}\.\w{3,4}$/.test(file) || !video(file)) return null;
  const dir = folder(id), from = join(dir, 'videos', file);
  if (!existsSync(from)) return null;
  if (!still) return from;
  const to = join(dir, 'stills', `${file}.jpg`);
  if (!existsSync(to)) {
    await mkdir(join(dir, 'stills'), { recursive: true });
    await run(FFMPEG, ['-v', 'error', '-y', '-ss', '1', '-i', from, '-frames:v', '1', '-vf', 'scale=360:-2', to]).catch(() => {});
  }
  return existsSync(to) ? to : null;
}

/** Fetches the videos if a link was given, then measures each. Progress is saved as it goes. */
export async function build(home: string, id: string, get = download, measure = measureVideo, profile = reels) {
  const dir = folder(id), videos = join(dir, 'videos');
  let style = await read(id);
  const note = async (change: Partial<Style>) => { style = { ...style, ...change }; await save(style); };
  try {
    if (style.source) {
      let wanted = links(style.source), cookies: string | undefined;
      const account = wanted.length === 1 ? profileOf(wanted[0]) : null;
      if (account) {
        // The downloader is checked before asking anyone to sign in.
        if (get === download && !downloader()) throw new Error('get the downloader on the Styles page first, or add the video files yourself');
        let saying = Promise.resolve();
        ({ links: wanted, cookies } = await profile(home, account, MOST, (progress) => { saying = saying.then(() => note({ progress })); }));
        await saying;
      }
      await note({ progress: `Fetching up to ${MOST} videos`, total: wanted.length });
      try { await get(wanted, videos, cookies); } finally { if (cookies) await rm(cookies, { force: true }); }
    }
    const files = (await readdir(videos)).filter(video).sort().slice(0, MOST);
    if (!files.length) throw new Error('add at least one video');
    await mkdir(join(dir, 'sheets'), { recursive: true });
    await note({ total: files.length, done: 0 });
    const measured: Measured[] = [];
    for (const [i, file] of files.entries()) {
      await note({ status: 'measuring', progress: `Measuring video ${i + 1} of ${files.length}`, done: i });
      // One unreadable file does not spoil the rest.
      await measure(join(videos, file), join(dir, 'sheets', `${file.replace(/\.\w+$/, '')}.jpg`)).then((m) => measured.push({ ...m, file }), () => {});
      // Saved as it goes, so the page can show each video's numbers while the next is read.
      await writeFile(join(dir, 'measured.json'), JSON.stringify(measured, null, 2));
    }
    if (!measured.length) throw new Error('none of those videos could be read');
    await note({ status: 'ready', progress: '', done: files.length, habits: habits(measured) });
    await queueStudy(home, style, dir);
  } catch (error) {
    await note({ status: 'failed', progress: '', error: (error as Error).message.slice(0, 400) }).catch(() => {});
  } finally { running.delete(join(home, id)); }
}

const between = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** The cut settings a style asks for. */
export function cutSettings(base: CaptionSettings, style: Style): CaptionSettings {
  const h = style.habits;
  if (!h) return base;
  return {
    ...base,
    ...(style.captions && { style: style.captions, template: '' }),
    cuts: {
      ...base.cuts,
      gap: between(+h.cuts.pause.toFixed(2) || base.cuts.gap, 0.15, 0.8),
      punch: h.camera.punch >= 0.6 ? 'every' : h.camera.punch >= 0.2 ? 'alternate' : 'off',
      punchScale: between(h.camera.punchScale, 1.05, 1.7),
    },
  };
}

/** The style a project was created in, if it still exists. */
export async function projectStyle(root: string): Promise<Style | undefined> {
  const saved = await readFile(join(root, 'production/style.json'), 'utf8').then((t) => JSON.parse(t) as { id?: unknown }).catch(() => null);
  return saved?.id ? read(String(saved.id)).catch(() => undefined) : undefined;
}

/** The longest a shot is left running before it is split. */
export const longest = (style: Style) => between((style.habits?.cuts.shot ?? 1.8) * 1.8, 1.6, 8);

/** One frame from the first of their videos, kept as the style's picture. */
export async function poster(id: string) {
  const dir = folder(id), file = join(dir, 'poster.jpg');
  if (existsSync(file)) return file;
  const first = (await readdir(join(dir, 'videos')).catch(() => [])).sort()[0];
  if (!first) return null;
  await run(FFMPEG, ['-v', 'error', '-y', '-ss', '1', '-i', join(dir, 'videos', first), '-frames:v', '1', '-vf', 'scale=360:-2', file]).catch(() => {});
  return existsSync(file) ? file : null;
}

/** Seconds between graphics: a quieter style shows fewer. */
const apart = (style: Style) => between((style.habits?.cuts.shot ?? 3) * 1.8, 2.5, 8);

/** Graphics, b-roll, camera moves and sound on a freshly cut take, chosen by what is said and paced by the style. */
export async function dress(root: string, style: Style, shots: Shot[], home?: string, own: Item[] = []) {
  const h = style.habits;
  // A guide is applied by the agent, who reads the script and asks first.
  if (!h || style.guide) return { moves: 0, effects: 0, graphics: 0, broll: 0 };
  const file = join(root, 'compositions/cut.html'), index = join(root, 'index.html');
  let cut = await readFile(file, 'utf8');
  const heavy = shots.map((s) => weight(s.words.map((w) => w.text).join(' ')));
  const taken = new Set<number>();
  let moves = 0;
  // Rarest first, so the strongest lines get the strongest moves.
  for (const move of (['shake', 'zoom', 'pull', 'push'] as const).slice().sort((a, b) => h.camera[a] - h.camera[b])) {
    for (const i of choose(shots.length, h.camera[move], taken, move === 'shake' || move === 'zoom' ? heavy : [])) { cut = setMove(cut, shots[i].id, move === 'pull' && style.theme === 'receipts' ? 'snap' : move); moves++; }
  }
  await writeFile(file, cut);

  const shown = graphics(shots, apart(style));
  await addMotion(root, shown, style.theme);
  // A white screen must not sit under a white graphic.
  const open = style.theme === 'halo' ? shots.map((s) => (shown.some((g) => Math.min(g.at + g.length, s.from + s.length) - Math.max(g.at, s.from) > 0.35) ? { ...s, length: 0 } : s)) : shots;
  const covered = await placeBroll(root, home, open, own, style.theme);

  let page = await readFile(index, 'utf8'), effects = 0;
  const heard: number[] = [];
  const add = async (kind: string, at: number, volume: number) => {
    if (heard.some((t) => Math.abs(t - at) < 0.5)) return;
    page = (await placeSound(root, page, kind, Math.max(0, +at.toFixed(2)), volume)).source;
    heard.push(at); effects++;
  };
  if (h.sound.effects > 0) {
    // What appears is heard first; then cuts get their whooshes at the style's rate.
    for (const g of shown) await add(g.kind === 'stat' ? (g.mood === 'down' ? 'boom' : 'ding') : g.kind === 'heading' ? 'boom' : 'pop', g.at + 0.05, 0.45);
    for (const i of choose(shots.length, h.sound.effects, new Set())) await add('whoosh', shots[i].from - 0.2, 0.4);
  }
  await writeFile(index, page);
  await mkdir(join(root, 'production'), { recursive: true });
  await writeFile(join(root, 'production/style.md'), `# Edited in the style “${style.name}”\n\n${style.builtin ? 'A built-in style.' : `Measured over ${h.videos} videos.`}\n\n- Shots about ${h.cuts.shot} s, ${h.cuts.perMinute} cuts a minute, first cut at ${h.cuts.hook} s.\n- Punch-ins on ${Math.round(h.camera.punch * 100)}% of cuts at ${h.camera.punchScale}x. Zoom ${Math.round(h.camera.zoom * 100)}%, push ${Math.round(h.camera.push * 100)}%, shake ${Math.round(h.camera.shake * 100)}% of shots.\n- A sound on ${Math.round(h.sound.effects * 100)}% of cuts. ${h.sound.music ? 'Music runs underneath: ask the person for a track they may use.' : 'No music bed.'}\n- Added: ${shown.length} graphics, ${covered.length} b-roll.\n${style.recipe ? `\n${describeRecipe(style.recipe)}` : ''}`);
  return { moves, effects, graphics: shown.length, broll: covered.length };
}
