// Art for machines, animals, weather machines, hand items, food, fish and the
// icons in dialog titles. Importing this file adds them to ART and ICONS.
import { SKIN, pal, alpha, rr, poly, el, fill, stroke, line, curve, lin, rad, cel, E, R, spark, glow, LIGHT } from './core.js';
import { ART, ANIM, OBJECTS } from './blocks.js';
import { ICONS, cutGem, gemIcon } from './items.js';

const TAU = Math.PI * 2;
const wave = (f, p = 0) => Math.sin((f + p) * TAU);
const def = (name, paint, anim) => { ART[name] = paint; OBJECTS.add(name); if (anim) ANIM.add(name); };
const S = { w: 1.6, sh: [-1.8, -2.2], li: [1.4, 1.8] };
const STEEL = pal('#aab6cc'), DARK = pal('#4a5470'), WOOD = pal('#c98a4a'), GOLD = pal('#ffc93a'), RED = pal('#ef4a4a'), WHITE = pal('#f2f5fc'), LEAF = pal('#5cc234'), CREAM = pal('#fff0c8');
const shadow = (ctx, w = 11) => { el(ctx, 16, 30.6, w, 1.6); fill(ctx, 'rgba(12,10,40,0.3)'); };
const glass = (ctx, x, y, w, h, r, top = '#6fd8ff', bottom = '#1f6fb0') => { rr(ctx, x, y, w, h, r); fill(ctx, lin(ctx, x, y, x, y + h, [top, bottom])); line(ctx, [x + 2, y + h * 0.55, x + w * 0.42, y + 1.8], 'rgba(255,255,255,0.45)', 1.5); };

// --- machines ----------------------------------------------------------------
// The item for sale or on show is drawn on top by features.js, see TILE_ITEM.
def('vending', (ctx) => {
  shadow(ctx, 13); cel(ctx, R(3.4, 1.6, 25.2, 29, 3.6), RED, S);
  rr(ctx, 5.8, 4.4, 15.4, 16.4, 2.4); fill(ctx, RED.ol); glass(ctx, 7, 5.6, 13, 14, 1.6, '#2f4a78', '#16223c');
  rr(ctx, 23, 5, 3.6, 5, 1); fill(ctx, '#aef7c0'); for (const y of [12.6, 15.6, 18.6]) { el(ctx, 24.8, y, 1.2); fill(ctx, GOLD.c); }
  rr(ctx, 7, 23, 13, 4.6, 1.4); fill(ctx, RED.ol); rr(ctx, 8.2, 24, 10.6, 1.5, 0.7); fill(ctx, RED.dp); rr(ctx, 23.6, 22.4, 2.6, 4.6, 0.8); fill(ctx, RED.ol);
});
def('display', (ctx) => {
  shadow(ctx, 12); cel(ctx, 'M5 24H27L29 30.6H3Z', STEEL, S); cel(ctx, R(4.4, 21.6, 23.2, 3.6, 1.6), GOLD, { ...S, w: 1.4 });
  rr(ctx, 5, 2, 22, 19.6, 5); fill(ctx, 'rgba(150,215,255,0.26)'); stroke(ctx, '#3d6f98', 1.5); line(ctx, [8, 13, 8, 8, 11, 5], 'rgba(255,255,255,0.8)', 1.6);
});
def('storage', (ctx) => {
  shadow(ctx, 13); cel(ctx, R(3, 8, 26, 22.4, 3), WOOD, { ...S, in: (c) => { for (const y of [15, 21, 26.4]) { c.fillStyle = WOOD.dp; c.fillRect(0, y, 32, 1.1); } } });
  cel(ctx, R(2, 4.6, 28, 7.6, 3), pal('#dba35e'), S); for (const x of [7, 22]) { rr(ctx, x, 4.6, 3.2, 25.6, 0.8); fill(ctx, STEEL.dk); rr(ctx, x + 0.6, 5, 1, 24.8, 0.5); fill(ctx, STEEL.lt); }
  cel(ctx, R(13.2, 9.6, 5.6, 7, 1.6), GOLD, { ...S, w: 1.3 }); el(ctx, 16, 12.6, 1.1); fill(ctx, GOLD.ol);
});
// a pirate's chest: round lid, gold bands, and light from the crack
def('treasure', (ctx) => {
  shadow(ctx, 13); glow(ctx, 16, 17, 13, '#ffd95a', 0.45);
  cel(ctx, R(3, 16, 26, 14.4, 2.6), pal('#a8602c'), { ...S, in: (c) => { for (const y of [21, 26]) { c.fillStyle = '#7a3f1c'; c.fillRect(0, y, 32, 1.1); } } });
  cel(ctx, 'M3 16.4C3 8.4 7 5.4 12 5.4H20C25 5.4 29 8.4 29 16.4Z', pal('#c4753a'), { ...S, in: (c) => { c.fillStyle = '#8e4c22'; c.fillRect(0, 11, 32, 1.1); } });
  rr(ctx, 4, 15.4, 24, 1.8, 0.9); fill(ctx, '#ffe98a');
  for (const x of [6, 22.6]) { rr(ctx, x, 6.6, 3.4, 23.2, 0.9); fill(ctx, GOLD.dk); rr(ctx, x + 0.6, 7, 1.1, 22.4, 0.5); fill(ctx, GOLD.lt); }
  cel(ctx, R(12.6, 12.6, 6.8, 8.2, 1.8), GOLD, { ...S, w: 1.3 }); el(ctx, 16, 16, 1.3); fill(ctx, GOLD.ol); rr(ctx, 15.4, 16, 1.2, 3, 0.4); fill(ctx, GOLD.ol);
});
const heart = 'M16 25.6C8 20.4 8.4 14.6 12.2 14.4C14.4 14.3 15.6 16 16 17C16.4 16 17.6 14.3 19.8 14.4C23.6 14.6 24 20.4 16 25.6Z';
def('donation', (ctx) => {
  shadow(ctx, 12); cel(ctx, R(4, 9.4, 24, 21, 3), pal('#5aa8f0'), S); cel(ctx, R(3, 5.4, 26, 6, 2.4), pal('#7cc0ff'), S);
  rr(ctx, 10, 7.2, 12, 2.2, 1.1); fill(ctx, '#17335c'); cel(ctx, heart, pal('#ff6a8a'), { ...S, w: 1.3 }); spark(ctx, 12.8, 17.6, 2);
});
def('mailbox', (ctx) => {
  shadow(ctx, 6); cel(ctx, R(13.8, 18, 4.4, 13, 1), WOOD, { ...S, w: 1.4 });
  cel(ctx, 'M4 20V11C4 5.6 8 4 11 4H23C27.4 4 29 8 29 11V20Z', pal('#4f8ff0'), S); cel(ctx, 'M4 20V11C4 6.4 7 5 9.4 5S14.6 6.4 14.6 11V20Z', pal('#8fbcff'), { ...S, w: 1.4 });
  rr(ctx, 6.4, 11, 6, 1.8, 0.9); fill(ctx, '#17335c'); line(ctx, [24, 12, 24, 5], '#7a1d2c', 3); line(ctx, [24, 12, 24, 5], '#ff6b6b', 1.4); rr(ctx, 23.4, 3, 5, 3.6, 0.8); fill(ctx, RED.c);
});
def('bulletin', (ctx) => {
  for (const x of [5, 23.6]) cel(ctx, R(x, 14, 3.4, 17, 0.8), pal('#8a5a34'), { ...S, w: 1.3 });
  cel(ctx, R(2, 3, 28, 20.4, 2.4), pal('#a86a38'), S); rr(ctx, 4.6, 5.6, 22.8, 15.2, 1.2); fill(ctx, '#e2b478');
  for (const [x, y, w, h, c, a] of [[6.6, 7.4, 7, 8, '#ffffff', -0.08], [15.6, 7, 9, 6, '#fff3a8', 0.06], [16.6, 14.4, 8, 5, '#a8e8ff', -0.04]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); rr(ctx, 0.4, 0.8, w, h, 0.6); fill(ctx, 'rgba(70,35,20,0.35)'); rr(ctx, 0, 0, w, h, 0.6); fill(ctx, c); for (let i = 1.8; i < h - 1; i += 1.8) line(ctx, [1.2, i, w - 1.4, i], 'rgba(40,40,80,0.4)', 0.6); el(ctx, w / 2, 0.6, 0.9); fill(ctx, RED.c); ctx.restore(); }
});
// in the world features.js draws the number that was rolled; icons show a five
def('dice', (ctx) => { cel(ctx, R(1.6, 1.6, 28.8, 28.8, 7), WHITE, { ...S, sh: [-3, -3.6], li: [2.2, 2.6] }); if (LIGHT.k !== 1) dicePips(ctx, 5); });
export function dicePips(ctx, n) {
  const a = 9.6, b = 16, c = 22.4, P = { 1: [[b, b]], 2: [[a, a], [c, c]], 3: [[a, a], [b, b], [c, c]], 4: [[a, a], [c, a], [a, c], [c, c]], 5: [[a, a], [c, a], [b, b], [a, c], [c, c]], 6: [[a, a], [c, a], [a, b], [c, b], [a, c], [c, c]] }[n] || [];
  for (const [x, y] of P) { el(ctx, x, y, n === 1 ? 3.6 : 2.7); fill(ctx, n === 1 ? '#e23b52' : '#2a2440'); }
}
def('musicnote', (ctx) => {
  rr(ctx, 2.4, 2.4, 27.2, 27.2, 8); fill(ctx, 'rgba(120,90,240,0.34)'); stroke(ctx, 'rgba(70,40,150,0.8)', 1.5);
  const N = 'M12 22.6V8.4L24 5.6V19.6'; curve(ctx, N, '#2b1a5c', 5); el(ctx, 9.8, 22.8, 4.4, 3.6, -0.3); fill(ctx, '#2b1a5c'); el(ctx, 21.8, 19.8, 4.4, 3.6, -0.3); fill(ctx, '#2b1a5c');
  curve(ctx, N, '#ffffff', 2.2); el(ctx, 9.8, 22.8, 3, 2.3, -0.3); fill(ctx, '#ffffff'); el(ctx, 21.8, 19.8, 3, 2.3, -0.3); fill(ctx, '#ffffff'); line(ctx, [12, 11.4, 24, 8.6], '#ffffff', 2.2);
});
def('jammer', (ctx, e, r, f) => {
  shadow(ctx, 11); line(ctx, [16, 18, 16, 7], DARK.ol, 4.2); line(ctx, [16, 18, 16, 7], STEEL.lt, 1.8);
  for (let i = 0; i < 2; i++) { const k = (f + i / 2) % 1; for (const s of [0, Math.PI]) { ctx.beginPath(); ctx.arc(16, 6.4, 3.4 + k * 8, s - 0.7, s + 0.7); stroke(ctx, alpha('#ff7ad0', 0.9 * (1 - k)), 1.6); } }
  el(ctx, 16, 6.4, 2.8); fill(ctx, '#7a1d4c'); el(ctx, 16, 6.4, 1.8); fill(ctx, '#ff7ad0');
  cel(ctx, R(5, 16.4, 22, 14, 3), DARK, S); rr(ctx, 8, 19.4, 10, 5.4, 1.2); fill(ctx, '#0f2f2a'); const p = [8.6, 22]; for (let i = 1; i <= 8; i++) p.push(8.6 + i * 1.1, 22 + Math.sin(i * 1.7 + f * TAU) * 1.7); line(ctx, p, '#6fffb0', 0.9);
  el(ctx, 22.6, 21, 2); fill(ctx, GOLD.c); rr(ctx, 8, 27, 15, 1.4, 0.7); fill(ctx, DARK.ol);
}, true);
def('passdoor', (ctx) => {
  cel(ctx, 'M3 31V6C3 2.6 5 1 8 1H24C27 1 29 2.6 29 6V31Z', DARK, S); cel(ctx, 'M6 31V7.4C6 5 7 4 9 4H23C25 4 26 5 26 7.4V31Z', pal('#7fa0d8'), { ...S, w: 1.2, in: (c) => { c.fillStyle = 'rgba(20,30,80,0.25)'; c.fillRect(0, 17, 32, 1.4); } });
  rr(ctx, 9, 7, 9, 7.6, 1.6); fill(ctx, '#17335c'); rr(ctx, 10, 8, 7, 2.2, 0.6); fill(ctx, '#6fffb0'); for (let i = 0; i < 6; i++) { rr(ctx, 10 + (i % 3) * 2.5, 11 + (i / 3 | 0) * 1.8, 1.8, 1.2, 0.4); fill(ctx, '#d8e4ff'); }
  cel(ctx, E(22, 18.6, 1.9), GOLD, { ...S, w: 1.1 });
});
def('gemmachine', (ctx, e, r, f) => {
  shadow(ctx, 13); glow(ctx, 16, 11, 15, '#5cc8ff', 0.28 + 0.14 * wave(f)); cel(ctx, R(4, 17, 24, 13.6, 3), pal('#8a5cf0'), S);
  rr(ctx, 6, 1.6, 20, 17, 8); fill(ctx, 'rgba(150,215,255,0.3)'); stroke(ctx, '#3b2a78', 1.6); cutGem(ctx, 16, 10 + wave(f) * 0.9, 0.62, '#a4ecff', '#2f9fe6'); line(ctx, [9, 11, 9, 7, 11.6, 4.6], 'rgba(255,255,255,0.8)', 1.4);
  cel(ctx, R(3, 16, 26, 4, 1.8), GOLD, { ...S, w: 1.3 }); rr(ctx, 9.6, 23, 12.8, 5, 1.6); fill(ctx, '#2a1a5c'); for (let i = 0; i < 3; i++) { el(ctx, 12.6 + i * 3.4, 25.5, 1.1); fill(ctx, Math.floor(f * 3) === i ? '#fff3a8' : '#6a50b8'); }
}, true);

// --- animals ------------------------------------------------------------------
def('chicken', (ctx, e, r, f) => {
  const peck = Math.max(0, wave(f)) ** 6 * 2.4; shadow(ctx, 12);
  for (const x of [14, 19]) line(ctx, [x, 24, x, 28], '#c46a10', 1.7);
  cel(ctx, 'M5 13C3.4 10.6 5 8.6 7 10C10 13.6 14 13 18 12.4C24 11.8 26 16 25 20C24 25 19 26.6 14 26C8 25.4 5.4 19.6 5 13Z', WHITE, S); cel(ctx, 'M11 17C14 15.6 18.6 17 18.8 19.6C17 23 11.6 22.4 11 17Z', pal('#dfe6f4'), { ...S, w: 1.1 });
  ctx.save(); ctx.translate(0, peck); cel(ctx, 'M20.6 5.6C19.4 3 21.6 2.4 22.4 3.8C22.6 1.8 25 2 24.8 4C26.6 3.2 27.4 5 26 6.4Z', RED, { ...S, w: 1.2 }); cel(ctx, E(23, 9.6, 5, 5), WHITE, S); cel(ctx, 'M27 8.6L31 10.4L27 12Z', pal('#ffb02e'), { ...S, w: 1.1 }); el(ctx, 25.6, 13.6, 1.4, 2); fill(ctx, RED.c); el(ctx, 24.4, 8.8, 1.2, 1.5); fill(ctx, '#2a2040'); el(ctx, 24, 8.3, 0.45); fill(ctx, '#fff'); ctx.restore();
  cel(ctx, 'M4 26C8 24.6 24 24.6 28 26C28 30 25 31 16 31S4 30 4 26Z', pal('#e8b850'), { ...S, w: 1.4, in: (c) => { for (let x = 4; x < 30; x += 4) line(c, [x, 25, x + 3, 31], '#b98426', 1); } });
}, true);
def('cow', (ctx, e, r, f) => {
  const t = wave(f) * 2; shadow(ctx, 12); curve(ctx, `M5 14Q1 ${17 + t} 3 ${23 + t}`, '#3a2a40', 2.6); el(ctx, 3, 24 + t, 1.7, 2.2); fill(ctx, '#3a2a40');
  for (const x of [7, 12, 18, 22.6]) cel(ctx, R(x, 22, 3.4, 8.6, 0.8), WHITE, { ...S, w: 1.2, in: (c) => { c.fillStyle = '#4a3a50'; c.fillRect(0, 28.4, 32, 4); } });
  cel(ctx, R(4.4, 11.4, 21, 14, 6), WHITE, { ...S, in: (c) => { el(c, 10, 14.6, 4.4, 3.4, 0.3); fill(c, '#4a3a50'); el(c, 17, 21.6, 3.6, 2.6, -0.3); fill(c, '#4a3a50'); } }); cel(ctx, E(14.6, 25.8, 2.8, 1.8), pal('#ffa8bc'), { ...S, w: 1 });
  for (const s of [-1, 1]) cel(ctx, `M${24 + s * 4} 5.6L${24 + s * 6.4} 2.4L${24 + s * 2.4} 4.4Z`, CREAM, { ...S, w: 1.1 });
  cel(ctx, R(18.6, 4.6, 10.8, 12.6, 4.6), WHITE, { ...S, in: (c) => { el(c, 20, 6.4, 3.4, 4); fill(c, '#4a3a50'); } }); cel(ctx, E(24, 14.6, 5.6, 3.4), pal('#ffb4c4'), { ...S, w: 1.3 }); for (const x of [22, 26]) { el(ctx, x, 14.8, 0.8, 1.1); fill(ctx, '#7a2c48'); }
  for (const x of [21.6, 26.4]) { el(ctx, x, 9, 1.3, 1.6); fill(ctx, x < 24 ? '#ffffff' : '#2a2040'); } el(ctx, 21.6, 9.2, 0.8, 1); fill(ctx, '#2a2040');
}, true);

// --- weather machines: one console, a different little scene in the dome -------
const SCENES = {
  night: ['#101a4c', '#3a4aa0', (c, f) => { el(c, 18, 9, 4); fill(c, '#fff3c0'); el(c, 20, 8, 3.6); fill(c, '#1a2660'); for (const [x, y, p] of [[9, 7, 0], [11, 14, 0.4], [23, 15, 0.7]]) spark(c, x, y, 1.6 + wave(f, p) * 0.5); }],
  rain: ['#4a6488', '#8fb0cc', (c, f) => { for (const [x, p] of [[10, 0], [14, 0.4], [18, 0.75], [22, 0.2]]) { const y = 9 + ((f * 2 + p) % 1) * 9; line(c, [x, y, x - 0.8, y + 2.4], '#bfe8ff', 1.2); } for (const [x, y, q] of [[12, 8, 3], [16, 7, 3.8], [20, 8, 3]]) { el(c, x, y, q); fill(c, '#e4ecf8'); } }],
  snow: ['#7fb4e4', '#dff2ff', (c, f) => { el(c, 16, 22, 11, 5); fill(c, '#ffffff'); for (const [x, p] of [[9, 0], [13, 0.5], [18, 0.25], [23, 0.7]]) { el(c, x + wave(f, p), 4 + ((f + p) % 1) * 13, 1.1); fill(c, '#ffffff'); } }],
  sunset: ['#ff7a5c', '#ffd27a', (c, f) => { glow(c, 16, 15, 9, '#fff0a0', 0.5 + wave(f) * 0.15); el(c, 16, 15.6, 4.6); fill(c, '#fff3b0'); c.fillStyle = '#7a3a78'; c.fillRect(4, 16, 24, 6); line(c, [10, 18, 22, 18], '#ffb070', 0.9); }],
  space: ['#0a0820', '#2a1550', (c, f) => { el(c, 15.4, 11, 4.2); fill(c, '#ff9a6a'); el(c, 14.4, 10, 2.6); fill(c, '#ffc49a'); c.save(); c.translate(15.4, 11); c.rotate(-0.35); c.beginPath(); c.ellipse(0, 0, 7.4, 1.9, 0, 0, TAU); stroke(c, '#ffe0a0', 1); c.restore(); for (const [x, y, p] of [[9, 6, 0], [23, 7, 0.5], [22, 16, 0.3]]) spark(c, x, y, 1.3 + wave(f, p) * 0.5); }],
};
for (const [kind, [top, bottom, scene]] of Object.entries(SCENES)) def('weather_' + kind, (ctx, e, r, f) => {
  shadow(ctx, 13); rr(ctx, 5, 1.6, 22, 21, 10); ctx.save(); fill(ctx, lin(ctx, 0, 2, 0, 21, [top, bottom])); ctx.clip(); scene(ctx, f); ctx.restore();
  rr(ctx, 5, 1.6, 22, 21, 10); stroke(ctx, STEEL.ol, 1.7); line(ctx, [8.4, 12, 8.6, 8, 11.6, 4.8], 'rgba(255,255,255,0.75)', 1.4);
  cel(ctx, 'M4 20.4H28L29.6 30.6H2.4Z', STEEL, S); cel(ctx, R(3, 18.8, 26, 3.6, 1.7), GOLD, { ...S, w: 1.3 });
  for (const [x, c] of [[9, '#52c76a'], [14, '#ffd24a'], [19, '#ff6b6b']]) { el(ctx, x, 26.4, 1.7); fill(ctx, STEEL.ol); el(ctx, x, 26.2, 1.1); fill(ctx, c); } rr(ctx, 22, 24.6, 3.6, 3.6, 1); fill(ctx, STEEL.ol);
}, true);

// --- hand items ------------------------------------------------------------------
const can = (hex, big) => (ctx) => {
  const P = pal(hex); cel(ctx, R(9, 11, 14, 19.6, 3.4), P, S); cel(ctx, 'M11 11C11 7.6 13 6.6 14 6.6H18C19 6.6 21 7.6 21 11Z', STEEL, S); cel(ctx, R(13.6, 2.8, 4.8, 4.4, 1.2), RED, { ...S, w: 1.3 });
  for (const [x, y] of [[8.6, 3], [5.6, 5], [8, 7]]) { el(ctx, x, y, 1.1); fill(ctx, '#bff5a0'); }
  cel(ctx, 'M16 27C10.6 23.6 11 17.6 16 14.6C21 17.6 21.4 23.6 16 27Z', big ? GOLD : LEAF, { ...S, w: 1.2 }); curve(ctx, 'M16 26V18', big ? GOLD.dp : LEAF.dp, 1.1);
};
const hand = {
  tool_rod(ctx) { curve(ctx, 'M5 28.6Q17 19 25.6 3.6', WOOD.ol, 4.6); curve(ctx, 'M5 28.6Q17 19 25.6 3.6', WOOD.lt, 2); curve(ctx, 'M25.6 3.6Q28.4 11 27 19', '#f2fbff', 0.9); cel(ctx, E(27, 21, 2.4, 2.8), RED, { ...S, w: 1.2 }); cel(ctx, E(12.6, 24.4, 3.2), STEEL, { ...S, w: 1.3 }); line(ctx, [4, 29.4, 8.4, 26], '#4a2a20', 4); },
  use_spray: can('#5aa8f0'), use_superspray: can('#a65cf5', true),
  use_doormover(ctx) { ctx.save(); ctx.translate(6.4, 3.4); ctx.scale(0.6, 0.72); ART.door(ctx); ctx.restore(); for (const s of [0, 1]) { ctx.save(); ctx.translate(16, 28.4); if (s) ctx.scale(-1, 1); cel(ctx, 'M4 -1.6H8.6V-4.2L14 0L8.6 4.2V1.6H4Z', LEAF, { ...S, w: 1.3 }); ctx.restore(); } },
  use_firework(ctx) { line(ctx, [16, 22, 16, 31], '#6a4020', 2.2); cel(ctx, R(11.4, 9.4, 9.2, 15, 1.4), pal('#4f8ff0'), { ...S, in: (c) => { for (const y of [10, 17]) { poly(c, [8, y + 6, 24, y, 24, y + 3, 8, y + 9]); fill(c, '#ffffff'); } } }); cel(ctx, 'M10 10L16 1.4L22 10Z', RED, S); for (const [x, y] of [[6, 8], [26, 7], [26, 18], [5, 19]]) spark(ctx, x, y, 2.8, '#ffd24a'); },
  use_confetti(ctx) { cel(ctx, 'M4 28.6L11 12.4C15 13 19.4 17.4 20 21.4Z', GOLD, { ...S, in: (c) => { for (const k of [0, 6]) { poly(c, [4 + k, 14, 7 + k, 12, 18 + k, 28, 15 + k, 30]); fill(c, '#ff7ab8'); } } }); cel(ctx, 'M11 12.4C14 11 21.4 18.4 20 21.4C17 21.4 11 15.6 11 12.4Z', CREAM, { ...S, w: 1.2 }); for (const [x, y, c, a] of [[15, 5, '#ff6b6b', 0.4], [21, 9, '#52c76a', 1], [27, 5, '#5cc8ff', 0.2], [25, 14, '#ffd24a', 0.8], [28, 20, '#ff7ab8', 0.3], [19, 3, '#c98aff', 1.2]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); rr(ctx, -1.8, -1.2, 3.6, 2.4, 0.5); fill(ctx, c); ctx.restore(); } },
  use_megaphone(ctx) { cel(ctx, R(8.6, 18, 5, 10, 2), DARK, S); cel(ctx, 'M5 12H13L25 4V27L13 20H5C3.4 20 3 18.6 3 16S3.4 12 5 12Z', pal('#ff8a3a'), S); cel(ctx, E(25, 15.5, 3, 11.4), CREAM, S); for (const a of [-0.5, 0, 0.5]) line(ctx, [29, 15.5 + a * 14, 31, 15.5 + a * 18], '#ffd24a', 1.6); },
  food_egg(ctx) { cel(ctx, 'M16 3.4C22 3.4 26.6 13 26 20C25.6 26 21.6 29.4 16 29.4S6.4 26 6 20C5.4 13 10 3.4 16 3.4Z', pal('#ffe9cf'), S); el(ctx, 11.6, 13, 1.7, 3.2, 0.4); fill(ctx, '#ffffff'); },
  food_milk(ctx) { cel(ctx, 'M11.6 3H20.4V9C20.4 11 25 12.6 25 16.6V27C25 29.4 23.6 30.4 21.6 30.4H10.4C8.4 30.4 7 29.4 7 27V16.6C7 12.6 11.6 11 11.6 9Z', WHITE, S); cel(ctx, R(10.8, 1.6, 10.4, 4.4, 1.4), pal('#4f9bf5'), { ...S, w: 1.3 }); rr(ctx, 7, 17.6, 18, 7.6, 0); fill(ctx, '#5aa8f0'); cel(ctx, 'M16 24.4C12.6 24.4 12.8 21.4 16 17.6C19.2 21.4 19.4 24.4 16 24.4Z', WHITE, { w: 0, flat: true }); },
  food_omelette(ctx) { cel(ctx, E(16, 19, 14, 9.6), WHITE, S); cel(ctx, 'M4.6 18C6 11 24 9 27.4 17C26 24.6 7 26 4.6 18Z', pal('#ffd24a'), S); curve(ctx, 'M8 18.6Q16 15 24.6 17.4', '#d8901c', 1.3); for (const [x, y, c] of [[12, 15, '#52c76a'], [19, 14, '#ef4a4a'], [22, 19, '#52c76a'], [14, 21, '#ef4a4a']]) { el(ctx, x, y, 1.3, 1); fill(ctx, c); } },
  food_cake(ctx) { cel(ctx, E(16, 26.6, 14, 3.8), WHITE, S); cel(ctx, 'M5 14H27V24C27 28 5 28 5 24Z', pal('#e8a860'), { ...S, in: (c) => { c.fillStyle = '#fff3e0'; c.fillRect(0, 19, 32, 2.2); } }); cel(ctx, 'M4.6 14C4.6 9 27.4 9 27.4 14C27.4 17.6 25 18.6 23.6 16.6C22 19.6 19.4 19.4 18 16.8C16.4 20.4 13.6 20 12.4 17C11 19.6 8.4 19.4 7.4 17C6 18 4.6 17 4.6 14Z', pal('#ff9ac0'), S); cel(ctx, E(16, 9, 3), RED, { ...S, w: 1.3 }); curve(ctx, 'M16 6Q16.4 3.6 18.6 3', '#2f7a2f', 1.3); },
  bait_worm(ctx) { const W = 'M6 25C4 17 11 15 13 19S19 26 21.4 19S20 8 25.4 7.4'; curve(ctx, W, '#7a2c48', 8); curve(ctx, W, '#ff8aa8', 5); curve(ctx, W, '#ffc0d0', 1.4); el(ctx, 25.8, 6.8, 0.9); fill(ctx, '#2a2040'); },
  bait_lure(ctx) { curve(ctx, 'M16 3V8', STEEL.ol, 1.8); el(ctx, 16, 3, 1.8); stroke(ctx, STEEL.dk, 1.3); cel(ctx, 'M16 7C22 11 22 19 16 24C10 19 10 11 16 7Z', pal('#ff5a8a'), { ...S, in: (c) => { poly(c, [6, 18, 26, 12, 26, 15.6, 6, 21.6]); fill(c, '#ffe36a'); } }); el(ctx, 16, 11.6, 1.4); fill(ctx, '#fff'); curve(ctx, 'M16 24V27C16 30.6 21 30.4 21 26.8', STEEL.ol, 2.6); curve(ctx, 'M16 24V27C16 30.6 21 30.4 21 26.8', STEEL.lt, 1); spark(ctx, 23.4, 8, 3.6, '#ffe36a'); },
  fish(ctx, hex) {
    if (hex === '#7a5a3a') { cel(ctx, 'M9 4H19V16C22 18 28 18 28 23V26H9Z', pal(hex), S); cel(ctx, R(8, 25, 21, 3.6, 1.4), pal('#4a3426'), S); for (const y of [9, 13]) line(ctx, [15, y, 19.6, y], '#ffe0a0', 1.3); return; }
    const P = pal(hex || '#9fb4c8'); cel(ctx, 'M8 16L1.6 9.4C1 13 2.4 14.6 2.4 16S1 19 1.6 22.6Z', P, S); cel(ctx, 'M12 9.6C14 5.4 18.6 5 21 5.6L20.4 10Z', P, { ...S, w: 1.4 });
    cel(ctx, 'M6.4 16C10 8.4 22 6.4 28 12.6C30 14.6 30.4 15.6 30.4 16.4C29 22.4 14 26.4 6.4 16Z', P, { ...S, in: (c) => { for (const x of [12.6, 17.4]) curve(c, `M${x} 8Q${x + 3} 16 ${x} 25`, alpha(P.hi, 0.75), 1.8); } });
    el(ctx, 25, 14, 2.1); fill(ctx, '#fff'); el(ctx, 25.5, 14.2, 1.1); fill(ctx, '#22203a'); curve(ctx, 'M20.4 11Q18.4 15.6 20.6 20', P.dp, 1.3); el(ctx, 8.6, 6, 1.1); stroke(ctx, '#bfe8ff', 0.8); el(ctx, 27, 5, 1.6); stroke(ctx, '#bfe8ff', 0.9);
  },
};

// --- icons for dialog titles and menu buttons -----------------------------------------
const person = (ctx, x, y, k, hex) => { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); cel(ctx, 'M-10 15C-10 6 -6 3.6 0 3.6S10 6 10 15Z', pal(hex), S); cel(ctx, E(0, -3.4, 6.6, 6.8), SKIN, S); cel(ctx, 'M-7 -3C-8 -13 8 -13 7 -3C5 -6.4 -1 -5.4 -3 -7.4C-4 -5 -6 -5 -7 -3Z', pal('#7a4a2a'), { ...S, w: 1.4 }); ctx.restore(); };
const ui = {
  ui_player: (ctx) => person(ctx, 16, 15.4, 1.05, '#4f9bf5'), ui_friends: (ctx) => { person(ctx, 21.6, 13, 0.8, '#52c76a'); person(ctx, 11.4, 17.4, 0.86, '#ff8a5a'); },
  ui_trade: (ctx) => { cel(ctx, 'M3 11.4H19V6.4L29 13.4L19 20.4V15.6H3Z', LEAF, S); ctx.save(); ctx.translate(32, 10.4); ctx.scale(-1, 1); cel(ctx, 'M3 11.4H19V8.4L28 14L19 19.6V15.6H3Z', pal('#19b9ff'), S); ctx.restore(); },
  ui_gift: (ctx) => { cel(ctx, R(4.6, 13, 22.8, 17, 2), pal('#ff6a8a'), S); cel(ctx, R(3, 8.6, 26, 6.4, 2), pal('#ff8fa8'), S); rr(ctx, 13.4, 8.6, 5.2, 21.4, 0); fill(ctx, GOLD.c); for (const s of [-1, 1]) cel(ctx, `M16 8.4C${16 + s * 3} 1 ${16 + s * 12} 1.6 ${16 + s * 9} 6.4C${16 + s * 8} 8.4 ${16 + s * 4} 8.8 16 8.4Z`, GOLD, { ...S, w: 1.3 }); },
  ui_quest: (ctx) => { cel(ctx, R(5.4, 3, 21.2, 27, 2.6), CREAM, S); cel(ctx, R(10.4, 1.2, 11.2, 5, 1.8), pal('#c98a4a'), { ...S, w: 1.3 }); for (const [y, on] of [[11, 1], [17.4, 1], [23.8, 0]]) { rr(ctx, 8.4, y - 2, 4, 4, 1); stroke(ctx, '#8a5a34', 1); if (on) line(ctx, [8.8, y, 10.4, y + 1.8, 13.4, y - 2.6], '#2f9a48', 1.8); line(ctx, [15.4, y, 23, y], '#b98a54', 1.6); } },
  ui_trophy: (ctx) => { for (const s of [-1, 1]) { const d = `M${16 + s * 8} 7C${16 + s * 15} 5 ${16 + s * 14} 16 ${16 + s * 6} 16.4`; curve(ctx, d, GOLD.ol, 4.6); curve(ctx, d, GOLD.c, 2); } cel(ctx, R(13.6, 18, 4.8, 8, 1), GOLD, S); cel(ctx, 'M7.6 3H24.4C24.4 14 22 20 16 20S7.6 14 7.6 3Z', GOLD, S); cel(ctx, R(8.6, 24.6, 14.8, 5.4, 1.6), pal('#8a5230'), S); spark(ctx, 12.4, 8.4, 3); },
  ui_token: (ctx) => { cel(ctx, E(16, 16, 13.4), pal('#ff9f3a'), S); cel(ctx, E(16, 16, 9.4), GOLD, { ...S, w: 1.2 }); const p = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, q = i % 2 ? 2.9 : 6.4; p.push(16 + Math.cos(a) * q, 16 + Math.sin(a) * q); } poly(ctx, p); fill(ctx, '#fff6d0'); spark(ctx, 9.4, 8.6, 3); },
  ui_guild: (ctx) => { cel(ctx, 'M16 2L28 6V15C28 23 23 28 16 30.6C9 28 4 23 4 15V6Z', pal('#8a5cf0'), S); cel(ctx, 'M8.6 20.6L7.4 11L12.4 14.4L16 8.6L19.6 14.4L24.6 11L23.4 20.6Z', GOLD, { ...S, w: 1.3 }); },
  ui_worlds: (ctx) => { cel(ctx, E(16, 16, 13.4), pal('#3aa8e8'), { ...S, in: (c) => { for (const d of ['M4 11C8 6 14 8 15 12S9 18 8 21S3 18 2 15Z', 'M18 5C22 3 27 7 28 11C25 13 21 12 20 9Z', 'M17 18C21 15 26 17 27 20C25 26 20 29 18 28C19 24 16 22 17 18Z']) cel(c, d, LEAF, { w: 0.9, sh: [-1, -1], li: [0.8, 0.8] }); } }); el(ctx, 10.6, 7.6, 2.6, 1.3, -0.6); fill(ctx, 'rgba(255,255,255,0.8)'); },
};

// --- games, clothes stand, magnet --------------------------------------------------------
const flag = (paint) => (ctx, e, r, f) => { shadow(ctx, 5); line(ctx, [7, 30.6, 7, 3], WOOD.ol, 4.6); line(ctx, [7, 30.6, 7, 3], '#f2f5fc', 2); const a = wave(f) * 1.4, d = `M8 3.6Q15 ${2 + a} 20 ${4.4 - a}T30 ${4 + a}V${17 + a}Q25 ${19 + a} 20 ${17.6 - a}T8 17Z`; cel(ctx, d, paint.P, { ...S, w: 1.5, in: paint.in }); cel(ctx, E(7, 2.8, 2), GOLD, { ...S, w: 1.1 }); };
def('racestart', flag({ P: pal('#42c45a'), in: (c) => { poly(c, [15.4, 6.6, 23.4, 10.6, 15.4, 14.6]); fill(c, '#ffffff'); } }), true);
def('racefinish', flag({ P: WHITE, in: (c) => { c.fillStyle = '#2a2440'; for (let x = 0; x < 6; x++) for (let y = 0; y < 5; y++) if ((x + y) % 2) c.fillRect(8 + x * 3.8, 2 + y * 3.6, 3.8, 3.6); } }), true);
const sword = (ctx) => { cel(ctx, 'M-1.8 6V-11L0 -14.4L1.8 -11V6Z', STEEL, { ...S, w: 1.2, sh: [-1, 0], li: [0.8, 0] }); cel(ctx, R(-5, 5.4, 10, 2.8, 1.2), GOLD, { ...S, w: 1.1 }); cel(ctx, R(-1.4, 8, 2.8, 6, 1.2), pal('#8a5230'), { ...S, w: 1.1 }); };
def('battle', (ctx, e, r, f) => { shadow(ctx, 13); cel(ctx, R(2.6, 3, 26.8, 27.6, 5), pal('#b83a52'), S); el(ctx, 16, 16, 10.6); fill(ctx, `rgba(255,210,90,${0.3 + 0.12 * wave(f)})`); for (const s of [-1, 1]) { ctx.save(); ctx.translate(16, 16.6); ctx.rotate(s * 0.72); ctx.scale(0.86, 0.86); sword(ctx); ctx.restore(); } for (const [x, y] of [[6.4, 7], [25.6, 7], [6.4, 26.6], [25.6, 26.6]]) { el(ctx, x, y, 1.3); fill(ctx, GOLD.c); } }, true);
def('mannequin', (ctx) => { shadow(ctx, 10); cel(ctx, 'M7 30.6C7 28 11 27.4 16 27.4S25 28 25 30.6Z', pal('#8a5230'), { ...S, w: 1.4 }); if (LIGHT.k === 1) return; line(ctx, [16, 28, 16, 20], WOOD.ol, 4); line(ctx, [16, 28, 16, 20], WOOD.lt, 1.8); cel(ctx, 'M8.6 13.6C11 11.4 21 11.4 23.4 13.6L21.4 23H10.6Z', pal('#e2b478'), S); cel(ctx, E(16, 6.8, 5, 5.4), pal('#e2b478'), S); });
def('collector', (ctx, e, r, f) => { shadow(ctx, 12); const k = (f * 2) % 1; for (const s of [-1, 1]) { ctx.save(); ctx.globalAlpha = 1 - k; curve(ctx, `M${16 + s * (5 + k * 5)} ${7 - k * 4}Q${16 + s * (10 + k * 5)} ${5 - k * 3} ${16 + s * (12 + k * 3)} ${10 - k * 3}`, '#8fe8ff', 1.5); ctx.restore(); } curve(ctx, 'M9 5V11C9 20 23 20 23 11V5', '#5a1420', 8.4); curve(ctx, 'M9 5V11C9 20 23 20 23 11V5', '#ef4a4a', 5); for (const x of [9, 23]) { rr(ctx, x - 4, 1.6, 8, 5, 0.8); fill(ctx, STEEL.ol); rr(ctx, x - 2.6, 2.8, 5.2, 3.2, 0.4); fill(ctx, '#f2f5fc'); } cel(ctx, R(5, 14.6, 22, 16, 3), DARK, S); rr(ctx, 9.4, 16.8, 13.2, 9.8, 1.8); fill(ctx, '#16223c'); rr(ctx, 9.4, 27.8, 13.2, 1.2, 0.6); fill(ctx, '#6fffb0'); }, true);

// --- event gifts and world makeovers -----------------------------------------------------
const box = (body, ribbon, extra) => (ctx) => { ctx.save(); const P = pal(body), Q = pal(ribbon); cel(ctx, R(4.6, 13, 22.8, 17, 2), P, S); cel(ctx, R(3, 8.6, 26, 6.4, 2), P, S); rr(ctx, 13.4, 8.6, 5.2, 21.4, 0); fill(ctx, Q.c); for (const s of [-1, 1]) cel(ctx, `M16 8.4C${16 + s * 3} 1 ${16 + s * 12} 1.6 ${16 + s * 9} 6.4C${16 + s * 8} 8.4 ${16 + s * 4} 8.8 16 8.4Z`, Q, { ...S, w: 1.3 }); if (extra) extra(ctx); ctx.restore(); };
const globe = (sky, ground, extra) => (ctx) => { cel(ctx, E(16, 14.6, 13), pal(sky), { ...S, in: (c) => { cel(c, 'M0 17Q8 12 16 16T34 15V34H0Z', pal(ground), { w: 1.2 }); extra(c); } }); line(ctx, [7.4, 12, 9, 8, 12, 5.4], 'rgba(255,255,255,0.8)', 1.6); cel(ctx, 'M8 26H24L26.6 31H5.4Z', GOLD, { ...S, w: 1.5 }); };
Object.assign(hand, {
  gift_winter: box('#e2364a', '#f6f8ff', (c) => { for (const [x, y] of [[8.6, 18], [23.4, 25], [8.6, 26], [23.4, 18]]) spark(c, x, y, 2.2); }),
  gift_hearts(ctx) { cel(ctx, 'M16 29C2 20 2 6 10 5C13.4 4.6 15.4 7 16 9C16.6 7 18.6 4.6 22 5C30 6 30 20 16 29Z', pal('#ff5a8a'), S); curve(ctx, 'M4.4 14Q16 19 27.6 14', '#fff0f6', 2.6); for (const s of [-1, 1]) cel(ctx, `M16 16C${16 + s * 2} 10 ${16 + s * 9} 11 ${16 + s * 7} 15.4C${16 + s * 5} 17.6 ${16 + s * 2} 17 16 16Z`, WHITE, { ...S, w: 1.2 }); },
  gift_spring(ctx) { cel(ctx, 'M16 3C22 3 26.6 12.4 26.2 20C25.8 26 21.6 29.6 16 29.6S6.2 26 5.8 20C5.4 12.4 10 3 16 3Z', pal('#8fdcff'), { ...S, in: (c) => { c.fillStyle = '#ffe36b'; c.fillRect(0, 10, 32, 3); c.fillStyle = '#ff8ab8'; c.fillRect(0, 21, 32, 3.4); const p = []; for (let i = 0; i <= 8; i++) p.push(i * 4, 17 + (i % 2) * 2.6); line(c, p, '#ffffff', 1.8); } }); },
  gift_summer(ctx) { curve(ctx, 'M10 12C10 2 22 2 22 12', '#8a5230', 4.4); curve(ctx, 'M10 12C10 2 22 2 22 12', '#e8b06a', 2); cel(ctx, 'M4 11H28L25.6 29.6H6.4Z', pal('#ffd24a'), { ...S, in: (c) => { for (const x of [8, 16, 24]) { c.fillStyle = '#ff7a5a'; c.fillRect(x - 2, 8, 4, 26); } } }); cel(ctx, E(16, 20, 4.6), pal('#fff6d0'), { ...S, w: 1.2 }); },
  gift_spooky(ctx) { cel(ctx, 'M6 12C3 20 5 30 16 30S29 20 26 12Z', pal('#7a4ac0'), S); cel(ctx, 'M8 12C4 6 11 7 12 4C14 8 18 8 20 4C21 7 28 6 24 12Z', pal('#7a4ac0'), S); line(ctx, [7, 12.4, 25, 12.4], '#ff9a3a', 2.4); for (const x of [12, 20]) { poly(ctx, [x - 2.6, 21, x, 16.6, x + 2.6, 21]); fill(ctx, '#ffb04a'); } poly(ctx, [9.6, 23.4, 13, 25, 16, 23.4, 19, 25, 22.4, 23.4, 19, 27.6, 13, 27.6]); fill(ctx, '#ffb04a'); },
  use_desert: globe('#8fdcff', '#f2cf6a', (c) => { line(c, [20, 18, 20, 9], '#2f7a3a', 4); line(c, [20, 14, 24, 14, 24, 11], '#2f7a3a', 3); line(c, [20, 18, 20, 9], '#6fce5a', 2); line(c, [20, 14, 24, 14, 24, 11], '#6fce5a', 1.3); }),
  use_ice: globe('#6fa8e8', '#f6fbff', (c) => { cel(c, 'M19 17L23.6 6L28 17Z', pal('#bfe8ff'), { w: 1, sh: [-1.4, 0] }); for (const [x, y] of [[9, 9], [14, 6], [13, 12]]) { el(c, x, y, 1); fill(c, '#fff'); } }),
  use_candy: globe('#ffd0ea', '#ff8ac4', (c) => { line(c, [20, 18, 20, 11], '#fff', 2); cel(c, E(20, 9, 4), pal('#ff5a8a'), { w: 1 }); curve(c, 'M20 9Q22 7 21.4 10.6T17.6 9', '#fff', 1); }),
});
ui.ui_race = (ctx) => ART.racefinish(ctx, null, null, 0);

// --- jobs, monster loot -------------------------------------------------------------------
def('clinic', (ctx) => { shadow(ctx, 14); for (const x of [5, 27]) { line(ctx, [x, 20, x, 30], STEEL.ol, 4); line(ctx, [x, 20, x, 30], STEEL.lt, 1.8); } cel(ctx, R(2, 17, 28, 7, 2.6), WHITE, S); cel(ctx, R(3.4, 12.6, 9, 6, 2.6), pal('#bfe8ff'), S); cel(ctx, 'M12 17.4H29.4V23.4H12Z', pal('#4cc9a0'), S); cel(ctx, R(18, 2, 11, 11, 2.4), WHITE, S); ctx.fillStyle = '#ef4a5a'; ctx.fillRect(22.2, 4, 2.6, 7); ctx.fillRect(20, 6.2, 7, 2.6); });
def('furnace', (ctx, e, r, f) => { shadow(ctx, 13); const k = wave(f); cel(ctx, 'M4 30.6V9C4 5.6 7 4 10 4H22C25 4 28 5.6 28 9V30.6Z', pal('#8b90a4'), { ...S, in: (c) => { for (const y of [11, 18, 25]) line(c, [3, y, 29, y], '#666b82', 1.4); for (const [x, y] of [[10, 4], [21, 11], [8, 18], [24, 18]]) line(c, [x, y, x, y + 7], '#666b82', 1.4); } }); cel(ctx, R(2, 3, 28, 5, 1.8), DARK, S); cel(ctx, 'M9 29V20C9 15.4 12 13.6 16 13.6S23 15.4 23 20V29Z', pal('#2e1a26'), S); for (const [x, h] of [[12, 6 + k], [16, 10 - k], [20, 6 + k]]) { poly(ctx, [x - 2.8, 28.4, x, 28.4 - h, x + 2.8, 28.4]); fill(ctx, '#ff8a2a'); poly(ctx, [x - 1.4, 28.4, x, 28.4 - h * 0.55, x + 1.4, 28.4]); fill(ctx, '#ffe36b'); } }, true);
def('stove', (ctx, e, r, f) => { shadow(ctx, 13); cel(ctx, R(3, 11, 26, 19.6, 2.6), pal('#d8505a'), S); cel(ctx, R(2, 9.4, 28, 4.4, 1.8), DARK, S); rr(ctx, 7, 17.4, 18, 9.8, 2); fill(ctx, '#2a1420'); const k = wave(f); for (const [x, h] of [[11, 5 + k], [16, 7 - k], [21, 5 + k]]) { poly(ctx, [x - 2.6, 26.4, x, 26.4 - h, x + 2.6, 26.4]); fill(ctx, '#ff9a2a'); poly(ctx, [x - 1.3, 26.4, x, 26.4 - h * 0.55, x + 1.3, 26.4]); fill(ctx, '#ffe36b'); } cel(ctx, R(9.6, 3.4, 12.8, 6.4, 1.8), STEEL, S); line(ctx, [22.4, 5.4, 27, 5.4], STEEL.ol, 2.6); for (const s of [-1, 1]) curve(ctx, `M${16 + s * 3} 2.4Q${16 + s * 3 + k * 1.4} 0.8 ${16 + s * 3} -0.6`, 'rgba(255,255,255,0.7)', 1.2); }, true);
Object.assign(hand, {
  mat_gel(ctx) { cel(ctx, 'M4 26C2 17 9 14 11 9C13 3 20 4 21 10C22 15 30 17 28 26C25 30 7 30 4 26Z', pal('#58c94e'), S); el(ctx, 13, 12, 2.2, 3, 0.3); fill(ctx, 'rgba(255,255,255,0.8)'); for (const [x, y, q] of [[20, 21, 1.8], [11, 23, 1.4], [16, 18, 1.1]]) { el(ctx, x, y, q); fill(ctx, 'rgba(230,255,220,0.7)'); } },
  mat_wing(ctx) { cel(ctx, 'M4 25C5 12 14 4 28 5C25 8 25 11 26 14C22 13.4 20 15 19.6 18.6C16 17 13 18.6 12.4 22C9 21 6 22 4 25Z', pal('#a47ae6'), S); curve(ctx, 'M6 21Q12 10 26 6.6', pal('#a47ae6').dp, 1.5); },
  mat_cap(ctx) { cel(ctx, 'M11 17H21L22 28C19 30 13 30 10 28Z', pal('#ffe6c4'), S); cel(ctx, 'M3 18C2 8 9 3 16 3S30 8 29 18C24 20.6 8 20.6 3 18Z', pal('#3fc8d8'), { ...S, in: (c) => { for (const [x, y, q] of [[10, 11, 2.6], [19, 8, 2.2], [24, 14, 1.9]]) { el(c, x, y, q); fill(c, '#e8ffff'); } } }); },
  mat_bone(ctx) { ctx.save(); ctx.translate(16, 16); ctx.rotate(0.75); cel(ctx, 'M-2.4 -7C-7 -7 -7.6 -13 -3.4 -13C-2 -13.4 -0.6 -12 0 -11C0.6 -12 2 -13.4 3.4 -13C7.6 -13 7 -7 2.4 -7V7C7 7 7.6 13 3.4 13C2 13.4 0.6 12 0 11C-0.6 12 -2 13.4 -3.4 13C-7.6 13 -7 7 -2.4 7Z', pal('#f2ecdc'), S); ctx.restore(); },
  mat_iron(ctx) { cel(ctx, 'M3 24L8 12H24L29 24Z', pal('#b9c0ce'), S); cel(ctx, 'M3 24H29V28.6H3Z', pal('#b9c0ce'), S); poly(ctx, [10, 14, 15, 14, 12.4, 21.6, 7, 21.6]); fill(ctx, 'rgba(255,255,255,0.6)'); },
  mat_gold(ctx) { cel(ctx, 'M3 24L8 12H24L29 24Z', pal('#ffc22e'), S); cel(ctx, 'M3 24H29V28.6H3Z', pal('#ffc22e'), S); poly(ctx, [10, 14, 15, 14, 12.4, 21.6, 7, 21.6]); fill(ctx, 'rgba(255,255,255,0.6)'); },
  mat_star(ctx) { cel(ctx, 'M16 3L20 12L29 13L22 19.4L24.4 29L16 23.6Z', pal('#ffd23f'), S); poly(ctx, [17.4, 9, 18.8, 13.6, 17.4, 18]); fill(ctx, 'rgba(255,255,255,0.8)'); cel(ctx, 'M12 14L8 22L4 16Z', pal('#ffe98a'), { ...S, w: 1.5 }); },
  mat_magma(ctx) { cel(ctx, E(16, 16.6, 11.6, 11.2), pal('#5a3340'), S); for (const d of ['M7 14L13 17L12 24', 'M13 17L19 11L18 6', 'M19 11L26 15']) { curve(ctx, d, '#ff7a2a', 4); curve(ctx, d, '#ffe36b', 1.6); } },
  mat_frost(ctx) { cel(ctx, 'M16 2L21 13V25L16 30L11 25V13Z', pal('#8fdcff'), S); cel(ctx, 'M7 12L10 19V26L7 28.6L4 26V19Z', pal('#c4eeff'), { ...S, w: 1.5 }); cel(ctx, 'M25 14L28 20V26L25 28.6L22 26V20Z', pal('#c4eeff'), { ...S, w: 1.5 }); poly(ctx, [15, 8, 13, 14, 13, 22, 15, 20]); fill(ctx, 'rgba(255,255,255,0.75)'); },
  mat_moon(ctx) { cel(ctx, 'M4 26C6 19 11 17 16 17S26 19 28 26C24 30 8 30 4 26Z', pal('#8f7bff'), S); cel(ctx, 'M19 3C11 2 8 11 14.6 15.4C18 17 22 15.4 23 13C17.6 13.6 15 7.6 19 3Z', pal('#ffe98a'), { ...S, w: 1.6 }); for (const [x, y] of [[10, 23], [17, 21], [22, 25]]) { el(ctx, x, y, 1.2, 1.2); fill(ctx, '#ffffff'); } },
  mat_stinger(ctx) { cel(ctx, E(10, 21, 6.6, 6.6), pal('#d08a3a'), S); cel(ctx, 'M11 14C15 5 24 3 28.6 5C22 8 20 13 17 21Z', pal('#f0506a'), S); },
  mat_kit(ctx) { curve(ctx, 'M11 10C11 4 21 4 21 10', '#5a6078', 4.4); curve(ctx, 'M11 10C11 4 21 4 21 10', '#cfd6e6', 2); cel(ctx, R(3, 9.4, 26, 19, 3.4), WHITE, S); ctx.fillStyle = '#ef4a5a'; ctx.fillRect(14, 12.6, 4.4, 12.6); ctx.fillRect(9.8, 16.8, 12.8, 4.4); },
  use_potion(ctx) { cel(ctx, 'M12.4 5H19.6V11C26 13 28 18 27 23C26 29 21 30.4 16 30.4S6 29 5 23C4 18 6 13 12.4 11Z', pal('#d8ecff'), { ...S, in: (c) => { cel(c, 'M0 18Q8 15.4 16 18T34 17V34H0Z', pal('#ff5a7a'), { w: 1 }); for (const [x, y, q] of [[12, 23, 1.6], [19, 25.4, 1.2], [20, 21, 1]]) { el(c, x, y, q); fill(c, '#ffd0da'); } } }); cel(ctx, R(11, 1.6, 10, 5, 1.6), pal('#c98a4a'), { ...S, w: 1.4 }); el(ctx, 9.6, 17, 1.3, 2.6, 0.4); fill(ctx, 'rgba(255,255,255,0.9)'); },
  use_crown(ctx) { cel(ctx, 'M4 27C2.4 21 5 18.6 8 18.6H24C27 18.6 29.6 21 28 27C24 30.4 8 30.4 4 27Z', pal('#58c94e'), S); cel(ctx, 'M5.4 21.6L3 7.6L10.4 13.4L16 3.6L21.6 13.4L29 7.6L26.6 21.6C21 24 11 24 5.4 21.6Z', GOLD, S); for (const [x, c] of [[10, '#ff5a7a'], [16, '#5ac8ff'], [22, '#ff5a7a']]) { el(ctx, x, 18.4, 1.8); fill(ctx, c); } },
});
Object.assign(ICONS, hand, ui);
