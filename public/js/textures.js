// Procedurally generated, polished (Growtopia-style) block + item art. Drawing
// uses a 16-unit coordinate space; tiles are rendered at any pixel size with
// smoothing + gradients + bevels + outlines for a soft, non-pixelated look.
import { BLOCKS, tileForFace } from '/shared/blocks.js';

export const TILE = 16; // coordinate units (not pixels)

const rnd = () => Math.random();
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
function hexToRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function rgb(c, a = 1) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function shade(c, a) { return [clamp(c[0] + a), clamp(c[1] + a), clamp(c[2] + a)]; }

// vertical gradient fill of the whole tile
function grad(ctx, topHex, botHex) { const g = ctx.createLinearGradient(0, 0, 0, 16); g.addColorStop(0, topHex); g.addColorStop(1, botHex); return g; }
function fillBase(ctx, c, lift = 20) { ctx.fillStyle = grad(ctx, rgb(shade(c, lift)), rgb(shade(c, -lift))); ctx.fillRect(0, 0, 16, 16); }
// soft bevel: light top-left edge, dark bottom-right edge + subtle outline
function bevel(ctx) {
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.moveTo(0.7, 15.3); ctx.lineTo(0.7, 0.7); ctx.lineTo(15.3, 0.7); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.moveTo(15.3, 0.7); ctx.lineTo(15.3, 15.3); ctx.lineTo(0.7, 15.3); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, 15, 15);
}
function blob(ctx, x, y, r, c, a = 1) { ctx.fillStyle = rgb(c, a); ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, 7); ctx.fill(); }

// --- reusable polished materials ----------------------------------------
function solidP(hex) { const c = hexToRgb(hex); return (ctx) => { fillBase(ctx, c); bevel(ctx); }; }
function stoneP(hex) { const c = hexToRgb(hex); return (ctx) => { fillBase(ctx, c, 14); for (let i = 0; i < 3; i++) blob(ctx, 3 + rnd() * 10, 3 + rnd() * 10, 1.6 + rnd() * 1.6, shade(c, -16), 0.5); bevel(ctx); }; }
function plankP(hex) { const c = hexToRgb(hex); return (ctx) => { for (let r = 0; r < 4; r++) { const g = ctx.createLinearGradient(0, r * 4, 0, r * 4 + 4); g.addColorStop(0, rgb(shade(c, 16))); g.addColorStop(1, rgb(shade(c, -14))); ctx.fillStyle = g; ctx.fillRect(0, r * 4, 16, 4); ctx.fillStyle = rgb(shade(c, -45), 0.6); ctx.fillRect(0, r * 4 + 3.5, 16, 0.8); } bevel(ctx); }; }
function brickP(hex, mortar = '#c7ccd2') { const c = hexToRgb(hex); return (ctx) => { ctx.fillStyle = mortar; ctx.fillRect(0, 0, 16, 16); for (let row = 0; row < 4; row++) { const y = row * 4, off = (row % 2) * 4; for (let bx = -off; bx < 16; bx += 8) { const g = ctx.createLinearGradient(0, y, 0, y + 4); g.addColorStop(0, rgb(shade(c, 14))); g.addColorStop(1, rgb(shade(c, -14))); ctx.fillStyle = g; roundRect(ctx, bx + 1, y + 1, 6, 3, 1); ctx.fill(); } } bevel(ctx); }; }
function gemP(hex) { const c = hexToRgb(hex); return (ctx) => { fillBase(ctx, c, 10); ctx.fillStyle = rgb(shade(c, 60), 0.9); ctx.beginPath(); ctx.moveTo(8, 2.5); ctx.lineTo(12.5, 7); ctx.lineTo(8, 11); ctx.lineTo(3.5, 7); ctx.closePath(); ctx.fill(); ctx.fillStyle = rgb([255, 255, 255], 0.75); ctx.beginPath(); ctx.moveTo(8, 2.5); ctx.lineTo(10, 6); ctx.lineTo(6, 6); ctx.closePath(); ctx.fill(); bevel(ctx); }; }
function oreP(gemHex) { const g = hexToRgb(gemHex); return (ctx) => { DRAW.stone(ctx); for (let i = 0; i < 4; i++) { const x = 3 + rnd() * 10, y = 3 + rnd() * 10; blob(ctx, x, y, 1.8, g, 1); ctx.fillStyle = rgb(shade(g, 70), 0.9); ctx.beginPath(); ctx.arc(x - 0.5, y - 0.5, 0.7, 0, 7); ctx.fill(); } bevel(ctx); }; }
function glassP(hex) { const c = hexToRgb(hex); return (ctx) => { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = rgb(c, 0.26); ctx.fillRect(0, 0, 16, 16); ctx.strokeStyle = rgb(c, 0.9); ctx.lineWidth = 1.4; ctx.strokeRect(1, 1, 14, 14); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(3, 11); ctx.lineTo(9, 4); ctx.stroke(); }; }
function glowP(hex) { const c = hexToRgb(hex); return (ctx) => { fillBase(ctx, shade(c, -30), 6); const g = ctx.createRadialGradient(8, 8, 1, 8, 8, 9); g.addColorStop(0, rgb(shade(c, 60))); g.addColorStop(1, rgb(c, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16); bevel(ctx); }; }

function roundRect(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// --- hand-authored block tiles (polished) --------------------------------
const DRAW = {
  dirt(ctx) { const c = hexToRgb('#8a5a34'); fillBase(ctx, c, 16); for (let i = 0; i < 3; i++) blob(ctx, 3 + rnd() * 10, 4 + rnd() * 9, 1.4 + rnd(), shade(c, -22), 0.5); bevel(ctx); },
  grass_top(ctx) { const c = hexToRgb('#5aa64c'); fillBase(ctx, c, 14); ctx.strokeStyle = rgb(shade(c, -26), 0.5); ctx.lineWidth = 0.8; for (let i = 0; i < 5; i++) { const x = 2 + i * 3; ctx.beginPath(); ctx.moveTo(x, 13); ctx.quadraticCurveTo(x + 1, 9, x + 0.5, 6); ctx.stroke(); } bevel(ctx); },
  grass_side(ctx) { const d = hexToRgb('#8a5a34'); fillBase(ctx, d, 16); const g = ctx.createLinearGradient(0, 0, 0, 7); g.addColorStop(0, '#6cc257'); g.addColorStop(1, '#4e9a42'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(16, 0); ctx.lineTo(16, 5); ctx.quadraticCurveTo(12, 7, 8, 5.5); ctx.quadraticCurveTo(4, 4, 0, 6); ctx.closePath(); ctx.fill(); bevel(ctx); },
  stone: stoneP('#8a8a90'),
  cobble(ctx) { const c = hexToRgb('#7e7e86'); fillBase(ctx, c, 8); for (let i = 0; i < 5; i++) { const x = 3 + (i % 3) * 5, y = 3 + ((i / 3) | 0) * 6; ctx.fillStyle = rgb(shade(c, 10 - rnd() * 24)); roundRect(ctx, x - 2.2, y - 2.2, 4.4, 4.4, 1.6); ctx.fill(); } bevel(ctx); },
  log_top(ctx) { const c = hexToRgb('#a8805a'); fillBase(ctx, c, 10); ctx.strokeStyle = rgb(shade(c, -26), 0.7); ctx.lineWidth = 1; for (let r = 5.5; r > 1; r -= 2.2) { ctx.beginPath(); ctx.ellipse(8, 8, r, r * 0.9, 0, 0, 7); ctx.stroke(); } bevel(ctx); },
  log_side(ctx) { const c = hexToRgb('#7a583a'); const g = ctx.createLinearGradient(0, 0, 16, 0); g.addColorStop(0, rgb(shade(c, -14))); g.addColorStop(0.5, rgb(shade(c, 16))); g.addColorStop(1, rgb(shade(c, -14))); ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16); ctx.strokeStyle = rgb(shade(c, -28), 0.5); ctx.lineWidth = 0.8; for (const x of [4, 8.5, 12]) { ctx.beginPath(); ctx.moveTo(x, 1); ctx.lineTo(x + 0.6, 15); ctx.stroke(); } bevel(ctx); },
  planks: plankP('#bb8a4c'),
  leaves(ctx) { const c = hexToRgb('#3f8f3f'); fillBase(ctx, c, 10); for (let i = 0; i < 6; i++) blob(ctx, 2 + rnd() * 12, 2 + rnd() * 12, 2 + rnd() * 1.5, shade(c, rnd() > 0.5 ? 24 : -20), 0.7); bevel(ctx); },
  sand(ctx) { const c = hexToRgb('#e2d29a'); fillBase(ctx, c, 10); for (let i = 0; i < 4; i++) blob(ctx, 3 + rnd() * 10, 4 + rnd() * 9, 0.8, shade(c, -22), 0.5); bevel(ctx); },
  brick: brickP('#b24b3a'),
  stonebrick: brickP('#8a8a90', '#5c5c64'),
  snow: solidP('#eef2fa'),
  gold(ctx) { const c = hexToRgb('#e2be46'); fillBase(ctx, c, 14); ctx.fillStyle = rgb([255, 245, 190], 0.8); for (let i = 0; i < 3; i++) { const x = 4 + rnd() * 8, y = 4 + rnd() * 8; ctx.fillRect(x, y, 1.4, 1.4); } bevel(ctx); },
  lamp(ctx) { const c = hexToRgb('#f0c460'); fillBase(ctx, shade(c, -20), 6); const g = ctx.createRadialGradient(8, 8, 1, 8, 8, 8); g.addColorStop(0, '#fff6cf'); g.addColorStop(1, rgb(c, 0.1)); ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16); bevel(ctx); },
  water(ctx) { const g = ctx.createLinearGradient(0, 0, 0, 16); g.addColorStop(0, 'rgba(96,160,235,0.72)'); g.addColorStop(1, 'rgba(50,110,205,0.72)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16); ctx.strokeStyle = 'rgba(200,230,255,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 5); ctx.quadraticCurveTo(4, 3, 8, 5); ctx.quadraticCurveTo(12, 7, 16, 5); ctx.stroke(); },
  bedrock(ctx) { const c = hexToRgb('#44444a'); fillBase(ctx, c, 10); for (let i = 0; i < 5; i++) blob(ctx, 2 + rnd() * 12, 2 + rnd() * 12, 1.4 + rnd() * 1.4, shade(c, rnd() > 0.5 ? 18 : -18), 0.6); bevel(ctx); },
  lava(ctx) { const g = ctx.createLinearGradient(0, 0, 0, 16); g.addColorStop(0, '#ffb14a'); g.addColorStop(1, '#d24a1e'); ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16); for (let i = 0; i < 3; i++) blob(ctx, 3 + rnd() * 10, 4 + rnd() * 9, 1.6 + rnd(), [255, 230, 120], 0.8); bevel(ctx); },
  ice(ctx) { const g = ctx.createLinearGradient(0, 0, 0, 16); g.addColorStop(0, 'rgba(200,232,255,0.8)'); g.addColorStop(1, 'rgba(150,200,240,0.7)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 16); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(3, 12); ctx.lineTo(8, 4); ctx.lineTo(12, 10); ctx.stroke(); bevel(ctx); },
  obsidian(ctx) { const c = hexToRgb('#2a2436'); fillBase(ctx, c, 12); ctx.fillStyle = 'rgba(140,110,180,0.45)'; ctx.beginPath(); ctx.moveTo(4, 13); ctx.lineTo(8, 5); ctx.lineTo(10, 9); ctx.lineTo(13, 4); ctx.stroke(); bevel(ctx); },
  mossy(ctx) { DRAW.stone(ctx); const c = hexToRgb('#6a8a52'); for (let i = 0; i < 4; i++) blob(ctx, 2 + rnd() * 12, 2 + rnd() * 12, 1.8 + rnd() * 1.6, shade(c, rnd() > 0.5 ? 10 : -16), 0.6); bevel(ctx); },
  sandstone(ctx) { const c = hexToRgb('#d8c88a'); fillBase(ctx, c, 8); ctx.strokeStyle = rgb(shade(c, -26), 0.5); ctx.lineWidth = 0.8; for (const y of [5, 10]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(16, y); ctx.stroke(); } bevel(ctx); },
  gravel(ctx) { const c = hexToRgb('#8a8278'); fillBase(ctx, c, 10); for (let i = 0; i < 6; i++) { ctx.fillStyle = rgb(shade(c, 12 - rnd() * 28)); const x = 2 + rnd() * 12, y = 2 + rnd() * 12; roundRect(ctx, x - 1.6, y - 1.6, 3.2, 3.2, 1.2); ctx.fill(); } bevel(ctx); },
  iron: solidP('#c8c4b8'),
  diamond: gemP('#5fd8d0'), ruby: gemP('#e0405a'), emerald: gemP('#40c060'),
  wool_red: solidP('#c0392b'), wool_orange: solidP('#e07b26'), wool_yellow: solidP('#e8c838'),
  wool_green: solidP('#4aa83a'), wool_blue: solidP('#3a62c0'), wool_purple: solidP('#8a3ec0'),
  wool_pink: solidP('#e86aa6'), wool_white: solidP('#f0f0f0'), wool_black: solidP('#2a2a2e'),
  bounce(ctx) { const c = hexToRgb('#e85aa0'); fillBase(ctx, c, 12); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(8, 5 + i * 4, 4, Math.PI, 0); ctx.stroke(); } bevel(ctx); },
  gemrock(ctx) { const c = hexToRgb('#5a5a66'); fillBase(ctx, c, 10); const cols = ['#e0405a', '#40c060', '#5a96e6', '#5fd8d0', '#e2be46']; for (let i = 0; i < 5; i++) { const x = 3 + rnd() * 10, y = 3 + rnd() * 10; blob(ctx, x, y, 1.5, hexToRgb(cols[i]), 1); } bevel(ctx); },
  worldlock(ctx) { const c = hexToRgb('#7a7a86'); fillBase(ctx, c, 10); ctx.fillStyle = '#e2be46'; roundRect(ctx, 4, 6, 8, 7, 1.5); ctx.fill(); ctx.strokeStyle = '#b89328'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(8, 6, 3, Math.PI, 0); ctx.stroke(); ctx.fillStyle = '#5a4420'; ctx.beginPath(); ctx.arc(8, 9, 1.1, 0, 7); ctx.fill(); bevel(ctx); },
  door(ctx) { const c = hexToRgb('#9a6a3a'); fillBase(ctx, c, 12); ctx.strokeStyle = rgb(shade(c, -28), 0.8); ctx.lineWidth = 1; roundRect(ctx, 3, 2, 10, 13, 1.5); ctx.stroke(); ctx.beginPath(); ctx.moveTo(3, 8.5); ctx.lineTo(13, 8.5); ctx.stroke(); ctx.fillStyle = '#e2be46'; ctx.beginPath(); ctx.arc(11.5, 9, 1, 0, 7); ctx.fill(); bevel(ctx); },
  sign(ctx) { const c = hexToRgb('#bb8a4c'); fillBase(ctx, c, 12); ctx.fillStyle = rgb(shade(c, -30), 0.5); ctx.fillRect(7, 11, 2, 4); ctx.strokeStyle = 'rgba(70,45,20,0.7)'; ctx.lineWidth = 0.8; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(3, 4 + i * 2.2); ctx.lineTo(13, 4 + i * 2.2); ctx.stroke(); } bevel(ctx); },
  glass: glassP('#bfe6ff'),

  // --- UI-only icons (smooth) ---
  seed(ctx, tint) { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = rgb([120, 86, 46]); ctx.beginPath(); ctx.ellipse(8, 10, 4, 5, 0, 0, 7); ctx.fill(); ctx.fillStyle = rgb(tint || [120, 200, 90]); ctx.beginPath(); ctx.moveTo(8, 6); ctx.quadraticCurveTo(13, 1, 11, 7); ctx.quadraticCurveTo(9, 7, 8, 6); ctx.fill(); ctx.strokeStyle = rgb([70, 140, 60]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(7.5, 3); ctx.lineTo(7.5, 6); ctx.stroke(); },
  gem(ctx) { ctx.clearRect(0, 0, 16, 16); const g = ctx.createLinearGradient(0, 2, 0, 14); g.addColorStop(0, '#9fe8ff'); g.addColorStop(1, '#3f9fd8'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(8, 2); ctx.lineTo(14, 7); ctx.lineTo(8, 14); ctx.lineTo(2, 7); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.moveTo(8, 2); ctx.lineTo(11, 7); ctx.lineTo(5, 7); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#2a7aa8'; ctx.lineWidth = 0.8; ctx.stroke(); },
  tool_wood: pickaxe('#b2864a'), tool_stone: pickaxe('#9a9aa0'), tool_iron: pickaxe('#d8d4c8'), tool_diamond: pickaxe('#5fd8d0'),
  tool_wrench(ctx) { ctx.clearRect(0, 0, 16, 16); ctx.strokeStyle = '#9a9aa0'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(4, 12); ctx.lineTo(11, 5); ctx.stroke(); ctx.fillStyle = '#b0b0b8'; ctx.beginPath(); ctx.arc(12, 4, 2.4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(4, 12, 2.4, 0, 7); ctx.fill(); },
  cos_tophat(ctx) { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = '#1c1c22'; roundRect(ctx, 4, 3, 8, 7, 1); ctx.fill(); ctx.fillRect(2, 10, 12, 2); ctx.fillStyle = '#c84040'; ctx.fillRect(4, 8, 8, 1.5); },
  cos_crown(ctx) { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = '#e6c446'; ctx.beginPath(); ctx.moveTo(3, 12); ctx.lineTo(3, 6); ctx.lineTo(6, 9); ctx.lineTo(8, 4); ctx.lineTo(10, 9); ctx.lineTo(13, 6); ctx.lineTo(13, 12); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#e0405a'; ctx.beginPath(); ctx.arc(8, 10, 1, 0, 7); ctx.fill(); },
  cos_prop(ctx) { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = '#3aa0dc'; roundRect(ctx, 5, 7, 6, 4, 1); ctx.fill(); ctx.fillStyle = '#e65a5a'; ctx.fillRect(2, 5, 5, 1.4); ctx.fillRect(9, 5, 5, 1.4); ctx.fillStyle = '#505058'; ctx.fillRect(7, 3, 2, 3); },
  cos_wings(ctx, t) { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = rgb(t || [240, 240, 250]); ctx.beginPath(); ctx.moveTo(8, 4); ctx.quadraticCurveTo(1, 4, 3, 13); ctx.quadraticCurveTo(6, 9, 8, 11); ctx.fill(); ctx.beginPath(); ctx.moveTo(8, 4); ctx.quadraticCurveTo(15, 4, 13, 13); ctx.quadraticCurveTo(10, 9, 8, 11); ctx.fill(); },
  cos_batwings(ctx) { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = '#3c2846'; ctx.beginPath(); ctx.moveTo(8, 4); ctx.lineTo(1, 6); ctx.lineTo(4, 9); ctx.lineTo(2, 12); ctx.lineTo(8, 10); ctx.fill(); ctx.beginPath(); ctx.moveTo(8, 4); ctx.lineTo(15, 6); ctx.lineTo(12, 9); ctx.lineTo(14, 12); ctx.lineTo(8, 10); ctx.fill(); },
  pack(ctx) { ctx.clearRect(0, 0, 16, 16); const g = ctx.createLinearGradient(0, 5, 0, 14); g.addColorStop(0, '#caa04a'); g.addColorStop(1, '#9a7030'); ctx.fillStyle = g; roundRect(ctx, 2, 5, 12, 9, 1.5); ctx.fill(); ctx.fillStyle = '#e0405a'; ctx.fillRect(7, 3, 2, 11); ctx.fillRect(2, 7, 12, 2); },
  cos_face(ctx, t) { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = rgb(t || [30, 30, 36]); roundRect(ctx, 2, 6, 5, 4, 1); ctx.fill(); roundRect(ctx, 9, 6, 5, 4, 1); ctx.fill(); ctx.fillRect(7, 7, 2, 1); },
  cos_back(ctx, t) { DRAW.cos_wings(ctx, t); },
  cos_hand(ctx, t) { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = '#9a6a3a'; ctx.fillRect(7, 7, 2, 7); ctx.fillStyle = rgb(t || [216, 216, 224]); roundRect(ctx, 6, 2, 4, 6, 1); ctx.fill(); },
  cos_feet(ctx, t) { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = rgb(t || [90, 58, 30]); roundRect(ctx, 4, 4, 6, 8, 1.5); ctx.fill(); roundRect(ctx, 4, 10, 9, 3, 1.5); ctx.fill(); },
  cos_body(ctx, t) { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = rgb(t || [58, 98, 192]); roundRect(ctx, 4, 4, 8, 9, 1.5); ctx.fill(); roundRect(ctx, 2, 4, 3, 5, 1); ctx.fill(); roundRect(ctx, 11, 4, 3, 5, 1); ctx.fill(); },
};

function pickaxe(headHex) {
  return (ctx) => { ctx.clearRect(0, 0, 16, 16); ctx.fillStyle = '#9a6a3a'; roundRect(ctx, 7, 4, 2, 10, 1); ctx.fill(); ctx.fillStyle = headHex; ctx.lineWidth = 0; ctx.beginPath(); ctx.moveTo(2, 5); ctx.quadraticCurveTo(8, 1, 14, 5); ctx.lineTo(14, 3); ctx.quadraticCurveTo(8, -1, 2, 3); ctx.closePath(); ctx.fill(); };
}

// --- gen factory for generated block families ----------------------------
function genDraw(gen) {
  switch (gen.type) {
    case 'sparkle': return gemP(gen.color);
    case 'glow': return glowP(gen.color);
    case 'plank': return plankP(gen.color);
    case 'stone': return stoneP(gen.color);
    case 'brick': return brickP(gen.color);
    case 'ore': return oreP(gen.color);
    case 'glass': return glassP(gen.color);
    case 'solid': default: return solidP(gen.color);
  }
}
for (const b of BLOCKS) { if (!b || !b.gen) continue; for (const f of ['all', 'top', 'bottom', 'side']) { const t = b.tiles[f]; if (t && !DRAW[t]) DRAW[t] = genDraw(b.gen); } }

// locks, main door, fist
function lockTile(bandHex) { const c = hexToRgb(bandHex); return (ctx) => { fillBase(ctx, hexToRgb('#7a7a86'), 8); ctx.fillStyle = rgb(c); roundRect(ctx, 4, 6, 8, 7, 1.5); ctx.fill(); ctx.strokeStyle = rgb(shade(c, -30)); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(8, 6, 3, Math.PI, 0); ctx.stroke(); ctx.fillStyle = '#2a2018'; ctx.beginPath(); ctx.arc(8, 9.5, 1.1, 0, 7); ctx.fill(); bevel(ctx); }; }
DRAW.lock_small = lockTile('#58c66b'); DRAW.lock_big = lockTile('#4a9bff'); DRAW.lock_huge = lockTile('#b070f0');
// Diamond Lock — shiny, exclusive diamond-gem lock with glow + sparkles.
DRAW.diamondlock = (ctx) => {
  const glow = ctx.createRadialGradient(8, 8, 1, 8, 8, 9); glow.addColorStop(0, 'rgba(130,235,255,0.55)'); glow.addColorStop(1, 'rgba(130,235,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 16, 16);
  const g = ctx.createLinearGradient(0, 2, 0, 14); g.addColorStop(0, '#d8f6ff'); g.addColorStop(0.5, '#86d6f0'); g.addColorStop(1, '#3fb0e0');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(8, 1.5); ctx.lineTo(13.5, 7); ctx.lineTo(8, 14.5); ctx.lineTo(2.5, 7); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2a7aa8'; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.moveTo(8, 1.5); ctx.lineTo(10.6, 7); ctx.lineTo(5.4, 7); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(2.5, 7); ctx.lineTo(13.5, 7); ctx.stroke();
  ctx.fillStyle = '#153a52'; ctx.beginPath(); ctx.arc(8, 8, 1, 0, 7); ctx.fill(); ctx.fillRect(7.5, 8, 1, 2.4);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(11, 3.2, 1.3, 1.3); ctx.fillRect(4, 10, 1, 1); ctx.fillRect(10.5, 10.5, 0.9, 0.9);
};
DRAW.maindoor = (ctx) => { ctx.clearRect(0, 0, 16, 16); const g = ctx.createLinearGradient(0, 0, 0, 16); g.addColorStop(0, '#f6f8fc'); g.addColorStop(1, '#d6dae4'); ctx.fillStyle = g; roundRect(ctx, 2, 1, 12, 15, 1.5); ctx.fill(); ctx.strokeStyle = '#6a7080'; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = '#46aa5a'; roundRect(ctx, 3, 3, 10, 4, 1); ctx.fill(); ctx.fillStyle = '#ebfff0'; ctx.font = 'bold 3.3px system-ui'; ctx.textAlign = 'center'; ctx.fillText('EXIT', 8, 6); ctx.textAlign = 'left'; ctx.fillStyle = '#c8a03c'; ctx.beginPath(); ctx.arc(11.5, 10, 1.1, 0, 7); ctx.fill(); };
DRAW.fist = (ctx) => { ctx.clearRect(0, 0, 16, 16); const g = ctx.createRadialGradient(6, 7, 1, 8, 9, 7); g.addColorStop(0, '#f0c8a0'); g.addColorStop(1, '#d09868'); ctx.fillStyle = g; ctx.strokeStyle = '#a0704c'; ctx.lineWidth = 1; roundRect(ctx, 3, 5, 10, 9, 3); ctx.fill(); ctx.stroke(); ctx.strokeStyle = 'rgba(120,80,55,0.6)'; ctx.lineWidth = 0.8; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(5 + i * 2.6, 5.5); ctx.lineTo(5 + i * 2.6, 8); ctx.stroke(); } ctx.fillStyle = '#e0b488'; roundRect(ctx, 1.5, 8, 3, 4, 1.5); ctx.fill(); };

// --- functional / mechanism block textures -------------------------------
function spikesTile(metalHex, baseHex) {
  const m = hexToRgb(metalHex);
  return (ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    ctx.fillStyle = rgb(hexToRgb(baseHex)); ctx.fillRect(0, 13, 16, 3); // base plate
    for (let i = 0; i < 4; i++) {
      const x = 2 + i * 4;
      const g = ctx.createLinearGradient(x, 2, x, 13); g.addColorStop(0, rgb(shade(m, 70))); g.addColorStop(1, rgb(shade(m, -30)));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, 13); ctx.lineTo(x + 2, 2); ctx.lineTo(x + 4, 13); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.moveTo(x + 2, 2); ctx.lineTo(x + 2.6, 7); ctx.lineTo(x + 1.6, 7); ctx.closePath(); ctx.fill();
    }
  };
}
DRAW.spikes = spikesTile('#c0c6d0', '#4a4e58');
DRAW.deathspikes = (ctx) => { spikesTile('#9a3a4a', '#2a1420')(ctx); const gl = ctx.createRadialGradient(8, 8, 1, 8, 8, 9); gl.addColorStop(0, 'rgba(255,60,80,0.45)'); gl.addColorStop(1, 'rgba(255,60,80,0)'); ctx.fillStyle = gl; ctx.fillRect(0, 0, 16, 16); };
DRAW.checkpoint = (ctx) => {
  ctx.clearRect(0, 0, 16, 16);
  ctx.strokeStyle = '#7a8090'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(4, 2); ctx.lineTo(4, 15); ctx.stroke(); // pole
  const g = ctx.createLinearGradient(4, 2, 13, 2); g.addColorStop(0, '#3fd06a'); g.addColorStop(1, '#2aa050');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(4.6, 2.5); ctx.lineTo(13, 4); ctx.lineTo(4.6, 7.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(6, 3.4, 1.4, 1.4); ctx.fillRect(9, 4, 1.4, 1.4);
};
DRAW.platform = (ctx) => {
  ctx.clearRect(0, 0, 16, 16);
  const c = hexToRgb('#b0803a'); const g = ctx.createLinearGradient(0, 0, 0, 6); g.addColorStop(0, rgb(shade(c, 24))); g.addColorStop(1, rgb(shade(c, -18)));
  ctx.fillStyle = g; roundRect(ctx, 0.5, 0.5, 15, 5, 1.5); ctx.fill();
  ctx.strokeStyle = rgb(shade(c, -40), 0.7); ctx.lineWidth = 0.7; for (const x of [4, 8, 12]) { ctx.beginPath(); ctx.moveTo(x, 1); ctx.lineTo(x, 5); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(1, 1, 14, 0.9);
};
DRAW.portal = (ctx) => {
  ctx.clearRect(0, 0, 16, 16);
  const gl = ctx.createRadialGradient(8, 8, 1, 8, 8, 8); gl.addColorStop(0, 'rgba(170,110,255,0.5)'); gl.addColorStop(1, 'rgba(90,40,160,0)');
  ctx.fillStyle = gl; ctx.fillRect(0, 0, 16, 16);
  for (let i = 0; i < 3; i++) { ctx.strokeStyle = `rgba(${200 - i * 40},${150 - i * 30},255,${0.9 - i * 0.22})`; ctx.lineWidth = 1.4 - i * 0.3; ctx.beginPath(); ctx.ellipse(8, 8, 5.5 - i * 1.6, 6.5 - i * 1.8, 0, 0, 7); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(10, 4, 1, 1); ctx.fillRect(5, 11, 0.9, 0.9);
};
DRAW.gate = (ctx) => {
  ctx.clearRect(0, 0, 16, 16);
  ctx.fillStyle = 'rgba(80,200,255,0.16)'; ctx.fillRect(2, 1, 12, 14);
  ctx.strokeStyle = '#7adcff'; ctx.lineWidth = 1.4; ctx.strokeRect(2, 1, 12, 14);
  ctx.fillStyle = '#cfefff'; roundRect(ctx, 6.5, 2.5, 3, 11, 1); ctx.fill(); // center bar
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.7; for (const y of [5, 9]) { ctx.beginPath(); ctx.moveTo(2, y); ctx.lineTo(14, y); ctx.stroke(); }
};

// --- rendering (smooth, any pixel size) ----------------------------------
export function iconCanvas(name, size = 32, tint = null) {
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = true;
  ctx.scale(size / 16, size / 16);
  const d = DRAW[name]; if (d) d(ctx, tint);
  return c;
}
export function tileDataURL(name, size = 32, tint = null) { return iconCanvas(name, size, tint).toDataURL(); }

const _tileCache = new Map();
export function tileCanvas(name, size) { const k = name + '@' + size; let c = _tileCache.get(k); if (c) return c; c = iconCanvas(name, size); _tileCache.set(k, c); return c; }
const _blockCache = new Map();
export function blockCanvas(blockId, size) {
  const k = blockId + '@' + size; let c = _blockCache.get(k); if (c) return c;
  const name = tileForFace(blockId, 'all') || tileForFace(blockId, 'side') || tileForFace(blockId, 'top') || 'dirt';
  c = tileCanvas(name, size); _blockCache.set(k, c); return c;
}

import { getItem, isSeedId, blockIdOfSeed } from '/shared/items.js';
import { BLOCK_COLOR } from '/shared/blocks.js';
function hexToRgbArr(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }

export function itemIconCanvas(id, size = 40) {
  const def = getItem(id);
  if (!def) return iconCanvas('dirt', size);
  if (isSeedId(id)) { const bid = blockIdOfSeed(id); return iconCanvas('seed', size, hexToRgbArr(BLOCK_COLOR[bid] || '#78c85a')); }
  if (def.kind === 'cosmetic') return iconCanvas(def.tile || `cos_${def.slot}`, size, def.color ? hexToRgbArr(def.color) : null);
  if (def.tile) return iconCanvas(def.tile, size);
  return iconCanvas('dirt', size);
}
export function itemIconURL(id, size = 40) { return itemIconCanvas(id, size).toDataURL(); }

// --- shared block cracking overlay ---------------------------------------
// stage 1..4 (grows). Transparent canvas with dark fracture lines, drawn over
// a tile at its pixel size. Cached per stage+size.
const _crackCache = new Map();
export function crackCanvas(stage, size) {
  stage = Math.max(1, Math.min(4, stage | 0));
  const k = stage + '@' + size; let c = _crackCache.get(k); if (c) return c;
  c = document.createElement('canvas'); c.width = size; c.height = size;
  const ctx = c.getContext('2d'); ctx.scale(size / 16, size / 16);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // a central fracture that spawns more branches at higher stages
  const branches = [
    [[8, 8], [8, 1]], [[8, 8], [15, 7]], [[8, 8], [5, 15]],
    [[8, 8], [1, 9]], [[8, 8], [12, 14]], [[8, 8], [13, 2]],
  ];
  const n = Math.min(branches.length, 2 + stage); // more cracks as it breaks
  const w = 0.7 + stage * 0.45;
  for (let i = 0; i < n; i++) {
    const [[ax, ay], [bx, by]] = branches[i];
    const mx = (ax + bx) / 2 + (i % 2 ? 1.2 : -1.2), my = (ay + by) / 2 + (i % 3 ? -1 : 1);
    ctx.strokeStyle = 'rgba(10,8,6,0.85)'; ctx.lineWidth = w + 0.8;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = w * 0.4;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke();
  }
  _crackCache.set(k, c); return c;
}

// --- tiered gem pile (Growtopia-style): colour + size scale with amount ----
const GEM_TIERS = [
  { min: 1,    top: '#b6ecff', bot: '#3fa6e0', n: 1 }, // single blue gem
  { min: 5,    top: '#8fd6ff', bot: '#2f7fe0', n: 1 }, // deeper blue
  { min: 10,   top: '#9cf0b0', bot: '#2fb858', n: 2 }, // green
  { min: 25,   top: '#8ff0e4', bot: '#1fb8a8', n: 2 }, // teal
  { min: 50,   top: '#d6a8ff', bot: '#8a3ce0', n: 3 }, // purple
  { min: 100,  top: '#ff9fb4', bot: '#e23a62', n: 3 }, // red
  { min: 250,  top: '#ffd48a', bot: '#f08a1e', n: 4 }, // orange/gold
  { min: 500,  top: '#ffbfe8', bot: '#f04ab0', n: 4 }, // hot pink
  { min: 1000, top: 'rainbow', bot: 'rainbow', n: 5 }, // rainbow treasure
];
export function gemTier(count) { let t = GEM_TIERS[0], i = 0; for (let k = 0; k < GEM_TIERS.length; k++) if (count >= GEM_TIERS[k].min) { t = GEM_TIERS[k]; i = k; } return { tier: t, idx: i }; }

function faceGem(ctx, cx, cy, r, topHex, botHex, phase) {
  // outer glow
  const gl = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 2.1);
  const glowC = topHex === 'rainbow' ? 'rgba(255,255,255,0.5)' : rgb(hexToRgb(botHex), 0.5);
  gl.addColorStop(0, glowC); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, cy, r * 2.1, 0, 7); ctx.fill();
  // body (hexagonal brilliant-cut)
  let body;
  if (topHex === 'rainbow') {
    body = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    body.addColorStop(0, '#ff6a8a'); body.addColorStop(0.3, '#ffd24a'); body.addColorStop(0.55, '#5ae07a'); body.addColorStop(0.8, '#4ab8ff'); body.addColorStop(1, '#b06af0');
  } else { body = ctx.createLinearGradient(cx, cy - r, cx, cy + r); body.addColorStop(0, topHex); body.addColorStop(1, botHex); }
  const top = cy - r, bot = cy + r * 1.15, hx = r * 0.86, cry = cy - r * 0.3;
  ctx.fillStyle = body; ctx.beginPath();
  ctx.moveTo(cx, top); ctx.lineTo(cx + hx, cry); ctx.lineTo(cx + hx * 0.55, bot); ctx.lineTo(cx - hx * 0.55, bot); ctx.lineTo(cx - hx, cry); ctx.closePath(); ctx.fill();
  // facet lines
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = Math.max(0.5, r * 0.07);
  ctx.beginPath(); ctx.moveTo(cx - hx, cry); ctx.lineTo(cx + hx, cry); // girdle
  ctx.moveTo(cx - hx * 0.4, top + r * 0.25); ctx.lineTo(cx - hx * 0.55, bot);
  ctx.moveTo(cx + hx * 0.4, top + r * 0.25); ctx.lineTo(cx + hx * 0.55, bot);
  ctx.moveTo(cx, cry); ctx.lineTo(cx, bot); ctx.stroke();
  // crown table highlight
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx + hx * 0.4, top + r * 0.3); ctx.lineTo(cx - hx * 0.4, top + r * 0.3); ctx.closePath(); ctx.fill();
  // crisp outline
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(0.6, r * 0.09);
  ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx + hx, cry); ctx.lineTo(cx + hx * 0.55, bot); ctx.lineTo(cx - hx * 0.55, bot); ctx.lineTo(cx - hx, cry); ctx.closePath(); ctx.stroke();
}

const _gemDropCache = new Map();
export function gemDropCanvas(count, baseSize = 28) {
  const { tier, idx } = gemTier(count);
  const k = idx + '@' + baseSize; let c = _gemDropCache.get(k); if (c) return c;
  const px = Math.round(baseSize * (0.9 + idx * 0.1)); // bigger piles render larger
  c = document.createElement('canvas'); c.width = px; c.height = px;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = true;
  const U = px / 16; ctx.scale(U, U);
  const r = 4.1 + idx * 0.25;
  // a little cluster for higher tiers; single centered gem for low tiers
  const spots = [[8, 9]];
  if (tier.n >= 2) { spots.push([5.4, 10.5]); }
  if (tier.n >= 3) { spots.push([10.6, 10.5]); }
  if (tier.n >= 4) { spots.push([8, 6.2]); }
  if (tier.n >= 5) { spots.push([6.2, 7], [9.8, 7]); }
  // draw back-to-front (lower y first)
  spots.sort((a, b) => a[1] - b[1]);
  for (let i = 0; i < spots.length; i++) {
    const [gx, gy] = spots[i]; const rr = r * (i === spots.length - 1 ? 1 : 0.82);
    faceGem(ctx, gx, gy, rr, tier.top, tier.bot, i);
  }
  _gemDropCache.set(k, c); return c;
}
