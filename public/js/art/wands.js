// Icons of the wands (shared/wands.js), and what a spell looks like on a player.
import { pal, alpha, poly, el, fill, stroke, line, curve, lin, cel, E, R, spark, glow } from './core.js';
import { ICONS } from './items.js';
import { drawMob } from './mobs.js';

const TAU = Math.PI * 2, GOLD = pal('#ffc93a'), S = { w: 1.6, sh: [-1.4, -1.8], li: [1.2, 1.6] };
const flame = (h) => `M${-h * 0.4} 0C${-h * 0.6} ${-h * 0.45} ${-h * 0.1} ${-h * 0.5} 0 ${-h}C${h * 0.2} ${-h * 0.6} ${h * 0.62} ${-h * 0.45} ${h * 0.4} 0C${h * 0.2} ${h * 0.2} ${-h * 0.2} ${h * 0.2} ${-h * 0.4} 0Z`;
const SKULL = 'M-6 -1C-6 -8 6 -8 6 -1C6 2 4 3 3.6 3.4V6H-3.6V3.4C-4 3 -6 2 -6 -1Z', HEART = 'M0 6C-9 0 -7 -7 -3 -6.4C-1 -6 0 -4 0 -3.4C0 -4 1 -6 3 -6.4C7 -7 9 0 0 6Z';
function skull(ctx, P, o) { cel(ctx, SKULL, P, o); for (const x of [-2.4, 2.4]) { el(ctx, x, -1, 1.5, 1.8); fill(ctx, P.ol); } line(ctx, [0, 3.8, 0, 5.6], P.ol, 0.9); }

// What sits on the tip of each wand, drawn around 0,0 and about 14 units wide.
const TIP = {
  freeze(c, P) { for (let i = 0; i < 3; i++) { c.save(); c.rotate(i * Math.PI / 3); for (const [col, w] of [[P.ol, 4], ['#f2fdff', 1.9]]) { line(c, [0, -7.4, 0, 7.4], col, w); for (const s of [-1, 1]) line(c, [-2.6, s * 6.4, 0, s * 4, 2.6, s * 6.4], col, w * 0.8); } c.restore(); } },
  fire(c, P) { c.translate(0, 5.6); cel(c, flame(14), P, { ...S, flat: true, in: (q) => { q.save(); q.scale(0.55, 0.6); const p = new Path2D(flame(14)); q.fillStyle = '#ffe27a'; q.fill(p); q.restore(); } }); },
  curse(c) { skull(c, pal('#ece4ff'), S); },
  snail(c, P) { cel(c, 'M-8 6C-8 3 -5 3 -3 4H5C7 4 7 0 7 -3L9.4 -3C10 2 9 6.4 6 6.4H-7Z', pal('#ffd9a0'), S); cel(c, E(-0.6, -0.6, 6), P, S); curve(c, 'M-0.6 -0.6Q1.6 -2 1.8 0.4T-2.4 1.6T-3.4 -3', P.ol, 1.4); },
  slime(c, P) { cel(c, 'M-8 5C-9 -3 -5 -7 0 -7S9 -3 8 5C5 7 -5 7 -8 5Z', P, S); for (const x of [-2.4, 3]) { el(c, x, -0.6, 1.2, 1.9); fill(c, P.ol); } },
  shrink(c, P) { for (const s of [0, 1]) { c.save(); c.rotate(Math.PI / 4 + s * Math.PI); cel(c, 'M-4 -6L0 -1L4 -6H1.6V-10H-1.6V-6Z', P, S); c.restore(); } },
  wind(c, P) { for (const [d, w] of [['M-8 -3H3C7 -3 6 -8 3 -7.4', 0], ['M-8 1H6C10 1 9 6 6 5.4', 1], ['M-6 5H0C3 5 3 9 0 8.4', 2]]) { curve(c, d, P.ol, 4.2); curve(c, d, w ? P.c : '#ffffff', 2); } },
  swap(c, P) { for (const s of [0, 1]) { c.save(); c.rotate(s * Math.PI); cel(c, 'M-7 -1V-5H2V-8.4L8.4 -3L2 1.6V-1Z', s ? pal('#ff8a3a') : P, S); c.restore(); } },
  bolt(c, P) { cel(c, 'M2 -9L-6 1.4H-0.6L-3 9L6.4 -2.4H1L5 -9Z', P, S); },
  heart(c, P) { c.scale(1.15, 1.15); cel(c, HEART, P, S); el(c, -3.4, -3.6, 1.3, 0.9, -0.6); fill(c, 'rgba(255,255,255,0.9)'); },
};
for (const k in TIP) ICONS['wand_' + k] = (ctx, hex) => {
  const P = pal(hex || '#c86bff');
  glow(ctx, 21, 11, 13, hex || '#c86bff', 0.5);
  ctx.save(); ctx.translate(17, 15); ctx.rotate(Math.PI / 4); cel(ctx, R(-1.8, 0, 3.6, 18, 1.4), pal('#6a4030'), S); cel(ctx, R(-2.6, 0, 5.2, 3.4, 1.2), GOLD, { ...S, w: 1.4 }); cel(ctx, E(0, 17.6, 2.2), GOLD, { ...S, w: 1.4 }); ctx.restore();
  ctx.save(); ctx.translate(21, 10.6); TIP[k](ctx, P); ctx.restore();
  spark(ctx, 8.4, 7, 3.4); spark(ctx, 28.4, 22.4, 2.6);
};

// Over a player whose feet are at 0,0, one tile being 100 units. t: seconds
const AURA = {
  freeze(ctx, t) {
    const ice = [-34, 3, -43, -26, -38, -72, -26, -112, 2, -124, 30, -113, 42, -68, 45, -24, 36, 3];
    poly(ctx, ice); fill(ctx, lin(ctx, -40, -120, 40, 0, ['rgba(226,250,255,0.62)', 'rgba(120,205,250,0.48)', 'rgba(70,150,230,0.62)'])); stroke(ctx, '#2a6aa8', 4);
    poly(ctx, [-26, -112, 2, -124, -4, -96, -38, -72]); fill(ctx, 'rgba(255,255,255,0.42)'); poly(ctx, [30, -113, 42, -68, 18, -84]); fill(ctx, 'rgba(255,255,255,0.24)'); poly(ctx, [-43, -26, -34, 3, 4, 3, -14, -20]); fill(ctx, 'rgba(255,255,255,0.2)');
    line(ctx, [-30, -58, -20, -92], 'rgba(255,255,255,0.9)', 5); line(ctx, [-32, -44, -30.6, -49], 'rgba(255,255,255,0.9)', 5);
    for (const [x, y, p] of [[-24, -100, 0], [30, -50, 2], [-30, -14, 4]]) spark(ctx, x, y, 11 * Math.max(0, Math.sin(t * 2.6 + p)));
  },
  fire(ctx, t) {
    glow(ctx, 0, -45, 74, '#ff7a1f', 0.42 + Math.sin(t * 13) * 0.06);
    for (const [x, y, h, p] of [[-24, -4, 38, 0], [22, -4, 42, 2], [-12, 2, 30, 4], [10, 2, 32, 1], [-30, -40, 26, 3], [30, -46, 28, 5], [0, -92, 30, 2.6]]) {
      const k = h * (0.86 + Math.sin(t * 15 + p * 2) * 0.16); ctx.save(); ctx.translate(x + Math.sin(t * 9 + p) * 2, y); ctx.scale(k / 30, k / 30);
      ctx.globalAlpha = 0.92; const f = flame(30); cel(ctx, f, pal('#ff6a1c'), { w: 2.4, flat: true }); ctx.scale(0.55, 0.6); cel(ctx, f, pal('#ffd24a'), { w: 0, flat: true }); ctx.restore();
    }
  },
  curse(ctx, t) {
    glow(ctx, 0, -48, 70, '#8a3cf0', 0.34 + Math.sin(t * 4) * 0.08);
    for (let i = 0; i < 6; i++) { const a = t * 2.2 + i * TAU / 6, x = Math.cos(a) * 42; ctx.globalAlpha = Math.sin(a) > 0 ? 0.9 : 0.35; el(ctx, x, -34 + Math.sin(a) * 9 - i % 2 * 26, 5); fill(ctx, i % 2 ? '#c79bff' : '#6a28c8'); }
    ctx.globalAlpha = 0.95; ctx.save(); ctx.translate(0, -184 + Math.sin(t * 3) * 4); ctx.scale(2.3, 2.3); skull(ctx, pal('#ece4ff'), { ...S, w: 1.3 }); ctx.restore();
  },
  snail(ctx, t) {
    ctx.globalAlpha = 0.85; cel(ctx, `M-44 4C-46 -8 -24 -10 -16 -6C-8 -16 12 -14 18 -6C30 -10 46 -6 44 4Z`, pal('#9adf4a'), { w: 3, sh: [0, -3], li: [0, 3] });
    ctx.globalAlpha = 1; ctx.save(); ctx.translate(0, -182 + Math.sin(t * 2) * 3); ctx.scale(2.1, 2.1); TIP.snail(ctx, pal('#c98a4a')); ctx.restore();
  },
};

// Draws a player under a spell. draw(): paints them as usual, with their feet at sx, sy
export function drawEnchanted(ctx, sx, sy, T, spell, { facing, air, moving, res }, draw) {
  const t = performance.now() / 1000;
  if (spell === 'slime') { drawMob(ctx, 'slime', sx, sy, T, facing, t, { air, moving }, false, res); return; }
  if (spell === 'shrink') { ctx.save(); ctx.translate(sx, sy); ctx.scale(0.45, 0.45); ctx.translate(-sx, -sy); draw(); ctx.restore(); return; }
  draw(); if (!AURA[spell]) return;
  ctx.save(); ctx.translate(sx, sy); ctx.scale(T / 100, T / 100); AURA[spell](ctx, t); ctx.restore();
}

// The flash between two players when a wand is used. k: from 1 down to 0
export function drawZap(ctx, x0, y0, x1, y1, T, color, k, seed) {
  const n = 9, far = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (y0 - y1) / far, ny = (x1 - x0) / far, pts = [];
  for (let i = 0; i <= n; i++) { const off = Math.sin(i / n * Math.PI) * Math.sin(i * 2.4 + seed) * T * 0.16; pts.push(x0 + (x1 - x0) * i / n + nx * off, y0 + (y1 - y0) * i / n + ny * off); }
  ctx.save(); ctx.globalAlpha = k; line(ctx, pts, alpha(color, 0.35), T * 0.3 * k); line(ctx, pts, color, T * 0.13 * k); line(ctx, pts, '#ffffff', T * 0.05 * k); ctx.restore();
}
export function drawLightning(ctx, x, y, T, k, seed) {
  const pts = [], top = y - T * 5.1, n = 11; // from the cloud of drawStorm
  for (let i = 0; i <= n; i++) pts.push(x + (i === n ? 0 : Math.sin(i * 12.9 + seed) * T * 0.55 * (1 - i / n * 0.5)), top + (y - top) * i / n);
  ctx.save(); ctx.globalAlpha = k; line(ctx, pts, 'rgba(255,225,90,0.4)', T * 0.5 * k); line(ctx, pts, '#ffe14a', T * 0.2); line(ctx, pts, '#ffffff', T * 0.09); ctx.restore();
}
// Where lightning is about to strike: a dark cloud over a lit patch of ground at x, y.
export function drawStorm(ctx, x, y, T, area, k, t) {
  const r = area * T, up = y - T * 5.2; ctx.save(); ctx.globalAlpha = k;
  ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.16); glow(ctx, 0, 0, r * 1.15, '#ffe14a', 0.75); ctx.restore();
  for (const [col, grow] of [['#1c2440', 4], ['#4a5478', 0], ['#66719a', -T * 0.12]]) for (let i = -3; i <= 3; i++) { el(ctx, x + i * r * 0.29 + Math.sin(t * 1.6 + i) * T * 0.06, up + Math.abs(i) * T * 0.07 + (grow < 0 ? -T * 0.1 : 0), T * (0.72 - Math.abs(i) * 0.09) + grow, T * (0.5 - Math.abs(i) * 0.06) + grow); fill(ctx, col); }
  ctx.restore();
}
