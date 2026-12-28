// Unified item registry: every block is an item (id == block id), plus seeds,
// tools and cosmetics. Shared by server and browser.
import { BLOCKS, getBlockDef, blockHardness, isDiggable, SMALL_LOCK, BIG_LOCK, HUGE_LOCK, DIAMOND_LOCK, SAPPHIRE, BLACK_OPAL, PINK_DIAMOND, SPIKES, DEATH_SPIKES, CHECKPOINT, PLATFORM, PORTAL, GATE,
  VENDING, DISPLAY, STORAGE, DONATION, MAILBOX, BULLETIN, DICE, MUSIC, JAMMER, PASSDOOR, CHICKEN, COW, GEMMACHINE,
  WEATHER_NIGHT, WEATHER_RAIN, WEATHER_SNOW, WEATHER_SUNSET, WEATHER_SPACE, RACE_START, RACE_FINISH, BATTLE, MANNEQUIN, COLLECTOR, CLINIC, STOVE, FURNACE } from './blocks.js';
import { WANDS } from './wands.js';
import { WEAPONS, rateOf } from './weapons.js';
import { ARMOR } from './armor.js';
export { DIAMOND_LOCK };
export const WORLD_LOCK = 38;

// Item id ranges:
//   1..40     blocks (placeable)
//   1000+id   seed of block `id`
//   501..599  tools
//   601..699  cosmetics
//   800..899  consumables, bait, fish and food
export const SEED_BASE = 1000;
export const seedIdFor = (blockId) => SEED_BASE + blockId;
export const blockIdOfSeed = (seedId) => seedId - SEED_BASE;
export const isSeedId = (id) => id > SEED_BASE;

export const ITEMS = {}; // id -> def

function reg(def) { ITEMS[def.id] = def; return def; }

// --- blocks as items + their seeds ---------------------------------------
for (const b of BLOCKS) {
  if (!b) continue;
  reg({
    id: b.id, name: b.name, kind: 'block', blockId: b.id,
    tile: b.tiles.all || b.tiles.side, stack: 999, hardness: b.hardness,
  });
  if (b.growable) {
    reg({
      id: seedIdFor(b.id), name: `${b.name} Seed`, kind: 'seed',
      grows: b.id, stack: 999, color: b.id, rarity: seedRarity(b.hardness),
    });
  }
}

function seedRarity(hardness) {
  if (hardness >= 14) return 5;
  if (hardness >= 10) return 4;
  if (hardness >= 6) return 3;
  if (hardness >= 4) return 2;
  return 1;
}

// --- the Fist: always hotbar slot 1; hold it to punch/break ---------------
export const FIST = 700;
reg({ id: FIST, name: 'Fist', kind: 'fist', stack: 1, tile: 'fist' });

// --- tools: increase mining damage per hit -------------------------------
// Fist (no item) deals 1 dmg. Pickaxes deal more to ore and ground (hitPower), so those break in fewer hits.
reg({ id: 501, name: 'Wood Pickaxe',    kind: 'tool', power: 2, stack: 1, tile: 'tool_wood' });
reg({ id: 502, name: 'Stone Pickaxe',   kind: 'tool', power: 3, stack: 1, tile: 'tool_stone' });
reg({ id: 503, name: 'Iron Pickaxe',    kind: 'tool', power: 3.5, stack: 1, tile: 'tool_iron' });
reg({ id: 504, name: 'Diamond Pickaxe', kind: 'tool', power: 8, stack: 1, tile: 'tool_diamond' });
reg({ id: 505, name: 'Wrench',          kind: 'tool', power: 1, stack: 1, tile: 'tool_wrench', util: 'wrench' });

export const WRENCH = 505;   // everyone always has one: it sits beside the Fist
export const ROD = 510;
reg({ id: ROD, name: 'Fishing Rod',     kind: 'tool', power: 1, stack: 1, tile: 'tool_rod', util: 'rod' });

// --- consumables: hold one and click to use it (server/features/items.js) ---
function use(id, name, tile, action, extra = {}) { reg({ id, name, kind: 'consumable', use: action, stack: 200, tile, ...extra }); }
export const SPRAY = 801, SUPER_SPRAY = 802, DOOR_MOVER = 803, FIREWORK = 804, CONFETTI = 805, MEGAPHONE = 806;
use(SPRAY, 'Growth Spray', 'use_spray', 'spray', { seconds: 600, info: 'Use on a tree: it grows 10 minutes at once.' });
use(SUPER_SPRAY, 'Ultra Growth Spray', 'use_superspray', 'spray', { seconds: 7200, rarity: 3, info: 'Use on a tree: it grows 2 hours at once.' });
use(DOOR_MOVER, 'Door Mover', 'use_doormover', 'doormover', { rarity: 3, info: 'World owners only: moves the Main Door to an empty spot.' });
use(FIREWORK, 'Firework', 'use_firework', 'firework', { info: 'Lights up the sky for everyone here.' });
use(CONFETTI, 'Party Popper', 'use_confetti', 'confetti', { info: 'A burst of confetti.' });
use(MEGAPHONE, 'Megaphone', 'use_megaphone', 'megaphone', { rarity: 2, info: 'Sends one message to everyone online.' });
export const BLAST_DESERT = 807, BLAST_ICE = 808, BLAST_CANDY = 809;
use(BLAST_DESERT, 'Desert Makeover', 'use_desert', 'blast', { to: { 1: 8, 2: 8, 7: 30, 17: 15 }, rarity: 3, info: 'World owners only: turns the grass and dirt of your world into sand.' });
use(BLAST_ICE, 'Frozen Makeover', 'use_ice', 'blast', { to: { 1: 12, 2: 12, 15: 18 }, rarity: 3, info: 'World owners only: turns the grass and dirt of your world into snow, and water into ice.' });
use(BLAST_CANDY, 'Candy Makeover', 'use_candy', 'blast', { to: { 1: 33, 2: 28 }, rarity: 3, info: 'World owners only: makes the grass and dirt of your world pink and orange.' });
for (const [id, name, look] of [[840, 'Winter Present', 'winter'], [841, 'Heart Box', 'hearts'], [842, 'Painted Egg', 'spring'], [843, 'Beach Bag', 'summer'], [844, 'Spooky Bag', 'spooky']]) use(id, name, 'gift_' + look, 'gift', { rarity: 2, info: 'An event gift. Use it to open it.' });
export const EGG = 830, MILK = 831, OMELETTE = 832, CAKE = 833;
use(EGG, 'Egg', 'food_egg', 'eat', { xp: 2, info: 'Eat for 2 XP, or cook with it.' });
use(MILK, 'Milk', 'food_milk', 'eat', { xp: 2, info: 'Drink for 2 XP, or cook with it.' });
use(OMELETTE, 'Omelette', 'food_omelette', 'eat', { xp: 15, info: 'Eat for 15 XP.' });
use(CAKE, 'Cake', 'food_cake', 'eat', { xp: 50, rarity: 2, info: 'Eat for 50 XP.' });

// --- monsters: what they drop, and what helps against them (shared/mobs.js) ---
export const GEL = 850, BAT_WING = 851, GLOW_CAP = 852, OLD_BONE = 853, POTION = 854, SLIME_CROWN = 855, MEDKIT = 856, BONE_SWORD = 648, ROYAL_SWORD = 649;
for (const [id, name, tile, rarity, info] of [
  [GEL, 'Slime Gel', 'mat_gel', 1, 'Dropped by slimes. Used in crafting.'], [BAT_WING, 'Bat Wing', 'mat_wing', 2, 'Dropped by cave bats. Used in crafting.'],
  [GLOW_CAP, 'Glow Cap', 'mat_cap', 2, 'Dropped by shroomlings. Used in crafting.'], [OLD_BONE, 'Old Bone', 'mat_bone', 3, 'Dropped by rattlebones, deep down. Used in crafting.'],
]) reg({ id, name, kind: 'material', stack: 200, tile, rarity, info });
// From the wilderness: smelted ore (server/features/furnace.js) and what its own monsters drop
export const IRON_BAR = 857, GOLD_BAR = 858, STAR_SHARD = 859, MAGMA_CORE = 860, FROST_SHARD = 861, STINGER = 862, MOON_DUST = 863;
for (const [id, name, tile, rarity, info] of [
  [IRON_BAR, 'Iron Bar', 'mat_iron', 2, 'Smelted from iron ore in a Furnace. Used for gear.'], [GOLD_BAR, 'Gold Bar', 'mat_gold', 3, 'Smelted from gold ore in a Furnace. Used for gear.'],
  [STAR_SHARD, 'Star Shard', 'mat_star', 4, 'From a star that fell in the wilderness. Used for rare gear.'], [MAGMA_CORE, 'Magma Core', 'mat_magma', 4, 'Dropped by magma slimes, very deep in the wilderness. Used for gear.'],
  [FROST_SHARD, 'Frost Shard', 'mat_frost', 3, 'Dropped by frost slimes in snowy lands. Used at a Furnace.'], [MOON_DUST, 'Moon Dust', 'mat_moon', 4, 'Dropped by glooms, which roam the wilderness at night. Used at a Furnace.'], [STINGER, 'Stinger', 'mat_stinger', 3, 'Dropped by scorplings in the desert. Used at a Furnace.'],
]) reg({ id, name, kind: 'material', stack: 200, tile, rarity, info });
reg({ id: MEDKIT, name: 'Medical Kit', kind: 'material', stack: 200, tile: 'mat_kit', rarity: 1, info: 'Used at a Clinic Bed, one per patient.' });
use(POTION, 'Healing Potion', 'use_potion', 'heal', { part: 0.5, rarity: 2, info: 'Drink it to get half of your health back.' });
use(SLIME_CROWN, 'Slime Crown', 'use_crown', 'boss', { rarity: 4, info: 'Wakes the Slime King. Bring friends and a good sword!' });

// --- wands: mods and admins hand them out, and players can pass them on ---
for (const { id, name, k, rarity, info, color, area } of WANDS) use(id, name, 'wand_' + k, 'wand', { rarity, color, info: `${info} Hold it and click ${area ? 'the place' : 'a player'}. Each use takes one.` });

// --- fishing: hold the rod, click water, click again when it bites ----------
export const WORM = 811, LURE = 812;
reg({ id: WORM, name: 'Worm', kind: 'bait', luck: 0, stack: 200, tile: 'bait_worm' });
reg({ id: LURE, name: 'Shiny Lure', kind: 'bait', luck: 1, stack: 200, tile: 'bait_lure', rarity: 2 });
// `weight` is the chance to bite; `gems` is what recycling one pays.
export const FISH = [
  { id: 820, name: 'Old Boot',      weight: 10, gems: 1,   rarity: 1, color: '#7a5a3a' },
  { id: 821, name: 'Minnow',        weight: 40, gems: 6,   rarity: 1, color: '#9fb4c8' },
  { id: 822, name: 'Perch',         weight: 26, gems: 12,  rarity: 2, color: '#7fae4a' },
  { id: 823, name: 'Clownfish',     weight: 14, gems: 25,  rarity: 3, color: '#ff8a2a' },
  { id: 824, name: 'Pufferfish',    weight: 7,  gems: 45,  rarity: 4, color: '#f2d05a' },
  { id: 825, name: 'Swordfish',     weight: 3,  gems: 110, rarity: 5, color: '#4a78c8' },
  { id: 826, name: 'Golden Koi',    weight: 0.8, gems: 500, rarity: 6, color: '#ffc02e' },
];
for (const f of FISH) reg({ ...f, kind: 'fish', stack: 200, tile: 'fish' });

// --- cosmetics: worn on the avatar across body slots ---------------------
// slots: hat | face | back | hand | feet | body
function cos(id, name, slot, style, extra = {}) {
  if (ITEMS[id]) throw new Error(`Item id ${id} is used twice: ${ITEMS[id].name} and ${name}`);
  reg({ id, name, kind: 'cosmetic', slot, style, stack: 1, tile: extra.tile || `cos_${slot}`, color: extra.color, rarity: extra.rarity || 1, fly: !!extra.fly, effect: extra.effect || null });
}
// hats
cos(601, 'Top Hat',        'hat', 'tophat',    { tile: 'cos_tophat' });
cos(602, 'Golden Crown',   'hat', 'crown',     { tile: 'cos_crown', rarity: 5 });
cos(603, 'Propeller Hat',  'hat', 'propeller', { tile: 'cos_prop' });
cos(606, 'Wizard Hat',     'hat', 'wizard',    { color: '#5b3ea8', rarity: 3 });
cos(607, 'Pirate Hat',     'hat', 'pirate',    { color: '#20232a', rarity: 2 });
cos(608, 'Halo',           'hat', 'halo',      { color: '#ffe36b', rarity: 4 });
cos(609, 'Devil Horns',    'hat', 'horns',     { color: '#c0392b', rarity: 3 });
cos(610, 'Party Cap',      'hat', 'party',     { color: '#e85aa0' });
// face
cos(620, 'Sunglasses',     'face', 'sunglasses', { color: '#15151a' });
cos(621, 'Nerd Glasses',   'face', 'glasses',    { color: '#222' });
cos(622, 'Monocle',        'face', 'monocle',    { color: '#E6C446', rarity: 3 });
cos(623, 'Eye Patch',      'face', 'eyepatch',   { color: '#111' });
// back — wings grant flight (extra mid-air jumps + glide)
cos(604, 'Angel Wings',    'back', 'angel',   { tile: 'cos_wings', rarity: 4, fly: true });
cos(605, 'Bat Wings',      'back', 'bat',      { tile: 'cos_batwings', rarity: 3, fly: true });
cos(630, 'Hero Cape',      'back', 'cape',     { color: '#c0392b', rarity: 2 });
cos(631, 'Jetpack',        'back', 'jetpack',  { color: '#8a8a90', rarity: 3, fly: true });
cos(632, 'Dragon Wings',   'back', 'dragon',   { color: '#2f7d4f', rarity: 5, fly: true });
cos(633, 'Fairy Wings',    'back', 'fairy',    { color: '#9ad8ff', rarity: 4, fly: true });
// hand (held)
cos(640, 'Sword',          'hand', 'sword',    { color: '#d8d8e0', rarity: 2 });
cos(641, 'Magic Wand',     'hand', 'wand',     { color: '#8a3ec0', rarity: 3 });
cos(642, 'Torch',          'hand', 'torch',    { color: '#e8a030' });
cos(643, 'Balloon',        'hand', 'balloon',  { color: '#e85aa0' });
// feet
cos(650, 'Boots',          'feet', 'boots',    { color: '#5a3a1e' });
cos(651, 'Rocket Boots',   'feet', 'rocket',   { color: '#c0392b', rarity: 3 });
// event hats: earned in seasonal events (events.js), never in packs
for (const [id, name, style] of [[675, 'Winter Hood', 'winterhat'], [671, 'Heart Band', 'hearts'], [672, 'Bunny Ears', 'bunny'], [673, 'Straw Hat', 'straw'], [674, 'Pumpkin Head', 'pumpkin']]) { cos(id, name, 'hat', style, { rarity: 5 }); ITEMS[id].event = true; }
// pets follow their owner. `perk`: what they sometimes find, see features/progress.js
const pet = (id, name, look, color, rarity, perk, info, event = false) => { cos(id, name, 'pet', look, { tile: 'pet_' + look, color, rarity }); Object.assign(ITEMS[id], { perk, info, event }); };
pet(680, 'Slime',        'slime',  '#6fd85a', 2, 'gems', 'Sometimes finds a gem when you break blocks.');
pet(681, 'Kitten',       'cat',    '#ffa84a', 3, 'bait', 'Sometimes saves your bait when you fish.');
pet(682, 'Owl',          'owl',    '#b07a4a', 3, 'xp',   'You learn a little more from every harvest.');
pet(683, 'Baby Dragon',  'dragon', '#e8504a', 5, 'gems', 'Sometimes finds a gem when you break blocks.');
pet(684, 'Robot',        'robot',  '#8fb0d8', 4, 'xp',   'You learn a little more from every harvest.');
pet(685, 'Snow Buddy',   'snow',   '#f2f8ff', 5, 'xp',   'You learn a little more from every harvest.', true);
pet(686, 'Love Bird',    'bird',   '#ff8ab8', 5, 'bait', 'Sometimes saves your bait when you fish.', true);
pet(687, 'Lamb',         'lamb',   '#fff3e4', 5, 'gems', 'Sometimes finds a gem when you break blocks.', true);
pet(688, 'Crab',         'crab',   '#ff7a4a', 5, 'bait', 'Sometimes saves your bait when you fish.', true);
pet(689, 'Little Ghost', 'ghost',  '#e8ecff', 5, 'gems', 'Sometimes finds a gem when you break blocks.', true);
// body (outfit)
cos(660, 'Tuxedo',         'body', 'tuxedo',   { color: '#1b1b22', rarity: 2 });
cos(661, 'Knight Armor',   'body', 'armor',    { color: '#b8bcc8', rarity: 3 });
cos(662, 'Spacesuit',      'body', 'spacesuit',{ color: '#dfe6ef', rarity: 4 });
cos(663, 'Hoodie',         'body', 'hoodie',   { color: '#3a62c0' });
cos(664, 'Raincoat',       'body', 'raincoat', { color: '#f0c020' });
// extra hats / face / hand / feet to round out the wardrobe
cos(611, 'Cowboy Hat',     'hat',  'cowboy',   { color: '#8a5a2a', rarity: 2 });
cos(612, 'Beanie',         'hat',  'beanie',   { color: '#c0392b' });
cos(624, 'Mustache',       'face', 'mustache', { color: '#3a2a1a' });
cos(625, 'Clown Nose',     'face', 'clownnose',{ color: '#e0402a' });
cos(644, 'Shield',         'hand', 'shield',   { color: '#b0b4c0', rarity: 2 });
cos(645, 'Pickaxe (Prop)', 'hand', 'pickprop', { color: '#9a9aa0' });
cos(652, 'Sandals',        'feet', 'sandals',  { color: '#c8a060' });

// --- RARE wings & items (splice/pack/drop only) --------------------------
// Signature wings emit a particle trail when you jump (visible to everyone).
cos(634, 'Phoenix Wings',  'back', 'phoenix',  { color: '#ff7a2a', rarity: 6, fly: true, effect: 'fire' });
cos(635, 'Crystal Wings',  'back', 'crystal',  { color: '#7fe8ff', rarity: 5, fly: true, effect: 'frost' });
cos(636, 'Shadow Wings',   'back', 'shadow',   { color: '#5a4a72', rarity: 5, fly: true, effect: 'shadow' });
cos(637, 'Rainbow Wings',  'back', 'rainbow',  { color: '#ff5ab0', rarity: 7, fly: true, effect: 'sparkle' });
cos(638, 'Golden Wings',   'back', 'goldwing', { color: '#ffd24a', rarity: 6, fly: true, effect: 'sparkle' });
cos(639, 'Butterfly Wings','back', 'butterfly',{ color: '#e86af0', rarity: 4, fly: true });
// requested signature wings
cos(667, 'Devil Wings',        'back', 'devil',     { color: '#c0392b', rarity: 4, fly: true, effect: 'embers' });
cos(668, 'Nightmare Wings',    'back', 'nightmare', { color: '#4c1d95', rarity: 7, fly: true, effect: 'shadow' });
cos(669, 'Autumn Wings',       'back', 'autumn',    { color: '#e67e22', rarity: 5, fly: true, effect: 'leaves' });
cos(670, 'Golden Angel Wings', 'back', 'goldangel', { color: '#ffd700', rarity: 6, fly: true, effect: 'sparkle' });
cos(613, 'Diamond Crown',  'hat',  'crown',    { color: '#7fe8e0', rarity: 6 });
cos(614, 'Viking Helm',    'hat',  'viking',   { color: '#b8bcc8', rarity: 3 });
cos(615, 'Demon Horns',    'hat',  'horns',    { color: '#7a1020', rarity: 5 });
cos(626, 'Cyber Visor',    'face', 'sunglasses',{ color: '#19b9ff', rarity: 4 });
cos(646, 'Flaming Sword',  'hand', 'sword',    { color: '#ff6a2a', rarity: 5 });
cos(647, 'Excalibur',      'hand', 'sword',    { color: '#aef0ff', rarity: 7 });
cos(665, 'Dragon Armor',   'body', 'armor',    { color: '#2f7d4f', rarity: 6 });
cos(666, 'Cyber Suit',     'body', 'spacesuit',{ color: '#19b9ff', rarity: 5 });

cos(BONE_SWORD, 'Bone Sword',        'hand', 'sword', { color: '#efe6d0', rarity: 3 });
cos(ROYAL_SWORD, 'Royal Slime Sword', 'hand', 'sword', { color: '#6fe07a', rarity: 6 });
// Forged at a Furnace
export const IRON_SWORD = 870, RUBY_SWORD = 871, DIAMOND_SWORD = 872, STAR_SWORD = 873, IRON_ARMOR = 874, EMERALD_ARMOR = 875, DIAMOND_ARMOR = 876, MOON_SWORD = 877, OPAL_CROWN = 878, PINK_CROWN = 879;
cos(IRON_SWORD, 'Iron Sword',       'hand', 'sword', { color: '#c6ccd8', rarity: 2 });
cos(RUBY_SWORD, 'Ruby Sword',       'hand', 'sword', { color: '#f0506a', rarity: 4 });
cos(MOON_SWORD, 'Moonblade',        'hand', 'sword', { color: '#8f7bff', rarity: 5 });
cos(DIAMOND_SWORD, 'Diamond Sword', 'hand', 'sword', { color: '#6fe6de', rarity: 6 });
cos(STAR_SWORD, 'Starfall Blade',   'hand', 'sword', { color: '#ffe06a', rarity: 7 });
cos(IRON_ARMOR, 'Iron Armor',       'body', 'armor', { color: '#a4acbc', rarity: 2 });
cos(EMERALD_ARMOR, 'Emerald Armor', 'body', 'armor', { color: '#3fc46e', rarity: 5 });
cos(DIAMOND_ARMOR, 'Diamond Armor', 'body', 'armor', { color: '#6fdcea', rarity: 6 });
cos(OPAL_CROWN, 'Black Opal Crown',   'hat',  'crown', { color: '#4a3f78', rarity: 7 });
cos(PINK_CROWN, 'Pink Diamond Crown', 'hat',  'crown', { color: '#ff8fd2', rarity: 7 });
// Weapons that aren't swords, and the first sword (weapons.js)
for (const w of WEAPONS) cos(w.id, w.name, 'hand', w.style, { color: w.color, rarity: w.rarity });
// More armor (armor.js)
for (const a of ARMOR) { cos(a.id, a.name, a.slot, a.slot === 'hat' ? 'helmet' : a.slot === 'feet' ? 'greaves' : 'plate', { color: a.color, rarity: a.rarity }); ITEMS[a.id].look = a.look; }
for (const id of [...WEAPONS.map((w) => w.id), ...ARMOR.map((a) => a.id), BONE_SWORD, ROYAL_SWORD, IRON_SWORD, RUBY_SWORD, DIAMOND_SWORD, STAR_SWORD, MOON_SWORD, IRON_ARMOR, EMERALD_ARMOR, DIAMOND_ARMOR, OPAL_CROWN, PINK_CROWN]) ITEMS[id].event = true; // made or won, never in packs
for (const [id, damage] of [[640, 11], [IRON_SWORD, 14], [BONE_SWORD, 16], [646, 21], [RUBY_SWORD, 23], [ROYAL_SWORD, 26], [MOON_SWORD, 27], [DIAMOND_SWORD, 29], [647, 32], [STAR_SWORD, 36]]) Object.assign(ITEMS[id], { damage, info: `Worn in your hand. Hits monsters for about ${damage}, and works on players too.` });
for (const { id, damage, info = '', shot, n } of WEAPONS) Object.assign(ITEMS[id], { damage, info: `Worn in your hand. ${shot ? 'Pick the Fist, then click where to shoot. ' : ''}${info ? info + ' ' : ''}${rateOf(id) ? `Fires ${rateOf(id)} times a second. ` : ''}Hits monsters for about ${damage}${n ? ` with each of ${n} pellets` : ''}, and works on players too.`, ...(shot ? { shoots: true } : {}) });
for (const [id, armor] of [[IRON_ARMOR, 0.15], [661, 0.25], [666, 0.3], [EMERALD_ARMOR, 0.32], [DIAMOND_ARMOR, 0.38], [665, 0.4], ...ARMOR.map((a) => [a.id, a.armor])]) Object.assign(ITEMS[id], { armor, info: `Worn on your ${{ hat: 'head', feet: 'feet' }[ITEMS[id].slot] || 'body'}. Monsters and players hurt you ${Math.round(armor * 100)}% less.${ITEMS[id].slot === 'body' ? ' A helmet and boots add to that.' : ' Adds to the rest of your armor.'}` });

export const COSMETIC_SLOTS = ['hat', 'face', 'back', 'hand', 'feet', 'body', 'pet'];
export const ALL_COSMETICS = Object.values(ITEMS).filter((i) => i.kind === 'cosmetic' && i.slot !== 'pet' && !i.event); // what packs hold
export const PETS = Object.values(ITEMS).filter((i) => i.slot === 'pet' && !i.event);
export const petWeight = (d) => 6 - d.rarity; // rarer pets hatch less often

// Rarity tiers (Growtopia-style) for UI labels/colours.
export const RARITY = [
  { max: 1, name: 'Common',    color: '#b8c4d0' },
  { max: 2, name: 'Uncommon',  color: '#52c76a' },
  { max: 3, name: 'Rare',      color: '#4aa3ff' },
  { max: 4, name: 'Epic',      color: '#b06af0' },
  { max: 5, name: 'Legendary', color: '#ffb000' },
  { max: 6, name: 'Mythic',    color: '#ff5a7a' },
  { max: 99, name: 'Ultra',    color: '#19d2ff' },
];
export function rarityOf(id) { const d = getItem(id); return d ? (d.rarity || 1) : 1; }
export function rarityInfo(r) { for (const t of RARITY) if (r <= t.max) return t; return RARITY[RARITY.length - 1]; }

// --- packs: buy with gems, roll randomized contents server-side ----------
// kind:'pack'. `roll` describes how the server fills it.
export const PACKS = [
  { id: 701, name: 'Clothes Pack',      price: 50,   roll: { type: 'cosmetic', maxRarity: 2, count: 1 } },
  { id: 702, name: 'Rare Clothes Pack', price: 600,  roll: { type: 'cosmetic', maxRarity: 6, minRarity: 3, count: 1 } },
  { id: 708, name: 'Legendary Pack',    price: 6000, roll: { type: 'cosmetic', maxRarity: 7, minRarity: 5, count: 1 } },
  { id: 703, name: 'Starter Seed Pack', price: 40,   roll: { type: 'seed', maxRarity: 2, count: 3 } },
  { id: 704, name: 'Rare Seed Pack',    price: 500, roll: { type: 'seed', maxRarity: 5, minRarity: 3, count: 5 } },
  { id: 705, name: 'Builder Block Pack',price: 120,  roll: { type: 'blocks', pool: [3, 6, 11, 9, 10], each: 30 } },
  { id: 706, name: 'Pixel Pack',        price: 300,  roll: { type: 'blocks', pool: [27, 28, 29, 30, 31, 32, 33, 34, 35], each: 25 } },
  { id: 709, name: 'Pet Egg',           price: 1200, roll: { type: 'pet', count: 1 } },
  { id: 707, name: 'Gem Pack',          price: 250,  roll: { type: 'gems', min: 100, max: 380 } },
];
export const PACK_BY_ID = {};
for (const p of PACKS) { PACK_BY_ID[p.id] = p; reg({ id: p.id, name: p.name, kind: 'pack', stack: 99, tile: 'pack' }); }

// Diamond Lock is Mythic and worth 100 World Locks (Growtopia lock currency).
if (ITEMS[DIAMOND_LOCK]) ITEMS[DIAMOND_LOCK].rarity = 6;
for (const [id, use] of [[SAPPHIRE, 'Iron and Diamond Pickaxes can’t be made without them'], [BLACK_OPAL, 'A Furnace turns it into a crown'], [PINK_DIAMOND, 'A Furnace turns it into a crown']]) Object.assign(ITEMS[id], { rarity: 7, info: `Lies alone, deep in the wilderness, and hardly anyone ever finds one. ${use}.` });
ITEMS[BIG_LOCK].rarity = 2; ITEMS[HUGE_LOCK].rarity = 3; ITEMS[WORLD_LOCK].rarity = 4;
export const LOCK_UPGRADE = { [WORLD_LOCK]: { to: DIAMOND_LOCK, ratio: 100 } };     // 100 WL -> 1 DL
export const LOCK_DOWNGRADE = { [DIAMOND_LOCK]: { to: WORLD_LOCK, ratio: 100 } };    // 1 DL -> 100 WL

export function getItem(id) { return ITEMS[id] || null; }
export function itemName(id) { const i = getItem(id); return i ? i.name : `#${id}`; }
export function maxStack(id) { const i = getItem(id); return i ? (i.stack || 999) : 999; }

// What one hit with a tool takes off `blockId`: pickaxes only help with ore and ground,
// and never break anything in one hit. needed, fist: what the block can take, and what a
// bare hit does to it (walls are weaker).
export const hitPower = (blockId, toolPower = 1, needed = blockHardness(blockId), fist = 1) =>
  (isDiggable(blockId) ? Math.max(fist, Math.min(fist * toolPower, needed / 2)) : fist);
// Hits needed to break `blockId` with a given tool power.
export function hitsToBreak(blockId, toolPower = 1) {
  return Math.max(1, Math.ceil(blockHardness(blockId) / hitPower(blockId, toolPower)));
}

// Seconds for a seed to grow into a harvestable tree — rarer = longer.
export function seedGrowSeconds(seedId) {
  const d = getItem(seedId);
  const rarity = d ? (d.rarity || 1) : 1;
  if (d && d.growSecs) return d.growSecs; // set by recipes.js from the splice tree
  return 10 + rarity * 8;
}
export function formatDuration(secs) {
  secs = Math.round(secs);
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60), s = secs % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

// --- the shop (Growtopia-style): you CANNOT buy every block/seed. Buy a few
// basic blocks, the base splice seeds, packs, tools, locks and common clothes.
// Everything else — colours, metals, gems, rare wings — comes from SPLICING,
// packs, or drops.
// `also`: a second shelf to find it on
export const SHOP = [
  // basic building blocks only
  { id: 2, price: 1, cat: 'blocks' }, { id: 4, price: 2, cat: 'blocks' }, { id: 6, price: 2, cat: 'blocks' },
  { id: 8, price: 1, cat: 'blocks' }, { id: 5, price: 3, cat: 'blocks' }, { id: 10, price: 5, cat: 'blocks' },
  { id: 9, price: 4, cat: 'blocks' }, { id: 11, price: 4, cat: 'blocks' },
  // BASE splice seeds — the roots of the tech tree. Buy these, then splice up!
  { id: seedIdFor(2), price: 5, cat: 'seeds' }, { id: seedIdFor(3), price: 8, cat: 'seeds' },
  { id: seedIdFor(17), price: 15, cat: 'seeds' }, { id: seedIdFor(8), price: 6, cat: 'seeds' },
  { id: seedIdFor(10), price: 10, cat: 'seeds' }, { id: seedIdFor(5), price: 8, cat: 'seeds' },
  { id: seedIdFor(1), price: 5, cat: 'seeds' }, { id: seedIdFor(7), price: 6, cat: 'seeds' },
  // tools; pickaxes are not for sale, they have to be made, and aren't in chests either
  { id: ROD, price: 300, cat: 'tools' },
  { id: WORM, price: 4, cat: 'tools' }, { id: LURE, price: 20, cat: 'tools' },
  { id: SPRAY, price: 30, cat: 'tools' }, { id: SUPER_SPRAY, price: 250, cat: 'tools' }, { id: DOOR_MOVER, price: 1500, cat: 'tools' },
  { id: MEGAPHONE, price: 200, cat: 'tools' }, { id: FIREWORK, price: 25, cat: 'tools' }, { id: CONFETTI, price: 15, cat: 'tools' },
  // world / locks
  { id: SMALL_LOCK, price: 50, cat: 'world' }, { id: BIG_LOCK, price: 500, cat: 'world' }, { id: HUGE_LOCK, price: 2000, cat: 'world' }, { id: 38, price: 2000, cat: 'world' },
  { id: 39, price: 60, cat: 'world' }, { id: 40, price: 20, cat: 'world' }, { id: 36, price: 100, cat: 'world' },
  // mechanisms — interactive / hazard blocks (Growtopia-style)
  { id: SPIKES, price: 25, cat: 'mech' }, { id: DEATH_SPIKES, price: 150, cat: 'mech' }, { id: CHECKPOINT, price: 40, cat: 'mech' },
  { id: PLATFORM, price: 8, cat: 'mech' }, { id: PORTAL, price: 120, cat: 'mech' }, { id: GATE, price: 80, cat: 'mech' },
  // machines and community blocks
  { id: VENDING, price: 1500, cat: 'machines' }, { id: DISPLAY, price: 100, cat: 'machines', also: 'blocks' }, { id: STORAGE, price: 800, cat: 'machines' },
  { id: DONATION, price: 150, cat: 'machines' }, { id: MAILBOX, price: 100, cat: 'machines' }, { id: BULLETIN, price: 100, cat: 'machines' },
  { id: PASSDOOR, price: 250, cat: 'machines' }, { id: DICE, price: 200, cat: 'machines', also: 'blocks' }, { id: MUSIC, price: 5, cat: 'machines', also: 'blocks' },
  { id: JAMMER, price: 400, cat: 'machines' }, { id: CHICKEN, price: 600, cat: 'machines' }, { id: COW, price: 600, cat: 'machines' },
  { id: GEMMACHINE, price: 3000, cat: 'machines' }, { id: WEATHER_NIGHT, price: 1000, cat: 'machines' }, { id: WEATHER_RAIN, price: 1000, cat: 'machines' },
  { id: WEATHER_SNOW, price: 1000, cat: 'machines' }, { id: WEATHER_SUNSET, price: 1000, cat: 'machines' }, { id: WEATHER_SPACE, price: 2500, cat: 'machines' },
  { id: RACE_START, price: 200, cat: 'machines' }, { id: RACE_FINISH, price: 200, cat: 'machines' }, { id: BATTLE, price: 800, cat: 'machines', also: 'blocks' },
  { id: MANNEQUIN, price: 300, cat: 'machines' }, { id: COLLECTOR, price: 4000, cat: 'machines' },
  { id: CLINIC, price: 1200, cat: 'machines' }, { id: STOVE, price: 900, cat: 'machines' }, { id: FURNACE, price: 150, cat: 'machines', also: 'blocks' }, { id: MEDKIT, price: 30, cat: 'tools' }, { id: POTION, price: 60, cat: 'tools' },
  { id: BLAST_DESERT, price: 2500, cat: 'tools' }, { id: BLAST_ICE, price: 2500, cat: 'tools' }, { id: BLAST_CANDY, price: 2500, cat: 'tools' },
  { id: 15, price: 15, cat: 'blocks' },
  // packs (the main way to get colours, rare clothes & rare wings)
  { id: 705, price: 120, cat: 'packs' }, { id: 706, price: 300, cat: 'packs' }, { id: 703, price: 40, cat: 'packs' },
  { id: 704, price: 500, cat: 'packs' }, { id: 701, price: 50, cat: 'packs' }, { id: 702, price: 600, cat: 'packs' },
  { id: 708, price: 6000, cat: 'packs' }, { id: 707, price: 250, cat: 'packs' }, { id: 709, price: 1200, cat: 'packs' },
  // wearables — common/uncommon only; RARE wings & items come from packs/splicing/drops
  { id: 601, price: 500, cat: 'wear' }, { id: 603, price: 800, cat: 'wear' }, { id: 606, price: 700, cat: 'wear' },
  { id: 607, price: 600, cat: 'wear' }, { id: 610, price: 200, cat: 'wear' }, { id: 620, price: 300, cat: 'wear' },
  { id: 621, price: 150, cat: 'wear' }, { id: 623, price: 250, cat: 'wear' }, { id: 630, price: 600, cat: 'wear' },
  { id: 642, price: 150, cat: 'wear' }, { id: 643, price: 120, cat: 'wear' }, { id: 650, price: 250, cat: 'wear' },
  { id: 660, price: 700, cat: 'wear' }, { id: 663, price: 300, cat: 'wear' }, { id: 664, price: 300, cat: 'wear' },
  { id: 611, price: 400, cat: 'wear' }, { id: 612, price: 150, cat: 'wear' }, { id: 624, price: 120, cat: 'wear' },
  { id: 625, price: 100, cat: 'wear' }, { id: 645, price: 200, cat: 'wear' }, { id: 652, price: 120, cat: 'wear' },
];

export const SHOP_PRICE = {};
for (const s of SHOP) SHOP_PRICE[s.id] = s.price;
export const SHOP_CAT = {};
for (const s of SHOP) SHOP_CAT[s.id] = s.cat;

// --- what may change hands -------------------------------------------------
export function isTradeable(id) { const d = getItem(id); return !!d && d.kind !== 'fist' && d.kind !== 'pack' && id !== WRENCH; }

// What admins can take from their item menu: all but the Fist and the Wrench, which everyone always has.
export function canTake(id) { const d = getItem(id); return !!d && d.kind !== 'fist' && id !== WRENCH; }

// --- token store: tokens come from daily quests and achievements ------------
export const TOKEN_SHOP = [
  { id: SUPER_SPRAY, price: 1 }, { id: MEGAPHONE, price: 1 }, { id: 603, price: 5 }, { id: 614, price: 12 },
  { id: 639, price: 20 }, { id: 635, price: 35 }, { id: 638, price: 60 }, { id: 647, price: 80 }, { id: 637, price: 100 },
];

// --- backpack ----------------------------------------------------------------
export const BASE_SLOTS = 40, SLOT_STEP = 10, MAX_SLOTS = 400;
export function slotUpgradePrice(slots) { const n = Math.max(0, Math.round((slots - BASE_SLOTS) / SLOT_STEP)); return 100 + 100 * n * n; }

// --- skin tones (free to change) ----------------------------------------------
export const SKIN_TONES = [
  ['Peach', '#ffcb9b'], ['Fair', '#ffe0c4'], ['Tan', '#e0a070'], ['Brown', '#a86a42'], ['Deep', '#6e4430'],
  ['Mint', '#8fe0b0'], ['Sky', '#8cc8ff'], ['Lilac', '#c8a4f4'], ['Rose', '#ff9ab8'], ['Stone', '#a8b0c0'],
];

// Starter inventory handed to brand-new players.
export const STARTER_INVENTORY = {
  [2]: 50,              // dirt
  [6]: 25,              // planks
  [seedIdFor(1)]: 3,    // grass seeds
  [seedIdFor(27)]: 2,   // red wool seeds
  [seedIdFor(31)]: 2,   // blue wool seeds
};
export const STARTER_GEMS = 100;
