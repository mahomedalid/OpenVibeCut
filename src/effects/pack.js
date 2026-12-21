// Notifications, the file folder, picture carousels and transitions. Loaded before runtime.js, which hands these its helpers.
// Laid out on a frame 1280 units tall, 720 wide for a vertical video; every one is a pure function of time.
(() => {
  window.RVFX_PACK = (kit) => {
    const { FONT, ramp, out, clamp, mk, random } = kit;
    const lerp = (a, b, p) => a + (b - a) * p;
    const io = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2), hard = (p) => (p < 0.5 ? 16 * p ** 5 : 1 - (2 - 2 * p) ** 5 / 2);
    const back = (p) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2, spring = (p) => (p >= 1 ? 1 : p <= 0 ? 0 : 1 - Math.exp(-7 * p) * Math.cos(9 * p));
    const rand = (n) => random(n + 11.37, 12.9898);
    const store = new Map();
    const spare = (name, w, h) => {
      let c = store.get(name);
      if (!c) store.set(name, (c = mk(w, h)));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const k = c.getContext('2d'); k.setTransform(1, 0, 0, 1, 0, 0); k.globalAlpha = 1; k.globalCompositeOperation = 'source-over'; k.filter = 'none'; k.shadowColor = 'transparent'; k.clearRect(0, 0, w, h);
      return [c, k];
    };
    const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
    const words = (g, s, x, y, size, weight, colour, max, align = 'left') => {
      g.font = `${weight} ${size}px ${FONT}`; g.letterSpacing = `${-size * 0.02}px`; g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'alphabetic';
      let text = String(s);
      while (max && text.length > 1 && g.measureText(text).width > max) text = `${text.slice(0, -2)}…`;
      g.fillText(text, x, y); g.letterSpacing = '0px';
    };
    const ready = (i) => i && (i.naturalWidth || i.width);

    // ---- Pictures: the person's own, else frames from their footage ----
    function sources(e) {
      const own = e.items.filter(ready);
      if (own.length) return own.map((image) => [image, 0, 0, image.naturalWidth, image.naturalHeight]);
      if (e.reel) { const { image, cols, rows, count } = e.reel, w = image.naturalWidth / cols, h = image.naturalHeight / rows; return Array.from({ length: count }, (_, i) => [image, (i % cols) * w, Math.floor(i / cols) * h, w, h]); }
      return [[e.base, 0, 0, e.base.width, e.base.height]];
    }
    /** Fills the box with the picture, cropped from its middle. */
    function cover(g, [image, sx, sy, sw, sh], x, y, w, h) {
      const k = Math.max(w / sw, h / sh), cw = w / k, ch = h / k;
      g.drawImage(image, sx + (sw - cw) / 2, sy + (sh - ch) * 0.4, cw, ch, x, y, w, h);
    }
    function card(list, i, w, h, edge) {
      const [c, k] = spare(`card${i % 12}`, w, h);
      k.save(); box(k, 0, 0, w, h, 36); k.clip(); cover(k, list[i % list.length], 0, 0, w, h); k.restore();
      if (edge) { k.lineWidth = 9; k.strokeStyle = '#f4f1ea'; box(k, 4.5, 4.5, w - 9, h - 9, 32); k.stroke(); }
      return c;
    }
    /** A flat card turned in depth: drawn strip by strip, each as big as its distance makes it. */
    function place(g, W, picture, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, o = 1, dim = 1, blur = 0, px = 1 }) {
      if (o <= 0.01) return;
      const f = 1500, w = picture.width, h = picture.height, turned = rx || ry, down = Math.abs(rx) > Math.abs(ry);
      const a = ((down ? rx : ry) * Math.PI) / 180, n = turned ? 36 : 1, long = down ? h : w;
      g.save(); g.globalAlpha *= clamp(o);
      g.translate(W / 2, 640);
      if (dim < 0.999 || blur > 0.05) {
        const [treated, k] = spare('treated', w, h);
        k.filter = `blur(${blur}px)`; k.drawImage(picture, 0, 0); k.filter = 'none';
        k.globalCompositeOperation = 'source-atop'; k.fillStyle = `rgba(0,0,0,${1 - dim})`; k.fillRect(0, 0, w, h);
        picture = treated;
      }
      const centre = f / (f - z);
      g.translate(x * centre, y * centre); g.rotate((rz * Math.PI) / 180);
      const at = (u) => { const d = (u - 0.5) * long * s, depth = z + (down ? Math.sin(a) : -Math.sin(a)) * d, k = f / (f - depth); return [d * Math.cos(a) * k, k]; };
      g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 40 * px; g.shadowOffsetY = 20 * px;
      for (let i = 0; i < n; i++) {
        const [p0, k0] = at(i / n), [p1, k1] = at((i + 1) / n), k = (k0 + k1) / 2;
        if (down) g.drawImage(picture, 0, (h * i) / n, w, h / n, (-w * s * k) / 2, p0, w * s * k, p1 - p0 + 0.8);
        else g.drawImage(picture, (w * i) / n, 0, w / n, h, p0, (-h * s * k) / 2, p1 - p0 + 0.8, h * s * k);
        g.shadowColor = 'transparent';
      }
      g.restore();
    }
    /** Back first. */
    const stack = (g, e, list) => list.sort((a, b) => (a[1].z ?? 0) - (b[1].z ?? 0)).forEach(([picture, pose]) => place(g, e.W, picture, { ...pose, px: e.px }));
    function ground(g, e, light) {
      if (light) { g.fillStyle = '#ebe9e4'; g.fillRect(0, 0, e.W, 1280); return; }
      const fill = g.createRadialGradient(e.W / 2, 560, 0, e.W / 2, 560, 900);
      fill.addColorStop(0, e.c.colour ?? '#2b2825'); fill.addColorStop(1, '#0c0b0b'); g.fillStyle = fill; g.fillRect(0, 0, e.W, 1280);
    }
    const COUNT = 10, wrap = (d) => ((d % COUNT) + COUNT + COUNT / 2) % COUNT - COUNT / 2;
    const steps = (t, every, move) => Math.floor(t / every) + io(clamp(((t % every) - (every - move)) / move));
    /** Comes in over a third of a second and leaves over the last quarter. */
    const shown = (e) => out(ramp(e.t, 0, 0.3)) * (1 - ramp(e.t, e.d - 0.22, e.d));
    const carousel = (light, w, h, pose, { every = 1, move = 0.5, edge = false } = {}) => (g, e) => {
      const list = sources(e), k = steps(e.t, every, move), enter = out(ramp(e.t, 0, 0.45));
      g.globalAlpha = shown(e); ground(g, e, light);
      stack(g, e, Array.from({ length: COUNT }, (_, i) => { const p = pose(wrap(i - k), e, i); return [card(list, i, w, h, edge), { ...p, y: (p.y ?? 0) + (1 - enter) * 300 }]; }));
      if (e.c.title) words(g, e.c.title, e.W / 2, 1070, 60, 700, light ? '#141413' : '#fff', e.W - 80, 'center');
    };

    const draw = {
      coverflow: carousel(true, 380, 500, (d) => { const a = Math.abs(d), side = Math.sign(d) * Math.min(1, a); return { x: side * 270 + Math.sign(d) * Math.max(0, a - 1) * 110, z: -Math.min(a, 3) * 240, ry: -side * 52, dim: 1 - Math.min(a, 2) * 0.16, o: 3 - a }; }),
      'arc-carousel': carousel(false, 270, 340, (d) => { const a = (d * 21 * Math.PI) / 180; return { x: Math.sin(a) * 800, y: -40 + (1 - Math.cos(a)) * 800, rz: d * 21, s: 1.12 - Math.min(0.3, Math.abs(d) * 0.12), dim: 1 - Math.min(0.4, Math.abs(d) * 0.18), o: 3.2 - Math.abs(d), z: -Math.abs(d) }; }, { every: 0.8, move: 0.45 }),
      'tilted-trio': carousel(false, 380, 540, (d) => { const a = Math.abs(d); return { x: d * 400, y: Math.min(a, 2) * 90, rz: d * 13, s: 1.1 - Math.min(a, 1) * 0.22, dim: 1 - Math.min(a, 1) * 0.28, o: 2.4 - a, z: -a * 10 }; }, { every: 0.8, move: 0.4, edge: true }),
      'drum-roll': carousel(false, 420, 300, (d) => { const a = (d * 31 * Math.PI) / 180; return { y: Math.sin(a) * 600, z: (Math.cos(a) - 1) * 600, rx: -d * 31, s: 1.12, dim: Math.max(0.25, 1 - Math.abs(d) * 0.3), o: 3.4 - Math.abs(d) }; }, { every: 0.66, move: 0.42 }),
      'rising-column'(g, e) {
        const list = sources(e), k = e.t * 1.6;
        g.globalAlpha = shown(e); ground(g, e, true);
        stack(g, e, Array.from({ length: COUNT }, (_, i) => { const d = wrap(i - k); return [card(list, i, 340, 430), { y: d * 462, rx: -d * 9, z: -Math.abs(d) * 90, s: 1.06 - Math.min(0.16, Math.abs(d) * 0.08), o: 2.6 - Math.abs(d) }]; }));
      },
      'collage-open'(g, e) {
        const list = sources(e), open = spring(ramp(e.t, Math.min(1.9, e.d * 0.48), Math.min(1.9, e.d * 0.48) + 0.8));
        g.globalAlpha = shown(e); ground(g, e);
        stack(g, e, Array.from({ length: 8 }, (_, i) => {
          const p = spring(ramp(e.t, i * 0.07, i * 0.07 + 0.6)), a = (i / 8) * Math.PI * 2 + e.t * 0.5, chosen = i === 3, reach = 240 * p * (chosen ? 1 - open : 1 + open * 2);
          return [card(list, i, 190, 190), { x: Math.cos(a) * reach, y: Math.sin(a) * reach, s: p * (chosen ? 1 + open * 2.4 : 1 - open * 0.3), rz: (1 - p) * 60, o: chosen ? 1 : 1 - open, z: chosen ? 1 : 0 }];
        }));
        if (e.c.title) words(g, e.c.title, e.W / 2, 250, 62, 700, '#fff', e.W - 80, 'center');
      },
      'stack-burst'(g, e) {
        const list = sources(e), go = spring(ramp(e.t, 0.5, 1.4));
        g.globalAlpha = shown(e); ground(g, e);
        stack(g, e, Array.from({ length: COUNT }, (_, i) => {
          const a = i * 2.39996, r = 150 + (i % 4) * 75, depth = ((i * 7) % 10) / 10;
          return [card(list, i, 300, 390), { x: lerp(i * 3 - 14, Math.cos(a) * r, go), y: lerp(20 - i * 4, Math.sin(a) * r * 1.9 + Math.sin(e.t * 2.4 + i) * 18, go), z: lerp(i, depth * 520 - 360, go), ry: Math.cos(a) * 32 * go, rz: lerp((i - 5) * 1.6, Math.sin(a) * 14, go), s: 0.7 + 0.3 * ramp(e.t, 0, 0.5), blur: depth < 0.3 ? 5 * go : 0, dim: depth < 0.3 ? 1 - 0.35 * go : 1 }];
        }));
      },
      'triple-panels'(g, e) {
        const list = sources(e), W = e.W, wide = (W - 56) / 3;
        g.fillStyle = '#000'; g.fillRect(0, 0, W, 1280);
        for (let c = 0; c < 3; c++) {
          const at = (t) => steps(Math.max(0, t - c * 0.09), 1, 0.34), k = at(e.t), speed = Math.abs(at(e.t + 0.02) - at(e.t - 0.02)) / 0.04, dir = c % 2 ? -1 : 1;
          const enter = out(ramp(e.t, c * 0.08, c * 0.08 + 0.4)), x = 18 + c * (wide + 10), top = 60 + (1 - enter) * dir * 1300;
          g.save(); box(g, x, top, wide, 1160, 26); g.clip();
          if (speed > 0.3) g.filter = `blur(${Math.min(22, speed * 4) * e.px}px)`;
          for (let i = Math.floor(k); i <= Math.floor(k) + 1; i++) cover(g, list[(c * 3 + i) % list.length], x, top + (i - k) * dir * 1160, wide, 1160);
          g.restore();
        }
      },
    };

    // ---- Notifications, the way a phone drops them in from the top ----
    function appIcon(g, mail, x, y) {
      if (!mail) {
        const fill = g.createLinearGradient(0, y, 0, y + 88); fill.addColorStop(0, '#6cf57a'); fill.addColorStop(1, '#0fbf2c'); g.fillStyle = fill; box(g, x, y, 88, 88, 20); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x + 44, y + 42, 29, 24, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x + 25, y + 58); g.quadraticCurveTo(x + 24, y + 69, x + 15, y + 72); g.quadraticCurveTo(x + 32, y + 74, x + 40, y + 65); g.fill();
        return;
      }
      g.fillStyle = '#fff'; box(g, x, y, 88, 88, 20); g.fill();
      g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = 12;
      for (const [colour, points] of [['#4285f4', [[22, 64], [22, 31]]], ['#34a853', [[66, 64], [66, 31]]], ['#ea4335', [[22, 29], [44, 46], [66, 29]]]]) { g.strokeStyle = colour; g.beginPath(); points.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a, y + b)); g.stroke(); }
    }
    const notify = (mail) => (g, e) => {
      const list = (e.c.items ?? []).map((l) => String(l).split('|').map((s) => s.trim()));
      if (!list.length) return;
      const [soft, k] = spare('soft', e.base.width, e.base.height);
      k.filter = `blur(${22 * e.px}px)`; k.drawImage(e.base, 0, 0);
      const h = mail ? 166 : 136, left = (e.W - 720) / 2, gap = Math.min(0.85, Math.max(0.25, (e.d - 1.4) / list.length)), leave = io(ramp(e.t, e.d - 0.35, e.d));
      list.forEach(([who, one = '', two = ''], i) => {
        const when = 0.1 + i * gap, p = ramp(e.t, when, when + 0.6);
        if (!p) return;
        // A newer one lands on top; the older ones tuck underneath and peek out below.
        let deep = 0;
        for (let j = i + 1; j < list.length; j++) deep += out(ramp(e.t, 0.1 + j * gap, 0.55 + j * gap));
        if (deep >= 3) return;
        const q = spring(p), w = lerp(260, 680, q), tall = lerp(70, h, q), y = lerp(-90, 56, q) + deep * 24 - leave * 340, s = 1 - deep * 0.055;
        g.save(); g.globalAlpha = clamp(p * 6) * clamp(3 - deep); g.translate(e.W / 2, y + tall); g.scale(s, s); g.translate(0, -tall);
        g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 34 * e.px; g.shadowOffsetY = 12 * e.px; g.fillStyle = '#e9e9ec'; box(g, -w / 2, 0, w, tall, Math.min(44, tall / 2)); g.fill(); g.shadowColor = 'transparent';
        g.clip(); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha *= 0.22; g.drawImage(soft, 0, 0); g.restore();
        g.globalAlpha *= clamp((q - 0.6) / 0.35) * clamp(1 - deep * 1.4); g.translate(-e.W / 2 + left, 0);
        appIcon(g, mail, 46, (h - 88) / 2);
        words(g, who, 154, mail ? 50 : 56, 30, 700, '#000', 400); words(g, 'now', 672, mail ? 50 : 56, 25, 400, '#6e6e73', 0, 'right');
        words(g, one, 154, mail ? 90 : 98, 29, mail ? 600 : 400, '#111', 500); if (mail) words(g, two, 154, 128, 28, 400, '#55555a', 500);
        g.restore();
      });
    };
    draw.imessage = notify(false);
    draw['gmail-alert'] = notify(true);

    // ---- The folder: how its files come out depends on how many there are ----
    const BACK = 'M0 78C0 36 32 6 72 6H224C246 6 262 14 276 28L312 66C322 76 334 82 350 82H622C660 82 690 112 690 150V570C690 608 660 640 622 640H68C30 640 0 608 0 570Z';
    const TYPE = { pdf: '#e5484d', doc: '#2f6fed', docx: '#2f6fed', txt: '#7a7885', md: '#7a7885', xls: '#1f9d55', xlsx: '#1f9d55', csv: '#1f9d55', ppt: '#e8702a', pptx: '#e8702a', zip: '#b58900', psd: '#1c64c4', fig: '#8b5cf6', mp3: '#6c5fd3', wav: '#6c5fd3', m4a: '#6c5fd3' };
    const SOUND = /\.(mp3|wav|m4a|aac|flac)$/i;
    const typeOf = (name) => /\.([a-z0-9]{2,5})$/i.exec(name)?.[1].toLowerCase();
    /** Pictures and videos first, each with a caption if one was given; names with a file type are files of their own. */
    function contents(e) {
      const media = e.items, names = (e.c.items ?? []).map(String), captions = names.filter((n) => !typeOf(n));
      const cards = [...media.map((image, i) => ({ image, name: captions[i] ?? '' })), ...names.filter(typeOf).map((name) => ({ name }))];
      return cards.length ? cards : captions.map((name) => ({ name }));
    }
    function file(i, cards, t) {
      const [c, g] = spare(`file${i % 20}`, 232, 296), { image, name = '' } = cards[i] ?? {};
      g.fillStyle = '#fff'; box(g, 0, 0, 232, 296, 30); g.fill();
      const type = !image && typeOf(name), tall = name ? 222 : 268;
      if (ready(image)) {
        const { cols, rows, count, fps, video } = image.dataset, w = image.naturalWidth / (cols || 1), h = image.naturalHeight / (rows || 1);
        const n = cols ? Math.floor(t * fps) % count : 0;
        g.save(); box(g, 14, 14, 204, tall, 20); g.clip(); cover(g, [image, (n % (cols || 1)) * w, Math.floor(n / (cols || 1)) * h, w, h], 14, 14, 204, tall); g.restore();
        if (video) { g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(46, 46, 20, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(40, 36); g.lineTo(57, 46); g.lineTo(40, 56); g.fill(); }
      } else if (type ? SOUND.test(name) : !name && i % 3 === 1) {
        for (let n = 0; n < 13; n++) { const high = 30 + Math.abs(Math.sin(n * 1.9 + i)) * 110; g.fillStyle = '#6c5fd3'; box(g, 24 + n * 14, 120 - high / 2, 8, high, 4); g.fill(); }
      } else {
        [96, 82, 100, 64, 90, 74, 52].slice(0, type ? 4 : 7).forEach((w, n) => { g.fillStyle = '#dedce6'; box(g, 24, 30 + n * 30, w * 1.84, 13, 7); g.fill(); });
        if (type) { g.fillStyle = TYPE[type] ?? '#55535f'; box(g, 24, 160, 112, 54, 14); g.fill(); words(g, type.toUpperCase().slice(0, 4), 80, 198, 30, 700, '#fff', 100, 'center'); }
      }
      if (name) words(g, name, 24, 274, 28, 700, '#1c1b22', 188);
      return c;
    }
    const folder = (around) => (g, e) => {
      const cards = contents(e);
      const n = Math.round(clamp(Number(e.c.count) || cards.length || 6, 1, 20));
      const cx = e.W / 2, Y = around ? 1120 : 960, S = around ? 0.56 : 0.9, leave = io(ramp(e.t, e.d - 0.3, e.d));
      const arrive = spring(ramp(e.t, 0, 0.6)), crouch = Math.sin(Math.PI * ramp(e.t, 0.4, 0.68)), burst = Math.min(0.8, 0.05 * n);
      const open = io(ramp(e.t, 0.5, 0.75));
      g.globalAlpha = 1 - leave;
      if (!around) ground(g, { ...e, c: { colour: '#2a2740' } });
      const files = [], chin = clamp(e.head.y + e.head.w * 1.4, 700, 860);
      for (let i = 0; i < n; i++) {
        const go = 0.6 + (i / n) * burst, p = ramp(e.t, go, go + 0.7);
        if (!p) continue;
        const t = e.t - go, bob = Math.sin(e.t * (n > 8 ? 5 : 2.4) + i) * (n > 8 ? 22 : 12);
        let x, y, s, rz, depth = 0.5;
        if (around) {
          // A tilted ring: high behind the head, low in front, so the face stays clear.
          const turn = i * ((Math.PI * 2) / n) + t * (n > 8 ? 1.6 : n > 4 ? 0.9 : 0.4);
          depth = Math.sin(turn); x = cx + Math.cos(turn) * 290; y = chin + depth * 240 + bob; s = (n > 8 ? 0.58 : n > 4 ? 0.72 : 0.85) * (1 + depth * 0.2); rz = Math.sin(turn * 1.3 + i) * 14;
        } else if (n === 1) { x = cx; y = 470 + bob; s = 1.9; rz = Math.sin(e.t * 1.6) * 3; }
        else if (n <= 4) { const d = i - (n - 1) / 2; x = cx + d * (640 / n); y = 480 + Math.abs(d) * 46 + bob; s = n === 2 ? 1.35 : n === 3 ? 1.1 : 0.92; rz = d * 9; }
        else if (n <= 8) { const a = i * ((Math.PI * 2) / n) + t * 0.5; x = cx + Math.cos(a) * 230; y = 450 + Math.sin(a) * 280 + bob; depth = (Math.sin(a) + 1) / 2; s = 0.78 + depth * 0.22; rz = Math.sin(a + i) * 10; }
        else { const turn = i * 2.39996 + t * (1.5 + (i % 3) * 0.22); depth = Math.sin(turn); x = cx + Math.cos(turn) * (230 + (i % 4) * 30); y = 470 + (((i * 5) % n) / n - 0.5) * 520 + depth * 110 + bob; s = 0.6 + (depth + 1) * 0.18; rz = Math.sin(turn * 1.3 + i) * 20; }
        const q = spring(p), mouthX = cx + ((i % 5) - 2) * 20, mouthY = Y - 40;
        files.push({ i, depth, early: p < 0.3, x: lerp(mouthX, x, q), y: lerp(mouthY, y, out(clamp(p * 1.5))) - Math.sin(Math.PI * p) * 190 - leave * 500, s: lerp(0.4, s, q), rz: rz + (1 - q) * (i % 2 ? 70 : -70) });
      }
      const one = (f) => { g.save(); g.translate(f.x, f.y); g.rotate((f.rz * Math.PI) / 180); g.scale(f.s, f.s); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 36 * e.px; g.shadowOffsetY = 18 * e.px; g.drawImage(file(f.i, cards, e.t), -116, -148); g.restore(); };
      files.sort((a, b) => a.depth - b.depth);
      const far = files.filter((f) => !f.early && around && f.depth < 0.15), near = files.filter((f) => !f.early && !far.includes(f));
      far.forEach(one);
      if (around && e.person) g.drawImage(e.person, 0, 0, e.W, 1280);
      // The folder itself.
      g.save(); g.translate(cx, Y + (1 - arrive) * 260 + Math.sin(e.t * 2.2) * 6 + leave * 400); g.scale(S * (0.7 + 0.3 * arrive) * (1 + crouch * 0.06), S * (0.7 + 0.3 * arrive) * (1 - crouch * 0.09)); g.globalAlpha *= ramp(e.t, 0, 0.18); g.translate(-345, -320);
      let fill = g.createLinearGradient(0, 0, 0, 640); fill.addColorStop(0, '#665bd6'); fill.addColorStop(1, '#4b40ac'); g.fillStyle = fill; g.fill(new Path2D(BACK));
      for (const [i, r] of [-7, -2, 8].entries()) { g.save(); g.translate(345 + i * 18 - 18, 300 - i * 6 - open * (50 + i * 12)); g.rotate((r * Math.PI) / 180); g.fillStyle = ['#e9e7f6', '#f4f3fb', '#fff'][i]; box(g, -195, -150, 390, 300, 30); g.fill(); g.restore(); }
      files.filter((f) => f.early).forEach((f) => { g.save(); g.translate((f.x - cx) / S + 345, (f.y - Y) / S + 320); g.scale(f.s / S, f.s / S); g.drawImage(file(f.i, cards, e.t), -116, -148); g.restore(); });
      g.translate(345, 640); g.transform(1, 0, 0, 1 - open * 0.1, 0, 0); g.translate(-345, -640);
      const lip = open * 26;
      fill = g.createLinearGradient(0, 250, 690, 640); fill.addColorStop(0, 'rgba(150,138,232,.94)'); fill.addColorStop(0.62, 'rgba(103,89,206,.96)'); fill.addColorStop(1, 'rgba(96,83,200,.97)'); g.fillStyle = fill;
      g.beginPath(); g.moveTo(-lip + 66, 250); g.arcTo(690 + lip, 250, 690, 640, 66); g.arcTo(690, 640, 0, 640, 66); g.arcTo(0, 640, -lip, 250, 66); g.arcTo(-lip, 250, 690, 250, 66); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(196,189,255,.85)'; g.lineWidth = 4; g.stroke();
      words(g, e.c.title || `${n} item${n === 1 ? '' : 's'}`, 62, 350, 88, 700, '#fff', 580);
      g.restore();
      near.forEach(one);
    };
    draw['folder-burst'] = folder(false);
    draw['folder-around'] = folder(true);

    // ---- Transitions. Fast ones sit across a cut and treat whatever is on screen; the others start on it
    // and move the last frame of the shot before (the sheet) against the one now playing. ----
    const W_ = (e) => e.W;
    const full = (g, e, image, { x = 0, y = 0, s = 1, r = 0, a = 1 } = {}) => { g.save(); g.globalAlpha *= a; g.translate(W_(e) / 2 + x, 640 + y); g.rotate(r); g.scale(s, s); g.drawImage(image, -e.W / 2, -640, e.W, 1280); g.restore(); };
    /** Mirrored copies round the picture, so a moving camera never shows an edge. */
    const mirror = (g, e, image, { x = 0, y = 0, s = 1, r = 0 } = {}) => {
      g.save(); g.translate(e.W / 2 + x, 640 + y); g.rotate(r); g.scale(s, s);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { g.save(); g.translate(i * e.W, j * 1280); g.scale(i ? -1 : 1, j ? -1 : 1); g.drawImage(image, -e.W / 2, -640, e.W + 1, 1281); g.restore(); }
      g.restore();
    };
    const made = new WeakMap();
    const before = (e) => made.get(e) ?? made.set(e, last(e)).get(e);
    const last = (e) => {
      if (!e.reel) { const [c, k] = spare('before', e.base.width, e.base.height); k.filter = 'brightness(.55) saturate(.7)'; k.drawImage(e.base, 0, 0); return c; }
      const { image, cols, rows } = e.reel, [c, k] = spare('before', e.base.width, e.base.height);
      cover(k, [image, 0, 0, image.naturalWidth / cols, image.naturalHeight / rows], 0, 0, c.width, c.height);
      return c;
    };
    /** Averages several moments of one frame: the blur a real camera would leave. */
    function blurred(g, e, p, samples, paint) {
      if (p <= 0 || p >= 1) return paint(g, p);
      const cw = Math.round(e.W * e.px), ch = Math.round(1280 * e.px), [c, k] = spare('sample', cw, ch), [sum, s] = spare('sum', cw, ch), span = 0.7 / (30 * e.d);
      for (let i = 0; i < samples; i++) {
        k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, cw, ch); k.setTransform(e.px, 0, 0, e.px, 0, 0);
        paint(k, clamp(p + (i / samples - 0.5) * span));
        s.globalAlpha = 1 / (i + 1); s.drawImage(c, 0, 0);
      }
      g.drawImage(sum, 0, 0, e.W, 1280);
    }
    const move = (samples, paint) => (g, e) => { const p = clamp(e.t / e.d); if (p > 0 && p < 1) blurred(g, e, p, samples, (k, q) => paint(k, e, q)); };
    const camera = (paint) => move(14, (g, e, p) => paint(g, e, hard(p), p));
    let paper;
    const grain = (g) => {
      if (!paper) {
        paper = mk(128, 128); const k = paper.getContext('2d'), d = k.createImageData(128, 128);
        for (let i = 0; i < d.data.length; i += 4) { const v = 232 + rand(i / 4) * 23; d.data.set([v, v - 3, v - 9, 255], i); }
        k.putImageData(d, 0, 0);
      }
      return g.createPattern(paper, 'repeat');
    };
    Object.assign(draw, {
      'tr-whip': camera((g, e, q, p) => mirror(g, e, e.base, { x: (q < 0.5 ? -q : 1 - q) * e.W * 2, s: 1 + 0.1 * Math.sin(Math.PI * p) })),
      'tr-zoom-in': camera((g, e, q) => mirror(g, e, e.base, { s: q < 0.5 ? 1 + q * 3.4 : 0.42 + (q - 0.5) * 1.16 })),
      'tr-zoom-out': camera((g, e, q) => mirror(g, e, e.base, { s: q < 0.5 ? 1 - q * 1.2 : 1 + (1 - q) * 2.6 })),
      // The gentle pair for clips: an eased drift and an eased dip, with no whip, no dive and no spin.
      'tr-glide': move(10, (g, e, p) => { const q = p * p * (3 - 2 * p), k = Math.sin(Math.PI * p); mirror(g, e, e.base, { x: (q < 0.5 ? -q : 1 - q) * e.W * 0.5, s: 1 + 0.03 * k }); }),
      'tr-dissolve': move(8, (g, e, p) => { const k = Math.sin(Math.PI * p) ** 2; mirror(g, e, e.base, { s: 1 + 0.035 * k }); g.fillStyle = `rgba(8,8,10,${0.42 * k})`; g.fillRect(0, 0, e.W, 1280); }),
      'tr-spin': camera((g, e, q) => mirror(g, e, e.base, q < 0.5 ? { r: q * 2.4, s: 1 + q * 0.5 } : { r: (q - 1) * 2.4, s: 1 + (1 - q) * 0.5 })),
      'tr-roll': camera((g, e, q) => mirror(g, e, e.base, { y: (q < 0.5 ? -q : 1 - q) * 2560, s: 1.08 })),
      'tr-flash'(g, e) {
        const p = clamp(e.t / e.d), f = (p < 0.5 ? p * 2 : 2 - p * 2) ** 2;
        full(g, e, e.base, { s: 1 + 0.1 * f });
        g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,244,228,${f})`; g.fillRect(0, 0, e.W, 1280); g.globalCompositeOperation = 'source-over';
      },
      'tr-glitch'(g, e) {
        const p = clamp(e.t / e.d), k = Math.sin(Math.PI * p), tick = Math.floor(p * 12), img = e.base;
        if (k <= 0.01) return;
        full(g, e, img);
        for (let i = 0, y = 0; y < 1280; i++) {
          const h = 30 + rand(i + tick * 9) * 150;
          if (rand(i * 3 + tick) > 0.45) g.drawImage(img, 0, (y / 1280) * img.height, img.width, (h / 1280) * img.height, (rand(i + tick) - 0.5) * 280 * k, y, e.W, h);
          y += h;
        }
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.28 * k; g.drawImage(img, 14 * k, 0, e.W, 1280);
      },
      'tr-paper-tear': move(1, (g, e, p) => {
        const A = before(e), W = e.W, q = io(clamp((p - 0.12) / 0.88)), nudge = Math.sin(Math.PI * clamp(p / 0.2)) * 10;
        const edge = Array.from({ length: 81 }, (_, i) => [W / 2 + (rand(3 + i) - 0.5) * 22 + Math.sin(i * 0.23 + 3) * 35, (i / 80) * 1360 - 40]);
        full(g, e, e.base, { s: 1.12 - 0.12 * out(p) });
        for (const side of [-1, 1]) {
          const half = (grow) => { g.beginPath(); g.moveTo(side < 0 ? -60 : W + 60, -60); for (const [x, y] of edge) g.lineTo(x - side * grow * (0.6 + rand(y)), y); g.lineTo(side < 0 ? -60 : W + 60, 1340); g.closePath(); };
          g.save(); g.translate(W / 2 + side * (q * W * 0.8 + nudge), 1280); g.rotate(side * q * 0.22); g.translate(-W / 2, -1280);
          g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 40 * e.px; half(18); g.fillStyle = grain(g); g.fill(); g.shadowColor = 'transparent';
          half(0); g.clip(); g.drawImage(A, 0, 0, W, 1280); g.restore();
        }
      }),
      'tr-paper-drop': move(1, (g, e, p) => {
        const W = e.W, step = Math.floor(p * 9) / 9, q = back(clamp(step / 0.8)), edge = 22 * (1 - clamp((p - 0.8) / 0.2));
        full(g, e, before(e), { s: 1 + 0.04 * step });
        g.save(); g.translate(W / 2, 640 + lerp(-1280, 0, q)); g.rotate(lerp(-0.2, 0, q)); g.scale(lerp(1.35, 1, q), lerp(1.35, 1, q));
        g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 60 * e.px; g.shadowOffsetY = 30 * e.px; g.beginPath();
        for (let i = 0; i <= 60; i++) {
          const a = (i / 60) * 4, k = a % 1, side = Math.floor(a) % 4, j = (rand(i) - 0.5) * edge * 0.7;
          const x = [lerp(-W / 2, W / 2, k), W / 2, lerp(W / 2, -W / 2, k), -W / 2][side], y = [-640, lerp(-640, 640, k), 640, lerp(640, -640, k)][side];
          g[i ? 'lineTo' : 'moveTo'](x + j + Math.sign(x) * edge, y + j + Math.sign(y) * edge);
        }
        g.fillStyle = grain(g); g.fill(); g.shadowColor = 'transparent'; g.drawImage(e.base, -W / 2, -640, W, 1280); g.restore();
      }),
      'tr-paper-strips': move(1, (g, e, p) => {
        const wide = e.W / 6, B = e.base;
        full(g, e, before(e));
        for (let i = 0; i < 6; i++) {
          const q = out(clamp((p - i * 0.07) / 0.55)), flat = clamp((p - 0.85) / 0.15);
          g.save(); g.translate(0, (1 - q) * (i % 2 ? 1 : -1) * 1280); g.shadowColor = `rgba(0,0,0,${0.6 * (1 - flat)})`; g.shadowBlur = 24 * e.px; g.fillStyle = '#f1ede4'; g.fillRect(i * wide - 6 * (1 - flat), -2, wide + 12 * (1 - flat), 1284); g.shadowColor = 'transparent';
          g.drawImage(B, (i / 6) * B.width, 0, B.width / 6 + 1, B.height, i * wide, 0, wide + 1, 1280); g.restore();
        }
      }),
      'tr-slide-in': move(6, (g, e, p) => { const q = io(p); full(g, e, before(e), { x: -q * e.W * 0.28, s: 1 - 0.05 * q }); g.fillStyle = `rgba(0,0,0,${0.55 * q})`; g.fillRect(0, 0, e.W, 1280); full(g, e, e.base, { x: (1 - q) * e.W }); }),
      'tr-slide-out': move(6, (g, e, p) => { const q = io(p); full(g, e, e.base, { s: 0.9 + 0.1 * q }); g.fillStyle = `rgba(0,0,0,${0.6 * (1 - q)})`; g.fillRect(0, 0, e.W, 1280); full(g, e, before(e), { y: -q * 1330 }); }),
      'tr-push-up': move(8, (g, e, p) => { const q = hard(p); full(g, e, before(e), { y: -q * 1280 }); full(g, e, e.base, { y: (1 - q) * 1280 }); }),
      'tr-split-doors': move(6, (g, e, p) => {
        const q = io(p), A = before(e), half = e.W / 2;
        full(g, e, e.base, { s: 1.15 - 0.15 * q });
        for (const side of [-1, 1]) { g.save(); g.beginPath(); g.rect(side < 0 ? -q * half : half + q * half, 0, half, 1280); g.clip(); full(g, e, A, { x: side * q * half }); g.restore(); }
      }),
    });

    const transitions = Object.keys(draw).filter((id) => id.startsWith('tr-'));
    return {
      draw,
      picture: ['folder-around', ...transitions],
      cutout: ['folder-around'],
      covers: ['coverflow', 'arc-carousel', 'tilted-trio', 'drum-roll', 'rising-column', 'collage-open', 'stack-burst', 'triple-panels', 'folder-burst'],
    };
  };
})();
