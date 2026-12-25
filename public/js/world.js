// Client 2D tile world: foreground + background layers, decoded from the
// server, with a draw() that renders the visible tiles for the camera.
import { blockCanvas, crackCanvas } from '/js/textures.js';

function decodeB64(b64) {
  const bin = atob(b64 || '');
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}

export class ClientWorld {
  constructor() {
    this.w = 0; this.h = 0;
    this.fg = new Uint8Array(0);
    this.bg = new Uint8Array(0);
    this.owner = null; this.isPublic = true;
    this.access = []; this.doors = {}; this.signs = {};
    this.cracks = new Map(); // "x,y,layer" -> { stage, frac }
  }
  idx(x, y) { return x + y * this.w; }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y, layer = 'fg') { return this.inBounds(x, y) ? this[layer][this.idx(x, y)] : 0; }
  set(x, y, type, layer = 'fg') { if (this.inBounds(x, y)) this[layer][this.idx(x, y)] = type; }

  load(data) {
    this.w = data.w; this.h = data.h;
    this.owner = data.owner || null;
    this.isPublic = data.isPublic !== false;
    this.access = data.access || [];
    this.doors = data.doors || {};
    this.signs = data.signs || {};
    this.cracks.clear();
    this.fg = decodeB64(data.fg);
    this.bg = decodeB64(data.bg);
  }

  doorAt(x, y) { return this.doors[`${x},${y}`] || null; }
  // Can `name` build/pass gates here? (owner, on the access list, or world is unclaimed)
  hasAccess(name) { return !this.owner || this.owner === name || this.access.includes(name); }

  setCrack(x, y, layer, hits, needed) {
    const frac = Math.max(0, Math.min(1, hits / needed));
    this.cracks.set(`${x},${y},${layer}`, { stage: Math.max(1, Math.min(4, Math.ceil(frac * 4))), frac });
  }
  clearCrack(x, y, layer) { this.cracks.delete(`${x},${y},${layer}`); }

  draw(ctx, cam) {
    const T = cam.TILE;
    const x0 = Math.floor(cam.x - cam.w / 2 / T) - 1;
    const x1 = Math.ceil(cam.x + cam.w / 2 / T) + 1;
    const y0 = Math.floor(cam.y - cam.h / 2 / T) - 1;
    const y1 = Math.ceil(cam.y + cam.h / 2 / T) + 1;
    for (let y = Math.max(0, y0); y <= Math.min(this.h - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(this.w - 1, x1); x++) {
        const sx = Math.round((x - cam.x) * T + cam.w / 2);
        const sy = Math.round((y - cam.y) * T + cam.h / 2);
        const bg = this.bg[this.idx(x, y)];
        const fg = this.fg[this.idx(x, y)];
        if (bg) {
          ctx.drawImage(blockCanvas(bg, T), sx, sy);
          ctx.fillStyle = 'rgba(8,12,22,0.5)'; // darken background layer
          ctx.fillRect(sx, sy, T, T);
        }
        if (fg) ctx.drawImage(blockCanvas(fg, T), sx, sy);
        // shared crack overlay (server-authoritative break progress)
        if (this.cracks.size) {
          const cf = this.cracks.get(`${x},${y},fg`), cb = !fg && this.cracks.get(`${x},${y},bg`);
          const cr = cf || cb;
          if (cr) ctx.drawImage(crackCanvas(cr.stage, T), sx, sy);
        }
      }
    }
  }
}
