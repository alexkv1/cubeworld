// Daily bonus, daily quests, achievements and the token store. Everything is
// counted on the server from things that really happened (g.track).
import { getItem, ROD, TOKEN_SHOP, slotUpgradePrice, SLOT_STEP, MAX_SLOTS } from '../../shared/items.js';
import { firstHarvest } from '../../shared/rewards.js';
import { addItem, addGems, spendGems, canHold, slotsOf } from '../profiles.js';
import { isGuest } from '../../shared/guests.js';

const DAY = 86400000;
const QUESTS = [
  ['break', 'Break blocks', 150], ['place', 'Place blocks', 100], ['plant', 'Plant seeds', 15], ['harvest', 'Harvest trees', 12],
  ['splice', 'Splice seeds', 3], ['fish', 'Catch fish', 4], ['provide', 'Collect from machines or animals', 4], ['craft', 'Craft items', 5], ['slay', 'Defeat monsters', 12],
  ['ore', 'Mine ore', 25], ['smelt', 'Smelt or make things at a Furnace', 10], ['star', 'Help break a fallen star in the wilderness', 1], ['chest', 'Open a treasure chest in the wilderness', 1],
];
// Quests for something that costs a lot only come once a player has it.
const NEEDS = { fish: (p) => p.inventory[ROD] > 0, provide: (p) => (p.stats || {}).provide > 0 };
// [stat, goal, name, gems, tokens]
const ACHIEVEMENTS = [
  ['break', 100, 'Digger', 50, 0], ['break', 2500, 'Miner', 400, 1], ['break', 25000, 'Mountain Mover', 3000, 5],
  ['place', 100, 'Builder', 50, 0], ['place', 2500, 'Architect', 400, 1], ['place', 25000, 'World Shaper', 3000, 5],
  ['harvest', 25, 'Gardener', 80, 0], ['harvest', 500, 'Farmer', 600, 2], ['harvest', 5000, 'Harvest Legend', 3000, 5],
  ['kinds', 10, 'Seed Collector', 100, 0], ['kinds', 50, 'Botanist', 800, 2], ['kinds', 120, 'Keeper of Seeds', 3000, 5],
  ['splice', 1, 'Mad Scientist', 40, 0], ['splice', 50, 'Geneticist', 500, 2], ['splice', 500, 'Seed Sage', 2500, 5],
  ['fish', 1, 'First Catch', 30, 0], ['fish', 100, 'Angler', 600, 2], ['trade', 1, 'Trader', 50, 0], ['trade', 50, 'Merchant', 600, 2],
  ['race', 1, 'Runner', 50, 0], ['race', 100, 'Speedster', 500, 2], ['battle', 1, 'Fighter', 50, 0], ['battle', 25, 'Champion', 500, 2], ['duel', 1, 'Duelist', 50, 0], ['duel', 25, 'Gladiator', 500, 2], ['gift', 25, 'Gift Hunter', 200, 1],
  ['slay', 10, 'Monster Hunter', 60, 0], ['slay', 500, 'Cave Guardian', 800, 3], ['boss', 1, 'King Slayer', 300, 2],
  ['ore', 25, 'Prospector', 60, 0], ['ore', 1000, 'Ore Baron', 1000, 3], ['smelt', 10, 'Blacksmith', 80, 0], ['smelt', 500, 'Forge Master', 900, 3],
  ['deep', 40, 'Caver', 100, 0], ['deep', 95, 'Core Diver', 500, 2], ['far', 500, 'Explorer', 100, 0], ['far', 5000, 'Trailblazer', 1200, 4], ['chest', 1, 'Treasure Hunter', 80, 0], ['chest', 50, 'Ruin Raider', 1200, 4], ['star', 1, 'Star Catcher', 150, 1], ['star', 25, 'Stargazer', 1500, 5],
  ['doctor', 1, 'First Aid', 40, 0], ['doctor', 40, 'Chief Surgeon', 800, 3], ['cook', 1, 'Kitchen Helper', 40, 0], ['cook', 40, 'Master Chef', 800, 3],
  ['vend', 10, 'Shopper', 100, 0], ['liked', 5, 'Good Host', 150, 1], ['liked', 50, 'Landmark', 1500, 5], ['friend', 1, 'Friendly', 50, 0], ['friend', 20, 'Popular', 500, 2], ['craft', 50, 'Crafter', 200, 1],
  ['quest', 10, 'Reliable', 300, 2], ['quest', 100, 'Devoted', 2500, 10], ['days', 7, 'Regular', 300, 2], ['days', 30, 'Veteran', 1500, 8],
];
const VERB = { break: 'Break %n blocks', place: 'Place %n blocks', harvest: 'Harvest %n trees', kinds: 'Grow %n different blocks', liked: 'Get %n likes for your worlds', splice: 'Splice %n times', fish: 'Catch %n fish', trade: 'Finish %n trades', slay: 'Defeat %n monsters', boss: 'Defeat the Slime King', ore: 'Mine %n ores', smelt: 'Use a Furnace %n times', deep: 'Go %n blocks deep in the wilderness', far: 'Walk %n blocks from the Main Door in the wilderness', star: 'Help break %n fallen stars', chest: 'Open %n treasure chests', doctor: 'Treat %n patients', cook: 'Cook %n orders', race: 'Finish %n races', battle: 'Win %n battles', duel: 'Knock out %n players', gift: 'Open %n gifts', vend: 'Buy from vending machines %n times', friend: 'Make %n friends', craft: 'Craft %n times', quest: 'Finish %n daily quests', days: 'Play on %n days' };
const describe = (k, n) => VERB[k].replace('%n', n === 1 ? '1' : n.toLocaleString('en-US')).replace(/1 (blocks|trees|times|trades|friends|days|races|battles|players|gifts|patients|orders|ores|fallen stars|treasure chests)/, (_, w) => '1 ' + w.slice(0, -1));

const GOALS = {}, NAMES = {}; for (const [k, n, name] of ACHIEVEMENTS) { (GOALS[k] ||= []).push(n); NAMES[k + n] = name; }

export function makeProgress(g) {
  const today = () => Math.floor(Date.now() / DAY);
  function quests(p) {
    const day = today();
    if (!p.quests || p.quests.day !== day) {
      let h = day; for (const c of p.name) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
      const pool = QUESTS.filter(([k]) => !NEEDS[k] || NEEDS[k](p)), list = [];
      for (let i = 0; i < 3; i++) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; const [k, , n] = pool.splice(h % pool.length, 1)[0]; list.push({ k, need: n, have: 0, got: false }); }
      p.quests = { day, list };
    }
    return p.quests.list;
  }

  g.perk = (p, kind) => { const d = getItem(p.equipped.pet); return !!d && d.perk === kind; };

  function track(ws, stat, n = 1) {
    const p = ws.profile, s = (p.stats ||= {}); s[stat] = (s[stat] || 0) + n;
    if (stat === 'break' && g.perk(p, 'gems') && Math.random() < 0.03) addGems(p, 1);
    if (stat === 'harvest' && g.perk(p, 'xp')) g.gainXp(ws, 2);
    if (stat === 'quest' || stat === 'days') return check(ws, stat);
    for (const q of quests(p)) if (q.k === stat && q.have < q.need) {
      q.have = Math.min(q.need, q.have + n);
      if (q.have === q.need) g.say(ws, '✔ Daily quest done! Open Quests to collect your reward.');
    }
    check(ws, stat);
  }
  function check(ws, stat) {
    const p = ws.profile, got = (p.badges ||= []); let changed = false;
    for (const [k, goal, name, gems, tokens] of ACHIEVEMENTS) if (k === stat && p.stats[k] >= goal && !got.includes(name)) {
      got.push(name); addGems(p, gems); p.tokens = (p.tokens || 0) + tokens; changed = true;
      g.say(ws, `🏆 Achievement: ${name}! +${gems} gems${tokens ? ` and ${tokens} token${tokens > 1 ? 's' : ''}` : ''}`);
      if (ws.roomRef) g.broadcast(ws.roomRef, { t: 'emote', id: ws.player.id, icon: '🏆' });
    }
    if (changed) g.refresh(ws);
  }

  // The seed book: every kind of tree pays extra the first time a player harvests it.
  function grew(ws, blockId) {
    const p = ws.profile, book = (p.grown ||= []); if (book.includes(blockId)) return;
    const gems = firstHarvest(blockId); book.push(blockId); addGems(p, gems); (p.stats ||= {}).kinds = book.length;
    g.send(ws, { t: 'grown', ids: [blockId] }); g.say(ws, `🌱 New in your seed book: ${getItem(blockId).name}! +${gems} gems`); check(ws, 'kinds');
  }

  // How deep and how far a player has been in the wilderness. Called for every move.
  // Whoever travelled to a friend (`carried`) starts over at the Main Door.
  function explored(ws) {
    const w = ws.roomRef && ws.roomRef.world; if (!w || !w.open || ws.player.ghost) return;
    const [x, y] = ws.player.pos, s = (ws.profile.stats ||= {}), far = Math.floor(Math.abs(x - w.spawn.x)), deep = Math.floor(y - w.surfaceAt(Math.floor(x)));
    if (ws.profile.carried) { if (far > 60) return; delete ws.profile.carried; }
    for (const [k, v] of [['far', far], ['deep', deep]]) if (v > (s[k] || 0)) { s[k] = v; if (GOALS[k].some((n) => n <= v && !(ws.profile.badges || []).includes(NAMES[k + n]))) check(ws, k); }
  }

  // First world visit of the day: a bonus that grows over a seven-day streak.
  // Guests get theirs when they make an account, so that new guests are no gem farm.
  function daily(ws) {
    if (isGuest(ws.profile.name)) return;
    const p = ws.profile, first = !p.daily, day = today(), d = (p.daily ||= { day: 0, streak: 0 });
    if (d.day >= day) return;
    d.streak = d.day === day - 1 ? d.streak + 1 : 1; d.day = day;
    const step = (d.streak - 1) % 7 + 1, gems = 50 + step * 25, token = step === 7 ? 3 : 0;
    addGems(p, gems); p.tokens = (p.tokens || 0) + token; track(ws, 'days', 1); g.refresh(ws);
    if (first) return g.say(ws, `🎁 Daily bonus: ${gems} gems! Come back tomorrow for more.`); // a new player has the first tips to read
    g.dialogs.open(ws, { title: 'Daily bonus', icon: 'gift', rows: [
      { t: 'text', text: `Day ${step} of 7: you got ${gems} gems${token ? ` and ${token} tokens` : ''}!` }, { t: 'bar', label: 'Your streak', value: step, max: 7 },
      { t: 'note', text: step === 7 ? 'A full week. The streak starts over tomorrow.' : 'Come back tomorrow for more. Day 7 also pays 3 tokens.' },
    ], ok: 'Daily quests', cancel: 'Play' }, () => openQuests(ws));
  }

  function openQuests(ws) {
    const p = ws.profile, list = quests(p), left = (today() + 1) * DAY - Date.now();
    const rows = [{ t: 'note', text: `New quests in ${Math.floor(left / 3600000)}h ${Math.floor(left / 60000) % 60}m. You have ${p.tokens || 0} tokens.` }];
    list.forEach((q, i) => { rows.push({ t: 'bar', label: QUESTS.find((d) => d[0] === q.k)[1], value: q.have, max: q.need }); if (q.have >= q.need) rows.push(q.got ? { t: 'note', text: '✔ Reward collected' } : { t: 'buttons', items: [[`get:${i}`, 'Collect 150 gems and 1 token', 'go']] }); });
    g.dialogs.open(ws, { key: 'quests', title: 'Daily quests', icon: 'quest', rows, cancel: 'Close' }, (b) => {
      const q = quests(p)[Number(b.split(':')[1])];
      if (b.startsWith('get:') && q && !q.got && q.have >= q.need) { q.got = true; addGems(p, 150); p.tokens = (p.tokens || 0) + 1; track(ws, 'quest', 1); g.refresh(ws); }
      openQuests(ws);
    });
  }
  function openAchievements(ws) {
    const p = ws.profile, got = p.badges || [], s = p.stats || {};
    // the nearest first, and those already reached at the end
    const list = ACHIEVEMENTS.map(([k, goal, name, gems, tokens]) => ({ t: 'feat', icon: 'trophy', name, sub: describe(k, goal), value: Math.min(goal, s[k] || 0), max: goal, done: got.includes(name), gems, tokens }));
    list.sort((a, b) => a.done - b.done || (a.done ? 0 : b.value / b.max - a.value / a.max));
    g.dialogs.open(ws, { key: 'achievements', title: `Achievements ${got.length} of ${ACHIEVEMENTS.length}`, icon: 'trophy', rows: [
      ...(got.length ? [{ t: 'choice', name: 'title', label: 'Title on your card', value: p.title || '', options: [['', 'None'], ...got.map((n) => [n, n])] }] : []),
      ...list,
    ], ok: got.length ? 'Save title' : null, cancel: 'Close' }, (b, f) => { const t = f.str('title', 30); p.title = got.includes(t) ? t : ''; g.commit(ws); });
  }
  function openTokens(ws) {
    const p = ws.profile, have = p.tokens || 0;
    g.dialogs.open(ws, { key: 'tokens', title: 'Token store', icon: 'token', rows: [
      { t: 'note', text: `You have ${have} tokens. Earn them from daily quests, achievements and a 7-day streak.` },
      ...TOKEN_SHOP.map((s) => ({ t: 'item', id: s.id, text: getItem(s.id).name, sub: `${s.price} token${s.price > 1 ? 's' : ''}`, btn: [`buy:${s.id}`, 'Buy', 'go'], off: have < s.price })),
    ], cancel: 'Close' }, (b) => {
      const s = TOKEN_SHOP.find((q) => `buy:${q.id}` === b);
      if (s && (p.tokens || 0) >= s.price) { if (!canHold(p, s.id)) g.say(ws, 'Your backpack is full.'); else { p.tokens -= s.price; addItem(p, s.id, 1); g.refresh(ws); g.say(ws, `You got ${getItem(s.id).name}!`); } }
      openTokens(ws);
    });
  }
  function openBackpack(ws) {
    const p = ws.profile, n = slotsOf(p), price = slotUpgradePrice(n), max = n >= MAX_SLOTS;
    g.dialogs.open(ws, { key: 'backpack', title: 'Backpack', icon: 'storage', rows: [{ t: 'bar', label: 'Slots used', value: Object.keys(p.inventory).length, max: n }, { t: 'text', text: max ? 'Your backpack is as big as it gets.' : `Add ${SLOT_STEP} slots for ${price} gems? You have ${p.gems}.` }], ok: max ? null : `Buy for ${price} gems`, cancel: 'Close' }, () => {
      if (slotsOf(p) !== n || max) return;
      if (!spendGems(p, price)) return g.say(ws, 'Not enough gems.');
      p.slots = n + SLOT_STEP; g.refresh(ws); g.say(ws, `Your backpack now has ${p.slots} slots.`);
    });
  }
  return { track, grew, explored, daily, openQuests, openAchievements, openTokens, openBackpack, done: (p) => (p.badges || []).length };
}
