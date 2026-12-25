// Splicing (Growtopia-style: two seeds -> a new seed) and crafting
// (Cubic-Castles-style: materials -> item). Shared by server and browser.
import { seedIdFor } from './items.js';

// --- splicing ------------------------------------------------------------
// Combine two different seeds to discover a new seed. Keyed by the sorted
// pair of BLOCK ids the seeds grow.
// A big Growtopia-style splice tree. From a handful of base seeds (dirt, stone,
// lava, sand, glass, wood, grass, leaves — buyable or from breaking) you splice
// your way up to colours, metals, gems and special blocks. Each [a,b,out] means
// seed(a) + seed(b) -> seed(out). Every unordered pair is unique.
const SPLICE_DEFS = [
  // --- base tree (the classic starters) ---
  [2, 3, 1],    // dirt  + stone  => grass
  [2, 17, 6],   // dirt  + lava   => planks
  [1, 8, 12],   // grass + sand   => snow
  [1, 3, 4],    // grass + stone  => cobblestone
  [12, 17, 15], // snow  + lava   => water
  [8, 17, 9],   // sand  + lava   => brick
  [3, 9, 11],   // stone + brick  => stone bricks
  // --- primary wools ---
  [17, 7, 27],  // lava  + leaves => red wool
  [8, 10, 29],  // sand  + glass  => yellow wool
  [3, 10, 31],  // stone + glass  => blue wool
  [1, 7, 30],   // grass + leaves => green wool
  [7, 10, 34],  // leaves+ glass  => white wool
  [5, 17, 35],  // wood  + lava   => black wool
  // --- secondary wools (mix) ---
  [27, 29, 28], // red   + yellow => orange wool
  [27, 31, 32], // red   + blue   => purple wool
  [27, 34, 33], // red   + white  => pink wool
  // --- metals & gems ---
  [3, 8, 23],   // stone + sand   => iron
  [23, 29, 13], // iron  + yellow => gold
  [13, 23, 24], // gold  + iron   => diamond
  [24, 27, 25], // diamond+ red   => ruby
  [24, 30, 26], // diamond+ green => emerald
  // --- special blocks ---
  [3, 17, 19],  // stone + lava   => obsidian
  [3, 7, 20],   // stone + leaves => mossy stone
  [8, 12, 21],  // sand  + snow   => sandstone
  [10, 13, 14], // glass + gold   => lamp
  [6, 17, 36],  // planks+ lava   => bounce pad
  [10, 12, 18], // glass + snow   => ice
];

export const SPLICES = {};
for (const [a, b, out] of SPLICE_DEFS) {
  const sa = seedIdFor(a), sb = seedIdFor(b);
  const key = sa < sb ? `${sa}+${sb}` : `${sb}+${sa}`;
  SPLICES[key] = seedIdFor(out);
}

export function spliceResult(seedA, seedB) {
  if (seedA === seedB) return null;
  const key = seedA < seedB ? `${seedA}+${seedB}` : `${seedB}+${seedA}`;
  return SPLICES[key] || null;
}

// List of splice recipes for the UI (inputs are seed ids).
export const SPLICE_LIST = SPLICE_DEFS.map(([a, b, out]) => ({
  a: seedIdFor(a), b: seedIdFor(b), out: seedIdFor(out),
}));

// --- crafting ------------------------------------------------------------
// inputs consumed -> output produced (optionally also costs gems).
export const CRAFTING = [
  { inputs: [[5, 1]], output: [6, 4] },                 // 1 log -> 4 planks
  { inputs: [[6, 4]], output: [39, 1] },                // 4 planks -> door
  { inputs: [[6, 6]], output: [40, 1] },                // 6 planks -> sign
  { inputs: [[4, 4]], output: [11, 4] },                // 4 cobble -> 4 stone bricks
  { inputs: [[3, 8], [17, 1]], output: [19, 2] },       // stone+lava -> obsidian
  { inputs: [[13, 4], [23, 4]], output: [24, 1] },      // gold+iron -> diamond
  { inputs: [[24, 2], [27, 2]], output: [25, 1] },      // diamond+red -> ruby
  { inputs: [[24, 2], [30, 2]], output: [26, 1] },      // diamond+green -> emerald
  { inputs: [[10, 4], [13, 1]], output: [14, 1] },      // glass+gold -> lamp
  { inputs: [[6, 4]], output: [501, 1] },               // planks -> wood pickaxe
  { inputs: [[3, 3], [6, 2]], output: [502, 1] },       // stone pickaxe
  { inputs: [[23, 3], [6, 2]], output: [503, 1] },      // iron pickaxe
  { inputs: [[24, 3], [6, 2]], output: [504, 1] },      // diamond pickaxe
  { inputs: [[6, 4], [23, 1]], output: [505, 1] },      // wrench
  { inputs: [[3, 8], [13, 2]], output: [38, 1] },       // world lock
  { inputs: [[6, 2], [33, 2]], output: [36, 1] },       // bounce pad
];
