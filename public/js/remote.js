// Other players in the 2D world: interpolated position + derived animation.
import { drawCharacterCached } from '/js/avatar.js';

export class RemotePlayers {
  constructor() { this.players = new Map(); }

  add(s) {
    if (this.players.has(s.id)) { this.move(s.id, s.pos, s.facing, s.anim); return; }
    this.players.set(s.id, {
      x: s.pos[0], y: s.pos[1], tx: s.pos[0], ty: s.pos[1],
      facing: s.facing || 1, moving: false, walkPhase: Math.random() * 6, punchT: 0,
      name: s.name, role: s.role, owner: !!s.owner, ghost: !!s.ghost, cosmetics: s.equipped || {},
    });
  }
  remove(id) { this.players.delete(id); }
  clear() { this.players.clear(); }

  move(id, pos, facing, anim) {
    const e = this.players.get(id); if (!e) return;
    const dx = pos[0] - e.tx;
    e.moving = Math.abs(dx) > 0.01;
    e.tx = pos[0]; e.ty = pos[1];
    if (facing) e.facing = facing < 0 ? -1 : 1;
    if (anim && anim.punch) { e.punchT = 1; if (anim.pa !== undefined) e.punchAngle = anim.pa; if (anim.pd !== undefined) e.punchDist = anim.pd; }
  }
  appearance(id, data) {
    const e = this.players.get(id); if (!e) return;
    if (data.role) e.role = data.role;
    if (data.equipped) e.cosmetics = data.equipped;
    if (data.owner !== undefined) e.owner = data.owner;
    if (data.ghost !== undefined) e.ghost = data.ghost;
  }
  setOwner(name) { for (const e of this.players.values()) e.owner = e.name === name; }

  update(dt) {
    for (const e of this.players.values()) {
      e.airborne = Math.abs(e.ty - e.y) > 0.05; // interpolating vertically => jumping/falling
      e.x += (e.tx - e.x) * Math.min(1, dt * 12);
      e.y += (e.ty - e.y) * Math.min(1, dt * 12);
      if (e.moving) e.walkPhase += dt * 8;
      if (e.punchT > 0) e.punchT = Math.max(0, e.punchT - dt * 4);
    }
  }

  draw(ctx, cam) {
    for (const e of this.players.values()) {
      const sx = (e.x - cam.x) * cam.TILE + cam.w / 2;
      const sy = (e.y - cam.y) * cam.TILE + cam.h / 2;
      drawCharacterCached(ctx, sx, sy, cam.TILE, {
        facing: e.facing, walkPhase: e.walkPhase, moving: e.moving, punchT: e.punchT,
        cosmetics: e.cosmetics, name: e.name, role: e.role, owner: e.owner, ghost: e.ghost,
        punchAngle: e.punchAngle, punchDist: e.punchDist, air: e.airborne,
      }, e);
    }
  }
}
