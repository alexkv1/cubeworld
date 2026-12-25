// Bans and mutes, kept across restarts. name (lower case) -> { until, reason, by }
import path from 'path';
import { DATA_DIR, readJson, writeFileSafe } from './storage.js';

const FILE = path.join(DATA_DIR, 'moderation.json');
const saved = readJson(FILE, {});
const lists = { bans: new Map(Object.entries(saved.bans || {})), mutes: new Map(Object.entries(saved.mutes || {})) };

function persist() {
  try { writeFileSafe(FILE, JSON.stringify({ bans: Object.fromEntries(lists.bans), mutes: Object.fromEntries(lists.mutes) })); }
  catch (e) { console.error('[moderation] save failed', e.message); }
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
export const unban = (name) => remove('bans', name);
export const unmute = (name) => remove('mutes', name);
