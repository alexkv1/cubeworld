// The rare items on display upstairs, floor by floor, and how to get each one.
// Amounts, prices and odds come from the game itself, so what is written stays true.
import { COSMIC_CRYSTAL, PRISM, SUNSTONE } from '../../shared/blocks.js';
import { getItem, itemName, seedIdFor, FISH, PACK_BY_ID, PETS, petWeight, ALL_COSMETICS, TOKEN_SHOP, MOON_SWORD, DIAMOND_ARMOR, STAR_SWORD, ROYAL_SWORD } from '../../shared/items.js';
import { SMELTING } from '../../shared/recipes.js';
import { MOBS } from '../../shared/mobs.js';
import { EVENTS, GIFT_GOALS } from '../../shared/events.js';

const KOI = 826, GOLDEN_WINGS = 638, PHOENIX = 634, RAINBOW_WINGS = 637, NIGHTMARE = 668, BABY_DRAGON = 683, SNOW_BUDDY = 685, CLOTHES = 702, LEGENDARY = 708, EGG = 709;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const oneIn = (chance) => `1 in ${Math.round(1 / chance)}`, day = ([m, d]) => `${d} ${MONTHS[m - 1]}`;
const several = (id, n) => `${n} ${itemName(id)}${n > 1 && /(Bar|Shard|Core)$/.test(itemName(id)) ? 's' : ''}`;
const forge = (id) => `Forge it at a Furnace: ${SMELTING.find((r) => r.output[0] === id).inputs.map(([i, n]) => several(i, n)).join(', ')}.`;
const tokens = (id) => `Token store: ${TOKEN_SHOP.find((s) => s.id === id).price} tokens.`;
const pack = (id) => `${itemName(id)} (${PACK_BY_ID[id].price} gems)`, holds = (id) => { const { minRarity: a, maxRarity: b } = PACK_BY_ID[id].roll; return ALL_COSMETICS.filter((c) => c.rarity >= a && c.rarity <= b).length; };
const event = EVENTS.find((e) => e.pet === SNOW_BUDDY);

const show = (item, how) => ({ kind: 'case', item, title: itemName(item), rarity: getItem(getItem(item).kind === 'block' ? seedIdFor(item) : item).rarity, how });
// From the lowest floor up. Each has room for four.
export const FLOORS = [
  { name: 'Weapons and armor', cases: [
    show(MOON_SWORD, `${forge(MOON_SWORD)} Glooms drop the dust at night.`),
    show(DIAMOND_ARMOR, `${forge(DIAMOND_ARMOR)} Frost slimes drop the shards.`),
    show(ROYAL_SWORD, `The Slime King drops it with a ${oneIn(MOBS.king.loot.find(([id]) => id === ROYAL_SWORD)[1])} chance. Craft a Slime Crown and use it to wake him.`),
    show(STAR_SWORD, `${forge(STAR_SWORD)} The strongest sword!`),
  ] },
  { name: 'Wings', cases: [
    show(GOLDEN_WINGS, `${tokens(GOLDEN_WINGS)} Daily quests and achievements give tokens.`),
    show(PHOENIX, `With luck from a ${pack(CLOTHES)} or a ${pack(LEGENDARY)}.`),
    show(RAINBOW_WINGS, `${tokens(RAINBOW_WINGS)} Or with luck from a ${pack(LEGENDARY)}.`),
    show(NIGHTMARE, `Only in a ${pack(LEGENDARY)}. It holds 1 of ${holds(LEGENDARY)} finds.`),
  ] },
  { name: 'Rare finds', cases: [
    show(KOI, `Fish with a Shiny Lure: about ${oneIn(koi())} bites. Get a Fishing Rod and lures in the Store.`),
    show(BABY_DRAGON, `Hatch a ${pack(EGG)}: ${oneIn(petWeight(getItem(BABY_DRAGON)) / PETS.reduce((sum, d) => sum + petWeight(d), 0))}. Far away, chests can hold eggs too.`),
    show(COSMIC_CRYSTAL, `Mix ${itemName(PRISM)} and ${itemName(SUNSTONE)} seeds. The last step of the longest tree of all.`),
    show(SNOW_BUDDY, `${event.name}, ${day(event.from)} to ${day(event.to)}: open ${GIFT_GOALS.find(([, what]) => what === 'pet')[0]} gifts. They land near you as you play.`),
  ] },
];
// The chance of a Golden Koi with the better bait, as in server/features/items.js.
function koi() { const weight = (f) => f.weight * (f.rarity >= 3 ? 2 : f.rarity === 1 ? 0.6 : 1); return weight(FISH.find((f) => f.id === KOI)) / FISH.reduce((sum, f) => sum + weight(f), 0); }
