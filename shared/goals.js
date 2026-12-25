// The first things to do in the wilderness, one after the other. The server
// decides when one is done and pays for it (server/features/goals.js); the
// browser shows the current one (public/js/welcome.js).
// done(p) gets the player's profile. have(p) is [so far, needed] for the counter.
import { getItem } from './items.js';
import { ORE, FURNACE, SMALL_LOCK } from './blocks.js';

const own = (p, id) => p.inventory[id] || 0;
const any = (p, fits) => Object.keys(p.inventory).some((id) => p.inventory[id] > 0 && fits(getItem(Number(id)) || {}));
const stat = (p, name) => (p.stats && p.stats[name]) || 0;
const pickaxe = (p) => any(p, (d) => d.kind === 'tool' && d.power > 1);
const WOOD = 5, STONE = 3, NEED = { wood: 2, stone: 20, coal: 5 };

export const GOALS = [
  { icon: WOOD, title: 'Chop some wood', text: 'Hold your Fist on a tree trunk. Then walk or jump into the logs that drop.', gems: 20,
    have: (p) => [own(p, WOOD), NEED.wood], done: (p) => own(p, WOOD) >= NEED.wood },
  { icon: 501, title: 'Make a pickaxe', text: 'Open Craft and make a Wood Pickaxe. It breaks blocks twice as fast.', open: 'craft', gems: 20, done: pickaxe },
  { icon: ORE.coal, title: 'Mine stone and coal', text: `Dig down. You need ${NEED.stone} Stone and ${NEED.coal} Coal Ore, the grey blocks with black lumps.`, gems: 30,
    have: (p) => [Math.min(NEED.stone, own(p, STONE)) + Math.min(NEED.coal, own(p, ORE.coal)), NEED.stone + NEED.coal],
    done: (p) => (own(p, STONE) >= NEED.stone && own(p, ORE.coal) >= NEED.coal) || own(p, FURNACE) > 0 || stat(p, 'smelt') > 0 },
  { icon: FURNACE, title: 'Make a Furnace', text: 'Open Craft and make a Furnace from the stone and coal.', open: 'craft', gems: 30, done: (p) => own(p, FURNACE) > 0 || stat(p, 'smelt') > 0 },
  { icon: 870, title: 'Forge your first gear', text: 'Place the Furnace and use the Wrench on it. Smelt Iron Ore into bars, then make an Iron Sword, Armor or Pickaxe.', gems: 60,
    done: (p) => any(p, (d) => d.id === 503 || d.damage >= 14 || d.armor > 0) },
  { icon: SMALL_LOCK, title: 'Lock a base', text: 'Get a Small Lock in the Store. Walk at least 60 blocks from the Main Door and place it. Only you can build around it.', open: 'shop', gems: 60, done: (p) => (p.bases || []).length > 0 },
];
