// Client 2D tile world: foreground + background layers, decoded from the
// server. Tiles are painted into 8x8 chunk canvases that are kept between
// frames, so a frame only copies a few images. When a block changes, only the
// few tiles around it are painted again. Animated tiles are left out and drawn on top.
import { drawSprite, warmTile, animatedTile, wallShade, crackCanvas, isAnimated, fillsTile, FRAMES } from '/js/textures.js';
import { isOpaque, getBlockDef } from '/shared/blocks.js';
import { surfaceAt, earthAt } from '/shared/terrain.js';

// The Open World is endless and arrives in columns, 32 tiles wide, as the player
// walks. `columns` holds those we have; it is null in every other world.
const COL = 32;

const CHUNK = 8;               // tiles per side
const ROWS = 1024;             // more than there are rows of chunks, for their numbers
const MANY = 8;                // more changes than this in one chunk: paint all of it
const RESIZE_MS = 6;           // and for painting them again after zooming; until then they are stretched
const PREPAINT_MS = 3;         // time per frame for painting chunks before they scroll into view

function decodeB64(b64) {
  const bin = atob(b64 || '');
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}

// [count, tile] pairs, see pack() in server/openworld.js
function unpack(b64, size) {
  const b = decodeB64(b64), a = new Uint8Array(size); let at = 0;
  for (let i = 0; i + 1 < b.length; i += 2) { a.fill(b[i + 1], at, at + b[i]); at += b[i]; }
  return a;
}

export class ClientWorld {
  constructor() {
    this.w = 0; this.h = 0; this.minX = 0; this.maxX = 0; this.columns = null;
    this.fg = new Uint8Array(0);
    this.bg = new Uint8Array(0);
    this.owner = null; this.isPublic = true;
    this.access = []; this.doors = {}; this.signs = {};
    this.cracks = new Map(); // "x,y,layer" -> { stage, frac }
    this.chunks = new Map();  // chunk index -> { cx, cy, canvas, tile, dirty, changed: [[x, y]], animated, covered, seen }
    this.pool = [];           // canvases of dropped chunks, reused
    this.frame = 0;
    this.skyRows = 0;         // screen height, in canvas units, where sky can show through
  }
  idx(x, y) { return x + y * this.w; }
  inBounds(x, y) { return y >= 0 && y < this.h && (this.columns ? this.columns.has(x >> 5) : x >= 0 && x < this.w); }
  // Has the server sent this part of the world yet?
  has(x) { return !this.columns || this.columns.has(x >> 5); }
  get(x, y, layer = 'fg') {
    if (this.columns) { const c = y >= 0 && y < this.h && this.columns.get(x >> 5); return c ? c[layer][(x & 31) + y * COL] : 0; }
    return this.inBounds(x, y) ? this[layer][this.idx(x, y)] : 0;
  }
  // The natural wall of the wilderness, and whether it is what stands here.
  earthAt(x, y) { return this.columns ? earthAt(x, y) : 0; }
  isEarth(x, y) { const wall = this.earthAt(x, y); return wall !== 0 && this.get(x, y, 'bg') === wall; }
  set(x, y, type, layer = 'fg') {
    if (layer === 'bg' && !type) type = this.earthAt(x, y); // like the server does
    if (this.columns) {
      const c = y >= 0 && y < this.h && this.columns.get(x >> 5), i = (x & 31) + y * COL;
      if (!c || c[layer][i] === type) return;
      c[layer][i] = type;
    } else {
      if (!this.inBounds(x, y) || this[layer][this.idx(x, y)] === type) return;
      this[layer][this.idx(x, y)] = type;
    }
    // the neighbours redraw their edges, and those spill half a tile further
    for (let cy = (y - 2) >> 3; cy <= (y + 2) >> 3; cy++) for (let cx = (x - 2) >> 3; cx <= (x + 2) >> 3; cx++) {
      const c = this.chunks.get(cx * ROWS + cy); if (!c || c.dirty) continue;
      if (c.changed.length < MANY) c.changed.push([x, y]); else c.dirty = true;
    }
  }

  load(data) {
    this.columns = data.open ? new Map() : null;
    this.open = !!data.open; this.noLocks = data.noLocks || 0; // no locks this close to the Main Door
    this.lobby = data.lobby || null; // only staff can change anything in here
    this.boards = data.boards || [];
    this.h = data.h; this.minX = data.open ? data.minX : 0; this.maxX = data.open ? data.maxX : data.w; this.w = this.maxX - this.minX;
    this.owner = data.owner || null;
    this.isPublic = data.isPublic !== false;
    this.access = data.access || [];
    this.doors = data.doors || {};
    this.signs = data.signs || {};
    this.cracks.clear();
    this.fg = decodeB64(data.fg);
    this.bg = decodeB64(data.bg);
    this.dropChunks();
  }
  // m: a 'col' message
  addColumn(m) {
    const size = COL * this.h, x0 = m.cx * COL;
    this.columns.set(m.cx, { fg: unpack(m.fg, size), bg: unpack(m.bg, size), ground: surfaceAt(x0 + COL / 2) });
    Object.assign(this.signs, m.signs); Object.assign(this.doors, m.doors);
    // painted without this column, if at all
    for (const c of this.chunks.values()) if (c.cx * CHUNK + CHUNK >= x0 - 1 && c.cx * CHUNK <= x0 + COL + 1) { c.dirty = true; c.warm = 0; }
  }
  dropColumn(cx) {
    this.columns.delete(cx);
    for (const all of [this.signs, this.doors]) for (const k in all) if (parseInt(k, 10) >> 5 === cx) delete all[k];
    for (const k of this.cracks.keys()) if (parseInt(k, 10) >> 5 === cx) this.cracks.delete(k);
  }
  // The row where the ground starts around x, for the sky behind it.
  groundAt(x) {
    if (!this.columns) return this.h * 0.32;
    const at = x / COL - 0.5, a = this.columns.get(Math.floor(at)), b = this.columns.get(Math.floor(at) + 1);
    if (a && b) this.ground = a.ground + (b.ground - a.ground) * (at - Math.floor(at));
    return this.ground ?? this.h / 3;
  }
  dropChunks() { for (const c of this.chunks.values()) this.pool.push(c.canvas); this.chunks.clear(); }

  doorAt(x, y) { return this.doors[`${x},${y}`] || null; }

  setCrack(x, y, layer, hits, needed) {
    const frac = Math.max(0, Math.min(1, hits / needed));
    this.cracks.set(`${x},${y},${layer}`, { stage: Math.max(1, Math.min(4, Math.ceil(frac * 4))), frac });
  }
  clearCrack(x, y, layer) { this.cracks.delete(`${x},${y},${layer}`); }

  // The houses of the lobby are seen from outside: their walls are only a little darker than a block.
  wallTone(x, y) { const a = this.lobby; return a && x >= a.x0 && x <= a.x1 && y < surfaceAt(x) ? 0.16 : true; }

  // rounded corners show the wall behind a block that has open air beside it
  edgeOpen(x, y) { return !this.get(x - 1, y) || !this.get(x + 1, y) || !this.get(x, y - 1) || !this.get(x, y + 1); }

  // Bring one chunk's picture up to date.
  freshen(c, T) {
    if (c.dirty) this.paintChunk(c, T);
    else if (c.changed.length) this.patchChunk(c, c.tile);
  }

  // Paint one chunk. Tiles in the ring around it are painted too, because grass
  // and glows spill half a tile over their neighbours.
  paintChunk(c, T) {
    const size = CHUNK * T;
    if (c.canvas.width !== size) c.canvas.width = c.canvas.height = size;
    const ctx = c.canvas.getContext('2d'), tx = c.cx * CHUNK, ty = c.cy * CHUNK;
    ctx.clearRect(0, 0, size, size); c.animated = []; c.lights = [];
    this.paintTiles(ctx, c, T, tx - 1, ty - 1, tx + CHUNK, ty + CHUNK);
    this.noteTiles(c, T, tx, ty, tx + CHUNK - 1, ty + CHUNK - 1);
    c.tile = T; c.dirty = false; c.changed.length = 0;
  }

  // Paint only what changed since. A changed block gives its neighbours other
  // edges, and those spill half a tile further.
  patchChunk(c, T) {
    const ctx = c.canvas.getContext('2d'), tx = c.cx * CHUNK, ty = c.cy * CHUNK, H = T / 2;
    for (const [x, y] of c.changed) {
      ctx.save(); ctx.beginPath(); ctx.rect((x - 1 - tx) * T - H, (y - 1 - ty) * T - H, T * 4, T * 4); ctx.clip();
      ctx.clearRect((x - 1 - tx) * T - H, (y - 1 - ty) * T - H, T * 4, T * 4);
      this.paintTiles(ctx, c, T, Math.max(x - 2, tx - 1), Math.max(y - 2, ty - 1), Math.min(x + 2, tx + CHUNK), Math.min(y + 2, ty + CHUNK));
      ctx.restore();
      const far = (ax, ay) => Math.abs(ax - x) > 1 || Math.abs(ay - y) > 1;
      c.animated = c.animated.filter((a) => far(a.x, a.y)); c.lights = c.lights.filter((l) => far(l[0], l[1]));
      this.noteTiles(c, T, Math.max(x - 1, tx), Math.max(y - 1, ty), Math.min(x + 1, tx + CHUNK - 1), Math.min(y + 1, ty + CHUNK - 1));
    }
    c.animated.sort((a, b) => a.y - b.y || a.x - b.x);
    c.changed.length = 0;
  }

  // Paint the tiles from x0, y0 to x1, y1 into a chunk. All sprites are looked up
  // before the first is copied: after drawing a new sprite, the browser has to
  // duplicate its whole sheet for the next copy.
  paintTiles(ctx, c, T, x0, y0, x1, y1) {
    const getFg = (x, y) => this.get(x, y, 'fg'), getBg = (x, y) => this.get(x, y, 'bg'), walls = [], blocks = [];
    for (let y = Math.max(0, y0); y <= Math.min(this.h - 1, y1); y++) for (let x = Math.max(this.minX, x0); x <= Math.min(this.maxX - 1, x1); x++) {
      const fg = getFg(x, y), bg = getBg(x, y);
      if (bg && (!isOpaque(fg) || this.edgeOpen(x, y))) walls.push([x, y, warmTile(getBg, x, y, bg, T, this.wallTone(x, y)), !getBlockDef(bg).plant]);
      if (fg && !isAnimated(fg)) blocks.push([x, y, warmTile(getFg, x, y, fg, T, false)]);
    }
    const left = c.cx * CHUNK, top = c.cy * CHUNK, H = T / 2;
    // walls first, then blocks, so grass and glows can spill over their tile
    for (const [x, y, sprite, shade] of walls) { const sx = (x - left) * T, sy = (y - top) * T; drawSprite(ctx, sprite, sx - H, sy - H); if (shade) wallShade(ctx, getFg, x, y, sx, sy, T); }
    for (const [x, y, sprite] of blocks) drawSprite(ctx, sprite, (x - left) * T - H, (y - top) * T - H);
  }

  // Note which tiles from x0, y0 to x1, y1, all inside the chunk, move or shine.
  noteTiles(c, T, x0, y0, x1, y1) {
    const getFg = (x, y) => this.get(x, y, 'fg');
    for (let y = Math.max(0, y0); y <= Math.min(this.h - 1, y1); y++) for (let x = Math.max(this.minX, x0); x <= Math.min(this.maxX - 1, x1); x++) {
      const fg = getFg(x, y), bg = this.get(x, y, 'bg'), open = this.edgeOpen(x, y);
      if (bg && getBlockDef(bg).light && (!isOpaque(fg) || open)) c.lights.push([x, y]);
      if (fg && getBlockDef(fg).light && open) c.lights.push([x, y]);
      if (fg && isAnimated(fg)) c.animated.push(animatedTile(getFg, x, y, fg, T));
    }
    c.covered = this.isCovered(c.cx * CHUNK, c.cy * CHUNK);
  }

  // The shining blocks in and just around the view.
  *lights() { const v = this.view; for (let cy = v.y0; cy <= v.y1; cy++) for (let cx = v.x0; cx <= v.x1; cx++) yield* this.chunkAt(cx, cy).lights || []; }

  // Draw the tile sprites a chunk needs, a few per frame, until `until`. New
  // sprites are the slow part of a chunk; true means they are all there.
  warmChunk(c, T, until) {
    const getFg = (x, y) => this.get(x, y, 'fg'), getBg = (x, y) => this.get(x, y, 'bg'), W = CHUNK + 2;
    if (c.warmT !== T || !(c.warm < W * W)) { c.warm = 0; c.warmT = T; }
    for (; c.warm < W * W; c.warm++) {
      if (performance.now() > until) return false;
      const x = c.cx * CHUNK - 1 + c.warm % W, y = c.cy * CHUNK - 1 + Math.floor(c.warm / W), fg = getFg(x, y), bg = getBg(x, y);
      if (bg && (!isOpaque(fg) || this.edgeOpen(x, y))) warmTile(getBg, x, y, bg, T, this.wallTone(x, y));
      if (fg && isAnimated(fg)) { const a = animatedTile(getFg, x, y, fg, T); for (let f = 0; f < FRAMES; f++) a.sprite(f); }
      else if (fg) warmTile(getFg, x, y, fg, T, false);
    }
    return true;
  }

  // No sky can show through the chunk at tx, ty.
  isCovered(tx, ty) {
    const full = (x, y, l) => y < 0 || y >= this.h || x < this.minX || x >= this.maxX || fillsTile(this.get(x, y, l));
    const closed = (x, y, l) => full(x, y, l) && full(x - 1, y, l) && full(x + 1, y, l) && full(x, y - 1, l) && full(x, y + 1, l);
    for (let y = ty; y < Math.min(this.h, ty + CHUNK); y++) for (let x = tx; x < Math.min(this.maxX, tx + CHUNK); x++)
      if (!closed(x, y, 'bg') && !closed(x, y, 'fg')) return false;
    return true;
  }

  chunkAt(cx, cy) {
    const key = cx * ROWS + cy; let c = this.chunks.get(key);
    if (!c) { c = { cx, cy, canvas: this.pool.pop() || document.createElement('canvas'), dirty: true, changed: [], seen: 0 }; this.chunks.set(key, c); }
    return c;
  }

  // Bring the chunks around the camera up to date. Call before draw().
  // `res` = screen pixels per canvas unit. zooming: the size of a tile is still
  // changing, so keep painting for the last one.
  prepare(cam, res, zooming) {
    const T = zooming && this.tilePx || Math.round(cam.TILE * res), start = performance.now();
    this.frame++; this.tilePx = T;
    const minX = Math.floor(this.minX / CHUNK), maxX = Math.ceil(this.maxX / CHUNK) - 1, maxY = Math.ceil(this.h / CHUNK) - 1;
    const v = this.view = {
      x0: Math.max(minX, Math.floor((cam.x - cam.w / 2 / cam.TILE) / CHUNK)), x1: Math.min(maxX, Math.floor((cam.x + cam.w / 2 / cam.TILE) / CHUNK)),
      y0: Math.max(0, Math.floor((cam.y - cam.h / 2 / cam.TILE) / CHUNK)), y1: Math.min(maxY, Math.floor((cam.y + cam.h / 2 / cam.TILE) / CHUNK)),
    };
    let open = v.y0 - 1; // lowest chunk row with a gap in it
    for (let cy = v.y0; cy <= v.y1; cy++) for (let cx = v.x0; cx <= v.x1; cx++) {
      const c = this.chunkAt(cx, cy); c.seen = this.frame;
      this.freshen(c, T);
      if (!c.covered) open = cy;
    }
    let sharp = true; // is everything in view painted for this size?
    for (let cy = v.y0; cy <= v.y1; cy++) for (let cx = v.x0; cx <= v.x1; cx++) {
      const c = this.chunkAt(cx, cy); if (c.tile === T) continue;
      if (performance.now() - start < RESIZE_MS && this.warmChunk(c, T, start + RESIZE_MS)) this.paintChunk(c, T); else sharp = false;
    }
    const fits = cam.w / cam.TILE <= this.w && cam.h / cam.TILE <= this.h; // else sky shows beside the world
    this.skyRows = fits ? Math.max(0, Math.min(cam.h, ((open + 1) * CHUNK - cam.y) * cam.TILE + cam.h / 2 + 1)) : cam.h;
    // paint chunks just outside the view, so walking never has to wait for one
    for (let cy = Math.max(0, v.y0 - 1); cy <= Math.min(maxY, v.y1 + 1); cy++) for (let cx = Math.max(minX, v.x0 - 1); cx <= Math.min(maxX, v.x1 + 1); cx++) {
      const c = this.chunks.get(cx * ROWS + cy);
      if (c && !c.dirty && c.tile === T && !c.changed.length) { c.seen = this.frame; continue; }
      if (!sharp || performance.now() - start > PREPAINT_MS) continue;
      const n = this.chunkAt(cx, cy); n.seen = this.frame;
      if (!n.dirty && n.tile === T) this.freshen(n, T);
      else if (this.warmChunk(n, T, start + PREPAINT_MS)) this.paintChunk(n, T);
    }
    // forget chunks that have been out of reach for a while
    if (this.frame % 60 === 0) {
      for (const [k, c] of this.chunks) if (this.frame - c.seen > 300) { this.chunks.delete(k); this.pool.push(c.canvas); }
      this.pool.length = Math.min(this.pool.length, 8);
    }
  }

  draw(ctx, cam, res, time) {
    const T = cam.TILE * res, v = this.view, size = CHUNK * T;
    // whole screen pixels, so neighbouring chunks meet without a seam
    const ox = Math.round((cam.w / 2 - cam.x * cam.TILE) * res), oy = Math.round((cam.h / 2 - cam.y * cam.TILE) * res);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let cy = v.y0; cy <= v.y1; cy++) for (let cx = v.x0; cx <= v.x1; cx++) {
      const x = Math.round(ox + cx * size), y = Math.round(oy + cy * size);
      ctx.drawImage(this.chunkAt(cx, cy).canvas, x, y, Math.round(ox + (cx + 1) * size) - x, Math.round(oy + (cy + 1) * size) - y);
    }
    const W = cam.w * res, H = cam.h * res;
    for (let cy = v.y0; cy <= v.y1; cy++) for (let cx = v.x0; cx <= v.x1; cx++) for (const a of this.chunkAt(cx, cy).animated) {
      const sx = ox + a.x * T, sy = oy + a.y * T;
      if (sx > -T * 1.5 && sy > -T * 1.5 && sx < W + T / 2 && sy < H + T / 2) drawSprite(ctx, a.sprite(a.frame(time)), sx - T / 2, sy - T / 2, T * 2);
    }
    // shared crack overlay (server-authoritative break progress)
    for (const [key, cr] of this.cracks) {
      const [x, y, layer] = key.split(',');
      if (layer === 'bg' && this.get(+x, +y, 'fg')) continue;
      ctx.drawImage(crackCanvas(cr.stage, this.tilePx), ox + x * T, oy + y * T, T, T);
    }
    ctx.restore();
  }
}
