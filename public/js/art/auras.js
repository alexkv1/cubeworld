// What an aura (shared/auras.js) looks like. x, y: the middle of the admin, r: how far it
// reaches in pixels, T: a tile, t: seconds. The soft light is painted once for each
// colour and then only copied: big gradients every frame are slow on a phone.
import { pal, alpha, cel, el, fill, line, pathOf, spark, glow, E } from './core.js';
import { ICONS } from './items.js';
import { AURA_BY_K } from '/shared/auras.js';

const TAU = Math.PI * 2, SOFT = 128, soft = new Map();
function light(k) {
  let c = soft.get(k); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = SOFT;
  const x = c.getContext('2d'), h = SOFT / 2, g = x.createRadialGradient(h, h, 0, h, h, h), { color } = AURA_BY_K[k];
  for (const [at, a] of [[0, 0.5], [0.3, 0.26], [0.75, 0.12], [0.96, 0.24], [1, 0]]) g.addColorStop(at, alpha(color, a));
  x.fillStyle = g; x.fillRect(0, 0, SOFT, SOFT); soft.set(k, c); return c;
}
// The edge: a dark line that shows on a bright sky, and bright pieces that turn on it.
function edge(ctx, x, y, r, color, t, n = 6) {
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(20,16,48,0.28)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = alpha(color, 0.5); ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 3.5; ctx.beginPath();
  for (let i = 0; i < n; i++) { const a = t * 0.7 + i * TAU / n; ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.arc(x, y, r, a, a + TAU / n * 0.42); }
  ctx.stroke();
}
export function drawPulse(ctx, x, y, r, color, k) {
  ctx.save(); ctx.globalAlpha = k; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 + 7 * k; ctx.beginPath(); ctx.arc(x, y, r * (1.1 - k * 0.8), 0, TAU); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 2 + 3 * k; ctx.stroke(); ctx.restore();
}

const FLAME = 'M-4 0C-6 -4.5 -1 -5 0 -10C2 -6 6.2 -4.5 4 0C2 2 -2 2 -4 0Z', HEART = 'M0 6C-9 0 -7 -7 -3 -6.4C-1 -6 0 -4 0 -3.4C0 -4 1 -6 3 -6.4C7 -7 9 0 0 6Z';
const CHEVRON = 'M-5 -7L4 0L-5 7L-1 0Z', CROWN = 'M-11 5L-13 -7L-6 -1.5L0 -10L6 -1.5L13 -7L11 5Z';
function shape(ctx, d, x, y, s, turn, color, ol) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(s, s); const p = pathOf(d);
  if (ol) { ctx.strokeStyle = ol; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke(p); } ctx.fillStyle = color; ctx.fill(p); ctx.restore();
}
function flake(ctx, x, y, s, turn) {
  for (const [c, w] of [['#2f6fa8', 0.42], ['#f2fdff', 0.2]]) {
    ctx.strokeStyle = c; ctx.lineWidth = s * w; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < 3; i++) { const a = turn + i * Math.PI / 3, dx = Math.cos(a) * s, dy = Math.sin(a) * s; ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx, y + dy); }
    ctx.stroke();
  }
}

const BACK = {
  force(ctx, x, y, r, T, t) {
    ctx.strokeStyle = '#c9beff';
    for (let i = 0; i < 3; i++) { const k = (t * 0.55 + i / 3) % 1; ctx.globalAlpha = (1 - k) * 0.75; ctx.lineWidth = 1 + 4 * (1 - k); ctx.beginPath(); ctx.arc(x, y, T * 0.5 + (r - T * 0.5) * k, 0, TAU); ctx.stroke(); }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 - t * 0.4, d = r * (0.74 + Math.sin(t * 3 + i * 2) * 0.05); shape(ctx, CHEVRON, x + Math.cos(a) * d, y + Math.sin(a) * d, T / 42, a, '#e6e0ff', '#4b35b8'); }
  },
  flame(ctx, x, y, r, T, t) {
    for (let i = 0; i < 16; i++) { const a = i * TAU / 16 + t * 0.25, h = T / 26 * (0.8 + Math.sin(t * 9 + i * 2.3) * 0.22), px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; shape(ctx, FLAME, px, py, h, 0, '#ff5a1c', '#7a1c10'); shape(ctx, FLAME, px, py, h * 0.55, 0, '#ffd24a'); }
  },
  frost(ctx, x, y, r, T, t) {
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + t * 0.3; flake(ctx, x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, T * (i % 2 ? 0.17 : 0.25), a + t * 0.6); }
  },
  storm(ctx, x, y, r, T, t) {
    const beat = Math.floor(t * 9); // a new set of sparks nine times a second
    for (let i = 0; i < 5; i++) {
      const a = Math.sin(beat * 12.9 + i * 78.2) * 40, from = r * 0.18, to = r * (0.55 + 0.4 * Math.abs(Math.sin(beat * 3.7 + i * 5))), pts = [];
      for (let j = 0; j <= 5; j++) { const d = from + (to - from) * j / 5, b = a + Math.sin(beat * 7 + i * 3 + j * 11) * 0.16; pts.push(x + Math.cos(b) * d, y + Math.sin(b) * d); }
      line(ctx, pts, 'rgba(90,60,170,0.55)', T * 0.13); line(ctx, pts, '#ffe14a', T * 0.07); line(ctx, pts, '#ffffff', T * 0.025);
    }
  },
  life(ctx, x, y, r, T, t) {
    for (let i = 0; i < 9; i++) {
      const k = (t * 0.28 + i * 0.37) % 1, px = x + Math.sin(i * 2.4) * r * 0.78 + Math.sin(t * 2 + i) * T * 0.1, py = y + r * 0.6 - k * r * 1.25;
      ctx.globalAlpha = Math.sin(k * Math.PI); shape(ctx, HEART, px, py, T / 52 * (i % 3 ? 0.8 : 1.15), 0, i % 3 ? '#5fe08a' : '#ff8ab0', i % 3 ? '#1c6a44' : '#8a2450');
    }
    ctx.globalAlpha = 1;
  },
  royal(ctx, x, y, r, T, t) {
    ctx.fillStyle = 'rgba(255,206,60,0.55)'; ctx.beginPath();
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + t * 0.3, d = r * (i % 2 ? 0.95 : 1.35); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a - 0.1) * d, y + Math.sin(a - 0.1) * d); ctx.lineTo(x + Math.cos(a + 0.1) * d, y + Math.sin(a + 0.1) * d); ctx.closePath(); }
    ctx.fill();
  },
};
const FRONT = {
  flame(ctx, x, y, r, T, t) { for (let i = 0; i < 8; i++) { const k = (t * 0.6 + i * 0.29) % 1; ctx.globalAlpha = 1 - k; el(ctx, x + Math.sin(i * 4 + t * 1.4) * T * 0.7, y + T * 0.45 - k * T * 1.7, T * 0.055 * (1.4 - k)); fill(ctx, i % 2 ? '#ffd24a' : '#ff7a2a'); } },
  royal(ctx, x, y, r, T, t) { for (let i = 0; i < 7; i++) { const a = i * TAU / 7 + t * 0.5; spark(ctx, x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75, T * 0.2 * Math.max(0, Math.sin(t * 2.4 + i * 1.9)), '#fffbe0'); } },
};
export function drawAuraBack(ctx, k, x, y, r, T, t) {
  ctx.save(); ctx.drawImage(light(k), x - r, y - r, r * 2, r * 2);
  if (AURA_BY_K[k].reach && k !== 'flame') edge(ctx, x, y, r, AURA_BY_K[k].color, t);
  BACK[k](ctx, x, y, r, T, t); ctx.restore();
}
export function drawAuraFront(ctx, k, x, y, r, T, t) { if (!FRONT[k]) return; ctx.save(); FRONT[k](ctx, x, y, r, T, t); ctx.restore(); }

// The picture in the title of the menu.
ICONS.aura = (ctx) => {
  glow(ctx, 16, 16, 15, '#8f7bff', 0.7); cel(ctx, E(16, 16, 11), pal('#8f7bff'), { w: 1.6 }); cel(ctx, E(16, 16, 7), pal('#d8d0ff'), { w: 1 });
  ctx.save(); ctx.translate(16, 17); ctx.scale(0.42, 0.42); cel(ctx, CROWN, pal('#ffc93a'), { w: 2 }); ctx.restore(); spark(ctx, 25, 7, 4);
};
