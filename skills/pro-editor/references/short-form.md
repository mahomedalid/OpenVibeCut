# Modern short-form (Reels, TikTok, Shorts)

What trending creator edits share in 2024–2026: **retention-first structure**, **speech-synced rhythm**, and **visual variety that follows meaning**—not a random effect every second.

Read this for 9:16 feed videos, podcast clips, hooks, and any brief that names “viral”, “Reels”, “TikTok”, or “fast-paced”. It extends `ugc.md`, `cutting.md`, and `motion.md`; a saved style or clone still wins when it disagrees.

## Before you cut

1. **Transcribe the whole source** (`production/transcript.md` or run captions after cut). Read all of it. Never edit from a partial listen.
2. **Mark the story**: hook line, setup, proof beats, strongest claim, payoff, CTA. Each Q must keep its real A; never splice words so someone appears to say what they did not.
3. **Write `production/beats.md`**: for every kept line, what is on screen and why. Show the person the timestamps you chose before a big restructure.
4. **One viewer, one takeaway**: who stops scrolling, what they should believe or do after 60 seconds.

## Retention structure (30–90 s)

| Beat | Time | Job |
| --- | --- | --- |
| Hook | 0–2 s | Strongest line or question first—no greeting, no logo, no context slide |
| Tension | 2–8 s | Stakes, “here’s why”, or open loop (“the third one changed everything”) |
| Body | middle | Proof: faces, inserts, screens, b-roll that **illustrate** the words |
| Payoff | last third | Answer the hook; let the best line land with room |
| CTA | 2–3 s | One verb: follow, save, comment, link in bio |

**Open loops** earn watches: name a payoff early, delay it one beat, close it before the end. **Pattern interrupts** reset attention: new framing, insert, full-screen graphic, or headline caption—but only when the **idea** changes, not on a timer.

## Pace and rhythm

- **Target average shot length** for high-retention vertical: **1.2–2.5 s**. Slower moments (one emotional line, a payoff) can run **3–5 s** if the face or graphic carries it.
- **Sync to speech**: cut on phrase ends, stressed syllables, and completed thoughts. Accelerate through setup; **hold** on the line that matters.
- **Remove**: breaths, fillers, false starts, dead air **>0.2 s**, weak repeats—except one breath before a punchline.
- **Jump cuts** are normal on one angle; hide them with a **10–25% scale change** or a punch-in (`camera --move punch`).
- **Hard cut default**. Whip/zoom/flash transitions (`effects --add tr-*`) at most a few times per short, on real topic shifts.

## Visual change (what “every 1–3 seconds” means)

Something visible should change when the **viewer’s job** changes—not because a number on a checklist fired.

| Change | When |
| --- | --- |
| New shot or reframing | New speaker, new idea, proof moment |
| Punch-in / pull-out | Emphasis word, reveal, release after tension |
| Insert or b-roll | A named thing, place, product, clip they quoted |
| Full-screen graphic | Number, list, comparison the line earns |
| Headline caption style | Hook, stat, warning, payoff line (`captions --set …`) |
| Effect (`behind-text`, chart, spotlight, etc.) | The line calls for it; see `effects` list |

Never two identical layouts back-to-back. Never stack three loud devices (whip + headline + effect) on the same second.

## Podcast and interview → vertical short

- **Pick moments, don’t shrink the whole room**: one question + its answer, or one monologue arc. Show the person your picks with times and reasoning first when they asked for it.
- **Speaker**: reframe to **whoever is talking**; face in the upper third, never cropped at the chin. Switch on speaker change; listener only for a real reaction.
- **Framing**: alternate medium and close; slow push on emotional lines, punch on hard truths, static when words need space.
- **B-roll**: their library first (movie clips, screens, photos they named). Metaphors should **match what was said**, not generic glass UI or random stock mood.

## Clips cut from a long video

The app cuts, frames and captions these before you see them; you finish them with the brain and each craft.
- **Understand first.** `brain . build`, then `brain . at <t>` for where the speaker is when a line is said. The clip's job is its one best line.
- **Camera follows the speaker, never the middle of the picture.** Each shot carries `data-face="x y"` (the speaker's face in the tall frame); the app's zooms and punch-ins already aim there. A podcast has two people: the frame follows whoever is talking and changes on the turn, not in the middle of a sentence. Headroom stays above the eyes; no crop through the chin. Extra moves use `focus` with the speaker's own x and y, zoom 1.1 to 1.3, eased in and out.
- **Type.** The hook headline is one of the Headline styles, set small over the opening for about three seconds. Running captions use one everyday style; only numbers, names, results and the turning word are lit.
- **Sound and motion** only as chosen. A callout only for a number, name or list that is actually said.
- **Transitions are the person's choice.** None, dissolve, glide or flash: never whips, spins or zoom-throughs unasked.

## Captions (feed-native)

- Word-level timing from real audio. **2–5 words** per caption, 1–2 lines, tight tracking (`-0.02` to `-0.04em`).
- **One everyday style** for the run of speech; **headline styles** only on hook, number, warning, payoff—few per video, never two headline styles adjacent.
- Highlight **meaning** (`captions --mark`), not every adjective.
- Safe zone: roughly **60–72%** of frame height on 9:16; clear bottom 20% and top 10% (platform UI).
- Spoken words on screen are always **captions**, never drawn in `motion.html`.

## Motion and effects (premium, not template)

- **Integrated**: lighting and colour that match the footage; objects feel lit from the same room when possible.
- **Placement mix**: behind-subject (`behind-text`, cut-out), beside speaker, full scene—for **different beats**, not random.
- **Continuous subtle motion** while held (slow push, drift); stagger entrances with `data-delay`.
- **Banned unless the person asks**: glass cards, neon, gradient outline boxes, fake comment/review UI, invented stats.
- **Premium** means few, large, intentional—not more widgets.

## Sound

- Effects on **visible events**: whoosh on enter, hit on slam, riser into a reveal. `-volume` low enough that voice wins.
- Music only from their library, under voice, not competing with speech.
- Do not add SFX every cut.

## Quality bar before “done”

- Hook lands in **2 s**; a stranger knows why to keep watching.
- No static shot **>4 s** without a reason (payoff line or deliberate hold).
- Neighbouring shots differ in **size** (wide / medium / close).
- `openvibecut review` and `openvibecut stills`: fix flags or know why you kept them.
- Output feels like a **creator edit**, not a captioned podcast trim.

## Commands (see project AGENTS.md for paths)

| Step | Command |
| --- | --- |
| Join and clean talking clips | `cut … --clips …` |
| Transcript / captions | `captions … --replace`, then `--set` / `--mark` |
| Framing moves | `camera … --shot ID --move …` |
| Graphics | edit `compositions/motion.html`; optional `effects … --add` |
| Sound | `sfx … --add KIND --at S` |
| Colours from footage | `palette …` |