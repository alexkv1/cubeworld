// Shared drawing kit for all CubicWorld art. Everything is drawn in code.
//
// The look: chunky shapes with a dark, hue-tinted outline, three flat tones
// (light / base / shadow) plus one crisp gloss mark, lit from the top left.
// Shadows lean purple and highlights lean warm, so colours stay saturated.

export const U = 32; // one tile = 32 art units
const PI = Math.PI;

// --- colour ---------------------------------------------------------------
export function hexToRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
const clamp01 = (v) => Math.max(0, Math.min(1, v));
export function toHsl(hex) {
  let [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s = clamp01(s); l = clamp01(l);
  const a = s * Math.min(l, 1 - l);
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
export function mix(a, b, t) { const x = hexToRgb(a), y = hexToRgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
export function alpha(hex, a) { const c = hexToRgb(hex); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
// rotate a hue toward a target by up to `d` degrees
function toward(h, target, d) { let k = ((target - h + 540) % 360) - 180; return h + Math.max(-d, Math.min(d, k)); }

const palCache = new Map();
// hex -> { hi, lt, c, dk, dp, ol } : highlight, light, base, shadow, deep, outline
export function pal(hex) {
  let p = palCache.get(hex); if (p) return p;
  const [h, s, l] = toHsl(hex), grey = s < 0.14;
  const lit = (dl, ds, dh) => fromHsl(toward(h, 55, grey ? 0 : dh), s + ds * (grey ? 0.3 : 1), l + dl);
  const drk = (k, ds, dh) => grey ? fromHsl(245, Math.max(s, 0.10 + ds), l * k) : fromHsl(toward(h, 262, dh), s + ds, l * k);
  p = {
    hi: lit((1 - l) * 0.62, 0.1, 12), lt: lit((1 - l) * 0.3, 0.06, 7), c: hex,
    dk: drk(0.76, 0.03, 9), dp: drk(0.56, 0.05, 15), ol: drk(Math.max(0.26, 0.42 - l * 0.24), 0.04, 20),
  };
  palCache.set(hex, p); return p;
}

// --- seeded randomness: the same tile always looks the same ----------------
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

export const SKIN = { hi: '#fff3e0', lt: '#ffe2c0', c: '#ffcb9b', dk: '#ee9f76', dp: '#c47052', ol: '#5c2636' };

// --- shapes -----------------------------------------------------------------
export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export function poly(ctx, pts, close = true) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); if (close) ctx.closePath(); }
export function el(ctx, x, y, rx, ry = rx, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, PI * 2); }
export function fill(ctx, c) { ctx.fillStyle = c; ctx.fill(); }
export function stroke(ctx, c, w) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
export function line(ctx, pts, c, w) { poly(ctx, pts, false); stroke(ctx, c, w); }
export function curve(ctx, d, c, w) { const p = pathOf(d); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(p); }
export function lin(ctx, x0, y0, x1, y1, stops) { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s)); return g; }
export function rad(ctx, x, y, r, stops) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s)); return g; }

// Outlined, cel-shaded shape from an SVG path: outline, base, shadow side,
// light side. `sh`/`li` offset the shape against itself to carve the tones.
const paths = new Map();
export function pathOf(d) { if (typeof d !== 'string') return d; let p = paths.get(d); if (!p) { if (paths.size > 1500) paths.clear(); p = new Path2D(d); paths.set(d, p); } return p; }
export function cel(ctx, d, P, o = {}) {
  const p = pathOf(d), w = o.w ?? 3;
  if (w) { ctx.strokeStyle = o.ol || P.ol; ctx.lineWidth = w * 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(p); }
  ctx.save(); ctx.clip(p);
  ctx.fillStyle = o.fill || P.c; ctx.fill(p);
  const [sx, sy] = o.sh || [-2.5, -3.5], [lx, ly] = o.li || [2, 2.5];
  if (!o.flat) {
    // shadow: everything not covered by the shape shifted up-left
    carve(ctx, p, sx, sy, o.dk || P.dk);
    if (!o.noLight) carve(ctx, p, lx, ly, o.lt || P.lt);
  }
  if (o.in) o.in(ctx);
  ctx.restore();
  return p;
}
const carved = new WeakMap(); // path -> { "dx,dy": everything outside the shifted path }
function carve(ctx, p, dx, dy, color) {
  let m = carved.get(p); if (!m) carved.set(p, m = {});
  const k = dx + ',' + dy; let inv = m[k];
  if (!inv) { inv = m[k] = new Path2D(); inv.rect(-400, -400, 800, 800); inv.addPath(p, new DOMMatrix([1, 0, 0, 1, dx, dy])); }
  ctx.fillStyle = color; ctx.fill(inv, 'evenodd');
}
// ellipse / rounded-rect as path strings, for cel()
export const E = (x, y, rx, ry = rx) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
export const R = (x, y, w, h, r = 2) => { r = Math.min(r, w / 2, h / 2); return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`; };

// four-point sparkle
export function spark(ctx, x, y, r, c = '#ffffff', a = 1) {
  if (r <= 0.05 || a <= 0) return;
  const g = ctx.globalAlpha; ctx.globalAlpha = g * a; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill(); ctx.globalAlpha = g;
}
export const LIGHT = { k: 1 }; // icons shrink their glows so nothing is cut off
export function glow(ctx, x, y, r, hex, a = 0.6) { r *= LIGHT.k; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rad(ctx, x, y, r, [alpha(hex, a), alpha(hex, a * 0.35), alpha(hex, 0)]); el(ctx, x, y, r); ctx.fill(); ctx.restore(); }

// --- tile body --------------------------------------------------------------
// An edge set says what sits on each side: 0 = open air, 1 = a different block,
// 2 = the same material (so the tile flows into its neighbour with no seam).
export const LONE = { n: 0, e: 0, s: 0, w: 0, nw: 0, ne: 0, se: 0, sw: 0 };
const LW = 1.9; // outline thickness on an open edge

export function bodyPath(ctx, e, inset, r) {
  const at = (v) => (v === 2 ? 0 : v === 1 ? inset * 0.45 : inset);
  const x0 = at(e.w), y0 = at(e.n), x1 = U - at(e.e), y1 = U - at(e.s);
  const c = (a, b) => (a === 0 && b === 0 ? r : 0);
  const nw = c(e.n, e.w), ne = c(e.n, e.e), se = c(e.s, e.e), sw = c(e.s, e.w);
  ctx.beginPath(); ctx.moveTo(x0 + nw, y0); ctx.lineTo(x1 - ne, y0); if (ne) ctx.arcTo(x1, y0, x1, y0 + ne, ne);
  ctx.lineTo(x1, y1 - se); if (se) ctx.arcTo(x1, y1, x1 - se, y1, se);
  ctx.lineTo(x0 + sw, y1); if (sw) ctx.arcTo(x0, y1, x0, y1 - sw, sw);
  ctx.lineTo(x0, y0 + nw); if (nw) ctx.arcTo(x0, y0, x0 + nw, y0, nw); ctx.closePath();
}

// Outline + clipped material + edge light. `paint` draws the material flat.
export function body(ctx, e, P, paint, o = {}) {
  const r = o.r ?? 5.5, lw = o.lw ?? LW, ol = o.ol || P.ol;
  if (!o.clear) { bodyPath(ctx, e, 0, r); fill(ctx, ol); }
  ctx.save(); bodyPath(ctx, e, lw, Math.max(0, r - lw)); ctx.clip();
  if (!o.clear) { ctx.fillStyle = P.c; ctx.fillRect(0, 0, U, U); }
  paint(ctx, e);
  if (!o.noEdge) edgeLight(ctx, e, P, o);
  ctx.restore();
  if (o.clear) { // translucent blocks: stroke only the open sides
    ctx.save(); bodyPath(ctx, e, 0, r); ctx.clip(); openStroke(ctx, e, lw, r, ol); ctx.restore();
  }
  // inner corners, where two joined edges meet an open diagonal
  ctx.fillStyle = ol; const q = (d) => lw * (d ? 0.5 : 1.05);
  if (e.n === 2 && e.w === 2 && e.nw < 2) corner(ctx, 0, 0, q(e.nw)); if (e.n === 2 && e.e === 2 && e.ne < 2) corner(ctx, U, 0, q(e.ne));
  if (e.s === 2 && e.e === 2 && e.se < 2) corner(ctx, U, U, q(e.se)); if (e.s === 2 && e.w === 2 && e.sw < 2) corner(ctx, 0, U, q(e.sw));
}
function corner(ctx, x, y, r) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, U, U); ctx.clip(); el(ctx, x, y, r * 1.25); ctx.fill(); ctx.restore(); }
function openStroke(ctx, e, lw, r, ol) {
  ctx.strokeStyle = ol; ctx.lineWidth = lw * 2; ctx.lineJoin = 'round'; ctx.beginPath();
  const n = e.n !== 2, ea = e.e !== 2, s = e.s !== 2, w = e.w !== 2, c = (a, b) => (a === 0 && b === 0 ? r : 0);
  const nw = c(e.n, e.w), ne = c(e.n, e.e), se = c(e.s, e.e), sw = c(e.s, e.w);
  if (n) { ctx.moveTo(nw, 0); ctx.lineTo(U - ne, 0); if (ne) ctx.arcTo(U, 0, U, ne, ne); }
  if (ea) { ctx.moveTo(U, ne); ctx.lineTo(U, U - se); if (se) ctx.arcTo(U, U, U - se, U, se); }
  if (s) { ctx.moveTo(U - se, U); ctx.lineTo(sw, U); if (sw) ctx.arcTo(0, U, 0, U - sw, sw); }
  if (w) { ctx.moveTo(0, U - sw); ctx.lineTo(0, nw); if (nw) ctx.arcTo(0, 0, nw, 0, nw); }
  ctx.stroke();
}
function edgeLight(ctx, e, P, o) {
  const k = o.edge ?? 1, i = LW;
  if (e.n !== 2) { ctx.fillStyle = alpha(P.hi, (e.n ? 0.3 : 0.75) * k); ctx.fillRect(0, i * (e.n ? 0.45 : 1), U, 1.7); ctx.fillStyle = lin(ctx, 0, i, 0, i + 8, [alpha(P.hi, 0.32 * k), alpha(P.hi, 0)]); ctx.fillRect(0, 0, U, i + 8); }
  if (e.w !== 2) { ctx.fillStyle = alpha(P.hi, (e.w ? 0.18 : 0.42) * k); ctx.fillRect(i * (e.w ? 0.45 : 1), 0, 1.5, U); }
  if (e.s !== 2) { ctx.fillStyle = alpha(P.dp, 0.55 * k); ctx.fillRect(0, U - i - 2.6, U, 4.6); ctx.fillStyle = lin(ctx, 0, U - 11, 0, U - i, [alpha(P.dp, 0), alpha(P.dp, 0.38 * k)]); ctx.fillRect(0, U - 11, U, 11); }
  if (e.e !== 2) { ctx.fillStyle = alpha(P.dp, 0.42 * k); ctx.fillRect(U - i - 1.9, 0, 3.9, U); }
}
// small gloss mark tucked into the lit corner of shiny blocks
export function gloss(ctx, e, a = 0.75) { if (e.n === 0 && e.w === 0) { ctx.save(); ctx.globalAlpha *= a; line(ctx, [5.5, 9.5, 5.5, 7.5, 7.6, 5.5, 13, 5.5], '#ffffff', 1.9); el(ctx, 16.6, 5.5, 1); fill(ctx, '#ffffff'); ctx.restore(); } }
