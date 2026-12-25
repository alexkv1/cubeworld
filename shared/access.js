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
