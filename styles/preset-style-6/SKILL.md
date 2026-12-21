---
name: style-6
description: The built-in "Editor’s Cut" editing style, italic serif key words in glowing lime, design-tool selections, numbers that count, and three kinds of premium B-roll (dark concept field, white editorial page, second angle). Read when a video is to be edited in Editor’s Cut.
---

# Editor’s Cut: the design system

A design system, not a template. It was learned from one reference edit about marketing on social media. What carries
over is the language: one italic serif word that glows, small quiet words around it, the feeling of an editor's
canvas (selections, guides, handles), numbers that move, and B-roll that turns an idea into an object. Which device
goes on which line comes from what this speaker means and what is in this frame. The reference's own scenes, words,
objects and numbers are never reused.

Read with it: `skills/pro-editor/SKILL.md` (cutting, framing), the taste skill's motion rules (easing, durations,
staggers), the HyperFrames skill for building, and the media-use skill for cut-outs, pictures and 3D renders.

## 1. Context first (before any graphic)

1. Run `brain . build`. Read every sentence with what the screen shows while it is said; open every still.
2. In `production/beats.md` write, for each line:
   - what the line **does**: names the topic, defines a thing, gives a number, makes a claim, turns, pays off, or just connects;
   - what is **in the frame**: what the speaker holds, points at or shows;
   - the **one device** it earns (section 4) and `why:`.
   Most lines earn nothing but captions. A video of 30 s carries three or four devices, not ten.
3. **A word means its thing, not its shape or sound.** "Tool" said about a business is a tool, so a gear works; "ring"
   held up is that ring, so mark it. Never choose a device because a word looks like one.
4. **Real beats drawn.** A product, screen or place they have beats any graphic; a number they said beats any
   counter. Never invent figures, views, prices, logos, reviews or quotes. A counter only counts to what was said.
5. Never two devices at once; never the same device twice in a row.

## 2. Tokens

| Token | Value |
|---|---|
| Key lime | vertical gradient `#EEF79A` top, `#D8FC44` middle, `#AEFC1C` foot; glow `#9CFF1A`, soft and wide |
| Small words | `#FFFFFF`, Inter 500, -0.03em, a faint shadow |
| Key word | Instrument Serif italic, heavy (stroked), never capitals unless spoken as a name |
| Numbers | Inter 900 italic, the key lime and glow |
| Guides | `rgba(156,255,90,.55)` hairlines, white handles |
| Dark field | `#000` with faint star specks and a lime aurora rising from one bottom corner |
| White field | `#FFFFFF`; headline Inter 800 tight (-0.05em) in olive `#5E6130` to `#B8B48C` |
| Motion | entrances expo-out 0.35 to 0.6 s; exits power3-in at two thirds; wipes and light leaks power4-in-out |

## 3. Captions

| Style | Use it for |
|---|---|
| `neon-serif` | the everyday key line: small words, one italic word the line turns on, a small tail |
| `neon-select` | the word that **names or defines** the subject ("powerful", "business", "marketing"). The selection says "this is the thing we are talking about". At most one every 8 to 10 s |
| `neon-number` | any number, price, count or result the speaker **says**. It counts up to that value. Small white words sit under it ("for millions of people") |
| `modern` small white, no key | connecting lines ("which of course", "you need to be on it"): nothing glows |

Write parts as `small | KEY | tail`. `a | | b` leaves the big line empty when a graphic carries the key word.
Each word arrives as it is said. The key word comes into focus from a blur.

## 4. Devices and what they are for

| Device | Use when the line… | Never when… |
|---|---|---|
| **Selection on the key word** (`neon-select`) | names or defines the subject | every line; it loses meaning when repeated |
| **Counter** (eye or other icon + `neon-number`) | gives views, followers, sales or another count they said | the number is not theirs or not said |
| **Spotlight disk** (a soft lime circle behind the head) | reveals a result or a feeling of winning, with a counter or a big claim | a plain statement |
| **Dark concept field** (B-roll, below) | names an abstract idea that has an object: tool, money, growth, time, ads | there is a real picture of their own thing |
| **White editorial page** (B-roll, below) | names a place, platform or category the video is about | it is only mentioned in passing |
| **Second angle** | a new section or a confident claim, to reset attention | the footage has only one angle (then a punch-in) |
| **Lime light leak** | the video turns to the payoff or a big reveal | more than twice a video |
| **White blur flash** | a fast change of idea, into or out of B-roll | inside a sentence |

## 5. B-roll

The speaker carries the video. B-roll takes a line when *seeing the idea* says more than seeing them say it: an
abstract idea made into an object, a platform or place named, a result. At most one line in three, never the first
second of the hook, never the final line.

**Recommend, then ask.** For each line that earns B-roll, tell the person exactly what would make it real, one
question at a time, naming the line, with the designed fallback:
`say . "ask: For 'post a TikTok for free', a screen recording of your TikTok would show it. Add: 3 s vertical recording scrolling your profile | I will add it (recommended) | Use the designed version"`
Ask for: their product or screen, a second camera angle, a photo of the place, a clip of the action. Specific:
subject, angle, length, light.

Three treatments, all in the theme:

1. **Dark concept field.** Pure black, faint specks, a lime aurora rising from a bottom corner. One object that
   embodies the idea, rendered glossy and dimensional (chrome, glass or the object's own material): gears for a tool,
   notes falling for money, a phone for posting. It moves with weight: falls, turns, drifts in depth with motion blur.
   The key word in `neon-serif` sits over it. Make the object with the media-use skill (a 3D render or a cut-out on
   transparent ground) and say it is a made picture.
2. **White editorial page.** Pure white, the named thing as a huge olive headline (two lines, tight), a cut-out photo
   rising from the bottom edge into the headline (a hand holding a phone), one thin curved line drawing across, small
   real icons of what was named popping in. Only marks of things the speaker named.
3. **Second angle.** Their own other camera, warmer and wider. Pair it with a counter or a spotlight for a result.

Their footage: full screen, a touch of contrast, a slow push, entered through a white blur flash or a light leak.

**Found clips (Pinterest).** When they have nothing of their own, offer a search: `broll . --what "<subject>" --kind video|image` opens Pinterest in their browser; they pick, `broll . --add <pin link> --name "<what it shows>"` downloads it into the library and `assets/`. Only what they pick. Treat it like their footage: graded into the theme, entered through the style's transition.

## 6. Camera and cuts

- Pauses, fillers and retakes out. Cut on the idea, not a timer. Punch in (1.08 to 1.15) inside a flash.
- The lower half darkens under the selection and under captions over bright footage, so lime always reads.

## 7. Sound

Voice first. A soft whoosh into and out of B-roll, a riser under a light leak, small ticks while a counter climbs.
Nothing on ordinary captions.
