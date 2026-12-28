// What happens in the wilderness: ore, the Furnace, fallen stars, and locks that suit a base.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, Player, sleep } from './harness.js';
import { getBlockDef, isOre, SMALL_LOCK, FURNACE, ORE } from '../shared/blocks.js';
import { getItem, IRON_BAR, GOLD_BAR, IRON_SWORD, STAR_SHARD, STAR_SWORD, DIAMOND_SWORD, SUPER_SPRAY } from '../shared/items.js';
import { MOBS, attackPower } from '../shared/mobs.js';
import { DAY_MS } from '../shared/wild.js';
import { makeMobs } from '../server/features/mobs.js';
import { CRAFTING, SMELTING } from '../shared/recipes.js';
import { wayOut } from '../shared/goals.js';
import { gemDrop } from '../shared/rewards.js';

const ADMIN = 'wilderness-admin';
const server = makeServer({ ADMIN_CODE: ADMIN });
before(() => server.start());
after(() => server.end());
process.env.WORLDS_DIR = process.env.DATA_DIR = fs.mkdtempSync('/tmp/cw-wild-');
const { surfaceAt, OpenWorld } = await import('../server/openworld.js');
after(() => fs.rmSync(process.env.WORLDS_DIR, { recursive: true, force: true }));

const land = new OpenWorld();
const file = (name) => path.join(server.dir, 'players', name.toLowerCase() + '.json');
async function settler(name, x, items = {}) {
  const first = await Player.join(server, name); await first.close(); await sleep(60);
  const p = JSON.parse(fs.readFileSync(file(name))); Object.assign(p.inventory, items); p.openAt = [x + 0.5, surfaceAt(x) - 0.001];
  fs.writeFileSync(file(name), JSON.stringify(p)); return Player.join(server, name, 'OPENWORLD');
}
const bare = (id) => !id || getBlockDef(id).clings; // flowers don't count
function flatNear(from) {
  const ok = (x, y) => { land.loadAround(x, 1, () => {}); return surfaceAt(x) === y && [1, 2, 3, 4, 5, 6].every((up) => !land.get(x, y - up) && bare(land.get(x, y - up, 'bg'))) && !land.trees.some((t) => t.x === x); };
  for (let x = from; ; x++) if (Array.from({ length: 9 }, (_, i) => ok(x - 4 + i, surfaceAt(x))).every(Boolean)) return x;
}
async function put(p, x, y, item) { p.send({ t: 'place', x, y, item, layer: 'fg' }); await p.quiet(120); }
async function wrench(p, x, y) { const from = p.log.length; p.send({ t: 'wrench', x, y }); return p.wait((m) => m.t === 'dialog', from); }
async function press(p, d, button, fields = {}) { const from = p.log.length; p.send({ t: 'dialog', id: d.id, button, fields }); await p.quiet(120); return p.log.slice(from).filter((m) => m.t === 'dialog').at(-1); }

test('every forged thing can be made, and each needs more than the last', () => {
  for (const r of SMELTING) { assert.ok(getItem(r.output[0])); for (const [id, n] of r.inputs) assert.ok(getItem(id) && n > 0); }
  assert.ok(attackPower({ hand: STAR_SWORD }, getItem) > attackPower({ hand: DIAMOND_SWORD }, getItem));
  assert.ok(attackPower({ hand: DIAMOND_SWORD }, getItem) > attackPower({ hand: IRON_SWORD }, getItem));
});

test('the Furnace takes ore and gives bars, and nothing for free', async () => {
  const x = flatNear(500), y = surfaceAt(x) - 1, p = await settler('Smith', x, { [FURNACE]: 1, [ORE.iron]: 11, [ORE.coal]: 5, 6: 4 });
  await put(p, x + 1, y, FURNACE); let d = await wrench(p, x + 1, y); assert.equal(d.key, 'furnace');
  d = await press(p, d, 'times:5'); d = await press(p, d, 'make:0');
  assert.equal(p.me.inventory[IRON_BAR], 5); assert.equal(p.me.inventory[ORE.iron], 1); assert.equal(p.me.inventory[ORE.coal] || 0, 0);
  const old = d; d = await press(p, d, 'make:0'); assert.equal(p.me.inventory[IRON_BAR], 5, 'not without ore');
  await press(p, old, 'make:0'); assert.equal(p.me.inventory[IRON_BAR], 5, 'an old dialog does nothing');
  d = await wrench(p, x + 1, y); for (const bad of ['make:4', 'make:99', 'make:-1', 'make:x', 'times:1000', 'tab:none']) { await press(p, d, bad); d = await wrench(p, x + 1, y); }
  assert.equal(p.me.inventory[IRON_BAR], 5); assert.ok(!p.me.inventory[IRON_SWORD]); assert.equal(p.me.stats?.smelt ?? 5, 5);
  await p.close();
});

test('a Diamond Pickaxe takes 10 sapphires, and gems can’t buy one', async () => {
  const x = flatNear(500), y = surfaceAt(x) - 1, p = await settler('Jeweller', x, { [FURNACE]: 1, [GOLD_BAR]: 24, [ORE.diamond]: 60 }), make = `make:${SMELTING.findIndex((r) => r.output[0] === 504)}`;
  await p.chat(`/admin ${ADMIN}`); await p.chat('/grant Jeweller 9000');
  assert.ok(p.me.gems >= 9000); for (const item of [501, 502, 503, 504]) { p.send({ t: 'buy', item, qty: 1 }); await p.quiet(); assert.equal(p.has(item), 0); }
  const forge = async () => press(p, await press(p, await wrench(p, x + 1, y), 'tab:gear'), make);
  await put(p, x + 1, y, FURNACE); await forge(); assert.equal(p.has(504), 0, 'not with diamonds alone');
  await p.chat(`/give Jeweller ${ORE.sapphire} 9`); await p.quiet(); await forge(); assert.equal(p.has(504), 0, 'nor with 9 sapphires');
  await p.chat(`/give Jeweller ${ORE.sapphire} 1`); await p.quiet(); assert.equal(p.has(ORE.sapphire), 10);
  await forge(); assert.equal(p.has(504), 1); assert.equal(p.has(ORE.sapphire), 0); assert.equal(p.has(ORE.diamond), 36);
  await p.close();
});

test('a star falls for everybody, nobody can lock it away, and helpers share it', async () => {
  const x = flatNear(700), a = await settler('Gazer', x, { [SMALL_LOCK]: 1 }), b = await settler('Friend', x);
  assert.match((await b.chat('/star')).text, /No permission/);
  a.send({ t: 'chat', text: `/admin ${ADMIN}` }); await a.quiet(150);
  let from = b.log.length; a.send({ t: 'chat', text: '/star' });
  const at = (await b.wait((m) => m.t === 'star' && m.at !== null, from)).at; assert.ok(Math.abs(at - x) > 45 && Math.abs(at - x) < 135);
  const late = await Player.join(server, 'Late', 'OPENWORLD'); assert.equal(late.log.find((m) => m.t === 'star').at, at, 'told on arrival');
  // go there and break it
  const gx = Math.floor(at), side = 1; await a.close(); await sleep(80);
  const p = JSON.parse(fs.readFileSync(file('Gazer'))); p.openAt = [gx + side + 0.5, surfaceAt(gx + side) - 0.001]; p.equipped.hand = 647; p.inventory[647] = 1; fs.writeFileSync(file('Gazer'), JSON.stringify(p));
  const g = await Player.join(server, 'Gazer', 'OPENWORLD'); const star = (await g.wait((m) => m.t === 'col' && m.mobs.some((k) => k.k === 'star'), 0)).mobs.find((k) => k.k === 'star');
  assert.ok(star.max >= MOBS.star.hp); from = g.log.length;
  await put(g, gx + side, surfaceAt(gx + side) - 1, SMALL_LOCK); assert.ok(!g.log.slice(from).some((m) => m.t === 'lock_add'));
  for (let i = 0; i < 60 && !g.log.some((m) => m.t === 'mobgone' && m.id === star.id); i++) { g.send({ t: 'strike', mob: star.id }); await sleep(420); }
  assert.ok(g.log.some((m) => m.t === 'mobgone' && m.id === star.id && m.dead)); await g.quiet(200);
  assert.ok(g.me.inventory[STAR_SHARD] >= 1); assert.equal(late.me.inventory[STAR_SHARD] || 0, 0, 'only those who helped');
  await late.wait((m) => m.t === 'star' && m.at === null, 0);
  for (const q of [g, b, late]) await q.close();
});

test('locks: a name, no monsters inside, and the same people at every lock', async () => {
  const x = flatNear(1300), y = surfaceAt(x) - 1, far = flatNear(x + 40), o = await settler('Baser', x, { [SMALL_LOCK]: 2, 3: 3 });
  await put(o, x + 1, y, SMALL_LOCK); await o.close(); await sleep(80);
  const p = JSON.parse(fs.readFileSync(file('Baser'))); p.openAt = [far + 0.5, surfaceAt(far) - 0.001]; fs.writeFileSync(file('Baser'), JSON.stringify(p));
  const q = await Player.join(server, 'Baser', 'OPENWORLD'), pal = await settler('Pal', far); await put(q, far + 1, surfaceAt(far) - 1, SMALL_LOCK);
  let d = await wrench(q, far + 1, surfaceAt(far) - 1); d = await press(q, d, 'add:Pal', { title: 'Sunny Hill', calm: true }); const from = q.log.length; await press(q, d, 'share', { title: 'Sunny Hill', calm: true });
  const got = q.log.slice(from).filter((m) => m.t === 'lock_update').map((m) => m.lock);
  assert.ok(got.some((l) => l.x === far + 1 && l.title === 'Sunny Hill' && l.calm)); assert.ok(q.log.slice(from).some((m) => m.t === 'system' && /1 other lock/.test(m.text)));
  await put(q, far - 2, surfaceAt(far) - 1, 3); // so that it can only appear inside
  await q.chat(`/admin ${ADMIN}`); const before = q.log.length; q.send({ t: 'chat', text: '/mob slime' }); await q.quiet(400);
  const born = q.log.find((m, i) => i >= before && m.t === 'mob' && m.k === 'slime' && Math.abs(m.x - far) < 3); assert.ok(born && q.log.some((m) => m.t === 'mobgone' && m.id === born.id), 'no monster stays inside');
  await q.close(); await pal.close();
});

test('monsters neither appear in the lobby nor walk into it', () => {
  const x = 62.5, room = { members: new Set(), nearby: () => room.members, audience: () => [], markDirty() {} }, lobby = { x0: -60, y0: 0, x1: 60, y1: 112 };
  const world = room.world = { open: true, name: 'T', lobby, meta: {}, locks: [], spawn: { x: 0.5, y: 52 }, minX: -1e6, maxX: 1e6, h: 160, surfaceAt: () => 52, isEarth: () => true, get: (_, y, l) => (l === 'bg' ? 3 : y > 78 && y < 88 ? 0 : 3) };
  const ws = { player: { pos: [x, 88] }, profile: { xp: 1e6, equipped: {} }, roomRef: room, safeUntil: Infinity }; room.members.add(ws);
  const g = { rooms: new Map([['T', room]]), broadcast() {}, send() {}, tellRoom() {}, levelFor: () => 50 }, mobs = makeMobs(g); let seen = 0;
  for (let t = Date.now(), i = 0; i < 1500; i++) { if (i === 500) ws.player.pos = [55, 88]; mobs.tick(t += 100); for (const m of room.mobs?.values() || []) { seen++; assert.ok(m.x > 61, `${m.kind} at ${m.x}`); } }
  assert.ok(seen > 50); assert.equal(world.lobby, lobby);
});
test('new players meet few monsters near the door, and none right after a knock-out', () => {
  const run = (xp, x, quiet = 0) => {
    // one long cave, 30 deep, with a natural wall
    const world = { open: true, name: 'T', meta: {}, locks: [], spawn: { x: 0.5, y: 52 }, minX: -1e6, maxX: 1e6, h: 160, surfaceAt: () => 52, get: (_, y, l) => (l === 'bg' ? 3 : y > 78 && y < 88 ? 0 : 3) };
    const ws = { player: { pos: [x, 86], id: 1 }, profile: { xp, equipped: {} }, quietUntil: quiet }, room = { world, members: new Set([ws]), nearby: () => new Set([ws]), audience: () => [ws] };
    const g = { rooms: new Map([['T', room]]), broadcast() {}, send() {}, tellRoom() {}, levelFor: (xp) => Math.floor(Math.sqrt(xp / 40)) + 1 }, mobs = makeMobs(g); let most = 0;
    for (let t = Date.now(), i = 0; i < 60; i++) { ws.player.pos = [x, 86]; ws.safeUntil = Infinity; mobs.tick(t += 2300); most = Math.max(most, room.mobs ? room.mobs.size : 0); }
    return most;
  };
  assert.equal(run(0, 40), 2); assert.equal(run(0, 40, Infinity), 0);
  assert.ok(run(5000, 40) > 2); assert.ok(run(0, 2000) > 2, 'far away it is dangerous for all');
});

test('glooms roam far from the door at night, and burn up in the morning', () => {
  const run = (x) => {
    const world = { open: true, name: 'T', meta: {}, locks: [], spawn: { x: 0.5, y: 52 }, minX: -1e6, maxX: 1e6, h: 160, surfaceAt: () => 52, get: (_, y, l) => (l === 'bg' || y < 52 ? 0 : 3) };
    const ws = { player: { pos: [x, 52], id: 1 }, profile: { xp: 9000, equipped: {} } }, room = { world, members: new Set([ws]), nearby: () => new Set([ws]), audience: () => [ws] };
    const g = { rooms: new Map([['T', room]]), broadcast() {}, send() {}, tellRoom() {}, levelFor: () => 16 }, mobs = makeMobs(g), kinds = new Set();
    const tick = (t) => { ws.safeUntil = Infinity; mobs.tick(t); for (const m of room.mobs?.values() || []) kinds.add(m.kind); };
    // midnight of a day to come, so that the clock only runs forward
    const day = (Math.floor(Date.now() / DAY_MS) + 1) * DAY_MS; for (let i = 0; i < 80; i++) tick(day + DAY_MS * 0.7 + i * 2300);
    const levels = [...room.mobs.values()].map((m) => m.lv); for (let i = 0; i < 60; i++) tick(day + DAY_MS * 1.1 + i * 1100);
    return { kinds, levels, dark: [...room.mobs.values()].filter((m) => m.dark).length };
  };
  const far = run(600), home = Array.from({ length: 5 }, () => run(200)); // one night in 26 has no slime by chance
  assert.ok(far.kinds.has('gloom') && far.levels.every((l) => l >= 2), 'one more than by day'); assert.equal(far.dark, 0);
  assert.ok(!home.some((h) => h.kinds.has('gloom'))); assert.ok(home.some((h) => h.kinds.has('slime'))); assert.ok(home.every((h) => h.dark === 0));
});

test('what drops floats where it is, in the wilderness as in your own world, also when the ground is dug away', async () => {
  for (const world of ['OPENWORLD', 'FLOATS']) {
    const x = flatNear(200), p = await settler(`Floater${world.length}`, x, { [ORE.coal]: 9 }); if (world !== 'OPENWORLD') await p.ask({ t: 'enter', world }, (m) => m.t === 'init' && m.world.name === world);
    await p.chat(`/admin ${ADMIN}`); const at = p.pos[0] + 3 | 0, y = Math.floor(p.pos[1] - 0.5), lying = new Map();
    const read = (list) => { for (const m of list) { if (m.t === 'drop_spawn') { assert.ok(!('from' in m.e)); lying.set(m.e.id, m.e); } if (m.t === 'drop_despawn' || m.t === 'drop_pickup') lying.delete(m.id); } };
    const dig = async (yy) => { const from = p.log.length; for (let i = 0; i < 30 && !p.log.slice(from).some((m) => m.t === 'block' && m.x === at && m.y === yy && m.type === 0); i++) { p.send({ t: 'hit', x: at, y: yy, layer: 'fg' }); await sleep(200); } await p.quiet(100); read(p.log.slice(from)); };
    await put(p, at, y, ORE.coal); await put(p, at, y - 1, ORE.coal);
    for (let i = 0; i < 6 && ![...lying.values()].some((e) => Math.floor(e.y) === y - 2); i++) { await put(p, at, y - 2, ORE.coal); await dig(y - 2); }
    const up = [...lying.values()].filter((e) => Math.floor(e.y) === y - 2); assert.ok(up.length, 'something dropped');
    await dig(y - 1); await dig(y); for (const e of up) assert.equal(lying.get(e.id), e, 'still up there'); await p.close();
  }
});

test('a new player is led from the first log to a locked base, and gear goes on by itself', async () => {
  const x = flatNear(260), y = surfaceAt(x) - 1;
  const p = await settler('Goals', x, { 5: 10, 6: 130, 3: 170, [ORE.coal]: 50, [ORE.iron]: 40, [SMALL_LOCK]: 1, 1027: 2, 1031: 1, [SUPER_SPRAY]: 1 });
  const me = () => p.log.filter((m) => m.t === 'me').at(-1), craft = (id) => CRAFTING.findIndex((r) => r.output[0] === id);
  const make = async (id) => { p.send({ t: 'craft', index: craft(id) }); await p.quiet(120); };
  await make(501); assert.equal(me().goal.at, 4, 'out of the lobby, wood, a pickaxe, stone and coal are done'); assert.equal(me().profile.equipped.tool, 501);
  await make(502); assert.equal(me().profile.equipped.tool, 502, 'the better pickaxe is in use');
  await make(501); assert.equal(me().profile.equipped.tool, 502, 'a worse one is not');
  await make(FURNACE); assert.equal(me().goal.at, 5);
  await put(p, x + 1, y, FURNACE); let d = await wrench(p, x + 1, y);
  const i = (id) => SMELTING.findIndex((r) => r.output[0] === id);
  for (let n = 0; n < 8; n++) d = await press(p, d, `make:${i(IRON_BAR)}`);
  d = await press(p, d, 'tab:gear'); d = await press(p, d, `make:${i(IRON_SWORD)}`);
  assert.equal(me().goal.at, 6); assert.equal(me().profile.equipped.hand, IRON_SWORD);
  p.send({ t: 'dialog', id: d.id, button: '', fields: {} }); await p.quiet(60);
  const tree = (t) => p.log.filter((m) => m.t === t).at(-1), at = { x: x - 1, y };
  p.send({ t: 'plant', ...at, seed: 1027 }); await p.quiet(); p.send({ t: 'plant', ...at, seed: 1031 }); await p.quiet(); assert.equal(me().goal.at, 7, 'mixed two seeds');
  assert.equal(tree('tree_update').blockId, 32); assert.ok(tree('tree_update').left > 170 && tree('tree_update').left < 190, 'says how long it takes');
  p.send({ t: 'use', item: SUPER_SPRAY, ...at }); await p.quiet(); p.send({ t: 'harvest', id: tree('tree_spawn').id }); await p.quiet(); assert.equal(me().goal.at, 8);
  assert.deepEqual(p.log.filter((m) => m.t === 'grown').map((m) => m.ids), [[], [32]]); assert.ok(p.log.some((m) => m.t === 'system' && /seed book: Purple Wool! \+20 gems/.test(m.text)));
  await put(p, x - 2, y, SMALL_LOCK); assert.equal(me().goal.at, 9); assert.deepEqual(me().goal.have, [Math.min(2000, me().profile.gems), 2000]);
  await p.close(); await sleep(300); let saved = JSON.parse(fs.readFileSync(file('Goals'))); assert.equal(saved.step, 9); assert.deepEqual(saved.grown, [32]);
  fs.writeFileSync(file('Goals'), JSON.stringify({ ...saved, worlds: ['HOME1'] })); const q = await Player.join(server, 'Goals', 'OPENWORLD');
  assert.equal(q.log.filter((m) => m.t === 'me').at(-1).goal, null, 'all done'); await q.close();
});

test('a growing tree can be taken out by who planted it, and gives nothing', async () => {
  const x = flatNear(420), y = surfaceAt(x) - 1, a = await settler('Planter', x, { 1027: 2 }), b = await settler('Passer', x);
  a.send({ t: 'plant', x: x + 2, y, seed: 1027 }); const { id } = await a.wait('tree_spawn'); await b.quiet();
  const hit = async (p, n) => { for (let i = 0; i < n; i++) { p.send({ t: 'hit', x: x + 2, y, layer: 'fg' }); await sleep(190); } await p.quiet(); };
  const gone = () => a.log.some((m) => m.t === 'tree_remove' && m.id === id);
  await hit(b, 13); assert.ok(!gone(), 'not by a passer-by'); assert.ok(b.log.some((m) => m.t === 'system' && /Planter planted this tree/.test(m.text)));
  await hit(a, 10); assert.ok(!gone(), 'not by accident'); await hit(a, 3); assert.ok(gone());
  assert.ok(!a.log.some((m) => m.t === 'drop_spawn' && m.e.item === 1027)); await a.close(); await b.close();
});

test('the first goal is to leave the lobby, and only walking out of it counts', async () => {
  const p = await Player.join(server, 'Lobby', 'OPENWORLD'); const me = () => p.log.filter((m) => m.t === 'me').at(-1), gems = me().profile.gems;
  assert.equal(me().goal.at, 0);
  const { safe } = p.log.find((m) => m.t === 'init'); assert.ok(safe, 'the browser is told where it is');
  const { left, side } = wayOut(safe, ...p.pos); assert.ok(left > 0); assert.equal(side, 'right');
  assert.equal(wayOut(safe, safe.x0 - 1, p.pos[1]).left, 0); assert.equal(wayOut(safe, safe.x0 + 3, p.pos[1]).side, 'left'); assert.equal(wayOut(null, 0, 0).left, 0);
  await p.walk(safe.x1 - 1); assert.equal(me().goal.at, 0, 'still inside');
  await p.walk(safe.x1 + 3); assert.equal(me().goal.at, 1); assert.equal(me().profile.gems, gems + 10); await p.close();
});

test('ore pays gems out of the ground, but not when it is put back, even after a while', async () => {
  let x = 700, y = 0;
  for (; !y; x++) { land.loadAround(x, 1, () => {}); if (!bare(land.get(x, surfaceAt(x) - 1)) || surfaceAt(x) !== surfaceAt(x + 1)) continue; for (let d = 2; d <= 4; d++) if (isOre(land.get(x, surfaceAt(x) + d))) y = surfaceAt(x) + d; }
  x--; const ore = land.get(x, y), [least, most] = gemDrop(ore).gems; let p = await settler('Digger', x, { [ore]: 2 });
  // How many gems and how much ore fell where it was; piles that lie there grow.
  const dig = async () => { const from = p.log.length; for (let i = 0; i < 12 && p.at(x, y); i++) { p.send({ t: 'hit', x, y, layer: 'fg' }); await sleep(190); } await p.quiet(); assert.equal(p.at(x, y), 0);
    const piles = new Map(), got = { gem: 0, item: 0 };
    p.log.forEach((m, i) => { for (const e of (m.t === 'col' && m.drops) || []) piles.set(e.id, { ...e }); const e = m.t === 'drop_spawn' ? m.e : piles.get(m.id); if (m.t === 'drop_spawn' && Math.floor(e.x) === x && Math.floor(e.y) === y) { if (i >= from) got[e.kind] += e.count; piles.set(e.id, { ...e }); }
      if (m.t === 'drop_update' && e) { if (i >= from) got[e.kind] += m.count - e.count; e.count = m.count; } });
    assert.equal(got.item, 1); return got.gem; };
  const gems = await dig(); assert.ok(gems >= least && gems <= most, `${gems}`);
  await put(p, x, y, ore); assert.equal(p.at(x, y), ore); assert.equal(await dig(), 0);
  await put(p, x, y, ore); assert.equal(p.at(x, y), ore); await p.close(); await server.stop(); await server.start();
  p = await Player.join(server, 'Digger', 'OPENWORLD'); assert.equal(p.at(x, y), ore); assert.equal(await dig(), 0, 'also after a restart'); await p.close();
});
