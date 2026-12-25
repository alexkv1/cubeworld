// What is inside the Treasure Chests of the wilderness. It gets better far from
// the Main Door, deep down and high up in the sky.
import { SMALL_LOCK, BIG_LOCK, HUGE_LOCK, CHECKPOINT } from '../../shared/blocks.js';
import { IRON_BAR, GOLD_BAR, STAR_SHARD, MAGMA_CORE, POTION, WORLD_LOCK } from '../../shared/items.js';
import { tierAt } from '../../shared/wild.js';

// [item, least, most, chance to be picked compared with the others], from this level on
export const LOOT = [
  [0, [[6, 8, 20, 10], [14, 1, 3, 8], [642, 1, 1, 5], [POTION, 1, 1, 8], [801, 1, 2, 8], [811, 3, 8, 6], [502, 1, 1, 5], [703, 1, 1, 8], [701, 1, 1, 4], [23, 2, 4, 8], [SMALL_LOCK, 1, 1, 2]]],
  [1, [[IRON_BAR, 3, 8, 9], [503, 1, 1, 6], [13, 2, 4, 9], [804, 1, 3, 6], [POTION, 1, 3, 9], [802, 1, 1, 6], [CHECKPOINT, 1, 1, 4], [SMALL_LOCK, 1, 1, 4]]],
  [2, [[GOLD_BAR, 2, 6, 8], [24, 1, 2, 8], [812, 1, 3, 6], [BIG_LOCK, 1, 1, 2], [709, 1, 1, 2], [702, 1, 1, 4], [WORLD_LOCK, 1, 1, 1]]],
  [3, [[STAR_SHARD, 1, 3, 6], [504, 1, 1, 5], [25, 1, 3, 7], [26, 1, 3, 7], [704, 1, 1, 5], [130, 1, 3, 7], [709, 1, 1, 3]]],
  [5, [[STAR_SHARD, 3, 6, 7], [MAGMA_CORE, 2, 4, 6], [24, 2, 5, 9], [HUGE_LOCK, 1, 1, 2], [708, 1, 1, 1], [WORLD_LOCK, 1, 2, 3]]],
];
export const TOP = 6; // the best level there is

export function makeTreasure(g) {
  const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  // 0 to TOP: a tier for each region, and up to two more for how hard it is to get to.
  function levelAt(w, x, y) { const depth = y - w.surfaceAt(x); return Math.min(TOP, (w.open ? tierAt(x) : 0) + (depth > 45 ? 2 : depth > 12 || depth < -20 ? 1 : 0)); }
  function roll(level) {
    const all = LOOT.filter(([from]) => from <= level).slice(-3).flatMap(([, list]) => list), got = new Map(); // the poorest things stop turning up
    for (let n = level >= 3 ? 3 : 2; n--;) {
      let r = Math.random() * all.reduce((sum, i) => sum + i[3], 0); const [id, a, b] = all.find((i) => (r -= i[3]) < 0) || all[0];
      got.set(id, (got.get(id) || 0) + between(a, b));
    }
    return { gems: between(10, 25) * (level + 1), items: [...got] };
  }
  function open(ws, x, y) {
    const room = ws.roomRef, { gems, items } = roll(levelAt(room.world, x, y));
    g.spawnDrop(room, 'gem', null, gems, x + 0.5, y + 0.45);
    items.forEach(([id, n], i) => g.spawnDrop(room, 'item', id, n, x + 0.2 + i * 0.3, y + 0.45));
    g.broadcast(room, { t: 'treasure', x, y }); g.track(ws, 'chest', 1);
  }
  return { open, roll, levelAt };
}
