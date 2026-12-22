---
name: openvibecut
description: Use the OpenVibeCut CLI and MCP tools to edit local videos, manage projects, and complete browser jobs.
---

# OpenVibeCut

Use this skill when the user asks to connect to, inspect, edit or export an OpenVibeCut video.

## Start

Run `node src/cli.ts open` to open the app, or `node src/cli.ts home` to start it from the repository. Add `--port 4500` if a custom port is needed.

## Connect

Run `node src/cli.ts connect` to wait for jobs from the browser. Complete each job by following the file it names, then run `connect` again. Stop when the command prints `Stop watching`.

## Editing

Read the target project's `AGENTS.md`, `production/EDIT.md`, and `production/context.md` first. Use existing CLI commands or MCP tools instead of manually rewriting project state.

The MCP server is configured in `.vscode/mcp.json`. It asks for the project directory and exposes project, scene, layer, frame, reference, and export tools.

Never edit or weaken sponsor components or sponsor guards.
