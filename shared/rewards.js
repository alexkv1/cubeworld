// What breaking and harvesting pay, in one place, so that the pace of the game
// can be checked (tools/balance.js, test/balance.test.js).
import { isOre } from './blocks.js';
import { SPLICE_RARITY } from './recipes.js';

export const SEED_CHANCE = 0.28, GEM_CHANCE = 0.2;
export const dropChance = (blockId) => (isOre(blockId) ? 1 : 0.45);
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
