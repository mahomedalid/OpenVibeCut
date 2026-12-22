---
description: Connect GitHub Copilot to OpenVibeCut or control the local editor
agent: openvibecut
---

Interpret the text entered after `/openvibecut` as the requested OpenVibeCut action.

Accepted actions:

- `connect`: start and watch browser jobs with `node src/cli.ts connect`
- `status`: run `node src/cli.ts status`
- `open`: run `node src/cli.ts open`
- `stop`: run `node src/cli.ts stop`
- `doctor`: run `node src/cli.ts doctor`

With no action, connect and keep watching. Do not perform edits that were not requested.
