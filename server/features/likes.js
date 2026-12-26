// Liking other players' worlds, and the World of the Day: once a day, the world
// that got the most new likes since the day before. Its owner gets a prize, even
// when they are not playing at that moment.
// likes.json is the record: { day, best, worlds: { NAME: { owner, n, fresh, won, hidden } }, owed: { owner: [name of world] } }.
import path from 'path';
import { isGuest } from '../../shared/guests.js';
import { WOTD_PRIZE } from '../../shared/rewards.js';
import { addGems } from '../profiles.js';
import { OPEN } from '../openworld.js';
import { readJson, writeFileSoon } from '../storage.js';

const DAY = 86400000, NEEDS = 3, REST = 7; // new likes it takes to win, and days until a world can win again
const LEVEL = 3, STAY = Number(process.env.LIKE_AFTER_MS ?? 45000); // so that likes come from people who play, and had a look around
const REMEMBERED = 500; // worlds a player's likes are remembered for

export function makeLikes(g, dir, now = Date.now) {
  const file = path.join(dir, 'likes.json'), today = () => Math.floor(now() / DAY);
  const data = readJson(file, null, true) || { day: today(), best: null, worlds: {}, owed: {} };
  let dirty = false, nets = new Set(); // "address world": one like a day from each address
  const save = () => { if (dirty) { dirty = false; writeFileSoon(file, JSON.stringify(data)); } };
  const rec = (name) => (Object.hasOwn(data.worlds, name) ? data.worlds[name] : null);
  const liked = (p, name) => (p.liked || []).includes(name);
  const helps = (w, name) => w.owner === name || w.access.includes(name);

  function show(ws) {
    const w = ws.roomRef && ws.roomRef.world; if (!w || w.open) return;
    g.send(ws, { t: 'likes', n: w.owner ? rec(w.name)?.n || 0 : null, mine: liked(ws.profile, w.name), own: helps(w, ws.profile.name) });
  }
  const showAll = (room) => { for (const c of room.members) show(c); };

  function like(ws) {
    const room = ws.roomRef, w = room && room.world, p = ws.profile; if (!w || w.open || !w.owner) return;
    if (g.needsAccount(ws, 'like worlds')) return;
    if (helps(w, p.name)) return g.say(ws, 'Likes come from visitors. Invite somebody to have a look!');
    if (liked(p, w.name)) return g.say(ws, `You already like ${w.name}.`);
    if (g.levelFor(p.xp || 0) < LEVEL) return g.say(ws, `You can like worlds from level ${LEVEL} on.`);
    if (now() - (ws.visitAt || 0) < STAY) return g.say(ws, 'Have a look around first, then like it.');
    const net = `${ws.ip} ${w.name}`, owner = g.find(w.owner);
    if (owner && owner.ip === ws.ip) return g.say(ws, 'You and the owner play from the same network, so your like doesn’t count.');
    if (nets.has(net)) return g.say(ws, 'Somebody from your network was faster. Try again tomorrow.');
    nets.add(net); p.liked = [...(p.liked || []), w.name].slice(-REMEMBERED);
    const r = rec(w.name) || (data.worlds[w.name] = { n: 0, fresh: 0 }); r.owner = w.owner; r.hidden = !!w.meta.jammed; r.n++; r.fresh++; dirty = true;
    g.commit(ws); g.say(ws, `You like ${w.name}!`); showAll(room);
    g.broadcast(room, { t: 'emote', id: ws.player.id, icon: '❤️' });
    if (owner) { g.say(owner, `❤️ ${p.name} likes your world ${w.name}!`); settle(owner, true); }
  }

  // What happened to a player's worlds since they last looked: prizes and new likes.
  function settle(ws, quiet = false) {
    const p = ws.profile; if (isGuest(p.name)) return;
    const wins = Object.hasOwn(data.owed, p.name) ? data.owed[p.name] : null;
    if (wins) {
      delete data.owed[p.name]; dirty = true;
      for (const name of wins) { addGems(p, WOTD_PRIZE.gems); p.tokens = (p.tokens || 0) + WOTD_PRIZE.tokens; g.say(ws, `🏆 ${name} is World of the Day! You got ${WOTD_PRIZE.gems} gems and ${WOTD_PRIZE.tokens} tokens.`); }
      g.refresh(ws); save(); // both are written together, so a prize is paid once
    }
    let n = 0; for (const name of p.worlds || []) { const r = rec(name); if (r && r.owner === p.name) n += r.n; }
    const more = n - (p.likesSeen || 0); if (!more) return;
    p.likesSeen = n; if (more > 0 && !quiet) g.say(ws, `❤️ Your worlds got ${more} new like${more === 1 ? '' : 's'} while you were away.`);
    const best = (p.stats ||= {}).liked || 0; if (n > best) g.progress.track(ws, 'liked', n - best);
    g.commit(ws);
  }

  function entered(ws) {
    const w = ws.roomRef.world; ws.visitAt = now();
    const r = rec(w.name); if (r && (r.owner !== w.owner || !!r.hidden !== !!w.meta.jammed)) { r.owner = w.owner; r.hidden = !!w.meta.jammed; dirty = true; }
    show(ws); settle(ws);
  }

  // A new day: choose the winner among the worlds that got likes since the last one.
  function tick() {
    const day = today(); if (day === data.day) return;
    data.day = day; nets = new Set(); dirty = true;
    const all = Object.entries(data.worlds), fit = all.filter(([, r]) => r.fresh >= NEEDS && r.owner && !r.hidden && !(r.won > day - REST));
    fit.sort(([, a], [, b]) => b.fresh - a.fresh || b.n - a.n); for (const [, r] of all) r.fresh = 0;
    if (!fit.length) return save(); // the last one stays until there is another
    const [name, r] = fit[0]; r.won = day; data.best = { name, owner: r.owner };
    (Object.hasOwn(data.owed, r.owner) ? data.owed[r.owner] : (data.owed[r.owner] = [])).push(name); save();
    for (const c of g.online()) if (c.profile.name !== r.owner) g.say(c, `🏆 ${name} by ${r.owner} is World of the Day! Find it in the world menu.`);
    const o = g.find(r.owner); if (o) settle(o);
  }
  // For the world menu.
  function lists() {
    const best = data.best && rec(data.best.name), show = (r) => r && r.owner && !r.hidden;
    return {
      best: show(best) ? { name: data.best.name, owner: best.owner, likes: best.n } : null,
      liked: Object.entries(data.worlds).filter(([name, r]) => show(r) && name !== OPEN).sort(([, a], [, b]) => b.n - a.n).slice(0, 8).map(([name, r]) => ({ name, likes: r.n })),
    };
  }
  return { like, entered, tick, lists, showAll, save };
}
