// Remembers when the trees a player planted get ripe, to tell them when they
// come back. profile.sown: [[world, x, y, ripe at], ...], the newest last.
import { OPEN } from '../openworld.js';

const MOST = 60, WORTH_SAYING = 3;

export function makeGarden(now = Date.now) {
  const place = (ws) => ws.roomRef.world.name;
  const without = (p, name, { x, y }) => (p.sown || []).filter((s) => s[0] !== name || s[1] !== x || s[2] !== y);
  function planted(ws, tree) { ws.profile.sown = [...without(ws.profile, place(ws), tree), [place(ws), tree.x, tree.y, tree.planted + tree.growSeconds * 1000]].slice(-MOST); }
  function gone(ws, tree) { if (ws.profile.sown) ws.profile.sown = without(ws.profile, place(ws), tree); }
  // Once, when somebody starts to play. Others may have harvested some, so they are only mentioned once.
  function welcome(ws, say) {
    if (ws.welcomed) return; ws.welcomed = true;
    const p = ws.profile, ripe = (p.sown || []).filter((s) => s[3] <= now()); if (ripe.length < WORTH_SAYING) return;
    p.sown = p.sown.filter((s) => s[3] > now());
    const by = new Map(); for (const [name] of ripe) by.set(name, (by.get(name) || 0) + 1);
    const where = [...by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, n]) => `${n} in ${name === OPEN ? 'the wilderness' : name}`);
    say(ws, `🌳 Your trees should be ripe now: ${where.join(', ')}.`);
  }
  return { planted, gone, welcome };
}
