---
name: style-8
description: The built-in "Night Class" editing style, premium storytelling for talking-head video. Full-frame b-roll chosen line by line, a stage lit from the footage's own room, and a speaker whose head breaks out of their window, all joined by one frame that opens, closes and changes shape. Holds the method for planning b-roll per video, a scene kit and a hook for graphics drawn for one video. Read when a video is to be edited in Night Class.
---

# Night Class: the design system

The viewer sees one of three things: **the speaker** (their real room, filling the frame), **a cover** (footage of what
they are talking about, filling the frame), or **the stage** (one thing that shows the idea, the speaker in a window
below it, head out over its edge). One idea joins them: **the frame**. It opens to the whole screen, closes to a window,
and turns from one shape into another.

What stays the same from video to video is that frame, the captions, the pace and the finish. **What is shown never
is.** The footage, objects and drawn graphics come out of this video's own words. If a scene list would fit another
video after swapping the captions, it is not planned yet.

Read with it: `skills/motion/talking-head-b-roll/SKILL.md` (planning and timing), `skills/pro-editor/SKILL.md`
(cutting, framing), and the taste skill's `references/motion.md`.

## 1. Plan the b-roll from this video

1. `brain . build`, then read every sentence against its stills.
2. **List the subject.** Eight to twelve things that can be filmed or photographed and belong to this speaker: their
   tools, place, product, customer, the action they do, the result they get. This list is what you search for.
3. **Write `production/beats.md`**, one row per line:

| Time | Said | What the line does | View | What is shown | Why this and not something else | Source |
|---|---|---|---|---|---|---|

4. Choose the view from what the line does:

| The line… | View |
|---|---|
| greets, turns ("but"), gives a verdict, asks for something | `full`: the face is the point |
| names an action, a place, a process, a result that can be filmed | `cover`: show it happening |
| names several things in a row, a number, a change, a mechanism | `split`: build it on the stage |

5. Then read down the column. Fix it if any of these is true:
   - the speaker is off screen for the first or the last line
   - more than 8 s of the speaker alone, or more than 7 s without them
   - the same kind of picture twice in a row, or the same clip twice in the video
   - a picture that matches a word and not the meaning ("running a business" is not a person running)
   - a row whose "why" would suit any video

A line that needs nothing gets nothing. Fewer, clearer pictures beat one per line.

## 2. Find the footage

In this order, and say where each came from:

1. **Theirs**: other parts of the recording, their earlier posts, screen recordings, product shots. Ask for it by name:
   "a clip of you filming a product".
2. **Free stock footage** whose own page states a licence that allows it. Check every clip: sites mix free and
   restricted ones side by side. `node <taste skill>/scripts/assets.mjs --video "<subject>"` searches open collections.
3. `broll . --what "<subject>" --kind video`: they pick on Pinterest, and it must be theirs to use.
4. **A real object**, cut out: a public-domain or CC0 photo, then `remove-background`. Look at the result on a flat
   colour; white and shiny things lose their body and need a mask by hand.

Tell them what you will download and from where, and get a yes. Search the action and the light ("hands packing order
warm"), not the topic ("business"). Look at frames from the start, middle and end before you choose. Turn down
people posing at the camera, and anything with a readable brand, name or interface text that is not theirs. Take the
largest size: a cover crops a landscape clip to a third of its width, so use 4K for covers.

Never present a stand-in as their work, and list every stand-in when you report. Never use another creator's posts.

**Cut and grade every clip** so different sources look like one shoot:

```bash
node <this folder>/clip.mjs <project> <video> <start> <length> <name> <accent>   # prints the <video> tag
```

Start on movement that is already happening. The clip must run from half a second before its `at` to just after it leaves.

## 3. The scenes

`full`: `{ from, to, view: 'full', punch }`. A `punch` of 1.1 to 1.25 on a short verdict line is a hard cut in. `behind`
puts something between the speaker and their room: `{ clip, at }` for footage shot on black (notes, sparks, smoke), or a
word when there is headroom (`head` 0.17 or more).

`cover`: `{ from, to, view: 'cover', shots: [{ clip | image, at, focus, by }] }`. It rises over the speaker, or opens
out of the picture on the stage. Inside it,
shots change by a plain cut on the word; `by: 'wipe'` only where the meaning turns. `focus` ("30% 50%") keeps the
action in the vertical crop. `over: '<name>'` lays a drawn graphic on a shot.

`split`: `{ from, to, view: 'split', block, data }`:

| Block | For | data |
|---|---|---|
| `deck` | things named one after another, each landing on the last | `items: [{ clip or image, at, focus }]` |
| `morph` | one thing becoming another: the frame changes shape | `a, b: { clip, focus, shape: 'phone', 'wide' or 'square' }, at` |
| `object` | a real thing that is named, cut out | `items: [{ image, at }]` |
| `figure` | one number they said | `value, prefix, suffix, label, at` |
| `retention` | people staying to watch. It pictures the idea and has no figures | `clip, focus` |

**Draw what no block can say.** These are a start, not the menu. When a line explains how something works, draw that, for
this video only:

```js
NIGHT.define('day', (k, stage, data, from, to) => {   // stage is 1080 x 700; as `over`, the whole 1080 x 1920
  const ring = k.el(stage, '', '<svg …24 marks…></svg>');
  k.from(ring, { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 0.6, ease: k.OUT }, from);
  k.tl.to(ring.querySelectorAll('rect'), { attr: { fill: k.accent }, stagger: 0.03 }, data.at);   // fills on "24"
});
```

Ask what moves in the thing itself (a queue shortens, a price splits, a route is travelled) and animate that. It uses
`var(--ink)` and `var(--accent)`, thick shapes, and no labels, pills, badges, icons or interface that is not real.
Never invent figures, prices, results, views, quotes or logos.

## 4. Motion

| | |
|---|---|
| Arrives | `k.OUT`, 0.6 to 0.8 s, from a direction that means something: lands on, opens from, rises to |
| Changes shape or place | `k.MOVE`, 0.7 to 0.9 s |
| Leaves | `k.EXIT`, about 0.25 s |

- No bounce, no overshoot, no blur as an entrance, no fade on its own.
- The structure of a picture leads by about 0.2 s. A number or a result lands on its word. A punchline is withheld.
- Give things that arrive differently in meaning different entrances. Then hold: footage drifts slowly, nothing else moves.
- **One signature moment per video**, on the line that matters most. Everything around it is quieter.

## 5. Build

```bash
node <this folder>/setup.mjs <project> <original footage> <a good second>   # kit, fonts, theme colours
npx hyperframes remove-background assets/take.mp4 -o assets/cutout.webm     # take.mp4 is the finished cut
```

**The stage takes the footage's own light.** Setup prints the `theme`: a wash of their room, its strongest light as the
accent, and `ground: 'light'` for a bright room or `'dark'` for a dim one.

**Keep landscape footage landscape.** Make `take.mp4` the whole 16:9 frame (1920x1080), speaker in the middle, and pass
`aspect: 16 / 9`; the window is then 16:9 with head, shoulders and room. Cut out from a 1280x720 copy to save time.
Leave `aspect` out for a vertical take. Look at a still of the cut-out: thin still things such as a mic stand come out see-through.

`index.html`, in this order (the order is the depth):

```html
<div id="room"><div><video id="take" class="clip" data-start="0" data-duration="D" data-track-index="1" src="assets/take.mp4" data-has-audio="true" playsinline></video></div></div>
<div id="front"><div><video id="cutout" class="clip" data-start="0" data-duration="D" data-track-index="2" src="assets/cutout.webm" muted playsinline></video></div></div>
<div id="night"></div>
<div id="clips"><!-- the tags clip.mjs prints, each on its own track --></div>
<!-- the captions sub-composition, then the sounds -->
```

Scripts: `gsap.min.js`, `nightclass.js`, `rvcap.js`. Then:

```js
const tl = gsap.timeline({ paused: true });
NIGHT.build(document.getElementById('night'), tl, {
  duration: 34.9,
  theme: { accent: '#ffae3d', room: 'assets/room.jpg', ground: 'dark' },   // from setup
  head: 0.09,        // top of their head in the frame, 0 to 1: look at a still
  aspect: 16 / 9,    // width over height of take.mp4
  scenes: [ /* from beats.md */ ],
});
window.__timelines.main = tl;
```

Scenes meet: one's `to` is the next one's `from`. Every `at` is in video seconds, the moment the word is said; the kit
leads by itself. `card` sets how large the picture in the window is (0.355 for 16:9, 0.68 for vertical).

## 6. Captions: the headline of every scene

`neon-serif`, three parts `small | KEY | small`: quiet white words, and the one word the line turns on in a large
glowing italic serif, in the colours setup prints.

```html
<div id="c01" class="clip" data-start="0.96" data-duration="1.68" data-track-index="1" data-look="neon-serif" data-colour="#ffdfa6" data-gradient="#ff9a1f" data-words="0.00 0.24 0.48 1.12">
  <div style="left:60px;top:200px;width:960px;font-size:108px;line-height:1.2;text-align:center">I'm your | UGC creator |</div>
</div>
```

- One phrase of 2 to 6 words. `data-words` has one time per word, from the start of the caption.
- Stage: at the top (`top:200px`). Full and cover: low, on the chest (`top:1350px`, `112px`).
- They are the only words on screen. Never repeat one in a graphic.
- Fix what the transcriber misheard, and tell the person which words you changed.

## 7. Sound

Voice first. `whoosh` as the frame moves, `pop` as something lands, `boom` on a punch-in, `ding` on the payoff, at 0.2 to
0.35. Plain cuts and captions are silent.

## 8. Look before you deliver

Take a still at every scene's middle and in the middle of every move. Then ask of each: is the action inside the crop, can
the caption be read, is the head clear of the picture above it, does it look like the same shoot as its neighbours, and
would someone with the sound off know what the line is about?
