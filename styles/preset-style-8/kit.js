/* Night Class kit. A video is a list of scenes; the kit builds them on one GSAP timeline, so any frame can be sought.
 * One idea carries all the motion: the frame. It opens to the whole screen, closes to a window, changes shape.
 *
 *   NIGHT.define('years', (k, stage, data, from, to) => { ... });          // a graphic drawn for this video
 *   NIGHT.build(document.getElementById('night'), timeline, {
 *     duration, theme, head, aspect,                                       // printed by setup.mjs, or read off a still
 *     scenes: [{ from: 0, to: 1.3, view: 'full' },
 *              { from: 1.3, to: 4.1, view: 'split', block: 'deck', data: { items: [{ clip: 'c-camera', at: 1.4 }] } },
 *              { from: 4.1, to: 8, view: 'cover', shots: [{ clip: 'c-desk', at: 4.1 }] }],
 *   });
 *
 * `clip` is the id of a <video> in #clips. Every `at` is in video seconds: the moment the word is said. */
(() => {
  const CSS = `
  #room, #front { position:absolute; left:0; top:0; width:1080px; height:1920px; }
  #room > div, #front > div { position:absolute; left:0; top:0; width:1080px; height:1920px; transform-origin:0 0; }
  #room video, #front video { width:1080px; height:1920px; object-fit:cover; }
  .nc, .nc * { box-sizing:border-box; margin:0; padding:0; }
  .nc { position:absolute; inset:0; overflow:hidden; color:var(--ink); font-family:'Instrument Serif',serif; pointer-events:none; }
  .nc video, .nc-behind video { position:absolute; left:0; top:0; width:100%; height:100%; object-fit:cover; max-width:none; }
  .nc-bg { position:absolute; inset:0; overflow:hidden; background:var(--ground); }
  .nc-bg img { position:absolute; left:-10%; top:-10%; width:120%; height:120%; object-fit:cover; filter:var(--wash); }
  .nc-bg i { position:absolute; inset:-60px; background-image:radial-gradient(var(--dots) 1.5px, transparent 2.1px); background-size:36px 36px; -webkit-mask-image:radial-gradient(900px 1000px at 50% 40%, #000, transparent 85%); }
  .nc-bg u { position:absolute; left:-520px; bottom:-560px; width:1500px; height:1300px; border-radius:50%; background:radial-gradient(closest-side, var(--accent), transparent); opacity:var(--light); }
  .nc-edge { position:absolute; box-shadow:0 0 0 1.5px var(--rim), 0 50px 90px -20px rgba(0,0,0,.7); }
  .nc-scene { position:absolute; inset:0; opacity:0; } /* not visibility: the renderer turns that on for a running clip */
  .nc-shade { position:absolute; inset:0; background:linear-gradient(transparent 58%, rgba(0,0,0,.6) 76%, rgba(0,0,0,.45)); }
  .nc-stage { position:absolute; left:0; top:500px; width:1080px; height:700px; }
  .nc-behind { position:absolute; left:0; top:0; width:1080px; height:1920px; opacity:0; }
  .nc-behind.word { top:90px; height:auto; text-align:center; font-family:'Instrument Serif',serif; font-style:italic; line-height:1; letter-spacing:-.035em; white-space:nowrap; color:#fff8ee; }
  .nc-behind.clip { mix-blend-mode:screen; }

  .nc-frame { position:absolute; overflow:hidden; border-radius:36px; background:#000; box-shadow:0 0 0 1.5px var(--rim), 0 50px 80px -30px rgba(0,0,0,.8); }
  .nc-pic { position:absolute; inset:0; }
  .nc-shot { position:absolute; inset:0; overflow:hidden; background:#000; }
  .nc-shot::after { content:''; position:absolute; inset:0; background:linear-gradient(transparent 52%, rgba(0,0,0,.62) 74%, rgba(0,0,0,.35)); }
  .nc-over { position:absolute; inset:0; }
  .nc-object { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; }
  .nc-object img { max-width:800px; max-height:640px; filter:drop-shadow(0 50px 40px rgba(0,0,0,.55)); }
  .nc-figure { position:absolute; left:0; width:1080px; top:70px; text-align:center; font-style:italic; }
  .nc-figure b { display:block; font-weight:400; font-size:520px; line-height:.9; letter-spacing:-.04em; color:var(--accent); font-variant-numeric:tabular-nums; }
  .nc-figure em { display:block; font-size:104px; line-height:1; }
  .nc svg { display:block; overflow:visible; }
  `;
  const FONTS = `
  @font-face { font-family:'Instrument Serif'; src:url('assets/fonts/instrument-serif-latin-400-italic.woff2'); font-style:italic; }
  @font-face { font-family:'Instrument Serif'; src:url('assets/fonts/instrument-serif-latin-400-normal.woff2'); }`;

  // The stage takes the footage's own light: dim under a dim room, pale under a bright one.
  const GROUNDS = {
    dark: { '--ground': '#050403', '--ink': '#faf7f2', '--rim': 'rgba(255,255,255,.18)', '--dots': 'rgba(255,255,255,.09)', '--wash': 'blur(90px) saturate(1.3) brightness(.2)', '--light': '.42' },
    light: { '--ground': '#efece8', '--ink': '#15120f', '--rim': 'rgba(0,0,0,.1)', '--dots': 'rgba(0,0,0,.1)', '--wash': 'blur(90px) saturate(.7) brightness(1.5) opacity(.45)', '--light': '.16' },
  };

  // The motion language: everything arrives on OUT, everything that changes shape moves on MOVE, everything leaves on EXIT.
  const OUT = 'expo.out', MOVE = 'power3.inOut', EXIT = 'power2.in', LEAD = 0.2;

  const el = (parent, cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; parent.appendChild(e); return e; };
  const safe = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (p) => (p < 0.5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2);
  const from_ = (tl, e, a, b, at) => tl.fromTo(e, a, { ...b, immediateRender: true }, at);
  /** A picture filling its parent: { clip: 'id of a video' } or { image: 'path' }, with `focus` as "x% y%" when it is cropped. */
  const picture = (parent, { clip, image, focus = '50% 50%' }) => {
    const pic = el(parent, 'nc-pic', image ? `<img src="${safe(image)}" alt="" style="width:100%;height:100%;object-fit:cover;object-position:${focus}">` : '');
    if (clip) {
      const video = document.getElementById(clip);
      if (!video) throw new Error(`Night Class: no <video id="${clip}"> in #clips`);
      video.style.objectPosition = focus;
      pic.appendChild(video);
    }
    return pic;
  };
  const frame = (parent, box, shot) => {
    const f = el(parent, 'nc-frame');
    Object.assign(f.style, Object.fromEntries(Object.entries(box).map(([k, v]) => [k, `${v}px`])));
    return { frame: f, pic: shot && picture(f, shot) };
  };

  const BLOCKS = {
    /** Things named one after another: each lands on the last, which steps back. data: { items: [{ clip | image, at, focus }] } */
    deck({ tl }, stage, d, from, to) {
      const made = d.items.map((item, i) => {
        const at = i ? item.at - LEAD : from, { frame: f, pic } = frame(stage, { left: 80, top: 70, width: 920, height: 590 }, item);
        if (i) from_(tl, f, { y: 1500 }, { y: 0, duration: 0.8, ease: OUT }, at);
        else from_(tl, f, { clipPath: 'inset(46% 40% 46% 40% round 36px)' }, { clipPath: 'inset(0% 0% 0% 0% round 36px)', duration: 0.8, ease: OUT }, at);
        from_(tl, pic, { scale: 1.16 }, { scale: 1.04, duration: Math.max(0.6, to - at), ease: 'sine.out' }, at);
        return f;
      });
      d.items.forEach((item, i) => {
        if (!i) return;
        made.slice(0, i).forEach((f, k) => tl.to(f, { y: -34 * (i - k), scale: 1 - 0.06 * (i - k), filter: `brightness(${1 - 0.3 * (i - k)})`, duration: 0.8, ease: OUT }, item.at - LEAD));
      });
    },
    /** One thing becoming another: the frame itself changes shape. data: { a: { clip, focus, shape }, b: { ... }, at }
     *  shapes: 'phone', 'wide', 'square' */
    morph({ tl }, stage, d, from, to) {
      const SHAPES = { phone: { left: 352, top: 0, width: 376, height: 668, borderRadius: 58 }, wide: { left: 50, top: 60, width: 980, height: 551, borderRadius: 30 }, square: { left: 220, top: 10, width: 640, height: 640, borderRadius: 40 } };
      const a = SHAPES[d.a.shape || 'phone'], b = SHAPES[d.b.shape || 'wide'];
      const { frame: f, pic } = frame(stage, a, d.a), next = picture(f, d.b), at = d.at - 0.45;
      from_(tl, f, { clipPath: 'inset(100% 0% 0% 0% round 58px)', y: 120 }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', y: 0, duration: 0.8, ease: OUT }, from);
      from_(tl, pic, { scale: 1.15 }, { scale: 1.02, duration: Math.max(0.6, at - from), ease: 'sine.out' }, from);
      tl.to(f, { left: b.left, top: b.top, width: b.width, height: b.height, borderRadius: b.borderRadius, duration: 0.9, ease: MOVE }, at);
      from_(tl, next, { opacity: 0, scale: 1.25 }, { opacity: 1, scale: 1.05, duration: 0.9, ease: MOVE }, at);
      tl.to(next, { scale: 1, duration: Math.max(0.3, to - at - 0.9), ease: 'none' }, at + 0.9);
    },
    /** A real object they name, cut out. data: { items: [{ image, at }] } */
    object({ tl }, stage, d, from, to) {
      d.items.forEach((item, i) => {
        const at = item.at - LEAD, next = d.items[i + 1], end = next ? next.at - LEAD : to;
        const hold = el(stage, 'nc-object', `<img src="${safe(item.image)}" alt="">`), long = Math.max(0.5, end - at);
        from_(tl, hold, { opacity: 0, y: 140, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: Math.min(0.8, long * 0.6), ease: OUT }, at);
        tl.fromTo(hold.firstChild, { rotation: -4, scale: 1 }, { rotation: 2, scale: 1.06, duration: long, ease: 'sine.inOut' }, at);
        if (next) tl.to(hold, { opacity: 0, y: -80, duration: 0.24, ease: EXIT }, end - 0.18);
      });
    },
    /** One number they said, counted up to land on the word. data: { value, prefix, suffix, label, at } */
    figure({ tl }, stage, d, from) {
      const box = el(stage, 'nc-figure', `<b></b>${d.label ? `<em>${safe(d.label)}</em>` : ''}`), n = { v: 0 }, at = (d.at ?? from) - LEAD;
      const write = () => { box.firstChild.textContent = (d.prefix || '') + Math.round(n.v).toLocaleString('en-US') + (d.suffix || ''); };
      write();
      from_(tl, box, { opacity: 0, y: 90 }, { opacity: 1, y: 0, duration: 0.6, ease: OUT }, at - 0.3);
      tl.to(n, { v: d.value, duration: 0.6, ease: 'power3.out', onUpdate: write }, at - 0.3);
    },
    /** People staying to watch: a real viewer over a chart whose playhead runs. It pictures the idea and carries no figures.
     *  data: { clip, focus } */
    retention({ tl }, stage, d, from, to) {
      const { frame: f, pic } = frame(stage, { left: 210, top: 0, width: 660, height: 372 }, d);
      from_(tl, f, { clipPath: 'inset(46% 40% 46% 40% round 36px)' }, { clipPath: 'inset(0% 0% 0% 0% round 36px)', duration: 0.8, ease: OUT }, from);
      from_(tl, pic, { scale: 1.12 }, { scale: 1, duration: to - from, ease: 'none' }, from);
      const marks = [[0, 1], [0.08, 0.86], [0.2, 0.79], [0.36, 0.76], [0.47, 0.8], [0.6, 0.72], [0.74, 0.7], [0.84, 0.74], [1, 0.66]], W = 920, H = 220, id = `nc${Math.round(from * 100)}`;
      const high = (x) => {
        let i = 0;
        while (i < marks.length - 2 && x > marks[i + 1][0]) i++;
        const [a, b, c, e] = [marks[Math.max(0, i - 1)], marks[i], marks[i + 1], marks[Math.min(marks.length - 1, i + 2)]], u = (x - b[0]) / (c[0] - b[0]);
        return 0.5 * (2 * b[1] + (c[1] - a[1]) * u + (2 * a[1] - 5 * b[1] + 4 * c[1] - e[1]) * u * u + (3 * b[1] - a[1] - 3 * c[1] + e[1]) * u ** 3);
      };
      const y = (x) => H - high(x) * (H - 20), line = Array.from({ length: 161 }, (_, i) => `${i ? 'L' : 'M'}${((i / 160) * W).toFixed(1)} ${y(i / 160).toFixed(1)}`).join('');
      const chart = el(stage, '', `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><clipPath id="${id}"><rect x="0" y="-20" width="0" height="${H + 40}"/></clipPath>
        <path d="M0 ${H}H${W}" stroke="var(--ink)" stroke-opacity=".3" stroke-width="2"/><path d="${line}" fill="none" stroke="var(--ink)" stroke-opacity=".18" stroke-width="4"/>
        <g clip-path="url(#${id})"><path d="${line}L${W} ${H}L0 ${H}Z" fill="var(--accent)" fill-opacity=".2"/><path d="${line}" fill="none" stroke="var(--accent)" stroke-width="7"/></g>
        <circle r="13" fill="var(--ink)" stroke="var(--accent)" stroke-width="6"/></svg>`);
      Object.assign(chart.style, { position: 'absolute', left: '80px', top: '436px' });
      from_(tl, chart, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.7, ease: OUT }, from + 0.12);
      const seen = chart.querySelector('rect'), dot = chart.querySelector('circle'), run = { p: 0 };
      const draw = () => { seen.setAttribute('width', run.p * W); dot.setAttribute('cx', run.p * W); dot.setAttribute('cy', y(run.p)); };
      draw();
      tl.to(run, { p: 1, duration: Math.max(1, to - from - 0.5), ease: 'sine.inOut', onUpdate: draw }, from + 0.2);
    },
  };

  /** Footage over the whole frame while the voice carries on. scene.shots: [{ clip | image, at, focus, by: 'cut' | 'wipe', over: 'a defined graphic', data }] */
  function cover(kit, box, scene, prev) {
    const { tl } = kit, { from, to, shots } = scene, open = !prev || scene.enter === 'cut' ? 0 : 0.7;
    tl.set(box, { opacity: 1 }, from - open * 0.4);
    // It rises over the speaker, or opens out of the picture on the stage, and is the whole screen as the first word lands.
    if (open) tl.fromTo(box, { clipPath: prev.view === 'split' ? 'inset(570px 80px 760px 80px round 36px)' : 'inset(1920px 0px 0px 0px round 60px)' }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', duration: open, ease: MOVE, immediateRender: true }, from - open * 0.4);
    shots.forEach((shot, i) => {
      const at = i ? shot.at : from - open * 0.4, end = shots[i + 1] ? shots[i + 1].at : to;
      const hold = el(box, 'nc-shot'), pic = picture(hold, shot);
      if (i && shot.by === 'wipe') tl.fromTo(hold, { clipPath: 'inset(0% 0% 0% 100%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.8, ease: MOVE, immediateRender: true }, at - 0.35);
      else if (i) { hold.style.opacity = 0; tl.set(hold, { opacity: 1 }, at); }
      tl.fromTo(pic, { scale: i % 2 ? 1.12 : 1.02 }, { scale: i % 2 ? 1.02 : 1.12, duration: end - at + 0.4, ease: 'none', immediateRender: false }, at - (shot.by === 'wipe' ? 0.35 : 0));
      if (shot.over) BLOCKS[shot.over](kit, el(hold, 'nc-over'), shot.data || {}, at, end);
    });
  }

  // Where the speaker sits. Full: the whole frame. Card: a window at the foot with their head out over its edge.
  const FULL = { x: -32, y: -37, s: 1.06, top: 0, side: 0, foot: 0, round: 0 };
  const card = (head, wide, size) => {
    // Landscape footage gets a 16:9 window; a vertical take only has room for a narrower, taller one.
    const land = wide > 2500, s = size ?? (land ? 0.355 : 0.68);
    const side = land ? 60 : Math.max(150, Math.ceil(540 - (wide / 2) * s) + 4);
    return { x: 540 - 540 * s, y: (land ? 1250 : 1200) - head * 1920 * s, s, top: land ? 1330 : 1305, side, foot: land ? 50 : 40, round: land ? 44 : 56 };
  };

  /** One continuous move between full frame and window, worked out from the time alone so any frame can be sought. */
  function rig(spec, who, behinds, edge, shade) {
    const TIME = 0.7, scenes = spec.scenes, head = spec.head ?? 0.17, CARD = card(head, 1920 * (spec.aspect ?? 9 / 16), spec.card);
    // Under a cover the speaker is already moved to where the next scene wants them.
    const place = scenes.map((v, i) => { const s = v.view === 'cover' ? scenes.slice(i).find((n) => n.view !== 'cover') || v : v; return s.view === 'split' ? 1 : 0; });
    return (t) => {
      let p = place[0];
      for (let i = 1; i < scenes.length; i++) {
        const step = place[i] - place[i - 1];
        if (step) p += step * (scenes[i].view === 'cover' ? +(t >= scenes[i].from + 0.45) : ease(clamp((t - scenes[i].from + TIME / 2) / TIME)));
      }
      const at = Object.fromEntries(Object.keys(FULL).map((k) => [k, FULL[k] + (CARD[k] - FULL[k]) * p]));
      const scene = scenes.find((v) => t >= v.from && t < v.to) || scenes[scenes.length - 1];
      const shown = (b) => (b && t >= b.from && t < b.to ? ease(clamp((t - b.from) / 0.6)) * (b.last ? 1 : ease(clamp((b.to - t) / 0.35))) : 0);
      const deep = behinds.reduce((a, b) => Math.max(a, shown(b)), 0);
      const close = scene.view === 'full' ? ((scene.punch || 1) + 0.05 * clamp((t - scene.from) / (scene.to - scene.from)) - 1) * (1 - p) : 0, zoom = at.s * (1 + close);
      for (const box of [who.room, who.front]) box.firstElementChild.style.transform = `translate(${at.x - (zoom - at.s) * 540}px, ${at.y - (zoom - at.s) * head * 2600}px) scale(${zoom})`;
      who.room.style.clipPath = `inset(${at.top}px ${at.side}px ${at.foot}px ${at.side}px round ${at.round}px)`;
      who.front.style.clipPath = `inset(0px ${at.side}px ${at.foot}px ${at.side}px round 0 0 ${at.round}px ${at.round}px)`;
      who.room.style.filter = deep ? `blur(${14 * deep}px) brightness(${1 - 0.45 * deep})` : 'none';
      who.front.style.opacity = p > 0.001 || deep > 0.001 ? 1 : 0;
      shade.style.opacity = 1 - p; // under the captions on their chest
      Object.assign(edge.style, { opacity: p, left: `${at.side}px`, top: `${at.top}px`, width: `${1080 - 2 * at.side}px`, height: `${1920 - at.top - at.foot}px`, borderRadius: `${at.round}px` });
      for (const b of behinds) if (b) { const q = shown(b); b.node.style.opacity = q; if (b.word) b.node.style.transform = `translateY(${(1 - q) * 140}px)`; }
    };
  }

  /** spec.theme: { accent, room, ground } from setup.mjs. spec.head: the top of their head in the frame, 0 to 1.
   *  spec.aspect: width over height of the take; 16 / 9 gets a 16:9 window. */
  function build(root, tl, spec) {
    const { accent = '#ff9a3c', room = 'assets/room.jpg', ground = 'dark' } = spec.theme || {};
    if (!document.getElementById('nc-css')) { const s = document.createElement('style'); s.id = 'nc-css'; s.textContent = FONTS + CSS; document.head.appendChild(s); }
    const who = { room: document.querySelector('#room'), front: document.querySelector('#front') }, host = who.room.parentElement;
    root.classList.add('nc');
    for (const [k, v] of Object.entries({ '--accent': accent, ...GROUNDS[ground] })) host.style.setProperty(k, v);
    // A wider take stays centred: full screen shows its middle, the window shows more of it.
    const wide = 1920 * (spec.aspect ?? 9 / 16);
    for (const v of document.querySelectorAll('#room video, #front video')) Object.assign(v.style, { position: 'absolute', top: '0', left: `${(1080 - wide) / 2}px`, width: `${wide}px`, maxWidth: 'none' });
    const layer = (before, cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; host.insertBefore(e, before); return e; };
    const back = layer(who.room, 'nc-bg', `<img src="${safe(room)}" alt=""><u></u><i></i>`), edge = layer(who.room, 'nc-edge'), shade = el(root, 'nc-shade');
    tl.fromTo(back.querySelector('i'), { y: 0 }, { y: -72, duration: spec.duration, ease: 'none' }, 0);
    tl.fromTo(back.querySelector('u'), { x: 0 }, { x: 380, duration: spec.duration, ease: 'sine.inOut' }, 0);

    const kit = { tl, el, frame, picture, from: (e, a, b, at) => from_(tl, e, a, b, at), OUT, MOVE, EXIT, LEAD, accent };
    const behinds = spec.scenes.map((s, i) => {
      if (!s.behind) return null;
      const word = typeof s.behind === 'string', node = layer(who.front, `nc-behind ${word ? 'word' : 'clip'}`);
      if (word) { node.textContent = s.behind; node.style.fontSize = `${Math.min(400, Math.round(2300 / Math.max(5, s.behind.length)))}px`; } else picture(node, s.behind);
      return { node, word, from: s.behind.at ?? s.from, to: s.to, last: i === spec.scenes.length - 1 };
    });
    spec.scenes.forEach((scene, i) => {
      const { from, to, view } = scene, prev = spec.scenes[i - 1], next = spec.scenes[i + 1];
      if (view === 'full') return;
      const box = el(root, 'nc-scene');
      if (to < spec.duration) tl.set(box, { opacity: 0 }, to);
      if (view === 'cover') { cover(kit, box, scene, prev); return; }
      // The stage waits for the window to close down, and clears before the next thing comes.
      const start = from + (prev && prev.view === 'full' ? 0.25 : 0);
      tl.set(box, { opacity: 1 }, start);
      BLOCKS[scene.block](kit, el(box, 'nc-stage'), scene.data || {}, start, to);
      if (next && next.view !== 'cover') tl.to(box, { y: -50, opacity: 0, duration: 0.26, ease: EXIT }, to - 0.26);
    });
    const move = rig(spec, who, behinds, edge, shade), clock = { t: 0 };
    tl.to(clock, { t: spec.duration, duration: spec.duration, ease: 'none', onUpdate: () => move(clock.t) }, 0);
    move(0);
  }

  window.NIGHT = { build, define: (name, draw) => { BLOCKS[name] = draw; }, blocks: () => Object.keys(BLOCKS) };
})();
