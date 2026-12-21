---
name: style-3
description: The built-in "Handwritten" editing style, paper and tall serif for reflective, emotional talk. Read when a video is to be edited in Handwritten.
---

# Handwritten: paper and type

A guide, not a template. The sample on the Styles page is one video edited this way. Another video gets other
graphics, other words and other timing. What carries over is the theme: warm film footage, off-white paper,
a tall serif for what is felt, a plain condensed face for what is said, and things arriving quietly.

## Context first (before any graphic)

1. Run `brain . build` and read every sentence with what the screen shows while it is said; open the stills.
2. In `production/beats.md`, for each line: what it does (hook, list, turn, proof, feeling, payoff), what the
   speaker is holding or showing, and the one device it earns with `why:`. Most lines earn none.
3. **A word means its thing, not its shape.** A device is chosen for what the line means, never because a word
   sounds or looks like it. Something real in the frame beats any graphic: mark it or show it.
4. Never two devices at once, never invented figures, names or quotes.

## Before you build

1. Read the whole transcript. Find the arc: the doubt or old belief, the turn, what they know now. Cut to that
   arc, in the order it was said. Never join words into something they did not say.
2. Look at stills: framing, light, angles, any burned-in text to crop away.
3. Write `production/beats.md`: for each line, what the viewer sees, why, and what you need from the person.
4. Tell them the plan in a few lines, then ask for what you need, one question at a time, naming the line:
   quiet footage that matches a line (hands writing, a walk, a window, a place they name), photos from the
   time they talk about, real titles or names to put on screen. Without it, the speaker carries the video.

## The look

- **Two worlds, cut between hard.** The speaker full screen, and the speaker small on off-white paper
  (`#DEDDD8`, darker at the edges). Fine horizontal lines lie over both. No crossfades between them.
- **Footage** a touch warm and dim: lifted blacks, soft saturation. Never glossy.
- **Type.** Instrument Serif, capitals, cream `#EFEADD`, tight, for the word a line turns on. Roboto Condensed
  for everything said: small, white on footage, ink `#2A2A27` on paper. No gradient, glow, outline or box.
- **Captions.** Style `style-3`. The paper effects and `serif-type` carry their own words (`says`, `line`), and
  captions step aside while they are on screen.

## How things arrive

Small words appear as they are spoken. The tall word types on letter by letter, starting when it is said.
A card grows from small; the player comes into focus; the torn strip wipes across, then a pen line draws
under it; checklist lines type out one at a time. Talking shots push in slowly. Nothing bounces.

## Choosing what the viewer sees

Pick by what the line is doing. Most lines need only the speaker and a slow push.

| The line | Treatment |
|---|---|
| The opening | `paper-band`, the line over the picture, then cut to full screen |
| The word it turns on (a fear, a cost, a name for the feeling) | full screen, `serif-type` |
| A question, a label, a thing they wanted | `paper-photo` with that word |
| Naming an idea, a book, a method | `paper-card`, the idea on the strip |
| Tests, steps or questions they give | `paper-player` with their own words as the checklist |
| An image they describe, with a matching clip from them | the clip full screen, `serif-type` or captions over it |
| The last line | `paper-shrink` |

Do not use a device twice in a row, and not every video uses all of them. When a line calls for something
none of these does (a letter, a diary page, a ticket, a dated photo), build it in `compositions/motion.html`
on the same paper, in the same two faces and ink, arriving the same quiet way. Never a glass card, a
coloured badge or an emoji.

Never invent titles, quotes, names or numbers for a card. A label of your own must be a plain summary of the line.

## Sound

The voice leads. A soft click as a tall word types, a quiet whoosh when a card or window arrives, one low hit
at most, on the hardest word. Music only if they give you a track they may use.

## Checks

- Every word on screen is said, or is a plain label of what is said.
- Tall words sit under the face, never across eyes or mouth, and fit with margins.
- Look at a still of every scene: nothing overlaps, crops a head or runs off the frame.

## B-roll

When a line is about something that can be seen (an activity, a place, a product, a process), recommend exactly
what to add and ask, one line at a time, naming the line, with a fallback:
`say . "ask: For '<the line>', a clip would show it. Add: <subject, angle, length> | I will add it (recommended) | Stay on me"`
Their footage is treated in this style's look (below). Never a stock clip presented as theirs.
Their clips play warm and dim, on paper (card, player, photo) or full screen.
