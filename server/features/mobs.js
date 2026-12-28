// Monsters. The server moves them, decides every hit in both directions and
// hands out the loot; browsers only ask to swing at one.
// Around each player, a few appear in open caves and, under a night sky, on the
// surface. They never appear in front of a wall that someone built, so a room
// with a wall is safe. World owners can switch monsters off and on.
import { isSolid, getBlockDef } from '../../shared/blocks.js';
import { getItem, GEL } from '../../shared/items.js';
import { MOBS, maxHealth, NATURAL_WALLS, MAX_LEVEL, stronger, attackPower } from '../../shared/mobs.js';
import { armorOf } from '../../shared/armor.js';
import { weaponOf, FIST_KIND } from '../../shared/weapons.js';
import { lockAt } from '../../shared/access.js';
import { inLobby } from '../start.js';
import { tierAt, isNight as nightAt } from '../../shared/wild.js';
import { columnOf, biomeAt } from '../openworld.js';
import { regionAt } from '../../shared/terrain.js';
import { addItem, addGems, removeItem, canHold } from '../profiles.js';

const GRAVITY = 30, FALL = 13, OUTDOORS = 5;       // rows below the surface that still count as outdoors
const TRY_EVERY = 2200, NEAR = 8, FAR = 19;         // how often, and how far from players, they appear
const SIGHT = 11, FORGET = 26, SAFE_MS = 900, SPELLS_LEAVE = 10, REST_MS = 6000, BOSS_MS = 300000;
const cap = (players) => Math.min(14, 4 + players * 2);
// Near the Main Door, new players meet few monsters, and none right after a knock-out.
const NEW_LEVEL = 5, QUIET_MS = 60000;
const isNight = (now) => (process.env.NIGHT ? process.env.NIGHT === 'always' : nightAt(now)); // tests run by day, or monsters would knock out their players now and then
const rnd = (a, b) => a + Math.random() * (b - a);

export function makeMobs(g) {
  let nextId = 1;
  // A player's health when nothing is wrong, and how much of it comes back in a second of rest.
  const full = (ws) => maxHealth(ws.profile ? g.levelFor(ws.profile.xp || 0) : 1), rate = (ws) => Math.ceil(full(ws) * 0.04);
  const allowed = (w) => (w.meta.monsters === undefined ? !w.owner : !!w.meta.monsters);
  const solid = (w, x, y) => (x < w.minX || x >= w.maxX ? true : y < 0 ? false : isSolid(w.get(x, y, 'fg')));
  // Does a body standing at x, y touch a solid tile? The lobby is closed to monsters.
  function hits(w, x, y, k) {
    const no = w.lobby; if (no && x + k.w > no.x0 && x - k.w < no.x1 + 1 && y > no.y0 && y - k.h < no.y1 + 1) return true;
    for (let ty = Math.floor(y - k.h + 0.02); ty <= Math.floor(y - 0.02); ty++) for (let tx = Math.floor(x - k.w + 0.02); tx <= Math.floor(x + k.w - 0.02); tx++) if (solid(w, tx, ty)) return true;
    return false;
  }
  // Nobody hits through a wall. The last bit is not checked, so a monster in a
  // small pit or behind a step can still be hit.
  function clearLine(w, x0, y0, x1, y1) {
    const far = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(far * 4);
    for (let i = 1; i / n * far < far - 0.8; i++) if (solid(w, Math.floor(x0 + (x1 - x0) * i / n), Math.floor(y0 + (y1 - y0) * i / n))) return false;
    return true;
  }
  // monsters leave you alone while you read or trade, but not forever, and not if you fight or dig meanwhile
  const reading = (c, now) => !!c.dialog && now - c.dialog.at < 60000 && now - Math.max(c.swungAt || 0, c.lastHit ? c.lastHit.t : 0) > 4000;
  const targets = (all) => { const now = Date.now(); return [...all].filter((c) => !c.player.ghost && !reading(c, now)); };
  const view = (m) => ({ id: m.id, k: m.kind, x: +m.x.toFixed(2), y: +m.y.toFixed(2), hp: m.hp, ...(m.lv ? { lv: m.lv, max: m.max } : {}) });

  // In the wilderness: one level for every 22 rows down, and one for every tier out.
  const levelAt = (w, x, depth) => (w.open ? Math.min(MAX_LEVEL, Math.floor(Math.max(0, depth) / 22) + tierAt(x)) : 0);
  function add(room, kind, x, y, lv = 0) {
    const k = MOBS[kind], s = stronger(k, lv), m = { lv, max: s.hp, dmg: s.dmg, pay: s.pay, id: nextId++, kind, k, x, y, vx: 0, vy: 0, face: 1, hp: s.hp, wait: rnd(0.3, 1.2), hitBy: new Map(), born: Date.now(), seen: Date.now(), stuck: 0 };
    (room.mobs ||= new Map()).set(m.id, m); m.column = columnOf(x); g.broadcast(room, { t: 'mob', ...view(m) }); return m;
  }
  function remove(room, m, dead = false) { room.mobs.delete(m.id); g.broadcast(room, { t: 'mobgone', id: m.id, dead }, null, m.column * 32); }
  const inColumn = (room, cx) => (room.mobs ? [...room.mobs.values()].filter((m) => m.column === cx).map(view) : []);
  // In the Open World, players are shown a monster when it comes within their view.
  function crossed(room, m) {
    const cx = columnOf(m.x); if (cx === m.column) return;
    const was = new Set(room.audience({}, m.column * 32)), now = new Set(room.audience({}, m.x)); m.column = cx;
    for (const c of now) if (!was.has(c)) g.send(c, { t: 'mob', ...view(m) });
    for (const c of was) if (!now.has(c)) g.send(c, { t: 'mobgone', id: m.id });
  }

  const calm = (w, x, y) => { const L = lockAt(w.locks, x, y); return !!L && !!L.calm; }; // its owner keeps monsters out

  // --- appearing ----------------------------------------------------------------
  // The wilderness has its own kinds: by the land above, and near the lava.
  function wildKind(x, depth, out, night) {
    const r = Math.random(), land = biomeAt(x), rock = out ? null : regionAt(x, depth);
    if (night && out && tierAt(x) && Math.random() < 0.45) return 'gloom';
    if ((depth > 74 && r < 0.4) || (rock === 'ember' && r < 0.45)) return 'magma';
    if (rock === 'ice' && r < 0.6) return 'frost';
    if (rock === 'sand' && r < 0.55) return 'scorp';
    if (rock === 'fungus' && r < 0.6) return 'shroom';
    if (out && land === 'snow' && r < 0.6) return 'frost';
    if (out && land === 'desert' && r < 0.6) return 'scorp';
    return out ? 'slime' : kindFor(depth);
  }
  function kindFor(depth) { const r = Math.random(); return depth < 12 ? (r < 0.6 ? 'slime' : 'bat') : depth < 22 ? (r < 0.3 ? 'slime' : r < 0.6 ? 'bat' : 'shroom') : r < 0.2 ? 'bat' : r < 0.5 ? 'shroom' : 'bones'; }
  function appear(room, now) {
    const w = room.world, night = w.open ? isNight(now) : w.meta.weather === 'night', everyone = targets(room.members);
    for (const c of everyone) {
      const [px, py] = c.player.pos, people = w.open ? targets(room.nearby(px)) : everyone;
      let near = 0; if (room.mobs) for (const m of room.mobs.values()) if (!w.open || Math.abs(m.x - px) < 48) near++;
      const fresh = w.open && !tierAt(px) && g.levelFor(c.profile.xp || 0) < NEW_LEVEL;
      if (near >= (fresh ? 1 + people.length : cap(people.length) * (w.open && night && tierAt(px) ? 1.5 : 1)) || (fresh && Date.now() < (c.quietUntil || 0))) continue;
      for (let i = 0; i < 12; i++) {
        const x = Math.floor(px + rnd(-FAR, FAR)), y = Math.floor(py + rnd(-9, 9)), depth = y - w.surfaceAt(x), out = depth < OUTDOORS;
        if (x < w.minX + 1 || x >= w.maxX - 1 || y < 2 || y >= w.h - 2 || (out && !night && !(w.open && tierAt(x))) || calm(w, x, y)) continue;
        const wall = w.get(x, y, 'bg');
        if (!(NATURAL_WALLS.has(wall) || getBlockDef(wall).clings || (w.open && w.isEarth(x, y))) || w.get(x, y, 'fg')) continue;
        const kind = w.open ? wildKind(x, depth, out, night) : out ? 'slime' : kindFor(depth), k = MOBS[kind];
        if (k.move !== 'fly' && !solid(w, x, y + 1)) continue;
        if (hits(w, x + 0.5, y + 1, k) || people.some((o) => Math.hypot(o.player.pos[0] - x, o.player.pos[1] - y) < NEAR)) continue;
        // the night makes those on the surface stronger, and the morning burns them up
        const dark = w.open && night && out, m = add(room, kind, x + 0.5, y + 1, levelAt(w, x, depth) + (dark && tierAt(x) ? 1 : 0)); m.dark = dark; break;
      }
    }
  }
  function summon(ws, item) {
    const room = ws.roomRef, w = room.world, [px, py] = ws.player.pos;
    if (!allowed(w)) return g.say(ws, g.rules(ws) ? 'Turn monsters on in your World Lock first.' : 'The owner of this world keeps monsters out.');
    if (w.owner && !g.canBuildAt(ws, Math.floor(px), Math.floor(py))) return g.say(ws, 'You need access to this world for that.');
    if (w.name === 'START') return g.say(ws, 'Not here: new players arrive in START. Try another world.');
    if (inLobby(w, Math.floor(px), Math.floor(py))) return g.say(ws, 'Not here: new players arrive in the lobby. Walk out of it first.');
    if (room.mobs && [...room.mobs.values()].some((m) => m.k.boss && (!w.open || Math.abs(m.x - px) < 100))) return g.say(ws, 'One king at a time!');
    const at = place(w, px, py); if (!at) return g.say(ws, 'The Slime King needs more open space than this.');
    if (!removeItem(ws.profile, item, 1)) return;
    g.refresh(ws); add(room, 'king', at[0], at[1], w.open ? tierAt(at[0]) : 0); g.tellRoom(room, `👑 ${ws.profile.name} woke the Slime King!`, ws);
  }
  function place(w, px, py) { // room for the king, a few steps from a player
    for (const dx of [5, -5, 7, -7, 4, -4, 9, -9]) for (const dy of [0, -1, -2, 1, -3, 2, -5]) { const x = px + dx, y = Math.floor(py + dy); if (x > w.minX + 2 && x < w.maxX - 2 && y > 3 && !hits(w, x, y, MOBS.king)) return [x, y]; }
    return null;
  }

  // --- moving --------------------------------------------------------------------
  function step(room, m, dt, now, people) {
    const w = room.world, k = m.k, cy = m.y - k.h / 2; let goal = null, best = k.boss ? 40 : SIGHT, close = Infinity;
    for (const c of people) { const d = Math.hypot(c.player.pos[0] - m.x, c.player.pos[1] - 0.47 - cy); close = Math.min(close, d); if (d < best) { best = d; goal = c; } }
    if (k.move === 'none') { if (now > m.until) remove(room, m); return; } // a fallen star just lies there
    if (close < FORGET) m.seen = now;
    if (!k.boss && calm(w, Math.floor(m.x), Math.floor(m.y - 0.1))) return remove(room, m);
    if (now - m.seen > 8000 || (k.boss && now - m.born > BOSS_MS) || m.y > w.h) { if (k.boss) g.tellRoom(room, 'The Slime King got bored and left.', m.x); return remove(room, m); }
    const dx = goal ? goal.player.pos[0] - m.x : 0, way = goal ? Math.sign(dx) || 1 : m.face, ground = hits(w, m.x, m.y + 0.06, k);
    m.wait -= dt;
    if (k.move === 'fly') {
      if (goal && m.wait <= 0) { const dy = goal.player.pos[1] - 0.5 - cy, n = Math.max(0.3, Math.hypot(dx, dy)); m.vx += (dx / n * 4.2 - m.vx) * dt * 2.4; m.vy += (dy / n * 3.6 + Math.sin(now / 210 + m.id) * 2 - m.vy) * dt * 2.4; }
      else { m.vx += (m.face * 1.5 - m.vx) * dt * 2; m.vy += (Math.sin(now / 420 + m.id) * 1.2 - m.vy) * dt * 3; }
    } else {
      m.vy = Math.min(FALL, m.vy + GRAVITY * dt);
      if (k.move === 'hop') {
        if (ground) {
          m.vx *= Math.max(0, 1 - dt * 12);
          if (m.wait <= 0) {
            if (k.boss && goal && best > 4) { m.stuck = Math.abs(m.x - (m.from ?? -99)) < 0.5 ? m.stuck + 1 : 0; m.from = m.x; if (m.stuck > 2 || best > 16) { const at = place(w, ...goal.player.pos); m.stuck = 0; if (at) { [m.x, m.y] = at; m.vx = m.vy = 0; } } }
            m.vy = -rnd(9, k.boss ? 14 : 11.5); m.vx = m.push = (goal ? way : Math.random() < 0.5 ? -1 : 1) * rnd(2.4, k.boss ? 5 : 3.8); m.wait = goal ? rnd(0.9, 1.5) : rnd(1.6, 3.2); if (k.boss) m.wait *= 0.6 + 0.5 * m.hp / m.max;
          }
        } else m.vx = m.push || 0; // keep pushing, so a hop clears the step it started at
      } else if (m.wait <= 0 || ground) {
        if (!goal && Math.random() < dt * 0.4) m.face = -m.face;
        const s = (goal ? way : m.face) * (goal ? k.speed : k.speed * 0.5); m.vx += (s - m.vx) * Math.min(1, dt * 7);
        if (ground && hits(w, m.x + Math.sign(m.vx) * 0.35, m.y, k)) { if (!hits(w, m.x + Math.sign(m.vx) * 0.35, m.y - 1.05, k) || goal) m.vy = -10.4; else m.face = -m.face; }
      }
    }
    // one axis at a time, so they slide along walls
    const nx = m.x + m.vx * dt; if (!hits(w, nx, m.y, k)) m.x = nx; else { if (!goal) m.face = -m.face; m.vx = 0; }
    const ny = m.y + m.vy * dt;
    if (!hits(w, m.x, ny, k)) m.y = ny; else { if (m.vy > 0) m.y = Math.max(m.y, Math.floor(ny) - 0.001); m.vy = 0; if (hits(w, m.x, m.y, k)) return remove(room, m); } // walled in
    if (Math.abs(m.vx) > 0.3) m.face = Math.sign(m.vx);
    for (const c of people) {
      const [px, py] = c.player.pos;
      if (Math.abs(px - m.x) < k.w + 0.28 && py > m.y - k.h && py - 0.9 < m.y && now >= (c.safeUntil || 0)) { hurt(c, m, now); if (k.move === 'fly') { m.wait = 1.1; m.vy = -4; m.vx = -way * 4; } }
    }
  }

  // --- hits ------------------------------------------------------------------------
  function hurt(ws, m, now) {
    const n = Math.max(1, Math.round(m.dmg * rnd(0.85, 1.15) * (1 - armorOf(ws.profile.equipped, getItem))));
    ws.hp = (ws.hp ?? full(ws)) - n; ws.safeUntil = now + SAFE_MS; ws.hurtAt = now;
    g.broadcast(ws.roomRef, { t: 'struck', id: ws.player.id });
    if (ws.hp > 0) { g.knock(ws); return g.send(ws, { t: 'vital', hp: ws.hp, max: full(ws), from: m.x }); }
    knockOut(ws, `was knocked out by a ${m.k.name}`);
  }
  // A spell hurts, but leaves at least a little. from: the x they are thrown away from.
  function wound(ws, n, from) {
    const hp = ws.hp ?? full(ws); ws.hp = Math.max(Math.min(hp, SPELLS_LEAVE), hp - n); ws.hurtAt = Date.now();
    if (from !== undefined) g.knock(ws);
    g.send(ws, { t: 'vital', hp: ws.hp, max: full(ws), from });
  }
  // Back to the last checkpoint, whatever the reason.
  function knockOut(ws, how) {
    g.wands.lift(ws);
    const max = full(ws); ws.hp = max; ws.safeUntil = Date.now() + 3000; ws.quietUntil = Date.now() + QUIET_MS; g.send(ws, { t: 'vital', hp: max, max, died: true });
    g.games.stopRace(ws); g.items.stop(ws); g.tellRoom(ws.roomRef, `💫 ${ws.profile.name} ${how}.`, ws);
    const s = ws.roomRef.world.spawn, back = ws.player.motion.checkpoints.filter(([x, y]) => !g.barredAt(ws, Math.floor(x), y - 1)).at(-1);
    g.teleport(ws, [...(back || [s.x, s.y])]);
    g.say(ws, `You’re back at ${back ? 'your checkpoint' : 'the Main Door'}, and you kept everything.`);
  }
  function heal(ws, n) { const max = full(ws); ws.hp = Math.min(max, (ws.hp ?? max) + n); g.send(ws, { t: 'vital', hp: ws.hp, max }); }
  const hurting = (ws) => (ws.hp ?? Infinity) < full(ws);
  // A new level: more health, and that much of it at once.
  function grown(ws, before, after) {
    const max = maxHealth(after), more = max - maxHealth(before); ws.hp = Math.min(max, (ws.hp ?? max) + more);
    g.send(ws, { t: 'vital', hp: ws.hp, max }); g.say(ws, `★ You reached level ${after}! You have ${max} health now.`);
  }
  function strike(ws, id) {
    const room = ws.roomRef, m = room && room.mobs && room.mobs.get(id), now = Date.now();
    if (!m || ws.player.ghost || ws.trade || ws.dialog) return;
    const worn = weaponOf(ws.profile.equipped.hand), weapon = worn.shot ? FIST_KIND : worn;
    const [px, py] = ws.player.pos, ex = px, ey = py - 0.5, tx = Math.max(m.x - m.k.w, Math.min(m.x + m.k.w, ex)), ty = Math.max(m.y - m.k.h, Math.min(m.y, ey));
    if (Math.hypot(tx - ex, ty - ey) > weapon.reach || !(clearLine(room.world, ex, ey, tx, ty) || clearLine(room.world, ex, ey - 0.35, tx, ty))) return;
    if (g.fights.ready(ws, weapon.every, now)) wallop(room, m, ws, attackPower(ws.profile.equipped, getItem), m.x - px, weapon.push[0]);
  }
  // The monsters a shot from x0 to x1 may run into, and the one it does at x, y, or undefined.
  const along = (room, x0, x1, size) => (room.mobs ? [...room.mobs.values()].filter((m) => m.x + m.k.w + size > Math.min(x0, x1) && m.x - m.k.w - size < Math.max(x0, x1)) : []);
  function at(mobs, x, y, size) { for (const m of mobs) if (Math.abs(m.x - x) < m.k.w + size && y < m.y + size && y > m.y - m.k.h - size) return m; }
  // A hit on a monster by a swing or a shot. way: more than 0 throws it to the right.
  // push: how hard; the shots of fast guns only slow it down.
  function wallop(room, m, ws, power, way, push = 5) {
    const now = Date.now(), id = m.id;
    const crit = Math.random() < 0.1, n = Math.max(1, Math.round(power * rnd(0.85, 1.15) * (crit ? 2 : 1))), before = m.hp;
    m.hp = Math.max(0, m.hp - n); m.seen = now; m.hitBy.set(ws.profile.name, (m.hitBy.get(ws.profile.name) || 0) + n);
    g.broadcast(room, { t: 'mobhit', id, hp: m.hp, n, crit }, null, m.column * 32);
    if (m.hp <= 0) return defeat(room, m, ws);
    if (m.k.move === 'none') return;
    if (!m.k.boss) { m.vx = m.push = (way < 0 ? -1 : 1) * push; if (push > 2) m.vy = -4.5; if (m.k.move === 'fly') m.wait = 0.5; }
    else if (Math.floor(before / 120) !== Math.floor(m.hp / 120)) for (const s of [-1, 1]) if (!hits(room.world, m.x + s, m.y - 0.5, MOBS.slime)) { const c = add(room, 'slime', m.x + s, m.y - 0.5); c.vx = c.push = s * 4; c.vy = -7; }
  }
  function defeat(room, m, ws) {
    remove(room, m, true); const k = m.k, gems = Math.round(rnd(...k.gems) * m.pay);
    if (!k.shared) {
      g.spawnDrop(room, 'gem', null, gems, m.x, m.y - 0.4);
      for (const [item, chance, most] of k.loot) if (Math.random() < chance * (1 + m.lv * 0.1)) g.spawnDrop(room, 'item', item, 1 + ((Math.random() * most) | 0), m.x, m.y - 0.4);
      room.markDirty(); g.gainXp(ws, Math.round(k.xp * m.pay)); g.track(ws, 'slay', 1); return g.refresh(ws);
    }
    // everyone who did a fair share is paid straight into their backpack
    g.tellRoom(room, k.boss ? `👑 The Slime King is defeated! ${ws.profile.name} landed the last hit.` : `🌠 The star broke open! ${ws.profile.name} landed the last hit.`, m.x);
    for (const c of room.members) {
      if ((m.hitBy.get(c.profile.name) || 0) < m.max * 0.05) continue;
      const got = [`${gems} gems`]; addGems(c.profile, gems);
      for (const [item, chance, most] of k.loot) if (Math.random() < chance) { const n = item === GEL ? most : 1 + ((Math.random() * most) | 0); if (canHold(c.profile, item)) addItem(c.profile, item, n); else g.spawnDrop(room, 'item', item, n, c.player.pos[0], c.player.pos[1] - 0.5); got.push(`${n}× ${getItem(item).name}`); }
      g.say(c, `🎁 You got ${got.join(', ')}!`); g.gainXp(c, Math.round(k.xp * m.pay)); g.track(c, k.boss ? 'boss' : 'star', 1); g.refresh(c);
    }
  }

  let last = Date.now(), tried = 0, rested = 0;
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000), grow = now - tried > TRY_EVERY, rest = now - rested > 1000; last = now;
    if (grow) tried = now; if (rest) rested = now;
    for (const room of g.rooms.values()) {
      if (rest) for (const c of room.members) if (hurting(c) && now - c.hurtAt > REST_MS) heal(c, rate(c));
      if (allowed(room.world)) { if (grow && room.members.size) appear(room, now); }
      else if (room.mobs && room.mobs.size) for (const m of [...room.mobs.values()]) remove(room, m);
      if (!room.mobs || !room.mobs.size) continue;
      if (rest && room.world.open && !isNight(now)) for (const m of [...room.mobs.values()]) if (m.dark && Math.random() < 0.25) remove(room, m, true);
      // columns of the Open World with the players near them; one group elsewhere
      const open = room.world.open, near = new Map(), groups = new Map();
      const peopleAt = (x) => { const c = open ? columnOf(x) : 0; if (!near.has(c)) near.set(c, targets(room.nearby(x))); return near.get(c); };
      for (const m of [...room.mobs.values()]) {
        step(room, m, dt, now, peopleAt(m.x)); if (!room.mobs.has(m.id)) continue; if (open) crossed(room, m);
        const at = `${m.x.toFixed(2)},${m.y.toFixed(2)}`; if (at === m.sent) continue;
        const c = open ? m.column : 0; m.sent = at; if (!groups.has(c)) groups.set(c, []); groups.get(c).push([m.id, +m.x.toFixed(2), +m.y.toFixed(2), m.face]);
      }
      for (const [c, moved] of groups) g.broadcast(room, { t: 'mobs', m: moved }, null, c * 32);
    }
  }
  // Leaving and coming back heals nobody, and protects only once a minute.
  function left(ws) { const m = g.memo(ws); m.hp = ws.hp; m.hurtAt = ws.hurtAt || 0; m.readyAt = ws.readyAt || 0; }
  function entered(ws) {
    const m = g.memo(ws), now = Date.now(), healed = Math.max(0, Math.floor((now - (m.hurtAt || 0) - REST_MS) / 1000)) * rate(ws), max = full(ws);
    ws.hp = Math.min(max, (m.hp ?? max) + healed); ws.hurtAt = m.hurtAt || 0; ws.readyAt = m.readyAt || 0;
    if (now - (m.welcomed || 0) > 60000) { m.welcomed = now; ws.safeUntil = now + 3000; }
    if (ws.hp < max) g.send(ws, { t: 'vital', hp: ws.hp, max });
    if (ws.roomRef.world.open) return; for (const o of (ws.roomRef.mobs || new Map()).values()) g.send(ws, { t: 'mob', ...view(o) });
  }
  function command(ws, cmd, parts) { // admins can place one to try it out
    if (cmd !== 'mob') return false;
    if (ws.profile.role !== 'admin' || !ws.roomRef) g.say(ws, 'No permission.');
    else if (!Object.hasOwn(MOBS, parts[1] || '') || parts[1] === 'star') g.say(ws, `Usage: /mob <${Object.keys(MOBS).join('|')}>`);
    else if (!allowed(ws.roomRef.world)) g.say(ws, 'Monsters are off in this world.');
    else if (inLobby(ws.roomRef.world, ...ws.player.pos.map(Math.floor))) g.say(ws, 'No monsters in the lobby.');
    else {
      const [x, y] = ws.player.pos, at = [2, -2, 1, -1, 0].find((d) => clearLine(ws.roomRef.world, x, y - 0.5, x + d * 1.4, y - 0.5) && !hits(ws.roomRef.world, x + d, y - 0.1, MOBS[parts[1]])) || 0;
      add(ws.roomRef, parts[1], x + at, y - 0.1); g.say(ws, `A ${MOBS[parts[1]].name} appears.`);
    }
    return true;
  }
  return { inColumn, add, remove, levelAt, targets, tick, strike, at, along, wallop, summon, full, hurting, grown, heal, wound, knockOut, entered, left, allowed, command };
}
