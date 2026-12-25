// The backdrop behind the world: a clean sky, a soft sun, drifting clouds and
// two rows of far hills that slide slower than the camera.
const TAU = Math.PI * 2;
const n1 = (x) => Math.sin(x) * 0.5 + Math.sin(x * 2.3 + 1.7) * 0.3 + Math.sin(x * 4.1 + 0.6) * 0.2;
const _cloud = new Map();
function cloud(ctx, x, y, s, a) {
  const k = s.toFixed(3); let c = _cloud.get(k);
  if (!c) { c = document.createElement('canvas'); c.width = Math.ceil(180 * s); c.height = Math.ceil(100 * s); paintCloud(c.getContext('2d'), 90 * s, 70 * s, s, a); _cloud.set(k, c); }
  ctx.drawImage(c, Math.round(x - 90 * s), Math.round(y - 70 * s));
}
function paintCloud(ctx, x, y, s, a) {
  const B = [[-46, 6, 20], [-22, -8, 27], [10, -14, 32], [40, -2, 24], [60, 8, 15]];
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(s, s);
  const shape = (dy, c) => { ctx.fillStyle = c; ctx.beginPath(); for (const [bx, by, r] of B) { ctx.moveTo(bx + r, by + dy); ctx.arc(bx, by + dy, r, 0, TAU); } ctx.rect(-50, 2 + dy, 112, 20); ctx.fill(); };
  ctx.beginPath(); ctx.rect(-90, -70, 180, 92); ctx.clip(); shape(4, '#c4e4fb'); shape(0, '#ffffff'); ctx.restore();
}
function hills(ctx, w, h, off, base, amp, len, c, rim) {
  ctx.beginPath(); ctx.moveTo(0, h); for (let x = 0; x <= w + 12; x += 12) ctx.lineTo(x, base - n1((x + off) / len) * amp); ctx.lineTo(w + 12, h); ctx.closePath(); ctx.fillStyle = c; ctx.fill();
  ctx.beginPath(); for (let x = 0; x <= w + 12; x += 12) ctx.lineTo(x, base + 2 - n1((x + off) / len) * amp); ctx.strokeStyle = rim; ctx.lineWidth = 4; ctx.stroke();
}
let _sky = null, _sun = null;
function skyCanvas(h) { // one column, stretched over the width
  const c = document.createElement('canvas'); c.width = 1; c.height = h; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#4fb2ff'); g.addColorStop(0.55, '#9adcff'); g.addColorStop(1, '#e2f7ff'); x.fillStyle = g; x.fillRect(0, 0, 1, h); return c;
}
function sunCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  const g = x.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, 'rgba(255,250,214,0.95)'); g.addColorStop(0.16, 'rgba(255,244,190,0.6)'); g.addColorStop(1, 'rgba(255,244,190,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); return c;
}
// camX in tiles, horizon = screen y of the ground line, depth 0..1 underground
export function drawSky(ctx, w, h, camX, horizon, T, time, depth = 0) {
  const hy = Math.round(Math.max(-h, Math.min(h * 1.6, horizon)));
  if (!_sky || _sky.height !== h) _sky = skyCanvas(h);
  _sun ??= sunCanvas();
  ctx.drawImage(_sky, 0, 0, w, h);
  const sy = hy - h * 0.46; if (sy + h / 2 > 0) ctx.drawImage(_sun, w * 0.78 - h / 2, sy - h / 2, h, h);
  const span = w + 420; for (let i = 0; i < 6; i++) { const s = [1.15, 0.7, 0.95, 0.6, 1.3, 0.8][i], x = (((i * 317 + time * (5 + i * 1.4) - camX * T * 0.12) % span) + span) % span - 210; cloud(ctx, x, hy - h * [0.5, 0.36, 0.58, 0.27, 0.42, 0.64][i], s * T / 50, 0.92); }
  hills(ctx, w, h, camX * T * 0.18, hy - T * 1.5, T * 1.25, T * 4.2, '#8fd2e6', '#b4e6f2');
  hills(ctx, w, h, camX * T * 0.32 + 900, hy - T * 0.25, T * 0.95, T * 3.1, '#6cc3a4', '#93dcb8');
  if (depth > 0) { ctx.fillStyle = `rgba(14,16,44,${Math.min(0.86, depth * 1.1)})`; ctx.fillRect(0, 0, w, h); }
}
