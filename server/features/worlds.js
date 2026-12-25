// World ownership tools: lock settings, moderation by the owner, home world,
// "my worlds", and the list of busy worlds for the world menu.
import { OPEN } from '../openworld.js';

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
    remember(ws.profile, w.name); announce(room); room.markDirty();
    g.tellRoom(room, `${w.name} now belongs to ${w.owner}.`);
  }
  function claimed(ws) { remember(ws.profile, ws.roomRef.world.name); g.commit(ws); }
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
  function canModerate(ws, other) {
    const w = ws.roomRef && ws.roomRef.world;
    return !!w && other !== ws && other.roomRef === ws.roomRef && helps(ws, w) && w.owner !== other.profile.name && !g.isStaff(other.profile);
  }
  function moderate(ws, action, other) {
    if (!canModerate(ws, other)) return g.say(ws, "You can't do that to this player.");
    const room = ws.roomRef, w = room.world, name = other.profile.name;
    if (action === 'pull') {
      if (g.tooFast(ws, 'pull', 5, 10000)) return g.say(ws, 'Slow down a little.');
      g.games.stopRace(other, 'Your race was stopped.'); g.teleport(other, [...ws.player.pos]); return g.tellRoom(room, `${ws.profile.name} pulled ${name}.`);
    }
    if (action === 'ban') { const bans = (w.meta.bans ||= {}); for (const k in bans) if (bans[k] < Date.now()) delete bans[k]; bans[lower(name)] = Date.now() + 3600000; room.markDirty(); }
    g.tellRoom(room, action === 'ban' ? `${ws.profile.name} banned ${name} from ${w.name} for an hour.` : `${ws.profile.name} kicked ${name}.`);
    g.removeFrom(other, ws.profile.name, action === 'ban' ? `You were banned from ${w.name} for an hour.` : `You were kicked from ${w.name}.`);
  }

  // --- lock dialogs --------------------------------------------------------------------
  const accessRows = (list) => [
    { t: 'heading', text: 'Who can build here' },
    ...(list.length ? list.map((n) => ({ t: 'player', name: n, on: !!g.find(n), sub: g.find(n) ? 'Online' : 'Offline', btns: [[`rem:${n}`, 'Remove', 'red']] })) : [{ t: 'note', text: 'Only you.' }]),
  ];
  function addRow(ws, list, owner) {
    const names = [...ws.roomRef.nearby(ws.player.pos[0])].map((c) => c.profile.name).filter((n) => n !== owner && !list.includes(n));
    return list.length >= MAX_ACCESS ? [{ t: 'note', text: 'The list is full.' }] : names.length ? [{ t: 'heading', text: 'Add someone who is here' }, { t: 'buttons', items: names.slice(0, 12).map((n) => [`add:${n}`, '+ ' + n]) }] : [{ t: 'note', text: 'Players who are near you can be added here.' }];
  }
  function edit(list, button, ws) { // -> true if the access list changed
    const [cmd, name] = button.split(':');
    if (cmd === 'rem' && list.includes(name)) { list.splice(list.indexOf(name), 1); return true; }
    if (cmd === 'add' && list.length < MAX_ACCESS && !list.includes(name) && [...ws.roomRef.members].some((c) => c.profile.name === name)) {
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
    if (w.owner !== me) return lockInfo(ws, `${w.name}'s World Lock`, w.owner, w.isPublic, w.access.includes(me));
    const m = w.meta;
    g.dialogs.open(ws, { key: 'worldlock', title: `Edit ${w.name}`, icon: 'lock', rows: [
      { t: 'check', name: 'public', label: 'Let anyone build and break', value: w.isPublic },
      { t: 'check', name: 'monsters', label: 'Monsters in caves and at night', value: g.mobs.allowed(w) },
      { t: 'number', name: 'level', label: 'Lowest level that can enter', value: m.minLevel || 1, min: 1, max: 100 },
      { t: 'number', name: 'bpm', label: 'Music speed (beats per minute)', value: m.bpm || 100, min: 20, max: 200 },
      { t: 'check', name: 'quiet', label: 'Turn off music notes', value: !!m.noMusic },
      { t: 'buttons', items: [['home', ws.profile.home === w.name ? 'This is your home world' : 'Set as home world'], ['unban', `Clear bans (${Object.keys(m.bans || {}).length})`]] },
      ...accessRows(w.access), ...addRow(ws, w.access, w.owner),
    ], ok: 'Save', cancel: 'Close' }, (b, f) => {
      if (ws.roomRef !== room || w.owner !== me) return;
      w.isPublic = f.bool('public'); m.monsters = f.bool('monsters'); m.minLevel = f.int('level', 1, 100); m.bpm = f.int('bpm', 20, 200); m.noMusic = f.bool('quiet');
      edit(w.access, b, ws);
      if (b === 'home') { ws.profile.home = w.name; g.commit(ws); g.say(ws, `${w.name} is your home world. Type /home to come back.`); }
      if (b === 'unban') m.bans = {};
      room.markDirty(); announce(room); g.broadcast(room, { t: 'worldmeta', meta: publicMeta(w) });
      if (b === 'ok') g.say(ws, '✔ World settings saved.'); else worldLock(ws);
    });
  }
  function areaLock(ws, x, y) {
    const room = ws.roomRef, L = room.world.locks.find((l) => l.x === x && l.y === y), me = ws.profile.name;
    if (!L) return;
    if (L.owner !== me) return lockInfo(ws, 'Area lock', L.owner, !!L.isPublic, (L.access || []).includes(me));
    L.access ||= [];
    g.dialogs.open(ws, { key: 'arealock', title: 'Edit area lock', icon: 'lock', rows: [
      { t: 'note', text: `Protects ${L.x1 - L.x0 + 1} by ${L.y1 - L.y0 + 1} blocks, with the lock in the middle.` },
      { t: 'check', name: 'public', label: 'Let anyone build and break in this area', value: !!L.isPublic },
      { t: 'check', name: 'air', label: 'Protect blocks only, not empty space', value: !!L.air },
      ...accessRows(L.access), ...addRow(ws, L.access, L.owner)], ok: 'Save', cancel: 'Close' }, (b, f) => {
      if (ws.roomRef !== room || !room.world.locks.includes(L) || L.owner !== me) return;
      L.isPublic = f.bool('public'); L.air = f.bool('air'); edit(L.access, b, ws); room.markDirty();
      g.broadcast(room, { t: 'lock_update', lock: L }); // who may pass its doors
      if (b === 'ok') g.say(ws, '✔ Lock saved.'); else areaLock(ws, x, y);
    });
  }

  // --- lists for the world menu ------------------------------------------------------------
  function top() { return [...g.rooms.values()].filter((r) => r.members.size && !r.world.open && !r.world.meta.jammed).sort((a, b) => b.members.size - a.members.size).slice(0, 12).map((r) => ({ name: r.world.name, players: r.members.size })); }
  function sendList(ws) { g.send(ws, { t: 'worldlist', top: top(), mine: (ws.profile.worlds || []).slice(-24).reverse().map((name) => ({ name, players: g.rooms.has(name) ? g.rooms.get(name).members.size : 0 })), home: ws.profile.home || null, open: g.rooms.has(OPEN) ? g.rooms.get(OPEN).members.size : 0, resume: !!ws.profile.openAt, online: g.online().length }); }
  const publicMeta = (w) => ({ weather: w.meta.weather || null, bpm: w.meta.bpm || 100, noMusic: !!w.meta.noMusic, jammed: !!w.meta.jammed });

  function command(ws, cmd, parts) {
    const room = ws.roomRef, w = room && room.world;
    switch (cmd) {
      case 'home': if (ws.profile.home) g.enterWorld(ws, ws.profile.home); else g.say(ws, 'Set a home world first: wrench your World Lock.'); return true;
      case 'worlds': case 'top': { const t = top(); g.say(ws, t.length ? 'Busy worlds: ' + t.map((x) => `${x.name} (${x.players})`).join(', ') : 'No busy worlds right now.'); return true; }
      case 'respawn': if (room) g.teleport(ws, [w.spawn.x, w.spawn.y]); return true;
      case 'kick': case 'ban': case 'pull': {
        if (cmd !== 'pull' && g.isStaff(ws.profile) && !(w && helps(ws, w))) return false; // staff version
        const o = parts[1] && g.find(parts[1]);
        if (!w || !helps(ws, w)) g.say(ws, 'You need access to this world for that.'); else if (!o || o.roomRef !== room) g.say(ws, `Usage: /${cmd} <name of a player here>`); else moderate(ws, cmd, o);
        return true;
      }
      case 'unban': case 'uba': if (w && helps(ws, w)) { if (parts[1]) delete (w.meta.bans || {})[lower(parts[1])]; else w.meta.bans = {}; room.markDirty(); g.say(ws, 'Done.'); } else g.say(ws, 'You need access to this world for that.'); return true;
    }
    return false;
  }
  return { setOwner, claimed, released, entered, refuse, canModerate, moderate, worldLock, areaLock, sendList, publicMeta, command };
}
