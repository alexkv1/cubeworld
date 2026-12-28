// 2D entity renderer: floating/bobbing collectible drops and growing trees.
import { gemDropCanvas, drawDrop, drawLabel, drawTree } from '/js/textures.js';
import { getItem, itemName, rarityOf, rarityInfo, seedIdFor, blockIdOfSeed, formatDuration } from '/shared/items.js';
import { spliceResult } from '/shared/recipes.js';

const NOTE_FONT = '800 13px Nunito, "Century Gothic", system-ui, sans-serif';
const COUNT_FONT = 'bold 12px Nunito, "Century Gothic", system-ui, sans-serif';

// Things on one tile hide each other. Of a heap only the newest two are drawn, and whatever
// flies to a player, so that a phone keeps up where very much lies around.
const SHOWN = 2;
export function topOfHeaps(drops) {
  const on = new Map(), out = [];
  for (let i = drops.length; i--;) {
    const d = drops[i], k = Math.floor(d.x) + Math.floor(d.y) * 1e6, n = on.get(k) || 0;
    if (!d.removing) { if (n >= SHOWN) continue; on.set(k, n + 1); }
    out.push(d);
  }
  return out.reverse();
}

export class EntityManager {
  constructor() {
    this.drops = new Map();
    this.trees = new Map();
    this.treeCells = new Map(); // "x,y" -> id
    this.t = 0;
  }

  addDrop(e) {
    if (this.drops.has(e.id)) return;
    const gem = e.kind === 'gem';
    const border = gem ? '#ffd24a' : rarityInfo(rarityOf(e.item)).color;
    this.drops.set(e.id, { x: e.x, y: e.y, kind: e.kind, item: e.item, phase: Math.random() * 6.28, removing: 0, count: e.count, border });
  }
  updateDrop(id, count) { const d = this.drops.get(id); if (d) d.count = count; }
  removeDrop(id, to) { const d = this.drops.get(id); if (d) { d.removing = 0.001; d.to = to; } } // flies to `to`, or to you
  despawnDrop(id) { this.drops.delete(id); }

  addTree(e) {
    this.removeTree(e.id);
    this.trees.set(e.id, { x: e.x, y: e.y, blockId: e.blockId, stage: e.stage || 0, ready: (e.stage || 0) >= 3, bob: Math.random() * 6, ripe: performance.now() + (e.left || 0) * 1000 });
    this.treeCells.set(`${e.x},${e.y}`, e.id);
  }
  applyTreeUpdate(m) {
    const t = this.trees.get(m.id);
    if (!t) { this.addTree(m); return; }
    if (m.blockId !== undefined) t.blockId = m.blockId;
    t.stage = m.stage; t.ready = m.stage >= 3; t.ripe = performance.now() + (m.left || 0) * 1000;
  }
  treeReady(id) { const t = this.trees.get(id); return !!(t && t.ready); }
  removeTree(id) { const t = this.trees.get(id); if (t) { this.treeCells.delete(`${t.x},${t.y}`); this.trees.delete(id); } }
  getTreeAt(x, y) { return this.treeCells.get(`${x},${y}`); }
  // Forget what stands or lies from x0 up to x1.
  clearColumns(x0, x1) {
    for (const [id, d] of this.drops) if (d.x >= x0 && d.x < x1) this.drops.delete(id);
    for (const [id, t] of this.trees) if (t.x >= x0 && t.x < x1) this.removeTree(id);
  }
  clear() { this.drops.clear(); this.trees.clear(); this.treeCells.clear(); }

  update(dt, player) {
    this.t += dt;
    for (const [id, d] of this.drops) {
      if (d.removing) {
        d.removing += dt;
        const p = d.to || player, k = Math.min(1, dt * 10);
        if (p) { d.x += (p.x - d.x) * k; d.y += (p.y - 0.5 - d.y) * k; }
        if (d.removing > 0.25) this.drops.delete(id);
      }
    }
  }

  // trees drawn behind players; call before players.draw
  drawTrees(ctx, cam) {
    const T = cam.TILE;
    const hw = cam.w / 2 / T + 1, hh = cam.h / 2 / T + 2; // skip what is off screen
    for (const t of this.trees.values()) {
      if (Math.abs(t.x + 0.5 - cam.x) > hw || Math.abs(t.y - cam.y) > hh) continue;
      const sx = (t.x + 0.5 - cam.x) * T + cam.w / 2;
      const sy = (t.y + 1 - cam.y) * T + cam.h / 2; // base at tile bottom
      drawTree(ctx, sx, sy, T, t.blockId, t.stage, this.t, t.bob);
    }
  }

  // A small plate above one tree. held: the definition of what is in your hand.
  drawNote(ctx, cam, id, held, touch) {
    const t = this.trees.get(id); if (!t) return;
    const T = cam.TILE, sx = (t.x + 0.5 - cam.x) * T + cam.w / 2, sy = (t.y - 0.62 - cam.y) * T + cam.h / 2, rows = [[`${itemName(t.blockId)} tree`, '#ffffff']];
    if (t.ready) rows.push([touch ? 'Ripe! Tap it with your Fist' : 'Ripe! Click it with your Fist', '#ffd24a']);
    else {
      rows.push([`Ripe in ${formatDuration(Math.max(1, Math.ceil((t.ripe - performance.now()) / 1000)))}`, '#a9d8ea']);
      if (held && held.kind === 'seed') { const out = spliceResult(seedIdFor(t.blockId), held.id); rows.push(out ? [`Mixes into ${itemName(blockIdOfSeed(out))}`, '#7dfb7d'] : ['Doesn’t mix with your seed', '#ffa8a8']); }
    }
    ctx.save(); ctx.font = NOTE_FONT; ctx.textAlign = 'center';
    const w = Math.max(...rows.map(([text]) => ctx.measureText(text).width)) + 22, h = rows.length * 17 + 10, x = Math.max(6, Math.min(cam.w - w - 6, sx - w / 2)), y = sy - h;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fillStyle = 'rgba(18,36,58,0.92)'; ctx.fill(); ctx.strokeStyle = '#3f93b0'; ctx.lineWidth = 1.5; ctx.stroke();
    rows.forEach(([text, color], i) => { ctx.fillStyle = color; ctx.fillText(text, x + w / 2, y + 18 + i * 17); }); ctx.restore();
  }

  drawDrops(ctx, cam) {
    const T = cam.TILE, hw = cam.w / 2 / T + 1, hh = cam.h / 2 / T + 1;
    const seen = []; for (const d of this.drops.values()) if (Math.abs(d.x - cam.x) <= hw && Math.abs(d.y - cam.y) <= hh) seen.push(d);
    for (const d of topOfHeaps(seen)) {
      const bob = Math.sin(this.t * 3 + d.phase) * 0.12;
      const sx = (d.x - cam.x) * T + cam.w / 2;
      const sy = (d.y + bob - cam.y) * T + cam.h / 2;
      let below;
      if (d.kind === 'gem') {
        // tiered gem pile: colour + size scale with the amount (no item frame)
        const gc = gemDropCanvas(d.count, T * 0.62), sz = gc.size;
        ctx.drawImage(gc, Math.round(sx - sz / 2), Math.round(sy - sz / 2), sz, sz);
        below = sy + sz / 2 + 4;
      } else {
        // item on a small tray, edged in its rarity colour
        const fs = T * 0.72;
        drawDrop(ctx, sx, sy, fs, d.item, d.border);
        below = sy + fs / 2 + 10;
      }
      // count underneath
      if (d.count > 1) drawLabel(ctx, sx, below, COUNT_FONT, String(d.count), d.kind, 3, (c) => {
        c.lineWidth = 3; c.strokeStyle = '#000'; c.strokeText(d.count, 0, 0);
        c.fillStyle = d.kind === 'gem' ? '#bff0ff' : '#fff'; c.fillText(d.count, 0, 0);
      });
    }
  }
}
