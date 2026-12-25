// Draws a detailed, chunky ~1-block-tall 2D character (Growtopia / Pixel
// Worlds style): rounded body parts with outlines, a face, walk + reaching-
// punch animation, facing flip, cosmetics, and a name tag. The whole body
// fits within ~1.0 tile so the player fits through a 1-block gap.
import { getItem } from '/shared/items.js';

const ROLE_COLOR = { player: '#f2fbff', mod: '#c77dff', admin: '#ff9f43' };
const OUTLINE = 'rgba(22,16,30,0.6)';

function hashHue(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0xffff; return h % 360; }
const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
function rr(ctx, x, y, w, h, r) { r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function cosColor(id, fb) { const d = getItem(id); return (d && d.color) || fb; }

// sx,sy = screen position of the FEET (bottom-centre). T = tile px. Up = -y.
export function drawCharacter(ctx, sx, sy, T, o) {
  const hue = hashHue(o.name || 'x');
  const skin = hsl(30, 48, 72), skinSh = hsl(30, 44, 61);
  const shirt = o.cosmetics && o.cosmetics.body ? cosColor(o.cosmetics.body, hsl(hue, 62, 52)) : hsl(hue, 62, 52);
  const pants = hsl((hue + 185) % 360, 40, 45);
  const hair = hsl((hue + 25) % 360, 45, 26);
  const f = o.facing < 0 ? -1 : 1;
  const sw = o.moving ? Math.sin(o.walkPhase * Math.PI) : 0;
  const punch = o.punchT || 0;
  const lw = Math.max(1.2, T * 0.035);

  const part = (ox, bottom, w, h, fill, round = 0.3) => {
    const x = sx + (ox * f - w / 2) * T, y = sy - (bottom + h) * T, ww = w * T, hh = h * T;
    rr(ctx, x, y, ww, hh, Math.min(ww, hh) * round);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = OUTLINE; ctx.stroke();
  };

  const prevA = ctx.globalAlpha;
  if (o.ghost) ctx.globalAlpha = 0.6;

  drawBack(ctx, sx, sy, T, f, o.cosmetics, sw, lw);           // wings / cape behind
  part(0.2, 0.24 - Math.abs(sw) * 0.02, 0.15, 0.3, skinSh);   // back arm

  // legs + shoes (within 0..0.26)
  const shoe = o.cosmetics && o.cosmetics.feet ? cosColor(o.cosmetics.feet, '#4a3524') : null;
  part(-0.12 + sw * 0.09, 0, 0.18, 0.28, pants);
  part(0.12 - sw * 0.09, 0, 0.18, 0.28, pants);
  if (shoe) { part(-0.12 + sw * 0.09, 0, 0.21, 0.1, shoe, 0.5); part(0.12 - sw * 0.09, 0, 0.21, 0.1, shoe, 0.5); }

  // torso (0.22..0.55)
  part(0, 0.22, 0.5, 0.33, shirt, 0.35);
  part(0.1 * f, 0.26, 0.16, 0.2, hsl(hue, 62, 60), 0.5);
  drawBody(ctx, sx, sy, T, f, o.cosmetics, part);

  // head (0.52..0.98) — big chibi head
  part(0, 0.52, 0.52, 0.46, skin, 0.42);
  if (!(o.cosmetics && o.cosmetics.hat)) { const hx = sx - 0.27 * T, hy = sy - 0.98 * T; ctx.fillStyle = hair; rr(ctx, hx, hy, 0.54 * T, 0.14 * T, 0.07 * T); ctx.fill(); }
  drawFace(ctx, sx, sy, T, f, o.cosmetics);

  // front arm — reaches all the way to the target block when punching
  if (punch > 0 && o.punchAngle !== undefined && o.punchAngle !== null) {
    drawPunchArm(ctx, sx, sy - 0.5 * T, T, o.punchAngle, punch, skin, lw, o.punchDist);
  } else {
    part(0.2, 0.24 + Math.abs(sw) * 0.02, 0.16, 0.3, skin);
    drawHand(ctx, sx, sy, T, f, o.cosmetics);
  }

  drawHat(ctx, sx, sy, T, f, o.cosmetics);

  ctx.globalAlpha = prevA;
  if (!o.noName) drawName(ctx, sx, sy - 1.18 * T, o);
}

// --- face: eyes (pupils follow facing) + smile, plus cosmetic eyewear ------
function drawFace(ctx, sx, sy, T, f, cos) {
  const ey = sy - 0.78 * T;
  for (const s of [-1, 1]) {
    const ex = sx + s * 0.12 * T;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(ex, ey, 0.07 * T, 0.09 * T, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#20202a'; ctx.beginPath(); ctx.arc(ex + f * 0.028 * T, ey + 0.01 * T, 0.04 * T, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(60,30,30,0.7)'; ctx.lineWidth = Math.max(1, T * 0.028); ctx.beginPath();
  ctx.arc(sx + f * 0.02 * T, sy - 0.64 * T, 0.09 * T, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();

  if (!cos || !cos.face) return;
  const d = getItem(cos.face); if (!d) return;
  ctx.fillStyle = d.color || '#111';
  if (d.style === 'sunglasses' || d.style === 'glasses') ctx.fillRect(Math.round(sx - 0.19 * T), Math.round(ey - 0.07 * T), Math.round(0.38 * T), Math.round(0.13 * T));
  else if (d.style === 'eyepatch') ctx.fillRect(Math.round(sx - 0.2 * T * f - 0.06 * T), Math.round(ey - 0.07 * T), Math.round(0.13 * T), Math.round(0.13 * T));
  else if (d.style === 'mustache') ctx.fillRect(Math.round(sx - 0.13 * T), Math.round(sy - 0.68 * T), Math.round(0.26 * T), Math.round(0.06 * T));
  else if (d.style === 'clownnose') { ctx.beginPath(); ctx.arc(sx, sy - 0.72 * T, 0.08 * T, 0, 7); ctx.fill(); }
}

// A wing's colour/trait table. Growtopia look: flat cel tones + bold dark outline.
const WING = {
  angel:     { kind: 'feather', mid: '#e9edf3', tip: '#ffffff', shade: '#b9c0cd', ol: '#3a4150', glow: null },
  goldangel: { kind: 'feather', mid: '#ffcf3a', tip: '#fff3bf', shade: '#d89a1e', ol: '#6e4a0e', glow: 'rgba(255,210,80,.4)' },
  phoenix:   { kind: 'feather', mid: '#f9731e', tip: '#ffde4a', shade: '#c01a10', ol: '#4e0b06', glow: 'rgba(255,130,40,.45)' },
  autumn:    { kind: 'feather', mid: '#d9770a', tip: '#f4b84a', shade: '#9c4e12', ol: '#3f2208', glow: null },
  devil:     { kind: 'bat', mid: '#c0392b', edge: '#e2604a', shade: '#7a1d14', ol: '#360b06', glow: 'rgba(210,60,40,.3)' },
  nightmare: { kind: 'bat', mid: '#3a1c5c', edge: '#7a46c8', shade: '#1c0f30', ol: '#0e0820', glow: 'rgba(120,70,220,.4)' },
  bat:       { kind: 'bat', mid: '#3c2a52', edge: '#6a4a8a', shade: '#241636', ol: '#140c22', glow: null },
};

function drawBack(ctx, sx, sy, T, f, cos, sw, lw) {
  if (!cos || !cos.back) return;
  const d = getItem(cos.back); if (!d) return;
  const style = d.style, c = d.color || '#f0f0fa';
  if (style === 'cape') { ctx.fillStyle = c; rr(ctx, sx - 0.27 * T, sy - 0.6 * T, 0.54 * T, 0.5 * T, 0.08 * T); ctx.fill(); return; }
  const spec = WING[style];
  const flap = Math.abs(sw) * 0.16;                     // wings beat as you walk
  const ax = sx + 0.0 * T, ay = sy - 0.5 * T;           // mid-back anchor
  // soft glow behind premium wings
  if (spec && spec.glow) { const g = ctx.createRadialGradient(ax, ay - 0.1 * T, 2, ax, ay - 0.1 * T, 0.95 * T); g.addColorStop(0, spec.glow); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ax, ay - 0.1 * T, 0.95 * T, 0, 7); ctx.fill(); }
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(ax + side * 0.08 * T, ay);
    ctx.scale(side, 1);                                 // draw one wing facing +x, mirror the other
    ctx.rotate(-0.04 - flap);                           // spread outward, slight upward tilt
    if (!spec) drawPlainWing(ctx, T, style, c, lw);
    else if (spec.kind === 'bat') drawBatWing(ctx, T, spec, lw);
    else drawFeatherWing(ctx, T, spec, lw);
    ctx.restore();
  }
}

function wingStroke(ctx, lw) { ctx.lineWidth = lw; ctx.strokeStyle = OUTLINE; ctx.stroke(); }

// one wide rounded feather (Growtopia-style): flat cel fill, bold outline, tip highlight
function feather(ctx, rx, ry, a, len, halfw, fill, hi, ol, lw) {
  const dx = Math.cos(a), dy = -Math.sin(a), nx = -dy, ny = dx;
  const tx = rx + dx * len, ty = ry + dy * len;
  const s1x = rx + dx * len * 0.5 + nx * halfw, s1y = ry + dy * len * 0.5 + ny * halfw;
  const s2x = rx + dx * len * 0.5 - nx * halfw, s2y = ry + dy * len * 0.5 - ny * halfw;
  ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(rx, ry);
  ctx.quadraticCurveTo(s1x, s1y, tx, ty);          // root -> wide -> rounded tip
  ctx.quadraticCurveTo(s2x, s2y, rx, ry);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = lw; ctx.strokeStyle = ol; ctx.stroke();   // bold dark outline
  // tip highlight — a smaller inset petal from mid→tip
  const mx = rx + dx * len * 0.5, my = ry + dy * len * 0.5;
  ctx.beginPath(); ctx.moveTo(mx, my);
  ctx.quadraticCurveTo(mx + dx * len * 0.3 + nx * halfw * 0.5, my + dy * len * 0.3 + ny * halfw * 0.5, tx, ty);
  ctx.quadraticCurveTo(mx + dx * len * 0.3 - nx * halfw * 0.5, my + dy * len * 0.3 - ny * halfw * 0.5, mx, my);
  ctx.closePath(); ctx.fillStyle = hi; ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1;
}

// layered feathered wing — few wide overlapping feathers in 2 rows (angel/phoenix/…)
function drawFeatherWing(ctx, T, spec, lw) {
  const ol = spec.ol, olw = Math.max(1.6, lw * 1.2);
  // row 1: long primaries (darker shade) fanning out→up; drawn back-to-front
  const prim = { n: 6, a0: -0.12, a1: 1.02, lmin: 0.62, lmax: 0.94, hw: 0.15 };
  for (let i = 0; i < prim.n; i++) {
    const t = i / (prim.n - 1), a = prim.a0 + (prim.a1 - prim.a0) * t;
    const len = (prim.lmin + (prim.lmax - prim.lmin) * Math.sin((t * 0.8 + 0.15) * Math.PI)) * T;
    feather(ctx, 0, 0.02 * T, a, len, prim.hw * T, spec.shade, spec.mid, ol, olw);
  }
  // row 2: shorter coverts (brighter) overlapping near the body
  const cov = { n: 5, a0: 0.02, a1: 0.92, lmin: 0.4, lmax: 0.56, hw: 0.14 };
  for (let i = 0; i < cov.n; i++) {
    const t = i / (cov.n - 1), a = cov.a0 + (cov.a1 - cov.a0) * t;
    const len = (cov.lmin + (cov.lmax - cov.lmin) * Math.sin((t * 0.8 + 0.2) * Math.PI)) * T;
    feather(ctx, -Math.cos(a) * 0.04 * T, 0.04 * T + Math.sin(a) * 0.04 * T, a, len, cov.hw * T, spec.mid, spec.tip, ol, olw);
  }
}

// leathery bat wing — bold silhouette, flat membrane tones, clean finger struts
function drawBatWing(ctx, T, spec, lw) {
  const S = 0.98 * T, ol = spec.ol, olw = Math.max(1.8, lw * 1.3);
  const arms = [{ a: 1.2, l: 0.98 }, { a: 0.82, l: 0.95 }, { a: 0.46, l: 0.82 }, { a: 0.14, l: 0.64 }];
  const tips = arms.map((f) => ({ x: Math.cos(f.a) * f.l * S, y: -Math.sin(f.a) * f.l * S }));
  // membrane silhouette (flat fill + bold outline)
  ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0.06 * T); ctx.lineTo(tips[0].x, tips[0].y);
  for (let i = 0; i < tips.length - 1; i++) { const a = tips[i], b = tips[i + 1]; ctx.quadraticCurveTo((a.x + b.x) / 2 - 0.03 * S, (a.y + b.y) / 2 + 0.2 * S, b.x, b.y); }
  ctx.quadraticCurveTo(tips[3].x * 0.45, tips[3].y * 0.45 + 0.1 * S, 0, 0.06 * T);
  ctx.closePath();
  ctx.fillStyle = spec.mid; ctx.fill();
  ctx.lineWidth = olw; ctx.strokeStyle = ol; ctx.stroke();
  // top-edge highlight band along the arm
  ctx.save(); ctx.clip();
  ctx.fillStyle = spec.edge; ctx.globalAlpha = 0.5;
  ctx.beginPath(); ctx.moveTo(0, 0.02 * T); ctx.lineTo(tips[0].x, tips[0].y);
  ctx.quadraticCurveTo(tips[0].x * 0.6, tips[0].y * 0.6 + 0.1 * S, 0, 0.1 * T); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1; ctx.restore();
  // finger struts + claw hooks (bold)
  ctx.strokeStyle = ol; ctx.lineWidth = Math.max(1.5, lw * 1.1); ctx.lineCap = 'round';
  for (const tp of tips) { ctx.beginPath(); ctx.moveTo(0, 0.03 * T); ctx.lineTo(tp.x, tp.y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(tp.x, tp.y); ctx.lineTo(tp.x + 0.04 * S, tp.y - 0.055 * S); ctx.stroke(); }
  ctx.lineCap = 'butt';
}

// generic stylised wing (crystal / shadow / dragon / fairy / rainbow / gold / butterfly)
function drawPlainWing(ctx, T, style, c, lw) {
  const W = 0.6 * T, H = 0.64 * T;
  const g = ctx.createLinearGradient(0, 0.1 * T, W, -H); g.addColorStop(0, shadeHex(c, -45)); g.addColorStop(1, c);
  ctx.fillStyle = style === 'rainbow' ? rainbowGrad(ctx, W, H) : g;
  ctx.beginPath(); ctx.moveTo(0, 0.06 * T);
  ctx.quadraticCurveTo(0.3 * W, -1.0 * H, W, -0.6 * H);
  ctx.quadraticCurveTo(0.78 * W, -0.34 * H, 0.6 * W, -0.42 * H);
  ctx.quadraticCurveTo(0.66 * W, -0.16 * H, 0.42 * W, -0.22 * H);
  ctx.quadraticCurveTo(0.5 * W, -0.02 * H, 0.22 * W, -0.1 * H);
  ctx.quadraticCurveTo(0.14 * W, 0.04 * H, 0, 0.06 * T);
  ctx.closePath(); ctx.fill(); wingStroke(ctx, lw);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(0.6, lw * 0.5);
  for (let i = 1; i <= 3; i++) { const t = i / 4; ctx.beginPath(); ctx.moveTo(0.02 * T, 0.03 * T); ctx.quadraticCurveTo(0.4 * W, -0.6 * H * t, W * (0.5 + t * 0.4), -0.5 * H * t); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.ellipse(0.34 * W, -0.52 * H, 0.09 * T, 0.17 * T, -0.6, 0, 7); ctx.fill();
}
function rainbowGrad(ctx, W, H) { const g = ctx.createLinearGradient(0, 0.1 * H, W, -H); g.addColorStop(0, '#ff5a7a'); g.addColorStop(0.4, '#ffd24a'); g.addColorStop(0.7, '#5ae07a'); g.addColorStop(1, '#4ab8ff'); return g; }
function shadeHex(h, d) { if (!h || h[0] !== '#') return h; const n = parseInt(h.slice(1), 16); const r = Math.max(0, Math.min(255, (n >> 16) + d)), g = Math.max(0, Math.min(255, ((n >> 8) & 255) + d)), b = Math.max(0, Math.min(255, (n & 255) + d)); return `rgb(${r},${g},${b})`; }

function drawBody(ctx, sx, sy, T, f, cos, part) {
  if (!cos || !cos.body) return;
  const d = getItem(cos.body); if (!d) return;
  if (d.style === 'tuxedo') part(0, 0.26, 0.07, 0.18, '#111', 0.4);
  else if (d.style === 'spacesuit') { ctx.strokeStyle = 'rgba(180,215,255,0.9)'; ctx.lineWidth = Math.max(1.4, T * 0.035); ctx.beginPath(); ctx.arc(sx, sy - 0.74 * T, 0.3 * T, 0, Math.PI * 2); ctx.stroke(); }
}

function drawHand(ctx, sx, sy, T, f, cos) {
  if (!cos || !cos.hand) return;
  const d = getItem(cos.hand); if (!d) return;
  const hx = sx + 0.26 * f * T, hy = sy - 0.26 * T;
  ctx.fillStyle = d.color || '#ccc';
  if (d.style === 'sword') ctx.fillRect(Math.round(hx - 0.03 * T), Math.round(hy - 0.5 * T), Math.round(0.07 * T), Math.round(0.6 * T));
  else if (d.style === 'torch' || d.style === 'wand') { ctx.fillStyle = '#5a3a1e'; ctx.fillRect(Math.round(hx - 0.03 * T), Math.round(hy - 0.38 * T), Math.round(0.05 * T), Math.round(0.42 * T)); ctx.fillStyle = d.color || '#e8a030'; ctx.beginPath(); ctx.arc(hx, hy - 0.42 * T, 0.08 * T, 0, 7); ctx.fill(); }
  else if (d.style === 'balloon') { ctx.beginPath(); ctx.arc(hx, hy - 0.42 * T, 0.15 * T, 0, 7); ctx.fill(); }
  else ctx.fillRect(Math.round(hx - 0.07 * T), Math.round(hy - 0.22 * T), Math.round(0.14 * T), Math.round(0.26 * T));
}

// Extends the arm from the shoulder toward the block being punched; the fist
// jabs out as far as `dist` tiles and retracts (Growtopia-style long reach).
function drawPunchArm(ctx, shx, shy, T, angle, punch, color, lw, dist) {
  const reach = Math.max(0.6, Math.min(dist || 0.9, 6));
  const ext = Math.sin(punch * Math.PI);
  const len = (0.24 + ext * (reach - 0.24)) * T;
  const fx = shx + Math.cos(angle) * len, fy = shy + Math.sin(angle) * len;
  ctx.strokeStyle = color; ctx.lineWidth = 0.15 * T; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(shx, shy); ctx.lineTo(fx, fy); ctx.stroke();
  ctx.lineWidth = lw; ctx.strokeStyle = OUTLINE;
  ctx.beginPath(); ctx.arc(fx, fy, 0.15 * T, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); ctx.stroke();
}

function drawHat(ctx, sx, sy, T, f, cos) {
  if (!cos || !cos.hat) return;
  const d = getItem(cos.hat); if (!d) return;
  const c = d.color || '#1b1b1f';
  const topY = sy - 0.98 * T;
  ctx.fillStyle = c; ctx.strokeStyle = OUTLINE; ctx.lineWidth = Math.max(1.2, T * 0.03);
  if (d.style === 'tophat') { ctx.fillRect(sx - 0.3 * T, topY, 0.6 * T, 0.07 * T); rr(ctx, sx - 0.2 * T, topY - 0.36 * T, 0.4 * T, 0.38 * T, 0.04 * T); ctx.fill(); ctx.stroke(); }
  else if (d.style === 'crown') { ctx.fillStyle = '#E6C446'; ctx.beginPath(); ctx.moveTo(sx - 0.27 * T, topY + 0.07 * T); ctx.lineTo(sx - 0.27 * T, topY - 0.22 * T); ctx.lineTo(sx - 0.09 * T, topY - 0.05 * T); ctx.lineTo(sx, topY - 0.3 * T); ctx.lineTo(sx + 0.09 * T, topY - 0.05 * T); ctx.lineTo(sx + 0.27 * T, topY - 0.22 * T); ctx.lineTo(sx + 0.27 * T, topY + 0.07 * T); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (d.style === 'wizard' || d.style === 'party') { ctx.beginPath(); ctx.moveTo(sx - 0.27 * T, topY + 0.05 * T); ctx.lineTo(sx + 0.27 * T, topY + 0.05 * T); ctx.lineTo(sx, topY - 0.48 * T); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (d.style === 'halo') { ctx.strokeStyle = '#ffe36b'; ctx.lineWidth = 0.08 * T; ctx.beginPath(); ctx.ellipse(sx, topY - 0.12 * T, 0.25 * T, 0.09 * T, 0, 0, 7); ctx.stroke(); }
  else { rr(ctx, sx - 0.3 * T, topY - 0.16 * T, 0.6 * T, 0.25 * T, 0.07 * T); ctx.fill(); ctx.stroke(); }
}

function drawName(ctx, cx, y, o) {
  const base = o.owner ? `${o.name} 🔑` : (o.role !== 'player' ? `[${o.role.toUpperCase()}] ${o.name}` : o.name);
  const label = o.ghost ? `👻 ${base}` : base;
  ctx.font = 'bold 13px "Century Gothic", system-ui, sans-serif';
  const w = ctx.measureText(label).width + 14;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, cx - w / 2, y - 16, w, 20, 6); ctx.fill();
  ctx.fillStyle = o.owner ? '#7CFC6B' : (ROLE_COLOR[o.role] || '#fff');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, y - 6);
  ctx.textAlign = 'left';
}
