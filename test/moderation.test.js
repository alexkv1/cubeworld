// Player cards: who may summon, blacklist, kill, kick and ban whom.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeServer, Player, sleep } from './harness.js';
import { STORAGE, HUGE_LOCK } from '../shared/blocks.js';
import { WORLD_LOCK } from '../shared/items.js';

const server = makeServer(), DIRT = 2;
before(() => server.start());
after(() => server.end());

const join = (name, world) => Player.join(server, name, world);
const saw = (p, re) => p.log.some((m) => m.t === 'system' && re.test(m.text));
// a player whose saved backpack gets these items before they come in
// A slow machine may still be saving the player who just left, over what is written here: then once more.
async function rich(name, world, items = {}, tries = 5) {
  await (await join(name)).close(); await sleep(60);
  const file = path.join(server.dir, 'players', name.toLowerCase() + '.json'), saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  Object.assign(saved.inventory, items); fs.writeFileSync(file, JSON.stringify(saved)); const joined = await join(name, world);
  if (tries && Object.keys(items).some((id) => joined.has(id) < items[id])) { await joined.close(); return rich(name, world, items, tries - 1); }
  return joined;
}
// an empty tile next to the player
function spot(p, skip = 0) {
  const x0 = Math.floor(p.pos[0]), y0 = Math.floor(p.pos[1]);
  for (let y = y0 - 1; y > y0 - 4; y--) for (const dx of [1, -1, 2, -2, 3, -3]) if (!p.fg[x0 + dx + y * 100] && skip-- <= 0) return [x0 + dx, y];
  throw new Error('no free tile');
}
async function place(p, item, skip) { const [x, y] = spot(p, skip); await p.ask({ t: 'place', x, y, item, layer: 'fg' }, (m) => m.t === 'block' && m.x === x && m.y === y); return [x, y]; }
async function trading(a, b) {
  await a.chat(`/trade ${b.name}`); const from = a.log.length; b.send({ t: 'chat', text: `/trade ${a.name}` });
  await a.wait('dialog', from); await b.quiet(50); assert.equal(a.dialog.key, 'trade'); assert.equal(b.dialog.key, 'trade');
}
async function offer(p, id, n) { await p.pressed(`add:${id}`); if (p.dialog.focus === 'n') await p.pressed('put', { n }); }

// what `name` may press on the card of `other`
const actions = (d) => d.rows.filter((r) => r.t === 'buttons').flatMap((r) => r.items.map(([a]) => a));
async function staff(name, role, world, items) { const p = await rich(name, null, items); await p.close(); await sleep(60); const f = path.join(server.dir, 'players', name.toLowerCase() + '.json'), s = JSON.parse(fs.readFileSync(f)); s.role = role; fs.writeFileSync(f, JSON.stringify(s)); return join(name, world); }
const card = async (p, o) => { await p.opens({ t: 'wrench', player: o.id }); return actions(p.dialog); };

test('a player card shows level and country, and offers only what you may do', async () => {
  const a = await join('Ann', 'CARDS'), b = await join('Ben', 'CARDS');
  assert.ok(!(await card(a, b)).some((x) => /pull|kill|kick|ban|summon|blacklist/.test(x))); assert.match(a.labels(), /Level 1/); assert.match(a.labels(), /Country unknown/); // a home network has none
  for (const x of ['kill', 'ban', 'summon', 'blacklist', 'pull']) { await a.opens({ t: 'wrench', player: b.id }); a.press(x); await a.quiet(60); await sleep(200); }
  assert.ok(!b.log.some((m) => m.t === 'exited' || m.t === 'teleport' || m.t === 'lock_update')); 
  await b.opens({ t: 'wrench', player: b.id }); await b.pressed('ok', { skin: 0, country: false }); await a.opens({ t: 'wrench', player: b.id }); assert.match(a.labels(), /keeps their country private/i); await a.close(); await b.close();
});

test('a lock owner can summon and blacklist in their area only', async () => {
  const o = await rich('Squire', 'ESTATE', { [HUGE_LOCK]: 1 }), t = await join('Pest', 'ESTATE'); assert.ok(!(await card(o, t)).includes('blacklist')); const [x, y] = await place(o, HUGE_LOCK);
  const may = await card(o, t); assert.ok(may.includes('summon') && may.includes('blacklist') && !may.includes('kill') && !may.includes('ban')); assert.ok(!(await card(t, o)).includes('blacklist'));
  await o.pressed('ban'); await o.opens({ t: 'wrench', player: t.id }); await o.pressed('kill'); assert.ok(!t.log.some((m) => m.t === 'exited' || m.t === 'teleport'));
  await o.opens({ t: 'wrench', player: t.id }); await o.pressed('summon'); assert.ok(t.log.some((m) => m.t === 'teleport'));
  await o.opens({ t: 'wrench', player: t.id }); await o.pressed('blacklist'); const lock = t.log.findLast((m) => m.t === 'lock_update').lock; assert.deepEqual(lock.banned, ['Pest']);
  const out = t.pos[0] < lock.x0 || t.pos[0] > lock.x1 + 1; assert.ok(out, `put outside, at ${t.pos}`);
  assert.ok(!(await card(o, t)).includes('blacklist')); // not in the area any more
  // walking in is refused, whatever the client says
  const dir = t.pos[0] < lock.x0 ? 1 : -1; let from = t.log.length;
  for (let i = 0; i < 25; i++) { const to = [t.pos[0] + dir * 0.25, t.pos[1]]; t.simT += 1 / 15; const n = t.log.length; t.send({ t: 'move', pos: to, facing: 1, ts: t.simT, n: t.n, held: 0, anim: {} }); await sleep(67); if (t.log.slice(n).some((m) => m.t === 'teleport')) break; t.pos = to; }
  assert.ok(t.log.slice(from).some((m) => m.t === 'teleport')); assert.ok(t.pos[0] < lock.x0 || t.pos[0] > lock.x1 + 1);
  const edge = dir > 0 ? lock.x0 : lock.x1; from = t.log.length; t.send({ t: 'place', x: edge, y: Math.floor(t.pos[1]) - 1, item: DIRT, layer: 'fg' }); await t.quiet(); assert.ok(!t.log.slice(from).some((m) => m.t === 'block'));
  await o.opens({ t: 'wrench', x, y }); assert.match(o.labels(), /Allow again/); await o.pressed('allow:Pest', {}); assert.deepEqual(t.log.findLast((m) => m.t === 'lock_update').lock.banned, []); await o.close(); await t.close();
});

test('world owners can kill and ban; mods and admins can everywhere, but not above their rank', async () => {
  const o = await rich('Queen', 'PALACE', { [WORLD_LOCK]: 1, [STORAGE]: 1 }), [lx, ly] = await place(o, WORLD_LOCK), [bx, by] = await place(o, STORAGE), t = await join('Jester', 'PALACE');
  const may = await card(o, t); for (const x of ['pull', 'kill', 'kick', 'ban']) assert.ok(may.includes(x), x);
  await o.pressed('kill'); assert.ok(t.log.some((m) => m.t === 'teleport')); assert.ok(saw(t, /Jester was struck down by Queen/));
  const m = await staff('Warden', 'mod', 'PALACE'), a = await staff('Regent', 'admin', 'PALACE');
  assert.ok(!(await card(o, m)).includes('kick')); assert.ok(!(await card(m, a)).includes('kick')); assert.ok((await card(a, m)).includes('kick')); assert.ok((await card(m, o)).includes('ban'));
  await m.opens({ t: 'wrench', x: lx, y: ly }); assert.equal(m.dialog.ok, 'Save'); await m.pressed('ok', { public: false, level: 5, bpm: 100 }); await m.opens({ t: 'wrench', x: bx, y: by }); assert.equal(m.dialog.title, 'Storage Box');
  await m.opens({ t: 'wrench', player: t.id }); await m.pressed('ban'); assert.ok(t.log.some((x) => x.t === 'exited')); for (const p of [o, t, m, a]) await p.close();
});

test('a banned player can’t come straight back with a new account', async () => {
  const mod = await staff('Warden', 'mod', 'COURT'), t = await join('Returner', 'COURT');
  const login = async (m) => { const p = new Player(); p.log = []; p.name = m.name; p.ws = new (t.ws.constructor)(`ws://127.0.0.1:${server.port}`); p.ws.on('message', (d) => p.log.push(JSON.parse(d))); await new Promise((r) => p.ws.on('open', r)); const a = await p.ask({ t: 'login', password: 'correct horse', ...m }, 'auth'); p.ws.close(); return a; };
  assert.match((await login({ mode: 'register', name: 'Easy', password: 'Password1' })).error, /Too many people use/);
  await mod.chat('/mute Returner 600'); assert.match((await login({ mode: 'register', name: 'Loud2' })).error, /New accounts/); // nor around a mute
  await mod.chat('/unmute Returner'); assert.equal((await login({ mode: 'register', name: 'Loud3' })).error, undefined);
  await mod.chat('/ban Returner 5 being rude'); await t.wait('kicked');
  assert.match((await login({ mode: 'login', name: 'Returner' })).error, /banned/);
  assert.match((await login({ mode: 'register', name: 'Returner2' })).error, /New accounts/);
  await mod.chat('/unban Returner'); // the network is free again too
  for (const [mode, name] of [['register', 'Returner2'], ['login', 'Returner']]) assert.equal((await login({ mode, name })).error, undefined); await mod.close();
});
