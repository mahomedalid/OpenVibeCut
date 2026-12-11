# Premium talking head: one huge word behind the speaker

The default look for a 9:16 talking clip when the person asks for a premium or modern edit and has no saved style. Measured from a finished creator edit of a podcast answer (12 s from a 15 s take). The footage stays on screen from start to end: the graphics are type, depth, light and movement.

## Before you start

- **Highlight colour from the video.** Take a colour that is already in the frame (clothes, a plant, a sign) and make it light and clean enough to read. Their brand colour wins if they have one. Never default to yellow. Say which colour you used.
- Ask for the key words only if it is not obvious which word each line turns on.

## Type

Sizes are for a 1080x1920 frame.

| Part | Face | Size | Where |
| --- | --- | --- | --- |
| Lead-in line | Light or regular grotesk (Helvetica, Inter 300), white, -0.01em | 40 to 50 px | Just above the big word, lines up with it |
| Key word | Same family, bold, highlight colour, -0.045em | 200 to 240 px, 65 to 80% of the width | Top of frame (12 to 22% down), **behind the head** |
| Lower pair | Small white line over a mid-size word | 40 px over 100 to 120 px | Low (76 to 84% down), clear of the hands and face |

- One family, two weights. The contrast in size does the work: the key word is about five times the lead-in.
- Words appear one at a time as they are said, never the whole sentence at once.
- One key word per idea: the thing, the name, the result. "store", "nobody", "orders", "focus".
- Top then bottom: alternate, so the eye moves. A list can spread across the width (first item left, second right, third huge in the middle).
- No black outline, no pill, no box, no panel.

## Movement

- Each word arrives with a short horizontal smear that sharpens in about 0.25 s. The key word may flicker once.
- Between ideas: a fast horizontal blur whip, about 0.4 s, with the cut at its blurriest (`tr-whip`). About one every three seconds; every other cut stays plain.
- Punch between two framings (1.0 and about 1.2) on phrase turns.

## Grade

Take the room down so the type and the person lead: footage about a quarter darker, background darker than the subject, saturation slightly down.

## In OpenVibeCut

- Key word behind the head: `openvibecut effects <project> --add behind-text --at S --content '{"word":"focus"}'`, or `words-behind` for two or three words.
- Lead-in and lower pair: captions (`--font helveticaBold` or `sans700`, `--colour` the colour from the video, `--base #ffffff`), placed `top` or `low`.
- Do not show a word as a caption while an effect is already showing it.
- Whips: `--add tr-whip` at the cut.

## Not this

A text list on a black screen, a grid of dots or icons standing in for an idea, a flat coloured rectangle with words in it, anything that replaces the speaker with a slide. If a moment has nothing real to show, set the word large behind them or leave the shot clean.
