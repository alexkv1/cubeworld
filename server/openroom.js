// The room of the Open World (openworld.js). Players are only sent the columns
// around them and only hear about what happens there, so it doesn't matter to a
// player how many others are elsewhere.
//
// Every connection in it has: column = the one it stands in, sees = the columns
// it has been sent. A column's `viewers` are the connections that have it.
import { OpenWorld, columnOf } from './openworld.js';

const VIEW = 2;                 // columns sent on each side: at least 64 tiles
const SAVE_EVERY = 4000, SAVE_BATCH = 8, IDLE_MS = 20000, MAX_DROPS = 40000;

// tools: { Room, send, sendRaw, saveProfile, snapshot, treeView, tilesIn, mobsIn }
export function makeOpenRoom({ Room, send, sendRaw, saveProfile, snapshot, treeView, tilesIn, mobsIn }) {
  return class OpenRoom extends Room {
    constructor() {
      super({ world: new OpenWorld(), drops: [] });
      this.maxDrops = MAX_DROPS;
      this.people = new Map();  // column number -> Set of connections standing there
      this.byId = new Map();    // player id -> connection
      this.queue = []; this.checkedAt = 0; this.tidiedAt = 0; this.shown = 0;
      this.addDrops = (list) => { for (const d of list) { const id = this.nextDropId++; this.drops.set(id, { ...d, id }); } };
    }
    dropsIn(columns) { return columns.flatMap((c) => [...(c && this.drops.strips.get(c.cx)?.values()) || []]); }
    load(x, r = VIEW) { this.world.loadAround(x, r, this.addDrops); }

    // --- who is where ------------------------------------------------------------
    // Players within a column of x: everyone up to 32 tiles away, and some beyond.
    nearby(x) {
      const cx = columnOf(x), out = [];
      for (let c = cx - 1; c <= cx + 1; c++) { const s = this.people.get(c); if (s) out.push(...s); }
      return out;
    }
    // Who should hear a message. `at` is a player or an x; most messages say
    // themselves where they belong. Without a place it goes to everyone.
    audience(m, at = null) {
      if (m && m.cells) { // may cover several columns
        const all = new Set(); for (const cx of new Set(m.cells.map((c) => columnOf(c[0])))) for (const c of this.viewers(cx * 32)) all.add(c); return all;
      }
      const x = typeof at === 'number' ? at : at ? at.player.pos[0] : [m.x, m.e && m.e.x, m.lock && m.lock.x, this.byId.get(m.id)?.player.pos[0]].find(Number.isFinite);
      return x === undefined ? this.members : this.viewers(x);
    }
    viewers(x) { const c = this.world.columns.get(columnOf(x)); return c ? c.viewers : []; }
    *crowds() { for (const [cx, people] of this.people) yield [people, this.viewers(cx * 32)]; }

    // Call whenever a player's position has changed.
    place(ws) {
      const cx = columnOf(ws.player.pos[0]), before = ws.column;
      if (cx === before) return;
      this.load(ws.player.pos[0]);
      const was = before === null ? new Set() : new Set(this.viewers(before * 32));
      this.standIn(ws, cx);
      for (let c = cx - VIEW; c <= cx + VIEW; c++) {
        const col = this.world.columns.get(c); if (!col || col.viewers.has(ws)) continue;
        col.viewers.add(ws); ws.sees.add(c); this.sendColumn(ws, col);
      }
      for (const c of ws.sees) if (Math.abs(c - cx) > VIEW + 1) {
        this.world.columns.get(c).viewers.delete(ws); ws.sees.delete(c);
        send(ws, { t: 'coloff', cx: c, players: [...this.people.get(c) || []].map((o) => o.player.id), mobs: mobsIn(this, c).map((m) => m.id) });
      }
      const now = new Set(this.viewers(cx * 32));
      for (const v of now) if (v !== ws && !was.has(v)) send(v, { t: 'join', ...snapshot(ws) });
      for (const v of was) if (v !== ws && !now.has(v)) send(v, { t: 'leave', id: ws.player.id });
    }
    standIn(ws, cx) {
      const old = this.people.get(ws.column);
      if (old) { old.delete(ws); if (!old.size) this.people.delete(ws.column); }
      ws.column = cx; if (cx === null) { this.stayOnlyIn(ws, null); return; }
      if (!this.people.has(cx)) this.people.set(cx, new Set());
      this.people.get(cx).add(ws);
      (this.world.columns.get(cx).guests ||= new Set()).add(ws); (ws.been ||= new Set()).add(cx); // until the column is stored
    }
    sendColumn(ws, c) {
      const here = (e) => columnOf(e.x) === c.cx, [fg, bg] = this.world.packed(c), w = this.world;
      const keyed = (all) => Object.fromEntries(Object.entries(all).filter(([k]) => columnOf(parseInt(k, 10)) === c.cx));
      send(ws, {
        t: 'col', cx: c.cx, fg, bg,
        trees: w.trees.filter(here).map(treeView), locks: w.locks.filter(here), drops: this.dropsIn([c]),
        signs: w.signsIn(c.cx), doors: keyed(w.doors), tiles: tilesIn(keyed(w.tiles)),
        players: [...this.people.get(c.cx) || []].filter((o) => o !== ws).map(snapshot), mobs: mobsIn(this, c.cx),
      });
    }

    // --- coming and going ------------------------------------------------------------
    enter(ws) { ws.column = null; ws.sees = new Set(); this.byId.set(ws.player.id, ws); this.place(ws); }
    remember(ws) { ws.profile.openAt = ws.player.pos.map((v) => Math.round(v * 1000) / 1000); }
    leave(ws) {
      this.remember(ws); this.save(ws);
      for (const v of this.viewers(ws.player.pos[0])) if (v !== ws) send(v, { t: 'leave', id: ws.player.id });
      this.byId.delete(ws.player.id); this.standIn(ws, null);
      for (const c of ws.sees) this.world.columns.get(c)?.viewers.delete(ws);
      ws.sees = null;
    }

    // --- saving ------------------------------------------------------------------------
    // What needs storing is found by comparing, so changes needn't be reported.
    markDirty() {}
    // Store these columns and players. With a column goes everybody who was there since
    // it was last stored, and with a player every column they have been to, however far
    // away by now: a crash can't copy what they dropped, picked up or built.
    storeAll(columns, players = []) {
      const people = new Set(players), seen = new Set();
      try {
        for (let more = [...people]; ;) {
          const now = new Set(columns);
          for (const p of more) for (const cx of p.been || []) for (const d of [-1, 0, 1]) now.add(this.world.columns.get(cx + d)); // reach goes a little into the next column
          for (const c of now) if (!c || seen.has(c)) now.delete(c); else seen.add(c);
          if (!now.size) break;
          columns = []; more = [];
          for (const [c, extras] of this.world.unsaved(this.dropsIn([...now]), [...now])) {
            this.world.store(c, extras);
            for (const d of [-1, 0, 1]) for (const p of this.world.columns.get(c.cx + d)?.guests || []) if (!people.has(p)) { people.add(p); more.push(p); }
          }
        }
      } finally { for (const p of people) { if (p.profile) saveProfile(p.profile); this.stayOnlyIn(p, p.column); } }
    }
    // Everywhere else this player has been is stored.
    stayOnlyIn(ws, cx) {
      for (const was of ws.been || []) if (was !== cx) { ws.been.delete(was); this.world.columns.get(was)?.guests?.delete(ws); }
    }
    // Store the surroundings of one player, or everything.
    save(ws = null) {
      const near = ws ? [-1, 0, 1].map((d) => this.world.columns.get(columnOf(ws.player.pos[0]) + d)) : this.world.columns.values();
      try { this.storeAll(near, ws ? [ws, ...this.nearby(ws.player.pos[0])] : this.members); }
      catch (e) { console.error('save the open world', e.message); }
    }
    // A few columns at a time, so saving never holds up the game.
    tick(now) {
      if (now - this.tidiedAt > SAVE_EVERY) { this.tidiedAt = now; this.tidy(now); }
      else if (now - this.checkedAt > SAVE_EVERY && !this.queue.length) {
        this.checkedAt = now;
        this.queue = this.world.unsaved(this.drops.values()).map(([c]) => c);
        for (const ws of this.members) this.remember(ws);
      }
      if (this.queue.length) {
        try { this.storeAll(this.queue.splice(0, SAVE_BATCH)); }
        catch (e) { console.error('save the open world', e.message); }
      }
      if (this.shown !== this.members.size) {
        this.shown = this.members.size; const text = JSON.stringify({ t: 'pop', n: this.shown }); for (const c of this.members) sendRaw(c, text);
      }
    }
    // Forget columns that nobody has seen for a while.
    tidy(now) {
      const gone = new Set();
      for (const c of this.world.columns.values()) { if (c.viewers.size) c.idle = 0; else if (!c.idle) c.idle = now; else if (now - c.idle > IDLE_MS) gone.add(c.cx); }
      if (!gone.size) return;
      try { this.storeAll([...gone].map((cx) => this.world.columns.get(cx))); }
      catch (e) { console.error('save the open world', e.message); return; } // still in memory: try again later
      this.world.unload(gone);
      for (const cx of gone) for (const id of [...this.drops.strips.get(cx)?.keys() || []]) this.drops.delete(id);
    }
  };
}
