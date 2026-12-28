// The armor of shared/armor.js, painted by its `look`. Coordinates as in wearables.js: the
// feet at 0,0, up is -y, and one tile is 100 units.
import { pal, alpha, poly, el, fill, stroke, line, curve, cel, E, R, spark, glow } from './core.js';

const GOLD = pal('#ffc62e'), DARK = pal('#4a3f52'), HOT = '#ff7a1c', LAVA = '#ffd24a';
const star = (ctx, x, y, r, c, ol) => { const p = []; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.46 : r; p.push(x + Math.cos(a) * q, y + Math.sin(a) * q); } poly(ctx, p); stroke(ctx, ol, 3.4); fill(ctx, c); };
const cracks = (ctx, ...all) => { for (const d of all) { curve(ctx, d, HOT, 4.4); curve(ctx, d, LAVA, 1.7); } };
const stone = (ctx, x, y, r, P) => { el(ctx, x, y, r + 1.6); fill(ctx, P.ol); el(ctx, x, y, r); fill(ctx, P.c); el(ctx, x - r * 0.3, y - r * 0.35, r * 0.4); fill(ctx, '#ffffff'); };
const belt = (c, P) => { c.fillStyle = P.ol; c.fillRect(-24, -30.4, 48, 7.4); c.fillStyle = P.c; c.fillRect(-24, -28.8, 48, 4.2); };
const pad = (c, P, trim, inside) => cel(c, 'M-9.6 3C-10.6 -9 9.6 -9 9.6 3C6 6.6 -6 6.6 -9.6 3Z', P, { w: 3, sh: [-2, -3], in: (x) => { if (inside) inside(x); if (trim) curve(x, 'M-9 1.8Q0 5.2 9 1.8', trim, 2.2); } });

const SUIT = {
  padded: (P) => ({ shirt: P.c, pants: '#7a5a3c', torso: (c) => { for (let x = -40; x < 44; x += 9) { line(c, [x, -56, x + 30, -22], P.dk, 1.5); line(c, [x, -56, x - 30, -22], P.dk, 1.5); } belt(c, pal('#9a5a30')); stone(c, 5, -26.7, 2.8, GOLD); } }),
  bone: (P) => ({ shirt: '#6a5870', pants: '#54465c', glove: P.dk, torso: (c) => { for (const y of [-47, -40, -33]) for (const s of [-1, 1]) { const d = `M3 ${y}Q${3 + s * 10} ${y - 3} ${3 + s * 17} ${y + 3}`; curve(c, d, P.ol, 6); curve(c, d, P.c, 3.2); } line(c, [3, -52, 3, -28], P.ol, 6.6); line(c, [3, -52, 3, -28], P.lt, 3.6); belt(c, P); }, shoulder: (c) => { pad(c, P); for (const x of [-5, 0, 5]) { poly(c, [x - 2, -5, x, -11, x + 2, -5]); stroke(c, P.ol, 2.4); fill(c, P.lt); } } }),
  frost: (P) => ({ shirt: P.c, pants: '#5a86c4', glove: '#e8f8ff', torso: (c) => { poly(c, [-20, -54, 5, -54, -3, -38, -20, -32]); fill(c, P.lt); poly(c, [5, -54, 22, -54, 22, -36, 11, -38]); fill(c, P.dk); poly(c, [-3, -38, 11, -38, 4, -26]); fill(c, '#f2fcff'); line(c, [5, -54, -3, -38, 4, -28, 11, -38, 5, -54], alpha(P.ol, 0.55), 1.6); belt(c, pal('#e6f4ff')); stone(c, 4, -38, 4.2, pal('#4f8cff')); }, shoulder: (c) => { for (const [x, h] of [[-5, 9], [1, 14], [6, 8]]) { poly(c, [x - 3, -3, x, -3 - h, x + 3, -3]); stroke(c, P.ol, 2.6); fill(c, '#f2fcff'); } pad(c, P, '#ffffff'); } }),
  magma: (P) => ({ shirt: P.c, pants: '#3f3444', glove: '#ff8a2a', torso: (c) => { cracks(c, 'M-20 -46L-10 -42L-6 -33L-14 -26', 'M22 -50L13 -45L15 -36L22 -32', 'M-4 -54L1 -47'); belt(c, pal('#2f2636')); el(c, 4, -40, 7); fill(c, alpha(HOT, 0.5)); stone(c, 4, -40, 4.4, pal('#ffb02e')); }, shoulder: (c) => { pad(c, P, null, (x) => cracks(x, 'M-7 0L-2 -4L4 -1')); poly(c, [-3, -5, 2, -14, 5, -4]); stroke(c, P.ol, 2.6); fill(c, '#ff8a2a'); } }),
  star: (P) => ({ shirt: P.c, pants: '#33296e', glove: GOLD.c, torso: (c) => { poly(c, [-20, -56, 24, -56, 5, -34]); fill(c, P.dk); curve(c, 'M-20 -53L4 -33L24 -53', GOLD.ol, 5); curve(c, 'M-20 -53L4 -33L24 -53', GOLD.c, 2.4); for (const [x, y] of [[-14, -38], [17, -37], [-7, -50], [12, -51]]) { el(c, x, y, 1.3); fill(c, '#fff6c8'); } belt(c, GOLD); star(c, 4, -39, 8.4, '#fff0a0', P.ol); }, shoulder: (c) => { pad(c, P, GOLD.c); star(c, 0, -5, 5.4, '#ffe06a', P.ol); } }),
};
export const plate = (it) => SUIT[it.look](pal(it.color));

const dome = (ctx, P, inside) => {
  cel(ctx, 'M-31 -90H-11V-60C-17 -53 -28 -57 -31 -67Z', P, { w: 3.5, sh: [-3, -2] }); // covers the ear and the neck
  cel(ctx, 'M-31 -83C-32 -109 -16 -119 2 -119S36 -109 35 -83C24 -87 -20 -87 -31 -83Z', P, { w: 3.5, sh: [-5, -2], li: [4, 4], in: inside });
};
const band = (ctx, P) => cel(ctx, 'M-33 -91C-20 -96 24 -96 37 -91V-82C24 -87 -20 -87 -33 -82Z', P, { w: 3, sh: [0, -2.6], li: [0, 2] });
const spike = (ctx, x, y, w, h, lean, P, c = P.lt) => { poly(ctx, [x - w, y, x + lean, y - h, x + w, y]); stroke(ctx, P.ol, 5.4); fill(ctx, c); poly(ctx, [x, y, x + lean, y - h, x + w, y]); fill(ctx, P.c); };
const HEAD = {
  iron(ctx, P, t) { const r = Math.sin(t * 2) * 1.6; cel(ctx, `M4 -118C4 -130 -10 -136 -24 -130C-38 -124 ${-44 - r} -108 ${-40 - r} -96C-32 -104 -20 -112 -6 -112Z`, pal('#f0453a'), { w: 3.2, sh: [-2, -4], li: [2, 3] }); dome(ctx, P, (c) => curve(c, 'M2 -119V-88', P.dk, 2.6)); band(ctx, P); for (const x of [-22, -8, 8, 24]) { el(ctx, x, -89.5, 1.8); fill(ctx, P.dp); } },
  bone(ctx, P) { for (const s of [-1, 1]) spike(ctx, 2 + s * 21, -104, 6.5, 22, s * 9, P); dome(ctx, P, (c) => { for (const x of [-9, 13]) { el(c, x, -103, 5.4, 6.2); fill(c, '#4a3a4e'); } el(c, 2, -94, 2.4, 3); fill(c, '#4a3a4e'); }); for (let x = -24; x < 32; x += 9) { poly(ctx, [x - 3.4, -87, x, -78, x + 3.4, -87]); stroke(ctx, P.ol, 2.6); fill(ctx, P.lt); } },
  frost(ctx, P, t) { for (const [x, h, l] of [[-18, 17, -7], [-7, 25, -4], [6, 30, 1], [19, 21, 6]]) spike(ctx, x, -109, 6.4, h, l, P, '#f4fdff'); dome(ctx, P, (c) => { poly(c, [-14, -84, -4, -116, 10, -84]); fill(c, alpha('#ffffff', 0.45)); }); band(ctx, pal('#e6f4ff')); stone(ctx, 6, -89, 4, pal('#4f8cff')); spark(ctx, 6, -130, 8 * Math.max(0, Math.sin(t * 2))); },
  diamond(ctx, P, t) { dome(ctx, P, (c) => { poly(c, [-24, -86, -10, -112, 0, -86]); fill(c, alpha('#ffffff', 0.6)); poly(c, [8, -86, 16, -114, 30, -86]); fill(c, P.dk); }); cel(ctx, R(-2, -124, 9, 36, 3), GOLD, { w: 3, li: [2, 0] }); band(ctx, GOLD); stone(ctx, 2.6, -90, 4.8, pal('#e8504a')); spark(ctx, -16, -106, 9 * Math.max(0, Math.sin(t * 2.2))); },
  magma(ctx, P, t) { glow(ctx, 2, -104, 42, HOT, 0.35 + Math.sin(t * 3) * 0.08); for (const s of [-1, 1]) { ctx.save(); ctx.translate(2 + s * 25, -100); ctx.scale(s, 1); cel(ctx, 'M-5 7C9 9 19 0 16 -24C10 -13 4 -9 -5 -8Z', pal('#ff8a2a'), { w: 3.2, sh: [-3, -2], in: (c) => { el(c, 15, -21, 5, 9); fill(c, '#fff0a0'); } }); ctx.restore(); } dome(ctx, P, (c) => cracks(c, 'M-22 -90L-16 -100L-20 -110', 'M2 -119L-2 -108L7 -100L3 -90', 'M28 -92L20 -100L25 -108')); band(ctx, DARK); },
  star(ctx, P, t) { glow(ctx, 2, -108, 42, '#ffe06a', 0.32); for (const s of [-1, 1]) { ctx.save(); ctx.translate(2 + s * 27, -98); ctx.scale(s, 1); cel(ctx, 'M-4 8C10 8 20 -4 22 -26C14 -20 10 -19 8 -19C6 -12 0 -8 -4 -8Z', GOLD, { w: 3, sh: [-2, -2], li: [1.6, 2] }); ctx.restore(); } dome(ctx, P, (c) => { for (const [x, y] of [[-18, -100], [-8, -111], [22, -103], [14, -112]]) { el(c, x, y, 1.6); fill(c, '#fff6c8'); } }); band(ctx, GOLD); star(ctx, 4, -96, 10.4, '#fff0a0', P.ol); spark(ctx, 4, -96, 13 * Math.max(0, Math.sin(t * 2.4))); },
};
export const HELMET = { hair: 'none', box: [-48, -140, 52, -54], draw(ctx, it, t) { HEAD[it.look](ctx, pal(it.color), t); } };

const HEEL = { iron: '#e8edf6', frost: '#f2fcff', diamond: '#ffc62e', magma: HOT, star: '#ffc62e' };
export function greaves(ctx, t, m, it) {
  const P = pal(it.color), trim = HEEL[it.look];
  cel(ctx, 'M-7.4 -14H5.6V-4C7 -2 13 0 14 4.6C14.2 7 13 9 11 9H-7C-8.6 9 -8.8 8 -8.6 6Z', P, { w: 3, sh: [-2, -2.4], li: [1.6, 2], in: (c) => { c.fillStyle = P.ol; c.fillRect(-10, 5.8, 27, 5); c.fillStyle = trim; c.fillRect(-9, -5.6, 17, 2.8); if (it.look === 'magma') cracks(c, 'M-4 -13L0 -9L-3 -6', 'M3 1L8 3'); } });
  cel(ctx, R(-9.4, -16.6, 16.8, 6, 2.4), pal(trim), { w: 2.6 });
  if (it.look === 'frost' || it.look === 'star') { poly(ctx, [-8, -10, -17, -15, -8, -2]); stroke(ctx, P.ol, 3); fill(ctx, trim); }
}
