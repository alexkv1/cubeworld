// Races and battles. The server times races from positions the anti-cheat has
// already accepted, and decides every hit in a battle itself.
import { blockSpecial } from '../../shared/blocks.js';

const BEST = 10, HEARTS = 3, MAX_FIGHTERS = 12, START_MS = 8000, LIMIT_MS = 180000;
const HIT_RANGE = 2.6, HIT_EVERY = 450, SAFE_MS = 800;
export const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms / 10) % 100).padStart(2, '0')}`;

export function makeGames(g) {
  // --- races --------------------------------------------------------------------
  function under(w, [px, py], special) {
    for (const y of [Math.floor(py - 0.05), Math.floor(py - 0.85)]) for (const x of [Math.floor(px - 0.3), Math.floor(px + 0.3)]) if (blockSpecial(w.get(x, y, 'fg')) === special) return true;
    return false;
  }
  function stopRace(ws, why) { if (!ws.race) return; ws.race = null; g.send(ws, { t: 'race', on: false }); if (why) g.say(ws, why); }
  function moved(ws) {
    const room = ws.roomRef, w = room.world;
    if (ws.player.ghost) return stopRace(ws);
    if (under(w, ws.player.pos, 'racestart')) { // the clock starts when you leave the flag
      if (!ws.race) g.send(ws, { t: 'race', on: true });
      ws.race = { at: Date.now(), left: false }; return;
    }
    if (!ws.race) return;
    if (!ws.race.left) { ws.race.left = true; g.send(ws, { t: 'race', on: true, go: true }); }
    if (!under(w, ws.player.pos, 'racefinish')) return;
    const ms = Date.now() - ws.race.at, name = ws.profile.name, best = (w.meta.race ||= []), mine = best.find((e) => e.name === name), record = !best.length || ms < best[0].ms;
    ws.race = null; g.send(ws, { t: 'race', on: false, ms });
    if (!mine) best.push({ name, ms }); else if (ms < mine.ms) mine.ms = ms;
    best.sort((a, b) => a.ms - b.ms); best.length = Math.min(best.length, BEST); room.markDirty();
    if (record) g.tellRoom(room, `🏁 ${name} set a new record: ${clock(ms)}!`); else g.say(ws, `🏁 You finished in ${clock(ms)}.`);
    g.track(ws, 'race', 1);
  }
  function raceBoard(ws) {
    const room = ws.roomRef, w = room.world, best = w.meta.race || [], mine = g.rules(ws);
    g.dialogs.open(ws, { title: 'Race times', icon: 'race', rows: [
      { t: 'note', text: 'Leave the green flag to start the clock. Touch the checkered flag to stop it.' },
      ...(best.length ? best.map((e, i) => ({ t: 'player', name: `${i + 1}. ${e.name}`, sub: clock(e.ms), btns: [] })) : [{ t: 'text', text: 'Nobody has finished yet. Be the first!' }]),
      ...(mine && best.length ? [{ t: 'buttons', items: [['clear', 'Clear the times', 'red']] }] : []),
    ], cancel: 'Close' }, (b) => { if (b === 'clear' && ws.roomRef === room && g.rules(ws)) { w.meta.race = []; room.markDirty(); raceBoard(ws); } });
  }

  // --- battles --------------------------------------------------------------------
  // room.battle = { on, at, fighters: Map(ws -> { hearts, safe, last }) }
  const names = (b) => [...b.fighters.keys()].map((c) => c.profile.name);
  function show(room) {
    const b = room.battle;
    g.broadcast(room, { t: 'battle', on: !!(b && b.on), hearts: b ? [...b.fighters].map(([c, f]) => [c.player.id, f.hearts]) : [], starts: b && !b.on && b.fighters.size > 1 ? Math.max(0, b.at - Date.now()) : null });
  }
  function battleDialog(ws) {
    const room = ws.roomRef, b = room.battle, inside = !!b && b.fighters.has(ws);
    if (b && b.on) return g.say(ws, 'A battle is going on. Wait for the next one.');
    g.dialogs.open(ws, { title: 'Battle', icon: 'battle', rows: [
      { t: 'text', text: `Everyone starts with ${HEARTS} hearts. Punch or shoot the other fighters. The last one standing wins.` },
      { t: 'heading', text: 'Ready to fight' }, ...(b && b.fighters.size ? names(b).map((name) => ({ t: 'player', name, btns: [] })) : [{ t: 'note', text: 'Nobody yet. The battle starts when two players have joined.' }]),
    ], ok: inside ? 'Leave' : 'Join the battle', cancel: 'Close' }, (a) => { if (a === 'ok' && ws.roomRef === room) { if (inside) leaveBattle(ws); else join(ws, room); } });
  }
  function join(ws, room) {
    const b = (room.battle ||= { on: false, at: 0, fighters: new Map() });
    if (b.on || b.fighters.has(ws)) return;
    if (ws.player.ghost) return g.say(ws, 'Ghosts can’t fight.');
    if (b.fighters.size >= MAX_FIGHTERS) return g.say(ws, 'This battle is full.');
    b.fighters.set(ws, { hearts: HEARTS, safe: 0, last: 0 }); b.at = Date.now() + START_MS;
    g.tellRoom(room, b.fighters.size > 1 ? `⚔ ${ws.profile.name} joined. The battle starts in ${START_MS / 1000} seconds!` : `⚔ ${ws.profile.name} is ready for a battle. Join at the Battle Block!`); show(room);
  }
  function leaveBattle(ws) {
    const room = ws.roomRef, b = room && room.battle; if (!b || !b.fighters.delete(ws)) return;
    if (b.on) { g.tellRoom(room, `${ws.profile.name} left the battle.`); settle(room); } else { if (!b.fighters.size) room.battle = null; show(room); }
  }
  function settle(room, timeUp = false) {
    const b = room.battle; if (!b.on || (b.fighters.size > 1 && !timeUp)) return;
    let win = [...b.fighters]; const top = Math.max(...win.map(([, f]) => f.hearts)); win = win.filter(([, f]) => f.hearts === top);
    room.battle = null; show(room);
    if (win.length !== 1) return g.tellRoom(room, '⚔ Time is up: the battle is a draw.');
    const ws = win[0][0]; g.tellRoom(room, `🏆 ${ws.profile.name} won the battle!`); g.broadcast(room, { t: 'emote', id: ws.player.id, icon: '👑' }); g.track(ws, 'battle', 1);
  }
  function strike(ws, id) {
    const room = ws.roomRef, b = room && room.battle, me = b && b.on && b.fighters.get(ws), now = Date.now();
    if (!me || ws.player.ghost || now - me.last < HIT_EVERY) return;
    me.last = now;
    for (const [c, f] of b.fighters) {
      if (c.player.id !== id || c === ws || c.player.ghost || now < f.safe) continue;
      if (Math.hypot(c.player.pos[0] - ws.player.pos[0], c.player.pos[1] - ws.player.pos[1]) > HIT_RANGE) return;
      return hurt(ws, c);
    }
  }
  // One heart less, whether from a swing or a shot. Both are fighters in a battle that is on.
  function hurt(ws, c) {
    const room = ws.roomRef, b = room.battle, f = b.fighters.get(c), now = Date.now(); if (now < f.safe) return;
    f.hearts--; f.safe = now + SAFE_MS; g.broadcast(room, { t: 'struck', id: c.player.id, by: ws.player.id });
    if (f.hearts <= 0) { b.fighters.delete(c); g.tellRoom(room, `${ws.profile.name} knocked out ${c.profile.name}.`); }
    if (b.fighters.size > 1) show(room); else settle(room);
  }
  function tick(now) {
    for (const room of g.rooms.values()) {
      const b = room.battle; if (!b) continue;
      if (b.on && now > b.at + LIMIT_MS) settle(room, true);
      else if (!b.on && b.fighters.size > 1 && now >= b.at) { b.on = true; b.at = now; g.tellRoom(room, '⚔ Fight!'); show(room); }
    }
  }
  return { moved, stopRace, raceBoard, battleDialog, strike, hurt, tick, leave: (ws) => { stopRace(ws); leaveBattle(ws); } };
}
