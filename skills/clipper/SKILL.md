---
name: clipper
description: Turn a long video link (podcast, interview, talk, stream) into short vertical clips. Reads the captions and replay curve instead of downloading the video, you choose the moments, and only those seconds are fetched. Use when given a long-form URL to cut into Shorts, Reels or TikToks.
---

# Clipper

Long video in, finished shorts out, in minutes. The speed comes from not doing the slow things other tools do: no full download, no full transcription, no render per candidate.

| Other tools | This skill |
| --- | --- |
| Download the whole video | Read the page's captions and replay curve (a few KB) |
| Transcribe all the audio | Use the published captions; hear audio only when there are none |
| A score picks the clips | **You** read and choose, with the replay curve as evidence |
| Download, then cut | Cut only the chosen seconds straight from the stream |
| Transcribe again to caption | Recognise the 60 s clip only, for exact word times |

## Steps

0. **Where the person is.** A job from the home page comes with a `CLIP.md`: the person is on the home page, not in an editor, so never tell them to open one, and speak and ask only with `say` on the long video's folder; they see it there, with your questions as buttons. Asked from inside one video's chat instead (no `CLIP.md`), work in a new folder next to that video, ask and report with `say` on that video, and leave out `--into` and `--prefix`.
1. **Ask once, all optional.** Offer these in one message and accept "you decide" for any: how many clips, how long each (a range, e.g. 30 to 60 s), who watches or where it is posted, and any topic to focus on or avoid. Unanswered means: no fixed count, 25 to 75 s, whatever is best. Do not ask more.
2. **Scan.** `openvibecut clip <work> scan <url> [--clips N] [--min S] [--max S]` writes `transcript.md` (a time on every sentence, replay heat per minute, chapters), `candidates.md` and `source.json`. `candidates.md` ends with a **Fit** section: how many non-overlapping stretches of the wanted length exist. No captions? `openvibecut clip <work> listen` (audio only, slower).
3. **Read all of `transcript.md`.** Never choose from the candidates table alone: it only measures where viewers replay and how dense the speech is.
4. **Choose.** A clip is one complete thought a stranger understands cold:
   - It opens on the strongest line, or a start you can move to it (a question, a claim, a surprise). Never "so", "um", a greeting or a setup that needs the previous minute.
   - It ends when the point lands, with the payoff, not mid-sentence and not on a trailing remark.
   - 25 to 60 s is the sweet spot; up to 90 s only if every second earns it.
   - Start and end on sentence edges. Never splice words to change what was said.
   - Prefer high replay heat, but a flat stretch with a great self-contained story beats a hot stretch that needs context.
   - Different clips cover different ideas. No two from the same minute.
5. **Tell the person how the video matches what they asked, before fetching.** After reading it all, say plainly: what the video is about, how many *good* clips you found (not how many fit), how that compares with their count and length, and what you suggest if it differs. Examples: "You asked for 8; this 12-minute interview has 5 strong moments, the other three are filler. I suggest 5." or "Your 30 s limit cuts the best story in half; allow 50 s?". Never pad to reach a number, and never stretch or squeeze a moment to fit a length. If it is more than they asked, offer the extras.
6. **Show the picks.** From the home page: first write them to `picks.txt` in the long video's folder (one per line: `01 12:30-13:20 | opening words | why | headline`; the headline is the short line shown over the opening, written by the rules in `hooks.md` next to this file: read it before choosing starts and writing headlines); the page lists them as cards. Then ask with `say <folder> "ask: Make these N clips? | Yes, make them | Change something"` and wait for the answer. This is the only checkpoint. Do not write `picks.txt` before you have decided, and rewrite it if the person asks for changes.
7. **Fetch.** `openvibecut clip <work> fetch --spans "01 12:30-13:20 | opening words | why | headline\n..."` (one pick per line, or `@file`). Each pick becomes its own 9:16 video, several at once; a few seconds either side are fetched so the cut can land on word edges, then trimmed away. Ids must be unique and picks must not overlap: fetch refuses the list otherwise. When some clips fail, fetch names them and why; run the same command again and only the failed ones are retried (a refused or expired link is read again automatically). When a job came from the home page, its `CLIP.md` gives the exact command: add `--into <videos folder> --prefix <folder name>` so the clips appear inside that long video's folder on the home page.
8. **Finish each clip.** `fetch` makes every clip an edit (cut on word edges, the headline over the opening, running captions, punch-ins, camera moves, and only the transitions and sounds the person chose). Each clip's `production/EDIT.md` says how to finish it: do exactly that, one clip at a time. It never asks the person anything and never re-cuts: do not run `cut` or `captions --replace` on a clip, and do not add transitions, whips or sound effects that are not already there. If a cut opens or ends badly, say so in the report instead.
9. **Report** each clip: file, length, opening line, why it was picked.

## Rules

- Never claim a clip says something it does not. Keep questions with their answers.
- Platform captions are auto-generated: names and numbers can be wrong. The `cut` step recognises the clip again; check names against it.
- Clip only what the person may use. Their own videos, or content they have rights to.
- If there is no replay curve (small channels), say so; choose by the words alone.
- Speed: one `scan` per video, one `fetch` for all clips. Launching the downloader can itself take 20 to 40 s on some computers; the tool launches it once and cuts clips straight from the stream.
