// A service worker for the preview frame. A cut can hold hundreds of <video> clips cut from the same few files, and each
// would ask the server for its own ranges over the browser's six connections to this host, so the clip about to play
// waits behind the others. The worker fetches each footage file once, keeps it, and answers every clip's range from it.

/** The worker itself, served at `comp/sw.js`. Plain JavaScript: it runs in the browser as is. */
export const WORKER = String.raw`
const FOOTAGE = /\/comp\/assets\/[^/]+\.(mp4|mov|m4v|webm|mkv)$/i;
const files = new Map();
const CHUNK = 4 * 1024 * 1024;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Asked again at most every few seconds, so clips do not wait on the server.
const probes = new Map();
function probe(url) {
  const kept = probes.get(url);
  if (kept && Date.now() - kept.at < 5000) return kept.answer;
  const answer = fetch(url, { headers: { range: 'bytes=0-0' }, cache: 'no-store' }).then(async (r) => {
    await r.body?.cancel();
    return { size: Number((r.headers.get('content-range') || '').split('/')[1]), type: r.headers.get('content-type') || 'video/mp4' };
  });
  probes.set(url, { at: Date.now(), answer });
  answer.catch(() => probes.delete(url));
  return answer;
}

// The whole file, once per version: its length tells a replaced file from the one kept.
async function whole(url) {
  const { size, type } = await probe(url);
  if (!size) throw new Error('no length');
  // The cache ignores what follows a #, so the length goes in the query.
  const key = url + '?length=' + size;
  let found = files.get(key);
  if (!found) {
    found = (async () => {
      const store = await caches.open('footage');
      const kept = await store.match(key);
      if (kept) return { blob: await kept.blob(), type };
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error('not found');
      const blob = await response.blob();
      if (blob.size !== size) throw new Error('changed while reading');
      // Older versions of the same file are dropped.
      for (const old of await store.keys()) if (old.url.split('?')[0] === url && old.url !== new URL(key).href) await store.delete(old);
      await store.put(key, new Response(blob, { headers: { 'content-type': type } }));
      return { blob, type };
    })();
    files.set(key, found);
    found.catch(() => files.delete(key));
  }
  return found;
}

async function answer(request) {
  const { blob, type } = await whole(request.url.split('?')[0]);
  const size = blob.size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!range) return new Response(blob, { headers: { 'content-type': type, 'content-length': String(size), 'accept-ranges': 'bytes' } });
  // A few megabytes for an open-ended range: hundreds of clips each buffering the rest of the file would fill the memory.
  const start = Number(range[1]), end = range[2] ? Math.min(Number(range[2]), size - 1) : Math.min(start + CHUNK - 1, size - 1);
  if (start > end) return new Response(null, { status: 416, headers: { 'content-range': 'bytes */' + size } });
  return new Response(blob.slice(start, end + 1), { status: 206, headers: { 'content-type': type, 'content-length': String(end - start + 1), 'content-range': 'bytes ' + start + '-' + end + '/' + size, 'accept-ranges': 'bytes' } });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !FOOTAGE.test(new URL(request.url).pathname)) return;
  // If anything goes wrong the server answers, as it would without the worker.
  event.respondWith(answer(request).catch(() => fetch(request)));
});
`;

/** Put first in the preview page's head: from then on, footage is read through the worker. */
export const REGISTER = `<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});</script>`;

/** Preview only: a cut's footage clips are written with \`data-ovc-src\` in place of \`src\`, and WINDOW gives a source to the
 * clips near the playhead and takes it from the others. A cut of hundreds of clips then has a handful of live players. */
export const deferFootage = (html: string) => html.replace(/(<video\b[^>]*?)\ssrc="/g, '$1 data-ovc-src="');

export const WINDOW = `<script>(() => {
  const AHEAD = 20, BEHIND = 3, KEEP = 40, MANY = 40;
  const now = () => { const p = window.__player; return p && p.getTime ? p.getTime() : 0; };
  // A clip given its source late starts at its own moment, not at the start of the file.
  const place = (v) => {
    const start = +v.dataset.start || 0, from = +v.dataset.mediaStart || 0, t = now();
    v.currentTime = from + Math.max(0, Math.min(+v.dataset.duration || 0, t - start));
  };
  const give = (v) => {
    v.addEventListener('loadedmetadata', () => { if (v.paused) place(v); }, { once: true });
    v.preload = 'auto';
    v.setAttribute('src', v.dataset.ovcSrc);
  };
  // In a long cut, clips far from the playhead also leave the page, each behind a placeholder that keeps its place:
  // the player looks at every clip on every frame, and with hundreds of them that alone took half the time.
  let clips = null;
  const collect = () => {
    const videos = [...document.querySelectorAll('video[data-ovc-src]')];
    if (videos.length < MANY) return (clips = []);
    clips = videos.map((v) => {
      const box = v.dataset.follows ? document.getElementById(v.dataset.follows) : null;
      return { v, parts: [box, v].filter(Boolean).map((el) => ({ el, mark: document.createComment('') })), start: +v.dataset.start || 0, end: (+v.dataset.start || 0) + (+v.dataset.duration || 0), out: false };
    });
  };
  const park = (c, out) => {
    if (c.out === out) return;
    if (out && c.v.getAttribute('src')) { c.v.pause(); c.v.removeAttribute('src'); c.v.load(); }
    for (const { el, mark } of c.parts) out ? el.replaceWith(mark) : mark.replaceWith(el);
    c.out = out;
  };
  // The clip at the playhead loads at once; the next ones two at a time, so they do not hold it up.
  const tick = (t = now()) => {
    if (!clips && document.querySelector('video[data-ovc-src]')) collect();
    for (const c of clips || []) {
      if (c.end >= t - BEHIND && c.start <= t + AHEAD) park(c, false);
      else if (c.end < t - KEEP || c.start > t + KEEP) park(c, true);
    }
    const waiting = [];
    for (const v of document.querySelectorAll('video[data-ovc-src]')) {
      const start = +v.dataset.start || 0, end = start + (+v.dataset.duration || 0);
      const near = end >= t - BEHIND && start <= t + AHEAD, far = end < t - KEEP || start > t + KEEP;
      if (near && !v.getAttribute('src')) (start <= t && t < end ? give(v) : waiting.push(v));
      else if (far && v.getAttribute('src')) { v.pause(); v.removeAttribute('src'); v.load(); }
    }
    waiting.sort((a, b) => Math.abs(+a.dataset.start - t) - Math.abs(+b.dataset.start - t)).slice(0, 2).forEach(give);
  };
  // Seeking fills the window at once, before the player looks for the clip.
  const hook = () => {
    const p = window.__player;
    if (!p || p.__ovc) return !!p;
    for (const name of ['seek', 'renderSeek']) {
      const original = p[name];
      if (typeof original === 'function') p[name] = function (t, ...rest) { tick(+t || 0); return original.call(this, t, ...rest); };
    }
    p.__ovc = true;
    return true;
  };
  const wait = setInterval(() => { if (hook()) clearInterval(wait); }, 50);
  setInterval(() => tick(), 200);
})();</script>`;
