// START is every newcomer's first world, and the Open World (openworld.js) is
// shared by all. Nobody may build around their doors, so new players can't be
// walled in, and nobody may claim them. Staff are exempt.
import { OPEN } from './openworld.js';

export const START = 'START';
// tiles around the door; a player at the door reaches past the sides of START's
const AREAS = { [START]: { side: 3, above: 6, below: 2 }, [OPEN]: { side: 9, above: 12, below: 4 } };
export const NO_LOCKS = 60; // in the Open World, bases start this far from the door

export function safeArea(world) {
  const a = Object.hasOwn(AREAS, world.name) && AREAS[world.name];
  if (!a) return null;
  const x = Math.floor(world.spawn.x), y = world.spawn.y; // the Main Door
  return { x0: x - a.side, x1: x + a.side, y0: y - a.above, y1: y + a.below };
}
export function isSafe(world, x, y) {
  const a = safeArea(world);
  return !!a && x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1;
}
export const tooCloseForLocks = (world, x) => Math.abs(x - world.spawn.x) < NO_LOCKS && NO_LOCKS;
