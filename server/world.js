// Server-authoritative 2D side-view world (Growtopia-style): a grid with a
// FOREGROUND layer (solid blocks you collide with & break) and a BACKGROUND
// layer (wallpaper you walk through, revealed when you dig). One per room.

import { withoutOreTrees, oldSeedsInTiles } from './oldseeds.js';
import { isUnbreakable, MAIN_DOOR } from '../shared/blocks.js';

export const WIDTH = 100;
export const HEIGHT = 52;
export const AREA = WIDTH * HEIGHT;

export function idx(x, y) { return x + y * WIDTH; }
export function inBounds(x, y) { return x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT; }

// --- deterministic noise ------------------------------------------------
function hashStringToSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function vhash(i, seed) { let h = seed ^ (i * 374761393); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function smooth(t) { return t * t * (3 - 2 * t); }
export function noise1D(x, seed) {
  const x0 = Math.floor(x), fx = smooth(x - x0);
  return vhash(x0, seed) + (vhash(x0 + 1, seed) - vhash(x0, seed)) * fx;
}
export function hash2(x, y, seed) { let h = seed ^ (x * 374761393) ^ (y * 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

export class World {
  constructor(name, fg = null, bg = null) {
    this.name = name;
    this.fg = fg || new Uint8Array(AREA);
    this.bg = bg || new Uint8Array(AREA);
    this.updatedAt = Date.now();
    this.owner = null;
    this.access = [];
    this.isPublic = true;
    this.trees = [];   // { id, blockId, x, y, planted, growSeconds }
    this.locks = [];   // { id, type, owner, x, y, x0, y0, x1, y1, access }
    this.signs = {};   // "x,y" -> text
    this.doors = {};   // "x,y" -> { target, label, locked } (doors / portals / gates)
    this.tiles = {};   // "x,y" -> data of machines (vending, storage…). Private: see features/blocks.js
    this.meta = {};    // world settings: { minLevel, weather, jammed, bpm, noMusic, bans }
    this.nextEntityId = 1;
    if (!fg) this.generate();
    this.spawn = this.findSpawn();
  }

  generate() {
    const seed = hashStringToSeed(this.name);
    const rng = mulberry32(seed ^ 0x9e3779b9);
    const FG = this.fg, BG = this.bg;
    const SKY = Math.floor(HEIGHT * 0.32); // avg surface row

    for (let x = 0; x < WIDTH; x++) {
      const surf = Math.max(6, Math.min(HEIGHT - 8, Math.floor(SKY + (noise1D(x / 12, seed) - 0.5) * 10)));
      for (let y = 0; y < HEIGHT; y++) {
        if (y < surf) { /* sky */ continue; }
        if (y >= HEIGHT - 2) { FG[idx(x, y)] = 16; BG[idx(x, y)] = 3; continue; } // bedrock + stone bg
        if (y === surf) { FG[idx(x, y)] = 1; continue; }                          // grass (no bg so sky peeks)
        if (y <= surf + 3) { FG[idx(x, y)] = 2; BG[idx(x, y)] = 2; continue; }     // dirt + dirt bg
        // stone zone
        let t = 3; // stone
        const r = hash2(x, y, seed);
        if (r < 0.012) t = 37;      // gem rock
        else if (r < 0.05) t = 23;  // iron
        else if (r < 0.065) t = 13; // gold
        else if (r < 0.07) t = 24;  // diamond
        else if (r < 0.10) t = 4;   // cobble pockets
        FG[idx(x, y)] = t;
        BG[idx(x, y)] = 3;          // stone bg
        // carve caves
        if (noise1D((x + y * 3) / 7, seed ^ 999) > 0.72 && y > surf + 5) FG[idx(x, y)] = 0;
      }
      // trees on the surface
      if (rng() < 0.12) this.plantTree(x, surf - 1, rng);
    }
  }

  plantTree(x, y, rng) {
    const h = 3 + Math.floor(rng() * 2);
    for (let i = 0; i < h; i++) if (inBounds(x, y - i) && this.fg[idx(x, y - i)] === 0) this.fg[idx(x, y - i)] = 5;
    const top = y - h;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const lx = x + dx, ly = top + dy;
      if (inBounds(lx, ly) && this.fg[idx(lx, ly)] === 0) this.fg[idx(lx, ly)] = 7;
    }
  }

  findSpawn() {
    // a saved world already has its Main Door, wherever people have built since
    const door = this.fg.indexOf(MAIN_DOOR);
    if (door >= 0) return { x: (door % WIDTH) + 0.5, y: Math.floor(door / WIDTH) };
    const cx = Math.floor(WIDTH / 2);
    for (let y = 0; y < HEIGHT; y++) {
      const t = this.fg[idx(cx, y)];
      if (t !== 0 && t !== 5 && t !== 7) {
        // put the Main Door at the surface spawn tile 
        this.fg[idx(cx, y)] = MAIN_DOOR;
        for (const up of [y - 1, y - 2]) if (up >= 0) this.fg[idx(cx, up)] = 0; // nobody should arrive inside a tree
        return { x: cx + 0.5, y }; // feet on top of the door
      }
    }
    return { x: cx + 0.5, y: HEIGHT * 0.3 };
  }

  // The Open World (openworld.js) answers these differently.
  get minX() { return 0; }
  get maxX() { return WIDTH; }
  get h() { return HEIGHT; }
  inBounds(x, y) { return inBounds(x, y); }
  surfaceAt() { return Math.floor(HEIGHT * 0.32); }

  get(x, y, layer = 'fg') { return inBounds(x, y) ? this[layer][idx(x, y)] : 0; }
  set(x, y, type, layer = 'fg', force = false) {
    if (!inBounds(x, y)) return false;
    if (!force && layer === 'fg' && isUnbreakable(this.fg[idx(x, y)])) return false;
    this[layer][idx(x, y)] = type & 0xff;
    this.updatedAt = Date.now();
    return true;
  }

  serialize() {
    return {
      name: this.name, w: WIDTH, h: HEIGHT,
      fg: Buffer.from(this.fg).toString('base64'),
      bg: Buffer.from(this.bg).toString('base64'),
      owner: this.owner, access: this.access, isPublic: this.isPublic,
      trees: this.trees, locks: this.locks, signs: this.signs, doors: this.doors, tiles: this.tiles, meta: this.meta, nextEntityId: this.nextEntityId,
      updatedAt: this.updatedAt,
    };
  }

  static deserialize(obj) {
    const fgBuf = Buffer.from(obj.fg, 'base64');
    const bgBuf = Buffer.from(obj.bg || '', 'base64');
    const fg = new Uint8Array(fgBuf.buffer, fgBuf.byteOffset, fgBuf.byteLength);
    if (fg.length !== AREA) return new World(obj.name);
    const bg = bgBuf.length === AREA ? new Uint8Array(bgBuf.buffer, bgBuf.byteOffset, bgBuf.byteLength) : new Uint8Array(AREA);
    const w = new World(obj.name, new Uint8Array(fg), new Uint8Array(bg));
    w.owner = obj.owner || null;
    w.access = obj.access || [];
    w.isPublic = obj.isPublic !== undefined ? obj.isPublic : true;
    w.trees = withoutOreTrees(obj.trees || []);
    w.locks = obj.locks || [];
    w.signs = obj.signs || {};
    w.doors = obj.doors || {};
    w.tiles = oldSeedsInTiles(obj.tiles || {});
    w.meta = obj.meta || {};
    w.nextEntityId = obj.nextEntityId || (w.trees.reduce((m, t) => Math.max(m, t.id), 0) + 1);
    w.updatedAt = obj.updatedAt || Date.now();
    return w;
  }
}
