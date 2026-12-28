// What items are worth when recycled. The value never exceeds the cheapest way
// to get the item with gems (store, block packs, crafting from those), so no
// buy-then-recycle loop can make a profit.
import { ITEMS, SHOP, PACKS, getItem } from './items.js';
import { CRAFTING, SMELTING, SPLICE_RARITY } from './recipes.js';
import { blockSpecial, ORE } from './blocks.js';

const cost = {}; // item id -> cheapest price in gems, when it can be bought at all
const offer = (id, price) => { if (price < (cost[id] ?? Infinity)) { cost[id] = price; return true; } return false; };

for (const s of SHOP) if (ITEMS[s.id].kind !== 'pack') offer(s.id, s.price);
for (const p of PACKS) if (p.roll.type === 'blocks') for (const id of p.roll.pool) offer(id, p.price / (p.roll.pool.length * p.roll.each));
for (let changed = true; changed;) {
  changed = false;
  for (const { inputs, output: [id, n] } of [...CRAFTING, ...SMELTING]) {
    const total = inputs.reduce((sum, [input, count]) => sum + (cost[input] ?? Infinity) * count, 0);
    if (offer(id, total / n)) changed = true;
  }
}

// Blocks that grow on trees are worth little, however hard they are to break;
// ore is worth more the deeper it lies.
export const ORE_WORTH = { [ORE.coal]: 1, [ORE.iron]: 2, [ORE.lapis]: 3, [ORE.gold]: 4, [ORE.amethyst]: 5, [ORE.emerald]: 8, [ORE.ruby]: 9, [ORE.diamond]: 12, [ORE.sapphire]: 200, [ORE.opal]: 300, [ORE.pinkDiamond]: 400 };
function worth(id, def) {
  if (ORE_WORTH[id]) return ORE_WORTH[id];
  const r = SPLICE_RARITY[def.kind === 'seed' ? def.grows : id];
  if (def.kind === 'seed') return r < 4 ? 1 : r < 8 ? 2 : 3;
  if (def.kind === 'block' && r) return r < 8 ? 1 : 2;
  return (def.kind === 'block' ? Math.max(1, Math.ceil((def.hardness || 2) / 2)) : 3) + (def.rarity || 1) * 2;
}

// The cheapest way to buy one with gems, or Infinity when no gems can buy it.
export const buyPrice = (id) => cost[id] ?? Infinity;

export function recycleValue(id) {
  const def = getItem(id);
  if (!def || def.kind === 'fist' || def.bound || blockSpecial(id) === 'worldlock') return 0;
  if (def.kind === 'fish') return def.gems; // fish can't be bought
  return Math.min(worth(id, def), Math.floor((cost[id] ?? Infinity) + 1e-9));
}
