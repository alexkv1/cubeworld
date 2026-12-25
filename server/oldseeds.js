// Ore used to grow on trees. Seeds of it that are still stored somewhere turn
// into the ore itself, and such trees are gone.
import { isOre } from '../shared/blocks.js';
import { SEED_BASE } from '../shared/items.js';

const now = (id) => (isOre(id - SEED_BASE) ? id - SEED_BASE : id);
export function oldSeedsInBag(bag) { // { item id: count }
  for (const k of Object.keys(bag)) if (now(+k) !== +k) { bag[now(+k)] = (bag[now(+k)] || 0) + bag[k]; delete bag[k]; }
}
export const withoutOreTrees = (trees) => trees.filter((t) => !isOre(t.blockId));
export function oldSeedsInTiles(tiles) { // what machines hold
  for (const d of Object.values(tiles)) { if (d.item) d.item = now(d.item); if (d.items) oldSeedsInBag(d.items); for (const e of Array.isArray(d.list) ? d.list : []) if (e.id) e.id = now(e.id); }
  return tiles;
}
export const oldSeedsOnGround = (drops) => { for (const d of drops) if (d.item) d.item = now(d.item); return drops; };
