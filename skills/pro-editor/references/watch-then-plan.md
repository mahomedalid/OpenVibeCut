# Watch, plan, then edit

Do this for every video, before the first change.

## 1. Watch

1. `openvibecut captions <project>` for the words and their times, if there are none.
2. `openvibecut watch <project>` measures every frame and writes `production/watch.md`.
3. Open every sheet it lists. For a moment you cannot judge, `openvibecut frame <project> --at T`.

Write down who is speaking and where they are in the frame, what the room is like, where words fit without covering a face, which colour in the picture can carry the key words, and for each line what it is: hook, claim, story, number, list, turn, payoff.

## 2. Choose one look

One sentence: type, colour, how things move. Everything in the video obeys it. Do not use everything at once: one caption style, one animation, one transition family, and effects only where a line earns one.

## 3. Plan

Fill the table in `production/plan.md`, line by line, and show it to the person (`say` with the choices). Change it, then build.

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
