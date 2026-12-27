// Starts a real server on a spare port and plays against it over WebSockets.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 20000 + (process.pid % 20000);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cubicworld-test-'));
const PASSWORD = 'correct horse', ADMIN = 'test-admin-code-123';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let server;

async function startServer(env = {}) {
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, PORT, DATA_DIR: dir, WORLDS_DIR: path.join(dir, 'worlds'), ADMIN_CODE: ADMIN, NODE_ENV: 'production', REGISTER_PER_HOUR: 100, MAX_CONN_PER_IP: 60, ...env },
  });
  await new Promise((resolve, reject) => { server.stdout.on('data', (d) => { if (String(d).includes('CubicWorld →')) resolve(); }); server.on('exit', () => reject(new Error('server exited'))); });
}
async function stopServer(signal = 'SIGTERM') { const gone = new Promise((r) => server.on('exit', r)); server.kill(signal); await gone; }
before(() => startServer());
after(async () => { await stopServer(); fs.rmSync(dir, { recursive: true, force: true }); });

class Player {
  static async connect() {
    const p = new Player();
    p.log = []; p.simT = 0; p.ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
    p.ws.on('message', (d) => {
      const m = JSON.parse(d); p.log.push(m);
      if (m.t === 'me') p.me = m.profile;
      if (m.t === 'init') { p.world = m.world; p.pos = [m.spawn.x, m.spawn.y]; p.n = m.n; p.id = m.id; p.fg = Buffer.from(m.world.fg, 'base64'); }
      if (m.t === 'teleport') { p.pos = m.pos; p.n = m.n; }
      if (m.t === 'block' && m.layer === 'fg' && p.fg) p.fg[m.x + m.y * 100] = m.type;
    });
    p.closed = new Promise((r) => p.ws.on('close', r));
    await new Promise((resolve, reject) => { p.ws.on('open', resolve); p.ws.on('error', reject); });
    return p;
  }
  static async join(name, world) {
    const p = await Player.connect();
    const mode = fs.existsSync(path.join(dir, 'players', name.toLowerCase() + '.json')) ? 'login' : 'register';
    p.auth = await p.ask({ t: 'login', mode, name, password: PASSWORD }, 'auth');
    assert.ok(p.auth.ok, p.auth.error);
    if (world) await p.ask({ t: 'enter', world }, 'init');
    return p;
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
  async wait(type, from = 0, ms = 3000) {
    const match = typeof type === 'function' ? type : (m) => m.t === type;
    for (const end = Date.now() + ms; Date.now() < end; await sleep(5)) { const m = this.log.slice(from).find(match); if (m) return m; }
    throw new Error(`timed out waiting for ${type}; last: ${JSON.stringify(this.log.slice(-3)).slice(0, 400)}`);
  }
  ask(m, type) { const from = this.log.length; this.send(m); return this.wait(type, from); }
  move(pos, dt = 1 / 15) { this.simT += dt; this.send({ t: 'move', pos, facing: 1, ts: this.simT, n: this.n, held: 0, anim: {} }); }
  chat(text) { return this.ask({ t: 'chat', text }, (m) => m.t === 'system' && !/Type \/event/.test(m.text)); } // the event greeting comes at its own time
  async quiet(ms = 150) { const from = this.log.length; await sleep(ms); return this.log.slice(from); }
  close() { this.ws.close(); return this.closed; }
}
const count = (p, id) => p.me.inventory[id] || 0;

test('accounts: registering, passwords and staying signed in', async () => {
  const p = await Player.connect();
  const tryLogin = (m) => p.ask({ t: 'login', ...m }, 'auth');
  assert.equal((await tryLogin({ mode: 'register', name: 'Alice', password: 'short' })).ok, false);
  assert.equal((await tryLogin({ mode: 'register', name: 'Al ice!', password: PASSWORD })).ok, false);
  assert.equal((await tryLogin({ mode: 'register', name: 'Alice' })).ok, false);
  assert.equal((await tryLogin({ mode: 'login', name: 'Alice', password: PASSWORD })).ok, false);
  const made = await tryLogin({ mode: 'register', name: 'Alice', password: PASSWORD });
  assert.ok(made.ok && made.token);
  await p.wait('me');
  assert.equal(p.me.role, 'player', 'the first account is not admin in production');
  assert.ok(!JSON.stringify(p.log).includes('passHash'));

  const q = await Player.connect();
  for (const password of ['wrong password', '', null, { a: 1 }]) assert.equal((await q.ask({ t: 'login', mode: 'login', name: 'ALICE', password }, 'auth')).ok, false);
  assert.equal((await q.ask({ t: 'login', mode: 'register', name: 'alice', password: PASSWORD }, 'auth')).ok, false);
  assert.equal((await q.ask({ t: 'login', mode: 'resume', name: 'Alice', token: 'x' }, 'auth')).expired, true);
  const back = await q.ask({ t: 'login', mode: 'resume', name: 'alice', token: made.token }, 'auth');
  assert.ok(back.ok); assert.equal(back.name, 'Alice');
  await p.wait('kicked'); assert.equal(await p.closed, 4001);

  const bad = await q.ask({ t: 'password', old: 'nope nope nope', password: 'another password' }, 'password');
  assert.equal(bad.ok, false);
  const changed = await q.ask({ t: 'password', old: PASSWORD, password: 'another password' }, 'password');
  assert.ok(changed.ok && changed.token);
  await q.close();
  const r = await Player.connect();
  assert.equal((await r.ask({ t: 'login', mode: 'resume', name: 'Alice', token: made.token }, 'auth')).ok, false, 'old sessions end');
  assert.ok((await r.ask({ t: 'login', mode: 'resume', name: 'Alice', token: changed.token }, 'auth')).ok);
  r.send({ t: 'logout' }); await sleep(50); await r.close();
  const s = await Player.connect();
  assert.equal((await s.ask({ t: 'login', mode: 'resume', name: 'Alice', token: changed.token }, 'auth')).ok, false, 'logging out ends the session');
  await s.close();
});

test('password guessing is slowed down', async () => {
  await (await Player.join('Victim')).close();
  const p = await Player.connect();
  const errors = [];
  for (let i = 0; i < 12; i++) errors.push((await p.ask({ t: 'login', mode: 'login', name: 'Victim', password: 'guess number ' + i }, 'auth')).error);
  assert.match(errors.at(-1), /Too many tries/);
  await p.close();
});

test('signing in twice cannot duplicate items', async () => {
  const a = await Player.join('Duper', 'JUNK');
  a.send({ t: 'drop', item: 2, count: 40 });
  await a.wait('drop_spawn');
  const b = await Player.join('Duper');
  await b.wait('me');
  assert.equal(count(b, 2), 10);
  a.send({ t: 'login', mode: 'login', name: 'Duper', password: PASSWORD });
  assert.equal(await a.closed, 4001);
  await b.close();
});

test('blocks break only within reach, one punch at a time', async () => {
  const p = await Player.join('Digger', 'DIGGING');
  p.send({ t: 'break', x: 50, y: 45, layer: 'fg' });
  for (let i = 0; i < 5; i++) p.send({ t: 'hit', x: 2, y: 45, layer: 'fg' });
  assert.deepEqual((await p.quiet()).filter((m) => m.t === 'block' || m.t === 'crack'), []);
  const [x, y] = [51, Math.floor(p.pos[1]) + 1];
  const from = p.log.length;
  for (let i = 0; i < 40; i++) p.send({ t: 'hit', x: x + (i % 2), y, layer: 'fg' });
  await sleep(150);
  assert.ok(p.log.slice(from).filter((m) => m.t === 'crack').length <= 8, 'extra punches are ignored');
  p.send({ t: 'place', x: 0, y: 0, item: 2, layer: 'fg' });
  p.send({ t: 'place', x: 50, y: Math.floor(p.pos[1]) - 1, item: 2, layer: 'fg' });
  await sleep(100);
  assert.equal(p.fg[0], 0, 'cannot build across the map');
  assert.equal(p.fg[50 + 100 * (Math.floor(p.pos[1]) - 1)], 0, 'cannot build inside a player');
  await p.close();
});

test('impossible movement is put back and others never see it', async () => {
  const a = await Player.join('Runner', 'RUN'), b = await Player.join('Watcher', 'RUN');
  const start = [...a.pos];
  a.move([start[0] + 30, start[1]]);
  const back = await a.wait('teleport');
  assert.deepEqual(back.pos, start);
  assert.ok(!b.log.some((m) => m.t === 'moves' && m.p.some((r) => Math.abs(r[1] - start[0]) > 1)));
  const from = b.log.length;
  a.move([start[0] + 0.3, start[1]]);
  const seen = await b.wait((m) => m.t === 'moves' && m.p.some((r) => r[0] === a.id && r[1] > start[0] + 0.2), from);
  assert.ok(seen);
  for (let i = 0; i < 60; i++) { a.move([start[0] + 30, start[1]]); await sleep(5); }
  assert.equal(await a.closed, 4004, 'a stream of impossible moves ends the connection');
  await b.close();
});

test('commands: no public admin code, no ghosts, ranks respected', async () => {
  const p = await Player.join('Nobody', 'CMD');
  assert.match((await p.chat('/ghost')).text, /No permission/);
  assert.match((await p.chat('/admin cubicadmin')).text, /Invalid/);
  assert.match((await p.chat('/setrole Nobody admin')).text, /No permission/);
  assert.match((await p.chat('/pay Nobody 5')).text, /yourself/);
  const boss = await Player.join('Boss', 'CMD');
  assert.match((await boss.chat(`/admin ${ADMIN}`)).text, /ADMIN/);
  assert.match((await boss.chat('/setrole Nobody mod')).text, /mod/);
  p.log.length = 0; await sleep(1500);
  assert.match((await p.chat('/ban Boss 1')).text, /can't do that/);
  assert.match((await boss.chat('/setrole Nobody player')).text, /now player/);
  boss.send({ t: 'chat', text: '/ban Nobody 2 testing' });
  assert.match((await p.wait('kicked')).reason, /testing/);
  assert.equal(await p.closed, 4003);
  const again = await Player.connect();
  assert.match((await again.ask({ t: 'login', mode: 'login', name: 'Nobody', password: PASSWORD }, 'auth')).error, /banned/);
  assert.match((await boss.chat('/unban Nobody')).text, /Unbanned/); await again.close(); await boss.close();
});

test('the item menu: any item, but only for admins', async () => {
  const p = await Player.join('Picker', 'ITEMS'), refused = (m) => m.t === 'system' && /No permission/.test(m.text);
  assert.match((await p.chat('/items')).text, /No permission/);
  await p.ask({ t: 'take', item: 38, count: 5 }, refused); assert.equal(count(p, 38), 0, 'a player gets nothing, whatever the browser sends');
  const boss = await Player.join('Chooser', 'ITEMS'); await boss.chat(`/admin ${ADMIN}`);
  await boss.chat('/setrole Picker mod'); await p.ask({ t: 'take', item: 38, count: 5 }, refused); assert.equal(count(p, 38), 0, 'nor does a mod');
  await boss.ask({ t: 'chat', text: '/items' }, 'items');
  const take = async (item, n) => { await boss.ask({ t: 'take', item, count: n }, (m) => m.t === 'system' && /^Added/.test(m.text)); return count(boss, item); };
  assert.equal(await take(38, 5), 5); assert.equal(await take(16, 1e9), 999, 'one stack at a time'); assert.equal(await take(16, -4), 1000); assert.equal(await take(504, 50), 1);
  for (const item of [700, 505, 99999, 'x', null]) boss.send({ t: 'take', item, count: 1 });
  await boss.quiet(); for (const id of [0, 700, 505, 99999]) assert.equal(count(boss, id), 0);
  await boss.chat('/setrole Chooser player'); await boss.ask({ t: 'take', item: 38, count: 5 }, refused); assert.equal(count(boss, 38), 5, 'not after losing the role');
  await p.close(); await boss.close();
});

test('locked worlds stay locked; access lists take real names', async () => {
  const owner = await Player.join('Owner', 'LOCKED');
  await owner.chat(`/admin ${ADMIN}`); await owner.chat('/give Owner 38 1'); await owner.chat('/setrole Owner player');
  const y = Math.floor(owner.pos[1]);
  owner.send({ t: 'place', x: 52, y: y - 3, item: 38, layer: 'fg' });
  await owner.wait('ownership');
  const guest = await Player.join('Guest', 'LOCKED');
  guest.send({ t: 'place', x: 49, y: y - 3, item: 2, layer: 'fg' });
  await guest.wait((m) => m.t === 'system' && /locked/.test(m.text));
  await sleep(2500);
  assert.match((await owner.chat('/access add nosuchplayer')).text, /no player/);
  await owner.chat('/access add guest');
  assert.deepEqual((await guest.wait('ownership')).access, ['Guest']);
  guest.send({ t: 'place', x: 49, y: y - 3, item: 2, layer: 'fg' });
  await guest.wait((m) => m.t === 'block' && m.type === 2);
  await owner.close(); await guest.close();
});

test('selling back what you bought never makes a profit', async () => {
  const { SHOP, PACKS, ITEMS } = await import('../shared/items.js');
  const { CRAFTING } = await import('../shared/recipes.js');
  const { recycleValue } = await import('../shared/economy.js');
  for (const s of SHOP) if (ITEMS[s.id].kind !== 'pack') assert.ok(recycleValue(s.id) <= s.price, ITEMS[s.id].name);
  for (const p of PACKS) {
    if (p.roll.type === 'blocks') assert.ok(p.roll.pool.reduce((n, id) => n + recycleValue(id) * p.roll.each, 0) <= p.price, p.name);
    if (p.roll.type === 'gems') assert.ok((p.roll.min + p.roll.max) / 2 <= p.price, p.name);
    if (p.roll.type === 'seed' || p.roll.type === 'cosmetic') {
      const kind = p.roll.type; const best = Math.max(...Object.values(ITEMS).filter((d) => d.kind === kind && d.rarity <= p.roll.maxRarity).map((d) => recycleValue(d.id)));
      assert.ok(best * p.roll.count <= p.price, p.name);
    }
  }
  const planks = CRAFTING[0];
  assert.ok(recycleValue(planks.output[0]) * planks.output[1] <= 3);
});

test('floods and garbage do not hurt the server', async () => {
  const g = await Player.join('Garbage', 'JUNK');
  for (const m of ['{', '[]', 'null', '{"t":5}', '{"t":"__proto__"}', '{"t":"constructor"}', '{"t":"move","pos":{}}', '{"t":"hit","x":{},"y":[]}', '{"t":"enter","world":{"a":1}}', '{"t":"chat","text":{"a":1}}', '{"t":"equip"}', '{"t":"buy","item":-1,"qty":-5}', '{"t":"drop","item":2,"count":-5}']) g.ws.send(m);
  await sleep(200);
  assert.equal(count(g, 2), 49, 'a negative count drops one at most');
  assert.equal(g.ws.readyState, WebSocket.OPEN);
  for (let i = 0; i < 400; i++) g.send({ t: 'chat', text: 'spam' });
  assert.equal(await g.closed, 4008);
  const big = await Player.connect();
  big.ws.on('error', () => {});
  big.ws.send('x'.repeat(100000));
  assert.equal(await big.closed, 1009);
  assert.equal((await (await fetch(`http://127.0.0.1:${PORT}/healthz`)).json()).ok, true);
});

test('worlds, dropped items and inventories survive a restart', async () => {
  const p = await Player.join('Keeper', 'KEEP');
  const y = Math.floor(p.pos[1]) - 3;
  p.send({ t: 'place', x: 50, y, item: 6, layer: 'fg' });
  await p.wait((m) => m.t === 'block' && m.type === 6);
  p.send({ t: 'drop', item: 2, count: 7 });
  await p.wait('drop_spawn');
  await stopServer();
  assert.equal(await p.closed, 1012);
  await startServer();
  const q = await Player.connect();
  assert.ok((await q.ask({ t: 'login', mode: 'resume', name: 'Keeper', token: p.auth.token }, 'auth')).ok);
  const init = await q.ask({ t: 'enter', world: 'KEEP' }, 'init');
  assert.equal(q.fg[50 + y * 100], 6);
  assert.equal(init.drops.find((d) => d.item === 2).count, 7);
  assert.equal(count(q, 6), 24); assert.equal(count(q, 2), 43);
  assert.equal([...q.fg].filter((id) => id === q.fg[50 + 100 * init.spawn.y]).length, 1, 'one Main Door, even with a block above it');
  await q.close();
});

test('a world is new only until someone changes it', async () => {
  const p = await Player.join('Pioneer');
  const check = async (name) => (await p.ask({ t: 'worldcheck', name }, 'worldcheck')).fresh;
  assert.equal(await check('untouched land'), true);
  assert.equal((await p.ask({ t: 'enter', world: 'UNTOUCHEDLAND' }, 'init')).fresh, true);
  assert.equal(await check('UNTOUCHEDLAND'), false); // someone is in it
  await p.close();
});

test('nobody can wall in newcomers at START, but they can build a few steps away', async () => {
  const p = await Player.join('Newcomer', 'START'), DIRT = 2, [doorX, doorY] = [Math.floor(p.pos[0]), p.pos[1]];
  const says = async (m, re) => { const from = p.log.length; p.send(m); await p.wait((x) => x.t === 'system' && re.test(x.text), from); };
  const free = (x) => { let y = doorY + 3; while (p.fg[x + y * 100]) y--; return y; }; // just above the ground
  const near = doorX + 2, nearY = free(near);
  await says({ t: 'place', x: near, y: nearY, item: DIRT, layer: 'fg' }, /around the door/);
  await sleep(1550); // the same notice is not repeated sooner
  await says({ t: 'hit', x: near, y: nearY + 1, layer: 'fg' }, /around the door/);
  assert.equal(count(p, DIRT), 50);
  // within reach of the door itself, but past the protected part
  const far = doorX + 4, farY = free(far);
  await p.ask({ t: 'place', x: far, y: farY, item: DIRT, layer: 'fg' }, (m) => m.t === 'block' && m.x === far && m.y === farY && m.type === DIRT);
  // a World Lock would hand START to one player
  const boss = await Player.join('Helper', 'START'); await boss.chat(`/admin ${ADMIN}`);
  await boss.chat('/give Newcomer 38 1'); await p.quiet(50); assert.equal(count(p, 38), 1);
  await says({ t: 'place', x: far, y: farY - 1, item: 38, layer: 'fg' }, /belongs to everyone/);
  assert.equal(count(p, 38), 1);
  await boss.close(); await p.close();
});
