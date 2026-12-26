// Reasons to come back and things to do with others: likes, the World of the
// Day, the weekly goal of a guild, and trees that got ripe in the meantime.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeServer, Player, sleep } from './harness.js';
import { WORLD_LOCK } from '../shared/items.js';
import { WOTD_PRIZE, GUILD_PRIZE } from '../shared/rewards.js';

const server = makeServer({ TRUST_PROXY: '1', LIKE_AFTER_MS: '0' });
before(() => server.start());
after(() => server.end());

const file = (name) => path.join(server.dir, 'players', name.toLowerCase() + '.json');
const saw = (p, re) => p.log.filter((m) => m.t === 'system' && re.test(m.text)).length;
let net = 0; const address = () => `10.0.0.${++net}`;
async function join(name, world, change = {}, from = address()) {
  if (!fs.existsSync(file(name))) await (await Player.join(server, name, null, from)).close();
  const saved = JSON.parse(fs.readFileSync(file(name), 'utf8')); Object.assign(saved.inventory, change.inventory); fs.writeFileSync(file(name), JSON.stringify({ ...saved, ...change, inventory: saved.inventory }));
  return Player.join(server, name, world, from);
}
const LEVELED = { xp: 5000 };

test('visitors like a world, once each, and the owner hears about it', async () => {
  const own = await join('Hostess', 'CASTLE', { inventory: { [WORLD_LOCK]: 1 } }), early = await join('Early', 'CASTLE', LEVELED);
  early.send({ t: 'like' }); await early.quiet(); assert.equal(early.log.filter((m) => m.t === 'likes').at(-1).n, null, 'nobody owns it yet');
  const [x, y] = [Math.floor(own.pos[0]) + 1, Math.floor(own.pos[1]) - 1].map(Number); let at = null;
  for (const dx of [0, -2, 1, -3]) for (const dy of [0, -1]) if (!at && !own.fg[x + dx + (y + dy) * 100]) at = [x + dx, y + dy];
  own.send({ t: 'place', x: at[0], y: at[1], item: WORLD_LOCK, layer: 'fg' }); await early.wait((m) => m.t === 'likes' && m.n === 0);
  own.send({ t: 'like' }); await own.quiet(); assert.ok(saw(own, /Likes come from visitors/));
  const guests = [early, await join('Gast', 'CASTLE', LEVELED), await join('Hote', 'CASTLE', LEVELED)];
  for (const p of guests) for (let i = 0; i < 2; i++) { p.send({ t: 'like' }); await p.quiet(60); }
  assert.equal((await own.quiet(), own.log.filter((m) => m.t === 'likes').at(-1).n), 3); assert.equal(saw(own, /likes your world CASTLE/), 3); assert.ok(guests.every((p) => saw(p, /already like/) === 1));
  const novice = await join('Novice', 'CASTLE'); novice.send({ t: 'like' }); await novice.quiet(); assert.ok(saw(novice, /from level 3/));
  const twin = await join('Twin', 'CASTLE', LEVELED, '10.0.0.1'); twin.send({ t: 'like' }); await twin.quiet(); assert.ok(saw(twin, /from the same network/), 'not from the address of the owner');
  const list = await twin.ask({ t: 'worldlist' }, 'worldlist'); assert.deepEqual([list.best, list.liked], [null, [{ name: 'CASTLE', likes: 3 }]]);
  for (const p of [own, novice, twin, ...guests]) await p.close();
});

test('the World of the Day is chosen overnight, and its owner is paid once, whenever they come back', async () => {
  await server.stop(); const f = path.join(server.dir, 'likes.json'), data = JSON.parse(fs.readFileSync(f, 'utf8')); data.day--; fs.writeFileSync(f, JSON.stringify(data)); await server.start();
  const other = await join('Reader', 'ELSEWHERE'); await other.quiet(700); assert.deepEqual((await other.ask({ t: 'worldlist' }, 'worldlist')).best, { name: 'CASTLE', owner: 'Hostess', likes: 3 });
  const before = JSON.parse(fs.readFileSync(file('Hostess'), 'utf8')); let own = await join('Hostess', 'ELSEWHERE');
  assert.equal(saw(own, /World of the Day! You got/), 1); assert.equal(own.me.tokens, (before.tokens || 0) + WOTD_PRIZE.tokens); assert.equal(own.me.gems, before.gems + WOTD_PRIZE.gems);
  await other.close(); await own.close(); await server.stop(); await server.start(); own = await join('Hostess', 'ELSEWHERE'); assert.equal(saw(own, /World of the Day! You got/), 0); assert.equal(own.me.gems, before.gems + WOTD_PRIZE.gems); await own.close();
});

test('a player hears once which of their trees are ripe', async () => {
  const past = Date.now() - 1000, sown = [['FARM', 1, 1, past], ['FARM', 2, 1, past], ['OPENWORLD', 5, 5, past], ['FARM', 3, 1, Date.now() + 9e6]];
  let p = await join('Farmer', 'BARN', { sown }); assert.equal(saw(p, /ripe now: 2 in FARM, 1 in the wilderness/), 1);
  p.send({ t: 'enter', world: 'BARNB' }); await p.quiet(); assert.equal(saw(p, /ripe now/), 1); await p.close();
  assert.deepEqual(JSON.parse(fs.readFileSync(file('Farmer'), 'utf8')).sown, [sown[3]]); p = await join('Farmer', 'BARN'); assert.equal(saw(p, /ripe now/), 0); await p.close();
});

test('a guild reaches its weekly goal together, and only those who helped are paid', async () => {
  const { makeGuilds } = await import('../server/features/guilds.js'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-guild-')), WEEK = 7 * 86400000; let time = WEEK * 5 * 600; // the week of harvesting
  const someone = (name) => ({ profile: { name, gems: 5000, tokens: 0 }, heard: [] }), a = someone('Ann'), b = someone('Bob'), c = someone('Cat'), all = [a, b, c]; let dialog;
  const g = { online: () => all, find: (n) => all.find((p) => p.profile.name === n), send: (ws, m) => ws.heard.push(m.text), say: (ws, t) => ws.heard.push(t), refresh() {}, needsAccount: () => false, tooFast: () => false, isMuted: () => false, cleanChat: (s) => s,
    dialogs: { open: (ws, spec, answer) => { dialog = { text: JSON.stringify(spec.rows), answer: (button, fields = {}) => answer(button, { str: (k) => fields[k] || '' }) }; } } };
  const guilds = makeGuilds(g, dir, () => time), open = (ws) => { guilds.open(ws); return dialog; };
  open(a).answer('ok', { name: 'Trio' }); for (const p of [b, c]) { guilds.invite(a, p); guilds.command(p, 'guild', ['guild', 'join']); }
  guilds.track(a, 'harvest', 1); assert.match(open(a).text, /"value":1,"max":120/, 'the size is set when the week starts'); guilds.track(a, 'ore', 50); assert.match(open(a).text, /"value":1,/);
  guilds.track(b, 'harvest', 5); open(b).answer('week'); assert.equal(b.profile.gems, 5000, 'not reached yet');
  guilds.track(a, 'harvest', 200); assert.ok(b.heard.some((t) => /goal of the week/.test(t))); guilds.track(c, 'harvest', 60);
  const gems = a.profile.gems; for (let i = 0; i < 2; i++) for (const p of all) open(p).answer('week');
  assert.deepEqual([a.profile.gems - gems, a.profile.tokens, b.profile.tokens, c.profile.tokens], [GUILD_PRIZE.gems, GUILD_PRIZE.tokens, 0, 0]);
  time += WEEK; assert.match(open(a).text, /Mine ore","value":0,"max":300/);
  for (let i = 0; i < 100 && !fs.existsSync(path.join(dir, 'guilds.json')); i++) await sleep(20); // it is written in the background
  fs.rmSync(dir, { recursive: true });
});
