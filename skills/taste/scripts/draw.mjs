// Deals art directions for a video. Invented from nothing, a look comes out as the category default.
// node draw.mjs --brief "..."            three directions to choose from
// node draw.mjs --direction <id>         the full sheet for one
import { parseArgs } from 'node:util';

const DIRECTIONS = [
  ['wordmark', 'The name is the picture', 'Inter 700, huge, tight', 'one flat brand field, ink, no accent', 'name runs edge to edge, footage in a window or behind', 'letters arrive as one block; hard cuts'],
  ['big-number', 'One real figure carries the video', 'Anton for the figure, small Inter beside it', 'near-black or bone ground, one accent on the figure', 'figure fills the width, its meaning tucked against it', 'figure counts up once, then holds'],
  ['receipt', 'The proof is a printed thing from their world', 'Helvetica light and bold', 'paper ground, black ink, one stamp colour', 'ticket, label or menu filling the frame', 'it prints or slides in line by line'],
  ['macro', 'One object, far too close', 'small quiet Inter', 'taken from the object', 'full-bleed crop, a few words in the calm corner', 'slow continuous push'],
  ['split', 'Before against after', 'Inter 300 over 700', 'muted left, full colour right', 'two hard halves, same framing in both', 'the dividing edge sweeps once'],
  ['behind', 'A huge word sits behind the speaker', 'Inter 800 or Anton', 'from the footage, one accent', 'word across the upper third, subject in front', 'word wipes in on the line that earns it'],
  ['screen', 'Their real screen is the stage', 'Inter', 'neutral ground, ink from the interface', 'large crop of the real interface, speaker small in a corner', 'camera moves from one detail to the next'],
  ['editorial', 'A magazine spread', 'Instrument Serif for one line, Inter for the rest', 'stone ground, deep ink', 'large picture, headline on a shared left edge', 'calm cuts, one slow drift'],
  ['poster', 'Flat loud fields, one per chapter', 'Anton or Inter 800 caps', 'two or three saturated flats, never violet', 'type as large as the field allows', 'field changes on the cut, type snaps in'],
  ['route', 'A path the story travels', 'Inter', 'ground, ink, one accent for the path', 'one continuous canvas, stops along it', 'camera travels stop to stop'],
  ['objects', 'The things themselves, arranged', 'small Inter labels set beside each', 'one flat ground', 'cut-outs placed with real scale differences', 'each lands as it is named'],
  ['two-tone', 'Black and white until the point', 'Helvetica bold', 'black, white, one colour held back for the payoff', 'stark, wide margins, one line at a time', 'hard cuts on speech, colour arrives once'],
];
const sheet = ([id, idea, type, colour, layout, motion]) => `${id}: ${idea}\n  type    ${type}\n  colour  ${colour}\n  layout  ${layout}\n  motion  ${motion}`;

const { values } = parseArgs({ options: { brief: { type: 'string' }, direction: { type: 'string' } } });
if (values.direction) {
  const found = DIRECTIONS.find((d) => d[0] === values.direction);
  if (!found) { console.error(`no direction "${values.direction}". One of: ${DIRECTIONS.map((d) => d[0]).join(', ')}`); process.exit(1); }
  console.log(`${sheet(found)}\n\nBrand, saved style and the person's words override this sheet. Write the idea sentence before building.`);
} else {
  const left = [...DIRECTIONS];
  const dealt = [0, 1, 2].map(() => left.splice(Math.floor(Math.random() * left.length), 1)[0]);
  console.log(`${values.brief ? `For: ${values.brief}\n\n` : ''}${dealt.map(sheet).join('\n\n')}\n\nTake the one that can carry something only this person has, then: draw.mjs --direction <id>`);
}
