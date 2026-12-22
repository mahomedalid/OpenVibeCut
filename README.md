# OpenVibeCut

**A complete video editor on your computer, run by the coding agent you already use.**

Add your footage and say what you want. Your agent cuts, captions, frames and animates it. You change anything by hand in the browser, then export. Free, no account, no watermark, no API keys.

[Website](https://openvibecut.com) · [Docs](https://openvibecut.com/docs) · [Command line](docs/commands.md)

[![Sponsor](https://img.shields.io/badge/Sponsor-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/manoswe)

![The OpenVibeCut editor: media panel, preview, agent chat and a timeline with captions, graphics, video, camera, sound and music tracks](https://media.openvibecut.com/demo/OpenVibeCut_Editor.png)

## What it does

| | |
| --- | --- |
| **Understands first** | Your agent hears every take and measures every frame, sees a picture of every sentence, finds retakes and notes you left for the editor, then asks and plans with you before it edits. |
| **Cuts** | Joins your clips and removes pauses, filler words and retakes, or cuts to your agent's paper edit on word edges, keeping the best take. B-roll moves with its words. Split, trim, delete or restore any shot. |
| **Timeline** | Video, captions, graphics, camera, sound and music, each on its own track. |
| **Captions** | Timed to every word: 67 styles and 21 animations. Fix any word, and set colour, font and spacing per caption. |
| **Camera** | Push-ins, punch-ins and zooms, shot by shot, and a camera that follows the action in a screen recording. |
| **Effects** | 103 built in: cards, social posts, effects that go behind you, scenes, carousels, transitions and moving backgrounds. |
| **Motion graphics** | Launch films, product demos and remakes of a reference, built as editable layers. |
| **Sound** | Effects placed on what happens on screen, and your own music under the voice. |
| **By hand** | Add text, shapes and images, drag them on the preview, undo with ⌘Z and restore from History. |
| **Styles** | Use a built-in style, or have your agent study videos you like and keep your own. |
| **Brand kit** | Your colours, fonts, logos and the names captions must spell right. |
| **Export** | MP4, WebM, MOV or GIF, up to 4K at 60 frames a second, rendered on your computer. |

## Install

You need Windows 10 or newer, macOS or Linux with a desktop screen, Node 22.18 or newer, Google Chrome and a coding agent such as Claude Code, Codex or GitHub Copilot in VS Code.

macOS and Linux:

```bash
curl -fsSL https://openvibecut.com/install.sh | bash
```

Windows, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/manoswe/OpenVibeCut/main/install.ps1 | iex
```

Windows, in Command Prompt (cmd):

```bat
powershell -ExecutionPolicy Bypass -c "irm https://raw.githubusercontent.com/manoswe/OpenVibeCut/main/install.ps1 | iex"
```

Open a new terminal afterwards so it finds `openvibecut`.

All of these install the latest release.

The app goes into `~/.openvibecut` and your videos into `~/OpenVibeCut`. If the installer says the command is not on your PATH, follow the line it prints.

These installers install the upstream release. To run the code from your fork locally, use the source steps below.

## Start

```bash
openvibecut            # leave it running, then open http://127.0.0.1:4500
```

1. In **Settings**, say who the videos are for and add your brand kit. Optional.
2. On the home page, add your footage, write what you want and pick a shape: 9:16, 4:5, 1:1 or 16:9.
3. Connect your agent.
4. Answer its questions as they appear, change anything by hand, and press **Export**.

## Connect your agent

The installer adds the command for you. Restart the agent, then type:

| Agent | Type |
| --- | --- |
| Claude Code | `/openvibecut connect` |
| Codex | `$openvibecut connect` |
| GitHub Copilot in VS Code | Open `.github/prompts/openvibecut.prompt.md` from Chat, or run `/openvibecut connect` |

Any other agent: press **Connect agent** in the app, choose **Other** and paste the prompt into it. Your agent works on your own plan.

<details>
<summary>Connect over MCP instead</summary>

Use absolute paths:

```bash
claude mcp add openvibecut -- node /path/to/openvibecut/src/cli.ts mcp /path/to/project
codex mcp add openvibecut -- node /path/to/openvibecut/src/cli.ts mcp /path/to/project
```

Any other MCP client: command `node`, args `/path/to/openvibecut/src/cli.ts mcp /path/to/project`.
</details>

## Update and fix

```bash
openvibecut update     # newest version, your cloned styles are kept
openvibecut doctor     # says ok, or what to fix, line by line
```

## Your files

Footage, projects, speech recognition and exports stay on your computer. What your agent reads to edit, such as the transcript and still frames, goes to its provider under your agreement with them.

## Run from your fork

```bash
git clone https://github.com/mahomedalid/OpenVibeCut.git
cd OpenVibeCut
npm install && npm run build
npm run home           # then open http://127.0.0.1:4500
npm run typecheck && npm test
```

Folders and how the parts fit: [docs/internals.md](docs/internals.md) and [docs/how-it-works.md](docs/how-it-works.md).

## Support

OpenVibeCut is free. If it saves you time, you can [sponsor it on GitHub](https://github.com/sponsors/manoswe) or [buy me a coffee](https://buymeacoffee.com/manojkumar20).

[![Sponsor OpenVibeCut](https://img.shields.io/badge/Sponsor-OpenVibeCut-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/manoswe)

Contact: [hello@openvibecut.com](mailto:hello@openvibecut.com)

## License

OpenVibeCut is open source under the [GNU AGPL-3.0](LICENSE). Use it for anything, including paid client work, and keep everything you make with it. If you distribute a modified version, or run one as a service for others, you must publish your source under the same licence. If you build on OpenVibeCut, you must also keep the credit described in [NOTICE.md](NOTICE.md); videos you make need no credit. The name "OpenVibeCut" and its logo are not covered by the licence; see [CONTRIBUTING.md](CONTRIBUTING.md).
