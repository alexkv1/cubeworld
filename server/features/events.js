// Seasonal events: gifts land near players who are actually playing, and
// opening enough of them earns the season's hat and pet.
import { eventOn, GIFT_GOALS } from '../../shared/events.js';
import { getItem, SUPER_SPRAY, SPRAY, FIREWORK, CONFETTI, LURE, CAKE } from '../../shared/items.js';
import { isSolid } from '../../shared/blocks.js';
import { addItem, addGems, removeItem, canHold } from '../profiles.js';

const GIFT_EVERY = 240000, SPREAD = 120000;
const EXTRAS = [SPRAY, SPRAY, SUPER_SPRAY, FIREWORK, CONFETTI, LURE, CAKE];

export function makeEvents(g, now = Date.now) {
  const current = () => eventOn(now());
  function progress(p, e) { if (!p.event || p.event.key !== e.key) p.event = { key: e.key, opened: 0 }; return p.event; }
  const next = () => now() + GIFT_EVERY + Math.random() * SPREAD;

  function entered(ws) {
    const e = current(); if (!e) return;
    g.memo(ws).giftAt ||= now() + 45000; // the first gift comes soon after signing in, but not after every time
    if (ws.eventSeen !== e.key) { ws.eventSeen = e.key; g.say(ws, `${e.icon} ${e.name} is on! Gifts will land near you. The rewards are in the menu.`); }
  }
  // One gift per active player every few minutes; standing still earns nothing.
  function tick(t) {
    const e = current(); if (!e) return;
    for (const ws of g.online()) {
      const room = ws.roomRef, memo = g.memo(ws); if (!room || !memo.giftAt || t < memo.giftAt) continue;
      const [px, py] = ws.player.pos, was = memo.giftFrom; memo.giftAt = next();
      if (was && Math.abs(was[0] - px) + Math.abs(was[1] - py) < 2) continue;
      memo.giftFrom = [px, py]; const spot = land(room.world, px, py); if (!spot) continue;
      g.spawnDrop(room, 'item', e.gift, 1, spot[0] + 0.5, spot[1] + 0.5); g.broadcast(room, { t: 'fx', k: 'gift', x: spot[0] + 0.5, y: spot[1] + 0.5 });
      g.say(ws, `${e.icon} A ${getItem(e.gift).name} landed near you!`);
    }
  }
  // An open tile with ground under it, a few steps away, that the player can
  // walk or jump to: searches outward from their feet, up to three tiles above
  // the last ground.
  function land(w, px, py) {
    const open = (x, y) => x > w.minX && x < w.maxX - 1 && y > 0 && y < w.h - 1 && !isSolid(w.get(x, y, 'fg'));
    const sx = Math.floor(px), sy = Math.floor(py - 0.1), queue = [[sx, sy, 0]], seen = new Map([[`${sx},${sy}`, 0]]), spots = [];
    for (let i = 0; i < queue.length && i < 1500; i++) {
      const [x, y, up] = queue[i], floor = isSolid(w.get(x, y + 1, 'fg')), rise = floor ? 0 : up;
      if (floor && !w.get(x, y, 'fg') && Math.abs(x - sx) > 1) spots.push([x, y]);
      for (const [nx, ny, nu] of [[x + 1, y, rise], [x - 1, y, rise], [x, y + 1, 3], [x, y - 1, rise + 1]]) {
        const k = `${nx},${ny}`; if (nu > 3 || Math.abs(nx - sx) > 7 || Math.abs(ny - sy) > 6 || !open(nx, ny) || seen.get(k) <= nu) continue;
        seen.set(k, nu); queue.push([nx, ny, nu]);
      }
    }
    return spots.length ? spots[(Math.random() * spots.length) | 0] : null;
  }

  function openGift(ws, item) {
    const p = ws.profile, e = current(); if (!removeItem(p, item, 1)) return;
    const extra = EXTRAS[(Math.random() * EXTRAS.length) | 0], gems = 15 + ((Math.random() * 60) | 0); let got = `${gems} gems`; addGems(p, gems);
    if (Math.random() < 0.4 && canHold(p, extra)) { addItem(p, extra, 1); got += ` and ${getItem(extra).name}`; }
    g.say(ws, `🎁 You got ${got}!`); g.broadcast(ws.roomRef, { t: 'fx', k: 'confetti', x: ws.player.pos[0], y: ws.player.pos[1] - 0.8, seed: (Math.random() * 1e6) | 0 });
    if (e && e.gift === item) { const s = progress(p, e); s.opened++; if (GIFT_GOALS.some(([n]) => n === s.opened)) g.say(ws, `${e.icon} You reached an event reward! Type /event to collect it.`); }
    g.track(ws, 'gift', 1); g.refresh(ws);
  }
  const prize = (e, what) => (what === 'tokens' ? '3 tokens' : getItem(e[what]).name);
  function open(ws) {
    const e = current(), staff = g.isStaff(ws.profile) ? [{ t: 'buttons', items: [['wands', 'Hand out wands']] }] : [];
    if (!e && staff.length) return g.dialogs.open(ws, { title: 'Events', icon: 'gift', rows: [{ t: 'note', text: 'No seasonal event is running right now. You can still hold one of your own.' }, ...staff], cancel: 'Close' }, (b) => { if (b === 'wands') g.wands.open(ws); });
    if (!e) return g.dialogs.notice(ws, 'Events', 'No event is running right now. Winter, hearts, spring, summer and spooky events come every year.');
    const p = ws.profile, s = progress(p, e), days = Math.max(1, Math.ceil((e.ends - now()) / 86400000)), rows = [{ t: 'note', text: `Ends in ${days} day${days === 1 ? '' : 's'}. A gift lands near you every few minutes while you play. Open gifts from your backpack.` }];
    for (const [n, what] of GIFT_GOALS) {
      rows.push({ t: 'bar', label: `Open ${n} gifts: ${prize(e, what)}`, value: Math.min(n, s.opened), max: n });
      if (s.opened >= n) rows.push(s[what] ? { t: 'note', text: '✔ Reward collected' } : { t: 'buttons', items: [[`get:${what}`, `Collect ${prize(e, what)}`, 'go']] });
    }
    rows.push(...staff);
    g.dialogs.open(ws, { key: 'event', title: `${e.icon} ${e.name}`, icon: 'gift', rows, cancel: 'Close' }, (b) => {
      if (b === 'wands') return g.wands.open(ws);
      const goal = GIFT_GOALS.find(([, w]) => b === `get:${w}`), live = current(), st = live && progress(p, live);
      if (goal && live.key === e.key && st.opened >= goal[0] && !st[goal[1]]) {
        if (goal[1] === 'tokens') p.tokens = (p.tokens || 0) + 3; else if (!canHold(p, e[goal[1]])) { g.say(ws, 'Your backpack is full.'); return open(ws); } else addItem(p, e[goal[1]], 1);
        st[goal[1]] = true; g.refresh(ws); g.say(ws, `You got ${prize(e, goal[1])}!`);
      }
      open(ws);
    });
  }
  return { land, entered, tick, openGift, open };
}
