// Monsters: what each kind is like. Used by the server, which moves them and
// decides every hit, and by the browser, which only draws them.
// w = half width and h = height in tiles; gems = [least, most]; loot = [item, chance, most]
import { GEL, BAT_WING, GLOW_CAP, OLD_BONE, POTION, ROYAL_SWORD, STAR_SHARD, MAGMA_CORE, FROST_SHARD, STINGER, MOON_DUST } from './items.js';

export const MOBS = {
  slime:  { name: 'Slime',      hp: 20,  dmg: 10, w: 0.4,  h: 0.62, move: 'hop',  gems: [1, 3],   xp: 4,   loot: [[GEL, 0.7, 2]] },
  bat:    { name: 'Cave Bat',   hp: 14,  dmg: 8,  w: 0.36, h: 0.5,  move: 'fly',  gems: [1, 4],   xp: 5,   loot: [[BAT_WING, 0.5, 1]] },
  shroom: { name: 'Shroomling', hp: 34,  dmg: 14, w: 0.38, h: 0.86, move: 'walk', speed: 1.9, gems: [2, 5], xp: 7, loot: [[GLOW_CAP, 0.55, 2]] },
  bones:  { name: 'Rattlebones', hp: 52, dmg: 18, w: 0.32, h: 0.94, move: 'walk', speed: 3,   gems: [3, 8], xp: 12, loot: [[OLD_BONE, 0.65, 2], [POTION, 0.08, 1]] },
  // only in the wilderness
  frost:  { name: 'Frost Slime', hp: 38, dmg: 14, w: 0.4,  h: 0.66, move: 'hop',  gems: [2, 6],   xp: 8,   loot: [[FROST_SHARD, 0.55, 2], [GEL, 0.3, 1]] },
  scorp:  { name: 'Scorpling',  hp: 42,  dmg: 17, w: 0.46, h: 0.62, move: 'walk', speed: 3.3, gems: [2, 7], xp: 9, loot: [[STINGER, 0.5, 1]] },
  magma:  { name: 'Magma Slime', hp: 90, dmg: 24, w: 0.46, h: 0.76, move: 'hop',  gems: [6, 14],  xp: 20,  loot: [[MAGMA_CORE, 0.5, 1]] },
  gloom:  { name: 'Gloom', hp: 44, dmg: 18, w: 0.38, h: 0.8, move: 'fly', gems: [4, 10], xp: 14, loot: [[MOON_DUST, 0.6, 2], [STAR_SHARD, 0.03, 1]] }, // at night
  star:   { name: 'Fallen Star', hp: 420, dmg: 0, w: 0.62, h: 1.2,  move: 'none', shared: true, gems: [50, 90], xp: 60, loot: [[STAR_SHARD, 1, 4], [POTION, 0.3, 1]] },
  king:   { name: 'Slime King', hp: 600, dmg: 24, w: 1.35, h: 2.1,  move: 'hop',  boss: true, shared: true, gems: [120, 200], xp: 150, loot: [[GEL, 1, 8], [POTION, 1, 2], [ROYAL_SWORD, 0.12, 1]] },
};
// Monsters get stronger the deeper and the further from the Main Door they live.
export const MAX_LEVEL = 8;
export const stronger = (k, lv) => ({ hp: Math.round(k.hp * (1 + lv * 0.3)), dmg: k.dmg * (1 + lv * 0.12), pay: 1 + lv * 0.25 });
// The health of a player: 100 at level 1 and 5 more for every level after it. From level
// 41 on, which has 300, it is 1 more.
export const PLAYER_HP = 100;
export const maxHealth = (level = 1) => PLAYER_HP + 5 * Math.min(40, level - 1) + Math.max(0, level - 41);
export const NATURAL_WALLS = new Set([0, 2, 3]); // monsters never appear in front of a wall that someone built

// What one swing does, before luck. Weapons count when worn, pickaxes a little. Bows and
// guns are no better than a fist to swing with.
export function attackPower(equipped, getItem) {
  const hand = getItem(equipped.hand), tool = getItem(equipped.tool);
  return Math.max(5 + (tool && tool.power ? tool.power - 1 : 0), (hand && !hand.shoots && hand.damage) || 0);
}
