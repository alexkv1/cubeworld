// What breaking and harvesting pay, in one place, so that the pace of the game
// can be checked (tools/balance.js, test/balance.test.js).
import { isOre, getBlockDef } from './blocks.js';
import { SPLICE_RARITY } from './recipes.js';
import { ORE_WORTH, buyPrice, recycleValue } from './economy.js';
import { seedIdFor } from './items.js';

export const SEED_CHANCE = 0.28;
export const dropChance = (blockId) => (isOre(blockId) ? 1 : 0.45);
// The gems in a block that breaks: how often there are any, and [least, most] of them.
// The rarer the block, the more, and the more often. `laid`: a player put it there. Ore
// always comes back when it breaks, so it only pays the first time, out of the ground.
const PLAIN = 0.3; // what the most common block gives on average
export function gemDrop(blockId, laid = false) {
  const def = getBlockDef(blockId);
  if (def.gems) return { chance: 1, gems: [def.gems, def.gems * 2 - 1] };
  if (isOre(blockId)) return laid ? { chance: 0, gems: [0, 0] } : { chance: 1, gems: [Math.ceil(ORE_WORTH[blockId] / 2), ORE_WORTH[blockId]] };
  const r = def.growable ? SPLICE_RARITY[blockId] || 1 : 1;
  let mean = PLAIN * r;
  // Buying blocks to break them must not pay. A block comes back now and then, so one
  // that is bought breaks 1 / (1 - dropChance) times, and leaves seeds as well.
  const most = buyPrice(blockId) * (1 - dropChance(blockId)) - (def.growable ? SEED_CHANCE * recycleValue(seedIdFor(blockId)) : 0);
  mean = Math.max(PLAIN, Math.min(mean, most));
  const chance = Math.min(1, 0.15 + mean / 6), each = mean / chance;
  return { chance, gems: [Math.max(1, Math.round(each * 0.67)), Math.round(each * 1.33)] };
}
export const meanGems = (blockId, laid) => { const { chance, gems: [least, most] } = gemDrop(blockId, laid); return chance * (least + most) / 2; };
// Once for every kind of tree, the first time somebody harvests it.
export const firstHarvest = (blockId) => 5 * (SPLICE_RARITY[blockId] || 1);
// For the owner of the World of the Day, and for everyone who did their part of a guild's weekly goal.
export const WOTD_PRIZE = { gems: 500, tokens: 3 }, GUILD_PRIZE = { gems: 400, tokens: 3 };
// [least, most] of each. Trees that take longer pay more, but less for every
// minute, so a field is something to come back to rather than to stand in.
export function harvest(blockId) {
  const r = SPLICE_RARITY[blockId] || 1;
  return { blocks: [2, 4], seeds: [1, 2], gems: [Math.ceil(r * 0.6), Math.round(r * 1.4)] };
}
