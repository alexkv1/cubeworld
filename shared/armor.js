// Armor: a suit, a helmet and boots, each worn in its own place. What they block adds up.
//   armor: the part of every hit from a monster or a player that it takes away
//   look: how it is painted, see public/js/art/armor.js
export const ARMOR = [
  { id: 900, name: 'Padded Vest', slot: 'body', look: 'padded', color: '#7fc46a', rarity: 1, armor: 0.08 },
  { id: 901, name: 'Bone Armor', slot: 'body', look: 'bone', color: '#efe6d0', rarity: 3, armor: 0.2 },
  { id: 902, name: 'Frost Armor', slot: 'body', look: 'frost', color: '#8fdcff', rarity: 5, armor: 0.35 },
  { id: 903, name: 'Magma Armor', slot: 'body', look: 'magma', color: '#5a4a5e', rarity: 6, armor: 0.42 },
  { id: 904, name: 'Starfall Armor', slot: 'body', look: 'star', color: '#6a5ad8', rarity: 7, armor: 0.45 },
  { id: 905, name: 'Iron Helmet', slot: 'hat', look: 'iron', color: '#a4acbc', rarity: 2, armor: 0.04 },
  { id: 906, name: 'Bone Helmet', slot: 'hat', look: 'bone', color: '#efe6d0', rarity: 3, armor: 0.05 },
  { id: 907, name: 'Frost Helmet', slot: 'hat', look: 'frost', color: '#8fdcff', rarity: 5, armor: 0.06 },
  { id: 908, name: 'Diamond Helmet', slot: 'hat', look: 'diamond', color: '#6fdcea', rarity: 6, armor: 0.07 },
  { id: 909, name: 'Magma Helmet', slot: 'hat', look: 'magma', color: '#5a4a5e', rarity: 6, armor: 0.08 },
  { id: 910, name: 'Starfall Helmet', slot: 'hat', look: 'star', color: '#6a5ad8', rarity: 7, armor: 0.09 },
  { id: 911, name: 'Iron Boots', slot: 'feet', look: 'iron', color: '#a4acbc', rarity: 2, armor: 0.03 },
  { id: 912, name: 'Frost Boots', slot: 'feet', look: 'frost', color: '#8fdcff', rarity: 5, armor: 0.04 },
  { id: 913, name: 'Diamond Boots', slot: 'feet', look: 'diamond', color: '#6fdcea', rarity: 6, armor: 0.05 },
  { id: 914, name: 'Magma Boots', slot: 'feet', look: 'magma', color: '#5a4a5e', rarity: 6, armor: 0.05 },
  { id: 915, name: 'Starfall Boots', slot: 'feet', look: 'star', color: '#6a5ad8', rarity: 7, armor: 0.06 },
];
export const [PADDED_VEST, BONE_ARMOR, FROST_ARMOR, MAGMA_ARMOR, STAR_ARMOR, IRON_HELMET, BONE_HELMET, FROST_HELMET, DIAMOND_HELMET, MAGMA_HELMET, STAR_HELMET,
  IRON_BOOTS, FROST_BOOTS, DIAMOND_BOOTS, MAGMA_BOOTS, STAR_BOOTS] = ARMOR.map((a) => a.id);

export const MOST_ARMOR = 0.6; // however much somebody wears, this much is the most
export const armorOf = (equipped, getItem) => Math.min(MOST_ARMOR, ['body', 'hat', 'feet'].reduce((sum, slot) => sum + (getItem(equipped[slot])?.armor || 0), 0));
