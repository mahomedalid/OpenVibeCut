// Draws every "/" effect. The same code runs in the editor's menu, in the live preview and in the export.
// Everything on screen is a pure function of the time inside the effect's clip.
// Frames are drawn on a stage 1280 units tall; its width follows the video's shape (720 for 9:16).
(() => {
  const H = 1280, LIME = '#c6f24e', IG_BLUE = '#0095f6';
  const FONT = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const out = (p) => 1 - (1 - clamp(p)) ** 3;
  const back = (p) => { p = clamp(p); const c = 1.7; return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2; };
  const smooth = (p) => p * p * (3 - 2 * p);
  const ramp = (t, a, b) => clamp((t - a) / Math.max(1e-6, b - a));
  const random = (i, n) => Math.abs(Math.sin(i * n) * 43758.5453) % 1;
  const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  let W = 720; // set for each frame
  let spare, silhouetteOf;

  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  function text(g, s, x, y, size, { color = '#fff', weight = 600, align = 'left', spacing = 0 } = {}) {
    g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
    g.letterSpacing = `${spacing}px`; g.fillText(String(s), x, y); g.letterSpacing = '0px';
  }
  const wide = (g, s, size, weight = 600) => { g.font = `${weight} ${size}px ${FONT}`; return g.measureText(String(s)).width; };
  /** Shrinks the type until the words fit the room they have. */
  const fit = (g, s, size, room, weight = 600) => Math.min(size, (size * room) / Math.max(1, wide(g, s, size, weight)));
  function wrap(g, s, max, size, most = 3, weight = 400) {
    g.font = `${weight} ${size}px ${FONT}`;
    const lines = [''];
    for (const word of String(s).split(/\s+/)) { const next = `${lines.at(-1)} ${word}`.trim(); if (g.measureText(next).width > max && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next; }
    return lines.slice(0, most);
  }
  function shadow(g, blur, a, y = blur / 3) { g.shadowColor = `rgba(0,0,0,${a})`; g.shadowBlur = blur; g.shadowOffsetY = y; }
  function noShadow(g) { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; }
  function pop(g, x, y, p, draw, size = 1) { if (p <= 0) return; g.save(); g.globalAlpha *= clamp(p * 2); g.translate(x, y); const s = (0.7 + 0.3 * back(p)) * size; g.scale(s, s); draw(); g.restore(); }
  function mark(g, kind, r, color) {
    g.fillStyle = g.strokeStyle = color; g.lineWidth = r * 0.22; g.lineJoin = g.lineCap = 'round'; g.beginPath();
    if (kind === 'play') { g.moveTo(-r * 0.35, -r * 0.55); g.lineTo(r * 0.6, 0); g.lineTo(-r * 0.35, r * 0.55); g.closePath(); g.fill(); }
    if (kind === 'heart') { g.moveTo(0, r * 0.55); g.bezierCurveTo(-r, -r * 0.1, -r * 0.5, -r * 0.8, 0, -r * 0.3); g.bezierCurveTo(r * 0.5, -r * 0.8, r, -r * 0.1, 0, r * 0.55); g.fill(); }
    if (kind === 'chat') { g.roundRect(-r * 0.65, -r * 0.55, r * 1.3, r * 0.95, r * 0.35); g.fill(); g.beginPath(); g.moveTo(-r * 0.3, r * 0.3); g.lineTo(-r * 0.45, r * 0.7); g.lineTo(r * 0.05, r * 0.35); g.fill(); }
    if (kind === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r * 0.3 : r * 0.7; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); g.fill(); }
    if (kind === 'check') { g.moveTo(-r * 0.45, 0); g.lineTo(-r * 0.1, r * 0.35); g.lineTo(r * 0.5, -r * 0.35); g.stroke(); }
  }
  function heart(g, x, y, s, filled, line = '#8e8e8e') {
    g.save(); g.translate(x, y); g.beginPath();
    g.moveTo(0, s * 0.75); g.bezierCurveTo(-s * 1.3, -s * 0.1, -s * 0.65, -s * 1.05, 0, -s * 0.4); g.bezierCurveTo(s * 0.65, -s * 1.05, s * 1.3, -s * 0.1, 0, s * 0.75);
    if (filled) { g.fillStyle = '#ff3040'; g.fill(); } else { g.strokeStyle = line; g.lineWidth = Math.max(3, s * 0.16); g.stroke(); }
    g.restore();
  }
  function cover(g, picture, x, y, w, h) {
    const pw = picture.naturalWidth || picture.width, ph = picture.naturalHeight || picture.height;
    if (!pw || !ph) return;
    const s = Math.max(w / pw, h / ph);
    g.drawImage(picture, (pw - w / s) / 2, (ph - h / s) / 2, w / s, h / s, x, y, w, h);
  }
  const ready = (image) => !!image && (image.naturalWidth || image.width) > 0;
  function avatar(g, x, y, r, photo, letter, color = '#e8734a') {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
    if (ready(photo)) cover(g, photo, x - r, y - r, r * 2, r * 2);
    else { g.fillStyle = color; g.fillRect(x - r, y - r, r * 2, r * 2); text(g, (String(letter || '?').replace(/^@/, '')[0] || '?').toUpperCase(), x, y + r * 0.05, r * 0.95, { align: 'center', weight: 700 }); }
    g.restore();
  }
  function tap(g, x, y, t, at) {
    const near = out(ramp(t, at - 0.7, at)), gone = 1 - ramp(t, at + 0.35, at + 0.6);
    if (t < at - 0.7 || gone <= 0) return;
    g.save(); g.globalAlpha *= gone;
    const rip = ramp(t, at, at + 0.45);
    if (rip > 0 && rip < 1) { g.beginPath(); g.arc(x, y, 20 + rip * 55, 0, 7); g.strokeStyle = `rgba(255,255,255,${1 - rip})`; g.lineWidth = 5; g.stroke(); }
    shadow(g, 14, 0.4); g.beginPath(); g.arc(x + (1 - near) * 110, y + (1 - near) * 150, 26 - 5 * Math.sin(Math.PI * ramp(t, at - 0.08, at + 0.14)), 0, 7); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); noShadow(g); g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); g.restore();
  }
  // Frosted glass: the picture behind, shrunk and grown again, is a cheap blur.
  function glass(g, base, x, y, w, h, r = 36) {
    const s = spare.getContext('2d'); s.clearRect(0, 0, spare.width, spare.height); s.drawImage(base, 0, 0, spare.width, spare.height);
    g.save(); shadow(g, 40, 0.28); rr(g, x, y, w, h, r); g.fillStyle = 'rgba(30,32,36,.5)'; g.fill(); noShadow(g); g.clip();
    g.imageSmoothingQuality = 'high'; g.drawImage(spare, 0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x, y, w, h); g.restore();
    rr(g, x + 1, y + 1, w - 2, h - 2, r); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2; g.stroke();
  }
  function tinted(source, color) {
    silhouetteOf ??= mk(1, 1);
    if (silhouetteOf.width !== source.width || silhouetteOf.height !== source.height) { silhouetteOf.width = source.width; silhouetteOf.height = source.height; }
    const s = silhouetteOf.getContext('2d'); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, source.width, source.height); s.drawImage(source, 0, 0);
    s.globalCompositeOperation = 'source-in'; s.fillStyle = color; s.fillRect(0, 0, source.width, source.height); return silhouetteOf;
  }
  function outline(g, e, size) {
    const s = tinted(e.person, '#fff');
    for (let i = 0; i < 16; i++) g.drawImage(s, Math.cos((i / 16) * 7) * size, Math.sin((i / 16) * 7) * size, W, H);
  }

  // ---- 3D globe: every pixel of a sphere looks up a world map drawn from real country shapes ----
  const TW = 2048, TH = 1024, G = 440, rad = Math.PI / 180;
  let world, ball, ballImage, painted = '';
  function worldMap() {
    if (world) return world;
    const c = mk(TW, TH), g = c.getContext('2d', { willReadFrequently: true });
    const sea = g.createLinearGradient(0, 0, 0, TH); sea.addColorStop(0, '#0a1a33'); sea.addColorStop(0.5, '#10305c'); sea.addColorStop(1, '#0a1a33'); g.fillStyle = sea; g.fillRect(0, 0, TW, TH);
    g.fillStyle = '#2c5f8f'; g.strokeStyle = 'rgba(150,215,255,.55)'; g.lineWidth = 1.2; g.lineJoin = 'round';
    for (const shape of window.RVFX_WORLD ?? []) {
      let prev = shape[0][0], shift = 0;
      const points = shape.map(([lon, lat]) => { if (lon - prev > 180) shift -= 360; if (prev - lon > 180) shift += 360; prev = lon; return [((lon + shift + 180) / 360) * TW, ((90 - lat) / 180) * TH]; });
      for (const off of [-TW, 0, TW]) { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x + off, y) : g.moveTo(x + off, y))); g.closePath(); g.fill(); g.stroke(); }
    }
    const data = g.getImageData(0, 0, TW, TH).data;
    if (window.RVFX_WORLD) world = data;
    return data;
  }
  function paintBall(lon0, lat0) {
    if (!ball) { ball = mk(G, G); ballImage = ball.getContext('2d').createImageData(G, G); }
    const view = `${lon0.toFixed(2)} ${lat0.toFixed(2)} ${!!world}`;
    if (view === painted) return;
    const map = worldMap(), d = ballImage.data, cl = Math.cos(lat0 * rad), sl = Math.sin(lat0 * rad), cn = Math.cos(lon0 * rad), sn = Math.sin(lon0 * rad), half = G / 2;
    for (let py = 0; py < G; py++) for (let px = 0; px < G; px++) {
      const x = (px + 0.5 - half) / half, y = (half - py - 0.5) / half, r2 = x * x + y * y, i = (py * G + px) * 4;
      if (r2 > 1) { d[i + 3] = 0; continue; }
      const z = Math.sqrt(1 - r2), y1 = y * cl + z * sl, z1 = -y * sl + z * cl, x2 = x * cn + z1 * sn, z2 = -x * sn + z1 * cn;
      const u = ((Math.atan2(x2, z2) / (2 * Math.PI) + 0.5) * TW) | 0, v = Math.min(TH - 1, ((0.5 - Math.asin(clamp(y1, -1, 1)) / Math.PI) * TH) | 0), k = (v * TW + (u % TW)) * 4;
      const light = 0.35 + 0.75 * Math.max(0, -0.45 * x + 0.5 * y + 0.74 * z), rim = (1 - z) ** 2.6 * 190;
      d[i] = map[k] * light + rim * 0.35; d[i + 1] = map[k + 1] * light + rim * 0.65; d[i + 2] = map[k + 2] * light + rim;
      d[i + 3] = Math.min(255, (1 - r2) * half * 220);
    }
    ball.getContext('2d').putImageData(ballImage, 0, 0);
    painted = view;
  }
  const vec = ({ lat, lon }) => [Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad), Math.cos(lat * rad) * Math.cos(lon * rad)];
  const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((x) => x / n); };
  const arc = (a, b) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
  function slerp(a, b, u) { const d = arc(a, b); if (d < 1e-4) return a; const p = Math.sin((1 - u) * d) / Math.sin(d), q = Math.sin(u * d) / Math.sin(d); return [0, 1, 2].map((i) => a[i] * p + b[i] * q); }
  const PLANE = [[26, 0], [6, -6], [-4, -24], [-11, -24], [-7, -6], [-18, -4], [-24, -11], [-28, -11], [-24, 0], [-28, 11], [-24, 11], [-18, 4], [-7, 6], [-11, 24], [-4, 24], [6, 6]];

  // ---- Liquid glass: a lens that bends the picture at its rim, splits colour a little, and parts like a drop ----
  let lens;
  const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  const FRAG = `precision highp float;
uniform sampler2D tex; uniform vec4 pill; uniform vec3 drop; uniform vec2 size;
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float shape(vec2 p){ return smin(box(p - pill.xy, pill.zw, pill.w), length(p - drop.xy) - drop.z, 46.0); }
vec3 see(vec2 p){ return texture2D(tex, clamp(p / size, 0.001, 0.999)).rgb; }
vec3 soft(vec2 p, float r){ vec3 c = see(p) * 2.0; for (int i = 0; i < 12; i++){ float a = float(i) * 2.39996; float d = sqrt((float(i) + 0.5) / 12.0) * r; c += see(p + vec2(cos(a), sin(a)) * d); } return c / 14.0; }
void main(){
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  float d = shape(p);
  vec2 n = normalize(vec2(shape(p + vec2(1.5, 0.0)) - shape(p - vec2(1.5, 0.0)), shape(p + vec2(0.0, 1.5)) - shape(p - vec2(0.0, 1.5))) + 1e-6);
  float edge = 1.0 - clamp(-d / 58.0, 0.0, 1.0);
  float bend = pow(edge, 2.4) * 92.0;
  vec2 q = p - n * bend;
  vec3 c = vec3(soft(q - n * bend * 0.07, 7.0).r, soft(q, 7.0).g, soft(q + n * bend * 0.07, 7.0).b);
  float grey = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(grey), c, 1.35) * 1.02 + 0.06;
  float facing = abs(dot(n, normalize(vec2(-0.55, -0.83))));
  c += smoothstep(-3.5, -0.5, d) * (0.15 + 0.85 * pow(facing, 3.0));
  c += pow(edge, 6.0) * 0.18 * facing;
  float inside = 1.0 - smoothstep(-1.0, 1.0, d);
  float shade = 0.3 * exp(-max(shape(p - vec2(0.0, 16.0)), 0.0) / 26.0) * (1.0 - inside);
  // Outside the glass only its shadow is painted, so the video underneath stays as it is.
  gl_FragColor = vec4(c * inside, inside + shade);
}`;
  function glassLens(picture, pill, drop) {
    if (!lens) {
      const canvas = mk(1, 1), gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: true });
      if (!gl) return null;
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error('liquid glass shader', gl.getProgramInfoLog(program)); return null; }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const at = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      lens = { canvas, gl, pill: gl.getUniformLocation(program, 'pill'), drop: gl.getUniformLocation(program, 'drop'), size: gl.getUniformLocation(program, 'size') };
    }
    const { canvas, gl } = lens;
    if (canvas.width !== Math.round(W) || canvas.height !== H) { canvas.width = Math.round(W); canvas.height = H; gl.viewport(0, 0, canvas.width, H); }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.uniform2f(lens.size, canvas.width, H); gl.uniform4f(lens.pill, ...pill); gl.uniform3f(lens.drop, ...drop); gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas;
  }

  const list = (v, fallback) => (Array.isArray(v) && v.some((x) => String(x).trim()) ? v.map(String).filter((x) => x.trim()) : fallback);

  // Each effect: draw(g, e). e = { t, d, k (strength 0..1), c (content), base, person, plate, photo, items, head, at, ox }
  const DRAW = {
    checklist(g, e) {
      const items = list(e.c.items, ['First point', 'Second point', 'Third point']).slice(0, 5), tall = 150 + items.length * 78;
      const gap = Math.max(0.5, (e.d - 1.8) / items.length);
      pop(g, W / 2, (e.at ? e.at.y : H - 90 - tall / 2), ramp(e.t, 0.2, 0.8), () => {
        const top = -tall / 2;
        shadow(g, 50, 0.35); rr(g, -300, top, 600, tall, 40); g.fillStyle = '#fff'; g.fill(); noShadow(g);
        const title = e.c.title || 'Checklist';
        text(g, title, -254, top + 62, fit(g, title, 40, 510, 700), { color: '#111', weight: 700 });
        items.forEach((s, i) => {
          const y = top + 140 + i * 78, at = Number(e.c.at?.[i] ?? 1.1 + i * gap), p = ramp(e.t, at, at + 0.35);
          rr(g, -255, y - 25, 50, 50, 16); g.fillStyle = p > 0 ? '#111' : '#e8e8ea'; g.fill();
          if (p > 0) { g.save(); g.translate(-230, y); g.scale(back(p), back(p)); mark(g, 'check', 22, LIME); g.restore(); }
          text(g, s, -180, y, fit(g, s, 36, 440, 500), { color: p > 0.5 ? '#111' : '#8a8d93', weight: 500 });
        });
      });
    },
    notes(g, e) {
      const lines = list(e.c.lines, ['Your first line', 'Your second line']).slice(0, 6);
      const top = H - (260 + lines.length * 72) * out(ramp(e.t, 0.2, 0.9)), x = W / 2 - 320;
      shadow(g, 60, 0.4, -10); rr(g, x, top, 640, 800, 44); g.fillStyle = '#fbf7ea'; g.fill(); noShadow(g);
      text(g, '‹ Notes', x + 44, top + 56, 32, { color: '#c9900a' }); text(g, 'Done', x + 596, top + 56, 32, { color: '#c9900a', align: 'right' });
      const title = e.c.title || 'Notes';
      text(g, title, x + 44, top + 132, fit(g, title, 50, 550, 800), { color: '#1b1a17', weight: 800 });
      const typing = lines.join('').length / Math.max(1, e.d - 2);
      let left = Math.floor((e.t - 0.9) * Math.max(18, typing));
      lines.forEach((s, i) => {
        if (left <= 0) return;
        const part = s.slice(0, left), size = fit(g, s, 38, 550, 500);
        text(g, part, x + 44, top + 215 + i * 68, size, { color: '#2c2a25', weight: 500 });
        if (left < s.length) { g.fillStyle = '#e0a800'; g.fillRect(x + 48 + wide(g, part, size, 500), top + 195 + i * 68, 4, 42); }
        left -= s.length;
      });
    },
    comment(g, e) {
      const c = e.c, viewer = c.viewer || 'viewer', words = c.comment || 'Paste their comment', reply = c.reply || '';
      const leave = ramp(e.t, e.d - 0.35, e.d), up = out(ramp(e.t, 0.15, 0.75)) * (1 - leave), liked = e.t > 2.2;
      // The video slides up as the sheet opens, so the face stays in view.
      if (e.base) { g.drawImage(e.base, 0, -clamp(e.head.y - 130, 0, 420) * up, W, H); g.fillStyle = `rgba(0,0,0,${0.12 * up})`; g.fillRect(0, 0, W, H); }
      const y = H - 650 * up, left = W / 2 - 360;
      g.save(); g.translate(left, 0);
      shadow(g, 50, 0.35, -8); g.beginPath(); g.roundRect(0, y, 720, 700, [36, 36, 0, 0]); g.fillStyle = '#fff'; g.fill(); noShadow(g);
      rr(g, 324, y + 16, 72, 8, 4); g.fillStyle = '#d9d9d9'; g.fill();
      text(g, 'Comments', 360, y + 60, 30, { color: '#000', weight: 700, align: 'center' });
      g.fillStyle = '#efefef'; g.fillRect(0, y + 96, 720, 2);
      const row = (top, x, r, photo, user, body, when, red, author) => {
        avatar(g, x + r, top + r + 2, r, photo, user, author ? '#e8734a' : '#7b6cf6');
        const tx = x + r * 2 + 20;
        text(g, user, tx, top + 14, 25, { color: '#000', weight: 600 });
        let after = tx + wide(g, user, 25) + 10;
        if (author) { text(g, '· Author', after, top + 14, 23, { color: '#737373', weight: 400 }); after += wide(g, '· Author', 23, 400) + 10; }
        text(g, when, after, top + 14, 23, { color: '#737373', weight: 400 });
        const lines = wrap(g, body, 720 - tx - 96, 29);
        lines.forEach((l, i) => text(g, l, tx, top + 52 + i * 36, 29, { color: '#000', weight: 400 }));
        const foot = top + 52 + lines.length * 36 + 6;
        text(g, 'Reply', tx, foot, 22, { color: '#737373', weight: 600 });
        heart(g, 668, top + 30, 15, red);
        if (c.likes && !author) text(g, c.likes, 668, top + 66, 20, { color: '#737373', align: 'center', weight: 400 });
        return foot + 34;
      };
      let next = y + 126;
      g.fillStyle = `rgba(0,149,246,${0.09 * ramp(e.t, 0.8, 1.1) * (1 - ramp(e.t, 2.8, 3.4))})`; g.fillRect(0, next - 18, 720, 150);
      next = row(next, 32, 34, null, viewer, words, c.when || '2h', liked, false);
      if (liked && e.t < 3) pop(g, 668, y + 156, ramp(e.t, 2.2, 2.45), () => { g.globalAlpha = 1 - ramp(e.t, 2.5, 3); heart(g, 0, -ramp(e.t, 2.3, 3) * 60, 28, true); });
      const p = ramp(e.t, 3.1, 3.55);
      if (p > 0 && reply) { g.save(); g.globalAlpha = p; row(next + (1 - out(p)) * 24, 112, 26, e.photo, c.username || 'you', reply, 'now', false, true); g.restore(); }
      const bar = H - 190 * up;
      g.fillStyle = '#efefef'; g.fillRect(0, bar - 8, 720, 2);
      ['❤️', '🙌', '🔥', '👏', '😢', '😍', '😮', '😂'].forEach((s, i) => text(g, s, 52 + i * 88, bar + 36, 38, { align: 'center' }));
      avatar(g, 64, bar + 118, 36, e.photo, c.username || 'you');
      rr(g, 118, bar + 80, 570, 76, 38); g.strokeStyle = '#dbdbdb'; g.lineWidth = 2; g.stroke();
      const hint = `Add a comment for ${viewer}…`;
      text(g, hint, 148, bar + 119, fit(g, hint, 27, 520, 400), { color: '#8e8e8e', weight: 400 });
      tap(g, 668, y + 156, e.t, 2.2);
      g.restore();
    },
    follow(g, e) {
      const c = e.c, user = c.username || 'yourname', name = c.name || '', done = e.t > 2.5, extra = c.followers ? 30 : 0;
      const p = back(ramp(e.t, 0.25, 0.9)) * (1 - ramp(e.t, e.d - 0.35, e.d)), x = W / 2 - 320, h = 300 + extra;
      const y = e.at ? clamp(e.at.y - h / 2, 40, H - h - 40) + (1 - p) * 200 : H - (h + 90) * p;
      g.save(); g.globalAlpha = clamp(p * 2);
      shadow(g, 60, 0.35, 18); rr(g, x, y, 640, h, 40); g.fillStyle = '#fff'; g.fill(); noShadow(g);
      const turn = done ? ramp(e.t, 2.5, 3.5) * Math.PI * 2 : -1.2, ring = g.createConicGradient(turn, x + 100, y + 100);
      ['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5', '#d62976', '#feda75'].forEach((v, i) => ring.addColorStop(i / 6, v));
      g.beginPath(); g.arc(x + 100, y + 100, 68, 0, 7); g.strokeStyle = ring; g.lineWidth = 7; g.stroke();
      avatar(g, x + 100, y + 100, 59, e.photo, name || user);
      text(g, user, x + 196, y + 66, fit(g, user, 36, 420, 700), { color: '#000', weight: 700 });
      if (name) text(g, name, x + 196, y + 108, fit(g, name, 28, 420, 400), { color: '#000', weight: 400 });
      if (c.bio) wrap(g, c.bio, 420, 26, 2).forEach((l, i) => text(g, l, x + 196, y + (name ? 145 : 110) + i * 32, 26, { color: '#737373', weight: 400 }));
      if (c.followers) { text(g, c.followers, x + 40, y + 208, 30, { color: '#000', weight: 700 }); text(g, 'followers', x + 48 + wide(g, c.followers, 30, 700), y + 208, 28, { color: '#737373', weight: 400 }); }
      const by = y + h - 98, press = 1 - 0.05 * Math.sin(Math.PI * ramp(e.t, 2.42, 2.7));
      g.save(); g.translate(x + 174, by + 36); g.scale(press, press);
      rr(g, -142, -36, 284, 72, 18); g.fillStyle = done ? '#efefef' : IG_BLUE; g.fill();
      text(g, done ? 'Following ⌄' : 'Follow', 0, 2, 29, { color: done ? '#000' : '#fff', align: 'center' }); g.restore();
      rr(g, x + 324, by, 284, 72, 18); g.fillStyle = '#efefef'; g.fill(); text(g, 'Message', x + 466, by + 38, 29, { color: '#000', align: 'center' });
      g.restore();
      for (let i = 0; i < 7; i++) { const life = ramp(e.t, 2.55 + i * 0.07, 3.6 + i * 0.07); if (life > 0 && life < 1) { g.save(); g.globalAlpha = 1 - life; heart(g, x + 174 + Math.sin(i * 2.4) * 140 * life, y - 20 - life * (130 + (i % 3) * 60), 14 + (i % 3) * 5, true); g.restore(); } }
      tap(g, x + 215, by + 42, e.t, 2.5);
    },
    'flight-map'(g, e) {
      const from = e.c.from ?? { name: 'London', lat: 51.51, lon: -0.13 }, to = e.c.to ?? { name: 'New York', lat: 40.71, lon: -74 };
      const A = vec(from), B = vec(to), cx = W / 2, cy = 560;
      const seen_ = ramp(e.t, 0, 0.45) * (1 - ramp(e.t, e.d - 0.45, e.d)), f = smooth(ramp(e.t, 0.6, Math.max(2.4, e.d - 0.9)));
      g.save(); g.globalAlpha = seen_;
      const space = g.createRadialGradient(cx, cy, 100, cx, cy, 900); space.addColorStop(0, '#0d1a30'); space.addColorStop(1, '#03060d'); g.fillStyle = space; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + random(i, 7.7) * 0.5})`; g.fillRect(random(i, 12.9) * W, random(i, 78.2) * H, 2.4, 2.4); }
      // The camera rides a little behind the plane and pulls back at mid-flight.
      const look = unit(slerp(A, B, 0.12 + 0.76 * f)), lon0 = Math.atan2(look[0], look[2]) / rad, lat0 = (Math.asin(clamp(look[1], -1, 1)) / rad) * 0.8;
      const R = (330 - 40 * Math.sin(Math.PI * f)) * (0.82 + 0.18 * out(ramp(e.t, 0, 1.2)));
      const glow = g.createRadialGradient(cx, cy, R * 0.96, cx, cy, R * 1.22); glow.addColorStop(0, 'rgba(90,170,255,.55)'); glow.addColorStop(1, 'rgba(90,170,255,0)'); g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, R * 1.22, 0, 7); g.fill();
      paintBall(lon0, lat0); g.drawImage(ball, cx - R, cy - R, R * 2, R * 2);
      const cl = Math.cos(lat0 * rad), sl = Math.sin(lat0 * rad), cn = Math.cos(lon0 * rad), sn = Math.sin(lon0 * rad);
      const project = ([x, y, z], alt = 0) => { const x1 = x * cn - z * sn, z1 = x * sn + z * cn, y2 = y * cl - z1 * sl, z2 = y * sl + z1 * cl, s = R * (1 + alt); return { x: cx + x1 * s, y: cy - y2 * s, seen: z2 > 0 || Math.hypot(x1, y2) * (1 + alt) > 1 }; };
      const dist = arc(A, B), lift = 0.08 + dist * 0.09, at = (u) => project(slerp(A, B, u), Math.sin(Math.PI * u) * lift);
      const path = (end, style, width, dash = []) => { g.strokeStyle = style; g.lineWidth = width; g.lineCap = 'round'; g.setLineDash(dash); g.beginPath(); let on = false; for (let i = 0; i <= 100; i++) { const u = Math.min(i / 100, end), q = at(u); if (!q.seen) { on = false; continue; } if (on) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); on = true; if (u === end) break; } g.stroke(); g.setLineDash([]); };
      path(1, 'rgba(255,255,255,.3)', 3, [4, 12]);
      if (f > 0) { g.save(); g.shadowColor = LIME; g.shadowBlur = 18; path(f, LIME, 7); g.restore(); }
      const pin = (name, point, on) => {
        const q = project(point); if (!q.seen) return; const pulse = (e.t * 1.2) % 1;
        if (on) { g.beginPath(); g.arc(q.x, q.y, 10 + pulse * 26, 0, 7); g.strokeStyle = `rgba(198,242,78,${1 - pulse})`; g.lineWidth = 3; g.stroke(); }
        g.beginPath(); g.arc(q.x, q.y, 10, 0, 7); g.fillStyle = on ? LIME : '#fff'; g.fill(); g.strokeStyle = '#04101f'; g.lineWidth = 3; g.stroke();
        const w = wide(g, name, 30, 700) + 36, x = clamp(q.x - w / 2, 14, W - w - 14); shadow(g, 14, 0.4); rr(g, x, q.y + 22, w, 54, 27); g.fillStyle = '#fff'; g.fill(); noShadow(g); text(g, name, x + w / 2, q.y + 50, 30, { color: '#04101f', weight: 700, align: 'center' });
      };
      pin(from.name, A, true); pin(to.name, B, f > 0.98);
      if (f > 0.005 && f < 0.995) {
        const q = at(f), a = at(f - 0.012), b = at(f + 0.012);
        g.save(); g.translate(q.x, q.y); g.rotate(Math.atan2(b.y - a.y, b.x - a.x)); g.scale(1.5, 1.5); shadow(g, 12, 0.5, 8); g.fillStyle = '#fff'; g.beginPath(); PLANE.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); g.restore();
      }
      text(g, `${(Math.round((dist * 6371 * f) / 10) * 10).toLocaleString('en-US')} km`, cx, 1050, 64, { align: 'center', weight: 800, spacing: -1 });
      // The speaker stays in the corner so the video never loses its face.
      if (e.base) { const bx = W - 126, by = 1160; g.save(); g.beginPath(); g.arc(bx, by, 88, 0, 7); g.clip(); g.drawImage(e.base, (e.head.x - 160) * (e.base.width / W), (e.head.y - 20) * (e.base.height / H), 320 * (e.base.width / W), 320 * (e.base.height / H), bx - 88, by - 88, 176, 176); g.restore(); g.beginPath(); g.arc(bx, by, 88, 0, 7); g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke(); }
      g.restore();
    },
    'liquid-glass'(g, e) {
      const rise = back(ramp(e.t, 0.2, 0.9)) * (1 - ramp(e.t, e.d - 0.35, e.d)), apart = smooth(ramp(e.t, 1.5, 2.5)) * (1 - smooth(ramp(e.t, e.d - 1, e.d - 0.4)));
      const rest = e.at ? e.at.y : H - 240, y = rest + (1 - rise) * 380 + Math.sin(e.t * 1.7) * 6, cx = W / 2;
      const halfW = 270 - 58 * apart, px = cx - 66 * apart, dx = cx + 90 + 148 * apart;
      const painted_ = glassLens(e.base, [px, y, halfW, 74], [dx, y, 40 + 34 * apart]);
      if (painted_) g.drawImage(painted_, 0, 0, W, H);
      g.save(); g.globalAlpha = clamp(rise); shadow(g, 12, 0.45, 2);
      avatar(g, px - halfW + 74, y, 46, e.photo, e.c.username || 'you');
      const user = e.c.username || 'yourname', line = e.c.line || 'Follow for part 2';
      text(g, user, px - halfW + 140, y - 17, fit(g, user, 36, halfW * 2 - 170, 700), { weight: 700 }); text(g, line, px - halfW + 140, y + 24, fit(g, line, 27, halfW * 2 - 170, 500), { weight: 500 });
      if (apart > 0.4) { g.globalAlpha *= ramp(apart, 0.4, 1); const s = 1 + 0.35 * Math.sin(Math.PI * ramp(e.t, 3.2, 3.6)); heart(g, dx, y, 30 * s, e.t > 3.2, '#fff'); }
      g.restore();
      tap(g, dx, y, e.t, 3.2);
    },

    spotlight(g, e) {
      const p = out(ramp(e.t, 0.1, 0.8)) * (1 - ramp(e.t, e.d - 0.5, e.d));
      g.drawImage(e.base, 0, 0, W, H);
      g.fillStyle = `rgba(4,5,8,${(0.55 + 0.4 * e.k) * p})`; g.fillRect(0, 0, W, H);
      const cone = g.createRadialGradient(e.head.x, e.head.y + 200, 40, e.head.x, e.head.y + 200, 620); cone.addColorStop(0, `rgba(255,236,200,${0.22 * p})`); cone.addColorStop(1, 'rgba(255,236,200,0)'); g.fillStyle = cone; g.fillRect(0, 0, W, H);
      g.save(); g.shadowColor = `rgba(255,225,170,${0.7 * p})`; g.shadowBlur = 36; g.drawImage(e.person, 0, 0, W, H); g.restore();
    },
    // The speaker stood in a soft, out-of-focus room: their own picture of one, or their wall thrown far back.
    'depth-room'(g, e) {
      // It arrives and leaves on a cut: fading would show two of them.
      const picture = e.items.find(ready), empty = ready(e.plate) ? e.plate : null, room = picture ?? empty ?? e.base, grow = 1.1 + 0.05 * (e.t / e.d);
      // With neither a picture nor an empty-room plate, their own frame is blurred until no second person can be read in it.
      const soft = picture || empty ? 4 + 10 * e.k : 38;
      g.save();
      g.filter = `blur(${soft * e.px}px) brightness(.72) contrast(1.1)`;
      cover(g, room, (W * (1 - grow)) / 2, (H * (1 - grow)) / 2, W * grow, H * grow);
      g.filter = 'none';
      const glow = (x, y, r, from, to) => { const v = g.createRadialGradient(x, y, 0, x, y, r); v.addColorStop(0, from); v.addColorStop(1, to); g.fillStyle = v; g.fillRect(0, 0, W, H); };
      glow(W * 0.85, H * 0.28, H * 0.45, 'rgba(255,196,128,.24)', 'rgba(255,196,128,0)');
      glow(W / 2, H / 2, H * 0.7, 'rgba(8,5,3,0)', 'rgba(8,5,3,.55)');
      // Words behind the head: a quiet line over a heavy one, set close.
      const word = String(e.c.word || ''), line = String(e.c.line || ''), rise = out(ramp(e.t, 0.1, 0.7));
      // With a title, the speaker is set low enough that the words stay readable above their head.
      const drop = word || line ? Math.max(0, 440 - e.head.y) : 0;
      if (word || line) {
        const size = word ? fit(g, word, 150, W - 56, 800) : 0, y = e.head.y + drop - 45 + (1 - rise) * 60;
        g.globalAlpha = clamp(rise * 2); shadow(g, 30, 0.35, 8);
        if (line) text(g, line, W / 2, y - size * 0.5 - 46, fit(g, line, 66, W - 80, 500), { align: 'center', weight: 500, spacing: -2.8, color: 'rgba(247,242,233,.8)' });
        if (word) text(g, word, W / 2, y, size, { align: 'center', weight: 800, spacing: -0.065 * size, color: '#F7F2E9' });
        noShadow(g); g.globalAlpha = 1;
      }
      g.filter = `brightness(0) opacity(.36) blur(${34 * e.px}px)`;
      g.drawImage(e.person, 18, drop + 10, W, H);
      g.filter = 'saturate(.88) contrast(1.07) brightness(.98)';
      g.drawImage(e.person, 0, drop, W, H);
      g.restore();
    },
    'behind-text'(g, e) {
      const word = (e.c.word || 'GROW').toUpperCase(), p = out(ramp(e.t, 0.2, 1)) * (1 - ramp(e.t, e.d - 0.4, e.d));
      g.drawImage(e.base, 0, 0, W, H);
      g.save(); g.globalAlpha = p; g.translate(W / 2, clamp(e.head.y + 40, 160, 900) + (1 - p) * 260); shadow(g, 30, 0.3);
      text(g, word, 0, 0, fit(g, word, 200 + 120 * e.k, W - 24, 900), { align: 'center', weight: 900, spacing: -6 }); g.restore();
      g.drawImage(e.person, 0, 0, W, H);
    },
    'glass-widgets'(g, e) {
      const items = list(e.c.items, ['Number | what it is', 'Number | what it is']).slice(0, 3);
      g.drawImage(e.base, 0, 0, W, H);
      const top = clamp(e.head.y - 150, 60, 700), spots = [[e.ox + 40, top, 270, 200], [e.ox + 420, top + 110, 262, 200], [e.ox + 24, top + 340, 232, 170]];
      items.forEach((item, i) => {
        const [value, label = ''] = item.split('|').map((s) => s.trim()), [x, y, w, h] = spots[i], at = Number(e.c.at?.[i] ?? 0.3 + i * 0.35);
        const p = ramp(e.t, at, at + 0.6) * (1 - ramp(e.t, e.d - 0.35, e.d));
        if (p <= 0) return;
        const bob = Math.sin(e.t * 1.8 + i * 2) * 12, s = 0.7 + 0.3 * back(p);
        g.save(); g.globalAlpha = clamp(p * 2); g.translate(x + w / 2, y + h / 2 + bob); g.scale(s, s); g.translate(-(x + w / 2), -(y + h / 2 + bob));
        glass(g, e.base, x, y + bob, w, h);
        g.save(); g.translate(x + 48, y + bob + 44); mark(g, ['play', 'star', 'heart'][i], 26, LIME); g.restore();
        text(g, value, x + 28, y + bob + h / 2 + 12, fit(g, value, 62, w - 50, 800), { weight: 800 });
        if (label) text(g, label, x + 28, y + bob + h - 32, fit(g, label, 27, w - 50, 500), { color: 'rgba(255,255,255,.8)', weight: 500 });
        g.restore();
      });
      g.drawImage(e.person, 0, 0, W, H);
    },
    orbit(g, e) {
      g.drawImage(e.base, 0, 0, W, H);
      const grow = out(ramp(e.t, 0.2, 1.3)) * (1 - ramp(e.t, e.d - 0.45, e.d)), pictures = e.items.filter(ready), n = Math.max(6, pictures.length);
      const items = [...Array(n).keys()].map((i) => { const a = e.t * 1.15 + (i * Math.PI * 2) / n; return { i, x: W / 2 + Math.cos(a) * (230 + 100 * e.k) * grow, y: clamp(e.head.y + 340, 380, 1080) + Math.sin(a) * 120 - Math.cos(a) * 70, z: Math.sin(a) }; }).sort((a, b) => a.z - b.z);
      const draw = (it) => {
        const s = (1 + it.z * 0.3) * grow, size = 132; if (s <= 0) return;
        g.save(); g.translate(it.x, it.y); g.scale(s, s); shadow(g, 30, 0.35);
        rr(g, -size / 2, -size / 2, size, size, 32); g.fillStyle = ['#ff5a5f', '#fff', '#7b6cf6', '#111', '#ffb020', '#2ec4b6'][it.i % 6]; g.fill(); noShadow(g);
        if (pictures.length) { g.clip(); cover(g, pictures[it.i % pictures.length], -size / 2, -size / 2, size, size); }
        else mark(g, ['heart', 'play', 'chat', 'star'][it.i % 4], 54, it.i % 6 === 1 ? '#111' : '#fff');
        g.restore();
      };
      items.filter((i) => i.z < 0).forEach(draw); g.drawImage(e.person, 0, 0, W, H); items.filter((i) => i.z >= 0).forEach(draw);
    },
    'silk-ribbon'(g, e) {
      g.drawImage(e.base, 0, 0, W, H);
      const hue = Number.isFinite(Number(e.c.hue)) && e.c.hue !== '' ? Number(e.c.hue) : 342;
      const head = ramp(e.t, 0.2, 2.8) * 1.45, tail = Math.max(0, head - 1.05 + ramp(e.t, e.d - 1.3, e.d) * 1.05), top = clamp(e.head.y + 760, 700, 1220);
      const at = (u) => { const a = u * Math.PI * 4.6 + 2.6 + e.t * 0.5, r = 250 + 40 * Math.sin(u * 9); return { x: W / 2 + Math.cos(a) * r, y: top - u * 720 + Math.sin(a) * 80, z: Math.sin(a), w: (12 + 22 * e.k) + 34 * Math.abs(Math.sin(a * 0.9 + u * 5)) }; };
      const part = (front) => {
        for (let u = tail; u < Math.min(head, 1); u += 0.005) {
          const a = at(u), b = at(u + 0.0065); if ((a.z >= 0) !== front) continue;
          g.fillStyle = g.strokeStyle = `hsl(${hue} 78% ${52 + 15 * Math.sin(u * 40 - e.t * 3) + a.z * 14}%)`;
          g.beginPath(); g.moveTo(a.x, a.y - a.w); g.lineTo(b.x, b.y - b.w); g.lineTo(b.x, b.y + b.w); g.lineTo(a.x, a.y + a.w); g.closePath(); g.fill(); g.lineWidth = 1; g.stroke();
        }
      };
      part(false); g.drawImage(e.person, 0, 0, W, H); part(true);
    },
    'colour-pop'(g, e) {
      const p = out(ramp(e.t, 0.2, 1)) * (1 - ramp(e.t, e.d - 0.4, e.d));
      g.drawImage(e.base, 0, 0, W, H);
      g.save(); g.globalAlpha = p; g.filter = `grayscale(1) brightness(${0.95 - 0.35 * e.k}) contrast(1.1)`; g.drawImage(e.base, 0, 0, W, H); g.restore();
      g.drawImage(e.person, 0, 0, W, H);
    },
    sticker(g, e) {
      const p = back(ramp(e.t, 0.2, 0.75)) * (1 - ramp(e.t, e.d - 0.3, e.d));
      g.drawImage(e.base, 0, 0, W, H);
      g.fillStyle = `rgba(0,0,0,${0.35 * clamp(p)})`; g.fillRect(0, 0, W, H);
      if (p > 0) outline(g, e, (7 + 12 * e.k) * p);
      g.drawImage(e.person, 0, 0, W, H);
    },
    'paper-world'(g, e) {
      const j = (n) => Math.sin(Math.floor(e.t * 6) * 12.9 + n * 78.2) * 3;
      g.fillStyle = '#e9dfc8'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(80,100,140,.22)'; g.lineWidth = 2; for (let y = 40; y < H; y += 46) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      const torn = (y, color, seed) => { shadow(g, 18, 0.25, -4); g.beginPath(); g.moveTo(-20, H); for (let x = -20; x <= W + 20; x += 18) g.lineTo(x, y + Math.sin(x / 130 + seed) * 70 + Math.sin(x * 7.3 + seed) * 7 + j(seed)); g.lineTo(W + 20, H); g.fillStyle = color; g.fill(); noShadow(g); };
      shadow(g, 18, 0.2); g.beginPath(); g.arc(W - 160 + j(1), 270 + j(2), 120, 0, 7); g.fillStyle = '#ef8354'; g.fill(); noShadow(g);
      torn(640, '#8fb996', 1); torn(830, '#4f772d', 4); torn(1060, '#31572c', 9);
      g.save(); g.translate(j(3), j(4)); shadow(g, 24, 0.35, 12); g.drawImage(tinted(e.person, '#fff'), 0, 0, W, H); noShadow(g); outline(g, e, 8 + 10 * e.k); g.drawImage(e.person, 0, 0, W, H); g.restore();
      for (const [x, y, a] of [[90, 120, -0.5], [W - 80, 880, 0.6]]) { g.save(); g.translate(x + j(x), y); g.rotate(a); g.fillStyle = 'rgba(255,245,190,.85)'; g.fillRect(-80, -24, 160, 48); g.restore(); }
    },
    'select-box'(g, e) {
      // Around what was pointed at; otherwise around the head.
      const w = e.at ? 300 : clamp(e.head.w * 1.35, 180, 460), h = e.at ? 300 : w * 1.28, x0 = (e.at ? e.at.x : e.head.x) - w / 2, y0 = e.at ? e.at.y - h / 2 : e.head.y - 26;
      const p = out(ramp(e.t, 0.9, 1.9)), x1 = x0 + w * p, y1 = y0 + h * p, m = out(ramp(e.t, 0.2, 0.9));
      const cx = p > 0 ? x1 : W - 80 + (x0 - W + 80) * m, cy = p > 0 ? y1 : 900 + (y0 - 900) * m;
      g.save(); g.globalAlpha = 1 - ramp(e.t, e.d - 0.3, e.d);
      if (p > 0) {
        g.fillStyle = 'rgba(64,140,255,.14)'; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.strokeStyle = '#408cff'; g.lineWidth = 4; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
        for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { g.fillStyle = '#fff'; g.fillRect(x - 10, y - 10, 20, 20); g.strokeRect(x - 10, y - 10, 20, 20); }
      }
      if (e.c.label && e.t > 2) { const size = wide(g, e.c.label, 28) + 40; pop(g, x0 + size / 2, y0 - 44, ramp(e.t, 2, 2.4), () => { rr(g, -size / 2, -26, size, 52, 10); g.fillStyle = '#408cff'; g.fill(); text(g, e.c.label, 0, 1, 28, { align: 'center' }); }); }
      shadow(g, 10, 0.4); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, cy + 56); g.lineTo(cx + 15, cy + 42); g.lineTo(cx + 40, cy + 40); g.closePath(); g.fillStyle = '#111'; g.fill(); noShadow(g); g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke();
      g.restore();
    },
    'wall-captions'(g, e) {
      const lines = list(e.c.lines, ['Your words', 'on the wall']).slice(0, 4), y = e.at ? e.at.y - (lines.length * 118) / 2 : 150;
      g.drawImage(e.base, 0, 0, W, H);
      lines.forEach((line, i) => {
        const s = line.toUpperCase(), at = Number(e.c.at?.[i] ?? 0.3 + i * 0.8), p = out(ramp(e.t, at, at + 0.35)) * (1 - ramp(e.t, e.d - 0.35, e.d));
        const size = fit(g, s, 118, W - 80, 900);
        g.save(); g.setTransform(g.getTransform().translate(e.ox * 0 + 40, y + i * 118).multiply(new DOMMatrix([1, 0.06, 0, 1, 0, 0])));
        g.globalAlpha = 0.9 * p; g.globalCompositeOperation = 'overlay'; for (let k = 0; k < 2; k++) text(g, s, (1 - p) * -40, 0, size, { weight: 900, spacing: -2 });
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.5 * p; text(g, s, (1 - p) * -40, 0, size, { weight: 900, spacing: -2 }); g.restore();
      });
      g.drawImage(e.person, 0, 0, W, H);
    },
    disappear(g, e) {
      g.drawImage(e.base, 0, 0, W, H);
      const p = ramp(e.t, 0.5, Math.max(1.5, e.d - 1.2));
      if (p <= 0 || !ready(e.plate)) return;
      cover(g, e.plate, 0, 0, W, H);
      const top = clamp(e.head.y - 20, 0, H), edge = top + p * (H - top);
      g.save(); g.beginPath(); g.rect(0, edge, W, H); g.clip(); g.drawImage(e.person, 0, 0, W, H); g.restore();
      for (let i = 0; i < 260; i++) {
        const born = random(i, 12.9), life = (p - born) * 3; if (life < 0 || life > 1) continue;
        g.fillStyle = `rgba(255,240,220,${1 - life})`; const s = 3 + random(i, 3.1) * 7; g.fillRect(e.head.x - 230 + random(i, 78.2) * 460 + life * 90, top + born * (H - top) - life * 160, s, s);
      }
    },
    'dolly-zoom'(g, e) {
      const s = 1 + (0.15 + 0.4 * e.k) * ramp(e.t, 0.2, e.d - 0.5) ** 2 * (1 - ramp(e.t, e.d - 0.35, e.d));
      g.save(); g.translate(W / 2, H / 2); g.scale(s, s); g.translate(-W / 2, -H / 2);
      if (ready(e.plate)) cover(g, e.plate, 0, 0, W, H); else g.drawImage(e.base, 0, 0, W, H);
      g.restore(); g.drawImage(e.person, 0, 0, W, H);
    },
  };
  const more = window.RVFX_MORE({ FONT, text, wide, fit, wrap, shadow, noShadow, avatar, cover, tinted, ramp, out, back, clamp, random, mk });
  Object.assign(DRAW, more.draw);
  const around = window.RVFX_AROUND({ FONT, wrap, ramp, out, clamp, mk });
  Object.assign(DRAW, around.draw);
  const pack = window.RVFX_PACK({ FONT, ramp, out, clamp, mk, random });
  Object.assign(DRAW, pack.draw);
  const paper = window.RVFX_PAPER({ ramp, out, clamp, mk });
  Object.assign(DRAW, paper.draw);
  // Which effects paint the footage itself (and so move with the camera), and which only sit on top.
  const PICTURE = new Set(['depth-room', 'comment', 'spotlight', 'behind-text', 'glass-widgets', 'orbit', 'silk-ribbon', 'colour-pop', 'sticker', 'select-box', 'wall-captions', 'disappear', 'dolly-zoom', ...more.picture, ...around.picture, ...pack.picture]);
  const CUTOUT = new Set(['depth-room', 'spotlight', 'behind-text', 'glass-widgets', 'orbit', 'silk-ribbon', 'colour-pop', 'sticker', 'paper-world', 'wall-captions', 'disappear', 'dolly-zoom', ...more.cutout, ...around.cutout, ...pack.cutout]);

  /**
   * The cut-out only keeps people. Where the person marked something to stay in front (a microphone, a product),
   * that part of the real frame is laid back over it, with soft edges.
   */
  function keeping(person, base, boxes) {
    const w = person.width, h = person.height, part = layer('keep', w, h), k = part.getContext('2d');
    k.filter = `blur(${w / 270}px)`; k.fillStyle = '#000'; k.beginPath();
    for (const [x, y, bw, bh] of boxes) k.roundRect(x * w, y * h, bw * w, bh * h, Math.min(bw * w, bh * h) * 0.35);
    k.fill(); k.filter = 'none'; k.globalCompositeOperation = 'source-in'; k.drawImage(base, 0, 0, w, h); k.globalCompositeOperation = 'source-over';
    const whole = layer('kept', w, h), g = whole.getContext('2d'); g.drawImage(person, 0, 0); g.drawImage(part, 0, 0);
    return whole;
  }

  /** Draws one frame. `scene` gives the footage and the cut-out as canvases the shape of the video. */
  function draw(canvas, id, scene) {
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
    const background = window.RVBG.has(id);
    if ((!DRAW[id] && !background) || (CUTOUT.has(id) && !scene.person)) return;
    W = (H * canvas.width) / canvas.height;
    spare ??= mk(72, 128);
    const scale = canvas.height / H, h = scene.head ?? [0.5, 0.25, 0.3];
    const person = scene.person && scene.base && scene.keep?.length ? keeping(scene.person, scene.base, scene.keep) : scene.person;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.save();
    // Speed: the middle of the slider's usual setting is the speed it was designed at.
    if (background) window.RVBG.draw(g, id, W, H, scene.t * (0.3 + (scene.strength ?? 0.7)), scene.content?.colour);
    else DRAW[id](g, { t: scene.t, d: id.startsWith('tr-') ? scene.d : Math.max(1, scene.d), k: scene.strength ?? 0.7, c: scene.content ?? {}, W, px: scale, headY: h[1] * H, reel: ready(scene.reel?.image) ? scene.reel : null, base: scene.base, person, plate: scene.plate, photo: scene.photo, items: scene.items ?? [], beats: scene.beats,
      head: { x: h[0] * W, y: h[1] * H, w: h[2] * W }, at: scene.at ? { x: scene.at[0] * W, y: scene.at[1] * H } : null, ox: (W - 720) / 2 });
    g.restore();
  }

  // ---- In a composition ----
  const layers = new Map();
  function layer(name, w, h) {
    let c = layers.get(name);
    if (!c) layers.set(name, (c = mk(w, h)));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    c.getContext('2d').clearRect(0, 0, w, h);
    return c;
  }
  const covers = (el, t) => t >= Number(el.dataset.start) - 1e-3 && t < Number(el.dataset.start) + Number(el.dataset.duration) - 1e-3;
  /** The footage on screen at this moment: the biggest take or photo of the cut. */
  function footage(t) {
    return [...document.querySelectorAll('#cut-q video.clip, #cut-q img.clip')].filter((el) => covers(el, t))
      .sort((a, b) => parseFloat(b.style.width || 0) * parseFloat(b.style.height || 0) - parseFloat(a.style.width || 0) * parseFloat(a.style.height || 0))[0];
  }
  /** During export each video's frame arrives as a picture beside it; in the preview the video draws itself. */
  function pictureOf(el) {
    if (el.tagName !== 'VIDEO') return el;
    for (let n = el.nextElementSibling, i = 0; n && i < 4; n = n.nextElementSibling, i++) if (n.classList.contains('__render_frame__')) return n;
    return document.getElementById(`__render_frame_${el.id}__`) ?? el;
  }
  const sizeOf = (p) => [p.videoWidth || p.naturalWidth || 0, p.videoHeight || p.naturalHeight || 0];
  function paintVideo(name, element, w, h) {
    const c = layer(name, w, h), g = c.getContext('2d'), video = pictureOf(element);
    const [vw, vh] = sizeOf(video);
    if (!vw) return null;
    const s = Math.max(w / vw, h / vh);
    g.drawImage(video, (w - vw * s) / 2, (h - vh * s) / 2, vw * s, vh * s);
    return c;
  }
  /** Head position in the video's frame, from the cut-out's own numbers, which are in the source's frame. */
  function headAt(video, time, w, h) {
    let track; try { track = JSON.parse(video.dataset.track ?? ''); } catch { return undefined; }
    const point = track[clamp(Math.round(time * 10), 0, track.length - 1)];
    const [vw, vh] = sizeOf(pictureOf(video));
    if (!point || !vw) return point;
    const s = Math.max(w / vw, h / vh);
    return [(point[0] * vw * s + (w - vw * s) / 2) / w, (point[1] * vh * s + (h - vh * s) / 2) / h, (point[2] * vw * s) / w];
  }
  const parse = (s, fallback) => { try { return JSON.parse(s); } catch { return fallback; } };

  // Effects that put their own words or card where captions sit.
  const COVERS = new Set(['checklist', 'notes', 'comment', 'follow', 'flight-map', 'liquid-glass', 'wall-captions', 'behind-text', ...more.covers, ...around.covers, ...pack.covers, ...paper.covers]);
  function frame(root, time) {
    const captions = document.getElementById('caps');
    if (captions) captions.style.opacity = [...root.querySelectorAll('.clip[data-effect]')].some((c) => COVERS.has(c.dataset.effect) && covers(c, time)) ? '0' : '';
    for (const clip of root.querySelectorAll('.clip[data-effect]')) {
      const canvas = clip.querySelector('canvas'), id = clip.dataset.effect;
      if (!covers(clip, time)) continue;
      const w = canvas.width, h = canvas.height, t = time - Number(clip.dataset.start);
      const shown = footage(time), base = shown ? paintVideo('base', shown, w, h) : null;
      const cut = [...root.querySelectorAll('video[data-follows]')].find((v) => v.dataset.follows === clip.id);
      let person = null, head;
      if (cut) {
        person = paintVideo('person', cut, w, h);
        head = headAt(cut, Number(cut.dataset.mediaStart || 0) + t * Number(cut.dataset.playbackRate || 1), w, h);
      }
      // What paints the footage must move exactly as the camera moves it.
      canvas.style.transform = PICTURE.has(id) && shown ? shown.style.transform : 'none';
      const empty = layer('empty', w, h);
      const sheet = clip.querySelector('img[data-role="reel"]'), n = (name) => Number(sheet.dataset[name] ?? 0);
      const reel = sheet ? { image: sheet, cols: n('cols'), rows: n('rows'), count: n('count'), fps: n('fps'), offset: n('offset') } : null;
      draw(canvas, id, { t, d: Number(clip.dataset.duration), strength: Number(clip.dataset.strength ?? 0.7), content: parse(clip.dataset.content, {}), at: clip.dataset.point ? clip.dataset.point.split(' ').map(Number) : null,
        base: base ?? empty, person: base ? person : null, head, reel, beats: id === 'voice-aura' ? wordsFrom(Number(clip.dataset.start), Number(clip.dataset.duration)) : undefined,
        keep: (clip.dataset.keep ?? '').split(';').filter(Boolean).map((b) => b.split(' ').map(Number)),
        plate: clip.querySelector('img[data-role="plate"]'), photo: clip.querySelector('img[data-role="photo"]'), items: [...clip.querySelectorAll('img[data-role="item"]')] });
    }
  }
  /** When each word starts, from the captions on screen, in seconds from `from`. */
  const wordsFrom = (from, length) => [...document.querySelectorAll('#caps .clip')].flatMap((c) => (c.dataset.words ?? '0').split(' ').map((at) => Number(c.dataset.start) + Number(at) - from)).filter((at) => at > -0.5 && at < length);
  /** Runs the effects of one composition on the video's clock. */
  function mount(id, duration) {
    const root = document.getElementById(`${id}-q`);
    const tl = gsap.timeline({ paused: true });
    let last = 0;
    const render = (time) => frame(root, (last = time));
    // In the preview a video reaches its new frame a moment after the clock does: draw again when it gets there.
    for (const done of ['seeked', 'loadeddata']) document.addEventListener(done, () => render(last), true);
    tl.to({}, { duration, ease: 'none', onUpdate: () => render(tl.time()) }, 0);
    // The renderer asks again once the video frames for this moment are in place.
    window.addEventListener('hf-seek', (event) => render(event.detail.time));
    render(0);
    window.__timelines = window.__timelines || {};
    window.__timelines[id] = tl;
  }

  window.RVFX = { draw, mount, needsCutout: (id) => CUTOUT.has(id) };
})();
