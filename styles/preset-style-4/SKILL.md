---
name: style-4
description: The built-in "Product Drop" motion graphics style. A professional method for fast, premium brand, product and launch videos built from layers (no footage needed). Read when a motion graphics video is to be made in Product Drop.
---

# Product Drop: the motion graphics method

This style is for **motion graphics**: videos built from shapes, type, icons, the person's own screens and logos, and animation. (UGC and talking-head footage have their own styles; do not use this one to edit footage.)

A style is a skill to adapt, not a layout to fill. It fixes the **structure, tempo, motion language and quality bar**. Everything the viewer sees (colours, objects, words, logos, screens, numbers, the call to action) comes from the brand, assets and details the person provides. It was learned from one reference clip; that clip's scenes, words and colours are never reused.

Companion skills in this repo, read the ones a beat needs (paths from the OpenVibeCut folder): `skills/motion/motion-art-direction`, `animation-principles`, `kinetic-typography`, `logo-animation`, `color-motion`, `shot-composition`, `motion-background`, `chart-animation`, `animated-infographic`, `beat-sync-editing`, `soundtrack`. Use HyperFrames for building and rendering.

---

## 0. Meaning before shape

Every object, icon and move on screen is chosen for what the beat means, never because a word sounds or looks like
something. The person's own product, screens and logo beat anything drawn. Write each beat's job and its device,
with `why:`, in `production/direction.md` before building.

## 1. Intake (do this before any design)

Run `context .` and read the brief, `motion-brief.json` and `references/`. Then ask, one question at a time, each tied to a named beat, with a recommended answer first:

1. **Goal and viewer.** Who watches, where (feed, site, event screen), what should they do after? This sets length, format and the call to action.
2. **Brand kit.** Logo file, brand colours (hex), font, voice. Without a kit: pick one accent from the logo or product, say which, and offer alternatives.
3. **Proof.** Real product screens or recordings, real numbers, real quotes. Never invent figures, logos, UI or claims, and never present a drawn lookalike as the original.
4. **The call to action.** The exact words and where it leads.
5. **Sound.** A licensed track they own, or a simple synthesized bed. Ask; do not download music.

If they do not answer, make the safest honest choice, mark it as a stand-in in `production/assets.md`, and keep going.

## 2. Direction (one page, `production/direction.md`)

Write these decisions once; every beat obeys them.

| Decision | Rule |
|---|---|
| Motion language | One signature entrance (for example "sweep and settle") used for 80% of arrivals; one exit; one transition family. |
| Palette | 60% neutral field, 30% second neutral, 10% accent. One accent only. Two fields (deep and pale) that alternate. |
| Type | One family. Three sizes only: hero, label, micro. |
| Grid | 12 columns, outer margin 6% of width, baseline 8 px at 1080p. Hero word fills 60 to 90% of the width. |
| Tempo | BPM and a beat grid (see 4). All cuts and hits land on the grid. |
| Camera | Slow push or drift on held objects; zoom only to reveal detail. |

## 3. Beats: plan the video as roles, not scenes

Each beat has one job and one idea. Write `production/storyboard.md` with exact on-screen copy, the objects, the motion, the sound cue, and start/end times for every beat.

| Beat | Job | Share of runtime | What it shows |
|---|---|---|---|
| Open | earn attention without a title | 8 to 12% | one small mark or element, then light or motion |
| Reveal | the name or the promise | 8 to 15% | the hero word, sharp, large, one line |
| Build | how it works or is made | 25 to 40% | parts assembling, one thing at a time |
| Proof | the real thing | 15 to 25% | their product, screen or number, readable |
| Close | one action | 10 to 15% | the call to action, then a held tail |

- Not every video needs every beat. A 15 s ad is Open+Proof+Close. A 45 s launch adds Build.
- Vary beat lengths on purpose: mostly 1.5 to 3 s, one or two **punch beats** of about 0.5 s, at most one long beat of 4 to 5 s. A row of equal beats reads as a template.
- A launch reveals and demonstrates; an ad leads with the hook and proof; an explainer walks a workflow. The hook of an ad lands in the first 1.5 s.
- Alternate the deep and pale fields; never more than two beats in a row on one field.

## 4. Timing system

- Pick a tempo (110 to 130 BPM for calm premium, 140 to 175 for energetic). Beat length in seconds = 60 / BPM. Snap every cut, hit and wipe to a beat or half beat.
- Work in frames. At 30 fps one beat at 120 BPM is 15 frames. Write timings as seconds in the storyboard and convert in the build.
- Timeline at the same BPM across the whole piece. Change tempo only at a structural beat, never mid-beat.
- Hold time: every piece of copy stays readable for at least 0.5 s plus 0.1 s per word beyond three (a six-word line holds 0.8 s minimum after it settles).

## 5. Motion language (the numbers)

Entrances (arrive):
- Duration 0.25 to 0.4 s. Ease-out strong: `cubic-bezier(0.16, 1, 0.3, 1)` (expo-out) for most; `back.out(1.4)` only for small playful objects.
- Offset 24 to 60 px, or rotation 4 to 12 degrees, or blur 12 to 24 px resolving to 0. Combine at most two.
- Stagger groups 0.05 to 0.1 s per item, max 0.6 s total; start from the visual centre or reading order, not randomly.

Exits (leave): 0.15 to 0.25 s, ease-in, shorter than the entrance. Do not exit what the next beat covers.

Holds: nothing is frozen. During a hold, add a 1 to 3% drift or push over the full beat length so the frame breathes.

Transitions (choose one family for the whole video):
- **Panel wipe**: 2 to 3 full-height panels in accent and neutrals slide across in 0.35 to 0.5 s, cut hidden at the midpoint.
- **Push**: the outgoing beat is pushed off by the incoming one along one axis.
- **Match cut**: a shape in beat N becomes a different object in beat N+1 at the same position and size.
- **Light flash**: a 2 to 4 frame brightness spike on the beat for hard punch cuts.

Type motion: sweep-in with mask, type-on at 18 to 30 characters per second, or blur-in with a streak. Never a plain fade. Keep tracking tight (about -0.04em at hero sizes).

## 6. Typography and colour

- Type scale at 1080p wide: hero 200 to 320 px, label 36 to 52 px, micro 20 to 28 px. Scale with frame height for vertical or square.
- Hero is bold, labels regular. Max 1 line of hero, max 6 words on screen per beat.
- Safe area: keep text inside 90% width and 85% height; for vertical social formats keep 12% clear at top and 18% at the bottom for platform UI.
- Contrast at least 4.5:1 for labels, 7:1 for micro text. Check on the actual field colour.
- Accent glows and soft light are allowed only in the brand accent and only if they suit the brand. Gradients stay inside one hue family.

## 7. Building it (HyperFrames)

- Scenes live in `compositions/*.html`, wired into the root with `data-start`, `data-duration`; update the root duration; remove the empty starter scene.
- Every editable element has a stable id prefixed by its scene (`cut-reveal-title`), `class="clip"` when timed, and its text lives in the markup, not in script.
- Drawing depends only on timeline time. No timers, no `Math.random()`, use seeded values. Use local media and assets so scrubbing and rendering match the preview.
- Prefer built-in motion (`data-anim`, `data-keys`) over hand-written script. Use `effects .` and the registry blocks before hand-building a transition or overlay.
- Use the person's real assets: `assets/brand/`, their screenshots, their recordings. Crop and mask them; do not redraw them.
- Draft at 1920x1080, 30 fps; the final render follows the requested format (for example 4K and 60 fps are export settings).

## 8. Sound

- Spec: a low hit on the reveal and at structural beats, a light whoosh on each wipe or push, a soft tick for items landing or text typing, a riser (1 to 2 s) into the proof or close, a soft tail or silence on the last half second.
- Hits sit on the beat grid. Everything mixes to about -14 LUFS for social; music ducks 6 to 10 dB under any voice or hit.
- If there is no licensed music, a synthesized pulse and pad bed is fine; say it is synthesized. Never embed or imitate copyrighted music.
- Keep sound tied to something that happens on screen.

## 9. Quality bar (review before you say done)

Render stills at every beat start, middle and end, and at every transition midpoint. Check:

1. Every beat has one idea and a job; no beat is decoration.
2. Cuts land on the beat grid; lengths vary; the pace has contrast, not one speed.
3. Nothing sits frozen for more than 0.5 s; entrances settle by 0.4 s.
4. Type is inside safe areas, readable for its full hold, no overlaps, no clipping.
5. One accent only; two fields alternate; contrast checks pass.
6. Every number, name, logo and screen is real and supplied or confirmed; stand-ins are flagged.
7. The call to action is the exact text the person gave, on screen long enough to read, then a held tail.
8. Lint passes (`npx hyperframes lint`), timings consistent, root duration matches the last beat.
9. Sound hits line up with visual events within one frame.

Fix, render again, and report in Chat what is ready, what is a stand-in and what you could not verify.

## 10. Versions and adaptation

- Aspect variants (16:9, 9:16, 1:1, 4:5): reflow, do not crop. Re-plan hero size, safe areas and the grid per format.
- Cut-downs: keep Open+Proof+Close for 15 s; add Reveal for 30 s; add Build for 45 to 60 s.
- Localisation: copy lives in markup, so text swaps do not touch timing; re-check hero width after translation.

## Never

- Reuse the reference clip's scenes, words, colours, icons or order.
- Use more than one accent colour, glass cards, drop-shadow stacks, or plain fades for entrances.
- Fill a beat with anything the person did not supply or confirm.
- Hold a frame still for long, or run every beat at the same length.
- Add effects that explain nothing: if a layer does not carry the idea, remove it.
