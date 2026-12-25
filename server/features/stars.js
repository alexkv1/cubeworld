// Fallen stars: now and then one lands in the wilderness, not far from a player.
// Everybody there is told where. Monsters guard it, it takes a while to break,
// and everyone who helped gets a share.
import { isSolid } from '../../shared/blocks.js';
import { lockAt } from '../../shared/access.js';

const FIRST = 180000, EVERY = 600000, SPREAD = 300000, STAYS = 480000;
const rnd = (a, b) => a + Math.random() * (b - a);

export function makeStars(g, now = Date.now) {
  let due = now() + FIRST, star = null; // star: { room, mob, x }
  const place = (x) => { const n = Math.round(Math.abs(x)); return `${n.toLocaleString('en')} blocks ${x < 0 ? 'left' : 'right'} of the Main Door`; };
  const tell = (room, to = null) => { const m = { t: 'star', at: star ? star.x : null }; if (to) g.send(to, m); else for (const c of room.members) g.send(c, m); };

  // The open ground at column x, or null if someone has locked or roofed it.
  function ground(w, x) {
    let y = w.surfaceAt(x) - 1;
    for (let i = 0; i < 12 && isSolid(w.get(x, y, 'fg')); i++) y--;
    for (let i = 0; i < 12 && !isSolid(w.get(x, y + 1, 'fg')); i++) y++;
    if (isSolid(w.get(x, y, 'fg')) || !isSolid(w.get(x, y + 1, 'fg')) || lockAt(w.locks, x, y)) return null;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1]]) if (isSolid(w.get(x + dx, y + dy, 'fg'))) return null;
    return y;
  }
  function fall(room, near) {
    const w = room.world;
    for (let i = 0; i < 24; i++) {
      const x = Math.floor(near + (Math.random() < 0.5 ? -1 : 1) * rnd(50, 130));
      if (Math.abs(x - w.spawn.x) < 70 || !w.inBounds(x - 3, 5) || !w.inBounds(x + 3, 5)) continue;
      room.load(x, 0); const y = ground(w, x); if (y === null) continue;
      const mob = g.mobs.add(room, 'star', x + 0.5, y + 1, g.mobs.levelAt(w, x, 0)); mob.until = now() + STAYS;
      star = { room, mob, x: x + 0.5 }; tell(room);
      for (const c of room.members) g.say(c, `🌠 A star fell ${place(x)}! Break it together and share the treasure.`);
      return true;
    }
    return false;
  }
  function tick(t) {
    if (star) {
      const { room, mob } = star;
      if (!room.mobs || !room.mobs.has(mob.id)) { star = null; due = t + EVERY + Math.random() * SPREAD; tell(room); return; }
      if (!mob.guarded) { // the guards wake when somebody gets close
        const c = g.mobs.targets(room.nearby(mob.x)).find((o) => Math.hypot(o.player.pos[0] - mob.x, o.player.pos[1] - mob.y) < 12);
        if (c) { mob.guarded = true; for (const dx of [-1.6, 1.6, 0]) g.mobs.add(room, dx ? 'slime' : 'bat', mob.x + dx, mob.y - (dx ? 0.1 : 1.8), mob.lv + 1); }
      }
      return;
    }
    if (t < due) return;
    due = t + 20000; // nobody there, or no good spot: try again soon
    for (const room of g.rooms.values()) if (room.world.open && room.members.size) {
      const all = [...room.members]; fall(room, all[(Math.random() * all.length) | 0].player.pos[0]); return;
    }
  }
  return {
    tick, entered: (ws) => { if (ws.roomRef.world.open) tell(ws.roomRef, ws); },
    command(ws, cmd) { // admins can call one down to try it out
      if (cmd !== 'star') return false;
      if (ws.profile.role !== 'admin') g.say(ws, 'No permission.');
      else if (!ws.roomRef || !ws.roomRef.world.open) g.say(ws, 'Stars only fall in the wilderness.');
      else if (star || !fall(ws.roomRef, ws.player.pos[0])) g.say(ws, star ? 'One has already fallen.' : 'No good spot near here.');
      return true;
    },
  };
}
