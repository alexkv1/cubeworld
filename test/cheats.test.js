// Ways to cheat that once worked, or would without the checks they try to pass.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { makeServer, Player, sleep } from './harness.js';
import { seedIdFor } from '../shared/items.js';
import { SMALL_LOCK, DOOR, SPIKES, DEATH_SPIKES, isSolid } from '../shared/blocks.js';

const ADMIN = 'no-cheating-here', LAVA = 17, PLANKS = 6, DIRT = 2;
const server = makeServer({ ADMIN_CODE: ADMIN });
before(() => server.start());
after(() => server.end());
const files = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-cheats-')); process.env.WORLDS_DIR = process.env.DATA_DIR = files;
after(() => fs.rmSync(files, { recursive: true, force: true }));
const { surfaceAt, OpenWorld } = await import('../server/openworld.js');

const profileFile = (name) => path.join(server.dir, 'players', name.toLowerCase() + '.json');
const profile = (name) => JSON.parse(fs.readFileSync(profileFile(name)));
// joins with these items, in the wilderness at x if it is given
async function rich(name, world, items = {}, x) {
  await (await Player.join(server, name)).close(); await sleep(60);
  const p = profile(name); Object.assign(p.inventory, items); if (x !== undefined) p.openAt = [x + 0.5, surfaceAt(x) - 0.001];
  fs.writeFileSync(profileFile(name), JSON.stringify(p)); return Player.join(server, name, world);
}
const land = new OpenWorld();
function flatNear(from) {
  const ok = (x, y) => { land.loadAround(x, 1, () => {}); return surfaceAt(x) === y && isSolid(land.get(x, y)) && [1, 2, 3, 4].every((up) => !land.get(x, y - up)); };
  for (let x = from; ; x++) if ([-4, -3, -2, -1, 0, 1, 2, 3, 4].every((d) => ok(x + d, surfaceAt(x)))) return x;
}
const put = (p, x, y, item) => p.ask({ t: 'place', x, y, item, layer: 'fg' }, (m) => m.t === 'block' && m.x === x && m.y === y);
const said = (p, from, re) => p.wait((m) => m.t === 'system' && re.test(m.text), from);
const stay = (p) => { p.simT += 0.07; p.send({ t: 'move', pos: p.pos, facing: 1, ts: p.simT, n: p.n, held: 0, anim: {} }); };

test('a door outside somebody’s base does not lead into it, unless they allow it', async () => {
  const x = flatNear(700), y = surfaceAt(x) - 1;
  const a = await rich('Homeowner', 'OPENWORLD', { [SMALL_LOCK]: 1, [DOOR]: 2 }, x);
  await put(a, x + 2, y, SMALL_LOCK); await put(a, x + 1, y, DOOR);
  const label = async (outside) => { await a.opens({ t: 'wrench', x: x + 1, y }); await a.pressed('ok', { target: '', label: 'HOME', outside, locked: false }); }; await label(false);
  const b = await rich('Burglar', 'OPENWORLD', { [DOOR]: 1 }, x - 3); await put(b, x - 4, y, DOOR);
  await b.opens({ t: 'wrench', x: x - 4, y }); await b.pressed('ok', { target: ':HOME', label: '' });
  const n = b.n, from = b.log.length; b.send({ t: 'interact', x: x - 4, y }); await said(b, from, /No door/); assert.equal(b.n, n, 'not moved');
  await label(true); b.send({ t: 'interact', x: x - 4, y }); await b.wait((m) => m.t === 'teleport' && m.n > n); assert.ok(Math.abs(b.pos[0] - x - 1.5) < 0.1);
  await a.close(); await b.close();
});

test('standing on spikes, lava or death spikes knocks out a browser that ignores them', async () => {
  for (const [name, item, limit] of [['Fakir', SPIKES, 2600], ['Firewalker', LAVA, 2600], ['Ironfoot', DEATH_SPIKES, 1200]]) {
    const x = flatNear(1200), y = surfaceAt(x) - 1, p = await rich(name, 'OPENWORLD', { [item]: 1, [DIRT]: 9 }, x); await sleep(1700); // just arrived
    await put(p, x + 1, y, item); const at = p.log.length, t = Date.now();
    // step up onto it and stay
    for (let n = -1, tries = 0; n !== p.n && tries < 5; tries++) { n = p.n; for (const pos of [[x + 0.5, y + 0.3], [x + 0.5, y - 0.3], [x + 0.9, y - 0.3], [x + 1.3, y - 0.1], [x + 1.5, y]]) { p.pos = pos; stay(p); await sleep(80); } }
    while (!p.log.slice(at).some((m) => m.t === 'vital' && m.died)) { assert.ok(Date.now() - t < limit + 400, `${name} still stands`); stay(p); await sleep(66); }
    await p.quiet(60); assert.ok(Math.abs(p.pos[0] - 0.5) < 1, 'back at the door');
    await p.close(); const c = await rich(`${name}2`, 'OPENWORLD', {}, x); for (let i = 0; i < 8 && c.at(x + 1, y); i++) { c.send({ t: 'hit', x: x + 1, y, layer: 'fg' }); await sleep(190); } await c.close();
  }
});

test('leaving and coming back does not heal', async () => {
  const p = await rich('Patient', 'LAIR'); await p.chat(`/admin ${ADMIN}`); for (let i = 0; i < 6; i++) await p.chat('/mob bones');
  const { hp } = await p.wait((m) => m.t === 'vital' && m.hp < 100, 0, 8000); p.send({ t: 'exit' }); await p.wait('exited');
  const from = p.log.length; await p.ask({ t: 'enter', world: 'LAIR2' }, 'init'); assert.ok((await p.wait('vital', from)).hp <= hp);
  await p.close(); const again = await Player.join(server, 'Patient', 'LAIR3'); assert.ok((await again.wait('vital')).hp < 100, 'nor does signing in again'); await again.close();
});

test('dialogs give cover for a minute, however often they are opened again', async () => {
  const { makeDialogs } = await import('../server/features/dialogs.js'); let now = 1e6; const ws = {}, d = makeDialogs(() => {}, undefined, () => now);
  d.open(ws, { rows: [] }, () => {}); const first = ws.dialog.at; assert.equal(first, now);
  for (let i = 0; i < 20; i++) { now += 5000; d.answer(ws, { id: ws.dialog.id, button: '' }); now += 100; d.open(ws, { rows: [] }, () => {}); }
  assert.equal(ws.dialog.at, first); d.close(ws); now += 11000; d.open(ws, { rows: [] }, () => {}); assert.equal(ws.dialog.at, now);
});

test('signing in again does not bring the next gift sooner', async () => {
  const { makeEvents } = await import('../server/features/events.js'); let now = Date.UTC(2026, 11, 20), gifts = 0; const memo = {};
  const world = { minX: 0, maxX: 100, h: 60, get: (x, y) => (y >= 30 ? 3 : 0) }, room = { world };
  let ws; const g = { memo: () => memo, say() {}, broadcast() {}, spawnDrop: () => gifts++, online: () => [ws] }, e = makeEvents(g, () => now);
  for (let i = 0; i < 40; i++) { ws = { roomRef: room, player: { pos: [20 + (i * 7) % 60, 30] } }; e.entered(ws); now += 46000; e.tick(now); } // half an hour
  assert.ok(gifts >= 4 && gifts <= 9, `${gifts} gifts`);
});

test('what is dropped is stored together with whoever dropped it, also when they are far away by then', async () => {
  const x = flatNear(3000), p = await rich('Copycat', 'OPENWORLD', { [PLANKS]: 77 }, x); await sleep(300);
  p.send({ t: 'drop', item: PLANKS, count: 77 }); p.send({ t: 'chat', text: '/respawn' });
  const file = path.join(server.dir, 'worlds', 'open', `${x >> 5}.json`); let stored = false;
  for (const end = Date.now() + 12000; !stored && Date.now() < end; await sleep(20)) stored = [file, file.replace(`${x >> 5}.json`, `${(x >> 5) + 1}.json`)].some((f) => fs.existsSync(f) && /"count":77/.test(fs.readFileSync(f, 'utf8')));
  assert.ok(stored); await sleep(60); assert.equal(profile('Copycat').inventory[PLANKS], undefined, 'a crash now would copy them'); await p.close();
});

test('what is dropped never goes away by itself, however long ago that was', async () => {
  const p = await rich('Piler', 'PILES', { [PLANKS]: 9 }); await sleep(300); p.send({ t: 'drop', item: PLANKS, count: 5 }); await p.wait('drop_spawn'); await p.close(); await sleep(300);
  const file = path.join(server.dir, 'worlds', 'PILES.json'), saved = () => JSON.parse(fs.readFileSync(file, 'utf8')), world = saved();
  world.drops[0].born -= 400 * 86400e3; fs.writeFileSync(file, JSON.stringify(world));
  const q = await Player.join(server, 'Piler', 'PILES'), id = q.log.find((m) => m.t === 'init').drops[0].id; await sleep(1000);
  assert.ok(!q.log.some((m) => m.id === id && /^drop_(despawn|pickup)$/.test(m.t))); q.send({ t: 'drop', item: PLANKS, count: 1 }); assert.equal((await q.wait('drop_update')).count, 6);
  await q.close(); await sleep(300); assert.equal(saved().drops.length, 1); assert.equal(saved().drops[0].count, 6);
});

test('where very much lies, nothing is thrown away: what comes out of blocks joins a pile, and players are told', async () => {
  const { CROWDED } = await import('../server/drops.js'), p = await rich('Hoarder', 'HOARD', { [DIRT]: 60, [PLANKS]: 9 }); await sleep(300);
  const [px, py] = p.pos.map(Math.floor), strip = Math.floor(px / 32) * 32; p.send({ t: 'drop', item: PLANKS, count: 1 }); await p.wait('drop_spawn'); await p.close(); await sleep(300);
  // out of reach, up in the sky: a big pile of dirt, one of gems, one of seeds, and litter
  const file = path.join(server.dir, 'worlds', 'HOARD.json'), world = JSON.parse(fs.readFileSync(file, 'utf8')), born = Date.now() - 86400e3;
  const lie = (kind, item, count, i) => ({ id: i, kind, item, count, x: strip + (i % 32) + 0.5, y: 1 + Math.floor(i / 32) % 3 + 0.5, born });
  world.drops = [lie('item', DIRT, 200, 0), lie('gem', null, 50, 1), lie('item', seedIdFor(DIRT), 200, 2)]; while (world.drops.length < CROWDED) world.drops.push(lie('item', 3, 1, world.drops.length));
  fs.writeFileSync(file, JSON.stringify(world));
  const q = await Player.join(server, 'Hoarder', 'HOARD'), init = q.log.find((m) => m.t === 'init'), dirt = init.drops.find((d) => d.item === DIRT).id; assert.equal(init.drops.length, CROWDED);
  q.send({ t: 'drop', item: PLANKS, count: 5 }); await q.wait((m) => m.t === 'system' && /Too much lies/.test(m.text)); assert.equal(q.has(PLANKS), 8, 'kept');
  const at = [2, -2, 3, -3, 1, -1].map((d) => [px + d, py - 1]).find(([x, y]) => !q.fg[x + y * 100] && Math.floor(x / 32) * 32 === strip), more = () => q.log.some((m) => m.t === 'drop_update' && m.id === dirt && m.count > 200);
  for (let i = 0; i < 50 && !more(); i++) { await put(q, ...at, DIRT); for (let n = 0; n < 8 && q.fg[at[0] + at[1] * 100]; n++) { q.send({ t: 'hit', x: at[0], y: at[1], layer: 'fg' }); await sleep(200); } }
  assert.ok(more(), 'the block joined the pile'); assert.ok(!q.log.some((m) => m.t === 'drop_despawn')); await q.close(); await sleep(300);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).drops.length, CROWDED);
});

test('one address can only start so many new worlds, and only connect so often', async () => {
  const strict = makeServer({ NEW_WORLDS_PER_HOUR: 1, MAX_CONN_PER_IP: 5 }); await strict.start();
  const p = await Player.join(strict, 'Founder');
  for (let i = 0; i < 3; i++) { await p.ask({ t: 'enter', world: `LAND${i}` }, 'init'); const [px, py] = p.pos.map(Math.floor), at = [2, -2, 3, -3, 4, -4].map((d) => [px + d, py - 1]).find(([x, y]) => !p.fg[x + y * 100]); await put(p, ...at, DIRT); p.send({ t: 'exit' }); await p.quiet(80); }
  const from = p.log.length; p.send({ t: 'enter', world: 'LAND9' }); assert.match((await p.wait((m) => m.t === 'exited' && m.reason, from)).reason, /new worlds/);
  await p.ask({ t: 'enter', world: 'LAND1' }, 'init'); await p.close(); // the ones that are there stay open
  let refused = 0; for (let i = 0; i < 25; i++) await new Promise((done) => { const ws = new WebSocket(`ws://127.0.0.1:${strict.port}`); ws.on('open', () => ws.close()); ws.on('close', done); ws.on('error', () => { refused++; }); });
  assert.ok(refused >= 3, `${refused} refused`); await strict.end();
});

test('names that every object has are not for players', async () => {
  for (const name of ['__proto__', 'constructor']) await assert.rejects(Player.join(server, name), /reserved/);
});

test('ignoring somebody covers /me, and travelling to a friend is not walking there', async () => {
  const x = flatNear(5200), a = await rich('Scout', 'OPENWORLD', {}, x), b = await rich('Tourist', 'OPENWORLD', {});
  await a.chat('/friend Tourist'); await b.chat('/friend Scout'); await b.quiet(); b.send({ t: 'chat', text: '/friends' }); await b.wait((m) => m.t === 'dialog' && m.title === 'Friends'); await b.pressed('go:Scout'); await b.quiet();
  assert.ok(Math.abs(b.pos[0] - a.pos[0]) < 1); for (let i = 0; i < 4; i++) { stay(b); await sleep(70); }
  assert.ok(!b.log.some((m) => m.t === 'system' && /Trailblazer|Explorer/.test(m.text)));
  await b.chat('/ignore Scout'); const from = b.log.length; a.send({ t: 'chat', text: '/me shouts' }); await b.quiet(200); assert.ok(!b.log.slice(from).some((m) => /shouts/.test(m.text || '')));
  await a.close(); await b.close();
});
