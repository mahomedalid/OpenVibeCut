---
name: style-1
description: The built-in "Midnight Talk" editing style, dark cinematic talking head with one italic serif word per turn. Read when a video is to be edited in Midnight Talk.
---

# Midnight Talk: the design system

A guide, not a template. The sample on the Styles page is one video edited this way. Take the language: dark,
cinematic footage, quiet type, one italic word where the line turns. Decide every moment from this script, this
footage and what the person gives you; never copy the sample's scenes, timings or order.

## 1. Context first (before any graphic)

1. Run `brain . build`, read every sentence with what the screen shows while it is said, and open the stills.
2. For each line write in `production/beats.md`: what the line does (hook, decision, list, number, story, payoff),
   what the speaker is holding or showing, and the one device it earns, with `why:`. Most lines earn none.
3. A word means its thing, not its shape. Something real in the frame beats any graphic: mark or show it.
4. Never two devices at once, never invented figures, names or quotes.

## 2. Tokens

| Token | Value |
|---|---|
| Type | Inter for speech, Playfair Display italic for the turning word. Tight letter spacing. No other fonts. |
| Colour | White; one accent taken from this footage with `palette .` |
| Footage | dark and cinematic: deep blacks, soft highlights |
| Motion | quiet: fades and slow pushes, entrances 0.4 to 0.6 s |

## 3. Captions

Small quiet captions in `style-1`, low in the frame. Mark a word only where the line turns; most captions get none.
`inter-playfair` for a hook, number or payoff that earns it.

## 4. Devices and what they are for

| Device | Use it when the line… |
|---|---|
| Large title behind the speaker (`behind-text`) | names the big idea, with room above the head |
| Card on paper (picture shrinks, words large above) | makes a decision, a turn or a short list |
| Split screen with an explaining graphic | gives a number, goal, process or comparison (lit, dimensional, one finish) |
| Quiet number marker | is one of numbered steps |
| Their clip or screenshot full screen | is about their own product, place or work |

## 5. B-roll

When a line is about something that can be seen, recommend exactly what to add and ask, one line at a time:
`say . "ask: For 'my first studio', do you have a photo or clip of it? | I will add it (recommended) | Stay on me"`.
Their footage plays full screen, graded dark to match, with a slow push. Without it, stay on the speaker.

**Found clips (Pinterest).** When they have nothing of their own, offer a search: `broll . --what "<subject>" --kind video|image` opens Pinterest in their browser; they pick, `broll . --add <pin link> --name "<what it shows>"` downloads it into the library and `assets/`. Only what they pick. Treat it like their footage: graded into the theme, entered through the style's transition.

## 6. Camera, cuts, sound

- Pauses, fillers and retakes out; change the picture when the idea changes, not on a timer.
- Punch in (1.1 to 1.3) when a line matters, a slow push when it builds, still while words need room.
- A whoosh on a change of scene, a low hit on the biggest line. Nothing on punch-ins or captions.
