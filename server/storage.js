// Where saved data lives: in a MySQL database when DB_HOST is set (see db.js), else in
// crash-safe JSON files. Everything is known by its file name either way.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
export const WORLDS_DIR = path.resolve(process.env.WORLDS_DIR || path.join(ROOT, 'worlds'));
export const PLAYERS_DIR = path.join(DATA_DIR, 'players');
export const GUESTS_DIR = path.join(DATA_DIR, 'guests');
export const OPEN_DIR = path.join(WORLDS_DIR, 'open'); // the wilderness

const secret = (name) => (process.env[`${name}_FILE`] ? fs.readFileSync(process.env[`${name}_FILE`], 'utf8').trim() : process.env[name]);
const db = process.env.DB_HOST ? await (await import('./db.js')).openDatabase({
  connection: { host: process.env.DB_HOST, port: Number(process.env.DB_PORT) || 3306, user: process.env.DB_USER || 'game', password: secret('DB_PASSWORD'), database: process.env.DB_NAME || 'cubicworld' },
  dataDir: DATA_DIR, worldsDir: WORLDS_DIR,
}) : null;
if (!db) for (const dir of [PLAYERS_DIR, GUESTS_DIR, OPEN_DIR]) fs.mkdirSync(dir, { recursive: true });
const TABLE = new Map([[PLAYERS_DIR, 'players'], [GUESTS_DIR, 'guests'], [OPEN_DIR, 'wilderness'], [WORLDS_DIR, 'worlds'], [DATA_DIR, 'server']]);
const row = (file) => [TABLE.get(path.dirname(file)), path.basename(file, '.json')];

// What to write in the background, so that a slow disk never holds up the game.
// All that waits at one moment goes into the database in one transaction. Files are
// written next to the old ones first, then swapped in together: a crash can't keep one half of a trade and lose the other.
const waiting = new Map(), writing = new Map(); // file -> text
const started = new Set(); // files with a .new beside them
let busy = false;
export function writeFileSoon(file, text) {
  waiting.set(file, text);
  if (!busy) { busy = true; setImmediate(() => setImmediate(writeWaiting)); } // players are added at the end of a turn, see saveProfile()
}
async function writeWaiting() {
  for (const [file, text] of waiting) writing.set(file, text);
  waiting.clear();
  if (db) {
    let failed = false;
    const again = (file, text) => { failed = true; if (!waiting.has(file)) waiting.set(file, text); }; // a little later
    try {
      const refused = await db.write([...writing].map(([file, text]) => [...row(file), text]));
      for (const [table, key, why] of refused) { console.error(`[storage] could not write ${table} ${key}: ${why}`); for (const [file, text] of writing) if (row(file).join() === `${table},${key}`) again(file, text); }
    } catch (e) { console.error(`[storage] could not write: ${e.message}`); for (const [file, text] of writing) again(file, text); }
    writing.clear();
    if (waiting.size) setTimeout(writeWaiting, failed ? 3000 : 0); else busy = false;
    return;
  }
  const todo = [...writing], failed = [];
  const work = async () => {
    for (let job; (job = todo.pop());) {
      const [file, text] = job;
      try {
        started.add(file); const f = await fs.promises.open(`${file}.new`, 'w', 0o600);
        try { await f.writeFile(text); await f.sync(); } finally { await f.close(); }
      } catch (e) { failed.push(file); console.error(`[storage] could not write ${file}: ${e.message}`); }
    }
  };
  await Promise.all([work(), work(), work()]);
  for (const [file, text] of writing) {
    try { if (failed.includes(file)) throw new Error('not written'); fs.renameSync(`${file}.new`, file); started.delete(file); }
    catch { if (!waiting.has(file)) waiting.set(file, text); } // try again a little later
  }
  writing.clear();
  if (waiting.size) setTimeout(writeWaiting, failed.length ? 3000 : 0); else busy = false;
}
// Before the program ends: write what is left right now.
export function writeAllNow() {
  if (db) {
    const all = new Map([...writing, ...waiting]); if (!all.size) return;
    try { db.writeNow([...all].map(([file, text]) => [...row(file), text])); writing.clear(); waiting.clear(); } catch (e) { console.error(`[storage] could not write: ${e.message}`); }
    return;
  }
  for (const [file, text] of [...writing, ...waiting]) if (!waiting.has(file) || waiting.get(file) === text) {
    try { writeFileSafe(file, text); } catch (e) { console.error(`[storage] could not write ${file}: ${e.message}`); }
  }
  for (const file of started) try { fs.unlinkSync(`${file}.new`); } catch {} // what was under way is not needed any more
}

// Write to a temporary file, then swap it in: a crash mid-write leaves the old
// file intact instead of half a new one.
export function writeFileSafe(file, text) {
  if (db) { const [no] = db.writeNow([[...row(file), text]]); if (no) throw new Error(no[2]); waiting.delete(file); writing.delete(file); return; }
  waiting.delete(file); writing.delete(file); // this is newer
  const tmp = `${file}.tmp`;
  const fd = fs.openSync(tmp, 'w', 0o600);
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}

// Write `text` at a new place and remove the old one. In the database both or neither
// happen; with files, a crash in between leaves the old one as well.
export function moveFileSafe(from, to, text) {
  if (db) { db.move(row(from), [...row(to), text]); for (const f of [from, to]) { waiting.delete(f); writing.delete(f); } return; }
  writeFileSafe(to, text);
  waiting.delete(from); writing.delete(from); fs.rmSync(from, { force: true });
}
// Guests who have not been back for `days`, or for one day if they had done nothing yet.
export async function forgetGuests(days) {
  if (db) return db.forgetGuests(days);
  let gone = 0;
  for (const f of await fs.promises.readdir(GUESTS_DIR)) {
    const file = path.join(GUESTS_DIR, f), age = (Date.now() - (await fs.promises.stat(file)).mtimeMs) / 86400e3;
    if (age < 1 || waiting.has(file) || writing.has(file)) continue;
    let used = false; try { used = JSON.parse(await fs.promises.readFile(file, 'utf8')).xp > 0; } catch { /* not a whole record */ }
    if (age >= days || !used) { await fs.promises.rm(file, { force: true }); gone++; }
  }
  return gone;
}

// Returns `fallback` when the file does not exist. A damaged file is set aside
// (never overwritten) and reported.
// `strict`: throw instead, and leave it where it is.
export function readJson(file, fallback = null, strict = false) {
  let text = waiting.get(file) ?? writing.get(file);
  if (db) { text ??= db.read(...row(file)); return text === null ? fallback : JSON.parse(text); }
  try { text ??= fs.readFileSync(file, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
  try { return JSON.parse(text); }
  catch (e) { if (strict) throw e; setAside(file, e.message); return fallback; }
}
export function isSaved(file) { return waiting.has(file) || writing.has(file) || (db ? db.has(...row(file)) : fs.existsSync(file)); }
// Keep something that can't be used for a person to look at, so it is not overwritten.
export function setAside(file, why) {
  if (db) { db.setAside(...row(file)); console.error(`[storage] ${row(file).join(' ')} is damaged (${why}); moved to the table "damaged"`); return; }
  const aside = `${file}.damaged-${Date.now()}`;
  fs.renameSync(file, aside);
  console.error(`[storage] ${file} is damaged (${why}); moved to ${aside}`);
}
