// Wands: used on another player, or on a place. Each use takes one out of the backpack.
// Only mods and admins bring them into the game; after that they are traded, dropped and
// kept like any other item. What a wand does is decided in server/features/wands.js.
//   k: its spell   ms: how long that lasts (0: it is over at once)
//   area: it strikes a place, this many tiles to each side, instead of one player
export const WANDS = [
  { id: 880, k: 'freeze', name: 'Freeze Wand', ms: 5000, color: '#7fdcff', rarity: 5, info: 'Freezes a player in a block of ice for 5 seconds.', did: 'froze you solid' },
  { id: 881, k: 'fire', name: 'Fire Wand', ms: 6000, color: '#ff7a2a', rarity: 5, info: 'Sets a player on fire for 6 seconds. It burns, but never knocks anyone out. Water puts it out.', did: 'set you on fire! Water puts it out' },
  { id: 882, k: 'curse', name: 'Curse Wand', ms: 12000, color: '#9b5cf0', rarity: 6, info: 'Curses a player’s hands: no breaking, building or fighting for 12 seconds.', did: 'cursed your hands. You can’t break, build or fight for a while' },
  { id: 883, k: 'snail', name: 'Snail Wand', ms: 10000, color: '#8fce4a', rarity: 4, info: 'Makes a player as slow as a snail for 10 seconds.', did: 'made you as slow as a snail' },
  { id: 884, k: 'slime', name: 'Slime Wand', ms: 20000, color: '#4fd06a', rarity: 4, info: 'Turns a player into a slime for 20 seconds.', did: 'turned you into a slime' },
  { id: 885, k: 'shrink', name: 'Shrink Wand', ms: 20000, color: '#ff8ac8', rarity: 4, info: 'Makes a player tiny for 20 seconds.', did: 'made you tiny' },
  { id: 886, k: 'wind', name: 'Wind Wand', ms: 0, color: '#d6f2f4', rarity: 4, info: 'Blows a player up and away from you.', did: 'blew you away' },
  { id: 887, k: 'swap', name: 'Swap Wand', ms: 0, color: '#4f8cff', rarity: 5, info: 'You and a player trade places.', did: 'traded places with you' },
  { id: 888, k: 'bolt', name: 'Lightning Wand', ms: 0, color: '#ffe14a', rarity: 6, area: 2.5, info: 'Calls down five lightning bolts on the place you choose. They hurt every player and monster there.', did: 'called lightning down on you' },
  { id: 889, k: 'heart', name: 'Heart Wand', ms: 0, color: '#ff5a7a', rarity: 5, info: 'Gives a player, or yourself, 50 health back and breaks any spell on them.', did: 'healed you' },
];
export const WAND_BY_ID = Object.fromEntries(WANDS.map((w) => [w.id, w]));
export const WAND_BY_SPELL = Object.fromEntries(WANDS.map((w) => [w.k, w]));
export const WAND_RANGE = 8;      // tiles
export const AREA_RANGE = 11;     // for wands that strike a place
export const SNAIL_PACE = 0.35;   // of the normal walking speed
// What a spell keeps its target from doing, by kind of message.
const HANDS = ['hit', 'place', 'plant', 'harvest', 'use', 'strike', 'shoot'];
export const STOPS = { freeze: new Set([...HANDS, 'break', 'interact', 'wrench', 'drop']), curse: new Set(HANDS) };
