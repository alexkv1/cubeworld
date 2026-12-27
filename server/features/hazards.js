// Spikes, death spikes and lava. The browser bounces its player off them and
// respawns it after too many hits. That is what players see, and it always comes
// first. Here the server only counts how long somebody is on them, so a changed
// browser can't leave it out: whoever stays longer than bouncing allows is
// knocked out.
import { isPain, isDeadly } from '../../shared/blocks.js';
import { HALF_W, BODY_H } from '../movement.js';

const LIMIT = 1.5;        // seconds on spikes or lava; an honest player dies at about half of it
const WEIGHT = [0, 1, 2.4, 10]; // how fast the time runs, by what `touching` says
const COOLING = 0.25;     // and this much of it wears off per second elsewhere
const ABOVE = 0.35, ON = 0.1; // hovering just over them counts too
const SPARED_MS = 1500;   // after arriving or respawning

// What a body at x, y touches: 0 nothing, 1 spikes or lava, 2 almost death
// spikes, 3 death spikes (an honest player is gone by then).
export function touching(world, [x, y]) {
  let worst = 0;
  for (let ty = Math.floor(y - BODY_H + 0.05); ty <= Math.floor(y + ABOVE); ty++) for (let tx = Math.floor(x - HALF_W + 0.03); tx <= Math.floor(x + HALF_W - 0.03); tx++) {
    const id = world.get(tx, ty); if (!id) continue;
    if (isDeadly(id)) worst = Math.max(worst, ty <= y + ON ? 3 : 2); else if (isPain(id)) worst = Math.max(worst, 1);
  }
  return worst;
}
// The new count after `dt` seconds.
export const heatAfter = (heat, touch, dt) => (touch ? heat + dt * WEIGHT[touch] : Math.max(0, heat - dt * COOLING));
export const tooHot = (heat) => heat >= LIMIT;

export function makeHazards(g) {
  let last = Date.now();
  function tick(now) {
    const dt = Math.min(0.25, (now - last) / 1000); last = now;
    for (const room of g.rooms.values()) for (const ws of [...room.members]) {
      const { motion, pos, ghost } = ws.player;
      if (motion.rested) { motion.rested = false; ws.heat = 0; ws.sparedUntil = now + SPARED_MS; }
      if (ghost || now < ws.sparedUntil || g.wands.isFrozen(ws)) continue; // ice keeps the heat out
      const touch = touching(room.world, pos); ws.heat = heatAfter(ws.heat, touch, dt);
      if (tooHot(ws.heat)) { ws.heat = 0; g.mobs.knockOut(ws, 'was knocked out by something sharp or hot'); }
    }
  }
  return { tick };
}
