// 2D entity renderer: floating/bobbing collectible drops and growing trees.
import { gemDropCanvas, drawDrop, drawLabel, drawTree } from '/js/textures.js';
import { getItem, rarityOf, rarityInfo } from '/shared/items.js';

const COUNT_FONT = 'bold 12px Nunito, "Century Gothic", system-ui, sans-serif';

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
    this.drops.set(e.id, { x: e.x, y: e.from ?? e.y, rest: e.y, fall: 0, kind: e.kind, item: e.item, phase: Math.random() * 6.28, removing: 0, count: e.count, border });
  }
  updateDrop(id, count) { const d = this.drops.get(id); if (d) d.count = count; }
  removeDrop(id, to) { const d = this.drops.get(id); if (d) { d.removing = 0.001; d.to = to; } } // flies to `to`, or to you
  despawnDrop(id) { this.drops.delete(id); }

  addTree(e) {
    this.removeTree(e.id);
    this.trees.set(e.id, { x: e.x, y: e.y, blockId: e.blockId, stage: e.stage || 0, ready: (e.stage || 0) >= 3, bob: Math.random() * 6 });
    this.treeCells.set(`${e.x},${e.y}`, e.id);
  }
  applyTreeUpdate(m) {
    const t = this.trees.get(m.id);
    if (!t) { this.addTree(m); return; }
    if (m.blockId !== undefined) t.blockId = m.blockId;
    t.stage = m.stage; t.ready = m.stage >= 3;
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
      if (!d.removing && d.y < d.rest) { d.fall = Math.min(16, d.fall + 30 * dt); d.y = Math.min(d.rest, d.y + d.fall * dt); }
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

  drawDrops(ctx, cam) {
    const T = cam.TILE, hw = cam.w / 2 / T + 1, hh = cam.h / 2 / T + 1;
    for (const d of this.drops.values()) {
      if (Math.abs(d.x - cam.x) > hw || Math.abs(d.y - cam.y) > hh) continue;
      const bob = Math.sin(this.t * 3 + d.phase) * 0.12;
      const sx = (d.x - cam.x) * T + cam.w / 2;
      const sy = (d.y + bob - cam.y) * T + cam.h / 2;
      let below;
      if (d.kind === 'gem') {
        // tiered gem pile: colour + size scale with the amount (no item frame)
        const gc = gemDropCanvas(d.count, Math.max(22, T * 0.62)), sz = gc.size;
        ctx.drawImage(gc, Math.round(sx - sz / 2), Math.round(sy - sz / 2), sz, sz);
        below = sy + sz / 2 + 4;
      } else {
        // item on a small tray, edged in its rarity colour
        const fs = Math.max(26, T * 0.72);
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
