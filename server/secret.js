// Where the ore, the gems and the treasure lie. The shape of the land comes from a number
// that every browser has (shared/terrain.js), so anyone could work out what is at any place.
// What is worth finding comes from a secret instead, made on the first start and kept with
// the rest of the saved data. Each part of the world gets a number of its own from it, so
// working out one of them says nothing about the next.
import crypto from 'crypto';
import path from 'path';
import { SEED } from '../shared/terrain.js';
import { DATA_DIR, readJson, writeFileSafe } from './storage.js';

const FILE = path.join(DATA_DIR, 'secret.json');
function load() {
  if (process.env.WORLD_SECRET === 'none') return null; // for tests, which look at the same places every time
  const saved = readJson(FILE, null, true); if (saved) return saved.world; // a broken one must stop the server, not move all the ore
  const world = crypto.randomBytes(32).toString('hex'); writeFileSafe(FILE, JSON.stringify({ world })); return world;
}
const secret = load(), known = new Map();

// The number for part `n` of a kind, for hash2().
export function hiddenSeed(kind, n) {
  if (!secret) return SEED;
  const key = `${kind} ${n}`; let v = known.get(key);
  if (v === undefined) {
    if (known.size > 20000) known.clear();
    known.set(key, v = crypto.createHmac('sha256', secret).update(key).digest().readInt32LE(0));
  }
  return v;
}
