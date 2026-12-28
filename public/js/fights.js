// The browser side of server/features/fights.js: swinging at players, shooting, and
// showing everybody's shots, hits and health. The server decides what hits; here a shot
// only flies the same way until the server says where it ended.
import { weaponOf, fly, angleTo, SHOTS } from '/shared/weapons.js';
import { isSolid } from '/shared/blocks.js';
import { SHOT_ART, SHOT_COLOR } from '/js/art/weapons.js';
import { bar } from '/js/mobs.js';
import { play } from '/js/sound.js';
import { calm } from '/js/settings.js';

const NEAR = 0.9;          // how far beside a player you may point, in tiles
const KEPT = 300;          // ms a click that came too early waits for its turn
const BAR_MS = 5000;       // how long a hit player's health is shown
const SOUND = { arrow: 'bow', star: 'laser', gel: 'splat', quarrel: 'bow', round: 'crack', nail: 'crack', ember: 'crack', shard: 'chime', comet: 'zip', beam: 'zip' };
const FAST = 30;           // tiles a second: from here on, a shot is past somebody before the news that it hit them
const gone = (s) => Math.hypot(s.x - s.x0, s.y - s.y0); // how far it has flown

export class Fights {
  constructor(game) { this.game = game; this.clear(); }
  clear() { this.shots = new Map(); this.health = new Map(); this.early = null; }
  get gun() { const w = weaponOf(this.game.player.equipped?.hand); return w.shot ? w : null; }
  who(id) { return id === this.game.myId ? this.game.player : this.game.remotes.players.get(id); }

  onMessage(m) {
    const { game } = this;
    if (m.t === 'shots') {
      for (const [id, vx, vy] of m.all) this.shots.set(id, { k: m.k, by: m.by, x: m.x, y: m.y, x0: m.x, y0: m.y, vx, vy, age: 0 });
      if (m.by !== game.myId && game.nearView(m.x, m.y)) play(SOUND[m.k] || 'shot'); return true;
    }
    if (m.t === 'shotend') {
      const s = this.shots.get(m.id); if (!s) return true;
      // a fast one is still shown flying to where it ended, so that you see it from close by too
      s.end = m; if (s.still || SHOTS[s.k].speed < FAST || gone(s) >= Math.hypot(m.x - s.x0, m.y - s.y0)) this.finish(m.id, s); return true;
    }
    if (m.t !== 'smack') return false;
    const p = this.who(m.id), again = performance.now() - (this.health.get(m.id)?.at ?? -Infinity) < 300; this.health.set(m.id, { hp: m.hp, max: m.max, at: performance.now() }); if (!p) return true;
    game.features.mobs.number(p.x, p.y - 1.1, m.n, m.crit); game.particles.burst(p.x, p.y - 0.5, '#ff5a6a', again ? 2 : 7); // under fast fire you still see who is hit
    if (m.id !== game.myId && game.nearView(p.x, p.y)) play('smack'); return true;
  }

  // Is a fast shot at somebody? It stops there, and the server says whether it hit.
  touches(s) {
    const { remotes, player, myId, features } = this.game, at = (o) => !o.ghost && Math.abs(o.x - s.x) < 0.4 && s.y < o.y && s.y > o.y - 1;
    if (s.by !== myId && at(player)) return true;
    for (const [id, o] of remotes.players) if (id !== s.by && at(o)) return true;
    for (const e of features.mobs.all.values()) if (Math.abs(e.x - s.x) < e.k.w && s.y < e.y && s.y > e.y - e.k.h) return true;
    return false;
  }
  finish(id, s) {
    const { game } = this, { x, y, hit } = s.end; this.shots.delete(id); if (!hit) return;
    game.particles.burst(x, y, SHOT_COLOR[s.k], calm.matches || SHOTS[s.k].speed >= FAST ? 2 : 5); if (hit === 1 && game.nearView(x, y)) play('thud');
  }

  // --- attacking ------------------------------------------------------------------
  // Pressed at a point in tiles. True if that starts an attack; otherwise it digs.
  start(wx, wy, aim) {
    const { game } = this, { world, player } = game; if (player.ghost) return false;
    const fg = aim.inReach ? world.get(aim.tx, aim.ty, 'fg') : 0, wall = aim.inReach && !world.isEarth(aim.tx, aim.ty) && world.get(aim.tx, aim.ty, 'bg');
    if (fg || (aim.inReach && aim.tree) || (aim.layer === 'bg' && wall)) return false;
    if (!this.gun && (game.features.battle.on || this.target(wx, wy, wall ? 0 : NEAR) === null)) return false;
    if (!this.go(wx, wy)) this.early = { wx, wy, until: performance.now() + KEPT };
    return true;
  }
  // One swing or shot, if it is time for one. Holding the button calls this over and over.
  go(wx, wy) {
    const { game } = this, { player: p, net } = game, { mobs } = game.features, gun = this.gun, dx = wx - p.x, dy = wy - (p.y - 0.47);
    if (gun) {
      if (!mobs.ready(gun.every)) return false;
      const a = angleTo(gun.shot, dx, dy); net.send({ t: 'shoot', a }); p.facing = dx < 0 ? -1 : 1; p.swing(a); play(SOUND[gun.shot] || 'shot');
    } else {
      const id = this.target(wx, wy, NEAR); if (id === null) return true;
      if (!mobs.ready(mobs.weapon.every)) return false;
      const o = this.who(id), ox = o.x - p.x, oy = o.y - 0.5 - p.eyeY(); net.send({ t: 'strike', id }); p.facing = ox < 0 ? -1 : 1; p.swing(Math.atan2(oy, ox), Math.hypot(ox, oy)); play('swing');
    }
    this.early = null; return true;
  }
  // The player in reach nearest to the pointer: right under it, or up to `near` tiles off.
  target(wx, wy, near) {
    const { player: p, remotes } = this.game, { reach } = this.game.features.mobs.weapon; let best = null, least = Infinity;
    for (const [id, o] of remotes.players) {
      if (o.ghost || Math.hypot(Math.max(0, Math.abs(o.x - p.x) - 0.31), o.y - p.y) > reach) continue;
      const d = Math.hypot(wx - o.x, wy - (o.y - 0.5)), on = Math.abs(wx - o.x) < 0.45 && wy < o.y + 0.05 && wy > o.y - 1.1;
      if ((on || d < near) && d < least) { least = d; best = id; }
    }
    return best;
  }

  update(dt) {
    if (this.early) { if (performance.now() > this.early.until) this.early = null; else this.go(this.early.wx, this.early.wy); }
    const { world } = this.game;
    for (const [id, s] of this.shots) {
      s.age += dt; if (s.age > SHOTS[s.k].life + 0.6) { this.shots.delete(id); continue; } // its end was never heard of
      if (s.still || s.age > SHOTS[s.k].life) continue;
      const n = Math.ceil(SHOTS[s.k].speed * dt / 0.3); for (let i = 0; i < n && !s.still; i++) { fly(s, dt / n); s.still = isSolid(world.get(Math.floor(s.x), Math.floor(s.y))) || (SHOTS[s.k].speed >= FAST && this.touches(s)) || (!!s.end && gone(s) >= Math.hypot(s.end.x - s.x0, s.end.y - s.y0)); }
      if (s.still && s.end) this.finish(id, s);
    }
  }

  // --- drawing -----------------------------------------------------------------------
  draw(ctx, cam) {
    const T = cam.TILE;
    for (const s of this.shots.values()) {
      const x = (s.x - cam.x) * T + cam.w / 2, y = (s.y - cam.y) * T + cam.h / 2; if (s.still || s.age > SHOTS[s.k].life || x < -99 || y < -99 || x > cam.w + 99 || y > cam.h + 99) continue;
      ctx.save(); ctx.translate(x, y); ctx.scale(T / 100, T / 100); ctx.rotate(Math.atan2(s.vy, s.vx)); SHOT_ART[s.k](ctx, s.age, gone(s) * 100); ctx.restore();
    }
  }
  // The health of players who were just hit, over their names. Your own is on the screen already.
  drawBars(ctx, cam) {
    const T = cam.TILE, now = performance.now();
    for (const [id, h] of this.health) {
      const p = this.who(id); if (now - h.at > BAR_MS || !p) { this.health.delete(id); continue; } if (id === this.game.myId || p.ghost) continue;
      bar(ctx, (p.x - cam.x) * T + cam.w / 2 - T * 0.5, (p.y - 1.72 - cam.y) * T + cam.h / 2, T, 7, h.hp / h.max, h.hp > h.max / 2 ? '#58d86a' : h.hp > h.max / 4 ? '#ffc93a' : '#ff5a6a');
    }
  }
}
