// Saving in MySQL. Needs a throwaway server: TEST_DB_HOST, TEST_DB_PORT, TEST_DB_PASSWORD (of root).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { makeServer, Player, sleep } from './harness.js';

const { TEST_DB_HOST: host, TEST_DB_PORT: port = 3306, TEST_DB_PASSWORD: password } = process.env;
const skip = host ? false : 'no TEST_DB_HOST', name = `cubicworld_test_${process.pid}`;
const env = { DB_HOST: host, DB_PORT: String(port), DB_USER: 'root', DB_PASSWORD: password, DB_NAME: name };
let c;
const empty = () => c.query(`DROP DATABASE IF EXISTS ${name}; CREATE DATABASE ${name}; USE ${name}`);
const ask = async (sql) => (await c.query(sql))[0];
before(async () => { if (!skip) c = await mysql.createConnection({ host, port: Number(port), user: 'root', password, multipleStatements: true, allowPublicKeyRetrieval: true }); });
after(async () => { if (c) { await c.query(`DROP DATABASE IF EXISTS ${name}`); await c.end(); } });

test('what was saved in files moves into the database, and the game goes on from there', { skip }, async () => {
  await empty();
  const old = makeServer(); await old.start();
  const p = await Player.join(old, 'Mover', 'MOVING'); p.send({ t: 'drop', item: 2, count: 7 }); await p.wait('drop_spawn'); await p.close(); await sleep(200); await old.stop();
  const now = makeServer({ ...env, DATA_DIR: old.dir, WORLDS_DIR: path.join(old.dir, 'worlds') }); await now.start();
  assert.deepEqual((await ask('SELECT name, role, gems > 0 AS rich FROM players')), [{ name: 'mover', role: 'player', rich: 1 }]);
  const q = await Player.join({ port: now.port, dir: old.dir }, 'Mover', 'MOVING');
  assert.equal(q.me.inventory[2], p.me.inventory[2]); assert.equal(q.log.find((m) => m.t === 'init').drops.find((d) => d.item === 2).count, 7);
  const file = path.join(old.dir, 'players', 'mover.json'), before = fs.readFileSync(file, 'utf8');
  q.send({ t: 'drop', item: 2, count: 1 }); await sleep(200); await q.close(); await now.stop();
  const [{ data }] = await ask("SELECT data FROM players WHERE name = 'mover'"); assert.equal(data.inventory[2], p.me.inventory[2] - 1);
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'the files are left alone');
  await now.start(); await now.stop(); assert.equal((await ask("SELECT data FROM players WHERE name = 'mover'"))[0].data.inventory[2], p.me.inventory[2] - 1, 'and moved only once');
  for (const s of [now, old]) fs.rmSync(s.dir, { recursive: true, force: true });
});

test('records are read back as they were, and one bad record does not hold up the others', { skip }, async () => {
  await empty(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-db-'));
  Object.assign(process.env, env, { DATA_DIR: dir, WORLDS_DIR: path.join(dir, 'worlds') });
  const s = await import('../server/storage.js'), file = (n) => path.join(s.PLAYERS_DIR, `${n}.json`), log = console.error; console.error = () => {};
  assert.equal(s.readJson(file('nobody'), 'none'), 'none'); assert.equal(s.isSaved(file('nobody')), false);
  for (let i = 0; i < 40; i++) { s.writeFileSoon(file('a'), `{"n":${i}}`); assert.equal(s.readJson(file('a')).n, i); if (i % 9 === 0) await sleep(2); }
  s.writeFileSoon(file('b'), JSON.stringify({ text: 'half an emoji \ud83d, a whole one 😀, and \\ud83d as text' }));
  s.writeFileSoon(file('c'), 'this is no JSON'); s.writeFileSoon(file('d'), '{"n":1}'); await sleep(300);
  assert.deepEqual(await ask('SELECT name FROM players ORDER BY name'), ['a', 'b', 'd'].map((n) => ({ name: n })));
  assert.equal(s.readJson(file('a')).n, 39); assert.equal(s.readJson(file('b')).text, 'half an emoji \ufffd, a whole one 😀, and \\ud83d as text');
  s.writeFileSoon(file('c'), '{"n":2}'); s.writeFileSoon(file('a'), '{"n":"old"}'); s.writeFileSafe(file('a'), '{"n":"new"}'); s.writeAllNow();
  assert.deepEqual((await ask("SELECT data FROM players WHERE name IN ('a', 'c') ORDER BY name")).map((r) => r.data.n), ['new', 2]);
  s.setAside(file('a'), 'a test'); assert.equal(s.isSaved(file('a')), false); assert.equal((await ask('SELECT kind, name FROM damaged'))[0].name, 'a');
  console.error = log; fs.rmSync(dir, { recursive: true, force: true });
});

test('a guest becomes an account in one step, and guests who stay away are forgotten', { skip }, async () => {
  const s = await import('../server/storage.js'), guest = (n) => path.join(s.GUESTS_DIR, `guest-${n}.json`), player = (n) => path.join(s.PLAYERS_DIR, `${n}.json`), names = async () => (await ask('SELECT name FROM guests ORDER BY name')).map((r) => r.name);
  s.writeFileSoon(guest(100001), '{"xp":5}'); for (let i = 0; i < 80 && !(await names()).length; i++) await sleep(50); // the test before may still be trying again
  assert.deepEqual(await names(), ['guest-100001']);
  s.writeFileSoon(guest(100001), '{"xp":6}'); await new Promise((r) => setImmediate(() => setImmediate(r))); // on its way when the guest moves
  s.moveFileSafe(guest(100001), player('moved'), '{"xp":7}'); await sleep(200);
  assert.deepEqual(await names(), []); assert.equal(s.isSaved(guest(100001)), false); assert.equal(s.readJson(player('moved')).xp, 7);
  s.writeFileSafe(guest(100002), '{"xp":5}'); assert.throws(() => s.moveFileSafe(guest(100002), player('broken'), 'no JSON')); assert.equal(s.readJson(guest(100002)).xp, 5, 'both or neither'); assert.equal(s.isSaved(player('broken')), false);
  for (const [n, xp, days] of [[100003, 0, 0], [100004, null, 2], [100005, 9, 29], [100006, 9, 31]]) await ask(`INSERT INTO guests (name, data, changed_at) VALUES ('guest-${n}', '{"xp":${xp}}', NOW() - INTERVAL ${days} DAY)`);
  assert.equal(await s.forgetGuests(30), 2); assert.deepEqual(await names(), ['guest-100002', 'guest-100003', 'guest-100005']);
});

test('a database from before there were guests gets a place for them', { skip }, async () => {
  await ask('DROP TABLE guests; DELETE FROM steps WHERE step >= 2'); const { openDatabase } = await import('../server/db.js');
  const db = await openDatabase({ connection: { host, port: Number(port), user: 'root', password, database: name }, dataDir: '/nowhere', worldsDir: '/nowhere' });
  assert.equal(db.has('players', 'moved'), true); assert.equal(db.has('guests', 'guest-100001'), false);
});

test('an older version of the game leaves a newer database alone', { skip }, async () => {
  await ask('INSERT INTO steps (step) VALUES (999)'); const { openDatabase } = await import('../server/db.js');
  await assert.rejects(openDatabase({ connection: { host, port: Number(port), user: 'root', password, database: name }, dataDir: '/nowhere', worldsDir: '/nowhere' }), /newer version/);
});
