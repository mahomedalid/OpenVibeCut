# Getting started

## You need

- Node 22.18 or newer
- Google Chrome
- A coding agent such as Claude Code, Codex or GitHub Copilot in VS Code

## Install

```bash
curl -fsSL https://openvibecut.com/install.sh | bash
```

On Windows, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/manoswe/OpenVibeCut/main/install.ps1 | iex
```

Windows, in Command Prompt (cmd):

```bat
powershell -ExecutionPolicy Bypass -c "irm https://raw.githubusercontent.com/manoswe/OpenVibeCut/main/install.ps1 | iex"
```

Open a new terminal afterwards so it finds `openvibecut`.

All of these install the latest release.

These commands install the upstream release. To run your fork locally instead:

```bash
git clone https://github.com/mahomedalid/OpenVibeCut.git openvibecut
cd openvibecut
npm install && npm run build
npm run home
```

Open http://127.0.0.1:4500.

## Connect your agent

If you used the installer, it has already added the `openvibecut` command. From a clone, add it once:

```bash
node src/cli.ts install
```

Restart the agent, then type `/openvibecut connect` (Claude Code), `$openvibecut connect` (Codex), or use the `/openvibecut` prompt in VS Code Copilot Chat. Leave it running: it waits for what you do in the browser. It stops on its own after 30 minutes with nothing to do, so type connect again when you come back.

### GitHub Copilot in VS Code

Open this repository in VS Code with GitHub Copilot Chat enabled. The repository provides:

- `.github/copilot-instructions.md` for project-wide Copilot instructions.
- `.github/agents/openvibecut.agent.md` for an OpenVibeCut editing agent.
- `.github/prompts/openvibecut.prompt.md` for `/openvibecut` chat prompts.
- `.github/skills/openvibecut/SKILL.md` for the OpenVibeCut workflow.
- `.vscode/mcp.json` for the local OpenVibeCut MCP server.

When Copilot offers the MCP server, enter the absolute path to the video project you want to edit. You can also run `node src/cli.ts home` and use the VS Code tasks under **Terminal > Run Task**.

With another agent, copy the connect prompt shown in the app and paste it into the agent.

## Check the setup

```bash
node src/cli.ts doctor
```

Each line says `ok` or what to fix.

## First video

1. In Settings, add who the videos are for and, if you have one, your brand kit. Optional, and it saves repeating yourself.
2. On the home page, add your footage, say what you want, pick a shape and optionally a style.
3. Answer the agent's questions as they appear.
4. Watch it back, change what you like, press **Export**.

Speech recognition runs locally. The app asks before downloading a model.
