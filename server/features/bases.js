// Bases in the Open World: land that a player keeps with Small, Big and Huge
// Locks. World Locks don't work there. profile.bases lists the player's locks,
// [{ x, y, type }], so they can be counted and found again from far away.
import { SMALL_LOCK, BIG_LOCK, HUGE_LOCK, blockSpecial } from '../../shared/blocks.js';
import { getItem } from '../../shared/items.js';
import { lockAt, allowedAt } from '../../shared/access.js';

export const MAX_LOCKS = 5;
// Everyone who comes near is sent all of this at once, so there is an end to it.
const MAX_THINGS = 300, MAX_TREES = 800; // in one column of the world, 32 tiles wide
export const THINGS = new Set(['sign', 'door', 'portal', 'gate', 'passdoor', 'vending', 'display', 'storage', 'donation', 'mailbox', 'bulletin', 'mannequin', 'provider', 'dice']);
const ITEM = { small: SMALL_LOCK, big: BIG_LOCK, huge: HUGE_LOCK };
// These change a whole world, or only work for its owner.
const WHOLE_WORLD = new Set(['weather', 'jammer', 'music', 'racestart', 'racefinish', 'battle', 'collector']);
// These can't be broken while something is inside, so strangers could block the way with them.
const NEED_LOCK = new Set(['vending', 'display', 'storage', 'donation', 'mailbox', 'bulletin', 'mannequin', 'provider']);

export function makeBases(g) {
  const where = (x) => { const n = Math.round(Math.abs(x - 0.5)); return n < 1 ? 'at the Main Door' : `${n.toLocaleString('en')} block${n === 1 ? '' : 's'} ${x < 0.5 ? 'left' : 'right'} of the Main Door`; };
  const lockOf = (w, b) => w.locks.find((l) => l.x === b.x && l.y === b.y);

  // The player's locks, after checking that they still stand.
  function mine(ws) {
    const room = ws.roomRef, p = ws.profile, was = p.bases || [];
    for (const b of was) room.load(b.x, 0);
    return (p.bases = was.filter((b) => { const L = lockOf(room.world, b); return L && L.owner === p.name; }));
  }
  // Why there is no room here for another tree, or for a block like `special`; or null.
  function crowded(w, x, special) {
    const c = w.columns.get(x >> 5); if (!c) return null;
    let n = 0; if (special) { for (const id of c.fg) if (id && THINGS.has(blockSpecial(id))) n++; } else for (const t of w.trees) if (t.x >> 5 === c.cx) n++;
    if (n < (special ? MAX_THINGS : MAX_TREES)) return null;
    return special ? 'There are too many signs, doors and machines around here. Put this one further away.' : 'There are too many trees around here. Plant this one further away.';
  }
  // Why a block can't be placed here, or null. `keepOff`: this lock is too close
  // to the door, and how far it has to be. `lobby`: a staff member builds the lobby.
  function refuse(ws, x, y, special, { keepOff, lobby } = {}) {
    if (WHOLE_WORLD.has(special)) return 'That only works in a world of your own.';
    const w = ws.roomRef.world;
    if (NEED_LOCK.has(special) && !lobby && !(lockAt(w.locks, x, y) && allowedAt(w, w.locks, ws.profile.name, x, y))) return 'Lock this spot first. Here, machines need to stand inside your lock.';
    if (special !== 'lock') return null;
    if (g.stars.near(x, y)) return 'A fallen star lies here. It is for everyone, so lock this spot later.';
    if (keepOff) return `Everyone arrives here, so the way out of the lobby stays free. Place this lock at least ${keepOff} blocks from the Main Door.`;
    if (mine(ws).length >= MAX_LOCKS) return `You already have ${MAX_LOCKS} locks in the wilderness. Remove one first.`;
    return null;
  }
  function add(ws, L) { (ws.profile.bases ||= []).push({ x: L.x, y: L.y, type: L.type, ...(ws.profile.carried ? { carried: true } : {}) }); }
  function remove(L) {
    const p = g.findProfile(L.owner); if (!p || !p.bases) return; // the owner may be offline
    p.bases = p.bases.filter((b) => b.x !== L.x || b.y !== L.y); g.saveProfile(p);
  }
  // Full machines would be left standing with nobody able to remove them.
  function full(w, L) {
    for (const k in w.tiles) { const [x, y] = k.split(',').map(Number); if (x >= L.x0 && x <= L.x1 && y >= L.y0 && y <= L.y1 && g.blocks.holds(w, x, y)) return 'Empty the machines inside this lock first.'; }
    return null;
  }

  // Copy who may build, and who may not enter, to the player's other locks.
  function share(ws, L) {
    const room = ws.roomRef, others = mine(ws).map((b) => lockOf(room.world, b)).filter((o) => o !== L);
    for (const o of others) { o.access = [...(L.access || [])]; o.banned = [...(L.banned || [])]; g.broadcast(room, { t: 'lock_update', lock: o }); }
    return others.length;
  }

  // Room for a player in or next to the lock, or null.
  function spotNear(w, b) {
    const spots = []; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) spots.push([dx, dy]);
    spots.sort((p, q) => Math.hypot(...p) - Math.hypot(...q) || p[1] - q[1]);
    for (const [dx, dy] of spots) { const pos = [b.x + dx + 0.5, b.y + dy + 0.999]; if (w.inBounds(b.x, b.y + dy) && !g.bodyCollides(w, ...pos, { canPass: () => true, walls: [] })) return pos; }
    return null;
  }
  function go(ws, b) {
    if (g.tooFast(ws, 'base', 4, 20000)) return g.say(ws, 'Wait a moment before you travel again.');
    const spot = b && spotNear(ws.roomRef.world, b);
    if (!spot) return g.say(ws, b ? 'There is no room to stand at that lock.' : 'You have no base yet. Place a Small Lock to start one.');
    if (b.carried) ws.profile.carried = true;
    g.items.stop(ws); g.teleport(ws, spot);
  }

  function open(ws) {
    const room = ws.roomRef, list = mine(ws), near = g.ways.nearest(ws);
    g.dialogs.open(ws, { title: 'The Wilderness', icon: 'worlds', rows: [
      { t: 'text', text: 'One endless world for everyone. Anyone can build and break here, except inside somebody’s lock.' },
      { t: 'note', text: `You are ${where(ws.player.pos[0])}.` },
      { t: 'bar', label: 'Your locks', value: list.length, max: MAX_LOCKS },
      ...list.map((b, i) => ({ t: 'item', id: ITEM[b.type], text: (lockOf(room.world, b) || {}).title || getItem(ITEM[b.type]).name, sub: where(b.x + 0.5), btn: [`go:${i}`, 'Go there'] })),
      ...(list.length ? [] : [{ t: 'note', text: 'Find a nice spot and place a Small, Big or Huge Lock to keep it. The Store sells them.' }]),
      ...(near ? [{ t: 'note', text: `${room.members.size - 1 === 1 ? 'One other player is' : `${room.members.size - 1} other players are`} out here. The nearest is ${Math.round(Math.abs(near.player.pos[0] - ws.player.pos[0])).toLocaleString('en')} blocks to your ${near.player.pos[0] < ws.player.pos[0] ? 'left' : 'right'}.` }] : []),
      { t: 'buttons', items: [['door', 'Go to the Main Door'], ...(near ? [['meet', ws.meet ? 'Stop showing the way' : 'Find a player']] : [])] },
    ], cancel: 'Close' }, (b) => {
      if (ws.roomRef !== room) return;
      if (b === 'door') g.teleport(ws, [room.world.spawn.x, room.world.spawn.y]);
      else if (b === 'meet') g.ways.meet(ws);
      else if (b.startsWith('go:')) go(ws, list[Number(b.slice(3))]);
    });
  }
  function command(ws, cmd) {
    if (cmd !== 'base') return false;
    if (!ws.roomRef || !ws.roomRef.world.open) g.say(ws, 'Your bases are in the wilderness. Go there first.'); else go(ws, mine(ws).at(-1));
    return true;
  }
  return { share, crowded, refuse, add, remove, full, where, open, command };
}
