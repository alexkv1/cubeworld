// How wild it is in the wilderness: the further from the Main Door, the richer
// the ground. Terrain, monsters and rewards all go by these tiers.
// from = blocks from the door, to either side
export const TIERS = [
  { from: 0, name: 'Homeland' },
  { from: 400, name: 'Frontier' },
  { from: 1200, name: 'Wilds' },
  { from: 3000, name: 'Deep Wilds' },
  { from: 8000, name: 'Far Lands' },
];
export function tierAt(x) { let t = 0; while (t + 1 < TIERS.length && Math.abs(x) >= TIERS[t + 1].from) t++; return t; }
