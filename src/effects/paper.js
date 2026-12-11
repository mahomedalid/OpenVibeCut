// Paper and type: the footage framed on off-white paper, and tall serif words typed over it.
// Loaded before runtime.js, which hands these its helpers. A frame is 1280 units tall; every one is a pure function of time.
(() => {
  window.RVFX_PAPER = (kit) => {
    const { ramp, out, clamp, mk } = kit;
    const SERIF = '"Instrument Serif", "Times New Roman", serif', NARROW = '"Roboto Condensed", "Arial Narrow", sans-serif';
    const INK = '#2A2A27', CREAM = '#EFEADD';
    // Asked for early, so the first frame is already set in them.
    for (const f of ['400 40px "Instrument Serif"', '500 40px "Roboto Condensed"', '700 40px "Roboto Condensed"']) document.fonts?.load(f).catch(() => {});

    const store = new Map();
    const spare = (name, w, h) => {
      let c = store.get(name);
      if (!c) store.set(name, (c = mk(w, h)));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const k = c.getContext('2d'); k.setTransform(1, 0, 0, 1, 0, 0); k.filter = 'none'; k.globalAlpha = 1; k.shadowColor = 'transparent'; k.clearRect(0, 0, w, h);
      return [c, k];
    };

    const paper = (g, W) => {
      g.fillStyle = '#DEDDD8'; g.fillRect(0, 0, W, 1280);
      const v = g.createRadialGradient(W / 2, 640, 260, W / 2, 640, Math.max(800, W * 0.62));
      v.addColorStop(0, 'rgba(255,255,255,.12)'); v.addColorStop(0.6, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(60,60,52,.26)');
      g.fillStyle = v; g.fillRect(0, 0, W, 1280);
    };
    // Fine lines over paper and picture alike: what holds the two together.
    const lines = (g, W, a = 0.055) => { g.fillStyle = `rgba(20,20,16,${a})`; for (let y = 0; y < 1280; y += 4) g.fillRect(0, y, W, 1.6); };

    /** The footage cropped to fill a box, kept on the speaker's head, a touch warmer than it came. */
    function footage(g, e, x, y, w, h) {
      const b = e.base, k = Math.max(w / b.width, h / b.height), sw = w / k, sh = h / k;
      const hx = (e.head.x / e.W) * b.width, hy = (e.head.y / 1280) * b.height;
      const sx = clamp(hx - sw / 2, 0, b.width - sw), sy = clamp(hy - sh * 0.1, 0, b.height - sh);
      g.save(); g.filter = 'brightness(1.04) contrast(1.05) saturate(.9) sepia(.08)'; g.drawImage(b, sx, sy, sw, sh, x, y, w, h); g.restore();
    }

    function narrow(g, s, x, y, px, { colour = INK, weight = 700, align = 'center', alpha = 1, shadow = false, max = 660 } = {}) {
      g.save(); g.font = `${weight} ${px}px ${NARROW}`; g.letterSpacing = `${-0.012 * px}px`; g.textAlign = align; g.fillStyle = colour; g.globalAlpha *= alpha;
      if (shadow) { g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 8; g.shadowOffsetY = 2; }
      const wide = g.measureText(s).width;
      if (wide > max) g.font = `${weight} ${(px * max) / wide}px ${NARROW}`;
      g.fillText(s, x, y); g.restore();
    }
    /** Tall serif, typed on letter by letter from where it will end up, so nothing shifts as it arrives. */
    function typed(g, s, cx, y, px, max, since, { colour = CREAM, shadow = true } = {}) {
      g.save(); g.font = `400 ${px}px ${SERIF}`; g.letterSpacing = `${-0.025 * px}px`; g.textAlign = 'left'; g.fillStyle = colour;
      let wide = g.measureText(s).width;
      if (wide > max) { px *= max / wide; g.font = `400 ${px}px ${SERIF}`; g.letterSpacing = `${-0.025 * px}px`; wide = g.measureText(s).width; }
      if (shadow) { g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 22; g.shadowOffsetY = 3; }
      const step = Math.min(0.045, 0.6 / Math.max(1, s.length));
      g.fillText(s.slice(0, clamp(Math.floor(since / step), 0, s.length)), cx - wide / 2, y);
      g.restore();
      return wide;
    }

    /** "words | seconds" entries; the one being said at `t`. */
    function now(list, t) {
      let at = '';
      for (const [i, entry] of (Array.isArray(list) ? list : []).entries()) {
        const [words, from] = String(entry).split('|').map((x) => x.trim());
        if (t >= (Number(from) || (i ? Infinity : 0))) at = words;
      }
      return at;
    }
    /** The line being said, set under or over the picture, on two rows when it is long. */
    function said(g, e, y) {
      const s = now(e.c.says, e.t);
      if (!s) return;
      const words = s.split(' '), cut = s.length > 34 ? Math.ceil(words.length / 2) : words.length;
      [words.slice(0, cut), words.slice(cut)].filter((r) => r.length).forEach((r, i) => narrow(g, r.join(' '), e.W / 2, y + i * 34, 30));
    }
    const soft = (g, blur, a, y) => { g.shadowColor = `rgba(40,36,28,${a})`; g.shadowBlur = blur; g.shadowOffsetY = y; };

    function band(g, e, p) {
      paper(g, e.W);
      // p 0 fills the frame, 1 is the band across the middle.
      const h = 1280 - 720 * p, y = 360 * p, w = Math.min(e.W, 720 + (e.W - 720) * (1 - p));
      footage(g, e, (e.W - w) / 2, y, w, h);
      g.save(); g.globalAlpha = clamp(p * 2 - 1) * (e.c.fade ? 1 - ramp(e.t, e.d - 0.7, e.d - 0.1) : 1);
      said(g, e, e.c.below ? 992 : 322); g.restore();
      lines(g, e.W);
    }

    const draw = {
      'paper-band'(g, e) { band(g, e, 1); },
      'paper-shrink'(g, e) {
        const p = ramp(e.t, 0, 0.7);
        band(g, { ...e, c: { below: true, fade: true, ...e.c } }, p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
      },

      'paper-photo'(g, e) {
        paper(g, e.W);
        g.save(); g.translate(e.ox, 0);
        const grow = 1 + 0.045 * (e.t / e.d);
        g.translate(360, 588); g.scale(grow, grow); g.translate(-360, -588);
        g.save(); soft(g, 34, 0.34, 18); g.fillStyle = '#F4F3EE'; g.fillRect(112, 268, 496, 640); g.restore();
        footage(g, e, 140, 296, 440, 454);
        const word = String(e.c.word || '').toUpperCase(), at = Number(e.c.at) || 0.25;
        if (word) {
          const wide = typed(g, word, 360, 856, 84, 290, e.t - at, { colour: INK, shadow: false });
          const p = out(ramp(e.t, at + 0.3, at + 0.75)), reach = Math.min(76, (440 - wide) / 2 - 6);
          if (p > 0 && reach > 20) for (const [x, dir] of [[140, 1], [580, -1]]) {
            const tip = x + reach * p * dir;
            g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 830); g.lineTo(tip, 830); g.moveTo(tip - 13 * dir, 821); g.lineTo(tip, 830); g.lineTo(tip - 13 * dir, 839); g.stroke();
          }
        }
        g.restore();
        g.save(); g.translate(e.ox, 0); said(g, { ...e, W: 720 }, 1000); g.restore();
        lines(g, e.W);
      },

      'paper-card'(g, e) {
        paper(g, e.W);
        g.save(); g.translate(e.ox, 0);
        const p = out(ramp(e.t, 0, 0.45)), k = 0.08 + 0.92 * p;
        g.save(); g.translate(360, 520); g.scale(k, k); g.translate(-360, -520);
        footage(g, e, 56, 318, 608, 372);
        g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1.5; g.strokeRect(56, 318, 608, 372);
        narrow(g, String(e.c.title || 'The idea'), 58, 728, 23, { align: 'left', max: 600 });
        g.save(); g.beginPath(); g.arc(70, 754, 11, 0, 7); g.clip(); const b = e.base, hs = b.height * 0.28; g.drawImage(b, clamp((e.head.x / e.W) * b.width - hs / 2, 0, b.width - hs), (e.head.y / 1280) * b.height, hs, hs, 59, 743, 22, 22); g.restore();
        narrow(g, String(e.c.username || 'In their words'), 90, 761, 19, { align: 'left', weight: 500, alpha: 0.8, max: 400 });
        g.strokeStyle = g.fillStyle = 'rgba(42,42,39,.55)'; g.lineWidth = 1.5; g.strokeRect(540, 744, 13, 13);
        for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(576, 745 + i * 6); g.lineTo(592, 745 + i * 6); g.stroke(); g.fillRect(636 + i * 9, 750, 3, 3); }
        g.restore();
        // A torn black strip wipes across, then a pen runs under it.
        const word = String(e.c.word || ''), at = Number(e.c.at) || 1;
        if (word) {
          const wipe = out(ramp(e.t, at, at + 0.4));
          g.save(); g.beginPath(); g.rect(60, 780, 600 * wipe, 90); g.clip();
          g.fillStyle = '#1F1F1C'; g.beginPath();
          [[84, 822], [150, 818], [300, 823], [470, 819], [640, 824], [634, 836], [642, 852], [636, 874], [470, 871], [290, 876], [140, 870], [94, 874], [88, 854], [80, 840]].forEach(([x, y], i) => (i ? g.lineTo(x, y - 14) : g.moveTo(x, y - 14))); g.fill();
          typed(g, word, 360, 848, 50, 510, 9, { shadow: false });
          g.restore();
          const pen = ramp(e.t, at + 0.45, at + 1.1);
          if (pen > 0) {
            g.save(); g.beginPath(); g.rect(80, 862, 580 * pen, 40); g.clip(); g.strokeStyle = 'rgba(31,31,28,.8)'; g.lineWidth = 1.6; g.beginPath();
            g.moveTo(98, 874); g.bezierCurveTo(260, 880, 470, 870, 644, 878); g.moveTo(614, 886); g.bezierCurveTo(440, 884, 250, 896, 120, 890); g.stroke(); g.restore();
          }
        }
        g.restore();
        g.save(); g.translate(e.ox, 0); said(g, { ...e, W: 720 }, 1030); g.restore();
        lines(g, e.W);
      },

      'paper-player'(g, e) {
        paper(g, e.W);
        const [win, w] = spare('window', Math.round(640 * e.px), Math.round(540 * e.px));
        w.setTransform(e.px, 0, 0, e.px, -40 * e.px, -270 * e.px);
        w.save(); soft(w, 26, 0.22, 12); w.fillStyle = '#D2D1CA'; w.fillRect(72, 300, 576, 462); w.restore();
        w.strokeStyle = '#33332E'; w.lineWidth = 2.5; w.strokeRect(72, 300, 576, 462); w.lineWidth = 1; w.strokeRect(80, 308, 560, 446);
        const old = (s, x, y, px) => { w.font = `700 ${px}px "Times New Roman", serif`; w.fillStyle = INK; w.textAlign = 'left'; w.fillText(s, x, y); };
        old('Video player', 90, 332, 23); ['File', 'View', 'Play', 'Help'].forEach((s, i) => old(s, 92 + i * 40, 354, 15));
        ['–', '□', '×'].forEach((s, i) => { const x = 552 + i * 26; w.lineWidth = 1.5; w.strokeRect(x, 314, 20, 20); old(s, x + 5, 330, 17); });
        footage(w, e, 94, 366, 532, 336);
        w.fillStyle = '#EDEDE4'; w.fillRect(94, 718, 532, 24); w.fillStyle = '#4B4D45'; w.fillRect(94, 718, 532 * (0.42 + 0.3 * (e.t / e.d)), 24); w.lineWidth = 1; w.strokeStyle = '#33332E'; w.strokeRect(94, 718, 532, 24);
        const blur = (1 - out(ramp(e.t, 0, 0.4))) * 16;
        g.save(); g.filter = blur > 0.2 ? `blur(${blur * e.px}px)` : 'none'; g.drawImage(win, e.ox + 40, 270, 640, 540); g.restore();
        // The questions or points typed out beneath, each when it is said.
        (Array.isArray(e.c.items) ? e.c.items : []).slice(0, 3).forEach((entry, i) => {
          const [s, from] = String(entry).split('|').map((x) => x.trim()), at = Number(from) || 0.5 + i, y = 842 + i * 66;
          if (e.t < at) return;
          g.strokeStyle = INK; g.lineWidth = 1.5; g.strokeRect(e.ox + 92, y - 23, 29, 29); narrow(g, '✱', e.ox + 106.5, y, 22);
          narrow(g, s.toUpperCase().slice(0, Math.floor((e.t - at) / 0.03)), e.ox + 140, y, 26, { align: 'left', max: 500 });
        });
        g.save(); g.translate(e.ox, 0); said(g, { ...e, W: 720 }, 1070); g.restore();
        lines(g, e.W);
      },

      // Over the footage itself: the small words as they are said, then the one that matters, tall and typed.
      'serif-type'(g, e) {
        const word = String(e.c.word || 'SAID BEFORE').toUpperCase(), small = String(e.c.line || '').trim().split(/\s+/).filter(Boolean);
        const at = Number(e.c.at) || 0.35, x = e.W / 2;
        const shade = g.createLinearGradient(0, 770, 0, 1190);
        shade.addColorStop(0, 'rgba(10,8,6,0)'); shade.addColorStop(0.55, 'rgba(10,8,6,.34)'); shade.addColorStop(1, 'rgba(10,8,6,0)');
        g.fillStyle = shade; g.fillRect(0, 770, e.W, 420);
        const seen = small.slice(0, Math.ceil(small.length * clamp((e.t + 0.05) / at)));
        // Three or four short words are set apart across the tall one.
        if (small.length >= 3 && small.length <= 4 && small.join(' ').length > 10) small.forEach((s, i) => i < seen.length && narrow(g, s, e.ox + 70 + (580 * (i + 0.35)) / (small.length - 0.3), 890, 29, { colour: CREAM, weight: 500, shadow: true }));
        else if (seen.length) narrow(g, seen.join(' '), x, 890, 29, { colour: CREAM, weight: 500, shadow: true });
        typed(g, word, x, 1030, 150, 668, e.t - at);
        lines(g, e.W, 0.05);
      },
    };
    return { draw, covers: Object.keys(draw) };
  };
})();
