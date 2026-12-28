// What a minute of each activity earns, and which items nobody can get or use.
//   node tools/balance.js
// The numbers come from the game's own tables. How long things take a player is
// estimated in PACE. Run it after changing prices, rewards or drop chances.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.WORLDS_DIR ||= process.env.DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), 'cw-balance-'));
process.env.WORLD_SECRET ||= 'none'; // the same ore every time, or one tunnel says something else on every run
const { ITEMS, SHOP, PACKS, FISH, TOKEN_SHOP, STARTER_INVENTORY, seedIdFor, seedGrowSeconds, EGG, MILK, OMELETTE, CAKE, POTION, MEDKIT, WORLD_LOCK, WORM, FIST, WRENCH, hitsToBreak } = await import('../shared/items.js');
const { getBlockDef, isOre, ORE, blockSpecial, isUnbreakable, CHICKEN, VENDING, WEATHER_NIGHT, COLLECTOR, SMALL_LOCK, BIG_LOCK, HUGE_LOCK } = await import('../shared/blocks.js');
const { CRAFTING, SMELTING, SPLICE_LIST } = await import('../shared/recipes.js');
const { MOBS, stronger, attackPower } = await import('../shared/mobs.js');
const { weaponOf } = await import('../shared/weapons.js');
const { tierAt } = await import('../shared/wild.js');
const { recycleValue } = await import('../shared/economy.js');
const { OpenWorld, surfaceAt, gemsIn, moreGems, GEMS } = await import('../server/openworld.js');
const R = { ...await import('../shared/rewards.js'), LOOT: (await import('../server/features/treasure.js')).LOOT };

// Seconds a practised player needs. Guesses, on the fast side, so that real players earn a little less.
export const PACE = { hit: 0.18, step: 0.25, tree: 1.6, monster: 5, fish: 8.5, doctor: 45, cook: 30, chest: 150, star: 720 };
const avg = (a, b) => (a + b) / 2, sum = (a) => a.reduce((s, x) => s + x, 0);
export const worth = (id) => recycleValue(Number(id));

// --- a minute of... ----------------------------------------------------------
export function mining(depth, x0, power) { // digging a tunnel at one depth, everything recycled
  const w = new OpenWorld(); let gems = 0, secs = 0, ore = 0, n = 0; const kinds = {};
  for (let x = x0; x < x0 + 1600; x++) { w.load(x >> 5, () => {}); for (const dy of [0, 1]) {
    const id = w.get(x, surfaceAt(x) + depth + dy); if (!id || isUnbreakable(id) || id === 15 || id === 17 || blockSpecial(id)) continue;
    const d = getBlockDef(id); n++; secs += hitsToBreak(id, power) * PACE.hit + PACE.step;
    if (isOre(id)) { ore++; kinds[id] = (kinds[id] || 0) + 1; }
    gems += R.dropChance(id) * worth(id) + (d.growable ? R.SEED_CHANCE * worth(seedIdFor(id)) : 0) + R.meanGems(id);
  } }
  return { perMin: gems / secs * 60, steps: 1600 / secs * 60, orePerMin: ore / secs * 60, blocks: n / secs * 60, kinds: Object.fromEntries(Object.entries(kinds).map(([k, c]) => [k, c / secs * 60])) };
}
// Blocks of tunnel, at the best depth, for each gem of this kind that comes into the light
// around the player, in land of this tier. Some fall on a cave and aren't there.
const IN_LIGHT = 0.6; // of the rows that gems lie in
export function tunnelPerGem(id, tier = 0) {
  const w = new OpenWorld(); let there = 0, all = 0;
  for (let cx = 0; cx < 6000; cx++) for (const [x, y, gem] of gemsIn(cx)) { if (gem !== id) continue; w.load(cx, () => {}); all++; if (w.get(x, y) === id) there++; }
  return 32 / (GEMS.find(([gem]) => gem === id)[3] * moreGems(tier) * there / all) / IN_LIGHT;
}
export function farming(blockId, plots = 100) { // a field of one kind of tree
  const seed = seedIdFor(blockId), grow = seedGrowSeconds(seed), y = R.harvest(blockId);
  const gems = avg(...y.gems) + avg(...y.blocks) * worth(blockId) + (avg(...y.seeds) - 1) * worth(seed);
  // you walk the field once per growth; whichever takes longer
  return { perTree: gems, grow, perMin: gems * plots / Math.max(plots * PACE.tree, grow) * 60, busy: Math.min(1, plots * PACE.tree / grow) };
}
// The same field, but every block it gives is placed and broken until it is gone.
export function breaking(blockId, plots = 100) {
  const seed = seedIdFor(blockId), grow = seedGrowSeconds(seed), y = R.harvest(blockId), blocks = avg(...y.blocks) / (1 - R.dropChance(blockId));
  const gems = avg(...y.gems) + (avg(...y.seeds) - 1) * worth(seed) + blocks * (R.meanGems(blockId) + R.SEED_CHANCE * worth(seed));
  const secs = PACE.tree + blocks * (hitsToBreak(blockId, 1) * PACE.hit + PACE.step);
  return gems * plots / Math.max(plots * secs, grow) * 60;
}
export function hunting(kind, lv, hand) {
  const k = MOBS[kind], s = stronger(k, lv), swings = Math.ceil(s.hp / attackPower({ hand }, (id) => ITEMS[id]));
  const gems = avg(...k.gems) * s.pay + sum(k.loot.map(([id, c, most]) => c * (1 + lv * 0.1) * avg(1, most) * worth(id)));
  return gems / (swings * weaponOf(hand).every / 1000 + PACE.monster) * 60;
}
export function fishing() { const w = sum(FISH.map((f) => f.weight)); return (sum(FISH.map((f) => f.weight * f.gems)) / w - ITEMS_PRICE[WORM]) / PACE.fish * 60; }
export const ITEMS_PRICE = Object.fromEntries(SHOP.map((s) => [s.id, s.price]));

// --- a player from the first minute on --------------------------------------------
// Somebody who does a bit of everything at SKILL times the practised pace, makes
// the next gear as soon as the ore is there, and buys down a list of wishes.
const SKILL = 0.6;
const ORDER = [ // [item, how deep to look for the next one]; what monsters drop comes on top
  [502, 14], [870, 20], [874, 66], [871, 80], [877, 85], [875, 85], [872, 85], [876, 85],
];
const gear = (id, depth) => { const needs = {}, r = SMELTING.find((q) => q.output[0] === id);
  for (const [i, n] of r ? r.inputs : []) { const bar = SMELTING.find((q) => q.output[0] === i && q.tab === 'smelt'); if (isOre(i)) needs[i] = (needs[i] || 0) + n; else if (bar) for (const [o, k] of bar.inputs) needs[o] = (needs[o] || 0) + k * n; }
  return { name: ITEMS[id].name, needs, min: id === 502 ? 25 : 0, depth, power: ITEMS[id].kind === 'tool' ? ITEMS[id].power : 0, hand: ITEMS[id].damage ? id : 0 }; };
const GEAR = ORDER.map(([id, depth]) => gear(id, depth));
const WISHES = [[SMALL_LOCK, 'Small Lock'], [701, 'Clothes Pack'], [510, 'Fishing Rod'], [BIG_LOCK, 'Big Lock'], [WORLD_LOCK, 'World Lock'], [709, 'Pet Egg'], [702, 'Rare Clothes Pack'], [CHICKEN, 'Chicken Coop'], [VENDING, 'Vending Machine'], [HUGE_LOCK, 'Huge Lock'], [WEATHER_NIGHT, 'Weather Machine'], [708, 'Legendary Pack'], [708, 'a second one'], [COLLECTOR, 'Item Collector'], [708, 'a third one']];
export function simulate(minutes, days = 1) {
  const log = [], have = {}; let gems = 100 + 75, power = 2, hand = 0, depth = 8, earned = gems, wish = 0, next = 0, dug = {};
  const sapphire = tunnelPerGem(ORE.sapphire), pickaxes = [gear(503), gear(504)]; // coal and iron for them lie higher up, and are soon fetched
  for (const p of pickaxes) for (const k of [ORE.coal, ORE.iron, ORE.gold]) delete p.needs[k];
  const cost = (w) => ITEMS_PRICE[w] ?? w, note = (t, what) => log.push({ t, what });
  const ready = (g) => Object.entries(g.needs).every(([k, n]) => (have[k] || 0) >= n), use = (g) => { for (const k in g.needs) have[k] -= g.needs[k]; };
  for (let t = 1; t <= minutes; t++) {
    if (days > 1 && t % (minutes / days | 0) === 0) { const d = Math.min(7, t / (minutes / days | 0)); gems += 50 + d * 25 + 3 * 150 * 0.7; earned += 50 + d * 25 + 315; }
    const far = Math.min(3000, t * 6), key = `${depth},${far > 1200},${power}`, m = dug[key] ||= mining(depth, far > 1200 ? 1500 : 100, power);
    const lv = Math.floor(depth / 22), kind = depth > 74 ? 'magma' : depth > 22 ? 'bones' : 'slime', field = Math.min(100, t); // trees planted by now
    // half the time mining, the rest split between monsters and a field
    let inc = SKILL * (0.5 * m.perMin + 0.25 * hunting(kind, lv, hand) + 0.25 * farming(28, field).perMin);
    if (t <= 60) inc += 220 / 60 + 400 / 60; // first goals and early achievements
    gems += inc; earned += inc;
    for (const k in m.kinds) have[k] = (have[k] || 0) + m.kinds[k] * 0.5 * SKILL;
    const g = GEAR[next]; if (g && t >= (g.min || 0) && ready(g)) { use(g); power = g.power || power; hand = g.hand || hand; depth = g.depth; next++; note(t, g.name); }
    // the better pickaxes wait for sapphires, whatever else gets made meanwhile
    if (depth >= 80) have[ORE.sapphire] = (have[ORE.sapphire] || 0) + m.steps * 0.5 * SKILL * moreGems(tierAt(far)) / sapphire;
    if (pickaxes[0] && ready(pickaxes[0])) { const p = pickaxes.shift(); use(p); power = p.power; note(t, p.name); }
    while (wish < WISHES.length && gems >= cost(WISHES[wish][0])) { gems -= cost(WISHES[wish][0]); note(t, WISHES[wish++][1]); }
  }
  return { log, earned, gems };
}

// --- what can be had at all, and what it is good for ---------------------------
export function sources() {
  const from = new Map(), add = (id, how) => { if (!ITEMS[id]) return false; const was = from.get(id) || new Set(); if (was.has(how)) return false; was.add(how); from.set(id, was); return true; };
  for (const id in STARTER_INVENTORY) add(+id, 'start'); add(FIST, 'start'); add(WRENCH, 'start');
  for (const s of SHOP) add(s.id, 'store'); for (const t of TOKEN_SHOP) add(t.id, 'tokens');
  for (const f of FISH) add(f.id, 'fishing');
  for (const k in MOBS) for (const [id] of MOBS[k].loot) add(id, 'monsters');
  for (const id of [EGG, MILK]) add(id, 'animals'); for (const id of [POTION, OMELETTE, CAKE]) add(id, 'jobs');
  for (const [, list] of R.LOOT) for (const [id] of list) add(id, 'chests');
  for (const d of Object.values(ITEMS)) if (d.use === 'gift' || d.use === 'wand' || (d.event && d.kind === 'cosmetic' && ![...SMELTING, ...CRAFTING].some((r) => r.output[0] === d.id))) add(d.id, 'events');
  const w = new OpenWorld(), seen = new Set();
  for (const x0 of [-9000, -4000, -1600, -600, 0, 600, 1600, 4000, 9000]) for (let x = x0; x < x0 + 1500; x += 32) { w.load(x >> 5, () => {}); for (let i = 0; i < 32; i++) for (let y = 0; y < 158; y++) for (const l of ['fg', 'bg']) seen.add(w.get((x & ~31) + i, y, l)); }
  for (let cx = 0; cx < 3000; cx++) for (const [x, y] of gemsIn(cx)) { w.load(cx, () => {}); seen.add(w.get(x, y)); } // too rare to lie in those few places
  for (const id of seen) if (id && !isUnbreakable(id) && ITEMS[id] && blockSpecial(id) !== 'treasure') add(id, 'wilderness');
  const open = (p) => Object.values(ITEMS).filter((d) => { const r = d.rarity || 1, q = p.roll; return r >= (q.minRarity || 1) && r <= (q.maxRarity || 99) && (q.type === 'seed' ? d.kind === 'seed' : q.type === 'cosmetic' ? d.kind === 'cosmetic' && d.slot !== 'pet' && !d.event : q.type === 'pet' ? d.slot === 'pet' && !d.event : false); });
  for (const p of PACKS) { for (const id of p.roll.pool || []) add(id, 'packs'); for (const d of open(p)) add(d.id, 'packs'); }
  for (let more = true; more;) { more = false;
    for (const d of Object.values(ITEMS)) if (d.kind === 'seed') { if (from.has(d.grows)) more = add(d.id, 'breaking') || more; if (from.has(d.id)) more = add(d.grows, 'trees') || more; }
    for (const { a, b, out } of SPLICE_LIST) if (from.has(a) && from.has(b)) more = add(out, 'splicing') || more;
    for (const [list, how] of [[CRAFTING, 'crafting'], [SMELTING, 'furnace']]) for (const r of list) if (r.inputs.every(([id]) => from.has(id))) more = add(r.output[0], how) || more;
  }
  return from;
}
export function uses(id) {
  const d = ITEMS[id], out = [];
  if (d.kind === 'block') out.push('build'); if (d.kind === 'seed') out.push('plant'); if (d.kind === 'cosmetic') out.push('wear'); if (['tool', 'bait', 'consumable', 'fist', 'pack'].includes(d.kind) || id === MEDKIT) out.push('use');
  if ([...CRAFTING, ...SMELTING].some((r) => r.inputs.some(([i]) => i === id))) out.push('make'); if (worth(id) > 0) out.push('recycle');
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const say = (name, n, more = '') => console.log(name.padEnd(38), String(Math.round(n)).padStart(6), more);
  console.log('--- gems per minute ---');
  for (const [d, x, p] of [[6, 100, 1], [15, 100, 2], [15, 100, 3], [30, 100, 5], [80, 100, 5], [80, 100, 8], [80, 3500, 8], [80, 9000, 8]]) { const m = mining(d, x, p); say(`Mining at ${d} deep, ${x} out, power ${p}`, m.perMin, `${m.orePerMin.toFixed(1)} ore, ${m.blocks.toFixed(0)} blocks`); }
  for (const [k, lv, h] of [['slime', 0, 0], ['slime', 0, 870], ['bones', 1, 870], ['gloom', 2, 871], ['magma', 5, 872], ['magma', 8, 873]]) say(`Hunting ${k} Lv ${lv} with ${ITEMS[h]?.name || 'Fist'}`, hunting(k, lv, h));
  say('Fishing', fishing());
  const farm = Object.values(ITEMS).filter((d) => d.kind === 'seed').map((d) => ({ name: ITEMS[d.grows].name, id: d.grows, ...farming(d.grows) })).sort((a, b) => b.perMin - a.perMin);
  for (const f of [...farm.slice(0, 12), ...farm.slice(-3)]) say(`100 trees of ${f.name}`, f.perMin, `${f.perTree.toFixed(0)} a tree, grows ${Math.round(f.grow / 60)} min, busy ${Math.round(f.busy * 100)}%`);
  for (const f of [...farm].sort((a, b) => breaking(b.id) - breaking(a.id)).slice(0, 8)) say(`100 trees of ${f.name}, all broken`, breaking(f.id), `${R.meanGems(f.id).toFixed(1)} gems a block`);
  for (const id of [ORE.sapphire, ORE.opal, ORE.pinkDiamond]) for (const tier of [0, 4]) say(`Tunnel for one ${ITEMS[id].name}, tier ${tier}`, tunnelPerGem(id, tier), 'blocks');
  console.log('--- a player who does a bit of everything ---');
  for (const [name, min, days] of [['First hour', 60, 1], ['First day, 3 hours', 180, 1], ['First week, 14 hours', 840, 7], ['Two months, 120 hours', 7200, 60]]) { const s = simulate(min, days); say(name, s.earned, 'gems earned: ' + s.log.map((l) => `${l.what} ${l.t < 60 ? l.t + ' min' : (l.t / 60).toFixed(1) + ' h'}`).join(', ')); }
  const from = sources(), none = Object.values(ITEMS).filter((d) => !from.has(d.id)), idle = Object.values(ITEMS).filter((d) => !uses(d.id).some((u) => u !== 'recycle') && d.kind !== 'fish');
  console.log('--- can not be had ---\n' + none.map((d) => `${d.id} ${d.name}`).join(', ')); console.log('--- no use but recycling ---\n' + idle.map((d) => `${d.id} ${d.name}`).join(', '));
  console.log('--- only one way ---\n' + [...from].filter(([id, s]) => s.size === 1 && !['store', 'packs', 'trees', 'breaking', 'fishing', 'events'].includes([...s][0]) && ITEMS[id].kind !== 'seed').map(([id, s]) => `${ITEMS[id].name} (${[...s]})`).join(', '));
}
