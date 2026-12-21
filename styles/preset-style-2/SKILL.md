---
name: style-2
description: The built-in "Soft Focus" editing style, premium depth for talking-head videos. Read when a video is to be edited in Soft Focus.
---

# Soft Focus: premium depth

A guide, not a template. The sample on the Styles page is one video edited this way. Take the look and the way of
deciding from here; take the scenes, timing and words from this video.

## Context first (before any graphic)

1. Run `brain . build` and read every sentence with what the screen shows while it is said; open the stills.
2. In `production/beats.md`, for each line: what it does (hook, list, turn, proof, feeling, payoff), what the
   speaker is holding or showing, and the one device it earns with `why:`. Most lines earn none.
3. **A word means its thing, not its shape.** A device is chosen for what the line means, never because a word
   sounds or looks like it. Something real in the frame beats any graphic: mark it or show it.
4. Never two devices at once, never invented figures, names or quotes.

## Before you build

1. Read the whole transcript. Look at stills across the footage: framing, headroom, light, what is in their hands.
2. Write `production/beats.md`: for each line, what the viewer sees, why, and what you need from the person.
3. Tell them the plan in a few lines, then ask for what you need, one question at a time, naming the line:
   clips (their own, or ones they have the right to use), screenshots, logos, product shots, real numbers,
   a picture of a room with nobody in it for the backdrop.
4. If they ask you to make something instead, say what you will make first. Never invent figures, quotes or reviews.

## The look

- **Depth.** The speaker sits in front of a room that is far out of focus, with a soft warm light from one side,
  darkened edges and a soft shadow behind them. Use the `depth-room` effect. Leave their real background alone
  when it already has depth and good light.
- **Colour.** Warm white `#F7F2E9` for type. Everything else comes from the footage. No accent colour is required.
- **Type.** Inter only. Letter spacing close, closer as type grows: about -0.07em at 100 px and above,
  -0.058em at 60–99 px, -0.045em below. Never widen it.
- **Hierarchy** is size and weight only: a small medium-weight line over one huge heavy line
  (caption style `inter-stack`). Never a gradient, glow, outline or box on letters.
- **Captions.** Style `style-2`: small, white, close. Mark one word only where the line turns; most get none.

## Choosing what the viewer sees

Pick by what the line is doing. Most lines need only the speaker.

| The line | Treatment |
|---|---|
| Hook or question | `depth-room` with `line` and `word` behind the head, slow push |
| Names a group, partnership, product or place they have a clip of | the clip in a rounded frame with margins, big word above, heads or the subject standing out of the top of the frame |
| Compares two things | split screen, one clip or crop each, one huge word on each half, a thin rule between |
| A numbered point | large thin numeral behind the head (`02`), the point's name heavy at the foot |
| A feeling, a story, a turn | stay on the speaker, or one clip full screen with a slow push and one line |
| Their app or site | their screenshots only (`screens`), never a drawn imitation |
| A number they said | `big-number`, or `before-after` for a change between two |

Ready effects first when one does the moment well; build your own graphic in `compositions/motion.html` when none
does. A graphic explains the line it sits on or it is left out. No glass cards.

## Using a supplied clip well

- One clip can give several shots: the wide, a crop of each person, a close crop of the hands or the product.
- Crop to 9:16 around what matters; do not let a crop run past about 2x, it turns soft.
- Match it to the room: slightly less saturation, a touch more contrast, the same warm white type over it.
- Leave any watermark or credit in the file alone. If a clip carries one or looks generated, tell the person and ask
  whether they may use it.

## Movement and sound

- Slow push by default; a punch of 1.1–1.2 on the line that matters; hold still under a title.
- Words rise a short way and settle, no bounce. Halves of a split arrive from opposite sides.
- Transitions only where the idea changes: `tr-zoom-in` into a clip, `tr-split-doors` into a comparison,
  `tr-whip` to a new point, `tr-flash` into the payoff.
- Sound: a whoosh on a change of scene, a low hit on a point title. Nothing on punch-ins or caption changes.

## Check before you finish

Stills at every scene: nothing over a face, no word cut off or hidden past reading behind a head, letter spacing
close, only Inter, no clip looking soft.

## B-roll

When a line is about something that can be seen (an activity, a place, a product, a process), recommend exactly
what to add and ask, one line at a time, naming the line, with a fallback:
`say . "ask: For '<the line>', a clip would show it. Add: <subject, angle, length> | I will add it (recommended) | Stay on me"`
Their footage is treated in this style's look (below). Never a stock clip presented as theirs.
Their clips sit framed in the soft room, split or full screen, as in "The look".
