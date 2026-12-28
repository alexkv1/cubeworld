// Fights between players: the server decides who hits whom, and owners can turn it off.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeServer, Player, sleep } from './harness.js';
import { WEAPONS, SHOTS, fly, angleTo, weaponOf, fightDamage, HUNTING_BOW, PISTOL, BLUNDERBUSS, RIFLE, STAR_BLASTER, SLIME_LAUNCHER, IRON_SPEAR, MAGMA_HAMMER, SMG, COMET_MINIGUN, LASER_RIFLE } from '../shared/weapons.js';
import { getItem, WORLD_LOCK, STAR_SWORD, DIAMOND_ARMOR } from '../shared/items.js';
import { attackPower, maxHealth } from '../shared/mobs.js';
import { ARMOR, armorOf, MOST_ARMOR, STAR_ARMOR, STAR_HELMET, STAR_BOOTS } from '../shared/armor.js';
import { MAIN_DOOR, BATTLE, SMALL_LOCK, isSolid } from '../shared/blocks.js';

const files = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-fights-')); process.env.WORLDS_DIR = process.env.DATA_DIR = files; after(() => fs.rmSync(files, { recursive: true, force: true }));
const { World } = await import('../server/world.js'), { OpenWorld, surfaceAt } = await import('../server/openworld.js');
const STONE = 3, server = makeServer();
before(() => server.start());
after(() => server.end());

let worlds = 0;
// A saved world with level ground and no monsters. `change` may build in it.
function hall(change = () => {}) {
  const name = `ARENA${++worlds}`, w = new World(name), floor = Math.floor(w.spawn.y); w.meta.monsters = false; w.trees = [];
  for (let x = 0; x < 100; x++) for (let y = 0; y < 52; y++) if (w.get(x, y, 'fg') !== MAIN_DOOR && y !== 51) w.set(x, y, y > floor ? STONE : 0, 'fg', true);
  change(w, floor); fs.mkdirSync(path.join(server.dir, 'worlds'), { recursive: true }); fs.writeFileSync(path.join(server.dir, 'worlds', `${name}.json`), JSON.stringify({ ...w.serialize(), drops: [] })); return name;
}
async function armed(name, world, items = [], equipped = {}, more = {}) {
  await (await Player.join(server, name)).close(); await sleep(60);
  const file = path.join(server.dir, 'players', `${name.toLowerCase()}.json`), p = JSON.parse(fs.readFileSync(file));
  for (const id of items) p.inventory[id] = (p.inventory[id] || 0) + 1; Object.assign(p.equipped, equipped); Object.assign(p, more); fs.writeFileSync(file, JSON.stringify(p));
  return Player.join(server, name, world);
}
const wear = (hand) => [[hand], { hand }], SETTLE = 3200; // whoever just arrived is protected for three seconds
async function go(p, by, times) { for (let i = 0; i < times; i++) { p.pos = [p.pos[0] + by, p.pos[1]]; p.simT += 0.066; p.send({ t: 'move', pos: p.pos, facing: 1, ts: p.simT, n: p.n, held: 0, anim: {} }); await sleep(66); } await p.quiet(60); }
const smacks = (p, on, from = 0) => p.log.slice(from).filter((m) => m.t === 'smack' && m.id === on.id);
const said = (p, re, from = 0) => p.log.slice(from).some((m) => m.t === 'system' && re.test(m.text));
const end = (...all) => Promise.all(all.map((p) => p.close()));

test('no weapon is out of line', () => {
  assert.equal(new Set(WEAPONS.map((w) => w.id)).size, WEAPONS.length);
  const dps = (hand) => { const w = weaponOf(hand); return fightDamage(w, w.shot ? w.damage : attackPower({ hand }, getItem)) * (w.n || 1) / w.every * 1000; };
  const fist = dps(0), best = dps(STAR_SWORD); assert.ok(best < fist * 3.5, `${fist} ${best}`);
  for (const w of WEAPONS) { assert.ok(dps(w.id) >= fist * 0.9 && dps(w.id) <= best, `${w.name}: ${dps(w.id)}`); assert.ok(getItem(w.id).info.length > 20); if (w.shot) assert.ok(SHOTS[w.shot]); }
  assert.ok(fightDamage(weaponOf(RIFLE), weaponOf(RIFLE).damage) * 1.65 < 100, 'nothing knocks a healthy player out in one hit');
});

test('a shot goes where you point, also when it falls on the way', () => {
  for (const k in SHOTS) for (const [dx, dy] of [[7, 0], [-7, 0], [5, 2], [-4, -3], [0.2, 4], [0, -3]]) {
    const { speed } = SHOTS[k], a = angleTo(k, dx, dy), s = { k, x: 0, y: 0, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed }; let near = Infinity;
    for (let t = 0; t < 1.2; t += 0.002) { fly(s, 0.002); near = Math.min(near, Math.hypot(s.x - dx, s.y - dy)); }
    assert.ok(near < 0.25, `${k} to ${dx}, ${dy}: ${near}`);
  }
});

test('swings hurt within reach, only as often as the weapon allows, and a knock-out costs nothing', async () => {
  const world = hall(), a = await armed('Slasher', world, ...wear(STAR_SWORD)), b = await armed('Victim', world); await sleep(SETTLE);
  let from = b.log.length; for (let i = 0; i < 6; i++) a.send({ t: 'strike', id: b.id }); await a.quiet(); assert.equal(smacks(b, b, from).length, 1, 'one swing at a time');
  const v = b.log.slice(from).find((m) => m.t === 'vital'); assert.ok(v.hp < 90 && v.hp > 60 && v.push && Number.isFinite(v.from)); assert.equal(smacks(a, b)[0].hp, v.hp, 'the attacker sees it too');
  a.send({ t: 'strike', id: a.id }); a.send({ t: 'strike', id: 99999 }); a.send({ t: 'strike' }); await a.quiet(); assert.equal(smacks(a, a).length, 0);
  // far away nothing happens
  await sleep(450); await go(b, 0.4, 12); from = a.log.length; a.send({ t: 'strike', id: b.id }); await a.quiet(); assert.equal(smacks(a, b, from).length, 0);
  await go(b, -0.4, 12);
  const had = JSON.stringify(b.me.inventory), gems = b.me.gems;
  for (let i = 0; i < 12 && !said(a, /You knocked out Victim/); i++) { a.send({ t: 'strike', id: b.id }); await sleep(420); }
  assert.ok(b.log.some((m) => m.t === 'vital' && m.died && m.hp === 100)); assert.ok(said(b, /back at the Main Door/)); assert.ok(said(a, /Achievement: Duelist/)); await b.quiet(); assert.equal(JSON.stringify(b.me.inventory), had); assert.equal(b.me.gems, gems);
  from = a.log.length; a.send({ t: 'strike', id: b.id }); await a.quiet(); assert.equal(smacks(a, b, from).length, 0, 'safe for a moment after that');
  await end(a, b);
});

test('a slow weapon can’t be swapped for a quick one between two hits', async () => {
  const world = hall(), a = await armed('Swapper', world, [MAGMA_HAMMER, STAR_BLASTER], { hand: MAGMA_HAMMER }), b = await armed('Dummy', world); await sleep(SETTLE);
  a.send({ t: 'strike', id: b.id }); await a.wait('smack'); const from = a.log.length;
  a.send({ t: 'equip', item: STAR_BLASTER }); a.send({ t: 'shoot', a: 0 }); await a.quiet(300); assert.ok(!a.log.slice(from).some((m) => m.t === 'shots'));
  await sleep(600); a.send({ t: 'shoot', a: 0 }); await a.wait('shots', from); await end(a, b);
});

test('everyone sees shots fly, and they hurt whoever they hit', async () => {
  const world = hall(), a = await armed('Shooter', world, [PISTOL, HUNTING_BOW, BLUNDERBUSS, RIFLE, STAR_BLASTER, SLIME_LAUNCHER], { hand: PISTOL }), b = await armed('Target', world, [], {}, { xp: 64000 }), c = await armed('Watcher', world); await sleep(SETTLE);
  await go(c, -0.4, 10); await go(b, 0.4, 14); assert.ok(b.pos[0] - a.pos[0] > 5);
  for (const hand of [PISTOL, HUNTING_BOW, BLUNDERBUSS, RIFLE, STAR_BLASTER, SLIME_LAUNCHER]) {
    if (hand !== PISTOL) a.send({ t: 'equip', item: hand }); await sleep(1550); if (hand === BLUNDERBUSS) await go(b, -0.4, 6); // short range
    const w = weaponOf(hand), from = c.log.length, mine = b.log.length, up = hand === HUNTING_BOW ? -0.06 : hand === SLIME_LAUNCHER ? -0.12 : 0;
    a.send({ t: 'shoot', a: up }); a.send({ t: 'shoot', a: up }); a.send({ t: 'shoot', a: up }); const s = await c.wait('shots', from);
    assert.equal(s.all.length, w.n || 1); assert.equal(s.k, w.shot); assert.equal(s.by, a.id);
    const hit = await c.wait((m) => m.t === 'smack' && m.id === b.id, from, 2500); assert.ok(hit.n > 0, w.name); await c.wait((m) => m.t === 'shotend' && m.hit === 2, from);
    await b.wait((m) => m.t === 'vital' && m.hp < 300, mine); // at level 41, so that no row of lucky hits knocks them out await c.quiet(300); assert.equal(c.log.slice(from).filter((m) => m.t === 'shots').length, 1, `${w.name}: one shot at a time`);
    b.pos = b.log.findLast((m) => m.t === 'teleport')?.pos || b.pos;
  }
  // nonsense, and shooting without a gun
  const from = c.log.length; await sleep(850); for (const bad of [NaN, 'x', null, undefined, {}, [1]]) a.send({ t: 'shoot', a: bad }); c.send({ t: 'shoot', a: 0 }); await c.quiet(); assert.ok(!c.log.slice(from).some((m) => m.t === 'shots')); assert.equal(smacks(c, a).length + smacks(c, c).length, 0);
  await end(a, b, c);
});

test('walls stop swings and shots', async () => {
  const world = hall(), a = await armed('Waller', world, [IRON_SPEAR, PISTOL, STONE], { hand: IRON_SPEAR }), b = await armed('Hider', world); await sleep(SETTLE);
  const x = Math.floor(a.pos[0]) + 1, y = Math.floor(a.pos[1] - 0.5); await go(b, 0.4, 5); assert.ok(b.pos[0] - 0.32 > x + 1);
  a.send({ t: 'strike', id: b.id }); await a.wait('smack'); await b.wait((m) => m.t === 'vital'); // a spear reaches that far
  a.send({ t: 'place', x, y, item: STONE, layer: 'fg' }); await a.wait((m) => m.t === 'block' && m.x === x); await sleep(600);
  const from = a.log.length; a.send({ t: 'strike', id: b.id }); await a.quiet(); a.send({ t: 'equip', item: PISTOL }); a.send({ t: 'shoot', a: 0 });
  const e = await a.wait('shotend', from, 2000); assert.equal(e.hit, 1); assert.ok(e.x >= x && e.x < x + 0.3, `${e.x}`); assert.equal(smacks(a, b, from).length, 0); await end(a, b);
});

test('an owner turns fighting off in a world', async () => {
  const world = hall(), o = await armed('Landlord', world, [WORLD_LOCK, STAR_SWORD, PISTOL], { hand: STAR_SWORD }), b = await armed('Tenant', world, ...wear(PISTOL));
  const x = Math.floor(o.pos[0]) + 2, y = Math.floor(o.pos[1] - 0.5); o.send({ t: 'place', x, y, item: WORLD_LOCK, layer: 'fg' }); await o.quiet(); await sleep(SETTLE);
  o.send({ t: 'strike', id: b.id }); await o.wait('smack'); // allowed until turned off
  await o.opens({ t: 'wrench', x, y }); assert.match(o.labels(), /No fighting between players/); await o.pressed('ok', { peace: true, level: 1, bpm: 100 });
  const from = o.log.length; await sleep(500); o.send({ t: 'strike', id: b.id }); await o.quiet(); assert.ok(said(o, /turned fighting off in this world/, from));
  b.send({ t: 'shoot', a: 0 }); b.send({ t: 'shoot', a: Math.PI }); await sleep(900); assert.equal(smacks(o, b, from).length + smacks(o, o, from).length, 0);
  await end(o, b);
});

test('the wilderness: a peaceful lobby, newcomers left alone until they attack, and areas without fighting', async () => {
  let spot = 150; const land = new OpenWorld(), level = (x) => { land.loadAround(x, 1, () => {}); return isSolid(land.get(x, surfaceAt(x))) && [1, 2, 3].every((up) => !land.get(x, surfaceAt(x) - up)) && surfaceAt(x) === surfaceAt(spot); };
  while (![-2, -1, 0, 1, 2].every((d) => level(spot + d))) spot++;
  const openAt = [spot + 0.5, surfaceAt(spot) - 0.001], pro = { xp: 100000 };
  const l1 = await armed('Bandit', 'OPENWORLD', ...wear(STAR_SWORD), pro), l2 = await armed('Greeter', 'OPENWORLD', ...wear(PISTOL)); await sleep(SETTLE);
  l1.send({ t: 'strike', id: l2.id }); l2.send({ t: 'shoot', a: 0 }); await l1.quiet(); assert.ok(said(l1, /no fighting in the lobby/)); assert.ok(said(l2, /no fighting in the lobby/)); assert.equal(smacks(l1, l2).length, 0); await end(l1, l2);
  const a = await armed('Raider', 'OPENWORLD', [STAR_SWORD, SMALL_LOCK], { hand: STAR_SWORD }, { ...pro, openAt }), b = await armed('Newbie', 'OPENWORLD', [], {}, { openAt }); await sleep(SETTLE);
  a.send({ t: 'strike', id: b.id }); await a.quiet(); assert.ok(said(a, /Newbie is new here, and safe/)); assert.equal(smacks(a, b).length, 0);
  b.send({ t: 'strike', id: a.id }); await b.wait('smack'); assert.ok(said(b, /You joined the fighting/)); await sleep(450);
  a.send({ t: 'strike', id: b.id }); await a.wait((m) => m.t === 'smack' && m.id === b.id);
  const x = spot + 1, y = surfaceAt(spot) - 2; await a.ask({ t: 'place', x, y, item: SMALL_LOCK, layer: 'fg' }, 'lock_add'); await a.opens({ t: 'wrench', x, y }); await a.pressed('ok', { peace: true });
  const from = a.log.length; await sleep(4000); a.send({ t: 'strike', id: b.id }); await a.quiet(); assert.ok(said(a, /turned fighting off in this area/, from)); assert.equal(smacks(a, b, from).length, 0); await end(a, b);
});

test('a battle at a Battle Block goes by hearts, for shots too', async () => {
  let at; const world = hall((w, floor) => { at = [Math.floor(w.spawn.x) + 1, floor - 2]; w.set(...at, BATTLE, 'fg', true); w.meta.peace = true; });
  const a = await armed('Knight', world, ...wear(PISTOL)), b = await armed('Squire', world, ...wear(STAR_SWORD)); await sleep(SETTLE);
  for (const p of [a, b]) { await p.opens({ t: 'wrench', x: at[0], y: at[1] }).catch(() => {}); if (!p.dialog) await p.opens({ t: 'interact', x: at[0], y: at[1] }); await p.pressed('ok'); }
  await a.wait((m) => m.t === 'battle' && m.on, 0, 12000); await go(b, 0.4, 6);
  a.send({ t: 'shoot', a: 0 }); await a.wait((m) => m.t === 'struck' && m.id === b.id, 0, 2000); assert.equal(smacks(a, b).length, 0, 'hearts, not health');
  await end(a, b);
});

test('fast guns keep firing, with fast shots, and no faster than they may', async () => {
  const fast = WEAPONS.filter((w) => w.id >= 920); assert.equal(fast.length, 8);
  for (const w of fast) { assert.ok(w.every <= 350 && w.every >= 100, w.name); assert.ok(SHOTS[w.shot].speed > SHOTS.slug.speed, w.name); if (w.every < 300) assert.equal(SHOTS[w.shot].push, null, `${w.name} must not hold anybody in place`); }
  const world = hall(), a = await armed('Gunner', world, [COMET_MINIGUN, SMG, LASER_RIFLE], { hand: COMET_MINIGUN }), b = await armed('Runner', world, [], {}, { xp: 1e6 }); await sleep(SETTLE); await go(b, 0.4, 14);
  const from = b.log.length, start = Date.now(); while (Date.now() - start < 1500) { a.send({ t: 'shoot', a: 0 }); await sleep(50); } await a.quiet(300);
  const shots = b.log.slice(from).filter((m) => m.t === 'shots').length; assert.ok(shots >= 11 && shots <= 18, `${shots} shots`);
  const hits = smacks(b, b, from); assert.ok(hits.length > shots * 0.7, `${hits.length} of ${shots} hit`); assert.ok(b.log.slice(from).filter((m) => m.t === 'vital' && m.from !== undefined).every((m) => m.push === null));
  await end(a, b);
});

test('health grows with the level, on the way up too, and rest brings all of it back', async () => {
  assert.deepEqual([1, 2, 11, 41, 42, 101].map(maxHealth), [100, 105, 150, 300, 301, 360]);
  const world = hall(), a = await armed('Rookie', world, ...wear(STAR_SWORD)), b = await armed('Elder', world, [854], {}, { xp: 40 * 20 ** 2 }), c = await armed('Learner', world, [833], {}, { xp: 39 }); await sleep(SETTLE);
  a.send({ t: 'strike', id: b.id }); const hit = await a.wait((m) => m.t === 'smack' && m.id === b.id); assert.equal(hit.max, 200); assert.equal(hit.hp, 200 - hit.n);
  let from = b.log.length; b.send({ t: 'use', item: 854 }); assert.equal((await b.wait('vital', from)).hp, 200, 'a potion gives back up to half');
  await sleep(450); a.send({ t: 'strike', id: c.id }); const hurt = await a.wait((m) => m.t === 'smack' && m.id === c.id); assert.equal(hurt.max, 100);
  from = c.log.length; c.send({ t: 'use', item: 833 }); const v = await c.wait('vital', from); assert.equal(v.max, 105); assert.equal(v.hp, hurt.hp + 5); assert.ok(said(c, /reached level 2! You have 105 health/));
  await c.wait((m) => m.t === 'vital' && m.hp === 105, from, 15000); await end(a, b, c);
});

test('a suit, a helmet and boots add up, but never to too much', async () => {
  assert.equal(new Set(ARMOR.map((x) => x.id)).size, ARMOR.length); for (const x of ARMOR) { assert.equal(getItem(x.id).slot, x.slot); assert.match(getItem(x.id).info, /less/); }
  const best = (slot) => Object.values(ARMOR).filter((x) => x.slot === slot).sort((p, q) => q.armor - p.armor)[0].id, all = { body: best('body'), hat: best('hat'), feet: best('feet') };
  assert.deepEqual(all, { body: STAR_ARMOR, hat: STAR_HELMET, feet: STAR_BOOTS }); assert.ok(Math.abs(armorOf(all, getItem) - MOST_ARMOR) < 1e-9); assert.equal(armorOf({}, getItem), 0);
  assert.equal(armorOf({ body: 1, hat: 2, feet: 3 }, () => ({ armor: 0.5 })), MOST_ARMOR);
  const world = hall(), a = await armed('Hacker', world, ...wear(STAR_SWORD)), b = await armed('Tank', world, Object.values(all), all); await sleep(SETTLE);
  a.send({ t: 'strike', id: b.id }); const { n } = await a.wait((m) => m.t === 'smack' && m.id === b.id); assert.ok(n >= 6 && n <= 13, `${n}`); await end(a, b);
});
