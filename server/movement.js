// Movement checks. The browser simulates its own player (that keeps controls
// instant), and the server accepts each reported position only if the physics in
// public/js/player.js could have produced it. Anything else is refused and the
// client is moved back to the last good position.
//
// Clients report `ts`, the seconds of physics they have simulated. Limits are
// measured against that, not against arrival time, so network hiccups that bunch
// messages together are harmless. The simulated clock itself may not run ahead
// of the server's clock, which is what stops speed hacks.

import { inside } from '../shared/access.js';
import { isSolid, isPain, isDeadly, blockSpecial } from '../shared/blocks.js';
import { getItem } from '../shared/items.js';

export const HALF_W = 0.31, BODY_H = 0.94; // hitbox, same as player.js

// How far from the eyes a player can touch tiles. The client allows 5; the rest
// covers movement since its last position update.
export const REACH = 6;
const EYE = 0.48;
export function canReach(player, x, y) {
  if (player.ghost) return true;
  const dx = x + 0.5 - player.pos[0], dy = y + 0.5 - (player.pos[1] - EYE);
  return dx * dx + dy * dy <= REACH * REACH;
}
export function bodyOverlapsTile(pos, x, y) {
  return pos[0] + HALF_W - 0.05 > x && pos[0] - HALF_W + 0.05 < x + 1 && pos[1] - 0.05 > y && pos[1] - BODY_H + 0.05 < y + 1;
}

// Physics limits (tiles, seconds) with a little headroom over player.js.
const WALK = 7.9, FALL = 12.6, RISE = 23.1;
const GHOST = 20.2;
const GRAVITY = 31.25, JUMP = 14.06, BOUNCE = 23;
const JUMP_RISE = (JUMP * JUMP) / (2 * GRAVITY);
const JUMP_TIME = JUMP / GRAVITY;

const MAX_STEP = 0.15;    // longest physics step one message may cover
const CLOCK_BANK = 2;     // how far (s) a stalled connection may catch up
const SKIN = 0.06;        // hitbox tolerance when checking for walls
const AIR_GRACE = 0.25;   // coyote time + the gap between two messages
const AIR_SLACK = 0.6;    // tiles

export function createMotion() {
  return {
    n: 0,               // teleport number; moves carrying an older one are stale
    ts: null,           // client's simulated clock at the last accepted message
    clock: 1.5,         // simulated seconds the client may still spend
    seen: null,         // server time of the last message
    slackX: 0.6, slackDown: 0.8, slackUp: 1.1,
    launches: [],       // recent supports a jump may have started from, see below
    wings: false,       // had wings at any point during this jump
    checkpoints: [],    // the last respawn points touched in this world
    rested: true,       // just arrived somewhere or respawned, see features/hazards.js
  };
}

// Call when the server itself moves a player (world entry, doors, /tp).
export function resetMotion(mv, pos, { freshJump = true } = {}) {
  mv.n++;
  mv.slackX = 0.6; mv.slackDown = 0.8; mv.slackUp = 1.1;
  mv.launches = [];
  mv.wings = false;
  launchFrom(mv, pos[1], freshJump ? JUMP : 0, freshJump);
  if (freshJump) mv.rested = true;
}

// Remember a support: { y, lift: take-off speed, airJump: wing jump available,
// air: simulated seconds since }. Several are kept, because we can't tell a
// player who landed on a ledge from one who flew past it off a bounce pad.
const MAX_LAUNCHES = 8, LAUNCH_LIFETIME = 5;
function launchFrom(mv, y, lift, airJump = true) {
  mv.launches = mv.launches.filter((l) => l.y !== y || l.lift !== lift).slice(-(MAX_LAUNCHES - 1));
  mv.launches.push({ y, lift, airJump, air: 0 });
}

// A monster's hit throws a player up a little, even in mid-air.
export function knock(mv, pos) { launchFrom(mv, pos[1], JUMP * 0.6, false); }
// A Wind Wand throws them as high as a jump, and they can still use their wings.
export function blow(mv, pos) { launchFrom(mv, pos[1], JUMP); }
// Time passes for a frozen player, but nothing they report counts.
export function idle(mv, ts, now) { mv.seen = now; if (Number.isFinite(ts)) mv.ts = ts; }

// Same rule as LocalPlayer.solidAt.
function blocked(world, x, y, rules) {
  if (rules.walls.length && rules.walls.some((l) => inside(l, x, y))) return true;
  const id = world.get(x, y);
  if (!id) return false;
  if (blockSpecial(id) === 'gate') {
    const d = world.doors[`${x},${y}`];
    return (d ? d.locked : true) && !rules.canPass(x, y);
  }
  return isSolid(id);
}

export function bodyCollides(world, x, y, rules, skin = SKIN) {
  const x0 = Math.floor(x - HALF_W + skin), x1 = Math.floor(x + HALF_W - skin);
  const y0 = Math.floor(y - BODY_H + skin), y1 = Math.floor(y - skin);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (blocked(world, tx, ty, rules)) return true;
  return false;
}

// Is there an open route between two nearby positions? Searches the tiles around
// them, so a thin wall cannot be crossed even by a move that is short enough.
function hasRoute(world, from, to, rules) {
  const sx = Math.floor(from[0]), sy = Math.floor(from[1] - BODY_H / 2);
  const ex = Math.floor(to[0]), ey = Math.floor(to[1] - BODY_H / 2);
  if (sx === ex && sy === ey) return true;
  const x0 = Math.min(sx, ex) - 1, x1 = Math.max(sx, ex) + 1;
  const y0 = Math.min(sy, ey) - 1, y1 = Math.max(sy, ey) + 1;
  const seen = new Set([`${sx},${sy}`]);
  const queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.pop();
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
      const key = `${nx},${ny}`;
      if (seen.has(key) || blocked(world, nx, ny, rules)) continue;
      if (nx === ex && ny === ey) return true;
      seen.add(key); queue.push([nx, ny]);
    }
  }
  return false;
}

// Something the player stands on, or may have touched during the last `dt`
// seconds (landing and jumping again fits between two messages).
// Returns { y, lift } or null.
function findSupport(world, pos, dt, rules) {
  const [x, y] = pos;
  const side = HALF_W + 0.15 + WALK * dt;
  const x0 = Math.floor(x - side), x1 = Math.floor(x + side);
  const jumpReach = y + 0.3 + JUMP * dt, bounceReach = y + 0.3 + BOUNCE * dt;
  let best = null;
  for (let ty = Math.floor(y - BODY_H); ty <= bounceReach; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const id = world.get(tx, ty);
      if (!id) continue;
      const special = blockSpecial(id);
      if (special !== 'bounce' && ty > jumpReach) continue;
      if (isPain(id) || isDeadly(id)) { best = best || { y, lift: JUMP }; continue; } // spikes and lava throw you up
      if (ty < Math.floor(y + 0.05)) continue;
      if (special !== 'platform' && !blocked(world, tx, ty, rules)) continue;
      if (blocked(world, tx, ty - 1, rules)) continue; // the side of a wall is not a floor
      if (special === 'bounce') return { y: ty, lift: BOUNCE };
      best = best || { y: ty, lift: JUMP };
    }
  }
  return best;
}

// Highest a player can be above their last support after `air` seconds.
export function maxHeight(air, lift, wings, airJump) {
  let peak = (lift * lift) / (2 * GRAVITY), peakTime = lift / GRAVITY;
  if (wings && airJump) { peak += JUMP_RISE; peakTime += JUMP_TIME; }
  const t = air - peakTime - AIR_GRACE;
  if (t <= 0) return peak + AIR_SLACK;
  const drop = wings ? 5 * t : (t < 0.4 ? 0.5 * GRAVITY * t * t : 2.5 + 12.5 * (t - 0.4));
  return peak - drop + AIR_SLACK;
}

function nearRespawn(mv, world, pos, walls) {
  const near = (sx, sy) => Math.abs(pos[0] - sx) <= 1.2 && pos[1] >= sy - 2 && pos[1] <= sy + 1.5;
  return near(world.spawn.x, world.spawn.y) || mv.checkpoints.some(([cx, cy]) => near(cx, cy) && !walls.some((l) => inside(l, Math.floor(cx), cy - 1)));
}

function noteCheckpoints(mv, world, pos) {
  for (let ty = Math.floor(pos[1] - BODY_H - 0.3); ty <= Math.floor(pos[1] + 0.3); ty++) {
    for (let tx = Math.floor(pos[0] - HALF_W - 0.5); tx <= Math.floor(pos[0] + HALF_W + 0.5); tx++) {
      if (blockSpecial(world.get(tx, ty)) !== 'checkpoint') continue;
      const at = [tx + 0.5, ty + 1];
      mv.checkpoints = mv.checkpoints.filter((c) => c[0] !== at[0] || c[1] !== at[1]).slice(-2);
      mv.checkpoints.push(at);
    }
  }
}

// Decide whether `to` is a legal next position. `now` is a monotonic time in
// seconds. Returns { ok: true } or { ok: false, why }.
export function checkMove(mv, { world, from, to, ts, now, ghost, equipped, canPass, walls = [], pace = 1 }) {
  // pace: how fast they may walk, 1 is normal
  // walls: areas this player is kept out of
  const rules = { canPass, walls };
  if (!Number.isFinite(to[0]) || !Number.isFinite(to[1])) return { ok: false, why: 'invalid' };
  if (to[0] < world.minX || to[0] > world.maxX || to[1] < -60 || to[1] > world.h + 12) return { ok: false, why: 'bounds' };

  // simulated time covered by this message, never more than real time allows
  if (mv.seen !== null) mv.clock = Math.min(CLOCK_BANK, mv.clock + Math.max(0, now - mv.seen) * 1.01);
  mv.seen = now;
  let dt = 0;
  if (Number.isFinite(ts)) {
    dt = mv.ts === null ? 0.12 : Math.max(0, Math.min(MAX_STEP, ts - mv.ts));
    mv.ts = ts;
  }
  dt = Math.min(dt, mv.clock);
  mv.clock -= dt;

  const dx = Math.abs(to[0] - from[0]), dy = to[1] - from[1];

  if (ghost) {
    const reach = GHOST * dt + 0.6;
    launchFrom(mv, to[1], JUMP);
    return dx <= reach && Math.abs(dy) <= reach ? { ok: true } : { ok: false, why: 'speed' };
  }

  // Dying or falling out of the world puts the client back at its respawn point.
  if ((dx > 0.7 || Math.abs(dy) > 1.5) && nearRespawn(mv, world, to, walls)) {
    launchFrom(mv, to[1], JUMP); mv.rested = true;
    return { ok: true };
  }

  const leftX = mv.slackX + WALK * pace * dt - dx;
  const leftDown = mv.slackDown + FALL * dt - Math.max(0, dy);
  const leftUp = mv.slackUp + RISE * dt - Math.max(0, -dy);
  if (leftX < 0 || leftDown < 0 || leftUp < 0) return { ok: false, why: 'speed' };

  // A block may have appeared around a player who was already there; let them out.
  if (!bodyCollides(world, from[0], from[1], rules)) {
    if (bodyCollides(world, to[0], to[1], rules)) return { ok: false, why: 'wall' };
    if (!hasRoute(world, from, to, rules)) return { ok: false, why: 'wall' };
  } else launchFrom(mv, from[1], JUMP);

  // flying: height above the last support must fit a jump that started there
  const back = equipped && equipped.back ? getItem(equipped.back) : null;
  const hasWings = !!(back && back.fly);
  mv.wings = mv.wings || hasWings;
  for (const l of mv.launches) l.air += dt;
  // the newest stays however old it is: its limit just keeps falling
  mv.launches = mv.launches.filter((l, i, all) => l.air < LAUNCH_LIFETIME || i === all.length - 1);
  const support = findSupport(world, to, dt, rules);
  if (support) { launchFrom(mv, support.y, support.lift); mv.wings = hasWings; }
  else if (!mv.launches.some((l) => l.y - to[1] <= maxHeight(l.air, l.lift, mv.wings, l.airJump))) return { ok: false, why: 'fly' };

  mv.slackX = Math.min(0.6, leftX);
  mv.slackDown = Math.min(0.8, leftDown);
  mv.slackUp = Math.min(1.1, leftUp);
  noteCheckpoints(mv, world, to);
  return { ok: true };
}
