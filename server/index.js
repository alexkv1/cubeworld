// CubicWorld game server. Static host + authoritative realtime WebSocket game:
// accounts, named worlds (rooms), block edits with permissions, breaking +
// drops, planting / growing / splicing, a shop, crafting, cosmetics, chat with
// moderation roles, and persistent worlds + player profiles.

import { dropChance, harvest, gemDrop, SEED_CHANCE } from '../shared/rewards.js';
import { oldSeedsOnGround } from './oldseeds.js';
import express from 'express';
import { WebSocketServer } from 'ws';
import crypto from 'crypto';
import http from 'http';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';

import { World } from './world.js';
import { OPEN } from './openworld.js';
import { makeOpenRoom } from './openroom.js';
import { Drops } from './drops.js';
import { wearNew,
  register, loadProfile, passwordMatches, passwordProblem, setPassword, BusyError,
  createSession, sessionValid, endSession, safeName, save, addItem, removeItem, hasItem,
  addGems, spendGems, roleRank, ROLES, canHold, slotsOf,
  knownName, newGuest, claim, accountProblem, renewSession, forgetOldGuests,
} from './profiles.js';
import { countryName } from './geo/country.js';
import { lockAt, allowedAt, barredFrom, wallsFor, lockArea, lockInWay, nearDoor, LOCK_GAP } from '../shared/access.js';
import { START, safeArea, isSafe, inLobby, NO_LOCKS } from './start.js';
import { WORLDS_DIR, DATA_DIR, readJson, isSaved, setAside, writeFileSoon, writeAllNow } from './storage.js';
import { isGuest } from '../shared/guests.js';
import { getBan, getMute, ban, unban, mute, unmute, closeNetwork, newAccountsBlocked } from './moderation.js';
import { createMotion, resetMotion, checkMove, canReach, bodyCollides, bodyOverlapsTile, REACH, HALF_W, BODY_H, knock, blow, idle } from './movement.js';
import { ConnectionLimits, KeyedLimiter } from './limits.js';
import { getBlockDef, isUnbreakable, blockSpecial, isSolid, isOre } from '../shared/blocks.js';
import { recycleValue } from '../shared/economy.js';
import { makeFeatures } from './features/index.js';
import { THINGS } from './features/bases.js';
import { OWNED } from './features/blocks.js';
const CRACK_TTL = 2000; // a crack resets if nobody hits the block for 2s (Growtopia)
function playerPower(ws) { const t = ws.profile && ws.profile.equipped && ws.profile.equipped.tool; const d = t && getItem(t); return d && d.power ? d.power : 1; }
import {
  getItem, seedIdFor, blockIdOfSeed, isSeedId, SHOP_PRICE,
  PACK_BY_ID, ITEMS, ALL_COSMETICS, PETS, petWeight, seedGrowSeconds, LOCK_UPGRADE, LOCK_DOWNGRADE, hitPower,
  canTake, maxStack, itemName,
} from '../shared/items.js';
import { spliceResult, CRAFTING } from '../shared/recipes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PRODUCTION = process.env.NODE_ENV === 'production';
// Behind a reverse proxy the player's address comes from X-Forwarded-For. Only
// turn this on when a proxy is really there, or anyone can fake their address.
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 300;
const MAX_PER_WORLD = Number(process.env.MAX_PER_WORLD) || 60;
const MAX_CONN_PER_IP = Number(process.env.MAX_CONN_PER_IP) || 12;
const REGISTER_PER_HOUR = Number(process.env.REGISTER_PER_HOUR) || 10;
const NEW_WORLDS_PER_HOUR = Number(process.env.NEW_WORLDS_PER_HOUR) || 10;

// Typing `/admin <code>` in chat makes a player admin. Without a decent code in
// the environment, a new one is made up at every start and shown in this log.
const ADMIN_CODE = (process.env.ADMIN_CODE || '').length >= 12 ? process.env.ADMIN_CODE : crypto.randomBytes(9).toString('base64url');
const ADMIN_CODE_IS_RANDOM = ADMIN_CODE !== process.env.ADMIN_CODE;

// --- HTTP ----------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; form-action 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'");
  next();
});
const VERSION = process.env.VERSION || 'dev';
app.get('/healthz', (req, res) => res.json({ ok: true, version: VERSION, players: online.size, worlds: rooms.size }));
app.use(express.static(path.join(ROOT, 'public')));
app.use('/shared', express.static(path.join(ROOT, 'shared')));

// --- rooms + persistence -------------------------------------------------
/** @type {Map<string, Room>} */
const rooms = new Map();
let nextPlayerId = 1;
/** Signed-in players: lower-case name -> connection. One connection per account. */
const online = new Map();

const NICKNAMES = new Set(['WILDERNESS', 'THEWILDERNESS']); // of the Open World, as players call it
function sanitizeWorldName(raw) {
  const n = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);
  return !n || (NICKNAMES.has(n) && !isSaved(worldFile(n))) ? OPEN : n;
}
// Nobody has ever changed anything in this world, and nobody is in it.
const isUnused = (name) => name !== START && name !== OPEN && !rooms.has(name) && !isSaved(worldFile(name));
function worldFile(name) { return path.join(WORLDS_DIR, name + '.json'); }

function loadOrCreateWorld(name) {
  const file = worldFile(name);
  const saved = readJson(file); // a damaged file is set aside, not overwritten
  if (!saved) return { world: new World(name), drops: [] };
  try { return { world: World.deserialize(saved), drops: Array.isArray(saved.drops) ? oldSeedsOnGround(saved.drops) : [] }; }
  catch (e) {
    setAside(file, e.message);
    return { world: new World(name), drops: [] };
  }
}

// The Open World has its own kind of room, see openroom.js.
class Room {
  constructor({ world, drops }) {
    this.world = world;
    this.members = new Set();
    this.drops = new Drops();   // dropId -> { id, kind, item, count, x, y, z, born }
    this.nextDropId = 1;
    this.cracks = new Map();    // "x,y,layer" -> { blockId, hits, needed, last } (shared break progress)
    this.dirty = false;
    this.saveTimer = null;
    for (const d of drops) this.drops.set(this.nextDropId, { ...d, id: this.nextDropId++ });
  }
  save() {
    if (this.founder) { newWorlds.take(this.founder); this.founder = null; } // see enterWorld
    try {
      writeFileSoon(worldFile(this.world.name), JSON.stringify({ ...this.world.serialize(), drops: [...this.drops.values()] }));
      this.dirty = false;
    } catch (e) { console.error('save world', this.world.name, e.message); }
    // keep inventories in step with the world, so a crash can't duplicate items
    for (const c of this.members) if (c.profile) save(c.profile);
  }
  markDirty() {
    this.dirty = true;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; if (this.dirty) this.save(); }, 4000);
  }
  // Who hears a message, who is around x, and groups of [players, who sees them move].
  audience() { return this.members; }
  nearby() { return this.members; }
  crowds() { return [[this.members, this.members]]; }
  place() {}
  tick() {}
}

function getRoom(name) {
  let room = rooms.get(name);
  if (!room) { room = name === OPEN ? new OpenRoom() : new Room(loadOrCreateWorld(name)); rooms.set(name, room); console.log(`[world] loaded ${name}`); }
  return room;
}

// --- WebSocket + protocol ------------------------------------------------
// noServer mode so we can share one WebSocketServer across BOTH an IPv4 and an
// IPv6 HTTP listener (some systems bind `localhost` IPv6-only, which makes
// Firefox — which resolves localhost to 127.0.0.1 — unable to connect).
// perMessageDeflate OFF: payloads are tiny and it can hang some browsers.
const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 4096 });
const connectionsByIp = new Map();
const connectLimit = new KeyedLimiter(MAX_CONN_PER_IP / 20, MAX_CONN_PER_IP * 4); // coming back again and again would get around every other limit
const newWorlds = new KeyedLimiter(NEW_WORLDS_PER_HOUR / 3600, NEW_WORLDS_PER_HOUR * 3); // each one takes disk space for good
function clientIp(req) {
  let ip = req.socket.remoteAddress || '';
  // the last entry is the one our own proxy added; earlier ones can be made up
  if (TRUST_PROXY && req.headers['x-forwarded-for']) ip = String(req.headers['x-forwarded-for']).split(',').pop().trim();
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  return net.isIPv6(ip) && ip !== '::1' ? ip.split(':').slice(0, 4).join(':') : ip; // one IPv6 home = one /64
}
// Browsers say which site a connection comes from. Other sites may not use our visitors to
// connect to the game. Programs without an Origin are not browsers and are let in.
function sameSite(req) {
  const { origin, host } = req.headers;
  if (origin === undefined) return true;
  try { return new URL(origin).host === new URL(`http://${host}`).host || new URL(origin).host === host; } catch { return false; }
}
function handleUpgrade(req, socket, head) {
  socket.on('error', () => {});
  if (!sameSite(req)) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
  if ((connectionsByIp.get(clientIp(req)) || 0) >= MAX_CONN_PER_IP || !connectLimit.take(clientIp(req))) { socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n'); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
}
// A client that stops reading would otherwise pile up messages in our memory.
const MAX_BACKLOG = 2 * 1024 * 1024;
function sendRaw(ws, data) {
  if (ws.readyState !== ws.OPEN) return;
  if (ws.bufferedAmount > MAX_BACKLOG) { ws.terminate(); return; }
  hold(ws._socket);
  ws.send(data);
}
// All that a player gets at one moment goes out in one write instead of one for each
// message. Those writes are most of the work the server does.
const held = new Set();
function hold(socket) {
  if (held.has(socket)) return;
  if (!held.size) setImmediate(letGo);
  socket.cork(); held.add(socket);
}
function letGo() { for (const socket of held) socket.uncork(); held.clear(); }
function send(ws, obj) { sendRaw(ws, JSON.stringify(obj)); }
// `at`: the player or x where it happens. Only the Open World needs it, for
// messages that don't hold an x or a player's id themselves.
function broadcast(room, obj, except = null, at = null) {
  const data = JSON.stringify(obj);
  for (const c of room.audience(obj, at)) if (c !== except) sendRaw(c, data);
}
function sys(ws, text) { send(ws, { t: 'system', text }); }
// Guests can't own anything or give things away (see shared/guests.js). True if this
// player is one; they are then asked to make an account. `why` ends "Create an account to…".
function needsAccount(ws, why) {
  if (!isGuest(ws.profile.name)) return false;
  const now = Date.now();
  if (now - (ws.askedAccountAt || 0) > 1500) { ws.askedAccountAt = now; send(ws, { t: 'needaccount', why }); }
  return true;
}
// For refusals that a held mouse button would repeat many times a second.
function notice(ws, text) {
  const now = Date.now();
  if (ws.lastNotice === text && now - ws.lastNoticeAt < 1500) return;
  ws.lastNotice = text; ws.lastNoticeAt = now;
  sys(ws, text);
}
// A player is stored together with the place they are in, once the present message is dealt
// with. Otherwise a crash could leave a lock in a backpack and in the world as well.
const unsavedPlayers = new Set();
function saveProfile(profile) {
  const ws = findByName(profile.name);
  if (!ws || ws.profile !== profile || !ws.roomRef) { save(profile); return; }
  if (!unsavedPlayers.size) setImmediate(savePlayers);
  unsavedPlayers.add(ws);
}
function savePlayers() {
  const all = [...unsavedPlayers]; unsavedPlayers.clear();
  for (const room of rooms.values()) {
    const here = all.filter((ws) => ws.roomRef === room);
    if (!here.length) continue;
    if (room.world.open) room.storeAll([], here); else if (room.dirty) room.save();
  }
  for (const ws of all) if (ws.profile) save(ws.profile);
}
function findByName(name) { return online.get(String(name || '').toLowerCase()) || null; }
// The one true copy of a profile: the live one when online, else from disk.
function findProfile(name) { const c = findByName(name); return c ? c.profile : loadProfile(name); }

function treeView(t) {
  const now = Date.now();
  const progress = Math.max(0, Math.min(1, (now - t.planted) / (t.growSeconds * 1000)));
  const stage = progress >= 1 ? 3 : progress > 0.66 ? 2 : progress > 0.33 ? 1 : 0;
  return { id: t.id, blockId: t.blockId, x: t.x, y: t.y, stage, progress, left: Math.max(0, Math.ceil(t.growSeconds - (now - t.planted) / 1000)) };
}
function playerSnapshot(ws) {
  const p = ws.player;
  return { id: p.id, name: ws.profile.name, role: ws.profile.role, pos: p.pos, facing: p.facing, equipped: ws.profile.equipped, held: p.held, ghost: !!p.ghost, spell: features.spell(ws), aura: features.aura(ws) };
}
function sendMe(ws) {
  const p = ws.profile, goal = features.goal(ws); // first: a finished goal pays gems
  send(ws, { t: 'me', goal, profile: { name: p.name, role: p.role, gems: p.gems, xp: p.xp || 0, level: levelFor(p.xp || 0), inventory: p.inventory, equipped: p.equipped, slots: slotsOf(p), tokens: p.tokens || 0 } });
  if (!ws.sentBook) { ws.sentBook = true; send(ws, { t: 'grown', ids: p.grown || [] }); }
  // anything taken off or lost shows on everyone else's screen too
  const look = JSON.stringify(p.equipped);
  if (look !== ws.shownLook) {
    ws.shownLook = look;
    if (ws.roomRef) broadcast(ws.roomRef, { t: 'appearance', id: ws.player.id, equipped: p.equipped }, ws);
  }
}
function levelFor(xp) { return Math.floor(Math.sqrt(xp / 40)) + 1; }
function gainXp(ws, n) {
  const p = ws.profile;
  const before = levelFor(p.xp || 0);
  p.xp = (p.xp || 0) + n;
  const after = levelFor(p.xp);
  if (after > before) features.grown(ws, before, after);
}

// --- permissions ---------------------------------------------------------
function isStaff(profile) { return roleRank(profile.role) >= ROLES.mod; }
// Staff may change things everywhere, but the lobby only as a ghost, so that nobody
// breaks it by accident. Without /ghost they are players like all others there.
function staffAt(ws, x, y) { return isStaff(ws.profile) && (!!ws.player.ghost || !inLobby(ws.roomRef.world, x, y)); }
// Can this player build/break at a specific tile? Area locks override the world.
function canBuildAt(ws, x, y) {
  const w = ws.roomRef.world, p = ws.profile;
  if (staffAt(ws, x, y)) return true;
  if (isSafe(w, x, y) || barredAt(ws, x, y)) return false;
  const L = lockAt(w.locks, x, y);
  if (L) {
    if (L.owner === p.name || L.isPublic || (L.access || []).includes(p.name)) return true;
    const empty = !w.get(x, y, 'fg') && !w.get(x, y, 'bg') && !w.trees.some((t) => t.x === x && t.y === y);
    if (!(L.air && empty)) return false; // a lock can leave its empty space to the world's own rules
  }
  if (!w.owner) return true;
  if (w.owner === p.name) return true;
  if (w.access.includes(p.name)) return true;
  return w.isPublic;
}

function lockedText(ws, x, y) {
  const w = ws.roomRef.world, [px, py] = ws.player.pos;
  if (isStaff(ws.profile) && inLobby(w, x, y)) return 'The lobby can only be changed in ghost mode. Type /ghost to turn it on.';
  if (!inLobby(w, x, y)) return isSafe(w, x, y) ? 'The area around the door stays as it is. Walk a little further to build.' : 'This area is locked.';
  if (!inLobby(w, Math.floor(px), Math.floor(py - 0.5))) return 'The lobby can’t be changed. Dig and build on this side of its edge.';
  if (py > w.surfaceAt(Math.floor(px)) + 2) return 'The lobby can’t be changed. If you can’t get out, choose Respawn in the menu.';
  const right = px >= w.spawn.x, far = Math.ceil(right ? w.lobby.x1 + 1 - px : px - w.lobby.x0);
  return `The lobby can’t be changed. Walk ${far} block${far === 1 ? '' : 's'} ${right ? 'right' : 'left'} to dig and build.`;
}
// A base from before there was a lobby may reach into it. Its owner can still
// take back what was built there, but not dig up the land.
const ownInLobby = (ws, x, y) => inLobby(ws.roomRef.world, x, y) && lockAt(ws.roomRef.world.locks, x, y)?.owner === ws.profile.name;

// --- position + reach ----------------------------------------------------
const inReach = (ws, x, y) => canReach(ws.player, x, y) && !barredAt(ws, x, y);
// Is this tile in an area whose owner has blacklisted the player?
function barredAt(ws, x, y) {
  const L = lockAt(ws.roomRef.world.locks, x, y);
  return !!L && barredFrom(L, ws.profile.name) && !isStaff(ws.profile);
}
// Move a player from the server side. The client confirms by echoing `n`; until
// then its position updates still describe the old place and are ignored.
function teleport(ws, pos, options) {
  ws.player.pos = pos; ws.player.moved = true;
  if (ws.roomRef) ws.roomRef.place(ws);
  resetMotion(ws.player.motion, pos, options);
  send(ws, { t: 'teleport', pos, n: ws.player.motion.n });
}

// --- world entry ---------------------------------------------------------
function leaveRoom(ws) {
  const room = ws.roomRef;
  if (!room) return;
  features.left(ws);
  if (room.dirty) room.save(); // together with this player: a crash can't copy what they just dropped
  ws.roomRef = null;
  room.members.delete(ws);
  if (room.world.open) room.leave(ws); else broadcast(room, { t: 'leave', id: ws.player.id });
  if (room.members.size === 0) {
    if (room.dirty || room.drops.size || room.world.open) room.save();
    clearTimeout(room.saveTimer);
    rooms.delete(room.world.name);
    console.log(`[world] unloaded ${room.world.name}`);
  }
}

function refuseEntry(ws, reason, details = {}) {
  if (ws.roomRef) sys(ws, reason);
  else send(ws, { t: 'exited', reason, ...details }); // puts the World Menu back up
}

function enterWorld(ws, rawWorld, { atSpawn = false } = {}) {
  const name = sanitizeWorldName(rawWorld);
  if (ws.roomRef && ws.roomRef.world.name === name) return;
  if (rooms.has(name) && rooms.get(name).members.size >= (name === OPEN ? MAX_PLAYERS : MAX_PER_WORLD) && !isStaff(ws.profile)) { refuseEntry(ws, `${name} is full right now. Try again in a moment.`, { full: true, world: name }); return; }
  const fresh = isUnused(name);
  if (fresh && newWorlds.empty(ws.ip) && !isStaff(ws.profile)) { refuseEntry(ws, 'You have started a lot of new worlds. Go back to one of them, or try again in a few minutes.'); return; }
  const room = getRoom(name); if (fresh) room.founder = ws.ip; // counts once something in it is saved
  const no = features.refuseEntry(ws, name, room.world);
  if (no) { if (!room.members.size) rooms.delete(name); refuseEntry(ws, no); return; }
  leaveRoom(ws);
  ws.roomRef = room;
  const spawn = room.world.spawn;
  if (room.world.open) { if (atSpawn) delete ws.profile.openAt; enterOpenWorld(ws, room); return; }
  ws.player.pos = [spawn.x, spawn.y];
  ws.player.facing = 1; ws.player.moved = false; ws.player.arrivedAt = null;
  resetMotion(ws.player.motion, ws.player.pos);
  ws.player.motion.checkpoints = [];

  const others = [];
  for (const c of room.members) others.push(playerSnapshot(c));
  room.members.add(ws);

  const { tiles, meta, ...shown } = room.world.serialize(); // those two hold private data
  send(ws, {
    t: 'init', fresh,
    id: ws.player.id,
    n: ws.player.motion.n,
    world: { ...shown, ...features.initFields(room) },
    spawn, safe: isStaff(ws.profile) ? null : safeArea(room.world),
    players: others,
    drops: [...room.drops.values()],
    trees: room.world.trees.map(treeView),
    locks: room.world.locks,
    population: room.members.size,
  });
  broadcast(room, { t: 'join', ...playerSnapshot(ws) }, ws);
  console.log(`[join] ${ws.profile.name} -> ${name} (pop ${room.members.size})`);
  features.entered(ws);
}

// Back to where the player left it, or to the Main Door. The columns follow the
// 'init' message, as they will whenever the player moves on.
function enterOpenWorld(ws, room) {
  const w = room.world, spawn = w.spawn, last = ws.profile.openAt, pl = ws.player;
  let resumed = false; pl.pos = [spawn.x, spawn.y];
  if (Array.isArray(last) && last.every(Number.isFinite) && w.inBounds(...last)) {
    room.load(last[0]);
    // somebody may have built there since: look for room above
    for (let up = 0; up < 12; up++) if (!bodyCollides(w, last[0], last[1] - up, { canPass: (x, y) => hasAccess(ws, x, y), walls: w.locks.filter((l) => barredFrom(l, ws.profile.name)) })) { pl.pos = [last[0], last[1] - up]; resumed = true; break; }
  }
  pl.facing = 1; pl.moved = false; pl.arrivedAt = null;
  resetMotion(pl.motion, pl.pos);
  pl.motion.checkpoints = [];
  room.members.add(ws);
  send(ws, {
    t: 'init', fresh: false, id: pl.id, n: pl.motion.n,
    world: { name: w.name, open: true, lobby: w.lobby, boards: w.boards, now: Date.now(), noLocks: isStaff(ws.profile) ? 0 : NO_LOCKS, minX: w.minX, maxX: w.maxX, h: w.h, owner: null, access: [], isPublic: true, signs: {}, doors: {}, ...features.initFields(room), tiles: {} },
    spawn, at: pl.pos, resumed, safe: safeArea(w),
    players: [], drops: [], trees: [], locks: [], population: room.members.size,
  });
  room.enter(ws);
  console.log(`[join] ${ws.profile.name} -> the wilderness (pop ${room.members.size})`);
  features.entered(ws);
}

// --- block actions (2D: x, y + fg/bg layer) ------------------------------
const MAX_STACK = 200; // Growtopia: a dropped stack holds up to 200
function removeDrop(room, id) { const d = room.drops.get(id); if (d && room.drops.delete(id)) broadcast(room, { t: 'drop_despawn', id }, null, d.x); }
const dear = (d) => d.kind === 'item' && (getItem(d.item)?.kind !== 'block' ? !isSeedId(d.item) : !!blockSpecial(d.item));
function createDrop(room, kind, item, count, x, y, born = Date.now()) {
  const id = room.nextDropId++;
  const drop = { id, kind, item, count, x, y, born };
  room.drops.set(id, drop);
  return drop;
}
// find a same-item stack on this tile that still has room
function dropStackAt(room, item, tx, ty) {
  for (const d of room.drops.on(tx, ty)) if (d.kind === 'item' && d.item === item && d.count < MAX_STACK) return d;
  return null;
}
// What drops stays where it is until somebody picks it up, in the air too, in every world alike.
// Where very much lies already it joins a pile of the same nearby, of any size; nothing is ever
// thrown away. Locks and machines stay on their own tile, so they can't end up with somebody else.
function joinPile(room, kind, item, count, x, y, born) {
  if (!room.drops.crowded(x)) return false;
  const d = room.drops.nearest(kind, item, x, y);
  if (!d || (dear(d) && (Math.floor(d.x) !== Math.floor(x) || Math.floor(d.y) !== Math.floor(y)))) return false;
  addToPile(room, d, count, born); return true;
}
function addToPile(room, d, count, born) {
  d.count += count; d.born = Math.max(d.born, (born ?? Date.now()) - 400); // can be picked up at once
  broadcast(room, { t: 'drop_update', id: d.id, count: d.count }, null, d.x);
}
function spawnDrop(room, kind, item, count, x, y, born) {
  const tx = Math.floor(x), ty = Math.floor(y);
  const show = (d) => broadcast(room, { t: 'drop_spawn', e: d });
  if (kind === 'gem') {
    // gems all merge into one pile per tile (Growtopia: pile colour/size by amount)
    for (const d of room.drops.on(tx, ty)) {
      if (d.kind === 'gem') { addToPile(room, d, count, born); return; }
    }
    if (!joinPile(room, 'gem', null, count, x, y, born)) show(createDrop(room, 'gem', null, count, tx + 0.5, ty + 0.5, born));
    return;
  }
  if (kind !== 'item') { show(createDrop(room, kind, item, count, x, y, born)); return; }
  // items stack per tile (max 200 each); overflow makes another stack
  const existing = dropStackAt(room, item, tx, ty);
  if (existing) {
    const add = Math.min(MAX_STACK - existing.count, count); count -= add; addToPile(room, existing, add, born);
  }
  while (count > 0) {
    if (joinPile(room, 'item', item, count, x, y, born)) return;
    const n = Math.min(MAX_STACK, count); count -= n; show(createDrop(room, 'item', item, n, tx + 0.5, ty + 0.5, born));
  }
}

// never overwrite/destroy these via mass edits
function protectedBlock(cur) { return isUnbreakable(cur) || ['maindoor', 'worldlock', 'lock'].includes(blockSpecial(cur)); }
// Apply many block edits at once and broadcast them as a single bulk message.
function bulkSet(room, ws, cells, layer) {
  const w = room.world, changed = [];
  for (const [x, y, type] of cells) {
    if (!w.inBounds(x, y)) continue;
    if (protectedBlock(w.get(x, y, layer)) || (layer === 'fg' && w.tiles[`${x},${y}`] && w.tiles[`${x},${y}`].k !== 'laid')) continue;
    if (layer === 'fg') delete w.tiles[`${x},${y}`];
    w.set(x, y, type, layer);
    changed.push([x, y, type]);
  }
  if (changed.length) { broadcast(room, { t: 'blockbulk', layer, cells: changed, by: ws.player.id }); room.markDirty(); }
  return changed.length;
}

// Can this player break the block at x,y? (unbreakable / world lock / area lock / access)
function canBreakAt(ws, x, y, layer, cur) {
  const w = ws.roomRef.world; const ghost = !!ws.player.ghost;
  if (layer === 'fg' && isUnbreakable(cur) && !(ghost && roleRank(ws.profile.role) >= ROLES.admin)) return { ok: false, msg: 'That block is unbreakable.' };
  const special = layer === 'fg' ? blockSpecial(cur) : null;
  if (special === 'worldlock') {
    if (w.owner && w.owner !== ws.profile.name && !isStaff(ws.profile)) return { ok: false, msg: `World locked by ${w.owner}.` };
    return { ok: true };
  }
  if (special === 'lock') {
    const L = w.locks.find((l) => l.x === x && l.y === y);
    if (L && L.owner !== ws.profile.name && !staffAt(ws, x, y)) return { ok: false, msg: `Only ${L.owner} can remove this lock.` };
    const full = w.open && L && features.bases.full(w, L);
    if (full) return { ok: false, msg: full };
    if (L) return { ok: true }; // one without an owner, such as the example in the lobby, is a block like any other
  }
  if (!canBuildAt(ws, x, y) && !(ownInLobby(ws, x, y) && w.isBuilt(x, y, layer))) return { ok: false, msg: lockedText(ws, x, y) };
  const full = layer === 'fg' && features.holds(w, x, y);
  if (full) return { ok: false, msg: full };
  return { ok: true };
}

// Flowers fall with the ground under them, vines with what they hang from.
function dropClinging(room, x, y) {
  const w = room.world;
  if (w.get(x, y, 'fg') && w.get(x, y, 'bg')) return;
  for (const way of [1, -1]) for (const layer of ['fg', 'bg']) for (let ty = y - way; w.inBounds(x, ty) && isSafe(w, x, ty) === isSafe(w, x, y) && (getBlockDef(w.get(x, ty, layer)) || {}).clings === way; ty -= way) {
    w.set(x, ty, 0, layer); room.cracks.delete(`${x},${ty},${layer}`); broadcast(room, { t: 'block', x, y: ty, type: 0, layer, by: 0 });
  }
}

// Actually remove a block (after its cracks complete) + drops.
function applyBreak(ws, x, y, layer) {
  const room = ws.roomRef; const w = room.world; const ghost = !!ws.player.ghost;
  const cur = w.get(x, y, layer); if (cur === 0) return;
  const special = layer === 'fg' ? blockSpecial(cur) : null;
  if (special === 'worldlock') {
    features.released(w.owner, w.name);
    w.owner = null; w.access = []; w.isPublic = true;
    broadcast(room, { t: 'ownership', owner: null, access: [], isPublic: true });
    broadcast(room, { t: 'system', text: `${ws.profile.name} removed the World Lock. The world is open!` });
  } else if (special === 'lock') {
    const i = w.locks.findIndex((L) => L.x === x && L.y === y);
    if (i >= 0) { const L = w.locks[i]; w.locks.splice(i, 1); if (w.open) features.bases.remove(L); broadcast(room, { t: 'lock_remove', id: L.id }, null, x); broadcast(room, { t: 'system', text: `${ws.profile.name} removed a ${getItem(cur).name}.` }, null, x); }
  }
  // clean up per-tile metadata
  const mk = `${x},${y}`;
  if (w.doors && w.doors[mk]) delete w.doors[mk];
  if (w.signs && w.signs[mk]) delete w.signs[mk];

  const laid = w.tiles[mk]?.k === 'laid';
  const tree = w.open && !ghost && w.standsIn([x, y, cur]) === layer ? w.treeAbove(x, y) : null;
  w.set(x, y, 0, layer, ghost);
  room.cracks.delete(`${x},${y},${layer}`);
  broadcast(room, { t: 'block', x, y, type: 0, layer, by: ws.player.id });
  if (layer === 'fg') features.broken(ws, x, y, cur);
  dropClinging(room, x, y);
  room.markDirty();
  gainXp(ws, 1); features.track(ws, 'break'); if (isOre(cur)) features.track(ws, 'ore');

  if (tree) { // a trunk is cut: the rest of the tree comes down with it
    const got = {};
    for (const [tx, ty, id, at] of tree) {
      if (!canBuildAt(ws, tx, ty)) continue; // it reaches over somebody's base
      w.set(tx, ty, 0, at); broadcast(room, { t: 'block', x: tx, y: ty, type: 0, layer: at, by: ws.player.id, quiet: true }); dropClinging(room, tx, ty);
      const item = Math.random() < (id === cur ? dropChance(id) : 0.04) ? id : id !== cur && Math.random() < 0.03 ? seedIdFor(id) : 0;
      if (item) got[item] = (got[item] || 0) + 1;
    }
    for (const id in got) spawnDrop(room, 'item', Number(id), got[id], x + 0.2 + Math.random() * 0.6, y + 0.45);
  }

  // Drops (Growtopia-style): independent rolls, so a break may yield the block,
  // a seed, gems, nothing, or any combination.
  const def = getBlockDef(cur);
  const cx = x + 0.5, cy = y + 0.45;
  const R = Math.random;
  if (isUnbreakable(cur)) {
    /* bedrock broken via ghost — drops nothing */
  } else if (special === 'treasure') {
    features.treasure(ws, x, y);
  } else if (special && !def.growable) {
    spawnDrop(room, 'item', cur, 1, cx, cy); // locks and machines always return to you
  } else {
    if (R() < dropChance(cur)) spawnDrop(room, 'item', cur, 1, cx, cy);                                      // the block
    if (layer === 'fg' && def.growable && R() < SEED_CHANCE) spawnDrop(room, 'item', seedIdFor(cur), 1, cx + 0.25, cy); // a seed
    const { chance, gems: [least, most] } = gemDrop(cur, laid);
    if (layer === 'fg' && R() < chance) spawnDrop(room, 'gem', null, least + Math.floor(R() * (most - least + 1)), cx - 0.1, cy); // more from rarer blocks
  }
}

// A single click sent as 'break': punching the Main Door leaves the world.
// (Blocks only ever break through handleHit, one punch at a time.)
function handleBreak(ws, x, y) {
  const room = ws.roomRef; if (!room) return;
  if (inReach(ws, x, y) && blockSpecial(room.world.get(x, y, 'fg')) === 'maindoor') { leaveRoom(ws); send(ws, { t: 'exited' }); }
}

// A held punch: shared, server-authoritative crack. Everyone's hits add up and
// the crack decays after CRACK_TTL of no hits (co-op mining, Growtopia-style).
// Hitting a tree that still grows takes it out in the end, for a spot that is
// taken by the wrong one. It gives nothing: a seed back would make waiting pointless.
const UPROOT_HITS = 12;
function uproot(ws, tree) {
  const room = ws.roomRef, w = room.world, { x, y } = tree;
  if (Date.now() - tree.planted >= tree.growSeconds * 1000) return; // ripe: that takes a click
  if (!canBuildAt(ws, x, y) && !ownInLobby(ws, x, y)) { notice(ws, lockedText(ws, x, y)); return; }
  const planter = tree.by && (!isGuest(tree.by) || findByName(tree.by)) ? tree.by : null; // a guest's name is gone once they leave or make an account
  if (planter && planter !== ws.profile.name && !isStaff(ws.profile) && !lockAt(w.locks, x, y) && w.owner !== ws.profile.name) { notice(ws, `${planter} planted this tree. Leave it to grow.`); return; }
  const key = `${x},${y},fg`, cr = room.cracks.get(key) || { blockId: -tree.id, hits: 0, needed: UPROOT_HITS };
  cr.hits++; cr.last = Date.now(); room.cracks.set(key, cr);
  if (cr.hits < UPROOT_HITS) { broadcast(room, { t: 'crack', x, y, layer: 'fg', hits: cr.hits, needed: cr.needed, by: ws.player.id }); return; }
  room.cracks.delete(key); w.trees.splice(w.trees.indexOf(tree), 1); features.garden.gone(ws, tree); room.markDirty();
  broadcast(room, { t: 'crack_reset', x, y, layer: 'fg' }); broadcast(room, { t: 'tree_remove', id: tree.id }, null, x);
}

function handleHit(ws, x, y, layer) {
  const room = ws.roomRef; if (!room) return;
  layer = layer === 'bg' ? 'bg' : 'fg';
  const w = room.world;
  if (!inReach(ws, x, y)) return;
  const cur = w.get(x, y, layer), tree = layer === 'fg' && w.trees.find((t) => t.x === x && t.y === y);
  if (tree) return uproot(ws, tree);
  if (cur === 0 || (layer === 'bg' && w.open && w.isEarth(x, y))) return;
  if (layer === 'fg' && blockSpecial(cur) === 'maindoor') return; // exit is a click, not a punch
  // dice, weather machines and the like react once per punch, not to a held button
  const at = `${x},${y}`, last = ws.lastHit, nowMs = Date.now();
  if (layer === 'fg' && (!last || last.at !== at || nowMs - last.t > 700)) features.punched(ws, x, y, cur);
  ws.lastHit = { at, t: nowMs };
  const chk = canBreakAt(ws, x, y, layer, cur);
  if (!chk.ok) { notice(ws, chk.msg); return; }
  const ghost = !!ws.player.ghost;
  const hp = Math.max(1, getBlockDef(cur).hardness);
  const needed = layer === 'bg' ? Math.max(1, Math.ceil(hp * 0.5)) : hp;
  const dmg = ghost ? needed : hitPower(cur, playerPower(ws), needed, layer === 'bg' ? 2 : 1);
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
  if (!w.inBounds(x, y) || !inReach(ws, x, y)) return;
  const under = w.get(x, y, layer);
  if (under === item || (under !== 0 && !(layer === 'bg' && w.open && w.isEarth(x, y)))) return; // occupied
  if (layer === 'bg' && blockSpecial(item)) { notice(ws, `${def.name} can't go in the background.`); return; }
  if (layer === 'fg') {
    if (w.trees.some((t) => t.x === x && t.y === y)) { notice(ws, 'A tree is growing there.'); return; }
    if (isSolid(item)) {
      if (x === Math.floor(w.spawn.x) && y < w.spawn.y && y >= w.spawn.y - 2) { notice(ws, 'Keep the space above the Main Door clear.'); return; }
      for (const c of room.nearby(x)) if (!c.player.ghost && bodyOverlapsTile(c.player.pos, x, y)) { if (c !== ws) notice(ws, 'Someone is standing there.'); return; }
    }
  }

  const special = layer === 'fg' ? blockSpecial(item) : null;
  if ((special === 'worldlock' || special === 'lock') && needsAccount(ws, 'lock a place of your own')) return;
  if (OWNED.has(special) && needsAccount(ws, 'place things that belong to you')) return;
  if ((special === 'worldlock' || special === 'lock') && w.name === START && !isStaff(ws.profile)) { notice(ws, 'START belongs to everyone, so locks don’t work here.'); return; }
  if (w.open && layer === 'fg') {
    const no = special === 'worldlock' ? 'The wilderness belongs to everyone. Use a Small, Big or Huge Lock here, or make a world of your own.'
      : features.bases.refuse(ws, x, y, special, staffAt(ws, x, y) ? { lobby: inLobby(w, x, y) } : { keepOff: special === 'lock' && nearDoor(lockArea(x, y, getBlockDef(item).lockR || 2), NO_LOCKS) && NO_LOCKS + (getBlockDef(item).lockR || 2) + 1 });
    if (no) { notice(ws, no); return; }
    const full = THINGS.has(special) && features.bases.crowded(w, x, special);
    if (full) { notice(ws, full); return; }
  }
  if (special === 'worldlock') {
    // Growtopia rule: only ONE World Lock per world.
    if (w.owner) {
      send(ws, { t: 'system', text: w.owner === ws.profile.name ? 'This world already has your World Lock.' : `This world is already locked by ${w.owner}.` }); return;
    }
    if (!canBuildAt(ws, x, y)) { send(ws, { t: 'system', text: 'You can’t build here.' }); return; }
    w.owner = ws.profile.name; w.isPublic = false;
    broadcast(room, { t: 'ownership', owner: w.owner, access: w.access, isPublic: w.isPublic });
    broadcast(room, { t: 'system', text: `${ws.profile.name} locked this world. It’s theirs now.` }, ws);
    sys(ws, 'You locked this world. It’s yours now. Use the Wrench on the lock to set it up.');
  } else if (special === 'lock') {
    if (!canBuildAt(ws, x, y)) { send(ws, { t: 'system', text: 'You can’t place a lock here.' }); return; }
    const bounds = lockArea(x, y, getBlockDef(item).lockR || 2), near = lockInWay(w, w.locks, ws.profile.name, bounds);
    if (near) { notice(ws, near.owner === ws.profile.name ? 'That overlaps your other lock. They can stand side by side.' : `That is too close to ${near.owner}’s lock.${w.open ? ` Leave ${LOCK_GAP} blocks between them.` : ''}`); return; }
    const lock = { id: w.nextEntityId++, type: getBlockDef(item).lockType, owner: ws.profile.name, x, y, ...bounds, access: [] };
    w.locks.push(lock); if (w.open) features.bases.add(ws, lock);
    broadcast(room, { t: 'lock_add', lock });
    broadcast(room, { t: 'system', text: `${ws.profile.name} placed a ${def.name}.` }, ws, x);
    sys(ws, `You placed a ${def.name}. Only you can build inside it now.`);
  } else if (!canBuildAt(ws, x, y)) {
    notice(ws, lockedText(ws, x, y)); return;
  }

  removeItem(ws.profile, item, 1);
  w.set(x, y, item, layer);
  broadcast(room, { t: 'block', x, y, type: item, layer, by: ws.player.id });
  if (layer === 'fg') features.placed(ws, x, y, item);
  if (special === 'worldlock') features.claimed(ws);
  room.markDirty();
  sendMe(ws);
  gainXp(ws, 1); features.track(ws, 'place');
}

function handlePlant(ws, x, y, seed) {
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  if (!isSeedId(seed) || !getItem(seed)) return;
  if (!w.inBounds(x, y) || !inReach(ws, x, y)) return;
  if (!canBuildAt(ws, x, y)) { notice(ws, lockedText(ws, x, y)); return; }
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
      broadcast(room, { t: 'system', text: `✦ ${ws.profile.name} spliced ${getItem(existingSeed).name} + ${getItem(seed).name} → ${getItem(result).name}!` }, null, x);
      features.garden.planted(ws, existing);
      room.markDirty(); sendMe(ws); gainXp(ws, 15); features.track(ws, 'splice');
    } else {
      send(ws, { t: 'system', text: 'Those two seeds don’t mix. You keep your seed.' });
    }
    return;
  }

  const full = w.open && features.bases.crowded(w, x, null);
  if (full) { notice(ws, full); return; }
  removeItem(ws.profile, seed, 1);
  const tree = { id: w.nextEntityId++, blockId, x, y, by: ws.profile.name, planted: Date.now(), growSeconds: growSecondsFor(blockId) };
  w.trees.push(tree);
  tree._stage = 0;
  broadcast(room, { t: 'tree_spawn', ...treeView(tree) });
  features.garden.planted(ws, tree);
  room.markDirty(); sendMe(ws); gainXp(ws, 2); features.track(ws, 'plant');
}

function growSecondsFor(blockId) { return seedGrowSeconds(seedIdFor(blockId)); }

function handleHarvest(ws, entityId) {
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  const i = w.trees.findIndex((t) => t.id === entityId);
  if (i < 0) return;
  const tree = w.trees[i];
  if (!inReach(ws, tree.x, tree.y)) { notice(ws, 'Move closer to harvest that tree.'); return; }
  if (!canBuildAt(ws, tree.x, tree.y) && !ownInLobby(ws, tree.x, tree.y)) { notice(ws, lockedText(ws, tree.x, tree.y)); return; }
  const progress = (Date.now() - tree.planted) / (tree.growSeconds * 1000);
  if (progress < 1) { send(ws, { t: 'system', text: 'That tree is still growing.' }); return; }

  w.trees.splice(i, 1);
  broadcast(room, { t: 'tree_remove', id: entityId }, null, tree.x);

  const pays = harvest(tree.blockId), some = ([least, most]) => least + ((Math.random() * (most - least + 1)) | 0);
  const blocks = some(pays.blocks), seeds = some(pays.seeds), gems = some(pays.gems);
  const cx = tree.x + 0.5, cy = tree.y + 0.45;
  spawnDrop(room, 'item', tree.blockId, blocks, cx, cy);
  spawnDrop(room, 'item', seedIdFor(tree.blockId), seeds, cx + 0.3, cy);
  spawnDrop(room, 'gem', null, gems, cx - 0.2, cy);
  features.garden.gone(ws, tree);
  room.markDirty(); gainXp(ws, 6); features.track(ws, 'harvest'); features.grew(ws, tree.blockId); sendMe(ws);
}

// --- doors / portals / signs (interactive, access-gated) -----------------
function hasAccess(ws, x, y) {
  const w = ws.roomRef.world;
  return staffAt(ws, x, y) || allowedAt(w, w.locks, ws.profile.name, x, y);
}
// Press up on a door / portal / sign (or walk into a portal) -> act on it.
function handleInteract(ws, x, y) {
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  if (!inReach(ws, x, y)) return;
  const cur = w.get(x, y, 'fg');
  const special = blockSpecial(cur);
  if (special === 'maindoor') { leaveRoom(ws); send(ws, { t: 'exited' }); return; }
  if (special === 'sign') {
    const text = w.signText(`${x},${y}`);
    send(ws, { t: 'signtext', x, y, text: text || '(blank sign — wrench it to write a message)' });
    return;
  }
  if (special === 'door' || special === 'portal') {
    if (special === 'portal' && ws.player.arrivedAt === `${x},${y}`) return; // step out of it before using it again
    const d = w.doors[`${x},${y}`] || {};
    if (d.locked && !hasAccess(ws, x, y)) { send(ws, { t: 'system', text: '🔒 That door is locked — you need access.' }); return; }
    travel(ws, x, y, d.target);
    return;
  }
  features.interact(ws, x, y);
}
// Follow a door's destination: WORLD, WORLD:LABEL, :LABEL of a door here, or
// nothing for the Main Door.
function travel(ws, x, y, to) {
  features.stopRace(ws);
  const w = ws.roomRef.world, target = (to || '').trim(), [place, label] = target.split(':');
  const name = place.trim() ? sanitizeWorldName(place) : w.name;
  if (name === w.name) {
    if (!label) { teleport(ws, [w.spawn.x, w.spawn.y]); return; }
    if (!arriveAt(ws, label, (k, d) => k !== `${x},${y}` && leadsTo(ws, x, y, k, d))) sys(ws, `No door labelled "${label}" here.`);
    return;
  }
  enterWorld(ws, name);
  if (!label || !ws.roomRef || ws.roomRef.world.name !== name) return;
  // From outside, only a door that is set to allow it, and never past "Require access".
  arriveAt(ws, label, (k, d) => d.outside && (!d.locked || hasAccess(ws, ...k.split(',').map(Number))));
}
// May a door at x, y put this player in the door at `k` of the same world? Inside
// a lock, only with access, through a door of the same owner, or when the door
// lets in people from elsewhere. Otherwise anyone could put a door next to a
// closed base and walk in.
function leadsTo(ws, x, y, k, d) {
  const { locks } = ws.roomRef.world, [dx, dy] = k.split(',').map(Number), L = lockAt(locks, dx, dy);
  if (!L) return !(d.locked && inLobby(ws.roomRef.world, dx, dy)) || hasAccess(ws, dx, dy);
  return L.isPublic || hasAccess(ws, dx, dy) || lockAt(locks, x, y)?.owner === L.owner || !!(d.outside && !d.locked);
}
// Puts a player in the first door with this label that `ok` accepts.
function arriveAt(ws, label, ok) {
  const w = ws.roomRef.world;
  const far = (k) => Math.abs(parseInt(k, 10) - ws.player.pos[0]);
  let doors = Object.entries(w.doors); // the nearest one in the Open World, as strangers may use the same label
  if (w.open) doors = doors.filter(([k]) => far(k) <= 60).sort((a, b) => far(a[0]) - far(b[0]));
  for (const [k, d] of doors) {
    if (!d.label || d.label.toLowerCase() !== label.trim().toLowerCase() || !ok(k, d)) continue;
    const [dx, dy] = k.split(',').map(Number);
    if (barredAt(ws, dx, dy)) { sys(ws, 'You are not welcome in that area.'); return true; }
    teleport(ws, [dx + 0.5, isSolid(w.get(dx, dy, 'fg')) ? dy : dy + 0.999]); // stand in it, or on it when solid
    ws.player.arrivedAt = k;
    return true;
  }
  return false;
}

// Recycle items into gems (Growtopia-style); see shared/economy.js for values.
function handleRecycle(ws, item, count) {
  const def = getItem(item);
  if (!def || !hasItem(ws.profile, item, 1)) return;
  count = Math.max(1, Math.min(ws.profile.inventory[item], count));
  if (blockSpecial(item) === 'worldlock') { send(ws, { t: 'system', text: "You can't recycle locks." }); return; }
  const value = recycleValue(item) * count;
  if (value <= 0) { notice(ws, `${def.name} isn't worth any gems.`); return; }
  removeItem(ws.profile, item, count); addGems(ws.profile, value);
  sendMe(ws); saveProfile(ws.profile);
  send(ws, { t: 'system', text: `♻ Recycled ${count}× ${def.name} for ${value} gems.` });
}

const BACKPACK_FULL = 'Your backpack is full. Make it bigger from your player card.';
function handleBuy(ws, item, qty) {
  const price = SHOP_PRICE[item];
  if (price === undefined) return;
  const def = getItem(item);
  if (def.kind === 'pack') { buyPack(ws, item, price); return; }
  qty = Math.max(1, Math.min(def.stack > 1 ? 100 : 1, qty | 0));
  if (!canHold(ws.profile, item)) { notice(ws, BACKPACK_FULL); return; }
  const cost = price * qty;
  if (!spendGems(ws.profile, cost)) { send(ws, { t: 'system', text: `Not enough gems (need ${cost}).` }); return; }
  addItem(ws.profile, item, qty);
  send(ws, { t: 'system', sound: 'coins', text: `Bought ${qty > 1 ? `${qty}× ` : ''}${def.name} for ${cost} gems.${wearNew(ws.profile, item)}` });
  sendMe(ws); saveProfile(ws.profile);
}

// The item menu of admins (/items): any item, for free. The browser only draws the menu, so the role
// is checked here each time. Like /give, it doesn't stop at a full backpack.
function handleTake(ws, item, count) {
  if (roleRank(ws.profile.role) < ROLES.admin) { sys(ws, 'No permission.'); return; }
  if (!canTake(item)) return;
  count = Math.max(1, Math.min(maxStack(item), count));
  addItem(ws.profile, item, count); sendMe(ws); saveProfile(ws.profile);
  send(ws, { t: 'system', sound: 'item', text: `Added ${count > 1 ? `${count}× ` : ''}${itemName(item)} to your inventory.` });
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
  const def = getItem(item); if (!def || needsAccount(ws, 'drop items for other players')) return;
  const have = ws.profile.inventory[item] || 0;
  count = Math.max(1, Math.min(have, count | 0 || 1));
  const x = ws.player.pos[0] + ws.player.facing * 0.6, y = ws.player.pos[1] - 0.3;
  if (!room.world.inBounds(Math.floor(x), 0) || isSolid(room.world.get(Math.floor(x), Math.floor(y), 'fg'))) { notice(ws, "There's no room to drop that here."); return; }
  if (room.drops.crowded(x) && !dropStackAt(room, item, Math.floor(x), Math.floor(y))) { notice(ws, 'Too much lies around here already. Pick some of it up, or drop this further away.'); return; }
  if (count <= 0 || !removeItem(ws.profile, item, count)) return;
  spawnDrop(room, 'item', item, count, x, y);
  room.markDirty();
  sendMe(ws);
}

function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

function buyPack(ws, packId, price) {
  const pack = PACK_BY_ID[packId];
  if (!pack) return;
  const free = slotsOf(ws.profile) - Object.keys(ws.profile.inventory).length;
  if (pack.roll.type === 'blocks' ? !canHold(ws.profile, ...pack.roll.pool) : pack.roll.type !== 'gems' && free < (pack.roll.count || 1)) { notice(ws, BACKPACK_FULL); return; }
  if (!spendGems(ws.profile, price)) { send(ws, { t: 'system', text: `Not enough gems (need ${price}).` }); return; }
  const r = pack.roll;
  const got = []; let gems = 0; // [item id, count] pairs, for the "you got" screen
  const give = (id, n) => { addItem(ws.profile, id, n); got.push([id, n]); };
  const rarityOk = (d) => (d.rarity || 1) <= (r.maxRarity || 99) && (d.rarity || 1) >= (r.minRarity || 1);
  if (r.type === 'gems') {
    gems = r.min + ((Math.random() * (r.max - r.min)) | 0);
    addGems(ws.profile, gems);
  } else if (r.type === 'blocks') {
    for (const id of r.pool) give(id, r.each);
  } else if (r.type === 'cosmetic') {
    const pool = ALL_COSMETICS.filter(rarityOk);
    for (let i = 0; i < (r.count || 1); i++) { const c = pick(pool); if (c) give(c.id, 1); }
  } else if (r.type === 'pet') { // rarer pets hatch less often
    give(pick(PETS.flatMap((d) => Array(petWeight(d)).fill(d))).id, 1);
  } else if (r.type === 'seed') {
    const pool = Object.values(ITEMS).filter((d) => d.kind === 'seed' && rarityOk(d));
    for (let i = 0; i < (r.count || 1); i++) { const c = pick(pool); if (c) give(c.id, 1); }
  }
  sendMe(ws);
  send(ws, { t: 'pack', id: packId, items: got, gems }); saveProfile(ws.profile);
}

function handleCraft(ws, index) {
  const recipe = CRAFTING[index];
  if (!recipe) return;
  for (const [id, n] of recipe.inputs) if (!hasItem(ws.profile, id, n)) { send(ws, { t: 'system', text: 'Missing ingredients.' }); return; }
  if (!canHold(ws.profile, recipe.output[0]) && !recipe.inputs.some(([id, n]) => ws.profile.inventory[id] === n)) { notice(ws, BACKPACK_FULL); return; }
  for (const [id, n] of recipe.inputs) removeItem(ws.profile, id, n);
  const [outId, outN] = recipe.output;
  addItem(ws.profile, outId, outN);
  send(ws, { t: 'system', sound: 'craft', text: `Crafted ${outN > 1 ? `${outN}× ` : ''}${getItem(outId).name}.${wearNew(ws.profile, outId)}` });
  sendMe(ws); saveProfile(ws.profile); gainXp(ws, 3); features.track(ws, 'craft');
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
}

// --- chat + commands -----------------------------------------------------
function handleChat(ws, text) {
  text = String(text || '').slice(0, 200).replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!text) return;
  if (text[0] === '/') return handleCommand(ws, text.slice(1));
  if (getMute(ws.profile.name)) { sys(ws, 'You are muted.'); return; }
  const room = ws.roomRef; if (!room) return;
  const w = room.world;
  const isOwner = w.owner === ws.profile.name;
  text = features.cleanChat(text); if (!text) return;
  const line = { t: 'chat', id: ws.player.id, name: ws.profile.name, role: ws.profile.role, owner: isOwner, text };
  for (const c of room.audience(line, ws)) if (features.hears(c, ws.profile.name)) send(c, line);
}

const GUEST_NOT_YET = (name) => `${name} is a guest. They need an account first.`;
function handleCommand(ws, line) {
  const parts = line.trim().split(/\s+/);
  const cmd = (parts[0] || '').toLowerCase();
  const p = ws.profile;
  const room = ws.roomRef;
  const sys = (text) => send(ws, { t: 'system', text });
  // staff can only act on people below their own rank
  const outranks = (profile) => {
    if (roleRank(p.role) > roleRank(profile.role) || profile === p) return true;
    sys(`${profile.name} is ${profile.role}; you can't do that to them.`); return false;
  };

  if (features.command(ws, cmd, parts, line.trim().slice(cmd.length).trim())) return;
  switch (cmd) {
    case 'help': {
      let h = 'Commands: /who /gems /pay <name> <n> /warp <WORLD> /where /me <text> /access /msg <name> <text> /r <text> /friends /trade <name> /guild /g <text> /home /top /respawn /base /emotes /event';
      if (room && room.world.owner && canBuildAt(ws, 0, 0)) h += ' | WORLD: /kick /pull /ban /uba <name>';
      if (roleRank(p.role) >= ROLES.mod) h += ' | MOD: /kick /mute <name> [sec] /unmute <name> /tp <name> /bring <name> /ghost /ban <name> [hours] [reason] /unban <name> /wand (hand out wands)';
      if (roleRank(p.role) >= ROLES.admin) h += ' | ADMIN: /items (take any item) /aura (light around you that pushes, burns, heals…) /give /grant /setrole /resetpw <name> /broadcast /tp <left|right|up|down> <blocks> /spawn <itemId> [r] /clear [r] /gemrain [n] /drop <itemId> [r] [perTile]';
      sys(h);
      break;
    }
    case 'who': {
      if (!room) break;
      const around = room.world.open ? [...room.audience({}, ws)] : [...room.members];
      const names = around.map((c) => c.profile.name + (c.profile.role !== 'player' ? `(${c.profile.role})` : ''));
      sys(room.world.open ? `Near you (${names.length} of ${room.members.size} in the wilderness): ${names.join(', ')}` : `In ${room.world.name} (${names.length}): ${names.join(', ')}`);
      break;
    }
    case 'gems': sys(`You have ${p.gems} gems. (Level ${levelFor(p.xp || 0)})`); break;
    case 'where': sys(room && room.world.open ? `You are in the wilderness, ${features.bases.where(ws.player.pos[0])}.` : room ? `You are in ${room.world.name}${room.world.owner ? ', owned by ' + room.world.owner : ' (unclaimed)'}.` : 'Nowhere.'); break;
    case 'warp': case 'world': { if (parts[1]) enterWorld(ws, parts[1]); else sys('Usage: /warp <WORLD>'); break; }
    case 'access': {
      if (!room) break;
      const w = room.world;
      if (w.owner !== p.name && !isStaff(p)) { sys('Only the world owner can manage access.'); break; }
      const sub = (parts[1] || '').toLowerCase();
      const who = parts[2];
      if (sub === 'add' && who) {
        const profile = findProfile(who); // only real accounts, spelled the way they are
        if (!profile) { sys(`There is no player called ${who}.`); break; }
        if (isGuest(profile.name)) { sys(GUEST_NOT_YET(profile.name)); break; }
        if (w.access.length >= 50) { sys('The access list is full (50 players).'); break; }
        if (!w.access.includes(profile.name)) w.access.push(profile.name);
        broadcast(room, { t: 'ownership', owner: w.owner, access: w.access, isPublic: w.isPublic });
        room.markDirty(); sys(`Gave ${profile.name} access to this world.`);
      } else if ((sub === 'remove' || sub === 'rem') && who) {
        w.access = w.access.filter((n) => n.toLowerCase() !== who.toLowerCase());
        broadcast(room, { t: 'ownership', owner: w.owner, access: w.access, isPublic: w.isPublic });
        room.markDirty(); sys(`Removed ${who}'s access.`);
      } else {
        sys(`Access: ${w.access.length ? w.access.join(', ') : '(nobody)'}. Use /access add <name> or /access remove <name>.`);
      }
      break;
    }
    case 'me': { if (getMute(p.name)) { sys('You are muted.'); break; } if (room && parts.length > 1) for (const c of room.audience({}, ws)) if (features.hears(c, p.name)) send(c, { t: 'system', text: `* ${p.name} ${parts.slice(1).join(' ')}` }); break; }
    case 'ghost': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      setGhost(ws, !ws.player.ghost);
      sys(ws.player.ghost ? 'You are now a ghost 👻 — fly with W/S, noclip through blocks, faded to others.' : 'You are no longer a ghost.');
      break;
    }
    case 'pay': {
      if (needsAccount(ws, 'send gems to other players')) break;
      const target = findByName(parts[1]); const amt = parseInt(parts[2], 10);
      if (!target || !(amt > 0)) { sys('Usage: /pay <name> <amount>'); break; }
      if (target === ws) { sys('You can’t pay yourself.'); break; }
      if (!spendGems(p, amt)) { sys('Not enough gems.'); break; }
      addGems(target.profile, amt); sendMe(ws); sendMe(target); saveProfile(p); saveProfile(target.profile);
      sys(`Paid ${amt} gems to ${target.profile.name}.`); send(target, { t: 'system', text: `${p.name} paid you ${amt} gems!` });
      break;
    }
    case 'admin': {
      if (needsAccount(ws, 'become an admin')) break;
      if (!adminLimit.take(ws.ip)) { sys('Too many tries. Wait a while.'); break; }
      const given = crypto.createHash('sha256').update(String(parts[1] || '')).digest();
      if (crypto.timingSafeEqual(given, crypto.createHash('sha256').update(ADMIN_CODE).digest())) {
        p.role = 'admin'; saveProfile(p); sendMe(ws); sys('You are now an ADMIN.');
        console.log(`[admin] ${p.name} became admin with the code (${ws.ip})`);
        if (room) broadcast(room, { t: 'appearance', id: ws.player.id, role: 'admin' });
      } else sys('Invalid code.');
      break;
    }
    // --- moderator ---
    case 'kick': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      const target = findByName(parts[1]);
      if (!target) { sys('Player not found.'); break; }
      if (!outranks(target.profile)) break;
      leaveRoom(target); send(target, { t: 'exited', reason: `You were kicked by ${p.name}.` });
      sys(`Kicked ${target.profile.name}.`);
      break;
    }
    case 'mute': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      const target = findByName(parts[1]); const secs = Math.max(1, Math.min(parseInt(parts[2], 10) || 300, 30 * 86400));
      if (!target) { sys('Player not found.'); break; }
      if (!outranks(target.profile)) break;
      mute(target.profile.name, secs, p.name); closeNetwork(target.ip, target.profile.name, secs);
      sys(`Muted ${target.profile.name} for ${secs}s.`); send(target, { t: 'system', text: `You were muted for ${secs}s.` });
      break;
    }
    case 'unmute': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      sys(unmute(parts[1] || '') ? `Unmuted ${parts[1]}.` : `${parts[1]} wasn't muted.`);
      break;
    }
    case 'ban': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      const profile = findProfile(parts[1]);
      if (!profile) { sys('Usage: /ban <name> [hours] [reason]'); break; }
      if (profile === p || !outranks(profile)) break;
      const timed = /^\d+$/.test(parts[2] || '');
      const hours = timed ? Math.min(Number(parts[2]), 24 * 3650) : 24;
      const reason = parts.slice(timed ? 3 : 2).join(' ').slice(0, 120);
      ban(profile.name, hours * 3600, p.name, reason);
      const target = findByName(profile.name);
      if (target) closeNetwork(target.ip, profile.name, hours * 3600);
      if (target) disconnect(target, 4003, banText(getBan(profile.name)));
      console.log(`[ban] ${p.name} banned ${profile.name} for ${hours}h ${reason}`);
      sys(`Banned ${profile.name} for ${hours} hour(s).`);
      break;
    }
    case 'unban': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      sys(unban(parts[1] || '') ? `Unbanned ${parts[1]}.` : `${parts[1]} isn't banned.`);
      break;
    }
    case 'tp': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      const way = parts.slice(1, 3).find((s) => Object.hasOwn(WAYS, s.toLowerCase())), blocks = parts.slice(1, 3).find((s) => /^\d+$/.test(s));
      if (way && blocks) { // /tp right 100
        if (roleRank(p.role) < ROLES.admin) sys('No permission.');
        else if (room) sys(teleportBy(ws, WAYS[way.toLowerCase()], Number(blocks)));
        break;
      }
      const target = findByName(parts[1]);
      if (!target && (way || !parts[1])) { sys('Usage: /tp <name>, or for admins /tp <left|right|up|down> <blocks>'); break; }
      if (!target || !target.roomRef) { sys('Player not found.'); break; }
      if (target.roomRef !== room) enterWorld(ws, target.roomRef.world.name);
      if (ws.roomRef === target.roomRef) teleport(ws, [...target.player.pos]);
      break;
    }
    case 'bring': {
      if (roleRank(p.role) < ROLES.mod) { sys('No permission.'); break; }
      const target = findByName(parts[1]);
      if (!target || !room) { sys('Player not found.'); break; }
      if (!outranks(target.profile)) break;
      if (target.roomRef !== room) enterWorld(target, room.world.name);
      if (target.roomRef === room) teleport(target, [...ws.player.pos]);
      sys(`Brought ${target.profile.name}.`);
      break;
    }
    // --- admin ---
    case 'items': case 'creative': {
      if (roleRank(p.role) < ROLES.admin) { sys('No permission.'); break; }
      if (room) send(ws, { t: 'items' });
      break;
    }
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
      if (target && isGuest(target.profile.name)) { sys(GUEST_NOT_YET(target.profile.name)); break; }
      if (!target || !Object.hasOwn(ROLES, role)) { sys('Usage: /setrole <name> <player|mod|admin>'); break; }
      target.profile.role = role; sendMe(target);
      if (target.player.ghost && roleRank(role) < ROLES.mod) setGhost(target, false); saveProfile(target.profile);
      if (target.roomRef) broadcast(target.roomRef, { t: 'appearance', id: target.player.id, role });
      sys(`${target.profile.name} is now ${role}.`); send(target, { t: 'system', text: `You are now ${role}.` });
      break;
    }
    case 'resetpw': {
      if (roleRank(p.role) < ROLES.admin) { sys('No permission.'); break; }
      const profile = findProfile(parts[1]);
      if (!profile) { sys('Usage: /resetpw <name>'); break; }
      if (isGuest(profile.name)) { sys(GUEST_NOT_YET(profile.name)); break; }
      if (profile === p) { sys('Use the ⚙ button in the World Menu for your own password.'); break; }
      if (!outranks(profile)) break;
      const temporary = crypto.randomBytes(9).toString('base64url');
      changePassword(profile.name, temporary)
        .then(() => sys(`${profile.name}'s temporary password is ${temporary} — pass it on privately and ask them to change it.`))
        .catch((e) => { console.error('[resetpw]', e); sys('That didn’t work. Please try again.'); });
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
      const w = room.world, id = parseInt(parts[1], 10);
      if (!getItem(id)) { sys('Usage: /drop <itemId> [count] [radius]  (e.g. /drop 38 200 20 = stacks of 200 across a 20-radius grid)'); break; }
      const per = Math.max(1, Math.min(200, parseInt(parts[2], 10) || 1));
      const r = Math.min(25, Math.max(0, isNaN(parseInt(parts[3], 10)) ? 5 : parseInt(parts[3], 10)));
      const px = Math.floor(ws.player.pos[0]), py = Math.floor(ws.player.pos[1]);
      const drops = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const x = px + dx, y = py + dy;
        if (!w.inBounds(x, y) || room.drops.crowded(x)) continue;
        drops.push(createDrop(room, 'item', id, per, x + 0.5, y + 0.5)); // one stack per tile
      }
      if (drops.length) broadcast(room, { t: 'drop_bulk', drops }, null, ws);
      sys(`Dropped ${getItem(id).name} ×${per} on ${drops.length} tiles in a ${r * 2 + 1}×${r * 2 + 1} grid.`);
      break;
    }
    default: sys(`Unknown command: /${cmd}`);
  }
}

// Moves an admin `blocks` tiles one way, at most to the edge of the world. If there
// is no room to stand, they get the nearest open spot above or below; a ghost needs none.
// Returns what to tell them.
const WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
function teleportBy(ws, [dx, dy], blocks) {
  const room = ws.roomRef, w = room.world, [x0, y0] = ws.player.pos;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const x = dx ? clamp(x0 + dx * blocks, w.minX + 0.5, w.maxX - 0.5) : x0;
  const y = dy ? clamp(y0 + dy * blocks, 1, w.h - 0.001) : y0;
  if (room.load) room.load(x); // in the wilderness, land that isn't loaded counts as solid
  const rules = { canPass: (tx, ty) => hasAccess(ws, tx, ty), walls: [] };
  // going up or down, never end up back where they were or on the other side of it
  const fits = (at) => at >= 1 && at < w.h && (!dy || (at - y0) * dy >= 1) && !bodyCollides(w, x, at, rules);
  let to = ws.player.ghost || !bodyCollides(w, x, y, rules) ? y : null;
  for (let i = 0; to === null && i < w.h; i++) to = [-i, i].map((d) => Math.floor(y) + d + 0.999).find(fits) ?? null;
  if (to === null) return 'There is no room to stand there. Turn on /ghost to go into solid ground.';
  teleport(ws, [x, to]);
  const count = (n) => `${n.toLocaleString('en')} block${n === 1 ? '' : 's'}`;
  const went = Math.round(Math.abs(dx ? x - x0 : to - y0)), way = dx ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  const off = dx ? Math.round(to - y0) : 0, edge = x !== x0 + dx * blocks || y !== y0 + dy * blocks;
  const why = edge ? ' That is the edge of the world.' : went !== blocks ? ' That was the nearest open space.' : '';
  return `Teleported ${count(went)} ${way}${off ? `, and ${count(Math.abs(off))} ${off < 0 ? 'up' : 'down'} to open space` : ''}.${why}`;
}

function setGhost(ws, on) {
  ws.player.ghost = on;
  send(ws, { t: 'ghost', on });
  teleport(ws, ws.player.pos); // both sides switch rules at the same moment
  if (ws.roomRef) broadcast(ws.roomRef, { t: 'appearance', id: ws.player.id, ghost: on }, ws);
}

// --- accounts ------------------------------------------------------------
const LOGIN_TRIES = Number(process.env.LOGIN_TRIES) || 20;
const loginLimit = new KeyedLimiter(20 / 600, LOGIN_TRIES); // tries per address: 20, then one every 30 s
const accountLimit = new KeyedLimiter(8 / 600, 8);          // tries per address on one account
const registerLimit = new KeyedLimiter(REGISTER_PER_HOUR / 3600, REGISTER_PER_HOUR);
const adminLimit = new KeyedLimiter(5 / 3600, 5);
setInterval(() => { for (const l of [loginLimit, accountLimit, registerLimit, adminLimit, connectLimit, newWorlds]) l.sweep(); }, 60000).unref();

function banText(entry) {
  const hours = Math.max(1, Math.ceil((entry.until - Date.now()) / 3600e3));
  return `You are banned for ${hours > 72 ? Math.ceil(hours / 24) + ' more days' : hours + ' more hour(s)'}.${entry.reason ? ' Reason: ' + entry.reason : ''}`;
}

// End a connection for good. The client shows `reason` and does not reconnect.
function disconnect(ws, code, reason) {
  signOut(ws);
  send(ws, { t: 'kicked', reason });
  ws.close(code);
}
function signOut(ws) {
  leaveRoom(ws);
  if (!ws.profile) return;
  saveProfile(ws.profile);
  const low = ws.profile.name.toLowerCase();
  if (online.get(low) === ws) online.delete(low);
  ws.profile = null;
}

async function changePassword(name, password) {
  // hash first, then apply to whichever copy of the profile is live by then
  const scratch = { sessions: [] };
  await setPassword(scratch, password);
  const profile = findProfile(name);
  Object.assign(profile, scratch);
  saveProfile(profile);
  return profile;
}

// A guest can't take the last places from people with an account.
const MAX_WITH_GUESTS = Math.ceil(MAX_PLAYERS * 0.9);
// m: { mode: 'login' | 'register', name, password }, { mode: 'resume', name, token } or { mode: 'guest' }
async function handleLogin(ws, m) {
  if (ws.profile || ws.authBusy) return;
  const fail = (error, expired = false) => send(ws, { t: 'auth', ok: false, error, expired });
  if (m.mode !== 'guest' && typeof m.name !== 'string') { fail('Wrong name or password.'); return; } // turning an object into text can throw
  const name = m.mode === 'guest' ? '' : m.mode === 'resume' ? knownName(m.name) : safeName(m.name);
  ws.authBusy = true;
  try {
    if (!online.has(name.toLowerCase()) && online.size >= MAX_PLAYERS) { fail('The server is full right now. Try again in a moment.'); return; }

    if (m.mode === 'resume') {
      const profile = findProfile(name);
      if (!profile || !sessionValid(profile, m.token)) {
        // tokens can't be guessed, but don't let anyone hammer the disk either
        if (!loginLimit.take(ws.ip)) { ws.close(4008); return; }
        fail('Please log in again.', true); return;
      }
      signIn(ws, profile.name, m.token);
      return;
    }

    // One limit for both: a guest is a new player, and becoming an account later is free.
    if (m.mode === 'guest') {
      if (online.size >= MAX_WITH_GUESTS) { fail('The server is almost full, so there is no room for new guests. Try again in a moment.'); return; }
      if (newAccountsBlocked(ws.ip)) { fail('New players can’t start from your network right now. Try again later, or log in.'); return; }
      if (!registerLimit.take(ws.ip)) { fail('Too many new players from your network. Try again later, or log in.'); return; }
      const profile = newGuest(); save(profile);
      console.log(`[guest] ${profile.name} (${ws.ip})`);
      signIn(ws, profile.name);
      return;
    }

    if (m.mode === 'register') {
      const problem = passwordProblem(name, m.password);
      if (problem) { fail(problem); return; }
      if (newAccountsBlocked(ws.ip)) { fail('New accounts can’t be made from your network right now. Try again later.'); return; }
      if (!registerLimit.take(ws.ip)) { fail('Too many new accounts from your network. Try again later.'); return; }
      const res = await register(String(m.name || ''), m.password, { firstIsAdmin: !PRODUCTION });
      if (res.error) { fail(res.error); return; }
      console.log(`[register] ${res.profile.name} (${ws.ip})`);
      signIn(ws, res.profile.name);
      return;
    }

    if (typeof m.password !== 'string' || m.password.length > 128) { fail('Wrong name or password.'); return; }
    if (!loginLimit.take(ws.ip) || !accountLimit.take(`${ws.ip}|${name.toLowerCase()}`)) { fail('Too many tries. Wait a minute and try again.'); return; }
    const profile = findProfile(name);
    if (!profile) { fail('No account with that name — Register first.'); return; }
    if (!profile.passHash) { fail('This account has no password yet. Ask an admin to reset it.'); return; }
    if (!(await passwordMatches(profile, m.password))) { fail('Wrong name or password.'); return; }
    signIn(ws, profile.name);
  } catch (e) {
    if (e instanceof BusyError) fail('Lots of people are logging in. Try again in a few seconds.');
    else { console.error('[login]', e); fail('Something went wrong. Please try again.'); }
  } finally { ws.authBusy = false; }
}

// Attach an account to a connection. There is only ever one connection and one
// copy of the profile per account, so items can't be duplicated by logging in twice.
function signIn(ws, name, token = null) {
  if (ws.readyState !== ws.OPEN) return;
  const banned = getBan(name);
  if (banned) { send(ws, { t: 'auth', ok: false, error: banText(banned) }); return; }
  const previous = findByName(name);
  const profile = findProfile(name);
  if (previous) disconnect(previous, 4001, 'You signed in somewhere else.');
  ws.profile = profile;
  online.set(profile.name.toLowerCase(), ws);
  if (!token) { token = createSession(profile); saveProfile(profile); } else if (isGuest(name)) renewSession(profile, token);
  ws.sessionToken = token;
  ws.shownLook = JSON.stringify(profile.equipped);
  send(ws, { t: 'auth', ok: true, name: profile.name, token, version: VERSION });
  sendMe(ws);
}

// A guest makes an account and keeps everything. They stay where they are.
// m: { name, password }
async function handleClaim(ws, m) {
  const fail = (error) => send(ws, { t: 'claim', ok: false, error });
  const profile = ws.profile, guest = profile.name, name = typeof m.name === 'string' ? m.name : '';
  if (ws.authBusy || !isGuest(guest)) return;
  ws.authBusy = true;
  try {
    const problem = accountProblem(name, m.password); // before it counts as a try
    if (problem) { fail(problem); return; }
    if (!accountLimit.take(`${ws.ip}|${guest}`)) { fail('Too many tries. Wait a minute and try again.'); return; }
    const res = await claim(profile, name, m.password, { firstIsAdmin: !PRODUCTION, present: () => ws.profile === profile && ws.readyState === ws.OPEN });
    if (res.error) { fail(res.error); return; }
    online.delete(guest.toLowerCase()); online.set(name.toLowerCase(), ws);
    const muted = getMute(guest); if (muted) { const left = (muted.until - Date.now()) / 1000; unmute(guest); mute(name, left, muted.by); closeNetwork(ws.ip, name, left); } // so that /unmute with the new name ends all of it
    ws.sessionToken = createSession(profile); saveProfile(profile);
    console.log(`[register] ${name}, until now ${guest} (${ws.ip})`);
    send(ws, { t: 'claim', ok: true, name, token: ws.sessionToken });
    if (ws.roomRef) broadcast(ws.roomRef, { t: 'appearance', id: ws.player.id, name, role: profile.role }, ws, ws);
    features.claimedAccount(ws, guest);
    sendMe(ws);
  } catch (e) {
    if (e instanceof BusyError) fail('Lots of people are logging in. Try again in a few seconds.');
    else { console.error('[claim]', e); fail('Something went wrong. Please try again.'); }
  } finally { ws.authBusy = false; }
}

// m: { old, password }
async function handlePasswordChange(ws, m) {
  const done = (ok, text, token) => send(ws, { t: 'password', ok, text, token });
  if (ws.authBusy) return;
  ws.authBusy = true;
  try {
    const name = ws.profile.name;
    const problem = passwordProblem(name, m.password);
    if (problem) { done(false, problem); return; }
    if (!accountLimit.take(`${ws.ip}|${name.toLowerCase()}`)) { done(false, 'Too many tries. Wait a minute and try again.'); return; }
    if (typeof m.old !== 'string' || m.old.length > 128 || !(await passwordMatches(ws.profile, m.old))) { done(false, 'Your current password is not right.'); return; }
    const profile = await changePassword(name, m.password);
    if (ws.profile !== profile) return; // signed out meanwhile
    ws.sessionToken = createSession(profile); saveProfile(profile);
    done(true, 'Password changed. Other devices were signed out.', ws.sessionToken);
  } catch (e) {
    if (!(e instanceof BusyError)) console.error('[password]', e);
    done(false, 'That didn’t work. Please try again.');
  } finally { ws.authBusy = false; }
}

// --- movement ------------------------------------------------------------
const clock = () => performance.now() / 1000;
const finite = (v, lo, hi, fallback) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback);

// m: { pos: [x, y], facing, held, ts, n, anim: { punch, pa, pd } }
function handleMove(ws, m) {
  const room = ws.roomRef, pl = ws.player;
  if (!room || m.n !== pl.motion.n || !Array.isArray(m.pos) || m.pos.length !== 2) return;
  if (features.isFrozen(ws)) { idle(pl.motion, m.ts, clock()); return; }
  const to = [Number(m.pos[0]), Number(m.pos[1])];
  const w = room.world;
  const res = checkMove(pl.motion, {
    world: w, from: pl.pos, to, ts: m.ts, now: clock(), ghost: pl.ghost, equipped: ws.profile.equipped,
    canPass: (x, y) => hasAccess(ws, x, y), walls: isStaff(ws.profile) ? [] : wallsFor(w.locks, ws.profile.name, pl.pos), pace: features.pace(ws),
  });
  if (!res.ok) { rejectMove(ws, res.why); return; }

  const facing = m.facing < 0 ? -1 : 1;
  if (to[0] !== pl.pos[0] || to[1] !== pl.pos[1] || facing !== pl.facing) pl.moved = true;
  pl.pos = to; pl.facing = facing; room.place(ws); features.moved(ws); pl.held = hasItem(ws.profile, m.held | 0) ? m.held | 0 : 0;
  if (m.anim && m.anim.punch) { pl.punch = [finite(m.anim.pa, -10, 10, 0), finite(m.anim.pd, 0, REACH, 1)]; pl.moved = true; }
  if (pl.arrivedAt) { const [ax, ay] = pl.arrivedAt.split(',').map(Number); if (!bodyOverlapsTile(to, ax, ay)) pl.arrivedAt = null; }
}

// Put the player back where they last legally were. One or two of these can
// happen to anyone on a bad connection; a steady stream means a modified client.
const STRIKE_LIMIT = 40, STRIKE_WINDOW = 60000;
function rejectMove(ws, why) {
  const now = Date.now(), c = ws.strikes;
  if (now - c.since > STRIKE_WINDOW) { c.since = now; c.count = 0; }
  c.count++; stats.corrections++;
  if (c.count === 10) console.warn(`[anti-cheat] ${ws.profile.name} (${ws.ip}): 10 refused moves in a minute, last: ${why}`);
  if (c.count >= STRIKE_LIMIT) {
    console.warn(`[anti-cheat] disconnected ${ws.profile.name} (${ws.ip}): ${why}`);
    disconnect(ws, 4004, 'Disconnected: your game kept sending impossible movement.');
    return;
  }
  teleport(ws, ws.player.pos, { freshJump: false });
}
const stats = { corrections: 0 };

// Everyone's movement goes out together, 15 times a second, instead of one
// message per player per step: with n players that is n messages, not n².
function sendMoves() {
  for (const room of rooms.values()) for (const [movers, viewers] of room.crowds()) {
    const p = [];
    for (const c of movers) {
      const pl = c.player;
      if (!pl.moved && !pl.wasMoving) continue; // one extra update after stopping, so walking animations end
      const row = [pl.id, Math.round(pl.pos[0] * 1000) / 1000, Math.round(pl.pos[1] * 1000) / 1000, pl.facing];
      if (pl.punch) row.push(1, Math.round(pl.punch[0] * 100) / 100, Math.round(pl.punch[1] * 100) / 100);
      p.push(row);
      pl.wasMoving = pl.moved; pl.moved = false; pl.punch = null;
    }
    if (!p.length || viewers.size < 2) continue;
    const data = JSON.stringify({ t: 'moves', p }); for (const c of viewers) sendRaw(c, data);
  }
}

// --- features (server/features/) -------------------------------------------
const features = makeFeatures({
  send, broadcast, find: findByName, findProfile, online: () => [...online.values()], rooms, enterWorld, leaveRoom, teleport, travel, knock: (ws) => knock(ws.player.motion, ws.player.pos), blow: (ws) => blow(ws.player.motion, ws.player.pos),
  needsAccount, near: inReach, barredAt, canBuildAt, lockedText, staffAt, outranks: (a, b) => roleRank(a.role) > roleRank(b.role), country: (ws) => countryName(ws.ip), bulkSet, despawnDrop: removeDrop, hasAccess, bodyCollides, isStaff, isMuted: (p) => !!getMute(p.name), levelFor, gainXp, spawnDrop, treeView, sendMe, saveProfile, dataDir: DATA_DIR,
});

const OpenRoom = makeOpenRoom({ Room, send, sendRaw, saveProfile: save, snapshot: playerSnapshot, treeView, tilesIn: features.publicTiles, mobsIn: features.mobsIn });

// --- connection ----------------------------------------------------------
const HANDLERS = {
  enter: (ws, m) => enterWorld(ws, m.world, { atSpawn: m.spawn === true }),
  worldcheck: (ws, m) => { const name = sanitizeWorldName(m.name); send(ws, { t: 'worldcheck', name, fresh: isUnused(name) }); },
  exit: (ws) => { leaveRoom(ws); send(ws, { t: 'exited' }); },
  logout: (ws) => { endSession(ws.profile, ws.sessionToken); signOut(ws); },
  password: handlePasswordChange,
  claim: handleClaim,
  move: handleMove,
  hit: (ws, m) => handleHit(ws, m.x | 0, m.y | 0, m.layer),
  break: (ws, m) => handleBreak(ws, m.x | 0, m.y | 0),
  interact: (ws, m) => handleInteract(ws, m.x | 0, m.y | 0),
  place: (ws, m) => handlePlace(ws, m.x | 0, m.y | 0, m.item | 0, m.layer),
  plant: (ws, m) => handlePlant(ws, m.x | 0, m.y | 0, m.seed | 0),
  harvest: (ws, m) => handleHarvest(ws, m.id | 0),
  buy: (ws, m) => handleBuy(ws, m.item | 0, m.qty | 0),
  take: (ws, m) => handleTake(ws, m.item | 0, m.count | 0),
  drop: (ws, m) => handleDrop(ws, m.item | 0, m.count | 0),
  convert: (ws, m) => handleConvert(ws, m.item | 0),
  recycle: (ws, m) => handleRecycle(ws, m.item | 0, m.count | 0),
  craft: (ws, m) => handleCraft(ws, m.index | 0),
  equip: (ws, m) => handleEquip(ws, m.item === null ? null : (m.item | 0)),
  chat: (ws, m) => handleChat(ws, m.text),
  ...features.handlers,
};
const SIGN_IN_TIMEOUT = 120000;

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.roomRef = null;
  ws.profile = null;
  ws.ip = clientIp(req);
  ws.limits = new ConnectionLimits();
  ws.strikes = { since: 0, count: 0 };
  ws.connectedAt = Date.now();
  ws.player = { id: nextPlayerId++, pos: [0, 10], facing: 1, held: 0, ghost: false, motion: createMotion(), moved: false, wasMoving: false, punch: null, arrivedAt: null };
  connectionsByIp.set(ws.ip, (connectionsByIp.get(ws.ip) || 0) + 1);
  ws.on('pong', () => { ws.isAlive = true; });
  send(ws, { t: 'welcome', id: ws.player.id });

  ws.on('message', (data) => {
    if (ws.readyState !== ws.OPEN) return;
    if (ws.limits.flooding()) {
      console.warn(`[flood] dropped ${ws.profile ? ws.profile.name : 'a connection'} (${ws.ip})`);
      ws.close(4008); signOut(ws); return;
    }
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'login') { handleLogin(ws, m); return; }
    if (!ws.profile || !Object.hasOwn(HANDLERS, m.t)) return;
    if (!ws.limits.allow(m.t)) {
      if (m.t === 'chat') notice(ws, 'You’re sending messages too fast.');
      else if (m.t === 'enter') refuseEntry(ws, 'Slow down a little, then try again.');
      return;
    }
    const no = features.stops(ws, m.t); if (no) { notice(ws, no); return; } // under a spell
    try { HANDLERS[m.t](ws, m); }
    catch (err) {
      ws.errors = (ws.errors || 0) + 1; // someone who tries to cause them may not fill the log
      if (ws.errors <= 20) console.error(`[error] while handling "${m.t}" from ${ws.profile && ws.profile.name}:`, err);
      sys(ws, 'Something went wrong with that. Please try again.');
    }
  });

  ws.on('close', () => {
    try { signOut(ws); }
    catch (e) { // a bug here must not end the game for everyone, or keep this player out
      console.error('[error] while signing out:', e);
      for (const [low, c] of online) if (c === ws) online.delete(low);
      for (const room of rooms.values()) room.members.delete(ws);
    }
    const left = connectionsByIp.get(ws.ip) - 1;
    if (left > 0) connectionsByIp.set(ws.ip, left); else connectionsByIp.delete(ws.ip);
  });
  ws.on('error', (e) => { console.error('[ws error]', e && e.message); });
});

// --- ticks: drop pickup, growth, keepalive, autosave ---------------------
// player hitbox (matches client player.js) + drop cell half-size; pickup needs real contact
const P_HW = HALF_W, P_H = BODY_H, DROP_HALF = 0.5;
// A bug in one tick must not take the whole server down.
function every(ms, name, fn) { setInterval(() => { try { fn(); } catch (e) { console.error(`[tick ${name}]`, e); } }, ms); }
every(66, 'moves', () => { features.fastTick(Date.now()); sendMoves(); });
every(300, 'world', () => {
  const now = Date.now();
  features.tick(now);
  for (const room of rooms.values()) {
    room.tick(now);
    // drops: pickup on contact; they never go away by themselves
    for (const strip of [...room.drops.strips.values()]) { const near = [...room.nearby(strip.values().next().value.x)]; if (!near.length) continue; for (const [id, d] of strip) {
      if (now - d.born < 400) continue; // brief grace so the dropper doesn't instantly grab
      // buried under a solid foreground block -> can't be collected (Growtopia)
      if (isSolid(room.world.get(Math.floor(d.x), Math.floor(d.y), 'fg'))) continue;
      // drop cell AABB (centered on its tile)
      const dL = d.x - DROP_HALF, dR = d.x + DROP_HALF, dT = d.y - DROP_HALF, dB = d.y + DROP_HALF;
      let picker = null, best = Infinity;
      for (const c of near) {
        if (c.player.ghost) continue; // ghosts can't pick things up
        const px = c.player.pos[0], py = c.player.pos[1]; // py = feet; body spans [py-P_H, py]
        // must actually touch: player hitbox overlaps the drop's cell
        if (px + P_HW <= dL || px - P_HW >= dR || py <= dT || py - P_H >= dB) continue;
        const dx = px - d.x, dy = (py - P_H * 0.5) - d.y;
        const dist = dx * dx + dy * dy;
        if (dist < best) { best = dist; picker = c; }
      }
      if (picker && d.kind !== 'gem' && !canHold(picker.profile, d.item)) { notice(picker, BACKPACK_FULL); picker = null; }
      if (picker) {
        room.drops.delete(id);
        if (d.kind === 'gem') { addGems(picker.profile, d.count); }
        else { addItem(picker.profile, d.item, d.count); }
        broadcast(room, { t: 'drop_pickup', id, by: picker.player.id }, null, d.x);
        room.markDirty();
        sendMe(picker);
      }
    } }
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
});

// Cut trees of the wilderness grow back, so that there is wood near the door for everyone.
// Each column has its turn about every five minutes, one at a time.
every(1000, 'regrow', () => {
  const room = rooms.get(OPEN), all = room ? [...room.world.columns.keys()] : []; if (Math.random() > all.length / 300) return;
  const cx = all[Math.floor(Math.random() * all.length)], bodies = [...room.nearby(cx * 32 + 16)].map((c) => [...c.player.pos, HALF_W, BODY_H]);
  for (const m of room.mobs?.values() || []) bodies.push([m.x, m.y, m.k.w, m.k.h]);
  // never through a player, a monster or something that lies there
  const taken = (x, y) => bodies.some(([bx, by, w, h]) => bx + w > x - 1 && bx - w < x + 2 && by > y - 1 && by - h < y + 2) || [...room.drops.on(x, y)].length > 0;
  for (const [x, y, type, layer] of room.world.regrow(cx, taken)) broadcast(room, { t: 'block', x, y, type, layer, by: 0, quiet: true });
});

every(15000, 'keepalive', () => {
  for (const ws of wss.clients) {
    if (!ws.profile && !ws.authBusy && Date.now() - ws.connectedAt > SIGN_IN_TIMEOUT) { ws.close(4000); continue; }
    if (ws.isAlive === false) { ws.terminate(); continue; }
    ws.isAlive = false; try { ws.ping(); } catch {}
  }
});

const tidyGuests = () => forgetOldGuests().then((n) => { if (n) console.log(`[guest] forgot ${n} who did not come back`); }).catch((e) => console.error('[guest] tidying up:', e.message));
every(6 * 3600e3, 'guests', tidyGuests); setTimeout(tidyGuests, 60000).unref();

every(10000, 'autosave', () => {
  for (const room of rooms.values()) if (room.dirty) room.save();
  for (const ws of online.values()) saveProfile(ws.profile);
  features.save();
});

function saveAll() {
  for (const room of rooms.values()) room.save();
  for (const ws of online.values()) save(ws.profile);
  features.save(); writeAllNow();
}
let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log('\n[server] saving + shutting down...');
  saveAll();
  for (const ws of wss.clients) ws.close(1012); // "service restart": clients reconnect by themselves
  setTimeout(() => { writeAllNow(); process.exit(0); }, 300);
}
// deploy/update.sh sends this half a minute before it puts a new version in place
process.on('SIGUSR2', () => { for (const ws of online.values()) sys(ws, '🔧 The game gets an update in 30 seconds. Everything is saved, and you’ll be back in a moment.'); });
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('unhandledRejection', (e) => console.error('[error] in the background:', e)); // one player's request, not the state of the game
process.on('uncaughtException', (e) => { console.error('[fatal]', e); try { saveAll(); } finally { process.exit(1); } });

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
server4.listen(PORT, HOST, () => {
  console.log(`\n  CubicWorld → http://localhost:${PORT}${PRODUCTION ? '  (production)' : ''}\n`);
  if (ADMIN_CODE_IS_RANDOM) console.log(`  Admin code for this run: ${ADMIN_CODE}   (type /admin <code> in chat; set ADMIN_CODE, 12+ characters, to keep one)\n`);
  if (HOST !== '0.0.0.0') return;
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
if (HOST === '0.0.0.0') server6.listen(PORT, '::1');
