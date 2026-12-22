// What each caption style looks like and when an editor should reach for it.
// Read by the editor, the server and the agent; the drawing itself is in styles.js.
import './styles.js';

export interface CaptionStyle { id: string; name: string; /** Follows the voice word by word and takes any number of words. */ flow?: boolean; own?: boolean; lines?: { sample: string }[] }
interface Renderer {
  styles: CaptionStyle[]; everyday: CaptionStyle[]; motions: [string, string][]; has(id: string): boolean; split(id: string, text: string): string[];
  files: { family: string; weight: string; style: string; pkg: string; file: string }[];
  draw(g: CanvasRenderingContext2D, id: string, w: number, h: number, t: number, text: string | string[] | null, options?: { duration?: number; at?: [number, number]; size?: number; motion?: string; heard?: number[]; dark?: boolean; leading?: number; colour?: string; gradient?: string }): void;
}
export const RVCAP = (globalThis as unknown as { RVCAP: Renderer }).RVCAP;
export const ALL: CaptionStyle[] = [...RVCAP.everyday, ...RVCAP.styles];
export const isStyle = (id: unknown): id is string => typeof id === 'string' && ALL.some((s) => s.id === id);
export const isMotion = (id: unknown): id is string => typeof id === 'string' && RVCAP.motions.some(([m]) => m === id);

/** Fonts a person can give a caption's key words. */
export const FONT_CHOICES: [string, string][] = [['', 'Style’s font'], ['sans700', 'Inter'], ['serif', 'Instrument Serif'], ['playfair', 'Playfair Display'], ['tempting', 'Tempting'], ['druk', 'Druk Wide'], ['cond', 'Anton'], ['geo800', 'Montserrat'], ['helveticaBold', 'Helvetica'], ['pen', 'Caveat'], ['script', 'Playlist'], ['horror', 'Aftersick']];

/** [what it looks like, when to use it] */
export const ABOUT: Record<string, [string, string]> = {
  'style-2': ['Small close-set white words; a marked word turns large and heavy', 'Confident talking head, advice, founder and business videos'],
  'neon-serif': ['Small white words around one italic serif word in a glowing lime gradient, each arriving as it is said', 'Editor’s Cut: everyday key lines'],
  'neon-select': ['Neon serif inside a design-tool selection: guides run off the frame, handles at the corners, the frame darkens below', 'Editor’s Cut: the word that names or defines the topic'],
  'neon-number': ['A heavy italic number in glowing lime that counts up to the value said, with small words around it', 'Editor’s Cut: any number, price, count or result the speaker says'],
  'trail-strip': ['Ink words on torn paper strips that wipe in as they are said', 'Paper Trail: everyday key lines'],
  'trail-circle': ['Paper strips with the key word circled in blue pen', 'Paper Trail: the one word the whole line is about'],
  'trail-stamp': ['A paper strip over a word rubber-stamped in red', 'Paper Trail: a no, a problem or a verdict'],
  'trail-receipt': ['A receipt that feeds out item by item as each is said, ticked off in pen. Write "title | item | item | item | item | item"', 'Paper Trail: a list of costs, parts, steps or reasons'],
  'lime-glow': ['Small white words flush with one huge glowing lime word, each arriving as it is said', 'Afterglow: hooks and key lines of a talking head'],
  'lime-glow-fill': ['Lime glow where the big words fill from white to lime as they are said', 'Afterglow: the payoff or a line said slowly'],
  'inter-stack': ['A quiet line over one huge heavy line, set very close', 'A hook, a point title or the payoff'],
  'style-3': ['Small condensed white words, low and plain', 'Reflective interviews, personal stories, essays'],
  'style-1': ['Small white words; a marked word becomes a large italic serif', 'Cinematic talking head, premium creator videos'],
  modern: ['White sentence-case words with a soft shadow', 'Any ordinary talking video; the default'],
  'modern-card': ['Dark words on a white card', 'Clean explainers and busy backgrounds'],
  highlight: ['The word being said stands out, in the highlight colour the person chooses', 'Energetic talking head, the common short-form look'],
  box: ['Small white words in a dark box, no movement', 'Calm explainers, news, proof-led videos'],
  clean: ['White bold with a soft shadow', 'Lifestyle and brand videos that should not shout'],
  'word-box': ['A coloured pill jumps behind the word being said', 'Fast lists and tips'],
  reveal: ['Words pop on one by one as they are said', 'Building suspense, storytelling'],
  soft: ['Thin words, dim until said', 'Reflective, emotional or premium speech'],
  'one-word': ['One huge word at a time', 'Very fast hooks and punchlines'],
  punch: ['Tall condensed capitals, current word green', 'Fitness, money, motivation'],
  editorial: ['Sans with the key word in a serif italic', 'Thoughtful creator or fashion content'],
  glow: ['White, the word being said glows blue', 'Tech and night-time footage'],
  fill: ['Words that fill with pink as they are said', 'Beauty, playful, music'],
  typewriter: ['Letters type on in time with the voice', 'Quotes, messages, confessions'],
  subtitle: ['Small Helvetica along the bottom', 'Interviews, long form, cinematic footage'],
  neue: ['Helvetica Neue Bold, set tight; the word being said turns yellow and lifts', 'Podcast and interview clips, any modern short; the default for clips'],
  'neue-caps': ['Helvetica Neue Bold capitals; the word being said turns green and lifts', 'Loud, fast clips: advice, money, motivation'],
  'neue-pill': ['Helvetica Neue Bold; a colour pill jumps behind the word being said', 'Tips, lists and explainers'],
  'neue-serif': ['Helvetica Neue with the key word in a large serif italic', 'Thoughtful, premium or emotional clips'],
  'neue-word': ['One Helvetica Neue capital word at a time, huge', 'Very fast hooks and punchlines'],
  'ice-signature': ['Ice-blue tall capitals over a white handwritten line', 'Opening question'],
  'ice-impact': ['Small sans line over a huge ice-blue italic word', 'Naming the topic'],
  'red-presets': ['Thin line, huge red italic word, thin line', 'A claim with one word that matters'],
  'violet-hours': ['Light line over a violet bold line', 'A cost or a problem'],
  'select-box': ['A blue text selection sweeps over one white word', 'Pointing at one term'],
  'red-alert': ['Red italic capitals glowing over white capitals', 'A warning'],
  'green-grow': ['Small caps over a huge glossy green word', 'Growth, money, results'],
  'drag-orange': ['White bold, orange hand lettering, white bold', 'Playful how-to'],
  'super-smooth': ['Huge white word overlapped by a blue serif italic', 'Praising a quality'],
  'hook-red': ['Red condensed headline, three small words spread under it', 'The hook'],
  'violet-editing': ['Thin line, violet capitals, thin word', 'Naming a style or subject'],
  'yellow-better': ['Small white word over a huge yellow marker word', 'A payoff or improvement'],
  'dream-script': ['Blue script over a heavy white line', 'Hopes and goals'],
  'shine-blue': ['Blue bold with a band of light crossing', 'Introducing a feature'],
  flames: ['Orange to red italic with a warm glow', 'Something hot or urgent'],
  'neon-captions': ['Thin white over blue handwriting that glows', 'A soft reveal'],
  'easy-blue': ['White sans over blue marker', 'Reassurance'],
  'quote-glow': ['Glowing white over a blue serif in quotes', 'Asking for a comment keyword'],
  'ignored-blue': ['Thin line, huge blue word, thin line', 'A pain point'],
  'trending-pink': ['White over pink brush lettering', 'Trends, beauty'],
  'lime-stack': ['Rounded italic over lime bold', 'Friendly announcements'],
  'dashed-select': ['A pointer drags a dashed red box around thin words', 'Highlighting a setting or term'],
  'new-styles': ['Huge white word, gold brush across it', 'Something new'],
  money: ['Small line over a green italic word with outlined dollar signs', 'Money talk'],
  'super-gold': ['Huge white word, gold brush over it', 'Big enthusiasm'],
  'shine-green': ['One huge glowing green word with a shine', 'A single win'],
  'content-violet': ['White line, violet capitals, white line', 'Calling out an audience'],
  'big-number': ['A giant blue number beside two small lines', 'A number: "3 seconds", "5 tips"'],
  'clean-yellow': ['White condensed capitals over yellow hand lettering', 'Section titles'],
  'clean-gold': ['Small line, gold capitals, small line', 'Section titles'],
  'editorial-gold': ['Gold serif italic with small words spread under', 'Elegant statement'],
  'strike-red': ['White words struck through in red', 'Naming a mistake or myth'],
  'fancy-gold': ['White capitals with gold script across', 'Glamour, events'],
  scary: ['Red horror lettering over white', 'Fear, mistakes, true crime'],
  'super-glow': ['Huge glowing red word between thin lines', 'Peak emphasis'],
  premium: ['One gold serif italic word', 'Luxury'],
  metallic: ['Silver serif italic', 'Luxury, quiet reveal'],
  'ivy-switzer': ['Small Switzer over a large IvyPresto italic', 'Elegant reveal'],
  'shadows-tempting': ['Handwriting over flowing script', 'Personal note'],
  'inter-playfair': ['Inter over Playfair Display italic', 'Cinematic hook or payoff'],
  'inter-instrument': ['Inter over Instrument Serif italic', 'Modern creator statement'],
  'mea-culpa': ['One word in fine calligraphy', 'Beauty, weddings'],
  'druk-anton': ['Very wide capitals over condensed capitals', 'A loud command'],
  playlist: ['Brush script', 'Vlog titles'],
  aftersick: ['Rough horror capitals', 'Shock'],
  helvetica: ['Thin Helvetica over bold Helvetica', 'Plain, confident statement'],
  'white-gold': ['Small white Inter over a large glowing gold Inter line', 'The main headline look: premium talking head'],
  'gold-script': ['Small white Inter over a glowing gold Tempting script word', 'One or two key words in a video, no more'],
};

const entry = (s: CaptionStyle) => `- ${s.id}: ${ABOUT[s.id]?.[0] ?? s.name}. Use: ${ABOUT[s.id]?.[1] ?? 'where it suits'}${s.lines && s.lines.length > 1 ? ` (${s.lines.length} lines)` : ''}`;
/** The whole library in words, for the agent. */
export const library = () => `### Everyday styles (the whole video; follow the voice word by word)
${RVCAP.everyday.map(entry).join('\n')}

### Headline styles (a few chosen moments; 1 to 6 words, "|" sets the line breaks)
${RVCAP.styles.map(entry).join('\n')}

### Animations (any style; leave empty for the style's own)
${RVCAP.motions.filter(([id]) => id).map(([id, name]) => `${id} (${name.toLowerCase()})`).join(', ')}`;
