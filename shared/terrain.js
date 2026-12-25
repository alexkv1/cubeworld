// The shape of the wilderness, worked out from coordinates alone, so the server
// and the browser agree on it without sending any of it.
import { SANDSTONE, MOSSY_STONE, MUD, FROST_ROCK, VIOLET_ROCK, SCORCHED_ROCK } from './blocks.js';

export const SEED = 0x51ab7e, GROUND = 52;  // the row around which the surface rolls
export const SEA = GROUND + 7;              // hollows deeper than this are lakes
export const PLAIN = 26;                    // around the Main Door the ground is level

// --- noise, 0..1 ----------------------------------------------------------------
export const smooth = (t) => t * t * (3 - 2 * t);
function vhash(i, seed) { let h = seed ^ (i * 374761393); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise1D(x, seed) {
  const x0 = Math.floor(x), fx = smooth(x - x0);
  return vhash(x0, seed) + (vhash(x0 + 1, seed) - vhash(x0, seed)) * fx;
}
export function hash2(x, y, seed) { let h = seed ^ (x * 374761393) ^ (y * 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise2D(x, y, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0);
  const a = hash2(x0, y0, seed), b = hash2(x0 + 1, y0, seed), c = hash2(x0, y0 + 1, seed), d = hash2(x0 + 1, y0 + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// --- the surface ------------------------------------------------------------------
// Hills everywhere, and here and there mountains. Level around the door.
export function surfaceAt(x) {
  const hills = (noise1D(x / 95, SEED) - 0.5) * 34 + (noise1D(x / 31, SEED ^ 11) - 0.5) * 12 + (noise1D(x / 10, SEED ^ 23) - 0.5) * 4;
  const peaks = Math.max(0, noise1D(x / 210, SEED ^ 37) - 0.6) * 62 * Math.min(1, Math.abs(x) / 600);
  return Math.max(14, Math.round(GROUND + (hills - peaks) * smooth(Math.max(0, Math.min(1, (Math.abs(x) - PLAIN) / 60)))));
}

// Landscapes are about LAND tiles wide, and two of a kind are never neighbours.
const LAND = 110, LANDS = [['plains', 4], ['forest', 4], ['snow', 3], ['desert', 3], ['swamp', 3], ['autumn', 2], ['blossom', 2], ['badlands', 2], ['mushroom', 2]];
const pick = (list, r) => { let at = r * list.reduce((n, [, w]) => n + w, 0); for (const [name, w] of list) if ((at -= w) < 0) return name; return list[0][0]; };
const landOf = new Map(); // number of the landscape -> its kind
function landscape(k) {
  let kind = landOf.get(k); if (kind) return kind;
  const roll = (i, n) => pick(LANDS, hash2(i, n, SEED ^ 77)); kind = roll(k, 0);
  if (k % 2) for (let n = 1; kind === roll(k - 1, 0) || kind === roll(k + 1, 0); n++) kind = roll(k, n); // the odd ones give way
  if (landOf.size > 4000) landOf.clear();
  landOf.set(k, kind); return kind;
}
const startOf = (k) => k * LAND + (hash2(k, 1, SEED ^ 79) - 0.5) * 70;
export function biomeAt(x) {
  if (Math.abs(x) < 150) return 'plains';
  const k = Math.floor(x / LAND);
  return landscape(x < startOf(k) ? k - 1 : x >= startOf(k + 1) ? k + 1 : k);
}

// --- underground --------------------------------------------------------------------
// The rock changes from place to place. Near the surface it goes with the
// landscape above; further down it can be anything.
const WIDE = 72, HIGH = 30, TOP = 5;
const UNDER = { snow: 'ice', desert: 'sand', badlands: 'sand', swamp: 'moss', mushroom: 'fungus' };
const ROWS = [
  [['stone', 6], ['moss', 3], ['fungus', 4], ['crystal', 2], ['ice', 2], ['sand', 3]],
  [['stone', 5], ['moss', 2], ['fungus', 3], ['crystal', 5], ['ice', 2], ['ember', 3]],
  [['stone', 4], ['fungus', 1], ['crystal', 5], ['ice', 1], ['ember', 8]],
];
export function regionAt(x, depth) {
  const wx = x + (noise2D(x / 11, depth / 9, SEED ^ 901) - 0.5) * 26, wy = depth - TOP + (noise2D(x / 13, depth / 9, SEED ^ 902) - 0.5) * 18;
  const row = Math.max(0, Math.floor(wy / HIGH)), col = Math.floor((wx + row * 31) / WIDE), r = hash2(col, row, SEED ^ 903);
  if (row) return pick(ROWS[Math.min(row, ROWS.length) - 1], r);
  return UNDER[biomeAt((col + 0.5) * WIDE)] || (r < 0.35 ? 'moss' : 'stone');
}
const WALLS = { stone: 3, moss: MOSSY_STONE, ice: FROST_ROCK, sand: SANDSTONE, fungus: MUD, crystal: VIOLET_ROCK, ember: SCORCHED_ROCK };
// The earth behind the ground: dirt, then the rock of the region. It is always
// there: where a wall is broken or dug away, this is what remains. 0 in the open air.
export const wallOf = (region, depth) => (depth <= 0 ? 0 : region ? WALLS[region] : 2);
export const hasRegion = (depth) => depth >= TOP;
export function earthAt(x, y) { const depth = y - surfaceAt(x); return wallOf(hasRegion(depth) && regionAt(x, depth), depth); }
