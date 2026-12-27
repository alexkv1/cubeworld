// Trading, machines, locks and the other features in server/features/, including
// the ways someone might try to cheat with them.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, Player, sleep } from './harness.js';
import { VENDING, STORAGE, DISPLAY, PASSDOOR, MAILBOX, DICE, DONATION, RACE_START, RACE_FINISH, BATTLE, MANNEQUIN, COLLECTOR, CLINIC, STOVE, SMALL_LOCK, HUGE_LOCK, DOOR, SIGN, PORTAL, GATE, WEATHER_RAIN, JAMMER, BULLETIN, CHICKEN, getBlockDef, MAX_BLOCK_ID } from '../shared/blocks.js';
import { WORLD_LOCK, DIAMOND_LOCK, FIREWORK, ROD, WORM, BASE_SLOTS, ITEMS, SHOP } from '../shared/items.js';
import { SPLICES, SPLICE_LIST, CRAFTING, SMELTING } from '../shared/recipes.js';
import { LOOT } from '../server/features/treasure.js';

const server = makeServer(), DIRT = 2, PLANKS = 6;
before(() => server.start());
after(() => server.end());

const join = (name, world) => Player.join(server, name, world);
const saw = (p, re) => p.log.some((m) => m.t === 'system' && re.test(m.text));
// a player whose saved backpack gets these items before they come in
async function rich(name, world, items = {}) {
  await (await join(name)).close(); await sleep(60);
  const file = path.join(server.dir, 'players', name.toLowerCase() + '.json'), saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  Object.assign(saved.inventory, items); fs.writeFileSync(file, JSON.stringify(saved)); return join(name, world);
}
// an empty tile next to the player
function spot(p, skip = 0) {
  const x0 = Math.floor(p.pos[0]), y0 = Math.floor(p.pos[1]);
  for (let y = y0 - 1; y > y0 - 4; y--) for (const dx of [1, -1, 2, -2, 3, -3]) if (!p.fg[x0 + dx + y * 100] && skip-- <= 0) return [x0 + dx, y];
  throw new Error('no free tile');
}
async function place(p, item, skip) { const [x, y] = spot(p, skip); await p.ask({ t: 'place', x, y, item, layer: 'fg' }, (m) => m.t === 'block' && m.x === x && m.y === y); return [x, y]; }
async function trading(a, b) {
  await a.chat(`/trade ${b.name}`); const from = a.log.length; b.send({ t: 'chat', text: `/trade ${a.name}` });
  await a.wait('dialog', from); await b.quiet(50); assert.equal(a.dialog.key, 'trade'); assert.equal(b.dialog.key, 'trade');
}
async function offer(p, id, n) { await p.pressed(`add:${id}`); if (p.dialog.focus === 'n') await p.pressed('put', { n }); }

test('trade: both sides confirm twice, then items change hands once', async () => {
  const a = await join('Tradea', 'TRADE'), b = await join('Tradeb', 'TRADE');
  await trading(a, b); await offer(a, DIRT, 20); await offer(b, PLANKS, 5);
  await a.pressed('ok'); await b.pressed('ok'); assert.match(b.labels(), /can’t be undone/);
  await a.pressed('ok'); await b.pressed('ok');
  assert.deepEqual([a.has(DIRT), a.has(PLANKS), b.has(DIRT), b.has(PLANKS)], [30, 30, 70, 20]);
  await a.close(); await b.close();
});

test('trade: an accept never applies to an offer that changed', async () => {
  const a = await join('Swapa', 'TRADE'), b = await join('Swapb', 'TRADE');
  await trading(a, b); await offer(a, DIRT, 20); await offer(b, PLANKS, 5);
  const seen = b.dialog.id; // b looks at "20 dirt" while a swaps it for 1
  await a.pressed(`drop:${DIRT}`); await offer(a, DIRT, 1); await a.pressed('ok');
  const open = b.dialog; b.press('ok', {}, seen); await b.quiet(80); b.dialog = open;
  assert.doesNotMatch(a.labels(), /can’t be undone/);
  // items that left the backpack after they were offered stop the trade
  await b.pressed('ok'); assert.match(a.labels(), /can’t be undone/);
  b.send({ t: 'drop', item: PLANKS, count: 24 }); await b.quiet(60);
  await a.pressed('ok'); await b.pressed('ok');
  assert.ok(saw(a, /no longer has the items/)); assert.equal(a.has(DIRT), 50); assert.equal(a.has(PLANKS), 25);
  // leaving the world ends a trade
  await sleep(10); a.send({ t: 'exit' }); await a.quiet(); assert.equal(a.has(DIRT), 50);
  await a.close(); await b.close();
});

test('trade: made-up amounts and untradeable things are refused', async () => {
  const a = await join('Fakea', 'TRADE'), b = await join('Fakeb', 'TRADE');
  await trading(a, b); await a.pressed(`add:${WORLD_LOCK}`); await a.pressed('add:700'); await a.pressed('add:__proto__');
  await a.pressed(`add:${DIRT}`); await a.pressed('put', { n: 1e9 }); assert.match(a.labels(), /50 × Dirt/);
  await a.pressed(`drop:${DIRT}`); await a.pressed(`add:${DIRT}`); await a.pressed('put', { n: -5 }); assert.match(b.labels(), /1 × Dirt/);
  await a.pressed('world'); assert.doesNotMatch(b.labels(), /The world/); // a does not own it
  await a.close(); await b.quiet(); assert.ok(saw(b, /Fakea left/)); await b.close();
});

test('a dropped connection or a second sign-in never copies or loses items', async () => {
  const total = (...ps) => ps.reduce((n, p) => n + p.has(DIRT), 0);
  let a = await join('Lagga', 'LAGGY'); const b = await join('Laggb', 'LAGGY');
  await trading(a, b); await offer(a, DIRT, 20); await a.pressed('ok'); await b.pressed('ok'); await a.pressed('ok'); // one press away from done
  const again = await join('Lagga', 'LAGGY'); await b.quiet(80); assert.equal(b.dialog, null); b.press('ok', {}, b.log.findLast((m) => m.t === 'dialog').id); await b.quiet(80);
  assert.equal(again.has(DIRT), 50); assert.equal(total(again, b), 100); assert.notEqual(a.ws.readyState, 1);
  await trading(again, b); await offer(b, DIRT, 50); again.ws.terminate(); await b.quiet(); assert.equal(b.has(DIRT), 50); assert.ok(saw(b, /Lagga left/));
  // the old connection is gone, so a box opened there can't be used from it
  await b.close(); const o = await rich('Laggbox', 'LAGBOX', { [STORAGE]: 1 }), [x, y] = await place(o, STORAGE); await o.opens({ t: 'wrench', x, y });
  const o2 = await join('Laggbox', 'LAGBOX'); try { o.press(`in:${DIRT}`, { n: 0 }); } catch {} await o2.quiet(); assert.equal(o2.has(DIRT), 50);
  await o2.opens({ t: 'wrench', x, y }); await o2.pressed(`in:${DIRT}`, { n: 0 }); o2.ws.terminate(); await sleep(150);
  a = await join('Laggbox', 'LAGBOX'); assert.equal(a.has(DIRT), 0); await a.opens({ t: 'wrench', x, y }); await a.pressed(`out:${DIRT}`, { n: 0 }); assert.equal(a.has(DIRT), 50); await a.close();
});

test('a world can be sold in a trade', async () => {
  const a = await rich('Seller', 'FORSALE', { [WORLD_LOCK]: 1 }), b = await rich('Buyer', 'FORSALE', { [DIAMOND_LOCK]: 1 });
  await place(a, WORLD_LOCK); await trading(a, b); await a.pressed('world'); await offer(b, DIAMOND_LOCK, 1);
  for (let i = 0; i < 2; i++) { await a.pressed('ok'); await b.pressed('ok'); }
  assert.equal(b.log.findLast((m) => m.t === 'ownership').owner, 'Buyer'); assert.equal(a.has(DIAMOND_LOCK), 1);
  b.send({ t: 'worldlist' }); assert.deepEqual((await b.wait('worldlist')).mine.map((w) => w.name), ['FORSALE']);
  await a.close(); await b.close();
});

test('vending machine: sells at the price on screen and hides its books', async () => {
  const o = await rich('Shopkeep', 'SHOP', { [VENDING]: 1 }), c = await rich('Customer', 'SHOP', { [DIAMOND_LOCK]: 1 });
  const [x, y] = await place(o, VENDING);
  await o.opens({ t: 'wrench', x, y }); await o.pressed(`stock:${DIRT}`); await o.pressed('ok', { price: 3, per: 0 }); assert.equal(o.has(DIRT), 0);
  assert.deepEqual(c.tiles[`${x},${y}`], { k: 'vending', item: DIRT, price: 3, per: false });
  await c.opens({ t: 'interact', x, y }); await c.pressed('earn'); await c.opens({ t: 'interact', x, y }); await c.pressed('empty'); assert.equal(c.has(DIRT), 50);
  await c.opens({ t: 'interact', x, y }); await c.pressed('ok', { n: 10 });
  assert.equal(c.has(DIRT), 60); assert.equal(c.has(DIAMOND_LOCK), 0); assert.equal(c.has(WORLD_LOCK), 70);
  // the price goes up while the customer is still looking at the old one
  await c.opens({ t: 'interact', x, y }); await o.opens({ t: 'wrench', x, y }); await o.pressed('ok', { price: 50, per: 0 }); await c.pressed('ok', { n: 1 });
  assert.equal(c.has(WORLD_LOCK), 70); assert.ok(saw(c, /just changed/));
  // a stocked machine can't be broken, not even by its owner
  for (let i = 0; i < 30; i++) { o.send({ t: 'hit', x, y, layer: 'fg' }); await sleep(20); } await o.quiet(); assert.equal(o.fg[x + y * 100], VENDING);
  await o.opens({ t: 'wrench', x, y }); await o.pressed('earn', { price: 50 }); assert.equal(o.has(WORLD_LOCK), 30); await o.pressed('empty', { price: 50 }); assert.equal(o.has(DIRT), 40);
  await o.close(); await c.close();
});

test('storage, displays and donation boxes never copy items or open for strangers', async () => {
  const o = await rich('Keeper', 'BOXES', { [STORAGE]: 1, [DISPLAY]: 1, [DONATION]: 1 }), t = await join('Thief', 'BOXES');
  const [x, y] = await place(o, STORAGE);
  await o.opens({ t: 'wrench', x, y }); await o.pressed(`in:${DIRT}`, { n: 10 }); assert.equal(o.has(DIRT), 40);
  const old = o.dialog.id; await o.pressed(`out:${DIRT}`, { n: 0 }); assert.equal(o.has(DIRT), 50); o.press(`out:${DIRT}`, { n: 0 }, old); await o.quiet(80); assert.equal(o.has(DIRT), 50);
  await o.opens({ t: 'wrench', x, y }); await o.pressed(`in:${DIRT}`, { n: 0 });
  t.send({ t: 'wrench', x, y }); await t.quiet(); assert.ok(saw(t, /belongs to Keeper/)); assert.ok(!t.dialog); assert.deepEqual(t.tiles[`${x},${y}`], { k: 'storage' });
  const [dx, dy] = await place(o, DISPLAY); await o.opens({ t: 'wrench', x: dx, y: dy }); await o.pressed(`put:${PLANKS}`); assert.equal(o.has(PLANKS), 24);
  await t.opens({ t: 'interact', x: dx, y: dy }); await t.pressed('take'); assert.equal(t.has(PLANKS), 25);
  const [gx, gy] = await place(o, DONATION); await t.opens({ t: 'interact', x: gx, y: gy }); await t.pressed(`give:${DIRT}`, { n: 5, note: 'hi' }); assert.equal(t.has(DIRT), 45);
  await t.opens({ t: 'interact', x: gx, y: gy }); await t.pressed('take'); assert.equal(t.has(DIRT), 45);
  await o.opens({ t: 'wrench', x: gx, y: gy }); await o.pressed('take'); assert.equal(o.has(DIRT), 5);
  await o.close(); await t.close();
});

test('machines keep their contents over a restart', async () => {
  let o = await join('Keeper', 'BOXES'); await o.close(); await server.stop(); await server.start();
  o = await join('Keeper', 'BOXES'); const [k] = Object.entries(o.tiles).find(([, d]) => d.k === 'storage'), [x, y] = k.split(',').map(Number);
  await o.opens({ t: 'wrench', x, y }); assert.match(o.labels(), new RegExp(`"id":${DIRT},"n":50`)); await o.close();
});

test('password doors and mailboxes keep their secrets', async () => {
  const o = await rich('Doorman', 'SECRETS', { [PASSDOOR]: 1, [MAILBOX]: 1, [WORLD_LOCK]: 1 }); await place(o, WORLD_LOCK);
  const [x, y] = await place(o, PASSDOOR); await o.opens({ t: 'wrench', x, y }); await o.pressed('ok', { target: 'VAULT', pass: 'sesame' });
  const [mx, my] = await place(o, MAILBOX), t = await join('Snoop', 'SECRETS');
  assert.doesNotMatch(JSON.stringify(t.log), /sesame|VAULT/);
  await t.opens({ t: 'wrench', x, y }); assert.doesNotMatch(t.labels(), /sesame|VAULT/); await t.pressed('ok', { pass: 'nope' }); assert.ok(saw(t, /Wrong password/));
  await t.opens({ t: 'interact', x: mx, y: my }); await t.pressed('ok', { text: 'private words' }); await t.opens({ t: 'interact', x: mx, y: my }); assert.doesNotMatch(t.labels(), /private words/);
  await o.opens({ t: 'interact', x: mx, y: my }); assert.match(o.labels(), /private words/);
  await t.opens({ t: 'interact', x, y }); const from = t.log.length; t.press('ok', { pass: 'Sesame' }); assert.equal((await t.wait('init', from)).world.name, 'VAULT');
  await o.close(); await t.close();
});

test('world owners moderate; everyone else is refused', async () => {
  const o = await rich('Mayor', 'TOWN', { [WORLD_LOCK]: 1 }), t = await join('Rowdy', 'TOWN'); const [x, y] = await place(o, WORLD_LOCK);
  await t.chat('/kick Mayor'); await t.quiet(); assert.ok(!o.log.some((m) => m.t === 'exited'));
  await t.opens({ t: 'wrench', x, y }); await t.pressed('ok', { public: true, level: 90 }); assert.equal(o.log.findLast((m) => m.t === 'ownership').isPublic, false);
  await o.opens({ t: 'wrench', player: t.id }); await o.pressed('ban'); assert.ok(t.log.some((m) => m.t === 'exited'));
  const from = t.log.length; t.send({ t: 'enter', world: 'TOWN' }); await t.quiet(); assert.ok(!t.log.slice(from).some((m) => m.t === 'init')); assert.match(JSON.stringify(t.log.slice(from)), /banned/);
  await o.chat('/unban Rowdy'); await o.opens({ t: 'wrench', x, y }); await o.pressed('ok', { public: false, level: 30, bpm: 100 });
  const again = t.log.length; t.send({ t: 'enter', world: 'TOWN' }); await t.quiet(); assert.match(JSON.stringify(t.log.slice(again)), /level 30/);
  await o.close(); await t.close();
});

test('friends, private messages, ignoring and guilds', async () => {
  const a = await rich('Amy', 'PALS'), b = await join('Ben', 'PALS');
  await a.chat('/friend Ben'); await b.chat('/friend Amy'); await b.quiet(50); assert.deepEqual([saw(a, /now friends/), saw(b, /now friends/)], [true, true]);
  a.send({ t: 'chat', text: '/msg Ben psst' }); assert.equal((await b.wait('pm')).text, 'psst');
  await b.chat('/ignore Amy'); a.send({ t: 'chat', text: '/msg Ben again' }); a.send({ t: 'chat', text: 'hello all' }); const got = await b.quiet(); assert.ok(!got.some((m) => m.t === 'pm' || m.t === 'chat'));
  await a.opens({ t: 'menu', what: 'guild' }); await a.pressed('ok', { name: 'Cube Club' }); assert.ok(saw(a, /You need 2000 gems/));
  await a.close(); await b.close();
});

test('daily quests pay once, the daily bonus once a day', async () => {
  const p = await join('Daily', 'QUESTS'), gems = p.me.gems; assert.equal(gems, 175); // 100 to start + 75 for day one
  p.send({ t: 'enter', world: 'QUESTB' }); await p.quiet(); assert.equal(p.me.gems, gems);
  await p.opens({ t: 'menu', what: 'quests' }); await p.pressed('get:0'); await p.pressed('get:-1'); await p.pressed('get:99'); assert.equal(p.me.gems, gems);
  await p.opens({ t: 'menu', what: 'tokens' }); await p.pressed('buy:637'); assert.equal(p.has(637), 0); await p.close();
});

test('using items needs the item; fishing needs water, bait and patience', async () => {
  const p = await rich('Fisher', 'POND', { [ROD]: 1, [WORM]: 5, 15: 3, [DICE]: 1 });
  p.send({ t: 'use', item: FIREWORK }); assert.ok(!(await p.quiet()).some((m) => m.t === 'fx'));
  const [x, y] = await place(p, 15); p.send({ t: 'use', item: ROD, x: x + 3, y: 2 }); await p.quiet(); assert.equal(p.has(WORM), 5);
  await p.ask({ t: 'use', item: ROD, x, y }, 'fish'); await p.quiet(30); assert.equal(p.has(WORM), 4);
  p.send({ t: 'use', item: ROD, x, y }); await p.quiet(); assert.ok(saw(p, /too early/));
  p.send({ t: 'use', item: ROD, x, y }); await p.wait('bite', 0, 14000); p.send({ t: 'use', item: ROD, x, y }); await p.quiet(); assert.ok(saw(p, /You caught/));
  await p.close();
});

test('a full backpack loses nothing', async () => {
  const p = await rich('Hoarder', 'FULL', Object.fromEntries(Array.from({ length: BASE_SLOTS - 5 }, (_, i) => [40 + i, 1])));
  assert.equal(p.me.slots, BASE_SLOTS);
  const gems = p.me.gems, before = Object.keys(p.me.inventory).length; p.send({ t: 'buy', item: 9, qty: 1 }); p.send({ t: 'buy', item: WORM, qty: 1 }); await p.quiet();
  assert.equal(p.me.gems, gems); assert.equal(Object.keys(p.me.inventory).length, before); assert.ok(saw(p, /backpack is full/)); await p.close();
});

test('every splice makes something new and none repeats', () => {
  const all = Object.values(SPLICES); assert.ok(all.length >= 180); assert.equal(new Set(all).size, all.length);
});

test('blocks keep their numbers, because saved worlds hold nothing else', () => {
  const at = { 1: 'Grass', 38: 'World Lock', 98: 'Coal Ore', 133: 'Glowstone', 137: 'Main Door', 171: 'Furnace', 172: 'Birch Log', 189: 'Scorched Rock', 190: 'Rose', 240: 'Cosmic Crystal' };
  for (const id in at) assert.equal(getBlockDef(+id)?.name, at[id]);
  assert.ok(MAX_BLOCK_ID <= 255, 'a tile is one byte');
  for (const s of SPLICE_LIST) for (const id of [s.a, s.b, s.out]) assert.equal(ITEMS[id]?.kind, 'seed', String(id));
});

test('the newest seeds splice, grow, and stand in a saved world', async () => {
  const prism = 238, sunstone = 232, cosmic = 240, p = await rich('Splicer', 'LONGTREE', { [1000 + prism]: 1, [1000 + sunstone]: 1, [cosmic]: 1 });
  const [x, y] = spot(p); p.send({ t: 'plant', x, y, seed: 1000 + prism }); await p.quiet(); p.send({ t: 'plant', x, y, seed: 1000 + sunstone }); await p.quiet();
  assert.equal(p.log.filter((m) => m.t === 'tree_update').at(-1)?.blockId, cosmic); assert.ok(!p.has(1000 + sunstone));
  assert.ok(ITEMS[1000 + cosmic].growSecs > 20 * 3600 && ITEMS[1000 + cosmic].growSecs < 25 * 3600, 'about a day');
  const at = await place(p, cosmic, 1); await p.close(); await sleep(100);
  const q = await join('Splicer', 'LONGTREE'); assert.equal(q.fg[at[0] + at[1] * 100], cosmic); await q.close();
});

test('World Locks come from the Store only', () => {
  const made = [...CRAFTING, ...SMELTING].map((r) => r.output[0]), found = LOOT.flatMap(([, list]) => list.map(([id]) => id));
  assert.ok(!made.includes(WORLD_LOCK) && !found.includes(WORLD_LOCK) && SHOP.some((s) => s.id === WORLD_LOCK && s.price > 0));
});

test('races: the server keeps the clock, and touching the finish twice counts once', async () => {
  const o = await rich('Racer', 'TRACK', { [RACE_START]: 1, [RACE_FINISH]: 1, [WORLD_LOCK]: 1 }), [x, y] = [Math.floor(o.pos[0]), Math.floor(o.pos[1]) - 1];
  const run = async (to) => { for (let i = 0; i < 60 && (!i || Math.abs(o.pos[0] - to) > 0.01); i++) { o.pos = [o.pos[0] + Math.max(-0.25, Math.min(0.25, to - o.pos[0])), o.pos[1]]; o.simT += 1 / 15; o.send({ t: 'move', pos: o.pos, facing: 1, ts: o.simT, n: o.n, held: 0, anim: {} }); await sleep(67); } };
  const side = [-1, 1].find((s) => !o.fg[x + s + y * 100] && o.fg[x + s + (y + 1) * 100]); assert.ok(side, 'needs one open tile beside the door');
  o.send({ t: 'place', x, y, item: RACE_START, layer: 'fg' }); o.send({ t: 'place', x: x + side, y, item: RACE_FINISH, layer: 'fg' }); await o.quiet();
  await run(x + 0.5); await run(x + 0.5 + side * 0.9); await o.quiet(); assert.ok(o.log.some((m) => m.t === 'race' && m.ms > 0)); assert.ok(saw(o, /set a new record/));
  await run(x + 0.5 + side * 0.86); await run(x + 0.5 + side * 0.95); await o.quiet(); assert.equal(o.log.filter((m) => m.t === 'race' && m.ms).length, 1);
  await o.opens({ t: 'interact', x, y }); assert.match(o.labels(), /1\. Racer/); await o.close();
});

test('battles: hits need reach and patience, and only fighters count', async () => {
  const [a, b, c] = [await rich('Fighta', 'RING', { [BATTLE]: 1 }), await join('Fightb', 'RING'), await join('Watcher', 'RING')], [x, y] = await place(a, BATTLE);
  for (const p of [a, b]) { await p.opens({ t: 'interact', x, y }); await p.pressed('ok'); }
  a.send({ t: 'strike', id: b.id }); assert.ok(!(await a.quiet()).some((m) => m.t === 'struck')); // not started yet
  await a.wait((m) => m.t === 'battle' && m.on, 0, 10000);
  c.send({ t: 'strike', id: a.id }); a.send({ t: 'strike', id: c.id }); a.send({ t: 'strike', id: a.id }); await sleep(500); assert.ok(!a.log.some((m) => m.t === 'struck'));
  for (let i = 0; i < 5; i++) a.send({ t: 'strike', id: b.id }); await a.quiet(); assert.equal(a.log.filter((m) => m.t === 'struck').length, 1);
  for (let i = 0; i < 2; i++) { await sleep(900); a.send({ t: 'strike', id: b.id }); } await a.quiet(); assert.ok(saw(c, /Fighta won the battle/)); assert.ok(saw(a, /Achievement: Fighter/));
  for (const p of [a, b, c]) await p.close();
});

test('gifts, pets and the season', async () => {
  const { eventOn } = await import('../shared/events.js');
  assert.deepEqual([eventOn(Date.UTC(2026, 11, 25))?.key, eventOn(Date.UTC(2027, 0, 6, 23))?.key, eventOn(Date.UTC(2027, 0, 7)), eventOn(Date.UTC(2027, 9, 31))?.key], ['winter2026', 'winter2026', null, 'spooky2027']);
  const now = eventOn(Date.now()), p = await rich('Gifted', 'SEASON', { 840: 3, 680: 1 });
  p.send({ t: 'equip', item: 680 }); await p.quiet(); assert.equal(p.me.equipped.pet, 680);
  const gems = p.me.gems; for (let i = 0; i < 5; i++) p.send({ t: 'use', item: 840 }); await p.quiet(); assert.equal(p.has(840), 0); assert.ok(p.me.gems >= gems + 45);
  await p.opens({ t: 'menu', what: 'event' });
  assert.ok(!now || (ITEMS[now.hat].event && ITEMS[now.pet].event && ITEMS[now.gift]));
  if (now) { await p.pressed('get:pet'); await p.pressed('get:hat'); assert.equal(p.has(now.pet) + p.has(now.hat), 0); }
  if (now?.id === 'winter') { await p.pressed('get:tokens'); await p.pressed('get:tokens'); assert.equal(p.me.tokens, 3); }
  await p.close();
});

test('mannequins and magnets give back exactly what went in', async () => {
  const o = await rich('Tailor', 'ATELIER', { [MANNEQUIN]: 1, [COLLECTOR]: 1, [WORLD_LOCK]: 1, 601: 1 }), [x, y] = await place(o, MANNEQUIN), t = await join('Looker', 'ATELIER');
  await o.opens({ t: 'wrench', x, y }); await o.pressed('on:601'); assert.equal(o.has(601), 0); assert.deepEqual(t.tiles[`${x},${y}`], { k: 'mannequin', wear: { hat: 601 } });
  await t.opens({ t: 'wrench', x, y }); await t.pressed('off:601'); assert.equal(t.has(601), 0); await o.pressed('off:601'); await o.quiet(); assert.equal(o.has(601), 1);
  const [mx, my] = await place(o, COLLECTOR); await o.opens({ t: 'wrench', x: mx, y: my }); await o.pressed(`pick:${DIRT}`); await o.pressed('');
  t.send({ t: 'drop', item: DIRT, count: 7 }); await t.close(); await sleep(400); const mine = o.has(DIRT); // nobody owns this world yet, so the magnet rests
  assert.equal(o.log.filter((m) => m.t === 'drop_despawn').length, 0); await place(o, WORLD_LOCK); o.send({ t: 'drop', item: DIRT, count: 10 }); await sleep(3400);
  await o.opens({ t: 'wrench', x: mx, y: my }); if (/Take everything/.test(o.labels())) await o.pressed('take'); assert.ok(o.has(DIRT) >= mine && o.has(DIRT) <= mine + 7, String(o.has(DIRT))); await o.close();
});

test('makeovers are for owners, and ask first', async () => {
  const p = await rich('Painter', 'DUNES', { 807: 1, [WORLD_LOCK]: 1 }); p.send({ t: 'use', item: 807 }); await p.quiet(); assert.ok(saw(p, /Only the world owner/));
  await place(p, WORLD_LOCK); await p.opens({ t: 'use', item: 807 }); assert.equal(p.has(807), 1); await p.pressed('ok'); assert.equal(p.has(807), 0); const bulk = await p.wait('blockbulk'); assert.ok(bulk.cells.length > 100 && bulk.cells.every((c) => [8, 15, 30].includes(c[2]))); await p.close();
});

// an admin, so that /mob works
async function keeper(name, world, items) {
  await (await join(name)).close(); await sleep(60);
  const file = path.join(server.dir, 'players', name.toLowerCase() + '.json'), saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  Object.assign(saved.inventory, items); saved.role = 'admin'; fs.writeFileSync(file, JSON.stringify(saved)); return join(name, world);
}
const mobsOf = (p) => { const all = new Map(); for (const m of p.log) { if (m.t === 'init') all.clear(); if (m.t === 'mob') all.set(m.id, { ...m }); if (m.t === 'mobgone') all.delete(m.id); if (m.t === 'mobs') for (const [id, x, y] of m.m) if (all.has(id)) Object.assign(all.get(id), { x, y }); } return all; };

test('monsters: only a fair swing counts, and the loot is real', async () => {
  const a = await keeper('Hunter', 'CAVES', { 640: 1 }), far = await join('Faraway', 'OTHERCAVE');
  assert.match((await far.chat('/mob slime')).text, /No permission/);
  assert.match((await a.chat('/mob slime')).text, /appears/); const id = [...mobsOf(a)].find(([, m]) => m.k === 'slime')[0], hits = () => a.log.filter((m) => m.t === 'mobhit' && m.id === id).length;
  far.send({ t: 'strike', mob: id }); await far.quiet(); assert.equal(hits(), 0); // from another world
  for (let i = 0; i < 6; i++) a.send({ t: 'strike', mob: id }); await a.quiet(); assert.ok(hits() <= 1, 'one swing at a time');
  a.send({ t: 'equip', item: 640 }); const xp = a.me.xp;
  for (let i = 0; i < 40 && mobsOf(a).has(id); i++) { a.send({ t: 'strike', mob: id }); await sleep(420); }
  assert.ok(a.log.some((m) => m.t === 'mobgone' && m.id === id && m.dead)); await a.quiet(); assert.ok(a.me.xp > xp); assert.ok(a.log.some((m) => m.t === 'drop_spawn' && m.e.kind === 'gem'));
  const n = hits(); a.send({ t: 'strike', mob: id }); a.send({ t: 'strike', mob: 'x' }); await a.quiet(); assert.equal(hits(), n);
  await a.close(); await far.close();
});

test('monsters hurt, knock out and leave you your things', async () => {
  const a = await keeper('Victim', 'LAIR', {}); const gems = a.me.gems; for (let i = 0; i < 6; i++) await a.chat('/mob bones');
  const first = await a.wait((m) => m.t === 'vital' && m.hp < 100, 0, 8000); assert.ok(first.hp >= 75);
  await a.wait((m) => m.t === 'vital' && m.died, 0, 15000); await a.quiet(); assert.ok(saw(a, /knocked out by a Rattlebones/)); assert.equal(a.me.gems, gems); assert.equal(a.has(DIRT), 50);
  const v = a.log.filter((m) => m.t === 'vital'); for (let i = 1; i < v.length; i++) assert.ok(v[i].hp <= 100); await a.close();
});

test('owners keep monsters out, and the Slime King needs them on', async () => {
  const o = await keeper('Peaceful', 'GARDEN', { 855: 2, [WORLD_LOCK]: 1 }); await o.chat('/mob slime'); assert.equal(mobsOf(o).size > 0, true);
  const [x, y] = await place(o, WORLD_LOCK); await o.quiet(400); assert.equal(mobsOf(o).size, 0);
  o.send({ t: 'use', item: 855 }); await o.quiet(); assert.equal(o.has(855), 2); assert.ok(saw(o, /Turn monsters on/));
  await o.opens({ t: 'wrench', x, y }); await o.pressed('ok', { monsters: true, level: 1, bpm: 100 });
  o.send({ t: 'use', item: 855 }); await o.quiet(); assert.equal(o.has(855), 1); assert.ok([...mobsOf(o).values()].some((m) => m.k === 'king'));
  o.send({ t: 'use', item: 855 }); await o.quiet(); assert.equal(o.has(855), 1, 'one king at a time'); await o.close();
  const n = await rich('Prankster', 'START', { 855: 1 }); n.send({ t: 'use', item: 855 }); await n.quiet(); assert.equal(n.has(855), 1); assert.ok(saw(n, /Not here/)); await n.close();
});

test('jobs: a kit per patient, pay only for a finished job, and no walking away', async () => {
  const d = await rich('Medic', 'WARD', { [CLINIC]: 1, [STOVE]: 1, 856: 3 }), [x, y] = await place(d, CLINIC); let gems = d.me.gems;
  await d.opens({ t: 'interact', x, y }); await d.pressed('fix'); await d.quiet(); assert.equal(d.has(856), 3); // not an answer to this dialog
  let won = 0; for (let k = 0; k < 3 && !won; k++) {
    await d.opens({ t: 'interact', x, y }); await d.pressed('ok'); await d.quiet(); assert.equal(d.has(856), 2 - k);
    if (!k) { await d.pressed('fix'); await d.pressed('win'); await d.quiet(); assert.equal(d.me.gems, gems); }
    if (!d.dialog) { await d.opens({ t: 'interact', x, y }); await d.pressed('ok'); }
    for (let i = 0; i < 80 && d.dialog && !/All better|Not this time/.test(d.dialog.title); i++) {
      const s = d.labels(), step = /Bleeding/.test(s) ? 'stitch' : /can’t see|hard to see/.test(s) ? 'sponge' : /🟥🟥🟥/.test(s) ? 'pill' : /Now close up/.test(s) ? 'stitch' : /Awake|for 1 more/.test(s) ? 'sleep' : /"fix"/.test(s) ? 'fix' : 'cut';
      await d.pressed(step);
    }
    won = /All better/.test(d.dialog?.title) ? 1 : 0; if (d.dialog) await d.pressed('');
    if (d.has(856) === 0) break;
  }
  if (won) { await d.quiet(); assert.ok(d.me.gems >= gems + 60); }
  const [sx, sy] = await place(d, STOVE); gems = d.me.gems; await d.opens({ t: 'interact', x: sx, y: sy }); await d.pressed('ok');
  const names = { Chop: 'chop', Stir: 'stir', Fry: 'fry', Bake: 'bake', Season: 'salt', Pour: 'pour' }, steps = d.dialog.rows.filter((r) => /^\d\./.test(r.text || '')).map((r) => names[r.text.split(' ').pop()]); assert.ok(steps.length >= 3);
  await d.pressed('ok'); assert.doesNotMatch(d.labels(), new RegExp(`1\\. `)); for (const s of steps) await d.pressed(s); await d.quiet(); assert.match(d.dialog.title, /Delicious/); assert.ok(d.me.gems >= gems + 40); await d.close();
});

test('event gifts land where the player can get to them', async () => {
  const { makeEvents } = await import('../server/features/events.js'), { World } = await import('../server/world.js'); const { land } = makeEvents({});
  for (const name of ['START', 'ALPHA', 'HILLS', 'ZED']) { const w = new World(name); for (let i = 0; i < 100; i++) { const s = land(w, w.spawn.x, w.spawn.y); assert.ok(s, name); assert.ok(!w.get(s[0], s[1])); assert.ok(Math.abs(s[1] - w.spawn.y) <= 6); } }
  // a gift never lands on a ledge four tiles up
  const w = new World('LEDGE'); w.fg.fill(0); for (let x = 0; x < 100; x++) w.fg[x + 3000] = 3; for (let x = 52; x < 56; x++) w.fg[x + 2500] = 3;
  for (let i = 0; i < 300; i++) assert.equal(land(w, 50.5, 30)[1], 29);
});

test('an area lock is set up with the wrench, by its owner only', async () => {
  const o = await rich('Lockwood', 'PLOTS', { [SMALL_LOCK]: 1 }), t = await join('Nosy', 'PLOTS'), [x, y] = await place(o, SMALL_LOCK);
  const tries = async (p, tx, ty) => { const from = p.log.length; p.send({ t: 'place', x: tx, y: ty, item: DIRT, layer: 'fg' }); await p.quiet(); return p.log.slice(from).some((m) => m.t === 'block' && m.x === tx && m.y === ty); };
  const [ax, ay] = spot(o); assert.equal(await tries(t, ax, ay), false);
  await t.opens({ t: 'wrench', x, y }); assert.ok(!t.dialog.ok); await t.pressed('ok', { public: true, air: true }); assert.equal(await tries(t, ax, ay), false);
  await o.opens({ t: 'wrench', x, y }); assert.match(o.labels(), /5 by 5/); await o.pressed('ok', { public: false, air: true });
  assert.equal(await tries(o, ax, ay), true); // empty space is open to all, but what the owner built stays protected
  const from = t.log.length; for (let i = 0; i < 8; i++) { t.send({ t: 'hit', x: ax, y: ay, layer: 'fg' }); await sleep(190); } assert.ok(!t.log.slice(from).some((m) => m.t === 'block'));
  const [bx, by] = spot(o); assert.equal(await tries(t, bx, by), true);
  await o.opens({ t: 'wrench', x, y }); await o.pressed('add:Nosy', { public: false, air: false }); assert.deepEqual(t.log.findLast((m) => m.t === 'lock_update').lock.access, ['Nosy']);
  const [cx, cy] = spot(o); assert.equal(await tries(t, cx, cy), true); await o.close(); await t.close();
});

test('doors inside an area lock keep strangers out until they get access', async () => {
  const o = await rich('Porter', 'PORCH', { [HUGE_LOCK]: 1, [DOOR]: 1, [SIGN]: 1 }), t = await join('Visitor', 'PORCH'), [lx, ly] = await place(o, HUGE_LOCK), [x, y] = await place(o, DOOR), [sx, sy] = await place(o, SIGN);
  let from = t.log.length; t.send({ t: 'wrench', x, y }); await t.quiet(); assert.ok(!t.dialog); assert.match(JSON.stringify(t.log.slice(from)), /with access/);
  await o.opens({ t: 'wrench', x, y }); const id = o.dialog.id; await o.pressed('ok', { target: 'PARLOUR', label: 'A', locked: true });
  t.press('ok', { target: 'EVIL' }, id); await t.quiet(); assert.equal(t.log.findLast((m) => m.t === 'doordata').door.target, 'PARLOUR');
  from = t.log.length; t.send({ t: 'interact', x, y }); await t.quiet(); assert.ok(!t.log.slice(from).some((m) => m.t === 'init')); assert.ok(saw(t, /That door is locked/));
  await o.opens({ t: 'wrench', x: sx, y: sy }); await o.pressed('ok', { text: 'Hello\nthere' }); await sleep(600);
  assert.equal((await t.ask({ t: 'wrench', x: sx, y: sy }, 'signtext')).text, 'Hello\nthere'); assert.ok(!t.dialog);
  await o.opens({ t: 'wrench', x: lx, y: ly }); await o.pressed('add:Visitor', {}); await sleep(600);
  assert.equal((await t.ask({ t: 'interact', x, y }, 'init')).world.name, 'PARLOUR'); await o.close(); await t.close();
});

test('a door in another world leads only to doors that allow it', async () => {
  const o = await rich('Hostess', 'MANOR', { [WORLD_LOCK]: 1, [PORTAL]: 1 }); await place(o, WORLD_LOCK); const [x, y] = await place(o, PORTAL);
  const save = async (f) => { await o.opens({ t: 'wrench', x, y }); await o.pressed('ok', { target: '', label: 'HALL', ...f }); };
  const t = await rich('Caller', 'STREET', { [DOOR]: 1 }), [dx, dy] = await place(t, DOOR); await t.opens({ t: 'wrench', x: dx, y: dy }); await t.pressed('ok', { target: 'manor:hall' });
  const enter = async () => { if (t.world.name !== 'STREET') await t.ask({ t: 'enter', world: 'STREET' }, 'init'); await sleep(500); const from = t.log.length; t.send({ t: 'interact', x: dx, y: dy }); await t.wait('init', from); await t.quiet(); return t.log.slice(from).some((m) => m.t === 'teleport' && Math.floor(m.pos[0]) === x); };
  await save({}); assert.equal(await enter(), false); await save({ outside: true, locked: true }); assert.equal(await enter(), false); await save({ outside: true }); assert.equal(await enter(), true); await o.close(); await t.close();
});

test('a pickaxe digs ore and ground fast, and leaves the strength of other blocks alone', async () => {
  const p = await rich('Roller', 'CASINO', { [DICE]: 1, 101: 1, 504: 1 }); p.send({ t: 'equip', item: 504 }); await p.quiet(); assert.equal(p.log.findLast((m) => m.t === 'me').profile.equipped.tool, 504);
  const hit = async ([x, y]) => { const from = p.log.length; p.send({ t: 'hit', x, y, layer: 'fg' }); await p.quiet(); return p.log.slice(from); };
  const dice = await place(p, DICE), ore = await place(p, 101), wood = await place(p, PLANKS), dirt = await place(p, DIRT);
  const rolled = await hit(dice); assert.ok(rolled.some((m) => m.t === 'dice')); assert.ok(!rolled.some((m) => m.t === 'block'), 'the dice stays'); assert.equal(rolled.find((m) => m.t === 'crack').hits, 1);
  await sleep(200); assert.equal((await hit(wood)).find((m) => m.t === 'crack').hits, 1);
  for (const at of [ore, dirt]) for (const gone of [false, true]) { await sleep(200); assert.equal((await hit(at)).some((m) => m.t === 'block' && m.type === 0), gone, 'two hits, never one'); }
  await p.close();
});

test('machines are switched and shared with the wrench', async () => {
  const o = await rich('Mechanic', 'WORKSHOP', { [WORLD_LOCK]: 1, [WEATHER_RAIN]: 1, [JAMMER]: 1, [DICE]: 1, [BULLETIN]: 1, [CHICKEN]: 1 }), t = await join('Tinker', 'WORKSHOP'); await place(o, WORLD_LOCK);
  const meta = () => o.log.findLast((m) => m.t === 'worldmeta').meta, set = async ([x, y], f, b = 'ok') => { await o.opens({ t: 'wrench', x, y }); await o.pressed(b, f); await sleep(300); };
  const rain = await place(o, WEATHER_RAIN), jam = await place(o, JAMMER), dice = await place(o, DICE), board = await place(o, BULLETIN), coop = await place(o, CHICKEN);
  t.send({ t: 'wrench', x: rain[0], y: rain[1] }); await t.quiet(); assert.ok(!t.dialog); assert.ok(saw(t, /Rain: off/));
  await set(rain, { on: true }); assert.equal(meta().weather, 'rain'); await set(rain, { on: false }); assert.equal(meta().weather, null); await set(jam, { on: true }); assert.equal(meta().jammed, true);
  await set(dice, { only: true }); let from = t.log.length; t.send({ t: 'hit', x: dice[0], y: dice[1], layer: 'fg' }); await t.quiet(); assert.ok(!t.log.slice(from).some((m) => m.t === 'dice'));
  await set(board, {}, 'only'); await t.opens({ t: 'wrench', x: board[0], y: board[1] }); assert.ok(!t.dialog.ok); await t.pressed('ok', { text: 'spam' }); assert.ok(saw(t, /can post here/));
  await t.chat('/respawn').catch(() => {}); t.send({ t: 'wrench', x: coop[0], y: coop[1] }); await t.quiet(); assert.ok(!t.dialog); await set(coop, { open: true }); await t.opens({ t: 'wrench', x: coop[0], y: coop[1] }); assert.doesNotMatch(t.labels(), /Let anyone/);
  await o.close(); await t.close();
});
