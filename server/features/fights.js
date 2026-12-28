// Fights between players, and everything that shoots. Weapons are in shared/weapons.js.
// The browser only says whom it swings at, or which way it shoots: range, walls, speed of
// fire, where a shot flies and what it hits are all decided here. Fighting is allowed
// everywhere but in the lobby, unless the owner of a world or of a locked area turned it off.
import { getItem } from '../../shared/items.js';
import { attackPower } from '../../shared/mobs.js';
import { armorOf } from '../../shared/armor.js';
import { weaponOf, fightDamage, fly, SHOTS } from '../../shared/weapons.js';
import { lockAt } from '../../shared/access.js';
import { BODY_H, HALF_W } from '../movement.js';

const EARLY_MS = 60;            // a swing may arrive this much too soon; the next then waits longer
const LAG = 0.5;                // tiles somebody may have moved on since the attacker saw them
const NEW_LEVEL = 5;            // in the wilderness, players below this are left alone...
const JOINED_MS = 600000;       // ...unless they attacked somebody in the last ten minutes
const SAME_MS = 600000;         // knocking the same player out again counts only after this
const STEP = 0.1;               // tiles between two looks at what a shot hits
const TOLD_MS = 4000;
const rnd = (a, b) => a + Math.random() * (b - a), round = (v) => Math.round(v * 100) / 100;

export function makeFights(g) {
  let nextShot = 1;
  const eye = (ws) => [ws.player.pos[0], ws.player.pos[1] - BODY_H / 2];
  const battling = (ws) => { const b = ws.roomRef.battle; return !!(b && b.on && b.fighters.has(ws)); };

  // Why there is no fighting where this player stands, or null.
  function peace(ws) {
    const w = ws.roomRef.world, [x, y] = ws.player.pos;
    if (g.wands.inPeace(ws)) return 'There is no fighting in the lobby.';
    if (w.meta.peace) return 'The owner turned fighting off in this world.';
    const L = lockAt(w.locks, Math.floor(x), Math.floor(y - 0.1));
    return L && L.peace ? 'The owner turned fighting off in this area.' : null;
  }
  const joined = (ws, now) => now - (g.memo(ws).foughtAt ?? -Infinity) < JOINED_MS;
  const isNew = (ws, now) => ws.roomRef.world.open && g.levelFor(ws.profile.xp || 0) < NEW_LEVEL && !joined(ws, now);
  // Can `by` hurt `to` now? null, or why not ('' when that needs no words).
  function refuse(by, to, now) {
    if (by === to || by.player.ghost || to.player.ghost || battling(by) || battling(to)) return '';
    const no = peace(by) || peace(to); if (no) return no;
    if (isNew(to, now)) return `${to.profile.name} is new here, and safe until they attack someone.`;
    return now < (to.safeUntil || 0) ? '' : null;
  }
  function tell(ws, text) { const m = g.memo(ws), now = Date.now(); if (!text || now - (m.toldAt || 0) < TOLD_MS) return; m.toldAt = now; g.say(ws, text); }
  // Whoever attacks can be attacked: no longer safe as a newcomer, nor from having just arrived.
  function attacks(ws, now) {
    const news = isNew(ws, now); g.memo(ws).foughtAt = now; ws.safeUntil = 0;
    if (news) g.say(ws, '⚔ You joined the fighting, so other players can hit you too now.');
  }

  // For shots and lightning: does it hurt `to`? Tells the attacker why not, and makes them one if so.
  function mayHit(by, to, now) {
    const no = refuse(by, to, now); if (no === '') return false;
    if (peace(by) || peace(to)) { tell(by, no); return false; }
    attacks(by, now); if (no) tell(by, no); return !no;
  }

  // Is it time for the next swing or shot? Counts it if so. A slow weapon can't be
  // swapped for a quick one to get around its wait.
  function ready(ws, every, now) {
    if (now < (ws.readyAt || 0) - EARLY_MS) return false;
    ws.readyAt = Math.max(now, ws.readyAt || 0) + every; ws.swungAt = now; return true;
  }
  const idle = (ws) => !ws.roomRef || ws.player.ghost || !!ws.trade || !!ws.dialog;

  function hurt(by, to, weapon, power, push, now, fromX) {
    const crit = Math.random() < 0.1, armor = armorOf(to.profile.equipped, getItem), max = g.mobs.full(to);
    const n = Math.max(1, Math.round(fightDamage(weapon, power) * rnd(0.9, 1.1) * (crit ? 1.5 : 1) * (1 - armor)));
    to.hp = Math.max(0, (to.hp ?? max) - n); to.hurtAt = now;
    g.broadcast(to.roomRef, { t: 'smack', id: to.player.id, by: by.player.id, hp: to.hp, max, n, crit }, null, to);
    if (to.hp > 0) { if (push) g.knock(to); return g.send(to, { t: 'vital', hp: to.hp, max, from: fromX, push }); }
    g.mobs.knockOut(to, `was knocked out by ${by.profile.name}`);
    if (by.roomRef !== to.roomRef) return;
    g.say(by, `⚔ You knocked out ${to.profile.name}!`);
    const outs = (g.memo(by).outs ||= {}), name = to.profile.name, before = outs[name] ?? -Infinity;
    for (const k in outs) if (now - outs[k] >= SAME_MS) delete outs[k];
    if (now - before >= SAME_MS) { outs[name] = now; g.track(by, 'duel', 1); g.refresh(by); }
  }

  // --- swinging ------------------------------------------------------------------------
  function strike(ws, id) {
    if (!ws.roomRef) return; if (battling(ws)) return g.games.strike(ws, id);
    const now = Date.now(), weapon = weaponOf(ws.profile.equipped.hand); if (idle(ws)) return;
    const to = [...ws.roomRef.nearby(ws.player.pos[0])].find((c) => c.player.id === id); if (!to || to === ws) return;
    const [x, y] = eye(ws), [tx, ty] = to.player.pos;
    const nx = Math.max(tx - HALF_W, Math.min(tx + HALF_W, x)), ny = Math.max(ty - BODY_H, Math.min(ty, y));
    if (Math.hypot(nx - x, ny - y) > (weapon.shot ? weaponOf(0) : weapon).reach + LAG) return;
    if (!sees(ws, to)) return;
    const no = refuse(ws, to, now); if (no === '') return;
    const every = weapon.shot ? weaponOf(0).every : weapon.every; if (!ready(ws, every, now)) return;
    if (peace(ws) || peace(to)) return tell(ws, no);
    attacks(ws, now); if (no) return tell(ws, no);
    const used = weapon.shot ? weaponOf(0) : weapon;
    hurt(ws, to, used, attackPower(ws.profile.equipped, getItem), used.push, now, x);
  }
  // Nobody hits through a wall, but over a step they do.
  function sees(a, b) { const w = a.roomRef.world, [x0, y0] = eye(a), [x1, y1] = eye(b); return g.wands.openWay(w, [x0, y0], [x1, y1]) || g.wands.openWay(w, [x0, y0 - 0.35], [x1, y1 - 0.35]); }

  // --- shooting -----------------------------------------------------------------------
  function shoot(ws, angle) {
    const weapon = weaponOf(ws.profile.equipped.hand), now = Date.now(), room = ws.roomRef;
    if (!Number.isFinite(angle) || !weapon.shot || idle(ws)) return;
    if (g.wands.inPeace(ws)) return tell(ws, 'There is no fighting in the lobby.');
    if (!ready(ws, weapon.every, now)) return;
    const [x, y] = eye(ws), { speed } = SHOTS[weapon.shot], all = [];
    for (let i = 0; i < (weapon.n || 1); i++) {
      const a = angle + (weapon.n ? (i / (weapon.n - 1) - 0.5) * weapon.spread : 0) + (weapon.stray ? rnd(-weapon.stray, weapon.stray) : 0);
      const s = { id: nextShot++, k: weapon.shot, x, y, vx: round(Math.cos(a) * speed), vy: round(Math.sin(a) * speed) };
      all.push([s.id, s.vx, s.vy]); (room.shots ||= new Map()).set(s.id, Object.assign(s, { by: ws, weapon, from: x, at: now, ends: now + SHOTS[s.k].life * 1000 }));
    }
    g.broadcast(room, { t: 'shots', by: ws.player.id, k: weapon.shot, x: round(x), y: round(y), all }, null, x);
  }
  function end(room, s, hit = 0) { room.shots.delete(s.id); g.broadcast(room, { t: 'shotend', id: s.id, x: round(s.x), y: round(s.y), hit }, null, s.from); }
  function advance(room, s, now, people) {
    const { size, speed, push } = SHOTS[s.k], w = room.world;
    if (s.by.roomRef !== room || now >= s.ends) return end(room, s);
    const n = Math.max(1, Math.ceil((now - s.at) / 1000 * speed / STEP)), dt = (now - s.at) / 1000 / n; s.at = now;
    const mobs = g.mobs.along(room, s.x, s.x + s.vx * dt * n, size);
    for (let i = 0; i < n; i++) {
      fly(s, dt);
      if (g.wands.shut(w, Math.floor(s.x), Math.floor(s.y)) || s.x < w.minX || s.x >= w.maxX) return end(room, s, 1);
      const mob = g.mobs.at(mobs, s.x, s.y, size);
      if (mob) { end(room, s, 2); return g.mobs.wallop(room, mob, s.by, s.weapon.damage, s.vx, push ? 5 : 1.5); }
      for (const c of people) {
        const [px, py] = c.player.pos; if (c === s.by || Math.abs(px - s.x) > HALF_W + size || s.y > py + size || s.y < py - BODY_H - size) continue;
        if (battling(s.by) && battling(c)) { end(room, s, 2); return g.games.hurt(s.by, c); }
        if (!mayHit(s.by, c, now)) continue;     // passes through
        end(room, s, 2); return hurt(s.by, c, s.weapon, s.weapon.damage, push, now, s.x - Math.sign(s.vx));
      }
    }
  }
  function tick(now) {
    for (const room of g.rooms.values()) if (room.shots) for (const s of [...room.shots.values()]) if (room.shots.has(s.id)) advance(room, s, now, room.nearby(s.x));
  }
  return { strike, shoot, tick, ready, peace, refuse, attacks, mayHit, hurt };
}
