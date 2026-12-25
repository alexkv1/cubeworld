// Runs the browser's real physics (public/js/player.js) through the server's
// movement checks. Honest play must never be refused; cheats must be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./browser-modules.mjs', import.meta.url);

const { LocalPlayer } = await import('../public/js/player.js');
const { World, WIDTH } = await import('../server/world.js');
const { createMotion, resetMotion, checkMove } = await import('../server/movement.js');
const { wallsFor } = await import('../shared/access.js');
const { SPIKES, DEATH_SPIKES, CHECKPOINT, PLATFORM, GATE } = await import('../shared/blocks.js');

function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

function busyWorld(name, rand) {
  const w = new World(name);
  const pick = [SPIKES, DEATH_SPIKES, CHECKPOINT, PLATFORM, PLATFORM, GATE, 36, 36, 18, 3, 3, 17, 15];
  for (let i = 0; i < 500; i++) {
    const x = (rand() * WIDTH) | 0, y = 4 + ((rand() * 30) | 0);
    if (Math.abs(x - 50) < 3) continue;
    w.set(x, y, pick[(rand() * pick.length) | 0]);
  }
  return w;
}

class Client {
  constructor(world, equipped = {}, locks = []) {
    this.world = world; this.equipped = equipped; this.locks = locks;
    this.p = new LocalPlayer({ w: WIDTH, h: 52, get: (x, y) => world.get(x, y, 'fg'), doorAt: () => null });
    this.p.setCosmetics(equipped); this.p.canPass = () => false; this.p.wallsAt = (pos) => wallsFor(locks, 'me', pos);
    this.p.spawn(world.spawn);
    this.mv = createMotion(); this.pos = [this.p.x, this.p.y]; resetMotion(this.mv, this.pos);
    this.sentAt = 0; this.refused = [];
  }
  report(now, to = [this.p.x, this.p.y], ts = this.p.simT) {
    const res = checkMove(this.mv, { world: this.world, from: this.pos, to, ts, now, ghost: false, equipped: this.equipped, canPass: () => false, walls: wallsFor(this.locks, 'me', this.pos) });
    if (res.ok) this.pos = to; else this.refused.push({ why: res.why, from: this.pos, to, now });
    return res;
  }
}

const AREAS = [[53, 2, 57, 40], [40, 20, 44, 24], [62, 10, 72, 20]].map(([x0, y0, x1, y1]) => ({ x0, y0, x1, y1, banned: ['me'] }));
for (const [label, equipped, locks] of [['on foot', {}], ['with wings', { back: 604 }], ['next to areas that keep you out', { back: 604 }, AREAS]]) {
  test(`honest play ${label} is never corrected`, () => {
    let moves = 0, longest = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const rand = rng(seed * 7919);
      const c = new Client(busyWorld('T' + seed, rand), equipped, locks);
      const fps = [15, 30, 60, 144][seed % 4];
      let now = 10, input = {}, stall = 0; const late = [];
      for (let f = 0; f < fps * 60; f++) {
        const dt = (1 / fps) * (0.7 + rand() * 0.6);
        now += dt;
        if (rand() < 3 / fps) { const dir = rand(); input = { left: dir < 0.42, right: dir > 0.5, down: rand() < 0.1, jumpHeld: rand() < 0.6 }; }
        if (rand() < 4 / fps) c.p.onJump();
        c.p.update(dt, input);
        if (now - c.sentAt >= 1 / 15) { c.sentAt = now; late.push([[c.p.x, c.p.y], c.p.simT]); }
        // now and then the network holds everything back for up to 1.5 s
        if (stall > 0) stall -= dt; else if (rand() < 0.05 / fps) stall = rand() * 1.5;
        if (stall <= 0) for (const [to, ts] of late.splice(0)) { c.report(now, to, ts); moves++; }
        longest = Math.max(longest, Math.abs(c.p.x - 50));
      }
      assert.deepEqual(c.refused.slice(0, 2), [], `seed ${seed} at ${fps} fps`);
    }
    assert.ok(moves > 20000 && longest > (locks ? 5 : 20), 'the simulated players really moved');
  });
}

function flat() {
  const w = new World('FLAT', new Uint8Array(WIDTH * 52), new Uint8Array(WIDTH * 52));
  for (let x = 0; x < WIDTH; x++) w.set(x, 30, 3);
  w.spawn = { x: 50.5, y: 29.999 };
  return w;
}
function still(world, equipped) { const c = new Client(world, equipped); c.report(10, c.pos, 0); return c; }

test('teleporting is refused', () => {
  const c = still(flat());
  assert.equal(c.report(10.07, [70, 29.999], 0.07).ok, false);
  assert.equal(c.report(10.14, [NaN, 1], 0.14).ok, false);
  assert.equal(c.report(10.2, ['a', {}].map(Number), 0.2).ok, false);
});

test('running at twice the speed is refused, even with a doctored clock', () => {
  for (const clockRate of [1, 2]) {
    const c = still(flat());
    let x = 50.5, refused = 0;
    for (let i = 1; i <= 60; i++) { x += 7.8 * 2 / 15; if (!c.report(10 + i / 15, [x, 29.999], (i / 15) * clockRate).ok) { refused++; x = c.pos[0]; } }
    assert.ok(refused > 5, `clock ×${clockRate}: ${refused} refused`);
    assert.ok(c.pos[0] - 50.5 < 7.9 * 4 + 7.9 * 2 + 1, `got ${c.pos[0] - 50.5} tiles in 4 s`);
  }
});

test('hovering and climbing through the air are refused', () => {
  for (const [equipped, step] of [[{}, 0], [{}, -0.2], [{ back: 604 }, 0], [{ back: 604 }, -0.2]]) {
    const c = still(flat(), equipped);
    let y = 29.999, best = y;
    for (let i = 1; i <= 150; i++) {
      y += i < 12 ? -0.25 : step;
      if (!c.report(10 + i / 15, [50.5, y], i / 15).ok) y = c.pos[1];
      best = Math.min(best, y);
    }
    assert.ok(c.refused.length > 20);
    assert.ok(best > 29.999 - 8, `reached ${29.999 - best} tiles up`);
  }
});

test('walking through walls is refused', () => {
  const w = flat();
  for (let y = 20; y < 30; y++) w.set(52, y, 3);
  const c = still(w);
  let x = 50.5;
  for (let i = 1; i <= 60; i++) { x += 0.5; if (!c.report(10 + i / 15, [x, 29.999], i / 15).ok) x = c.pos[0]; }
  assert.ok(c.pos[0] < 52);
});

test('respawning at a checkpoint needs a visit to it first', () => {
  const w = flat(); w.set(60, 29, CHECKPOINT); w.set(80, 29, CHECKPOINT);
  const c = still(w);
  assert.equal(c.report(10.1, [80.5, 30], 0.1).ok, false);
  let t = 0.1;
  while (c.pos[0] < 64) { t += 1 / 15; assert.ok(c.report(10 + t, [c.pos[0] + 0.5, 29.999], t).ok); }
  assert.ok(c.report(10 + t + 0.1, [60.5, 29.999], t + 0.1).ok);
});
