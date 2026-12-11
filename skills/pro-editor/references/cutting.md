# Cutting and rhythm

## Cut types
| Cut | What it does | Use |
| --- | --- | --- |
| Hard cut | Invisible when motivated | Default |
| Jump cut | Removes dead time in one angle | Talking heads; hide with a 10 to 25% size change |
| Cut on action | Movement carries the eye across | Cut mid gesture, continue it |
| Match cut | Shape, position or motion repeats | Linking idea A to B |
| J cut | Next sound starts early | Pull the viewer forward |
| L cut | Previous sound continues | Reaction shots, b-roll over voice |
| Cutaway / b-roll | Shows the thing mentioned | Cover jump cuts, give proof |
| Smash cut | Abrupt contrast | Joke, shock |
| Whip / swipe | Direction and energy | Change of place or topic |
| Flash frame | 1 to 3 frames of white | Beat drop, rarely |
| Dissolve | Time passing | Not for social |
| Fade to black | End of a chapter | Almost never inside short form |

## What makes a good cut, in priority
Emotion, then story, then rhythm, then where the eye is, then screen direction, then 3D continuity. When they conflict, keep the earlier one.

## Eye trace
Put the next shot's point of interest where the viewer is already looking. Breaking it costs about a quarter second of attention; spend that only on purpose.

## Rhythm
- Vary length. Equal shots feel mechanical. Short, short, long.
- Accelerate toward the payoff, then give it room.
- With music: cut on beats and phrase starts, 1 to 2 frames early feels on time. Not every beat.
- Remove breaths, "um", restarts and every pause over 0.25 s in talking footage, except the one before a punchline.

## Typical average shot length
| Format | Seconds |
| --- | --- |
| TikTok / Reels ad | 1.2 to 2.5 |
| UGC testimonial | 2 to 3.5 |
| Product launch film | 1.5 to 3 |
| Tutorial / demo | 3 to 6 |
| Brand film | 3 to 5 |

## Transitions
Motivate them with movement already in the frame. One kind of transition leads a video, used at most at the structural turns.

## Retakes and matching what was said

Read `production/transcript.md` before judging the cut. It lists every kept stretch with its words.

- **Retake:** the same line said twice. Keep the later, complete one unless the person asks otherwise.
- **False start:** a sentence abandoned and begun again. Remove the first part.
- **Order:** hook, body, payoff. Moving a shot means moving its `.clip` and its footage together (same `data-start` and `data-duration`), then closing the gap.
- Never cut inside a word. Check the waveform under the clip in the timeline.

## Fast transitions in this app

Hard cut first. When a change of idea earns more, add a fast transition at the time of that cut: `effects <dir> --add <id> --at <cut seconds>`. Choose by what the video is doing.

| The video is | Use |
| --- | --- |
| Moving to a new point, energy up | `tr-whip` |
| Going into a detail or the answer | `tr-zoom-in` |
| Stepping back to the whole picture | `tr-zoom-out` |
| Going down a list | `tr-roll` |
| Hitting a reveal or a number | `tr-flash` |

One kind should lead a video, with at most one other. Never one on every cut. `tr-spin`, `tr-glitch`, the slides, split doors and the paper ones are for content that asks for them (story, craft, tech trouble) or a person who does.
