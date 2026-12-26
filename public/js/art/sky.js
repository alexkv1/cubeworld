// The backdrop behind the world: sky, sun, drifting clouds, birds, and three rows
// of scenery that slide slower than the camera. Each landscape of the wilderness
// has its own colours and shapes, and one fades into the next.
//
// A row is painted once onto a strip that repeats sideways, so a frame only
// copies a few pictures.
import { rng, hashStr, mix } from './core.js';

const TAU = Math.PI * 2;
// sky: top, middle, horizon. far / mid / near: colours of the rows, back to front.
// Every row fades towards `haze` at its foot. A shape is a function further down.
const LOOKS = {
  plains:   { sky: ['#3fa4fb', '#8dd6ff', '#e6f8ff'], haze: '#d9f3f6', far: ['#9cc9ea', peaks, '#f6fcff'], mid: ['#8ed3c4', hills], near: ['#74c7a0', woods, 'round'] },
  forest:   { sky: ['#3a9bf0', '#8bd0f5', '#e2f6ee'], haze: '#cdeee2', far: ['#8fc3d8', peaks, '#eefaff'], mid: ['#74bfa4', woods, 'round'], near: ['#5aae88', woods, 'mixed'] },
  autumn:   { sky: ['#4f9fe8', '#a9d8f2', '#fff0d2'], haze: '#ffe9c9', far: ['#a9bfd8', peaks, '#ffffff'], mid: ['#f0cd9a', woods, 'round'], near: ['#e6ad72', woods, 'round'] },
  blossom:  { sky: ['#5aaefc', '#b3dcff', '#ffeaf4'], haze: '#ffe6f1', far: ['#b9c4ec', peaks, '#ffffff'], mid: ['#f3bcd6', woods, 'round'], near: ['#eea6c8', woods, 'round'] },
  swamp:    { sky: ['#5c9fae', '#a5cdbf', '#e6efc9'], haze: '#dcebc4', far: ['#94bdac', hills], mid: ['#77a98a', woods, 'droop'], near: ['#55886a', woods, 'droop'] },
  snow:     { sky: ['#5aa6ea', '#b4dcf8', '#f4fbff'], haze: '#f2faff', far: ['#a3bfe4', peaks, '#ffffff'], mid: ['#b9d5ee', peaks, '#ffffff'], near: ['#7fa9c9', woods, 'snowpine'] },
  desert:   { sky: ['#45a5f2', '#a8dcf2', '#fff3d0'], haze: '#fff0cd', far: ['#e2b98f', mesas], mid: ['#f0cd8c', dunes], near: ['#e6b96c', dunes, 'cactus'] },
  badlands: { sky: ['#4f9de6', '#b5d8ec', '#ffe3c4'], haze: '#ffdcb8', far: ['#e0b4a6', mesas], mid: ['#e3a585', mesas], near: ['#dd9672', dunes, 'cactus'] },
  mushroom: { sky: ['#6b8fe8', '#b9c2f5', '#f7e6f7'], haze: '#efdff5', far: ['#a9a6dc', peaks, '#efe9ff'], mid: ['#a88fc9', woods, 'shroom'], near: ['#8b6fae', woods, 'shroom'] },
};

// --- shapes: each fills the ground of one row -------------------------------------
// W is the width after which a row repeats, t the size of a tile. `base` is the
// line everything stands on, and `r` gives the same numbers every time.
const wave = (x, W, parts) => parts.reduce((n, [k, a, p]) => n + Math.sin(x / W * TAU * k + p) * a, 0);
function ground(ctx, W, H, y, c) { ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W; x += 6) ctx.lineTo(x, y(x)); ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); }
const around = (W, x, w, draw) => { for (const at of [x - W, x, x + W]) if (at > -w && at < W + w) draw(at); }; // what crosses the seam shows on both sides

function hills(ctx, W, H, t, base, c) {
  const y = (x) => base - t * 1.3 + wave(x, W, [[2, t * 0.75, 1.2], [5, t * 0.34, 2.1], [9, t * 0.14, 0.4]]);
  ground(ctx, W, H, y, mix(c, '#ffffff', 0.3)); ground(ctx, W, H, (x) => y(x) + t * 0.09, c); return y;
}
function dunes(ctx, W, H, t, base, c, r, kind) {
  const y = (x) => { const k = (x / W * 4) % 1, crest = k < 0.7 ? Math.sin(k / 0.7 * Math.PI / 2) ** 1.6 : Math.cos((k - 0.7) / 0.3 * Math.PI / 2) ** 1.3; return base - t * (0.45 + 1.1 * crest * (0.75 + 0.25 * Math.sin(x / W * TAU + 1))); };
  ground(ctx, W, H, y, mix(c, '#ffffff', 0.35)); ground(ctx, W, H, (x) => y(x) + t * 0.08, c);
  ctx.fillStyle = mix(c, '#7a4a4a', 0.12); // the side of every dune that lies in the shade
  for (let i = 0; i < 4; i++) { const a = (i + 0.7) * W / 4, b = (i + 1) * W / 4; ctx.beginPath(); ctx.moveTo(a, y(a) + t * 0.08); for (let x = a; x <= b; x += 6) ctx.lineTo(x, y(x) + t * 0.08); ctx.quadraticCurveTo(a + (b - a) * 0.3, base - t * 0.2, a - W * 0.03, base + t); ctx.closePath(); ctx.fill(); }
  if (kind === 'cactus') for (let i = 0; i < 9; i++) { const x = (i + 0.2 + r() * 0.6) * W / 9, h = t * (0.7 + r() * 0.7); around(W, x, t, (X) => cactus(ctx, X, y(x) + 3, h, mix(c, '#4d7a55', 0.45))); }
}
function cactus(ctx, x, y, h, c) {
  ctx.strokeStyle = c; ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = h * 0.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h);
  ctx.moveTo(x, y - h * 0.4); ctx.lineTo(x - h * 0.28, y - h * 0.4); ctx.lineTo(x - h * 0.28, y - h * 0.68); ctx.moveTo(x, y - h * 0.3); ctx.lineTo(x + h * 0.28, y - h * 0.3); ctx.lineTo(x + h * 0.28, y - h * 0.56); ctx.stroke();
}
function peaks(ctx, W, H, t, base, c, r, snow) {
  const shade = mix(c, '#4a5c9c', 0.16);
  for (const [n, tall, wide, tone] of [[6, 4.6, 2.9, 0.3], [7, 3.1, 2.6, 0]]) for (let i = 0; i < n; i++) {
    const x = (i + 0.2 + r() * 0.6) * W / n, h = t * tall * (0.68 + r() * 0.42), w = t * wide * (0.8 + r() * 0.5), lean = (r() - 0.5) * w * 0.3, bend = Array.from({ length: 6 }, () => r() - 0.5);
    around(W, x, w * 1.2, (X) => {
      const top = [X + lean, base - h], L = [[X - w, base + t], [X - w * 0.62, base - h * (0.34 + bend[0] * 0.1)], [X - w * 0.3 + lean * 0.6, base - h * (0.66 + bend[1] * 0.12)]], R = [[X + w * 0.28 + lean * 0.6, base - h * (0.7 + bend[2] * 0.12)], [X + w * 0.6, base - h * (0.36 + bend[3] * 0.1)], [X + w, base + t]];
      const path = (points) => { ctx.beginPath(); for (const p of points) ctx.lineTo(...p); ctx.closePath(); };
      ctx.lineJoin = 'round'; path([...L, top, ...R]); ctx.fillStyle = mix(c, '#ffffff', tone); ctx.fill();
      ctx.save(); ctx.clip();
      path([top, ...R, [X + w * 0.1, base + t], [X + w * 0.16 + lean, base - h * 0.4], [X - w * 0.03 + lean, base - h * 0.62]]); ctx.fillStyle = mix(shade, '#ffffff', tone); ctx.fill();
      if (snow) { // a jagged cap, darker where the mountain is
        const y0 = base - h * 0.68, cap = [[X - w, base - h * 1.1], [X + w, base - h * 1.1], [X + w, y0], ...[0.42, 0.26, 0.1, -0.06, -0.2, -0.36].map((k, j) => [X + lean + w * k, y0 + (j % 2 ? -1 : 1) * h * 0.075 + bend[j] * h * 0.05]), [X - w, y0]];
        path(cap); ctx.fillStyle = mix(snow, c, tone * 0.4); ctx.fill(); ctx.clip();
        path([top, ...R, [X + w * 0.16 + lean, base - h * 0.4], [X - w * 0.03 + lean, base - h * 0.62]]); ctx.fillStyle = mix(snow, c, 0.3 + tone * 0.3); ctx.fill();
      }
      ctx.restore();
    });
  }
}
function mesas(ctx, W, H, t, base, c, r) {
  for (let i = 0; i < 6; i++) {
    const x = (i + 0.15 + r() * 0.7) * W / 6, h = t * (1.7 + r() * 2.1), w = t * (0.9 + r() * 1.7), steps = r() < 0.5;
    around(W, x, w * 1.6, (X) => {
      ctx.beginPath(); ctx.moveTo(X - w * 1.45, base + t); ctx.lineTo(X - w * 1.08, base - h * 0.42); ctx.lineTo(X - w, base - h * 0.44); ctx.lineTo(X - w * 0.9, base - h); ctx.lineTo(X + w * (steps ? 0.3 : 0.92), base - h);
      if (steps) { ctx.lineTo(X + w * 0.36, base - h * 0.74); ctx.lineTo(X + w * 0.92, base - h * 0.72); } ctx.lineTo(X + w, base - h * 0.44); ctx.lineTo(X + w * 1.5, base + t); ctx.closePath();
      ctx.fillStyle = c; ctx.fill(); ctx.save(); ctx.clip();
      for (let k = 0; k < 5; k++) { ctx.fillStyle = k % 2 ? mix(c, '#ffffff', 0.17) : mix(c, '#7a3a4a', 0.13); ctx.fillRect(X - w * 1.6, base - h + h * (0.1 + k * 0.19), w * 3.2, h * 0.07); }
      ctx.fillStyle = mix(c, '#ffffff', 0.4); ctx.fillRect(X - w, base - h, w * 2, t * 0.09);
      ctx.fillStyle = 'rgba(90,40,70,0.13)'; ctx.fillRect(X + w * 0.35, base - h, w * 1.4, h + t); ctx.restore();
    });
  }
  ground(ctx, W, H, (x) => base - t * 0.5 + wave(x, W, [[3, t * 0.2, 1], [7, t * 0.09, 2]]), c);
}
// A wood on low hills. Its trees are one flat colour with a lit side.
function woods(ctx, W, H, t, base, c, r, kind) {
  const y = (x) => base - t * 0.55 + wave(x, W, [[2, t * 0.42, 0.6], [5, t * 0.2, 1.8]]), lit = mix(c, '#ffffff', 0.2), dark = mix(c, '#28406a', 0.14), n = Math.round(W / t / 0.62);
  for (const front of [false, true]) {
    for (let i = 0; i < n; i++) {
      const x = (i + r()) * W / n, s = t * (front ? 0.62 : 0.8) * (0.75 + r() * 0.6), gap = Math.sin(x / W * TAU * 3 + (front ? 2 : 0)) < -0.55, look = kind === 'mixed' ? (r() < 0.6 ? 'pine' : 'round') : kind, seed = r();
      if (gap || (kind === 'shroom' && i % 2)) continue;
      around(W, x, s * 2, (X) => tree(ctx, look, X, y(((X % W) + W) % W) + 3, s, front ? c : dark, front ? lit : c, seed));
    }
  }
  ground(ctx, W, H, y, lit); ground(ctx, W, H, (x) => y(x) + t * 0.08, c);
}
function tree(ctx, look, x, y, s, c, lit, seed) {
  const blob = (dx, dy, q, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + dx * s, y - dy * s, q * s, 0, TAU); ctx.fill(); };
  ctx.fillStyle = mix(c, '#3a2a4a', 0.22);
  if (look === 'shroom') {
    const h = 1.1 + seed * 1.1; ctx.fillStyle = mix(c, '#ffffff', 0.3); ctx.fillRect(x - s * 0.13, y - s * h, s * 0.26, s * h);
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y - s * h, s * 0.85, s * 0.72, 0, Math.PI, TAU); ctx.fill(); ctx.fillStyle = lit; for (const [dx, dy, q] of [[-0.4, 0.2, 0.13], [0.05, 0.42, 0.16], [0.45, 0.18, 0.11]]) { ctx.beginPath(); ctx.arc(x + dx * s, y - (h + dy) * s, q * s, 0, TAU); ctx.fill(); }
    return;
  }
  ctx.fillRect(x - s * 0.08, y - s * 0.7, s * 0.16, s * 0.8);
  if (look === 'pine' || look === 'snowpine') {
    for (const [at, w, h] of [[0.28, 0.62, 0.85], [0.72, 0.5, 0.75], [1.12, 0.36, 0.68]]) {
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - w * s, y - at * s); ctx.lineTo(x, y - (at + h) * s); ctx.lineTo(x + w * s, y - at * s); ctx.fill();
      ctx.fillStyle = look === 'pine' ? lit : '#f4faff'; ctx.beginPath(); ctx.moveTo(x - w * s * 0.62, y - (at + h * 0.38) * s); ctx.lineTo(x, y - (at + h) * s); ctx.lineTo(x + w * s * (look === 'pine' ? 0.05 : 0.55), y - (at + h * 0.45) * s); ctx.lineTo(x - w * s * 0.1, y - (at + h * 0.6) * s); ctx.fill();
    }
    return;
  }
  for (const [dx, dy, q] of [[-0.42, 0.95, 0.42], [0.42, 0.95, 0.42], [0, 1.3, 0.55]]) blob(dx, dy, q, c);
  for (const [dx, dy, q] of [[-0.48, 1.05, 0.24], [-0.12, 1.5, 0.32]]) blob(dx, dy, q, lit);
  if (look === 'droop') { ctx.strokeStyle = c; ctx.lineWidth = s * 0.1; ctx.lineCap = 'round'; ctx.beginPath(); for (let k = -3; k <= 3; k++) { ctx.moveTo(x + k * s * 0.23, y - s * 0.95); ctx.lineTo(x + k * s * 0.23, y - s * (0.42 + ((seed * 9 + k * k * 0.37) % 1) * 0.35)); } ctx.stroke(); }
}

// --- pictures, painted once ---------------------------------------------------------
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const ROWS = [ // which colours, speed, height above the ground, how much haze
  { key: 'far', slide: 0.08, lift: 0.9, haze: 0.62 }, { key: 'mid', slide: 0.17, lift: 0.45, haze: 0.45 }, { key: 'near', slide: 0.3, lift: 0.05, haze: 0.3 },
];
const WIDE = 26, UP = 6, DOWN = 2; // a strip in tiles: before it repeats, and above and below its ground line
const _strips = new Map(), stripKey = (name, i, T, k) => `${name}|${i}|${T}|${k}`;
function strip(name, i, T, k) {
  const key = stripKey(name, i, T, k); let c = _strips.get(key); if (c) return c;
  if (_strips.size > 11) _strips.delete(_strips.keys().next().value); // three landscapes and a bit
  const W = Math.round(WIDE * T), H = (UP + DOWN) * T, look = LOOKS[name], [color, shape, kind] = look[ROWS[i].key];
  c = canvas(W * k, H * k); const x = c.getContext('2d'); x.scale(c.width / W, c.height / H);
  shape(x, W, H, T, UP * T, color, rng(hashStr(name) + i * 31), kind);
  const g = x.createLinearGradient(0, (UP - 3.2) * T, 0, H); g.addColorStop(0, look.haze + '00'); g.addColorStop(1, look.haze + Math.round(ROWS[i].haze * 255).toString(16));
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, W, H);
  _strips.set(key, c); return c;
}
const _skies = new Map();
function skyOf(name) { // one column, stretched over the screen
  let c = _skies.get(name); if (c) return c;
  c = canvas(1, 256); const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); LOOKS[name].sky.forEach((s, i) => g.addColorStop([0, 0.5, 0.95][i], s)); x.fillStyle = g; x.fillRect(0, 0, 1, 256);
  _skies.set(name, c); return c;
}
let _sun = null;
function sunCanvas() {
  const c = canvas(512, 512), x = c.getContext('2d'), g = x.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [at, a] of [[0, 0.9], [0.13, 0.62], [0.3, 0.26], [0.6, 0.08], [1, 0]]) g.addColorStop(at, `rgba(255,246,196,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 512, 512); x.fillStyle = '#fffbe4'; x.beginPath(); x.arc(256, 256, 31, 0, TAU); x.fill(); return c;
}
const CLOUDS = [[[-50, 8, 18], [-28, -6, 26], [4, -16, 33], [36, -4, 25], [58, 9, 16]], [[-34, 8, 16], [-10, -4, 25], [22, -2, 21], [42, 9, 14]], [[-62, 9, 14], [-40, -2, 22], [-10, -12, 27], [20, -8, 30], [50, 4, 20], [68, 11, 12]]];
const _clouds = new Map();
function cloud(ctx, x, y, i, s, k) {
  const key = `${i}|${s.toFixed(2)}|${k}`; let c = _clouds.get(key);
  if (!c) {
    c = canvas(190 * s * k, 90 * s * k); const q = c.getContext('2d'); q.scale(s * k, s * k); q.translate(95, 58);
    const puffs = (dx, dy, grow) => { q.beginPath(); for (const [bx, by, r] of CLOUDS[i]) { q.moveTo(bx + r + grow + dx, by + dy); q.arc(bx + dx, by + dy, r + grow, 0, TAU); } q.fill(); };
    const all = CLOUDS[i], left = all[0][0], right = all[all.length - 1][0]; q.save(); q.beginPath(); q.roundRect(left - 24, -90, right - left + 48, 114, 16); q.clip(); // a soft, level foot
    const g = q.createLinearGradient(0, -40, 0, 26); g.addColorStop(0, '#e4f2fd'); g.addColorStop(1, '#b7d7f0'); q.fillStyle = g; puffs(0, 0, 0);
    q.globalCompositeOperation = 'source-atop'; q.fillStyle = '#ffffff'; puffs(-3, -7, -1); q.restore();
    if (_clouds.size > 24) _clouds.clear(); _clouds.set(key, c);
  }
  ctx.drawImage(c, Math.round((x - 95 * s) * k) / k, Math.round((y - 58 * s) * k) / k, c.width / k, c.height / k);
}
// A few birds that cross the sky now and then.
function birds(ctx, w, hy, h, T, time) {
  const lap = 38, n = Math.floor(time / lap), at = (time % lap) / 24; if (at > 1.1) return;
  const back = n % 2, y = hy - h * (0.34 + (n * 0.37 % 1) * 0.16), s = T * 0.13; ctx.strokeStyle = 'rgba(44,62,96,0.62)'; ctx.lineWidth = Math.max(1.5, T * 0.04); ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath();
  for (const [dx, dy, p] of [[0, 0, 0], [-0.8, 0.45, 1], [-0.9, -0.5, 2.1], [-1.75, 0.9, 3]].slice(0, 3 + n % 2)) {
    const x = (back ? 1 - at : at) * (w + 200) - 100 + dx * T * (back ? -1 : 1), Y = y + dy * T + Math.sin(time * 1.3 + p) * 4, up = Math.sin(time * 9 + p) * s * 0.8;
    ctx.moveTo(x - s * 1.6, Y - up); ctx.quadraticCurveTo(x - s * 0.6, Y - s * 0.7 - up * 0.3, x, Y); ctx.quadraticCurveTo(x + s * 0.6, Y - s * 0.7 - up * 0.3, x + s * 1.6, Y - up);
  }
  ctx.stroke();
}

// camX in tiles, horizon = screen y of the ground line, depth 0..1 underground.
// land: the landscape, a key of LOOKS. In motion a new one takes a moment to fade in.
// weather: { sky(), far } what the night or the weather puts over the sky, and the colour it gives the scenery
const fade = { now: 'plains', was: null, at: 0 };
export function drawSky(ctx, w, h, camX, horizon, T, time, depth = 0, land = 'plains', weather = null) {
  if (!LOOKS[land]) land = 'plains';
  const res = ctx.getTransform().a || 1, sharp = Math.min(1.5, res); let last = null, k = 1;
  if (time) {
    // its rows are painted ahead, one per frame, so that no frame takes long
    const next = fade.now !== land && !fade.was && Math.abs(time - (fade.seen || -9)) < 1 ? ROWS.findIndex((_, i) => !_strips.has(stripKey(land, i, T, sharp))) : -1;
    if (next >= 0) strip(land, next, T, sharp);
    else if (fade.now !== land && !fade.was) { fade.was = Math.abs(time - (fade.seen || -9)) < 1 ? fade.now : null; fade.now = land; fade.at = time; }
    k = fade.was ? Math.min(1, (time - fade.at) / 1.6) : 1; if (k === 1) fade.was = null;
    fade.seen = time; last = fade.was; land = fade.now;
  }
  const hy = Math.round(Math.max(-h, Math.min(h * 1.6, h * 0.55 + (horizon - h * 0.55) * 0.6))); // what is far away also moves less up and down
  const each = (paint) => { if (last) paint(last); if (k < 1) ctx.globalAlpha = k; paint(land); ctx.globalAlpha = 1; };
  each((name) => ctx.drawImage(skyOf(name), 0, 0, w, h));
  _sun ??= sunCanvas();
  const big = Math.max(420, Math.min(w, h) * 0.95), sy = hy - h * 0.46; if (sy + big / 2 > 0 && !(weather?.k > 0.7)) ctx.drawImage(_sun, w * 0.78 - big / 2, sy - big / 2, big, big);
  const span = w + 420, count = Math.min(9, 4 + Math.round(w / 300)); // small and slow ones are further away
  for (let i = 0; i < count; i++) { const s = [0.55, 1.15, 0.7, 0.95, 0.5, 1.3, 0.62, 0.8, 1.05][i], x = (((i * 317 + time * (2 + s * 6) - camX * T * 0.09 * s) % span) + span) % span - 210; cloud(ctx, x, hy - h * [0.3, 0.5, 0.38, 0.6, 0.25, 0.44, 0.68, 0.33, 0.74][i], i % 3, Math.round(s * T / 50 * 20) / 20, res); }
  if (time && depth === 0) birds(ctx, w, hy, h, T, time);
  weather?.sky();
  const far = weather?.far && [weather.far, Math.round(hy - UP * T)];
  if (depth < 0.8) ROWS.forEach(({ slide, lift }, i) => each((name) => {
    const c = strip(name, i, T, sharp), W = Math.round(WIDE * T), top = Math.round(hy - (UP + lift) * T), H = (UP + DOWN) * T; if (top > h) return;
    const from = -((((camX * T * slide + i * 431) % W) + W) % W);
    for (let x = Math.round(from * res) / res; x < w; x += W) ctx.drawImage(c, x, top, W, H);
    if (i === 2 && top + H < h) { ctx.fillStyle = mix(LOOKS[name].near[0], LOOKS[name].haze, ROWS[i].haze); ctx.fillRect(0, top + H - 1, w, h - top - H + 1); }
  }));
  if (far && far[1] < h) { // it thins out upwards, so the mountains don't end in a line
    const g = ctx.createLinearGradient(0, far[1], 0, hy - T); g.addColorStop(0, far[0] + ',0)'); g.addColorStop(1, far[0] + `,${weather.k})`); ctx.fillStyle = g; ctx.fillRect(0, far[1], w, h - far[1]);
  }
  if (depth > 0) { ctx.fillStyle = `rgba(14,16,44,${Math.min(0.86, depth * 1.1)})`; ctx.fillRect(0, 0, w, h); }
}
