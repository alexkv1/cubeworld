// Local player: 2D side-view platformer physics (gravity, jump, wing
// double-jump + glide, bounce pads, ice), facing + walk/punch animation.
import { inside } from '/shared/access.js';
import { isSolid, blockSpecial, getBlockDef, isPain, isDeadly } from '/shared/blocks.js';
import { getItem } from '/shared/items.js';
import { drawCharacterCached } from '/js/avatar.js';
import { SWING } from '/shared/weapons.js';
import { drawEnchanted } from '/js/art/wands.js';
import { SNAIL_PACE } from '/shared/wands.js';
import { FROST_PACE } from '/shared/auras.js';

// Growtopia's reverse-engineered physics (from the app, via Ghidra), converted
// from px to tiles at 32 px/tile. Hitbox 20×30 px -> 0.625 × 0.94 tiles.
const HW = 0.31, H = 0.94, EPS = 0.001;   // 20×30 px hitbox (fits a 1-block gap)
const WALK = 7.8;                          // top speed 250 px/s
const ACCEL = 37.5;                        // accel/brake 1200 px/s²
const JUMP = 14.06;                        // takeoff 450 px/s  -> ~3.1 block jump
const GRAVITY = 31.25;                      // 1000 px/s² (symmetric up & down)
const MAX_FALL = 12.5;                      // fall cap 400 px/s  -> floaty descent
const JUMP_BRAKE = 156.25;                  // +5000 px/s² when you release jump while rising
const BOUNCE = 23, GLIDE = 5;
const STEP = 1 / 120;                       // physics step in seconds
const COYOTE = 0.1, JUMP_BUFFER = 0.12;     // forgiving timing (QoL)
// Pain blocks: 5 contacts = death, each charge decays over ~5s (Growtopia).
const PAIN_MAX = 5, PAIN_DECAY = 1 / 5, PAIN_CD = 0.42; // one hit per 0.42s of contact
const PAIN_KNOCK_UP = 13, PAIN_KNOCK_SIDE = 7;          // knockback (tiles/s)

export class LocalPlayer {
  constructor(world) {
    this.world = world;
    this.x = 0; this.y = 0;
    this.simT = 0; // seconds of physics simulated; the server checks movement against it
    this.vx = 0; this.vy = 0;
    this.acc = 0; this.px = 0; this.py = 0; // unspent time + position one step ago
    this.rx = 0; this.ry = 0;                // position to draw
    this.facing = 1; this.shape = 0; this.shapeV = 0;
    this.onGround = false;
    this.wingPower = 0; this.airJumps = 0;
    this.coyote = 0; this.jumpBuffer = 0; this.jumpCut = false;
    this.walkPhase = 0; this.moving = false;
    this.punchT = 0; this.punchPulse = false; this.punchAngle = 0; this.punchDist = 1;
    this.name = 'You'; this.role = 'player'; this.owner = false;
    this.ghost = false;
    this.equipped = {};
    this.spawnX = 0; this.spawnY = 0;
    // health / pain
    this.hp = 100; this.painCharge = 0; this.painCd = 0; this.invuln = 0;
    this.maxHp = 100; // grows with the level
    this.vital = 100; // what monsters left us, sent by the server
    this.hurt = 0; this.dead = false; this.deathFade = 0;
    this.canPass = () => true;   // (x, y): may pass a "Require access" entrance there (set by main)
    this.wallsAt = () => [];     // areas this player is kept out of (set by main)
    this.walls = [];
    this.onInteract = null;     // callback(x,y) when auto-triggered (portals)
    this._portalCd = 0;
    this.spell = null; this.gust = 0; // from an event wand, see js/spells.js
    this.chilled = false;             // in a Frost aura, see js/auras.js
  }

  emit(name, force) { if (this.onEvent) this.onEvent(name, force); } // jump, land, flap, bounce, hurt, die
  // Drawn taller (more than 0) or flatter for a moment, then springs back.
  stretch(by) { this.shape = by; this.shapeV = 0; }
  spring(dt) { const s = Math.min(dt, 0.03); this.shapeV += (-this.shape * 420 - this.shapeV * 22) * s; this.shape += this.shapeV * s; }
  // Thrown up and to one side (way: -1 or 1) by a Wind Wand or a Force aura.
  blow(way) { this.vy = -JUMP * 0.92; this.vx = way * WALK; this.gust = 0.6; this.onGround = false; this.coyote = 0; }
  setGhost(on) { this.ghost = on; this.vx = 0; this.vy = 0; }

  setIdentity(name, role, equipped) { this.name = name; this.role = role; this.setCosmetics(equipped); }
  setMaxHp(max) { if (this.vital >= this.maxHp) this.vital = max; this.maxHp = max; }
  setOwnerFlag(o) { this.owner = o; }
  setCosmetics(eq) {
    this.equipped = eq || {};
    const back = eq && eq.back ? getItem(eq.back) : null;
    this.wingPower = back && back.fly ? 1 : 0;
  }
  spawn(p) { this.vital = this.maxHp; this.x = p.x; this.y = p.y; this.spawnX = p.x; this.spawnY = p.y; this.vx = this.vy = 0; this.airJumps = this.wingPower; this.hp = this.maxHp; this.painCharge = 0; this.dead = false; this.deathFade = 0; this.invuln = 1; this.settle(); }
  teleport(p) { this.x = p[0]; this.y = p[1]; this.vx = this.vy = 0; this.invuln = 0.6; this.settle(); }

  // buffered: the actual jump is resolved in update() (coyote time + buffering)
  onJump() { this.jumpBuffer = JUMP_BUFFER; }
  punch(angle, dist) { this.punchT = 1; this.punchPulse = true; if (angle !== undefined && angle !== null) this.punchAngle = angle; if (dist !== undefined && dist !== null) this.punchDist = dist; }
  // With a weapon in hand, that is what you see; without one, the fist flies out as far as `dist`.
  swing(angle, dist) { this.punch(angle, getItem(this.equipped?.hand)?.damage ? SWING : dist); }
  consumePunch() { const p = this.punchPulse; this.punchPulse = false; return p; }

  // Physics runs in equal steps whatever the screen's refresh rate, so a jump is
  // just as high at 30 fps as at 144. The player is drawn between the last two.
  advance(dt, input) {
    if (this.world.has && !this.world.has(Math.floor(this.x))) { this.acc = 0; return; } // that part of the world is still on its way
    this.acc = Math.min(this.acc + dt, 0.1);
    while (this.acc >= STEP) { this.acc -= STEP; this.px = this.x; this.py = this.y; this.update(STEP, input); }
    const k = this.acc / STEP, dx = this.x - this.px, dy = this.y - this.py, far = Math.abs(dx) + Math.abs(dy) > 1; // teleported
    this.rx = far ? this.x : this.px + dx * k; this.ry = far ? this.y : this.py + dy * k;
  }
  settle() { this.px = this.rx = this.x; this.py = this.ry = this.y; }

  update(dt, input) {
    this.walls = this.wallsAt([this.x, this.y]);
    this.simT += dt;

    // ghost mode: free-fly, no gravity, no collision (noclip)
    if (this.ghost) {
      const gs = WALK * 1.5 * (input.sprint ? 1.7 : 1);
      let gx = 0, gy = 0;
      if (input.left) { gx -= 1; this.facing = -1; }
      if (input.right) { gx += 1; this.facing = 1; }
      if (input.jumpHeld) gy -= 1;
      if (input.down) gy += 1;
      this.vx = gx * gs; this.vy = gy * gs;
      this.x = Math.max(this.left + 0.3, Math.min(this.right - 0.3, this.x + this.vx * dt));
      this.y = Math.max(-4, Math.min(this.world.h + 4, this.y + this.vy * dt));
      this.onGround = false;
      this.moving = (gx !== 0 || gy !== 0);
      if (this.moving) this.walkPhase += dt * 6;
      if (this.punchT > 0) this.punchT = Math.max(0, this.punchT - dt * 4);
      return;
    }

    if (this.spell === 'freeze') { this.vx = this.vy = 0; this.moving = false; this.invuln = 0.6; this.jumpBuffer = 0; return; } // in a block of ice

    // --- horizontal: accelerate/brake toward top speed (1200 px/s²), slidey on ice ---
    let wish = 0;
    if (input.left) { wish -= 1; this.facing = -1; }
    if (input.right) { wish += 1; this.facing = 1; }
    const onIce = this.onGround && this.groundSlippery();
    const target = wish * WALK * Math.min(this.spell === 'snail' ? SNAIL_PACE : 1, this.chilled ? FROST_PACE : 1);
    this.gust = Math.max(0, this.gust - dt);
    const a = this.gust ? 0 : (onIce ? 8 : ACCEL) * dt;
    this.vx += Math.max(-a, Math.min(a, target - this.vx));

    // --- jump: buffered press + coyote time + wing double-jump ---
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.jumpBuffer > 0) {
      if (this.onGround || this.coyote > 0) { this.vy = -JUMP; this.onGround = false; this.coyote = 0; this.jumpBuffer = 0; this.emit('jump'); }
      else if (this.airJumps > 0) { this.vy = -JUMP; this.airJumps--; this.jumpBuffer = 0; this.emit('flap'); }
    }

    // --- gravity: symmetric 1000 px/s²; releasing jump while rising brakes it
    //     (Growtopia's variable jump); floaty descent capped at the fall cap ---
    let g = GRAVITY;
    if (!input.jumpHeld && this.vy < 0 && !this.gust) g += JUMP_BRAKE;
    this.vy += g * dt;
    if (this.wingPower > 0 && input.jumpHeld && this.vy > GLIDE) this.vy = GLIDE; // wing glide
    this.vy = Math.min(this.vy, MAX_FALL); // fall cap -> floaty fall

    const stood = this.onGround || this.coyote > 0, falling = this.vy;
    this.onGround = false;
    const prevFeetY = this.y;
    this.moveX(this.vx * dt);
    this.moveY(this.vy * dt);
    this.landPlatform(prevFeetY, input.down);

    if (this.onGround && !stood) this.emit('land', falling);

    // coyote time counts down once you leave the ground
    this.coyote = this.onGround ? COYOTE : Math.max(0, this.coyote - dt);

    // bounce pad under feet
    if (this.onGround) {
      const bx = Math.floor(this.x), by = Math.floor(this.y + 0.1);
      if (blockSpecial(this.world.get(bx, by)) === 'bounce') { this.vy = -BOUNCE; this.emit('bounce'); this.onGround = false; this.airJumps = this.wingPower; }
    }

    // timers + environment (spikes, lava, checkpoints, portals)
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurt = Math.max(0, this.hurt - dt * 2.5);
    this.deathFade = Math.max(0, this.deathFade - dt * 1.4);
    this._portalCd = Math.max(0, this._portalCd - dt);
    this.painCharge = Math.max(0, this.painCharge - PAIN_DECAY * dt);
    this.scanEnvironment(dt, input);
    this.hp = Math.min(this.vital, Math.round(this.maxHp * (1 - this.painCharge / PAIN_MAX)));

    if (this.y > this.world.h + 8) this.respawn();

    this.moving = Math.abs(this.vx) > 0.6 && this.onGround;
    if (this.moving) this.walkPhase += dt * Math.abs(this.vx) * 1.5;
    if (this.punchT > 0) this.punchT = Math.max(0, this.punchT - dt * 4);
  }

  respawn() { this.x = this.spawnX; this.y = this.spawnY; this.vx = this.vy = 0; this.airJumps = this.wingPower; this.hp = this.maxHp; this.painCharge = 0; this.invuln = 1.2; this.deathFade = 1; }
  groundSlippery() { const d = getBlockDef(this.world.get(Math.floor(this.x), Math.floor(this.y + 0.1))); return !!(d && d.slippery); }

  // Is there anything to do with Down here?
  canDrop() {
    if (this.ghost) return true; if (!this.onGround) return false;
    const R = Math.floor(this.y + 0.05); for (let x = Math.floor(this.x - HW + EPS); x <= Math.floor(this.x + HW - EPS); x++) if (blockSpecial(this.world.get(x, R)) === 'platform') return true;
    return false;
  }
  // One-way platforms: solid only from above. Land on top when falling onto one
  // (unless you hold Down to drop through). Rising passes straight through.
  landPlatform(prevFeetY, down) {
    if (down || this.vy < 0) return;
    const R = Math.floor(this.y + 1e-6);
    if (prevFeetY > R + 1e-3 || this.y < R) return; // feet didn't cross the platform top this frame
    const x0 = Math.floor((this.x - HW) + EPS), x1 = Math.floor((this.x + HW) - EPS);
    for (let x = x0; x <= x1; x++) {
      if (blockSpecial(this.world.get(x, R)) === 'platform') {
        this.y = R; this.vy = 0; this.onGround = true; this.airJumps = this.wingPower; return;
      }
    }
  }

  // Spikes/lava (pain), death spikes (instant), checkpoints, portals.
  scanEnvironment(dt, input) {
    const x0 = Math.floor((this.x - HW) + EPS), x1 = Math.floor((this.x + HW) - EPS);
    const y0 = Math.floor((this.y - H) + EPS), y1 = Math.floor(this.y + 0.06); // body + the tile under the feet
    let pain = false, deadly = false, painCx = this.x, cp = null, portal = null;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const id = this.world.get(x, y); if (!id) continue;
      if (isDeadly(id)) { deadly = true; painCx = x + 0.5; }
      else if (isPain(id)) { pain = true; painCx = x + 0.5; }
      const sp = blockSpecial(id);
      if (sp === 'checkpoint') cp = { x, y };
      else if (sp === 'portal') portal = { x, y };
    }
    if (this.invuln <= 0) {
      if (deadly) { this.die(); return; }
      if (pain) {
        this.painCd -= dt;
        if (this.painCd <= 0) this.applyPain(painCx);
      } else this.painCd = 0;
    }
    // checkpoint registers a new respawn point
    if (cp && (this.spawnX !== cp.x + 0.5 || this.spawnY !== cp.y + 1)) {
      this.spawnX = cp.x + 0.5; this.spawnY = cp.y + 1;
      if (this.onCheckpoint) this.onCheckpoint(cp.x, cp.y);
    }
    // portals teleport on touch (server validates access)
    if (portal && this._portalCd <= 0 && this.onInteract) { this._portalCd = 1.2; this.onInteract(portal.x, portal.y); }
  }

  applyPain(cx) {
    this.painCharge = Math.min(PAIN_MAX, this.painCharge + 1);
    this.painCd = PAIN_CD; this.hurt = 1; this.emit('hurt');
    const dir = Math.abs(this.x - cx) < 0.05 ? -this.facing : Math.sign(this.x - cx);
    this.vy = -PAIN_KNOCK_UP; this.vx = dir * PAIN_KNOCK_SIDE; this.onGround = false;
    if (this.painCharge >= PAIN_MAX) this.die();
  }
  die() { this.emit('die'); this.respawn(); }

  // the world's edges
  get left() { return this.world.minX ?? 0; }
  get right() { return this.world.maxX ?? this.world.w; }
  solidAt(x, y) {
    if (this.world.has && !this.world.has(x)) return true; // not sent yet
    if (this.walls.length && this.walls.some((l) => inside(l, x, y))) return true;
    const id = this.world.get(x, y);
    if (!id) return false;
    if (blockSpecial(id) === 'gate') { // entrance: solid unless you have access (or it's public)
      const d = this.world.doorAt ? this.world.doorAt(x, y) : null;
      const locked = d ? d.locked : true;
      return locked && !this.canPass(x, y);
    }
    return isSolid(id);
  }

  collides() {
    const x0 = Math.floor((this.x - HW) + EPS), x1 = Math.floor((this.x + HW) - EPS);
    const y0 = Math.floor((this.y - H) + EPS), y1 = Math.floor(this.y - EPS);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (this.solidAt(x, y)) return true;
    return false;
  }

  moveX(dx) {
    if (dx === 0) return;
    this.x = Math.max(this.left + HW, Math.min(this.right - HW, this.x + dx)); // the world's edges are walls
    if (!this.collides()) return;
    // auto step-up over a single-block ledge while grounded
    if (this.onGround) { this.y -= 1.0; if (!this.collides()) return; this.y += 1.0; }
    this.x = dx > 0 ? Math.floor((this.x + HW) - EPS) - HW - EPS : Math.floor((this.x - HW) + EPS) + 1 + HW + EPS;
    this.vx = 0;
  }
  moveY(dy) {
    if (dy === 0) return;
    // a bounce at a low frame rate covers over a tile per step: don't skip through blocks
    if (Math.abs(dy) > 0.5) { const vy = this.vy; this.moveY(dy / 2); if (this.vy === vy) this.moveY(dy / 2); return; }
    this.y += dy;
    if (!this.collides()) return;
    if (dy > 0) { this.y = Math.floor(this.y - EPS) - EPS; this.vy = 0; this.onGround = true; this.airJumps = this.wingPower; }
    else { this.y = Math.floor((this.y - H) + EPS) + 1 + H + EPS; this.vy = 0; }
  }

  cameraTarget() { return { x: this.rx, y: this.ry - 0.48 }; }
  eyeY() { return this.y - 0.48; }

  draw(ctx, cam) {
    const sx = (this.rx - cam.x) * cam.TILE + cam.w / 2;
    const sy = (this.ry - cam.y) * cam.TILE + cam.h / 2;
    const res = Math.max(1, ctx.getTransform().a), bent = Math.abs(this.shape) > 0.004; if (bent) { ctx.save(); ctx.translate(sx, sy); ctx.scale(1 - this.shape * 0.7, 1 + this.shape); ctx.translate(-sx, -sy); }
    const draw = () => drawCharacterCached(ctx, sx, sy, cam.TILE, {
      facing: this.facing, walkPhase: this.walkPhase, moving: this.moving, punchT: this.punchT,
      cosmetics: this.equipped, ghost: this.ghost,
      punchAngle: this.punchAngle, punchDist: this.punchDist, air: !this.onGround,
      res, fps: 30,
    }, this.look ||= { phase: 0 });
    if (this.spell && !this.ghost) drawEnchanted(ctx, sx, sy, cam.TILE, this.spell, { facing: this.facing, air: !this.onGround && this.spell !== 'freeze', moving: this.moving, res }, draw); else draw();
    if (bent) ctx.restore();
  }
}
