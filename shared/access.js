// Who may pass "Require access" doors and entrances. Used by the server and by
// the client's own movement, so both always agree. An area lock decides for the
// blocks inside it; everywhere else the World Lock does.
export function lockAt(locks, x, y) {
  for (const l of locks) if (x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1) return l;
  return null;
}
export function allowedAt(world, locks, name, x, y) {
  const by = lockAt(locks, x, y) || world;
  return !by.owner || by.owner === name || (by.access || []).includes(name);
}

// A blacklisted player can't enter an area: its edge is a wall for them. If
// they are already inside when it happens, they can still walk out.
export const barredFrom = (lock, name) => (lock.banned || []).includes(name);
const HALF = 0.28, TALL = 0.92; // a little smaller than the body, so that standing at the edge counts as outside
export function wallsFor(locks, name, [x, y]) {
  return locks.filter((l) => barredFrom(l, name) && !(x + HALF > l.x0 && x - HALF < l.x1 + 1 && y > l.y0 + 0.02 && y - TALL < l.y1 + 1));
}
export const inside = (l, x, y) => x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1;
