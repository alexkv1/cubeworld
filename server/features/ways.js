// Signs that show the way in the wilderness: to your bases, to friends who are
// out there too, and to the nearest other player if you ask for it.
const EVERY = 2000, FRIENDS = 3;

export function makeWays(g) {
  let last = 0;
  const lower = (list) => new Set((list || []).map((n) => n.toLowerCase()));
  const away = (a, b) => Math.abs(a.player.pos[0] - b.player.pos[0]);
  // Ghosts are staff at work: nobody is led to them.
  const others = (ws) => [...ws.roomRef.members].filter((c) => c !== ws && c.player && !c.player.ghost).sort((a, b) => away(ws, a) - away(ws, b));
  const nearest = (ws) => { const no = lower(ws.profile.blocked), me = ws.profile.name.toLowerCase(); return others(ws).find((c) => !no.has(c.profile.name.toLowerCase()) && !lower(c.profile.blocked).has(me)); };

  function send(ws) {
    const mine = lower(ws.profile.friends), me = ws.profile.name.toLowerCase(), at = (c) => c.player.pos.map(Math.round);
    const friends = mine.size ? others(ws).filter((c) => mine.has(c.profile.name.toLowerCase()) && lower(c.profile.friends).has(me)).slice(0, FRIENDS) : [];
    if (ws.meet && (ws.meet.roomRef !== ws.roomRef || ws.meet.player.ghost)) ws.meet = null;
    const people = [...new Set([...friends, ...(ws.meet ? [ws.meet] : [])])].map((c) => [c.profile.name, ...at(c)]);
    const m = { t: 'ways', bases: (ws.profile.bases || []).map((b) => [b.x, b.y]), people }, text = JSON.stringify(m);
    if (text !== ws.ways) { ws.ways = text; g.send(ws, m); }
  }
  function tick(now) {
    if (now - last < EVERY) return; last = now;
    for (const room of g.rooms.values()) if (room.world.open) for (const ws of room.members) send(ws);
  }
  function entered(ws) { ws.ways = null; ws.meet = null; if (ws.roomRef.world.open) send(ws); }
  // Show the way to the nearest player, or stop doing so.
  function meet(ws) {
    ws.meet = ws.meet ? null : nearest(ws) || null; send(ws);
    g.say(ws, ws.meet ? `Follow the sign to ${ws.meet.profile.name}.` : 'Nobody else to walk to right now.');
  }
  return { tick, entered, meet, nearest };
}
