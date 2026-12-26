// Playing without an account, and turning a guest into one.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';
import { makeServer, Player, sleep } from './harness.js';

const server = makeServer({ ADMIN_CODE: 'test-admin-code-123' });
before(() => server.start()); after(() => server.end());
const saved = (dir, name) => { try { return JSON.parse(fs.readFileSync(path.join(server.dir, dir, name.toLowerCase() + '.json'))); } catch { return null; } };
const until = async (fn) => { for (const end = Date.now() + 8000; Date.now() < end; await sleep(20)) { const v = fn(); if (v) return v; } throw new Error(`never: ${fn}`); };

async function connect(login, on = server) {
  const p = new Player(); p.log = []; p.tiles = {}; p.simT = 0; p.ws = new WebSocket(`ws://127.0.0.1:${on.port}`);
  p.ws.on('message', (d) => {
    const m = JSON.parse(d); p.log.push(m);
    if (m.t === 'me') p.me = m.profile;
    if (m.t === 'init') { p.pos = [m.spawn.x, m.spawn.y]; p.id = m.id; if (m.world.fg) p.fg = Buffer.from(m.world.fg, 'base64'); }
    if (m.t === 'dialog') p.dialog = m;
  });
  await new Promise((ok, no) => { p.ws.on('open', ok); p.ws.on('error', no); });
  p.auth = await p.ask({ t: 'login', ...login }, 'auth'); p.name = p.auth.name;
  if (p.auth.ok) await p.wait('me');
  return p;
}
const guest = async (world) => { const p = await connect({ mode: 'guest' }); assert.ok(p.auth.ok, p.auth.error); if (world) await p.ask({ t: 'enter', world }, 'init'); return p; };
const claim = (p, name, password = 'correct horse') => p.ask({ t: 'claim', name, password }, 'claim');
const refused = async (p, m) => (await p.ask(m, 'needaccount')).why;

test('a guest plays, comes back with the token, and keeps everything in a new account', async () => {
  const p = await guest('GUESTLAND'); assert.match(p.name, /^Guest-\d{6}$/);
  const x = Math.floor(p.pos[0]) + 2, y = p.pos[1] - 1;
  await p.ask({ t: 'place', x, y, item: 6 }, 'block'); await p.quiet();
  const { inventory, gems } = p.me; assert.equal(inventory[6], 24);
  const { xp } = await until(() => saved('guests', p.name)?.xp && saved('guests', p.name)); await p.close();

  const q = await connect({ mode: 'resume', name: p.name, token: p.auth.token }); assert.ok(q.auth.ok);
  assert.deepEqual([q.me.inventory, q.me.gems, q.me.xp], [inventory, gems, xp]);
  const friend = await Player.join(server, 'Witness', 'GUESTLAND'); await q.ask({ t: 'enter', world: 'GUESTLAND' }, 'init');
  const res = await claim(q, 'Keeper'); assert.ok(res.ok, res.error);
  const seen = await friend.wait((m) => m.t === 'appearance' && m.name); assert.deepEqual([seen.id, seen.name], [q.id, 'Keeper']);
  await q.wait((m) => m.t === 'me' && m.profile.name === 'Keeper');
  assert.deepEqual([q.me.inventory, q.me.xp], [inventory, xp]); assert.ok(q.me.gems > gems, 'the daily bonus comes with the account');
  assert.equal(saved('guests', p.name), null); assert.equal(saved('players', 'keeper').name, 'Keeper');
  await q.ask({ t: 'chat', text: 'hello' }, (m) => m.t === 'chat' && m.name === 'Keeper'); // still in the world
  const now = q.me; await q.close();

  const old = await connect({ mode: 'resume', name: p.name, token: p.auth.token }); assert.equal(old.auth.ok, false); assert.ok(old.auth.expired);
  const again = await connect({ mode: 'login', name: 'keeper', password: 'correct horse' }); assert.ok(again.auth.ok, again.auth.error);
  assert.deepEqual([again.me.inventory, again.me.gems, again.me.xp], [now.inventory, now.gems, now.xp]); assert.equal(saved('guests', p.name), null, 'and stays gone');
  const token = await connect({ mode: 'resume', name: 'Keeper', token: res.token }); assert.ok(token.auth.ok);
  for (const c of [friend, old, token]) await c.close(); // `again` was signed out by `token`
});

test('a guest can own nothing and hand over nothing', async () => {
  const p = await guest('NOTHING'), other = await Player.join(server, 'Mainone', 'NOTHING'), admin = await Player.join(server, 'Bossy', 'NOTHING');
  await admin.chat('/admin test-admin-code-123');
  const { WORLD_LOCK } = await import('../shared/items.js'), { SMALL_LOCK, BLOCKS } = await import('../shared/blocks.js');
  const vending = BLOCKS.findIndex((b) => b && b.special === 'vending'), storage = BLOCKS.findIndex((b) => b && b.special === 'storage'); assert.ok(vending > 0 && storage > 0);
  for (const id of [WORLD_LOCK, SMALL_LOCK, vending, storage]) await admin.chat(`/give ${p.name} ${id} 1`);
  await admin.chat(`/grant ${p.name} 5000`); await p.quiet(); const had = JSON.stringify([p.me.inventory, p.me.gems]);
  const x = Math.floor(p.pos[0]) + 2, y = p.pos[1] - 1;
  for (const item of [WORLD_LOCK, SMALL_LOCK, vending, storage]) { assert.ok(await refused(p, { t: 'place', x, y, item })); await sleep(1600); }
  for (const m of [{ t: 'drop', item: 2, count: 5 }, ...['/pay Mainone 50', '/trade Mainone', '/friend Mainone', '/guild', '/msg Mainone hi', '/shout hi', '/admin test-admin-code-123'].map((text) => ({ t: 'chat', text }))]) { assert.ok(await refused(p, m), JSON.stringify(m)); await sleep(1600); }
  assert.equal(JSON.stringify([p.me.inventory, p.me.gems]), had); assert.equal(p.me.role, 'player'); assert.equal(saved('worlds', 'NOTHING')?.owner ?? null, null);
  // nor can others pull them in
  assert.match((await other.chat(`/trade ${p.name}`)).text, /is a guest/); assert.match((await other.chat(`/friend ${p.name}`)).text, /is a guest/);
  for (const c of [`/setrole ${p.name} admin`, `/resetpw ${p.name}`, `/access add ${p.name}`]) assert.match((await admin.chat(c)).text, /is a guest/, c);
  assert.ok((await claim(p, 'Grownup')).ok); await p.quiet();
  await p.ask({ t: 'place', x, y, item: WORLD_LOCK }, 'ownership'); assert.equal(p.log.findLast((m) => m.t === 'ownership').owner, 'Grownup');
  for (const c of [p, other, admin]) await c.close();
});

test('names: taken, bad and reserved ones are refused, and one name goes to one player', async () => {
  const [a, b] = [await guest('NAMES'), await guest('NAMES')], taken = await Player.join(server, 'Firstcome');
  for (const [name, password, why] of [['FIRSTCOME', 'correct horse', /taken/], ['x', 'correct horse', /2–16/], ['Guest-123456', 'correct horse', /2–16/], ['constructor', 'correct horse', /reserved/], ['Fine', 'short', /at least 8/], ['Longenough', 'longenough', /can’t be/], [{}, 'correct horse', /2–16/], [{ toString: 1 }, 'correct horse', /2–16/], ['Fine', { length: 9 }, /at least 8/]]) {
    await sleep(1500); const r = await claim(a, name, password); assert.equal(r.ok, false); assert.match(r.error, why);
  }
  await sleep(1500);
  const both = await Promise.all([claim(a, 'Wanted'), claim(b, 'wanted')]); assert.deepEqual(both.map((r) => r.ok).sort(), [false, true]);
  const loser = both[0].ok ? b : a; assert.ok(saved('guests', loser.name)); assert.ok((await claim(loser, 'Second')).ok, 'and can still pick another');
  await sleep(1500); const from = loser.log.length; loser.send({ t: 'claim', name: 'Third', password: 'correct horse' }); await sleep(400);
  assert.ok(!loser.log.slice(from).some((m) => m.t === 'claim'), 'an account can’t be claimed'); assert.equal(saved('players', 'third'), null);
  for (const c of [a, b, taken]) await c.close();
});

test('guest names are no way into an account, and need the token', async () => {
  const p = await guest(), wrong = await connect({ mode: 'resume', name: p.name, token: 'x'.repeat(43) }); assert.equal(wrong.auth.ok, false);
  for (const login of [{ mode: 'login', name: p.name, password: '' }, { mode: 'register', name: p.name, password: 'correct horse' }, { mode: 'resume', name: '../players/firstcome', token: p.auth.token }]) { const c = await connect(login); assert.equal(c.auth.ok, false, JSON.stringify(login)); await c.close(); }
  await p.close(); await wrong.close();
});

test('leaving while the password is hashed neither loses nor doubles the guest', async () => {
  const p = await guest('HASTY'); await p.quiet();
  p.send({ t: 'claim', name: 'Hasty', password: 'correct horse' }); p.ws.terminate(); await sleep(700);
  const account = saved('players', 'hasty'), left = saved('guests', p.name); assert.ok(!!account !== !!left, 'exactly one of them');
});

test('a guest who sends an odd name along is let in like any other', async () => {
  const p = await connect({ mode: 'guest', name: { toString: 1 } }); assert.ok(p.auth.ok); assert.match(p.name, /^Guest-\d{6}$/); await p.close();
});

test('a mute stays when the name changes', async () => {
  const p = await guest('QUIET'), admin = await Player.join(server, 'Strict', 'QUIET'); await admin.chat('/admin test-admin-code-123'); await admin.chat(`/mute ${p.name} 600`);
  assert.ok((await claim(p, 'Shouter')).ok); assert.match((await p.ask({ t: 'chat', text: 'hey' }, (m) => m.t === 'system' && /muted/.test(m.text) && !/were/.test(m.text))).text, /You are muted/);
  assert.equal((await connect({ mode: 'guest' })).auth.ok, false, 'nor does it end with another guest');
  await admin.chat('/unmute Shouter'); const free = await connect({ mode: 'guest' }); assert.ok(free.auth.ok, free.auth.error); await free.close();
  await p.close(); await admin.close();
});

test('a banned guest does not come back as another one', async () => {
  const own = makeServer({ ADMIN_CODE: 'test-admin-code-123' }); await own.start();
  const admin = await Player.join(own, 'Sheriff', 'JAIL'), p = await connect({ mode: 'guest' }, own); await admin.chat('/admin test-admin-code-123');
  await admin.chat(`/ban ${p.name} 5`); await p.wait('kicked');
  const back = await connect({ mode: 'resume', name: p.name, token: p.auth.token }, own), fresh = await connect({ mode: 'guest' }, own);
  assert.match(back.auth.error, /banned/); assert.match(fresh.auth.error, /from your network/);
  for (const c of [admin, back, fresh]) await c.close(); await own.end();
});

test('new guests count as new accounts, and leave room for people who have one', async () => {
  const strict = makeServer({ REGISTER_PER_HOUR: 2, MAX_PLAYERS: 100 }); await strict.start();
  const a = await connect({ mode: 'guest' }, strict), b = await connect({ mode: 'guest' }, strict), c = await connect({ mode: 'guest' }, strict), d = await connect({ mode: 'register', name: 'Fourth', password: 'correct horse' }, strict);
  assert.deepEqual([a, b, c, d].map((p) => p.auth.ok), [true, true, false, false]); assert.match(c.auth.error, /Too many/);
  assert.ok((await claim(a, 'Allowed')).ok, 'saving never fails because of that');
  for (const p of [a, b, c, d]) await p.close(); await strict.end();

  const tiny = makeServer({ MAX_PLAYERS: 10 }); await tiny.start(); const all = [];
  for (let i = 0; i < 9; i++) all.push(await connect({ mode: 'guest' }, tiny)); assert.ok(all.every((p) => p.auth.ok));
  const last = await connect({ mode: 'guest' }, tiny), member = await connect({ mode: 'register', name: 'Member', password: 'correct horse' }, tiny);
  assert.match(last.auth.error, /almost full/); assert.ok(member.auth.ok);
  for (const p of [...all, last, member]) await p.close(); await tiny.end();
});

test('guests who stay away are forgotten, sooner when they had done nothing', async () => {
  const dir = path.join(server.dir, 'tidy'); process.env.DATA_DIR = dir; process.env.WORLDS_DIR = path.join(dir, 'worlds');
  const { forgetGuests, GUESTS_DIR } = await import('../server/storage.js');
  const make = (n, xp, days) => { const f = path.join(GUESTS_DIR, `guest-${n}.json`), at = Date.now() / 1000 - days * 86400; fs.writeFileSync(f, JSON.stringify({ xp })); fs.utimesSync(f, at, at); };
  make(100001, 0, 0.5); make(100002, undefined, 2); make(100003, 9, 29); make(100004, 9, 31);
  assert.equal(await forgetGuests(30), 2); assert.deepEqual(fs.readdirSync(GUESTS_DIR).sort(), ['guest-100001.json', 'guest-100003.json']);
});
