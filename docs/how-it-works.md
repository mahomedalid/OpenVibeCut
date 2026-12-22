# How it works

## Three parts

| Part | What it does |
| --- | --- |
| The app | A local server and a browser editor. Does the mechanical work: transcribing, removing pauses, drawing captions and effects, exporting. |
| Your agent | Claude Code, Codex, GitHub Copilot in VS Code or another coding agent you already use. Does the looking, deciding and designing. |
| The project folder | One folder per video. Both you and the agent edit the same files. |

OpenVibeCut has no AI service of its own and needs no API key. The agent runs on your own account and usage counts against your plan.

## From footage to finished video

1. **You create a video:** shape (9:16, 4:5, 1:1, 16:9), footage, an optional style, and a sentence about what you want.
2. **The app writes a job** (`production/EDIT.md`) and puts it in a queue.
3. **Your connected agent picks it up**, reads the transcript and stills, and asks you for anything it cannot know, such as a screenshot or a real number.
4. **It edits in passes:** cuts, captions, camera, motion graphics, sound. You watch each change appear.
5. **You adjust** on the timeline, or ask for a change in chat.
6. **You press Export.** The agent never renders the video itself.

## What is in a project

```text
my-video/
  index.html        the timeline
  compositions/     captions, effects, motion graphics (plain HTML)
  assets/           your footage, images, audio, fonts
  production/       the job, transcript, plan and settings
  AGENTS.md         instructions every agent reads
```

Everything is readable text apart from the media. Nothing is locked into a private format.

## Where your data goes

The app, your files and exports stay on your computer. Your agent is a different matter: transcripts, stills and anything else it reads are sent to its provider under your agreement with them.
