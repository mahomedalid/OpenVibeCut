// Shared helpers. Everything drawn is a pure function of timeline time.
window.FX = (() => {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (p) => p * p * (3 - 2 * p);
  const out = (p) => 1 - (1 - p) ** 3;
  /** Piecewise value through [time, value, ease?] points. */
  function k(t, points) {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [t1, v1, e] = points[i], [t0, v0] = points[i - 1];
      if (t <= t1) {
        const p = (t - t0) / (t1 - t0 || 1);
        return v0 + (v1 - v0) * (e === 'out' ? out(p) : e === 'lin' ? p : smooth(p));
      }
    }
    return points[points.length - 1][1];
  }
  const ramp = (t, a, b) => clamp((t - a) / (b - a));
  const $ = (id) => document.getElementById(id);
  const css = (id, styles) => Object.assign((typeof id === 'string' ? $(id) : id).style, styles);
  const box = (id, x, y, w, h) => css(id, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  const mix = (a, b, p) => {
    const n = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
    return 'rgb(' + [0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * p)).join(',') + ')';
  };
  const rgba = (c, a) => `rgba(${[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join(',')},${a})`;
  /** Colour at time t through [time, '#rrggbb'] points. */
  function colour(t, points) {
    if (t <= points[0][0]) return mix(points[0][1], points[0][1], 0);
    for (let i = 1; i < points.length; i++)
      if (t <= points[i][0]) return mix(points[i - 1][1], points[i][1], ramp(t, points[i - 1][0], points[i][0]));
    const last = points[points.length - 1][1];
    return mix(last, last, 0);
  }
  const toRgba = (rgb, a) => rgb.replace('rgb(', 'rgba(').replace(')', `,${a})`);
  /** Soft elliptical glow. */
  function glow(ctx, x, y, rx, ry, color, alpha = 1, angle = 0) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle); ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    const c = color[0] === '#' ? (a) => rgba(color, a) : (a) => toRgba(color, a);
    g.addColorStop(0, c(alpha)); g.addColorStop(0.45, c(alpha * 0.55)); g.addColorStop(1, c(0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore();
  }
  /** Seeded fractal noise as an alpha texture, used for cloud and smoke. */
  function noise(size, seed, rgb, low, high) {
    let s = seed;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const grids = [4, 8, 16, 32, 64].map((n) => ({ n, v: Array.from({ length: n * n }, rand) }));
    const c = document.createElement('canvas'); c.width = c.height = size;
    const x2 = c.getContext('2d'), img = x2.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let sum = 0, amp = 0.5;
      for (const g of grids) {
        const gx = (x / size) * g.n, gy = (y / size) * g.n, ix = Math.floor(gx), iy = Math.floor(gy);
        const fx = smooth(gx - ix), fy = smooth(gy - iy), at = (a, b) => g.v[(b % g.n) * g.n + (a % g.n)];
        sum += amp * ((at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy);
        amp *= 0.55;
      }
      const i = (y * size + x) * 4;
      img.data.set(rgb, i); img.data[i + 3] = 255 * smooth(clamp((sum - low) / (high - low)));
    }
    x2.putImageData(img, 0, 0);
    return c;
  }
  /** Follows clips that were moved, trimmed or retimed in the editor (data-anim-in, data-anim-rate). */
  function retime(id, t) {
    let active = null, latest = -1;
    for (const clip of document.getElementById(id + '-q').getElementsByClassName('clip')) {
      const start = Number(clip.dataset.start), length = Number(clip.dataset.duration);
      if (t >= start && t < start + length && start > latest) { active = clip; latest = start; }
    }
    if (!active || active.dataset.animIn === undefined) return t;
    return Number(active.dataset.animIn) + (t - latest) * Number(active.dataset.animRate || 1);
  }
  function drive(id, duration, drawAt) {
    const draw = (t) => drawAt(retime(id, t));
    const tl = gsap.timeline({ paused: true });
    const clock = { t: 0 };
    tl.to(clock, { t: duration, duration, ease: 'none', onUpdate: () => draw(tl.time()) }, 0);
    draw(0);
    window.__timelines = window.__timelines || {};
    window.__timelines[id] = tl;
  }
  /** Shot lists: each clip's data-move drives its slot and footage, read live so trimming keeps working. */
  // camera-v3: punch eases in over 0.14 s about the face (footage's own anchor first), with a short zoom blur on arrival.
  function shots(id, duration) {
    const root = document.getElementById(id + '-q');
    const draw = (t) => {
      for (const shot of root.querySelectorAll('.clip[data-move]')) {
        const start = Number(shot.dataset.start), length = Number(shot.dataset.duration), local = t - start;
        if (local < 0 || local >= length) continue;
        const p = smooth(clamp(local / length)), move = shot.dataset.move;
        // Zoom snaps in over a quarter second and holds. Shake is a hit that dies away.
        const hit = Math.max(0, 1 - local / 0.45) ** 2;
        // data-scale says how close a zoom or punch goes. A glide eases at both ends; a held shot keeps creeping in.
        const near = Number(shot.dataset.scale) || 0, to = near || (move === 'zoomout' ? 1.4 : 1.18);
        const g = clamp(local / 0.35), glide = g < 0.5 ? 4 * g ** 3 : 1 - (2 - 2 * g) ** 3 / 2, creep = 1 + 0.012 * Math.max(0, local - 0.35);
        const arrive = 1 - out(clamp(local / 0.28));
        const camera = move === 'zoom' ? `scale(${(1 + (to - 1) * glide) * creep})` : move === 'zoomout' ? `scale(${(to - (to - 1) * glide) * creep})` : move === 'whip' ? `translateX(${arrive * 22}%) scale(${1 + 0.5 * arrive})` : move === 'shake' ? `scale(${1.04 + 0.06 * hit}) translate(${Math.sin(local * 91) * 22 * hit}px, ${Math.sin(local * 73 + 2) * 16 * hit}px)`
          : move === 'push' ? `scale(${1 + 0.08 * p})` : move === 'pull' ? `scale(${1.12 - 0.12 * p})` : move === 'punch' ? `scale(${(1 + ((near || 1.18) - 1) * out(clamp(local / 0.14))) * (1 + 0.012 * local)})` : move === 'snap' ? `scale(${local < 1 ? 1.28 - 0.25 * out(clamp(local)) : 1.03 - 0.03 * clamp((local - 1) / Math.max(0.5, length - 1))})`
          : move === 'pan' ? `scale(1.15) translateX(${(0.5 - p) * 6}%)` : move === 'handheld' ? `scale(1.05) translate(${Math.sin(local * 5.3) * 5}px, ${Math.sin(local * 3.7 + 1) * 4}px)` : 'none';
        const pictures = [...shot.querySelectorAll('[data-slot]'), ...[...root.querySelectorAll('[data-follows]')].filter((v) => v.dataset.follows === shot.id)];
        // Close framings zoom about the face, which sits high in a talking shot, not the middle of the frame.
        const face = move === 'zoom' || move === 'zoomout' || move === 'punch' || move === 'snap' || move === 'push' || move === 'pull';
        for (const picture of pictures) {
          picture.style.transform = camera;
          // Footage framed in the editor zooms toward its own anchor, a point of its picture; else toward the shot's face.
          // The move sets the framing itself, so a punch-in left on the footage by the first cut does not add to it.
          if (face) { const own = (picture.dataset.anchor || '').split(' ').map(Number), spot = own.length === 2 && own.every(Number.isFinite) ? own : (shot.dataset.face || '').split(' ').map(Number); picture.style.transformOrigin = spot.length === 2 && spot.every(Number.isFinite) ? `${spot[0] * 100}% ${spot[1] * 100}%` : '50% 35%'; picture.style.scale = '1'; }
          // Only a blur set here is ever taken away again.
          // A punch or snap arrives through a short zoom blur, so the jump in size reads as camera movement, not a crop.
          const ease = move === 'punch' || move === 'snap' ? 1 - out(clamp(local / 0.16)) : 0;
          if (move === 'whip' && arrive > 0.001) { picture.style.filter = `blur(${arrive * 36}px)`; picture.dataset.whip = ''; }
          else if (ease > 0.001) { picture.style.filter = `blur(${ease * 7}px)`; picture.dataset.whip = ''; }
          else if (picture.dataset.whip !== undefined) { picture.style.filter = ''; delete picture.dataset.whip; }
        }
        // Captions follow the recording itself, so trimming or moving a cut keeps them on the words.
        const take = pictures.find((p) => p.tagName === 'VIDEO');
        const heard = take ? Number(take.dataset.mediaStart || 0) + local * Number(take.dataset.playbackRate || 1) : local;
        for (const phrase of shot.querySelectorAll('[data-at]')) {
          const on = heard >= Number(phrase.dataset.at) - 0.02 && heard < Number(phrase.dataset.to);
          const pop = out(clamp((heard - Number(phrase.dataset.at)) / 0.12));
          Object.assign(phrase.style, { opacity: on ? 1 : 0, transform: `scale(${0.88 + 0.12 * pop})` });
        }
        const enter = out(clamp(local / 0.22));
        for (const words of shot.querySelectorAll('[id$="-title"], [id$="-caption"]')) Object.assign(words.style, { opacity: start === 0 ? 1 : enter, transform: `translateY(${start === 0 ? 0 : (1 - enter) * 24}px)` });
      }
    };
    const tl = gsap.timeline({ paused: true });
    tl.to({}, { duration, ease: 'none', onUpdate: () => draw(tl.time()) }, 0);
    draw(0);
    window.__timelines = window.__timelines || {};
    window.__timelines[id] = tl;
  }
  const expo = (p) => (p >= 1 ? 1 : 1 - 2 ** (-9 * p));
  /** Keyframes written as "time v1 v2 ...; time v1 v2 ...", eased between neighbours. */
  const between = (text, t) => {
    const frames = text.split(';').map((f) => f.trim().split(/\s+/).map(Number));
    const next = frames.findIndex((f) => f[0] >= t);
    if (next === 0) return frames[0].slice(1);
    if (next < 0) return frames[frames.length - 1].slice(1);
    const a = frames[next - 1], b = frames[next], p = smooth((t - a[0]) / (b[0] - a[0]));
    return a.slice(1).map((v, i) => v + (b[i + 1] - v) * p);
  };
  const spring = (p) => (p >= 1 ? 1 : 1 - Math.exp(-7 * p) * Math.cos(11 * p));
  /** Movement declared in the markup: data-anim names how an element arrives, data-delay and data-dur when. */
  function motion(id, duration) {
    const root = document.getElementById(id + '-q');
    for (const el of root.querySelectorAll('[data-anim$="words"]')) {
      el.innerHTML = el.textContent.split(/(\s+)/).map((w) => (w.trim() ? `<i>${w.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</i>` : ' ')).join('');
    }
    const draw = (t) => {
      for (const scene of root.querySelectorAll('.clip[data-scene]')) {
        const start = Number(scene.dataset.start), length = Number(scene.dataset.duration), local = t - start;
        if (local < 0 || local >= length + 0.001) continue;
        const hard = scene.dataset.scene === 'hard';
        const leave = hard || scene.dataset.scene === 'last' ? 0 : clamp((local - length + 0.28) / 0.28) ** 2;
        const stage = scene.querySelector('.stage');
        stage.style.opacity = 1 - leave;
        stage.style.transform = leave ? `scale(${1 + 0.05 * leave})` : 'none';
        const drift = local / length;
        // The very first frame already shows the subject: the opening scene starts part way in.
        const shown = start === 0 && !hard ? local + 0.45 : local;
        for (const el of scene.querySelectorAll('[data-anim]')) {
          const how = el.dataset.anim, delay = Number(el.dataset.delay || 0), span = Number(el.dataset.dur || 0.9);
          const p = clamp((shown - delay) / span), e = expo(p), s = el.style;
          if (el.dataset.filter === undefined) { el.dataset.filter = s.filter; el.dataset.opacity = s.opacity || 1; }
          const full = Number(el.dataset.opacity);
          let opacity = clamp(p * 2.2), transform = 'none';
          if (how === 'keys' || how === 'box' || how === 'sweep') {
            const v = between(el.dataset.keys, local);
            if (how === 'keys') { s.opacity = (v[4] ?? 1) * full; s.transform = `translate(${v[0]}px, ${v[1]}px) scale(${v[2] ?? 1}) rotate(${v[3] ?? 0}deg)`; }
            else if (how === 'box') Object.assign(s, { left: `${v[0]}px`, top: `${v[1]}px`, width: `${v[2]}px`, height: `${v[3]}px`, opacity: (v[4] ?? 1) * full });
            // A line far wider than the frame, placed by how much of it has gone past.
            else { s.opacity = full; s.transform = `translateX(${-v[0] * el.offsetWidth}px)`; }
            continue;
          }
          if (how === 'voice') {
            const [a, b] = el.dataset.keys.split('-').map(Number), loud = clamp(Math.min(local - a, b - local) / 0.15), place = Math.sin((Math.PI * (delay + 1)) / 15), v = between(el.dataset.with, local);
            s.opacity = (v[4] ?? 1) * full;
            s.transform = `translate(${v[0]}px, ${v[1]}px) scaleY(${1 + loud * place * place * 7 * (0.35 + 0.65 * Math.abs(Math.sin(local * 13 + delay * 1.7)))})`;
            continue;
          }
          // Text that makes room for itself, so the line around it re-centres as it arrives or leaves.
          if (how === 'unfold') {
            const gone = el.dataset.keys ? expo(clamp((local - Number(el.dataset.keys)) / 0.35)) : 0, open = e * (1 - gone);
            s.maxWidth = `${open * el.scrollWidth}px`; s.opacity = clamp(open * 2); continue;
          }
          if (how === 'count') { el.textContent = `${Math.round(Number(el.dataset.from) + (Number(el.dataset.to) - Number(el.dataset.from)) * smooth(p))}%`; s.opacity = full; continue; }
          if (how === 'rise') transform = `translateY(${(1 - e) * 70}px)`;
          else if (how === 'blur') { transform = `translateY(${(1 - e) * 26}px) scale(${1.06 - 0.06 * e + 0.02 * drift})`; s.filter = p < 1 ? `${el.dataset.filter} blur(${(1 - e) * 24}px)` : el.dataset.filter; }
          else if (how === 'pop') transform = `scale(${0.55 + 0.45 * spring(p)})`;
          else if (how === 'spring') transform = `translateY(${(1 - spring(p)) * 150}px)`;
          else if (how === 'slam') { opacity = clamp(p * 5); transform = `scale(${1 + (1 - e) * 1.1 + 0.03 * drift})`; }
          else if (how === 'left' || how === 'right') transform = `translateX(${(1 - e) * (how === 'left' ? -110 : 110)}%)`;
          else if (how === 'grow') { s.transformOrigin = 'left center'; transform = `scaleX(${e})`; }
          else if (how === 'wipe') { opacity = 1; s.clipPath = `inset(0 ${(1 - e) * 100}% 0 0)`; }
          else if (how === 'orb') transform = `scale(${0.7 + 0.3 * e + 0.035 * Math.sin(local * 2.1)}) translateY(${(1 - e) * 60}px)`;
          else if (how === 'screen') transform = `perspective(1800px) translateY(${(1 - e) * 340}px) rotateX(${(1 - e) * 34 + 5 * (1 - drift)}deg) scale(${0.9 + 0.1 * e + 0.05 * drift})`;
          else if (how === 'phone') transform = `translateY(${(1 - e) * 900 - 18 * drift}px) rotate(${(1 - e) * 12}deg)`;
          else if (how === 'marquee') { opacity = clamp(local / 0.2); transform = `translateX(${-(local * span) % (el.offsetWidth / 3)}px)`; }
          else if (how === 'cursor') transform = `translate(${(1 - smooth(p)) * 420}px, ${(1 - smooth(p)) * 300}px) scale(${local > delay + span && local < delay + span + 0.18 ? 0.82 : 1})`;
          else if (how === 'wake') { opacity = clamp(p * 4); transform = `translateY(${(1 - smooth(p)) * 620}px) scale(${0.72 + 0.34 * smooth(p) + 0.04 * drift}) rotate(${(1 - e) * -14}deg)`; }
          else if (how === 'bob') transform = `scale(${0.55 + 0.45 * spring(p)}) translateY(${Math.sin(local * 3) * 9}px) rotate(${Math.sin(local * 1.7) * 5}deg)`;
          else if (how === 'push') transform = `scale(${0.94 + 0.06 * e + 0.07 * drift})`;
          else if (how === 'gone') opacity = 1 - p;
          else if (how === 'press') { opacity = 1; transform = `scale(${1 - 0.09 * Math.sin(Math.PI * p)})`; }
          // data-delay is the bar's place in the row, so the voice travels along it.
          else if (how === 'wave') { opacity = clamp(local / 0.25); transform = `scaleY(${0.12 + 0.88 * Math.abs(Math.sin(local * 7 + delay * 0.7)) * Math.abs(Math.sin(local * 2.3 + delay * 0.31))})`; }
          else if (how === 'scroll') { opacity = 1; const width = root.offsetWidth; transform = `translateX(${width * 0.3 + (width * 0.6 - el.offsetWidth - width * 0.3) * (local / length)}px)`; }
          else if (how === 'draw') { opacity = 1; s.clipPath = `inset(-20px ${(1 - smooth(p)) * 100}% -20px 0)`; }
          // data-from "x,y,scaleX,scaleY": where a tile sits before the layout makes room.
          else if (how === 'move') { const [x, y, sx, sy] = el.dataset.from.split(',').map(Number), q = 1 - e; opacity = 1; transform = `translate(${x * q}px, ${y * q}px) scale(${1 + (sx - 1) * q}, ${1 + (sy - 1) * q})`; }
          else if (how === 'ripple') { opacity = p > 0 && p < 1 ? 1 - p : 0; transform = `scale(${0.2 + 1.6 * e})`; }
          if (how === 'words' || how === 'slamwords') {
            opacity = 1;
            el.querySelectorAll('i').forEach((word, i) => {
              const q = clamp((shown - delay - i * (how === 'words' ? 0.09 : 0.2)) / span), eq = expo(q);
              word.style.opacity = clamp(q * (how === 'words' ? 1.8 : 6));
              word.style.transform = how === 'words' ? `translateY(${(1 - eq) * 0.45}em)` : `scale(${1 + (1 - eq) * 0.9})`;
              word.style.filter = how === 'words' && q < 1 ? `blur(${(1 - eq) * 14}px)` : 'none';
            });
          }
          s.opacity = opacity * full;
          s.transform = transform;
          // A picture dropped into a slot sits beside the scene, so it is carried along with its slot.
          if (hard) continue;
          if (el.dataset.slot !== undefined) for (const shown of root.querySelectorAll('[data-fills]')) if (shown.dataset.fills === el.id) Object.assign(shown.style, { opacity: opacity * full * (1 - leave), transform, filter: s.filter });
        }
      }
      // With cameras and growing tiles, a slot's picture is laid exactly over where the slot now is on screen.
      const frame = root.getBoundingClientRect(), unit = frame.width / root.offsetWidth || 1;
      for (const filled of root.querySelectorAll('[data-fills]')) {
        const slot = document.getElementById(filled.dataset.fills), scene = slot && slot.closest('.clip[data-scene="hard"]');
        if (!scene) continue;
        let opacity = 1;
        for (let node = slot; node && node !== scene; node = node.parentElement) opacity *= Number(node.style.opacity === '' ? 1 : node.style.opacity);
        const at = slot.getBoundingClientRect();
        Object.assign(filled.style, { opacity, transform: 'none', zIndex: slot.style.zIndex, left: `${(at.left - frame.left) / unit}px`, top: `${(at.top - frame.top) / unit}px`, width: `${at.width / unit}px`, height: `${at.height / unit}px` });
      }
    };
    const tl = gsap.timeline({ paused: true });
    tl.to({}, { duration, ease: 'none', onUpdate: () => draw(tl.time()) }, 0);
    draw(0);
    window.__timelines = window.__timelines || {};
    window.__timelines[id] = tl;
  }
  return { clamp, smooth, out, k, ramp, $, css, box, mix, rgba, colour, glow, noise, drive, shots, motion };
})();
