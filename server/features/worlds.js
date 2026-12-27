// World ownership tools: lock settings, moderation by the owner, home world,
// "my worlds", and the list of busy worlds for the world menu.
import { isSolid } from '../../shared/blocks.js';
import { lockAt, inside } from '../../shared/access.js';
import { OPEN } from '../openworld.js';
import { isGuest } from '../../shared/guests.js';

const MAX_ACCESS = 26, RESERVED = new Set(['EXIT', 'ADMIN', 'SYSTEM']);
const lower = (s) => String(s || '').toLowerCase();

export function makeWorlds(g) {
  // --- ownership -------------------------------------------------------------
  const remember = (p, name) => { p.worlds = [...new Set([...(p.worlds || []), name])].slice(-200); };
  const forget = (p, name) => { p.worlds = (p.worlds || []).filter((w) => w !== name); };
  function announce(room) { const w = room.world; g.broadcast(room, { t: 'ownership', owner: w.owner, access: w.access, isPublic: w.isPublic }); }
  function setOwner(room, ws) {
    const w = room.world, before = w.owner && g.find(w.owner);
    if (before) { forget(before.profile, w.name); g.commit(before); }
    w.owner = ws.profile.name; w.access = []; w.isPublic = false;
    remember(ws.profile, w.name); announce(room); room.markDirty(); g.likes.showAll(room);
    g.tellRoom(room, `${w.name} now belongs to ${w.owner}.`);
  }
  function claimed(ws) { remember(ws.profile, ws.roomRef.world.name); g.commit(ws); g.likes.showAll(ws.roomRef); }
  function released(ownerName, world) { const o = ownerName && g.find(ownerName); if (o) { forget(o.profile, world); g.commit(o); } }
  // Worlds can change hands while the old owner is offline: tidy up on entry.
  function entered(ws) {
    const w = ws.roomRef.world, mine = w.owner === ws.profile.name, listed = (ws.profile.worlds || []).includes(w.name);
    if (mine && !listed) remember(ws.profile, w.name); else if (!mine && listed) forget(ws.profile, w.name);
  }

  // --- entry rules -------------------------------------------------------------
  // Returns a reason to refuse, or null.
  function refuse(ws, name, world) {
    if (RESERVED.has(name)) return 'That name is reserved. Try another one.';
    if (g.isStaff(ws.profile) || world.owner === ws.profile.name) return null;
    const until = (world.meta.bans || {})[lower(ws.profile.name)];
    if (until && until > Date.now()) return `You are banned from ${name} for ${Math.ceil((until - Date.now()) / 60000)} more minutes.`;
    const min = world.meta.minLevel || 1;
    if (g.levelFor(ws.profile.xp || 0) < min && !world.access.includes(ws.profile.name)) return `${name} is for players of level ${min} and up.`;
    return null;
  }

  // --- moderation ------------------------------------------------------------------
  const helps = (ws, w) => !!w.owner && (w.owner === ws.profile.name || w.access.includes(ws.profile.name));
  // What this player may do to another one here:
  //   world - kick, ban and pull: the world owner, people with access, and staff
  //   kill  - the world owner and staff
  //   area  - the lock around `other`, if this player owns it (staff: any lock)
  function powers(ws, other) {
    const w = ws.roomRef && ws.roomRef.world, me = ws.profile, them = other.profile;
    if (!w || other === ws || other.roomRef !== ws.roomRef) return {};
    if (g.isStaff(them) ? !g.outranks(me, them) : w.owner === them.name && !g.isStaff(me)) return {};
    const [x, y] = other.player.pos, L = lockAt(w.locks, Math.floor(x), Math.floor(y - 0.5));
    return { world: helps(ws, w) || g.isStaff(me), kill: g.rules(ws), area: L && L.owner !== them.name && (L.owner === me.name || g.isStaff(me)) ? L : null };
  }
  const ALLOWED = { pull: 'world', kick: 'world', ban: 'world', kill: 'kill', summon: 'area', blacklist: 'area' };
  function moderate(ws, action, other) {
    const may = powers(ws, other)[ALLOWED[action]];
    if (!may) return g.say(ws, action === 'summon' || action === 'blacklist' ? 'They are not in your area any more.' : "You can't do that to this player.");
    const room = ws.roomRef, w = room.world, name = other.profile.name, me = ws.profile.name;
    if (g.tooFast(ws, 'moderate', 6, 10000)) return g.say(ws, 'Slow down a little.');
    if (action === 'pull' || action === 'summon') {
      const [x, y] = ws.player.pos, tx = Math.floor(x), ty = Math.floor(y - 0.5);
      if (action === 'summon' && !inside(may, tx, ty)) return g.say(ws, 'Stand in your area to summon someone.'); // so nobody is dragged out of it
      if (g.barredAt(other, tx, ty)) return g.say(ws, `${name} is blacklisted where you stand.`);
      g.games.stopRace(other, 'Your race was stopped.'); g.teleport(other, [x, y]); return g.tellRoom(room, `${me} summoned ${name}.`, ws);
    }
    if (action === 'kill') return g.mobs.knockOut(other, `was struck down by ${me}`);
    if (action === 'blacklist') {
      may.banned = [...(may.banned || []).filter((n) => n !== name), name].slice(-MAX_ACCESS); may.access = (may.access || []).filter((n) => n !== name);
      room.markDirty(); g.broadcast(room, { t: 'lock_update', lock: may });
      if (other.dialog) g.dialogs.close(other);
      g.games.stopRace(other, 'Your race was stopped.'); g.teleport(other, outside(w, may, other.player.pos));
      g.say(other, `${may.owner} doesn't want you in this area any more.`); return g.say(ws, `${name} can't enter this area any more. Wrench the lock to allow them again.`);
    }
    if (action === 'ban') { const bans = (w.meta.bans ||= {}); for (const k in bans) if (bans[k] < Date.now()) delete bans[k]; bans[lower(name)] = Date.now() + 3600000; room.markDirty(); }
    g.tellRoom(room, action === 'ban' ? `${me} banned ${name} from ${w.name} for an hour.` : `${me} kicked ${name}.`, ws);
    g.removeFrom(other, me, action === 'ban' ? `You were banned from ${w.name} for an hour.` : `You were kicked from ${w.name}.`);
  }
  // The nearest place to stand beside an area, or the world's door.
  function outside(w, L, [x, y]) {
    const free = (tx, ty) => w.inBounds(tx, ty) && !isSolid(w.get(tx, ty, 'fg')) && !lockAt(w.locks, tx, ty), py = Math.floor(y - 0.5);
    const sides = x - L.x0 < L.x1 + 1 - x ? [L.x0, -1, L.x1, 1] : [L.x1, 1, L.x0, -1];
    for (let d = 1; d <= 6; d++) for (const i of [0, 2]) for (let up = 0; up <= 24; up++) {
      const tx = sides[i] + sides[i + 1] * d, ty = py + (up % 2 ? -1 : 1) * Math.ceil(up / 2);
      if (free(tx, ty) && isSolid(w.get(tx, ty + 1, 'fg'))) return [tx + 0.5, ty + 1];
    }
    return [w.spawn.x, w.spawn.y];
  }

  // --- lock dialogs --------------------------------------------------------------------
  const accessRows = (list) => [
    { t: 'heading', text: 'Who can build here' },
    ...(list.length ? list.map((n) => ({ t: 'player', name: n, on: !!g.find(n), sub: g.find(n) ? 'Online' : 'Offline', btns: [[`rem:${n}`, 'Remove', 'red']] })) : [{ t: 'note', text: 'Only you.' }]),
  ];
  function addRow(ws, list, owner) {
    const names = [...ws.roomRef.nearby(ws.player.pos[0])].map((c) => c.profile.name).filter((n) => n !== owner && !list.includes(n) && !isGuest(n));
    return list.length >= MAX_ACCESS ? [{ t: 'note', text: 'The list is full.' }] : names.length ? [{ t: 'heading', text: 'Add someone who is here' }, { t: 'buttons', items: names.slice(0, 12).map((n) => [`add:${n}`, '+ ' + n]) }] : [{ t: 'note', text: 'Players who are near you can be added here.' }];
  }
  function edit(list, button, ws) { // -> true if the access list changed
    const [cmd, name] = button.split(':');
    if (cmd === 'rem' && list.includes(name)) { list.splice(list.indexOf(name), 1); return true; }
    if (cmd === 'add' && list.length < MAX_ACCESS && !list.includes(name) && !isGuest(name) && [...ws.roomRef.members].some((c) => c.profile.name === name)) {
      list.push(name); const o = g.find(name); if (o) g.say(o, `${ws.profile.name} gave you access in ${ws.roomRef.world.open ? 'their base' : ws.roomRef.world.name}.`); return true;
    }
    return false;
  }
  function lockInfo(ws, title, owner, open, access) {
    g.dialogs.open(ws, { title, icon: 'lock', rows: [{ t: 'text', text: `Owned by ${owner || 'nobody'}.` }, { t: 'note', text: access ? 'You have access here.' : open ? 'Open to the public: anyone can build.' : 'You can’t build here.' }], cancel: 'Close' }, () => {});
  }

  function worldLock(ws) {
    const room = ws.roomRef, w = room.world, me = ws.profile.name;
    if (!w.owner) return g.say(ws, 'This world has no owner. Place a World Lock to claim it.');
    if (!g.rules(ws)) return lockInfo(ws, `${w.name}'s World Lock`, w.owner, w.isPublic, w.access.includes(me));
    const m = w.meta;
    g.dialogs.open(ws, { key: 'worldlock', title: `Edit ${w.name}`, icon: 'lock', rows: [
      { t: 'check', name: 'public', label: 'Let anyone build and break', value: w.isPublic },
      { t: 'check', name: 'monsters', label: 'Monsters in caves and at night', value: g.mobs.allowed(w) },
      { t: 'check', name: 'peace', label: 'No fighting between players', value: !!m.peace },
      { t: 'number', name: 'level', label: 'Lowest level that can enter', value: m.minLevel || 1, min: 1, max: 100 },
      { t: 'number', name: 'bpm', label: 'Music speed (beats per minute)', value: m.bpm || 100, min: 20, max: 200 },
      { t: 'check', name: 'quiet', label: 'Turn off music notes', value: !!m.noMusic },
      { t: 'buttons', items: [...(w.owner === me ? [['home', ws.profile.home === w.name ? 'This is your home world' : 'Set as home world']] : []), ['unban', `Clear bans (${Object.keys(m.bans || {}).length})`]] },
      ...accessRows(w.access), ...addRow(ws, w.access, w.owner),
    ], ok: 'Save', cancel: 'Close' }, (b, f) => {
      if (ws.roomRef !== room || !w.owner || !g.rules(ws)) return;
      w.isPublic = f.bool('public'); m.monsters = f.bool('monsters'); m.peace = f.bool('peace'); m.minLevel = f.int('level', 1, 100); m.bpm = f.int('bpm', 20, 200); m.noMusic = f.bool('quiet');
      edit(w.access, b, ws);
      if (b === 'home') { ws.profile.home = w.name; g.commit(ws); g.say(ws, `${w.name} is your home world. Type /home to come back.`); }
      if (b === 'unban') m.bans = {};
      room.markDirty(); announce(room); g.broadcast(room, { t: 'worldmeta', meta: publicMeta(w) });
      if (b === 'ok') g.say(ws, '✔ World settings saved.'); else worldLock(ws);
    });
  }
  function areaLock(ws, x, y) {
    const room = ws.roomRef, L = room.world.locks.find((l) => l.x === x && l.y === y), me = ws.profile.name;
    if (!L) return g.say(ws, 'This lock is only here to look at. Yours is set up right here, with the Wrench.');
    if (L.owner !== me && !g.staffAt(ws, x, y)) return lockInfo(ws, 'Area lock', L.owner, !!L.isPublic, (L.access || []).includes(me));
    L.access ||= [];
    g.dialogs.open(ws, { key: 'arealock', title: 'Edit area lock', icon: 'lock', rows: [
      { t: 'input', name: 'title', label: 'Name of this place', value: L.title || '', max: 24, ph: 'Shown above the lock' },
      { t: 'note', text: `Protects ${L.x1 - L.x0 + 1} by ${L.y1 - L.y0 + 1} blocks, with the lock in the middle.` },
      { t: 'check', name: 'public', label: 'Let anyone build and break in this area', value: !!L.isPublic },
      { t: 'check', name: 'air', label: 'Protect blocks only, not empty space', value: !!L.air },
      { t: 'check', name: 'calm', label: 'Keep monsters out', value: !!L.calm },
      { t: 'check', name: 'peace', label: 'No fighting between players in here', value: !!L.peace },
      ...accessRows(L.access), ...addRow(ws, L.access, L.owner),
      ...(room.world.open && L.owner === me && (ws.profile.bases || []).length > 1 ? [{ t: 'buttons', items: [['share', 'Same people at all my locks']] }] : []),
      { t: 'heading', text: 'Blacklist' },
      ...((L.banned || []).length ? L.banned.map((n) => ({ t: 'player', name: n, sub: 'Can’t enter this area', btns: [[`allow:${n}`, 'Allow again']] })) : [{ t: 'note', text: 'Nobody. Use the Wrench on a player in this area to blacklist them.' }]),
    ], ok: 'Save', cancel: 'Close' }, (b, f) => {
      if (ws.roomRef !== room || !room.world.locks.includes(L) || (L.owner !== me && !g.staffAt(ws, x, y))) return;
      L.isPublic = f.bool('public'); L.air = f.bool('air'); L.calm = f.bool('calm'); L.peace = f.bool('peace'); L.title = g.cleanChat(f.str('title', 24)) || undefined; edit(L.access, b, ws);
      const [cmd, name] = b.split(':'); if (cmd === 'allow' || cmd === 'add') L.banned = (L.banned || []).filter((n) => n !== name);
      if (b === 'share' && room.world.open && L.owner === me) g.say(ws, `✔ ${g.bases.share(ws, L)} other locks now have the same people and blacklist.`);
      room.markDirty(); g.broadcast(room, { t: 'lock_update', lock: L }); // who may pass its doors
      if (b === 'ok') g.say(ws, '✔ Lock saved.'); else areaLock(ws, x, y);
    });
  }

  // --- lists for the world menu ------------------------------------------------------------
  function top() { return [...g.rooms.values()].filter((r) => r.members.size && !r.world.open && !r.world.meta.jammed).sort((a, b) => b.members.size - a.members.size).slice(0, 12).map((r) => ({ name: r.world.name, players: r.members.size })); }
  function sendList(ws) { g.send(ws, { t: 'worldlist', top: top(), ...g.likes.lists(), mine: (ws.profile.worlds || []).slice(-24).reverse().map((name) => ({ name, players: g.rooms.has(name) ? g.rooms.get(name).members.size : 0 })), home: ws.profile.home || null, open: g.rooms.has(OPEN) ? g.rooms.get(OPEN).members.size : 0, resume: !!ws.profile.openAt, online: g.online().length }); }
  const publicMeta = (w) => ({ weather: w.meta.weather || null, bpm: w.meta.bpm || 100, noMusic: !!w.meta.noMusic, jammed: !!w.meta.jammed });

  function command(ws, cmd, parts) {
    const room = ws.roomRef, w = room && room.world;
    switch (cmd) {
      case 'home': if (ws.profile.home) g.enterWorld(ws, ws.profile.home); else g.say(ws, 'Set a home world first: wrench your World Lock.'); return true;
      case 'worlds': case 'top': { const t = top(); g.say(ws, t.length ? 'Busy worlds: ' + t.map((x) => `${x.name} (${x.players})`).join(', ') : 'No busy worlds right now.'); return true; }
      case 'respawn': if (room) { g.games.stopRace(ws, 'Your race was stopped.'); g.teleport(ws, [w.spawn.x, w.spawn.y]); } return true;
      case 'kick': case 'ban': case 'pull': {
        if (cmd !== 'pull' && g.isStaff(ws.profile) && !(w && helps(ws, w))) return false; // staff version
        const o = parts[1] && g.find(parts[1]);
        if (!w || !helps(ws, w)) g.say(ws, 'You need access to this world for that.'); else if (!o || o.roomRef !== room) g.say(ws, `Usage: /${cmd} <name of a player here>`); else moderate(ws, cmd, o);
        return true;
      }
      case 'unban': case 'uba': if (cmd === 'unban' && g.isStaff(ws.profile) && !(w && helps(ws, w))) return false; // staff version, as above
        if (w && helps(ws, w)) { if (parts[1]) delete (w.meta.bans || {})[lower(parts[1])]; else w.meta.bans = {}; room.markDirty(); g.say(ws, 'Done.'); } else g.say(ws, 'You need access to this world for that.'); return true;
    }
    return false;
  }
  return { setOwner, claimed, released, entered, refuse, powers, moderate, worldLock, areaLock, sendList, publicMeta, command };
}
