// Player accounts: persisted identity, inventory, gems, role and equipped
// cosmetics/tools. Stored as one record per player, see storage.js.
import { oldSeedsInBag } from './oldseeds.js';
import path from 'path';
import crypto from 'crypto';
import { promisify } from 'util';
import { getItem, STARTER_INVENTORY, STARTER_GEMS, BASE_SLOTS, SLOT_STEP } from '../shared/items.js';
import { isGuest } from '../shared/guests.js';
import { DATA_DIR, PLAYERS_DIR, GUESTS_DIR, readJson, isSaved, writeFileSafe, writeFileSoon, moveFileSafe, forgetGuests } from './storage.js';

const scrypt = promisify(crypto.scrypt);
const META_FILE = path.join(DATA_DIR, 'meta.json');

export const MIN_PASSWORD = 8, MAX_PASSWORD = 128;
const SESSION_DAYS = 30, MAX_SESSIONS = 5;

export const ROLES = { player: 0, mod: 1, admin: 2 };
export function roleRank(role) { return Object.hasOwn(ROLES, role) ? ROLES[role] : 0; }

export function safeName(name) {
  return String(name || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
}
// The name of an account, or of a guest as it is.
export function knownName(name) { return typeof name === 'string' && isGuest(name) ? name : safeName(name); }
function fileFor(name) { return path.join(isGuest(name) ? GUESTS_DIR : PLAYERS_DIR, knownName(name).toLowerCase() + '.json'); }
export function profileExists(name) { return knownName(name) !== '' && isSaved(fileFor(name)); }

// Load a profile from disk, or null. Callers must use the live object instead
// when the player is online, or the two copies will overwrite each other.
export function loadProfile(name) {
  if (!knownName(name)) return null;
  const p = readJson(fileFor(name));
  if (p) migrate(p);
  return p;
}

// --- passwords -----------------------------------------------------------
// Hashing runs off the main thread, a few at a time, so a burst of logins
// cannot freeze the game for everyone else.
const MAX_HASHING = 3, MAX_WAITING = 60;
let hashing = 0;
const waiting = [];
async function hashPassword(password, salt) {
  if (hashing >= MAX_HASHING) {
    if (waiting.length >= MAX_WAITING) throw new BusyError();
    await new Promise((resolve) => waiting.push(resolve)); // the slot is handed over
  } else hashing++;
  try { return await scrypt(String(password), salt, 32); }
  finally { const next = waiting.shift(); if (next) next(); else hashing--; }
}
export class BusyError extends Error {}

export async function passwordMatches(profile, password) {
  if (!profile.passHash) return false;
  const attempt = await hashPassword(password, profile.salt);
  const known = Buffer.from(profile.passHash, 'hex');
  return known.length === attempt.length && crypto.timingSafeEqual(known, attempt);
}

// The first ones anybody tries.
const COMMON = new Set(['password', 'password1', 'password12', 'password123', 'passw0rd', '12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', '12341234', 'qwertyui', 'qwertyuiop', 'qwerty123', 'qwerty12', 'asdfghjk', 'asdfasdf', '1q2w3e4r', '1qaz2wsx', 'iloveyou', 'sunshine', 'princess', 'football', 'baseball', 'superman', 'trustno1', 'minecraft', 'abcdefgh', 'abcd1234', 'abc12345', 'letmein1', 'welcome1', 'cubicworld', 'growtopia', 'terraria']);
export function passwordProblem(name, password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) return `Choose a password of at least ${MIN_PASSWORD} characters.`;
  if (password.length > MAX_PASSWORD) return `Passwords can be at most ${MAX_PASSWORD} characters.`;
  if (COMMON.has(password.toLowerCase())) return 'Too many people use that password. Choose another one.';
  if (password.toLowerCase() === safeName(name).toLowerCase()) return 'Your password can’t be your player name.';
  return null;
}

// Sets a new password and signs the account out everywhere.
export async function setPassword(profile, password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await hashPassword(password, salt);
  profile.salt = salt;
  profile.passHash = hash.toString('hex');
  profile.sessions = [];
}

// --- staying signed in ---------------------------------------------------
// The browser keeps a random token; only its hash is stored here.
const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

export function createSession(profile) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  profile.sessions = profile.sessions.filter((s) => s.expires > now).slice(-(MAX_SESSIONS - 1));
  profile.sessions.push({ hash: hashToken(token), expires: now + SESSION_DAYS * 86400e3 });
  return token;
}
export function sessionValid(profile, token) {
  if (typeof token !== 'string' || !token) return false;
  const hash = hashToken(token), now = Date.now();
  return profile.sessions.some((s) => s.hash === hash && s.expires > now);
}
export function endSession(profile, token) {
  const hash = hashToken(token);
  profile.sessions = profile.sessions.filter((s) => s.hash !== hash);
}

// Guests have no password, so losing their token would be losing everything: each visit renews it.
export function renewSession(profile, token) {
  const hash = hashToken(token);
  for (const s of profile.sessions) if (s.hash === hash) s.expires = Date.now() + SESSION_DAYS * 86400e3;
}

// --- registration --------------------------------------------------------
function newProfile(name) {
  return {
    name, salt: '', passHash: '', sessions: [], role: 'player',
    gems: STARTER_GEMS,
    inventory: { ...STARTER_INVENTORY },
    equipped: { tool: null, hat: null, face: null, back: null, hand: null, feet: null, body: null },
    created: Date.now(), step: 0,
  };
}
const TAKEN = 'That name is already taken. Try another one, or log in if it’s yours.';
// Why there can't be a new account with this name and password, or null.
export function accountProblem(name, password) {
  const clean = safeName(name);
  if (clean.length < 2 || clean !== name) return 'Names are 2–16 letters, numbers or underscores.';
  if (clean in {} || clean.toLowerCase() in {}) return 'That name is reserved. Try another one.'; // "constructor" and the like, which every object has
  return passwordProblem(clean, password) || (profileExists(clean) ? TAKEN : null);
}
// Saves an account with `keep`, and counts it. The first one on a fresh server becomes
// admin when `firstIsAdmin` is set.
function addAccount(profile, firstIsAdmin, keep) {
  const meta = readJson(META_FILE, { count: 0 });
  if (firstIsAdmin && !meta.count) profile.role = 'admin';
  if (!keep()) return false;
  writeFileSafe(META_FILE, JSON.stringify({ ...meta, count: (meta.count || 0) + 1 }));
  return true;
}

// Returns { profile } or { error }.
export async function register(name, password, { firstIsAdmin = false } = {}) {
  const problem = accountProblem(name, password);
  if (problem) return { error: problem };
  const profile = newProfile(name);
  await setPassword(profile, password);
  // someone else may have taken the name while we were hashing
  if (profileExists(name)) return { error: TAKEN };
  return addAccount(profile, firstIsAdmin, () => save(profile, true)) ? { profile } : { error: 'Your account could not be saved. Please try again.' };
}

// --- guests ----------------------------------------------------------------
export function newGuest() {
  for (;;) {
    const name = `Guest-${crypto.randomInt(100000, 1000000)}`;
    if (!profileExists(name)) return newProfile(name);
  }
}
// Turns a guest into an account that keeps everything. Changes `profile` itself, which
// is in use while its player walks on. `present()`: are they still there?
// Returns {} or { error }.
export async function claim(profile, name, password, { firstIsAdmin = false, present }) {
  const problem = accountProblem(name, password);
  if (problem) return { error: problem };
  const scratch = {};
  await setPassword(scratch, password);
  if (!present()) return { error: 'You left before it was done.' };
  if (profileExists(name)) return { error: TAKEN };
  const before = { ...profile }, from = fileFor(profile.name);
  try {
    addAccount(Object.assign(profile, scratch, { name }), firstIsAdmin, () => { const text = JSON.stringify(profile); moveFileSafe(from, fileFor(name), text); lastSaved.set(profile, text); return true; });
  } catch (e) {
    console.error('save guest as account failed', e.message);
    let saved = false; try { saved = profileExists(name); } catch { /* the database is away */ }
    if (saved) return {}; // only the counting failed
    Object.assign(profile, before); return { error: 'Your account could not be saved. Please try again.' };
  }
  return {};
}
export const forgetOldGuests = () => forgetGuests(SESSION_DAYS);

function migrate(p) {
  if (!p.inventory) p.inventory = {};
  oldSeedsInBag(p.inventory);
  if (typeof p.gems !== 'number') p.gems = 0;
  if (!p.equipped) p.equipped = {};
  for (const s of ['tool', 'hat', 'face', 'back', 'hand', 'feet', 'body']) if (!(s in p.equipped)) p.equipped[s] = null;
  if (!p.role) p.role = 'player';
  if (!Array.isArray(p.sessions)) p.sessions = [];
  // accounts from before backpack limits keep room for everything they own
  if (!p.slots) p.slots = Math.max(BASE_SLOTS, Math.ceil((Object.keys(p.inventory).length + SLOT_STEP) / SLOT_STEP) * SLOT_STEP);
}

// Writes the profile if it changed since the last save, in the background unless
// it has to be there `now`. Returns false on failure.
const lastSaved = new WeakMap();
export function save(profile, now = false) {
  const text = JSON.stringify(profile);
  if (lastSaved.get(profile) === text) return true;
  try { (now ? writeFileSafe : writeFileSoon)(fileFor(profile.name), text); lastSaved.set(profile, text); return true; }
  catch (e) { console.error('save profile failed', e.message); return false; }
}

// --- inventory helpers ---------------------------------------------------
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
    // you can't keep wearing or using something you no longer have
    for (const slot of Object.keys(profile.equipped)) if (profile.equipped[slot] === id) profile.equipped[slot] = null;
  } else profile.inventory[id] = have - count;
  return true;
}
export function hasItem(profile, id, count = 1) {
  return (profile.inventory[id] || 0) >= count;
}
export function addGems(profile, n) { profile.gems = Math.max(0, (profile.gems || 0) + n); }
export function spendGems(profile, n) { if ((profile.gems || 0) < n) return false; profile.gems -= n; return true; }

// A better tool or piece of gear goes straight into use, unless something
// without strength of its own, picked for its looks, is in its place.
// Returns what to tell the player.
export function wearNew(p, id) {
  const d = getItem(id), eq = p.equipped;
  if (d.kind === 'tool' && !d.util && d.power > (getItem(eq.tool)?.power || 1)) { eq.tool = id; return ' It’s in use now.'; }
  const strength = (i) => { const o = getItem(i); return (o && (o.damage || o.armor)) || 0; }, was = getItem(eq[d.slot]);
  if (was?.damage && d.damage && was.style !== d.style) return ''; // another kind of weapon is a matter of taste
  if (d.kind === 'cosmetic' && strength(id) > strength(eq[d.slot]) && (!eq[d.slot] || strength(eq[d.slot]))) { eq[d.slot] = id; return ' You’re wearing it now.'; }
  return '';
}
