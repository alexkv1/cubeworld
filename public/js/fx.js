// Short effects in the world that answer what the player does: dust under the
// feet, a flash where a block lands, "+3 Dirt" on picking something up, and a
// burst of stars for a new level.
import { play } from '/js/sound.js';
import { calm } from '/js/settings.js';
import { itemIconCanvas, tileCanvas, drawLabel } from '/js/textures.js';
import { itemName } from '/shared/items.js';
import { BLOCK_COLOR } from '/shared/blocks.js';

const FONT = '900 15px Nunito, "Century Gothic", system-ui, sans-serif', GEM = 'gem', LIFE = 1.5;

export class Effects {
  constructor(game) { this.game = game; this.news = []; this.flashes = []; this.step = 0; }
  clear() { this.news = []; this.flashes = []; }

  // The colour of what is under the feet.
  soil(p) { return BLOCK_COLOR[this.game.world.get(Math.floor(p.x), Math.floor(p.y + 0.1))] || null; }
  // Something the player's body did: jump, land, flap, bounce, hurt or die.
  body(name, force = 0) {
    play(name); const { player: p, particles } = this.game; if (calm.matches) return;
    if (name === 'jump') { p.stretch(0.13); const c = this.soil(p); if (c) particles.dust(p.x, p.y, c, 4, 0); }
    else if (name === 'land') { p.stretch(-Math.min(0.2, force * 0.016)); const c = this.soil(p); if (c && force > 6) { particles.dust(p.x, p.y, c, 3, -1); particles.dust(p.x, p.y, c, 3, 1); } }
    else if (name === 'bounce') p.stretch(0.24);
    else if (name === 'flap') p.stretch(0.1);
  }
  placed(x, y) { if (!calm.matches && this.flashes.length < 40) this.flashes.push({ x, y, age: 0 }); }
  // More of the same within a moment adds up in one line.
  got(item, n) {
    const old = this.news.find((o) => o.item === item && o.age < 0.9); if (old) { old.n += n; old.age = Math.min(old.age, 0.12); return; }
    this.news.push({ item, n, age: 0 }); if (this.news.length > 5) this.news.shift();
  }
  level() { const { player: p, particles } = this.game; if (!calm.matches) particles.stars(p.x, p.y - 0.5, 26); }

  update(dt) {
    const p = this.game.player, age = (o) => (o.age += dt);
    this.news = this.news.filter((o) => age(o) < LIFE); this.flashes = this.flashes.filter((o) => age(o) < 0.22);
    if (!p.moving || p.ghost || calm.matches) return;
    const step = Math.floor(p.walkPhase); if (step === this.step) return; this.step = step; // a puff with every step
    const c = this.soil(p); if (c) this.game.particles.dust(p.x - p.facing * 0.15, p.y, c, 1, -p.facing);
  }
  // Behind the players.
  drawBack(ctx, cam) {
    const T = cam.TILE;
    for (const f of this.flashes) {
      const k = f.age / 0.22, grow = k * T * 0.16, x = (f.x - cam.x) * T + cam.w / 2, y = (f.y - cam.y) * T + cam.h / 2;
      ctx.globalAlpha = (1 - k) * 0.75; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3 * (1 - k) + 0.5; ctx.beginPath(); ctx.roundRect(x - grow, y - grow, T + grow * 2, T + grow * 2, T * 0.16); ctx.stroke();
      ctx.globalAlpha = (1 - k) ** 2 * 0.4; ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, T, T);
    }
    ctx.globalAlpha = 1;
  }
  // In front of everything, above the player's name.
  drawFront(ctx, cam) {
    const p = this.game.player, T = cam.TILE, x = (p.rx - cam.x) * T + cam.w / 2, y = (p.ry - cam.y) * T + cam.h / 2 - T * 1.75; let row = 0;
    for (let i = this.news.length - 1; i >= 0; i--) {
      const o = this.news[i], gem = o.item === GEM, text = `+${o.n}${gem ? '' : ' ' + itemName(o.item)}`, pop = calm.matches ? 1 : 1 + Math.max(0, 0.12 - o.age) * 2.4, up = calm.matches ? 0 : (1 - (1 - o.age / LIFE) ** 3) * 16;
      ctx.save(); ctx.globalAlpha = Math.min(1, (LIFE - o.age) / 0.45); ctx.translate(x, y - up - row++ * 23); ctx.scale(pop, pop);
      ctx.font = FONT; const w = o.text === text ? o.w : (o.text = text, o.w = ctx.measureText(text).width); // beside the words, their icon
      ctx.drawImage(gem ? tileCanvas('gem', 48) : (o.icon ||= itemIconCanvas(o.item, 48)), -w / 2 - 13, -17, 22, 22);
      drawLabel(ctx, 12, 0, FONT, text, gem ? 'news-gem' : 'news', 4, (c) => { c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = 'rgba(14,28,52,0.9)'; c.strokeText(text, 0, 0); c.fillStyle = gem ? '#9fe8ff' : '#ffffff'; c.fillText(text, 0, 0); });
      ctx.restore();
    }
  }
}
