# OpenVibeCut

Clone the style of a motion-graphics video with your own coding agent, then edit it in a local browser editor and export. No API keys: your agent uses its own login.

Requires Node 22.18+ and Google Chrome.

## Install (macOS and Linux)

```bash
curl -fsSL https://openvibecut.com/install.sh | bash
openvibecut            # then open http://127.0.0.1:4500
openvibecut update     # get the newest version
```

The installer also adds the `openvibecut` command to Claude Code and Codex, so there is nothing else to run.

## Work on the code

```bash
npm install && npm run build
npm run home                                   # then open http://127.0.0.1:4500
```

## Connect an agent

Add the MCP server (use absolute paths):

```bash
claude mcp add openvibecut -- node /path/to/openvibecut/src/cli.ts mcp /path/to/project
codex mcp add openvibecut -- node /path/to/openvibecut/src/cli.ts mcp /path/to/project
```

Any other MCP client: command `node`, args `/path/to/openvibecut/src/cli.ts mcp /path/to/project`.

## Layout

- `src/core` project format, animation, canvas renderer (shared by preview and export)
- `src/editor` browser editor, analyzer, WebCodecs exporter
- `src/server` local server and hidden-Chrome runner
- `src/mcp` agent tools

## Homepage

`npm run build && npm run home`, then open http://127.0.0.1:4500. **New video** asks for a shape (9:16, 4:5, 1:1, 16:9) and a style, and opens an empty editor. A video left unnamed is `untitled-1`, `untitled-2` and so on. Each style plays beside the choices: from `styles/<style-id>/preview.mp4` if present, else the first video a cloned style was learned from, else a drawn animation. Preview footage is never part of the app. Rename, duplicate, delete and restore videos, and download exports. Deleted folders move to `projects/.trash`.

From the terminal: `node src/cli.ts new projects/my-video --ratio 9:16 --layout captions`. Attach samples, brand files and links under References (Crew tab).

## Crew (several agents on one video)

No longer the main direction: the editor does not show the Crew tab (open a project with `#crew` to reach it). The `crew` commands still work.

## Staying in step

- Every edit, yours or an agent's, is written to `.studio/journal.jsonl` while the studio is open. A crew member receives what it has not seen as `updates` with each `crew next`; `crew <dir> news` shows it on demand.
- Team chat (Crew tab) shows agent-to-agent messages, progress and edits in plain sentences, and lets you write to everyone, a role or one agent. Agents read it at their next step.

## Agents

One list everywhere. The **Editor** is the default: any agent that runs `inbox <dir> --wait` holds that seat, appears in the Agent tab, Crew tab and `@` list, and receives requests, tasks and team messages through that command. Director, builders, writer and critic are added only when needed, with `crew <dir> join`.

## Who gets a message

| Where you type | No crew connected | Crew connected |
|---|---|---|
| Agent tab (asks for an edit) | Waits in the inbox; exactly one listening agent takes it | One member gets it as a task: the one you `@name`, otherwise a free editor, builder or director |
| Team chat (talk) | Agents read it when they join | The `@named` members, or everyone |

`@builder` means the first free builder, `@builder-2` that one agent, `@all` tells everyone and assigns nobody. Naming several in the Agent tab: the first does it, the rest are told.

## Editing a take

1. **Add your files** to the Library (drop them anywhere in the editor): talking clips, screen recordings, b-roll, screenshots, music.
2. **Connect your agent** (the editor shows the prompt to paste, once).
3. Press **Edit my video**, or run one part: **Cuts**, **Captions**, **Camera**, **Motion**, **Sound**. Each shows how much of it is on the timeline. Or just type what you want.

Tools the agent uses: `cut <video> [--clips a,b]` (joins talking clips, removes pauses, fillers and retakes), `captions`, `camera`, `sfx`, and the HTML compositions for graphics.

Timeline and library pictures are one sprite sheet per video, decoded in the browser with WebCodecs and cached; a browser that cannot decode a file falls back to stills from the server.

**Styles** page: built-in styles, or clone a creator from an Instagram profile or reel links, a YouTube or TikTok channel, or video files. Links need `yt-dlp`: the page offers to download it (one file, checksum checked, kept in `~/.openvibecut/bin`). An Instagram profile opens a separate Chrome window where you sign in yourself; that sign-in is kept in `<projects>/.instagram` and can be forgotten from the page. Instagram's terms limit automated access, so use it at your own risk.

Retake removal is rule based and written for English.

**Your agent does the seeing and designing.** Paste the connect prompt into Claude Code or Codex once; it waits on `openvibecut agent <projects> --wait 600` and takes jobs: *study* a cloned style (watch the videos, write `recipe.json`) and *edit* a video in a style (`production/EDIT.md`), plus whatever you type in the editor. A new style cannot be cloned until an agent is connected. Using your agent counts against your own plan.

## Studio (editor for HTML compositions)

```bash
npm run build
node src/cli.ts studio projects/leo-hf path/to/reference.mp4   # reference is optional
node src/cli.ts say   projects/leo-hf "working on the title"    # agent: report a step
node src/cli.ts inbox projects/leo-hf --wait 600 --model "x"    # agent: read requests (--agent, --model label who is connected)
```

Edits from the studio and from any agent go to the same files in `compositions/`. Change history lasts while the studio is running.

## Templates, footage and remakes

- **Motion templates** (`src/server/motion.ts`): videos built in HTML with a generated soundtrack. The homepage's Inspiration offers one (`SHOWN` in `src/studio/Templates.tsx`; the others build with `new --template`): `teammate`, a 30s shot-for-shot remake of a reference. Its words are editable and its logo and people are slots. Cameras and tile moves are keyframes in the markup (`data-anim="keys"` / `"box"`), so agents and people can retime them.
- **Reference videos** live outside the product, in `<projects>/.inspiration/<template-id>.mp4`. When one is there, Inspiration plays it and each new project gets a copy as `references/reference.mp4`; without it the card shows the remake itself.
- **Remake a video** is a CLI and agent workflow (see below); recognition is local (`npx hyperframes models install parakeet` once on a new machine).
  - **Settings** (your name at the bottom of the homepage sidebar) has three pages, saved as you change them and kept on this computer:
    - **Context**: whether the videos are for a *creator* (a person on camera) or a *brand* (a company that speaks as itself), then who you are or what the brand is, your audience, your voice and style, what to never do, and facts your agent should know. `node src/cli.ts context <project>` prints it for an agent, and `AGENTS.md` tells agents to read it first.
    - **Brand kit**: colours, fonts, logos, images and font files (PNG, JPG, WebP, GIF, SVG, WOFF, WOFF2, TTF, OTF, 30 MB each, stored in `.brand/` beside your projects), and names and terms captions must spell right. The context command copies the files into the project's `assets/brand/` so agents use your real logo and fonts.
    - **Speech**: Parakeet or a Whisper model, spoken language, optional sound preparation for recognition only (all off by default, with a "Check my audio" measurement that only suggests), and the speech models: where they are stored, move them to another drive (copied, size-checked, then removed from the old place, with a link left where HyperFrames looks), go back to the default, or delete one. Nothing downloads unless you press Install or allow a Whisper model.
- **Where it is posted, and the closing card**: when you describe a video or edit a take you pick where it will be posted (Instagram, YouTube, TikTok, somewhere else, several at once). The frame follows (vertical for Reels and TikTok, wide for YouTube), and an optional closing card asks viewers to follow or subscribe, then like, share, save or comment, with the handles and links saved under Settings > Context. The card is ordinary clips on its own track (`compositions/endcard.html`), so you and your agent edit it like anything else. CLI: `endcard <project> [--platform instagram,youtube] [--replace]`.
- **Captions in the editor**: the Captions tab makes captions from the speech in the project's video clips (trim, start time and speed are respected). Each caption is a clip `cap-001`… with a text element `cap-001-t` in `compositions/captions.html`, so it shows as its own row in the timeline, can be dragged and trimmed there, edited in the tab or the inspector, added at the playhead, or deleted. Your agent can do the same from chat: `node src/cli.ts captions <project> [--replace] [--source clip-id] [--template id] [--clear]` (`captions-templates` lists the looks) (documented in the project's `AGENTS.md`). **Caption styles**: 14 everyday styles that follow the voice, 45 headline styles for single moments, and 20 animations, picked for all lines or one line in the Captions tab, or with `captions <project> --style id` and `captions <project> --set cap-001 --style id [--animation id] [--place top|middle|bottom] [--text 'a | b']` (`captions-styles` lists them). Paid fonts are used only if installed on the computer. **Caption looks**: the editor's Captions tab also holds your own looks. Drop a reference (a video or screenshot with captions you like) and your agent measures it and saves a look (`captions-templates <project> --save --name N --look '{json}'`), which you pick per video; six starting points come built in. There is no caption template page in Settings.
- **Remake a video**: a reference is measured in the browser, becomes one slot per shot on the same clock, writes `production/reverse.md` with frame sheets, and queues the study-and-rebuild request for your agent.
- **Pro editor skill**: `skills/pro-editor/`. `openvibecut review <project>` checks pacing, reading time, safe areas, empty slots and sound.
- Only ship templates made from material you own. Do not bundle other companies' videos, logos or music.

- **Watching an agent work**: while an agent is working, the editor shows a named cursor gliding to the element it is on (the id it passes to `say`), a live outline, a step label, and the matching clip lit in the timeline; the playhead follows it. An agent that needs something (a logo, a photo, a choice) asks with `say . "ask: question | choice | choice"`; the person gets a card with the choices and a reply box, and the answer arrives as the agent's next request. *Difference* in the reference switcher blends the reference with the project: black means the same frame.

- **Reverse engineering**: a remake is built from motion-graphics layers only: the analysis is drawn as editable layers on the same clock with the reference's sound, then an agent refines each shot until it matches. The reference footage is never placed in the video. `match` (and the editor's Match tab) renders the rebuild without the stand-ins and measures how close it is to the reference in pixels, per shot, with where it is off; `frames` extracts every frame of every shot as sheets plus a per-frame record of what changes (made automatically for a remake); `frame` cuts exact frames and crops (logos, icons) out of the reference. Analysis builds a motion map per shot (background, text lines, blocks, movers with paths) so the rebuild starts with real colours, boxes and timings, and `match` names the element a difference sits on.

The Captions panel lists every word on screen, including text the edit drew as graphics. Each caption can have its own accent colour, text colour, font and letter spacing (in the Style view, or `captions --set … --colour --base --font --spacing`).
