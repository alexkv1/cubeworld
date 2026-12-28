// The first things to do in the wilderness, one after the other. The server
// decides when one is done and pays for it (server/features/goals.js); the
// browser shows the current one (public/js/welcome.js).
// done(p, out) gets the player's profile, and whether they stand outside the
// lobby around the Main Door, where nothing can be changed. `outside` marks what
// can't be done in there: the card then says how far it is to the edge. have(p) is [so far, needed] for the counter.
// `owns`: takes an account, see guests.js.
import { getItem, SHOP, WORLD_LOCK } from './items.js';
import { PADDED_VEST } from './armor.js';
import { ORE, FURNACE, SMALL_LOCK } from './blocks.js';

const own = (p, id) => p.inventory[id] || 0;
const any = (p, fits) => Object.keys(p.inventory).some((id) => p.inventory[id] > 0 && fits(getItem(Number(id)) || {}));
const stat = (p, name) => (p.stats && p.stats[name]) || 0;
const pickaxe = (p) => any(p, (d) => d.kind === 'tool' && d.power > 1);
const WORLD_PRICE = SHOP.find((s) => s.id === WORLD_LOCK).price;
const WOOD = 5, STONE = 3, NEED = { wood: 10, stone: 20, coal: 5 };

export const GOALS = [
  { icon: 650, title: 'Leave the lobby', text: 'Nothing can be broken or built around the Main Door. Walk left or right until you are out.', gems: 10, outside: true, done: (p, out) => out },
  { icon: WOOD, title: 'Chop some wood', text: 'Hold your Fist on tree trunks. Then walk or jump into the logs that drop.', gems: 20, outside: true,
    have: (p) => [own(p, WOOD), NEED.wood], done: (p) => own(p, WOOD) >= NEED.wood },
  { icon: 501, title: 'Make a pickaxe', text: 'Open Craft and make a Wood Pickaxe. It digs stone and ore twice as fast.', open: 'craft', gems: 20, done: pickaxe },
  { icon: ORE.coal, title: 'Mine stone and coal', text: `Dig down. You need ${NEED.stone} Stone and ${NEED.coal} Coal Ore, the grey blocks with black lumps.`, gems: 30, outside: true,
    have: (p) => [Math.min(NEED.stone, own(p, STONE)) + Math.min(NEED.coal, own(p, ORE.coal)), NEED.stone + NEED.coal],
    done: (p) => (own(p, STONE) >= NEED.stone && own(p, ORE.coal) >= NEED.coal) || own(p, FURNACE) > 0 || stat(p, 'smelt') > 0 },
  { icon: FURNACE, title: 'Make a Furnace', text: 'Open Craft and make a Furnace from the stone and coal.', open: 'craft', gems: 30, done: (p) => own(p, FURNACE) > 0 || stat(p, 'smelt') > 0 },
  { icon: 870, title: 'Forge your first gear', text: 'Place the Furnace and use the Wrench on it. Smelt Iron Ore into bars, then make an Iron Sword or Armor.', gems: 60, outside: true,
    done: (p) => any(p, (d) => d.id === 503 || d.damage >= 14 || (d.armor > 0 && d.id !== PADDED_VEST)) },
  { icon: 1032, title: 'Mix two seeds', text: 'Plant a Red Wool Seed on open ground. Then use a Blue Wool Seed on the young tree: they mix into Purple Wool. Craft lists all mixes under Splicing.', gems: 40, outside: true,
    done: (p) => stat(p, 'splice') > 0 },
  { icon: 7, title: 'Harvest a tree', text: 'Point at your tree to see when it is ripe. Then click it with your Fist for blocks, seeds and gems.', gems: 40, outside: true, done: (p) => stat(p, 'harvest') > 0 },
  { icon: SMALL_LOCK, title: 'Lock a base', text: 'Get a Small Lock in the Store and place it at least 10 blocks outside the lobby. Only you can build around it.', open: 'shop', outside: true, owns: true, gems: 60, done: (p) => (p.bases || []).length > 0 },
  { icon: WORLD_LOCK, title: 'Get a world of your own', text: 'Save gems for a World Lock from the Store. Then leave, type a name nobody uses yet, and place the lock there.', open: 'shop', owns: true, gems: 250,
    have: (p) => [own(p, WORLD_LOCK) ? WORLD_PRICE : Math.min(WORLD_PRICE, p.gems), WORLD_PRICE], done: (p) => (p.worlds || []).length > 0 },
];

// How to get out of the protected area around a Main Door from x, y: blocks to
// go (0 = outside, or no such area) and the nearer side. One step past the edge
// counts as out, so there is ground to dig within reach.
export function wayOut(area, x, y) {
  if (!area || y < area.y0 || y > area.y1 + 2) return { left: 0, side: 'right' };
  const west = x - (area.x0 - 0.5), east = area.x1 + 1.5 - x;
  return { left: Math.max(0, Math.ceil(Math.min(west, east))), side: west < east - 1.5 ? 'left' : 'right' };
}
