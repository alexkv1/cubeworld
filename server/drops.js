// Finds the dropped things on a tile, or in a strip 32 tiles wide, without
// going through all of them.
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
  // The oldest one where most are lying, so nobody can push out what others dropped elsewhere.
  // Things that `dear(drop)` holds for, such as locks and machines, go last.
  leastMissed(dear = () => false) {
    let most = null; for (const s of this.strips.values()) if (!most || s.size > most.size) most = s;
    for (const [id, d] of most) if (!dear(d)) return id;
    return most.keys().next().value;
  }
  on(tx, ty) { const cell = this.cells.get(`${tx},${ty}`); return cell ? cell.values() : []; }
}
