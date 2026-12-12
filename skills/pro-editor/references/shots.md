# Shots, angles, composition, movement

## Sizes
| Size | Shows | Use it for |
| --- | --- | --- |
| Extreme wide (EWS) | Place, subject tiny | Where we are, scale, loneliness |
| Wide (WS) | Whole body | Action, outfit, relation to room |
| Medium wide (MWS) | Knees up | Walking, gesture with context |
| Medium (MS) | Waist up | Talking, showing something held |
| Medium close (MCU) | Chest up | Default talking head |
| Close-up (CU) | Face fills frame | Emotion, claim, the important line |
| Extreme close-up (ECU) | Eyes, texture, button | Detail that proves quality |
| Insert | Hands, screen, product | Evidence for what was just said |
| POV | What the person sees | Unboxing, how-to, immersion |
| Over shoulder (OTS) | Past a person to the thing | Screen demos, conversation |

## Angles
- **Eye level:** honest, equal. Default.
- **Low:** subject gains power or size. Product hero.
- **High:** subject smaller, vulnerable, or a layout seen clearly.
- **Top down:** flat lay, food, desk, unboxing.
- **Dutch tilt:** unease. Rarely.
- **Profile / three quarter:** variety within a talking shot.

## Composition
- Eyes on the upper third line. Little headroom in close shots.
- Looking or moving room on the side the subject faces.
- Centre the subject for direct address and for vertical frames.
- Leave a clean area where text goes; never put captions over eyes or the product.
- 180 degree rule: keep one side of the action line so left stays left.
- 30 degree rule: change angle by 30° or size by a clear step between two shots of the same subject.

## Movement and its meaning
| Move | Meaning | In a composition |
| --- | --- | --- |
| Static | Let the content act | no transform |
| Slow push in | Growing importance | scale 1 → 1.08 across the shot, ease in-out |
| Pull out | Reveal, release | scale 1.12 → 1 |
| Punch in | Emphasis on a word | a 3 to 4 frame ease to 1.15 to 1.3 on the cut, about the face, with a touch of zoom blur |
| Pan / tilt | Follow, connect two things | translate a scaled frame (scale ≥ 1.15) |
| Handheld | Presence, authenticity | 2 to 6 px seeded drift, never Math.random |
| Whip | Energy between places | 4 to 6 frames of fast translate with blur, cut at the peak |
| Parallax | Depth in flat design | layers move at different speeds |

Footage framing: scale the footage to fake a second camera (100% medium, 125% close, 150% detail). Stay under 150% on 1080p or it turns soft.

In this studio the camera lives on the `*-cam` wrapper of each shot, so footage dropped into the slot inherits the move. Time the `<video>` itself (`class="clip"`, `data-start`, `data-duration`, `data-media-start` to trim); never put it inside another timed element.

## Camera moves on a cut

`openvibecut camera <project>` lists the shots; `openvibecut camera <project> --shot cut-s02 --move zoom` sets one; `--scale 1.4` says how close `zoom`, `zoomout` and `punch` go.

| Move | Use it for |
| --- | --- |
| `static` | The default. Most shots |
| `push` | Slowly building toward a point |
| `pull` | Opening out after a reveal |
| `punch` | Hiding a jump cut: eases to a closer framing in about 0.14 s, about the face, with a short zoom blur on arrival |
| `zoom` | Gliding in on a punchline or key word |
| `zoomout` | Gliding back out to the room after it |
| `whip` | Joining your face to a full screen graphic or back: slides in with blur |
| `shake` | An impact: a shock, a fail, a big number. Once or twice a video |
| `pan`, `handheld` | Life in a still shot |

Never the same move on neighbouring shots, and leave most shots still so the moves mean something.

## Making a zoom look right (a zoom that looks odd is nearly always one of these)

- **A jump with nothing to hide it.** A scale change on the same take with no cut and no ramp reads as a crop. Put the framing change on a cut (jump cut), or glide it with `zoom`; never snap the scale mid-shot.
- **Wrong anchor.** Zoom about the face (about 50% across, 35% down), not the centre of the frame, or the head slides and loses headroom. The studio's `punch`, `snap`, `push`, `pull` and `zoom` already do this.
- **Too much, too soft.** Stay at 1.15 to 1.3 for punches and under 1.5 for any zoom on 1080p footage; a closer framing turns soft.
- **Alternate, do not repeat.** Wide, close, wide. Two cuts in a row at the same close framing look like a mistake; a third change in framing within 1.5 s looks nervous.
- **Match the cut to the idea.** On a new idea use a transition (`tr-zoom-in` going deeper, `tr-whip` for energy, `tr-flash` for a hit moment). On the same idea use a plain jump cut with a punch. Never both on one cut.
- **Speak of it in the sound.** A short whoosh or soft hit on a punch or transition makes it feel intended; a silent jump feels like an error.

