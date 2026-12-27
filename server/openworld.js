// The Open World: one endless world that everybody shares. It is made of columns,
// 32 tiles wide and as high as the world. A column is generated from its number
// alone, so it only has to be stored once somebody has changed it.
//
// It looks like a World (world.js) to the rest of the server. Trees, locks,
// signs, doors and machines of all loaded columns sit together in the usual
// places. A tile of a column that isn't loaded reads as bedrock, and only
// `load` loads one, so no message can make the server read far-away places.
import { withoutOreTrees, oldSeedsInTiles, oldSeedsOnGround } from './oldseeds.js';
import path from 'path';
import { getBlockDef, blockSpecial, isSolid, isUnbreakable, MAIN_DOOR, BIRCH_LOG, PINE_LEAVES, GOLDEN_LEAVES, BLOSSOM_LEAVES, POPPY, BLUEBELL, DAISY, TALL_GRASS, BERRY_BUSH, DEAD_BUSH,
  VINES, GLOW_SHROOM, LILY_PAD, KELP, ICICLE, FROST_ROCK, VIOLET_ROCK, SCORCHED_ROCK, SAPPHIRE, BLACK_OPAL, PINK_DIAMOND } from '../shared/blocks.js';
import { SEED, SEA, PLAIN, hash2, noise1D, noise2D, surfaceAt, biomeAt, regionAt, earthAt, wallOf, hasRegion } from '../shared/terrain.js';
import { tierAt } from '../shared/wild.js';
import { lockAt } from '../shared/access.js';
import { build } from './ruins.js';
import { hiddenSeed } from './secret.js';
import { lobby, REACH as LOBBY } from './lobby/index.js';
import { OPEN_DIR, readJson, setAside, writeFileSoon } from './storage.js';

export { surfaceAt, biomeAt };
export const OPEN = 'OPENWORLD';
export const COL = 32;                 // tiles per column; the browser relies on it too (public/js/world.js)
const H = 160;                         // height
const LIMIT = COL * 31250;             // a million tiles each way: 36 hours of running
const AREA = COL * H;
// Raise RESET to have the stored lobby put back as it was designed, once, at the next start.
const RESET = 2;
const LOOK = lobby(process.env.LOBBY || 'hotel'); // what stands in the lobby, LOBBY blocks around the Main Door
const LOBBY_AS = `${LOOK.name}/${RESET}`; // stored with the land

export const columnOf = (x) => Math.floor(x / COL);
const inLobby = (cx) => cx * COL <= LOBBY && cx * COL + COL > -LOBBY; // does this column reach into it?
const fileOf = (cx) => path.join(OPEN_DIR, `${cx}.json`);

// --- terrain -------------------------------------------------------------------
const MOSSY = 20, OBSIDIAN = 19, AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, COBBLE = 4, LOG = 5, LEAVES = 7, SAND = 8, SNOW = 12, WATER = 15, BEDROCK = 16, LAVA = 17, ICE = 18;
const SANDSTONE = 21, GRAVEL = 22, GEM_ROCK = 37, SLATE = 88, BASALT = 89, CLAY = 106, CACTUS = 114, PUMPKIN = 115, GLOWSTONE = 133;
const COAL = 98, IRON = 99, GOLD = 100, DIAMOND = 101, RUBY = 102, EMERALD = 103, LAPIS = 104, AMETHYST = 105;
const TERRACOTTA = 107, MUD = 108, PODZOL = 109, RED_SAND = 110, RED_SANDSTONE = 111, COARSE = 112, MELON = 116, MUSHROOM = 117, BONE = 118, CORAL = 119, SPONGE = 120, CRYSTAL = 132, ORANGE = 42;
// [top block, soil under it] by biome
const SOIL = { plains: [GRASS, DIRT], forest: [GRASS, DIRT], blossom: [GRASS, DIRT], autumn: [PODZOL, DIRT], snow: [SNOW, DIRT], desert: [SAND, SAND], badlands: [RED_SAND, RED_SAND], swamp: [MUD, MUD], mushroom: [PODZOL, COARSE] };
// [block, shallowest, deepest, share of veins, 1 for those that are better further out], by rows under the surface
const ORES = [[COAL, 4, 70, 0.2, 0], [IRON, 8, 90, 0.17, 0], [LAPIS, 22, 80, 0.07, 1], [GOLD, 32, 110, 0.08, 1], [AMETHYST, 38, 110, 0.06, 1], [EMERALD, 52, 110, 0.045, 1], [RUBY, 60, 110, 0.045, 1], [DIAMOND, 72, 110, 0.04, 1]];
const CELL = 7;                        // one possible ore vein per cell of this size

// What grows at x: a trunk height, or 0. The highest of five neighbours wins, so
// treetops never run into each other.
const GROWS = { plains: 0.8, forest: 0.45, autumn: 0.55, blossom: 0.68, snow: 0.66, desert: 0.72, badlands: 0.85, swamp: 0.6, mushroom: 0.66 };
function plantAt(x) {
  const r = hash2(x, 1, SEED ^ 501);
  if (Math.abs(x) < 7) return 0;
  for (const d of [-2, -1, 1, 2]) if (hash2(x + d, 1, SEED ^ 501) >= r) return 0;
  if (r < GROWS[biomeAt(x)] || surfaceAt(x) > SEA) return 0;
  return 3 + Math.floor(hash2(x, 2, SEED ^ 502) * 3);
}
// Veins. The further out, the shallower the good ones start and the more there are.
function oreAt(x, y, depth, tier) {
  const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL), seed = hiddenSeed('ore', gx), r = hash2(gx, gy, seed ^ 601);
  const cx = gx * CELL + 1.5 + hash2(gx, gy, seed ^ 602) * (CELL - 4), cy = gy * CELL + 1.5 + hash2(gx, gy, seed ^ 603) * (CELL - 4);
  if (Math.hypot(x - cx, y - cy) > 0.7 + hash2(x, y, seed ^ 604) * 1.3) return 0;
  let at = 0;
  for (const [id, from, to, share, rare] of ORES) if (depth >= from * (1 - tier * 0.13 * rare) && depth <= to && r < (at += share * (1 + tier * 0.25 * rare))) return id;
  return 0;
}
// The rarest gems lie alone, one tile each, and up to twice as many further out:
// [block, shallowest, deepest, chance for a column].
export const GEMS = [[SAPPHIRE, 84, 106, 0.009], [BLACK_OPAL, 88, 106, 0.0055], [PINK_DIAMOND, 92, 106, 0.0035]];
export const moreGems = (tier) => 1 + tier * 0.25;
// Those of a column, as [x, y, block]. One that falls on a cave or a building isn't there.
export function gemsIn(cx) {
  const seed = hiddenSeed('gem', cx) ^ 611, tier = tierAt(cx * COL + COL / 2), out = [];
  GEMS.forEach(([id, from, to, chance], k) => {
    if (hash2(cx, k * 3, seed) >= chance * moreGems(tier)) return;
    const x = cx * COL + Math.floor(hash2(cx, k * 3 + 1, seed) * COL), top = surfaceAt(x) + from, rows = Math.min(surfaceAt(x) + to, H - 4) - top + 1;
    if (rows > 0) out.push([x, top + Math.floor(hash2(cx, k * 3 + 2, seed) * rows), id]);
  });
  return out;
}
// Winding tunnels everywhere, wide halls further down, and here and there a way in.
function isCave(x, y, depth) {
  if (depth < 6 && (Math.abs(x) < PLAIN + 8 || noise1D(x / 13, SEED ^ 303) < 0.76)) return false;
  const tunnel = noise2D(x / 19, y / 10, SEED ^ 301) * 0.7 + noise2D(x / 8, y / 6, SEED ^ 302) * 0.3;
  if (Math.abs(tunnel - 0.5) < 0.04 + Math.min(0.025, depth / 3000)) return true;
  return depth > 28 && noise2D(x / 24, y / 13, SEED ^ 304) > 0.77;
}

// --- plants ----------------------------------------------------------------------
// How far the leaves reach to either side, from the top row down. The trunk
// ends in the last row.
const CROWNS = { small: [1, 1, 1], round: [1, 2, 2, 1], tall: [0, 1, 1, 1, 1], pine: [0, 1, 1, 2, 1, 2], willow: [1, 2, 2] };
function treeAt(x, biome) { // [trunk, leaves, crown, rows of bare trunk]
  const r = hash2(x, 5, SEED ^ 503), tall = Math.floor(hash2(x, 2, SEED ^ 502) * 3);
  if (biome === 'snow') return [LOG, PINE_LEAVES, CROWNS.pine, 1 + (tall >> 1)];
  if (biome === 'autumn') return r < 0.5 ? [BIRCH_LOG, GOLDEN_LEAVES, CROWNS.tall, 2 + tall] : [LOG, GOLDEN_LEAVES, CROWNS.round, 2 + tall];
  if (biome === 'blossom') return [LOG, BLOSSOM_LEAVES, r < 0.3 ? CROWNS.small : CROWNS.round, 2 + tall];
  if (biome === 'swamp') return [LOG, LEAVES, CROWNS.willow, 3 + tall];
  if (biome === 'forest' && r < 0.3) return [BIRCH_LOG, LEAVES, CROWNS.tall, 2 + tall];
  return [LOG, LEAVES, r < 0.4 ? CROWNS.small : CROWNS.round, 2 + tall];
}
// What grows on open ground: [plant, share of the tiles], first match wins.
const FLORA = {
  plains: [[TALL_GRASS, 0.24], [BERRY_BUSH, 0.03]], forest: [[TALL_GRASS, 0.16], [BERRY_BUSH, 0.1]], autumn: [[BERRY_BUSH, 0.1], [DEAD_BUSH, 0.05]],
  blossom: [[TALL_GRASS, 0.2]], swamp: [[TALL_GRASS, 0.3], [BERRY_BUSH, 0.03]], snow: [[DEAD_BUSH, 0.05]], desert: [[DEAD_BUSH, 0.09]], badlands: [[DEAD_BUSH, 0.1]], mushroom: [[GLOW_SHROOM, 0.16]],
};
const FLOWERY = { plains: 0.6, forest: 0.75, blossom: 0.35, swamp: 0.8 }; // flowers stand together in patches
function floraAt(x, biome) {
  const patch = noise1D(x / 9, SEED ^ 511), r = hash2(x, 6, SEED ^ 512);
  if (patch > (FLOWERY[biome] || 1) && r < 0.6) return [POPPY, DAISY, BLUEBELL][Math.floor(hash2(Math.floor(x / 16), 7, SEED ^ 513) * 3)];
  let at = 0; const q = hash2(x, 10, SEED ^ 516); for (const [id, share] of FLORA[biome]) if (q < (at += share)) return id;
  return 0;
}

// --- rock --------------------------------------------------------------------------
// The rock of a region. `r` is a tile's own chance, `deep` its depth with a ragged edge.
function rockAt(region, x, y, r, deep) {
  const grain = noise2D(x / 6, y / 5, SEED ^ 921);
  if (region === 'moss') return grain > 0.58 ? MOSSY : deep > 42 ? SLATE : STONE;
  if (region === 'ice') return grain > 0.7 ? ICE : grain < 0.2 ? SNOW : FROST_ROCK;
  if (region === 'sand') return r > 0.985 ? BONE : grain > 0.72 ? RED_SANDSTONE : SANDSTONE;
  if (region === 'fungus') return r > 0.975 ? MUSHROOM : grain > 0.55 ? COARSE : MUD;
  if (region === 'crystal') return grain > 0.72 ? BASALT : VIOLET_ROCK;
  if (region === 'ember') return r > 0.985 ? GLOWSTONE : grain > 0.7 ? OBSIDIAN : grain < 0.25 ? BASALT : SCORCHED_ROCK;
  if (r > 0.97) return deep > 70 ? GLOWSTONE : r > 0.985 ? GRAVEL : COBBLE;
  return deep > 78 ? BASALT : deep > 42 ? SLATE : STONE;
}
// What stands on the floor and hangs from the ceiling of caves: [block, share].
const FLOOR = { moss: [TALL_GRASS, 0.3], fungus: [GLOW_SHROOM, 0.26], crystal: [CRYSTAL, 0.2], sand: [DEAD_BUSH, 0.07] };
const CEILING = { moss: [VINES, 0.34, 5], ice: [ICICLE, 0.36, 1], fungus: [VINES, 0.1, 3] };
const POOL = { moss: WATER, stone: WATER, ice: ICE, ember: LAVA };

// Returns the two layers, and `grown`: the tiles of fg that belong to a tree, cactus
// or giant mushroom. old: as it was when all of those stood in the background and
// the lobby was open land; `grown` then says what stood in bg.
function generate(cx, old = false) {
  const fg = new Uint8Array(AREA), bg = new Uint8Array(AREA), grown = new Uint8Array(AREA), x0 = cx * COL;
  const grow = (x, y, id) => { if (x >= x0 && x < x0 + COL && y >= 0) { const i = x - x0 + y * COL; if (!bg[i] && !fg[i]) fg[i] = grown[i] = id; } };
  const put = (x, y, id, layer = fg) => { if (x >= x0 && x < x0 + COL && y >= 0) { const i = x - x0 + y * COL; if (!layer[i] && !fg[i]) layer[i] = id; } };
  const tier = tierAt(x0 + COL / 2), caves = [], rocks = hiddenSeed('rock', cx) ^ 401, gems = gemsIn(cx); // rocks: Gem Rock is among them
  for (let x = x0; x < x0 + COL; x++) {
    const surf = surfaceAt(x), here = biomeAt(x), lake = surf > SEA, col = x - x0, edge = biomeAt(x - 6) !== here || biomeAt(x + 6) !== here;
    let biome = here;
    for (let y = SEA; lake && y < surf; y++) fg[col + y * COL] = biome === 'snow' && y === SEA ? ICE : WATER;
    for (let y = surf; y < H; y++) {
      const i = col + y * COL, depth = y - surf, r = hash2(x, y, rocks);
      const region = hasRegion(depth) && regionAt(x, depth); bg[i] = wallOf(region, depth);
      if (y >= H - 2) { fg[i] = BEDROCK; continue; }
      if (!(lake && depth < 5) && isCave(x, y, depth)) { if (y >= H - 9) fg[i] = LAVA; else if (region) caves.push(i); continue; }
      const soil = 3 + Math.floor(hash2(x, 3, SEED ^ 402) * 3);
      if (edge && depth > 0) biome = depth < 24 ? biomeAt(x + Math.round((noise1D(y / 4, SEED ^ 406) - 0.5) * 12)) : here; // landscapes meet in a ragged line
      if (depth <= soil) {
        const [top, under] = SOIL[biome], snowy = surf < 27 && depth < 2; // mountain tops are white
        if (lake) fg[i] = biome === 'swamp' ? MUD : depth ? (r < 0.15 ? CLAY : SAND) : r < 0.05 && biome !== 'snow' ? CORAL : r < 0.07 ? SPONGE : r < 0.2 ? CLAY : SAND;
        else fg[i] = snowy || (biome === 'snow' && depth < 2) ? SNOW : depth ? under : top;
        continue;
      }
      if (biome === 'badlands' && depth <= soil + 14) { const band = (y + Math.floor(noise1D(x / 24, SEED ^ 405) * 4)) % 7; fg[i] = band < 3 ? RED_SANDSTONE : band < 5 ? TERRACOTTA : band < 6 ? ORANGE : SANDSTONE; continue; }
      const deep = depth + (noise1D(x / 9, SEED ^ 403) - 0.5) * 10;
      const gem = gems.length && gems.find(([gx, gy]) => gx === x && gy === y);
      fg[i] = gem ? gem[2] : oreAt(x, y, depth, tier) || (r < 0.005 + tier * 0.0015 ? GEM_ROCK : rockAt(region, x, y, r, deep));
    }
  }
  furnish(fg, x0, caves);
  // Trees are solid, as in every other world: one cut at the trunk brings a whole one
  // down (treeAbove).
  const trees = [];
  for (let x = x0 - 2; x < x0 + COL + 2; x++) { // treetops reach over from the columns beside this one
    if (!old && Math.abs(x) <= LOBBY + 2) continue; // the lobby has its own
    const tall = plantAt(x); if (!tall) continue;
    const y = surfaceAt(x) - 1, biome = biomeAt(x);
    if (isCave(x, y + 1, 0)) continue;
    if (biome === 'mushroom' && hash2(x, 4, SEED) < 0.7) { // giant ones
      for (let i = 0; i < tall; i++) grow(x, y - i, BONE);
      for (let dx = -2; dx <= 2; dx++) grow(x + dx, y - tall, MUSHROOM);
      for (let dx = -1; dx <= 1; dx++) grow(x + dx, y - tall - 1, MUSHROOM);
      continue;
    }
    if (biome === 'desert' || biome === 'badlands') { for (let i = 0; i < 1 + (tall >> 1); i++) grow(x, y - i, CACTUS); continue; }
    const [trunk, leaves, crown, bare] = treeAt(x, biome);
    for (let i = 0; i < bare + (crown === CROWNS.pine ? 0 : crown.length >> 1); i++) grow(x, y - i, trunk);
    trees.push([x, y - bare, leaves, crown]);
    if (tall === 5 && surfaceAt(x + 2) <= SEA && (biome === 'plains' || biome === 'swamp')) put(x + 2, surfaceAt(x + 2) - 1, biome === 'plains' ? PUMPKIN : MELON);
  }
  // the leaves come after all trunks, and each vine after all leaves
  for (const [x, y, leaves, crown] of trees) crown.forEach((reach, i) => { for (let dx = -reach; dx <= reach; dx++) grow(x + dx, y - crown.length + 1 + i, leaves); });
  for (const [x, y, , crown] of trees) if (crown === CROWNS.willow) for (const dx of [-2, -1, 1, 2]) for (let i = 1; i <= Math.floor(hash2(x + dx, 8, SEED ^ 514) * 4); i++) if (y + i < surfaceAt(x + dx)) put(x + dx, y + i, VINES, bg);
  for (let x = x0; x < x0 + COL; x++) {
    const surf = surfaceAt(x), biome = biomeAt(x), r = hash2(x, 9, SEED ^ 515);
    if (surf <= SEA) { if (Math.abs(x) > 4 && !isCave(x, surf, 0) && fg[x - x0 + surf * COL] !== SNOW) { const id = floraAt(x, biome); if (id) put(x, surf - 1, id, bg); } else if (biome === 'snow' && r < 0.05) put(x, surf - 1, DEAD_BUSH, bg); continue; }
    if (biome === 'snow') continue; // frozen over
    for (let i = 1, n = r < 0.35 ? Math.min(surf - SEA - 1, 1 + Math.floor(r * 17)) : 0; i <= n; i++) bg[x - x0 + (surf - i) * COL] = KELP;
    if (biome === 'swamp' && r > 0.72) fg[x - x0 + SEA * COL] = LILY_PAD;
  }
  build(x0, x0 + COL, (k) => hiddenSeed('ruins', k) ^ 801, { surfaceAt, biomeAt, regionAt, tierAt, sea: SEA }, (x, y, f, b) => {
    if (y < 0 || y >= H - 2) return; const i = x - x0 + y * COL; fg[i] = f; grown[i] = 0; if (b !== undefined) bg[i] = b;
  });
  if (!old && inLobby(cx)) for (const [k, [f, b]] of LOOK.tiles) {
    const [x, y] = k.split(',').map(Number); if (x < x0 || x >= x0 + COL) continue;
    const i = x - x0 + y * COL; if (f !== undefined) fg[i] = f; if (b !== undefined) bg[i] = b; grown[i] = 0;
  }
  if (cx === 0) { const s = surfaceAt(0); fg[s * COL] = MAIN_DOOR; }
  return { fg, bg, grown };
}
// Pools, plants, icicles and crystals in the caves of a column.
function furnish(fg, x0, caves) {
  const rock = (x, y) => { const depth = y - surfaceAt(x); return !isCave(x, y, depth); };
  for (const i of caves) {
    const col = i % COL, x = x0 + col, y = (i - col) / COL, depth = y - surfaceAt(x);
    if (isSolid(fg[i + COL])) { // a floor
      const region = regionAt(x, depth), r = hash2(x, y, SEED ^ 701);
      if (POOL[region] && noise1D(x / 7, SEED ^ 702 ^ y) > (region === 'ember' ? 0.5 : 0.66) && rock(x - 1, y + 1) && rock(x + 1, y + 1) && rock(x, y + 2)) { fg[i + COL] = POOL[region]; continue; }
      const [id, share] = FLOOR[region] || [CRYSTAL, y > 95 ? 0.05 : 0];
      if (r < share) fg[i] = id;
    } else if (isSolid(fg[i - COL]) && !fg[i]) { // a ceiling
      const [id, share, long] = CEILING[regionAt(x, depth)] || [0, 0, 0], r = hash2(x, y, SEED ^ 703);
      if (r < share) for (let n = 0; n < 1 + Math.floor(r / share * long) && !fg[i + n * COL] && !fg[i + (n + 1) * COL]; n++) fg[i + n * COL] = id;
    }
  }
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
const TRUNKS = new Set([LOG, BIRCH_LOG]), TOPS = new Set([LEAVES, PINE_LEAVES, GOLDEN_LEAVES, BLOSSOM_LEAVES]);
const without = ({ id, _stage, ...rest }) => rest; // numbers and such that only mean something while loaded
const EMPTY = '', OLD_EARTH = new Set([0, DIRT, STONE]);

export class OpenWorld {
  constructor() {
    this.name = OPEN; this.open = true;
    this.minX = -LIMIT; this.maxX = LIMIT; this.h = H;
    this.owner = null; this.access = []; this.isPublic = true;
    this.trees = []; this.locks = []; this.signs = {}; this.doors = {}; this.tiles = {}; this.meta = {};
    this.nextEntityId = 1;
    this.columns = new Map(); // column number -> { cx, fg, bg, changed, extras, packed, viewers, idle }
    const y = surfaceAt(0); this.spawn = { x: 0.5, y };
    // Kept free for the lobby: only staff can change anything here.
    this.lobby = { x0: -LOBBY, y0: Math.max(0, y - LOBBY), x1: LOBBY, y1: y + LOBBY };
  }
  surfaceAt(x) { return surfaceAt(x); }
  // The boards of the lobby, and what a sign says: those of the lobby have a text until staff write another.
  get boards() { return LOOK.boards; }
  signText(k) { const [x, y] = k.split(',').map(Number); return this.signs[k] ?? (blockSpecial(this.get(x, y)) === 'sign' && LOOK.signs[k]) ?? ''; }
  signsIn(cx) { const all = {}; for (const k of new Set([...Object.keys(LOOK.signs), ...Object.keys(this.signs)])) if (columnOf(parseInt(k, 10)) === cx) { const text = this.signText(k); if (text) all[k] = text; } return all; }
  // Did somebody put this block here, or was it always there?
  isBuilt(x, y, layer) {
    const cx = columnOf(x); if (this.untouched?.cx !== cx) this.untouched = { cx, ...generate(cx) };
    const id = this.get(x, y, layer); return id !== AIR && id !== this.untouched[layer][x - cx * COL + y * COL];
  }
  // The tree that grew at x by itself, as the land was made: [x, y, block] from
  // the bottom of the trunk up, then the treetop. Empty when there never was one.
  // lands: columns as they were made, kept between calls.
  wildTree(x, lands = new Map()) {
    const was = (tx, ty, layer = 'grown') => { const cx = columnOf(tx); if (!lands.has(cx)) lands.set(cx, generate(cx)); return lands.get(cx)[layer][tx - cx * COL + ty * COL]; };
    let y = surfaceAt(x) - 1; if (!TRUNKS.has(was(x, y))) return { tiles: [], was };
    const tiles = [], seen = new Set(); for (; TRUNKS.has(was(x, y)); y--) tiles.push([x, y, was(x, y)]);
    for (const next = [[x, y], [x - 1, y + 1], [x + 1, y + 1]]; next.length;) {
      const [tx, ty] = next.pop(), key = `${tx},${ty}`;
      if (seen.has(key) || Math.abs(tx - x) > 4) continue; seen.add(key);
      if (!TOPS.has(was(tx, ty))) continue;
      tiles.push([tx, ty, was(tx, ty)]); next.push([tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]);
    }
    return { tiles, was };
  }
  // The layer in which this tile of a wild tree still stands, or null. Those that were
  // inside a lock when trees became solid are in the background, as their owners knew them.
  standsIn([x, y, id]) { return ['fg', 'bg'].find((layer) => this.get(x, y, layer) === id) || null; }
  // What comes down when its trunk is cut at x, y: [x, y, block, layer]. Built walls stay. Null if it isn't a trunk.
  treeAbove(x, y) {
    const { tiles } = this.wildTree(x); if (!tiles.some(([tx, ty, id]) => tx === x && ty === y && TRUNKS.has(id))) return null;
    return tiles.filter(([, ty, id]) => ty < y || TOPS.has(id)).map((t) => [...t, this.standsIn(t)]).filter(([, , , layer]) => layer);
  }
  // One cut tree of a column grows back, if nobody has used its place. Returns the new
  // tiles as [x, y, block, layer]. taken(x, y): is somebody or something there right now?
  regrow(cx, taken = () => false) {
    const from = Math.floor(Math.random() * COL), lands = new Map();
    for (let i = 0; i < COL; i++) {
      const x = cx * COL + (from + i) % COL, { tiles, was } = this.wildTree(x, lands);
      const gone = tiles.filter(([tx, ty, id]) => this.get(tx, ty) !== id); if (!gone.length) continue;
      const base = tiles[0][1] + 1, free = ([tx, ty, id]) => [AIR, id].includes(this.get(tx, ty)) && !lockAt(this.locks, tx, ty) && !this.trees.some((t) => t.x === tx && t.y === ty);
      if (this.get(x, base) !== was(x, base, 'fg') || !tiles.every(free) || gone.some(([tx, ty, id]) => ![AIR, id].includes(this.get(tx, ty, 'bg')) || taken(tx, ty))) continue;
      const now = []; for (const [tx, ty, id] of gone) { if (this.get(tx, ty, 'bg')) { this.set(tx, ty, AIR, 'bg'); now.push([tx, ty, AIR, 'bg']); } this.set(tx, ty, id); now.push([tx, ty, id, 'fg']); }
      return now;
    }
    return [];
  }
  inBounds(x, y) { return x >= this.minX && x < this.maxX && y >= 0 && y < H; }
  get(x, y, layer = 'fg') {
    if (!this.inBounds(x, y)) return AIR;
    const c = this.columns.get(x >> 5); return c ? c[layer][(x & 31) + y * COL] : BEDROCK;
  }
  // Is the wall here just the earth itself? Nobody can dig that away.
  isEarth(x, y) { const wall = earthAt(x, y); return wall !== 0 && this.get(x, y, 'bg') === wall; }
  set(x, y, type, layer = 'fg', force = false) {
    const c = this.inBounds(x, y) && this.columns.get(x >> 5); if (!c) return false;
    const i = (x & 31) + y * COL;
    if (!force && layer === 'fg' && isUnbreakable(c.fg[i])) return false;
    if (layer === 'bg' && !type) type = earthAt(x, y);
    c[layer][i] = type & 0xff; c.changed = true; c.packed = null;
    return true;
  }

  // Bring a column into memory. Returns it, and hands stored drops to `onDrops`.
  load(cx, onDrops = () => {}) {
    let c = this.columns.get(cx); if (c) return c;
    if (cx * COL < this.minX || cx * COL >= this.maxX) return null;
    const { fg, bg } = generate(cx);
    c = { cx, fg, bg, changed: false, extras: EMPTY, packed: null, viewers: new Set(), idle: 0 };
    const saved = readJson(fileOf(cx)); // a damaged file is set aside, not overwritten
    if (saved) {
      try { c.fg = unpack(saved.fg); c.bg = unpack(saved.bg); }
      catch (e) { setAside(fileOf(cx), e.message); saved.extras = {}; }
      // Stored before the earth had regions, when it could be dug away too.
      if (!saved.v) for (let col = 0; col < COL; col++) { const x = cx * COL + col; for (let y = surfaceAt(x) + 1; y < H; y++) { const i = col + y * COL; if (OLD_EARTH.has(c.bg[i])) c.bg[i] = earthAt(x, y); } }
      const { trees = [], locks = [], signs = {}, doors = {}, tiles = {}, drops = [] } = saved.extras || {};
      for (const t of withoutOreTrees(trees)) this.trees.push({ id: this.nextEntityId++, ...t });
      for (const l of locks) this.locks.push({ id: this.nextEntityId++, ...l });
      Object.assign(this.signs, signs); Object.assign(this.doors, doors); Object.assign(this.tiles, oldSeedsInTiles(tiles));
      if (!(saved.v >= 3)) this.fillPits(c, trees);
      if (!(saved.v >= 4)) this.raiseTrees(c, trees);
      if (inLobby(cx) && saved.lobby !== LOBBY_AS) this.furnishLobby(c, trees);
      c.extras = saved.extras ? JSON.stringify(saved.extras) : EMPTY;
      this.columns.set(cx, c); onDrops(oldSeedsOnGround(drops)); return c;
    }
    this.columns.set(cx, c); return c;
  }
  // Also those that reach in from the columns beside this one, loaded or not.
  locksAround(c) { return [...this.locks, ...[c.cx - 1, c.cx + 1].flatMap((cx) => (readJson(fileOf(cx))?.extras || {}).locks || [])]; }
  // From before trees were solid: bring what still stands forward from the background.
  // Land inside a lock stays as its owner knows it, and so do planted trees and all that
  // was built. In the lobby, low trees take the place of the tall ones.
  raiseTrees(c, trees) {
    const was = generate(c.cx, true).grown, now = generate(c.cx).grown, locks = this.locksAround(c);
    for (let i = 0; i < AREA; i++) {
      if (!was[i] && !now[i]) continue;
      const x = c.cx * COL + i % COL, y = Math.floor(i / COL), stood = was[i] && c.bg[i] === was[i];
      if (lockAt(locks, x, y) || trees.some((t) => t.x === x && t.y === y)) continue;
      if (stood && now[i] !== was[i]) { c.bg[i] = earthAt(x, y); c.changed = true; }
      if (!now[i] || c.fg[i]) continue;
      if (stood ? true : !was[i] && (!c.bg[i] || getBlockDef(c.bg[i]).clings)) { c.fg[i] = now[i]; c.bg[i] = earthAt(x, y); c.changed = true; }
    }
  }
  // From before the lobby was protected: put back what was dug out of its land,
  // or people would fall in and could not dig their way out. Rooms with a built
  // wall, land inside a lock and planted trees stay as they are.
  fillPits(c, trees) {
    const { x0, x1, y1 } = this.lobby; if (c.cx * COL > x1 || c.cx * COL + COL <= x0) return;
    const land = generate(c.cx), locks = this.locksAround(c);
    for (let x = Math.max(x0, c.cx * COL); x <= Math.min(x1, c.cx * COL + COL - 1); x++) for (let y = surfaceAt(x); y <= y1; y++) {
      const i = (x & 31) + y * COL;
      if (c.fg[i] || !land.fg[i] || c.bg[i] !== land.bg[i] || lockAt(locks, x, y) || trees.some((t) => t.x === x && t.y === y)) continue;
      c.fg[i] = land.fg[i]; c.changed = true;
    }
  }
  // Stored before the lobby looked like this, or before it was last reset: build it now and
  // fill what was dug out below it. Signs and doors that staff set up go back to what they were.
  // Land inside a lock, planted trees, and machines with something in them stay as they are.
  furnishLobby(c, trees) {
    const now = generate(c.cx), locks = this.locksAround(c), used = (k) => k in this.tiles;
    for (const all of [this.signs, this.doors]) for (const k of Object.keys(all)) { const [x, y] = k.split(',').map(Number); if (columnOf(x) === c.cx && Math.abs(x) <= LOBBY && y <= this.lobby.y1 && c.fg[(x & 31) + y * COL] !== MAIN_DOOR && !lockAt(locks, x, y)) delete all[k]; }
    for (const k of LOOK.tiles.keys()) {
      const [x, y] = k.split(',').map(Number); if (columnOf(x) !== c.cx || used(k) || lockAt(locks, x, y) || trees.some((t) => t.x === x && t.y === y)) continue;
      const i = (x & 31) + y * COL; c.fg[i] = now.fg[i]; c.bg[i] = now.bg[i];
    }
    this.fillPits(c, trees); c.changed = true;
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
      if (!c || this.columns.get(c.cx) !== c) continue; // stored and put away already: its locks and machines are no longer here
      const e = all.get(c.cx), text = e ? JSON.stringify(e) : EMPTY;
      if (c.changed || text !== c.extras) out.push([c, text]);
    }
    return out;
  }
  store(c, extras) {
    const [fg, bg] = this.packed(c);
    writeFileSoon(fileOf(c.cx), `{"v":4,${inLobby(c.cx) ? `"lobby":"${LOBBY_AS}",` : ''}"fg":"${fg}","bg":"${bg}"${extras ? `,"extras":${extras}` : ''}}`);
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
