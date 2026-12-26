// Messages no browser would send. None of them may stop the server or bother others.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { makeServer, Player } from './harness.js';

const server = makeServer();
before(() => server.start());
after(() => server.end());
const open = (options) => new Promise((resolve) => {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}`, options);
  ws.on('open', () => resolve(ws)); ws.on('error', () => resolve(null));
});
const alive = async () => assert.equal((await fetch(`http://127.0.0.1:${server.port}/healthz`)).status, 200);
// Texts, numbers and objects that break careless code. The first can't be turned into text.
const ODD = [{ toString: 1, valueOf: 1 }, { length: -1 }, [], [[]], null, true, '', '__proto__', 'constructor', 'toString', '\u0000', '😀'.repeat(80), 'x'.repeat(3000),
  0, -1, 0.5, 1e308, -1e308, 2 ** 31, 2 ** 53, 2, 12, 20, 501, 9999];
const odd = () => ODD[(Math.random() * ODD.length) | 0];

test('a login that is not text gets an answer instead of stopping the server', async () => {
  const ws = await open(), answers = [];
  ws.on('message', (d) => answers.push(JSON.parse(d)));
  for (const mode of ['login', 'register', 'resume', odd()]) for (const name of ODD) ws.send(JSON.stringify({ t: 'login', mode, name, password: { toString: 1 }, token: {} }));
  for (const junk of ['', '[', 'null', '1', '[]', '{"t":1}', '{"t":"__proto__"}', '{"t":"constructor"}', '{'.repeat(4000)]) ws.send(junk);
  ws.send(Buffer.from([0, 255, 1])); await new Promise((r) => { ws.once('pong', r); ws.once('close', r); ws.ping(); });
  assert.ok(answers.some((m) => m.t === 'auth' && !m.ok)); assert.ok(!answers.some((m) => m.t === 'auth' && m.ok));
  ws.terminate(); await alive();
});

test('other websites can’t connect to the game through their visitors', async () => {
  assert.equal(await open({ origin: 'https://elsewhere.example' }), null);
  assert.equal(await open({ origin: 'null' }), null);
  const ours = await open({ origin: `http://127.0.0.1:${server.port}` }); assert.ok(ours); ours.terminate();
});

test('odd values in every kind of message change nothing and break nothing', async () => {
  const kinds = ['enter', 'worldcheck', 'move', 'hit', 'break', 'interact', 'place', 'plant', 'harvest', 'buy', 'drop', 'convert', 'recycle', 'craft', 'equip', 'chat', 'password', 'dialog', 'wrench', 'use', 'menu', 'strike', 'worldlist', 'respawn'];
  const fields = ['x', 'y', 'item', 'layer', 'seed', 'id', 'qty', 'count', 'index', 'text', 'name', 'world', 'what', 'mob', 'player', 'button', 'fields', 'pos', 'ts', 'n', 'facing', 'anim', 'old', 'password'];
  const commands = ['me', 'msg', 'w', 'r', 'g', 'guild', 'friend', 'unfriend', 'ignore', 'trade', 'access', 'warp', 'kick', 'ban', 'unban', 'pull', 'admin', 'give', 'constructor', '__proto__', 'shout', 'base', 'home'];
  const players = await Promise.all(['HostileA', 'HostileB', 'HostileC'].map((n, i) => Player.join(server, n, i ? 'OPENWORLD' : 'HOSTILE')));
  const before = players.map((p) => p.me.gems + Object.values(p.me.inventory).reduce((a, b) => a + b, 0));
  for (let round = 0; round < 60; round++) {
    for (const p of players) for (let i = 0; i < 3; i++) {
      const t = kinds[(Math.random() * kinds.length) | 0], m = { t };
      for (const f of fields) if (Math.random() < 0.7) m[f] = odd();
      if (t === 'chat' && Math.random() < 0.7) m.text = `/${commands[(Math.random() * commands.length) | 0]} ${JSON.stringify(odd())} ${JSON.stringify(odd())}`;
      if (t === 'move') { m.n = p.n; m.pos = [odd(), odd()]; }
      if (t === 'dialog' && p.dialog) { m.id = p.dialog.id; m.button = ['ok', 'put', 'world', 'add:2', 'rem:x', 'buy:501', 'get:x', 'make:-1', 'tab:x'][(Math.random() * 9) | 0]; }
      if (JSON.stringify(m).length < 4000) p.send(m);
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  await Promise.all(players.map((p) => p.quiet(100))); await alive();
  players.forEach((p, i) => {
    for (const [id, n] of Object.entries(p.me.inventory)) assert.ok(Number.isInteger(n) && n > 0, `${n} of item ${id}`);
    assert.ok(Number.isInteger(p.me.gems) && p.me.gems >= 0); assert.ok(p.me.gems + Object.values(p.me.inventory).reduce((a, b) => a + b, 0) < before[i] + 2000);
  });
  await Player.join(server, 'Newcomer', 'START'); // and everybody else can still play
});
