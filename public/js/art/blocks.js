// Every block, drawn in 32-unit space. Painters get:
//   e  what is on each side (see core.js), so blocks of one kind join up
//   r  a seeded random, so each tile keeps its own small differences
//   f  0..1 position in a looping idle animation
import { BLOCKS } from '/shared/blocks.js';
import { U, LONE, pal, mix, alpha, rr, poly, el, fill, stroke, line, curve, lin, rad, cel, E, R, spark, glow, body, bodyPath, gloss } from './core.js';

const TAU = Math.PI * 2;
const wave = (f, o = 0) => Math.sin((f + o) * TAU);
export const ART = {};      // tile name -> painter
export const ANIM = new Set();   // tiles with an idle animation
export const OBJECTS = new Set(); // stand-alone things that never join up
export const TALL = new Set();   // art that rises above its own tile
const def = (name, paint, o = {}) => { ART[name] = paint; if (o.anim) ANIM.add(name); if (o.object) OBJECTS.add(name); if (o.tall) TALL.add(name); };
export const mat = (hex, paint, o) => { const P = pal(hex); return (ctx, e, r, f) => body(ctx, e, P, (c, ed) => paint(c, ed, r, f, P), o); };

// --- small building pieces --------------------------------------------------
function pebble(ctx, x, y, rx, ry, P) { el(ctx, x + 0.5, y + 1, rx, ry); fill(ctx, P.dp); el(ctx, x, y, rx, ry); fill(ctx, P.lt); el(ctx, x - rx * 0.2, y - ry * 0.3, rx * 0.6, ry * 0.45); fill(ctx, P.hi); }
function clod(ctx, x, y, rx, ry, P) { el(ctx, x, y, rx, ry); fill(ctx, P.dk); el(ctx, x + 0.5, y + 1.1, rx * 0.86, ry * 0.7); fill(ctx, alpha(P.lt, 0.55)); }

export function soil(ctx, e, r, P) {
  for (const [x, y] of [[8, 9], [23, 7], [15, 18], [26, 22], [7, 25]]) if (r() < 0.78) clod(ctx, x + r() * 4 - 2, y + r() * 4 - 2, 2.2 + r() * 2.4, 1.6 + r() * 1.3, P);
  const S = pal(mix(P.lt, '#c9b8a0', 0.55));
  if (r() < 0.7) pebble(ctx, 6 + r() * 20, 13 + r() * 13, 1.7 + r() * 0.9, 1.4 + r() * 0.5, S);
  for (let i = 0; i < 4; i++) { el(ctx, 3 + r() * 26, 4 + r() * 25, 0.7); fill(ctx, P.dp); }
}

// A layer that sits on the top edge and drips down: grass, snow, moss.
export function cap(ctx, e, r, P, o = {}) {
  if (e.n === 2) return;
  const open = e.n === 0, top = open ? -(o.rise ?? 1.6) : 0, base = o.base ?? 7.5, lob = [];
  const n = o.lobes ?? 4, w = U / n; for (let i = 0; i < n; i++) lob.push(base + (o.min ?? 1.5) + r() * (o.var ?? 7));
  const wl = e.w === 0 ? -1.6 : 0, wr = U + (e.e === 0 ? 1.6 : 0);
  const p = new Path2D();
  p.moveTo(wl, base); if (e.w === 0) { p.quadraticCurveTo(wl - 0.4, top, 3.5, top); } else p.lineTo(wl, top);
  if (o.bumpy && open) { p.lineTo(4, top); for (let i = 0; i < 3; i++) p.quadraticCurveTo(8 + i * 8, top - 2.6 - lob[i] * 0.08, 12 + i * 8, top); }
  if (e.e === 0) { p.lineTo(U - 3.5, top); p.quadraticCurveTo(wr + 0.4, top, wr, base); } else { p.lineTo(wr, top); p.lineTo(wr, base); }
  for (let i = n - 1; i >= 0; i--) { const x1 = i === 0 ? wl : i * w; p.quadraticCurveTo((i + 0.5) * w, lob[i] * 1.5 - base * 0.5, x1, base); }
  p.closePath();
  ctx.save(); ctx.beginPath(); ctx.rect(e.w === 2 ? 0 : -6, open ? -12 : 0, U + (e.w === 2 ? 0 : 6) + (e.e === 2 ? 0 : 6), U + 12); ctx.clip();
  // soft shadow the layer casts on the block
  ctx.save(); ctx.translate(0, 2.6); ctx.beginPath(); ctx.rect(1.9, 0, U - 3.8, U); if (!(e.w && e.e)) ctx.clip(); ctx.fillStyle = alpha(o.under || '#3a1c1c', 0.35); ctx.fill(p); ctx.restore();
  cel(ctx, p, P, { w: 1.7, sh: [0, -3.4], li: [0, 3.6], lt: P.lt });
  if (open) { ctx.save(); ctx.clip(p); ctx.fillStyle = P.hi; ctx.fillRect(-4, top + 0.6, U + 8, 1.5); ctx.restore(); }
  ctx.restore();
}
export function tuft(ctx, x, y, h, sway, P, w = 2.2) {
  for (const [dx, k] of [[-1.7, 0.72], [1.8, 0.8], [0, 1]]) {
    const tx = x + dx * 1.6 + sway * k, ty = y - h * k;
    ctx.beginPath(); ctx.moveTo(x + dx * 0.7 - w / 2, y); ctx.quadraticCurveTo(x + dx, y - h * k * 0.6, tx, ty); ctx.quadraticCurveTo(x + dx + w * 0.6, y - h * k * 0.5, x + dx * 0.7 + w / 2, y); ctx.closePath();
    ctx.strokeStyle = P.ol; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke(); ctx.fillStyle = k === 1 ? P.lt : P.c; ctx.fill();
  }
}

// Puffy silhouettes (leaves, cloud): bumps bulge out of every open side.
export function puffs(ctx, e, P, r, o = {}) {
  const b = o.bump ?? 6.2, out = o.out ?? 1.5, pts = [], sw = o.sway || 0;
  const side = (st, a, z, fn) => { if (st !== 2) for (let i = 0; i < 4; i++) { const end = (i === 0 && a !== 2) || (i === 3 && z !== 2), k = 4 + i * 8 + (r() * 2 - 1) + (end ? (i ? -2.4 : 2.4) : 0); pts.push([...fn(k, end ? -2.6 : st ? 0 : out), b * (0.88 + r() * 0.24), st]); } };
  side(e.n, e.w, e.e, (k, d) => [k + sw, b - 1 - d]); side(e.s, e.w, e.e, (k, d) => [k, U - b + 1 + d]); side(e.w, e.n, e.s, (k, d) => [b - 1 - d, k]); side(e.e, e.n, e.s, (k, d) => [U - b + 1 + d + sw, k]);
  const x0 = e.w === 2 ? -0.5 : 5, x1 = e.e === 2 ? U + 0.5 : U - 5, y0 = e.n === 2 ? -0.5 : 5, y1 = e.s === 2 ? U + 0.5 : U - 5;
  ctx.save(); ctx.beginPath(); const cl = (s) => (s === 0 ? 8 : 0); ctx.rect(-cl(e.w), -cl(e.n), U + cl(e.w) + cl(e.e), U + cl(e.n) + cl(e.s)); ctx.clip();
  if (o.ol !== null) { ctx.fillStyle = o.ol || P.ol; ctx.beginPath(); for (const [x, y, q] of pts) { ctx.moveTo(x + q + 1.9, y); ctx.arc(x, y, q + 1.9, 0, TAU); } ctx.fill(); }
  ctx.fillStyle = P.c; bodyPath(ctx, { ...e, n: e.n && e.n !== 2 ? 0 : e.n, e: e.e && e.e !== 2 ? 0 : e.e, s: e.s && e.s !== 2 ? 0 : e.s, w: e.w && e.w !== 2 ? 0 : e.w }, 5, 9); ctx.fill(); ctx.beginPath(); for (const [x, y, q] of pts) { ctx.moveTo(x + q, y); ctx.arc(x, y, q, 0, TAU); } ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); for (const [x, y, q] of pts) { ctx.moveTo(x + q, y); ctx.arc(x, y, q, 0, TAU); } ctx.clip();
  if (e.s !== 2) { ctx.fillStyle = lin(ctx, 0, U - 13, 0, U + 2, [alpha(P.dk, 0), P.dk]); ctx.fillRect(-8, U - 13, U + 16, 24); }
  if (o.in) o.in(ctx, sw);
  if (e.n !== 2) for (const [x, y, q, st] of pts.slice(0, 4)) { ctx.beginPath(); ctx.arc(x, y, q - 1.5, Math.PI * 1.08, Math.PI * 1.72); stroke(ctx, alpha(P.hi, st ? 0.3 : 0.9), 1.6); }
  ctx.restore(); ctx.restore();
}
export function leaf(ctx, x, y, s, a, c, vein) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s * 0.85, s, 0); ctx.quadraticCurveTo(0, s * 0.85, -s, 0); fill(ctx, c); if (vein) line(ctx, [-s * 0.6, 0, s * 0.5, 0], vein, 0.6); ctx.restore(); }

// --- earth ------------------------------------------------------------------
const DIRT = '#a4683a', TURF = pal('#5cc234');
def('dirt', mat(DIRT, (c, e, r, f, P) => soil(c, e, r, P)));
def('grass_side', (ctx, e, r, f) => {
  const seedR = r; body(ctx, e, pal(DIRT), (c) => soil(c, e, seedR, pal(DIRT)));
  if (e.n === 2) return;
  if (e.n === 0) {
    const s = wave(f) * 1.1, k = Math.floor(r() * 6);
    tuft(ctx, 6 + r() * 5, 1, 5.5 + r() * 2, s, TURF); if (r() < 0.75) tuft(ctx, 22 + r() * 5, 1, 4.6 + r() * 2.4, wave(f, 0.15) * 1.1, TURF);
    if (k === 1) { const x = 16 + s; curve(ctx, `M16 2Q16 -3 ${x} -6`, TURF.ol, 2.6); curve(ctx, `M16 2Q16 -3 ${x} -6`, TURF.c, 1.2); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; el(ctx, x + Math.cos(a) * 2.2, -7 + Math.sin(a) * 2.2, 2.3); fill(ctx, '#5a3a6a'); } for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; el(ctx, x + Math.cos(a) * 2.1, -7 + Math.sin(a) * 2.1, 1.6); fill(ctx, '#ffffff'); } el(ctx, x, -7, 1.5); fill(ctx, '#ffc928'); }
  }
  cap(ctx, e, r, TURF, { base: 7.5, var: 7 });
}, { anim: true, tall: true });
ART.grass_top = ART.grass_side; ANIM.add('grass_top');

function stoneFace(ctx, r, P) {
  const sets = [[[3, 5, 14, 3, 17, 9, 11, 14, 4, 12], [20, 6, 28, 8, 29, 15, 22, 17, 18, 12], [6, 19, 15, 18, 18, 25, 10, 29, 4, 26]], [[5, 4, 12, 4, 14, 11, 7, 14, 3, 9], [17, 3, 27, 5, 28, 12, 19, 14], [14, 18, 25, 17, 29, 24, 21, 29, 13, 26]], [[4, 14, 13, 12, 16, 20, 9, 25, 3, 21], [17, 5, 25, 4, 28, 11, 21, 14, 16, 11], [19, 20, 27, 19, 29, 26, 22, 28]]];
  const set = sets[Math.floor(r() * 3)];
  for (const p of set) { const q = p.map((v) => v + r() * 1.4 - 0.7); ctx.save(); ctx.translate(0.6, 1.4); poly(ctx, q); fill(ctx, P.dk); ctx.restore(); poly(ctx, q); fill(ctx, P.lt); ctx.strokeStyle = P.lt; ctx.lineWidth = 1.2; ctx.lineJoin = 'round'; ctx.stroke(); line(ctx, q.slice(0, 4), alpha(P.hi, 0.85), 1.1); }
  for (let i = 0; i < 3; i++) { el(ctx, 3 + r() * 26, 3 + r() * 26, 0.8); fill(ctx, P.dk); }
}
export const stone = (hex, extra) => mat(hex, (c, e, r, f, P) => { stoneFace(c, r, P); if (extra) extra(c, e, r, f, P); });
def('stone', stone('#8f93a6'));
const COB = [[[1, 1, 17, 13], [19.5, 1, 11.5, 16], [1, 15.6, 11, 15.4], [13.6, 18.6, 17.4, 12.4], [13.6, 15.6, 4.6, 1.6]], [[1, 1, 11, 17], [13.6, 1, 17.4, 12], [1, 19.6, 15, 11.4], [17.6, 14.6, 13.4, 16.4], [13.6, 14.6, 2.5, 3.4]]];
const cobbles = (c, e, r, f, P) => { c.fillStyle = P.dp; c.fillRect(0, 0, U, U); for (const [x, y, w, h] of COB[Math.floor(r() * 2)]) { const t = r(), Q = t < 0.3 ? P.dk : t < 0.7 ? P.c : P.lt; rr(c, x, y, w, h, 4.5); fill(c, mix(Q, P.dk, 0.55)); rr(c, x, y, w, h - 1.8, 4.5); fill(c, Q); if (w > 5) line(c, [x + 3.4, y + 2.3, x + w * 0.55, y + 2.3], alpha(P.hi, 0.8), 1.4); } };
def('cobble', mat('#8d8fa2', cobbles));
def('gravel', mat('#93897f', (c, e, r, f, P) => { c.fillStyle = P.dk; c.fillRect(0, 0, U, U); const S = [P, pal('#7f8596'), pal('#ab9a84')]; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const Q = S[Math.floor(r() * 3)], w = 3 + r() * 0.9, h = 2.7 + r() * 0.8, X = x * 8 + 4 + r() * 1.6 - 0.8, Y = y * 8 + 4 + r() * 1.6 - 0.8; el(c, X, Y + 1, w, h); fill(c, Q.dp); el(c, X, Y, w, h); fill(c, Q.c); el(c, X - 0.7, Y - 0.9, w * 0.55, h * 0.45); fill(c, Q.lt); } }));
def('bedrock', mat('#4a4a5c', (c, e, r, f, P) => { stoneFace(c, r, P); c.globalAlpha = 1; line(c, [2, 20, 9, 16, 14, 22, 21, 15, 30, 19], P.ol, 1.8); line(c, [16, 21, 18, 30], P.ol, 1.6); line(c, [21, 15, 19, 3], P.ol, 1.5); }));
def('mossy', (ctx, e, r, f) => { const G = pal('#6fae3a'); body(ctx, e, pal('#8f93a6'), (c) => { stoneFace(c, r, pal('#8f93a6')); for (let i = 0; i < 3; i++) { const x = 5 + r() * 22, y = 15 + r() * 13; for (const [dx, dy, q] of [[-2.4, 0.4, 2.5], [2.3, 0.6, 2.3], [0, -0.6, 3]]) { el(c, x + dx, y + dy + 0.9, q, q * 0.8); fill(c, G.dp); } for (const [dx, dy, q] of [[-2.4, 0.4, 2.5], [2.3, 0.6, 2.3], [0, -0.6, 3]]) { el(c, x + dx, y + dy, q, q * 0.8); fill(c, G.c); } el(c, x - 0.6, y - 1.4, 1.6, 0.9); fill(c, G.lt); } }); cap(ctx, e, r, G, { base: 4.5, var: 6, rise: 1.2, under: '#20243a' }); });

const sandy = (hex) => mat(hex, (c, e, r, f, P) => { for (let i = 0; i < 2; i++) { const y = 10 + i * 11 + r() * 3, x = 5 + r() * 8; curve(c, `M${x} ${y}q3.5 -2.6 7 0t7 0`, P.dk, 1.5); curve(c, `M${x} ${y + 1.6}q3.5 -2.6 7 0t7 0`, alpha(P.hi, 0.8), 1); } for (let i = 0; i < 7; i++) { el(c, 2 + r() * 28, 3 + r() * 27, 0.75); fill(c, r() < 0.55 ? P.dk : P.hi); } });
def('sand', sandy('#f2d98a')); def('nat_redsand', sandy('#dc7c42'));
const strata = (hex) => mat(hex, (c, e, r, f, P) => { c.fillStyle = P.lt; c.fillRect(0, 0, U, 9); c.fillStyle = P.dk; c.fillRect(0, 21.5, U, 5); c.fillStyle = P.c; for (const [y, col] of [[9, P.dk], [21, P.dp], [26.6, P.dk]]) curve(c, `M-1 ${y}q4 1.6 8.2 0t8.2 0t8.2 0t10 0`, col, 1.3); for (let i = 0; i < 3; i++) { el(c, 4 + r() * 24, 12 + r() * 6, 1.4 + r(), 0.9); fill(c, P.dk); } line(c, [r() * 8 + 4, 3.8, r() * 8 + 16, 3.8], alpha(P.hi, 0.9), 1.3); });
def('sandstone', strata('#e3c581')); def('nat_redsandstone', strata('#cc6c3c'));
def('snow', (ctx, e, r) => { const P = pal('#e3efff'), Q = { ...P, c: '#ffffff', lt: '#ffffff', hi: '#ffffff', dk: '#bcd4f5', ol: '#5d78ad' }; body(ctx, e, { ...P, dk: '#c0d6f6', dp: '#93b3e2', ol: '#5d78ad' }, (c) => { for (let i = 0; i < 4; i++) { const x = 5 + r() * 22, y = 8 + r() * 20; el(c, x, y, 3.2, 1.7); fill(c, '#c9dcf8'); el(c, x, y - 0.9, 3, 1.4); fill(c, '#ffffff'); } for (let i = 0; i < 2; i++) spark(c, 5 + r() * 22, 6 + r() * 20, 2.2, '#ffffff'); }, { edge: 0.8 }); cap(ctx, e, r, Q, { base: 7, var: 5, bumpy: true, rise: 2, under: '#3a5a9a' }); });
def('nat_clay', mat('#b3b9cc', (c, e, r, f, P) => { for (const y of [8, 18, 27]) curve(c, `M${2 + r() * 5} ${y}q6 ${2 + r() * 2} 12 0t12 -1`, P.dk, 1.6); el(c, 9 + r() * 10, 13, 3, 1.5); fill(c, P.lt); }, { r: 8 }));
def('nat_mud', (ctx, e, r) => { const P = pal('#6d4a37'); body(ctx, e, P, (c) => { for (let i = 0; i < 4; i++) { const x = 5 + r() * 22, y = 11 + r() * 17; el(c, x, y, 3.4, 2.2); fill(c, P.dk); el(c, x - 0.8, y - 0.6, 1.4, 0.7); fill(c, P.hi); } }); cap(ctx, e, r, pal('#825a42'), { base: 5, var: 9, rise: 0.6 }); });
def('nat_podzol', (ctx, e, r) => { body(ctx, e, pal('#7d4c2c'), (c) => soil(c, e, r, pal('#7d4c2c'))); const P = pal('#c0782f'); cap(ctx, e, r, P, { base: 5.5, var: 5 }); if (e.n === 0) for (let i = 0; i < 3; i++) leaf(ctx, 6 + i * 10, 0.5, 3, r() * 1.2 - 0.6, ['#e8a23c', '#d2562a', '#8ab03a'][i], '#5a2a1a'); });
def('nat_coarsedirt', mat('#8a5a3c', (c, e, r, f, P) => { soil(c, e, r, P); const S = pal('#a89a90'); for (let i = 0; i < 4; i++) pebble(c, 4 + r() * 24, 6 + r() * 22, 1.8 + r() * 1.3, 1.5 + r() * 0.7, S); }));
def('nat_terracotta', mat('#cf7650', (c, e, r, f, P) => { c.fillStyle = P.dk; c.fillRect(0, 13, U, 6); for (let x = 0; x < 4; x++) { poly(c, [x * 8, 18.4, x * 8 + 4, 13.6, x * 8 + 8, 18.4]); fill(c, P.hi); } c.fillStyle = P.dp; c.fillRect(0, 12, U, 1.3); c.fillRect(0, 18.8, U, 1.3); }));
def('obsidian', mat('#3a2c5a', (c, e, r, f, P) => { for (const [a, b] of [[4, 6], [17, 4], [9, 17], [20, 18]]) { const x = a + r() * 2, y = b + r() * 2; poly(c, [x, y + 9, x + 3.5, y, x + 9, y + 3, x + 7.5, y + 10]); fill(c, P.dk); poly(c, [x, y + 9, x + 3.5, y, x + 4.6, y + 7]); fill(c, P.lt); poly(c, [x + 3.5, y, x + 9, y + 3, x + 4.6, y + 7]); fill(c, mix(P.lt, '#c77dff', 0.4)); line(c, [x + 3.5, y, x + 6, y + 1.3], '#efd8ff', 1.1); } spark(c, 24, 9, 2.6 * Math.max(0, wave(f, r())), '#f0d8ff'); }), { anim: true });
ART.obsidian.shine = 1;

// --- wood -------------------------------------------------------------------
export function planks(hex) {
  return mat(hex, (c, e, r, f, P) => {
    for (let row = 0; row < 2; row++) {
      const y = row * 16; c.fillStyle = row ? P.c : mix(P.c, P.lt, 0.45); c.fillRect(0, y, U, 16);
      c.fillStyle = alpha(P.hi, 0.75); c.fillRect(0, y + 1.1, U, 1.3); c.fillStyle = P.dk; c.fillRect(0, y + 12.6, U, 2.2); c.fillStyle = P.ol; c.fillRect(0, y + 14.8, U, 1.2);
      const j = row ? 22 : 9; c.fillStyle = P.ol; c.fillRect(j, y, 1.2, 15); c.fillStyle = alpha(P.hi, 0.7); c.fillRect(j + 1.2, y + 1, 1.1, 12);
      for (const nx of [j - 2.8, j + 4.6]) { el(c, nx, y + 7.6, 1.15); fill(c, P.dp); el(c, nx - 0.3, y + 7.2, 0.5); fill(c, P.hi); }
      const g = row ? 2 + r() * 3 : 16 + r() * 3; curve(c, `M${g} ${y + 5.4}q5 -1.6 9 0`, P.dk, 1.2); curve(c, `M${g + 1.5} ${y + 9.8}q3.5 1.4 8 0`, P.dk, 1.2);
    }
  });
}
def('planks', planks('#d2914a'));
def('log_side', (ctx, e, r) => {
  const P = pal('#9a653a'), W = pal('#e6b878');
  body(ctx, e, P, (c) => {
    c.fillStyle = lin(c, 0, 0, U, 0, [P.lt, P.c, P.c, P.dk]); c.fillRect(0, 0, U, U);
    for (const x of [7, 14, 20.5, 26.5]) { curve(c, `M${x} -1q${r() * 2 - 1} 8 0 16.5t0 17`, P.dp, 1.7); curve(c, `M${x + 1.5} -1q${r() * 2 - 1} 8 0 16.5t0 17`, alpha(P.lt, 0.8), 0.9); }
    if (r() < 0.45) { const x = 17, y = 17 + r() * 4; el(c, x, y, 4.4, 5.4); fill(c, P.dp); el(c, x, y, 3, 4); fill(c, P.c); el(c, x, y, 1.4, 2); fill(c, P.dp); }
    if (e.n === 0) { c.fillStyle = W.ol; c.fillRect(0, 0, U, 8.6); c.fillStyle = W.c; c.fillRect(0, 0, U, 7.2); c.fillStyle = W.lt; c.fillRect(0, 1, U, 2.2); el(c, 16, 4.6, 9, 2); stroke(c, W.dk, 1.1); el(c, 16, 4.6, 4, 0.9); stroke(c, W.dk, 1.1); }
  });
});
ART.log_top = ART.log_side;
export function brickwork(hex, mortar) {
  return mat(hex, (c, e, r, f, P) => {
    c.fillStyle = mortar || mix(P.dp, '#4a4358', 0.35); c.fillRect(0, 0, U, U);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 3; i++) {
      const off = row % 2 ? -8 : 0, x = i * 16 + off, y = row * 8; if (x >= U) continue; const whole = x >= 0 && x + 16 <= U, t = whole ? r() : 0.5;
      const Q = t < 0.25 ? mix(P.c, P.dk, 0.55) : t > 0.78 ? mix(P.c, P.lt, 0.7) : P.c;
      rr(c, x + 0.7, y + 0.7, 14.6, 6.6, 1.7); fill(c, mix(Q, P.dp, 0.55)); rr(c, x + 0.7, y + 0.7, 14.6, 5, 1.7); fill(c, Q); line(c, [x + 2.6, y + 1.8, x + 9.5, y + 1.8], alpha(P.hi, 0.85), 1.1);
    }
  });
}
def('brick', brickwork('#d4553c')); def('stonebrick', brickwork('#9296a8'));

def('leaves', (ctx, e, r, f) => { const P = pal('#46ad34'), a = r(); puffs(ctx, e, P, r, { sway: wave(f, a) * 0.55, in: (c, sw) => { for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const X = 5 + x * 11 + r() * 4 - 2, Y = 6 + y * 10.5 + r() * 4 - 2; el(c, X, Y + 1.6, 4.8, 3.6); fill(c, P.dk); el(c, X + sw, Y, 4.6, 3.4); const li = r() < 0.42; fill(c, li ? P.lt : P.c); if (r() < 0.5) leaf(c, X + sw - 0.6, Y - 0.6, 2.7, r() * 2 - 1, li ? P.hi : P.lt); } } }); }, { anim: true, tall: true });

// --- polished ---------------------------------------------------------------
const concrete = (hex) => mat(hex, (c, e, r, f, P) => { rr(c, 1.6, 1.6, 28.8, 28.8, 4); fill(c, P.dk); rr(c, 1.6, 1.6, 28.8, 27, 4); fill(c, mix(P.c, P.lt, 0.35)); rr(c, 3.4, 3.4, 26, 25.2, 3); fill(c, P.c); line(c, [6, 6, 11, 6], alpha(P.hi, 0.9), 1.7); el(c, 14.6, 6, 0.9); fill(c, alpha(P.hi, 0.9)); for (let i = 0; i < 3; i++) { el(c, 7 + r() * 18, 11 + r() * 14, 0.8); fill(c, P.dk); } });
const wool = (hex) => mat(hex, (c, e, r, f, P) => { c.fillStyle = P.dk; c.fillRect(0, 0, U, U); for (let y = -1; y < 4; y++) for (let x = 0; x < 4; x++) for (const s of [-1, 1]) { c.save(); c.translate(x * 8 + 4 + s * 1.95, y * 8 + 7.6); c.rotate(s * -0.5); el(c, 0, 0, 1.9, 4.6); fill(c, s < 0 ? mix(P.c, P.lt, 0.55) : P.c); if (s < 0) { el(c, -0.3, -1.6, 0.6, 1.7); fill(c, alpha(P.hi, 0.75)); } c.restore(); } }, { r: 7 });
const WOOLS = { red: '#e0402f', orange: '#f58a22', yellow: '#fbd22e', green: '#4fc03a', blue: '#3d6fe6', purple: '#9a48dc', pink: '#f77cba', white: '#f2f4fa', black: '#3a3a48' };
for (const k in WOOLS) def(`wool_${k}`, wool(WOOLS[k]));

export const metal = (hex) => mat(hex, (c, e, r, f, P) => {
  rr(c, 3.6, 3.6, 24.8, 24.8, 3.4); fill(c, P.dp); rr(c, 4.8, 4.8, 23.6, 23.6, 3); fill(c, P.hi); rr(c, 4.8, 4.8, 22.4, 22.4, 2.6); fill(c, P.c);
  c.save(); rr(c, 4.8, 4.8, 22.4, 22.4, 2.6); c.clip(); c.fillStyle = lin(c, 0, 5, 0, 27, [P.lt, P.c, mix(P.c, P.dk, 0.6)]); c.fillRect(0, 0, U, U); poly(c, [9, 28, 21, 4, 26.5, 4, 14.5, 28]); fill(c, alpha(P.hi, 0.62)); poly(c, [17, 28, 29, 4, 30.6, 4, 18.6, 28]); fill(c, alpha(P.hi, 0.45)); c.restore();
  for (const [x, y] of [[3.6, 3.6], [28.4, 3.6], [3.6, 28.4], [28.4, 28.4]]) { el(c, x, y + 0.6, 1.5); fill(c, P.ol); el(c, x, y, 1.2); fill(c, P.hi); }
  const k = (f * 1.0) % 1; if (k < 0.32) spark(c, 9.5, 9.5, 5 * Math.sin(k / 0.32 * Math.PI), '#ffffff');
}, { r: 5 });
def('gold', metal('#ffc02e'), { anim: true }); def('iron', metal('#c3c8d6'), { anim: true });

const jewel = (hex) => mat(hex, (c, e, r, f, P) => {
  const o = [[10, 1], [22, 1], [31, 10], [31, 22], [22, 31], [10, 31], [1, 22], [1, 10]], i = o.map(([x, y]) => [16 + (x - 16) * 0.56, 16 + (y - 16) * 0.56]);
  c.fillStyle = P.dp; c.fillRect(0, 0, U, U); const T = [P.hi, P.lt, P.c, P.dk, P.dp, P.dk, P.c, P.lt];
  o.forEach((p, k) => { const q = o[(k + 1) % 8], a = i[k], b = i[(k + 1) % 8]; poly(c, [...p, ...q, ...b, ...a]); fill(c, T[k]); c.strokeStyle = T[k]; c.lineWidth = 0.4; c.stroke(); });
  poly(c, i.flat()); fill(c, P.c); c.save(); poly(c, i.flat()); c.clip(); poly(c, [6, 22, 22, 6, 6, 6]); fill(c, P.lt); poly(c, [9, 24, 24, 9, 27, 12, 12, 27]); fill(c, alpha(P.hi, 0.75)); c.restore();
  for (const p of i) line(c, [...p, ...o[i.indexOf(p)]], alpha(P.hi, 0.55), 0.7); poly(c, i.flat()); stroke(c, alpha(P.hi, 0.9), 0.9);
  const k = f; spark(c, 11, 10, 6 * Math.max(0, Math.sin(k * TAU)), '#ffffff'); spark(c, 24, 23, 4 * Math.max(0, Math.sin((k + 0.5) * TAU)), '#ffffff');
}, { r: 6 });
def('diamond', jewel('#46dfe6'), { anim: true }); def('ruby', jewel('#f03a5c'), { anim: true }); def('emerald', jewel('#2fcf62'), { anim: true });

export const glass = (hex) => { const P = pal(hex); return (ctx, e, r) => body(ctx, e, P, (c) => { c.fillStyle = alpha(P.c, 0.3); c.fillRect(0, 0, U, U); bodyPath(c, e, 3.4, 3); stroke(c, alpha(P.hi, 0), 0); c.save(); const v = Math.floor(r() * 3); c.fillStyle = 'rgba(255,255,255,0.55)'; if (v !== 1) { poly(c, [6, 19, 19, 6, 24, 6, 6, 24]); c.fill(); poly(c, [6, 27.5, 27.5, 6, 29, 6, 6, 29]); c.globalAlpha = 0.6; c.fill(); } else { poly(c, [13, 27, 27, 13, 27, 17, 17, 27]); c.globalAlpha = 0.6; c.fill(); } c.restore(); c.fillStyle = 'rgba(255,255,255,0.8)'; if (e.n !== 2) c.fillRect(0, 2, U, 1.4); if (e.w !== 2) c.fillRect(2, 0, 1.4, U); c.fillStyle = alpha(P.dk, 0.7); if (e.s !== 2) c.fillRect(0, U - 3.6, U, 1.7); if (e.e !== 2) c.fillRect(U - 3.6, 0, 1.7, U); }, { clear: true, noEdge: true, ol: mix(P.ol, P.dk, 0.35) }); };
def('glass', glass('#a5e2ff'));
def('ice', (ctx, e, r, f) => { const P = pal('#9adcff'), g = r(); body(ctx, e, P, (c) => { c.fillStyle = 'rgba(150,215,255,0.82)'; c.fillRect(0, 0, U, U); const q = Math.floor(r() * 3), dx = r() * 6 - 3, dy = r() * 6 - 3; c.save(); c.translate(dx, dy); if (q !== 1) { poly(c, [4, 20, 14, 6, 20, 10, 9, 26]); fill(c, 'rgba(255,255,255,0.45)'); } if (q !== 0) { poly(c, [17, 26, 25, 13, 27, 20, 23, 27]); fill(c, 'rgba(255,255,255,0.34)'); } if (r() < 0.5) { line(c, [20, 5, 22, 11, 19, 15, 23, 21], '#ffffff', 1.2); line(c, [22, 11, 26, 12], '#ffffff', 1); } c.restore(); spark(c, 9, 9, 4 * Math.max(0, wave(f, g)), '#ffffff'); }, { clear: true, ol: '#3f7fc4' }); if (e.s === 0) for (const [x, h] of [[7, 5], [14, 3], [25, 6]]) { poly(ctx, [x - 2, U - 1, x + 2, U - 1, x, U + h]); stroke(ctx, '#3f7fc4', 1.6); fill(ctx, '#d6f2ff'); } }, { anim: true });

// Neon runs as one continuous tube through joined tiles.
export const neon = (hex) => { const P = pal(hex); return (ctx, e, r, f) => { const k = 0.85 + wave(f) * 0.15; glow(ctx, 16, 16, 27, hex, 0.42 * k); body(ctx, e, P, (c) => { c.fillStyle = mix(P.c, P.dk, 0.6); c.fillRect(0, 0, U, U); bodyPath(c, e, 5, 5); fill(c, P.c); bodyPath(c, e, 8, 4); fill(c, mix(P.c, '#ffffff', 0.5)); c.globalAlpha = 0.75 + 0.25 * k; bodyPath(c, e, 10.5, 3); fill(c, mix(P.c, '#ffffff', 0.86)); c.globalAlpha = 1; }, { noEdge: true, ol: mix(P.dp, '#2a1840', 0.4) }); }; };
def('lamp', (ctx, e, r, f) => { const P = pal('#b9772c'), k = 0.9 + wave(f) * 0.1; glow(ctx, 16, 16, 34, '#ffc84a', 0.55 * k); body(ctx, LONE, P, (c) => { rr(c, 4.6, 4.6, 22.8, 22.8, 5); fill(c, P.ol); rr(c, 6, 6, 20, 20, 4); c.fillStyle = rad(c, 16, 16, 15, ['#fffdf0', '#fff0a0', '#ffbe36', '#f08a1e']); c.fill(); line(c, [9.5, 14, 9.5, 11, 12, 9.5], '#ffffff', 2); c.fillStyle = P.ol; c.fillRect(15.1, 5, 1.8, 22); c.fillRect(5, 15.1, 22, 1.8); el(c, 16, 16, 4.6); fill(c, P.ol); el(c, 16, 16, 3.2); fill(c, '#fff6c4'); for (const [x, y] of [[4.4, 4.4], [27.6, 4.4], [4.4, 27.6], [27.6, 27.6]]) { el(c, x, y, 1.3); fill(c, P.hi); } }); }, { anim: true });

// --- liquids ----------------------------------------------------------------
const surf = (x, f, a, n = 1) => a * Math.sin(TAU * (x / U * n + f));
def('water', (ctx, e, r, f) => {
  const open = e.n !== 2; ctx.save(); ctx.beginPath(); ctx.rect(0, open ? -4 : 0, U, U + 4); ctx.clip();
  const top = (b, a, ph, col) => { ctx.beginPath(); ctx.moveTo(0, U); for (let x = 0; x <= U; x += 2) ctx.lineTo(x, open ? b + surf(x, f * ph, a) : 0); ctx.lineTo(U, U); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); };
  if (open) top(3.6, 1.6, -1, 'rgba(120,214,255,0.55)');
  top(5.6, 1.5, 1, 'rgba(38,142,238,0.74)');
  for (const [x, y, w, o] of [[3 + r() * 6, 12 + r() * 3, 9, r()], [17 + r() * 5, 18 + r() * 4, 8, r()], [4 + r() * 12, 26 + r() * 2, 7, r()]].slice(0, 1 + Math.floor(r() * 2.6))) { const s = wave(f, o) * 1.6; curve(ctx, `M${x + s} ${y}q${w / 4} -2 ${w / 2} 0t${w / 2} 0`, 'rgba(170,230,255,0.6)', 1.5); }
  const b = (f + r()) % 1, bx = 5 + r() * 22; if (r() < 0.45) { el(ctx, bx, 29 - b * 20, 1.5); stroke(ctx, `rgba(235,250,255,${0.8 * (1 - b)})`, 0.9); }
  if (open) { ctx.beginPath(); for (let x = -1; x <= U + 1; x += 1.5) ctx.lineTo(x, 5.6 + surf(x, f, 1.5)); stroke(ctx, 'rgba(240,252,255,0.95)', 1.9); }
  ctx.restore();
}, { anim: true });
def('lava', (ctx, e, r, f) => {
  const open = e.n !== 2; if (open) { ctx.save(); ctx.fillStyle = lin(ctx, 0, -13, 0, 5, ['rgba(255,150,40,0)', 'rgba(255,140,30,0.6)']); ctx.fillRect(0, -13, U, 18); ctx.restore(); }
  ctx.save(); ctx.beginPath(); ctx.rect(0, open ? -4 : 0, U, U + 4); ctx.clip(); ctx.beginPath(); ctx.moveTo(0, U); for (let x = 0; x <= U; x += 2) ctx.lineTo(x, open ? 4 + surf(x, f, 1.3) : 0); ctx.lineTo(U, U); ctx.closePath(); ctx.fillStyle = '#f4511e'; ctx.fill(); ctx.clip();
  for (const [X, Y, w, h] of [[8, 12, 6, 3.4], [22, 19, 7, 4], [10, 26, 5.6, 2.8]]) { const x = X + r() * 5 - 2.5, y = Y + r() * 3 - 1.5, s = wave(f, x / 32) * 1.2; el(ctx, x + s, y, w, h); fill(ctx, '#ff8a1f'); el(ctx, x + s, y - 0.4, w * 0.68, h * 0.6); fill(ctx, '#ffc93a'); el(ctx, x + s - 1, y - 0.8, w * 0.34, h * 0.26); fill(ctx, '#fff3a8'); }
  for (const [X, y, w] of [[20, 9.5, 4.4], [7, 19.5, 3.8], [19, 28, 4.6]]) { const x = X + r() * 6 - 3; if (r() < 0.3) continue; rr(ctx, x - w + wave(f, y / 32), y - 1.5, w * 2, 3.2, 1.5); fill(ctx, '#a32414'); }
  if (open) { ctx.beginPath(); for (let x = -1; x <= U + 1; x += 1.5) ctx.lineTo(x, 4.4 + surf(x, f, 1.3)); stroke(ctx, '#ffe97a', 2.6); }
  ctx.restore(); if (open) { const b = f; if (b < 0.6) { el(ctx, 13, 4 - b * 4, 2.6 * Math.sin(b / 0.6 * Math.PI) + 0.1); fill(ctx, '#ffb22e'); stroke(ctx, '#fff0a0', 0.8); } }
}, { anim: true });

// --- ores -------------------------------------------------------------------
function shardlet(ctx, x, y, s, a, P) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s); poly(ctx, [0, -4.4, 2.9, -1.4, 2, 3.6, -2, 3.6, -2.9, -1.4]); stroke(ctx, P.ol, 2.6); fill(ctx, P.c); poly(ctx, [0, -4.4, -2.9, -1.4, -2, 3.6, 0, 3.6, 0, -0.6]); fill(ctx, P.lt); poly(ctx, [0, -4.4, 2.9, -1.4, 0, -0.6, -2.9, -1.4]); fill(ctx, P.hi); ctx.restore(); }
// lump: round lumps in place of shards. flecks: colours that glint in them
const ore = (hex, lump, flecks) => { const G = pal(hex); return (ctx, e, r, f) => body(ctx, e, pal('#8f93a6'), (c) => { stoneFace(c, r, pal('#8f93a6')); const spots = [[9, 10], [22, 20], [23.5, 7.5], [9, 24]]; const n = 3 + Math.floor(r() * 2); for (let i = 0; i < n; i++) { const [x, y] = spots[i], X = x + r() * 2 - 1, Y = y + r() * 2 - 1, s = i < 2 ? 1.15 : 0.85; if (lump) { for (const [dx, dy, q] of [[-2.2, 0.8, 2.9], [2.4, 0.4, 2.6], [0, -1.6, 2.7]]) { el(c, X + dx * s, Y + dy * s, (q + 1.2) * s); fill(c, G.ol); } for (const [dx, dy, q] of [[-2.2, 0.8, 2.9], [2.4, 0.4, 2.6], [0, -1.6, 2.7]]) { el(c, X + dx * s, Y + dy * s, q * s); fill(c, G.c); el(c, X + (dx - 0.8) * s, Y + (dy - 0.9) * s, q * 0.42 * s); fill(c, G.hi); } if (flecks) [[-2.6, 1.2], [2.6, 0.2], [0, -2], [0.4, 1.6]].forEach(([dx, dy], k) => { el(c, X + dx * s, Y + dy * s, 1.15 * s); fill(c, flecks[(k + i) % flecks.length]); }); } else { shardlet(c, X - 2.6 * s, Y + 0.8, s * 0.72, -0.55, G); shardlet(c, X + 2.6 * s, Y + 1, s * 0.66, 0.55, G); shardlet(c, X, Y, s, 0.05, G); } } spark(c, 9.5, 6.5, 4 * Math.max(0, wave(f, r())), '#ffffff'); }); };
def('gemrock', (ctx, e, r, f) => { const P = pal('#5c5876'); body(ctx, e, P, (c) => { stoneFace(c, r, P); const C = ['#f0405e', '#ffc72e', '#38cf66', '#45a8ff', '#b867f5']; [[8, 9], [22, 7], [16, 17], [7, 25], [25, 24]].forEach(([x, y], i) => shardlet(c, x, y, i === 2 ? 1.35 : 1, (i - 2) * 0.25, pal(C[i]))); spark(c, 18, 12, 5 * Math.max(0, wave(f)), '#ffffff'); spark(c, 7, 22, 4 * Math.max(0, wave(f, 0.5)), '#ffffff'); }); }, { anim: true });

// --- nature and furniture ----------------------------------------------------
def('nat_hay', (ctx, e, r) => { const P = pal('#f0c53a'), B = pal('#c4472c'); body(ctx, LONE, P, (c) => { for (let i = 0; i < 26; i++) { const x = r() * 30, y = r() * 31; line(c, [x, y, x + 3.4 + r() * 3, y + r() * 2 - 1], i % 3 ? P.dk : P.hi, 1.1); } for (const x of [7, 21]) { c.fillStyle = B.ol; c.fillRect(x - 1, 0, 6, U); c.fillStyle = B.c; c.fillRect(x, 0, 4, U); c.fillStyle = B.lt; c.fillRect(x, 0, 1.3, U); } }); for (const [x, y, dx, dy] of [[3, 2, -2, -4], [15, 2, 1.5, -4.5], [29, 3, 3, -3], [30, 24, 3, 2]]) line(ctx, [x, y, x + dx, y + dy], P.dk, 1.4); }, { object: true });
def('nat_cactus', (ctx, e, r) => {
  const P = pal('#3fb050'), up = e.n === 2, dn = e.s === 2; const b = { ...LONE, n: e.n === 2 ? 2 : 0, s: e.s === 2 ? 2 : 0 };
  ctx.save(); ctx.translate(4, 0); ctx.scale(0.75, 1); body(ctx, b, P, (c) => { for (const x of [7.5, 16, 24.5]) { c.fillStyle = P.dk; c.fillRect(x - 1.4, up ? 0 : 5, 2.8, U); c.fillStyle = P.lt; c.fillRect(x + 1.4, up ? 0 : 5, 1.6, U); } }, { r: 11 }); ctx.restore();
  for (const [x, y] of [[4, 9], [4, 21], [28, 13], [28, 25], [13, 12], [19.4, 20], [12.6, 27]]) { line(ctx, [x - 1.6, y - 1.2, x + 1.6, y + 1.2], '#fff6d0', 0.9); line(ctx, [x - 1.6, y + 1.2, x + 1.6, y - 1.2], '#fff6d0', 0.9); }
  if (!up) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - 1.57; el(ctx, 16 + Math.cos(a) * 3, 0.5 + Math.sin(a) * 2.2, 2.9, 2.4); fill(ctx, '#7a1c4c'); } for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - 1.57; el(ctx, 16 + Math.cos(a) * 2.8, 0.3 + Math.sin(a) * 2, 2, 1.6); fill(ctx, '#ff7ab8'); } el(ctx, 16, 0.4, 1.4); fill(ctx, '#ffe052'); }
}, { tall: true });
def('nat_pumpkin', (ctx) => { const P = pal('#fb8c22'), S = pal('#5f9a34'); cel(ctx, 'M13.5 6C13 2 14 -1 18 -3L21 -1C18.5 1 18.5 3 19 6Z', S, { w: 1.8 }); const p = 'M16 4C22 2.5 32 5 32 17S25 31 16 31S0 29 0 17S10 2.5 16 4Z'; ctx.save(); ctx.translate(1, 0.6); ctx.scale(0.94, 0.95); cel(ctx, p, P, { w: 1.9, sh: [-2, -4], li: [2, 3.5], in: (c) => { for (const d of ['M9 3C4 9 4 25 9 32', 'M23 3C28 9 28 25 23 32', 'M16 3V32']) curve(c, d, P.dk, 1.8); curve(c, 'M5.5 11Q6 7.5 9 6', '#fff0b0', 2); } }); for (const x of [10.5, 21.5]) { poly(ctx, [x - 3.4, 17, x, 11.5, x + 3.4, 17]); stroke(ctx, P.ol, 1.4); fill(ctx, '#ffe34a'); } const m = new Path2D('M6.5 20.5L10 22L12.5 20.8L16 22.4L19.5 20.8L22 22L25.5 20.5C24 26.5 20 28 16 28S8 26.5 6.5 20.5Z'); ctx.strokeStyle = P.ol; ctx.lineWidth = 2; ctx.stroke(m); ctx.fillStyle = '#ffe34a'; ctx.fill(m); ctx.restore(); }, { object: true, tall: true });
def('nat_melon', (ctx) => { const P = pal('#5fc042'); body(ctx, LONE, P, (c) => { for (const x of [5, 13, 21, 29]) { curve(c, `M${x} -1q3 4 0 8.5t0 8.5t0 8.5t0 9`, '#2c7a34', 3.6); } curve(c, 'M8.6 5Q6 9 7.4 14', P.hi, 2.2); }, { r: 11 }); }, { object: true });
def('nat_mushroomblock', (ctx, e, r) => { const P = pal('#e4553f'); body(ctx, e, P, (c) => { for (const [x, y, q] of [[8, 9, 4.6], [22.5, 13, 5.4], [10, 24, 4], [25, 26.5, 3]]) { el(c, x + r() - 0.5, y + 0.9, q, q * 0.88); fill(c, P.dp); el(c, x, y, q, q * 0.88); fill(c, '#fff2dc'); el(c, x - q * 0.2, y - q * 0.25, q * 0.55, q * 0.4); fill(c, '#ffffff'); } }, { r: 11 }); });
def('nat_bone', mat('#f0e8d2', (c, e, r, f, P) => { c.fillStyle = P.dp; c.fillRect(0, 0, U, U); for (let i = 0; i < 2; i++) { const x = i * 16; for (const p of [E(x + 5, 4.6, 4.2), E(x + 11, 4.6, 4.2), E(x + 5, 27.4, 4.2), E(x + 11, 27.4, 4.2)]) { c.fillStyle = P.c; c.fill(new Path2D(p)); } c.fillStyle = P.c; c.fillRect(x + 3.6, 4, 8.8, 24); c.fillStyle = P.dk; c.fillRect(x + 10, 8, 2.4, 16); c.fillStyle = '#ffffff'; c.fillRect(x + 4.8, 6, 1.7, 18); el(c, x + 4.6, 3.4, 1.6, 1); c.fill(); } }));
def('nat_coral', (ctx, e, r, f) => { const P = pal('#ff6f94'); body(ctx, e, P, (c) => { for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const X = 5.5 + x * 10.5 + (y % 2 ? 2 : -1) + r() * 2, Y = 5.5 + y * 10.5 + r() * 2; el(c, X, Y + 0.8, 4.2, 3.9); fill(c, P.dk); el(c, X, Y, 3.9, 3.5); fill(c, P.lt); el(c, X, Y, 1.7, 1.5); fill(c, P.dp); el(c, X - 1.4, Y - 1.6, 1.1, 0.7); fill(c, P.hi); } }, { r: 9 }); if (e.n === 0) { const s = wave(f, r()) * 1; for (const x of [7, 16, 25]) { curve(ctx, `M${x} 2Q${x + s} -2 ${x + s * 1.4} -5`, P.ol, 5.2); curve(ctx, `M${x} 2Q${x + s} -2 ${x + s * 1.4} -5`, P.c, 2.6); el(ctx, x + s * 1.4, -5.2, 1.4); fill(ctx, P.hi); } } }, { anim: true, tall: true });
def('nat_sponge', mat('#f5da45', (c, e, r, f, P) => { for (const [x, y, q] of [[7, 8, 3.2], [18, 6, 2.2], [26, 11, 3], [13, 17, 3.6], [24, 22, 3.8], [6, 24, 2.8], [15, 27, 2]]) { el(c, x, y, q, q * 0.9); fill(c, P.dp); el(c, x + 0.4, y + 0.9, q * 0.82, q * 0.65); fill(c, P.dk); } line(c, [6, 4.6, 11, 4.2], P.hi, 1.6); }, { r: 8 }));
def('nat_crate', (ctx) => { const P = pal('#cf8f48'); body(ctx, LONE, P, (c) => { c.fillStyle = P.dk; c.fillRect(0, 0, U, U); for (let i = 0; i < 4; i++) { c.fillStyle = P.dp; c.fillRect(6 + i * 5.2 + 4.2, 5, 1, 22); } const beam = (pts) => { poly(c, pts); stroke(c, P.ol, 2); fill(c, P.c); }; beam([4, 23.5, 23.5, 4, 28, 8.5, 8.5, 28]); line(c, [6.4, 23.4, 23.4, 6.4], P.hi, 1); for (const q of [[1.5, 1.5, 29, 6], [1.5, 24.5, 29, 6], [1.5, 1.5, 6, 29], [24.5, 1.5, 6, 29]]) { rr(c, ...q, 1.6); stroke(c, P.ol, 1.6); fill(c, P.c); } c.fillStyle = P.hi; c.fillRect(3, 2.6, 26, 1.3); c.fillRect(2.6, 8, 1.3, 16); for (const [x, y] of [[4.6, 4.6], [27.4, 4.6], [4.6, 27.4], [27.4, 27.4]]) { el(c, x, y, 1.5); fill(c, P.ol); el(c, x - 0.3, y - 0.4, 0.9); fill(c, '#e6ebf5'); } }, { r: 3 }); }, { object: true });
def('nat_barrel', (ctx) => { const P = pal('#b8713a'), M = pal('#8c93a8'); const p = 'M5 1H27C30.5 7 31 11 31 16S30.5 25 27 31H5C1.5 25 1 21 1 16S1.5 7 5 1Z'; cel(ctx, p, P, { w: 1.2, sh: [-3, 0], li: [2.4, 0], in: (c) => { for (const x of [9, 16, 23]) curve(c, `M${x} 0Q${x + (x - 16) * 0.28} 16 ${x} 32`, P.dp, 1.4); } }); ctx.save(); ctx.clip(new Path2D(p)); for (const y of [5, 21.5]) { ctx.fillStyle = M.ol; ctx.fillRect(0, y - 1, U, 7); ctx.fillStyle = M.c; ctx.fillRect(0, y, U, 5); ctx.fillStyle = M.hi; ctx.fillRect(0, y, U, 1.5); ctx.fillStyle = M.dk; ctx.fillRect(24, y + 1.5, 9, 3.5); } ctx.restore(); }, { object: true });
def('nat_bookshelf', (ctx, e, r) => { const P = pal('#b5733c'), C = ['#e64c3c', '#3f7fe8', '#4fbf4a', '#f7c531', '#a455e0', '#f3ead6', '#2fb5b0']; body(ctx, LONE, P, (c) => { for (const y of [3.4, 17.4]) { rr(c, 3, y, 26, 11.8, 1); fill(c, P.ol); let x = 4; while (x < 27) { const w = 2.8 + r() * 1.8, h = 7.6 + r() * 3, Q = pal(C[Math.floor(r() * C.length)]); if (x + w > 28.2) break; c.fillStyle = Q.c; c.fillRect(x, y + 11.6 - h, w, h); c.fillStyle = Q.hi; c.fillRect(x, y + 11.6 - h, 0.9, h); c.fillStyle = Q.dp; c.fillRect(x + w - 0.7, y + 11.6 - h, 0.7, h); c.fillStyle = Q.hi; c.fillRect(x, y + 13.4 - h, w, 1.1); x += w + 0.35; } } }, { r: 3 }); }, { object: true });

def('cloud', (ctx, e, r) => { const P = { ...pal('#f4faff'), hi: '#ffffff', dk: '#c5dcf8' }; puffs(ctx, e, P, r, { bump: 7.2, out: 2, ol: '#8fb4e6', in: (c) => { for (let i = 0; i < 2; i++) { const x = 9 + i * 13 + r() * 3, y = 14 + r() * 8; el(c, x, y + 1.6, 5.4, 3.4); fill(c, '#d6e7fb'); el(c, x, y, 5.4, 3.2); fill(c, '#ffffff'); } } }); }, { tall: true });
def('slime', (ctx, e, r, f) => { const P = pal('#5fdc58'); body(ctx, e, P, (c) => { c.fillStyle = 'rgba(95,225,90,0.74)'; c.fillRect(0, 0, U, U); const s = wave(f) * 0.8; rr(c, 8 - s, 9 + s, 16 + 2 * s, 15 - s, 6); fill(c, 'rgba(40,160,70,0.55)'); el(c, 13, 14 + s, 1.5, 2.2); fill(c, '#1d5c33'); el(c, 19.5, 14 + s, 1.5, 2.2); fill(c, '#1d5c33'); el(c, 12.6, 13.1 + s, 0.6); fill(c, '#fff'); el(c, 19.1, 13.1 + s, 0.6); fill(c, '#fff'); curve(c, `M13.5 ${18.6 + s}q2.8 2.4 5.6 0`, '#1d5c33', 1.3); el(c, 26, 26 - f * 6, 1.4); fill(c, 'rgba(230,255,220,0.7)'); el(c, 6, 27, 1); fill(c, 'rgba(230,255,220,0.7)'); }, { clear: true, r: 9, ol: '#1f7a3c' }); gloss(ctx, e, 0.9); }, { anim: true });

def('deco_tnt', (ctx, e, r, f) => { const P = pal('#ee3f33'); curve(ctx, 'M16 3Q16 -3 21 -4', '#3a2a2a', 3); curve(ctx, 'M16 3Q16 -3 21 -4', '#d9c9a8', 1.3); const k = 0.75 + 0.35 * Math.abs(wave(f * 2)); glow(ctx, 21.5, -4.5, 7, '#ffb020', 0.8); spark(ctx, 21.5, -4.5, 5 * k, '#ffd23a'); spark(ctx, 21.5, -4.5, 2.6 * k, '#ffffff'); body(ctx, LONE, P, (c) => { for (let i = 0; i < 4; i++) { const x = i * 7.6 + 1; c.fillStyle = P.dp; c.fillRect(x + 6, 0, 1.6, U); c.fillStyle = P.hi; c.fillRect(x + 1.4, 0, 1.4, U); } c.fillStyle = P.ol; c.fillRect(0, 9.4, U, 13.4); c.fillStyle = '#fff6e4'; c.fillRect(0, 10.6, U, 11); c.fillStyle = '#e2d2bc'; c.fillRect(0, 19.6, U, 2); const t = '#33202c'; for (const x of [3.6, 21.6]) { c.fillStyle = t; c.fillRect(x, 12.2, 7, 2.3); c.fillRect(x + 2.35, 12.2, 2.3, 7.4); } poly(c, [12.6, 19.6, 12.6, 12.2, 14.8, 12.2, 17.4, 16, 17.4, 12.2, 19.6, 12.2, 19.6, 19.6, 17.4, 19.6, 14.8, 15.8, 14.8, 19.6]); fill(c, t); }, { r: 4 }); }, { object: true, anim: true, tall: true });
def('deco_crystal', (ctx, e, r, f) => { const P = pal('#b45cf8'), B = pal('#6a5c86'); glow(ctx, 16, 14, 24, '#b45cf8', 0.45 + wave(f) * 0.12); const sh = (x, y, s, a) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s); poly(ctx, [-4, 0, -4.4, -13, 0, -20, 4.4, -13, 4, 0]); stroke(ctx, P.ol, 3.4 / s); fill(ctx, P.c); poly(ctx, [-4, 0, -4.4, -13, 0, -20, -0.6, -11.5, -0.6, 0]); fill(ctx, P.lt); poly(ctx, [-4.4, -13, 0, -20, 4.4, -13, -0.6, -11.5]); fill(ctx, P.hi); poly(ctx, [2, 0, 2.2, -12.2, 4.4, -13, 4, 0]); fill(ctx, P.dk); ctx.restore(); }; sh(8, 27, 0.78, -0.42); sh(24.5, 27, 0.82, 0.4); sh(16, 28, 1.22, 0); cel(ctx, 'M1.5 30.5C2 25 6 24 9 26C12 23 20 23 23 26C27 24 30.5 26 30.5 30.5Z', B, { w: 1.7 }); spark(ctx, 12.5, 9, 5 * Math.max(0, wave(f)), '#ffffff'); spark(ctx, 25, 13, 4 * Math.max(0, wave(f, 0.5)), '#ffffff'); }, { object: true, anim: true });
def('deco_glowstone', (ctx, e, r, f) => { const P = pal('#d8962e'), k = 0.9 + wave(f) * 0.12; glow(ctx, 16, 16, 28, '#ffd45a', 0.45 * k); body(ctx, e, P, (c) => { c.fillStyle = P.dp; c.fillRect(0, 0, U, U); for (const [x, y, w, h] of [[2, 2, 12, 11], [16, 2, 14, 8], [2, 15, 9, 15], [13, 12, 17, 10], [13, 24, 10, 6], [25, 24, 5, 6]]) { rr(c, x, y, w, h, 3.6); c.fillStyle = rad(c, x + w * 0.4, y + h * 0.4, Math.max(w, h) * 0.75, ['#fffbe0', '#ffe884', '#f7ae34']); c.fill(); } }); }, { anim: true });

def('bounce', (ctx, e, r, f) => { const P = pal('#ff5fae'), M = pal('#8c93b0'), s = wave(f) * 0.8; rr(ctx, 2, 25.5, 28, 6, 2); stroke(ctx, M.ol, 2.4); fill(ctx, M.c); ctx.fillStyle = M.hi; ctx.fillRect(4, 26.3, 24, 1.3); for (const y of [23, 19.4, 15.8]) { el(ctx, 16, y + s * (23 - y) / 8, 9, 2.6); stroke(ctx, M.ol, 3.8); el(ctx, 16, y + s * (23 - y) / 8, 9, 2.6); stroke(ctx, M.hi, 1.6); } ctx.save(); ctx.translate(0, s); cel(ctx, 'M1.5 10C1.5 3 8 1.5 16 1.5S30.5 3 30.5 10C30.5 14 26 15.5 16 15.5S1.5 14 1.5 10Z', P, { w: 1.7, sh: [0, -3.4], li: [0, 3] }); for (const x of [9, 16, 23]) line(ctx, [x - 2.6, 9.6, x, 6.6, x + 2.6, 9.6], '#ffffff', 1.9); line(ctx, [6, 5.4, 9, 4], '#ffffff', 1.5); ctx.restore(); }, { object: true, anim: true });

// --- locks ------------------------------------------------------------------
function padlock(ctx, hex, o = {}) {
  const P = pal(hex), S = pal(o.shackle || '#c9d0e0'), w = o.w || 11, y = 13;
  const sh = `M${16 - w * 0.62} ${y + 3}V${y - 3}a${w * 0.62} ${w * 0.62} 0 0 1 ${w * 1.24} 0V${y + 3}`;
  curve(ctx, sh, S.ol, 7.6); curve(ctx, sh, S.c, 4.2); ctx.save(); ctx.translate(-0.9, -0.5); curve(ctx, sh, S.hi, 1.3); ctx.restore();
  cel(ctx, R(16 - w, y, w * 2, 17.4, 4.4), P, { w: 1.9, sh: [-2.4, -3.2], li: [2, 2.6], in: (c) => { poly(c, [16 - w + 3, 32, 16 - w + 14, 12, 16 - w + 18, 12, 16 - w + 7, 32]); fill(c, alpha(P.hi, 0.6)); if (o.in) o.in(c, P); } });
  el(ctx, 16, y + 7.4, 3.1); fill(ctx, P.ol); poly(ctx, [14.6, y + 8, 17.4, y + 8, 18.2, y + 13.6, 13.8, y + 13.6]); stroke(ctx, P.ol, 1); fill(ctx, P.ol);
}
def('lock_small', (ctx) => padlock(ctx, '#4fce5c', { w: 9.4 }), { object: true });
def('lock_big', (ctx) => padlock(ctx, '#3f9bff', { w: 12, in: (c, P) => { for (const x of [7.4, 24.6]) for (const y of [16.6, 26.6]) { el(c, x, y, 1.5); fill(c, P.ol); el(c, x - 0.2, y - 0.4, 0.9); fill(c, P.hi); } } }), { object: true });
def('lock_huge', (ctx) => { padlock(ctx, '#b062f6', { w: 14, shackle: '#ffce45', in: (c) => { const G = pal('#ffce45'); c.fillStyle = G.ol; c.fillRect(0, 24.6, U, 6); c.fillStyle = G.c; c.fillRect(0, 25.6, U, 3); c.fillStyle = G.hi; c.fillRect(0, 25.6, U, 1); } }); }, { object: true });
def('worldlock', (ctx, e, r, f) => { const P = pal('#ffc62a'); padlock(ctx, '#ffc62a', { w: 13, shackle: '#ffd964', in: (c) => { c.globalAlpha = 0.9; el(c, 16, 21, 8.4); stroke(c, P.dk, 1.5); curve(c, 'M8 18.6H24M8 24H24', P.dk, 1.2); el(c, 16, 21, 4.4, 8.4); stroke(c, P.dk, 1.2); c.globalAlpha = 1; const x = -14 + f * 74; poly(c, [x, 32, x + 11, 12, x + 16, 12, x + 5, 32]); fill(c, 'rgba(255,255,255,0.7)'); } }); el(ctx, 16, 20.6, 3.3); fill(ctx, P.ol); poly(ctx, [14.5, 21, 17.5, 21, 18.3, 27, 13.7, 27]); fill(ctx, P.ol); spark(ctx, 6, 15, 5.4 * Math.max(0, wave(f, 0.3)), '#ffffff'); }, { object: true, anim: true });
def('diamondlock', (ctx, e, r, f) => {
  const P = pal('#3fd4ff'), S = pal('#e8f4ff'); glow(ctx, 16, 17, 25, '#5fe0ff', 0.5 + wave(f) * 0.15);
  const sh = 'M9.5 15V9a6.5 6.5 0 0 1 13 0V15'; curve(ctx, sh, P.ol, 7.4); curve(ctx, sh, S.c, 4); ctx.save(); ctx.translate(-0.8, -0.5); curve(ctx, sh, '#ffffff', 1.3); ctx.restore();
  const o = [6, 12.5, 26, 12.5, 30.4, 18.4, 16, 31, 1.6, 18.4]; poly(ctx, o); stroke(ctx, P.ol, 3.8); fill(ctx, P.c);
  const fc = (pts, c) => { poly(ctx, pts); fill(ctx, c); }; fc([6, 12.5, 10.5, 18.4, 1.6, 18.4], P.lt); fc([6, 12.5, 16, 12.5, 10.5, 18.4], P.hi); fc([16, 12.5, 21.5, 18.4, 10.5, 18.4], '#ffffff'); fc([16, 12.5, 26, 12.5, 21.5, 18.4], P.lt); fc([26, 12.5, 30.4, 18.4, 21.5, 18.4], P.c); fc([1.6, 18.4, 10.5, 18.4, 16, 31], P.lt); fc([10.5, 18.4, 21.5, 18.4, 16, 31], mix(P.c, P.lt, 0.35)); fc([21.5, 18.4, 30.4, 18.4, 16, 31], P.dk);
  el(ctx, 16, 19.6, 2.5); fill(ctx, P.ol); poly(ctx, [14.9, 20, 17.1, 20, 17.7, 24.6, 14.3, 24.6]); fill(ctx, P.ol); spark(ctx, 7, 14, 6 * Math.max(0, wave(f)), '#ffffff'); spark(ctx, 25, 23, 5 * Math.max(0, wave(f, 0.5)), '#ffffff'); spark(ctx, 23, 7, 4 * Math.max(0, wave(f, 0.25)), '#ffffff');
}, { object: true, anim: true });

// --- doors, signs, mechanisms ------------------------------------------------
def('door', (ctx) => { const F = pal('#8a5230'), P = pal('#c97c3c'), G = pal('#ffc93a'); cel(ctx, 'M3 31V9C3 3 9 0.8 16 0.8S29 3 29 9V31Z', F, { w: 1.4 }); cel(ctx, 'M6.4 31V10C6.4 6 11 4.2 16 4.2S25.6 6 25.6 10V31Z', P, { w: 1.1, sh: [-1.6, 0], li: [1.5, 1.8], in: (c) => { for (const x of [12.6, 19.2]) { c.fillStyle = P.dp; c.fillRect(x, 4, 1.2, 28); } } }); el(ctx, 16, 11.4, 5.2, 4.4); fill(ctx, P.ol); el(ctx, 16, 11.4, 4, 3.2); fill(ctx, '#8fdcff'); line(ctx, [13.8, 12.2, 16.4, 9.6], '#ffffff', 1.4); ctx.fillStyle = P.ol; ctx.fillRect(15.4, 7, 1.2, 9); for (const y of [18.4, 26]) { ctx.fillStyle = pal('#6b7188').ol; ctx.fillRect(6, y - 0.8, 10.6, 3.6); ctx.fillStyle = '#9ba3ba'; ctx.fillRect(6, y, 9.8, 2); el(ctx, 9, y + 0.9, 0.7); fill(ctx, '#e6ebf5'); el(ctx, 13.6, y + 0.9, 0.7); fill(ctx, '#e6ebf5'); } el(ctx, 22, 21.8, 2.5); fill(ctx, G.ol); el(ctx, 22, 21.4, 1.8); fill(ctx, G.c); el(ctx, 21.4, 20.8, 0.7); fill(ctx, '#ffffff'); }, { object: true });
def('maindoor', (ctx, e, r, f) => { const F = pal('#cfd8ea'), P = pal('#f5f8ff'); cel(ctx, 'M2.4 31V4.5C2.4 2 4 1 6 1H26C28 1 29.6 2 29.6 4.5V31Z', F, { w: 1.4 }); const k = 0.75 + wave(f) * 0.25; glow(ctx, 16, 7, 15, '#40ff80', 0.45 * k); rr(ctx, 5.4, 3, 21.2, 8.6, 2); fill(ctx, '#0f4f34'); rr(ctx, 6.4, 4, 19.2, 6.6, 1.4); fill(ctx, '#1fb562'); ctx.fillStyle = '#eafff0'; const T = (x, y, w, h) => ctx.fillRect(x, y, w, h); T(7.7, 5.2, 1.2, 4.2); T(7.7, 5.2, 3.1, 1.1); T(7.7, 6.8, 2.6, 1); T(7.7, 8.4, 3.1, 1.1); line(ctx, [12.4, 5.7, 15, 8.9], '#eafff0', 1.2); line(ctx, [15, 5.7, 12.4, 8.9], '#eafff0', 1.2); T(17, 5.2, 1.2, 4.3); T(19.7, 5.2, 4.2, 1.1); T(21.2, 5.2, 1.2, 4.3); cel(ctx, R(6.6, 13.4, 18.8, 19, 1.4), P, { w: 1.2, sh: [-1.6, 0], dk: '#c5d2ea' }); for (const y of [16, 23.4]) { rr(ctx, 9.4, y, 10.4, 5.4, 1); stroke(ctx, '#aebcd8', 1.3); fill(ctx, '#e4ecfb'); } el(ctx, 22.6, 23, 2); fill(ctx, '#7a5410'); el(ctx, 22.6, 22.7, 1.4); fill(ctx, '#ffc93a'); }, { object: true, anim: true });
def('sign', (ctx) => { const P = pal('#dba157'), Q = pal('#8a5a34'); cel(ctx, R(13.6, 17, 4.8, 15, 1), Q, { w: 1.6 }); cel(ctx, 'M3 3.5L15 2.4L29 3.4C30.5 3.5 30.6 5 30.4 6L30.8 18C30.8 19.6 30 20.2 28.6 20.2L16 21L3.4 20C1.8 19.8 1.4 19 1.5 17.6L1.8 5.4C1.8 4 2.2 3.6 3 3.5Z', P, { w: 1.7, sh: [0, -2.8], li: [1.5, 2] }); for (const [x0, y, x1] of [[6.6, 8, 24], [6.6, 12, 26], [6.6, 16, 18]]) curve(ctx, `M${x0} ${y}q2.4 -1.4 4.8 0t4.8 0${x1 > 20 ? 't4.8 0' : ''}`, P.ol, 1.6); for (const [x, y] of [[4.2, 5.8], [27.8, 5.8]]) { el(ctx, x, y, 1.1); fill(ctx, P.ol); } }, { object: true });
// an arrow of lights on a post, running the way it points
const arrowSign = (turn) => (ctx, e, r, f) => {
  const P = pal('#ffc62a'), Q = pal('#5b6a94'), run = (f * 2) % 1;
  if (turn !== 1) cel(ctx, R(13.8, 24, 4.4, 8, 1), Q, { w: 1.5 });
  ctx.save(); ctx.translate(16, turn % 2 ? 15.4 : 14); ctx.rotate(turn * Math.PI / 2); glow(ctx, 0, 0, 23, '#ffb52e', 0.4 + wave(f) * 0.1);
  cel(ctx, 'M-13.4 -5.4H0V-12L14 0L0 12V5.4H-13.4Z', P, { w: 1.9, sh: turn === 0 ? [0, -2.6] : [-1.6, -1.6], li: [1.4, 1.6] });
  for (let i = 0; i < 3; i++) { const x = -9.6 + i * 6.4, on = Math.max(0, 1 - Math.abs(((run * 3 - i + 4.5) % 3) - 1.5)); poly(ctx, [x - 2, -3.4, x + 1.8, 0, x - 2, 3.4], false); stroke(ctx, P.dp, 3); stroke(ctx, mix('#fff0b8', '#ffffff', on), 1.3 + on); }
  ctx.restore();
};
['right', 'down', 'left', 'up'].forEach((way, turn) => def('arrow_' + way, arrowSign(turn), { object: true, anim: true }));
function spikeBase(ctx, e, hex) { const B = pal(hex); const x0 = e.w === 2 ? 0 : 0.8, x1 = e.e === 2 ? U : U - 0.8; ctx.fillStyle = B.ol; rr(ctx, x0, 23.6, x1 - x0, 8.4, e.w === 2 || e.e === 2 ? 0 : 2.6); ctx.fill(); ctx.fillStyle = B.c; ctx.fillRect(x0 + (e.w === 2 ? 0 : 1.6), 25.2, x1 - x0 - (e.w === 2 ? 0 : 1.6) - (e.e === 2 ? 0 : 1.6), 5.2); ctx.fillStyle = B.hi; ctx.fillRect(x0 + (e.w === 2 ? 0 : 1.6), 25.2, x1 - x0 - (e.w === 2 ? 0 : 1.6) - (e.e === 2 ? 0 : 1.6), 1.3); for (const x of [6, 16, 26]) { el(ctx, x, 28.4, 1.1); fill(ctx, B.ol); } }
const spikeTile = (hex, base, death) => (ctx, e, r, f) => { const M = pal(hex); if (death) glow(ctx, 16, 15, 23, '#ff2b4a', 0.42 + wave(f) * 0.16); ctx.save(); ctx.beginPath(); ctx.rect(0, -6, U, 40); ctx.clip(); for (const [x, h, w] of [[9.4, 16, 4], [22.6, 16, 4], [4, 20, 4.2], [16, 23, 4.8], [28, 20, 4.2]]) { const t = 26 - h; poly(ctx, [x - w, 27, x, t, x + w, 27]); stroke(ctx, M.ol, 3.2); fill(ctx, M.c); poly(ctx, [x - w, 27, x, t, x - w * 0.1, 27]); fill(ctx, M.hi); poly(ctx, [x + w * 0.35, 27, x, t, x + w, 27]); fill(ctx, M.dk); if (death) { poly(ctx, [x - 1.7, t + 8, x, t, x + 1.7, t + 8]); fill(ctx, '#ffe0e4'); } } ctx.restore(); spikeBase(ctx, e, base); };
def('spikes', spikeTile('#b9c3d8', '#5b6178')); def('deathspikes', spikeTile('#ee2f4c', '#3c2438', true), { anim: true });
def('checkpoint', (ctx, e, r, f) => { const P = pal('#38d468'), M = pal('#c3cbdc'), B = pal('#7b839c'); cel(ctx, 'M3 31.4C3 28 5 26.6 9 26.6S15 28 15 31.4Z', B, { w: 1.5 }); curve(ctx, 'M9 28V3', M.ol, 5); curve(ctx, 'M9 28V3', M.c, 2.4); curve(ctx, 'M8.4 27V4', '#ffffff', 0.9); const a = wave(f) * 1.8, b = wave(f, 0.3) * 1.8; cel(ctx, `M10.4 3.6Q16 ${2 + a} 20 ${4.4 + a}T30.4 ${4.6 + b}L28 ${10.6 + b}L30.4 ${16.8 + b}Q25 ${18 - a} 20 ${16.4 + a}T10.4 16.4Z`, P, { w: 1.7, sh: [0, -3], li: [0, 2.4], in: (c) => { spark(c, 19, 10.4 + a * 0.6, 5.6, '#ffffff'); } }); el(ctx, 9, 2, 2.7); fill(ctx, '#7a5410'); el(ctx, 9, 1.8, 1.8); fill(ctx, '#ffd23a'); }, { object: true, anim: true });
def('platform', (ctx, e) => { const P = pal('#d2914a'), M = pal('#8c93a8'), l = e.w === 2 ? 0 : 1, rgt = e.e === 2 ? U : U - 1; cel(ctx, 'M11 8H21L17.6 14.4H14.4Z', M, { w: 1.6, sh: [0, -2] }); ctx.fillStyle = P.ol; ctx.fillRect(l, 0, rgt - l, 11); const a = l ? l + 1.7 : 0, b = rgt < U ? rgt - 1.7 : U; ctx.fillStyle = P.c; ctx.fillRect(a, 1.7, b - a, 7.6); ctx.fillStyle = P.hi; ctx.fillRect(a, 1.7, b - a, 1.8); ctx.fillStyle = P.dk; ctx.fillRect(a, 7, b - a, 2.3); for (const x of [10.6, 21.4]) { ctx.fillStyle = P.ol; ctx.fillRect(x - 0.6, 1.7, 1.2, 7.6); } for (const x of [6, 16, 26]) { el(ctx, x, 5.4, 1.1); fill(ctx, P.dp); el(ctx, x - 0.3, 5, 0.5); fill(ctx, P.hi); } });
def('portal', (ctx, e, r, f) => { const S = pal('#7c7898'); glow(ctx, 16, 16, 27, '#a45cff', 0.55); el(ctx, 16, 16, 15.4); fill(ctx, S.ol); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; ctx.beginPath(); ctx.arc(16, 16, 13.9, a + 0.06, a + TAU / 9 - 0.06); ctx.arc(16, 16, 10.4, a + TAU / 9 - 0.06, a + 0.06, true); ctx.closePath(); fill(ctx, i % 3 ? S.c : S.lt); } el(ctx, 16, 16, 10); ctx.fillStyle = rad(ctx, 16, 16, 10, ['#ffffff', '#f0b8ff', '#a84dff', '#4c1aa0']); ctx.fill(); ctx.save(); el(ctx, 16, 16, 10); ctx.clip(); ctx.translate(16, 16); ctx.rotate(f * TAU / 3); for (let k = 0; k < 3; k++) { ctx.rotate(TAU / 3); curve(ctx, 'M1 0C4 -5 9 -3 10 3', 'rgba(255,235,255,0.85)', 1.9); curve(ctx, 'M0 2C2 -1 6 0 7 5', 'rgba(90,30,190,0.6)', 1.7); } ctx.restore(); for (let i = 0; i < 3; i++) { const a = (i / 3 - f / 3) * TAU, k = 0.5 + 0.5 * wave(f, i / 3); spark(ctx, 16 + Math.cos(a) * 12, 16 + Math.sin(a) * 12, 3.4 * k, '#ffffff'); } }, { object: true, anim: true });
def('gate', (ctx, e, r, f) => { const M = pal('#6f86b8'); ctx.fillStyle = `rgba(70,205,255,${0.24 + wave(f) * 0.06})`; ctx.fillRect(6, 3, 20, 28); for (let i = 0; i < 4; i++) { const y = ((i / 4 + f / 4) % 1) * 28 + 3; ctx.fillStyle = `rgba(190,244,255,${0.75 - i * 0.05})`; ctx.fillRect(6, y, 20, 1.7); } for (const x of [10.6, 16, 21.4]) { line(ctx, [x, 4, x, 31], 'rgba(130,230,255,0.75)', 2.2); line(ctx, [x, 4, x, 31], '#ffffff', 0.8); } for (const x of [0.9, 25.1]) { cel(ctx, R(x, 1, 6, 31, 2), M, { w: 0.9, sh: [-1.6, 0], li: [1.3, 0] }); for (const y of [7, 16, 25]) { el(ctx, x + 3, y, 1.7); fill(ctx, M.ol); el(ctx, x + 3, y, 1.1); fill(ctx, '#7df3ff'); } } cel(ctx, R(0.9, 0.9, 30.2, 5, 2), M, { w: 0.9, sh: [0, -1.6], li: [0, 1.4] }); }, { object: true, anim: true });

// --- generated families (concrete, wool, stained glass, neon, ores ...) -----
const FAMILY = { solid: concrete, stone, brick: brickwork, plank: planks, glass, glow: neon, ore, sparkle: metal };
const VIVID = { concrete_brown: '#8f5630', concrete_blue: '#3355d8', concrete_green: '#4f9a2e', concrete_red: '#d23232', concrete_purple: '#8a38cc', concrete_black: '#262938' };
const LUMPS = { ore_coal: ['#34343f', true], ore_lapis: ['#2a52c0', true, ['#ffd24a']], ore_opal: ['#2b2546', true, ['#4fe3ff', '#ff5fae', '#7dff8a', '#ffc93a']] };
for (const b of BLOCKS) {
  if (!b || !b.gen) continue; const t = b.tiles.all; if (ART[t]) continue;
  const c = VIVID[t] || b.gen.color; let fam = FAMILY[b.gen.type];
  if (t.startsWith('wool2_')) fam = wool; if (LUMPS[t]) { def(t, ore(...LUMPS[t]), { anim: t !== 'ore_coal' }); continue; } if (t === 'metal_amethystb') fam = jewel;
  def(t, fam(c), { anim: ['glow', 'ore', 'sparkle'].includes(b.gen.type) });
}

// --- which blocks flow into each other ---------------------------------------
const SOIL = new Set(['grass_side', 'grass_top', 'dirt']);
for (const n of ['mossy', 'nat_mud', 'nat_podzol', 'snow', 'ice', 'nat_hay', 'deco_crystal']) TALL.add(n);
export function joinKey(name) { return OBJECTS.has(name) ? null : SOIL.has(name) ? 'soil' : name === 'flora_lily' ? 'water' : name; }
export function paintBlock(ctx, name, e, r, f = 0) { (ART[name] || ART.dirt)(ctx, e, r, f); }
