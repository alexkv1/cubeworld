// Two fingers on the world zoom it. This only keeps track of the fingers; main.js
// decides what one finger does and how large the tiles get.
const START = 10;  // px the fingers move apart or together before it counts as a pinch
const MOVED = 8;   // px that both have to move if one of them was already digging

export class Pinch {
  constructor() { this.clear(); }
  clear() { this.fingers = new Map(); this.pair = null; this.zooming = false; this.after = false; } // after: a pinch happened, and a finger is still down

  // together: the other finger came down only just before this one
  down(id, x, y, together) {
    this.fingers.set(id, { x, y, x0: x, y0: y });
    if (this.fingers.size !== 2) return;
    const [a, b] = this.fingers.values(); for (const f of [a, b]) { f.x0 = f.x; f.y0 = f.y; }
    this.pair = { a, b, together, from: gap(a, b) };
  }
  // -> how much further apart the fingers are than when the zoom started, or 0 if this is no pinch (yet)
  move(id, x, y) {
    const f = this.fingers.get(id), p = this.pair; if (!f) return 0;
    f.x = x; f.y = y; if (!p || (f !== p.a && f !== p.b)) return 0;
    const now = gap(p.a, p.b);
    if (!this.zooming) {
      const far = (o) => Math.hypot(o.x - o.x0, o.y - o.y0) > MOVED;
      if (Math.abs(now - p.from) < START || !(p.together || (far(p.a) && far(p.b)))) return 0;
      this.zooming = this.after = true; p.from = now; // from here on, so it doesn't jump
    }
    return now / p.from;
  }
  // -> true when this ends a zoom
  up(id) {
    const f = this.fingers.get(id), was = this.zooming; if (!f) return false;
    this.fingers.delete(id);
    if (this.pair && (f === this.pair.a || f === this.pair.b)) { this.pair = null; this.zooming = false; }
    if (!this.fingers.size) this.after = false;
    return was && !this.zooming;
  }
}
const gap = (a, b) => Math.max(30, Math.hypot(a.x - b.x, a.y - b.y));

// The browser never zooms the page itself. Safari on the iPhone ignores what the page
// asks for in its viewport tag, and also zooms or shows a magnifying glass on quick taps.
// playing(): is the world being played, with no menu open?
export function keepPageStill(canvas, buttons, playing) {
  const stop = (e) => { if (e.cancelable) e.preventDefault(); }, active = { passive: false };
  for (const name of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(name, stop, active);
  document.addEventListener('dblclick', stop);
  canvas.addEventListener('touchstart', (e) => { if (playing()) stop(e); }, active);
  // around the buttons too, but the Wall button needs its click
  buttons.addEventListener('touchstart', (e) => { if (!e.target.closest('button:not([data-key])')) stop(e); }, active);
}
