# Understand, ask, plan, then edit

Do this for every video, before the first change. Every editing decision is yours, made from what is said and shown: the app measures and finds, it never decides.

## 1. Understand

1. `openvibecut brain <project> build`: every take heard and every frame measured. Every sentence with its time in the take and in the edit, what the screen does while it is said, and a picture of it (`production/brain/stills/`); lines said more than once, notes to the editor, long pauses, every whole-picture change. Read all of it and open every sheet: understand each line by what is heard and seen together, and choose between takes by both.
2. `openvibecut watch <project>` measures every frame and writes `production/watch.md`. Open every sheet it lists. For a moment you cannot judge, `openvibecut frame <project> --at T`.
3. Write `production/brain/understanding.md`: what the video is and who it is for, its sections with times, the line that matters most, each retake and its best take (complete, fluent, said with the most conviction: usually, not always, the last), the notes to the editor (remove them, and do what they ask), what is on screen when.
4. Restate the request in one line: what, where (anchored to the words), how it should feel, in which style. Ask what only the person can answer.
5. After the plan is agreed, edit from the same facts: the cut is a paper edit (`openvibecut cut <project> --spans "take from-to [+room]; ..."`, the lines to keep in order, on word edges), and the camera is set from where the action is while each line is said (`openvibecut focus <project> --focus "t zoom x y; ..."`), after the cut. Log every choice with `brain decide`. B-roll laid over the take moves with the words under it when you recut, and is removed (and reported) when they are cut. Short form: the pace comes from the person's cut settings (pause, fillers, word margins) or their studied style, so check them before cutting; open on the strongest line, which may come from late in the take.

Write down who is speaking and where they are in the frame, what the room is like, where words fit without covering a face, which colour in the picture can carry the key words, and for each line what it is: hook, claim, story, number, list, turn, payoff.

## 2. Choose one look

One sentence: type, colour, how things move. Everything in the video obeys it. Do not use everything at once: one caption style, one animation, one transition family, and effects only where a line earns one.

## 3. Plan

Fill the table in `production/plan.md`, line by line, each row anchored to the words it is about (quote them, with the take time). Show it to the person with `say . "ask: Plan: ... | Go ahead | Change the plan"` and wait for a yes. Change it, then build, and write each decision with `brain <project> decide --what ... --why ...`.

Edit like a person who understood the video, not like a rule: cut on word edges, never through a word; keep a breath after a key claim; on a screen recording move the camera to where the action is (`brain` shows where), and give the full screen back when the whole page changes; never zoom on a timer.

| What the line is | Reach for | Read |
| --- | --- | --- |
| Hook | Huge word behind the head, a punch in | `word-behind.md` |
| Ordinary talking | Captions only. This is most of the video | `type.md` |
| The word a line turns on | A marked word, or a headline style once | `type.md` |
| Number or result | `big-number`, or a chart from real figures | `motion.md` |
| List or steps | `checklist`, `notes` | `effects` list |
| New idea | `tr-whip` or a punch. Plain cut everywhere else | `cutting.md` |
| Aside, memory, mistake | One effect that means it | `effects` list |
| Nothing to show | Nothing | |

## 4. What there is

| Thing | List it | Add it |
| --- | --- | --- |
| Caption styles and animations | `captions-styles` | `captions --style ID --animation ID` |
| Effects, transitions, moving backgrounds | `effects` | `effects --add ID --at S` |
| Camera moves | `camera` | `camera --shot ID --move M` |
| Sounds | `sfx` | `sfx --add KIND --at S` |

Caption animation by mood: `wordFocus` calm and premium, `wordSmear` fast and punchy, `wordRise` friendly, `maskUp` elegant headline, `wordPop` playful. One per video.

Moving backgrounds sit behind a cut-out person or a graphic. Use one only when the room itself is the problem.

## 5. Check

`openvibecut stills <project>`: no face covered, words readable, one idea per moment, no two shots alike. Then say what you did and what you left plain.
