// The blocks that only splicing gives: garden, sweets, roofs and walls, machinery,
// furniture, lights, and what the longest trees bear. Added to the painters of blocks.js.
import { U, LONE, pal, mix, alpha, rr, poly, el, fill, stroke, line, curve, lin, rad, cel, E, R, glow, spark, body } from './core.js';
import { ART, ANIM, OBJECTS, TALL, mat, planks, brickwork, stone, puffs, leaf } from './blocks.js';

const TAU = Math.PI * 2, wave = (f, o = 0) => Math.sin((f + o) * TAU);
const def = (name, paint, o = {}) => { name = 'grown_' + name; ART[name] = paint; if (o.anim) ANIM.add(name); if (o.object) OBJECTS.add(name); if (o.tall) TALL.add(name); };
const ANIMATED = { anim: true }, OBJECT = { object: true }, MOVING = { object: true, anim: true };
const WOOD = pal('#c98a4a'), DARKWOOD = pal('#8a5230'), GOLD = pal('#ffc62a'), STEEL = pal('#9aa8c0'), GREEN = pal('#4fa83a'), CREAM = pal('#fff0d0');
const box = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const tube = (ctx, d, P, w) => { curve(ctx, d, P.ol, w + 2.6); curve(ctx, d, P.c, w); };

// --- garden -------------------------------------------------------------------
function stalk(ctx, x, h, lean, leaves = 1) {
  tube(ctx, `M${x} 32Q${x} ${U - h * 0.5} ${x + lean} ${U - h}`, GREEN, 1.8);
  for (let i = 0; i < leaves; i++) { const s = i % 2 ? 1 : -1; ctx.save(); ctx.translate(x + s * 3 + lean * 0.3, U - h * (0.28 + i * 0.22)); ctx.rotate(s * -0.55); el(ctx, 0, 0, 3.8, 1.9); stroke(ctx, GREEN.ol, 1.6); fill(ctx, GREEN.lt); ctx.restore(); }
  return [x + lean, U - h];
}
const rose = (ctx, x, y, q, P) => {
  el(ctx, x, y, q + 1.4); fill(ctx, P.ol); el(ctx, x, y, q); fill(ctx, P.c);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; el(ctx, x + Math.cos(a) * q * 0.62, y + Math.sin(a) * q * 0.62, q * 0.42); fill(ctx, i < 2 ? P.dk : P.lt); }
  el(ctx, x, y, q * 0.56); fill(ctx, P.c); ctx.beginPath(); ctx.arc(x, y, q * 0.34, 0.4, 5); stroke(ctx, P.dp, 1.1);
};
def('rose', (ctx, e, r) => { const P = pal('#ee3358'), two = r() < 0.6; if (two) rose(ctx, ...stalk(ctx, 24, 12 + r() * 3, 1), 4, P); rose(ctx, ...stalk(ctx, two ? 11 : 16, 20 + r() * 4, -1, 2), 5.6, P); });
def('sunflower', (ctx, e, r) => {
  const P = pal('#ffc72e'), [x, y] = stalk(ctx, 15 + r() * 2, 21 + r() * 3, r() * 2 - 1, 2);
  for (const [grow, col] of [[1.4, P.ol], [0, P.c]]) for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; el(ctx, x + Math.cos(a) * 6, y + Math.sin(a) * 6, 3.1 + grow, 1.7 + grow, a); fill(ctx, col); }
  el(ctx, x, y, 4.9); fill(ctx, '#5a2e1a'); el(ctx, x, y, 4); fill(ctx, '#8a4a24'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; el(ctx, x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2, 0.7); fill(ctx, '#c98240'); }
}, { tall: true });
def('lavender', (ctx, e, r) => { const P = pal('#a57bf0'); for (const [x, h, l] of [[7, 17, -2], [25, 16, 2], [16, 22, 0]]) { const [X, Y] = stalk(ctx, x, h + r() * 3, l, 0); for (const [g, c] of [[1.3, P.ol], [0, P.c]]) for (let i = 0; i < 4; i++) { el(ctx, X - l * i * 0.2, Y + i * 3, 2.2 + g - Math.abs(i - 2) * 0.2, 1.9 + g); fill(ctx, c); } for (let i = 0; i < 4; i++) { el(ctx, X - 0.8, Y - 0.6 + i * 3, 0.9); fill(ctx, P.hi); } } });
def('tulip', (ctx, e, r) => { const hues = ['#ff8a3a', '#ff5a78', '#ffd23a']; for (const [x, h, l] of [[23, 13, 1.5], [10, 19, -1]]) { const [X, Y] = stalk(ctx, x, h + r() * 3, l), P = pal(hues[Math.floor(r() * 3)]); cel(ctx, `M${X - 4.6} ${Y - 6}L${X - 2} ${Y - 3.6}L${X} ${Y - 7}L${X + 2} ${Y - 3.6}L${X + 4.6} ${Y - 6}Q${X + 5.6} ${Y + 3} ${X} ${Y + 3}Q${X - 5.6} ${Y + 3} ${X - 4.6} ${Y - 6}Z`, P, { w: 1.5, sh: [-1.8, -1.4], li: [1.6, 0.6] }); } });
def('moonflower', (ctx, e, r, f) => {
  const P = pal('#9fd4ff'), [x, y] = stalk(ctx, 16, 20, 0, 2); glow(ctx, x, y, 20, '#8fc8ff', 0.6 + wave(f) * 0.12);
  for (const [g, c] of [[1.4, '#3a4a9a'], [0, P.c]]) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU - 1.57; el(ctx, x + Math.cos(a) * 4.8, y + Math.sin(a) * 4.8, 4 + g, 2.3 + g, a); fill(ctx, c); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU - 1.57; line(ctx, [x, y, x + Math.cos(a) * 6.4, y + Math.sin(a) * 6.4], '#f2fbff', 1); } el(ctx, x, y, 2.4); fill(ctx, '#fff6b0'); spark(ctx, x + 7, y - 7, 3 * Math.max(0, wave(f)), '#ffffff');
}, ANIMATED);
def('thorns', (ctx, e, r) => {
  const P = pal('#5a8a3e'), T = pal('#e8e0c0'); const arms = ['M3 32C2 14 14 26 13 8', 'M29 32C31 16 18 24 20 6', 'M9 31C20 30 12 14 28 13', 'M22 32C10 28 24 18 4 15'];
  for (const d of arms) tube(ctx, d, P, 3); for (const d of arms) { ctx.save(); ctx.translate(-0.6, -0.6); curve(ctx, d, P.lt, 0.9); ctx.restore(); }
  for (const [x, y, a] of [[4, 21, -2.6], [12, 14, 3.4], [28, 22, -0.4], [19, 12, 0], [24, 13, -1.6], [8, 16, -1.7], [15, 23, 1.2], [21, 25, 0.6], [13, 7, -1.5], [20, 5, -1.4]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); poly(ctx, [0, -1.7, 5.2, 0, 0, 1.7]); stroke(ctx, P.ol, 1.7); fill(ctx, T.c); ctx.restore(); }
  if (r() < 0.6) rose(ctx, 16, 17, 3.2, pal('#d42a4e'));
});
def('palmlog', mat('#c79a5e', (c, e, r, f, P) => { box(c, 23, 0, 9, U, P.dk); box(c, 4, 0, 5, U, P.lt); for (let i = 0; i < 4; i++) { const y = i * 8 + 4; curve(c, `M-1 ${y - 2}Q16 ${y + 5} 33 ${y - 2}`, P.dp, 2.2); curve(c, `M-1 ${y}Q16 ${y + 7} 33 ${y}`, alpha(P.hi, 0.75), 1); } }));
def('palmleaves', (ctx, e, r) => { const P = pal('#5fc23a'); puffs(ctx, e, P, r, { in: (c) => { for (let i = 0; i < 5; i++) { const x = 3 + (i % 3) * 11 + r() * 4, y = 4 + Math.floor(i / 2) * 11, s = i % 2 ? -1 : 1; for (let k = 0; k < 4; k++) leaf(c, x + s * k * 2.6, y + k * 1.7 + 1.6, 3.6, s * (0.9 - k * 0.12), k % 2 ? P.lt : P.dk); curve(c, `M${x - s * 2} ${y - 1}q${s * 6} 1 ${s * 11} 8`, P.hi, 1.1); } } }); }, { tall: true });
def('cherrylog', mat('#8a4a4e', (c, e, r, f, P) => { box(c, 24, 0, 8, U, P.dk); box(c, 3, 0, 4, U, P.lt); for (let i = 0; i < 6; i++) { const x = 2 + r() * 20, y = 2 + i * 5.4 + r() * 2; curve(c, `M${x} ${y}h${4 + r() * 6}`, i % 2 ? P.dp : '#e0a898', 1.7); } }));
def('cherryplanks', planks('#f0a3a8')); def('mahogany', planks('#a8443a'));

// --- sweets ---------------------------------------------------------------------
def('candycane', mat('#fff6f4', (c, e, r, f, P) => { for (let i = -2; i < 3; i++) { const x = i * 16; poly(c, [x, 32, x + 8, 32, x + 40, 0, x + 32, 0]); fill(c, '#f2405a'); poly(c, [x + 8, 32, x + 10, 32, x + 42, 0, x + 40, 0]); fill(c, '#b81f42'); poly(c, [x + 11.6, 32, x + 13, 32, x + 45, 0, x + 43.6, 0]); fill(c, '#ffb8c2'); } line(c, [6, 5, 14, 5], '#ffffff', 2); }, { ol: '#8a1c3a', r: 8 }));
def('chocolate', mat('#7a4630', (c, e, r, f, P) => { box(c, 0, 0, U, U, P.dp); for (const [x, y] of [[0, 0], [16, 0], [0, 16], [16, 16]]) { rr(c, x + 1.4, y + 1.4, 13.2, 13.2, 2.6); fill(c, P.dk); rr(c, x + 1.4, y + 1.4, 13.2, 11.6, 2.6); fill(c, P.lt); rr(c, x + 3.4, y + 3.4, 9.6, 8.6, 1.6); fill(c, P.c); line(c, [x + 4.6, y + 4.8, x + 8.4, y + 4.8], alpha(P.hi, 0.8), 1.1); } }));
def('gingerbread', (ctx, e, r) => {
  const P = pal('#c9823f'); body(ctx, e, P, (c) => { for (let i = 0; i < 9; i++) { el(c, 3 + r() * 26, 5 + r() * 24, 0.9); fill(c, P.dk); }
    curve(c, 'M-1 21q4 -5 8.25 0t8.25 0t8.25 0t8.25 0', P.dp, 3.6); curve(c, 'M-1 20q4 -5 8.25 0t8.25 0t8.25 0t8.25 0', '#ffffff', 2.4);
    for (const [x, col] of [[8, '#f2405a'], [24, '#3fc46e']]) { el(c, x, 11, 3.5); fill(c, P.dp); el(c, x, 10.4, 3); fill(c, col); el(c, x - 1, 9.4, 1); fill(c, '#ffffff'); } });
});
def('icing', (ctx, e, r) => {
  const P = pal('#ff9ec4'), S = pal('#ffe3a8'), top = e.n !== 2;
  body(ctx, e, top ? S : P, (c) => {
    if (top) { box(c, 0, 24, U, 3, S.dk); const d = 'M-2 -3H34V13Q32 21 28 15Q25 10 22 17Q18 25 14.5 16Q12 11 9 14Q5 20 2.6 13.5L-2 12Z'; c.save(); c.translate(0, 1.8); curve(c, d, S.dk, 1); c.restore(); cel(c, d, P, { w: 0.8, sh: [0, -3], li: [0, 2.4] }); }
    else for (let i = 0; i < 2; i++) { const y = 8 + i * 14; curve(c, `M${3 + r() * 6} ${y}q6 4 12 0t12 0`, P.lt, 2.4); }
    const C = ['#ffffff', '#5fd8ff', '#ffe04a', '#8aea6a']; for (let i = 0; i < 6; i++) { const x = 4 + i * 4.8, y = 5 + r() * (top ? 6 : 22), a = r() * 3; line(c, [x, y, x + Math.cos(a) * 2.4, y + Math.sin(a) * 2.4], C[Math.floor(r() * 4)], 1.5); }
  });
});
def('gumdrop', (ctx, e, r, f) => {
  const H = ['#ff5a78', '#ffb02e', '#4fd66a', '#5a9bff', '#b86af0'], P = pal(H[Math.floor(r() * 5)]);
  cel(ctx, 'M1.6 31C0 20 5 2 16 2S32 20 30.4 31Z', P, { w: 1.6, sh: [-3, -4], li: [2.6, 3], in: (c) => { for (let i = 0; i < 13; i++) { el(c, 4 + r() * 24, 6 + r() * 23, 0.9); fill(c, 'rgba(255,255,255,0.75)'); } el(c, 10.5, 10, 2.4, 4, 0.5); fill(c, 'rgba(255,255,255,0.8)'); } });
}, OBJECT);

// --- roofs, walls and floors --------------------------------------------------------
const roof = (hex) => mat(hex, (c, e, r, f, P) => { box(c, 0, 0, U, U, P.dp); for (let row = 3; row >= 0; row--) for (let i = -1; i < 4; i++) { const x = i * 10.67 + (row % 2 ? 5.33 : 0), y = row * 8; const Q = r() < 0.25 ? mix(P.c, P.dk, 0.5) : P.c; c.beginPath(); c.moveTo(x + 0.6, y - 2); c.lineTo(x + 0.6, y + 5); c.quadraticCurveTo(x + 5.3, y + 13, x + 10, y + 5); c.lineTo(x + 10, y - 2); c.closePath(); stroke(c, P.ol, 1.2); fill(c, Q); curve(c, `M${x + 2.6} ${y + 5.4}q1 2 2.4 2.6`, P.hi, 1.2); } });
def('redroof', roof('#d8493a')); def('blueroof', roof('#3f6fd0'));
def('checker', mat('#eef2fb', (c, e, r, f, P) => { for (const [x, y] of [[0, 0], [16, 0], [0, 16], [16, 16]]) { const dark = (x + y) === 16, Q = pal(dark ? '#3c4260' : '#eef2fb'); box(c, x, y, 16, 16, Q.c); box(c, x, y + 13.6, 16, 2.4, Q.dk); line(c, [x + 3, y + 3.4, x + 8, y + 3.4], dark ? Q.lt : '#ffffff', 1.4); } }, { ol: '#2c3050' }));
def('mosaic', mat('#e8f4f4', (c, e, r, f, P) => { box(c, 0, 0, U, U, '#cfd8d8'); const C = ['#2fa8c0', '#58ccd0', '#f2b84a', '#e8694a', '#2f6fb0']; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const mid = (x === 1 || x === 2) && (y === 1 || y === 2), corner = (x % 3 === 0) && (y % 3 === 0), Q = pal(C[mid ? 2 : corner ? 3 : r() < 0.3 ? 4 : r() < 0.5 ? 1 : 0]); rr(c, x * 8 + 0.8, y * 8 + 0.8, 6.5, 6.5, 1.3); fill(c, Q.dk); rr(c, x * 8 + 0.8, y * 8 + 0.8, 6.5, 5.3, 1.3); fill(c, Q.c); line(c, [x * 8 + 2.2, y * 8 + 2.2, x * 8 + 4.2, y * 8 + 2.2], Q.hi, 0.9); } }, { ol: '#1f4a66' }));
def('column', (ctx, e) => {
  const P = pal('#e4e8f4'), up = e.n === 2, dn = e.s === 2;
  poly(ctx, [5, -0.2, 27, -0.2, 27, 32.2, 5, 32.2]); fill(ctx, P.ol); box(ctx, 6.8, 0, 18.4, U, P.c); box(ctx, 6.8, 0, 4, U, P.lt); box(ctx, 21, 0, 4.2, U, P.dk);
  for (const x of [11.4, 15.5, 19.6]) { box(ctx, x, 0, 1.7, U, P.dk); box(ctx, x + 1.7, 0, 1, U, P.hi); }
  const block = (y) => { rr(ctx, 1, y, 30, 7.4, 2.4); fill(ctx, P.ol); rr(ctx, 2.8, y + 1.7, 26.4, 4, 1); fill(ctx, P.c); box(ctx, 4, y + 1.7, 24, 1.3, P.hi); };
  if (!up) { block(0); rr(ctx, 4, 7.4, 24, 3.6, 1.6); fill(ctx, P.ol); box(ctx, 5.6, 7.4, 20.8, 2, P.lt); } if (!dn) { block(24.6); rr(ctx, 4, 21, 24, 3.6, 1.6); fill(ctx, P.ol); box(ctx, 5.6, 22.6, 20.8, 2, P.lt); }
});
def('stripes', mat('#8cc4ee', (c, e, r, f, P) => { for (let x = 0; x < 4; x++) { box(c, x * 8, 0, 4, U, '#eef7ff'); box(c, x * 8 + 4, 0, 1, U, P.dk); box(c, x * 8 + 6, 0, 0.8, U, P.lt); } }, { edge: 0.5 }));
def('flowers', mat('#f8e2d0', (c, e, r, f, P) => { for (const [x, y, h] of [[8, 8, '#ee5a78'], [24, 24, '#ee5a78'], [24, 8, '#7a9bf0'], [8, 24, '#7a9bf0']]) { leaf(c, x - 4.4, y + 3.4, 2.8, -0.7, '#7ab86a'); leaf(c, x + 4.4, y + 3.4, 2.8, 0.7, '#5a9a52'); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - 1.57; el(c, x + Math.cos(a) * 2.5, y + Math.sin(a) * 2.5, 2); fill(c, h); } el(c, x, y, 1.6); fill(c, '#fff2b0'); } for (const [x, y] of [[16, 0], [16, 16], [16, 32], [0, 16], [32, 16], [0, 0], [32, 32], [32, 0], [0, 32]]) { el(c, x, y, 1.1); fill(c, P.dk); } }, { edge: 0.5 }));
def('paperwall', mat('#f8f0dc', (c, e, r, f, P) => { const W = pal('#8a5a3a'); c.fillStyle = lin(c, 0, 0, U, U, ['#fffaf0', '#f0e2c4']); c.fillRect(0, 0, U, U); for (const v of [10, 20.4]) { box(c, v, 0, 1.8, U, W.c); box(c, 0, v, U, 1.8, W.c); box(c, v + 1.8, 0, 0.8, U, alpha(W.c, 0.25)); box(c, 0, v + 1.8, U, 0.8, alpha(W.c, 0.25)); } if (e.n !== 2) box(c, 0, 0, U, 4, W.c); if (e.s !== 2) box(c, 0, 28, U, 4, W.dk); if (e.w !== 2) box(c, 0, 0, 3.8, U, W.c); if (e.e !== 2) box(c, 28.2, 0, 4, U, W.dk); }, { ol: '#4a2a22' }));
def('strawmat', mat('#cfca78', (c, e, r, f, P) => { for (let y = 0; y < 11; y++) for (let x = 0; x < 6; x++) { const X = x * 6 + (y % 2 ? -3 : 0); box(c, X, y * 3, 5.4, 2.2, (x + y) % 3 ? P.c : P.lt); box(c, X, y * 3 + 2.2, 5.4, 0.8, P.dk); } if (e.w !== 2) { box(c, 0, 0, 5.4, U, '#3f7a4e'); box(c, 5.4, 0, 1, U, '#285238'); } if (e.e !== 2) { box(c, 26.6, 0, 5.4, U, '#3f7a4e'); box(c, 25.6, 0, 1, U, '#285238'); } }));
def('goldbrick', brickwork('#ffbe2e', '#a8641a'));

// --- metal and machinery ---------------------------------------------------------------
const rivet = (c, x, y, P) => { el(c, x, y + 0.7, 1.6); fill(c, P.dp); el(c, x, y, 1.3); fill(c, P.hi); };
def('steel', mat('#8fa0b8', (c, e, r, f, P) => { c.fillStyle = lin(c, 0, 0, U, U, [P.lt, P.c, P.dk]); c.fillRect(0, 0, U, U); poly(c, [4, 32, 14, 32, 32, 4, 32, -6, 26, -2]); fill(c, alpha(P.hi, 0.28)); rr(c, 3.4, 3.4, 25.2, 25.2, 2); stroke(c, P.dp, 1.3); for (const [x, y] of [[6.6, 6.6], [25.4, 6.6], [6.6, 25.4], [25.4, 25.4], [16, 6.6], [16, 25.4]]) rivet(c, x, y, P); }, { r: 4 }));
def('grate', (ctx, e) => { const P = STEEL, l = e.w === 2 ? 0 : 1, w = (e.e === 2 ? U : U - 1) - l; box(ctx, l, 0, w, 10.6, P.ol); box(ctx, l, 1.6, w, 2.8, P.lt); box(ctx, l, 1.6, w, 1, P.hi); box(ctx, l, 7, w, 2, P.dk); for (let x = 2; x < U - 1; x += 5) { poly(ctx, [x, 7.2, x + 2, 4.2, x + 3.6, 4.2, x + 1.6, 7.2]); fill(ctx, P.c); } if (e.w !== 2 || e.e !== 2) for (const [on, x] of [[e.w !== 2, 5], [e.e !== 2, 27]]) if (on) { line(ctx, [x, 10, 16, 17], P.ol, 3.6); line(ctx, [x, 10, 16, 17], P.c, 1.6); } });
def('hazard', mat('#ffc72e', (c, e, r, f, P) => { for (let i = -2; i < 3; i++) { const x = i * 16; poly(c, [x, 32, x + 8, 32, x + 40, 0, x + 32, 0]); fill(c, '#33364a'); poly(c, [x, 32, x + 1.4, 32, x + 33.4, 0, x + 32, 0]); fill(c, '#50546e'); } for (let i = 0; i < 3; i++) line(c, [4 + r() * 20, 6 + r() * 20, 7 + r() * 20, 8 + r() * 20], alpha('#ffffff', 0.25), 0.9); }, { ol: '#3a2a20', r: 4 }));
const gear = (c, x, y, q, n, a, P) => { c.save(); c.translate(x, y); c.rotate(a); for (const [g, col] of [[1.5, P.ol], [0, P.c]]) { for (let i = 0; i < n; i++) { c.save(); c.rotate(i / n * TAU); rr(c, -q * 0.24 - g, -q * 1.28 - g, q * 0.48 + 2 * g, q * 0.6 + g, 0.8); fill(c, col); c.restore(); } el(c, 0, 0, q + g); fill(c, col); } el(c, 0, 0, q * 0.8); stroke(c, P.lt, 1.1); el(c, 0, 0, q * 0.4); fill(c, P.ol); el(c, 0, 0, q * 0.22); fill(c, P.hi); c.restore(); };
def('gears', (ctx, e, r, f) => body(ctx, e, pal('#5a4a52'), (c) => { box(c, 0, 0, U, U, '#4a3c48'); gear(c, 11.4, 12, 8, 8, f * TAU / 8, pal('#d8964a')); gear(c, 24, 23.6, 5.8, 6, -f * TAU / 6 + 0.35, pal('#a8b4c8')); }), ANIMATED);
def('circuit', (ctx, e, r, f) => body(ctx, e, pal('#1f7a52'), (c) => {
  const T = '#e8c860'; for (const d of ['M0 8H9L12 11', 'M32 8H22L20 11', 'M0 25H8L12 21', 'M32 25H25L20 21', 'M16 0V10', 'M16 32V22']) { curve(c, d, '#14523a', 2.8); curve(c, d, T, 1.4); }
  const at = (k) => (f + k) % 1; for (const [k, x0, y0, x1, y1] of [[0, 0, 8, 9, 8], [0.5, 32, 8, 22, 8], [0.25, 0, 25, 8, 25], [0.75, 32, 25, 25, 25], [0.4, 16, 0, 16, 10], [0.9, 16, 32, 16, 22]]) { const t = at(k); el(c, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 1.7); fill(c, '#eafff0'); }
  rr(c, 9.6, 9.6, 12.8, 12.8, 2); fill(c, '#12202a'); rr(c, 11, 11, 10, 9.4, 1.4); fill(c, '#33475a'); el(c, 16, 15.8, 2.6 + wave(f) * 0.5); fill(c, '#5dffa0'); el(c, 16, 15.8, 1.2); fill(c, '#ffffff'); for (const [x, y] of [[5, 16], [27, 16]]) { el(c, x, y, 1.7); stroke(c, T, 1.2); }
}), ANIMATED);
def('disco', (ctx, e, r, f) => { const C = ['#ff4d8a', '#ffd23a', '#3fd8ff', '#8a5cff', '#4fe07a'], k = Math.floor(r() * 5), step = Math.floor(f * 4); glow(ctx, 16, 16, 24, C[(k + step) % 5], 0.3); body(ctx, e, pal('#3a3460'), (c) => { [[0, 0], [16, 0], [16, 16], [0, 16]].forEach(([x, y], i) => { const P = pal(C[(k + i + step) % 5]); rr(c, x + 1.4, y + 1.4, 13.2, 13.2, 2.4); c.fillStyle = rad(c, x + 8, y + 8, 10, [mix(P.c, '#ffffff', 0.65), P.c, P.dk]); c.fill(); line(c, [x + 4, y + 4, x + 7.4, y + 4], '#ffffff', 1.3); }); }); }, ANIMATED);

// --- furniture and lights ---------------------------------------------------------------
def('lantern', (ctx, e, r, f) => { const P = pal('#ff5f45'), k = 0.85 + wave(f) * 0.15; line(ctx, [16, 0, 16, 5], '#4a2a2a', 1.8); glow(ctx, 16, 16, 23, '#ffb050', 0.6 * k); cel(ctx, E(16, 16, 11.4, 9.6), P, { w: 1.7, sh: [-2.4, -2.4], li: [2, 2], in: (c) => { c.fillStyle = rad(c, 16, 17, 10, [`rgba(255,236,150,${0.95 * k})`, 'rgba(255,190,80,0.5)', 'rgba(255,120,60,0)']); c.fillRect(0, 0, U, U); for (const q of [3.6, 8]) { el(c, 16, 16, q, 9.6); stroke(c, alpha(P.dp, 0.65), 1); } } }); for (const y of [4.6, 24.6]) { rr(ctx, 10, y, 12, 3, 1.2); stroke(ctx, GOLD.ol, 1.8); fill(ctx, GOLD.c); } line(ctx, [16, 28, 16, 31.5], '#e0402f', 2); }, MOVING);
def('candle', (ctx, e, r, f) => {
  const s = wave(f * 2) * 0.7; glow(ctx, 16, 8, 21, '#ffb84a', 0.6 + wave(f) * 0.12); cel(ctx, 'M6 28.4H26Q25 31.6 21 31.6H11Q7 31.6 6 28.4Z', GOLD, { w: 1.6, sh: [0, -1.4] });
  cel(ctx, 'M11 28.6V15Q13 13 16 14T21 14.6V28.6Z', CREAM, { w: 1.6, sh: [-2.6, 0], li: [1.6, 1] }); curve(ctx, 'M18.4 15V20', '#ffffff', 2); line(ctx, [16, 14, 16, 11], '#4a2a2a', 1.5);
  cel(ctx, `M16 12.6C11.6 11 13.4 6.6 ${16 + s} 2.6C18.8 6.4 20.4 11 16 12.6Z`, pal('#ff9a2a'), { w: 1, flat: true, ol: '#d8501a' }); el(ctx, 16, 9.8, 1.6, 2.4); fill(ctx, '#fff6c0');
}, MOVING);
def('fairylights', (ctx, e, r, f) => { const C = ['#ff5a78', '#ffd23a', '#4fe07a', '#5ab8ff', '#d07aff']; curve(ctx, 'M0 2Q8 14 16 6T32 2', '#2c4a3a', 2); [[4, 6.6], [10, 10], [16, 6.4], [22, 4.8], [28, 4.2]].forEach(([x, y], i) => { const k = 0.6 + 0.4 * wave(f, i / 5), col = C[i]; glow(ctx, x, y + 4, 10, col, 0.7 * k); el(ctx, x, y + 4.2, 2.3, 3.2); stroke(ctx, pal(col).ol, 1.5); fill(ctx, mix(col, '#ffffff', 0.35 * k + 0.1)); box(ctx, x - 1.2, y, 2.4, 1.8, '#2c4a3a'); }); }, ANIMATED);
def('window', (ctx, e) => body(ctx, LONE, pal('#5a5a78'), (c) => { box(c, 0, 0, U, U, '#4a4c6a'); const C = ['#ff5a6a', '#ffc72e', '#4a9bff', '#4fcf7a', '#b06af0', '#ff9a3a', '#3fd0d8', '#ff7ac0']; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.beginPath(); c.moveTo(16 + Math.cos(a + 0.08) * 5, 16 + Math.sin(a + 0.08) * 5); c.arc(16, 16, 12.6, a + 0.06, a + TAU / 8 - 0.06); c.lineTo(16 + Math.cos(a + TAU / 8 - 0.08) * 5, 16 + Math.sin(a + TAU / 8 - 0.08) * 5); c.closePath(); fill(c, C[i]); } el(c, 16, 16, 4); fill(c, '#fff0b0'); el(c, 16, 16, 1.8); fill(c, '#ffb02e'); c.save(); el(c, 16, 16, 12.6); c.clip(); poly(c, [4, 20, 20, 4, 25, 4, 4, 25]); fill(c, 'rgba(255,255,255,0.35)'); c.restore(); for (const [x, y] of [[5, 5], [27, 5], [5, 27], [27, 27]]) { el(c, x, y, 1.7); fill(c, '#7ac0ff'); } }), OBJECT);
def('pot', (ctx, e, r) => {
  const P = pal('#cf6f48'); for (const [x, y, d] of [[9, 11, 'M15 22Q12 16 9 11'], [23, 12, 'M17 22Q20 17 23 12'], [16, 7, 'M16 22V7']]) { tube(ctx, d, GREEN, 1.6); rose(ctx, x, y, 4, pal(['#ffd23a', '#ff6a9a', '#8a9bff'][Math.floor(r() * 3)])); } leaf(ctx, 11, 19, 4.4, 0.6, GREEN.lt, GREEN.dk); leaf(ctx, 21, 19, 4.4, -0.6, GREEN.lt, GREEN.dk);
  cel(ctx, 'M8 23H24L22 31.4H10Z', P, { w: 1.7, sh: [-2.4, 0] }); cel(ctx, R(6.4, 20, 19.2, 4.4, 1.4), P, { w: 1.7, sh: [0, -1.4] });
}, OBJECT);
def('table', (ctx, e) => { const P = WOOD, w = e.w === 2, ea = e.e === 2; if (!w) cel(ctx, 'M4 7H9L8 31.6H4.6Z', DARKWOOD, { w: 1.5, sh: [-1.4, 0] }); if (!ea) cel(ctx, 'M23 7H28L27.4 31.6H24Z', DARKWOOD, { w: 1.5, sh: [-1.4, 0] }); const l = w ? 0 : 0.6, x1 = ea ? U : U - 0.6; box(ctx, l, 0, x1 - l, 8.8, P.ol); box(ctx, l + (w ? 0 : 1.6), 1.6, x1 - l - (w ? 0 : 1.6) - (ea ? 0 : 1.6), 3.6, P.lt); box(ctx, l + (w ? 0 : 1.6), 5.2, x1 - l - (w ? 0 : 1.6) - (ea ? 0 : 1.6), 1.9, P.dk); line(ctx, [6, 3, 14, 3], P.hi, 1); });
def('chair', (ctx) => { const P = WOOD, D = DARKWOOD; for (const d of ['M8 20H11.4V31.6H8.6Z', 'M21 20H24.4L24 31.6H21.4Z']) cel(ctx, d, D, { w: 1.5, sh: [-1.2, 0] }); cel(ctx, R(7, 1.4, 4.4, 20, 1.8), P, { w: 1.6, sh: [-1.4, 0] }); cel(ctx, R(6.6, 17.6, 19.4, 4.8, 1.8), P, { w: 1.6, sh: [0, -1.6] }); cel(ctx, R(11, 14.6, 14, 3.6, 1.8), pal('#e0503f'), { w: 1.3, sh: [0, -1.2] }); }, OBJECT);
def('sofa', (ctx, e) => {
  const P = pal('#d8404a'), w = e.w === 2, ea = e.e === 2, x0 = w ? 0 : 3, x1 = ea ? U : 29;
  if (!w) cel(ctx, R(4, 27, 4, 5, 1), DARKWOOD, { w: 1.3 }); if (!ea) cel(ctx, R(24, 27, 4, 5, 1), DARKWOOD, { w: 1.3 });
  ctx.save(); ctx.beginPath(); ctx.rect(w ? 0 : -3, -3, (ea ? U : U + 3) - (w ? 0 : -3), U + 3); ctx.clip();
  cel(ctx, R(x0 - (w ? 6 : 0), 6, x1 - x0 + (w ? 6 : 0) + (ea ? 6 : 0), 18, 4), P, { w: 1.7, sh: [0, -3], li: [0, 2] }); for (const x of [11, 21]) { el(ctx, x, 12.4, 1.3); fill(ctx, P.dp); }
  cel(ctx, R(x0 - (w ? 6 : 0), 17.4, x1 - x0 + (w ? 6 : 0) + (ea ? 6 : 0), 10.4, 3), P, { w: 1.7, sh: [0, -3], li: [0, 2.4] }); ctx.restore();
  if (!w) cel(ctx, R(0.8, 13, 6.4, 15, 3), P, { w: 1.7, sh: [-1.6, -2] }); if (!ea) cel(ctx, R(24.8, 13, 6.4, 15, 3), P, { w: 1.7, sh: [-1.6, -2] });
});
def('fireplace', (ctx, e, r, f) => {
  glow(ctx, 16, 20, 25, '#ff9a3a', 0.45 + wave(f * 2) * 0.1); ART.brick(ctx, LONE, r, f); rr(ctx, 5.4, 9, 21.2, 23, 7); fill(ctx, '#2a1424'); rr(ctx, 7, 10.6, 18, 19.8, 5.6); ctx.fillStyle = rad(ctx, 16, 27, 17, ['#ff9a2a', '#a8321e', '#3a1626']); ctx.fill();
  const flame = (x, h, w, col) => { ctx.beginPath(); ctx.moveTo(x - w, 28); ctx.quadraticCurveTo(x - w * 1.1, 28 - h * 0.5, x + wave(f * 2, x / 9) * 1.4, 28 - h); ctx.quadraticCurveTo(x + w * 1.2, 28 - h * 0.45, x + w, 28); ctx.closePath(); fill(ctx, col); };
  flame(12, 11 + wave(f * 2) * 1.6, 3.8, '#ff6a1f'); flame(20, 10 + wave(f * 2, 0.4) * 1.6, 3.6, '#ff6a1f'); flame(16, 14.5 + wave(f * 2, 0.7) * 1.6, 4.6, '#ff8a1f'); flame(16, 9 + wave(f * 2, 0.2), 3, '#ffd23a'); flame(16, 4.6, 1.6, '#fff6c0');
  tube(ctx, 'M9 28.6L23 26.4', DARKWOOD, 2.4); tube(ctx, 'M9 26.4L23 28.6', DARKWOOD, 2.4); rr(ctx, 0, 0, U, 6.4, 2); fill(ctx, WOOD.ol); box(ctx, 1.8, 1.7, 28.4, 2, WOOD.lt); box(ctx, 1.8, 3.6, 28.4, 1.3, WOOD.dk);
}, MOVING);
def('bouncy', (ctx, e, r, f) => { const P = pal('#ff5a5a'), s = wave(f) * 0.7; cel(ctx, 'M10.6 32L12 17H20L21.4 32Z', CREAM, { w: 1.7, sh: [-2.6, 0] }); cel(ctx, `M0.8 ${17 + s * 0.4}C-0.6 ${4 + s} 8 ${0.6 + s} 16 ${0.6 + s}S32.6 ${4 + s} 31.2 ${17 + s * 0.4}Q30 21 16 21T0.8 ${17 + s * 0.4}Z`, P, { w: 1.7, sh: [-2, -4], li: [2, 2.6], in: (c) => { for (const [x, y, q] of [[8, 11, 3], [17, 6, 3], [25, 12, 3.2], [16, 15.6, 2.2]]) { el(c, x, y + s, q, q * 0.8); fill(c, '#fff4e4'); } } }); }, MOVING);

// --- what the longest trees bear ------------------------------------------------------------
const crack = (c, r, col, k) => { const y = 4 + r() * 10, d = `M-1 ${y + 7}L7 ${y + 4}L12 ${y + 11}L20 ${y + 8}L25 ${y + 14}L33 ${y + 11}`, d2 = `M12 ${y + 11}L10 33M20 ${y + 8}L22 -1`; for (const p of [d, d2]) { curve(c, p, '#a3201a', 4.4); curve(c, p, col, 2.6); curve(c, p, `rgba(255,240,150,${k})`, 1.1); } };
def('magma', (ctx, e, r, f) => { const k = 0.75 + wave(f) * 0.25; glow(ctx, 16, 16, 25, '#ff6a1f', 0.35 * k); stone('#5c3a46', (c) => crack(c, r, '#ff7a1f', k))(ctx, e, r, f); }, ANIMATED);
const facets = (c, r, P, top) => { box(c, 0, 0, U, U, P.c); for (const p of [[0, 0, 14, 0, 8, 12, 0, 16], [14, 0, 32, 0, 32, 9, 20, 13, 8, 12], [0, 16, 8, 12, 20, 13, 14, 26, 3, 25], [20, 13, 32, 9, 32, 24, 24, 23, 14, 26], [3, 25, 14, 26, 24, 23, 32, 24, 32, 32, 0, 32]]) { const t = r(); poly(c, p); fill(c, t < 0.25 ? P.dk : t < 0.55 ? P.c : t < 0.85 ? P.lt : mix(P.lt, top, 0.6)); stroke(c, alpha(P.hi, 0.6), 0.8); } };
def('moonstone', (ctx, e, r, f) => { const P = pal('#8fb4f4'), k = 0.7 + wave(f) * 0.3, o = r(); glow(ctx, 16, 16, 25, '#9fc4ff', 0.38 * k); body(ctx, e, P, (c) => { facets(c, r, P, '#ffffff'); el(c, 16, 16, 6.4); fill(c, alpha('#eaf4ff', 0.9)); el(c, 18.8, 14.6, 5.4); fill(c, P.c); spark(c, 7, 8, 4 * Math.max(0, wave(f, o)), '#ffffff'); }); }, ANIMATED);
def('sunstone', (ctx, e, r, f) => { const P = pal('#ff9f1f'), k = 0.7 + wave(f) * 0.3; glow(ctx, 16, 16, 27, '#ffc23a', 0.45 * k); body(ctx, e, P, (c) => { facets(c, r, P, '#fff6b0'); for (let i = 0; i < 8; i++) { const a = (i + f) / 8 * TAU; line(c, [16 + Math.cos(a) * 7, 16 + Math.sin(a) * 7, 16 + Math.cos(a) * 10, 16 + Math.sin(a) * 10], '#fff2a0', 2); } el(c, 16, 16, 5.6); fill(c, '#fff2a0'); el(c, 15, 15, 3); fill(c, '#ffffff'); }); }, ANIMATED);
def('dragon', (ctx, e, r, f) => { const P = pal('#2fa36a'), o = r(); body(ctx, e, P, (c) => { box(c, 0, 0, U, U, P.dp); for (let row = 4; row >= 0; row--) for (let i = -1; i < 4; i++) { const x = i * 10.67 + (row % 2 ? 5.33 : 0), y = row * 6.4 - 2, t = r(); poly(c, [x, y - 3, x + 10.67, y - 3, x + 10.2, y + 4, x + 5.33, y + 10, x + 0.5, y + 4]); stroke(c, P.ol, 1.3); fill(c, t < 0.3 ? P.dk : P.c); poly(c, [x + 1, y - 2, x + 5.3, y - 2, x + 5.3, y + 8.6, x + 1.2, y + 3.6]); fill(c, alpha(P.lt, 0.7)); line(c, [x + 2, y + 3.4, x + 5.2, y + 7.4], '#f2d060', 1.1); } const g = (f + o) % 1; if (g < 0.4) spark(c, 11, 9, 4.6 * Math.sin(g / 0.4 * Math.PI), '#fff6c0'); }); }, ANIMATED);
def('rainbow', (ctx, e, r, f) => { const C = ['#ff4d5e', '#ff9a2e', '#ffe03a', '#4fd65a', '#3fa8ff', '#9a5cf0']; glow(ctx, 16, 16, 23, C[Math.floor(f * 6) % 6], 0.2); body(ctx, e, pal('#d85aa0'), (c) => { for (let i = -7; i < 7; i++) { const x = ((i + f * 6) * 32 / 6), k = ((i % 6) + 6) % 6; poly(c, [x, 0, x + 5.6, 0, x + 37.6, 32, x + 32, 32]); fill(c, C[k]); } poly(c, [4, 14, 14, 4, 19, 4, 4, 19]); fill(c, 'rgba(255,255,255,0.4)'); }); }, ANIMATED);
def('starry', (ctx, e, r, f) => body(ctx, e, pal('#2c2a6e'), (c) => { box(c, 0, 0, U, U, '#1f1d56'); for (let i = 0; i < 3; i++) { const x = r() * U, y = r() * U; c.fillStyle = rad(c, x, y, 13, [i % 2 ? 'rgba(150,80,220,0.6)' : 'rgba(60,110,230,0.6)', 'rgba(60,40,160,0)']); c.fillRect(0, 0, U, U); } for (let i = 0; i < 9; i++) { el(c, r() * U, r() * U, 0.5 + r() * 0.6); fill(c, i % 3 ? '#c8d4ff' : '#fff2b0'); } for (let i = 0; i < 2; i++) { const x = 5 + r() * 22, y = 5 + r() * 22; spark(c, x, y, 2.4 + 2.2 * (0.5 + wave(f, r()) / 2), '#ffffff'); } }, { edge: 0.35 }), ANIMATED);
def('aurora', (ctx, e, r, f) => { const P = pal('#5ff0c0'); glow(ctx, 16, 16, 25, '#5ff0c0', 0.25); body(ctx, e, P, (c) => { box(c, 0, 0, U, U, 'rgba(30,50,120,0.62)'); [['95,240,190', 8], ['110,190,255', 16], ['200,120,255', 24]].forEach(([rgb, y], i) => { c.beginPath(); c.moveTo(-1, U); for (let x = -1; x <= U + 1; x += 2) c.lineTo(x, y + Math.sin(TAU * (x / U + f + i / 3)) * 3); c.lineTo(U + 1, U); c.closePath(); c.fillStyle = lin(c, 0, y - 3, 0, y + 14, [`rgba(${rgb},0.95)`, `rgba(${rgb},0.12)`]); c.fill(); }); poly(c, [5, 15, 15, 5, 19, 5, 5, 19]); fill(c, 'rgba(255,255,255,0.45)'); }, { clear: true, ol: '#1f5a7a' }); }, ANIMATED);
def('prism', (ctx, e, r, f) => { const C = ['#ff6a7a', '#ffb84a', '#fff07a', '#7aec8a', '#6ac4ff', '#b88aff']; glow(ctx, 16, 16, 26, '#e8f0ff', 0.4 + wave(f) * 0.12); body(ctx, e, pal('#dbe8ff'), (c) => { box(c, 0, 0, U, U, '#eef5ff'); for (let i = 0; i < 6; i++) { const a = -0.42 + i * 0.17 + wave(f) * 0.05; poly(c, [16, 16, 16 + Math.cos(a) * 30, 16 + Math.sin(a) * 30, 16 + Math.cos(a + 0.18) * 30, 16 + Math.sin(a + 0.18) * 30]); fill(c, C[i]); } line(c, [-1, 21, 15, 16], '#ffffff', 3); cel(c, 'M16 5L27 25H5Z', pal('#a8c8f8'), { w: 1.4, sh: [-3, -2], li: [2, 1.6], in: (q) => { poly(q, [16, 5, 11, 25, 5, 25]); fill(q, 'rgba(255,255,255,0.65)'); } }); spark(c, 16, 6, 5 * Math.max(0, wave(f)), '#ffffff'); }, { ol: '#5a6aa8' }); }, { anim: true, object: true });
def('cosmic', (ctx, e, r, f) => {
  const P = pal('#8a5cff'), k = 0.7 + wave(f) * 0.3; glow(ctx, 16, 14, 30, '#8a5cff', 0.6 * k); glow(ctx, 16, 14, 16, '#ff7ae0', 0.4 * k); cel(ctx, 'M4 32Q6 26 16 26.4T28 32Z', pal('#4a3a7a'), { w: 1.6 });
  const shard = (x, y, s, a, hex) => { const Q = pal(hex); ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s); poly(ctx, [-4.6, 0, -5.4, -14, 0, -23, 5.4, -14, 4.6, 0]); stroke(ctx, Q.ol, 3.2 / s); fill(ctx, Q.c); poly(ctx, [-4.6, 0, -5.4, -14, 0, -23, -0.6, -13, -0.4, 0]); fill(ctx, Q.lt); poly(ctx, [0, -23, 5.4, -14, -0.6, -13]); fill(ctx, Q.hi); ctx.restore(); };
  shard(8, 29, 0.66, -0.42, '#5fc8ff'); shard(24, 29, 0.7, 0.4, '#ff7ae0'); shard(16, 29, 1.1, 0, '#8a5cff');
  for (let i = 0; i < 3; i++) { const a = (f + i / 3) * TAU, x = 16 + Math.cos(a) * 13, y = 13 + Math.sin(a) * 4.4; el(ctx, x, y, 1.5); fill(ctx, '#fff2b0'); spark(ctx, x, y, 3.2, '#ffffff'); }
}, { object: true, anim: true, tall: true });

// --- grand rooms ------------------------------------------------------------------------------
// One damask figure: a palmette over a pair of curled leaves.
function palmette(c, x, y, k, col, soft) {
  c.save(); c.translate(x, y); c.scale(k, k);
  for (const s of [-1, 1]) { curve(c, `M0 8C${s * 7} 7 ${s * 8.4} 1 ${s * 5} -2.6C${s * 3.4} -4 ${s * 1.8} -2 ${s * 3.2} -0.8`, col, 1.5); el(c, s * 3.4, -5.4, 1.5, 3.1, s * 0.55); fill(c, soft); el(c, s * 2.6, 4, 1.2, 2.4, -s * 0.8); fill(c, soft); }
  c.beginPath(); c.moveTo(0, -11); c.quadraticCurveTo(3.4, -5, 0, 1); c.quadraticCurveTo(-3.4, -5, 0, -11); fill(c, col); el(c, 0, 4.6, 1.5); fill(c, col); el(c, 0, 9.4, 1, 1.6); fill(c, col); c.restore();
}
const damask = (hex, gold, soft) => mat(hex, (c, e, r, f, P) => {
  c.fillStyle = P.c; c.fillRect(0, 0, U, U); for (let x = 0; x < U; x += 4) box(c, x, 0, 1.6, U, alpha(P.lt, 0.22)); // a woven sheen
  palmette(c, 16, 16.5, 1.02, gold, soft); for (const [x, y] of [[0, 0.5], [32, 0.5], [0, 32.5], [32, 32.5]]) palmette(c, x, y, 0.86, gold, soft);
}, { edge: 0.4 });
def('damask', damask('#1d5f4d', '#d9b45a', 'rgba(217,180,90,0.5)')); def('ivorydamask', damask('#f5ead2', '#d3ad62', 'rgba(211,173,98,0.45)'));
def('paneling', mat('#7a432a', (c, e, r, f, P) => {
  c.fillStyle = lin(c, 0, 0, U, 0, [P.c, P.lt, P.c]); c.fillRect(0, 0, U, U); for (let i = 0; i < 4; i++) { const x = 2 + r() * 28; curve(c, `M${x} -1q${r() * 3 - 1.5} 16 0 34`, alpha(P.dk, 0.6), 0.9); }
  rr(c, 4, 4, 24, 24, 1.6); fill(c, P.dp); rr(c, 5.4, 5.4, 22.6, 22.6, 1.4); fill(c, P.lt); rr(c, 6.6, 6.6, 19.6, 19.6, 1); c.fillStyle = lin(c, 0, 6, 0, 27, [P.dk, P.c]); c.fill(); line(c, [8.6, 25, 24.6, 25], alpha(P.hi, 0.5), 1);
  if (e.n !== 2) { box(c, 0, 0, U, 5, '#8a5a1c'); box(c, 0, 1.6, U, 2.2, '#f0c55a'); box(c, 0, 1.6, U, 0.8, '#fff0b8'); } if (e.s !== 2) { box(c, 0, 26.6, U, 6, P.dp); box(c, 0, 27.6, U, 1.2, P.lt); }
}));
def('carpet', mat('#a81f38', (c, e, r, f, P) => {
  c.fillStyle = P.c; c.fillRect(0, 0, U, U); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) box(c, x * 4, y * 4, 4, 4, alpha(P.dk, 0.35));
  for (const x of [0, 16, 32]) { poly(c, [x, 13, x + 5, 19, x, 25, x - 5, 19]); fill(c, '#e2b750'); poly(c, [x, 15.6, x + 2.8, 19, x, 22.4, x - 2.8, 19]); fill(c, P.dp); } for (const x of [8, 24]) { el(c, x, 19, 1.3); fill(c, '#e2b750'); }
  if (e.n !== 2) { box(c, 0, 0, U, 9, '#8a5a1c'); box(c, 0, 1.8, U, 1.8, '#fbe08a'); box(c, 0, 3.6, U, 2.6, '#d9a53a'); box(c, 0, 7.4, U, 1.6, P.lt); } if (e.s !== 2) box(c, 0, 28.6, U, 1.8, '#d9a53a');
}));
def('chandelier', (ctx, e, r, f) => { // hangs into the tiles beside it
  const k = 0.88 + wave(f) * 0.12; glow(ctx, 16, 16, 30, '#ffdf8a', 0.5 * k); line(ctx, [16, -1, 16, 12], GOLD.ol, 3.4); line(ctx, [16, -1, 16, 12], GOLD.lt, 1.4);
  for (const s of [-1, 1]) for (const [w, y] of [[21, 15], [12, 19]]) { tube(ctx, `M16 ${y + 7}Q${16 + s * w * 0.7} ${y + 11} ${16 + s * w} ${y + 1}`, GOLD, 2); }
  cel(ctx, 'M12.6 10H19.4L21 17Q21.4 25 16 28Q10.6 25 11 17Z', GOLD, { w: 1.4, sh: [-2, -1.6], li: [1.4, 1] });
  for (const x of [-5, 4, 16, 28, 37]) { const y = x === 16 ? 9 : x === -5 || x === 37 ? 15 : 19; box(ctx, x - 1.7, y - 5, 3.4, 6, '#fff6dc'); cel(ctx, `M${x} ${y - 5}q-3 -2.4 0 -7q3 4.6 0 7Z`, pal('#ffb02e'), { w: 0.7, flat: true, ol: '#d8601a' }); el(ctx, x, y - 7, 0.9, 1.7); fill(ctx, '#fff8d0'); }
  for (const [x, y] of [[-3, 21], [4, 26], [10, 29], [16, 32], [22, 29], [28, 26], [35, 21]]) { poly(ctx, [x, y - 2.6, x + 1.9, y, x, y + 3.4, x - 1.9, y]); stroke(ctx, '#5a86b0', 1.2); fill(ctx, '#d8f2ff'); }
  spark(ctx, 4, 26, 4 * Math.max(0, wave(f, 0.2)), '#ffffff'); spark(ctx, 28, 26, 4 * Math.max(0, wave(f, 0.7)), '#ffffff'); spark(ctx, 16, 31, 4 * Math.max(0, wave(f, 0.45)), '#ffffff');
}, MOVING);
def('pottedpalm', (ctx, e, r) => {
  const P = pal('#3f9a48'); tube(ctx, 'M16 22Q15 12 16 4', pal('#9a6a3c'), 2.4);
  for (const [x, y, w] of [[-3, 8, 1], [35, 8, -1], [0, -3, 1], [32, -3, -1], [8, -11, 1], [24, -11, -1]]) { const d = `M16 5Q${(16 + x) / 2} ${y - 7} ${x} ${y}Q${(16 + x) / 2 + w * 3} ${y + 0.5} 16 5Z`; cel(ctx, d, P, { w: 1.4, sh: [0, -1.6], li: [0, 1.4] }); curve(ctx, `M16 5Q${(16 + x) / 2} ${y - 4} ${x + w * 2} ${y}`, P.hi, 0.8); }
  cel(ctx, 'M7.4 21H24.6L22.4 31.6H9.6Z', pal('#1d5f4d'), { w: 1.6, sh: [-2.4, 0], li: [1.6, 0] }); for (const y of [20, 27.4]) { rr(ctx, y === 20 ? 6 : 8.4, y, y === 20 ? 20 : 15.2, 3, 1); stroke(ctx, GOLD.ol, 1.4); fill(ctx, GOLD.c); }
}, { object: true, tall: true });
