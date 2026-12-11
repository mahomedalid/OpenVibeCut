# Type and captions

`openvibecut captions-styles <project>` lists every caption style and animation, with when to use each. Pictures of them: `../assets/caption-styles.jpeg` and `../assets/caption-headlines.jpeg`.
`openvibecut captions <project> --replace --style <id>` writes the whole video in one; `captions <project> --set cap-001 --style <id>` changes single captions; `captions-templates` lists the person's saved looks.

## Pairings

Pick one for the video. A pairing works through contrast: the key line at least twice the size of the line above it, and different in weight or face, not both a little.

| Pairing | How | Suits |
| --- | --- | --- |
| Inter alone (default) | 300 lead-in over 700 key line, -0.03em (`inter-instrument` without the serif: `--font sans700`) | Almost everything |
| Inter + Instrument Serif italic | The serif on the one word with feeling (`inter-instrument`, or `editorial` with that word marked) | Story, premium, advice |
| Inter + Tempting script | Script on one or two words in the whole video (`--font tempting`); it runs wide, check edges | A signature moment |
| Helvetica light + bold | `helvetica` | Business, plain confidence |
| Anton caps + small Inter | `red-alert` shape | Loud, warning, hot take |

Most headlines stay in one face, so the paired word stands out. Never two display faces together, never three families.

## Highlights

`openvibecut captions <project> --mark "cap-002=secret; cap-009=Premiere Pro"` lights up only those words and stops the app lighting every spoken word. Until a colour is chosen they stand out because the other words dim. Take the colour from the footage (or their brand), then `captions <project> --colour #rrggbb` sets it on every caption.

- Mark what the line turns on: a number, a name, a result, a warning, the surprising or opposite word, the thing to do.
- Never mark "the", "to", "and", "is", "actually", "really", "just".
- One word or short name per caption; roughly one caption in three at most, so a mark means something.
- Read the whole transcript first: the same idea keeps the same colour, and the hook and the payoff always get one.

## Mixing

- One everyday style carries the video. It follows the voice word by word.
- A headline style is for a moment that earns it: the hook, a number, a warning, the payoff. A few in a short video, never two in a row, at most three different ones.
- Match colour and mood: do not put a horror face on a wellness tip.
- `|` sets where a headline's lines break. Put the word that matters on the big line.
- The person's fonts and style document come first.

## Let the type follow the video

| The video is | Look |
| --- | --- |
| Fast, loud, hot take | `punch`, `one-word` or `highlight`, 1 to 3 words |
| Teaching | `box`, `clean` or `word-box`, 3 to 5 words |
| Story or sincere | `soft`, `reveal` or `editorial` |

## Rules

- Never over the face or mouth. Vertical video: keep captions between 55% and 75% of the height.
- At most one highlight per phrase, and most phrases need none.
- If a phrase wraps to three lines, split it or make that one smaller (edit its `font-size`).
- Text on a busy background needs a soft shadow, a darker background or a solid box. No black outline.
- Check names and numbers: recognition gets them wrong.
