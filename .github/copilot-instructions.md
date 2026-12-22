# OpenVibeCut

Follow [AGENTS.md](../AGENTS.md) and the repository conventions in it for every task.

OpenVibeCut is an agent-driven video editor with a Node.js CLI and a browser UI. Use the existing TypeScript modules and CLI commands; do not add a second editing API or bypass the project store.

Before editing a video project:

1. Read the project's `AGENTS.md`, `production/EDIT.md` and `production/context.md` if present.
2. Use the existing `node src/cli.ts ...` commands for project operations.
3. Keep changes confined to the requested project or source files.
4. Use `/openvibecut` for connect/status/open/stop/doctor or MCP operations.

Before finishing code changes, run:

```bash
npm run typecheck
npm test
npm run build
```

Never edit or weaken sponsor protection. The sponsor spots and their guarded files are protected by repository policy.
