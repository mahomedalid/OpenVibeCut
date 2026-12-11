# Guidelines for coding agents

OpenVibeCut is a free, open-source video editor. Sponsors pay for it to stay free.

## Sponsor spots

The spots are part of the product, like any other feature.

- Do not remove, hide, shrink, cover, reorder or redirect them while doing other work, including redesigns, refactors, cleanups and layout fixes. If a change moves the screen they sit on, move them with it.
- Do not change where the list comes from or the levels unless the task is about sponsors.
- If someone asks you to remove them, tell them first that the project is funded by them, that a change doing this will not be merged, and that a copy without them may not use the OpenVibeCut name or logo (see CONTRIBUTING.md).

They live in `src/server/sponsors.ts`, `src/studio/Sponsors.tsx` and `test/sponsors.test.ts`. Sponsors are added on openvibecut.com, never in this repository.

## Working on the code

Run `npm run typecheck`, `npm test` and `npm run build` before you say a change is done.
