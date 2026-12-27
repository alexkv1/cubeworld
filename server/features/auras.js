// Auras (shared/auras.js): who has one, and what it does to the players around them. The
// browser is only told how things look. Whom an aura reaches is worked out here from the
// positions the server accepted, and a browser that ignores it gains nothing: one that
// won't be thrown back is moved out, and one that runs through frost is put back.
import { AURAS, AURA_BY_K, FROST_PACE } from '../../shared/auras.js';
import { wallsFor } from '../../shared/access.js';
import { PLAYER_HP } from '../../shared/mobs.js';
import { BODY_H } from '../movement.js';

const PUSH_EVERY = 700, STUBBORN = 3;           // pushes without leaving the circle before they are moved
const BURN_EVERY = 1000, BURN = 5, HEAL_EVERY = 1000, HEAL = 5;
const BOLT_EVERY = 1500, BOLT = 12, BOLTS = 3;
// A player in the frost is told to walk slowly for longer than the server insists on it,
// and gets a moment to hear about it first.
const CHILL_MS = 700, CHILL_TOLD = 1800, TELL_EVERY = 800, SLOWS_AFTER = 1000;
const SHOW_EVERY = 250, MOST_SHOWN = 12;

export function makeAuras(g) {
  const wearers = new Set();
  const isAdmin = (ws) => ws.profile.role === 'admin';
  // It is remembered with the account, so it is still there in the next world.
  function auraOf(ws) { if (ws.aura === undefined) ws.aura = g.memo(ws).aura || null; return isAdmin(ws) ? ws.aura : null; }
  // For players who come into view later.
  const view = (ws) => (ws.profile && auraOf(ws)) || undefined;

  function put(ws, k) {
    ws.aura = g.memo(ws).aura = k; if (k) wearers.add(ws); else wearers.delete(ws);
    if (ws.roomRef) g.broadcast(ws.roomRef, { t: 'aura', id: ws.player.id, k }, null, ws);
  }
  function wear(ws, k) {
    if (!isAdmin(ws)) return g.say(ws, 'No permission.');
    if (!k) { const had = auraOf(ws); if (had) put(ws, null); return g.say(ws, had ? 'Your aura is off.' : 'You have no aura on.'); }
    put(ws, k); console.log(`[aura] ${ws.profile.name} put on ${k}`);
    g.say(ws, `✨ ${AURA_BY_K[k].name} aura on. ${AURA_BY_K[k].info}${ws.player.ghost ? ' It rests while you are a ghost.' : ''} /aura off ends it.`);
  }
  function entered(ws) { const k = auraOf(ws); if (!k) return; wearers.add(ws); g.send(ws, { t: 'aura', id: ws.player.id, k, had: true }); }
  function left(ws) { wearers.delete(ws); ws.chill = ws.shoved = null; }

  const middle = (ws) => [ws.player.pos[0], ws.player.pos[1] - BODY_H / 2];
  const battling = (ws) => { const b = ws.roomRef.battle; return !!(b && b.on && b.fighters.has(ws)); };
  const every = (o, what, ms, now) => { const all = (o.auraAt ||= {}); if (now - (all[what] ?? -Infinity) < ms) return false; all[what] = now; return true; };

  // --- what each one does to the players in its circle: [player, how far], nearest first ---
  const EFFECTS = {
    force(ws, near, now) {
      const hit = [];
      for (const [c, far] of near) {
        if (c.trade || g.wands.isFrozen(c) || battling(c)) continue;
        const s = c.shoved, again = s && s.by === ws && !s.out && now - s.at < PUSH_EVERY * 4;
        if (s && now - s.at < PUSH_EVERY) continue;
        c.shoved = { by: ws, at: now, out: false, n: again ? s.n + 1 : 1 };
        const way = Math.sign(c.player.pos[0] - ws.player.pos[0]) || (far && Math.random() < 0.5 ? -1 : 1);
        hit.push(c.player.id); g.items.stop(c);
        if (c.shoved.n >= STUBBORN) { c.shoved.n = 1; if (moveOut(ws, c, way)) continue; }
        g.blow(c); g.send(c, { t: 'push', way });
      }
      return hit;
    },
    flame(ws, near, now) { for (const [c] of near) if (mayHurt(c, now) && every(c, 'burn', BURN_EVERY, now)) g.mobs.wound(c, BURN); },
    frost(ws, near, now) {
      for (const [c] of near) {
        if (battling(c)) continue;
        c.chill = { since: c.chill && now < c.chill.until ? c.chill.since : now, until: now + CHILL_MS };
        if (every(c, 'chill', TELL_EVERY, now)) g.send(c, { t: 'chill', ms: CHILL_TOLD });
      }
    },
    storm(ws, near, now) {
      const to = near.map(([c]) => c).filter((c) => mayHurt(c, now)).slice(0, BOLTS);
      if (!to.length || !every(ws, 'bolt', BOLT_EVERY, now)) return;
      for (const c of to) if (every(c, 'struck', BOLT_EVERY, now)) g.mobs.wound(c, BOLT, ws.player.pos[0]);
      return to.map((c) => c.player.id);
    },
    life(ws, near, now) { for (const c of [ws, ...near.map(([o]) => o)]) if ((c.hp ?? PLAYER_HP) < PLAYER_HP && every(c, 'heal', HEAL_EVERY, now)) g.mobs.heal(c, HEAL); },
  };
  // Auras hurt nobody where players can't fight, and never knock anyone out (see wound()).
  const mayHurt = (c, now) => !battling(c) && now >= (c.safeUntil || 0) && !g.wands.isFrozen(c) && !g.fights.peace(c);

  // For a browser that takes no notice of being pushed. Goes sideways only as far as the
  // way is open; whoever stands with their back to a wall stays there.
  function moveOut(ws, c, way) {
    const w = c.roomRef.world, [x0, y] = c.player.pos, rules = { canPass: (x, ty) => g.hasAccess(c, x, ty), walls: g.isStaff(c.profile) ? [] : wallsFor(w.locks, c.profile.name, c.player.pos) };
    const end = ws.player.pos[0] + way * (AURA_BY_K.force.reach + 1); let to = x0;
    for (let x = x0 + way * 0.25; (end - x) * way >= 0 && x > w.minX + 1 && x < w.maxX - 1 && !g.bodyCollides(w, x, y, rules); x += way * 0.25) to = x;
    if (Math.abs(to - x0) < 0.5) return false;
    g.games.stopRace(c, 'Your race was stopped.'); g.teleport(c, [to, y]); return true;
  }

  function tick(now) {
    for (const ws of wearers) {
      const k = auraOf(ws), room = ws.roomRef;
      if (!k || !room) { if (ws.aura) put(ws, null); else wearers.delete(ws); continue; } // no longer an admin
      if (!EFFECTS[k] || ws.player.ghost) continue;
      const at = middle(ws), { reach } = AURA_BY_K[k], near = [];
      for (const c of room.nearby(at[0])) {
        if (c === ws || c.player.ghost) continue;
        const to = middle(c), far = Math.hypot(to[0] - at[0], to[1] - at[1]);
        if (far > reach) { if (c.shoved?.by === ws) c.shoved.out = true; continue; }
        if (g.wands.openWay(room.world, at, to)) near.push([c, far]);
      }
      if (!near.length && k !== 'life') continue;
      const hit = EFFECTS[k](ws, near.sort((a, b) => a[1] - b[1]), now);
      // Everyone sees whom it hit, but in a crowd not every single push.
      if (hit && hit.length && every(ws, 'show', SHOW_EVERY, now)) g.broadcast(room, { t: 'aurahit', id: ws.player.id, to: hit.slice(0, MOST_SHOWN) }, null, ws);
    }
  }
  // How fast someone in the frost may walk, 1 being normal.
  const pace = (ws, now = Date.now()) => (ws.chill && now < ws.chill.until && now - ws.chill.since > SLOWS_AFTER ? FROST_PACE : 1);

  function open(ws) {
    if (!isAdmin(ws)) return g.say(ws, 'No permission.');
    const on = auraOf(ws);
    g.dialogs.open(ws, { key: 'auras', title: 'Auras', icon: 'aura', rows: [
      { t: 'choice', name: 'aura', label: 'Aura', value: on || AURAS[0].k, options: AURAS.map((a) => [a.k, a.name]) },
      ...AURAS.map((a) => ({ t: 'text', text: `${a.name}: ${a.info}` })),
      { t: 'note', text: 'Flame and Storm hurt nobody in the lobby or where fighting is off. No aura works through walls or while you are a ghost.' },
      ...(on ? [{ t: 'buttons', items: [['off', 'Turn off', 'red']] }] : []),
    ], ok: 'Put on', cancel: 'Close' }, (b, f) => {
      if (b === 'off') return wear(ws, null);
      const k = f.str('aura', 12); if (b === 'ok' && Object.hasOwn(AURA_BY_K, k)) wear(ws, k);
    });
  }
  function command(ws, cmd, parts) {
    if (cmd !== 'aura' && cmd !== 'auras') return false;
    const k = (parts[1] || '').toLowerCase();
    if (!k || !isAdmin(ws)) open(ws);
    else if (k === 'off') wear(ws, null);
    else if (Object.hasOwn(AURA_BY_K, k)) wear(ws, k);
    else g.say(ws, `Usage: /aura <${AURAS.map((a) => a.k).join('|')}|off>. /aura alone opens a menu.`);
    return true;
  }
  return { command, tick, entered, left, view, pace };
}
