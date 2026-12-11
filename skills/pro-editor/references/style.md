# Cloning a style

A style is a set of measured habits that later videos follow. The **Styles** page keeps each one in `../.styles/<name>/` beside the projects: `style.json` (the habits), `sheets/` (stills) and `STUDY.md` (how to fill in captions and graphics). A project edited in a style says so in `production/style.md`.

## Learn it

From a reference (add it as the project's reference video) run `openvibecut frames <project>`. From the person's own finished edit, read its files. Record numbers, not adjectives:

1. **Cuts:** average and longest shot length, how the first 3 s are built.
2. **Camera:** which moves, how often, on what kind of line.
3. **Type:** words per caption, case, size as a share of width, position, colours, entrance. Find the closest styles and animations in `openvibecut captions-styles <project>`, then save with `openvibecut captions-templates <project> --save --name <name> --look '{json}'` (its `style.look` and `style.motion`).
   Do the same for graphics and full-screen backgrounds with `openvibecut effects <project>`: adopt what matches, and say what does not.
4. **Motion:** which graphics appear, how often, how they enter.
5. **Sound:** which effects land on what, and how loud the music sits under the voice.

## Apply it

Read the style note first, then work through the five skills using its numbers. Say where the new footage could not follow it.

## Limits

Copy habits (pace, framing, type treatment), not someone's footage, music, logos or face. Say so if asked to.

A take edited in a style already has retakes removed, motion graphics (`compositions/motion.html`), b-roll from `../.broll` and sounds, all chosen by simple rules. Check each against what is said and fix or remove what is wrong.
