# Content brain

A design for context-aware editing: the app understands what is said in a video, and edits for meaning instead of only cutting silence, moving the camera and zooming.

Status: proposal. Nothing here is built yet, apart from what [Where we start](#where-we-start) says exists.

## What should become possible

- "Cut the part where I talk about pricing, and put a zoom on 'completely free'." The edit happens at the right words, wherever they now sit on the timeline.
- "Slow the pace down in the demo, give the big claims room to land." The cut keeps pauses after the moments that matter and stays tight elsewhere.
- "Why is there a zoom here?" The answer names the reason and what was said.
- A recut, a trim or a retake removal does not break earlier requests: an effect asked for on a sentence stays on that sentence.

## The idea: anchored intents

Today an edit is a fact about time: a clip from 3.10 s to 5.93 s, a zoom at 41 s. When the cut changes, those numbers point at the wrong thing.

In the content brain, every edit is an **intent anchored to what was said**:

```text
intent: emphasise
anchor: "completely free" (take part-1, 48.40–49.10 s in the source)
effect: punch-in zoom, 1.18x
why:    the main claim of the video; the person asked for it
```

The timeline is **compiled** from the intents and the current cut. Source times never change, so an anchor always finds its words again; only the compiled edit time moves. This is the one new method: edits are written against meaning, and time is an output.

Three rules follow from it:

1. **Everything is anchored in source time** (which take, which seconds of it), never in edit time.
2. **Every editing decision is the agent's.** Nothing in the edit changes unless the person's agent decided it, or the person did it by hand. The app never cuts, paces, zooms or adds anything on its own judgement: it measures, finds, maps times, and applies exactly what the agent asked, then reports what happened. The app still has no AI service of its own.
3. **Every decision is written down with the agent's reason**, so it can be explained, undone or redone after a recut.

## Who does what

| The app (tools, no judgement) | The agent (every decision) |
| --- | --- |
| Measures: words, times, pauses, loudness, screen changes | Decides what the video is about and what matters |
| Finds: "where did I say X", "what is at 41 s" | Decides what to cut, keep, move, stress, slow down |
| Maps recording time to edit time | Chooses every effect, zoom, caption, sound and its moment |
| Applies an intent exactly as written, or says why it cannot | Checks its own plan, and looks at the result |
| Reports facts: "three zooms in four seconds", "these words are not in the edit any more" | Decides what to do about them |
| Makes preview copies, thumbnails, waveforms (not editing) | Explains every change when asked |

If no agent is connected, the editor still plays, shows and lets the person edit by hand, but nothing is edited for them.

## The parts

```mermaid
flowchart TB
  subgraph App["The app (deterministic, local)"]
    P[Perception<br/>words, pauses, loudness, pitch,<br/>screen changes, faces, shots]
    G[(Content graph<br/>production/brain)]
    R[Anchor resolver<br/>phrase ↔ source time ↔ edit time]
    C[Compiler<br/>intents + cut → compositions]
  end
  subgraph Agent["The person's agent (reasoning)"]
    U[Understand<br/>beats, sections, topics,<br/>claims, emphasis]
    PL[Plan<br/>intents with reasons]
    CR[Critique<br/>pace, clarity, story]
  end
  F[Footage] --> P --> G
  G --> U --> G
  Ask[Request in chat] --> PL
  G --> PL --> R --> G
  G --> C --> T[Timeline]
  T --> CR --> PL
```

| Part | Who | What it does |
| --- | --- | --- |
| Perception | App | Turns media into facts with source times. No judgement. |
| Content graph | App stores, both write | Everything known about the video and every decision, in files in the project. |
| Understanding | Agent | Reads the words and facts, and writes meaning into the graph: beats, sections, claims, what matters. |
| Anchor resolver | App | Finds "when I said X" in the words, and maps source time to edit time and back. |
| Planner | Agent | Turns a request into intents, each with an anchor and a reason. |
| Compiler | App | Writes the intents into the HTML compositions against the current cut. |
| Critic | Agent | Watches the result (stills, transcript, pace numbers) and proposes fixes. |

## Perception (the app)

Facts measured once per take and kept, each with source times. Most of this exists in pieces today and is thrown away after the cut.

| Fact | How | Already there |
| --- | --- | --- |
| Words with times and confidence | whisper.cpp or Parakeet (`recognise`) | Yes, but deleted after `cut`: keep it |
| Sentences | Punctuation and pauses (`phrases`) | Yes |
| Pauses and speech runs | Sound level (`speechRuns`) | Yes |
| Retakes and stumbles | `retakes.ts` | Yes |
| Loudness and pitch per word | ffmpeg, the peaks code (`peaks.ts`) | Loudness yes, pitch no |
| Speaking rate | Words per second, per sentence | No, simple |
| Screen changes | Frame differences on the light copy (`proxy.ts`) | Partly (`frames.ts`, `watch.md`) |
| Shots, faces, movement | `watch.md` measurements | Yes, coarse |
| Names that were misheard | Compare words with the brand and creator in Settings (`context.ts`) | No |

The last line matters: the recogniser heard "Open Wipe Card" for OpenVibeCut. A **glossary** from Settings, plus names the person corrects, is applied to the words before anything else reads them.

## The content graph

One folder per project, plain JSON, readable by people and agents:

```text
production/brain/
  words.json      every word: take, start, end, text, confidence, loudness
  graph.json      nodes and edges (below)
  intents.json    what the person and the agent asked for, anchored
  decisions.jsonl every change made, with its reason and evidence
  glossary.json   names and their spellings
```

### Nodes

| Node | Anchored to | Written by | Example |
| --- | --- | --- | --- |
| Take | a file | App | `part-1.mov`, 578 s |
| Sentence | a word range | App | "I personally feel making these things accessible…" |
| Beat | a word range | Agent | one idea, 5–30 s: "why open source" |
| Section | beats | Agent | hook, problem, demo, how it works, call to action |
| Entity | mentions | Agent, glossary | OpenVibeCut, Claude Code, "skills" |
| Claim | a word range | Agent | "free and open source" |
| Moment | a word range | Agent, app | emphasis, number, joke, question, reveal, list item |
| Screen event | source time | App | a new page appears, a terminal opens |
| Intent | an anchor | Person, agent | "zoom on 'completely free'" |
| Decision | an intent | App | clip `cut-s14` scaled 1.18, 39.3–41.0 s |
| Preference | the workspace | Person | "no zooms on screen recordings" |

### Edges

`part of` (sentence → beat → section), `mentions` (beat → entity), `supports` (beat → claim), `shows` (screen event → beat said over it), `retake of` (sentence → sentence), `about` (intent → beat or moment), `made` (intent → decision), `because` (decision → evidence).

Edges are what let the agent think about the video as a story instead of a list of sentences. "The pricing part" is a beat. "The part where I show the terminal" is a screen event with the beat said over it. "The main point" is the claim with the most `supports`.

## The time map

Everything rests on one table: which stretch of which take sits where in the edit. It is read from the compositions (each clip's `src`, `data-media-start`, `data-start`, `data-duration`) after every change, and kept sorted both ways.

```text
edit 0.00–0.47   ← part-1.mov 1.60–2.07     "Hey,"
edit 0.47–3.10   ← part-1.mov 2.40–5.03     "thanks for taking the time…"
edit 3.10–5.93   ← part-1.mov 11.20–14.03   "Whether you are a creator…"
```

Every word, sentence, beat and screen event carries source times. The map turns them into edit times when they are needed, and back. A recut only rebuilds the map; nothing in the graph changes. That is what keeps anchors right, and keeps a recut cheap.

## The anchor resolver

The piece that makes "when I said this" work. It runs in the app and is fast and exact.

1. **Find the words.** Match the phrase against `words.json`: normalised words, then tolerance for recognition mistakes (edit distance, sounds-alike for names, the glossary). Return every match with a score.
2. **Choose.** One clear match is used. Several are returned to the agent with their surroundings, and the agent picks, or asks the person ("you say 'free' four times: the one in the hook?").
3. **Map to the edit.** Each clip in a composition is a stretch of a take (`src`, `data-media-start`, `data-duration`). Source time maps to edit time through the clips that hold it.
4. **Report what was cut.** If the words are not in the edit any more, say so and offer to put them back, instead of failing quietly.

Going the other way, edit time to source time to words, is how the editor can show what is being said at the playhead, and how the agent knows what is on screen when the person points at a moment.

## Pace, with meaning

Today `cut` removes every pause the same way. With the graph, the pause kept after a word depends on what the word is doing:

| Where | Pause kept | Why |
| --- | --- | --- |
| Inside a sentence | 0–0.15 s | Tight, as now |
| Between sentences in the same beat | 0.2–0.3 s | Reads as one thought |
| After a claim, a number or a punchline | 0.5–0.9 s | Room for it to land |
| Before a reveal or an answer | 0.3–0.6 s | Suspense |
| Between sections | 0.6–1.0 s, or a transition | The viewer hears the change |
| Over a screen change | until the new screen is readable | The eye needs time |

These are starting points written into the agent's instructions, not rules the app applies. The agent gives every join its pause, from what it understood; "slow down in the demo" means the agent chooses longer pauses there. The app only applies the pauses it is given. Speaking rate from perception tells where the person already rushes.

## Thinking on purpose

"Conscious" here means the agent works in explicit steps and writes each one down, instead of applying effects as it goes:

1. **Perceive.** The app has measured the takes. The agent reads `words.json` and the measurements.
2. **Understand.** It writes beats, sections, claims and moments into the graph, and a one-paragraph summary: who the video is for, the main point, the story.
3. **Plan.** For a request, or a whole edit, it writes intents, each with an anchor and a reason tied to the understanding ("zoom: main claim, first time said").
4. **Check the plan.** Before anything changes, the agent asks the app for facts about its plan (effects close together, sections without a reason, pace per section, the person's preferences it touches) and decides what to change.
5. **Act.** The compiler writes the compositions. Every change goes to `decisions.jsonl`.
6. **Verify.** The agent looks at stills around each change and the new pace numbers, and fixes what is wrong.

Steps 4 and 6 are what make it more than a script: the agent judges its own work against what it understood, and the reasons are there for the person to read.

## What a request looks like

The person types, with the playhead anywhere: *"cut the bit about selling skills, and add a zoom when I say open source and free"*.

1. The agent asks the resolver for "selling skills". The match is the beat "people sell video editing skills", source 24.07–38.30 s in `part-1.mov`.
2. It asks for "open source and free": one match near the end of the sentence at 48.40–55.03 s, which the words pin to the exact second.
3. It writes two intents: `remove beat:selling-skills` because the person asked, and `emphasise "open source and free"` with a punch-in.
4. The agent checks its plan. The facts show that removing the beat leaves the next sentence, "I'm not against people selling these things" (38.40 s), without what it refers to. The agent proposes removing that sentence too, and asks.
5. After the yes, the compiler changes the cut and the camera. Two decisions are written, each pointing to its intent.
6. Later, a retake removal shifts everything by 6 s. The zoom intent is compiled again and stays on "open source and free".

## Speed

The sizes are small. A 15-minute talking video has about 2,500 words, 400 sentences, 40 beats and a few hundred clips. No database is needed: the graph lives in JSON files and is loaded into memory when the studio opens a project, with a few indexes built in a few milliseconds:

| Question | Index | Cost |
| --- | --- | --- |
| What is said or shown at this time? | Words, sentences, beats and screen events sorted by start, searched by halving | Instant |
| Source time to edit time, and back | The time map, sorted both ways | Instant |
| Where did I say this phrase? | Each normalised word to its positions; candidate spans scored around them | Under 10 ms |
| What belongs to this beat, what mentions this name? | Edges kept as lists per node, both directions | Instant |

Writes go to the files in the background, one at a time, like the studio's other files.

The real cost is the agent's reading. A whole transcript is 30 KB or more, read again on every request. So the brain gives it **context at the right zoom**, from coarse to fine:

1. The video in a paragraph: who it is for, the main point, the sections.
2. Sections, with their beats in a line each.
3. One beat with its sentences.
4. Words with times, only for the stretch being edited.

`brain summary` gives the first two, `brain find` and `brain at` give the last two for the part a request is about. A request about one moment reads a few hundred words instead of the whole video, and answers in seconds.

## Working like an editor

A human editor does not cut silence first. They watch, find the story, then cut in passes, each finer than the last. The agent's work follows the same passes, each one reading the graph and writing to it:

| Pass | What a human editor does | What the brain uses |
| --- | --- | --- |
| Watch | Watches everything once, notes the best moments | Perception, then `brain annotate`: beats, claims, moments |
| Paper edit | Arranges the story on the transcript: what stays, in what order, what goes | Beats and sections; intents to remove or move whole beats |
| Rough cut | Assembles it; picks the best take of each line | Retakes, chosen by delivery (loudness, pace, no stumble), not only "the last one" |
| Fine cut | Sets the pace: room after the big lines, tight elsewhere | Pace by role (above) |
| Polish | Punch-ins to hide jump cuts and stress words, b-roll over the joins, captions, sound | Moments for emphasis, screen events for b-roll, cut points for punch-ins |
| Review | Watches it through as a viewer and fixes what drags or confuses | The critic: pace numbers per section, repeated effects, claims without support |

The editor's habits are written into the agent's instructions. The app can report where an edit breaks one, as a fact; only the agent decides to change it:

- Cut on a breath or between words, never inside one.
- Let the sound lead the picture by a few frames at a join (J and L cuts) so cuts feel smooth.
- Hide a jump cut inside a sentence with a punch-in or b-roll.
- Do not stress more than one thing in a few seconds; nothing stands out when everything does.
- Change something on screen every few seconds in a fast video, less often in a calm one.
- Keep the first word of the hook sharp: no fade, no pause before it.

## Commands for the agent

The agent works through the command line, as it does today. Built so far:

```bash
openvibecut brain <dir> build                    # hear and watch every take once (cached), then print the summary
openvibecut brain <dir> summary [--take FILE]    # every sentence with take and edit time, retakes, notes to the editor, pauses, the screen
openvibecut brain <dir> find "completely free"   # matches with source and edit times
openvibecut brain <dir> at 41.2                  # what is said and shown at an edit time
openvibecut brain <dir> decide --what W --why Y  # the decisions log (production/brain/decisions.jsonl)
openvibecut cut <dir> --spans "a.mov 24-38.9 +0.5; ..."  # the paper edit: lines to keep, in order, on word edges
openvibecut focus <dir> --focus "t zoom x y; ..."  # the camera over the whole cut, set after the cut
```

One source for each fact: every take is heard once (`production/brain/words/`), and `cut`, `captions` and `brain` all read those words; every frame is measured once (`production/brain/activity/`), with a picture of every sentence in `production/brain/stills/`. The summary shows in full only the takes the edit uses.

The agent writes its understanding to `production/brain/understanding.md` and its plan to `production/plan.md`, and edits only after the person agrees the plan (the order is in every job file, `agentJobs.ts`, and in each project's AGENTS.md).

Still to come:

```bash
openvibecut brain <dir> annotate beats.json      # the agent writes its understanding
openvibecut brain <dir> intend intents.json      # add intents; returns facts about the plan
openvibecut brain <dir> compile                  # write intents into the compositions
openvibecut brain <dir> why cut-s14              # the decisions and reasons behind a clip
```

The same lookups serve the editor: what is being said at the playhead, a click on a word to seek, "why is this here" on a clip.

## Across videos

Some things should outlive one project: names and spellings, the person's taste ("never zoom on screen recordings", "keep my jokes"), what worked before. They go into the workspace context that Settings already keeps (`context.ts`), as preferences with the request they came from. The plan check reads them on every video.

## Where we start

Smallest useful step first. Each phase works on its own.

| Phase | What | Gives |
| --- | --- | --- |
| 1 (built) | Words and screen activity per take in `production/brain/`, the time map from the cut, `brain build/summary/find/at/decide`, and the understand, ask, plan, agree, edit order in every job. Autocut no longer zooms by itself. | "When I said X" works for any request |
| 1 (first idea) | Keep `words.json` after `cut`, with take and source times. The time map. Glossary from Settings. Resolver and `brain find` / `brain at`. | "When I said X" works for any request |
| 2 | `brain annotate`: the agent writes beats, sections, claims, moments. `brain summary`. | Requests about parts of the story ("the pricing part") |
| 3 | Intents and the compiler. Recompile after every recut. Decisions log and `brain why`. | Edits that survive recuts, and explanations |
| 4 | `cut` applies the pauses the agent chose for each join, instead of one rule for all. | "Slow down here, tighter there" |
| 5 | Plan facts (`brain intend`), check and verify steps in the agent's instructions. Preferences across videos. | The agent judges its own work |

## Limits

- Understanding is only as good as the agent the person connects. The app gives it facts and carries out its decisions; it never decides in its place.
- Recognition mistakes in ordinary words still slip through. The resolver tolerates them; the person can correct a word, and the correction is kept.
- Retake removal and sentence roles are written for English first, like the current retake rules.
- Footage without speech (b-roll, music videos) has little to anchor to. There, screen events and beats on the music are the anchors, which is a later phase.
