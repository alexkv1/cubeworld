// Turns the art in /js/art into cached canvases. The exports that ui.js,
// entities.js and world.js already use keep their names and arguments.
import { BLOCK_COLOR, getBlockDef, tileForFace } from '/shared/blocks.js';
import { getItem, isSeedId, blockIdOfSeed } from '/shared/items.js';
import { U, LONE, LIGHT, rng, hashStr, glow, spark } from '/js/art/core.js';
import { paintBlock, joinKey, ANIM, TALL, ART } from '/js/art/blocks.js';
import { ICONS, cutGem, crack, tree, dropFrame } from '/js/art/items.js';
import { wearableIcon } from '/js/art/wearables.js';

export const TILE = 16;
export { dropFrame };
export const FRAMES = 12, LOOP = 2.4; // idle animations: 12 frames over 2.4 s
const VARIANTS = 12;

function make(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const nameOf = (id) => tileForFace(id, 'side') || tileForFace(id, 'all') || 'dirt';

// --- icons ------------------------------------------------------------------
export function iconCanvas(name, size = 32, tint = null) {
  const c = make(size), ctx = c.getContext('2d'); ctx.scale(size / U, size / U); ctx.save();
  if (ICONS[name]) { ctx.translate(16, 16); ctx.scale(0.92, 0.92); ctx.translate(-16, -16); ICONS[name](ctx, tint); }
  else { const all = name === 'leaves' || name === 'cloud' || name === 'ice', k = all ? 0.8 : TALL.has(name) ? 0.8 : 0.92, y = all ? 16 : TALL.has(name) ? 30.6 : 16, y0 = TALL.has(name) && !all ? 32 : 16; ctx.translate(16, y); ctx.scale(k, k); ctx.translate(-16, -y0); LIGHT.k = 0.62; paintBlock(ctx, ART[name] ? name : 'dirt', LONE, rng(hashStr(name) + 3), 0.22); LIGHT.k = 1; }
  ctx.restore(); return c;
}
export function tileDataURL(name, size = 32, tint = null) { return iconCanvas(name, size, tint).toDataURL(); }
const _icon = new Map();
export function tileCanvas(name, size) { const k = name + '@' + size; let c = _icon.get(k); if (!c) { c = iconCanvas(name, size); _icon.set(k, c); } return c; }
export function blockCanvas(blockId, size) { return tileCanvas(nameOf(blockId), size); }

export function itemIconCanvas(id, size = 40, t) {
  const d = getItem(id);
  if (!d) return iconCanvas('dirt', size);
  if (isSeedId(id)) return iconCanvas('seed', size, BLOCK_COLOR[blockIdOfSeed(id)]);
  if (d.kind === 'cosmetic') { const c = make(size); wearableIcon(c.getContext('2d'), d, size, t); return c; }
  if (d.kind === 'pack') return iconCanvas('pack', size, id);
  if (d.kind === 'block') return iconCanvas(nameOf(d.blockId), size);
  return iconCanvas(d.tile || 'dirt', size);
}
// drawn at twice the size it is shown, so icons stay sharp on dense screens
const _url = new Map();
export function itemIconURL(id, size = 40) { const k = id + '@' + size; let u = _url.get(k); if (!u) { u = itemIconCanvas(id, size * 2).toDataURL(); _url.set(k, u); } return u; }

// --- world tiles --------------------------------------------------------------
// A sprite covers its tile plus half a tile on every side, leaving room for
// grass blades, glows and drips.
const _sprites = new Map();
function code(e) { return e.n * 27 + e.e * 9 + e.s * 3 + e.w + e.nw * 81 + e.ne * 243 + e.se * 729 + e.sw * 2187; }
export function tileSprite(name, T, e, variant, frame, back) {
  const k = `${name}|${T}|${code(e)}|${variant}|${frame}|${back ? 1 : 0}`; let c = _sprites.get(k); if (c) return c;
  if (_sprites.size > 9000) _sprites.clear();
  c = make(T * 2); const ctx = c.getContext('2d'); ctx.translate(T / 2, T / 2); ctx.scale(T / U, T / U);
  paintBlock(ctx, name, e, rng(hashStr(name) + variant * 7919), frame / FRAMES);
  if (back) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(22,28,66,0.52)'; ctx.fillRect(-U, -U, U * 3, U * 3); }
  _sprites.set(k, c); return c;
}

// What does a block see on one side? 0 air, 1 another block, 2 its own kind.
function side(key, id) { if (!id) return 0; const n = nameOf(id), b = getBlockDef(id); if (key && joinKey(n) === key) return 2; return b.opaque && b.solid ? 1 : 0; }
export function edgesAt(get, x, y, id) {
  const key = joinKey(nameOf(id)), s = (dx, dy) => side(key, get(x + dx, y + dy)), d = s;
  const log = nameOf(id).startsWith('log') && get(x, y - 1) === 7; // no cut end under a treetop
  return { n: log ? 1 : s(0, -1), e: s(1, 0), s: s(0, 1), w: s(-1, 0), nw: d(-1, -1), ne: d(1, -1), se: d(1, 1), sw: d(-1, 1) };
}
function cellHash(x, y) { let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 1274126, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
// Screen pixels per canvas unit. Set it to the canvas scale to keep tiles sharp.
let res = 1; export function setTileScale(s) { res = s; }
export function drawTile(ctx, get, x, y, id, sx, sy, T, time, back) {
  const name = nameOf(id), v = cellHash(x, y);
  const flow = name === 'water' || name === 'lava' || name.startsWith('glow_');
  const fr = ANIM.has(name) && !back ? Math.floor(((time / LOOP + (flow ? 0 : name.startsWith('grass') || name === 'leaves' ? -x * 0.08 : (v % 97) / 97)) % 1 + 1) % 1 * FRAMES) : 0;
  ctx.drawImage(tileSprite(name, T * res, edgesAt(get, x, y, id), v % VARIANTS, fr, back), sx - T / 2, sy - T / 2, T * 2, T * 2);
}
// Soft shadow the foreground casts on the wall behind it.
export function wallShade(ctx, get, x, y, sx, sy, T) {
  const o = (dx, dy) => { const b = getBlockDef(get(x + dx, y + dy)); return b && b.opaque; };
  if (o(0, -1)) { const g = ctx.createLinearGradient(0, sy, 0, sy + T * 0.42); g.addColorStop(0, 'rgba(12,10,40,0.42)'); g.addColorStop(1, 'rgba(12,10,40,0)'); ctx.fillStyle = g; ctx.fillRect(sx, sy, T, T * 0.42); }
  if (o(-1, 0)) { const g = ctx.createLinearGradient(sx, 0, sx + T * 0.3, 0); g.addColorStop(0, 'rgba(12,10,40,0.34)'); g.addColorStop(1, 'rgba(12,10,40,0)'); ctx.fillStyle = g; ctx.fillRect(sx, sy, T * 0.3, T); }
}

// --- trees, cracks, gems --------------------------------------------------------
export function drawTree(ctx, sx, sy, T, blockId, stage, time, bob) { ctx.save(); ctx.translate(sx, sy); ctx.scale(T / 100, T / 100); tree(ctx, BLOCK_COLOR[blockId] || '#5aa046', stage, time, bob, (c, s) => c.drawImage(blockCanvas(blockId, 48), -s / 2, -s / 2, s, s)); ctx.restore(); }

const _crack = new Map();
export function crackCanvas(stage, size) { stage = Math.max(1, Math.min(4, stage | 0)); const k = stage + '@' + size; let c = _crack.get(k); if (c) return c; c = make(size); const ctx = c.getContext('2d'); ctx.scale(size / U, size / U); crack(ctx, stage); _crack.set(k, c); return c; }

const GEM_TIERS = [
  { min: 1, top: '#a4ecff', bot: '#2f9fe6', n: 1 }, { min: 5, top: '#8fc8ff', bot: '#2a68ea', n: 1 }, { min: 10, top: '#9cf5a8', bot: '#1fb850', n: 2 },
  { min: 25, top: '#86f5e4', bot: '#12b3a4', n: 2 }, { min: 50, top: '#dba8ff', bot: '#8a35ea', n: 3 }, { min: 100, top: '#ff9fb4', bot: '#ea2a58', n: 3 },
  { min: 250, top: '#ffe08a', bot: '#f58a12', n: 4 }, { min: 500, top: '#ffb8ea', bot: '#f53ab0', n: 4 }, { min: 1000, top: 'rainbow', bot: 'rainbow', n: 5 },
];
export function gemTier(count) { let i = 0; for (let k = 0; k < GEM_TIERS.length; k++) if (count >= GEM_TIERS[k].min) i = k; return { tier: GEM_TIERS[i], idx: i }; }
const _gem = new Map();
export function gemDropCanvas(count, baseSize = 28) {
  const { tier, idx } = gemTier(count), k = idx + '@' + baseSize; let c = _gem.get(k); if (c) return c;
  const px = Math.round(baseSize * (0.95 + idx * 0.1)); c = make(px); const ctx = c.getContext('2d'); ctx.scale(px / U, px / U);
  glow(ctx, 16, 17, 16, tier.top === 'rainbow' ? '#ff9ade' : tier.bot, 0.5);
  const S = [[[16, 16, 0.95]], [[10.6, 18, 0.66], [20.4, 15.6, 0.82]], [[9, 19, 0.62], [23, 19, 0.62], [16, 14.6, 0.82]], [[16, 9.6, 0.6], [8, 18, 0.6], [24, 18, 0.6], [16, 20, 0.78]], [[9.6, 11, 0.56], [22.4, 11, 0.56], [7.4, 21, 0.56], [24.6, 21, 0.56], [16, 17, 0.84]]][tier.n - 1];
  for (const [x, y, s] of S) cutGem(ctx, x, y, s, tier.top, tier.bot); const L = S[S.length - 1]; spark(ctx, L[0] - 5, L[1] - 6, 5);
  _gem.set(k, c); return c;
}
