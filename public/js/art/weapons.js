// Weapons that aren't swords (shared/weapons.js), and what they shoot. In the hand, the
// grip is at 0,0 and up is the way it points; a gun's handle goes to the right, so it
// hangs down when the gun points forward. One tile is 100 units.
import { pal, alpha, poly, el, fill, stroke, line, curve, cel, E, R, spark, glow } from './core.js';

const GOLD = pal('#ffc93a'), WOOD = pal('#9a5a30'), STEEL = pal('#aab4ca'), DARK = pal('#4a5270');
const O = { w: 2.8, sh: [-2, 0], li: [1.6, 0] };
// A curved wooden handle with the trigger in front of it.
const handle = (ctx, P = WOOD, y = 0) => { curve(ctx, `M4 ${y - 9}C11 ${y - 11} 12 ${y - 19} 5 ${y - 19}`, DARK.ol, 2.6); cel(ctx, `M-5 ${y - 7}C-3 ${y + 7} 6 ${y + 10} 17 ${y + 9}L19 ${y + 1}C11 ${y} 7 ${y - 4} 6 ${y - 9}Z`, P, O); };
const bow = (ctx, it, t) => {
  const P = pal(it.color), moon = it.rarity > 3;
  if (moon) glow(ctx, 0, -14, 40, it.color, 0.45);
  line(ctx, [-34, 4, 0, 10, 34, 4], '#5b4a6a', 3.6); line(ctx, [-34, 4, 0, 10, 34, 4], '#fff6e0', 1.8);
  cel(ctx, 'M-37 7C-34 -12 -18 -23 0 -23S34 -12 37 7L31 5C27 -7 15 -14 0 -14S-27 -7 -31 5Z', P, { w: 3, sh: [0, -3], li: [0, 2.6] });
  cel(ctx, R(-7, -25, 14, 13, 3), moon ? GOLD : pal('#6a3a24'), { w: 2.6 });
  line(ctx, [0, 9, 0, -34], '#5b3a28', 5); line(ctx, [0, 9, 0, -34], '#d9b27a', 2.4); poly(ctx, [-5.4, -32, 0, -44, 5.4, -32]); fill(ctx, moon ? '#e4dcff' : '#e8edf6'); stroke(ctx, '#3a3350', 2);
  if (moon) for (const s of [-1, 1]) spark(ctx, s * 28, -4, 7 * Math.max(0, Math.sin(t * 2.2 + s)));
};
export const WEAPON_ART = {
  spear: { box: [-14, -92, 14, 38], turn: 0.72, draw(ctx, it) { const P = pal(it.color); cel(ctx, R(-3, -66, 6, 100, 2.6), pal('#a8683a'), O); cel(ctx, R(-5, -70, 10, 9, 2), pal('#e0453a'), { w: 2.4 }); cel(ctx, 'M0 -92C7 -84 9 -76 5 -68H-5C-9 -76 -7 -84 0 -92Z', P, { ...O, w: 3 }); line(ctx, [0, -87, 0, -71], P.dk, 1.8); } },
  hammer: { box: [-36, -74, 36, 20], turn: 0.6, draw(ctx, it, t) { const hot = pal(it.color); glow(ctx, 0, -48, 40, it.color, 0.5 + Math.sin(t * 3) * 0.08); cel(ctx, R(-3.6, -40, 7.2, 52, 2.8), pal('#6a4436'), O); cel(ctx, R(-4.6, 6, 9.2, 7, 2.6), GOLD, { w: 2.4 }); cel(ctx, R(-26, -64, 52, 27, 6), pal('#5a4a5e'), { w: 3.2, sh: [-3, -4], li: [2, 3], in: (c) => { for (const d of ['M-22 -58L-12 -52L-16 -42', 'M4 -62L0 -52L10 -46L8 -38', 'M22 -58L15 -50']) { curve(c, d, hot.c, 4.6); curve(c, d, '#ffe08a', 1.8); } } }); for (const s of [-1, 1]) cel(ctx, R(s * 22 - 4.4, -67, 8.8, 33, 3), DARK, { w: 2.6 }); } },
  bow: { box: [-48, -58, 48, 30], turn: 0.72, draw: bow },
  pistol: { box: [-14, -46, 22, 14], turn: 1, draw(ctx, it) { cel(ctx, R(-7, -26, 11, 24, 3), WOOD, O); cel(ctx, R(-6, -46, 8, 34, 2.4), pal(it.color), O); cel(ctx, R(-7.4, -47, 10.8, 5, 1.6), GOLD, { w: 2.2 }); cel(ctx, 'M-7 -12L-14 -17L-12 -22L-6 -19Z', STEEL, { w: 2.2 }); handle(ctx); } },
  blunderbuss: { box: [-16, -66, 22, 16], turn: 1, draw(ctx, it) { cel(ctx, R(-7, -34, 12, 32, 3), WOOD, O); cel(ctx, 'M-6 -14L-6.6 -46C-7 -54 -13 -58 -14 -65H11C10 -58 4 -54 3.6 -46L3 -14Z', pal(it.color), { w: 3, sh: [-3, 0], li: [2, 0] }); el(ctx, -1.5, -65, 12, 3); fill(ctx, '#3a2436'); stroke(ctx, pal(it.color).ol, 2.4); for (const y of [-22, -38]) cel(ctx, R(-7.8, y, 12.6, 4, 1.4), DARK, { w: 1.8 }); handle(ctx); } },
  rifle: { box: [-16, -92, 22, 30], turn: 0.9, draw(ctx, it) { const P = pal(it.color); cel(ctx, 'M-6 -4C-5 12 -2 24 2 32L16 29C13 16 9 4 6 -5Z', WOOD, O); cel(ctx, R(-7, -46, 12, 44, 3), WOOD, O); cel(ctx, R(-5, -90, 7, 58, 2.4), STEEL, O); cel(ctx, R(-6.4, -92, 9.8, 6, 1.8), DARK, { w: 2.2 }); cel(ctx, R(-14, -36, 6.4, 24, 3), P, { w: 2.6 }); for (const y of [-31, -20]) line(ctx, [-8, y, -5, y], DARK.ol, 3); curve(ctx, 'M5 -6C12 -8 12 -17 5 -17', DARK.ol, 2.6); cel(ctx, E(-1, -26, 2.6), P, { w: 1.8 }); } },
  blaster: { box: [-16, -54, 22, 14], turn: 1, draw(ctx, it, t) { const P = pal(it.color); glow(ctx, -1, -44, 30, it.color, 0.55 + Math.sin(t * 5) * 0.12); cel(ctx, 'M-10 -4C-13 -14 -12 -30 -6 -38H5C9 -30 9 -14 6 -4Z', pal('#5a4ab8'), { w: 3, sh: [-3, -2], li: [2, 2] }); cel(ctx, R(-5, -48, 8, 12, 2.4), STEEL, O); cel(ctx, E(-1, -50, 5.4), P, { w: 2.6 }); for (const y of [-13, -21, -29]) { cel(ctx, R(-9, y, 15, 4, 2), P, { w: 1.6 }); } handle(ctx, pal('#3f3578')); spark(ctx, -1, -50, 9 * Math.max(0, Math.sin(t * 3)), '#ffffff'); } },
  launcher: { box: [-22, -58, 22, 14], turn: 1, draw(ctx, it, t) { const P = pal(it.color), b = Math.sin(t * 2.6) * 1.2; cel(ctx, R(-10, -54, 16, 50, 4), DARK, { w: 3, sh: [-3, 0], li: [2, 0] }); cel(ctx, R(-12.4, -57, 20.8, 8, 3), P, { w: 2.6 }); cel(ctx, `M-10 -14C-25 ${-14 + b} -25 ${-38 - b} -10 -38Z`, P, { w: 2.8, sh: [-2, -3], li: [2, 2] }); el(ctx, -16, -30, 2, 3); fill(ctx, 'rgba(255,255,255,0.85)'); handle(ctx, pal('#6a4436')); } },
};
// Where the shots come out, for the flash.
const MUZZLE = { pistol: 48, blunderbuss: 68, rifle: 94, blaster: 56, launcher: 58 };
export function drawFlash(ctx, style, k) {
  const y = MUZZLE[style]; if (!y || k <= 0) return; const r = (style === 'blunderbuss' ? 25 : 17) * k, p = [];
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, q = i % 2 ? r * 0.45 : r; p.push(-1.5 + Math.cos(a) * q, -y - r * 0.6 + Math.sin(a) * q); }
  poly(ctx, p); fill(ctx, style === 'launcher' ? '#8df07a' : '#ffb52e'); el(ctx, -1.5, -y - r * 0.6, r * 0.45); fill(ctx, '#fff8d8');
}

// Shots, at 0,0 and flying to the right. t: seconds
const trail = (ctx, len, w, hex, a) => { const g = ctx.createLinearGradient(-len, 0, 0, 0); g.addColorStop(0, alpha(hex, 0)); g.addColorStop(1, alpha(hex, a)); ctx.fillStyle = g; poly(ctx, [-len, 0, 0, -w, 0, w]); ctx.fill(); };
const ball = (hex, r, len) => (ctx) => { trail(ctx, len, r, hex, 0.85); el(ctx, 0, 0, r + 2.6); fill(ctx, '#3a2036'); el(ctx, 0, 0, r); fill(ctx, hex); el(ctx, 1, -1, r * 0.5); fill(ctx, '#fffbe6'); };
export const SHOT_ART = {
  arrow(ctx) { trail(ctx, 90, 4, '#ffffff', 0.5); line(ctx, [-52, 0, 2, 0], '#4a2c20', 7.4); line(ctx, [-52, 0, 2, 0], '#dcb076', 3.6); for (const s of [-1, 1]) { poly(ctx, [-56, s * 9, -40, s * 9, -32, 0, -48, 0]); fill(ctx, '#ff5a5a'); stroke(ctx, '#5a1c34', 2.2); } poly(ctx, [0, -7.4, 16, 0, 0, 7.4]); fill(ctx, '#eef3fb'); stroke(ctx, '#3a3350', 2.8); },
  bullet: ball('#ffc93a', 6.4, 80), pellet: ball('#ffa53a', 5.2, 50),
  slug(ctx) { trail(ctx, 170, 6, '#7ff2ea', 0.8); el(ctx, 0, 0, 14, 6.6); fill(ctx, '#1f3f58'); el(ctx, 0, 0, 11.4, 4.2); fill(ctx, '#b8fff8'); },
  star(ctx, t) { trail(ctx, 90, 8, '#ffe06a', 0.8); ctx.rotate(t * 9); const p = []; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 6 : 13.4; p.push(Math.cos(a) * r, Math.sin(a) * r); } poly(ctx, p); stroke(ctx, '#7a4a10', 5); fill(ctx, '#ffe35a'); el(ctx, 0, 0, 4); fill(ctx, '#ffffff'); },
  gel(ctx, t) { const b = Math.sin(t * 22) * 2.4; trail(ctx, 60, 12, '#6fd85a', 0.45); el(ctx, 0, 0, 18 + b, 18 - b); fill(ctx, '#1f5a34'); el(ctx, 0, 0, 14.6 + b, 14.6 - b); fill(ctx, '#6fd85a'); el(ctx, -3, -5, 5, 3.4); fill(ctx, 'rgba(255,255,255,0.8)'); },
};
export const SHOT_COLOR = { arrow: '#dcb076', bullet: '#ffc93a', pellet: '#ffa53a', slug: '#8ff4ee', star: '#ffe06a', gel: '#6fd85a' };
