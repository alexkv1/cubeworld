// Who may pass "Require access" doors and entrances. Used by the server and by
// the client's own movement, so both always agree. An area lock decides for the
// blocks inside it; everywhere else the World Lock does. The lobby of the
// wilderness belongs to the staff, and those are let through before this.
export function lockAt(locks, x, y) {
  for (const l of locks) if (x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1) return l;
  return null;
}
export function allowedAt(world, locks, name, x, y) {
  const by = lockAt(locks, x, y) || world;
  if (by === world && world.lobby && inside(world.lobby, x, y)) return false;
  return !by.owner || by.owner === name || (by.access || []).includes(name);
}

// The square a new lock with this reach would protect, and the lock that is in
// its way, if any. In the wilderness a path stays free between neighbours, so
// nobody can be shut in; your own locks may stand side by side everywhere.
export const LOCK_GAP = 2;
export const lockArea = (x, y, r) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });
// Does this square come closer than `far` to the Main Door of the wilderness?
export const nearDoor = (a, far) => a.x0 <= far && a.x1 >= -far;
export function lockInWay(world, locks, name, a) {
  return locks.find((l) => {
    const gap = world.open && l.owner !== name ? LOCK_GAP : 0;
    return a.x0 - gap <= l.x1 && a.x1 + gap >= l.x0 && a.y0 - gap <= l.y1 && a.y1 + gap >= l.y0;
  }) || null;
}

// A blacklisted player can't enter an area: its edge is a wall for them. If
// they are already inside when it happens, they can still walk out.
export const barredFrom = (lock, name) => (lock.banned || []).includes(name);
const HALF = 0.28, TALL = 0.92; // a little smaller than the body, so that standing at the edge counts as outside
export function wallsFor(locks, name, [x, y]) {
  return locks.filter((l) => barredFrom(l, name) && !(x + HALF > l.x0 && x - HALF < l.x1 + 1 && y > l.y0 + 0.02 && y - TALL < l.y1 + 1));
}
export const inside = (l, x, y) => x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1;
