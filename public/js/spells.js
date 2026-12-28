// What wands do on screen: players under a spell look different, a flash
// shows who used a wand on whom, and a line says how long your own spell lasts. The
// rules are the server's (server/features/wands.js); here your own player keeps to them
// too, so that nothing has to be put back.
import { drawZap, drawLightning, drawStorm } from '/js/art/wands.js';
import { play } from '/js/sound.js';
import { calm } from '/js/settings.js';
import { WAND_BY_ID, WAND_BY_SPELL, WAND_RANGE, AREA_RANGE } from '/shared/wands.js';
import { getItem } from '/shared/items.js';

const ZAP_MS = 380, POINT = 1.2; // how far from a player you may point, in tiles
const YOU = { freeze: '❄ Frozen', fire: '🔥 On fire! Find water', curse: '💀 Cursed hands', snail: '🐌 Slow as a snail', slime: '🟢 You are a slime', shrink: '🤏 Tiny' };
const PUFF = { freeze: '#bdf0ff', fire: '#ff8a2a', curse: '#9b5cf0', snail: '#8fce4a', slime: '#4fd06a', shrink: '#ff8ac8', wind: '#e8fbff', swap: '#4f8cff', bolt: '#ffe14a', heart: '#ff5a7a' };

export class Spells {
  constructor(game) { this.game = game; this.clear(); }
  clear() { this.until = new Map(); this.zaps = []; this.storms = []; if (this.game.player) this.game.player.spell = null; }
  who(id) { return id === this.game.myId ? this.game.player : this.game.remotes.players.get(id); }
  // Returns true if the message was one of ours.
  onMessage(m) {
    const { game } = this;
    if (m.t === 'storm') { this.storms.push({ x: m.x, y: m.y, ms: m.ms, at: performance.now() }); return true; }
    if (m.t === 'zap') {
      this.zaps.push({ k: m.k, from: m.from, to: m.to, at: performance.now(), seed: Math.random() * 9 }); if (this.zaps.length > 20) this.zaps.shift();
      if (game.nearView(...m.to)) { play('zap'); if (m.k === 'bolt') play('boom'); if (m.k === 'freeze') play('freeze'); if (m.k === 'heart') play('goal'); game.particles.burst(m.to[0], m.to[1], PUFF[m.k], calm.matches ? 4 : 14); if (m.k === 'swap') game.particles.burst(m.from[0], m.from[1], PUFF.swap, 10); }
      return true;
    }
    if (m.t !== 'spell') return false;
    if (m.k === 'wind') { if (m.id === game.myId) game.player.blow(m.way); return true; }
    this.set(m.id, m.k, m.ms); return true;
  }
  set(id, k, ms) {
    const p = this.who(id); if (!p) return; const was = p.spell; p.spell = k;
    if (k) this.until.set(id, performance.now() + ms); else this.until.delete(id);
    if (was === 'freeze' && k !== 'freeze') { this.game.particles.burst(p.x, p.y - 0.5, PUFF.freeze, 14); if (this.game.nearView(p.x, p.y)) play('freeze'); }
    if (k && id === this.game.myId) this.game.stopPrimary();
  }
  // Players who come into view may already be under one: s.spell = [spell, ms left].
  met(s) { if (s.spell) this.set(s.id, ...s.spell); }
  update() { const now = performance.now(); for (const [id, end] of this.until) if (now >= end || !this.who(id)) { this.until.delete(id); if (this.who(id)) this.set(id, null); } }

  // The player a wand in hand points at: whoever is nearest to the pointer. Only a
  // Heart Wand can point at yourself.
  target(wx, wy, item) {
    const { game } = this; let best = null, near = POINT;
    const look = (id, x, y, ghost) => { const d = Math.hypot(wx - x, wy - (y - 0.5)); if (!ghost && d < near) { near = d; best = id; } };
    for (const [id, p] of game.remotes.players) look(id, p.x, p.y, p.ghost);
    if (WAND_BY_ID[item]?.k === 'heart') look(game.myId, game.player.x, game.player.y);
    return best;
  }
  // A ring around that player, red when they are too far away.
  drawTarget(ctx, cam, wx, wy, item) {
    if (WAND_BY_ID[item]?.area) return this.drawArea(ctx, cam, wx, wy, WAND_BY_ID[item]);
    const id = this.target(wx, wy, item), p = id !== null && this.who(id), T = cam.TILE; if (!p) return false;
    const me = this.game.player, ok = Math.hypot(p.x - me.x, p.y - me.y) <= WAND_RANGE, x = ((p.rx ?? p.x) - cam.x) * T + cam.w / 2, y = ((p.ry ?? p.y) - 0.5 - cam.y) * T + cam.h / 2, t = calm.matches ? 0 : performance.now() / 700;
    ctx.save(); ctx.lineCap = 'round'; for (const [c, w] of [['rgba(14,28,52,0.6)', 7], [ok ? getItem(item).color : '#ff7a7a', 3.5]]) { ctx.strokeStyle = c; ctx.lineWidth = w; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x, y, T * 0.78, t + i * Math.PI / 2, t + i * Math.PI / 2 + 1); ctx.stroke(); } } ctx.restore();
    return true;
  }
  // For a wand that strikes a place: how wide.
  drawArea(ctx, cam, wx, wy, { area, color }) {
    const me = this.game.player, T = cam.TILE, ok = Math.hypot(wx - me.x, wy - (me.y - 0.47)) <= AREA_RANGE, x = (wx - cam.x) * T + cam.w / 2, y = (wy - cam.y) * T + cam.h / 2, r = area * T;
    ctx.save(); ctx.lineCap = 'round'; ctx.setLineDash([T * 0.3, T * 0.28]); ctx.lineDashOffset = calm.matches ? 0 : -performance.now() / 40;
    for (const [c, w] of [['rgba(14,28,52,0.6)', 7], [ok ? color : '#ff7a7a', 3.5]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); } ctx.restore(); return true;
  }
  draw(ctx, cam) {
    const T = cam.TILE, now = performance.now(), X = (x) => (x - cam.x) * T + cam.w / 2, Y = (y) => (y - cam.y) * T + cam.h / 2;
    this.zaps = this.zaps.filter((z) => now - z.at < ZAP_MS); this.storms = this.storms.filter((s) => now - s.at < s.ms + 400);
    for (const s of this.storms) drawStorm(ctx, X(s.x), Y(s.y), T, WAND_BY_SPELL.bolt.area, Math.min(1, (now - s.at) / 250, (s.ms + 400 - (now - s.at)) / 400), calm.matches ? 0 : now / 1000);
    for (const z of this.zaps) {
      const k = 1 - (now - z.at) / ZAP_MS;
      if (z.k === 'bolt') drawLightning(ctx, X(z.to[0]), Y(z.to[1] + 0.45), T, k, z.seed); else drawZap(ctx, X(z.from[0]), Y(z.from[1]), X(z.to[0]), Y(z.to[1]), T, WAND_BY_SPELL[z.k].color, k, z.seed);
    }
  }
  // What to tell the player about their own spell, or null.
  get note() { const k = this.game.player.spell, end = this.until.get(this.game.myId); return k && end ? `${YOU[k]} · ${Math.max(1, Math.ceil((end - performance.now()) / 1000))}` : null; }
}
