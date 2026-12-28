// Auras: only admins have them, and the server decides whom they reach and what they do.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeServer, Player, sleep } from './harness.js';
import { AURAS, AURA_BY_K } from '../shared/auras.js';
import { MAIN_DOOR } from '../shared/blocks.js';

const files = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-auras-')); process.env.WORLDS_DIR = process.env.DATA_DIR = files; after(() => fs.rmSync(files, { recursive: true, force: true }));
const { World } = await import('../server/world.js');
const STONE = 3, server = makeServer();
before(() => server.start());
after(() => server.end());

const said = (p, from, re) => p.wait((m) => m.t === 'system' && re.test(m.text), from);
const move = (p) => { p.simT += 0.066; p.send({ t: 'move', pos: p.pos, facing: 1, ts: p.simT, n: p.n, held: 0, anim: {} }); };
// Moves like a browser that takes no notice of anything: `by` tiles each 1/15 s.
async function go(p, by, times) { const from = p.n; for (let i = 0; i < times; i++) { p.pos = [p.pos[0] + by, p.pos[1]]; move(p); await sleep(66); } await p.settled(); return p.n - from; }
let worlds = 0;
// An admin and a player at the door of a new world with level ground and no monsters.
async function pair(name, change = () => {}) {
  await (await Player.join(server, `${name}Adm`)).close(); await sleep(60);
  const file = path.join(server.dir, 'players', `${name}adm.json`.toLowerCase()), p = JSON.parse(fs.readFileSync(file)); p.role = 'admin'; fs.writeFileSync(file, JSON.stringify(p));
  const w = new World(`AURA${++worlds}`), floor = Math.floor(w.spawn.y); w.meta.monsters = false; w.trees = [];
  for (let x = 0; x < 100; x++) for (let y = 0; y < 52; y++) if (w.get(x, y, 'fg') !== MAIN_DOOR && y !== 51) w.set(x, y, y > floor ? STONE : 0, 'fg', true);
  change(w, floor); fs.mkdirSync(path.join(server.dir, 'worlds'), { recursive: true }); fs.writeFileSync(path.join(server.dir, 'worlds', `${w.name}.json`), JSON.stringify({ ...w.serialize(), drops: [] }));
  return [await Player.join(server, `${name}Adm`, w.name), await Player.join(server, name, w.name), w.name];
}
const end = (...all) => Promise.all(all.map((p) => p.close()));

test('only admins can have an aura, and everyone sees it, also those who come later', async () => {
  const [adm, it, world] = await pair('Seen');
  let from = it.log.length; await it.chat('/aura force'); await said(it, from, /No permission/); await it.quiet(); assert.ok(!it.log.some((m) => m.t === 'aura' || m.t === 'dialog' && m.key === 'auras'));
  it.send({ t: 'aura', k: 'force' }); await adm.quiet(); assert.ok(!adm.log.some((m) => m.t === 'aura'));
  await adm.chat('/aura nonsense'); await adm.chat('/aura constructor'); await adm.quiet(); assert.ok(!adm.log.some((m) => m.t === 'aura'));
  from = it.log.length; await adm.chat('/aura royal'); assert.deepEqual(await it.wait('aura', from), { t: 'aura', id: adm.id, k: 'royal' });
  const late = await Player.join(server, 'SeenLate', world); assert.equal(late.log.find((m) => m.t === 'init').players.find((p) => p.id === adm.id).aura, 'royal');
  // it goes along to another world, and the menu can end it
  from = adm.log.length; await adm.ask({ t: 'enter', world: `${world}B` }, 'init'); assert.equal((await adm.wait('aura', from)).k, 'royal');
  await adm.opens({ t: 'chat', text: '/aura' }); from = adm.log.length; adm.press('off'); assert.equal((await adm.wait('aura', from)).k, null);
  await adm.opens({ t: 'chat', text: '/aura' }); from = adm.log.length; adm.press('ok', { aura: 'life' }); assert.equal((await adm.wait('aura', from)).k, 'life');
  await end(adm, it, late);
});

test('whoever is no longer an admin loses the aura', async () => {
  const [adm, it] = await pair('Fired'); await adm.chat('/aura royal'); await adm.quiet();
  const from = adm.log.length; await adm.chat(`/setrole ${adm.name} player`); assert.equal((await adm.wait('aura', from)).k, null); await end(adm, it);
});

test('Force throws players back, and moves out those who ignore it', async () => {
  const [adm, it] = await pair('Push'); await go(it, 0.3, 4); let from = it.log.length;
  await adm.chat('/aura force'); assert.equal((await it.wait('push', from)).way, 1); assert.deepEqual((await adm.wait('aurahit')).to, [it.id]);
  for (let i = 0; i < 40 && !it.log.slice(from).some((m) => m.t === 'teleport'); i++) await go(it, 0, 2);
  await it.quiet(); assert.ok(it.pos[0] - adm.pos[0] > AURA_BY_K.force.reach, `${it.pos} is outside`);
  from = it.log.length; await it.quiet(900); assert.ok(!it.log.slice(from).some((m) => m.t === 'push'), 'nobody is pushed out there');
  // a ghost's aura rests
  await adm.chat('/ghost'); await adm.quiet(); from = it.log.length; await go(it, -0.4, 5); await it.quiet(200); assert.ok(!it.log.slice(from).some((m) => m.t === 'push'));
  await end(adm, it);
});

test('an honest browser that walks into Force again and again is never put back', async () => {
  const { LocalPlayer } = await import('../public/js/player.js'), [adm, it] = await pair('Honest');
  const body = new LocalPlayer({ w: 100, h: 52, minX: 0, maxX: 100, get: (x, y) => (y < 0 ? 0 : it.fg[x + y * 100]), doorAt: () => null }); body.teleport(it.pos); body.simT = it.simT;
  it.ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'push') setTimeout(() => body.blow(m.way), 80); }); // a slow connection
  let nearest = 99, last = performance.now(); const started = it.n;
  const play = async (ms, left, sees = () => {}) => { for (const stop = performance.now() + ms; performance.now() < stop;) { await sleep(60); const now = performance.now(); body.advance((now - last) / 1000, { left, right: !left, jumpHeld: false }); last = now; it.pos = [body.x, body.y]; it.simT = body.simT; it.send({ t: 'move', pos: it.pos, facing: 1, ts: body.simT, n: it.n, held: 0, anim: {} }); sees(); } };
  await play(1200, false); await adm.chat('/aura force'); const from = it.log.length;
  await play(6000, true, () => { nearest = Math.min(nearest, body.x - adm.pos[0]); });
  assert.ok(it.log.slice(from).filter((m) => m.t === 'push').length >= 3); assert.equal(it.n, started, 'never put back'); assert.ok(nearest > 1.5, `came as close as ${nearest}`);
  await end(adm, it);
});

test('no aura works through a wall', async () => {
  const [adm, it] = await pair('Wall', (w, floor) => { const x = Math.floor(w.spawn.x) + 2; for (let y = 0; y <= floor; y++) w.set(x, y, STONE, 'fg', true); });
  await go(it, 0.3, 4); const x = it.pos[0];
  // the admin goes to the other side of the wall as a ghost
  await adm.chat('/ghost'); await adm.quiet(); await go(adm, 0.7, 5); await adm.chat('/ghost'); await adm.quiet(); assert.ok(adm.pos[0] > x + 1.5);
  const from = it.log.length; await adm.chat('/aura force'); await it.quiet(900); assert.ok(!it.log.slice(from).some((m) => m.t === 'push')); await end(adm, it);
});

test('Frost slows, and running through it is refused', async () => {
  const [adm, it] = await pair('Cold'); await go(it, 0.1, 5); assert.equal(await go(it, 0.02, 3), 0);
  const from = it.log.length; await adm.chat('/aura frost'); assert.ok((await it.wait('chill', from)).ms >= 1500); await go(it, 0, 20);
  assert.equal(await go(it, 0.2, 6), 0, 'walking slowly is fine'); assert.ok(await go(it, -0.5, 6) > 0, 'running is not');
  await adm.chat('/aura off'); await go(it, 0, 14); assert.equal(await go(it, 0.4, 5), 0, 'over'); await end(adm, it);
});

test('Flame and Storm hurt but knock nobody out, and Life heals', async () => {
  const [adm, it] = await pair('Hurt'); await go(it, 0.3, 4); await sleep(3200);
  let from = it.log.length; await adm.chat('/aura flame'); assert.equal((await it.wait('vital', from)).hp, 95);
  await it.wait((m) => m.t === 'vital' && m.hp === 90, from); from = it.log.length; await adm.chat('/aura storm'); const hit = await it.wait((m) => m.t === 'vital' && Number.isFinite(m.from), from); assert.ok(hit.hp < 90);
  assert.ok(!adm.log.some((m) => m.t === 'vital'), 'not the admin'); await sleep(200);
  from = it.log.length; await adm.chat('/aura life'); const a = await it.wait('vital', from), b = await it.wait((m) => m.t === 'vital' && m.hp > a.hp, from); assert.ok(b.hp > a.hp);
  // never where the owner turned fighting off
  await end(adm, it);
  const [adm2, it2] = await pair('Calm', (w) => { w.meta.peace = true; }); await go(it2, 0.3, 4); await sleep(3200); from = it2.log.length;
  await adm2.chat('/aura flame'); await it2.quiet(1300); await adm2.chat('/aura storm'); await it2.quiet(1300); assert.ok(!it2.log.slice(from).some((m) => m.t === 'vital')); await end(adm2, it2);
});

test('a full crowd around an admin costs the server little', async () => {
  const { makeAuras } = await import('../server/features/auras.js'); let sent = 0;
  const world = { name: 'CROWD', minX: 0, maxX: 100, doors: {}, locks: [], get: () => 0 }, all = [], room = { world, nearby: () => all };
  const make = (i, role) => ({ profile: { name: `P${i}`, role, equipped: {} }, player: { id: i, pos: [50 + (i % 40 - 20) * 0.1, 10] }, roomRef: room, memo: {} });
  for (let i = 0; i < 200; i++) all.push(make(i, i ? 'player' : 'admin'));
  const g = { memo: (ws) => ws.memo, say() {}, send: () => sent++, broadcast: () => sent++, blow() {}, teleport() {}, hasAccess: () => false, isStaff: () => false, bodyCollides: () => false, items: { stop() {} }, games: { stopRace() {} }, mobs: { wound() {}, heal() {}, hurting: (c) => (c.hp ?? 100) < 100 }, fights: { peace: () => null }, wands: { isFrozen: () => false, openWay: () => true } };
  const auras = makeAuras(g); for (const { k } of AURAS) {
    auras.command(all[0], 'aura', ['/aura', k]); sent = 0; const t0 = performance.now(); for (let i = 0; i < 150; i++) auras.tick(1e6 + i * 66); const ms = (performance.now() - t0) / 150;
    assert.ok(ms < 5, `${k}: ${ms} ms a tick`); assert.ok(sent < 200 * 16, `${k}: ${sent} messages in ten seconds`);
  }
});
