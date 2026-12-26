// 2D particles: block-break bursts + Growtopia-style wing trail effects
// (fire embers, dark smoke, falling leaves, sparkles) emitted on jump/flight.
import { pal } from '/js/art/core.js';

const MAX = 600; // enough for any one screen; the oldest make room
const pick = (a) => a[(Math.random() * a.length) | 0];

export class Particles {
  constructor() { this.live = []; }

  // Chips of a block: its own colour, lit and shaded, tumbling as they fall.
  burst(x, y, color, count = 8) {
    const p = color.length === 7 ? pal(color) : null, tones = p ? [p.lt, p.c, p.c, p.dk] : [color];
    for (let i = 0; i < count; i++) {
      this.live.push({
        x: x + (Math.random() - 0.5) * 0.5, y: y + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.5) * 6, vy: -Math.random() * 6 - 1,
        life: 0.4 + Math.random() * 0.4, age: 0, color: pick(tones), edge: p && p.ol, size: 0.09 + Math.random() * 0.11,
        grav: 26, shape: 'chip', spin: (Math.random() - 0.5) * 16, rot: Math.random() * 6, grow: -0.05,
      });
    }
  }
  // Puffs of dust at the feet. way: -1 left, 1 right, 0 both
  dust(x, y, color, count, way) {
    const c = color.length === 7 ? pal(color).lt : color;
    for (let i = 0; i < count; i++) this.live.push({ x: x + (Math.random() - 0.5) * 0.35, y: y - 0.05, vx: (way || Math.random() * 2 - 1) * (0.5 + Math.random() * 1.6), vy: -0.3 - Math.random() * 0.9, life: 0.3 + Math.random() * 0.25, age: 0, color: c, fade: 0.55, size: 0.1 + Math.random() * 0.08, grav: 0.6, shape: 'circle', spin: 0, rot: 0, grow: 0.16 });
  }
  stars(x, y, count) {
    for (let i = 0; i < count; i++) { const a = i / count * 6.283, v = 3 + Math.random() * 3; this.live.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life: 0.8 + Math.random() * 0.5, age: 0, color: pick(['#ffd24a', '#fff6c0', '#7fe08c', '#8fdcff']), size: 0.2 + Math.random() * 0.14, grav: 6, shape: 'star', spin: 5, rot: a, grow: -0.1 }); }
  }

  // wing trail — style-specific particles emitted behind a flying player
  trail(x, y, style, count = 2) {
    const make = TRAIL[style]; if (!make) return;
    for (let i = 0; i < count; i++) this.live.push({ x, y, age: 0, rot: Math.random() * 6.28, ...make() });
  }

  update(dt) {
    if (this.live.length > MAX) this.live.splice(0, this.live.length - MAX);
    let n = 0;
    for (const p of this.live) {
      p.age += dt;
      if (p.age >= p.life) continue;
      this.live[n++] = p;
      p.vy += (p.grav ?? 26) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.spin) p.rot += p.spin * dt;
    }
    this.live.length = n;
  }

  draw(ctx, cam) {
    const T = cam.TILE;
    for (const p of this.live) {
      const sx = (p.x - cam.x) * T + cam.w / 2;
      const sy = (p.y - cam.y) * T + cam.h / 2;
      if (sx < -T || sy < -T || sx > cam.w + T || sy > cam.h + T) continue;
      const k = p.age / p.life;
      ctx.globalAlpha = Math.max(0, Math.min(1, (1 - k) * 1.6)) * (p.fade || 1);
      ctx.fillStyle = p.color;
      const s = (p.size + (p.grow || 0) * k) * T;
      if (p.shape === 'circle') { ctx.beginPath(); ctx.arc(sx, sy, s / 2, 0, 7); ctx.fill(); }
      else if (p.shape === 'star') { drawStar(ctx, sx, sy, s * 0.6, p.rot); }
      else if (p.shape === 'leaf') { drawLeaf(ctx, sx, sy, s, p.rot); }
      else { // a chip with a dark edge
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(p.rot); if (p.edge) { ctx.fillStyle = p.edge; ctx.fillRect(-s / 2 - 1.2, -s / 2 - 1.2, s + 2.4, s + 2.4); ctx.fillStyle = p.color; }
        ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
}

function drawStar(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.lineTo(Math.cos(a + 0.785) * r * 0.32, Math.sin(a + 0.785) * r * 0.32); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function drawLeaf(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
  ctx.moveTo(0, -r); ctx.quadraticCurveTo(r, 0, 0, r); ctx.quadraticCurveTo(-r, 0, 0, -r);
  ctx.closePath(); ctx.fill(); ctx.restore();
}

const R = Math.random;
const TRAIL = {
  fire:    () => ({ color: pick(['#ffe36b', '#ff9a2a', '#ff5a1e']), vx: (R() - 0.5) * 1.6, vy: -1 - R() * 1.6, grav: -9, life: 0.4 + R() * 0.3, size: 0.07 + R() * 0.06, shape: 'circle', grow: 0, spin: 0 }),
  embers:  () => ({ color: pick(['#ff7a3a', '#d8321e', '#ffb36a']), vx: (R() - 0.5) * 1.8, vy: -0.6 - R() * 1.4, grav: -6, life: 0.4 + R() * 0.3, size: 0.05 + R() * 0.05, shape: 'circle', spin: 0 }),
  shadow:  () => ({ color: pick(['#3a2456', '#1a1030', '#4c1d95']), vx: (R() - 0.5) * 1.2, vy: -0.5 - R(), grav: -4, life: 0.55 + R() * 0.4, size: 0.08 + R() * 0.07, shape: 'circle', grow: 0.12, spin: 0 }),
  leaves:  () => ({ color: pick(['#e67e22', '#a0522d', '#d97706', '#b5651d']), vx: (R() - 0.5) * 2.6, vy: -0.3 - R() * 0.5, grav: 7, life: 0.9 + R() * 0.7, size: 0.1 + R() * 0.06, shape: 'leaf', spin: (R() - 0.5) * 9 }),
  sparkle: () => ({ color: pick(['#fff6c0', '#ffd700', '#ffffff']), vx: (R() - 0.5) * 1.8, vy: -0.5 - R() * 1.2, grav: 2, life: 0.4 + R() * 0.45, size: 0.05 + R() * 0.06, shape: 'star', spin: (R() - 0.5) * 6 }),
  frost:   () => ({ color: pick(['#cdf4ff', '#7fe8ff', '#ffffff']), vx: (R() - 0.5) * 1.6, vy: -0.3 - R(), grav: 3, life: 0.5 + R() * 0.4, size: 0.05 + R() * 0.05, shape: 'star', spin: (R() - 0.5) * 5 }),
};
