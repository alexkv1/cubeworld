// Wands (shared/wands.js): who hands them out, and what they do. The browser only says
// which player or place it points at. Range, walls and every effect are decided here,
// and a spell lasts just as long for a browser that ignores it: a frozen player's moves
// are not accepted, a cursed one's hits are refused, and a snail that runs is put back.
import { isSolid, blockSpecial } from '../../shared/blocks.js';
import { WANDS, WAND_BY_ID, WAND_BY_SPELL, WAND_RANGE, AREA_RANGE, SNAIL_PACE, STOPS } from '../../shared/wands.js';
import { PLAYER_HP } from '../../shared/mobs.js';
import { addItem, removeItem, hasItem, canHold } from '../profiles.js';
import { BODY_H, HALF_W } from '../movement.js';
import { START, inLobby } from '../start.js';

const WAIT_MS = 1200;           // between two casts of one player
const WARD_MS = 5000;           // nobody is hit again so soon after a spell
const SLOWS_AFTER = 1000;       // a runner needs a moment to hear about it and slow down
const BURN_EVERY = 1000, BURN = 5, HEAL = 50, WATER = 15;
const MOST_GIVEN = 10;          // to each player at a time
// Lightning: how many bolts, when they strike, how far to the side one reaches, and what it does.
const BOLTS = 5, FIRST_MS = 450, NEXT_MS = 170, BOLT_REACH = 0.9, STORM_WAIT_MS = 3000;
const BOLT = { every: 400, power: 40, push: [4, 6] }; // like a weapon in fights.js
const INTO_WALL = 1.6;          // tiles: pointing at the ground or a wall means the open spot before it
const HELPS = new Set(['heart']);

export function makeWands(g) {
  const middle = (ws) => [ws.player.pos[0], ws.player.pos[1] - BODY_H / 2];
  // The spell a player is under: { k, until, since }, or null. It is kept with the account,
  // so leaving and coming back doesn't end it.
  function spellOn(ws, now = Date.now()) {
    const m = g.memo(ws), s = m.spell; if (!s || ws.player.ghost) return null;
    if (now < s.until) return s;
    m.spell = null; return null;
  }
  const isUnder = (ws, k) => spellOn(ws)?.k === k;
  function show(ws, k, more = {}) { g.broadcast(ws.roomRef, { t: 'spell', id: ws.player.id, k, ...more }, null, ws); }
  function lift(ws) { const m = g.memo(ws); if (!m.spell) return false; m.spell = null; if (ws.roomRef) show(ws, null); return true; }
  // For players who come into view later: [spell, how long it still lasts].
  const view = (ws) => { const s = ws.profile && spellOn(ws); return s ? [s.k, s.until - Date.now()] : undefined; };

  const shut = (w, x, y) => { const id = w.get(x, y, 'fg'); return !!id && (isSolid(id) || (blockSpecial(id) === 'gate' && (w.doors[`${x},${y}`]?.locked ?? true))); };
  // Is the straight way between two players open? `half`: half the width that has to fit.
  function openWay(w, [x0, y0], [x1, y1], half = 0) {
    const far = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (y0 - y1) / far * half, ny = (x1 - x0) / far * half, n = Math.ceil(far * 12);
    for (let i = 0; i <= n; i++) for (const s of half ? [-1, 0, 1] : [0]) if (shut(w, Math.floor(x0 + (x1 - x0) * i / n + nx * s), Math.floor(y0 + (y1 - y0) * i / n + ny * s))) return false;
    return true;
  }
  const inPeace = (ws) => ws.roomRef.world.name === START || inLobby(ws.roomRef.world, Math.floor(ws.player.pos[0]), Math.floor(ws.player.pos[1] - 0.1));
  // Why a spell can't hit this player now, or null.
  function warded(ws, now) {
    const name = ws.profile.name;
    if (ws.player.ghost) return `${name} is a ghost. Spells pass right through.`;
    if (inPeace(ws)) return `${name} is safe in the lobby.`;
    if (ws.roomRef.battle?.on && ws.roomRef.battle.fighters.has(ws)) return `${name} is in a battle.`;
    if (spellOn(ws, now)) return `${name} is already under a spell.`;
    if (now < (g.memo(ws).wardUntil || 0) || now < (ws.safeUntil || 0)) return `${name} is protected for a moment.`;
    return null;
  }

  function cast(ws, item, id, point) {
    const wand = WAND_BY_ID[item], room = ws.roomRef, now = Date.now(), me = ws.profile.name;
    if (!wand || !room || !hasItem(ws.profile, item)) return;
    if (ws.player.ghost) return g.say(ws, 'Ghosts can’t use wands.');
    if (inPeace(ws)) return g.say(ws, 'Wands don’t work in the lobby.');
    if (now < (g.memo(ws).castNext || 0)) return;
    if (wand.area) return storm(ws, wand, point, now);
    const target = Number.isInteger(id) && [...room.nearby(ws.player.pos[0])].find((c) => c.player.id === id);
    if (!target) return g.say(ws, 'Point the wand at a player.');
    const self = target === ws, them = target.profile.name;
    if (self && !HELPS.has(wand.k)) return g.say(ws, 'Point the wand at another player.');
    const from = middle(ws), to = middle(target);
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) > WAND_RANGE) return g.say(ws, `${them} is too far away.`);
    if (!openWay(room.world, from, to)) return g.say(ws, 'Something is in the way.');
    if (HELPS.has(wand.k)) { if ((target.hp ?? PLAYER_HP) >= PLAYER_HP && !spellOn(target, now)) return g.say(ws, self ? 'You are already in full health.' : `${them} is already in full health.`); }
    else { const no = warded(target, now) || (wand.k === 'fire' && g.fights.refuse(ws, target, now)); if (no) return g.say(ws, no); }
    if (wand.k === 'swap') {
      // Only where somebody could have walked or flown, so that it leads into no closed room.
      if (!openWay(room.world, from, to, HALF_W - 0.02)) return g.say(ws, 'There is no room to trade places.');
      const tile = ([x, y]) => [Math.floor(x), Math.floor(y)];
      if (g.barredAt(ws, ...tile(to)) || g.barredAt(target, ...tile(from))) return g.say(ws, 'You can’t trade places here.');
      if (ws.trade || target.trade) return g.say(ws, 'Not during a trade.');
    }

    spend(ws, wand, now + WAIT_MS); if (wand.k === 'fire') g.fights.attacks(ws, now);
    g.broadcast(room, { t: 'zap', k: wand.k, from: from.map(round), to: to.map(round) }, null, ws);
    SPELLS[wand.k](ws, target, now, wand);
    if (!self) g.say(target, `🪄 ${me} ${wand.did}.`);
  }
  const round = (v) => Math.round(v * 100) / 100;
  function spend(ws, wand, next) { g.memo(ws).castNext = next; removeItem(ws.profile, wand.id, 1); g.refresh(ws); }

  // --- lightning ----------------------------------------------------------------------
  // How far the straight way from one point to another is open: its last open spot.
  function lastOpen(w, [x0, y0], [x1, y1]) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 12)); let at = [x0, y0];
    for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (x < w.minX || x >= w.maxX || shut(w, Math.floor(x), Math.floor(y))) break; at = [x, y]; }
    return at;
  }
  // Several bolts, one after another, on a place that was pointed at. Where each strikes is
  // settled now, so that everyone sees it coming; who stands there is looked at when it does.
  function storm(ws, wand, point, now) {
    if (!Array.isArray(point) || !point.every(Number.isFinite)) return;
    const room = ws.roomRef, w = room.world, from = middle(ws);
    if (room.battle?.on && room.battle.fighters.has(ws)) return g.say(ws, 'Not during a battle.');
    if (Math.hypot(point[0] - from[0], point[1] - from[1]) > AREA_RANGE) return g.say(ws, 'That is too far away.');
    const [x, y] = lastOpen(w, from, point); if (Math.hypot(point[0] - x, point[1] - y) > INTO_WALL) return g.say(ws, 'Something is in the way.');
    spend(ws, wand, now + STORM_WAIT_MS);
    const order = [...Array(BOLTS).keys()].sort(() => Math.random() - 0.5), step = wand.area * 2 / BOLTS;
    const bolts = order.map((k, i) => {
      const [bx] = lastOpen(w, [x, y], [x + (k - (BOLTS - 1) / 2) * step + (Math.random() - 0.5) * 0.5, y]);
      let by = Math.floor(y); while (by < y + 6 && !shut(w, Math.floor(bx), by + 1)) by++;
      return { x: bx, top: y - wand.area, y: by + 1, at: now + FIRST_MS + i * NEXT_MS };
    });
    (room.storms ||= []).push({ ws, wand, bolts, told: new Set() });
    g.broadcast(room, { t: 'storm', x: round(x), y: round(Math.max(...bolts.map((b) => b.y))), ms: FIRST_MS + BOLTS * NEXT_MS }, null, x);
  }
  function strike(room, { ws, wand, told }, b, now) {
    g.broadcast(room, { t: 'zap', k: wand.k, from: [round(b.x), round(b.top)], to: [round(b.x), round(b.y - 0.45)] }, null, b.x);
    // Its column, as far as it is open towards somebody whose middle is at x, y.
    const hits = (x, y, wide, high) => Math.abs(x - b.x) < BOLT_REACH + wide && y + high > b.top && y - high < b.y && openWay(room.world, [b.x, Math.max(b.top, Math.min(b.y - 0.1, y))], [x, y]);
    for (const m of [...(room.mobs?.values() || [])]) if (hits(m.x, m.y - m.k.h / 2, m.k.w, m.k.h / 2)) g.mobs.wallop(room, m, ws, BOLT.power, m.x - b.x);
    for (const c of [...room.nearby(b.x)]) {
      const [x, y] = middle(c); if (!hits(x, y, 0, BODY_H / 2) || !g.fights.mayHit(ws, c, now)) continue;
      if (!told.has(c)) { told.add(c); g.say(c, `🪄 ${ws.profile.name} ${wand.did}!`); }
      g.fights.hurt(ws, c, BOLT, BOLT.power, BOLT.push, now, b.x);
    }
  }
  function storms(room, now) {
    for (const s of room.storms) { // it ends when whoever called it leaves
      while (s.bolts.length && s.ws.roomRef === room && now >= s.bolts[0].at) strike(room, s, s.bolts.shift(), now);
      if (s.ws.roomRef !== room) s.bolts.length = 0;
    }
    room.storms = room.storms.filter((s) => s.bolts.length);
  }

  function enchant(ws, { k, ms }, now) {
    const m = g.memo(ws); m.spell = { k, since: now, until: now + ms }; m.wardUntil = now + ms + WARD_MS;
    show(ws, k, { ms });
  }
  const ward = (ws, now) => { g.memo(ws).wardUntil = now + WARD_MS; };
  const lasting = (ws, target, now, wand) => enchant(target, wand, now);
  const SPELLS = {
    fire: lasting, curse: lasting, snail: lasting, slime: lasting, shrink: lasting,
    freeze(ws, target, now, wand) {
      g.items.stop(target); enchant(target, wand, now); target.safeUntil = now + wand.ms; // monsters can't bite through ice
      g.teleport(target, [...target.player.pos]); // both sides agree where: moves already on their way don't count
    },
    wind(ws, target, now) {
      ward(target, now); g.items.stop(target); g.blow(target);
      show(target, 'wind', { way: target.player.pos[0] < ws.player.pos[0] ? -1 : 1 });
    },
    swap(ws, target, now) {
      const a = [...ws.player.pos], b = [...target.player.pos]; ward(target, now);
      for (const [c, to] of [[ws, b], [target, a]]) { g.games.stopRace(c, 'Your race was stopped.'); g.items.stop(c); g.teleport(c, to); }
    },
    heart(ws, target, now) { if (lift(target)) ward(target, now); g.mobs.heal(target, HEAL); },
  };

  function tick(now) {
    for (const room of g.rooms.values()) if (room.storms?.length) storms(room, now);
    for (const ws of g.online()) {
      if (!ws.roomRef) continue;
      const s = g.memo(ws).spell; if (!s) continue;
      if (ws.player.ghost) { lift(ws); continue; }
      if (s.k !== 'fire' || !spellOn(ws, now)) continue;
      const w = ws.roomRef.world, [x, y] = ws.player.pos;
      if ([y - 0.1, y - 0.8].some((ty) => w.get(Math.floor(x), Math.floor(ty), 'fg') === WATER)) { lift(ws); g.say(ws, 'Phew! The water put the fire out.'); continue; }
      if (now - (s.burnt ?? s.since) >= BURN_EVERY) { s.burnt = now; g.mobs.wound(ws, BURN); }
    }
  }
  // Someone under a spell came (back) into a world. Others learn of it from view().
  function entered(ws) { const s = spellOn(ws); if (s) g.send(ws, { t: 'spell', id: ws.player.id, k: s.k, ms: s.until - Date.now() }); }

  // Why this player can't do that now, or null.
  function stops(ws, type) {
    const s = STOPS_ANY.has(type) && spellOn(ws); if (!s || !STOPS[s.k]?.has(type)) return null;
    return s.k === 'freeze' ? 'You are frozen!' : 'Your hands are cursed! Wait until it wears off.';
  }
  const STOPS_ANY = new Set(Object.values(STOPS).flatMap((s) => [...s]));
  const pace = (ws) => { const s = spellOn(ws); return s && s.k === 'snail' && Date.now() - s.since > SLOWS_AFTER ? SNAIL_PACE : 1; };

  // --- handing them out ---------------------------------------------------------------
  // Everyone here; in the wilderness, those close by.
  const crowd = (ws) => [...ws.roomRef.nearby(ws.player.pos[0])];
  function give(ws, to, wand, n) {
    if (!g.isStaff(ws.profile)) return g.say(ws, 'No permission.');
    n = Math.max(1, Math.min(MOST_GIVEN, n)); let got = 0;
    for (const c of to) {
      if (!canHold(c.profile, wand.id)) { g.say(ws, `${c.profile.name}’s backpack is full.`); continue; }
      addItem(c.profile, wand.id, n); g.refresh(c); got++;
      g.say(c, `🪄 ${c === ws ? 'You took' : `${ws.profile.name} gave you`} ${n}× ${wand.name}. Hold it and click ${wand.area ? 'the place to strike' : 'a player'}.`);
    }
    if (!got) return;
    console.log(`[wands] ${ws.profile.name} gave ${n}x ${wand.name} to ${to.map((c) => c.profile.name).join(', ')}`);
    g.say(ws, `Gave ${n}× ${wand.name} to ${got} player${got === 1 ? '' : 's'}.`);
  }
  function open(ws, name = '') {
    if (!g.isStaff(ws.profile)) return g.say(ws, 'Mods and admins hand out wands during events.');
    const room = ws.roomRef; if (!room) return;
    const where = room.world.open ? 'everyone near you' : 'everyone in this world', last = g.memo(ws).handed || { id: WANDS[0].id, n: 3 };
    g.dialogs.open(ws, { key: 'wands', title: 'Hand out wands', icon: last.id, rows: [
      { t: 'choice', name: 'wand', label: 'Wand', value: last.id, options: WANDS.map((w) => [w.id, w.name]) },
      { t: 'number', name: 'count', label: 'How many for each player', value: last.n, min: 1, max: MOST_GIVEN },
      { t: 'input', name: 'who', label: 'Player', value: name, max: 24, ph: `Leave empty for ${where}` },
      { t: 'note', text: 'Each use takes one. Players can trade and drop them. They don’t work in the lobby.' },
    ], ok: 'Hand out', cancel: 'Close' }, (b, f) => {
      if (ws.roomRef !== room || b !== 'ok') return;
      const who = f.str('who', 24).trim(), one = who && g.find(who);
      if (who && !one) return g.say(ws, `${who} isn’t online.`);
      const to = one ? [one] : crowd(ws);
      const wand = WAND_BY_ID[f.int('wand', WANDS[0].id, WANDS.at(-1).id)], n = f.int('count', 1, MOST_GIVEN); if (!wand) return;
      g.memo(ws).handed = { id: wand.id, n }; give(ws, to, wand, n);
    });
  }
  const USAGE = `Usage: /wand <name|all> <${WANDS.map((w) => w.k).join('|')}> [how many]. /wand alone opens a menu.`;
  function command(ws, cmd, parts) {
    if (cmd !== 'wand' && cmd !== 'wands') return false;
    if (!g.isStaff(ws.profile) || parts.length < 2) { open(ws); return true; }
    if (!ws.roomRef) return true;
    const who = parts[1];
    const one = who.toLowerCase() !== 'all' && g.find(who), to = one ? [one] : who.toLowerCase() === 'all' ? crowd(ws) : null, k = (parts[2] || '').toLowerCase();
    if (!to || !Object.hasOwn(WAND_BY_SPELL, k)) g.say(ws, !to ? `${who} isn’t online. ${USAGE}` : USAGE);
    else give(ws, to, WAND_BY_SPELL[k], parseInt(parts[3], 10) || 1);
    return true;
  }
  return { inPeace, openWay, shut, cast, open, command, tick, entered, view, lift, stops, pace, isFrozen: (ws) => isUnder(ws, 'freeze') };
}
