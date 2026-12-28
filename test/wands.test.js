// Wands: only staff bring them into the game, players pass them on, and the server decides and enforces what they do.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeServer, Player, sleep } from './harness.js';
import { WANDS, WAND_BY_SPELL } from '../shared/wands.js';
import { SHOP, PACKS, TOKEN_SHOP, isTradeable, getItem } from '../shared/items.js';
import { CRAFTING, SMELTING } from '../shared/recipes.js';
import { MAIN_DOOR } from '../shared/blocks.js';
import { recycleValue } from '../shared/economy.js';

const files = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-wands-')); process.env.WORLDS_DIR = process.env.DATA_DIR = files; after(() => fs.rmSync(files, { recursive: true, force: true }));
const { World } = await import('../server/world.js');
const ADMIN = 'wand-master-code', DIRT = 2, STONE = 3, id = (k) => WAND_BY_SPELL[k].id;
const server = makeServer({ ADMIN_CODE: ADMIN });
before(() => server.start());
after(() => server.end());

const said = (p, from, re) => p.wait((m) => m.t === 'system' && re.test(m.text), from);
const spell = (p, who, k, from = 0) => p.wait((m) => m.t === 'spell' && m.id === who.id && m.k === k, from);
// Moves like a browser would: one report every 1/15 s, `by` tiles each.
async function go(p, by, times) {
  const from = p.n; for (let i = 0; i < times; i++) { p.pos = [p.pos[0] + by, p.pos[1]]; p.simT += 0.066; p.send({ t: 'move', pos: p.pos, facing: 1, ts: p.simT, n: p.n, held: 0, anim: {} }); await sleep(66); } await p.quiet(60);
  return p.n - from; // how often it was put back
}
let worlds = 0;
// A saved world with level ground and no monsters.
function hall(name) {
  const w = new World(name), floor = Math.floor(w.spawn.y); w.meta.monsters = false; w.trees = [];
  for (let x = 0; x < 100; x++) for (let y = 0; y < 52; y++) if (w.get(x, y, 'fg') !== MAIN_DOOR && y !== 51) w.set(x, y, y > floor ? STONE : 0, 'fg', true);
  fs.mkdirSync(path.join(server.dir, 'worlds'), { recursive: true }); fs.writeFileSync(path.join(server.dir, 'worlds', `${name}.json`), JSON.stringify({ ...w.serialize(), drops: [] }));
}
// A mod with wands and a player beside each other, in a new world with a floor to walk on.
async function pair(name) {
  const file = path.join(server.dir, 'players', `${name}mod.json`.toLowerCase());
  await (await Player.join(server, `${name}Mod`)).close(); await sleep(60);
  const p = JSON.parse(fs.readFileSync(file)); p.role = 'mod'; fs.writeFileSync(file, JSON.stringify(p));
  const world = `WANDS${++worlds}`; hall(world);
  const mod = await Player.join(server, `${name}Mod`, world), it = await Player.join(server, name, world);
  await sleep(3200); return [mod, it, world]; // whoever just arrived is protected for three seconds
}
const zap = (from, k, at) => from.send({ t: 'use', item: id(k), player: at.id });
const end = (...all) => Promise.all(all.map((p) => p.close()));

test('wands can’t be bought, made or found, but they are ordinary items otherwise', () => {
  const ids = new Set(WANDS.map((w) => w.id)); assert.equal(ids.size, 10);
  for (const s of [...SHOP, ...TOKEN_SHOP]) assert.ok(!ids.has(s.id));
  for (const r of [...CRAFTING, ...SMELTING]) assert.ok(!ids.has(r.output[0]));
  for (const p of PACKS) for (const b of p.roll.pool || []) assert.ok(!ids.has(b));
  for (const w of ids) { assert.equal(isTradeable(w), true); assert.ok(recycleValue(w) > 0 && recycleValue(w) < 20); assert.equal(getItem(w).use, 'wand'); assert.equal(getItem(w).stack, 200); }
});

test('only mods and admins hand them out', async () => {
  const [mod, it] = await pair('Giver');
  await it.chat('/wand Giver freeze 5'); await it.chat('/wand all fire'); assert.equal(it.has(id('freeze')) + it.has(id('fire')), 0);
  it.send({ t: 'chat', text: '/wand' }); await it.quiet(); assert.ok(!it.dialog, 'no menu for players');
  await mod.chat('/wand all freeze 3'); await it.quiet(); assert.equal(it.has(id('freeze')), 3); assert.equal(mod.has(id('freeze')), 3);
  await mod.chat('/wand Giver freeze 9999'); await it.quiet(); assert.equal(it.has(id('freeze')), 13, 'ten at a time');
  await mod.chat('/wand Giver freeze 10'); await it.quiet(); assert.equal(it.has(id('freeze')), 23, 'they stack');
  // the menu does the same
  mod.send({ t: 'chat', text: '/wand' }); await mod.wait('dialog'); await mod.pressed('ok', { wand: id('heart'), count: 2, who: 'giver' }); await it.quiet(); assert.equal(it.has(id('heart')), 2);
  // a menu that was left open is worth nothing once they are no longer a mod
  mod.send({ t: 'chat', text: '/wand' }); await mod.quiet(); const open = mod.dialog; assert.ok(open);
  await it.chat(`/admin ${ADMIN}`); await it.chat('/setrole GiverMod player'); await mod.quiet(); const had = it.has(id('fire'));
  mod.press('ok', { wand: id('fire'), count: 9, who: '' }, open.id); await mod.quiet(); assert.equal(it.has(id('fire')), had);
  await end(mod, it);
});

test('a frozen player can’t move or act, even with a changed browser, and is free after that', async () => {
  const [mod, it, world] = await pair('Popsicle'); await mod.chat('/wand all freeze 2'); await mod.quiet();
  const from = it.log.length; zap(mod, 'freeze', it); await spell(it, it, 'freeze', from); await spell(mod, it, 'freeze'); await it.quiet(60); assert.equal(mod.has(id('freeze')), 1, 'one is used up');
  const at = [...it.pos], seen = mod.log.length; await go(it, 0.4, 8);
  assert.ok(!mod.log.slice(seen).some((m) => m.t === 'moves' && m.p.some(([who, x]) => who === it.id && Math.abs(x - at[0]) > 0.01)), 'nobody saw them move');
  const x = Math.floor(at[0]) + 1, y = Math.floor(at[1]) - 1, before = it.has(DIRT); it.send({ t: 'place', x, y: y - 1, item: DIRT, layer: 'fg' }); zap(it, 'freeze', mod); await said(it, from, /You are frozen/); assert.equal(it.has(DIRT), before); assert.equal(it.has(id('freeze')), 2);
  // nor does leaving and coming back help
  await it.close(); const again = await Player.join(server, 'Popsicle', world); assert.ok((await spell(again, again, 'freeze')).ms <= 5000);
  const other = await Player.join(server, 'Onlooker', world); assert.ok(other.log.find((m) => m.t === 'init').players.find((p) => p.name === 'Popsicle').spell, 'those who come later see it too');
  await sleep(5000); const start = again.pos[0]; assert.equal(await go(again, 0.05, 6), 0, 'moves again'); assert.ok(again.pos[0] > start);
  await end(mod, again, other);
});

test('range, walls, waiting and the wand itself are checked', async () => {
  const [mod, it, world] = await pair('Target'); let from = it.log.length;
  zap(mod, 'freeze', it); await mod.quiet(); assert.ok(!it.log.slice(from).some((m) => m.t === 'spell'), 'without a wand');
  await mod.chat('/wand all slime 9'); await mod.chat('/wand all freeze 9'); await mod.chat('/wand all heart 9'); await mod.quiet();
  from = mod.log.length; zap(mod, 'slime', mod); await said(mod, from, /another player/); mod.send({ t: 'use', item: id('slime'), player: 99999 }); await said(mod, from, /at a player/); mod.send({ t: 'use', item: id('slime'), player: { a: 1 } }); await mod.quiet();
  zap(mod, 'heart', mod); await said(mod, from, /full health/); assert.equal(mod.has(id('slime')), 9, 'a miss costs nothing'); assert.equal(mod.has(id('heart')), 9);
  // protected while a spell lasts, and only one cast at a time
  zap(mod, 'slime', it); await spell(it, it, 'slime'); zap(mod, 'freeze', it); await mod.quiet(); await sleep(1300); zap(mod, 'freeze', it); await said(mod, from, /already under a spell/); assert.equal(mod.has(id('freeze')), 9);
  // a Heart Wand ends it, and leaves them protected (only so many tries fit in four seconds)
  await sleep(2500);
  zap(mod, 'heart', it); await spell(it, it, null); await sleep(1300); zap(mod, 'freeze', it); await said(mod, from, /protected for a moment/);
  // behind a wall, and from afar
  const [admin] = [await Player.join(server, 'Mason', world)]; await admin.chat(`/admin ${ADMIN}`); await sleep(100);
  await mod.chat('/ghost'); await mod.quiet(); from = mod.log.length; zap(mod, 'freeze', it); await said(mod, from, /Ghosts/);
  for (let i = 0; i < 30; i++) { mod.pos = [mod.pos[0] + (mod.pos[0] > 50 ? -0.9 : 0.9), mod.pos[1]]; mod.simT += 0.066; mod.send({ t: 'move', pos: mod.pos, facing: 1, ts: mod.simT, n: mod.n, held: 0, anim: {} }); await sleep(66); }
  from = it.log.length; zap(it, 'slime', mod); await it.quiet(); assert.ok(!mod.log.slice(-20).some((m) => m.t === 'spell' && m.k === 'slime' && m.id === mod.id), 'ghosts are left alone');
  await end(mod, it, admin);
});

test('cursed hands do nothing, and a snail that runs is put back', async () => {
  const [mod, it] = await pair('Victim'); await mod.chat('/wand all curse 2'); await mod.chat('/wand all snail 2'); await mod.quiet(); const other = await Player.join(server, 'Runner', it.world.name); await sleep(3200);
  zap(mod, 'curse', it); await spell(it, it, 'curse'); const [x, y] = [Math.floor(it.pos[0]) + 1, Math.floor(it.pos[1]) - 2], from = it.log.length;
  it.send({ t: 'place', x, y, item: DIRT, layer: 'fg' }); await said(it, from, /cursed/); assert.ok(!it.log.slice(from).some((m) => m.t === 'block'));
  await sleep(1300); zap(mod, 'snail', other); await spell(other, other, 'snail'); await sleep(1100);
  assert.equal(await go(other, 0.17, 10), 0, 'slowly is fine'); assert.ok(await go(other, -0.45, 10) > 0, 'at full speed is not');
  await end(mod, it, other);
});

test('wands are dropped and traded like anything else', async () => {
  const [mod, it, world] = await pair('Trader'); await mod.chat('/wand TraderMod freeze 5'); await mod.quiet();
  mod.send({ t: 'drop', item: id('freeze'), count: 2 }); await mod.wait((m) => m.t === 'drop_spawn' && m.e.item === id('freeze') && m.e.count === 2); await mod.quiet(); assert.equal(mod.has(id('freeze')), 3);
  let from = mod.log.length; await mod.chat('/trade Trader'); it.send({ t: 'chat', text: '/trade TraderMod' }); await mod.wait('dialog', from); await it.quiet(50);
  const had = it.has(id('freeze')); await mod.pressed(`add:${id('freeze')}`); if (mod.dialog.focus === 'n') await mod.pressed('put', { n: 3 });
  for (const p of [mod, it, mod, it]) await p.pressed('ok');
  assert.equal(mod.has(id('freeze')), 0, 'gone'); assert.equal(it.has(id('freeze')), had + 3, 'and theirs now');
  // and whoever got it that way can use it
  from = mod.log.length; const n = it.has(id('freeze')); zap(it, 'freeze', mod); await spell(mod, mod, 'freeze', from); await it.quiet(); assert.equal(it.has(id('freeze')), n - 1);
  await end(mod, it);
});

test('fire hurts but knocks nobody out, and hearts heal', async () => {
  const [mod, it] = await pair('Toast'); await mod.chat('/wand all fire 3'); await mod.chat('/wand all heart 3'); await mod.quiet();
  zap(mod, 'fire', it); await sleep(3300); const burnt = it.log.filter((m) => m.t === 'vital'); assert.ok(burnt.length >= 2 && burnt.at(-1).hp < 100 && burnt.at(-1).hp >= 80);
  const from = it.log.length; zap(mod, 'heart', it); await spell(it, it, null, from); assert.equal((await it.wait('vital', from)).hp, 100);
  await end(mod, it);
});

const call = (from, [x, y]) => from.send({ t: 'use', item: id('bolt'), x, y });
const strikes = (p, from) => p.log.slice(from).filter((m) => m.t === 'zap' && m.k === 'bolt');
test('lightning strikes the place that was chosen, several times, and hurts whoever is there', async () => {
  const [mod, it, world] = await pair('Rod'); const far = await Player.join(server, 'Distant', world); await mod.chat('/wand all bolt 5'); await mod.chat(`/mob slime`); await sleep(3200);
  let from = mod.log.length;
  for (const bad of [[NaN, 5], ['a', {}], [undefined, undefined], [1e9, 1e9]]) call(mod, bad); await said(mod, from, /too far/); assert.equal(mod.has(id('bolt')), 5, 'a miss costs nothing'); await sleep(4000);
  // a place without anybody
  const [x, y] = mod.pos, off = x > 50 ? -9 : 9; from = mod.log.length; call(mod, [x + off, y - 0.5]); call(mod, [x, y]); await sleep(1700);
  assert.equal(mod.has(id('bolt')), 4, 'one at a time'); const all = strikes(mod, from); assert.equal(all.length, 5); for (const b of all) assert.ok(Math.abs(b.to[0] - x - off) <= 2.6);
  assert.ok(new Set(all.map((b) => b.to[0])).size === 5, 'spread out'); assert.ok(!it.log.some((m) => m.t === 'smack'), 'nobody was there');
  await sleep(1600); from = it.log.length; const mine = mod.log.length; call(mod, [it.pos[0], it.pos[1] + 0.4]); await sleep(1700); // pointing at the ground
  const hits = it.log.slice(from).filter((m) => m.t === 'smack' && m.id === it.id); assert.ok(hits.length >= 1 && hits.length <= 3, `${hits.length} hits`); assert.ok(hits.at(-1).hp < 90 && hits[0].by === mod.id);
  await said(it, from, /called lightning down on you/); assert.ok(!mod.log.slice(mine).some((m) => m.t === 'vital'), 'not the one who called it');
  await end(mod, it, far);
});

test('lightning keeps to walls, to monsters and to the rules for fighting', async () => {
  const { makeWands } = await import('../server/features/wands.js'), { makeFights } = await import('../server/features/fights.js'); const tiles = new Map(), hurt = [], hit = [], sent = [];
  const world = { name: 'HALL', meta: {}, locks: [], doors: {}, minX: 0, maxX: 100, get: (x, y) => (y >= 20 ? STONE : tiles.get(`${x},${y}`) || 0) }, people = [], room = { world, members: new Set(), nearby: () => people };
  const make = (n, x) => { const ws = { profile: { name: `P${n}`, role: 'player', equipped: {}, inventory: { [id('bolt')]: 9 } }, player: { id: n, pos: [x, 19.999] }, roomRef: room, memo: {} }; people.push(ws); return ws; }, a = make(1, 10), b = make(2, 16);
  const slime = { id: 1, x: 16.4, y: 19.999, k: { w: 0.4, h: 0.6 } }; room.mobs = new Map([[1, slime]]);
  const g = { memo: (ws) => ws.memo, say: (ws, t) => sent.push(t), send() {}, broadcast: (r, m) => m.t === 'smack' && hurt.push(m.id), refresh() {}, knock() {}, levelFor: () => 9, online: () => [], rooms: new Map([['HALL', room]]), mobs: { wallop: (r, m) => hit.push(m.id), knockOut() {}, full: () => 100 } };
  g.wands = makeWands(g); g.fights = makeFights(g);
  const go = (at = [16, 19.5]) => { a.memo = {}; b.hp = 100; b.safeUntil = 0; hurt.length = hit.length = sent.length = 0; g.wands.cast(a, id('bolt'), null, at); g.wands.tick(Date.now() + 5000); assert.ok(!room.storms?.length); };
  go(); assert.ok(hurt.length && hurt.every((n) => n === 2)); assert.ok(hit.length, 'monsters too');
  world.meta.peace = true; go(); assert.equal(hurt.length, 0); assert.ok(hit.length); assert.match(sent.join(), /turned fighting off/); world.meta.peace = false;
  // somebody in a closed room beside it, or under a roof, is safe
  for (let y = 0; y < 20; y++) tiles.set(`14,${y}`, STONE); go([13, 19.5]); assert.equal(hurt.length + hit.length, 0); go(); assert.match(sent[0], /in the way/); tiles.clear();
  for (let x = 12; x < 22; x++) tiles.set(`${x},17`, STONE); go([16, 15]); assert.equal(hurt.length + hit.length, 0); tiles.clear();
  // it ends when whoever called it leaves
  a.memo = {}; hurt.length = 0; g.wands.cast(a, id('bolt'), null, [16, 19.5]); a.roomRef = null; g.wands.tick(Date.now() + 5000); assert.equal(hurt.length, 0); assert.ok(!room.storms.length);
});

test('wands handed out before they became ordinary items still work, and can be passed on', async () => {
  const [mod, it, world] = await pair('Keeper'); await it.close(); await sleep(60);
  const file = path.join(server.dir, 'players', 'keeper.json'), p = JSON.parse(fs.readFileSync(file)); p.inventory[id('slime')] = 7; fs.writeFileSync(file, JSON.stringify(p));
  const again = await Player.join(server, 'Keeper', world); await again.quiet(); assert.equal(again.has(id('slime')), 7); await sleep(3200);
  zap(again, 'slime', mod); await spell(mod, mod, 'slime'); await again.quiet(); assert.equal(again.has(id('slime')), 6);
  await end(mod, again);
});

test('the wounds of a spell always leave some health', async () => {
  const { makeMobs } = await import('../server/features/mobs.js'), sent = []; const mobs = makeMobs({ send: (ws, m) => sent.push(m), knock() {} });
  const ws = {}; for (let i = 0; i < 9; i++) mobs.wound(ws, 20); assert.equal(ws.hp, 10); ws.hp = 4; mobs.wound(ws, 20); assert.equal(ws.hp, 4);
});

test('swapping trades places, but never through a wall', async () => {
  const { makeWands } = await import('../server/features/wands.js'); const tiles = new Map(), said = [], moved = [];
  const world = { name: 'HALL', doors: {}, get: (x, y) => tiles.get(`${x},${y}`) || 0 }, room = { world, nearby: () => [a, b], members: new Set() };
  const make = (n, x) => ({ profile: { name: `P${n}`, role: 'player', inventory: { [id('swap')]: 9 } }, player: { id: n, pos: [x, 10] }, roomRef: room, memo: {} }), a = make(1, 5.5), b = make(2, 10.5);
  const g = { memo: (ws) => ws.memo, say: (ws, t) => said.push(t), broadcast() {}, refresh() {}, barredAt: (ws, x) => ws.barred === x, online: () => [], items: { stop() {} }, games: { stopRace() {} }, teleport: (ws, to) => { ws.player.pos = to; moved.push(ws); } }, wands = makeWands(g);
  const cast = () => { a.memo = {}; b.memo = {}; said.length = moved.length = 0; wands.cast(a, id('swap'), 2); return moved.length === 2; };
  assert.ok(cast()); assert.deepEqual([a.player.pos[0], b.player.pos[0]], [10.5, 5.5]);
  tiles.set('8,9', STONE); assert.ok(!cast()); assert.match(said[0], /in the way/); tiles.delete('8,9');
  tiles.set('8,8', STONE); assert.ok(cast(), 'a gap as high as a player will do'); tiles.set('8,10', STONE); assert.ok(cast(), 'also with a floor'); a.player.pos = [a.player.pos[0], 10.4]; assert.ok(!cast()); assert.match(said[0], /no room/); a.player.pos = [5.5, 10]; b.player.pos = [10.5, 10]; tiles.clear();
  b.barred = 5; assert.ok(!cast()); assert.match(said[0], /can’t trade places/); b.barred = null; b.player.pos = [30, 10]; assert.ok(!cast()); assert.match(said[0], /too far/);
});

test('the wind blows an honest browser away without it being put back', async () => {
  const { LocalPlayer } = await import('../public/js/player.js'), { createMotion, resetMotion, checkMove, blow } = await import('../server/movement.js');
  const world = { w: 100, h: 52, minX: 0, maxX: 100, spawn: { x: 90, y: 5 }, doors: {}, get: (x, y) => (y >= 30 ? STONE : 0) };
  for (const wings of [0, 1]) for (const way of [-1, 1]) for (const late of [0, 3]) {
    const p = new LocalPlayer(world), mv = createMotion(); p.equipped = wings ? { back: 604 } : {}; p.setCosmetics(p.equipped); p.teleport([50, 30]); resetMotion(mv, [50, 30]); let pos = [50, 30], now = 0, high = 30;
    for (let i = 0; i < 40; i++) {
      if (i === 5) blow(mv, pos); if (i === 5 + late) p.blow(way); if (wings && i === 14) p.onJump();
      for (let k = 0; k < 4; k++) p.advance(1 / 60, { left: way > 0, jumpHeld: i > 12 }); now += 4 / 60; high = Math.min(high, p.y);
      const r = checkMove(mv, { world, from: pos, to: [p.x, p.y], ts: p.simT, now, equipped: p.equipped, canPass: () => true }); assert.ok(r.ok, `${r.why} at step ${i}, wings ${wings}, way ${way}, late ${late}`); pos = [p.x, p.y];
    }
    assert.ok(high < 28, 'up in the air');
  }
});

test('in the wilderness wands work outside the lobby only, and those close by get them', async () => {
  const { surfaceAt } = await import('../server/openworld.js');
  const at = async (name, x, role = 'player') => {
    await (await Player.join(server, name)).close(); await sleep(60); const file = path.join(server.dir, 'players', `${name.toLowerCase()}.json`), p = JSON.parse(fs.readFileSync(file));
    p.role = role; if (x !== null) p.openAt = [x + 0.5, surfaceAt(x) - 0.001]; fs.writeFileSync(file, JSON.stringify(p)); return Player.join(server, name, 'OPENWORLD');
  };
  const mod = await at('WildMod', 900, 'mod'), near = await at('Nearby', 901), far = await at('FarAway', 1500), a = await at('LobbyMod', null, 'mod'), b = await at('Newcomer', null); await sleep(3200);
  await mod.chat('/wand all slime 2'); await near.quiet(); assert.deepEqual([near.has(id('slime')), far.has(id('slime'))], [2, 0]);
  zap(mod, 'slime', near); await spell(near, near, 'slime'); await spell(mod, near, 'slime'); await far.quiet(); assert.ok(!far.log.some((m) => m.t === 'spell' || m.t === 'zap'), 'nobody hears of it far away');
  await a.chat('/wand all slime 2'); await a.quiet(); const from = a.log.length; zap(a, 'slime', b); await said(a, from, /don’t work in the lobby/); assert.equal(a.has(id('slime')), 2);
  await end(mod, near, far, a, b);
});
