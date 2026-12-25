// What grows and lies around in the wilderness: trees, flowers, plants of the
// caves, and the rock down there. Added to the painters of blocks.js.
import { U, pal, el, fill, stroke, line, curve, cel, glow, body, E } from './core.js';
import { ART, ANIM, OBJECTS, TALL, puffs, tuft, stone, leaf } from './blocks.js';

const TAU = Math.PI * 2;
const def = (name, paint, o = {}) => { ART[name] = paint; if (o.anim) ANIM.add(name); if (o.object) OBJECTS.add(name); if (o.tall) TALL.add(name); };
const GREEN = pal('#5cc234'), STEM = pal('#3f9a3a');

// --- trees ------------------------------------------------------------------
def('log_birch', (ctx, e, r) => {
  const P = pal('#ece7dc');
  body(ctx, e, P, (c) => {
    c.fillStyle = P.dk; c.fillRect(24, 0, 8, U); c.fillStyle = P.hi; c.fillRect(3, 0, 5, U);
    for (let i = 0; i < 4; i++) { const x = r() * 22, y = 3 + i * 8 + r() * 4; curve(c, `M${x} ${y}q4 1.8 ${6 + r() * 5} 0`, '#4a4350', 2); }
  });
});
const foliage = (hex, dot) => (ctx, e, r) => { const P = pal(hex); puffs(ctx, e, P, r, { in: (c) => { for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) leaf(c, 5 + x * 11 + r() * 4 - 2, 6 + y * 10.5 + r() * 4 - 2, 3.4, r() * 3, r() < 0.5 ? P.lt : P.dk); if (dot && r() < 0.7) for (let i = 0; i < 2; i++) { el(c, 6 + r() * 20, 6 + r() * 20, 1.7); fill(c, dot); } } }); };
def('leaves_gold', foliage('#f2a02c', '#e2582c'));
def('leaves_blossom', foliage('#ff9ccb', '#ffffff'));
def('leaves_pine', (ctx, e, r) => { const P = pal('#2f8f63'); puffs(ctx, e, P, r, { in: (c) => { for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) { const X = 4 + x * 8 + r() * 3 - 1.5, Y = 6 + y * 10 + r() * 3; line(c, [X, Y - 3, X - 2.6, Y + 2.4], P.lt, 1.5); line(c, [X, Y - 3, X + 2.6, Y + 2.4], P.dk, 1.5); } } }); });

// --- flowers and bushes -------------------------------------------------------
function flower(ctx, x, h, lean, bloom) {
  const X = x + lean, Y = U - h; curve(ctx, `M${x} 32Q${x} ${U - h * 0.5} ${X} ${Y}`, STEM.ol, 3.6); curve(ctx, `M${x} 32Q${x} ${U - h * 0.5} ${X} ${Y}`, STEM.c, 1.8);
  ctx.save(); ctx.translate(x + (lean > 0 ? -2.6 : 2.6), U - h * 0.35); ctx.rotate(lean > 0 ? 0.6 : -0.6); el(ctx, 0, 0, 3.6, 1.9); stroke(ctx, STEM.ol, 1.6); fill(ctx, STEM.lt); ctx.restore();
  bloom(X, Y);
}
const petals = (ctx, x, y, n, d, q, P, eye) => {
  for (const [grow, col] of [[1.5, P.ol], [0, P.c]]) for (let i = 0; i < n; i++) { const a = i / n * TAU - 1.57; el(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, q + grow); fill(ctx, col); }
  el(ctx, x - 1, y - d, q * 0.6); fill(ctx, P.lt); el(ctx, x, y, 2.6); fill(ctx, eye);
};
const flowers = (bloom) => (ctx, e, r) => { const two = r() < 0.6; if (two) flower(ctx, 23 + r() * 3, 11 + r() * 4, 1.5, (x, y) => bloom(ctx, x, y, 0.8)); flower(ctx, two ? 9 + r() * 3 : 15, 17 + r() * 6, -1.5, (x, y) => bloom(ctx, x, y, 1)); };
def('flora_poppy', flowers((c, x, y, k) => petals(c, x, y, 4, 3 * k, 3.7 * k, pal('#f0443c'), '#3a2030')));
def('flora_daisy', flowers((c, x, y, k) => petals(c, x, y, 7, 4.2 * k, 2.3 * k, { ...pal('#e8ecf8'), c: '#ffffff', lt: '#ffffff' }, '#ffc72e')));
def('flora_bluebell', flowers((c, x, y, k) => { const P = pal('#5a7bff'); for (const [dx, dy] of [[-3.4, 5], [3.2, 3.4], [0, -0.6]]) cel(c, `M${x + dx - 3.4 * k} ${y + dy + 5 * k}q0 ${-7 * k} ${3.4 * k} ${-7 * k}t${3.4 * k} ${7 * k}l${-1.8 * k} ${-1.2 * k}l${-1.6 * k} ${1.6 * k}l${-1.6 * k} ${-1.6 * k}Z`, P, { w: 1.4 }); }));
def('flora_grass', (ctx, e, r) => { tuft(ctx, 7 + r() * 3, 32, 11 + r() * 6, -1.5, GREEN, 2.6); tuft(ctx, 24 + r() * 3, 32, 10 + r() * 6, 1.6, GREEN, 2.6); tuft(ctx, 15 + r() * 3, 32, 15 + r() * 7, r() * 3 - 1.5, GREEN, 3); });
def('flora_bush', (ctx, e, r) => {
  const P = pal('#3f9a3a'), p = 'M3 31C-1 26 2 19 7 19C7 13 14 10 18 13C24 10 29 15 27.5 19.5C32 21 32 28 29 31Z';
  cel(ctx, p, P, { w: 1.9, sh: [-2, -4], li: [2, 3] }); for (let i = 0; i < 5; i++) { const x = 7 + (i * 4.6) % 20 + r() * 3, y = 18 + (i * 5.3) % 10; el(ctx, x, y + 0.6, 2.5); fill(ctx, '#6e1530'); el(ctx, x, y, 2); fill(ctx, '#f0405e'); el(ctx, x - 0.6, y - 0.7, 0.7); fill(ctx, '#ffd0d8'); }
});
def('flora_dead', (ctx, e, r) => { const P = pal('#a87848'), s = r() < 0.5 ? 1 : -1; for (const [col, w] of [[P.ol, 4], [P.c, 2]]) for (const d of ['M16 32Q15 24 16 15', `M16 26Q${16 - 5 * s} 22 ${16 - 9 * s} 16`, `M16 22Q${16 + 6 * s} 19 ${16 + 9 * s} 12`, `M${16 - 5.6 * s} 20.8L${16 - 11 * s} 22`, `M${16 + 5.4 * s} 18.6L${16 + 11 * s} 19`]) curve(ctx, d, col, w); });

// --- hanging and floating ---------------------------------------------------------
def('flora_vines', (ctx, e, r) => {
  const P = pal('#4aa83a'), end = e.s !== 2;
  for (const x of [8, 17, 25]) { const long = end ? 14 + r() * 14 : 33, s = r() * 3 - 1.5; curve(ctx, `M${x} -1Q${x + s} ${long / 2} ${x} ${long}`, P.ol, 3.8); curve(ctx, `M${x} -1Q${x + s} ${long / 2} ${x} ${long}`, P.c, 1.8); for (let y = 4 + r() * 3; y < long; y += 7) { const side = (y | 0) % 2 ? 1 : -1; el(ctx, x + side * 2.8, y, 3, 2.1); stroke(ctx, P.ol, 1.5); fill(ctx, y % 3 < 1.5 ? P.lt : P.c); } }
});
def('flora_icicle', (ctx, e, r) => { const P = pal('#a8defc'); for (const [x, w, long] of [[6, 4, 12 + r() * 6], [16, 5.4, 20 + r() * 9], [26, 4, 10 + r() * 8]]) { cel(ctx, `M${x - w} -1H${x + w}L${x + 0.6} ${long}Q${x} ${long + 1.4} ${x - 0.6} ${long}Z`, P, { w: 1.5, sh: [-2, 0], li: [2, 0] }); line(ctx, [x - w * 0.35, 2, x - 0.6, long * 0.55], '#ffffff', 1.3); } });
def('flora_shroom', (ctx, e, r) => {
  const S = pal('#e8dcc8'), P = pal(r() < 0.5 ? '#3fd8cf' : '#7a9bff'); glow(ctx, 15, 20, 21, P.c, 0.5);
  const one = (x, h, q) => { cel(ctx, `M${x - 2} 32L${x - 1.5} ${U - h}H${x + 1.5}L${x + 2} 32Z`, S, { w: 1.6 }); const y = U - h; cel(ctx, `M${x - q} ${y + 1}C${x - q} ${y - q * 1.3} ${x + q} ${y - q * 1.3} ${x + q} ${y + 1}Q${x} ${y + 3.4} ${x - q} ${y + 1}Z`, P, { w: 1.7 }); for (const [dx, dy] of [[-0.45, -0.25], [0.35, -0.4]]) { el(ctx, x + dx * q, y + dy * q, q * 0.17); fill(ctx, '#f0ffff'); } };
  one(24, 7 + r() * 3, 4.6); one(11, 14 + r() * 5, 7.6);
});
def('flora_lily', (ctx, e, r, f) => {
  ART.water(ctx, { ...e, n: 0 }, r, f); const P = pal('#46ad4e'), y = 3 + Math.sin(f * TAU) * 0.7;
  cel(ctx, E(16, y, 14.5, 3.6), P, { w: 1.6, sh: [0, -2], li: [0, 1.6] }); line(ctx, [16, y, 27, y - 2], P.dk, 1.3);
  if (e.w === 2 && e.e === 2) { const B = pal('#ff9ccb'); for (const [dx, col] of [[-4, B.c], [4, B.c], [0, B.lt]]) { el(ctx, 13 + dx, y - 4, 2.8, 4); stroke(ctx, B.ol, 1.5); fill(ctx, col); } }
}, { anim: true });
def('flora_kelp', (ctx, e, r) => { const P = pal('#2f9a62'), top = e.n === 2 ? -1 : 6; for (const x of [10, 21]) { const d = `M${x} 33Q${x - 5} 24 ${x} 16T${x} ${top}`; curve(ctx, d, P.ol, 5.6); curve(ctx, d, P.c, 3.2); for (const y of [27, 19, 11]) { const s = y === 19 ? 1 : -1; el(ctx, x + s * 3.4, y, 3.4, 1.9); stroke(ctx, P.ol, 1.4); fill(ctx, P.lt); } } });

// --- rock -----------------------------------------------------------------------
def('rock_frost', stone('#8db2dc', (c, e, r) => { for (let i = 0; i < 3; i++) { const x = 4 + r() * 22, y = 5 + r() * 21; line(c, [x, y, x + 4, y - 3], '#f2fbff', 1.3); } }));
def('rock_violet', stone('#8468b8', (c, e, r) => { if (r() < 0.45) { const x = 7 + r() * 16, y = 8 + r() * 14; cel(c, `M${x} ${y - 4}l3 3.4l-1 4h-4l-1 -4Z`, pal('#c98aff'), { w: 1.2 }); } }));
def('rock_scorched', stone('#70404a', (c, e, r) => { if (r() < 0.4) { const x = 4 + r() * 8, y = 7 + r() * 14, d = `M${x} ${y}l6 4l4 -3l7 6`; curve(c, d, '#8a1c14', 3); curve(c, d, '#ff8a2a', 1.3); } }));
