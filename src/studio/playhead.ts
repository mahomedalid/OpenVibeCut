// The playhead's time, every frame, without asking React to draw the whole editor again.
// React keeps a copy that is updated a few times a second while playing; the playhead line, the clock and the
// timeline's scroll read this one directly.
type Listener = (t: number) => void;
const listeners = new Set<Listener>();
let current = 0;

export const playhead = {
  get: () => current,
  set(t: number) {
    if (t === current) return;
    current = t;
    listeners.forEach((l) => l(t));
  },
  /** Calls `l` with every new time; returns a function that stops it. */
  on(l: Listener) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};
