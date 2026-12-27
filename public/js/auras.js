// Auras around admins (shared/auras.js) on screen. What they do is the server's
// (server/features/auras.js); here your own player is thrown back, or slowed in the
// frost, so that nothing has to be put back.
import { drawAuraBack, drawAuraFront, drawPulse } from '/js/art/auras.js';
import { drawZap } from '/js/art/wands.js';
import { play } from '/js/sound.js';
import { calm } from '/js/settings.js';
import { AURA_BY_K } from '/shared/auras.js';

const HIT_MS = 420, LOOKS = 2; // tiles around an admin whose aura only shines

export class Auras {
  constructor(game) { this.game = game; this.clear(); }
  clear() { this.hits = []; this.coldUntil = 0; const p = this.game.player; if (p) { p.aura = null; p.chilled = false; } }
  who(id) { return id === this.game.myId ? this.game.player : this.game.remotes.players.get(id); }
  // Returns true if the message was one of ours.
  onMessage(m) {
    const { game } = this;
    switch (m.t) {
      case 'aura': { const p = this.who(m.id); if (p) { p.aura = m.k; if (m.k && !m.had && game.nearView(p.x, p.y)) play('goal'); } return true; }
      case 'push': game.player.blow(m.way); play('bounce'); return true;
      case 'chill': this.coldUntil = performance.now() + m.ms; game.player.chilled = true; return true;
      case 'aurahit': {
        const p = this.who(m.id); if (!p || !p.aura || !game.nearView(p.x, p.y)) return true;
        const { color } = AURA_BY_K[p.aura], to = m.to.map((id) => this.who(id)).filter(Boolean).map((o) => [o.x, o.y - 0.5]);
        if (this.hits.length > 12) this.hits.shift();
        this.hits.push({ k: p.aura, x: p.x, y: p.y - 0.5, to, at: performance.now(), seed: Math.random() * 9 });
        for (const [x, y] of to) game.particles.burst(x, y, color, calm.matches ? 2 : 6);
        if (p.aura === 'storm') play('zap');
        return true;
      }
    }
    return false;
  }
  update() { if (this.coldUntil && performance.now() >= this.coldUntil) { this.coldUntil = 0; this.game.player.chilled = false; } }
  get note() { return this.coldUntil && !this.game.player.ghost ? '❄ Slowed by the frost' : null; }

  each(cam, paint) {
    const T = cam.TILE, t = calm.matches ? 0.4 : performance.now() / 1000, one = (p, x, y) => {
      if (!p.aura || p.ghost) return; const r = (AURA_BY_K[p.aura].reach || LOOKS) * T, sx = (x - cam.x) * T + cam.w / 2, sy = (y - 0.47 - cam.y) * T + cam.h / 2, edge = r + T;
      if (sx > -edge && sy > -edge && sx < cam.w + edge && sy < cam.h + edge) paint(p.aura, sx, sy, r, T, t);
    };
    for (const p of this.game.remotes.players.values()) one(p, p.x, p.y);
    const me = this.game.player; one(me, me.rx, me.ry);
  }
  // Behind the players, and in front of them.
  drawBack(ctx, cam) { this.each(cam, (...a) => drawAuraBack(ctx, ...a)); }
  drawFront(ctx, cam) {
    this.each(cam, (...a) => drawAuraFront(ctx, ...a));
    const now = performance.now(), T = cam.TILE, X = (x) => (x - cam.x) * T + cam.w / 2, Y = (y) => (y - cam.y) * T + cam.h / 2;
    this.hits = this.hits.filter((h) => now - h.at < HIT_MS);
    for (const h of this.hits) {
      const k = 1 - (now - h.at) / HIT_MS, { color, reach } = AURA_BY_K[h.k];
      if (h.k === 'storm') for (const [x, y] of h.to) drawZap(ctx, X(h.x), Y(h.y), X(x), Y(y), T, color, k, h.seed);
      else if (!calm.matches) drawPulse(ctx, X(h.x), Y(h.y), reach * T, color, k);
    }
  }
}
