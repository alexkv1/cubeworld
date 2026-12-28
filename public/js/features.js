// The browser side of server/features/: opens its dialogs and draws what they
// add to the world. Weather, speech bubbles, emotes, items in displays and
// machines, dice, music, fishing lines and fireworks all live here; main.js
// calls onMessage, update and the draw functions.
import { Dialogs, iconURL } from '/js/dialog.js';
import { itemIconCanvas } from '/js/textures.js';
import { dicePips } from '/js/art/extras.js';
import { drawPet } from '/js/art/pets.js';
import { Mobs } from '/js/mobs.js';
import { Spells } from '/js/spells.js';
import { Auras } from '/js/auras.js';
import { Fights } from '/js/fights.js';
import { drawCharacterCached } from '/js/avatar.js';
import { parseColors, stripColors } from '/shared/colors.js';
import { getItem } from '/shared/items.js';
import { pal, alpha } from '/js/art/core.js';
import { BLOCK_COLOR, getBlockDef } from '/shared/blocks.js';
import { darkness } from '/shared/wild.js';
import { play, note } from '/js/sound.js';
import { glowOf } from '/js/ambience.js';
import { settings } from '/js/settings.js';

const DIM = 4; // how much smaller the canvas for lights is
const TAU = Math.PI * 2, TORCH = 642, WARM = new Set(['Lamp', 'Stove', 'Furnace', 'Lava', 'Treasure Chest', 'Vending Machine']); // these shine like a fire
const FONT = 'Nunito, "Century Gothic", "Avenir Next", ui-rounded, system-ui, sans-serif';
const TILE_ITEM = { vending: [0.42, 0.39, 0.36], display: [0.5, 0.38, 0.5], collector: [0.5, 0.62, 0.34] }; // centre x, y and size, in tiles
const BUBBLE_MS = 6000, EMOTE_MS = 2600, NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FIREWORK = ['#ff6b6b', '#ffd24a', '#52c76a', '#5cc8ff', '#c98aff', '#ff9ade'];
const MENU = [['me', 'My card', 'player'], ['friends', 'Friends', 'friends'], ['quests', 'Quests', 'quest'], ['event', 'Event', 'gift'], ['achievements', 'Achievements', 'trophy'], ['guild', 'Guild', 'guild'], ['tokens', 'Token store', 'token'], ['backpack', 'Backpack size', 'storage'], ['world', 'World settings', 'lock']];
const rand = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export class Features {
  constructor(game) {
    this.game = game;
    this.mobs = new Mobs(game); this.spells = new Spells(game); this.fights = new Fights(game); this.auras = new Auras(game);
    this.dialogs = new Dialogs((m) => game.net.send(m), () => game.hud.profile.inventory || {});
    for (const [what, label, icon] of MENU) game.hud.addMenuButton?.({ id: 'f-' + what, label, icon: iconURL(icon), onClick: () => game.net.send({ t: 'menu', what }) });
    this.stars = Array.from({ length: 90 }, ((r) => () => ({ x: r(), y: r() * 0.8, s: r() < 0.2 ? 2.2 : 1.3, p: r() * TAU }))(rand(7)));
    this.flakes = Array.from({ length: 130 }, ((r) => () => ({ x: r(), y: r(), v: 0.6 + r() * 0.6, p: r() * TAU }))(rand(11)));
    this.clock = null; this.darkness = 0;
    this.reset();
  }
  reset() { this.star = null; this.ways = { bases: [], people: [] };
    this.tiles = new Map(); // "x,y" -> { x, y, ...public tile data }
    this.meta = {}; this.bubbles = new Map(); this.emotes = new Map(); this.lines = new Map(); this.sparks = []; this.step = null; this.columns = null;
    this.mobs.clear(); this.spells.clear(); this.fights.clear(); this.auras.clear(); this.pets = new Map(); this.race = null; this.battle = { on: false, hearts: new Map() };
  }

  // Returns true if the message was one of ours.
  onMessage(m) {
    const { hud } = this.game;
    switch (m.t) {
      case 'dialog': this.game.stopPrimary(); this.game.keys.clear(); this.dialogs.open(m); return true;
      case 'dialog_close': this.dialogs.close(); return true;
      case 'worldlist': hud.setWorldLists?.(m); return true;
      case 'likes': hud.setLikes(m); return true;
      case 'worldmeta': this.meta = m.meta; return true;
      case 'tile': this.setTile(m.x, m.y, m.d); return true;
      case 'dice': { const t = this.tiles.get(`${m.x},${m.y}`); if (t) t.roll = performance.now(); if (this.game.nearView(m.x, m.y)) play('dice'); return true; }
      case 'spawnpoint': this.game.player.spawnX = m.x; this.game.player.spawnY = m.y; return true;
      case 'emote': this.emotes.set(m.id, { icon: m.icon, at: performance.now() }); return true;
      case 'pm': this.line(m.from ? `✉ ${m.from}` : `✉ to ${m.to}`, m.text, '#ff9ade'); if (m.from) { hud.toast(`${m.from}: ${stripColors(m.text)}`); play('message'); } return true;
      case 'shout': this.line(`📢 ${m.from}${m.world ? ` (${m.world})` : ''}`, m.text, '#ffd24a'); hud.toast(`📢 ${m.from}: ${stripColors(m.text)}`); return true;
      case 'guildchat': this.line(`[${m.guild}] ${m.from}`, m.text, '#b9a2ff'); return true;
      case 'fish': if (m.x === null) this.lines.delete(m.id); else { this.lines.set(m.id, { x: m.x, y: m.y, bit: 0 }); play('splash'); } return true;
      case 'bite': { const l = this.lines.get(m.id); if (l) l.bit = performance.now(); if (m.id === this.game.myId) { play('bite'); hud.toast('🎣 A bite! Click now!', null, true); } return true; }
      case 'fx': this.effect(m); return true;
      case 'treasure': this.effect({ k: 'gift', x: m.x + 0.5, y: m.y + 0.5 }); return true;
      case 'star': this.star = m.at; return true;
      case 'ways': this.ways = m; return true;
      case 'race':
        if (m.on) this.race = { from: m.go ? performance.now() : null }; else { this.race = m.ms ? { took: m.ms, until: performance.now() + 4000 } : null; if (m.ms) play('level'); }
        if (m.go) play('bite'); return true;
      case 'battle': this.battle = { on: m.on, hearts: new Map(m.hearts), starts: m.starts === null ? 0 : performance.now() + m.starts }; return true;
      case 'struck': { const p = this.spot(m.id); if (p) { this.game.particles.burst(p.x, p.y - 0.5, '#ff5a6a', 9); play(m.id === this.game.myId ? 'hurt' : 'hit'); } return true; }
    }
    return this.fights.onMessage(m) || this.spells.onMessage(m) || this.auras.onMessage(m) || this.mobs.onMessage(m);
  }
  enter(world) { this.reset(); this.meta = world.meta || {}; this.clock = world.open ? world.now - Date.now() : null; this.darkness = this.dark(); for (const k in world.tiles || {}) { const [x, y] = k.split(',').map(Number); this.setTile(x, y, world.tiles[k]); } }
  clearColumns(x0, x1) { for (const [k, t] of this.tiles) if (t.x >= x0 && t.x < x1) this.tiles.delete(k); }
  get hasSong() { return !!(this.columns && this.columns.size) && !this.meta.noMusic; }
  setTile(x, y, d) {
    const k = `${x},${y}`, old = this.tiles.get(k); this.columns = null;
    if (d) this.tiles.set(k, { x, y, roll: old && old.roll, ...d }); else this.tiles.delete(k);
  }
  // a chat line with a coloured name, built from text nodes only
  line(name, text, color) {
    const el = document.createElement('div'), n = document.createElement('span'); el.className = 'line'; n.className = 'nm'; n.style.color = color; n.textContent = name + ': ';
    el.append(n, ...parseColors(text).map(([c, t]) => { const e = document.createElement('span'); if (c) e.style.color = c; e.textContent = t; return e; })); this.game.hud.pushLine(el);
  }
  say(id, text) { this.bubbles.set(id, { text, at: performance.now(), canvas: null }); }

  // Where a player stands right now, or null.
  spot(id) { const g = this.game; if (id === g.myId) return { x: g.player.rx, y: g.player.ry, facing: g.player.facing }; return g.remotes.players.get(id) || null; }
  // The player under a point given in tiles: { id }, or null.
  playerAt(wx, wy) {
    const hit = (p) => Math.abs(wx - p.x) < 0.45 && wy < p.y + 0.05 && wy > p.y - 1.1, { game: g } = this;
    for (const [id, p] of g.remotes.players) if (hit(p)) return id;
    return hit({ x: g.player.rx, y: g.player.ry }) ? g.myId : null;
  }

  // --- things that move on their own ---------------------------------------------
  effect(m) {
    const R = rand(m.seed || Math.random() * 1e6), add = (o) => this.sparks.push({ age: 0, grav: 4, drag: 1.6, size: 0.09, ...o });
    if (m.k === 'gift') { play('pop'); for (let i = 0; i < 22; i++) add({ x: m.x, y: m.y, vx: (R() - 0.5) * 4, vy: -1 - R() * 4, life: 0.8 + R() * 0.5, color: ['#fff6c0', '#ffd24a', '#ffffff'][i % 3] }); }
    else if (m.k === 'spray') for (let i = 0; i < 16; i++) add({ x: m.x, y: m.y, vx: (R() - 0.5) * 3, vy: -R() * 2.4, life: 0.6 + R() * 0.5, color: ['#a8ff9a', '#5cc234', '#e8ffd8'][i % 3] });
    else if (m.k === 'confetti') { play('pop'); for (let i = 0; i < 70; i++) add({ x: m.x, y: m.y, vx: (R() - 0.5) * 9, vy: -4 - R() * 7, life: 1.6 + R(), grav: 9, drag: 1.8, size: 0.13, spin: R() * 12, color: FIREWORK[i % 6] }); }
    else if (m.k === 'firework') { play('launch'); add({ x: m.x, y: m.y, vx: (R() - 0.5) * 1.5, vy: -8.6, life: 0.85, grav: 3, drag: 0, size: 0.16, color: '#fff3b0', boom: R }); }
    if (this.sparks.length > 900) this.sparks.splice(0, this.sparks.length - 900);
  }
  // The fighter under a point in tiles, while a battle is on and I am in it.
  targetAt(wx, wy) { const id = this.battle.on && this.battle.hearts.has(this.game.myId) ? this.playerAt(wx, wy) : null; return id !== this.game.myId && this.battle.hearts.has(id) ? id : null; }
  // Pets trail behind their owner at shoulder height and catch up smoothly.
  movePets(dt) {
    const g = this.game, seen = new Set(), step = (id, p, item) => {
      const d = item && getItem(item); if (!d) return; seen.add(id);
      const tx = p.x - p.facing * 0.85, ty = p.y - 0.42; let q = this.pets.get(id);
      if (!q || q.item !== item || Math.abs(q.x - tx) + Math.abs(q.y - ty) > 8) this.pets.set(id, q = { x: tx, y: ty, item, look: d.tile, color: d.color, facing: 1 });
      const k = 1 - Math.exp(-dt * 5); q.x += (tx - q.x) * k; q.y += (ty - q.y) * k; q.facing = p.facing; q.ghost = p.ghost;
    };
    step(g.myId, this.spot(g.myId), g.player.equipped?.pet); for (const [id, p] of g.remotes.players) step(id, p, p.cosmetics.pet);
    for (const id of this.pets.keys()) if (!seen.has(id)) this.pets.delete(id);
  }
  boom(p) {
    play('boom'); const R = p.boom, a = FIREWORK[(R() * 6) | 0], b = FIREWORK[(R() * 6) | 0];
    for (let i = 0; i < 84; i++) { const t = i / 84 * TAU, v = i % 2 ? 6.4 : 4 + R(); this.sparks.push({ x: p.x, y: p.y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, age: 0, life: 1 + R() * 0.6, grav: 2.6, drag: 1.5, size: 0.11, color: i % 2 ? a : b }); }
  }
  // How dark it is outdoors, 0 to 1. Only the wilderness has day and night, by the server's clock.
  dark() { return this.clock === null ? 0 : darkness(Date.now() + this.clock); }
  update(dt) {
    const was = this.darkness; this.darkness = this.dark();
    if (this.darkness === 1 && was < 1) this.game.hud.addSystem('Night falls. Watch out for monsters.');
    let n = 0; const list = this.sparks, booms = [];
    for (const p of list) {
      p.age += dt; if (p.age >= p.life) { if (p.boom) booms.push(p); continue; }
      list[n++] = p; const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    this.movePets(dt); this.mobs.update(dt); this.spells.update(); this.auras.update(); this.fights.update(dt); list.length = n; booms.forEach((p) => this.boom(p)); this.music();
  }
  // Notes play column by column, left to right, over and over. The shared clock
  // keeps everyone in the world at about the same place in the tune.
  music() {
    if (!this.columns) {
      this.columns = new Map(); for (const t of this.tiles.values()) if (t.k === 'music') { if (!this.columns.has(t.x)) this.columns.set(t.x, []); this.columns.get(t.x).push(t); }
      const xs = [...this.columns.keys()]; this.from = Math.min(...xs); this.length = Math.ceil((Math.max(...xs) - this.from + 1) / 4) * 4;
    }
    if (!this.columns.size || this.meta.noMusic) return;
    const step = Math.floor(Date.now() / (15000 / (this.meta.bpm || 100))); // four columns to a beat
    if (step === this.step) return; this.step = step;
    const col = this.columns.get(this.from + step % this.length);
    if (col) for (const t of col.slice(0, 8)) { t.lit = performance.now(); note(t.n, t.i); }
  }

  // --- drawing --------------------------------------------------------------------
  // For drawSky(): what covers the sky, and the tint it gives the scenery in front of it.
  skyWeather(ctx, w, h, time) {
    const k = this.meta.weather, [far, amount] = { night: ['rgba(20,28,84', 0.72], space: ['rgba(26,14,62', 0.85], sunset: ['rgba(190,70,96', 0.42], rain: ['rgba(84,104,132', 0.6], snow: ['rgba(214,230,246', 0.45] }[k] || ['rgba(20,28,84', 0.72 * this.darkness];
    return k || this.darkness ? { sky: () => this.drawSky(ctx, w, h, time), far, k: amount } : null;
  }
  // Behind the world, on top of the normal sky.
  drawSky(ctx, w, h, time) {
    const dark = this.darkness, k = this.meta.weather || (dark && 'evening'); if (!k) return;
    const wash = (stops) => { const key = k + h; if (this._washKey !== key) { this._washKey = key; this._wash = ctx.createLinearGradient(0, 0, 0, h); stops.forEach((c, i) => this._wash.addColorStop(i / (stops.length - 1), c)); } ctx.fillStyle = this._wash; ctx.fillRect(0, 0, w, h); };
    if (k === 'evening') { // the glow of dusk and dawn, with the night coming up behind it
      ctx.globalAlpha = Math.sin(dark * Math.PI); wash(['rgba(110,50,150,0.6)', 'rgba(255,100,90,0.55)', 'rgba(255,200,90,0.6)']); ctx.globalAlpha = dark ** 1.5; this.nightSky(ctx, w, h, time); ctx.globalAlpha = 1; return;
    }
    if (k === 'night') return this.nightSky(ctx, w, h, time);
    if (k === 'space') wash(['rgba(6,4,24,0.98)', 'rgba(22,12,56,0.97)', 'rgba(58,24,96,0.92)']);
    else if (k === 'sunset') wash(['rgba(110,50,150,0.66)', 'rgba(255,100,90,0.6)', 'rgba(255,200,90,0.6)']);
    else if (k === 'rain') wash(['rgba(50,66,96,0.8)', 'rgba(96,118,146,0.66)', 'rgba(140,160,180,0.5)']);
    else if (k === 'snow') wash(['rgba(150,186,220,0.62)', 'rgba(206,226,244,0.6)', 'rgba(238,246,255,0.6)']);
    if (k !== 'space') return;
    this.drawStars(ctx, w, h, time, 1);
    const x = w * 0.76, y = h * 0.24; ctx.fillStyle = '#ff9a6a'; ctx.beginPath(); ctx.arc(x, y, 38, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,220,180,0.45)'; ctx.beginPath(); ctx.arc(x - 9, y - 9, 24, 0, TAU); ctx.fill(); ctx.strokeStyle = '#ffe0a0'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(x, y, 66, 14, -0.35, 0.35, Math.PI - 0.35); ctx.stroke();
  }
  nightSky(ctx, w, h, time) { // as strong as globalAlpha says
    const a = ctx.globalAlpha;
    if (this._nightH !== h) { this._nightH = h; const g = this._night = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(10,14,56,0.93)'); g.addColorStop(0.5, 'rgba(24,34,96,0.84)'); g.addColorStop(1, 'rgba(60,80,150,0.7)'); }
    ctx.fillStyle = this._night; ctx.fillRect(0, 0, w, h);
    this.drawStars(ctx, w, h, time, a);
    ctx.drawImage(glowOf('#c9d4ff'), w * 0.78 - 150, h * 0.2 - 150, 300, 300); ctx.fillStyle = '#fff3c8'; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.2, 30, 0, TAU); ctx.fill(); ctx.fillStyle = '#e2d29a'; for (const [x, y, r] of [[-9, -6, 6], [8, 9, 4.6], [10, -10, 3]]) { ctx.beginPath(); ctx.arc(w * 0.78 + x, h * 0.2 + y, r, 0, TAU); ctx.fill(); }
  }
  drawStars(ctx, w, h, time, a) {
    ctx.fillStyle = '#ffffff';
    for (const s of this.stars) { ctx.globalAlpha = a * (0.5 + 0.5 * Math.sin(time * 1.6 + s.p)); ctx.fillRect(s.x * w, s.y * h, s.s, s.s); }
    ctx.globalAlpha = a;
  }

  // Right after the tiles, behind trees and players.
  drawTiles(ctx, cam, res) {
    const T = cam.TILE, hw = cam.w / 2 / T + 1, hh = cam.h / 2 / T + 1, now = performance.now(), wall = Date.now();
    for (const t of this.tiles.values()) {
      if (Math.abs(t.x + 0.5 - cam.x) > hw || Math.abs(t.y + 0.5 - cam.y) > hh) continue;
      const sx = (t.x - cam.x) * T + cam.w / 2, sy = (t.y - cam.y) * T + cam.h / 2, spot = TILE_ITEM[t.k];
      if (spot && t.item) { const s = spot[2] * T; ctx.drawImage(this.icon(t.item, Math.round(s * res)), sx + spot[0] * T - s / 2, sy + spot[1] * T - s / 2, s, s); }
      else if (t.k === 'mannequin') {
        const look = (this._stands ||= new Map()); let c = look.get(`${t.x},${t.y}`); if (!c) look.set(`${t.x},${t.y}`, c = {});
        drawCharacterCached(ctx, sx + T / 2, sy + T * 0.9, T * 0.86, { facing: 1, walkPhase: 0, moving: false, punchT: 0, cosmetics: { ...t.wear, skin: '#e2b478' }, doll: true, name: 'mannequin', time: 1 }, c);
      } else if (t.k === 'dice') {
        const rolling = t.roll && now - t.roll < 600; ctx.save(); ctx.translate(sx, sy); ctx.scale(T / 32, T / 32); dicePips(ctx, rolling ? 1 + Math.floor(now / 70) % 6 : t.n); ctx.restore();
      } else if (t.k === 'music') {
        const lit = t.lit ? Math.max(0, 1 - (now - t.lit) / 350) : 0;
        if (lit) { ctx.fillStyle = `rgba(255,240,150,${lit * 0.55})`; ctx.beginPath(); ctx.arc(sx + T / 2, sy + T / 2, T * (0.45 + 0.2 * (1 - lit)), 0, TAU); ctx.fill(); }
        this.text(ctx, sx + T * 0.8, sy + T * 0.94, NOTE_NAMES[t.n % 12], 10);
      } else if ((t.k === 'provider' && wall >= t.at) || t.full) {
        const y = sy - T * 0.16 + Math.sin(now / 260) * T * 0.05, x = sx + T / 2; ctx.fillStyle = '#7a4a00'; ctx.beginPath(); ctx.arc(x, y, T * 0.17, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(x, y, T * 0.135, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5a3400'; ctx.font = `900 ${Math.round(T * 0.22)}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('!', x, y + T * 0.08); ctx.textAlign = 'left';
      }
    }
  }
  icon(id, px) { const k = id + '@' + px, all = (this._icons ||= new Map()); let c = all.get(k); if (!c) { if (all.size > 300) all.clear(); c = itemIconCanvas(id, px); all.set(k, c); } return c; }
  text(ctx, x, y, s, size) { ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(20,12,50,0.9)'; ctx.strokeText(s, x, y); ctx.fillStyle = '#fff'; ctx.fillText(s, x, y); ctx.textAlign = 'left'; }

  // Between the tiles and the players.
  drawPets(ctx, cam, time, res) {
    this.auras.drawBack(ctx, cam); this.mobs.draw(ctx, cam, time, res);
    const T = cam.TILE;
    for (const [id, p] of this.pets) {
      const x = (p.x - cam.x) * T + cam.w / 2, y = (p.y + Math.sin(time * 2.4 + id) * 0.06 - cam.y) * T + cam.h / 2;
      if (x > -T && y > -T && x < cam.w + T && y < cam.h + T) { ctx.globalAlpha = p.ghost ? 0.5 : 1; drawPet(ctx, x, y, T * 0.62, p.look, p.color, p.facing, time + id, res); }
    }
    ctx.globalAlpha = 1;
  }
  drawGames(ctx, cam, X, Y, now) {
    const T = cam.TILE;
    for (const [id, n] of this.battle.hearts) {
      const p = this.spot(id); if (!p) continue;
      ctx.font = `${Math.round(T * 0.3)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('❤️'.repeat(n), X(p.x), Y(p.y - 1.98)); ctx.textAlign = 'left';
    }
    let text = null; const r = this.race, fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(Math.floor(ms / 10) % 100).padStart(2, '0')}`;
    if (r && r.took) { if (now < r.until) text = '🏁 ' + fmt(r.took); else this.race = null; } else if (r) text = '⏱ ' + fmt(r.from ? now - r.from : 0);
    else if (this.battle.on) text = '⚔ Fight!'; else if (this.battle.starts > now) text = `⚔ ${Math.ceil((this.battle.starts - now) / 1000)}`;
    text ||= this.spells.note || this.auras.note;
    if (!text) return;
    ctx.font = `900 24px ${FONT}`; const w = Math.max(130, ctx.measureText(text).width + 34), x = cam.w / 2, y = Math.round(cam.h * 0.3); ctx.fillStyle = 'rgba(12,36,48,0.88)'; ctx.strokeStyle = '#49a7c6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 22, w, 44, 13); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd24a'; ctx.textAlign = 'center'; ctx.fillText(text, x, y + 8); ctx.textAlign = 'left';
  }

  // In front of the players: lines, sparks, weather, then what people say.
  drawFront(ctx, cam, time, depth, res) {
    const T = cam.TILE, X = (x) => (x - cam.x) * T + cam.w / 2, Y = (y) => (y - cam.y) * T + cam.h / 2, now = performance.now();
    for (const [id, l] of this.lines) {
      const p = this.spot(id); if (!p) continue;
      const f = l.x < p.x ? -1 : 1, hx = X(p.x + f * 0.3), hy = Y(p.y - 0.42), tx = X(p.x + f * 0.95), ty = Y(p.y - 1.15), dip = l.bit ? Math.abs(Math.sin(now / 70)) * 0.16 : Math.sin(time * 2.2) * 0.04, bx = X(l.x), by = Y(l.y + dip);
      ctx.lineCap = 'round'; ctx.strokeStyle = '#5a3420'; ctx.lineWidth = T * 0.09; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(X(p.x + f * 0.6), Y(p.y - 0.62), tx, ty); ctx.stroke();
      ctx.strokeStyle = '#d9a066'; ctx.lineWidth = T * 0.045; ctx.stroke(); ctx.strokeStyle = 'rgba(240,250,255,0.85)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo((tx + bx) / 2, Math.max(ty, by) + T * (l.bit ? 0 : 0.2), bx, by); ctx.stroke();
      ctx.fillStyle = '#5a1420'; ctx.beginPath(); ctx.arc(bx, by, T * 0.12, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(bx, by, T * 0.09, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(bx, by, T * 0.09, Math.PI, TAU); ctx.fill();
      if (l.bit) this.text(ctx, bx, by - T * 0.3, '!', Math.round(T * 0.5));
    }
    for (const p of this.sparks) {
      const x = X(p.x), y = Y(p.y); if (x < -9 || y < -9 || x > cam.w + 9 || y > cam.h + 9) continue;
      const s = p.size * T; ctx.globalAlpha = Math.min(1, 2 * (1 - p.age / p.life)); ctx.fillStyle = p.color; const w = p.spin ? s * Math.abs(Math.cos(p.age * p.spin)) : s; ctx.fillRect(x - w / 2, y - s / 2, w, s);
    }
    ctx.globalAlpha = 1; this.auras.drawFront(ctx, cam); this.spells.draw(ctx, cam); this.fights.draw(ctx, cam);
    this.drawCave(ctx, cam, depth); this.drawWeather(ctx, cam, time, depth); this.drawWays(ctx, cam, time); this.game.drawNames(ctx, cam); this.drawGames(ctx, cam, X, Y, now); this.fights.drawBars(ctx, cam); this.mobs.drawFront(ctx, cam);
    for (const [id, e] of this.emotes) {
      const age = now - e.at, p = age < EMOTE_MS && this.spot(id); if (!p) { this.emotes.delete(id); continue; }
      const k = Math.min(1, age / 160), s = Math.round(T * 0.62); ctx.save(); ctx.globalAlpha = Math.min(1, (EMOTE_MS - age) / 400); ctx.translate(X(p.x), Y(p.y - 1.75) - Math.sin(age / 200) * 3); ctx.scale(k, k);
      ctx.font = `${s}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(e.icon, 0, 0); ctx.restore();
    }
    for (const [id, b] of this.bubbles) {
      const age = now - b.at, p = age < BUBBLE_MS && this.spot(id); if (!p) { this.bubbles.delete(id); continue; }
      if (!b.canvas || b.res !== res) { b.res = res; b.canvas = bubble(ctx, b.text, res); }
      const w = b.canvas.width / res, ht = b.canvas.height / res, lift = this.emotes.has(id) ? 2.35 : 1.62;
      const x = Math.max(4, Math.min(cam.w - w - 4, X(p.x) - w / 2)), y = Math.max(4, Y(p.y - lift) - ht); ctx.globalAlpha = Math.min(1, age / 120, (BUBBLE_MS - age) / 500); ctx.drawImage(b.canvas, x, y, w, ht);
    }
    ctx.globalAlpha = 1;
  }
  // Signs at the edge of the screen: to a fallen star, friends and your nearest base.
  drawWays(ctx, cam, time) {
    const { player, world } = this.game; if (!world.open) return;
    const px = player.x, py = player.y - 0.5, halfW = cam.w / cam.TILE / 2 - 1, halfH = cam.h / cam.TILE / 2 - 1, signs = [];
    if (Number.isFinite(this.star)) signs.push({ icon: 'star', color: '#ffd23f', x: this.star, y: py });
    if (settings.ways) {
      for (const [name, x, y] of this.ways.people) signs.push({ icon: 'player', color: '#6be08a', name, x, y: y - 0.5 });
      const home = this.ways.bases.reduce((best, b) => (!best || Math.hypot(b[0] - px, b[1] - py) < Math.hypot(best[0] - px, best[1] - py) ? b : best), null);
      if (home) signs.push({ icon: 'home', color: '#5cc8ff', x: home[0] + 0.5, y: home[1] + 0.5 });
    }
    const used = { left: 0, right: 0, up: 0, down: 0 }; ctx.save(); ctx.font = `800 14px ${FONT}`; ctx.textAlign = 'left';
    for (const s of signs) {
      const dx = s.x - px, dy = s.y - py, side = Math.abs(dx) > halfW ? (dx < 0 ? 'left' : 'right') : Math.abs(dy) > halfH ? (dy < 0 ? 'up' : 'down') : null; if (!side) continue;
      const far = Math.round(side === 'left' || side === 'right' ? Math.abs(dx) : Math.abs(dy)).toLocaleString('en'), text = s.name ? `${s.name} · ${far}` : s.icon === 'home' ? `Base · ${far}` : `${far} blocks`;
      const w = Math.ceil(ctx.measureText(text).width) + 60, n = used[side]++, flat = side === 'left' || side === 'right';
      const x = side === 'left' ? 12 : side === 'right' ? cam.w - w - 12 : (cam.w - w) / 2, y = Math.round(flat ? cam.h * 0.42 + n * 40 : side === 'up' ? 112 + n * 40 : cam.h - 190 - n * 40);
      ctx.fillStyle = 'rgba(12,36,48,0.86)'; ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, y, w, 34, 17); ctx.fill(); ctx.stroke();
      // the arrow sits at the end it points to
      const turn = { left: Math.PI, right: 0, up: -Math.PI / 2, down: Math.PI / 2 }[side], start = side === 'left';
      ctx.save(); ctx.translate(start ? x + 17 : x + w - 17, y + 17); ctx.rotate(turn); ctx.translate(Math.sin(time * 4) * 2, 0); ctx.fillStyle = s.color; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -7); ctx.lineTo(-4, 7); ctx.fill(); ctx.restore();
      wayIcon(ctx, s.icon, start ? x + w - 18 : x + 18, y + 17, s.color);
      ctx.fillStyle = '#ffffff'; ctx.fillText(text, x + 31, y + 22);
    }
    ctx.restore();
  }
  // Lamps, lava and torches light up the dark around them, each in its own colour.
  lightOf(color) {
    const all = (this._lights ||= new Map()); let c = all.get(color); if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    for (const [at, a] of [[0, 0.62], [0.45, 0.24], [1, 0]]) g.addColorStop(at, alpha(color, a)); x.fillStyle = g; x.fillRect(0, 0, 128, 128); all.set(color, c); return c;
  }
  // They are added up on a small canvas first: many big soft lights are a lot of
  // pixels for a phone, and nobody can see the difference.
  drawLights(screen, cam, a) {
    const c = this._glow ||= document.createElement('canvas'), W = Math.ceil(cam.w / DIM), H = Math.ceil(cam.h / DIM); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const ctx = c.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, H); ctx.setTransform(1 / DIM, 0, 0, 1 / DIM, 0, 0); ctx.globalCompositeOperation = 'lighter';
    const T = cam.TILE, { world, player, remotes } = this.game, spot = (x, y, r, color = '#ffcb78') => { const sx = (x - cam.x) * T + cam.w / 2, sy = (y - cam.y) * T + cam.h / 2; r *= T; if (sx > -r && sy > -r && sx < cam.w + r && sy < cam.h + r) { ctx.drawImage(this.lightOf(color), sx - r, sy - r, r * 2, r * 2); any = true; } };
    let n = 0, any = false; const lit = new Set(), lobby = world.lobby;
    for (const [x, y] of world.lights()) {
      if (lobby && x >= lobby.x0 && x <= lobby.x1) { const patch = `${Math.floor(x / 4)},${Math.floor(y / 4)}`; if (lit.has(patch)) continue; lit.add(patch); ctx.globalAlpha = 0.5; } else ctx.globalAlpha = 1; // so much shines there that it would turn white
      if (n++ > 90) break; const fg = world.get(x, y), id = getBlockDef(fg)?.light ? fg : world.get(x, y, 'bg'); spot(x + 0.5, y + 0.5, 3.4, WARM.has(getBlockDef(id)?.name) ? undefined : BLOCK_COLOR[id]);
    }
    ctx.globalAlpha = 1;
    if (player.equipped.hand === TORCH) spot(player.rx, player.ry - 0.5, 5);
    for (const e of remotes.players.values()) if (e.cosmetics && e.cosmetics.hand === TORCH) spot(e.x, e.y - 0.5, 5);
    if (!any) return;
    screen.save(); screen.globalCompositeOperation = 'lighter'; screen.globalAlpha = a; screen.drawImage(c, 0, 0, W * DIM, H * DIM); screen.restore();
  }
  // Deep down it gets darker away from the player. In worlds of one's own, only a little.
  drawCave(ctx, cam, depth) {
    const { player: p, world } = this.game, k = Math.min(1, Math.max(0, (depth - 0.06) / 0.4)) * (world.open ? 1 : 0.45); if (!k || p.ghost) return;
    const { w, h, TILE: T } = cam, key = `${w}|${h}|${T}`, r = Math.hypot(w, h);
    if (this._caveKey !== key) { // small, because it is only a soft shade
      this._caveKey = key; const c = this._cave ||= document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, Math.min(100, T * 2.5 / r * 128), 128, 128, Math.min(128, T * 10.5 / r * 128));
      g.addColorStop(0, 'rgba(8,8,34,0)'); g.addColorStop(0.5, 'rgba(8,8,34,0.3)'); g.addColorStop(1, 'rgba(8,8,34,0.62)'); x.clearRect(0, 0, 256, 256); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    }
    ctx.globalAlpha = k; ctx.drawImage(this._cave, (p.rx - cam.x) * T + cam.w / 2 - r, (p.ry - 0.5 - cam.y) * T + cam.h / 2 - r, r * 2, r * 2); ctx.globalAlpha = 1;
    this.drawLights(ctx, cam, k * 0.8);
  }
  drawWeather(ctx, cam, time, depth) {
    const k = this.meta.weather, dark = this.darkness, a = 1 - Math.min(1, depth * 3); if ((!k && !dark) || a <= 0) return;
    const { w, h, TILE: T } = cam;
    if (!k) { ctx.fillStyle = `rgba(12,14,60,${0.42 * dark * a})`; ctx.fillRect(0, 0, w, h); this.drawLights(ctx, cam, dark * a); return; }
    if (k === 'night' || k === 'space') { ctx.fillStyle = `rgba(14,16,64,${0.26 * a})`; ctx.fillRect(0, 0, w, h); return; }
    if (k === 'sunset') { ctx.fillStyle = `rgba(255,120,60,${0.09 * a})`; ctx.fillRect(0, 0, w, h); return; }
    if (!time) return; // reduced motion: the sky alone shows the weather
    const wrap = (v, n) => ((v % n) + n) % n;
    if (k === 'rain') {
      ctx.strokeStyle = `rgba(190,225,255,${0.5 * a})`; ctx.lineWidth = 1.5; ctx.beginPath();
      for (const f of this.flakes) { const y = wrap(f.y * h + time * 900 * f.v - cam.y * T, h + 40) - 20, x = wrap(f.x * w - time * 130 * f.v - cam.x * T, w + 40) - 20; ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 18 * f.v); } ctx.stroke();
    } else if (k === 'snow') {
      ctx.fillStyle = `rgba(255,255,255,${0.9 * a})`; ctx.beginPath();
      for (const f of this.flakes) { const y = wrap(f.y * h + time * 60 * f.v - cam.y * T, h + 20) - 10, x = wrap(f.x * w + Math.sin(time * 0.9 + f.p) * 22 - cam.x * T, w + 20) - 10, r = 1.2 + f.v * 1.6; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); } ctx.fill();
    }
  }
}

function wayIcon(ctx, icon, x, y, color) {
  ctx.fillStyle = color; ctx.beginPath();
  if (icon === 'star') for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4 : 8.5; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  else if (icon === 'home') { ctx.moveTo(x, y - 8); ctx.lineTo(x + 9, y); ctx.lineTo(x + 6, y); ctx.lineTo(x + 6, y + 7); ctx.lineTo(x - 6, y + 7); ctx.lineTo(x - 6, y); ctx.lineTo(x - 9, y); }
  else { ctx.arc(x, y - 4, 4, 0, TAU); ctx.moveTo(x + 7, y + 8); ctx.arc(x, y + 8, 7, 0, Math.PI, true); }
  ctx.fill();
}

// A speech bubble as a ready-made picture, wrapped to about 200 px. Text is
// measured in one font, so colours don't change where lines break.
function bubble(ctx, text, res) {
  const font = `bold 14px ${FONT}`, lines = [[]]; ctx.font = font; const wide = (s) => ctx.measureText(s).width; let at = 0, count = 0;
  for (const [color, part] of parseColors(text)) for (let word of part.split(/(?<= )/)) {
    while (word) {
      if (at + wide(word.trimEnd()) > 200 && at > 0) { lines.push([]); at = 0; }
      let n = word.length; while (n > 1 && wide(word.slice(0, n).trimEnd()) > 200) n--;
      const s = word.slice(0, n); lines[lines.length - 1].push({ s, color, x: at }); at += wide(s); word = word.slice(n);
    }
    count++;
  }
  if (!count) return document.createElement('canvas');
  if (lines.length > 5) { lines.length = 5; lines[4].push({ s: '…', color: null, x: 200 }); }
  const widths = lines.map((l) => { const e = l[l.length - 1]; return e ? e.x + wide(e.s.trimEnd()) : 0; }), w = Math.ceil(Math.max(...widths)) + 22, h = lines.length * 18 + 14, c = document.createElement('canvas'); c.width = Math.ceil((w + 4) * res); c.height = Math.ceil((h + 12) * res);
  const q = c.getContext('2d'); q.scale(res, res); q.translate(2, 2); q.beginPath(); q.roundRect(0, 0, w, h, 11); q.moveTo(w / 2 - 7, h - 1); q.lineTo(w / 2, h + 8); q.lineTo(w / 2 + 7, h - 1);
  q.lineJoin = 'round'; q.strokeStyle = '#1b3450'; q.lineWidth = 3; q.stroke(); q.fillStyle = '#ffffff'; q.fill(); q.font = font; q.textAlign = 'left';
  lines.forEach((l, i) => l.forEach((e) => { q.fillStyle = e.color ? pal(e.color).dp : '#14283f'; q.fillText(e.s, (w - widths[i]) / 2 + e.x, 20 + i * 18); }));
  return c;
}
