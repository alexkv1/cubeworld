// The Open World: endless, shared, with small locks only.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, Player, sleep } from './harness.js';
import { isSolid, getBlockDef, TREASURE, SMALL_LOCK, HUGE_LOCK, STORAGE, MAIN_DOOR, WEATHER_RAIN, DISPLAY, POPPY } from '../shared/blocks.js';
import { WORLD_LOCK } from '../shared/items.js';

const ADMIN = 'open-world-admin';
const server = makeServer({ ADMIN_CODE: ADMIN });
before(() => server.start());
after(() => server.end());

const profileFile = (name) => path.join(server.dir, 'players', name.toLowerCase() + '.json');
const GROUND = 52;
// Join, get items, and arrive at x as if they had left from there.
async function settler(name, x, items = {}) {
  const first = await Player.join(server, name); await first.close(); await sleep(60);
  const p = JSON.parse(fs.readFileSync(profileFile(name)));
  Object.assign(p.inventory, items); if (x !== undefined) p.openAt = [x + 0.5, groundAt(x) - 0.001];
  fs.writeFileSync(profileFile(name), JSON.stringify(p));
  return Player.join(server, name, 'OPENWORLD');
}
const { surfaceAt: groundAt, OpenWorld } = await (async () => { process.env.WORLDS_DIR = fs.mkdtempSync('/tmp/cw-open-'); process.env.DATA_DIR = process.env.WORLDS_DIR; return import('../server/openworld.js'); })();
after(() => fs.rmSync(process.env.WORLDS_DIR, { recursive: true, force: true }));
// A flat piece of dry land, so tests can build without looking at the terrain.
const land = new OpenWorld();
const bare = (id) => !id || getBlockDef(id).clings; // flowers don't count
function flatNear(from, reach = 4) {
  const dry = (x, y) => { land.loadAround(x, 1, () => {}); return groundAt(x) === y && isSolid(land.get(x, y)) && [1, 2, 3, 4, 5, 6].every((up) => !land.get(x, y - up) && bare(land.get(x, y - up, 'bg'))) && !land.trees.some((t) => t.x === x); };
  for (let x = from; ; x++) if (Array.from({ length: 2 * reach + 1 }, (_, i) => dry(x - reach + i, groundAt(x))).every(Boolean)) return x;
}
const system = (p, from, re) => p.wait((m) => m.t === 'system' && re.test(m.text), from);
async function place(p, x, y, item) { const from = p.log.length; p.send({ t: 'place', x, y, item, layer: 'fg' }); await p.quiet(90); return p.log.slice(from); }
const placed = (log, item) => log.some((m) => m.t === 'block' && m.type === item);

test('terrain does not depend on the order in which it is made', async () => {
  const a = new OpenWorld(), b = new OpenWorld();
  for (let c = -6; c <= 6; c++) a.load(c); for (let c = 6; c >= -6; c--) b.load(c);
  for (let c = -6; c <= 6; c++) assert.deepEqual(a.packed(a.columns.get(c)), b.packed(b.columns.get(c)));
  assert.equal(a.get(0, groundAt(0)), MAIN_DOOR);
  assert.equal(a.get(500, 40), 16, 'what is not loaded is solid');
  assert.equal(a.set(500, 40, 0), false);
});

test('players walk on and on, and get the world a part at a time', async () => {
  const p = await Player.join(server, 'Walker', 'OPENWORLD');
  assert.equal(p.world.open, true);
  assert.deepEqual([...p.cols.keys()].sort((a, b) => a - b), [-2, -1, 0, 1, 2]);
  assert.equal(p.at(0, groundAt(0)), MAIN_DOOR);
  p.pos = [p.pos[0], p.pos[1] - 0.001];
  await p.walk(-104); // past negative columns too, over natural ground
  assert.ok(p.cols.has(-6) && !p.cols.has(1), [...p.cols.keys()].join());
  await p.close(); await sleep(60);
  const back = await Player.join(server, 'Walker', 'OPENWORLD');
  assert.ok(Math.abs(back.pos[0] + 104) < 1, 'you come back where you left');
  assert.equal(back.log.find((m) => m.t === 'init').resumed, true); assert.equal(p.log.find((m) => m.t === 'init').resumed, false);
  back.send({ t: 'chat', text: '/respawn' }); await back.quiet(100); await back.close(); await sleep(60); // until you go back to the door
  const third = await Player.join(server, 'Walker', 'WILDERNESS'); assert.equal(third.pos[0], 0.5); await third.close();
});

test('world locks are refused, small locks protect a base, and only a few per player', async () => {
  const x = flatNear(400), y = groundAt(x) - 1;
  const owner = await settler('Owner', x, { [WORLD_LOCK]: 1, 138: 1, [SMALL_LOCK]: 9, [STORAGE]: 2, [WEATHER_RAIN]: 1, 6: 50 });
  { const from = owner.log.length; for (const id of [WORLD_LOCK, 138]) assert.ok(!placed(await place(owner, x + 2, y, id), id)); await system(owner, from, /belongs to everyone/); }
  assert.ok(!placed(await place(owner, x + 2, y, WEATHER_RAIN), WEATHER_RAIN));
  assert.ok(!placed(await place(owner, x + 2, y, STORAGE), STORAGE), 'machines need a lock');
  assert.ok(placed(await place(owner, x + 2, y, SMALL_LOCK), SMALL_LOCK));
  assert.ok(placed(await place(owner, x + 1, y, STORAGE), STORAGE));

  const thief = await settler('Thief', x - 2, { 6: 9 });
  assert.ok(thief.seen.has('Owner'));
  thief.send({ t: 'hit', x: x + 1, y: y + 1, layer: 'fg' }); await system(thief, 0, /locked/);
  assert.ok(!placed(await place(thief, x + 1, y - 1, 6), 6));
  assert.ok(placed(await place(thief, x - 4, y, 6), 6), 'outside the lock anyone can build');
  for (let i = 0; i < 4; i++) { owner.send({ t: 'hit', x: x - 4, y, layer: 'fg' }); await sleep(180); }
  assert.equal(thief.at(x - 4, y), 0, 'and break what others built');

  // a full machine keeps the lock in place
  await owner.opens({ t: 'interact', x: x + 1, y }); await owner.pressed('in:6', { n: 1 });
  const from = owner.log.length; owner.send({ t: 'hit', x: x + 2, y, layer: 'fg' }); await system(owner, from, /Empty the machines/);
  await owner.pressed('out:6', { n: 0 }); owner.press('');
  await thief.close(); await owner.close(); await sleep(60);

  const p = JSON.parse(fs.readFileSync(profileFile('Owner'))); assert.equal(p.bases.length, 1);
  const hoarder = await settler('Hoarder', flatNear(-3000), { [SMALL_LOCK]: 9 });
  const hx = Math.floor(hoarder.pos[0]), hy = Math.floor(hoarder.pos[1]); let n = 0;
  for (const [dx, dy] of [[-3, 0], [3, 0], [-2, -5], [3, -5], [0, 5], [5, 5], [-5, 5]]) { const at = hoarder.log.length; if (placed(await place(hoarder, hx + dx, hy + dy, SMALL_LOCK), SMALL_LOCK)) n++; else if (n >= 5) await system(hoarder, at, /already have 5/); }
  assert.ok(n >= 2 && n <= 5, `${n} locks`); await hoarder.close();
});

test('the lobby, 60 blocks around the Main Door in every direction, can’t be changed', async () => {
  const top = groundAt(0), g = (x) => groundAt(x) - 1, W = 6;
  const p = await settler('Griefer', 58, { [W]: 20, 1006: 3, [SMALL_LOCK]: 2, 40: 1 }), init = p.log.find((m) => m.t === 'init');
  assert.deepEqual(init.world.lobby, { x0: -60, y0: 0, x1: 60, y1: top + 60 }); assert.deepEqual(init.safe, init.world.lobby);
  const refused = async (what, re) => { const from = p.log.length; p.send(what); await system(p, from, re); assert.ok(!p.log.slice(from).some((m) => ['block', 'crack', 'tree_spawn', 'lock_add'].includes(m.t)), JSON.stringify(what)); await sleep(1600); };
  const { roadAt } = await import('../server/lobby/index.js'); // the floor is there in every look
  await refused({ t: 'hit', x: 59, y: roadAt(59), layer: 'fg' }, /lobby can’t be changed. Walk 3 blocks right/);
  await refused({ t: 'place', x: 60, y: g(60) - 1, item: W, layer: 'fg' }, /lobby/);
  await refused({ t: 'place', x: 59, y: g(60) - 1, item: W, layer: 'fg' }, /lobby/); await refused({ t: 'hit', x: 59, y: g(60) - 1, layer: 'bg' }, /lobby/); // the wallpaper
  await refused({ t: 'plant', x: 59, y: g(59), seed: 1006 }, /lobby/);
  assert.ok(placed(await place(p, 61, g(61) - 1, W), W), 'one step further, anyone can build');
  // the strip beside it stays free of locks
  const from = p.log.length; assert.ok(!placed(await place(p, 61, g(61) - 2, SMALL_LOCK), SMALL_LOCK)); await system(p, from, /at least 73 blocks/); await p.close();
  for (const [x, ok] of [[72, false], [73, true]]) { const q = await settler(`Edge${x}`, x - 2, { [SMALL_LOCK]: 1 }); assert.equal(placed(await place(q, x, g(x) - 1, SMALL_LOCK), SMALL_LOCK), ok, String(x)); await q.close(); }
});

test('without ghost mode, admins can’t change the lobby, but still can outside', async () => {
  const s = await settler('Boss', 58, { 6: 5 }), g = (x) => groundAt(x) - 1; await s.chat(`/admin ${ADMIN}`); await s.quiet(100);
  let from = s.log.length; s.send({ t: 'place', x: 60, y: g(60) - 1, item: 6, layer: 'fg' }); await system(s, from, /only be changed in ghost mode/); assert.equal(s.at(60, g(60) - 1), 0);
  assert.ok(placed(await place(s, 61, g(61) - 2, 6), 6)); await sleep(1600);
  from = s.log.length; s.send({ t: 'hit', x: 59, y: 43, layer: 'fg' }); await system(s, from, /only be changed in ghost mode/); assert.ok(!s.log.slice(from).some((m) => m.t === 'crack' || m.t === 'block'));
  await s.chat('/ghost'); await s.quiet(100); assert.ok(placed(await place(s, 60, g(60) - 1, 6), 6)); s.send({ t: 'hit', x: 60, y: g(60) - 1, layer: 'fg' }); await s.quiet(200); assert.equal(s.at(60, g(60) - 1), 0); await s.close();
});

test('a damaged lobby is put back once, also what staff wrote on its signs, but not what a lock protects', () => {
  const dir = path.join(process.env.WORLDS_DIR, 'open'), file = path.join(dir, '0.json'), w = new OpenWorld(), c = w.load(0), whole = new OpenWorld(); whole.load(0); fs.mkdirSync(dir, { recursive: true });
  for (let x = 1; x < 32; x++) for (let y = 30; y < 70; y++) if (w.get(x, y) !== MAIN_DOOR) { w.set(x, y, x % 3 ? 0 : 6); w.set(x, y, 0, 'bg'); }
  const [fg, bg] = w.packed(c), lock = { x: 5, y: 40, x0: 4, x1: 6, y0: 39, y1: 41, owner: 'A', type: 'small' };
  const load = (lobby) => { fs.writeFileSync(file, JSON.stringify({ v: 4, lobby, fg, bg, extras: { locks: [lock], signs: { '2,51': 'rude' } } })); const n = new OpenWorld(); n.load(0); return n; };
  const was = load('hotel'), now = load('hotel/2'); fs.rmSync(file);
  for (let x = 1; x < 32; x++) for (let y = 0; y < 58; y++) if (x < 4 || x > 6 || y < 39 || y > 41) { assert.equal(was.get(x, y, 'bg'), whole.get(x, y, 'bg'), `${x},${y}`); if (y < 53) assert.equal(was.get(x, y), whole.get(x, y), `${x},${y}`); }
  assert.equal(was.signText('2,51'), whole.signText('2,51')); assert.equal(was.get(5, 40), 0, 'inside a lock'); assert.equal(now.get(10, 43), 0, 'done once'); assert.ok(was.columns.get(0).changed);
});

test('the example lock in the lobby can’t be broken or used, and has no owner', async () => {
  const p = await settler('Curious', 22); await p.close();
  const f = profileFile('Curious'), saved = JSON.parse(fs.readFileSync(f)); saved.openAt = [21.5, 42.999]; fs.writeFileSync(f, JSON.stringify(saved));
  const c = await Player.join(server, 'Curious', 'OPENWORLD'); assert.equal(c.at(22, 40), SMALL_LOCK);
  const from = c.log.length; for (let i = 0; i < 12; i++) { c.send({ t: 'hit', x: 22, y: 40, layer: 'fg' }); await sleep(150); }
  await system(c, from, /lobby can’t be changed/); assert.equal(c.at(22, 40), SMALL_LOCK); assert.ok(!c.log.slice(from).some((m) => m.t === 'crack'));
  const at = c.log.length; c.send({ t: 'wrench', x: 22, y: 40 }); await system(c, at, /only here to look at/); await c.close();
});

test('staff own the lobby: they build it, set it up and close its doors', async () => {
  const GATE = 144, y = groundAt(10) - 1, s = await settler('Mason', 10, { 6: 5, [STORAGE]: 1, 40: 1, [GATE]: 1, [SMALL_LOCK]: 1 });
  await s.chat(`/admin ${ADMIN}`); await s.quiet(100); s.chat('/ghost'); await s.quiet(100);
  for (const [dx, id] of [[1, 6], [2, STORAGE], [-1, 40], [-2, GATE]]) assert.ok(placed(await place(s, 10 + dx, y - 1, id), id), String(id));
  await s.opens({ t: 'wrench', x: 9, y: y - 1 }); await s.pressed('ok', { text: 'Welcome' }); await s.quiet(100);
  const v = await settler('Visitor', 10, { 6: 1 });
  const read = v.log.length; v.send({ t: 'wrench', x: 9, y: y - 1 }); assert.equal((await v.wait('signtext', read)).text, 'Welcome');
  for (const x of [8, 9, 11, 12]) for (let i = 0; i < 3; i++) { v.send({ t: 'hit', x, y: y - 1, layer: 'fg' }); await sleep(60); }
  assert.ok(!v.log.some((m) => m.t === 'crack' || m.t === 'dialog'));
  const { allowedAt } = await import('../shared/access.js'); assert.equal(allowedAt(v.world, [], 'Visitor', 8, y - 1), false); assert.equal(allowedAt(v.world, [], 'Visitor', 70, y), true);
  for (let i = 0; i < 6 && s.at(11, y - 1); i++) { s.send({ t: 'hit', x: 11, y: y - 1, layer: 'fg' }); await sleep(180); }
  assert.equal(s.at(11, y - 1), 0); await v.close(); await s.close();
});

test('a base that already reaches into the lobby stays, and its owner can take it down', async () => {
  const x = 62, y = groundAt(x) - 1, W = 6, s = await settler('Oldtimer', 60, { [SMALL_LOCK]: 1, [W]: 3 });
  await s.chat(`/admin ${ADMIN}`); await s.quiet(100); s.chat('/ghost'); await s.quiet(100);
  assert.ok(placed(await place(s, x, y - 1, SMALL_LOCK), SMALL_LOCK)); assert.ok(placed(await place(s, 60, y - 1, W), W)); await s.close(); await sleep(60);
  const f = profileFile('Oldtimer'), p = JSON.parse(fs.readFileSync(f)); p.role = 'player'; fs.writeFileSync(f, JSON.stringify(p));
  const o = await Player.join(server, 'Oldtimer', 'OPENWORLD'), hit = async (hx, hy) => { for (let i = 0; i < 8; i++) { o.send({ t: 'hit', x: hx, y: hy, layer: 'fg' }); await sleep(150); } return o.at(hx, hy); };
  assert.equal(o.at(x, y - 1), SMALL_LOCK); assert.notEqual(await hit(60, groundAt(60)), 0, 'not the land'); assert.ok(!placed(await place(o, 60, y - 2, W), W), 'nothing new');
  assert.equal(await hit(60, y - 1), 0, 'what they built'); assert.equal(await hit(x, y - 1), 0, 'and the lock'); await o.close();
});

test('pits from before the lobby was protected are filled once, and what was built stays', () => {
  const w = new OpenWorld(), c = w.load(0), top = groundAt(20), dir = path.join(process.env.WORLDS_DIR, 'open'), file = path.join(dir, '0.json');
  for (let y = top; y < top + 12; y++) for (const x of [20, 21, 25, 26]) w.set(x, y, 0);
  w.set(25, top + 5, 6, 'bg'); w.set(20, top - 1, 6); w.set(28, top + 3, 0);
  w.set(29, top - 1, 6); const [fg, bg] = w.packed(c), lock = { x: 30, y: top, x0: 28, x1: 31, y0: top - 2, y1: top + 4, owner: 'A', type: 'small' };
  const load = (v) => { fs.writeFileSync(file, JSON.stringify({ v, lobby: v > 2 ? 'hotel/2' : undefined, fg, bg, extras: { locks: [lock] } })); const n = new OpenWorld(); n.load(0); return n; };
  const old = load(2), now = load(3); fs.rmSync(file); land.loadAround(20, 1, () => {});
  for (let y = top; y < top + 12; y++) for (const x of [20, 21]) { assert.equal(old.get(x, y), land.get(x, y)); assert.equal(now.get(x, y), 0, 'staff may dig rooms'); }
  assert.equal(old.get(25, top + 5), 0, 'a room with a wall'); assert.notEqual(old.get(20, top - 1), 6, 'the lobby is built over what stood there'); assert.equal(now.get(20, top - 1), 6, 'but only once'); assert.equal(old.get(29, top - 1), 6, 'a house inside a lock'); assert.equal(old.get(28, top + 3), 0, 'inside a lock');
});

test('you can walk out of the lobby both ways, and find a tall tree outside', async () => {
  const { LocalPlayer } = await import('../public/js/player.js'); land.loadAround(0, 4, () => {});
  for (const way of [1, -1]) {
    let tree = 0;
    for (let x = 0; Math.abs(x) <= 75; x += way) if (Math.abs(x) > 60 && land.get(x, groundAt(x) - 2) === 5) tree ||= Math.abs(x);
    assert.ok(tree && tree <= 70, `first tree at ${tree}`);
    // hold the arrow key, and jump when something is in the way
    const p = new LocalPlayer(land); p.teleport([0.5, groundAt(0) - 0.001]); let still = 0, t = 0;
    for (; Math.abs(p.x) < 61.5; t++) { const was = p.x; if (still > 5) p.onJump(); p.update(1 / 120, { left: way < 0, right: way > 0, jumpHeld: true }); still = Math.abs(p.x - was) < 0.001 ? still + 1 : 0; assert.ok(t < 120 * 25, `stuck at ${p.x}`); }
  }
});

test('every look of the lobby is complete: signs to walk on, boards that fit, and a way out and back up', async () => {
  const { lobby, LOOKS, roadAt, REACH, floorRow } = await import('../server/lobby/index.js'), { FLOORS } = await import('../server/lobby/exhibits.js'), { getItem } = await import('../shared/items.js'), { LocalPlayer } = await import('../public/js/player.js'), { blockSpecial, isOneWay } = await import('../shared/blocks.js');
  for (const name of Object.keys(LOOKS)) {
    const { tiles, signs, boards } = lobby(name), get = (x, y, l = 'fg') => tiles.get(`${x},${y}`)?.[l === 'bg' ? 1 : 0] ?? (y >= roadAt(Math.max(-REACH, Math.min(REACH, x))) ? 3 : 0);
    const shown = boards.filter((b) => b.kind === 'case'); assert.equal(boards.length - shown.length, LOOKS[name].floors ? 15 : 12); assert.equal(shown.length, LOOKS[name].floors ? 12 : 0);
    for (const c of shown) assert.ok(getItem(c.item) && c.rarity >= 5 && c.how.length <= 110 && !/undefined|NaN|Infinity/.test(c.how), `${c.title}: ${c.how}`);
    for (const [k, text] of Object.entries(signs)) { const [x, y] = k.split(',').map(Number); assert.equal(blockSpecial(get(x, y)), 'sign', `${name} ${k}`); assert.ok(text && text.length <= 140); assert.ok(isSolid(get(x, y + 1)) || isOneWay(get(x, y + 1)), `${name} ${k} floats`); }
    for (const b of boards) if (b.kind !== 'lock') for (let x = b.x; x < b.x + b.w; x++) for (let y = Math.floor(b.y); y < b.y + b.h; y++) assert.ok(!get(x, y), `${name}: something stands before ${b.title}`);
    const world = { w: 1e6, minX: -1e6, maxX: 1e6, h: 160, has: () => true, get, doorAt: () => null }, p = new LocalPlayer(world), run = (n, keys, until) => { for (let i = 0; i < n * 120; i++) { if (i % 20 === 0 && keys.jumpHeld) p.onJump(); p.update(1 / 120, keys); if (p.onGround && until()) return true; } return false; };
    p.canPass = () => false;
    for (const way of [1, -1]) { p.teleport([0.5, 51.999]); assert.ok(run(25, { left: way < 0, right: way > 0, jumpHeld: true }, () => Math.abs(p.x) > 60), `${name}: stuck at ${p.x}`); }
    p.teleport([9, 51.999]); assert.ok(run(6, { jumpHeld: true }, () => p.y < 43.1), `${name}: no way up`);
    if (LOOKS[name].floors) for (const [i] of FLOORS.entries()) { const y = floorRow(i); assert.ok(run(6, { jumpHeld: true }, () => p.y < y + 0.1), `${name}: no way up to floor ${i}`); }
    if (LOOKS[name].floors) { p.teleport([9, 42.999]); assert.ok(run(20, { right: true, jumpHeld: false }, () => p.x > 34 && p.y > 48.9), `${name}: no way past the lock and down to the road: ${p.x} ${p.y}`); p.teleport([9, floorRow(2) - 0.001]); }
    if (LOOKS[name].floors) assert.ok(run(20, { down: true, jumpHeld: false }, () => p.y > 51.9), `${name}: no way down from the top floor`);
    p.teleport([-8, 51.999]); assert.ok(run(4, { down: true, jumpHeld: false }, () => p.y > 57.9), `${name}: no way down`); assert.ok(run(6, { jumpHeld: true }, () => p.y < 52.1), `${name}: no way back up`);
  }
});

test('trees are solid, and stored land gets solid ones where they still stand', () => {
  const FENCE = 6, LOG = 5, w = new OpenWorld(); w.loadAround(300, 3, () => {}); const cx = 9, dir = path.join(process.env.WORLDS_DIR, 'open'), file = path.join(dir, `${cx}.json`);
  const roots = []; for (let x = cx * 32 + 3; x < cx * 32 + 29; x++) if (w.wildTree(x).tiles.length) roots.push(x); assert.ok(roots.length >= 3, `${roots}`);
  for (const x of roots) for (const [tx, ty] of w.wildTree(x).tiles) assert.ok(isSolid(w.get(tx, ty)));
  // as it was stored before: all of it in the background
  const c = w.load(cx), tiles = new Map(roots.flatMap((x) => w.wildTree(x).tiles.map((t) => [`${t[0]},${t[1]}`, t])));
  for (const [tx, ty, id] of tiles.values()) if (tx >> 5 === cx) { w.set(tx, ty, 0); w.set(tx, ty, id, 'bg'); }
  const [cut, owned, plain] = roots, y = (x) => groundAt(x) - 1;
  w.set(cut, y(cut), 0, 'bg'); w.set(plain, y(plain) - 1, FENCE);
  const lock = { owner: 'A', type: 'small', x: owned, y: y(owned), x0: owned, x1: owned, y0: y(owned) - 1, y1: y(owned) }, sown = { blockId: 1, x: plain, y: y(plain), planted: 1, growSeconds: 9 };
  const [fg, bg] = w.packed(c); fs.mkdirSync(dir, { recursive: true });
  const load = (v) => { fs.writeFileSync(file, JSON.stringify({ v, fg, bg, extras: { locks: [lock], trees: [sown] } })); const n = new OpenWorld(); n.load(cx); return n; };
  const old = load(3), now = load(4); fs.rmSync(file);
  assert.equal(now.get(owned, y(owned)), 0, 'done once');
  assert.equal(old.get(cut, y(cut)), 0, 'what was cut stays cut'); assert.equal(old.get(cut, y(cut) - 1), w.get(cut, y(cut) - 1, 'bg')); assert.equal(old.get(cut, y(cut) - 1, 'bg'), 0);
  for (const up of [0, 1]) { assert.equal(old.get(owned, y(owned) - up), 0, 'inside a lock nothing changes'); assert.ok(old.get(owned, y(owned) - up, 'bg')); }
  assert.equal(old.get(plain, y(plain) - 1), FENCE); assert.equal(old.get(plain, y(plain)), 0, 'a planted tree keeps its place');
  assert.ok(old.columns.get(cx).changed); assert.ok(old.treeAbove(owned, y(owned)).every(([tx, ty, id, layer]) => old.get(tx, ty, layer) === id));
});

test('players far apart do not hear each other, and meet when one travels to the other', async () => {
  const x = flatNear(9000), a = await settler('Near', x, { 6: 5 }), b = await settler('Far', -900, {});
  assert.ok(!a.seen.has('Far') && !b.seen.has('Near'));
  const from = b.log.length;
  a.send({ t: 'chat', text: 'hello?' }); assert.ok(placed(await place(a, x + 2, groundAt(x) - 1, 6), 6));
  assert.ok(!b.log.slice(from).some((m) => m.t === 'chat' || m.t === 'block' || m.t === 'moves'));
  await b.chat(`/admin ${ADMIN}`); const at = a.log.length;
  b.send({ t: 'chat', text: '/tp Near' }); await a.wait((m) => m.t === 'join' && m.name === 'Far', at);
  await b.wait(() => b.seen.has('Near')); assert.equal(b.at(x + 2, groundAt(x) - 1), 6);
  const later = b.log.length; a.send({ t: 'chat', text: 'hi!' }); await b.wait('chat', later);
  // and back: each forgets the other
  const gone = a.log.length; b.send({ t: 'chat', text: '/respawn' }); await a.wait('leave', gone);
  await b.wait((m) => m.t === 'coloff' && m.players.includes(a.id)); await a.close(); await b.close();
});

test('admins teleport a number of blocks one way', async () => {
  // the role comes from the file: the admin code can only be tried a few times
  const as = async (role) => { if (p) await p.close(); const f = JSON.parse(fs.readFileSync(profileFile('Jumper'))); f.role = role; fs.writeFileSync(profileFile('Jumper'), JSON.stringify(f)); p = await Player.join(server, 'Jumper', 'OPENWORLD'); };
  let p = await settler('Jumper', flatNear(3000)); const tp = async (text) => { await sleep(1250); const said = (await p.chat(text)).text; await p.settled(); return said; };
  const fits = () => { const x0 = Math.floor(p.pos[0] - 0.25), x1 = Math.floor(p.pos[0] + 0.25), y = Math.floor(p.pos[1] - 0.06); for (let x = x0; x <= x1; x++) assert.ok(!isSolid(p.at(x, y)), `in a block at ${p.pos}`); };
  let [x, y] = p.pos;
  assert.match(await tp('/tp right 10'), /No permission/);
  await as('mod'); [x, y] = p.pos;
  assert.match(await tp('/tp right 10'), /No permission/); assert.deepEqual(p.pos, [x, y]);
  await as('admin'); [x, y] = p.pos;
  for (const [text, by] of [['/tp right 500', 500], ['/tp left 1200', -1200], ['/tp 7 RIGHT', 7]]) {
    assert.match(await tp(text), /^Teleported [\d,]+ blocks (left|right)/); x += by;
    assert.ok(Math.abs(p.pos[0] - x) < 1e-6, text); await p.quiet(60); fits();
  }
  y = p.pos[1]; assert.match(await tp('/tp up 12'), /12 blocks up\.$/); assert.ok(Math.abs(p.pos[1] - (y - 12)) < 1e-6);
  y = p.pos[1]; const said = await tp('/tp down 60'); // into the ground: a cave, or no room at all
  if (/no room/.test(said)) assert.equal(p.pos[1], y); else { assert.ok(p.pos[1] > y); fits(); }
  for (const bad of ['/tp right', '/tp', '/tp right -5', '/tp up 1.5']) assert.match(await tp(bad), /Usage/, bad);
  assert.match(await tp('/tp Nobody'), /not found/);
  await tp('/ghost'); await p.quiet(50); y = p.pos[1]; await tp('/tp down 30'); assert.ok(Math.abs(p.pos[1] - (y + 30)) < 1e-6, 'a ghost goes exactly there');
  assert.match(await tp('/tp right 99999999999'), /edge of the world/); assert.equal(p.pos[0], 999999.5);
  await p.ask({ t: 'enter', world: 'JUMPLAND' }, 'init'); await p.quiet(60);
  assert.match(await tp('/tp left 5000'), /edge of the world/); assert.equal(p.pos[0], 0.5);
  await p.close();
});

test('entrances let in the people a lock allows', async () => {
  const x = flatNear(2100), y = groundAt(x) - 1, GATE = 144;
  const a = await settler('Keeper', x, { [SMALL_LOCK]: 1, [GATE]: 4 }), b = await settler('Guest', x - 2);
  await place(a, x + 3, y, SMALL_LOCK); for (const up of [0, 1, 2]) await place(a, x + 2, y - up, GATE);
  await b.walk(x + 0.9); const n = b.n; b.simT += 0.07; b.send({ t: 'move', pos: [x + 1.95, b.pos[1]], facing: 1, ts: b.simT, n, held: 0, anim: {} }); await b.wait((m) => m.t === 'teleport' && m.n > n);
  a.send({ t: 'wrench', x: x + 3, y }); await a.wait((m) => m.t === 'dialog' && /lock/.test(m.title)); assert.match(a.labels(), /Guest/);
  const at = b.log.length; await a.pressed('add:Guest', { public: false });
  assert.deepEqual((await b.wait('lock_update', at)).lock.access, ['Guest']);
  b.canPass = () => true; await b.walk(x + 2.6); await a.close(); await b.close();
});

test('a cut trunk brings its whole tree down, but no wall that somebody built', async () => {
  land.loadAround(300, 3, () => {}); const LOG = 5, LEAF = 7; let x = 260;
  const trunk = (x) => { const y = land.surfaceAt(x) - 1; return [1, 2].every((i) => land.get(x, y - i + 1) === LOG) && y; }; while (!trunk(x)) x++; const y = trunk(x);
  const tree = land.treeAbove(x, y); assert.ok(tree.length > 5 && tree.some(([, , id]) => id === LEAF) && tree.every(([tx, ty]) => Math.abs(tx - x) <= 4 && ty < y));
  const p = await settler('Lumber', x + 1, { [LOG]: 3 }); await p.quiet();
  const chop = async (cx, cy, layer = 'fg') => { const at = p.log.length; for (let i = 0; i < 9 && !p.log.slice(at).some((m) => m.t === 'block' && !m.type && m.x === cx && m.y === cy); i++) { p.send({ t: 'hit', x: cx, y: cy, layer }); await sleep(190); } await p.quiet(); };
  await chop(x, y); const fell = p.log.filter((m) => m.t === 'block' && !m.type); assert.equal(fell.length >= tree.length + 1, true, `${fell.length} of ${tree.length + 1}`);
  for (const i of [0, 1]) { p.send({ t: 'place', x: x + 1, y: y - i, item: LOG, layer: 'bg' }); await p.quiet(); }
  const from = p.log.length; await chop(x + 1, y, 'bg'); assert.equal(p.log.slice(from).filter((m) => m.t === 'block' && !m.type).length, 1, 'only the one that was hit'); await p.close();
});

test('cut trees grow back, but not through what somebody built there', () => {
  const w = new OpenWorld(); w.loadAround(300, 3, () => {}); let x = 290; while (w.wildTree(x).tiles.length < 8) x++;
  // one tree comes back at a time, and neighbours can share leaves
  const { tiles } = w.wildTree(x), cx = x >> 5, [, y] = tiles[0], cut = () => { for (const [tx, ty] of tiles) w.set(tx, ty, 0); }, grow = () => { let n = 0; for (let g; (g = w.regrow(cx)).length;) n += g.length; return n; }, stands = () => tiles.every(([tx, ty, id]) => w.get(tx, ty) === id);
  assert.deepEqual(w.regrow(cx), [], 'nothing is missing'); cut(); assert.equal(grow(), tiles.length); assert.ok(stands());
  cut(); w.set(x, y - 1, 6); grow(); assert.ok(!stands(), 'a block stands there'); w.set(x, y - 1, 0);
  w.locks.push({ id: 1, owner: 'A', x, y, x0: x - 2, x1: x + 2, y0: y - 2, y1: y + 2 }); grow(); assert.ok(!stands(), 'inside a base'); w.locks.length = 0;
  w.regrow(cx, () => true); assert.ok(!stands(), 'somebody is there'); grow(); assert.ok(stands());
  for (const [tx, ty, id] of tiles) { w.set(tx, ty, 0); w.set(tx, ty, id, 'bg'); } grow(); assert.ok(stands(), 'one from the background, once no lock is around it'); assert.equal(w.get(x, y, 'bg'), 0);
});

test('what players build survives a restart, and untouched land takes no space', async () => {
  const x = flatNear(6000), y = groundAt(x) - 1, a = await settler('Builder', x, { 6: 9, [SMALL_LOCK]: 1, [DISPLAY]: 1, 1006: 2, 40: 1 });
  await place(a, x + 2, y, SMALL_LOCK); await place(a, x + 1, y, 6); await place(a, x + 3, y, 40);
  a.send({ t: 'wrench', x: x + 3, y }); await a.wait((m) => m.t === 'dialog' && m.title === 'Sign'); await a.pressed('ok', { text: 'Home' }); a.send({ t: 'plant', x: x + 1, y: y - 1, seed: 1006 }); await a.wait('tree_spawn');
  await a.close(); await server.stop(); await server.start();
  const b = await Player.join(server, 'Builder', 'OPENWORLD');
  assert.equal(b.at(x + 2, y), SMALL_LOCK); assert.equal(b.at(x + 1, y), 6);
  const col = b.log.find((m) => m.t === 'col' && m.cx === (x + 2) >> 5), all = b.log.filter((m) => m.t === 'col');
  assert.equal(col.locks[0].owner, 'Builder'); assert.ok(all.some((m) => m.signs[`${x + 3},${y}`] === 'Home') && all.some((m) => m.trees.length === 1));
  const files = fs.readdirSync(path.join(server.dir, 'worlds', 'open')).length;
  assert.ok(files < 20, `${files} columns stored`);
  b.send({ t: 'chat', text: '/respawn' }); await b.quiet(120); assert.ok(b.pos[0] < 5);
  b.send({ t: 'chat', text: '/base' }); await b.quiet(120); assert.ok(Math.abs(b.pos[0] - x - 2.5) < 5, `at ${b.pos}`);
  await b.close();
});
test('chests hold treasure, better ones far away, and can be opened once', async () => {
  const { makeTreasure, TOP } = await import('../server/features/treasure.js'), { getItem } = await import('../shared/items.js');
  const t = makeTreasure({}), worth = (level) => { let sum = 0; for (let i = 0; i < 300; i++) { const r = t.roll(level); sum += r.gems; for (const [id, n] of r.items) assert.ok(getItem(id) && n > 0, String(id)); } return sum; };
  for (let l = 1; l <= TOP; l++) assert.ok(worth(l) > worth(l - 1));
  const w = { open: true, surfaceAt: () => 50 };
  assert.deepEqual([[0, 50], [0, 100], [-500, 50], [9000, 120], [9000, 10]].map(([x, y]) => t.levelAt(w, x, y)), [0, 2, 1, 6, 5]);

  let at = null; for (let x = 300; !at; x++) { land.loadAround(x, 1, () => {}); for (let y = 20; y < groundAt(x) + 1; y++) if (land.get(x, y) === TREASURE && !isSolid(land.get(x + 1, y)) && isSolid(land.get(x + 1, y + 1))) at = [x, y]; }
  const p = await settler('Hunter', 0); await p.close(); await sleep(60);
  const f = profileFile('Hunter'), saved = JSON.parse(fs.readFileSync(f)); saved.openAt = [at[0] + 1.5, at[1] + 0.999]; fs.writeFileSync(f, JSON.stringify(saved));
  const h = await Player.join(server, 'Hunter', 'OPENWORLD'); assert.equal(h.at(...at), TREASURE);
  for (let i = 0; i < 12 && h.at(...at); i++) { h.send({ t: 'hit', x: at[0], y: at[1], layer: 'fg' }); await sleep(180); }
  await h.quiet(100); assert.equal(h.at(...at), 0);
  const drops = h.log.filter((m) => m.t === 'drop_spawn' || m.t === 'drop'); assert.ok(drops.length >= 2, JSON.stringify(drops).slice(0, 300)); assert.ok(!JSON.stringify(drops).includes(`"item":${TREASURE}`));
  await h.close();
});

test('days turn into nights and back without a jump', async () => {
  const { darkness, isNight, DAY_MS } = await import('../shared/wild.js'); let night = 0, last = darkness(0);
  for (let i = 1; i <= 1200; i++) { const now = 5 * DAY_MS + i * DAY_MS / 1200, d = darkness(now); assert.ok(d >= 0 && d <= 1 && Math.abs(d - last) < 0.02, `${i}: ${last} to ${d}`); last = d; night += isNight(now); }
  assert.ok(night > 250 && night < 350);
  const p = await Player.join(server, 'Clock', 'OPENWORLD'); assert.ok(Math.abs(p.world.now - Date.now()) < 5000); await p.close();
});

test('your own world can still be locked fully', async () => {
  const a = await settler('Lord', 0, { [WORLD_LOCK]: 1 }); await a.ask({ t: 'enter', world: 'LORDLAND' }, (m) => m.t === 'init' && m.world.name === 'LORDLAND');
  const from = a.log.length; await place(a, 52, Math.floor(a.pos[1]) - 3, WORLD_LOCK); assert.equal((await a.wait('ownership', from)).owner, 'Lord'); await a.close();
});
test('the menu knows you have a place to go back to, and lets you respawn instead', async () => {
  const x = flatNear(300), a = await settler('Nomad', x);
  const list = async (p) => p.ask({ t: 'worldlist' }, (m) => m.t === 'worldlist');
  assert.equal((await list(a)).resume, true);
  a.send({ t: 'respawn' }); await a.quiet(120); assert.equal(a.pos[0], 0.5, 'respawn in the world');
  await a.close(); await sleep(60);
  const b = await settler('Nomad', x); assert.ok(Math.abs(b.pos[0] - x - 0.5) < 1);
  await b.ask({ t: 'exit' }, (m) => m.t === 'exited');
  const init = await b.ask({ t: 'enter', world: 'OPENWORLD', spawn: true }, (m) => m.t === 'init');
  assert.equal(init.resumed, false); assert.equal(init.at[0], init.spawn.x); await b.close();
});

test('the earth stays behind what you dig, and walls can be built over it', async () => {
  const x = flatNear(2100, 2), top = groundAt(x), y = top + 1, W = 6; // planks
  const p = await settler('Miner', x, { [W]: 5, 2: 5 });
  const bg = (from) => p.log.slice(from).filter((m) => m.t === 'block' && m.layer === 'bg' && m.x === x && m.y === y);
  let from = p.log.length;
  for (let i = 0; i < 8; i++) { p.send({ t: 'hit', x, y, layer: 'bg' }); await sleep(130); }
  assert.equal(p.log.slice(from).filter((m) => m.t === 'crack').length, 0, 'the earth does not even crack');
  p.send({ t: 'place', x, y, item: 2, layer: 'bg' }); await p.quiet(90);
  assert.equal(bg(from).length, 0, 'dirt on dirt is nothing new');
  p.send({ t: 'place', x, y, item: W, layer: 'bg' }); await p.quiet(90);
  assert.equal(bg(from).at(-1)?.type, W);
  for (let i = 0; i < 20 && bg(from).at(-1).type; i++) { p.send({ t: 'hit', x, y, layer: 'bg' }); await sleep(130); }
  assert.equal(bg(from).at(-1).type, 0, 'a built wall can be broken');
  await p.close();
  const w = new OpenWorld(); w.load(x >> 5);
  w.set(x, y, W, 'bg'); w.set(x, y, 0, 'bg'); assert.equal(w.get(x, y, 'bg'), 2);
  w.set(x, top + 20, 0, 'bg'); assert.notEqual(w.get(x, top + 20, 'bg'), 0);
  w.set(x, top - 3, W, 'bg'); w.set(x, top - 3, 0, 'bg'); assert.equal(w.get(x, top - 3, 'bg'), 0, 'above ground there is sky');
});

test('landscapes and rock change from place to place, for the browser just as for the server', async () => {
  const { biomeAt, regionAt, earthAt, surfaceAt } = await import('../shared/terrain.js');
  const lands = new Map(), rocks = new Map(); let runs = 0;
  for (let x = 200; x < 8000; x++) { lands.set(biomeAt(x), 1 + (lands.get(biomeAt(x)) || 0)); if (biomeAt(x) !== biomeAt(x - 1)) runs++; }
  for (let x = 200; x < 8000; x += 5) for (let d = 10; d < 95; d += 5) { const r = regionAt(x, d); rocks.set(r, 1 + (rocks.get(r) || 0)); }
  assert.equal(lands.size, 9); assert.ok([...lands.values()].every((n) => n > 7800 * 0.03), JSON.stringify([...lands]));
  assert.ok(runs > 50 && runs < 90, `${runs} landscapes`);
  assert.equal(rocks.size, 7); assert.ok(Math.max(...rocks.values()) < 1560 * 17 * 0.4, JSON.stringify([...rocks]));
  const w = new OpenWorld();
  for (const x of [900, -2500]) { w.load(x >> 5); for (let y = surfaceAt(x); y < 156; y++) { w.set(x, y, 0, 'bg'); assert.equal(w.get(x, y, 'bg'), earthAt(x, y)); } }
});

test('land stored before the earth had regions gets them, and later walls stay as built', async () => {
  const { earthAt } = await import('../shared/terrain.js');
  const w = new OpenWorld(), cx = 70, x = cx * 32 + 4, c = w.load(cx), file = path.join(process.env.WORLDS_DIR, 'open', `${cx}.json`), top = groundAt(x);
  let y = top + 8; while (earthAt(x, y) === 3) y++;
  c.bg[4 + y * 32] = 3; c.packed = null; const [fg, bg] = w.packed(c);
  fs.writeFileSync(file, JSON.stringify({ fg, bg })); assert.equal(new OpenWorld().load(cx).bg[4 + y * 32], earthAt(x, y));
  fs.writeFileSync(file, JSON.stringify({ v: 2, fg, bg })); assert.equal(new OpenWorld().load(cx).bg[4 + y * 32], 3, 'a stone wall someone built');
  fs.rmSync(file);
});

test('flowers fall with the ground they stand on', async () => {
  const x = flatNear(2600, 2), y = groundAt(x), p = await settler('Gardener', x + 1, { [POPPY]: 2 });
  assert.ok(placed(await place(p, x, y - 1, POPPY), POPPY));
  const from = p.log.length; for (let i = 0; i < 6; i++) { p.send({ t: 'hit', x, y, layer: 'fg' }); await sleep(130); }
  const gone = p.log.slice(from).filter((m) => m.t === 'block' && m.type === 0 && m.x === x).map((m) => m.y);
  assert.deepEqual(gone, [y, y - 1]); await p.close();
});

test('signs show the way to bases and to friends, not to strangers', async () => {
  const x = flatNear(-2300, 2), a = await settler('Anna', x, { [SMALL_LOCK]: 1 }), b = await settler('Bert', x + 300), c = await settler('Cleo', x + 200);
  await place(a, x + 1, groundAt(x) - 1, SMALL_LOCK);
  const names = ['Anna', 'Bert']; await Promise.all([a.close(), b.close()]); await sleep(120);
  names.forEach((n, i) => { const p = JSON.parse(fs.readFileSync(profileFile(n))); p.friends = [names[1 - i]]; fs.writeFileSync(profileFile(n), JSON.stringify(p)); });
  const a2 = await Player.join(server, 'Anna', 'OPENWORLD'), b2 = await Player.join(server, 'Bert', 'OPENWORLD'); await sleep(2300);
  const ways = (p) => p.log.filter((m) => m.t === 'ways').at(-1);
  assert.deepEqual(ways(a2).bases, [[x + 1, groundAt(x) - 1]]); assert.deepEqual(ways(a2).people.map((q) => q[0]), ['Bert']);
  assert.deepEqual(ways(b2).people.map((q) => q[0]), ['Anna']); assert.deepEqual(ways(c).people, []);
  await Promise.all([a2, b2, c].map((p) => p.close()));
});

test('neighbours: three players lock side by side, and nobody can shut another in', async () => {
  // room for all three, with no tree in the way
  const free = (at) => [1, 2, 3].every((up) => !land.get(at, groundAt(at) - up)); let x = flatNear(-1100, 2); while (![-7, -6, 3, 4, 6, 7].every((d) => free(x + d))) x = flatNear(x + 1, 2);
  const y = groundAt(x) - 1, players = [];
  for (const [n, at] of [['Nora', x + 1], ['Omar', x + 6], ['Pia', x - 6]]) players.push([await settler(n, at, { [SMALL_LOCK]: 1, 2: 20 }), at]);
  const top = (at) => groundAt(at) - 1, [nora, omar, pia] = players.map(([p]) => p);
  assert.ok(placed(await place(nora, x, y, SMALL_LOCK), SMALL_LOCK));
  const from = omar.log.length; assert.ok(!placed(await place(omar, x + 4, top(x + 4), SMALL_LOCK), SMALL_LOCK));
  assert.ok(await system(omar, from, /too close to Nora/));
  assert.ok(placed(await place(omar, x + 7, top(x + 7), SMALL_LOCK), SMALL_LOCK), 'two free tiles between them');
  assert.ok(placed(await place(pia, x - 7, top(x - 7), SMALL_LOCK), SMALL_LOCK));
  // the path between Nora and Omar belongs to nobody, so either can clear it
  const spot = [x + 3, top(x + 3) - 1]; assert.ok(placed(await place(omar, ...spot, 2), 2));
  const at = nora.log.length; for (let i = 0; i < 6; i++) { nora.send({ t: 'hit', x: spot[0], y: spot[1], layer: 'fg' }); await sleep(130); }
  assert.ok(nora.log.slice(at).some((m) => m.t === 'block' && m.type === 0 && m.x === spot[0]));
  assert.ok(!placed(await place(omar, x + 2, y - 1, 2), 2), 'inside Nora’s lock');
  await Promise.all([nora, omar, pia].map((p) => p.close()));
});

// A room without a server around it.
async function bareRoom(saveProfile = () => {}) {
  const { makeOpenRoom } = await import('../server/openroom.js'), { Drops } = await import('../server/drops.js'), nothing = () => {};
  class Room { constructor({ world }) { this.world = world; this.drops = new Drops(); this.nextDropId = 1; this.members = new Set(); } }
  return new (makeOpenRoom({ Room, send: nothing, sendRaw: nothing, saveProfile, snapshot: nothing, treeView: nothing, tilesIn: nothing, mobsIn: () => [] }))();
}
test('a player is stored together with every place they changed, and whoever else was there', async () => {
  const saved = [], room = await bareRoom((p) => saved.push(p.name)), w = room.world, stored = [], store = w.store.bind(w);
  w.store = (c, extras) => { stored.push(c.cx); store(c, extras); };
  const someone = (name, cx) => { const ws = { profile: { name }, player: { id: name, pos: [cx * 32 + 5, 9] } }; room.members.add(ws); room.enter(ws); return ws; };
  const go = (ws, cx) => { ws.player.pos = [cx * 32 + 5, 9]; room.place(ws); };
  const a = someone('Ann', 700), b = someone('Ben', 700), c = someone('Cat', 740); room.storeAll([], [a, b, c]); saved.length = stored.length = 0;
  w.locks.push({ id: 1, type: 'small', owner: 'Ann', x: 700 * 32, y: 9 }); go(a, 720); go(b, 760); w.set(760 * 32, 9, 2, 'fg');
  room.storeAll([], [a]);
  assert.deepEqual(stored.sort(), [700, 760], 'Ben was where Ann built, so where Ben built is stored too'); assert.deepEqual(saved.sort(), ['Ann', 'Ben']);
  saved.length = stored.length = 0; w.set(700 * 32, 10, 2, 'fg'); room.storeAll([], [a]); assert.deepEqual([stored, saved], [[], ['Ann']], 'long gone from there');
});

test('land put away while it waits to be saved keeps its locks, machines and drops', async () => {
  const room = await bareRoom(), w = room.world, at = (i) => (500 + i) * 32 + 5;
  for (let i = 0; i < 30; i++) { // more than are saved at one time
    w.load(500 + i); w.locks.push({ id: i, type: 'small', owner: 'Settler', x: at(i), y: 9 }); w.tiles[`${at(i)},10`] = { k: 'storage', owner: 'Settler', items: { 2: 5 } };
    room.drops.set(room.nextDropId, { id: room.nextDropId++, kind: 'item', item: 2, count: 3, x: at(i) + 0.5, y: 11.5, born: Date.now() });
  }
  const start = Date.now();
  room.tidiedAt = start; room.checkedAt = start - 5000; room.tick(start); assert.ok(room.queue.length, 'some still wait');
  for (const c of w.columns.values()) c.idle = start - 60000; // nobody has been here for a while
  for (let t = 1; t < 9; t++) room.tick(start + 5000 + t);
  assert.equal(w.columns.size + w.locks.length + room.drops.size, 0, 'put away');
  for (let i = 0; i < 30; i++) room.load(at(i), 0);
  assert.equal(w.locks.length, 30); assert.equal(Object.keys(w.tiles).length, 30); assert.equal(room.drops.size, 30);
});
