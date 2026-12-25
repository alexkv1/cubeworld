// Trading, machines, locks and the other features in server/features/, including
// the ways someone might try to cheat with them.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, Player, sleep } from './harness.js';
import { VENDING, STORAGE, DISPLAY, PASSDOOR, MAILBOX, DICE, DONATION } from '../shared/blocks.js';
import { WORLD_LOCK, DIAMOND_LOCK, FIREWORK, ROD, WORM, BASE_SLOTS } from '../shared/items.js';
import { SPLICES } from '../shared/recipes.js';

const server = makeServer(40001 + (process.pid % 10000)), DIRT = 2, PLANKS = 6;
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
  const all = Object.values(SPLICES); assert.ok(all.length >= 121); assert.equal(new Set(all).size, all.length);
});
