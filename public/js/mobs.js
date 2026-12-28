// Monsters in the browser: shows them a moment in the past so they glide,
// draws damage numbers and health, and asks the server to swing at one.
import { MOBS } from '/shared/mobs.js';
import { weaponOf, FIST_KIND } from '/shared/weapons.js';
import { drawMob } from '/js/art/mobs.js';
import { play } from '/js/sound.js';

const DELAY = 0.13, FONT = 'Nunito, system-ui, sans-serif';
const COLOR = { slime: '#58c94e', bat: '#a47ae6', shroom: '#e8584a', bones: '#f2ecdc', king: '#36b88a', frost: '#8fdcff', scorp: '#d08a3a', magma: '#ff7a2a', star: '#ffe06a', gloom: '#8f7bff' };

const LEVEL = ['#d8ecf4', '#ffe06a', '#ff9f43', '#ff5a6a']; // the stronger, the redder

export class Mobs {
  constructor(game) { this.game = game; this.clear(); }
  clear() { this.all = new Map(); this.numbers = []; this.t = 0; this.next = 0; }
  // What a swing is like now. Bows and guns only hit like a fist when swung.
  get weapon() { const w = weaponOf(this.game.player.equipped?.hand); return w.shot ? FIST_KIND : w; }
  // Is it time for the next swing or shot? The server keeps the same count.
  // What a frame came too late is made up for, or the fastest guns would lose a tenth of their shots.
  ready(every) { const now = performance.now(); if (now < this.next) return false; this.next = Math.max(this.next, now - 20) + every; return true; }

  // Returns true if the message was one of ours.
  onMessage(m) {
    switch (m.t) {
      case 'mob': this.all.set(m.id, { kind: m.k, k: MOBS[m.k], x: m.x, y: m.y, hp: m.hp, lv: m.lv || 0, max: m.max || MOBS[m.k].hp, face: 1, path: [{ t: this.t, x: m.x, y: m.y }], born: this.t, hurt: 0, shown: 0, phase: (m.id * 0.37) % 2 }); return true;
      case 'mobs': for (const [id, x, y, face] of m.m) { const e = this.all.get(id); if (!e) continue; const last = e.path[e.path.length - 1]; if (Math.abs(x - last.x) + Math.abs(y - last.y) > 3) e.path.length = 0; else if (this.t - last.t > 0.2) e.path.push({ t: this.t - 0.066, x: last.x, y: last.y }); e.path.push({ t: this.t, x, y }); if (e.path.length > 16) e.path.shift(); e.face = face; } return true;
      case 'mobhit': {
        const e = this.all.get(m.id); if (!e) return true; e.hp = m.hp; e.hurt = 0.14; e.shown = 4; play('smack');
        this.number(e.x, e.y - e.k.h - 0.1, m.n, m.crit); this.game.particles.burst(e.x, e.y - e.k.h / 2, COLOR[e.kind], 5); return true;
      }
      case 'mobgone': { const e = this.all.get(m.id); if (e && m.dead) { this.game.particles.burst(e.x, e.y - e.k.h / 2, COLOR[e.kind], e.k.boss ? 60 : 16); play(e.k.boss ? 'boom' : 'pop'); } this.all.delete(m.id); return true; }
      case 'vital': {
        const p = this.game.player; p.maxHp = m.max; p.vital = m.hp;
        if (m.died) { p.emit('die'); p.painCharge = 0; p.deathFade = 1; } else if (m.from !== undefined) { p.hurt = m.push === null ? Math.max(p.hurt, 0.5) : 1; p.emit('hurt'); if (m.push !== null) { const [side, up] = m.push || [6, 7.5]; p.vy = -up; p.vx = (p.x < m.from ? -1 : 1) * side; p.onGround = false; } }
        return true;
      }
    }
    return false;
  }

  // How much a hit did, floating up from where it landed.
  number(x, y, n, crit) { this.numbers.push({ x: x + (Math.random() - 0.5) * 0.5, y, text: String(n), crit, age: 0 }); if (this.numbers.length > 40) this.numbers.shift(); }

  update(dt) {
    this.t += dt; const at = this.t - DELAY;
    for (const e of this.all.values()) {
      const path = e.path; while (path.length > 1 && path[1].t <= at) path.shift();
      const a = path[0], b = path[1], k = b && at > a.t ? Math.min(1, (at - a.t) / (b.t - a.t)) : 0, x = b ? a.x + (b.x - a.x) * k : a.x, y = b ? a.y + (b.y - a.y) * k : a.y;
      e.airT = Math.abs(y - e.y) > 0.01 ? 0.1 : Math.max(0, (e.airT || 0) - dt); e.moving = Math.abs(x - e.x) > dt * 0.4; e.x = x; e.y = y; e.hurt = Math.max(0, e.hurt - dt); e.shown = Math.max(0, e.shown - dt);
    }
    let n = 0; for (const p of this.numbers) { p.age += dt; if (p.age < 0.8) this.numbers[n++] = p; } this.numbers.length = n;
  }

  // The monster under the pointer that is close enough to hit, or null.
  targetAt(wx, wy) {
    const p = this.game.player, ex = p.x, ey = p.y - 0.5, { reach } = this.weapon; let best = null, near = Infinity;
    for (const [id, e] of this.all) {
      const { w, h } = e.k; if (Math.abs(wx - e.x) > w + 0.45 || wy < e.y - h - 0.45 || wy > e.y + 0.4) continue;
      const d = Math.hypot(Math.max(e.x - w, Math.min(e.x + w, ex)) - ex, Math.max(e.y - h, Math.min(e.y, ey)) - ey);
      if (d < reach && d < near) { near = d; best = id; }
    }
    return best;
  }
  // Swings if a monster is there; holding the button keeps swinging.
  swing(wx, wy) {
    const id = this.targetAt(wx, wy); if (id === null) return false;
    if (!this.ready(this.weapon.every)) return true;
    const e = this.all.get(id), p = this.game.player; this.game.net.send({ t: 'strike', mob: id });
    const dy = e.y - e.k.h / 2 - p.eyeY(), dx = e.x - p.x; p.swing(Math.atan2(dy, dx), Math.hypot(dx, dy)); play('swing'); return true;
  }

  draw(ctx, cam, time, res) {
    const T = cam.TILE;
    for (const e of this.all.values()) {
      const x = (e.x - cam.x) * T + cam.w / 2, y = (e.y - cam.y) * T + cam.h / 2, r = (e.k.w + 1) * T;
      if (x < -r || y < -T || x > cam.w + r || y > cam.h + (e.k.h + 1) * T) continue;
      ctx.globalAlpha = Math.min(1, (this.t - e.born) * 3);
      drawMob(ctx, e.kind, x, y, T, e.face, time + e.phase, { air: e.airT > 0, moving: e.moving }, e.hurt > 0, res); ctx.globalAlpha = 1;
      if (e.shown > 0 && !e.k.boss) bar(ctx, x - T * 0.42, y - e.k.h * T - 13, T * 0.84, 7, e.hp / e.max, '#ff5a6a');
      if (e.lv && !e.k.boss) { ctx.font = `900 12px ${FONT}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = '#0c2430'; const yy = y - e.k.h * T - (e.shown > 0 ? 19 : 6), what = `Lv ${e.lv}`; ctx.strokeText(what, x, yy); ctx.fillStyle = LEVEL[Math.min(3, e.lv >> 1)]; ctx.fillText(what, x, yy); ctx.textAlign = 'left'; }
    }
  }
  drawFront(ctx, cam) {
    const T = cam.TILE; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const p of this.numbers) { const x = (p.x - cam.x) * T + cam.w / 2, y = (p.y - p.age * 1.1 - cam.y) * T + cam.h / 2; ctx.globalAlpha = Math.min(1, (0.8 - p.age) * 4); ctx.font = `900 ${p.crit ? 25 : 18}px ${FONT}`; ctx.lineWidth = 4; ctx.strokeStyle = '#2a1430'; ctx.strokeText(p.text, x, y); ctx.fillStyle = p.crit ? '#ffd24a' : '#ffffff'; ctx.fillText(p.text, x, y); }
    ctx.globalAlpha = 1;
    // the boss carries a big bar over its head, kept clear of the cards at the top
    for (const e of this.all.values()) {
      const x = (e.x - cam.x) * T + cam.w / 2; if (!e.k.boss || x < -T || x > cam.w + T) continue;
      const w = Math.min(230, cam.w - 60), y = Math.max(cam.h * 0.2, (e.y - e.k.h - 0.95 - cam.y) * T + cam.h / 2);
      ctx.font = `900 16px ${FONT}`; ctx.lineWidth = 4; ctx.strokeStyle = '#0c2430'; ctx.strokeText(e.k.name, x, y - 7); ctx.fillStyle = '#ffd24a'; ctx.fillText(e.k.name, x, y - 7); bar(ctx, x - w / 2, y, w, 13, e.hp / e.max, '#36c88f');
    }
    ctx.textAlign = 'left';
  }
}
export function bar(ctx, x, y, w, h, k, color) { ctx.fillStyle = '#0c2430'; ctx.beginPath(); ctx.roundRect(x - 2, y - 2, w + 4, h + 4, h / 2 + 2); ctx.fill(); if (k <= 0) return; ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, Math.max(h, w * k), h, h / 2); ctx.fill(); }
