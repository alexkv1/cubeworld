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

// The square a new lock with this reach would protect, and the lock that is in
// its way, if any. In the wilderness a path stays free between neighbours, so
// nobody can be shut in; your own locks may stand side by side everywhere.
export const LOCK_GAP = 2;
export const lockArea = (x, y, r) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });
export function lockInWay(world, locks, name, a) {
  return locks.find((l) => {
    const gap = world.open && l.owner !== name ? LOCK_GAP : 0;
    return a.x0 - gap <= l.x1 && a.x1 + gap >= l.x0 && a.y0 - gap <= l.y1 && a.y1 + gap >= l.y0;
  }) || null;
}
