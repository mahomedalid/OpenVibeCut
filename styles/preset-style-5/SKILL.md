---
name: style-5
description: The built-in "Afterglow" editing style, neon-lime type sandwiches, red glass notifications and dark designed B-roll for punchy talking-head videos. Read when a video is to be edited in Afterglow.
---

# Afterglow: the design system

A design system, not a template. It was learned from one reference edit. What carries over is the language: the
type, the colours, how things move, and **what each device is for**. Which device goes on which line is decided by
what this speaker means at that moment and what is in the frame. The reference's own scenes, words and order are
never reused.

## 1. Context first (before any graphic)

1. Run `brain . build`, read every sentence with what the screen shows while it is said, and open the stills.
2. For each line write in `production/beats.md`: what the line *does* (hook, list, turn, proof, feeling, payoff),
   what the speaker is holding, pointing at or showing, and the one device it earns, with `why:`.
   Most lines earn none: the captions carry them.
3. **A word means its thing, not its shape.** "Ring" said while holding a ring is that ring: point at it.
   Never pick a device because a word sounds like or looks like it (a ring is not a halo, a "plate" is not a disc).
4. **Something real in the frame beats any graphic.** When the speaker shows an object, mark the object.
5. **Never two devices at once,** never the same one twice in a row, and nothing invented: no figures, names,
   reviews or numbers the speaker did not give.

## 2. Tokens

| Token | Value |
|---|---|
| Lime (key word, line art) | `#E0FD55`, lighter at the top `#F3FF9C`, deeper at the foot `#C8F02C`; glow `#C8FF24` |
| White (connecting words) | `#FFFFFF`, soft shadow only |
| Red (negatives only) | `#FF2B3A` on glass from `rgba(14,6,8,.86)` to `rgba(122,10,24,.9)` |
| Salmon (small tags) | `#E8836B`, ink `#3A0F06` |
| B-roll field | `#060708` with a low lime floor light, dark edges and fine grain |
| Type | Montserrat 800 for captions, tight (-0.045 to -0.05em); Montserrat 300 inside cards |
| Motion | entrances expo-out 0.3 to 0.6 s, exits power3-in at two thirds of that, wipes power4-in-out |

## 3. Captions

- Every spoken line is a **sandwich**: small white words flush with the edge of one huge lime word, then a small
  white tail. Caption style `lime-glow`; write the parts as `small | KEY | tail`. The key is the word the line
  turns on, never a filler.
- Each word arrives as it is said (the style reads the voice); the key word comes into focus from a blur.
- For a payoff said slowly, `lime-glow-fill`: the key words fill from white to lime as they are spoken.
- `a | | b` leaves the big line empty, for moments when a graphic carries the key word.

## 4. Devices and what they are for

| Device | Use it when the line… | Never when… |
|---|---|---|
| **Word behind the head** (`behind-text`) | names the topic of the whole video, with room above the head | the head fills the top of the frame |
| **Red glass notifications** | lists things that pile up, fail, nag or go wrong (one card per item, typed as said) | the items are good news |
| **Strike-through** (`strike-red`) | says something is wrong, outdated or a myth | it is only emphasis |
| **Object callout** (lime ring tracking it) | the speaker shows a real object in frame | the object is not visible |
| **Neon line icon** | names a concrete action or thing that has no picture (send, search, sleep) | a real picture or clip exists |
| **Viewfinder (REC frame)** | is about being on camera, recording or being watched | anything else |
| **Spotlight halo on the speaker** | is about the speaker's own feeling or fear ("stresses *you* out") | a word names an object |
| **Blur pulse** | the idea changes; it can hide a punch-in | inside a sentence |
| **Ribbed glass** | the video turns (but, so, here is the thing) | more than once a minute |

## 5. B-roll

The speaker carries the video; B-roll covers a line when seeing the thing says more than seeing them say it
(a list of activities, a process, a place, a product). At most one in three lines, never the hook's first second,
never the payoff.

1. **Recommend, then ask.** For each line that earns B-roll, tell the person exactly what to add, one question at a
   time, naming the line, with the designed version as the fallback:
   `say . "ask: For 'the steps we take', a clip would make this real. Add: walking shot from the knees down, 3 s, vertical, any phone | I will add it (recommended) | Use the designed version"`
   Good asks are specific: subject, angle, length, light (dark or night suits this style).
2. **Their footage, treated in the theme:** full screen, graded dark (lifted blacks, low saturation, a cool shadow),
   a slow push, fine grain, entered through a blur pulse. Words stay as captions over it.
3. **Designed B-roll** when there is no footage: a full-screen dark field (the B-roll field token) with one subject
   drawn in glowing lime line art that performs the line: footprints walking for steps, a flame drawing itself for
   calories, a pulse tracing for tracking. One subject, drawn and moving; depth from scale, blur and a slow push.
   Never a stock icon grid, never text other than captions and cards.
4. Graphics that belong to the line (the red cards) sit over the B-roll, not instead of it.

**Found clips (Pinterest).** When they have nothing of their own, offer a search: `broll . --what "<subject>" --kind video|image` opens Pinterest in their browser; they pick, `broll . --add <pin link> --name "<what it shows>"` downloads it into the library and `assets/`. Only what they pick. Treat it like their footage: graded into the theme, entered through the style's transition.

## 6. Camera and cuts

- Pauses, fillers and retakes out. One take carries most of it; cut when the idea changes.
- Punch in (1.08 to 1.15) hidden inside a blur pulse; a slow push into the payoff. No shake.

## 7. Sound

Voice first. A soft whoosh on the blur pulse and the ribbed glass, a tick per typed card. Nothing on captions.
