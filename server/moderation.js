// Bans and mutes, kept across restarts. name (lower case) -> { until, reason, by }
import path from 'path';
import crypto from 'crypto';
import { DATA_DIR, readJson, writeFileSoon } from './storage.js';

const FILE = path.join(DATA_DIR, 'moderation.json');
const saved = readJson(FILE, {});
const lists = { bans: new Map(Object.entries(saved.bans || {})), mutes: new Map(Object.entries(saved.mutes || {})), networks: new Map(Object.entries(saved.networks || {})) };

function persist() {
  writeFileSoon(FILE, JSON.stringify({ bans: Object.fromEntries(lists.bans), mutes: Object.fromEntries(lists.mutes), networks: Object.fromEntries(lists.networks) }));
}
function active(list, name) {
  const key = String(name).toLowerCase();
  const entry = lists[list].get(key);
  if (!entry) return null;
  if (Date.now() < entry.until) return entry;
  lists[list].delete(key); persist();
  return null;
}
function add(list, name, seconds, by, reason = '') {
  lists[list].set(String(name).toLowerCase(), { until: Date.now() + seconds * 1000, by, reason });
  persist();
}
function remove(list, name) {
  const had = lists[list].delete(String(name).toLowerCase());
  if (had) persist();
  return had;
}

export const getBan = (name) => active('bans', name);
export const getMute = (name) => active('mutes', name);
export const ban = (name, seconds, by, reason) => add('bans', name, seconds, by, reason);
export const mute = (name, seconds, by) => add('mutes', name, seconds, by);
export const unban = (name) => { freeNetwork(name); return remove('bans', name); };
// A banned or muted player could be back in seconds with a new account. So for a day, or
// until it ends, nobody makes one from the address they had. Accounts that exist still work
// there, as an address can be a whole school. It is kept as a hash.
const NETWORK_BAN = 86400;
const networkKey = (ip) => crypto.createHash('sha256').update(`network ${ip}`).digest('hex').slice(0, 24);
function freeNetwork(name) { for (const [key, e] of lists.networks) if (e.name === String(name).toLowerCase()) lists.networks.delete(key); }
export function closeNetwork(ip, name, seconds) {
  for (const [key, e] of lists.networks) if (e.until < Date.now()) lists.networks.delete(key);
  const key = networkKey(ip), until = Date.now() + Math.min(seconds, NETWORK_BAN) * 1000;
  if (lists.networks.get(key)?.until > until) return; // a mute doesn't shorten a ban
  lists.networks.set(key, { until, name: String(name).toLowerCase() });
  persist();
}
export const newAccountsBlocked = (ip) => !!active('networks', networkKey(ip));
export const unmute = (name) => { freeNetwork(name); return remove('mutes', name); };
