// CubicWorld game server. Static host + authoritative realtime WebSocket game:
// accounts, named worlds (rooms), block edits with permissions, breaking +
// drops, planting / growing / splicing, a shop, crafting, cosmetics, chat with
// moderation roles, and persistent worlds + player profiles.

import express from 'express';
import { WebSocketServer } from 'ws';
import http from 'http';
import net from 'net';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { World, WIDTH, HEIGHT } from './world.js';
import {
  authenticate, save as saveProfile, addItem, removeItem, hasItem,
  addGems, spendGems, roleRank, ROLES, profileExists,
} from './profiles.js';
import {
  MAX_BLOCK_ID, getBlockDef, isUnbreakable, blockSpecial, isSolid,
} from '../shared/blocks.js';
const CRACK_TTL = 2000; // a crack resets if nobody hits the block for 2s (Growtopia)
function playerPower(ws) { const t = ws.profile && ws.profile.equipped && ws.profile.equipped.tool; const d = t && getItem(t); return d && d.power ? d.power : 1; }
import {
  getItem, seedIdFor, blockIdOfSeed, isSeedId, SHOP_PRICE, hitsToBreak,
  PACK_BY_ID, ITEMS, ALL_COSMETICS, seedGrowSeconds, LOCK_UPGRADE, LOCK_DOWNGRADE,
} from '../shared/items.js';
import { spliceResult, CRAFTING } from '../shared/recipes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const WORLDS_DIR = path.join(ROOT, 'worlds');
const PORT = process.env.PORT || 3000;
const ADMIN_CODE = process.env.ADMIN_CODE || 'cubicadmin';

fs.mkdirSync(WORLDS_DIR, { recursive: true });

// --- HTTP ----------------------------------------------------------------
const app = express();
app.use(express.static(path.join(ROOT, 'public')));
app.use('/shared', express.static(path.join(ROOT, 'shared')));

// --- rooms + persistence -------------------------------------------------
/** @type {Map<string, Room>} */
const rooms = new Map();
let nextPlayerId = 1;
const mutes = new Map();  // nameLower -> untilMs
const bans = new Map();   // nameLower -> untilMs

function sanitizeWorldName(raw) {
  const n = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);
  return n || 'START';
}
function worldFile(name) { return path.join(WORLDS_DIR, name + '.json'); }

function loadOrCreateWorld(name) {
  const file = worldFile(name);
  if (fs.existsSync(file)) {
    try { return World.deserialize(JSON.parse(fs.readFileSync(file, 'utf8'))); }
    catch (e) { console.error('load world', name, e.message); }
  }
  return new World(name);
}

class Room {
  constructor(world) {
    this.world = world;
    this.members = new Set();
    this.drops = new Map();     // dropId -> { id, kind, item, count, x, y, z, born }
    this.nextDropId = 1;
    this.cracks = new Map();    // "x,y,layer" -> { blockId, hits, needed, last } (shared break progress)
    this.dirty = false;
    this.saveTimer = null;
  }
  save() {
    try { fs.writeFileSync(worldFile(this.world.name), JSON.stringify(this.world.serialize())); this.dirty = false; }
    catch (e) { console.error('save world', this.world.name, e.message); }
  }
  markDirty() {
    this.dirty = true;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; if (this.dirty) this.save(); }, 4000);
  }
}

function getRoom(name) {
  let room = rooms.get(name);
  if (!room) { room = new Room(loadOrCreateWorld(name)); rooms.set(name, room); console.log(`[world] loaded ${name}`); }
  return room;
}

// --- WebSocket + protocol ------------------------------------------------
// noServer mode so we can share one WebSocketServer across BOTH an IPv4 and an
// IPv6 HTTP listener (some systems bind `localhost` IPv6-only, which makes
// Firefox — which resolves localhost to 127.0.0.1 — unable to connect).
// perMessageDeflate OFF: payloads are tiny and it can hang some browsers.
const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
function handleUpgrade(req, socket, head) {
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
}
function send(ws, obj) { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj)); }
function broadcast(room, obj, except = null) {
  const data = JSON.stringify(obj);
  for (const c of room.members) if (c !== except && c.readyState === c.OPEN) c.send(data);
}
function findByName(name) {
  const low = String(name).toLowerCase();
  for (const c of wss.clients) if (c.profile && c.profile.name.toLowerCase() === low) return c;
  return null;
}

function treeView(t) {
  const now = Date.now();
  const progress = Math.max(0, Math.min(1, (now - t.planted) / (t.growSeconds * 1000)));
  const stage = progress >= 1 ? 3 : progress > 0.66 ? 2 : progress > 0.33 ? 1 : 0;
  return { id: t.id, blockId: t.blockId, x: t.x, y: t.y, stage, progress };
}
function playerSnapshot(ws) {
  const p = ws.player;
  return { id: p.id, name: ws.profile.name, role: ws.profile.role, pos: p.pos, facing: p.facing, equipped: ws.profile.equipped, held: p.held, ghost: !!p.ghost };
}
function sendMe(ws) {
  const p = ws.profile;
  send(ws, { t: 'me', profile: { name: p.name, role: p.role, gems: p.gems, xp: p.xp || 0, level: levelFor(p.xp || 0), inventory: p.inventory, equipped: p.equipped } });
}
function levelFor(xp) { return Math.floor(Math.sqrt(xp / 40)) + 1; }
function gainXp(ws, n) {
  const p = ws.profile;
  const before = levelFor(p.xp || 0);
  p.xp = (p.xp || 0) + n;
  const after = levelFor(p.xp);
  if (after > before) send(ws, { t: 'system', text: `★ You reached level ${after}!` });
}

// --- permissions ---------------------------------------------------------
function isStaff(profile) { return roleRank(profile.role) >= ROLES.mod; }
function canBuild(ws) {
  const w = ws.roomRef.world, p = ws.profile;
  if (isStaff(p)) return true;
  if (!w.owner) return true;
  if (w.owner === p.name) return true;
  if (w.access.includes(p.name)) return true;
  return w.isPublic;
}
function findLockAt(w, x, y) {
  for (const L of w.locks) if (x >= L.x0 && x <= L.x1 && y >= L.y0 && y <= L.y1) return L;
  return null;
}
function rectsOverlap(a, b) { return a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0; }
// Can this player build/break at a specific tile? Area locks override the world.
function canBuildAt(ws, x, y) {
  const w = ws.roomRef.world, p = ws.profile;
  if (isStaff(p)) return true;
  const L = findLockAt(w, x, y);
  if (L) return L.owner === p.name || (L.access || []).includes(p.name);
  if (!w.owner) return true;
  if (w.owner === p.name) return true;
  if (w.access.includes(p.name)) return true;
  return w.isPublic;
}

// --- world entry ---------------------------------------------------------
function leaveRoom(ws) {
  const room = ws.roomRef;
  if (!room) return;
  ws.roomRef = null;
  room.members.delete(ws);
  broadcast(room, { t: 'leave', id: ws.player.id });
  if (room.members.size === 0) {
    if (room.dirty) room.save();
    rooms.delete(room.world.name);
    console.log(`[world] unloaded ${room.world.name}`);
  }
}

function enterWorld(ws, rawWorld) {
  const name = sanitizeWorldName(rawWorld);
  if (ws.roomRef && ws.roomRef.world.name === name) return;
  leaveRoom(ws);
  const room = getRoom(name);
  ws.roomRef = room;
  const spawn = room.world.spawn;
  ws.player.pos = [spawn.x, spawn.y];
  ws.player.facing = 1;

  const others = [];
  for (const c of room.members) others.push(playerSnapshot(c));
  room.members.add(ws);

  send(ws, {
    t: 'init',
    id: ws.player.id,
    world: room.world.serialize(),
    spawn,
    players: others,
    drops: [...room.drops.values()],
    trees: room.world.trees.map(treeView),
    locks: room.world.locks,
    population: room.members.size,
  });
  broadcast(room, { t: 'join', ...playerSnapshot(ws) }, ws);
  console.log(`[join] ${ws.profile.name} -> ${name} (pop ${room.members.size})`);
}

// --- block actions (2D: x, y + fg/bg layer) ------------------------------
const MAX_STACK = 200; // Growtopia: a dropped stack holds up to 200
function createDrop(room, kind, item, count, x, y) {
  const id = room.nextDropId++;
  const drop = { id, kind, item, count, x, y, born: Date.now() };
  room.drops.set(id, drop);
  return drop;
}
// find a same-item stack on this tile that still has room
function dropStackAt(room, item, tx, ty) {
  for (const d of room.drops.values())
    if (d.kind === 'item' && d.item === item && Math.floor(d.x) === tx && Math.floor(d.y) === ty && d.count < MAX_STACK) return d;
  return null;
}
function spawnDrop(room, kind, item, count, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (kind === 'gem') {
    // gems all merge into one pile per tile (Growtopia: pile colour/size by amount)
    for (const d of room.drops.values()) {
      if (d.kind === 'gem' && Math.floor(d.x) === tx && Math.floor(d.y) === ty) {
        d.count += count; broadcast(room, { t: 'drop_update', id: d.id, count: d.count }); return;
      }
    }
    broadcast(room, { t: 'drop_spawn', e: createDrop(room, 'gem', null, count, tx + 0.5, ty + 0.5) }); return;
  }
  if (kind !== 'item') { broadcast(room, { t: 'drop_spawn', e: createDrop(room, kind, item, count, x, y) }); return; }
  // items stack per tile (max 200 each); overflow makes another stack
  const existing = dropStackAt(room, item, tx, ty);
  if (existing) {
    const add = Math.min(MAX_STACK - existing.count, count); existing.count += add; count -= add;
    broadcast(room, { t: 'drop_update', id: existing.id, count: existing.count });
  }
  while (count > 0) { const n = Math.min(MAX_STACK, count); count -= n; broadcast(room, { t: 'drop_spawn', e: createDrop(room, 'item', item, n, tx + 0.5, ty + 0.5) }); }
}

// never overwrite/destroy these via mass edits
function protectedBlock(cur) { return isUnbreakable(cur) || ['maindoor', 'worldlock', 'lock'].includes(blockSpecial(cur)); }
// Apply many block edits at once and broadcast them as a single bulk message.
function bulkSet(room, ws, cells, layer) {
  const w = room.world, changed = [];
  for (const [x, y, type] of cells) {
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) continue;
    if (protectedBlock(w.get(x, y, layer))) continue;
    w.set(x, y, type, layer);
    changed.push([x, y, type]);
  }
  if (changed.length) { broadcast(room, { t: 'blockbulk', layer, cells: changed, by: ws.player.id }); room.markDirty(); }
  return changed.length;
}

// Can this player break the block at x,y? (unbreakable / world lock / area lock / access)
function canBreakAt(ws, x, y, layer, cur) {
  const w = ws.roomRef.world; const ghost = !!ws.player.ghost;
  if (layer === 'fg' && isUnbreakable(cur) && !ghost) return { ok: false, msg: 'That block is unbreakable.' };
  const special = layer === 'fg' ? blockSpecial(cur) : null;
  if (special === 'worldlock') {
    if (w.owner && w.owner !== ws.profile.name && !isStaff(ws.profile)) return { ok: false, msg: `World locked by ${w.owner}.` };
    return { ok: true };
  }
  if (special === 'lock') {
    const L = w.locks.find((l) => l.x === x && l.y === y);
    if (L && L.owner !== ws.profile.name && !isStaff(ws.profile)) return { ok: false, msg: `Only ${L.owner} can remove this lock.` };
    return { ok: true };
  }
  if (!ghost && !canBuildAt(ws, x, y)) return { ok: false, msg: 'This area is locked.' };
  return { ok: true };
}

// Actually remove a block (after cracks complete or a direct break) + drops.
function applyBreak(ws, x, y, layer) {
  const room = ws.roomRef; const w = room.world; const ghost = !!ws.player.ghost;
  const cur = w.get(x, y, layer); if (cur === 0) return;
  const special = layer === 'fg' ? blockSpecial(cur) : null;
  if (special === 'worldlock') {
    w.owner = null; w.access = []; w.isPublic = true;
    broadcast(room, { t: 'ownership', owner: null, access: [], isPublic: true });
    broadcast(room, { t: 'system', text: `${ws.profile.name} removed the World Lock. The world is open!` });
  } else if (special === 'lock') {
    const i = w.locks.findIndex((L) => L.x === x && L.y === y);
    if (i >= 0) { const L = w.locks[i]; w.locks.splice(i, 1); broadcast(room, { t: 'lock_remove', id: L.id }); broadcast(room, { t: 'system', text: `${ws.profile.name} removed a ${getItem(cur).name}.` }); }
  }
  // clean up per-tile metadata
  const mk = `${x},${y}`;
  if (w.doors && w.doors[mk]) delete w.doors[mk];
  if (w.signs && w.signs[mk]) delete w.signs[mk];

  w.set(x, y, 0, layer, ghost);
  room.cracks.delete(`${x},${y},${layer}`);
  broadcast(room, { t: 'block', x, y, type: 0, layer, by: ws.player.id });
  room.markDirty();
  gainXp(ws, 1);

  // Drops (Growtopia-style): independent rolls, so a break may yield the block,
  // a seed, gems, nothing, or any combination.
  const def = getBlockDef(cur);
  const cx = x + 0.5, cy = y + 0.45;
  const R = Math.random;
  if (isUnbreakable(cur)) {
    /* bedrock broken via ghost — drops nothing */
  } else if (special === 'worldlock' || special === 'lock') {
    spawnDrop(room, 'item', cur, 1, cx, cy); // locks always return to you
  } else {
    if (R() < 0.45) spawnDrop(room, 'item', cur, 1, cx, cy);                                      // the block
    if (layer === 'fg' && def.growable && R() < 0.28) spawnDrop(room, 'item', seedIdFor(cur), 1, cx + 0.25, cy); // a seed
    if (layer === 'fg' && def.gems > 0) spawnDrop(room, 'gem', null, def.gems + ((R() * def.gems) | 0), cx, cy); // gem rock
    else if (layer === 'fg' && R() < 0.2) spawnDrop(room, 'gem', null, 1 + ((R() * 2) | 0), cx - 0.1, cy);        // 1–2 gems
  }
}

// A single click sent as 'break' — the Main Door exit, plus a fallback direct break.
function handleBreak(ws, x, y, layer) {
  const room = ws.roomRef; if (!room) return;
  layer = layer === 'bg' ? 'bg' : 'fg';
  const cur = room.world.get(x, y, layer);
  if (cur === 0) return;
  if (layer === 'fg' && blockSpecial(cur) === 'maindoor') { leaveRoom(ws); send(ws, { t: 'exited' }); return; }
  const chk = canBreakAt(ws, x, y, layer, cur);
  if (!chk.ok) { send(ws, { t: 'system', text: chk.msg }); return; }
  applyBreak(ws, x, y, layer);
}

// A held punch: shared, server-authoritative crack. Everyone's hits add up and
// the crack decays after CRACK_TTL of no hits (co-op mining, Growtopia-style).
function handleHit(ws, x, y, layer) {
  const room = ws.roomRef; if (!room) return;
  layer = layer === 'bg' ? 'bg' : 'fg';
  const w = room.world;
  const cur = w.get(x, y, layer);
  if (cur === 0) return;
  if (layer === 'fg' && blockSpecial(cur) === 'maindoor') return; // exit is a click, not a punch
  const chk = canBreakAt(ws, x, y, layer, cur);
  if (!chk.ok) { send(ws, { t: 'system', text: chk.msg }); return; }
  const ghost = !!ws.player.ghost;
  const power = playerPower(ws);
  const hp = Math.max(1, getBlockDef(cur).hardness);
  const needed = layer === 'bg' ? Math.max(1, Math.ceil(hp * 0.5)) : hp;
  const dmg = ghost ? needed : (layer === 'bg' ? power * 2 : power);
  const key = `${x},${y},${layer}`; const now = Date.now();
  let cr = room.cracks.get(key);
  if (!cr || cr.blockId !== cur) { cr = { blockId: cur, hits: 0, needed, last: now }; room.cracks.set(key, cr); }
  cr.needed = needed; cr.hits += dmg; cr.last = now;
  broadcast(room, { t: 'crack', x, y, layer, hits: cr.hits, needed: cr.needed, by: ws.player.id });
  if (cr.hits >= needed) { room.cracks.delete(key); applyBreak(ws, x, y, layer); }
}

function handlePlace(ws, x, y, item, layer) {
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  layer = layer === 'bg' ? 'bg' : 'fg';
  const def = getItem(item);
  if (!def || def.kind !== 'block') return;
  if (!hasItem(ws.profile, item, 1)) { send(ws, { t: 'system', text: "You don't have that block." }); return; }
  if (w.get(x, y, layer) !== 0) return; // occupied

  const special = layer === 'fg' ? blockSpecial(item) : null;
  if (special === 'worldlock') {
    // Growtopia rule: only ONE World Lock per world.
    if (w.owner) {
      send(ws, { t: 'system', text: w.owner === ws.profile.name ? 'This world already has your World Lock.' : `This world is already locked by ${w.owner}.` }); return;
    }
    if (!canBuildAt(ws, x, y)) { send(ws, { t: 'system', text: 'You can’t build here.' }); return; }
    w.owner = ws.profile.name; w.isPublic = false;
    broadcast(room, { t: 'ownership', owner: w.owner, access: w.access, isPublic: w.isPublic });
    broadcast(room, { t: 'system', text: `${ws.profile.name} locked the world! It's now theirs.` });
  } else if (special === 'lock') {
    if (!canBuildAt(ws, x, y)) { send(ws, { t: 'system', text: 'You can’t place a lock here.' }); return; }
    const r = getBlockDef(item).lockR || 2;
    // keep a true (2r+1)×(2r+1) square even at world edges (Growtopia-style)
    const bounds = { x0: x - r, y0: y - r, x1: x + r, y1: y + r };
    for (const L of w.locks) if (rectsOverlap(bounds, L)) { send(ws, { t: 'system', text: `That overlaps ${L.owner}'s lock.` }); return; }
    const lock = { id: w.nextEntityId++, type: getBlockDef(item).lockType, owner: ws.profile.name, x, y, ...bounds, access: [] };
    w.locks.push(lock);
    broadcast(room, { t: 'lock_add', lock });
    broadcast(room, { t: 'system', text: `${ws.profile.name} placed a ${def.name} — area protected.` });
  } else if (!canBuildAt(ws, x, y)) {
    send(ws, { t: 'system', text: 'This area is locked.' }); return;
  }

  removeItem(ws.profile, item, 1);
  w.set(x, y, item, layer);
  broadcast(room, { t: 'block', x, y, type: item, layer, by: ws.player.id });
  room.markDirty();
  sendMe(ws);
  gainXp(ws, 1);
}

function handlePlant(ws, x, y, seed) {
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  if (!isSeedId(seed) || !getItem(seed)) return;
  if (!canBuildAt(ws, x, y)) { send(ws, { t: 'system', text: 'This area is locked.' }); return; }
  if (!hasItem(ws.profile, seed, 1)) return;
  if (w.get(x, y, 'fg') !== 0) return; // trees occupy an empty foreground tile

  const blockId = blockIdOfSeed(seed);
  const existing = w.trees.find((t) => t.x === x && t.y === y);
  if (existing) {
    const progress = (Date.now() - existing.planted) / (existing.growSeconds * 1000);
    if (progress >= 1) { send(ws, { t: 'system', text: 'Harvest this tree before planting again.' }); return; }
    const existingSeed = seedIdFor(existing.blockId);
    const result = spliceResult(existingSeed, seed);
    if (result) {
      removeItem(ws.profile, seed, 1);
      const newBlock = blockIdOfSeed(result);
      existing.blockId = newBlock;
      existing.planted = Date.now();
      existing.growSeconds = growSecondsFor(newBlock);
      broadcast(room, { t: 'tree_update', ...treeView(existing) });
      broadcast(room, { t: 'system', text: `✦ ${ws.profile.name} spliced ${getItem(existingSeed).name} + ${getItem(seed).name} → ${getItem(result).name}!` });
      room.markDirty(); sendMe(ws); gainXp(ws, 15);
    } else {
      send(ws, { t: 'system', text: "Those seeds can't be spliced. (seed returned)" });
    }
    return;
  }

  removeItem(ws.profile, seed, 1);
  const tree = { id: w.nextEntityId++, blockId, x, y, planted: Date.now(), growSeconds: growSecondsFor(blockId) };
  w.trees.push(tree);
  tree._stage = 0;
  broadcast(room, { t: 'tree_spawn', ...treeView(tree) });
  room.markDirty(); sendMe(ws); gainXp(ws, 2);
}

function growSecondsFor(blockId) { return seedGrowSeconds(seedIdFor(blockId)); }

function handleHarvest(ws, entityId) {
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  const i = w.trees.findIndex((t) => t.id === entityId);
  if (i < 0) return;
  const tree = w.trees[i];
  const progress = (Date.now() - tree.planted) / (tree.growSeconds * 1000);
  if (progress < 1) { send(ws, { t: 'system', text: 'That tree is still growing.' }); return; }

  w.trees.splice(i, 1);
  broadcast(room, { t: 'tree_remove', id: entityId });

  const seed = getItem(seedIdFor(tree.blockId));
  const rarity = seed ? seed.rarity : 1;
  const blocks = 2 + ((Math.random() * 3) | 0);
  const seeds = 1 + ((Math.random() * 2) | 0);
  const gems = rarity * 3 + ((Math.random() * rarity * 3) | 0);
  const cx = tree.x + 0.5, cy = tree.y + 0.45;
  spawnDrop(room, 'item', tree.blockId, blocks, cx, cy);
  spawnDrop(room, 'item', seedIdFor(tree.blockId), seeds, cx + 0.3, cy);
  spawnDrop(room, 'gem', null, gems, cx - 0.2, cy);
  room.markDirty(); gainXp(ws, 6);
}

// --- doors / portals / signs (interactive, access-gated) -----------------
function hasAccess(ws) {
  const w = ws.roomRef.world, name = ws.profile.name;
  return !w.owner || w.owner === name || (w.access || []).includes(name) || isStaff(ws.profile);
}
// Press up on a door / portal / sign (or walk into a portal) -> act on it.
function handleInteract(ws, x, y) {
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  const cur = w.get(x, y, 'fg');
  const special = blockSpecial(cur);
  if (special === 'maindoor') { leaveRoom(ws); send(ws, { t: 'exited' }); return; }
  if (special === 'sign') {
    const text = w.signs[`${x},${y}`] || '';
    send(ws, { t: 'signtext', x, y, text: text || '(blank sign — wrench it to write a message)' });
    return;
  }
  if (special === 'door' || special === 'portal') {
    const d = w.doors[`${x},${y}`] || {};
    if (d.locked && !hasAccess(ws)) { send(ws, { t: 'system', text: '🔒 That door is locked — you need access.' }); return; }
    const target = (d.target || '').trim();
    if (!target) { // no destination set: same-world door just re-spawns you at the main door
      const s = w.spawn; ws.player.pos = [s.x, s.y]; send(ws, { t: 'teleport', pos: [s.x, s.y] }); return;
    }
    if (target[0] === ':') { // :LABEL -> teleport to a door with that label in this world
      const label = target.slice(1);
      for (const [k, dd] of Object.entries(w.doors)) {
        if (dd.label === label && k !== `${x},${y}`) { const [dx, dy] = k.split(',').map(Number); ws.player.pos = [dx + 0.5, dy]; send(ws, { t: 'teleport', pos: [dx + 0.5, dy] }); return; }
      }
      send(ws, { t: 'system', text: `No door labelled "${label}" here.` }); return;
    }
    enterWorld(ws, target.split(':')[0]); // WORLD or WORLD:ID -> go to that world
    return;
  }
}
function handleDoorData(ws, x, y, m) {
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  const special = blockSpecial(w.get(x, y, 'fg'));
  if (special !== 'door' && special !== 'portal' && special !== 'gate') { send(ws, { t: 'system', text: 'Point the wrench at a door, portal or entrance.' }); return; }
  if (!canBuildAt(ws, x, y)) { send(ws, { t: 'system', text: "You don't have access to configure this." }); return; }
  const key = `${x},${y}`;
  w.doors[key] = { target: String(m.target || '').slice(0, 40), label: String(m.label || '').slice(0, 24), locked: !!m.locked };
  room.markDirty();
  broadcast(room, { t: 'doordata', x, y, door: w.doors[key] });
  send(ws, { t: 'system', text: `✔ ${getItem(w.get(x, y, 'fg')).name} set${w.doors[key].target ? ' → ' + w.doors[key].target : ''}${w.doors[key].locked ? ' 🔒' : ''}.` });
}
function handleSignData(ws, x, y, text) {
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  if (blockSpecial(w.get(x, y, 'fg')) !== 'sign') { send(ws, { t: 'system', text: 'Point the wrench at a sign.' }); return; }
  if (!canBuildAt(ws, x, y)) { send(ws, { t: 'system', text: "You don't have access to edit this sign." }); return; }
  w.signs[`${x},${y}`] = String(text || '').slice(0, 140);
  room.markDirty();
  send(ws, { t: 'system', text: '✔ Sign updated.' });
}

// Recycle an item into gems (Growtopia-style): value scales with its hardness/rarity.
function handleRecycle(ws, item) {
  const def = getItem(item);
  if (!def || !hasItem(ws.profile, item, 1)) return;
  if (blockSpecial(item) === 'worldlock') { send(ws, { t: 'system', text: "You can't recycle locks." }); return; }
  const rar = ITEMS[item] && ITEMS[item].rarity ? ITEMS[item].rarity : 1;
  const base = def.kind === 'block' ? Math.max(1, Math.ceil((def.hardness || 2) / 2)) : (def.kind === 'seed' ? 2 : 3);
  const value = base + rar * 2;
  removeItem(ws.profile, item, 1); addGems(ws.profile, value);
  sendMe(ws); saveProfile(ws.profile);
  send(ws, { t: 'system', text: `♻ Recycled ${def.name} for ${value} gems.` });
}

function handleBuy(ws, item, qty) {
  const price = SHOP_PRICE[item];
  if (price === undefined) return;
  const def = getItem(item);
  if (def.kind === 'pack') { buyPack(ws, item, price); return; }
  qty = Math.max(1, Math.min(def.stack > 1 ? 100 : 1, qty | 0));
  const cost = price * qty;
  if (!spendGems(ws.profile, cost)) { send(ws, { t: 'system', text: `Not enough gems (need ${cost}).` }); return; }
  addItem(ws.profile, item, qty);
  send(ws, { t: 'system', text: `Bought ${qty}× ${def.name} for ${cost} gems.` });
  sendMe(ws); saveProfile(ws.profile);
}

// Combine/shatter locks (Growtopia: 100 World Locks <-> 1 Diamond Lock).
function handleConvert(ws, item) {
  const up = LOCK_UPGRADE[item];
  if (up) {
    if (hasItem(ws.profile, item, up.ratio)) {
      removeItem(ws.profile, item, up.ratio); addItem(ws.profile, up.to, 1);
      sendMe(ws); saveProfile(ws.profile);
      send(ws, { t: 'system', text: `✦ Combined ${up.ratio} ${getItem(item).name}s into a shiny ${getItem(up.to).name}!` });
    } else send(ws, { t: 'system', text: `You need ${up.ratio} ${getItem(item).name}s to combine (you have ${ws.profile.inventory[item] || 0}).` });
    return;
  }
  const down = LOCK_DOWNGRADE[item];
  if (down && hasItem(ws.profile, item, 1)) {
    removeItem(ws.profile, item, 1); addItem(ws.profile, down.to, down.ratio);
    sendMe(ws); saveProfile(ws.profile);
    send(ws, { t: 'system', text: `Shattered a ${getItem(item).name} into ${down.ratio} ${getItem(down.to).name}s!` });
  }
}

function handleDrop(ws, item, count) {
  const room = ws.roomRef; if (!room) return;
  const def = getItem(item); if (!def) return;
  const have = ws.profile.inventory[item] || 0;
  count = Math.max(1, Math.min(have, count | 0 || 1));
  if (count <= 0 || !removeItem(ws.profile, item, count)) return;
  const px = ws.player.pos[0], py = ws.player.pos[1];
  spawnDrop(room, 'item', item, count, px + ws.player.facing * 0.6, py - 0.3);
  sendMe(ws);
}

function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

function buyPack(ws, packId, price) {
  const pack = PACK_BY_ID[packId];
  if (!pack) return;
  if (!spendGems(ws.profile, price)) { send(ws, { t: 'system', text: `Not enough gems (need ${price}).` }); return; }
  const r = pack.roll;
  const got = [];
  const rarityOk = (d) => (d.rarity || 1) <= (r.maxRarity || 99) && (d.rarity || 1) >= (r.minRarity || 1);
  if (r.type === 'gems') {
    const g = r.min + ((Math.random() * (r.max - r.min)) | 0);
    addGems(ws.profile, g); got.push(`${g} gems`);
  } else if (r.type === 'blocks') {
    for (const id of r.pool) { addItem(ws.profile, id, r.each); }
    got.push(`${r.pool.length}×${r.each} blocks`);
  } else if (r.type === 'cosmetic') {
    const pool = ALL_COSMETICS.filter(rarityOk);
    for (let i = 0; i < (r.count || 1); i++) { const c = pick(pool); if (c) { addItem(ws.profile, c.id, 1); got.push(c.name); } }
  } else if (r.type === 'seed') {
    const pool = Object.values(ITEMS).filter((d) => d.kind === 'seed' && rarityOk(d));
    for (let i = 0; i < (r.count || 1); i++) { const c = pick(pool); if (c) { addItem(ws.profile, c.id, 1); got.push(c.name); } }
  }
  send(ws, { t: 'system', text: `📦 ${pack.name}: ${got.join(', ') || 'nothing'}!` });
  sendMe(ws); saveProfile(ws.profile);
}

function handleCraft(ws, index) {
  const recipe = CRAFTING[index];
  if (!recipe) return;
  for (const [id, n] of recipe.inputs) if (!hasItem(ws.profile, id, n)) { send(ws, { t: 'system', text: 'Missing ingredients.' }); return; }
  for (const [id, n] of recipe.inputs) removeItem(ws.profile, id, n);
  const [outId, outN] = recipe.output;
  addItem(ws.profile, outId, outN);
  send(ws, { t: 'system', text: `Crafted ${outN}× ${getItem(outId).name}.` });
  sendMe(ws); saveProfile(ws.profile); gainXp(ws, 3);
}

function handleEquip(ws, item) {
  const p = ws.profile;
  if (item === null) return;
  const def = getItem(item);
  if (!def) return;
  if (def.kind === 'tool') {
    if (!hasItem(p, item, 1)) return;
    p.equipped.tool = (p.equipped.tool === item) ? null : item;
  } else if (def.kind === 'cosmetic') {
    if (!hasItem(p, item, 1)) return;
    const slot = def.slot;
    p.equipped[slot] = (p.equipped[slot] === item) ? null : item;
  } else return;
  sendMe(ws); saveProfile(ws.profile);
  if (ws.roomRef) broadcast(ws.roomRef, { t: 'appearance', id: ws.player.id, equipped: p.equipped }, ws);
}

// --- chat + commands -----------------------------------------------------
function isMuted(profile) {
  const until = mutes.get(profile.name.toLowerCase());
  if (!until) return false;
  if (Date.now() > until) { mutes.delete(profile.name.toLowerCase()); return false; }
  return true;
}

function handleChat(ws, text) {
  text = String(text || '').slice(0, 200).replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!text) return;
  if (text[0] === '/') return handleCommand(ws, text.slice(1));
  if (isMuted(ws.profile)) { send(ws, { t: 'system', text: 'You are muted.' }); return; }
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  const isOwner = w.owner === ws.profile.name;
  broadcast(room, { t: 'chat', id: ws.player.id, name: ws.profile.name, role: ws.profile.role, owner: isOwner, text });
}

function handleCommand(ws, line) {
  const parts = line.trim().split(/\s+/);
  const cmd = (parts[0] || '').toLowerCase();
  const p = ws.profile;
  const room = ws.roomRef;
  const sys = (text) => send(ws, { t: 'system', text });

  switch (cmd) {
    case 'help': {
      let h = 'Commands: /who /gems /pay <name> <n> /warp <WORLD> /where /me <text> /ghost';
      if (roleRank(p.role) >= ROLES.mod) h += ' | MOD: /kick /mute <name> [sec] /unmute <name> /tp <name> /bring <name>';
      if (roleRank(p.role) >= ROLES.admin) h += ' | ADMIN: /give /grant /setrole /broadcast /spawn <itemId> [r] /clear [r] /gemrain [n] /drop <itemId> [r] [perTile]';
      sys(h + ' | /admin <code> to elevate');
      break;
    }
    case 'who': {
      if (!room) break;
      const names = [...room.members].map((c) => c.profile.name + (c.profile.role !== 'player' ? `(${c.profile.role})` : ''));
      sys(`In ${room.world.name} (${names.length}): ${names.join(', ')}`);
      break;
    }
    case 'gems': sys(`You have ${p.gems} gems. (Level ${levelFor(p.xp || 0)})`); break;
    case 'where': sys(room ? `You are in ${room.world.name}${room.world.owner ? ', owned by ' + room.world.owner : ' (unclaimed)'}.` : 'Nowhere.'); break;
    case 'warp': case 'world': { if (parts[1]) enterWorld(ws, parts[1]); else sys('Usage: /warp <WORLD>'); break; }
    case 'access': {
      if (!room) break;
      const w = room.world;
      if (w.owner !== p.name && !isStaff(p)) { sys('Only the world owner can manage access.'); break; }
      const sub = (parts[1] || '').toLowerCase();
      const who = parts[2];
      if (sub === 'add' && who) {
        if (!w.access.includes(who)) w.access.push(who);
        broadcast(room, { t: 'ownership', owner: w.owner, access: w.access, isPublic: w.isPublic });
        room.markDirty(); sys(`Gave ${who} access to this world.`);
      } else if ((sub === 'remove' || sub === 'rem') && who) {
        w.access = w.access.filter((n) => n.toLowerCase() !== who.toLowerCase());
        broadcast(room, { t: 'ownership', owner: w.owner, access: w.access, isPublic: w.isPublic });
        room.markDirty(); sys(`Removed ${who}'s access.`);
      } else {
        sys(`Access: ${w.access.length ? w.access.join(', ') : '(nobody)'}. Use /access add <name> or /access remove <name>.`);
      }
      break;
    }
    case 'me': { if (room && parts.length > 1) broadcast(room, { t: 'system', text: `* ${p.name} ${parts.slice(1).join(' ')}` }); break; }
    case 'ghost': {
      ws.player.ghost = !ws.player.ghost;
      send(ws, { t: 'ghost', on: ws.player.ghost });
      if (room) broadcast(room, { t: 'appearance', id: ws.player.id, ghost: ws.player.ghost }, ws);
      sys(ws.player.ghost ? 'You are now a ghost 👻 — fly with W/S, noclip through blocks, faded to others.' : 'You are no longer a ghost.');
      break;
    }
    case 'pay': {
      const target = findByName(parts[1]); const amt = parseInt(parts[2], 10);
      if (!target || !(amt > 0)) { sys('Usage: /pay <name> <amount>'); break; }
      if (!spendGems(p, amt)) { sys('Not enough gems.'); break; }
      addGems(target.profile, amt); sendMe(ws); sendMe(target); saveProfile(p); saveProfile(target.profile);
      sys(`Paid ${amt} gems to ${target.profile.name}.`); send(target, { t: 'system', text: `${p.name} paid you ${amt} gems!` });
      break;
    }
    case 'admin': {
      if (parts[1] === ADMIN_CODE) { p.role = 'admin'; saveProfile(p); sendMe(ws); sys('You are now an ADMIN.'); if (room) broadcast(room, { t: 'appearance', id: ws.player.id, role: 'admin' }); }
      else sys('Invalid code.');
      break;
    }
    // --- moderator ---
    case 'kick': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      const target = findByName(parts[1]);
      if (!target) { sys('Player not found.'); break; }
      send(target, { t: 'system', text: `You were kicked by ${p.name}.` });
      if (target.roomRef) enterWorld(target, 'START');
      sys(`Kicked ${target.profile.name}.`);
      break;
    }
    case 'mute': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      const target = findByName(parts[1]); const secs = parseInt(parts[2], 10) || 300;
      if (!target) { sys('Player not found.'); break; }
      mutes.set(target.profile.name.toLowerCase(), Date.now() + secs * 1000);
      sys(`Muted ${target.profile.name} for ${secs}s.`); send(target, { t: 'system', text: `You were muted for ${secs}s.` });
      break;
    }
    case 'unmute': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      mutes.delete(String(parts[1] || '').toLowerCase()); sys(`Unmuted ${parts[1]}.`);
      break;
    }
    case 'tp': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      const target = findByName(parts[1]);
      if (!target || !target.roomRef) { sys('Player not found.'); break; }
      if (target.roomRef !== room) enterWorld(ws, target.roomRef.world.name);
      send(ws, { t: 'teleport', pos: target.player.pos });
      break;
    }
    case 'bring': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      const target = findByName(parts[1]);
      if (!target || !room) { sys('Player not found.'); break; }
      if (target.roomRef !== room) enterWorld(target, room.world.name);
      send(target, { t: 'teleport', pos: ws.player.pos });
      sys(`Brought ${target.profile.name}.`);
      break;
    }
    // --- admin ---
    case 'give': {
      if (roleRank(p.role) < ROLES.admin) { sys('No permission.'); break; }
      const target = findByName(parts[1]); const id = parseInt(parts[2], 10); const n = parseInt(parts[3], 10) || 1;
      if (!target || !getItem(id)) { sys('Usage: /give <name> <itemId> <count>'); break; }
      addItem(target.profile, id, n); sendMe(target); saveProfile(target.profile);
      sys(`Gave ${n}× ${getItem(id).name} to ${target.profile.name}.`);
      break;
    }
    case 'grant': {
      if (roleRank(p.role) < ROLES.admin) { sys('No permission.'); break; }
      const target = findByName(parts[1]); const amt = parseInt(parts[2], 10) || 0;
      if (!target) { sys('Player not found.'); break; }
      addGems(target.profile, amt); sendMe(target); saveProfile(target.profile);
      sys(`Granted ${amt} gems to ${target.profile.name}.`);
      break;
    }
    case 'setrole': {
      if (roleRank(p.role) < ROLES.admin) { sys('No permission.'); break; }
      const target = findByName(parts[1]); const role = parts[2];
      if (!target || !(role in ROLES)) { sys('Usage: /setrole <name> <player|mod|admin>'); break; }
      target.profile.role = role; sendMe(target); saveProfile(target.profile);
      if (target.roomRef) broadcast(target.roomRef, { t: 'appearance', id: target.player.id, role });
      sys(`${target.profile.name} is now ${role}.`); send(target, { t: 'system', text: `You are now ${role}.` });
      break;
    }
    case 'broadcast': case 'sb': {
      if (roleRank(p.role) < ROLES.admin) { sys('No permission.'); break; }
      const msg = parts.slice(1).join(' ');
      for (const c of wss.clients) if (c.profile) send(c, { t: 'system', text: `[BROADCAST] ${msg}` });
      break;
    }
    // --- admin world editing ---
    case 'spawn': case 'fill': {
      if (roleRank(p.role) < ROLES.admin) { sys('No permission.'); break; }
      if (!room) break;
      const id = parseInt(parts[1], 10); const def = getItem(id);
      const r = Math.min(20, Math.max(1, parseInt(parts[2], 10) || 15));
      if (!def || def.kind !== 'block') { sys('Usage: /spawn <blockItemId> [radius]  (e.g. /spawn 13 15 for gold)'); break; }
      const px = Math.floor(ws.player.pos[0]), py = Math.floor(ws.player.pos[1]);
      const cells = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) cells.push([px + dx, py + dy, id]);
      const n = bulkSet(room, ws, cells, parts.includes('bg') ? 'bg' : 'fg');
      sys(`Spawned ${n}× ${def.name} in a ${r * 2 + 1}×${r * 2 + 1} grid.`);
      break;
    }
    case 'clear': case 'nuke': {
      if (roleRank(p.role) < ROLES.admin) { sys('No permission.'); break; }
      if (!room) break;
      const r = Math.min(20, Math.max(1, parseInt(parts[1], 10) || 10));
      const px = Math.floor(ws.player.pos[0]), py = Math.floor(ws.player.pos[1]);
      const cells = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) cells.push([px + dx, py + dy, 0]);
      const n = bulkSet(room, ws, cells, 'fg') + bulkSet(room, ws, cells, 'bg');
      sys(`Cleared ${n} blocks (radius ${r}).`);
      break;
    }
    case 'gemrain': case 'spawngems': {
      if (roleRank(p.role) < ROLES.admin) { sys('No permission.'); break; }
      if (!room) break;
      const count = Math.min(300, Math.max(1, parseInt(parts[1], 10) || 60));
      const r = Math.min(20, Math.max(2, parseInt(parts[2], 10) || 9));
      const px = ws.player.pos[0], py = ws.player.pos[1];
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, d = Math.random() * r;
        spawnDrop(room, 'gem', null, 1 + ((Math.random() * 5) | 0), px + Math.cos(a) * d, py - 0.8 + Math.sin(a) * d * 0.6);
      }
      sys(`💎 Rained ${count} gemstones around you!`);
      break;
    }
    case 'drop': {
      if (roleRank(p.role) < ROLES.admin) { sys('No permission.'); break; }
      if (!room) break;
      const id = parseInt(parts[1], 10);
      if (!getItem(id)) { sys('Usage: /drop <itemId> [count] [radius]  (e.g. /drop 38 200 20 = stacks of 200 across a 20-radius grid)'); break; }
      const per = Math.max(1, Math.min(200, parseInt(parts[2], 10) || 1));
      const r = Math.min(25, Math.max(0, isNaN(parseInt(parts[3], 10)) ? 5 : parseInt(parts[3], 10)));
      const px = Math.floor(ws.player.pos[0]), py = Math.floor(ws.player.pos[1]);
      const drops = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const x = px + dx, y = py + dy;
        if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) continue;
        drops.push(createDrop(room, 'item', id, per, x + 0.5, y + 0.5)); // one stack per tile
      }
      if (drops.length) broadcast(room, { t: 'drop_bulk', drops });
      sys(`Dropped ${getItem(id).name} ×${per} on ${drops.length} tiles in a ${r * 2 + 1}×${r * 2 + 1} grid.`);
      break;
    }
    default: sys(`Unknown command: /${cmd}`);
  }
}

// --- connection ----------------------------------------------------------
wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.roomRef = null;
  ws.profile = null;
  ws.player = { id: nextPlayerId++, pos: [0, 10], facing: 1, anim: null, held: 0 };
  ws.on('pong', () => { ws.isAlive = true; });
  console.log(`[conn] client connected${req && req.socket ? ' from ' + req.socket.remoteAddress : ''} (player #${ws.player.id})`);
  send(ws, { t: 'welcome', id: ws.player.id });

  ws.on('message', (data) => {
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m.t !== 'string') return;

    try {
    // auth gate
    if (m.t === 'login') {
      console.log(`[login] ${m.mode || 'auto'}: "${m.name}" -> world "${m.world}"`);
      // explicit register / login modes for clearer UX
      if (m.mode === 'register' && profileExists(m.name)) {
        send(ws, { t: 'auth', ok: false, error: 'That name is already taken — switch to Log In.' }); return;
      }
      if (m.mode === 'login' && !profileExists(m.name)) {
        send(ws, { t: 'auth', ok: false, error: 'No account with that name — Register first.' }); return;
      }
      const res = authenticate(m.name, m.password || '');
      if (!res.ok) { console.log('[login] rejected:', res.error); send(ws, { t: 'auth', ok: false, error: res.error }); return; }
      const low = res.profile.name.toLowerCase();
      if (bans.has(low) && Date.now() < bans.get(low)) { send(ws, { t: 'auth', ok: false, error: 'You are banned.' }); return; }
      ws.profile = res.profile;
      send(ws, { t: 'auth', ok: true });
      sendMe(ws);
      // Growtopia flow: don't auto-enter — the client shows the World Menu and
      // sends 'enter' when the player picks a world. (m.world still honoured.)
      if (m.world) enterWorld(ws, m.world);
      return;
    }
    if (!ws.profile) return; // must log in first

    switch (m.t) {
      case 'enter': enterWorld(ws, m.world); break;
      case 'exit': leaveRoom(ws); send(ws, { t: 'exited' }); break;
      case 'move': {
        if (!ws.roomRef) break;
        if (Array.isArray(m.pos) && m.pos.length === 2) ws.player.pos = m.pos.map(Number);
        ws.player.facing = m.facing < 0 ? -1 : 1;
        ws.player.anim = m.anim || null; ws.player.held = m.held | 0;
        broadcast(ws.roomRef, { t: 'move', id: ws.player.id, pos: ws.player.pos, facing: ws.player.facing, anim: ws.player.anim, held: ws.player.held }, ws);
        break;
      }
      case 'hit': handleHit(ws, m.x | 0, m.y | 0, m.layer); break;
      case 'break': handleBreak(ws, m.x | 0, m.y | 0, m.layer); break;
      case 'interact': handleInteract(ws, m.x | 0, m.y | 0); break;
      case 'doordata': handleDoorData(ws, m.x | 0, m.y | 0, m); break;
      case 'signdata': handleSignData(ws, m.x | 0, m.y | 0, m.text); break;
      case 'place': handlePlace(ws, m.x | 0, m.y | 0, m.item | 0, m.layer); break;
      case 'plant': handlePlant(ws, m.x | 0, m.y | 0, m.seed | 0); break;
      case 'harvest': handleHarvest(ws, m.id | 0); break;
      case 'buy': handleBuy(ws, m.item | 0, m.qty | 0); break;
      case 'drop': handleDrop(ws, m.item | 0, m.count | 0); break;
      case 'convert': handleConvert(ws, m.item | 0); break;
      case 'recycle': handleRecycle(ws, m.item | 0); break;
      case 'craft': handleCraft(ws, m.index | 0); break;
      case 'equip': handleEquip(ws, m.item === null ? null : (m.item | 0)); break;
      case 'chat': handleChat(ws, m.text); break;
    }
    } catch (err) {
      console.error(`[error] while handling "${m.t}":`, err);
      // Never leave the client hanging: surface the failure.
      if (!ws.profile) send(ws, { t: 'auth', ok: false, error: 'Server error: ' + err.message });
      else send(ws, { t: 'system', text: 'Server error: ' + err.message });
    }
  });

  ws.on('close', () => { if (ws.profile) saveProfile(ws.profile); leaveRoom(ws); });
  ws.on('error', (e) => { console.error('[ws error]', e && e.message); leaveRoom(ws); });
});

// --- ticks: drop pickup, growth, keepalive, autosave ---------------------
// player hitbox (matches client player.js) + drop cell half-size; pickup needs real contact
const P_HW = 0.31, P_H = 0.94, DROP_HALF = 0.5;
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    // drops: pickup on contact, despawn after 180s
    for (const [id, d] of room.drops) {
      if (now - d.born > 180000) { room.drops.delete(id); broadcast(room, { t: 'drop_despawn', id }); continue; }
      if (now - d.born < 400) continue; // brief grace so the dropper doesn't instantly grab
      // buried under a solid foreground block -> can't be collected (Growtopia)
      if (isSolid(room.world.get(Math.floor(d.x), Math.floor(d.y), 'fg'))) continue;
      // drop cell AABB (centered on its tile)
      const dL = d.x - DROP_HALF, dR = d.x + DROP_HALF, dT = d.y - DROP_HALF, dB = d.y + DROP_HALF;
      let picker = null, best = Infinity;
      for (const c of room.members) {
        if (c.player.ghost) continue; // ghosts can't pick things up
        const px = c.player.pos[0], py = c.player.pos[1]; // py = feet; body spans [py-P_H, py]
        // must actually touch: player hitbox overlaps the drop's cell
        if (px + P_HW <= dL || px - P_HW >= dR || py <= dT || py - P_H >= dB) continue;
        const dx = px - d.x, dy = (py - P_H * 0.5) - d.y;
        const dist = dx * dx + dy * dy;
        if (dist < best) { best = dist; picker = c; }
      }
      if (picker) {
        room.drops.delete(id);
        if (d.kind === 'gem') { addGems(picker.profile, d.count); }
        else { addItem(picker.profile, d.item, d.count); }
        broadcast(room, { t: 'drop_pickup', id, by: picker.player.id });
        sendMe(picker);
      }
    }
    // tree growth stage updates
    for (const t of room.world.trees) {
      const v = treeView(t);
      if (t._stage !== v.stage) { t._stage = v.stage; broadcast(room, { t: 'tree_update', ...v }); }
    }
    // cracks heal if nobody's been hitting the block (Growtopia: ~2s)
    for (const [key, cr] of room.cracks) {
      if (now - cr.last > CRACK_TTL) {
        room.cracks.delete(key);
        const [cx, cy, cl] = key.split(',');
        broadcast(room, { t: 'crack_reset', x: +cx, y: +cy, layer: cl });
      }
    }
  }
}, 300);

setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { ws.terminate(); continue; }
    ws.isAlive = false; try { ws.ping(); } catch {}
  }
}, 15000);

setInterval(() => { for (const room of rooms.values()) if (room.dirty) room.save(); }, 30000);

function shutdown() {
  console.log('\n[server] saving + shutting down...');
  for (const room of rooms.values()) room.save();
  for (const ws of wss.clients) if (ws.profile) saveProfile(ws.profile);
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

function makeServer() {
  const s = http.createServer(app);
  s.on('upgrade', handleUpgrade);
  return s;
}

function onFatalPort() {
  console.error(`\n[fatal] Port ${PORT} is already in use — another program (maybe a second copy of this server) is holding it.\n        Stop it, or start on another port:  PORT=3001 npm start\n`);
  process.exit(1);
}

// Primary: IPv4 on all interfaces (covers 127.0.0.1 AND your LAN IP).
const server4 = makeServer();
server4.on('error', (e) => { if (e.code === 'EADDRINUSE') onFatalPort(); else { console.error('[fatal] server error:', e); process.exit(1); } });
server4.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  CubicWorld → http://localhost:${PORT}\n  (admin code: ${ADMIN_CODE})\n`);
  // Some machines (VPN/firewall) silently drop IPv4 loopback. If so, Firefox
  // can't reach http://localhost — detect it and point to the IPv6 address.
  const probe = net.connect(PORT, '127.0.0.1');
  const t = setTimeout(() => { probe.destroy(); warnIPv6(); }, 1500);
  probe.on('connect', () => { clearTimeout(t); probe.end(); });
  probe.on('error', () => { clearTimeout(t); warnIPv6(); });
});
function warnIPv6() {
  console.log(`  ⚠  127.0.0.1 (IPv4 loopback) looks blocked on this machine — likely a VPN\n     (Cloudflare WARP / Tailscale) or firewall. If http://localhost:${PORT} won't\n     connect (common in Firefox), open this instead:  →  http://[::1]:${PORT}\n`);
}

// Secondary: IPv6 loopback (::1), best-effort so localhost-as-::1 clients work.
const server6 = makeServer();
server6.on('error', (e) => { if (e.code !== 'EADDRINUSE') console.error('[warn] IPv6 listener:', e.message); });
try { server6.listen(PORT, '::1'); } catch { /* ignore */ }
