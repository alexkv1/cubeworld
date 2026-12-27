// Event wands (shared/wands.js): who gets them, and what they do. The browser only says
// which player it points at. Range, walls, charges and every effect are decided here,
// and a spell lasts just as long for a browser that ignores it: a frozen player's moves
// are not accepted, a cursed one's hits are refused, and a snail that runs is put back.
import { isSolid, blockSpecial } from '../../shared/blocks.js';
import { WANDS, WAND_BY_ID, WAND_BY_SPELL, WAND_RANGE, SNAIL_PACE, STOPS } from '../../shared/wands.js';
import { PLAYER_HP } from '../../shared/mobs.js';
import { addItem, removeItem, hasItem, canHold } from '../profiles.js';
import { BODY_H, HALF_W } from '../movement.js';
import { START, inLobby } from '../start.js';

const WAIT_MS = 1200;           // between two casts of one player
const WARD_MS = 5000;           // nobody is hit again so soon after a spell
const SLOWS_AFTER = 1000;       // a runner needs a moment to hear about it and slow down
const BURN_EVERY = 1000, BURN = 5, BOLT = 20, BOLT_WIDE = 2.5, HEAL = 50, WATER = 15;
const MOST_GIVEN = 10, MOST_HELD = 20;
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

  function cast(ws, item, id) {
    const wand = WAND_BY_ID[item], room = ws.roomRef, now = Date.now(), me = ws.profile.name;
    if (!wand || !room || !hasItem(ws.profile, item)) return;
    if (ws.player.ghost) return g.say(ws, 'Ghosts can’t use wands.');
    if (inPeace(ws)) return g.say(ws, 'Wands don’t work in the lobby.');
    const target = Number.isInteger(id) && [...room.nearby(ws.player.pos[0])].find((c) => c.player.id === id);
    if (!target) return g.say(ws, 'Point the wand at a player.');
    const self = target === ws, them = target.profile.name;
    if (self && !HELPS.has(wand.k)) return g.say(ws, 'Point the wand at another player.');
    if (now - (g.memo(ws).castAt || 0) < WAIT_MS) return;
    const from = middle(ws), to = middle(target);
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) > WAND_RANGE) return g.say(ws, `${them} is too far away.`);
    if (!openWay(room.world, from, to)) return g.say(ws, 'Something is in the way.');
    if (HELPS.has(wand.k)) { if ((target.hp ?? PLAYER_HP) >= PLAYER_HP && !spellOn(target, now)) return g.say(ws, self ? 'You are already in full health.' : `${them} is already in full health.`); }
    else { const no = warded(target, now); if (no) return g.say(ws, no); }
    if (wand.k === 'swap') {
      // Only where somebody could have walked or flown, so that it leads into no closed room.
      if (!openWay(room.world, from, to, HALF_W - 0.02)) return g.say(ws, 'There is no room to trade places.');
      const tile = ([x, y]) => [Math.floor(x), Math.floor(y)];
      if (g.barredAt(ws, ...tile(to)) || g.barredAt(target, ...tile(from))) return g.say(ws, 'You can’t trade places here.');
      if (ws.trade || target.trade) return g.say(ws, 'Not during a trade.');
    }

    g.memo(ws).castAt = now; removeItem(ws.profile, item, 1); g.refresh(ws);
    g.broadcast(room, { t: 'zap', k: wand.k, from: from.map(round), to: to.map(round) }, null, ws);
    SPELLS[wand.k](ws, target, now, wand);
    if (!self) g.say(target, `🪄 ${me} ${wand.did}.`);
  }
  const round = (v) => Math.round(v * 100) / 100;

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
    bolt(ws, target, now) {
      const [x, y] = middle(target);
      for (const c of [...ws.roomRef.nearby(x)]) {
        const at = middle(c); if (c === ws || (c !== target && (warded(c, now) || Math.hypot(at[0] - x, at[1] - y) > BOLT_WIDE || !openWay(ws.roomRef.world, [x, y], at)))) continue;
        ward(c, now); g.mobs.wound(c, BOLT, ws.player.pos[0]); if (c !== target) g.say(c, `🪄 ${ws.profile.name}’s lightning hit you too.`);
      }
    },
    heart(ws, target, now) { if (lift(target)) ward(target, now); g.mobs.heal(target, HEAL); },
  };

  function tick(now) {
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
      const more = Math.min(n, MOST_HELD - (c.profile.inventory[wand.id] || 0));
      if (more <= 0 || !canHold(c.profile, wand.id)) { g.say(ws, `${c.profile.name} can’t carry more of those.`); continue; }
      addItem(c.profile, wand.id, more); g.refresh(c); got++;
      g.say(c, `🪄 ${c === ws ? 'You took' : `${ws.profile.name} gave you`} a ${wand.name} with ${more} charge${more === 1 ? '' : 's'}. Hold it and click a player.`);
    }
    if (!got) return;
    console.log(`[wands] ${ws.profile.name} gave ${n}x ${wand.name} to ${to.map((c) => c.profile.name).join(', ')}`);
    g.say(ws, `Gave a ${wand.name} to ${got} player${got === 1 ? '' : 's'}.`);
  }
  function take(ws, from) {
    if (!g.isStaff(ws.profile)) return g.say(ws, 'No permission.');
    let had = 0;
    for (const c of from) {
      let any = false; for (const { id } of WANDS) if (c.profile.inventory[id]) any = removeItem(c.profile, id, c.profile.inventory[id]) || any;
      if (any) { had++; g.refresh(c); g.say(c, '🪄 The event is over: your wands were collected.'); }
    }
    console.log(`[wands] ${ws.profile.name} collected the wands of ${had} players`);
    g.say(ws, had ? `Collected the wands of ${had} player${had === 1 ? '' : 's'}.` : 'Nobody here has a wand.');
  }
  function open(ws, name = '') {
    if (!g.isStaff(ws.profile)) return g.say(ws, 'Mods and admins hand out wands during events.');
    const room = ws.roomRef; if (!room) return;
    const where = room.world.open ? 'everyone near you' : 'everyone in this world', last = g.memo(ws).handed || { id: WANDS[0].id, n: 3 };
    g.dialogs.open(ws, { key: 'wands', title: 'Event wands', icon: last.id, rows: [
      { t: 'choice', name: 'wand', label: 'Wand', value: last.id, options: WANDS.map((w) => [w.id, w.name]) },
      { t: 'number', name: 'charges', label: 'Charges for each player', value: last.n, min: 1, max: MOST_GIVEN },
      { t: 'input', name: 'who', label: 'Player', value: name, max: 24, ph: `Leave empty for ${where}` },
      { t: 'note', text: 'Wands can’t be traded, dropped or sold. They don’t work in the lobby.' },
      { t: 'buttons', items: [['take', 'Collect wands again', 'red']] },
    ], ok: 'Hand out', cancel: 'Close' }, (b, f) => {
      if (ws.roomRef !== room || !['ok', 'take'].includes(b)) return;
      const who = f.str('who', 24).trim(), one = who && g.find(who);
      if (who && !one) return g.say(ws, `${who} isn’t online.`);
      const to = one ? [one] : crowd(ws);
      if (b === 'take') return take(ws, to);
      const wand = WAND_BY_ID[f.int('wand', WANDS[0].id, WANDS.at(-1).id)], n = f.int('charges', 1, MOST_GIVEN); if (!wand) return;
      g.memo(ws).handed = { id: wand.id, n }; give(ws, to, wand, n);
    });
  }
  const USAGE = `Usage: /wand <name|all> <${WANDS.map((w) => w.k).join('|')}> [charges], or /wand take <name|all>. /wand alone opens a menu.`;
  function command(ws, cmd, parts) {
    if (cmd !== 'wand' && cmd !== 'wands') return false;
    if (!g.isStaff(ws.profile) || parts.length < 2) { open(ws); return true; }
    if (!ws.roomRef) return true;
    const taking = parts[1].toLowerCase() === 'take' && !Object.hasOwn(WAND_BY_SPELL, (parts[2] || '').toLowerCase()), who = parts[taking ? 2 : 1] || '';
    const one = who.toLowerCase() !== 'all' && g.find(who), to = one ? [one] : who.toLowerCase() === 'all' ? crowd(ws) : null, k = (parts[2] || '').toLowerCase();
    if (!to || (!taking && !Object.hasOwn(WAND_BY_SPELL, k))) g.say(ws, who && !to ? `${who} isn’t online. ${USAGE}` : USAGE);
    else if (taking) take(ws, to); else give(ws, to, WAND_BY_SPELL[k], parseInt(parts[3], 10) || 1);
    return true;
  }
  return { inPeace, openWay, shut, cast, open, command, tick, entered, view, lift, stops, pace, isFrozen: (ws) => isUnder(ws, 'freeze') };
}
