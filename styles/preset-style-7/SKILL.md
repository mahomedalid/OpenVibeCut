---
name: style-7
description: The built-in "Paper Trail" editing style, the speaker cut out onto a paper desk, words on torn strips, a receipt that feeds out as costs or steps are listed, rubber stamps and blue pen loops. Read when a video is to be edited in Paper Trail.
---

# Paper Trail: the design system

One idea: **every claim leaves a piece of paper.** A list becomes a receipt, a verdict gets stamped, the word the
line turns on gets circled in pen, and the speaker steps out of their room onto the desk where the paper lands.

A design system, not a template. It was learned from a documentary collage edit and turned toward a person talking to
camera. What carries over is the material (paper, ink, tape, pen) and the habit of making a sentence into an object.
The reference's scenes, pictures, people, logos and words are never reused.

Read with it: `skills/pro-editor/SKILL.md` (cutting, framing), the taste skill's motion rules, the HyperFrames skill
for building, and the media-use skill for cut-outs and pictures.

## 1. Context first (before any graphic)

1. Run `brain . build`. Read every sentence with what the screen shows while it is said; open every still.
2. In `production/beats.md` write, for each line: what it **does** (lists, judges, names, turns, pays off, connects),
   what is **in the frame**, the **one object** it earns (section 4) and `why:`. Most lines earn a paper strip and
   nothing else.
3. **A word means its thing.** A receipt is for things that are counted or listed, not for the word "pay".
4. **Real paper beats drawn paper.** Their invoice, screenshot, photo or note beats any graphic. Never invent prices,
   totals, names, dates, documents, logos or quotes. A receipt line with no price said has no price.
5. Never two objects at once; never the same object twice in a row.

## 2. Tokens

| Token | Value |
|---|---|
| Desk | cool paper `#DCDDD8` with multiplied grain; never cream |
| Ledger field | carbon-copy blue `#17214D` with grain: for the receipt and nothing decorative |
| Sheet | `#F3F3EF`, torn edges, one soft shadow (paper floats; flat things do not) |
| Ink | `#17181C` |
| Pen | `#2447E0`, hand-drawn, round ends: loops and ticks only |
| Stamp | `#C42B1C`: only for a no, a problem, a verdict |
| Type | Anton for the word that carries; Roboto Condensed 700 for everything else; Caveat 700 for one aside |
| Cut-out | white 7 px border on the sides and top, soft drop shadow, standing on the bottom edge |
| Motion | strips wipe left to right; stamps land in 0.22 s; the receipt feeds with expo-out; fields slide on power4-in-out |

## 3. Captions

| Style | Use it for | Write as |
|---|---|---|
| `trail-strip` | the everyday line | `lead-in | KEY WORDS` |
| `trail-circle` | the one word the whole thought is about. At most once every 10 s | `lead-in | KEY | aside` |
| `trail-stamp` | a no, a warning, a figure they reject | `lead-in | VERDICT` |
| `trail-receipt` | costs, parts, steps or reasons said one after another (up to five) | `title | item | item | item | item | item` |

Each word arrives as it is said; the word timing of a clip must match its words one for one. On the receipt, the title
is what is being broken down, in their words, and each item is what they said. Connecting words that are not on the
receipt go in a small strip below it.

## 4. Moves and what they are for

| Move | Use when the line… | Never when… |
|---|---|---|
| **Desk drop**: paper wipes down behind them, they stay as a cut-out | turns from the hook to the explanation | the cut-out edge is poor (busy hair, hands leaving frame): stay on the footage |
| **Step aside**: the cut-out shrinks to a corner | hands the page to a receipt or a picture of theirs | they are showing something in their hands |
| **Ledger**: carbon field slides up, `trail-receipt` | lists three or more things that add up | one or two things |
| **Stamp** | rejects, warns or corrects | praise or a plain fact |
| **Pen loop** | lands the point | every line |
| **Taped exhibit**: their photo or screenshot on a sheet, taped at two corners | points at something real | there is nothing real to tape |
| **Back to the room**: full footage, slow push | speaks to the viewer directly, and on the last line | |

## 5. Their pictures

**Recommend, then ask.** For a line a real document would prove, ask for that one thing, naming the line, with the
designed fallback:
`say . "ask: For 'products and disposables', a flat-lay photo of what one facial uses would be taped to the desk. Add: 1 photo from above, daylight | I will add it (recommended) | Keep the receipt only"`

**Found clips (Pinterest).** When they have nothing of their own, offer a search: `broll . --what "<subject>" --kind video|image` opens Pinterest in their browser; they pick, `broll . --add <pin link> --name "<what it shows>"` downloads it into the library and `assets/`. Only what they pick. On this style it goes on a taped sheet, never full screen.

## 6. Building

- Cut the take first, then make one cut-out of the whole cut: `npx hyperframes remove-background <take.mp4> -o assets/cutout.webm`.
  Play it over the paper with the same `data-media-start` as the timeline, muted; the voice stays on the take below.
- Look at a still of the cut-out before building on it. A torn-looking edge means stay on the footage.
- Thin still things (a mic stand, a chair arm) come out see-through. Add their shape back into the cut-out's alpha, or
  stay on the footage.
- Captions stay in the captions track. Scene layers hold paper and pictures, never spoken words.

## 7. Sound

Voice first. A paper swipe when the desk drops, a low thud under a stamp, a short printer tick per receipt item.
Nothing on ordinary strips.
