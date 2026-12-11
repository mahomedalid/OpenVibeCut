// Moving backgrounds for the "/" menu. Each is a pure function of time, so every export of a frame is the same.
// Loaded before the effects runtime, both in the editor and (joined to it) in a project.
(() => {
  const TAU = Math.PI * 2;
  let W = 720, H = 1280, satin, ribbed;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, p, alpha = 1) => { const x = rgb(a), y = rgb(b); return `rgba(${x.map((v, i) => Math.round(v + (y[i] - v) * p)).join(',')},${alpha})`; };
  const dark = (c, p, a) => mix(c, '#000000', p, a), light = (c, p, a) => mix(c, '#ffffff', p, a);
  const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const fill = (g, style) => { g.fillStyle = style; g.fillRect(0, 0, W, H); };
  function radial(g, x, y, r, stops) { const s = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([at, c]) => s.addColorStop(at, c)); fill(g, s); }
  function down(g, stops) { const s = g.createLinearGradient(0, 0, 0, H); stops.forEach(([at, c]) => s.addColorStop(at, c)); fill(g, s); }
  const vignette = (g, a) => radial(g, W / 2, H / 2, H * 0.68, [[0.45, 'rgba(0,0,0,0)'], [1, `rgba(0,0,0,${a})`]]);

  // Fixed grain, so every export of a frame is the same.
  const noise = (() => { const c = mk(256, 256), g = c.getContext('2d'), d = g.createImageData(256, 256); let s = 7;
    for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = s % 255; d.data.set([v, v, v, 255], i); } g.putImageData(d, 0, 0); return c; })();
  function grain(g, t, a) {
    g.save(); g.globalAlpha = a; g.globalCompositeOperation = 'overlay';
    const f = Math.floor(t * 12), ox = (f * 97) % 256, oy = (f * 53) % 256;
    for (let x = -ox; x < W; x += 256) for (let y = -oy; y < H; y += 256) g.drawImage(noise, x, y);
    g.restore();
  }
  const mod = (v, m) => ((v % m) + m) % m;
  const fluted = (w, h) => { ribbed ??= mk(w, h); if (ribbed.width !== w) ribbed.width = w; return ribbed; };

  // id: [its own colour, how it is drawn]
  const LIST = {
    'pinstripe': ['#6c3399', (g, t, c) => {
    fill(g, dark(c, 0.45));
    radial(g, W / 2 + Math.sin(t * 0.5) * 60, H * 0.52, H * (0.62 + 0.04 * Math.sin(t * 0.8)), [[0, light(c, 0.18)], [0.55, mix(c, c, 0)], [1, dark(c, 0.62)]]);
    for (let x = mod(t * 16, 13) - 13, i = 0; x < W; x += 13, i++) { g.fillStyle = dark(c, 0.75, 0.38); g.fillRect(x, 0, 1.4, H); }
    }],
    'ruled': ['#6fa86c', (g, t, c) => {
    down(g, [[0, '#fdfefd'], [0.45, light(c, 0.7)], [1, light(c, 0.12)]]);
    g.fillStyle = dark(c, 0.7, 0.72);
    for (let x = mod(t * 22, 26) - 26; x < W; x += 26) g.fillRect(x, 0, 1.8, H);
    }],
    'square-grid': ['#b02e27', (g, t, c) => {
    fill(g, dark(c, 0.4));
    radial(g, W * (0.6 + 0.2 * Math.sin(t * 0.45)), H * (0.48 + 0.12 * Math.cos(t * 0.35)), H * 0.7, [[0, light(c, 0.04)], [1, dark(c, 0.52)]]);
    g.fillStyle = 'rgba(255,255,255,0.68)';
    for (let x = mod(t * 20, 110) - 110; x < W; x += 110) g.fillRect(x, 0, 2, H);
    for (let y = mod(t * 20, 120) - 120; y < H; y += 120) g.fillRect(0, y, W, 2);
    }],
    'horizon': ['#7a4dff', (g, t, c) => {
    const h = H * 0.56;
    down(g, [[0, '#050507'], [0.5, dark(c, 0.55)], [0.56, c], [0.57, '#060608'], [1, '#000']]);
    g.save(); g.beginPath(); g.rect(0, h, W, H - h); g.clip(); g.strokeStyle = light(c, 0.45, 0.8); g.lineWidth = 2;
    for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(W / 2 + i * 14, h); g.lineTo(W / 2 + i * 190, H); g.stroke(); }
    for (let i = 0; i < 16; i++) { const z = i + 1 - mod(t * 0.9, 1), y = h + (H - h) / z; g.globalAlpha = Math.min(1, 2.4 / z); g.fillRect(0, y, W, 0); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.restore();
    const s = g.createLinearGradient(0, h - 40, 0, h + 90); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(0.35, light(c, 0.35, 0.55)); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, h - 40, W, 130);
    }],
    'dot-wave': ['#38c6d9', (g, t, c) => {
    fill(g, '#0a0a0c'); radial(g, W / 2, H * 0.45, H * 0.6, [[0, dark(c, 0.7)], [1, '#08080a']]);
    for (let y = 20; y < H; y += 36) for (let x = 18; x < W; x += 36) {
      const d = Math.hypot(x - W / 2, y - H * 0.45), calm = Math.min(1, Math.hypot((x - W / 2) / 1.5, y - H * 0.46) / 300) ** 3, w = Math.max(0, Math.sin(d / 70 - t * 2.4)) ** 4 * calm;
      g.fillStyle = w > 0.05 ? light(c, 0.25 + w * 0.4, 0.3 + w * 0.7) : 'rgba(255,255,255,0.14)';
      g.beginPath(); g.arc(x, y, 2 + w * 3.4, 0, TAU); g.fill();
    }
    }],
    'graph-paper': ['#2f6bb3', (g, t, c) => {
    fill(g, '#f3f0e8');
    for (let [step, a, w] of [[36, 0.14, 1], [180, 0.34, 1.6]]) {
      g.fillStyle = dark(c, 0.25, a);
      for (let x = mod(t * 12, step) - step; x < W; x += step) g.fillRect(x, 0, w, H);
      for (let y = mod(t * 7, step) - step; y < H; y += step) g.fillRect(0, y, W, w);
    }
    grain(g, 0, 0.35); vignette(g, 0.14);
    }],
    'fluted-glass': ['#ff6a3d', (g, t, c) => {
    const s = fluted(W, H), q = s.getContext('2d');
    q.fillStyle = dark(c, 0.78); q.fillRect(0, 0, W, H);
    [[0.3, 0.25, light(c, 0.5), 0], [0.75, 0.55, c, 2], [0.35, 0.82, light(c, 0.15), 4]].forEach(([x, y, col, p]) => {
      const cx = W * x + Math.sin(t * 0.7 + p) * 190, cy = H * y + Math.cos(t * 0.5 + p) * 170, r = q.createRadialGradient(cx, cy, 0, cx, cy, 420);
      r.addColorStop(0, col); r.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = r; q.fillRect(0, 0, W, H);
    });
    for (let x = 0; x < W; x += 48) {
      g.drawImage(s, Math.min(W - 92, Math.max(0, x - 22)), 0, 92, H, x, 0, 48.5, H);
      const r = g.createLinearGradient(x, 0, x + 48, 0); r.addColorStop(0, 'rgba(0,0,0,0.38)'); r.addColorStop(0.28, 'rgba(255,255,255,0.10)'); r.addColorStop(0.6, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,0.3)');
      g.fillStyle = r; g.fillRect(x, 0, 48, H);
    }
    grain(g, t, 0.22);
    }],
    aurora: ['#3b5bff', (g, t, c) => {
    fill(g, dark(c, 0.82)); g.save(); g.globalCompositeOperation = 'screen';
    [[0.2, 0.2, c, 0, 520], [0.85, 0.4, light(c, 0.3), 1.7, 430], [0.4, 0.78, dark(c, 0.15), 3.4, 560], [0.7, 0.95, light(c, 0.15), 5, 380]].forEach(([x, y, col, p, rad]) => {
      radial(g, W * x + Math.sin(t * 0.45 + p) * 170, H * y + Math.cos(t * 0.37 + p) * 200, rad, [[0, col], [1, 'rgba(0,0,0,0)']]);
    });
    g.restore(); grain(g, t, 0.45); vignette(g, 0.4);
    }],
    'stage-beams': ['#e7b36b', (g, t, c) => {
    fill(g, '#050507'); g.save(); g.globalCompositeOperation = 'screen'; g.filter = 'blur(26px)';
    [-0.42, -0.14, 0.16, 0.45].forEach((a, i) => {
      const angle = a + Math.sin(t * 0.6 + i * 1.9) * 0.12;
      g.save(); g.translate(W / 2 + (i - 1.5) * 90, -80); g.rotate(angle);
      const s = g.createLinearGradient(0, 0, 0, H * 1.05); s.addColorStop(0, light(c, 0.35, 0.7)); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s;
      g.beginPath(); g.moveTo(-14, 0); g.lineTo(14, 0); g.lineTo(130, H * 1.1); g.lineTo(-130, H * 1.1); g.fill(); g.restore();
    });
    g.restore(); radial(g, W / 2, -60, 620, [[0, light(c, 0.2, 0.6)], [1, 'rgba(0,0,0,0)']]); grain(g, t, 0.3);
    }],
    'contour': ['#1f9d78', (g, t, c) => {
    fill(g, dark(c, 0.78)); radial(g, W * 0.5, H * 0.4, H * 0.7, [[0, dark(c, 0.55)], [1, dark(c, 0.84)]]);
    g.strokeStyle = light(c, 0.35, 0.34); g.lineWidth = 1.6;
    for (const [cx, cy, n] of [[W * 0.2, H * 0.24, 17], [W * 0.88, H * 0.78, 19]]) for (let k = 1; k <= n; k++) {
      g.beginPath();
      for (let i = 0; i <= 120; i++) { const a = (i / 120) * TAU, r = k * 34 + Math.sin(a * 3 + t * 0.7 + k * 0.28) * (8 + k * 2.2) + Math.cos(a * 5 - t * 0.5 + k * 0.17) * (4 + k); const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    }],
    'warp-grid': ['#4f7cff', (g, t, c) => {
      fill(g, '#06070c'); const wx = W / 2 + Math.sin(t * 0.55) * W * 0.22, wy = H * 0.45 + Math.cos(t * 0.4) * H * 0.14;
      radial(g, wx, wy, 520, [[0, dark(c, 0.55)], [1, 'rgba(0,0,0,0)']]);
      const bend = (x, y) => { const dx = x - wx, dy = y - wy, d = Math.hypot(dx, dy), k = 1 - 0.55 * Math.exp(-((d / 230) ** 2)); return [wx + dx * k, wy + dy * k]; };
      g.strokeStyle = light(c, 0.4, 0.55); g.lineWidth = 1.6;
      for (let across = 0; across < 2; across++) for (let a = -120; a <= (across ? H : W) + 120; a += 60) {
        g.beginPath(); for (let b = -120; b <= (across ? W : H) + 120; b += 20) { const p = across ? bend(b, a) : bend(a, b); b === -120 ? g.moveTo(...p) : g.lineTo(...p); } g.stroke();
      }
    }],
    'flow-lines': ['#c24dff', (g, t, c) => {
      down(g, [[0, '#07060b'], [0.5, dark(c, 0.78)], [1, '#07060b']]); g.lineWidth = 1.5;
      for (let i = 0; i < 46; i++) {
        const p = i / 45; g.strokeStyle = light(c, p * 0.55, 0.12 + 0.55 * Math.sin(p * Math.PI)); g.beginPath();
        for (let x = 0; x <= W; x += 12) { const y = H * 0.5 + (p - 0.5) * H * 0.34 + Math.sin(x / 150 + t * 0.9 + p * 3.1) * 110 * (0.4 + p) + Math.sin(x / 71 - t * 0.6 + p * 7) * 26; x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
    }],
    silk: ['#a3123a', (g, t, c) => {
      const s = (satin ??= mk(135, 240)), q = s.getContext('2d'), img = q.createImageData(135, 240), base = rgb(c);
      for (let y = 0; y < 240; y++) for (let x = 0; x < 135; x++) {
        const u = x / 135, v = y / 240, bend = Math.sin(v * 5 + t * 0.45) * 0.16 + Math.sin((u + v) * 4 - t * 0.3) * 0.12;
        const f = Math.sin((u + v * 0.45 + bend) * 13 + t * 0.55), shine = Math.max(0, f) ** 6 * 0.55, k = 0.28 + 0.62 * (f * 0.5 + 0.5);
        img.data.set([...base.map((n) => Math.min(255, n * k + 255 * shine * 0.5)), 255], (y * 135 + x) * 4);
      }
      q.putImageData(img, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, W, H); grain(g, t, 0.2); vignette(g, 0.38);
    }],
    halftone: ['#f2b705', (g, t, c) => {
      fill(g, c); g.fillStyle = dark(c, 0.3, 0.85);
      for (let y = 0, row = 0; y < H + 30; y += 26, row++) for (let x = row % 2 ? 15 : 0; x < W + 30; x += 30) {
        const edge = Math.abs(y / H - 0.5) * 2, r = 12 * Math.max(0, edge ** 1.7 + 0.22 * Math.sin(x / 130 + y / 170 - t * 1.5) - 0.12);
        if (r > 0.5) { g.beginPath(); g.arc(x, y, Math.min(r, 15), 0, TAU); g.fill(); }
      }
    }],
    sunburst: ['#e8622c', (g, t, c) => {
      fill(g, c); g.save(); g.translate(W / 2, H * 0.46); g.rotate(t * 0.09); g.fillStyle = light(c, 0.14);
      const far = Math.hypot(W, H);
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, far, a, a + TAU / 36); g.fill(); }
      g.restore(); radial(g, W / 2, H * 0.46, H * 0.7, [[0, light(c, 0.25, 0.55)], [0.3, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.35)']]); grain(g, 0, 0.3);
    }],
    'light-leak': ['#ff5a1f', (g, t, c) => {
      fill(g, '#0b0807'); g.save(); g.globalCompositeOperation = 'screen';
      [[0.05, 0.2, c, 0, 480], [1, 0.62, light(c, 0.35), 2.2, 420], [0.1, 0.95, dark(c, 0.3), 4.1, 520]].forEach(([x, y, col, p, rad]) => {
        g.save(); g.translate(W * x + Math.sin(t * 0.7 + p) * 90, H * y + Math.cos(t * 0.5 + p) * 160); g.rotate(-0.5 + Math.sin(t * 0.25 + p) * 0.3); g.scale(0.62, 1.55);
        const r = g.createRadialGradient(0, 0, 0, 0, 0, rad * (0.9 + 0.14 * Math.sin(t * 1.3 + p))); r.addColorStop(0, col); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(-rad * 2, -rad * 2, rad * 4, rad * 4); g.restore();
      });
      g.restore(); grain(g, t, 0.55);
    }],
    rings: ['#19a7a0', (g, t, c) => {
      fill(g, dark(c, 0.8)); radial(g, W / 2, H * 0.45, 640, [[0, dark(c, 0.45)], [1, 'rgba(0,0,0,0)']]);
      const far = Math.hypot(W, H) * 0.6;
      for (let r = mod(t * 34, 74); r < far; r += 74) { g.strokeStyle = light(c, 0.35, 0.5 * (1 - r / far)); g.lineWidth = 2; g.beginPath(); g.arc(W / 2, H * 0.45, r, 0, TAU); g.stroke(); }
    }],
    bokeh: ['#d9944a', (g, t, c) => {
      down(g, [[0, dark(c, 0.86)], [1, dark(c, 0.68)]]); g.save(); g.globalCompositeOperation = 'screen';
      for (let i = 0; i < 38; i++) {
        const n = (k) => mod(Math.sin((i + 1) * k) * 43758.5453, 1), r = 14 + n(12.9) ** 2 * 74;
        const x = n(78.2) * W + Math.sin(t * 0.4 + i) * 26, y = mod(n(39.4) * (H + 200) - t * (10 + n(5.1) * 30), H + 200) - 100;
        const s = g.createRadialGradient(x, y, 0, x, y, r), a = 0.14 + n(2.3) * 0.3; s.addColorStop(0, light(c, 0.2, a)); s.addColorStop(0.75, light(c, 0.1, a * 0.8)); s.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
      g.restore(); grain(g, t, 0.22);
    }],
  };

  /** `chosen` is the person's colour as #rrggbb; without one each background keeps its own. */
  function draw(g, id, w, h, t, chosen) {
    const [colour, paint] = LIST[id];
    W = w; H = h;
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    paint(g, t, /^#[0-9a-f]{6}$/i.test(chosen ?? '') ? chosen : colour);
    g.restore();
  }
  window.RVBG = { draw, has: (id) => Object.hasOwn(LIST, id), colour: (id) => LIST[id]?.[0], ids: Object.keys(LIST) };
})();
