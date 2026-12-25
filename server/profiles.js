// Player accounts: persisted identity, inventory, gems, role and equipped
// cosmetics/tools. Stored one JSON file per player under data/players/.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { STARTER_INVENTORY, STARTER_GEMS, BASE_SLOTS, SLOT_STEP } from '../shared/items.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const PLAYERS_DIR = path.join(DATA_DIR, 'players');
fs.mkdirSync(PLAYERS_DIR, { recursive: true });

const META_FILE = path.join(DATA_DIR, 'meta.json');
function readMeta() { try { return JSON.parse(fs.readFileSync(META_FILE, 'utf8')); } catch { return { count: 0 }; } }
function writeMeta(m) { try { fs.writeFileSync(META_FILE, JSON.stringify(m)); } catch {} }

export const ROLES = { player: 0, mod: 1, admin: 2 };
export function roleRank(role) { return ROLES[role] ?? 0; }

function safeName(name) {
  return String(name || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
}
function fileFor(name) { return path.join(PLAYERS_DIR, safeName(name).toLowerCase() + '.json'); }

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString('hex');
}

export function profileExists(name) {
  return fs.existsSync(fileFor(name));
}

// Authenticate or register. Returns { ok, profile?, error? }.
export function authenticate(name, password) {
  const clean = safeName(name);
  if (clean.length < 2) return { ok: false, error: 'Name must be 2-16 letters/numbers.' };
  const file = fileFor(clean);

  if (fs.existsSync(file)) {
    let p;
    try { p = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch { return { ok: false, error: 'Corrupt profile.' }; }
    if (p.passHash) {
      const attempt = hashPassword(password, p.salt);
      if (attempt !== p.passHash) return { ok: false, error: 'Wrong password.' };
    }
    migrate(p);
    return { ok: true, profile: p };
  }

  // Register a new account.
  const meta = readMeta();
  const isFirst = (meta.count || 0) === 0;
  const salt = crypto.randomBytes(8).toString('hex');
  const profile = {
    name: clean,
    salt,
    passHash: password ? hashPassword(password, salt) : '',
    role: isFirst ? 'admin' : 'player', // the very first account owns the server
    gems: STARTER_GEMS,
    inventory: { ...STARTER_INVENTORY },
    equipped: { tool: null, hat: null, face: null, back: null, hand: null, feet: null, body: null },
    created: Date.now(),
  };
  meta.count = (meta.count || 0) + 1;
  writeMeta(meta);
  save(profile);
  return { ok: true, profile, created: true, admin: isFirst };
}

function migrate(p) {
  if (!p.inventory) p.inventory = {};
  if (typeof p.gems !== 'number') p.gems = 0;
  if (!p.equipped) p.equipped = {};
  for (const s of ['tool', 'hat', 'face', 'back', 'hand', 'feet', 'body']) if (!(s in p.equipped)) p.equipped[s] = null;
  if (!p.role) p.role = 'player';
  // accounts from before backpack limits keep room for everything they own
  if (!p.slots) p.slots = Math.max(BASE_SLOTS, Math.ceil((Object.keys(p.inventory).length + SLOT_STEP) / SLOT_STEP) * SLOT_STEP);
}

export function save(profile) {
  try { fs.writeFileSync(fileFor(profile.name), JSON.stringify(profile)); } catch (e) { console.error('save profile failed', e.message); }
}

// --- inventory helpers ---------------------------------------------------
const EQUIP_SLOTS = ['tool', 'hat', 'face', 'back', 'hand', 'feet', 'body'];
// Backpack slots: one per kind of item. `ids` = everything about to arrive.
export function slotsOf(profile) { return profile.slots || BASE_SLOTS; }
export function canHold(profile, ...ids) {
  const fresh = new Set(ids.filter((id) => !profile.inventory[id]));
  return !fresh.size || Object.keys(profile.inventory).length + fresh.size <= slotsOf(profile);
}
export function addItem(profile, id, count = 1) {
  if (count <= 0) return;
  profile.inventory[id] = (profile.inventory[id] || 0) + count;
}
export function removeItem(profile, id, count = 1) {
  const have = profile.inventory[id] || 0;
  if (!(count > 0) || have < count) return false;
  if (have === count) {
    delete profile.inventory[id];
    // you can't keep wearing or using something you no longer own
    for (const s of EQUIP_SLOTS) if (profile.equipped && profile.equipped[s] === id) profile.equipped[s] = null;
  }
  else profile.inventory[id] = have - count;
  return true;
}
export function hasItem(profile, id, count = 1) {
  return (profile.inventory[id] || 0) >= count;
}
export function addGems(profile, n) { profile.gems = Math.max(0, (profile.gems || 0) + n); }
export function spendGems(profile, n) { if ((profile.gems || 0) < n) return false; profile.gems -= n; return true; }
