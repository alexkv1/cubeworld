// Finds the dropped things on a tile, or in a strip 32 tiles wide, without
// going through all of them.
export const CROWDED = 1000;
export class Drops extends Map {
  constructor() { super(); this.cells = new Map(); this.strips = new Map(); }
  set(id, d) {
    const s = Math.floor(d.x / 32); if (!this.strips.has(s)) this.strips.set(s, new Map()); this.strips.get(s).set(id, d);
    const k = `${Math.floor(d.x)},${Math.floor(d.y)}`;
    if (!this.cells.has(k)) this.cells.set(k, new Map());
    this.cells.get(k).set(id, d); return super.set(id, d);
  }
  delete(id) {
    const d = this.get(id); if (!d) return false;
    const k = `${Math.floor(d.x)},${Math.floor(d.y)}`, cell = this.cells.get(k);
    cell.delete(id); if (!cell.size) this.cells.delete(k);
    const s = Math.floor(d.x / 32), strip = this.strips.get(s); strip.delete(id); if (!strip.size) this.strips.delete(s);
    return super.delete(id);
  }
  // Things lie until somebody picks them up. So that a place never gets too much for a phone
  // to show, new things join a pile of the same nearby once this many lie in one strip.
  crowded(x) { return (this.strips.get(Math.floor(x / 32))?.size || 0) >= CROWDED; }
  // The nearest pile like this one in the same strip, however large it is.
  nearest(kind, item, x, y) {
    let best = null, least = Infinity;
    for (const d of this.strips.get(Math.floor(x / 32))?.values() || []) {
      if (d.kind !== kind || d.item !== item) continue;
      const far = (d.x - x) ** 2 + (d.y - y) ** 2; if (far < least) { least = far; best = d; }
    }
    return best;
  }
  on(tx, ty) { const cell = this.cells.get(`${tx},${ty}`); return cell ? cell.values() : []; }
}
