// START is every newcomer's first world. Nobody may build around its door, so
// new players can't be walled in, and nobody may claim it. Staff are exempt.
export const START = 'START';
const SIDE = 3, ABOVE = 6, BELOW = 2; // tiles; a player at the door reaches past the sides

export function safeArea(world) {
  if (world.name !== START) return null;
  const x = Math.floor(world.spawn.x), y = world.spawn.y; // the Main Door
  return { x0: x - SIDE, x1: x + SIDE, y0: y - ABOVE, y1: y + BELOW };
}
export function isSafe(world, x, y) {
  const a = safeArea(world);
  return !!a && x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1;
}
