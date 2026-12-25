// Splicing (Growtopia-style: two seeds -> a new seed) and crafting
// (Cubic-Castles-style: materials -> item). Shared by server and browser.
import { seedIdFor, ITEMS, EGG, MILK, OMELETTE, CAKE, GEL, BAT_WING, GLOW_CAP, OLD_BONE, POTION, SLIME_CROWN, BONE_SWORD,
  IRON_BAR, GOLD_BAR, STAR_SHARD, MAGMA_CORE, FROST_SHARD, STINGER, MOON_DUST, MOON_SWORD, IRON_SWORD, RUBY_SWORD, DIAMOND_SWORD, STAR_SWORD, IRON_ARMOR, EMERALD_ARMOR, DIAMOND_ARMOR, FIREWORK, SPRAY, SUPER_SPRAY } from './items.js';
import { ORE, FURNACE, BIRCH_LOG } from './blocks.js';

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
  [2, 8, 22],   // dirt  + sand   => gravel
  // --- more wools ---
  [34, 35, 57], [34, 57, 58], [30, 31, 59], [29, 30, 60], [32, 33, 61], [28, 35, 62], [31, 34, 63],
  // --- concretes: gravel + the matching wool ---
  [22, 34, 41], [22, 28, 42], [22, 61, 43], [22, 63, 44], [22, 29, 45], [22, 60, 46], [22, 33, 47], [22, 57, 48],
  [22, 58, 49], [22, 59, 50], [22, 32, 51], [22, 31, 52], [22, 62, 53], [22, 30, 54], [22, 27, 55], [22, 35, 56],
  // --- stained glass: glass + wool ---
  [10, 27, 64], [10, 28, 65], [10, 29, 66], [10, 30, 67], [10, 31, 68], [10, 32, 69], [10, 33, 70], [10, 35, 71],
  // --- neon: lamp + wool ---
  [14, 34, 72], [14, 27, 73], [14, 30, 74], [14, 31, 75], [14, 29, 76], [14, 59, 77], [14, 33, 78], [14, 28, 79],
  // --- planks, stones, bricks ---
  [6, 34, 80], [6, 62, 81], [6, 35, 82], [6, 28, 83], [6, 30, 84],
  [3, 27, 85], [3, 34, 86], [3, 57, 87], [3, 35, 88], [17, 19, 89], [34, 86, 90], [35, 90, 91], [31, 90, 92], [3, 22, 93],
  [9, 31, 94], [9, 35, 95], [9, 28, 96], [9, 34, 97],
  // --- ores: stone + the metal, gem or dye ---
  [3, 5, 98], [3, 23, 99], [3, 13, 100], [3, 24, 101], [3, 25, 102], [3, 26, 103], [3, 31, 104], [3, 32, 105],
  // --- nature ---
  [8, 15, 106], [17, 106, 107], [2, 15, 108], [2, 7, 109], [8, 27, 110], [21, 27, 111], [2, 22, 112], [1, 29, 113],
  [8, 30, 114], [7, 28, 115], [7, 15, 116], [1, 5, 117], [2, 34, 118], [15, 33, 119], [15, 29, 120], [5, 6, 121],
  [6, 23, 122], [6, 7, 123], [15, 34, 124], [15, 30, 125],
  // --- metals and treasures ---
  [23, 28, 126], [23, 34, 127], [13, 126, 128], [10, 24, 129], [24, 32, 130], [17, 27, 131], [18, 32, 132], [14, 17, 133],
];

// Splice rarity: base seeds count 1, a splice is the sum of its two parents.
// Growing time follows the same curve Growtopia uses (r^3 + 30r seconds).
export const SPLICE_RARITY = {};
{
  const parents = new Map(SPLICE_DEFS.map(([a, b, out]) => [out, [a, b]]));
  const calc = (id) => (SPLICE_RARITY[id] ??= parents.has(id) ? parents.get(id).reduce((n, p) => n + calc(p), 0) : 1);
  for (const d of Object.values(ITEMS)) if (d.kind === 'seed') { const r = calc(d.grows); d.growSecs = r ** 3 + 30 * r; }
}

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
  { inputs: [[6, 4]], output: [501, 1] },               // planks -> wood pickaxe
  { inputs: [[3, 3], [6, 2]], output: [502, 1] },       // stone pickaxe
  { inputs: [[3, 20], [ORE.coal, 5]], output: [FURNACE, 1] }, // stone + coal -> furnace
  { inputs: [[6, 4]], output: [39, 1] },                // 4 planks -> door
  { inputs: [[6, 6]], output: [40, 1] },                // 6 planks -> sign
  { inputs: [[4, 4]], output: [11, 4] },                // 4 cobble -> 4 stone bricks
  { inputs: [[3, 8], [17, 1]], output: [19, 2] },       // stone+lava -> obsidian
  { inputs: [[13, 4], [23, 4]], output: [24, 1] },      // gold+iron -> diamond
  { inputs: [[24, 2], [27, 2]], output: [25, 1] },      // diamond+red -> ruby
  { inputs: [[24, 2], [30, 2]], output: [26, 1] },      // diamond+green -> emerald
  { inputs: [[10, 4], [13, 1]], output: [14, 1] },      // glass+gold -> lamp
  { inputs: [[23, 3], [6, 2]], output: [503, 1] },      // iron pickaxe
  { inputs: [[24, 3], [6, 2]], output: [504, 1] },      // diamond pickaxe
  { inputs: [[6, 4], [35, 1]], output: [510, 1] },      // fishing rod
  { inputs: [[3, 8], [13, 2]], output: [38, 1] },       // world lock
  { inputs: [[6, 2], [33, 2]], output: [36, 1] },       // bounce pad
  { inputs: [[GEL, 4], [GLOW_CAP, 1]], output: [POTION, 2] },
  { inputs: [[6, 6], [23, 4], [BAT_WING, 2]], output: [640, 1] }, // planks, iron, bat wings -> sword
  { inputs: [[OLD_BONE, 12], [GEL, 6]], output: [BONE_SWORD, 1] },
  { inputs: [[GEL, 20], [13, 4]], output: [SLIME_CROWN, 1] },     // gel + gold -> wakes the boss
  { inputs: [[EGG, 3], [MILK, 1]], output: [OMELETTE, 1] },
  { inputs: [[EGG, 2], [MILK, 2], [113, 1]], output: [CAKE, 1] }, // eggs, milk, hay
  { inputs: [[BIRCH_LOG, 1]], output: [6, 4] },
];

// --- at a Furnace (server/features/furnace.js) -----------------------------
// Each step needs ore from further down than the one before.
export const SMELTING = [
  { tab: 'smelt', inputs: [[ORE.iron, 2], [ORE.coal, 1]], output: [IRON_BAR, 1], xp: 2 },
  { tab: 'smelt', inputs: [[ORE.gold, 2], [ORE.coal, 1]], output: [GOLD_BAR, 1], xp: 4 },
  { tab: 'smelt', inputs: [[8, 2], [ORE.coal, 1]], output: [10, 4], xp: 1 },      // sand -> glass
  { tab: 'smelt', inputs: [[106, 4], [ORE.coal, 1]], output: [9, 6], xp: 1 },     // clay -> brick
  { tab: 'gear', inputs: [[IRON_BAR, 8], [6, 4]], output: [IRON_SWORD, 1], xp: 20 },
  { tab: 'gear', inputs: [[IRON_BAR, 14]], output: [IRON_ARMOR, 1], xp: 25 },
  { tab: 'gear', inputs: [[IRON_BAR, 12], [6, 4]], output: [503, 1], xp: 25 },
  { tab: 'gear', inputs: [[GOLD_BAR, 6], [ORE.ruby, 10], [STINGER, 5]], output: [RUBY_SWORD, 1], xp: 60 },
  { tab: 'gear', inputs: [[GOLD_BAR, 8], [ORE.emerald, 14]], output: [EMERALD_ARMOR, 1], xp: 70 },
  { tab: 'gear', inputs: [[GOLD_BAR, 6], [ORE.diamond, 10]], output: [504, 1], xp: 80 },
  { tab: 'gear', inputs: [[GOLD_BAR, 8], [ORE.amethyst, 10], [MOON_DUST, 12]], output: [MOON_SWORD, 1], xp: 90 },
  { tab: 'gear', inputs: [[GOLD_BAR, 10], [ORE.diamond, 16], [MAGMA_CORE, 6]], output: [DIAMOND_SWORD, 1], xp: 120 },
  { tab: 'gear', inputs: [[GOLD_BAR, 14], [ORE.diamond, 24], [FROST_SHARD, 10]], output: [DIAMOND_ARMOR, 1], xp: 140 },
  { tab: 'gear', inputs: [[DIAMOND_SWORD, 1], [STAR_SHARD, 20], [MAGMA_CORE, 12]], output: [STAR_SWORD, 1], xp: 300 },
  { tab: 'other', inputs: [[ORE.amethyst, 3], [GLOW_CAP, 1]], output: [POTION, 2], xp: 5 },
  { tab: 'other', inputs: [[ORE.lapis, 2], [ORE.coal, 1]], output: [FIREWORK, 3], xp: 2 },
  { tab: 'other', inputs: [[ORE.lapis, 6], [2, 10]], output: [SPRAY, 2], xp: 4 },
  { tab: 'other', inputs: [[STAR_SHARD, 2], [ORE.emerald, 2]], output: [SUPER_SPRAY, 1], xp: 10 },
];
