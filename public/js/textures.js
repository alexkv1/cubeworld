// Turns the art in /js/art into cached canvases. The exports that ui.js,
// entities.js and world.js already use keep their names and arguments.
import { BLOCK_COLOR, getBlockDef, tileForFace } from '/shared/blocks.js';
import { getItem, isSeedId, blockIdOfSeed } from '/shared/items.js';
import { U, LONE, LIGHT, rng, hashStr, glow, spark } from '/js/art/core.js';
import { paintBlock, joinKey, ANIM, OBJECTS, TALL, ART } from '/js/art/blocks.js';
import { ICONS, cutGem, crack, tree, dropFrame } from '/js/art/items.js';
import { wearableIcon } from '/js/art/wearables.js';
import '/js/art/extras.js'; // adds machines, hand items and dialog icons
import '/js/art/pets.js';
import '/js/art/wands.js'; // event wands
import '/js/art/wild.js'; // adds what the wilderness is made of
import '/js/art/grown.js'; // and what only splicing gives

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
  else { const all = name.includes('leaves') || name === 'cloud' || name === 'ice', k = all ? 0.8 : TALL.has(name) ? 0.8 : 0.92, y = all ? 16 : TALL.has(name) ? 30.6 : 16, y0 = TALL.has(name) && !all ? 32 : 16; ctx.translate(16, y); ctx.scale(k, k); ctx.translate(-16, -y0); LIGHT.k = 0.62; paintBlock(ctx, ART[name] ? name : 'dirt', LONE, rng(hashStr(name) + 3), 0.22); LIGHT.k = 1; }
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
  if (d.slot === 'pet') return iconCanvas(d.tile, size, d.color);
  if (d.kind === 'cosmetic') { const c = make(size); wearableIcon(c.getContext('2d'), d, size, t); return c; }
  if (d.kind === 'pack') return iconCanvas('pack', size, id);
  if (d.kind === 'block') return iconCanvas(nameOf(d.blockId), size);
  return iconCanvas(d.tile || 'dirt', size, d.color);
}
// drawn at twice the size it is shown, so icons stay sharp on dense screens
const _url = new Map();
export function itemIconURL(id, size = 40) { const k = id + '@' + size; let u = _url.get(k); if (!u) { u = itemIconCanvas(id, size * 2).toDataURL(); _url.set(k, u); } return u; }

// --- world tiles --------------------------------------------------------------
// A sprite covers its tile plus half a tile on every side, leaving room for
// grass blades, glows and drips.
// Sprites share sheets: with a canvas each there were thousands, and the game
// stopped for 40 ms every few seconds while the browser cleaned them up.
const _sprites = new Map(), SPRITE_BYTES = 96e6; // the oldest sheet goes when the limit is reached
const SHEET = 4;    // sprites per side; a small sheet is quick to duplicate, see paintTiles() in world.js
const _sheets = []; // { canvas, ctx, T, moving, keys }, oldest first
// Animated tiles are copied every frame, so they have sheets of their own that
// digging, with its new sprites of still tiles, leaves alone.
function sheetFor(T, moving) {
  let s = _sheets.findLast((o) => o.T === T && o.moving === moving); if (s && s.keys.length < SHEET * SHEET) return s;
  const canvas = make(T * 2 * SHEET); s = { canvas, ctx: canvas.getContext('2d'), T, moving, keys: [] }; _sheets.push(s);
  let bytes = 0; for (const o of _sheets) bytes += o.canvas.width ** 2 * 4;
  while (bytes > SPRITE_BYTES && _sheets.length > 1) { const old = _sheets.shift(); bytes -= old.canvas.width ** 2 * 4; for (const k of old.keys) _sprites.delete(k); }
  return s;
}
function code(e) { return e.n * 27 + e.e * 9 + e.s * 3 + e.w + e.nw * 81 + e.ne * 243 + e.se * 729 + e.sw * 2187; }
export function tileSprite(name, T, e, variant, frame, back) {
  const k = `${name}|${T}|${code(e)}|${variant}|${frame}|${back || 0}`; let c = _sprites.get(k); if (c) return c;
  const sheet = sheetFor(T, ANIM.has(name)), ctx = sheet.ctx, n = sheet.keys.push(k) - 1, size = T * 2;
  c = { canvas: sheet.canvas, x: n % SHEET * size, y: Math.floor(n / SHEET) * size, size };
  ctx.save(); ctx.beginPath(); ctx.rect(c.x, c.y, size, size); ctx.clip();
  ctx.translate(c.x + T / 2, c.y + T / 2); ctx.scale(T / U, T / U);
  paintBlock(ctx, name, e, rng(hashStr(name) + variant * 7919), frame / FRAMES);
  if (back) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = `rgba(22,28,66,${back})`; ctx.fillRect(-U, -U, U * 3, U * 3); }
  ctx.restore();
  _sprites.set(k, c); return c;
}
export function drawSprite(ctx, s, x, y, size = s.size) { ctx.drawImage(s.canvas, s.x, s.y, s.size, s.size, x, y, size, size); }

// What does a block see on one side? 0 air, 1 another block, 2 its own kind.
function side(key, id) { if (!id) return 0; const n = nameOf(id), b = getBlockDef(id); if (key && joinKey(n) === key) return 2; return b.opaque && b.solid ? 1 : 0; }
export function edgesAt(get, x, y, id) {
  const key = joinKey(nameOf(id)), s = (dx, dy) => side(key, get(x + dx, y + dy));
  const log = nameOf(id).startsWith('log') && nameOf(get(x, y - 1)).startsWith('leaves'); // no cut end under a treetop
  const up = log ? 1 : s(0, -1), right = s(1, 0), down = s(0, 1), left = s(-1, 0);
  // a corner only shows between two sides that join, see body() in art/core.js; leaving it out elsewhere saves drawing the same sprite twice
  const d = (a, b, dx, dy) => (a === 2 && b === 2 ? s(dx, dy) : 0);
  return { n: up, e: right, s: down, w: left, nw: d(up, left, -1, -1), ne: d(up, right, 1, -1), se: d(down, right, 1, 1), sw: d(down, left, -1, 1) };
}
function cellHash(x, y) { let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 1274126, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
// Screen pixels per canvas unit. Set it to the canvas scale to keep sprites sharp.
let res = 1; export function setTileScale(s) { if (s !== res) { res = s; _tree.clear(); _drop.clear(); _label.clear(); } }
export function isAnimated(id) { return ANIM.has(nameOf(id)); }
// A solid square that joins its neighbours without gaps.
export function fillsTile(id) { const b = getBlockDef(id); return !!(b && b.opaque && b.solid && !OBJECTS.has(nameOf(id))); }
// T is in canvas pixels: tiles are painted into chunks at screen resolution.
export function drawTile(ctx, get, x, y, id, sx, sy, T, back) { drawSprite(ctx, warmTile(get, x, y, id, T, back), sx - T / 2, sy - T / 2); }
// The sprite for a tile that stands still, drawn now if it is new.
// How much darker a block is in the background: plants keep their colours. `back` can also be that number.
const shadeOf = (id) => (getBlockDef(id).plant ? 0.1 : 0.52);
export function warmTile(get, x, y, id, T, back) { return tileSprite(nameOf(id), T, edgesAt(get, x, y, id), cellHash(x, y) % VARIANTS, 0, back === true ? shadeOf(id) : back || 0); }
// An animated tile, with its frames looked up once and then kept.
export function animatedTile(get, x, y, id, T) {
  const name = nameOf(id), v = cellHash(x, y), e = edgesAt(get, x, y, id), frames = [];
  const flow = name === 'water' || name === 'lava' || name.startsWith('glow_');
  const phase = flow ? 0 : name.startsWith('grass') || name === 'leaves' ? -x * 0.08 : (v % 97) / 97;
  return { x, y, frame: (time) => Math.floor(((time / LOOP + phase) % 1 + 1) % 1 * FRAMES), sprite: (f) => frames[f] ??= tileSprite(name, T, e, v % VARIANTS, f, false) };
}
// Soft shadow the foreground casts on the wall behind it.
export function wallShade(ctx, get, x, y, sx, sy, T) {
  const o = (dx, dy) => { const b = getBlockDef(get(x + dx, y + dy)); return b && b.opaque; };
  if (o(0, -1)) { const g = ctx.createLinearGradient(0, sy, 0, sy + T * 0.42); g.addColorStop(0, 'rgba(12,10,40,0.42)'); g.addColorStop(1, 'rgba(12,10,40,0)'); ctx.fillStyle = g; ctx.fillRect(sx, sy, T, T * 0.42); }
  if (o(-1, 0)) { const g = ctx.createLinearGradient(sx, 0, sx + T * 0.3, 0); g.addColorStop(0, 'rgba(12,10,40,0.34)'); g.addColorStop(1, 'rgba(12,10,40,0)'); ctx.fillStyle = g; ctx.fillRect(sx, sy, T * 0.3, T); }
}

// --- trees, cracks, gems --------------------------------------------------------
// Drawn once per kind, stage and sway frame, then reused by every tree like it.
const _tree = new Map(), SWAY = 24, SWAY_LOOP = Math.PI * 2 / 1.5, TREE_W = 2, TREE_H = 2.1;
export function drawTree(ctx, sx, sy, T, blockId, stage, time, bob) {
  const f = Math.floor((((time + bob / 1.5) / SWAY_LOOP) % 1 + 1) % 1 * SWAY), k = `${blockId}|${stage}|${f}|${T}`; let c = _tree.get(k);
  if (!c) {
    if (_tree.size > 400) _tree.clear();
    c = make(Math.ceil(T * TREE_W * res), Math.ceil(T * TREE_H * res)); const x = c.getContext('2d'); x.scale(res, res); x.translate(T * TREE_W / 2, T * (TREE_H - 0.1)); x.scale(T / 100, T / 100);
    tree(x, BLOCK_COLOR[blockId] || '#5aa046', stage, f / SWAY * SWAY_LOOP, 0, (q, s) => q.drawImage(blockCanvas(blockId, 48), -s / 2, -s / 2, s, s));
    _tree.set(k, c);
  }
  ctx.drawImage(c, snap(sx - T * TREE_W / 2), snap(sy - T * (TREE_H - 0.1)), c.width / res, c.height / res);
}
const snap = (v) => Math.round(v * res) / res;

// A dropped item on its tray, centred on x, y.
const _drop = new Map();
export function drawDrop(ctx, x, y, s, item, accent) {
  const k = item + '@' + s; let c = _drop.get(k);
  if (!c) {
    if (_drop.size > 300) _drop.clear();
    const w = s + 4, i = s * 0.62; c = make(Math.ceil(w * res)); const q = c.getContext('2d'); q.scale(res, res);
    dropFrame(q, w / 2, w / 2, s, accent); q.drawImage(itemIconCanvas(item, Math.max(80, Math.ceil(i * res))), w / 2 - i / 2, w / 2 - i / 2, i, i); _drop.set(k, c);
  }
  ctx.drawImage(c, snap(x - s / 2 - 2), snap(y - s / 2 - 2), c.width / res, c.height / res);
}

// Short text that is shown for many frames: names and stack counts. `paint` gets
// a context whose origin is the middle of the text's baseline.
const _label = new Map();
export function drawLabel(ctx, x, y, font, text, style, pad, paint) {
  const k = `${style}|${text}`; let c = _label.get(k);
  if (!c) {
    if (_label.size > 400) _label.clear();
    ctx.font = font; const tw = ctx.measureText(text).width, w = Math.ceil(tw) + pad * 2; c = make(Math.ceil(w * res), Math.ceil(32 * res)); c.w = w;
    const q = c.getContext('2d'); q.scale(res, res); q.translate(w / 2, 22); q.font = font; q.textAlign = 'center'; paint(q, tw); _label.set(k, c);
  }
  ctx.drawImage(c, snap(x - c.w / 2), snap(y - 22), c.width / res, c.height / res);
}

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
  const { tier, idx } = gemTier(count), k = idx + '@' + baseSize + '@' + res; let c = _gem.get(k); if (c) return c;
  const px = Math.round(baseSize * (0.95 + idx * 0.1)); c = make(Math.round(px * res)); c.size = px; const ctx = c.getContext('2d'); ctx.scale(px * res / U, px * res / U);
  glow(ctx, 16, 17, 16, tier.top === 'rainbow' ? '#ff9ade' : tier.bot, 0.5);
  const S = [[[16, 16, 0.95]], [[10.6, 18, 0.66], [20.4, 15.6, 0.82]], [[9, 19, 0.62], [23, 19, 0.62], [16, 14.6, 0.82]], [[16, 9.6, 0.6], [8, 18, 0.6], [24, 18, 0.6], [16, 20, 0.78]], [[9.6, 11, 0.56], [22.4, 11, 0.56], [7.4, 21, 0.56], [24.6, 21, 0.56], [16, 17, 0.84]]][tier.n - 1];
  for (const [x, y, s] of S) cutGem(ctx, x, y, s, tier.top, tier.bot); const L = S[S.length - 1]; spark(ctx, L[0] - 5, L[1] - 6, 5);
  _gem.set(k, c); return c;
}
