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

// Day and night, by the server's clock: the same for everyone in the wilderness.
export const DAY_MS = 20 * 60 * 1000;
const DUSK = 0.55, NIGHT = 0.65, DAWN = 0.9; // where they begin; a day begins at sunrise, 0
// 0 in daylight, 1 at night, and in between at dusk and dawn
export function darkness(now) {
  const t = (now % DAY_MS) / DAY_MS;
  return t < DUSK ? 0 : t < NIGHT ? (t - DUSK) / (NIGHT - DUSK) : t < DAWN ? 1 : (1 - t) / (1 - DAWN);
}
// The earth behind the ground, by rows under the surface: dirt, then stone. It is
// always there: where a wall is broken or dug away, this is what remains.
export function naturalWall(depth) { return depth <= 0 ? 0 : depth <= 4 ? 2 : 3; }
export const isNight = (now) => darkness(now) === 1;
