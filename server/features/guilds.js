// Guilds: a shared name, chat and level. The guild file is the only record of
// membership, so nobody's profile has to change while they are offline.
import path from 'path';
import { isGuest } from '../../shared/guests.js';
import { GUILD_PRIZE } from '../../shared/rewards.js';
import { addGems, spendGems } from '../profiles.js';
import { readJson, writeFileSoon } from '../storage.js';

const PRICE = 2000, BASE_MEMBERS = 10, RANKS = ['Member', 'Elder', 'Leader'];
// The goal of the week, a different one each week: [what, words, for each member].
const WEEK = 7 * 86400000, FEWEST = 2, MOST = 20;
const GOALS = [['harvest', 'Harvest trees', 60], ['ore', 'Mine ore', 100], ['slay', 'Defeat monsters', 50], ['fish', 'Catch fish', 15], ['splice', 'Splice seeds', 15]];
const levelOf = (gd) => Math.floor(Math.sqrt(gd.xp / 500)) + 1;
const room = (gd) => Math.min(50, BASE_MEMBERS + (levelOf(gd) - 1) * 2);

export function makeGuilds(g, dir, now = Date.now) {
  const file = path.join(dir, 'guilds.json');
  let guilds = []; const invites = new Map(); let dirty = false;
  guilds = readJson(file, guilds, true); // a broken file must stop the server, not wipe every guild
  function save() { if (!dirty) return; dirty = false; writeFileSoon(file, JSON.stringify(guilds)); }
  const touch = () => { dirty = true; };
  const of = (name) => guilds.find((x) => Object.hasOwn(x.members, name)) || null;
  const rank = (gd, name) => gd.members[name] ?? -1;
  const tell = (gd, m) => { for (const c of g.online()) if (Object.hasOwn(gd.members, c.profile.name)) g.send(c, m); };

  // Everyone's share counts together. Whoever did a quarter of one member's part gets the prize.
  function week(gd) {
    const id = Math.floor(now() / WEEK), goal = GOALS[id % GOALS.length];
    if (gd.week?.id !== id) { gd.week = { id, need: goal[2] * Math.min(MOST, Math.max(FEWEST, Object.keys(gd.members).length)), have: 0, by: {} }; touch(); }
    return { ...gd.week, stat: goal[0], text: goal[1], share: Math.ceil(goal[2] / 4) };
  }
  function helped(gd, ws, stat, n) {
    const w = week(gd), name = ws.profile.name; if (stat !== w.stat || w.have >= w.need) return;
    gd.week.have = Math.min(w.need, w.have + n); gd.week.by[name] = (Object.hasOwn(w.by, name) ? w.by[name] : 0) + n; touch();
    if (gd.week.have >= w.need) { gd.xp += 200; tell(gd, { t: 'system', text: `🎉 ${gd.name} reached the goal of the week! Open Guild to collect your reward.` }); }
  }
  const mayCollect = (gd, p) => { const w = week(gd); return w.have >= w.need && Object.hasOwn(w.by, p.name) && w.by[p.name] >= w.share && p.guildWeek !== w.id; };
  function collect(ws, gd) {
    const p = ws.profile; if (!mayCollect(gd, p)) return;
    p.guildWeek = gd.week.id; addGems(p, GUILD_PRIZE.gems); p.tokens = (p.tokens || 0) + GUILD_PRIZE.tokens; g.refresh(ws); g.say(ws, `🎉 You got ${GUILD_PRIZE.gems} gems and ${GUILD_PRIZE.tokens} tokens!`);
  }
  function weekRows(gd, p) {
    const w = week(gd), mine = Object.hasOwn(w.by, p.name) ? w.by[p.name] : 0, days = Math.ceil(((w.id + 1) * WEEK - now()) / 86400000), done = w.have >= w.need;
    return [{ t: 'heading', text: 'Goal of the week' }, { t: 'bar', label: w.text, value: w.have, max: w.need },
      ...(mayCollect(gd, p) ? [{ t: 'buttons', items: [['week', `Collect ${GUILD_PRIZE.gems} gems and ${GUILD_PRIZE.tokens} tokens`, 'go']] }] : [{ t: 'note', text: p.guildWeek === w.id ? '✔ Reward collected' : done ? 'Reached! The reward is for members who did their share.'
        : `Do at least ${w.share} yourself, together reach ${w.need}, and you get ${GUILD_PRIZE.gems} gems and ${GUILD_PRIZE.tokens} tokens. So far you did ${mine}.` }]),
      { t: 'note', text: `A new goal starts in ${days} day${days === 1 ? '' : 's'}.` }];
  }

  function canInvite(ws, other) { const gd = of(ws.profile.name); return !!gd && rank(gd, ws.profile.name) >= 1 && !of(other.profile.name) && !isGuest(other.profile.name); }
  function invite(ws, other) {
    const gd = of(ws.profile.name); if (!canInvite(ws, other)) return;
    if (Object.keys(gd.members).length >= room(gd)) return g.say(ws, 'Your guild is full. It grows with guild levels.');
    if (g.tooFast(ws, 'ginvite', 4, 30000)) return g.say(ws, 'Slow down a little.');
    invites.set(other.profile.name, { id: gd.id, at: Date.now() });
    g.say(ws, `Invited ${other.profile.name}.`); g.say(other, `${ws.profile.name} invited you to the guild ${gd.name}. Type /guild join to accept.`);
  }
  function join(ws) {
    const name = ws.profile.name, inv = invites.get(name), gd = inv && Date.now() - inv.at < 600000 && guilds.find((x) => x.id === inv.id);
    if (!gd) return g.say(ws, 'You have no open guild invite.');
    if (of(name)) return g.say(ws, 'Leave your guild first.');
    if (Object.keys(gd.members).length >= room(gd)) return g.say(ws, 'That guild is full.');
    invites.delete(name); gd.members[name] = 0; touch(); tell(gd, { t: 'system', text: `${name} joined ${gd.name}!` });
  }
  function leave(ws) {
    const name = ws.profile.name, gd = of(name); if (!gd) return;
    const led = rank(gd, name) === 2; delete gd.members[name];
    const rest = Object.entries(gd.members).sort((a, b) => b[1] - a[1]);
    if (!rest.length) guilds = guilds.filter((x) => x !== gd); else if (led) { gd.members[rest[0][0]] = 2; tell(gd, { t: 'system', text: `${name} left. ${rest[0][0]} now leads ${gd.name}.` }); } else tell(gd, { t: 'system', text: `${name} left ${gd.name}.` });
    touch(); g.say(ws, `You left ${gd.name}.`);
  }
  function chat(ws, text) {
    const gd = of(ws.profile.name); if (!gd) return g.say(ws, "You aren't in a guild.");
    if (g.isMuted(ws.profile)) return g.say(ws, 'You are muted.');
    if (g.tooFast(ws, 'gchat', 6, 10000)) return g.say(ws, 'Slow down a little.');
    text = g.cleanChat(text); if (text) tell(gd, { t: 'guildchat', from: ws.profile.name, guild: gd.name, text });
  }

  function open(ws) {
    if (g.needsAccount(ws, 'join or start a guild')) return;
    const me = ws.profile.name, gd = of(me);
    if (!gd) return g.dialogs.open(ws, { title: 'Start a guild', icon: 'guild', rows: [{ t: 'text', text: `A guild has its own chat, a member list, levels and a goal to reach together every week. It costs ${PRICE} gems.` }, { t: 'input', name: 'name', label: 'Guild name (3 to 18 letters, numbers or spaces)', max: 18 }], ok: 'Create guild', cancel: 'Cancel' }, (b, f) => {
      const name = f.str('name', 18).replace(/[^A-Za-z0-9 ]/g, '').replace(/ +/g, ' ').trim();
      if (name.length < 3) return g.say(ws, 'That name is too short.');
      if (guilds.some((x) => x.name.toLowerCase() === name.toLowerCase())) return g.say(ws, 'That name is taken.');
      if (of(me)) return;
      if (!spendGems(ws.profile, PRICE)) return g.say(ws, `You need ${PRICE} gems.`);
      guilds.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, xp: 0, note: '', members: { [me]: 2 } }); touch(); save(); g.refresh(ws); g.say(ws, `${name} is born! Wrench players to invite them.`); open(ws);
    });
    const mine = rank(gd, me), lv = levelOf(gd), lo = 500 * (lv - 1) ** 2, hi = 500 * lv * lv;
    const rows = [
      { t: 'bar', label: `Guild level ${lv}`, value: gd.xp - lo, max: hi - lo }, { t: 'note', text: 'Members earn guild XP by planting, harvesting, splicing and fishing. Chat with /g <message>.' },
      ...weekRows(gd, ws.profile),
      ...(mine >= 1 ? [{ t: 'input', name: 'note', label: 'Guild notice', value: gd.note, max: 120 }] : gd.note ? [{ t: 'text', text: gd.note }] : []),
      { t: 'heading', text: `Members (${Object.keys(gd.members).length} of ${room(gd)})` },
      ...Object.entries(gd.members).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n, r]) => ({ t: 'player', name: n, on: !!g.find(n), sub: `${RANKS[r]} · ${g.find(n) ? 'Online' : 'Offline'}`, btns: n === me ? [] : [...(mine === 2 ? [[r ? `down:${n}` : `up:${n}`, r ? 'Demote' : 'Promote']] : []), ...(mine > r && mine >= 1 ? [[`kick:${n}`, 'Remove', 'red']] : [])] })),
      { t: 'buttons', items: [['leave', 'Leave guild', 'red']] },
    ];
    g.dialogs.open(ws, { key: 'guild', title: gd.name, icon: 'guild', rows, ok: mine >= 1 ? 'Save notice' : null, cancel: 'Close' }, (b, f) => {
      if (of(me) !== gd) return;
      const r = rank(gd, me), [cmd, who] = b.split(':'), has = who && Object.hasOwn(gd.members, who) && who !== me;
      if (cmd === 'week') collect(ws, gd);
      else if (cmd === 'ok' && r >= 1) gd.note = g.cleanChat(f.str('note', 120));
      else if (cmd === 'leave') return g.dialogs.open(ws, { title: `Leave ${gd.name}?`, icon: 'guild', rows: [{ t: 'text', text: 'You need a new invite to come back.' }], ok: 'Leave guild', cancel: 'Stay' }, () => leave(ws));
      else if (has && r === 2 && cmd === 'up') gd.members[who] = 1; else if (has && r === 2 && cmd === 'down') gd.members[who] = 0;
      else if (has && cmd === 'kick' && r >= 1 && r > gd.members[who]) { delete gd.members[who]; const o = g.find(who); if (o) g.say(o, `You were removed from ${gd.name}.`); }
      touch(); open(ws);
    });
  }
  const POINTS = { plant: 1, harvest: 3, splice: 5, fish: 5, quest: 20 };
  function track(ws, stat, n) { const gd = (POINTS[stat] || GOALS.some(([k]) => k === stat)) && of(ws.profile.name); if (!gd) return; helped(gd, ws, stat, n); if (!POINTS[stat]) return; const before = levelOf(gd); gd.xp += POINTS[stat] * n; touch(); if (levelOf(gd) > before) tell(gd, { t: 'system', text: `${gd.name} reached guild level ${levelOf(gd)}!` }); }
  function command(ws, cmd, parts, rest) {
    if (cmd === 'g') { chat(ws, rest); return true; }
    if (cmd !== 'guild') return false;
    if (parts[1] === 'join') join(ws); else open(ws); return true;
  }
  return { of, canInvite, invite, open, track, command, save };
}
