// Monsters: what each kind is like. Used by the server, which moves them and
// decides every hit, and by the browser, which only draws them.
// w = half width and h = height in tiles; gems = [least, most]; loot = [item, chance, most]
import { GEL, BAT_WING, GLOW_CAP, OLD_BONE, POTION, ROYAL_SWORD } from './items.js';

export const MOBS = {
  slime:  { name: 'Slime',      hp: 20,  dmg: 10, w: 0.4,  h: 0.62, move: 'hop',  gems: [1, 3],   xp: 4,   loot: [[GEL, 0.7, 2]] },
  bat:    { name: 'Cave Bat',   hp: 14,  dmg: 8,  w: 0.36, h: 0.5,  move: 'fly',  gems: [1, 4],   xp: 5,   loot: [[BAT_WING, 0.5, 1]] },
  shroom: { name: 'Shroomling', hp: 34,  dmg: 14, w: 0.38, h: 0.86, move: 'walk', speed: 1.9, gems: [2, 5], xp: 7, loot: [[GLOW_CAP, 0.55, 2]] },
  bones:  { name: 'Rattlebones', hp: 52, dmg: 18, w: 0.32, h: 0.94, move: 'walk', speed: 3,   gems: [3, 8], xp: 12, loot: [[OLD_BONE, 0.65, 2], [POTION, 0.08, 1]] },
  king:   { name: 'Slime King', hp: 600, dmg: 24, w: 1.35, h: 2.1,  move: 'hop',  boss: true, gems: [120, 200], xp: 150, loot: [[GEL, 1, 8], [POTION, 1, 2], [ROYAL_SWORD, 0.12, 1]] },
};
export const PLAYER_HP = 100;
export const SWING_MS = 400;      // time between two swings
export const SWING_REACH = 2.6;   // from the player's middle to the edge of the monster
export const NATURAL_WALLS = new Set([0, 2, 3]); // monsters never appear in front of a wall that someone built

// What one swing does, before luck. Swords count when worn, pickaxes a little.
export function attackPower(equipped, getItem) {
  const hand = getItem(equipped.hand), tool = getItem(equipped.tool);
  return Math.max(5 + (tool && tool.power ? tool.power - 1 : 0), (hand && hand.damage) || 0);
}
