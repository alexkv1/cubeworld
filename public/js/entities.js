// 2D entity renderer: floating/bobbing collectible drops and growing trees.
import { itemIconCanvas, iconCanvas, blockCanvas, gemDropCanvas } from '/js/textures.js';
import { getItem, rarityOf, rarityInfo } from '/shared/items.js';

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// Growtopia-style dropped-item frame: bevelled silver border, recessed dark
// panel, a diagonal glass gloss, and a subtle rarity accent.
function drawDropFrame(ctx, cx, cy, s, accent) {
  const x = cx - s / 2, y = cy - s / 2, r = s * 0.16;
  ctx.fillStyle = 'rgba(0,0,0,0.32)'; rr(ctx, x + 1.5, y + 2.5, s, s, r); ctx.fill(); // shadow
  const og = ctx.createLinearGradient(x, y, x + s, y + s);
  og.addColorStop(0, '#f3f6fa'); og.addColorStop(0.5, '#aeb6c2'); og.addColorStop(1, '#5f6775');
  rr(ctx, x, y, s, s, r); ctx.fillStyle = og; ctx.fill();            // silver bevel
  const pad = s * 0.13;
  const ig = ctx.createLinearGradient(x, y, x, y + s);
  ig.addColorStop(0, '#39414f'); ig.addColorStop(1, '#1d212a');
  rr(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, r * 0.7); ctx.fillStyle = ig; ctx.fill(); // recessed panel
  if (accent && accent !== '#ffd24a') { ctx.strokeStyle = accent; ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(1, s * 0.035); ctx.stroke(); ctx.globalAlpha = 1; }
  ctx.save(); rr(ctx, x, y, s, s, r); ctx.clip();                    // diagonal gloss
  const gl = ctx.createLinearGradient(x + s, y, x, y + s);
  gl.addColorStop(0.38, 'rgba(255,255,255,0)'); gl.addColorStop(0.5, 'rgba(255,255,255,0.34)'); gl.addColorStop(0.62, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.fillRect(x, y, s, s); ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1; rr(ctx, x + 0.75, y + 0.75, s - 1.5, s - 1.5, r); ctx.stroke(); // top highlight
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
    const canvas = gem ? null : itemIconCanvas(e.item, 44); // crisp, detailed icon (framed at draw time)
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
      const s = [0.35, 0.55, 0.8, 1.0][t.stage] ?? 1;
      // trunk
      ctx.fillStyle = '#7a563a';
      ctx.fillRect(Math.round(sx - 0.08 * T), Math.round(sy - 0.9 * s * T), Math.round(0.16 * T), Math.round(0.9 * s * T));
      // canopy = the grown block's texture
      const cs = Math.max(8, Math.round(0.9 * s * T));
      ctx.drawImage(blockCanvas(t.blockId, cs), Math.round(sx - cs / 2), Math.round(sy - (0.9 * s + 0.9 * s) * T));
      if (t.ready) { // sparkle
        ctx.fillStyle = 'rgba(255,240,150,' + (0.4 + 0.3 * Math.sin(this.t * 4 + t.bob)) + ')';
        ctx.fillRect(Math.round(sx - cs / 2), Math.round(sy - (1.8 * s) * T - 4), cs, 3);
      }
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
        // Growtopia-style silver framed drop (bevelled frame + diagonal gloss)
        const fs = Math.max(26, T * 0.72);
        drawDropFrame(ctx, sx, sy, fs, d.border);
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
