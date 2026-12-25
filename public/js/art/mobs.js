// Monsters. Each painter draws one facing right, with its feet at 0,0 and up as
// negative y, 32 units to a tile. `t` is seconds, `m` = { air, moving }.
import { pal, rr, poly, el, fill, stroke, line, curve, cel, E, R, alpha, glow } from './core.js';
import { MOBS } from '/shared/mobs.js';

const S = { w: 1.7, sh: [-2, -2.4], li: [1.6, 2] }, INK = '#2a2040', TAU = Math.PI * 2;
const eye = (ctx, x, y, r, look = 0.5) => { el(ctx, x, y, r + 1.1); fill(ctx, INK); el(ctx, x, y, r); fill(ctx, '#ffffff'); el(ctx, x + look * r * 0.6, y + r * 0.1, r * 0.55); fill(ctx, INK); };
const brow = (ctx, x, y, w, tilt) => line(ctx, [x - w, y - tilt, x + w, y + tilt], INK, 1.9);
const jelly = (ctx, w, h, hex, alphaDrop) => { const P = pal(hex); cel(ctx, `M${-w} 0C${-w * 1.15} ${-h * 0.62} ${-w * 0.62} ${-h} 0 ${-h}S${w * 1.15} ${-h * 0.62} ${w} 0C${w * 0.8} 1.4 ${-w * 0.8} 1.4 ${-w} 0Z`, P, { ...S, in: (c) => { for (const [x, y, r] of [[-0.5, -0.3, 0.09], [0.62, -0.24, 0.07], [0.15, -0.14, 0.06]]) { el(c, x * w, y * h, r * w * 1.4); fill(c, alpha(P.hi, 0.7)); } } }); el(ctx, -w * 0.42, -h * 0.76, w * 0.2, h * 0.09, -0.5); fill(ctx, 'rgba(255,255,255,0.85)'); };

const PAINT = {
  slime(ctx, t, m) {
    const q = m.air ? -1.6 : Math.sin(t * 5) * 1.1, w = 12.6 + q, h = 17.6 - q * 1.6; jelly(ctx, w, h, '#58c94e');
    eye(ctx, 1.6, -h * 0.56, 2.7); eye(ctx, 8, -h * 0.56, 2.7); brow(ctx, 1.4, -h * 0.56 - 4.2, 2.4, 0.9); brow(ctx, 8.4, -h * 0.56 - 4.2, 2.4, -0.9);
    curve(ctx, `M2 ${-h * 0.26}Q4.8 ${-h * 0.36} 7.6 ${-h * 0.26}`, INK, 1.6);
  },
  bat(ctx, t) {
    const a = Math.sin(t * 15), P = pal('#7a4cc0'), Q = pal('#a47ae6');
    for (const s of [-1, 1]) cel(ctx, `M${s * 4} -9C${s * 10} ${-17 - a * 6} ${s * 17} ${-15 - a * 8} ${s * 20} ${-10 - a * 9}L${s * 16.4} ${-8 - a * 5}L${s * 13.4} ${-4.6 - a * 4}L${s * 10} ${-6.6 - a * 2}L${s * 5} -4Z`, Q, { ...S, w: 1.5 });
    for (const s of [-1, 1]) cel(ctx, `M${s * 2} -13L${s * 7.4} -19L${s * 7} -10Z`, P, { ...S, w: 1.5 });
    cel(ctx, E(0, -8.4, 7.6, 7.2), P, S); eye(ctx, 0, -9.6, 2.3); eye(ctx, 5, -9.6, 2.1); curve(ctx, 'M-0.6 -5Q2.6 -2.8 5.4 -5', INK, 1.3); for (const x of [1, 4]) { poly(ctx, [x - 0.9, -4.4, x + 0.9, -4.4, x, -2]); fill(ctx, '#fff'); }
  },
  gloom(ctx, t) {
    const P = pal('#5a4bb8'), y = Math.sin(t * 2.4) * 1.4, k = (i) => Math.sin(t * 5 + i * 1.7) * 1.8; glow(ctx, 0, -13, 24, '#9a86ff', 0.4);
    ctx.save(); ctx.translate(0, y);
    cel(ctx, `M-10 -13C-10 -22 -5 -25 0 -25S10 -22 10 -13V${-3 + k(0)}L6.4 ${-6 + k(1)}L3.2 ${-1.4 + k(2)}L0 ${-5.6 + k(3)}L-3.2 ${-1.4 + k(4)}L-6.4 ${-6 + k(5)}L-10 ${-3 + k(6)}Z`, P, S);
    cel(ctx, 'M-1 -29C-6 -29 -7 -24 -3 -22.6C-4.6 -25 -3.6 -27.6 -1 -29Z', pal('#ffe98a'), { ...S, w: 1.4 });
    for (const x of [0, 6]) { el(ctx, x, -15.4, 2.3, 3); fill(ctx, '#ffe98a'); el(ctx, x + 0.6, -15, 0.9, 1.5); fill(ctx, INK); } curve(ctx, 'M0.6 -9.4Q3 -11 5.6 -9.4', INK, 1.5); ctx.restore();
  },
  shroom(ctx, t, m) {
    const k = m.moving ? Math.sin(t * 11) : 0, C = pal('#e8584a'), B = pal('#ffe6c4'), bob = m.moving ? Math.abs(k) : Math.sin(t * 2.6) * 0.5;
    for (const s of [-1, 1]) cel(ctx, E(s * 4.2 + k * s * 2, -2 - Math.max(0, k * s) * 2.4, 3.9, 2.5), pal('#b98a5a'), { ...S, w: 1.5 });
    ctx.save(); ctx.translate(0, -bob); cel(ctx, 'M-7 -3C-8.6 -9 -7 -15 -6 -17H6C7 -15 8.6 -9 7 -3C4 -1.6 -4 -1.6 -7 -3Z', B, S);
    cel(ctx, 'M-14 -14.6C-15.4 -24 -7 -29 0 -29S15.4 -24 14 -14.6C9 -12.4 -9 -12.4 -14 -14.6Z', C, { ...S, in: (c) => { for (const [x, y, r] of [[-7, -20, 2.9], [2, -24.6, 2.6], [9, -18, 2.3], [-1, -16, 1.7]]) { el(c, x, y, r); fill(c, '#fff3e0'); } } });
    eye(ctx, 0.6, -9, 1.9); eye(ctx, 5.6, -9, 1.8); brow(ctx, 0.4, -12, 1.9, 0.8); brow(ctx, 5.8, -12, 1.9, -0.8); line(ctx, [1.4, -5, 5, -5], INK, 1.5); ctx.restore();
  },
  bones(ctx, t, m) {
    const k = m.moving ? Math.sin(t * 12) : 0, P = pal('#f2ecdc'), bone = (a) => { line(ctx, a, INK, 5.2); line(ctx, a, P.c, 2.4); };
    for (const s of [-1, 1]) bone([s * 2.4, -9, s * 2.8 + k * s * 4, -1.4]);
    bone([-3.4, -16, -7.6 - k * 2, -10]); cel(ctx, R(-5.4, -18.4, 10.8, 9.4, 3), P, { ...S, in: (c) => { for (const y of [-15.6, -12.8]) line(c, [-3.4, y, 4, y], INK, 1.4); } });
    bone([3.6, -16, 9.6, -13.4 + k * 1.4]); ctx.save(); ctx.translate(9.8, -13.6 + k * 1.4); ctx.rotate(0.5 + k * 0.16); bone([0, 2, 0, -9]); for (const s of [-1, 1]) { el(ctx, s * 1.7, -10, 2.6); fill(ctx, INK); } for (const s of [-1, 1]) { el(ctx, s * 1.7, -10, 1.7); fill(ctx, P.c); } ctx.restore();
    ctx.save(); ctx.translate(0.6, -23.4 + Math.abs(k) * 0.8); cel(ctx, 'M-7.6 -0.6C-8 -6 -4 -8 0 -8S8 -6 7.6 -0.6C7.4 2 5.4 2.8 4.8 3.4V6.4H-3.4V3.4C-5 2.8 -7.4 2 -7.6 -0.6Z', P, S);
    for (const x of [-1.8, 4.2]) { el(ctx, x, -1, 2.3, 2.6); fill(ctx, INK); el(ctx, x + 0.3, -1, 0.9); fill(ctx, '#6fe8ff'); } for (const x of [-1, 1, 3]) line(ctx, [x, 3.6, x, 6], INK, 1); ctx.restore();
  },
  frost(ctx, t, m) {
    const q = m.air ? -1.6 : Math.sin(t * 5) * 1.1, w = 12.8 + q, h = 17.6 - q * 1.6, I = pal('#d6f4ff');
    for (const [x, y, r, a] of [[-7, -h * 0.82, 7, -0.5], [0, -h * 0.94, 9, 0], [7, -h * 0.82, 6.4, 0.5]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); cel(ctx, `M-2.8 3L0 ${-r}L2.8 3Z`, I, { ...S, w: 1.5 }); ctx.restore(); }
    jelly(ctx, w, h, '#6cc8f4'); eye(ctx, 1.6, -h * 0.5, 2.7); eye(ctx, 8, -h * 0.5, 2.7); brow(ctx, 1.4, -h * 0.5 - 4.2, 2.4, 0.9); brow(ctx, 8.4, -h * 0.5 - 4.2, 2.4, -0.9); curve(ctx, `M2 ${-h * 0.2}Q4.8 ${-h * 0.3} 7.6 ${-h * 0.2}`, INK, 1.6);
  },
  magma(ctx, t, m) {
    const q = m.air ? -1.8 : Math.sin(t * 5) * 1.2, w = 14.6 + q, h = 21 - q * 1.6; glow(ctx, 0, -h / 2, 24, '#ff7a1f', 0.45); jelly(ctx, w, h, '#ff7a2a');
    for (const d of [`M${-w * 0.8} ${-h * 0.3}L${-w * 0.45} ${-h * 0.46}L${-w * 0.5} ${-h * 0.7}L${-w * 0.1} ${-h * 0.86}`, `M${w * 0.2} ${-h * 0.94}L${w * 0.5} ${-h * 0.8}`]) { curve(ctx, d, '#5a2030', 4); curve(ctx, d, '#ffe36b', 1.4); }
    eye(ctx, 2, -h * 0.48, 2.9); eye(ctx, 9, -h * 0.48, 2.9); brow(ctx, 1.6, -h * 0.48 - 4.4, 2.8, 1.4); brow(ctx, 9.6, -h * 0.48 - 4.4, 2.8, -1.4);
    cel(ctx, `M2 ${-h * 0.24}Q6 ${-h * 0.14} 11 ${-h * 0.25}Q8 ${-h * 0.05} 2 ${-h * 0.24}Z`, pal('#5a1a2a'), { w: 1.4 });
  },
  scorp(ctx, t, m) {
    const k = m.moving ? Math.sin(t * 16) : 0, P = pal('#d08a3a'), D = pal('#a8622a');
    for (const x of [-7, -2, 3]) for (const s of [-1, 1]) line(ctx, [x, -5, x + s * 3 + k * s * 1.6, -0.6], INK, 2.2);
    const sway = Math.sin(t * 4) * 1.4; for (const [x, y, r] of [[-11, -8, 4], [-15, -13, 3.7], [-14.4 + sway * 0.4, -18.4, 3.4], [-9.6 + sway, -21.4, 3]]) cel(ctx, E(x, y, r, r), D, { ...S, w: 1.5 });
    cel(ctx, `M${-8 + sway} -24.4L${-0.6 + sway} -20.4L${-7.4 + sway} -18.6Z`, pal('#f0506a'), { ...S, w: 1.4 });
    cel(ctx, 'M-12 -4C-12 -11 -4 -13 2 -12.4S12 -9 12 -5C9 -1.4 -9 -1.4 -12 -4Z', P, { ...S, in: (c) => { for (const x of [-6, -1, 4]) curve(c, `M${x} -13Q${x + 2.4} -7 ${x} -1`, D.dk, 1.3); } });
    for (const y of [-3.4, -10]) { line(ctx, [10, -6, 14.4, y], INK, 2.6); cel(ctx, `M13 ${y + 2.4}C12 ${y - 3} 18 ${y - 4.4} 19.6 ${y - 1.6}L16 ${y - 0.6}L19.4 ${y + 1.6}C17.6 ${y + 4} 14 ${y + 4} 13 ${y + 2.4}Z`, P, { ...S, w: 1.4 }); }
    eye(ctx, 6, -9.6, 1.9); eye(ctx, 10, -9, 1.7);
  },
  star(ctx, t) {
    const a = t * 0.9, r = 17, pts = []; for (let i = 0; i < 10; i++) { const q = -Math.PI / 2 + i * Math.PI / 5 + Math.sin(a) * 0.08, d = i % 2 ? r * 0.52 : r; pts.push(`${i ? 'L' : 'M'}${(Math.cos(q) * d).toFixed(2)} ${(Math.sin(q) * d - 18).toFixed(2)}`); }
    glow(ctx, 0, -18, 30, '#ffe98a', 0.55 + Math.sin(t * 3) * 0.12); cel(ctx, E(0, -1.4, 17, 3.4), pal('#7a5638'), { ...S, w: 1.6 });
    cel(ctx, pts.join('') + 'Z', pal('#ffd23f'), { ...S, w: 2, sh: [-3, -3.4], li: [2.4, 3] }); el(ctx, -4, -18.4, 1.7, 2.6); fill(ctx, INK); el(ctx, 4, -18.4, 1.7, 2.6); fill(ctx, INK); curve(ctx, 'M-2.6 -13.4Q0 -11.6 2.6 -13.4', INK, 1.5);
  },
  king(ctx, t, m) {
    const q = m.air ? -4 : Math.sin(t * 3.4) * 2.2, w = 42 + q, h = 58 - q * 1.5; glow(ctx, 0, -h / 2, 62, '#8fffb0', 0.22); jelly(ctx, w, h, '#36b88a');
    eye(ctx, 4, -h * 0.55, 6.6); eye(ctx, 23, -h * 0.55, 6.6); ctx.save(); line(ctx, [-5, -h * 0.55 - 12, 11, -h * 0.55 - 7], INK, 4); line(ctx, [16, -h * 0.55 - 7, 32, -h * 0.55 - 12], INK, 4); ctx.restore();
    cel(ctx, `M2 ${-h * 0.3}Q13 ${-h * 0.2} 27 ${-h * 0.31}Q22 ${-h * 0.06} 13 ${-h * 0.07}T2 ${-h * 0.3}Z`, pal('#3a1a3e'), { w: 2 }); for (const x of [8, 20]) { poly(ctx, [x - 2.6, -h * 0.27, x + 2.6, -h * 0.27, x, -h * 0.17]); fill(ctx, '#fff'); }
    ctx.save(); ctx.translate(-3, -h + 5); ctx.rotate(-0.1 + Math.sin(t * 3.4) * 0.03); cel(ctx, 'M-21 0L-25 -20L-12.4 -11L0 -26L12.4 -11L25 -20L21 0C12 4 -12 4 -21 0Z', pal('#ffc83a'), { ...S, w: 2.4 }); for (const [x, y, c] of [[-11, -3.4, '#ff5a7a'], [0, -2.6, '#5ac8ff'], [11, -3.4, '#ff5a7a']]) { el(ctx, x, y, 3.4); fill(ctx, INK); el(ctx, x, y, 2.4); fill(ctx, c); } ctx.restore();
  },
};

// Drawn into small canvases, 14 poses a second, and reused by every one alike.
const cache = new Map(), FPS = 14, LOOP = 26;
export function drawMob(ctx, kind, x, y, T, face, time, m, hurt, res) {
  const f = Math.floor(time * FPS) % LOOP, k = `${kind}|${f}|${m.air ? 1 : 0}${m.moving ? 1 : 0}${hurt ? 1 : 0}|${T}|${res}`, big = MOBS[kind].boss, W = (big ? 4.4 : 2) * T, H = (big ? 3.6 : 1.6) * T; let c = cache.get(k);
  if (!c) {
    if (cache.size > 500) cache.clear();
    c = document.createElement('canvas'); c.width = Math.ceil(W * res); c.height = Math.ceil(H * res); const q = c.getContext('2d'); q.setTransform(T * res / 32, 0, 0, T * res / 32, W * res / 2, (H - 0.1 * T) * res); PAINT[kind](q, f / FPS * TAU / 6, m);
    if (hurt) { q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(255,255,255,0.75)'; q.fillRect(0, 0, c.width, c.height); }
    cache.set(k, c);
  }
  ctx.save(); ctx.translate(x, y); if (face < 0) ctx.scale(-1, 1); ctx.drawImage(c, -W / 2, 0.1 * T - H, W, H); ctx.restore();
}
export const paintMob = (ctx, kind, t = 0.4) => PAINT[kind](ctx, t, {});
