// Other players in the 2D world. Positions arrive about 15 times a second, so
// each player is shown slightly in the past, gliding between two known
// positions at the speed they really moved.
import { drawCharacterCached } from '/js/avatar.js';
import { drawEnchanted } from '/js/art/wands.js';

const DELAY = 0.12;     // seconds behind the newest position; covers uneven arrival
const GAP = 0.2;        // a longer silence means the player stood still
const SEND = 1 / 15;    // how often a moving player reports
const REPAINTS = 180;   // players repainted in a second, shared by all in view
const JUMP = 5;         // tiles in one step: a teleport, so don't glide

export class RemotePlayers {
  constructor() { this.players = new Map(); this.t = 0; }

  add(s) {
    if (this.players.has(s.id)) { this.move(s.id, s.pos, s.facing, s.anim); this.players.get(s.id).aura = s.aura || null; return; }
    this.players.set(s.id, {
      x: s.pos[0], y: s.pos[1], path: [{ t: this.t, x: s.pos[0], y: s.pos[1] }], airT: 0,
      facing: s.facing || 1, moving: false, walkPhase: Math.random() * 6, punchT: 0,
      name: s.name, role: s.role, owner: !!s.owner, ghost: !!s.ghost, cosmetics: s.equipped || {}, aura: s.aura || null,
    });
  }
  remove(id) { this.players.delete(id); }
  clear() { this.players.clear(); }

  move(id, pos, facing, anim) {
    const e = this.players.get(id); if (!e) return;
    const path = e.path, last = path[path.length - 1], t = this.t, x = pos[0], y = pos[1];
    if (Math.abs(x - last.x) + Math.abs(y - last.y) > JUMP) { path.length = 0; e.x = x; e.y = y; }
    else if (t - last.t > GAP) path.push({ t: t - SEND, x: last.x, y: last.y });
    path.push({ t, x, y });
    if (path.length > 20) path.shift();
    if (facing) e.facing = facing < 0 ? -1 : 1;
    if (anim && anim.punch) { e.punchT = 1; if (anim.pa !== undefined) e.punchAngle = anim.pa; if (anim.pd !== undefined) e.punchDist = anim.pd; }
  }
  appearance(id, data) {
    const e = this.players.get(id); if (!e) return;
    if (data.name) e.name = data.name;
    if (data.role) e.role = data.role;
    if (data.equipped) e.cosmetics = data.equipped;
    if (data.owner !== undefined) e.owner = data.owner;
    if (data.ghost !== undefined) e.ghost = data.ghost;
  }
  setOwner(name) { for (const e of this.players.values()) e.owner = e.name === name; }

  update(dt) {
    this.t += dt;
    const at = this.t - DELAY;
    for (const e of this.players.values()) {
      const path = e.path;
      while (path.length > 1 && path[1].t <= at) path.shift();
      const a = path[0], b = path[1], k = b && at > a.t ? (at - a.t) / (b.t - a.t) : 0;
      const x = b ? a.x + (b.x - a.x) * k : a.x, y = b ? a.y + (b.y - a.y) * k : a.y;
      const vx = b ? (b.x - a.x) / Math.max(0.001, b.t - a.t) : 0;
      // the top of a jump is briefly level, so stay "in the air" a moment longer
      e.airT = Math.abs(y - e.y) > 0.004 ? 0.1 : Math.max(0, e.airT - dt);
      e.airborne = e.airT > 0;
      e.x = x; e.y = y;
      e.moving = Math.abs(vx) > 0.6 && !e.airborne;
      if (e.moving) e.walkPhase += dt * Math.abs(vx) * 1.5;
      if (e.punchT > 0) e.punchT = Math.max(0, e.punchT - dt * 4);
    }
  }

  draw(ctx, cam) {
    const hw = cam.w / 2 / cam.TILE + 2, hh = cam.h / 2 / cam.TILE + 2;
    const seen = [...this.players.values()].filter((e) => Math.abs(e.x - cam.x) <= hw + (e.punchT > 0 ? 6 : 0) && Math.abs(e.y - cam.y) <= hh + (e.punchT > 0 ? 6 : 0)); // a punch reaches 6 tiles
    const pace = Math.max(4, REPAINTS / seen.length);
    for (const e of seen) {
      const sx = (e.x - cam.x) * cam.TILE + cam.w / 2;
      const sy = (e.y - cam.y) * cam.TILE + cam.h / 2;
      const draw = () => drawCharacterCached(ctx, sx, sy, cam.TILE, {
        facing: e.facing, walkPhase: e.walkPhase, moving: e.moving, punchT: e.punchT,
        cosmetics: e.cosmetics, ghost: e.ghost,
        punchAngle: e.punchAngle, punchDist: e.punchDist, air: e.airborne,
        fps: Math.min(pace, e.moving || e.airborne || e.punchT > 0 ? 15 : 8),
      }, e);
      if (e.spell && !e.ghost) drawEnchanted(ctx, sx, sy, cam.TILE, e.spell, { facing: e.facing, air: e.airborne, moving: e.moving, res: Math.max(1, ctx.getTransform().a) }, draw); else draw();
    }
  }
}
