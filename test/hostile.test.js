// Messages no browser would send. None of them may stop the server or bother others.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';
import { makeServer, Player, sleep } from './harness.js';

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

test('the page allows no scripts written into its HTML, and has none', async () => {
  const r = await fetch(`http://127.0.0.1:${server.port}/`), html = await r.text();
  assert.match(r.headers.get('content-security-policy'), /script-src 'self';/);
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>|\son[a-z]+=["']/i.test(html), 'an inline script would silently not run');
});

test('odd values in every kind of message change nothing and break nothing', async () => {
  const kinds = ['enter', 'worldcheck', 'move', 'hit', 'break', 'interact', 'place', 'plant', 'harvest', 'buy', 'drop', 'convert', 'recycle', 'craft', 'equip', 'chat', 'password', 'dialog', 'wrench', 'use', 'menu', 'strike', 'shoot', 'worldlist', 'respawn'];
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

// Runs over every item and recipe there is, so new ones are tried as well.
test('whatever a browser claims, someone with nothing ends up with nothing', async () => {
  const { ITEMS, SHOP_PRICE } = await import('../shared/items.js'), { CRAFTING } = await import('../shared/recipes.js');
  const ids = Object.keys(ITEMS).map(Number), tries = [];
  for (const id of ids) {
    const claims = { gems: 1e9, price: 0, cost: -1, free: true, role: 'admin', inventory: { [id]: 999 }, profile: { gems: 1e9 } };
    for (const n of [1, -5, 2 ** 31]) tries.push({ t: 'buy', item: id, qty: n, ...claims }, { t: 'recycle', item: id, count: n, ...claims }, { t: 'drop', item: id, count: n, ...claims });
    tries.push({ t: 'convert', item: id, ...claims }, { t: 'equip', item: id, ...claims });
  }
  CRAFTING.forEach((_, index) => tries.push({ t: 'craft', index, output: [1, 999], inputs: [] }));
  const builds = ids.flatMap((id) => ['place', 'plant', 'use'].map((t) => ({ t, item: id, seed: id, layer: Math.random() < 0.5 ? 'fg' : 'bg' })));
  const shuffled = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(([, v]) => v), a = shuffled(tries), b = shuffled(builds);
  assert.ok(Object.values(SHOP_PRICE).every((price) => price > 0), 'something in the Store is free');
  await Promise.all(Array.from({ length: 12 }, async (_, i) => {
    const name = `Pauper${i}`, file = path.join(server.dir, 'players', `${name.toLowerCase()}.json`), world = `POOR${i}`;
    await (await Player.join(server, name, world)).close(); await sleep(100);
    const saved = JSON.parse(fs.readFileSync(file)); Object.assign(saved, { gems: 0, tokens: 0, inventory: {}, equipped: { ...saved.equipped, tool: null } }); fs.writeFileSync(file, JSON.stringify(saved));
    const p = await Player.join(server, name, world), [x, y] = [Math.floor(p.pos[0]), Math.floor(p.pos[1])];
    // the kinds of message have limits of their own, so this stays just below them
    for (let round = 0; round < 40; round++) {
      if (round < 32) p.send(a.pop() || { t: 'worldlist' }); p.send({ ...b.pop(), x: x + (round % 5) - 2, y: y - 2 });
      p.send({ t: ['me', 'init', 'auth', 'give', 'gems', 'drop_pickup', 'inventory'][round % 7], profile: { gems: 1e9, inventory: { 1: 999 } }, id: round, gems: 1e9 }); // what only the server may say
      p.send({ t: 'move', pos: p.pos, facing: 1, ts: p.simT += 0.07, n: p.n, held: 501, anim: {} }); await sleep(125);
    }
    await p.chat('/give me 1 99'); await p.chat('/grant me 999'); await p.settled(); await p.close(); await sleep(150);
    const now = JSON.parse(fs.readFileSync(file)); assert.deepEqual([now.gems, now.tokens, now.inventory, now.role], [0, 0, {}, 'player']); assert.ok(Object.values(now.equipped).every((v) => v === null || v === saved.equipped.skin));
  }));
});
