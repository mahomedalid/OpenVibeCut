# Motion graphics

A graphic earns its place when it shows what words alone cannot: a number, a list, a before and after, a name, a product.

## When to add one

| Said in the take | Graphic | `data-anim` |
| --- | --- | --- |
| A number or result | Big figure | `slam` |
| "Three things" | List that builds, one line per point | `left` or `rise`, with `data-delay` |
| A name or handle | Lower third | `left` |
| A key phrase | Words arriving one by one | `words` |
| A tap, link or button | Cursor and ripple | `cursor`, `ripple` |

One graphic at a time. Keep it off the face and inside the safe area. Hold it at least 0.3 s per word.

## Where it lives

Decide per moment, and vary it:

| Placement | When | How |
| --- | --- | --- |
| Behind the person | The idea is big and they should stay on screen | A cut-out effect (`openvibecut effects`, marked cut-out), with their word, number or picture |
| Beside or above them | Supports what they say: a label, a figure, a screenshot | `motion.html`, off the face, nothing boxed unless it is a real object |
| The whole scene | The thing itself is the point: a product, a screen, a comparison | A moving background plus one large object |

## Looking premium

For a talking head start from `word-behind.md`. Prefer a ready effect (`openvibecut effects`) to drawing your own: they are built and checked. Draw your own only for a real thing the video talks about.

- Never: a list or a headline on a black screen, a grid of dots or shapes standing for an idea, a flat coloured rectangle holding words, a strike-through list.
- Black or flat full-screen scenes only when the person asks for them.
- Type straight on the picture, with a soft shade behind where needed. A card only when it is a real thing: a message, an invoice, an app window.
- Surfaces are solid, with one soft shadow. No glass, no coloured borders, no gradient fills on cards.
- Big and few: one object per scene, filling most of the width, lots of air.
- Not only words. If a scene is a headline on black, it should have been a caption: show the thing instead.
- Never the same layout twice in a row.
- It keeps moving while held (slow push or drift), and parts arrive one after another with `data-delay`.

## How to add one

Graphics live in their own file, so the cut underneath stays untouched. `compositions/motion.html` (9:16 shown):

```html
<template>
  <style>
    #motion-q { position:absolute; left:0; top:0; width:1080px; height:1920px; overflow:hidden; pointer-events:none; font-family:'Inter',sans-serif; }
    #motion-q .clip, #motion-q .stage { position:absolute; left:0; top:0; width:1080px; height:1920px; }
    #motion-q .stage > div { position:absolute; box-sizing:border-box; }
  </style>
  <div id="root" data-composition-id="motion" data-width="1080" data-height="1920" style="position:absolute;inset:0">
    <div id="motion-q">
      <div id="mg-1" class="clip" data-scene="" data-start="2" data-duration="2" data-track-index="1">
        <div class="stage">
          <div id="mg-1-figure" data-anim="slam" data-delay="0.1" data-dur="0.4" style="left:90px;top:420px;width:900px;font-size:240px;font-weight:900;text-align:center;color:#ffffff">3x</div>
        </div>
      </div>
    </div>
  </div>
  <script>window.FX.motion('motion', DURATION);</script>
</template>
```

Replace `DURATION` with the video's length, and mount it once in `index.html`, inside `main`:

```html
<div id="motion" data-composition-id="motion" data-composition-src="compositions/motion.html" data-start="0" data-duration="DURATION" data-track-index="4" data-track-kind="graphics" data-width="1080" data-height="1920"></div>
```

Each element with an id shows in the timeline's Layers rows from its `data-delay`, with its entrance marked.
