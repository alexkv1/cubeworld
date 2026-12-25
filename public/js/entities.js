// 2D entity renderer: floating/bobbing collectible drops and growing trees.
import { itemIconCanvas, gemDropCanvas, dropFrame, drawTree } from '/js/textures.js';
import { getItem, rarityOf, rarityInfo } from '/shared/items.js';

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
    const canvas = gem ? null : itemIconCanvas(e.item, 80); // crisp, detailed icon (framed at draw time)
    const border = gem ? '#ffd24a' : rarityInfo(rarityOf(e.item)).color;
    this.drops.set(e.id, { x: e.x, y: e.y, kind: e.kind, canvas, phase: Math.random() * 6.28, removing: 0, count: e.count, border });
  }
  updateDrop(id, count) { const d = this.drops.get(id); if (d) d.count = count; }
  removeDrop(id) { const d = this.drops.get(id); if (d) d.removing = 0.001; }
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
  clear() { this.drops.clear(); this.trees.clear(); this.treeCells.clear(); }

  update(dt, player) {
    this.t += dt;
    for (const [id, d] of this.drops) {
      if (d.removing) {
        d.removing += dt;
        if (player) { d.x += (player.x - d.x) * dt * 10; d.y += (player.y - 0.9 - d.y) * dt * 10; }
        if (d.removing > 0.25) this.drops.delete(id);
      }
    }
  }

  // trees drawn behind players; call before players.draw
  drawTrees(ctx, cam) {
    const T = cam.TILE;
    for (const t of this.trees.values()) {
      const sx = (t.x + 0.5 - cam.x) * T + cam.w / 2;
      const sy = (t.y + 1 - cam.y) * T + cam.h / 2; // base at tile bottom
      drawTree(ctx, sx, sy, T, t.blockId, t.stage, this.t, t.bob);
    }
  }

  drawDrops(ctx, cam) {
    const T = cam.TILE;
    ctx.font = 'bold 12px "Century Gothic", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const d of this.drops.values()) {
      const bob = Math.sin(this.t * 3 + d.phase) * 0.12;
      const sx = (d.x - cam.x) * T + cam.w / 2;
      const sy = (d.y + bob - cam.y) * T + cam.h / 2;
      let below;
      if (d.kind === 'gem') {
        // tiered gem pile: colour + size scale with the amount (no item frame)
        const gc = gemDropCanvas(d.count, Math.max(22, T * 0.62));
        const sz = gc.width;
        ctx.drawImage(gc, Math.round(sx - sz / 2), Math.round(sy - sz / 2));
        below = sy + sz / 2 + 4;
      } else {
        // item on a small tray, edged in its rarity colour
        const fs = Math.max(26, T * 0.72);
        dropFrame(ctx, sx, sy, fs, d.border);
        const isz = fs * 0.62;
        ctx.drawImage(d.canvas, Math.round(sx - isz / 2), Math.round(sy - isz / 2), Math.round(isz), Math.round(isz));
        below = sy + fs / 2 + 10;
      }
      // count underneath
      if (d.count > 1) {
        ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(d.count, sx, below);
        ctx.fillStyle = d.kind === 'gem' ? '#bff0ff' : '#fff'; ctx.fillText(d.count, sx, below);
      }
    }
    ctx.textAlign = 'left';
  }
}
