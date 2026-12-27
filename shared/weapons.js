// Weapons, worn in the hand. They hit monsters, and other players where fighting is
// allowed. server/features/fights.js decides every hit; the browser only says whom it
// swings at, or which way it shoots.
//   damage: what one hit takes off a monster   every: ms between two swings or shots
//   reach: tiles, for those you swing          push: [sideways, up] throws a player back
//   shot: what it shoots, see SHOTS            n, spread: how many at once, and how wide
export const FIST_KIND = { every: 400, reach: 2.6, push: [5, 4.5] };
const KINDS = {
  sword: FIST_KIND,
  spear: { every: 520, reach: 3.8, push: [5, 4.5] },
  hammer: { every: 900, reach: 2.6, push: [7.5, 7.5] },
};
// speed: tiles a second   fall: gravity   life: seconds   size: how close it has to pass
export const SHOTS = {
  arrow: { speed: 17, fall: 9, life: 1.4, size: 0.12, push: [3.5, 3.5] },
  bullet: { speed: 24, fall: 0, life: 0.55, size: 0.08, push: [2.5, 2] },
  pellet: { speed: 21, fall: 0, life: 0.28, size: 0.08, push: [4, 3.5] },
  slug: { speed: 30, fall: 0, life: 0.75, size: 0.1, push: [5, 4] },
  star: { speed: 20, fall: 0, life: 0.7, size: 0.16, push: null },
  gel: { speed: 13, fall: 14, life: 1.6, size: 0.24, push: [7.5, 7.5] },
};
export const WEAPONS = [
  { id: 890, name: 'Wooden Sword', style: 'sword', color: '#c98a4a', rarity: 1, damage: 8 },
  { id: 891, name: 'Iron Spear', style: 'spear', color: '#c6ccd8', rarity: 2, damage: 17, info: 'Reaches further than a sword.' },
  { id: 892, name: 'Magma Hammer', style: 'hammer', color: '#ff7a2a', rarity: 5, damage: 54, info: 'Slow, but it sends them flying.' },
  { id: 893, name: 'Hunting Bow', style: 'bow', color: '#b0713a', rarity: 1, damage: 14, shot: 'arrow', every: 750, info: 'Arrows fly far and drop a little on the way.' },
  { id: 894, name: 'Moon Bow', style: 'bow', color: '#8f7bff', rarity: 5, damage: 27, shot: 'arrow', every: 750, info: 'Arrows fly far and drop a little on the way.' },
  { id: 895, name: 'Flintlock Pistol', style: 'pistol', color: '#c6ccd8', rarity: 2, damage: 11, shot: 'bullet', every: 450, info: 'Quick and straight.' },
  { id: 896, name: 'Blunderbuss', style: 'blunderbuss', color: '#e0a83a', rarity: 3, damage: 8, shot: 'pellet', every: 1000, n: 5, spread: 0.34, info: 'Five pellets at once. Best from close by.' },
  { id: 897, name: 'Long Rifle', style: 'rifle', color: '#6fe6de', rarity: 5, damage: 48, shot: 'slug', every: 1500, info: 'Hits hard from very far away, but takes long to load.' },
  { id: 898, name: 'Star Blaster', style: 'blaster', color: '#ffe06a', rarity: 7, damage: 13, shot: 'star', every: 220, info: 'Fires one star after another.' },
  { id: 899, name: 'Slime Launcher', style: 'launcher', color: '#6fd85a', rarity: 4, damage: 17, shot: 'gel', every: 800, info: 'Lobs balls of slime that knock players back.' },
];
export const WOODEN_SWORD = 890, IRON_SPEAR = 891, MAGMA_HAMMER = 892, HUNTING_BOW = 893, MOON_BOW = 894, PISTOL = 895, BLUNDERBUSS = 896, RIFLE = 897, STAR_BLASTER = 898, SLIME_LAUNCHER = 899;
const KIND_OF = new Map(WEAPONS.map((w) => [w.id, w.shot ? w : { ...KINDS[w.style], ...w }]));

// How the item worn in the hand is used; anything without a kind of its own is swung like a fist.
export const weaponOf = (hand) => KIND_OF.get(hand) || FIST_KIND;

// What one hit takes off another player, before armor. The best weapons are about three times
// as good as a fist, not seven, so that a new player has a chance. `power`: its damage
// to monsters. Shots do a little less, because they come from a safe distance.
export const fightDamage = (weapon, power) => (4 * weapon.every / 400 / (weapon.n || 1) + 0.42 * power) * (weapon.shot ? 0.8 : 1);

// As the length of a punch: a swing or shot with what the hand holds, not a long arm.
export const SWING = 0;

// The angle that takes a shot of kind `k` through a point dx, dy away: a little upwards for
// those that fall. Straight at it if it is out of range.
export function angleTo(k, dx, dy) {
  const { speed: v, fall: g } = SHOTS[k], x = Math.abs(dx), root = v ** 4 - g * (g * x * x - 2 * dy * v * v);
  if (!g || root < 0 || x < 0.5) return Math.atan2(dy, dx);
  const up = Math.atan((v * v - Math.sqrt(root)) / (g * x)); return dx < 0 ? up - Math.PI : -up;
}
// Moves a shot { x, y, vx, vy } on by `dt` seconds. Server and browser both use this.
export function fly(s, dt) { s.vy += SHOTS[s.k].fall * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
