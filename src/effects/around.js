// More effects that work around the person. Loaded before runtime.js, which hands these its helpers.
// Laid out on a frame 960 units tall, 540 wide for a vertical video; a wider video keeps the layout in its middle.
// Nothing here invents content: without the person's own numbers or words, only the room is treated.
(() => {
  window.RVFX_AROUND = (kit) => {
    const { FONT, wrap, ramp, out, clamp, mk } = kit;
    const INK = '#f6f3ee', MUTE = 'rgba(246,243,238,.64)', HAIR = 'rgba(246,243,238,.14)', ACC = '#c6f24e';
    const canvases = new Map();
    const spare = (name, w, h) => {
      let c = canvases.get(name);
      if (!c) canvases.set(name, (c = mk(w, h)));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const k = c.getContext('2d'); k.globalCompositeOperation = 'source-over'; k.filter = 'none'; k.clearRect(0, 0, w, h);
      return [c, k];
    };

    function set(g, e) {
      const s = 1280 / 960, w = e.W / s, px = e.px / s, side = (w - 540) / 2;
      g.scale(s, s);
      return {
        w, px: px * s, side, head: { x: e.head.x / s, y: e.head.y / s },
        full: (img) => g.drawImage(img, 0, 0, w, 960),
        /** The layout's own column, in the middle of whatever width the video has. */
        column: (draw) => { g.save(); g.translate(side, 0); draw(); g.restore(); },
      };
    }
    /** In over half a second, out over the last third. */
    const swing = (e) => out(ramp(e.t, 0.2, 0.7)) * (1 - out(ramp(e.t, e.d - 0.35, e.d)));
    /** Time for things that reveal: quicker on a short clip, so a figure has arrived before it leaves. */
    const told = (e) => e.t / Math.min(1, e.d / 3.5);
    const eased = (t, from, length) => { const u = ramp(t, from, from + length); return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2; };
    /** The room softened and darkened, drawn a little large so the blur never shows an edge. */
    function dim(g, e, v, blur, dark, p = swing(e)) {
      g.save(); g.filter = `blur(${blur * p * v.px}px) brightness(${1 - dark * p})`;
      g.drawImage(e.base, -20, -36, v.w + 40, 1032); g.restore();
    }
    const me = (g, e, v) => v.full(e.person);
    const word = (g, s, x, y, size, weight = 700, color = INK, align = 'left', spacing = 0, max) => {
      g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.letterSpacing = `${spacing}px`;
      const wide = g.measureText(s).width;
      if (max && wide > max) { g.font = `${weight} ${(size * max) / wide}px ${FONT}`; g.letterSpacing = `${(spacing * max) / wide}px`; }
      g.fillText(s, x, y); g.letterSpacing = '0px';
    };
    /** The person's shape in one flat colour, at half size. */
    function shape(e, color) {
      const w = Math.round(e.person.width / 2), h = Math.round(e.person.height / 2), [c, k] = spare('shape', w, h);
      k.drawImage(e.person, 0, 0, w, h); k.globalCompositeOperation = 'source-in'; k.fillStyle = color; k.fillRect(0, 0, w, h);
      return c;
    }
    function pane(g, e, v, x, y, w, h, r, p) {
      g.save(); g.globalAlpha = p; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 50 * v.px; g.shadowOffsetY = 18 * v.px;
      g.fillStyle = 'rgba(14,15,18,.5)'; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.restore();
      g.save(); g.globalAlpha = p; g.beginPath(); g.roundRect(x, y, w, h, r); g.clip();
      g.filter = `blur(${26 * v.px}px) brightness(.9) saturate(1.3)`; g.drawImage(e.base, -v.side, 0, v.w, 960);
      g.filter = 'none'; g.fillStyle = 'rgba(18,19,23,.52)'; g.fillRect(x, y, w, h);
      const sheen = g.createLinearGradient(0, y, 0, y + h); sheen.addColorStop(0, 'rgba(255,255,255,.12)'); sheen.addColorStop(0.35, 'rgba(255,255,255,0)');
      g.fillStyle = sheen; g.fillRect(x, y, w, h); g.restore();
      g.save(); g.globalAlpha = p; g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); g.restore();
    }

    // ---- Numbers, exactly as the person wrote them ----
    /** "$12,400" as its sign, number and ending, so it can count up and still read the same. */
    function amount(raw) {
      const found = /^([^\d-]*)(-?\d[\d,]*(?:\.\d+)?)(.*)$/.exec(String(raw ?? '').trim());
      if (!found) return null;
      const [, before, digits, after] = found, plain = Number(digits.replaceAll(',', ''));
      const scale = { k: 1e3, m: 1e6, b: 1e9 }[after.trim().charAt(0).toLowerCase()] ?? 1;
      const decimals = digits.split('.')[1]?.length ?? 0;
      const write = (n) => `${before}${n.toLocaleString(digits.includes(',') ? 'en-US' : undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: digits.includes(',') })}${after}`;
      return { value: plain * scale, plain, write, before, after, decimals, grouped: digits.includes(',') };
    }
    /** Lines of "label | number". */
    const points = (e) => (Array.isArray(e.c.points) ? e.c.points : []).map((line) => {
      const at = String(line).lastIndexOf('|'), label = at < 0 ? '' : String(line).slice(0, at).trim(), found = amount(String(line).slice(at + 1));
      return found && { label, ...found };
    }).filter(Boolean);
    const smooth = (g, pts) => {
      g.moveTo(...pts[0]);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i - 1] ?? pts[i], b = pts[i], c = pts[i + 1], d = pts[i + 2] ?? c;
        g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
      }
    };
    const between = (list, u) => { const at = u * (list.length - 1), i = Math.min(list.length - 2, Math.floor(at)); return list[i] + (list[i + 1] - list[i]) * (at - i); };

    const draw = {
      'pop-3d'(g, e) {
        const v = set(g, e), p = swing(e), push = (0.08 + 0.1 * e.k) * p;
        g.save(); g.translate(v.head.x, v.head.y); g.scale(1.16 - push, 1.16 - push); g.translate(-v.head.x, -v.head.y);
        // The room starts large and shrinks, but never to less than the frame.
        const rest = 1 - p; g.translate(v.head.x, v.head.y); g.scale(1 - 0.138 * rest, 1 - 0.138 * rest); g.translate(-v.head.x, -v.head.y);
        g.filter = `blur(${9 * p * v.px}px) brightness(${1 - 0.3 * p})`; v.full(e.base); g.restore();
        g.save(); g.translate(v.w / 2, 960); g.scale(1 + push, 1 + push); g.translate(-v.w / 2, -960);
        g.shadowColor = `rgba(0,0,0,${0.65 * p})`; g.shadowBlur = 60 * v.px; me(g, e, v); g.restore();
      },

      'word-ring'(g, e) {
        const v = set(g, e), p = swing(e), said = String(e.c.word ?? '').trim().toUpperCase();
        dim(g, e, v, 0, 0.25);
        if (!said) return me(g, e, v);
        // The words go round often enough to close the ring.
        // Letters are taken whole (a vowel sign stays on its consonant) and spaced by their own width.
        const unit = [...new Intl.Segmenter().segment(`${said}  \u2022  `)].map((x) => x.segment);
        const chars = Array(Math.max(1, Math.round(46 / unit.length))).fill(unit).flat();
        g.font = `900 40px ${FONT}`;
        const widths = chars.map((ch) => g.measureText(ch).width + 3), round = widths.reduce((sum, w) => sum + w, 0);
        let passed = 0;
        const turns = widths.map((w) => { const middle = (passed + w / 2) / round; passed += w; return middle; });
        const R = 240, middle = clamp(v.head.y + 330, 420, 760);
        const half = (front) => chars.forEach((ch, i) => {
          const a = turns[i] * Math.PI * 2 + e.t * 0.9, z = Math.cos(a);
          if (z > 0 !== front) return;
          const f = 1 + z * 0.22;
          g.save(); g.translate(v.w / 2 + Math.sin(a) * R * f, middle + z * 60 - Math.sin(a) * 34);
          g.scale(Math.max(0.06, Math.abs(z)) * f * p, f * p); g.rotate(-0.08); g.globalAlpha = (front ? 1 : 0.5) * p;
          g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 12 * v.px; word(g, ch, 0, 0, 40, 900, front ? '#fff' : ACC, 'center'); g.restore();
        });
        half(false); me(g, e, v); half(true);
      },

      screens(g, e) {
        const v = set(g, e), p = swing(e), own = e.items.filter((img) => img.naturalWidth);
        dim(g, e, v, 14, 0.6);
        const spots = [[24, 190, 190, 330, -0.09, 0], [330, 150, 190, 330, 0.1, 0.25], [-20, 560, 170, 290, 0.07, 0.4], [392, 520, 170, 290, -0.08, 0.15]];
        v.column(() => spots.forEach(([x, y, w, h, turn, delay], i) => {
          const q = out(ramp(e.t, 0.25 + delay, 0.75 + delay)) * p; if (!q) return;
          const img = own.length ? own[i % own.length] : null;
          g.save(); g.translate(x + w / 2, y + h / 2 + Math.sin(e.t * 1.6 + delay * 9) * 9 + (1 - q) * 90); g.rotate(turn); g.globalAlpha = q;
          g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 36 * v.px; g.fillStyle = img ? '#111318' : 'rgba(244,245,247,.9)';
          g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 18); g.fill(); g.shadowBlur = 0; g.clip();
          if (img) { const s = Math.max(w / img.naturalWidth, h / img.naturalHeight); g.drawImage(img, (-img.naturalWidth * s) / 2, -h / 2, img.naturalWidth * s, img.naturalHeight * s); }
          // An empty frame until the screenshots are chosen.
          else { g.fillStyle = '#d5d8de'; for (let k = 0; k < 6; k++) { g.beginPath(); g.roundRect(-w / 2 + 16, -h / 2 + 22 + k * 34, w - 32 - (k % 2) * 40, 16, 8); g.fill(); } }
          g.restore();
        }));
        g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 40 * v.px; me(g, e, v); g.restore();
      },

      'comment-rise'(g, e) {
        const v = set(g, e), p = swing(e);
        dim(g, e, v, 8, 0.45);
        const list = (Array.isArray(e.c.comments) ? e.c.comments : []).map((line) => {
          const at = String(line).indexOf(':');
          return at > 0 && at < 25 ? [line.slice(0, at).trim(), line.slice(at + 1).trim()] : ['', String(line)];
        });
        const gap = list.length > 1 ? Math.min(0.7, (e.d - 1.2) / list.length) : 0;
        v.column(() => list.forEach(([who, said], i) => {
          const age = e.t - 0.2 - i * gap; if (age < 0) return;
          const y = 640 - age * 150, x = i % 2 ? 332 : 4, q = out(ramp(age, 0, 0.35)) * p * clamp((y - 20) / 90); if (q <= 0) return;
          g.save(); g.globalAlpha = q; g.translate(x + 102, y); g.scale(0.85 + 0.15 * q, 0.85 + 0.15 * q); g.translate(-102, 0);
          g.font = `700 15px ${FONT}`; const rows = wrap(g, said, 138).slice(0, 3), tall = 56 + rows.length * 19;
          g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.roundRect(0, 0, 204, tall, 22); g.fill();
          g.fillStyle = `hsl(${(i * 67 + 8) % 360} 62% 52%)`; g.beginPath(); g.arc(28, 32, 16, 0, 7); g.fill();
          word(g, (who || said).charAt(0).toUpperCase(), 28, 33, 15, 800, '#fff', 'center');
          if (who) word(g, who, 52, 24, 13, 600, '#777', 'left', 0, 140);
          rows.forEach((row, k) => word(g, row, 52, (who ? 45 : 34) + k * 19, 15, 700, '#111', 'left', 0, 142));
          g.restore();
        }));
        me(g, e, v);
      },

      doodles(g, e) {
        const v = set(g, e), hx = v.head.x, hy = v.head.y;
        v.full(e.base);
        const stroke = (pts, from, length = 0.5) => {
          const q = ramp(told(e), from, from + length); if (!q) return;
          g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < Math.max(2, Math.ceil(pts.length * q)); i++) g.lineTo(...pts[i]); g.stroke();
        };
        const curve = (a, b, c) => [...Array(41).keys()].map((i) => { const u = i / 40; return [0, 1].map((k) => (1 - u) ** 2 * a[k] + 2 * u * (1 - u) * b[k] + u * u * c[k]); });
        const note = (s, x, y, color, from) => {
          if (!s || told(e) < from) return;
          g.save(); g.translate(clamp(x, 110, v.w - 110), y); g.rotate(-0.09);
          g.font = '46px "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, 0, 0, 220); g.restore();
        };
        g.save(); g.globalAlpha = 1 - out(ramp(e.t, e.d - 0.35, e.d)); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 8; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10 * v.px;
        g.strokeStyle = '#fff';
        stroke([...Array(70).keys()].map((i) => { const a = -2 + (i / 64) * Math.PI * 2; return [hx + Math.cos(a) * (110 + i * 0.25), hy + 10 + Math.sin(a) * (132 + i * 0.2)]; }), 0.2, 0.8);
        g.strokeStyle = '#ffd60a';
        stroke(curve([hx + 216, hy - 110], [hx + 208, hy], [hx + 130, hy]), 1.1); stroke([[hx + 154, hy - 22], [hx + 128, hy], [hx + 156, hy + 18]], 1.5, 0.2);
        note(e.c.note, hx + 166, hy - 160, '#fff', 1.3);
        if (e.c.second) {
          stroke(curve([hx - 202, hy + 340], [hx - 192, hy + 262], [hx - 94, hy + 270]), 1.7); stroke([[hx - 118, hy + 248], [hx - 92, hy + 270], [hx - 120, hy + 290]], 2.1, 0.2);
          note(e.c.second, hx - 166, hy + 386, '#ffd60a', 2.1);
        }
        g.strokeStyle = '#fff';
        for (const [x, y, from] of [[hx - 170, hy - 108, 2.2], [hx + 188, hy + 212, 2.5]]) {
          stroke([[x - 22, y], [x + 22, y]], from, 0.2); stroke([[x, y - 22], [x, y + 22]], from + 0.1, 0.2); stroke([[x - 15, y - 15], [x + 15, y + 15]], from + 0.2, 0.2);
        }
        g.restore();
      },

      'voice-aura'(g, e) {
        const v = set(g, e), p = swing(e), colour = e.c.colour || '#8b6cff';
        // Each word said gives the glow a push that dies away; with no captions it breathes.
        const pulse = e.beats?.length ? Math.max(0, ...e.beats.map((at) => (e.t >= at ? Math.exp(-(e.t - at) * 7) : 0))) : 0.35 + 0.25 * Math.sin(e.t * 3);
        const loud = 0.4 + 0.6 * pulse;
        dim(g, e, v, 4, 0.55);
        for (const [tint, reach, blur, alpha] of [[colour, 34, 34, 0.75], [colour, 18, 18, 0.9], ['#ffffff', 5, 6, 0.7]]) {
          const body = shape(e, tint), [c, k] = spare('aura', body.width, body.height), r = reach * (0.5 + loud) * (0.6 + 0.6 * e.k) * (body.width / v.w);
          for (let i = 0; i < 20; i++) k.drawImage(body, Math.cos((i / 20) * 6.2832) * r, Math.sin((i / 20) * 6.2832) * r);
          k.globalCompositeOperation = 'destination-out'; k.drawImage(body, 0, 0);
          // The glow ends above the desk, so it follows the person and not the table.
          const fade = k.createLinearGradient(0, body.height * 0.64, 0, body.height * 0.82); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, '#000');
          k.fillStyle = fade; k.fillRect(0, body.height * 0.64, body.width, body.height);
          g.save(); g.globalAlpha = alpha * p; g.filter = `blur(${blur * v.px}px)`; v.full(c); g.restore();
        }
        me(g, e, v);
      },

      'glass-chart'(g, e) {
        const v = set(g, e), p = swing(e), q = eased(told(e), 0.45, 1.9), list = points(e);
        dim(g, e, v, 7, 0.35);
        if (list.length > 1) v.column(() => {
          const x = 30, y = 74 + (1 - p) * 30, w = 480, h = 430, first = list[0], last = list.at(-1), values = list.map((n) => n.value);
          pane(g, e, v, x, y, w, h, 34, p);
          g.save(); g.globalAlpha = p;
          word(g, e.c.title ?? '', x + 32, y + 40, 19, 500, MUTE, 'left', 0, 300);
          word(g, last.write(first.plain + (last.plain - first.plain) * q), x + 30, y + 94, 62, 600, INK, 'left', -2, 300);
          // The change is only stated when both ends are written in the same unit.
          if (first.after === last.after) {
            const change = (last.plain - first.plain) * q, sign = change < 0 ? '−' : '+', text = sign + last.write(Math.abs(Number(change.toFixed(last.decimals))));
            g.font = `600 16px ${FONT}`; const wide = g.measureText(text).width + 30;
            g.fillStyle = 'rgba(198,242,78,.16)'; g.beginPath(); g.roundRect(x + w - 28 - wide, y + 28, wide, 32, 16); g.fill(); word(g, text, x + w - 28 - wide / 2, y + 45, 16, 600, ACC, 'center');
          }
          const left = x + 32, right = x + w - 32, top = y + 160, bottom = y + 372;
          g.strokeStyle = HAIR; g.lineWidth = 1;
          for (let i = 0; i < 4; i++) { const at = top + (i * (bottom - top)) / 3; g.beginPath(); g.moveTo(left, at); g.lineTo(right, at); g.stroke(); }
          const low = Math.min(0, ...values), high = Math.max(...values, low + 1);
          const pts = values.map((n, i) => [left + (i * (right - left)) / (values.length - 1), bottom - ((n - low) / (high - low)) * (bottom - top)]);
          const edge = left + (right - left) * q;
          g.save(); g.beginPath(); g.rect(left - 8, top - 30, edge - left + 8, bottom - top + 40); g.clip();
          g.beginPath(); smooth(g, pts); g.lineTo(right, bottom); g.lineTo(left, bottom);
          const fill = g.createLinearGradient(0, top, 0, bottom); fill.addColorStop(0, 'rgba(246,243,238,.2)'); fill.addColorStop(1, 'rgba(246,243,238,0)'); g.fillStyle = fill; g.fill();
          g.beginPath(); smooth(g, pts); g.lineWidth = 3.2; g.lineCap = 'round'; g.strokeStyle = INK; g.stroke(); g.restore();
          const head = between(pts.map((n) => n[1]), q);
          g.fillStyle = 'rgba(198,242,78,.25)'; g.beginPath(); g.arc(edge, head, 15, 0, 7); g.fill(); g.fillStyle = ACC; g.beginPath(); g.arc(edge, head, 6.5, 0, 7); g.fill();
          list.forEach((n, i) => word(g, n.label, pts[i][0], y + 402, 14, 500, 'rgba(246,243,238,.45)', i === 0 ? 'left' : i === list.length - 1 ? 'right' : 'center', 0, (right - left) / list.length));
          g.restore();
        });
        me(g, e, v);
      },

      'big-number'(g, e) {
        const v = set(g, e), p = swing(e), q = eased(told(e), 0.45, 1.6), found = amount(e.c.value), raw = String(e.c.value ?? '');
        dim(g, e, v, 5, 0.3);
        const shade = g.createLinearGradient(0, 0, 0, 620); shade.addColorStop(0, `rgba(6,7,9,${0.78 * p})`); shade.addColorStop(1, 'rgba(6,7,9,0)'); g.fillStyle = shade; g.fillRect(0, 0, v.w, 620);
        v.column(() => {
          g.save(); g.globalAlpha = p;
          word(g, String(e.c.label ?? '').toUpperCase(), 270, 72, 17, 600, MUTE, 'center', 0, 480);
          const fill = g.createLinearGradient(0, 130, 0, 310); fill.addColorStop(0, '#fff'); fill.addColorStop(1, 'rgba(255,255,255,.4)');
          word(g, found ? found.write(Number((found.plain * q).toFixed(found.decimals))) : raw, 270, 218, 190, 800, fill, 'center', -8, 500);
          g.fillStyle = ACC; g.fillRect(270 - 32 * q, 100, 64 * q, 3);
          g.restore();
        });
        me(g, e, v);
      },

      'fine-bars'(g, e) {
        const v = set(g, e), p = swing(e), list = points(e);
        dim(g, e, v, 8, 0.62);
        if (list.length > 1) v.column(() => {
          const last = list.at(-1), values = list.map((n) => n.value), high = Math.max(...values, 1), n = 36;
          // The bars stand just above the head, so nobody's face hides the figures.
          const base = clamp(v.head.y - 112, 190, 300), tall = base - 44, falling = values[0] > values.at(-1);
          g.save(); g.globalAlpha = p;
          for (let i = 0; i < n; i++) {
            // Each bar is read off the line between the person's own figures.
            const h = tall * Math.max(0.03, between(values, i / (n - 1)) / high) * out(ramp(told(e), 0.35 + i * 0.032, 1.05 + i * 0.032)), x = 28 + (i * 484) / n, lit = i === n - 1;
            if (h <= 0) continue;
            const fill = g.createLinearGradient(0, base - h, 0, base); fill.addColorStop(0, lit ? ACC : 'rgba(246,243,238,.85)'); fill.addColorStop(1, 'rgba(246,243,238,.22)');
            g.fillStyle = fill; g.shadowColor = ACC; g.shadowBlur = lit ? 22 * v.px : 0;
            g.beginPath(); g.roundRect(x, base - h, 6, h, 3); g.fill();
          }
          // The words take the side where the bars are short.
          const x = falling ? 512 : 28, side = falling ? 'right' : 'left';
          g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 14 * v.px;
          word(g, e.c.title ?? '', x, 52, 19, 500, MUTE, side, 0, 300);
          word(g, last.write(Number((last.plain * eased(told(e), 0.45, 1.9)).toFixed(last.decimals))), x, 98, 56, 600, INK, side, -2, 300);
          g.restore();
        });
        me(g, e, v);
      },

      'before-after'(g, e) {
        const v = set(g, e), p = swing(e), q = eased(told(e), 0.8, 1.3), list = points(e);
        dim(g, e, v, 6, 0.4);
        const shade = g.createLinearGradient(0, 0, 0, 620); shade.addColorStop(0, `rgba(6,7,9,${0.78 * p})`); shade.addColorStop(1, 'rgba(6,7,9,0)'); g.fillStyle = shade; g.fillRect(0, 0, v.w, 620);
        if (list.length > 1) v.column(() => {
          const first = list[0], last = list.at(-1), r = ramp(told(e), 1.7, 2.2);
          g.save(); g.globalAlpha = p;
          word(g, first.label, 36, 332, 17, 500, MUTE, 'left', 0, 160); word(g, first.write(first.plain), 34, 372, 46, 600, MUTE, 'left', -1, 160);
          g.save(); g.globalAlpha = p * r; g.translate(0, (1 - out(r)) * 18);
          word(g, last.label, 504, 66, 17, 500, ACC, 'right', 0, 300); word(g, last.write(last.plain), 508, 132, 90, 700, INK, 'right', -4, 420); g.restore();
          // The line climbs when the figure grew and falls when it shrank.
          const from = [118, 322], to = [452, 192], c1 = [190, 150], c2 = [300, 300];
          const bez = (u) => [0, 1].map((k) => (1 - u) ** 3 * from[k] + 3 * (1 - u) ** 2 * u * c1[k] + 3 * (1 - u) * u * u * c2[k] + u ** 3 * to[k]);
          if (last.value >= first.value) {
            g.beginPath(); for (let i = 0; i <= 60; i++) { const at = bez((q * i) / 60); if (i) g.lineTo(...at); else g.moveTo(...at); }
            g.lineWidth = 2.5; g.strokeStyle = INK; g.lineCap = 'round'; g.stroke();
            g.fillStyle = INK; g.beginPath(); g.arc(...from, 5, 0, 7); g.fill(); g.fillStyle = ACC; g.beginPath(); g.arc(...bez(q), 8, 0, 7); g.fill();
          }
          g.restore();
        });
        me(g, e, v);
      },

      'window-light'(g, e) {
        const v = set(g, e), p = swing(e), strong = 0.2 + 0.32 * e.k;
        g.save(); g.filter = `brightness(${1 - 0.3 * p})`; v.full(e.base); g.restore();
        g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = p; g.filter = `blur(${9 * v.px}px)`;
        g.translate(v.w / 2, 300); g.rotate(-0.5); g.translate(-v.w / 2 + Math.sin(e.t * 0.7) * 22, -300);
        g.fillStyle = `rgba(255,184,104,${strong})`;
        for (let i = 0; i < 9; i++) if (i !== 4) { g.fillRect(-140, -90 + i * 78, 420, 40); g.fillRect(310, -90 + i * 78, v.w - 180, 40); }
        g.restore();
        me(g, e, v);
        // The same sun on the side of the face and shoulder it would reach.
        const [c, k] = spare('warm', e.person.width, e.person.height); k.drawImage(e.person, 0, 0); k.globalCompositeOperation = 'source-in';
        const warm = k.createLinearGradient(c.width, 0, 0, c.height * 0.6); warm.addColorStop(0, 'rgba(255,170,90,.38)'); warm.addColorStop(0.55, 'rgba(255,170,90,0)'); k.fillStyle = warm; k.fillRect(0, 0, c.width, c.height);
        g.save(); g.globalAlpha = p; g.globalCompositeOperation = 'soft-light'; v.full(c); v.full(c); g.restore();
      },

      'quote-behind'(g, e) {
        const v = set(g, e), p = swing(e), lines = Array.isArray(e.c.lines) ? e.c.lines.slice(0, 4) : [];
        dim(g, e, v, 9, 0.62);
        if (lines.length) v.column(() => {
          g.save(); g.globalAlpha = p;
          word(g, '“', 30, 56, 84, 800, ACC);
          lines.forEach((line, i) => {
            const q = out(ramp(told(e), 0.35 + i * 0.28, 0.8 + i * 0.28)), y = 104 + i * 54, marked = i === lines.length - 1, from = 0.5 + lines.length * 0.28;
            g.save(); g.globalAlpha = p * q; g.translate(0, (1 - q) * 24);
            g.font = `800 48px ${FONT}`; g.letterSpacing = '-1px';
            const wide = g.measureText(line).width, size = Math.min(48, (48 * 440) / wide); g.letterSpacing = '0px';
            if (marked) { g.fillStyle = ACC; g.fillRect(28, y - 27, (Math.min(wide, 440) + 18) * out(ramp(told(e), from, from + 0.4)), 54); }
            word(g, line, 36, y, size, 800, marked && told(e) > from + 0.15 ? '#0b0c0e' : INK, 'left', -1); g.restore();
          });
          g.restore();
        });
        me(g, e, v);
      },
    };

    return {
      draw,
      picture: Object.keys(draw),
      covers: ['word-ring', 'comment-rise', 'quote-behind'],
      cutout: Object.keys(draw),
    };
  };
})();
