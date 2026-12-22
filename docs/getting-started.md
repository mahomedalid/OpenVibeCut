# Getting started

## You need

- Node 22.18 or newer
- Google Chrome
- A coding agent such as Claude Code or Codex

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

Restart the agent, then type `/openvibecut connect` (Claude Code) or `$openvibecut connect` (Codex). Leave it running: it waits for what you do in the browser. It stops on its own after 30 minutes with nothing to do, so type connect again when you come back.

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
