// Growtopia-style features, kept apart from the core loop in server/index.js.
// index.js hands over a few of its own functions and calls the hooks returned
// here; every message a feature acts on is checked against the live world and
// profile, never against what the browser claims.
import { blockSpecial } from '../../shared/blocks.js';
import { makeDialogs } from './dialogs.js';
import { makeTrade } from './trade.js';
import { makeSocial } from './social.js';
import { makeWorlds } from './worlds.js';
import { makeBlocks } from './blocks.js';
import { makeItems } from './items.js';
import { makeProgress } from './progress.js';
import { makeGuilds } from './guilds.js';
import { makeGames } from './games.js';
import { makeEvents } from './events.js';
import { makeMobs } from './mobs.js';
import { makeJobs } from './jobs.js';
import { makeFurnace } from './furnace.js';
import { makeGoals } from './goals.js';
import { makeStars } from './stars.js';
import { makeBases } from './bases.js';
import { makeTreasure } from './treasure.js';
import { makeSetup } from './setup.js';
import { makeHazards } from './hazards.js';
import { makeWays } from './ways.js';
import { makeLikes } from './likes.js';
import { makeGarden } from './garden.js';
import { makeWands } from './wands.js';
import { makeFights } from './fights.js';
import { makeAuras } from './auras.js';

export function makeFeatures(core) {
  // core: send, broadcast, find, online, rooms, enterWorld, leaveRoom, teleport, travel, needsAccount, near, barredAt, canBuildAt, outranks, country,
  //       isStaff, isMuted, levelFor, gainXp, spawnDrop, treeView, sendMe, saveProfile, dataDir
  const g = { ...core };
  g.say = (ws, text) => core.send(ws, { t: 'system', text });
  // Pass the player or x it is about: in the Open World only those nearby hear it.
  g.tellRoom = (room, text, at = null) => core.broadcast(room, { t: 'system', text }, null, at);
  // Owns this world, or has the same rights: mods and admins do, in every world.
  g.rules = (ws, w = ws.roomRef.world) => w.owner === ws.profile.name || core.isStaff(ws.profile);
  // Whoever is thrown moves at full speed for a moment, also under a spell or in the frost.
  const FLUNG_MS = 1200;
  g.blow = (ws) => { ws.flungUntil = Date.now() + FLUNG_MS; core.blow(ws); };
  const pace = (ws) => (Date.now() < (ws.flungUntil || 0) ? 1 : Math.min(g.wands.pace(ws), g.auras.pace(ws)));
  g.commit = (ws) => core.saveProfile(ws.profile);
  g.refresh = (ws) => { core.sendMe(ws); core.saveProfile(ws.profile); };
  g.saveRoom = (room, ws) => room.save(ws); // the Open World saves only what is near the player
  g.cleanChat = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  g.removeFrom = (ws, by, why) => { const { name } = ws.roomRef.world; core.leaveRoom(ws); core.send(ws, { t: 'exited', kicked: true, world: name, by, reason: why }); };
  // What to remember about a player for a while, even if they connect again.
  const memos = new Map(); let swept = 0;
  g.memo = (ws) => { const k = ws.profile.name; let m = memos.get(k); if (!m) memos.set(k, m = {}); m.used = Date.now(); return m; };
  const forget = (now) => { if (now - swept < 60000) return; swept = now; for (const [k, m] of memos) if (now - m.used > 3600000) memos.delete(k); };
  // At most `n` calls of a kind per `ms`, per account.
  g.tooFast = (ws, kind, n, ms) => {
    const now = Date.now(), all = (g.memo(ws).pace ||= {}), times = (all[kind] || []).filter((t) => now - t < ms);
    if (times.length >= n) { all[kind] = times; return true; }
    times.push(now); all[kind] = times; return false;
  };
  // A guest got an account, and with it another name.
  const claimedAccount = (ws, was) => { const m = memos.get(was); if (m) { memos.delete(was); memos.set(ws.profile.name, m); } if (ws.roomRef) g.progress.daily(ws); };
  g.dialogs = makeDialogs(core.send, g.memo);
  g.trade = makeTrade(g); g.social = makeSocial(g); g.worlds = makeWorlds(g); g.blocks = makeBlocks(g);
  g.items = makeItems(g); g.progress = makeProgress(g); g.guilds = makeGuilds(g, core.dataDir);
  g.games = makeGames(g); g.events = makeEvents(g); g.mobs = makeMobs(g); g.jobs = makeJobs(g); g.furnace = makeFurnace(g); g.goals = makeGoals(g); g.stars = makeStars(g); g.setup = makeSetup(g); g.bases = makeBases(g); g.ways = makeWays(g); g.treasure = makeTreasure(g); g.hazards = makeHazards(g);
  g.likes = makeLikes(g, core.dataDir); g.garden = makeGarden(); g.wands = makeWands(g); g.fights = makeFights(g); g.auras = makeAuras(g);
  g.track = (ws, stat, n = 1) => { g.progress.track(ws, stat, n); g.guilds.track(ws, stat, n); };

  g.menu = (ws, what) => {
    const fn = { __proto__: null, friends: g.social.friends, quests: g.progress.openQuests, achievements: g.progress.openAchievements, tokens: g.progress.openTokens, backpack: g.progress.openBackpack, guild: g.guilds.open, event: g.events.open, me: (w) => g.social.card(w, w), world: (w) => w.roomRef && (w.roomRef.world.open ? g.bases.open(w) : g.worlds.worldLock(w)) }[what];
    if (fn) fn(ws);
  };

  function wrench(ws, m) {
    const room = ws.roomRef; if (!room || ws.trade) return;
    if (m.player !== undefined) { for (const c of room.nearby(ws.player.pos[0])) if (c.player.id === m.player) return g.social.card(ws, c); return; }
    const x = m.x | 0, y = m.y | 0; if (!g.near(ws, x, y)) { if (g.barredAt(ws, x, y)) g.say(ws, 'You are blacklisted in this area.'); return; }
    const sp = blockSpecial(room.world.get(x, y, 'fg'));
    if (sp === 'worldlock') g.worlds.worldLock(ws); else if (sp === 'lock') g.worlds.areaLock(ws, x, y); else if (!g.setup.open(ws, x, y) && !g.blocks.configure(ws, x, y)) g.say(ws, 'Nothing to set up here. Try a lock, door, sign, machine or player.');
  }

  return {
    treasure: g.treasure.open,
    handlers: {
      dialog: (ws, m) => g.dialogs.answer(ws, m),
      wrench,
      use: (ws, m) => { if (!ws.trade) g.items.use(ws, m.item | 0, m.x | 0, m.y | 0, m.player, [m.x, m.y]); },
      menu: (ws, m) => { if (!ws.trade) g.menu(ws, String(m.what)); },
      strike: (ws, m) => (m.mob === undefined ? g.fights.strike(ws, m.id) : g.mobs.strike(ws, m.mob)),
      shoot: (ws, m) => g.fights.shoot(ws, m.a),
      respawn: (ws) => { if (ws.roomRef && !ws.trade) g.worlds.command(ws, 'respawn', []); },
      like: (ws) => g.likes.like(ws),
      worldlist: (ws) => g.worlds.sendList(ws),
    },
    command: (ws, cmd, parts, rest) => (cmd === 'event' && (g.events.open(ws), true)) || g.mobs.command(ws, cmd, parts) || g.wands.command(ws, cmd, parts) || g.auras.command(ws, cmd, parts) || g.stars.command(ws, cmd) || g.social.command(ws, cmd, parts, rest) || g.worlds.command(ws, cmd, parts) || g.guilds.command(ws, cmd, parts, rest) || g.bases.command(ws, cmd),
    refuseEntry: g.worlds.refuse, claimedAccount,
    // extra fields for the 'init' message; replaces the private tile data
    initFields: (room) => ({ tiles: room.world.open ? {} : g.blocks.publicTiles(room.world.tiles), meta: g.worlds.publicMeta(room.world) }),
    entered: (ws) => { g.worlds.entered(ws); g.progress.daily(ws); g.events.entered(ws); g.mobs.entered(ws); g.stars.entered(ws); g.ways.entered(ws); g.likes.entered(ws); g.garden.welcome(ws, g.say); g.wands.entered(ws); g.auras.entered(ws); },
    left: (ws) => { g.trade.leave(ws); g.items.stop(ws); g.games.leave(ws); g.mobs.left(ws); g.auras.left(ws); if (ws.dialog) g.dialogs.close(ws); },
    publicTiles: g.blocks.publicTiles, mobsIn: g.mobs.inColumn, grown: g.mobs.grown, bases: g.bases,
    holds: g.blocks.holds,
    placed: g.blocks.placed,
    broken: g.blocks.broken,
    punched: g.blocks.punched,
    interact: g.blocks.open,
    claimed: g.worlds.claimed, released: g.worlds.released,
    track: g.track, grew: g.progress.grew, garden: g.garden, goal: g.goals.goal,
    hears: g.social.hears,
    cleanChat: g.cleanChat,
    busy: (ws) => !!ws.trade,
    spell: g.wands.view, stops: g.wands.stops, isFrozen: g.wands.isFrozen, pace, aura: g.auras.view,
    moved: (ws) => { g.games.moved(ws); g.progress.explored(ws); g.goals.moved(ws); }, stopRace: g.games.stopRace,
    tick: (now) => { forget(now); g.items.tick(now); g.games.tick(now); g.events.tick(now); g.blocks.tick(now); g.likes.tick(); },
    fastTick: (now) => { g.mobs.tick(now); g.fights.tick(now); g.hazards.tick(now); g.stars.tick(now); g.wands.tick(now); g.auras.tick(now); g.ways.tick(now); },
    save: () => { g.guilds.save(); g.likes.save(); },
  };
}
