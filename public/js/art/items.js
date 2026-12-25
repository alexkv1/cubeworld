// Things that are neither blocks nor wearables: seeds, gems, tools, the fist,
// packs, trees and the crack overlay. Icons are drawn in 32-unit space.
import { SKIN, pal, mix, alpha, rr, poly, el, fill, stroke, line, curve, lin, rad, cel, E, R, spark, glow, rng } from './core.js';
import { pickaxe } from './wearables.js';

const LEAF = pal('#5cc234');

export function seed(ctx, hex) {
  const P = pal(hex || '#78c85a');
  curve(ctx, 'M16 11Q15.6 7 17.4 4', LEAF.ol, 4.4); curve(ctx, 'M16 11Q15.6 7 17.4 4', LEAF.c, 1.9);
  cel(ctx, 'M17 6.4C18.4 1.6 24 0.4 28.4 2.2C27.4 7 22 9.6 17 6.4Z', LEAF, { w: 1.7, sh: [0, -2], li: [0.6, 1.4] });
  cel(ctx, 'M16.6 7C13.6 3.4 9.4 3.4 6.4 5.4C8.4 9.2 13 10 16.6 7Z', LEAF, { w: 1.7, sh: [0, -1.8], li: [0.4, 1.2] });
  cel(ctx, 'M16 9.6C23 9.6 27.4 15 27 21C26.6 27 22 30.6 16 30.6S5.4 27 5 21C4.6 15 9 9.6 16 9.6Z', P, { w: 1.9, sh: [-2.6, -3.4], li: [2, 2.6], in: (c) => { curve(c, 'M16 9Q13.4 14 16 19T16 31', P.dp, 1.5); el(c, 21.4, 18, 1.5, 1.9); fill(c, P.dp); el(c, 20.4, 25, 1.3, 1.6); fill(c, P.dp); } });
  el(ctx, 10.2, 16.8, 1.7, 2.9, 0.5); fill(ctx, 'rgba(255,255,255,0.88)'); el(ctx, 9, 21.6, 1); fill(ctx, 'rgba(255,255,255,0.8)');
}

// Brilliant-cut gem used by the counter icon and by gem drops.
export function cutGem(ctx, x, y, s, top, bot) {
  const P = pal(top === 'rainbow' ? '#ffffff' : mix(top, bot, 0.5)), ol = top === 'rainbow' ? '#6a2f8c' : pal(bot).ol, K = (pts) => { poly(ctx, pts.map((v, i) => v * s + (i % 2 ? y : x))); };
  const rb = ['#ff8a9c', '#ffd94a', '#6fe88a', '#5cc8ff', '#c98aff'], C = top === 'rainbow' ? rb : [mix(top, '#ffffff', 0.45), top, mix(top, bot, 0.5), bot, mix(bot, ol, 0.3)];
  K([-6, -8, 6, -8, 11, -2, 0, 11, -11, -2]); stroke(ctx, ol, 3.4 * Math.min(1, s)); fill(ctx, C[2]);
  K([-6, -8, 0, -8, -5, -2]); fill(ctx, C[0]); K([-6, -8, -5, -2, -11, -2]); fill(ctx, C[1]); K([0, -8, 5, -2, -5, -2]); fill(ctx, '#ffffff'); K([0, -8, 6, -8, 5, -2]); fill(ctx, C[1]); K([6, -8, 11, -2, 5, -2]); fill(ctx, C[2]);
  K([-11, -2, -5, -2, 0, 11]); fill(ctx, C[1]); K([-5, -2, 5, -2, 0, 11]); fill(ctx, C[2]); K([5, -2, 11, -2, 0, 11]); fill(ctx, C[top === 'rainbow' ? 4 : 3]);
}
export function gemIcon(ctx) { cutGem(ctx, 16, 15.4, 1.22, '#a4ecff', '#2f9fe6'); spark(ctx, 9, 9.4, 4.6); }

export const tool = (hex) => (ctx) => { ctx.save(); ctx.translate(12, 24.4); ctx.rotate(0.6); ctx.scale(0.5, 0.5); pickaxe(ctx, hex); ctx.restore(); };
export function wrench(ctx) { const P = pal('#b4bdd2'); ctx.save(); ctx.translate(16, 16); ctx.rotate(0.75); cel(ctx, 'M-3 9V-3C-8 -5 -9 -11 -6 -15L-2.6 -9.6H2.6L6 -15C9 -11 8 -5 3 -3V9C6 11 5.6 16 0 16S-6 11 -3 9Z', P, { w: 1.9, sh: [-1.8, -1.4], li: [1.4, 1.6] }); el(ctx, 0, 11.6, 2); fill(ctx, P.ol); ctx.restore(); }
export function hammer(ctx) { const S = { w: 1.9, sh: [-1.6, -1.6], li: [1.4, 1.6] }; ctx.save(); ctx.translate(16, 17); ctx.rotate(0.7); cel(ctx, 'M-2.4 -8H2.4V13C2.4 15 -2.4 15 -2.4 13Z', pal('#c98a4a'), S); cel(ctx, 'M-10 -13.4C-10 -14.6 -9.2 -15 -8 -15H6C10 -15 12 -11.6 12.4 -8.4H5V-6H-8C-9.2 -6 -10 -6.4 -10 -7.6Z', pal('#c3cbdf'), S); ctx.restore(); }
export function fist(ctx) {
  const P = SKIN, S = pal('#3f8cf5');
  cel(ctx, R(9, 22.4, 15, 8.6, 2.4), S, { w: 1.8, sh: [0, -2.4], li: [0, 1.8] });
  cel(ctx, 'M6 12C6 6 10 4 14 4H23C27 4 28.4 7 28.4 11V18C28.4 22 26 24.4 22 24.4H12C8 24.4 6 21 6 17Z', P, { w: 1.9, sh: [-2.2, -3], li: [1.8, 2.2] });
  for (const x of [12.6, 18, 23.2]) curve(ctx, `M${x} 5Q${x + 0.6} 9 ${x} 12.6`, P.dp, 1.5);
  cel(ctx, 'M3.4 13.6C3.4 10.4 7 10.4 9 12.4L16.6 14.4C19.6 15.4 19 19.4 16 19.2L8 18.6C4.6 18.4 3.4 16 3.4 13.6Z', P, { w: 1.8, sh: [0, -2], li: [0.8, 1.4] });
}

const PACK = { 701: ['#4f9bf5', '#ffd23a', 'shirt'], 702: ['#a65cf5', '#ffd23a', 'shirt'], 708: ['#ffb82e', '#ef3b5c', 'crown'], 703: ['#58c23a', '#fff0c8', 'seed'], 704: ['#f0567a', '#fff0c8', 'seed'], 705: ['#c98544', '#ffffff', 'block'], 706: ['#ff7ab8', '#4cc9ff', 'pixel'], 707: ['#2fb8d8', '#fff0c8', 'gem'] };
PACK[709] = ['#7fd6b0', '#fff0c8', 'egg'];
export function pack(ctx, id) {
  const [a, b, ic] = PACK[id] || PACK[701], P = pal(a), Q = pal(b);
  cel(ctx, 'M4 6L6 4L8 6L10 4L12 6L14 4L16 6L18 4L20 6L22 4L24 6L26 4L28 6L27.4 27L26 29.4L24 27.6L22 29.6L20 27.6L18 29.6L16 27.6L14 29.6L12 27.6L10 29.6L8 27.6L6 29.4L4.6 27Z', P, { w: 1.8, sh: [-2, -2.6], li: [1.8, 2.2], in: (c) => { c.fillStyle = P.dk; c.fillRect(0, 7.4, 32, 1.4); c.fillRect(0, 24.8, 32, 1.4); poly(c, [6, 32, 17, 0, 20, 0, 9, 32]); fill(c, alpha('#ffffff', 0.35)); } });
  el(ctx, 16, 16.8, 7.4); fill(ctx, P.ol); el(ctx, 16, 16.8, 6.3); fill(ctx, Q.c); ctx.save(); ctx.translate(16, 16.8); ctx.scale(0.34, 0.34); ctx.translate(-16, -16);
  if (ic === 'seed') seed(ctx, id === 704 ? '#ef3b5c' : '#58c23a'); else if (ic === 'gem') gemIcon(ctx);
  else if (ic === 'block') { rr(ctx, 4, 4, 24, 24, 4); stroke(ctx, '#5a2a1c', 4); fill(ctx, '#d4553c'); ctx.fillStyle = '#5a2a1c'; ctx.fillRect(4, 15, 24, 2.6); ctx.fillRect(15, 4, 2.6, 12); }
  else if (ic === 'pixel') { ['#ef4744', '#ffd23a', '#4fc03a', '#3d6fe6'].forEach((c, i) => { rr(ctx, 4 + (i % 2) * 12.6, 4 + (i >> 1) * 12.6, 11.6, 11.6, 2); stroke(ctx, '#3a2450', 3); fill(ctx, c); }); }
  else if (ic === 'egg') { el(ctx, 16, 17, 10.6, 13.4); stroke(ctx, '#5a3a78', 5); fill(ctx, '#fff6ea'); for (const [x, y, c] of [[12, 11, '#ff7ab8'], [20, 16, '#4cc9ff'], [12, 22, '#ffb82e']]) { el(ctx, x, y, 3); fill(ctx, c); } }
  else if (ic === 'crown') { poly(ctx, [4, 26, 2, 8, 10, 15, 16, 4, 22, 15, 30, 8, 28, 26]); stroke(ctx, '#7a3a10', 5); fill(ctx, '#ffe36a'); }
  else { poly(ctx, [10, 4, 13, 7, 19, 7, 22, 4, 31, 10, 27, 17, 23, 15, 23, 29, 9, 29, 9, 15, 5, 17, 1, 10]); stroke(ctx, P.ol, 4); fill(ctx, '#ffffff'); }
  ctx.restore();
}

// Break stages: chunky cracks with a lit lower lip, then chips fall out.
export function crack(ctx, stage) {
  const B = ['M16 16L13 9L16 5L14 -1', 'M16 16L22 18L25 14L33 15', 'M16 16L11 20L12 26L8 33', 'M16 16L9 14L6 17L-1 15', 'M16 16L20 23L18 27L22 33', 'M22 18L26 24L33 26', 'M13 9L7 7L4 -1', 'M9 14L5 9L-1 8'];
  const n = [2, 4, 6, 8][stage - 1], w = 1.3 + stage * 0.35;
  for (let i = 0; i < n; i++) { ctx.save(); ctx.translate(0.7, 1); curve(ctx, B[i], 'rgba(255,255,255,0.45)', w); ctx.restore(); curve(ctx, B[i], 'rgba(28,14,34,0.88)', w); }
  if (stage > 2) for (const p of [[14, 14, 19, 13, 20, 19, 13, 19], stage > 3 ? [22, 17, 27, 15, 26, 21] : null, stage > 3 ? [8, 12, 12, 13, 9, 17] : null]) if (p) { poly(ctx, p); fill(ctx, 'rgba(28,14,34,0.8)'); }
}

// Growing trees. Origin = bottom centre of the tile, 100 units = 1 tile.
export function tree(ctx, hex, stage, t, bob, fruit) {
  const T = pal('#a06a3c'), P = pal(hex), G = pal(mix(hex, '#6fd05a', 0.12)), sw = Math.sin(t * 1.5 + bob) * (stage ? 1.6 : 2.4);
  if (stage === 0) { cel(ctx, 'M-20 0C-18 -10 18 -10 20 0Z', pal('#a4683a'), { w: 3 }); curve(ctx, `M0 -6Q-1 -18 ${sw} -26`, LEAF.ol, 8); curve(ctx, `M0 -6Q-1 -18 ${sw} -26`, LEAF.c, 3.4); for (const s of [-1, 1]) { ctx.save(); ctx.translate(sw, -25); ctx.scale(s, 1); ctx.rotate(-0.3); cel(ctx, 'M0 0C6 -11 18 -12 25 -7C21 3 9 6 0 0Z', G, { w: 3, sh: [0, -3.4], li: [0, 3] }); ctx.restore(); } return; }
  const k = [0, 0.56, 0.8, 1][stage], h = 74 * k;
  cel(ctx, `M${-9 * k - 5} 0C${-7 * k} -8 ${-7 * k} ${-h * 0.5} ${-6 * k + sw * 0.4} ${-h}H${6 * k + sw * 0.4}C${7 * k} ${-h * 0.5} ${7 * k} -8 ${9 * k + 5} 0Z`, T, { w: 3.4, sh: [-4 * k, 0], li: [3 * k, 0], in: (c) => { curve(c, `M-1 ${-h * 0.25}V${-h * 0.45}M3 ${-h * 0.55}V${-h * 0.75}`, T.dp, 2.4); } });
  ctx.save(); ctx.translate(sw, -h - 26 * k); ctx.scale(k, k);
  const blobs = [[-30, 10, 22], [30, 10, 22], [0, 16, 24], [-20, -16, 24], [21, -15, 24], [0, -30, 24], [0, -4, 30]];
  for (const [x, y, r] of blobs) { el(ctx, x, y, r + 3.6 / k); fill(ctx, G.ol); }
  for (const [x, y, r] of blobs) { el(ctx, x, y, r); fill(ctx, G.dk); }
  for (const [x, y, r] of blobs) { el(ctx, x - 2, y - 4, r * 0.84); fill(ctx, G.c); }
  for (const [x, y, r] of [[-22, -20, 15], [15, -24, 16], [-2, -38, 13], [-33, 4, 10], [27, 2, 10], [0, 4, 13]]) { el(ctx, x, y, r, r * 0.8); fill(ctx, G.lt); }
  for (const [x, y] of [[-26, -27], [-5, -44], [12, -31]]) { el(ctx, x, y, 5, 2.8, -0.5); fill(ctx, G.hi); }
  if (stage === 3) for (const [x, y, q] of [[-24, 8, 0], [22, 6, 1], [0, -16, 2], [-1, 22, 3]]) { ctx.save(); ctx.translate(x, y + Math.sin(t * 3 + q + bob) * 1.4); if (fruit) fruit(ctx, 21); else { cel(ctx, E(0, 0, 9), P, { w: 3 }); } ctx.restore(); spark(ctx, x + 8, y - 8, 9 * Math.max(0, Math.sin(t * 2.4 + q * 1.7)), '#ffffff'); }
  else if (stage === 2) for (const [x, y] of [[-22, 4], [20, -2], [0, -24]]) cel(ctx, E(x, y, 6), P, { w: 3 });
  ctx.restore();
}

// Rounded item tray behind dropped items, edged in the rarity colour.
export function dropFrame(ctx, x, y, s, accent) {
  const P = pal(accent || '#b8c4d0'), k = s / 32; ctx.save(); ctx.translate(x - s / 2, y - s / 2); ctx.scale(k, k);
  rr(ctx, 1.4, 3, 29.4, 29.4, 7); fill(ctx, 'rgba(10,20,40,0.35)'); rr(ctx, 1, 1, 30, 30, 7); fill(ctx, P.ol); rr(ctx, 2.6, 2.6, 26.8, 26.8, 5.6); fill(ctx, P.c); rr(ctx, 2.6, 2.6, 26.8, 12, 5.6); fill(ctx, P.lt); rr(ctx, 5, 5, 22, 22, 4); ctx.fillStyle = lin(ctx, 0, 5, 0, 27, ['#2b3f63', '#16223c']); ctx.fill(); line(ctx, [6, 4, 12, 4], '#ffffff', 1.5); ctx.restore();
}
export const ICONS = { seed, gem: gemIcon, fist, tool_wood: tool('#c98a4a'), tool_stone: tool('#9aa0b4'), tool_iron: tool('#e2e7f3'), tool_diamond: tool('#46dfe6'), tool_wrench: wrench, ui_craft: hammer, pack };
