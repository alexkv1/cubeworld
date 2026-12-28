// Splicing (Growtopia-style: two seeds -> a new seed) and crafting
// (Cubic-Castles-style: materials -> item). Shared by server and browser.
import { seedIdFor, ITEMS, EGG, MILK, OMELETTE, CAKE, GEL, BAT_WING, GLOW_CAP, OLD_BONE, POTION, SLIME_CROWN, BONE_SWORD,
  IRON_BAR, GOLD_BAR, STAR_SHARD, MAGMA_CORE, FROST_SHARD, STINGER, MOON_DUST, MOON_SWORD, IRON_SWORD, RUBY_SWORD, DIAMOND_SWORD, STAR_SWORD, IRON_ARMOR, EMERALD_ARMOR, DIAMOND_ARMOR, OPAL_CROWN, PINK_CROWN, FIREWORK, SPRAY, SUPER_SPRAY } from './items.js';
import { WOODEN_SWORD, IRON_SPEAR, MAGMA_HAMMER, HUNTING_BOW, MOON_BOW, PISTOL, BLUNDERBUSS, RIFLE, STAR_BLASTER, SLIME_LAUNCHER,
  CROSSBOW, REVOLVER, NAIL_GUN, SMG, FROST_REPEATER, MAGMA_MINIGUN, LASER_RIFLE, COMET_MINIGUN } from './weapons.js';
import * as A from './armor.js';
import * as B from './blocks.js';
const { ORE, FURNACE, BIRCH_LOG, ARROW } = B;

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
  // --- nature ---
  [8, 15, 106], [17, 106, 107], [2, 15, 108], [2, 7, 109], [8, 27, 110], [21, 27, 111], [2, 22, 112], [1, 29, 113],
  [8, 30, 114], [7, 28, 115], [7, 15, 116], [1, 5, 117], [2, 34, 118], [15, 33, 119], [15, 29, 120], [5, 6, 121],
  [6, 23, 122], [6, 7, 123], [15, 34, 124], [15, 30, 125],
  // --- metals and treasures ---
  [23, 28, 126], [23, 34, 127], [13, 126, 128], [10, 24, 129], [24, 32, 130], [17, 27, 131], [18, 32, 132], [14, 17, 133],
  // --- what grows wild ---
  [5, 34, B.BIRCH_LOG], [7, 12, B.PINE_LEAVES], [7, 29, B.GOLDEN_LEAVES], [7, 33, B.BLOSSOM_LEAVES], [1, 27, B.POPPY], [1, 31, B.BLUEBELL],
  [1, 34, B.DAISY], [1, 2, B.TALL_GRASS], [7, B.POPPY, B.BERRY_BUSH], [7, 8, B.DEAD_BUSH], [5, 7, B.VINES], [14, 117, B.GLOW_SHROOM],
  [15, 18, B.ICICLE], [3, 12, B.FROST_ROCK], [3, 32, B.VIOLET_ROCK], [3, 19, B.SCORCHED_ROCK],
  // --- garden ---
  [B.POPPY, 33, B.ROSE], [B.DAISY, 29, B.SUNFLOWER], [B.BLUEBELL, 32, B.LAVENDER], [B.POPPY, 28, B.TULIP], [B.LAVENDER, 77, B.MOONFLOWER], [B.ROSE, 114, B.THORN_BUSH],
  [5, 8, B.PALM_LOG], [7, B.PALM_LOG, B.PALM_LEAVES], [B.BIRCH_LOG, 33, B.CHERRY_LOG], [6, B.BLOSSOM_LEAVES, B.CHERRY_PLANKS], [6, 27, B.MAHOGANY_PLANKS],
  // --- sweets ---
  [41, 55, B.CANDY_CANE], [62, 108, B.CHOCOLATE], [62, 113, B.GINGERBREAD], [12, 33, B.ICING], [B.CANDY_CANE, 125, B.GUMDROP],
  // --- roofs, walls and floors ---
  [9, 27, B.RED_ROOF], [31, B.RED_ROOF, B.BLUE_ROOF], [41, 56, B.CHECKER], [68, 107, B.MOSAIC], [11, 90, B.MARBLE_COLUMN], [34, 63, B.STRIPED_PAPER],
  [B.ROSE, B.STRIPED_PAPER, B.FLOWER_PAPER], [34, 80, B.PAPER_WALL], [84, 113, B.STRAW_MAT], [11, 13, B.GOLDEN_BRICKS],
  // --- metal and machinery ---
  [23, 48, B.STEEL_PANEL], [10, B.STEEL_PANEL, B.STEEL_GRATE], [45, 56, B.HAZARD], [126, B.STEEL_PANEL, B.GEARS], [74, B.GEARS, B.CIRCUIT], [78, B.CHECKER, B.DISCO_FLOOR],
  // --- furniture and lights ---
  [14, B.PAPER_WALL, B.PAPER_LANTERN], [14, 41, B.CANDLE], [14, B.VINES, B.FAIRY_LIGHTS], [64, 68, B.ROSE_WINDOW], [107, B.DAISY, B.FLOWER_POT],
  [6, 122, B.TABLE], [6, B.TABLE, B.CHAIR], [27, B.CHAIR, B.SOFA], [9, 133, B.FIREPLACE], [36, 117, B.BOUNCY_SHROOM],
  // --- the longest trees: hours of growing for the finest blocks ---
  [17, B.SCORCHED_ROCK, B.MAGMA_ROCK], [130, B.VIOLET_ROCK, B.MOONSTONE], [B.SUNFLOWER, 133, B.SUNSTONE], [26, B.MAGMA_ROCK, B.DRAGON_SCALE],
  [24, B.GUMDROP, B.RAINBOW], [19, B.MOONSTONE, B.STARRY_SKY], [77, B.MOONSTONE, B.AURORA_GLASS], [129, B.AURORA_GLASS, B.PRISM], [B.PRISM, B.SUNSTONE, B.COSMIC_CRYSTAL],
];

// Splice rarity: base seeds count 1, a splice is the sum of its two parents.
// Growing time follows the same curve Growtopia uses (r^3 + 30r seconds).
export const SPLICE_RARITY = {};
{
  const parents = new Map(SPLICE_DEFS.map(([a, b, out]) => [out, [a, b]]));
  const calc = (id) => (SPLICE_RARITY[id] ??= parents.has(id) ? parents.get(id).reduce((n, p) => n + calc(p), 0) : 1);
  for (const d of Object.values(ITEMS)) if (d.kind === 'seed') { const r = calc(d.grows); d.growSecs = r ** 3 + 30 * r; d.rarity = r < 2 ? 1 : r < 4 ? 2 : r < 6 ? 3 : r < 8 ? 4 : r < 14 ? 5 : 6; }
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
  // pickaxes are hard to make, each much harder than the last; the better two take sapphires (SMELTING)
  { inputs: [[6, 40]], output: [501, 1] },              // wood pickaxe
  { inputs: [[3, 150], [ORE.coal, 20], [6, 40]], output: [502, 1] }, // stone pickaxe
  { inputs: [[3, 20], [ORE.coal, 5]], output: [FURNACE, 1] }, // stone + coal -> furnace
  { inputs: [[6, 4]], output: [39, 1] },                // 4 planks -> door
  { inputs: [[6, 6]], output: [40, 1] },                // 6 planks -> sign
  ...Object.values(ARROW).map((id) => ({ inputs: [[6, 4], [29, 1]], output: [id, 1] })), // planks + yellow wool -> arrow sign
  // for grand rooms
  { inputs: [[30, 3], [29, 1]], output: [B.DAMASK, 4] }, { inputs: [[34, 3], [29, 1]], output: [B.IVORY_DAMASK, 4] },
  { inputs: [[6, 4]], output: [B.PANELING, 4] }, { inputs: [[27, 2]], output: [B.CARPET, 2] },
  { inputs: [[13, 1], [10, 4]], output: [B.CHANDELIER, 1] }, { inputs: [[106, 1], [7, 4]], output: [B.POTTED_PALM, 1] },
  { inputs: [[4, 4]], output: [11, 4] },                // 4 cobble -> 4 stone bricks
  { inputs: [[3, 8], [17, 1]], output: [19, 2] },       // stone+lava -> obsidian
  // what the ground gives, as blocks to build with
  { inputs: [[IRON_BAR, 1]], output: [23, 1] }, { inputs: [[GOLD_BAR, 1]], output: [13, 1] },
  { inputs: [[ORE.diamond, 2]], output: [24, 1] }, { inputs: [[ORE.ruby, 2]], output: [25, 1] },
  { inputs: [[ORE.emerald, 2]], output: [26, 1] }, { inputs: [[ORE.amethyst, 2]], output: [130, 1] },
  { inputs: [[10, 4], [13, 1]], output: [14, 1] },      // glass+gold -> lamp
  { inputs: [[6, 4], [35, 1]], output: [510, 1] },      // fishing rod
  { inputs: [[6, 2], [33, 2]], output: [36, 1] },       // bounce pad
  { inputs: [[GEL, 4], [GLOW_CAP, 1]], output: [POTION, 2] },
  { inputs: [[6, 6], [IRON_BAR, 3], [BAT_WING, 2]], output: [640, 1] }, // planks, iron, bat wings -> sword
  { inputs: [[OLD_BONE, 12], [GEL, 6]], output: [BONE_SWORD, 1] },
  { inputs: [[OLD_BONE, 20], [GEL, 10]], output: [A.BONE_ARMOR, 1] }, { inputs: [[OLD_BONE, 10], [GEL, 4]], output: [A.BONE_HELMET, 1] },
  { inputs: [[GEL, 16]], output: [A.PADDED_VEST, 1] },
  { inputs: [[6, 20]], output: [WOODEN_SWORD, 1] },
  { inputs: [[6, 30], [GEL, 4]], output: [HUNTING_BOW, 1] },            // planks, and slime for the string
  { inputs: [[GEL, 20], [GOLD_BAR, 4]], output: [SLIME_CROWN, 1] },     // gel + gold -> wakes the boss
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
  { tab: 'gear', inputs: [[IRON_BAR, 10], [6, 12]], output: [IRON_SPEAR, 1], xp: 25 },
  { tab: 'gear', inputs: [[IRON_BAR, 12], [ORE.coal, 10], [6, 8]], output: [PISTOL, 1], xp: 30 },
  { tab: 'gear', inputs: [[IRON_BAR, 14]], output: [IRON_ARMOR, 1], xp: 25 },
  { tab: 'gear', inputs: [[IRON_BAR, 8]], output: [A.IRON_HELMET, 1], xp: 15 },
  { tab: 'gear', inputs: [[IRON_BAR, 6]], output: [A.IRON_BOOTS, 1], xp: 12 },
  { tab: 'gear', inputs: [[IRON_BAR, 10], [6, 20], [GEL, 12]], output: [CROSSBOW, 1], xp: 30 },
  { tab: 'gear', inputs: [[IRON_BAR, 16], [GOLD_BAR, 6], [ORE.coal, 20]], output: [BLUNDERBUSS, 1], xp: 50 },
  { tab: 'gear', inputs: [[PISTOL, 1], [GOLD_BAR, 8], [ORE.lapis, 10]], output: [REVOLVER, 1], xp: 50 },
  { tab: 'gear', inputs: [[IRON_BAR, 26], [ORE.coal, 20], [STINGER, 6]], output: [NAIL_GUN, 1], xp: 60 },
  { tab: 'gear', inputs: [[REVOLVER, 1], [IRON_BAR, 30], [GOLD_BAR, 14]], output: [SMG, 1], xp: 80 },
  { tab: 'gear', inputs: [[IRON_BAR, 12], [GOLD_BAR, 6], [GEL, 40]], output: [SLIME_LAUNCHER, 1], xp: 60 },
  { tab: 'gear', inputs: [[IRON_BAR, 40], [6, 40], [ORE.sapphire, 3]], output: [503, 1], xp: 100 },
  { tab: 'gear', inputs: [[GOLD_BAR, 10], [ORE.ruby, 18], [STINGER, 6]], output: [RUBY_SWORD, 1], xp: 60 },
  { tab: 'gear', inputs: [[GOLD_BAR, 14], [ORE.emerald, 28]], output: [EMERALD_ARMOR, 1], xp: 70 },
  { tab: 'gear', inputs: [[GOLD_BAR, 12], [ORE.diamond, 24], [ORE.sapphire, 10]], output: [504, 1], xp: 300 },
  { tab: 'gear', inputs: [[GOLD_BAR, 14], [ORE.amethyst, 24], [MOON_DUST, 16]], output: [MOON_SWORD, 1], xp: 90 },
  { tab: 'gear', inputs: [[GOLD_BAR, 12], [ORE.amethyst, 20], [MOON_DUST, 14]], output: [MOON_BOW, 1], xp: 90 },
  { tab: 'gear', inputs: [[IRON_BAR, 30], [MAGMA_CORE, 12]], output: [MAGMA_HAMMER, 1], xp: 100 },
  { tab: 'gear', inputs: [[IRON_BAR, 24], [ORE.diamond, 24], [ORE.coal, 40]], output: [RIFLE, 1], xp: 110 },
  { tab: 'gear', inputs: [[GOLD_BAR, 20], [ORE.diamond, 40], [MAGMA_CORE, 10]], output: [DIAMOND_SWORD, 1], xp: 120 },
  { tab: 'gear', inputs: [[GOLD_BAR, 30], [ORE.diamond, 60], [FROST_SHARD, 16]], output: [DIAMOND_ARMOR, 1], xp: 140 },
  { tab: 'gear', inputs: [[DIAMOND_SWORD, 1], [STAR_SHARD, 30], [MAGMA_CORE, 20]], output: [STAR_SWORD, 1], xp: 300 },
  { tab: 'gear', inputs: [[PISTOL, 1], [STAR_SHARD, 24], [ORE.diamond, 30]], output: [STAR_BLASTER, 1], xp: 250 },
  { tab: 'gear', inputs: [[GOLD_BAR, 14], [ORE.amethyst, 16], [FROST_SHARD, 24]], output: [FROST_REPEATER, 1], xp: 100 },
  { tab: 'gear', inputs: [[SMG, 1], [ORE.ruby, 20], [MAGMA_CORE, 16]], output: [MAGMA_MINIGUN, 1], xp: 140 },
  { tab: 'gear', inputs: [[IRON_BAR, 20], [ORE.diamond, 34], [MOON_DUST, 20]], output: [LASER_RIFLE, 1], xp: 140 },
  { tab: 'gear', inputs: [[MAGMA_MINIGUN, 1], [STAR_SHARD, 30], [ORE.diamond, 30]], output: [COMET_MINIGUN, 1], xp: 300 },
  { tab: 'gear', inputs: [[GOLD_BAR, 16], [ORE.diamond, 12], [FROST_SHARD, 30]], output: [A.FROST_ARMOR, 1], xp: 110 },
  { tab: 'gear', inputs: [[GOLD_BAR, 6], [FROST_SHARD, 12]], output: [A.FROST_HELMET, 1], xp: 50 },
  { tab: 'gear', inputs: [[GOLD_BAR, 5], [FROST_SHARD, 10]], output: [A.FROST_BOOTS, 1], xp: 40 },
  { tab: 'gear', inputs: [[GOLD_BAR, 12], [ORE.diamond, 26]], output: [A.DIAMOND_HELMET, 1], xp: 70 },
  { tab: 'gear', inputs: [[GOLD_BAR, 10], [ORE.diamond, 20]], output: [A.DIAMOND_BOOTS, 1], xp: 60 },
  { tab: 'gear', inputs: [[IRON_BAR, 40], [MAGMA_CORE, 24]], output: [A.MAGMA_ARMOR, 1], xp: 160 },
  { tab: 'gear', inputs: [[IRON_BAR, 16], [MAGMA_CORE, 9]], output: [A.MAGMA_HELMET, 1], xp: 80 },
  { tab: 'gear', inputs: [[IRON_BAR, 12], [MAGMA_CORE, 7]], output: [A.MAGMA_BOOTS, 1], xp: 70 },
  { tab: 'gear', inputs: [[DIAMOND_ARMOR, 1], [STAR_SHARD, 30], [MOON_DUST, 20]], output: [A.STAR_ARMOR, 1], xp: 300 },
  { tab: 'gear', inputs: [[A.DIAMOND_HELMET, 1], [STAR_SHARD, 14], [MOON_DUST, 10]], output: [A.STAR_HELMET, 1], xp: 150 },
  { tab: 'gear', inputs: [[A.DIAMOND_BOOTS, 1], [STAR_SHARD, 10], [MOON_DUST, 8]], output: [A.STAR_BOOTS, 1], xp: 120 },
  { tab: 'gear', inputs: [[GOLD_BAR, 20], [ORE.opal, 1]], output: [OPAL_CROWN, 1], xp: 200 },
  { tab: 'gear', inputs: [[GOLD_BAR, 20], [ORE.pinkDiamond, 1]], output: [PINK_CROWN, 1], xp: 200 },
  { tab: 'other', inputs: [[ORE.amethyst, 3], [GLOW_CAP, 1]], output: [POTION, 2], xp: 5 },
  { tab: 'other', inputs: [[ORE.lapis, 2], [ORE.coal, 1]], output: [FIREWORK, 3], xp: 2 },
  { tab: 'other', inputs: [[ORE.lapis, 6], [2, 10]], output: [SPRAY, 2], xp: 4 },
  { tab: 'other', inputs: [[STAR_SHARD, 2], [ORE.emerald, 2]], output: [SUPER_SPRAY, 1], xp: 10 },
];
