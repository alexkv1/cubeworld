// START is every newcomer's first world, and the Open World (openworld.js) is
// shared by all. Nobody may build around their doors, so new players can't be
// walled in, and nobody may claim them. Staff are exempt.
import { inside } from '../shared/access.js';

export const START = 'START';
// tiles around the door; a player at the door reaches past the sides of START's
const AROUND = { side: 3, above: 6, below: 2 };
// In the Open World that part is the lobby (world.lobby, see openworld.js). No
// lock may reach closer to the door than this: a strip beside the lobby stays
// open to all, so nobody can lock the way out.
export const NO_LOCKS = 70;

export function safeArea(world) {
  if (world.lobby) return world.lobby;
  if (world.name !== START) return null;
  const x = Math.floor(world.spawn.x), y = world.spawn.y; // the Main Door
  return { x0: x - AROUND.side, x1: x + AROUND.side, y0: y - AROUND.above, y1: y + AROUND.below };
}
export const inLobby = (world, x, y) => !!world.lobby && inside(world.lobby, x, y);
export function isSafe(world, x, y) {
  const a = safeArea(world);
  return !!a && inside(a, x, y);
}
