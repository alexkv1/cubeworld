// Small things in the air: petals, falling leaves, snow, butterflies, fireflies,
// and in the caves dust, spores and embers. They only show where the air is free.
// Where each one is follows from the time and its number, so nothing is stored.
import { biomeAt, regionAt, surfaceAt } from '/shared/terrain.js';

const TAU = Math.PI * 2, wrap = (v, n) => ((v % n) + n) % n;
const near = (r) => (seed) => { const x = Math.sin(seed * 127.1 + r * 311.7) * 43758.5453; return x - Math.floor(x); };
const [r1, r2, r3, r4] = [1, 2, 3, 4].map(near);

// kind: { n: how many on a computer screen, move(i, t) -> [x, y] in tiles from where it began, draw }
const dot = (ctx, x, y, s) => ctx.fillRect(x - s / 2, y - s / 2, s, s);
const drift = (vx, vy, sway = 0.4) => (i, t) => [t * vx * (0.6 + r3(i) * 0.8) + Math.sin(t * (0.5 + r4(i)) + i) * sway, t * vy * (0.6 + r4(i) * 0.8) + Math.cos(t * 0.7 + i * 2) * sway * 0.4];
const flutter = (colors, size) => (ctx, x, y, T, t, i) => { // a petal or leaf that tumbles
  const turn = t * (1.2 + r3(i) * 1.6) + i, s = T * size * (0.8 + r4(i) * 0.5); ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(turn * 1.3)));
  ctx.fillStyle = colors[i % colors.length]; ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s, 0, 0, s); ctx.quadraticCurveTo(-s, 0, 0, -s); ctx.fill(); ctx.restore();
};
const shine = (color, size, beat = 1.7) => (ctx, x, y, T, t, i) => { // a glowing speck that comes and goes
  const a = Math.max(0, Math.sin(t * beat * (0.7 + r3(i) * 0.6) + i * 2.4)); if (a < 0.03) return; const s = T * size * (0.8 + r4(i) * 0.6), was = ctx.globalAlpha;
  ctx.globalAlpha = was * a; ctx.drawImage(glowOf(color), x - s, y - s, s * 2, s * 2); ctx.globalAlpha = was;
};
const speck = (color, size) => (ctx, x, y, T, t, i) => { const was = ctx.globalAlpha; ctx.globalAlpha = was * (0.35 + 0.4 * Math.abs(Math.sin(t * 0.6 + i))); ctx.fillStyle = color; dot(ctx, x, y, Math.max(1.5, T * size * (0.6 + r4(i) * 0.8))); ctx.globalAlpha = was; };
const WINGS = ['#ffb13d', '#6fb7ff', '#ffffff', '#ff8fc0', '#ffe25a'];
function butterfly(ctx, x, y, T, t, i) {
  const flap = 0.25 + 0.75 * Math.abs(Math.sin(t * 11 + i)), s = T * 0.13; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.4 + i) * 0.4);
  for (const side of [-1, 1]) { ctx.save(); ctx.scale(side * flap, 1); for (const [grow, color] of [[1.5, 'rgba(40,24,52,0.85)'], [0, WINGS[i % WINGS.length]]]) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(s * 0.85, -s * 0.45, s * 0.85 + grow, s * 0.7 + grow, -0.5, 0, TAU); ctx.ellipse(s * 0.65, s * 0.55, s * 0.55 + grow, s * 0.5 + grow, 0.5, 0, TAU); ctx.fill(); } ctx.restore(); }
  ctx.fillStyle = '#2c1c34'; ctx.fillRect(-1.2, -s * 0.8, 2.4, s * 1.7); ctx.restore();
}
const hover = (i, t) => [Math.sin(t * 0.33 + i * 1.9) * 2.6 + Math.sin(t * 0.9 + i) * 0.6, Math.sin(t * 0.47 + i) * 0.9 + Math.sin(t * 2.1 + i * 3) * 0.2];
const snowflake = (ctx, x, y, T, t, i) => { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, T * (0.025 + r4(i) * 0.035), 0, TAU); ctx.fill(); };

const POLLEN = { n: 14, move: drift(0.25, -0.05), draw: speck('#fffbd8', 0.05) }, BUTTERFLIES = { n: 5, low: 4.5, move: hover, draw: butterfly }, FIREFLIES = { n: 26, low: 7, move: hover, draw: shine('#d8ff6a', 0.26) };
const DAY = {
  plains: [POLLEN, BUTTERFLIES], forest: [POLLEN, BUTTERFLIES, { n: 7, move: drift(0.5, 0.7), draw: flutter(['#6fc04a', '#a4d65e'], 0.085) }],
  autumn: [{ n: 26, move: drift(0.7, 0.9), draw: flutter(['#f2a02c', '#e2582c', '#ffc94d', '#b9482a'], 0.1) }], blossom: [{ n: 34, move: drift(0.8, 0.6), draw: flutter(['#ff9ccb', '#ffd0e6', '#ffffff'], 0.08) }, BUTTERFLIES],
  snow: [{ n: 60, move: drift(-0.5, 1.3), draw: snowflake }], desert: [{ n: 22, move: drift(2.6, 0.06, 0.2), draw: speck('#fff0c0', 0.05) }], badlands: [{ n: 22, move: drift(2.2, 0.06, 0.2), draw: speck('#ffd6b0', 0.05) }],
  swamp: [{ n: 20, low: 6, move: drift(0.12, -0.12), draw: speck('#e4ffb0', 0.055) }, { n: 8, low: 5, move: hover, draw: shine('#d8ff6a', 0.2) }], mushroom: [{ n: 26, move: drift(0.15, -0.28), draw: speck('#f6d8ff', 0.065) }],
};
const NIGHT = { plains: [FIREFLIES], forest: [FIREFLIES], swamp: [FIREFLIES, FIREFLIES], blossom: [DAY.blossom[0], FIREFLIES], autumn: [DAY.autumn[0], FIREFLIES], snow: DAY.snow, desert: [], badlands: [], mushroom: [{ n: 26, move: drift(0.15, -0.28), draw: shine('#d79bff', 0.24, 1) }] };
const DUST = { n: 20, move: drift(0.12, 0.1), draw: speck('#d8dcf0', 0.045) };
const CAVE = {
  stone: [DUST], sand: [{ n: 20, move: drift(0.2, 0.25), draw: speck('#ffe9b4', 0.05) }], moss: [DUST, { n: 10, move: hover, draw: shine('#b8ff7a', 0.2) }], ice: [{ n: 30, move: drift(0.05, 0.2), draw: shine('#c8f2ff', 0.17, 2.2) }],
  fungus: [{ n: 26, move: drift(0.1, -0.22), draw: shine('#5ff0e0', 0.2, 1) }], crystal: [{ n: 26, move: drift(0.04, -0.1), draw: shine('#d9a2ff', 0.2, 1.8) }], ember: [{ n: 34, move: drift(0.2, -1.1), draw: shine('#ff9a3a', 0.17, 2.6) }],
};

const glows = new Map();
export function glowOf(color) { // a round, soft light
  let c = glows.get(color); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.16, color); g.addColorStop(0.34, color + '66'); g.addColorStop(1, color + '00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); glows.set(color, c); return c;
}

export class Ambience {
  constructor() { this.set = null; this.strength = 0; this.at = 0; this.amount = 1; } // amount: less on a slow device
  // world: the ClientWorld, dark: 0 to 1, below: how many tiles the camera is under the ground
  draw(ctx, cam, world, time, dark, below) {
    if (!time || !this.amount) return; // reduced motion
    const cave = below > 7, x = Math.round(cam.x), want = (cave ? CAVE : dark > 0.55 ? NIGHT : DAY)[world.open ? (cave ? regionAt(x, Math.round(below)) : biomeAt(x)) : cave ? 'stone' : 'plains'];
    const dt = Math.min(0.1, Math.max(0, time - this.at)); this.at = time;
    if (want !== this.set) { this.strength -= dt * 1.6; if (this.strength <= 0) { this.strength = 0; this.set = want; } } else this.strength = Math.min(1, this.strength + dt * 0.8);
    if (!this.set || !this.strength) return;
    const T = cam.TILE, W = cam.w / T + 4, H = cam.h / T + 4, left = cam.x - W / 2, top = cam.y - H / 2, share = Math.min(1.3, Math.max(0.45, W * H / 540));
    ctx.save(); ctx.globalAlpha = this.strength;
    this.set.forEach((kind, k) => {
      const n = Math.ceil(kind.n * share * this.amount); // it repeats with the screen, but stays in place when the camera moves
      for (let i = 0; i < n; i++) {
        const id = i + k * 100, [dx, dy] = kind.move(id, time), wx = left + wrap(r1(id) * W + dx - left, W); let wy;
        if (kind.low) wy = (world.open ? surfaceAt(Math.floor(wx)) : world.h * 0.32) - 0.6 - r2(id) * kind.low + dy; else wy = top + wrap(r2(id) * H + dy - top, H);
        const tx = Math.floor(wx), ty = Math.floor(wy); if (!world.has(tx) || world.get(tx, ty) || (!cave && world.get(tx, ty, 'bg'))) continue;
        kind.draw(ctx, (wx - cam.x) * T + cam.w / 2, (wy - cam.y) * T + cam.h / 2, T, time, id);
      }
    });
    ctx.restore();
  }
}
