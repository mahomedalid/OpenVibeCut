---
name: taste
description: Art direction for video, so an edit looks decided and not generated. Read before designing graphics, captions, colour, layout or motion, and when the person asks for taste, design, premium, or says it looks generic or AI-made.
---

# Taste

A video designed by a model tends to look like the average of every video it has seen: a centred headline, a small label above it, three icon cards, a soft gradient, everything fading up. Nothing is wrong and nothing was decided. This skill replaces those defaults with decisions.

Adapted for video from tasteskill v2 by Leonxlnx (MIT, see `LICENSE`).

## Who wins

1. What the person asked for.
2. Their chosen style, brand, fonts and colours, and edits they already made.
3. This skill.
4. Your habits.

If the person asks for something this skill advises against (violet, gradients, glass), do it, and do it well.

## How much to use

- **Small change** (fix a word, move a clip): apply the rules below to what you touch. No draw, no critique.
- **Full edit, redesign or motion video:** do the whole run.

## The run

### 1. Read the footage and the brief

Find out what is real: the subject, the viewer, the one thing they should do, the brand, and which pictures truly exist (clips, screenshots, product shots, logos). Never plan around a picture nobody has.

Then list the **inventory**: eight to twelve things that belong to this person and no competitor. Their words, numbers, objects, places, the constraint they live with, the screen they work in, the thing on the desk behind them. The idea comes from this list.

### 2. Write the argument

One line per beat: the claim, and what proves it on screen. A beat with no claim is cut. See `references/words.md`.

### 3. Deal a direction

```bash
node <skill>/scripts/draw.mjs --brief "<one line about the video>"
node <skill>/scripts/draw.mjs --direction <id>
```

It deals three looks. Take the one that can carry something from the inventory, not the most familiar, and note why in `production/beats.md`. Then follow its sheet and do not blend it with what you would have made anyway. Skip the draw when a saved style or brand already fixes the look.

### 4. Find the idea

Fill both blanks before building:

> In this video, **[something that belongs to the subject]** becomes **[the device the direction calls for]**.

**Competitor test:** put the nearest competitor in the sentence. If it still works, the idea belongs to the category. Find another.

Give the video **one memorable moment** built from the idea: the real number filling the frame, the product crossing behind the speaker, their own screen recording framed as the hero. One, not five.

### 5. Build

1. Words first: every line on screen written before any layout (`references/words.md`).
2. Type and colour as a small fixed set for the whole video (`references/type.md`, `references/colour.md`).
3. Key frames as still compositions that look finished without motion (`references/layout.md`).
4. Pictures, in order: theirs; a real screen capture of the thing; openly licensed pictures, only if they agree to the download; drawn in code from the subject; type and colour alone (`references/pictures.md`).
5. Motion last (`references/motion.md`).

### 6. Look

Run the project's `review` and `stills` commands. Open the stills and judge only what you see, using `references/critique.md`. Fix the top three problems and look again, three rounds at most.

### 7. Report

Say which direction and idea you used, what you fixed, what still falls short, which pictures are stand-ins, and the source and licence of anything downloaded.

## House rules

| Rule | Instead |
| --- | --- |
| One focal point per frame | Make the big thing bigger and remove the rest |
| Graphic headlines: two lines or fewer, about five words | Cut words before shrinking type |
| No small label above a headline, no pill badge | Put it in the headline or drop it |
| No 01 / 02 / 03, no monospace "tech" labels | Order by position, size and timing |
| No hairlines, outlined boxes, crop marks or decorative shapes | Space, a step in tone, a change of scale |
| No gradients, glows or glass by default | Flat colour or the real picture |
| No rows of identical icon cards, no emoji as icons | One composed picture, or words |
| No violet or cream-and-terracotta by default | Colour taken from the footage or brand |
| Two typefaces at most, usually one | The pairing on the direction sheet |
| Nothing over a face, a mouth or another line of text | Move it, or cut away |
| Nothing invented: reviews, numbers, logos, followers | Real proof, or none |

Removing ornament leaves space. Do not fill it with other ornament: fill it with scale, a real picture or a field of colour. A video with every tell removed and nothing put in its place is empty, which is its own tell. `references/tells.md` lists them.
