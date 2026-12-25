// The Open World: one endless world that everybody shares. It is made of columns,
// 32 tiles wide and as high as the world. A column is generated from its number
// alone, so it only has to be stored once somebody has changed it.
//
// It looks like a World (world.js) to the rest of the server. Trees, locks,
// signs, doors and machines of all loaded columns sit together in the usual
// places. A tile of a column that isn't loaded reads as bedrock, and only
// `load` loads one, so no message can make the server read far-away places.
import { withoutOreTrees, oldSeedsInTiles, oldSeedsOnGround } from './oldseeds.js';
import fs from 'fs';
import path from 'path';
import { hash2, noise1D } from './world.js';
import { isUnbreakable, MAIN_DOOR } from '../shared/blocks.js';
import { tierAt, naturalWall } from '../shared/wild.js';
import { build } from './ruins.js';
import { WORLDS_DIR, readJson, writeFileSoon } from './storage.js';

export const OPEN = 'OPENWORLD';
export const COL = 32;                 // tiles per column; the browser relies on it too (public/js/world.js)
const H = 160, GROUND = 52;            // height, and the row around which the surface rolls
const LIMIT = COL * 31250;             // a million tiles each way: 36 hours of running
const SEED = 0x51ab7e;
const AREA = COL * H;
const DIR = path.join(WORLDS_DIR, 'open');
fs.mkdirSync(DIR, { recursive: true });

export const columnOf = (x) => Math.floor(x / COL);
const fileOf = (cx) => path.join(DIR, `${cx}.json`);

// --- terrain -------------------------------------------------------------------
const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, COBBLE = 4, LOG = 5, LEAVES = 7, SAND = 8, SNOW = 12, WATER = 15, BEDROCK = 16, LAVA = 17, ICE = 18;
const SANDSTONE = 21, GRAVEL = 22, GEM_ROCK = 37, SLATE = 88, BASALT = 89, CLAY = 106, CACTUS = 114, PUMPKIN = 115, GLOWSTONE = 133;
const COAL = 98, IRON = 99, GOLD = 100, DIAMOND = 101, RUBY = 102, EMERALD = 103, LAPIS = 104, AMETHYST = 105;
const TERRACOTTA = 107, MUD = 108, PODZOL = 109, RED_SAND = 110, RED_SANDSTONE = 111, COARSE = 112, MELON = 116, MUSHROOM = 117, BONE = 118, CORAL = 119, SPONGE = 120, CRYSTAL = 132, ORANGE = 42;
// [top block, soil under it] by biome
const SOIL = { plains: [GRASS, DIRT], forest: [GRASS, DIRT], snow: [SNOW, DIRT], desert: [SAND, SAND], badlands: [RED_SAND, RED_SAND], swamp: [MUD, MUD], mushroom: [PODZOL, COARSE] };
// [block, shallowest, deepest, share of veins, 1 for those that are better further out], by rows under the surface
const ORES = [[COAL, 4, 70, 0.2, 0], [IRON, 8, 90, 0.17, 0], [LAPIS, 22, 80, 0.07, 1], [GOLD, 32, 110, 0.08, 1], [AMETHYST, 38, 110, 0.06, 1], [EMERALD, 52, 110, 0.045, 1], [RUBY, 60, 110, 0.045, 1], [DIAMOND, 72, 110, 0.04, 1]];
const SEA = GROUND + 7;                // hollows deeper than this are lakes
const PLAIN = 26;                      // around the Main Door the ground is level
const CELL = 7;                        // one possible ore vein per cell of this size

const smooth = (t) => t * t * (3 - 2 * t);
function noise2D(x, y, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0);
  const a = hash2(x0, y0, seed), b = hash2(x0 + 1, y0, seed), c = hash2(x0, y0 + 1, seed), d = hash2(x0 + 1, y0 + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// The ground: hills everywhere, and here and there mountains. Level around the door.
export function surfaceAt(x) {
  const hills = (noise1D(x / 95, SEED) - 0.5) * 34 + (noise1D(x / 31, SEED ^ 11) - 0.5) * 12 + (noise1D(x / 10, SEED ^ 23) - 0.5) * 4;
  const peaks = Math.max(0, noise1D(x / 210, SEED ^ 37) - 0.6) * 62 * Math.min(1, Math.abs(x) / 600);
  return Math.max(14, Math.round(GROUND + (hills - peaks) * smooth(Math.max(0, Math.min(1, (Math.abs(x) - PLAIN) / 60)))));
}
export function biomeAt(x) {
  if (Math.abs(x) < 150) return 'plains';
  const heat = noise1D(x / 170, SEED ^ 77), wet = noise1D(x / 130, SEED ^ 79);
  if (heat < 0.3) return 'snow';
  if (heat > 0.7) return wet < 0.5 ? 'desert' : 'badlands';
  if (wet > 0.68) return 'swamp';
  if (wet < 0.25 && Math.abs(x) > 400) return 'mushroom';
  return noise1D(x / 60, SEED ^ 91) > 0.55 ? 'forest' : 'plains';
}
// What grows at x: a trunk height, or 0. The highest of five neighbours wins, so
// treetops never run into each other.
const GROWS = { plains: 0.8, forest: 0.45, snow: 0.76, desert: 0.72, badlands: 0.85, swamp: 0.6, mushroom: 0.66 };
function plantAt(x) {
  const r = hash2(x, 1, SEED ^ 501);
  if (Math.abs(x) < 7) return 0;
  for (const d of [-2, -1, 1, 2]) if (hash2(x + d, 1, SEED ^ 501) >= r) return 0;
  if (r < GROWS[biomeAt(x)] || surfaceAt(x) > SEA) return 0;
  return 3 + Math.floor(hash2(x, 2, SEED ^ 502) * 3);
}
// Veins. The further out, the shallower the good ones start and the more there are.
function oreAt(x, y, depth, tier) {
  const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL), r = hash2(gx, gy, SEED ^ 601);
  const cx = gx * CELL + 1.5 + hash2(gx, gy, SEED ^ 602) * (CELL - 4), cy = gy * CELL + 1.5 + hash2(gx, gy, SEED ^ 603) * (CELL - 4);
  if (Math.hypot(x - cx, y - cy) > 0.7 + hash2(x, y, SEED ^ 604) * 1.3) return 0;
  let at = 0;
  for (const [id, from, to, share, rare] of ORES) if (depth >= from * (1 - tier * 0.13 * rare) && depth <= to && r < (at += share * (1 + tier * 0.25 * rare))) return id;
  return 0;
}
// Winding tunnels everywhere, wide halls further down, and here and there a way in.
function isCave(x, y, depth) {
  if (depth < 6 && (Math.abs(x) < PLAIN + 8 || noise1D(x / 13, SEED ^ 303) < 0.76)) return false;
  const tunnel = noise2D(x / 19, y / 10, SEED ^ 301) * 0.7 + noise2D(x / 8, y / 6, SEED ^ 302) * 0.3;
  if (Math.abs(tunnel - 0.5) < 0.04 + Math.min(0.025, depth / 3000)) return true;
  return depth > 28 && noise2D(x / 24, y / 13, SEED ^ 304) > 0.77;
}

function generate(cx) {
  const fg = new Uint8Array(AREA), bg = new Uint8Array(AREA), x0 = cx * COL;
  const put = (x, y, id, layer = fg) => { if (x >= x0 && x < x0 + COL && y >= 0) { const i = x - x0 + y * COL; if (!layer[i] && !fg[i]) layer[i] = id; } };
  const tier = tierAt(x0 + COL / 2);
  for (let x = x0; x < x0 + COL; x++) {
    const surf = surfaceAt(x), here = biomeAt(x), lake = surf > SEA, col = x - x0, edge = biomeAt(x - 6) !== here || biomeAt(x + 6) !== here;
    let biome = here;
    for (let y = SEA; lake && y < surf; y++) fg[col + y * COL] = biome === 'snow' && y === SEA ? ICE : WATER;
    for (let y = surf; y < H; y++) {
      const i = col + y * COL, depth = y - surf, r = hash2(x, y, SEED ^ 401);
      bg[i] = naturalWall(depth); // see also NATURAL_WALLS in shared/mobs.js
      if (y >= H - 2) { fg[i] = BEDROCK; continue; }
      if (!(lake && depth < 5) && isCave(x, y, depth)) { if (y >= H - 9) fg[i] = LAVA; continue; }
      const soil = 3 + Math.floor(hash2(x, 3, SEED ^ 402) * 3);
      if (edge && depth > 0) biome = depth < 24 ? biomeAt(x + Math.round((noise1D(y / 4, SEED ^ 406) - 0.5) * 12)) : here; // regions meet in a ragged line
      if (depth <= soil) {
        const [top, under] = SOIL[biome], snowy = surf < 27 && depth < 2; // mountain tops are white
        if (lake) fg[i] = biome === 'swamp' ? MUD : depth ? (r < 0.15 ? CLAY : SAND) : r < 0.05 && biome !== 'snow' ? CORAL : r < 0.07 ? SPONGE : r < 0.2 ? CLAY : SAND;
        else fg[i] = snowy || (biome === 'snow' && depth < 2) ? SNOW : depth ? under : top;
        continue;
      }
      if (biome === 'desert' && depth <= soil + 9) { fg[i] = r < 0.012 ? BONE : SANDSTONE; continue; }
      if (biome === 'badlands' && depth <= soil + 14) { const band = (y + Math.floor(noise1D(x / 24, SEED ^ 405) * 4)) % 7; fg[i] = band < 3 ? RED_SANDSTONE : band < 5 ? TERRACOTTA : band < 6 ? ORANGE : SANDSTONE; continue; }
      const deep = depth + (noise1D(x / 9, SEED ^ 403) - 0.5) * 10;
      fg[i] = oreAt(x, y, depth, tier) || (r < 0.005 + tier * 0.0015 ? GEM_ROCK : r < 0.03 ? (deep > 70 ? GLOWSTONE : biome === 'snow' ? ICE : r < 0.017 ? GRAVEL : COBBLE) : deep > 78 ? BASALT : deep > 42 ? SLATE : STONE);
      if (fg[i] === GLOWSTONE && r > 0.012) fg[i] = BASALT;
    }
  }
  // Trees stand in the background: nobody has to cut a way through a forest.
  for (let x = x0 - 2; x < x0 + COL + 2; x++) { // treetops reach over from the columns beside this one
    const tall = plantAt(x); if (!tall) continue;
    const y = surfaceAt(x) - 1, biome = biomeAt(x);
    if (isCave(x, y + 1, 0)) continue;
    if (biome === 'mushroom' && hash2(x, 4, SEED) < 0.7) { // giant ones
      for (let i = 0; i < tall; i++) put(x, y - i, BONE, bg);
      for (let dx = -2; dx <= 2; dx++) put(x + dx, y - tall, MUSHROOM, bg);
      for (let dx = -1; dx <= 1; dx++) put(x + dx, y - tall - 1, MUSHROOM, bg);
      continue;
    }
    if (biome === 'desert' || biome === 'badlands') { for (let i = 0; i < 2; i++) put(x, y - i, CACTUS); continue; }
    for (let i = 0; i < tall; i++) put(x, y - i, LOG, bg);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) put(x + dx, y - tall + dy, LEAVES, bg);
    if (biome === 'snow') for (let dx = -1; dx <= 1; dx++) put(x + dx, y - tall - 2, SNOW);
    if (tall === 5 && surfaceAt(x + 2) <= SEA && (biome === 'plains' || biome === 'swamp')) put(x + 2, surfaceAt(x + 2) - 1, biome === 'plains' ? PUMPKIN : MELON);
  }
  // crystals grow on the floors of deep caves
  for (let x = 0; x < COL; x++) for (let y = 95; y < H - 10; y++) { const i = x + y * COL; if (!fg[i] && fg[i + COL] && fg[i + COL] !== LAVA && hash2(x0 + x, y, SEED ^ 701) < 0.05) fg[i] = CRYSTAL; }
  build(x0, x0 + COL, SEED ^ 801, { surfaceAt, biomeAt, tierAt, sea: SEA }, (x, y, f, b) => {
    if (y < 0 || y >= H - 2) return; const i = x - x0 + y * COL; fg[i] = f; if (b !== undefined) bg[i] = b;
  });
  if (cx === 0) { const s = surfaceAt(0); fg[s * COL] = MAIN_DOOR; }
  return { fg, bg };
}

// --- storage -------------------------------------------------------------------
// Runs of equal tiles as [count, tile] pairs; a column takes 2 to 4 KB.
export function pack(a) {
  const out = [];
  for (let i = 0; i < a.length;) { let n = 1; while (n < 255 && a[i + n] === a[i]) n++; out.push(n, a[i]); i += n; }
  return Buffer.from(out).toString('base64');
}
export function unpack(text) {
  const b = Buffer.from(String(text), 'base64'), a = new Uint8Array(AREA); let at = 0;
  for (let i = 0; i + 1 < b.length; i += 2) { a.fill(b[i + 1], at, at + b[i]); at += b[i]; }
  if (at !== AREA) throw new Error('wrong size');
  return a;
}
const without = ({ id, _stage, ...rest }) => rest; // numbers and such that only mean something while loaded
const EMPTY = '';

export class OpenWorld {
  constructor() {
    this.name = OPEN; this.open = true;
    this.minX = -LIMIT; this.maxX = LIMIT; this.h = H;
    this.owner = null; this.access = []; this.isPublic = true;
    this.trees = []; this.locks = []; this.signs = {}; this.doors = {}; this.tiles = {}; this.meta = {};
    this.nextEntityId = 1;
    this.columns = new Map(); // column number -> { cx, fg, bg, changed, extras, packed, viewers, idle }
    this.spawn = { x: 0.5, y: surfaceAt(0) };
  }
  surfaceAt(x) { return surfaceAt(x); }
  inBounds(x, y) { return x >= this.minX && x < this.maxX && y >= 0 && y < H; }
  get(x, y, layer = 'fg') {
    if (!this.inBounds(x, y)) return AIR;
    const c = this.columns.get(x >> 5); return c ? c[layer][(x & 31) + y * COL] : BEDROCK;
  }
  // Is the wall here just the earth itself? Nobody can dig that away.
  isEarth(x, y) { const wall = naturalWall(y - surfaceAt(x)); return wall !== 0 && this.get(x, y, 'bg') === wall; }
  set(x, y, type, layer = 'fg', force = false) {
    const c = this.inBounds(x, y) && this.columns.get(x >> 5); if (!c) return false;
    const i = (x & 31) + y * COL;
    if (!force && layer === 'fg' && isUnbreakable(c.fg[i])) return false;
    if (layer === 'bg' && !type) type = naturalWall(y - surfaceAt(x));
    c[layer][i] = type & 0xff; c.changed = true; c.packed = null;
    return true;
  }

  // Bring a column into memory. Returns it, and hands stored drops to `onDrops`.
  load(cx, onDrops = () => {}) {
    let c = this.columns.get(cx); if (c) return c;
    if (cx * COL < this.minX || cx * COL >= this.maxX) return null;
    c = { cx, ...generate(cx), changed: false, extras: EMPTY, packed: null, viewers: new Set(), idle: 0 };
    const saved = readJson(fileOf(cx)); // a damaged file is set aside, not overwritten
    if (saved) {
      try { c.fg = unpack(saved.fg); c.bg = unpack(saved.bg); }
      catch (e) { console.error(`[open world] column ${cx} is unreadable (${e.message}); kept as ${cx}.json.damaged`); fs.renameSync(fileOf(cx), `${fileOf(cx)}.damaged`); saved.extras = {}; }
      // walls dug away before the earth stayed behind them
      for (let col = 0; col < COL; col++) for (let y = surfaceAt(cx * COL + col) + 1, top = y - 1; y < H; y++) c.bg[col + y * COL] ||= naturalWall(y - top);
      const { trees = [], locks = [], signs = {}, doors = {}, tiles = {}, drops = [] } = saved.extras || {};
      for (const t of withoutOreTrees(trees)) this.trees.push({ id: this.nextEntityId++, ...t });
      for (const l of locks) this.locks.push({ id: this.nextEntityId++, ...l });
      Object.assign(this.signs, signs); Object.assign(this.doors, doors); Object.assign(this.tiles, oldSeedsInTiles(tiles));
      c.extras = saved.extras ? JSON.stringify(saved.extras) : EMPTY;
      this.columns.set(cx, c); onDrops(oldSeedsOnGround(drops)); return c;
    }
    this.columns.set(cx, c); return c;
  }
  loadAround(x, r, onDrops) { for (let cx = columnOf(x) - r; cx <= columnOf(x) + r; cx++) this.load(cx, onDrops); }

  // Everything but the tiles, sorted by column. `only`: skip the other columns.
  extras(drops, only = null) {
    const wanted = only && new Set(only.map((c) => c && c.cx)), here = (x) => !wanted || wanted.has(columnOf(x));
    const all = new Map(), of = (x) => { const cx = columnOf(x); let e = all.get(cx); if (!e) all.set(cx, e = {}); return e; };
    for (const t of this.trees) if (here(t.x)) (of(t.x).trees ||= []).push(without(t));
    for (const l of this.locks) if (here(l.x)) (of(l.x).locks ||= []).push(without(l));
    for (const kind of ['signs', 'doors', 'tiles']) for (const k in this[kind]) if (here(parseInt(k, 10))) (of(parseInt(k, 10))[kind] ||= {})[k] = this[kind][k];
    for (const d of drops) if (here(d.x)) (of(d.x).drops ||= []).push(without(d));
    return all;
  }
  // The columns that differ from what is stored: [[column, its extras], …]
  unsaved(drops, only = null) {
    const all = this.extras(drops, only), out = [];
    for (const c of only || this.columns.values()) {
      if (!c) continue;
      const e = all.get(c.cx), text = e ? JSON.stringify(e) : EMPTY;
      if (c.changed || text !== c.extras) out.push([c, text]);
    }
    return out;
  }
  store(c, extras) {
    const [fg, bg] = this.packed(c);
    writeFileSoon(fileOf(c.cx), `{"fg":"${fg}","bg":"${bg}"${extras ? `,"extras":${extras}` : ''}}`);
    c.changed = false; c.extras = extras;
  }
  packed(c) { return (c.packed ||= [pack(c.fg), pack(c.bg)]); }

  // Forget columns; they must have been stored.
  unload(gone) {
    const keep = (x) => !gone.has(columnOf(x));
    for (const cx of gone) this.columns.delete(cx);
    this.trees = this.trees.filter((t) => keep(t.x)); this.locks = this.locks.filter((l) => keep(l.x));
    for (const kind of ['signs', 'doors', 'tiles']) for (const k in this[kind]) if (!keep(parseInt(k, 10))) delete this[kind][k];
  }
}
