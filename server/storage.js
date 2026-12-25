// Where saved data lives, and crash-safe JSON files.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
export const WORLDS_DIR = path.resolve(process.env.WORLDS_DIR || path.join(ROOT, 'worlds'));
export const PLAYERS_DIR = path.join(DATA_DIR, 'players');
fs.mkdirSync(PLAYERS_DIR, { recursive: true });
fs.mkdirSync(WORLDS_DIR, { recursive: true });

// Files to write in the background, so that a slow disk never holds up the game.
// All that wait at one moment are written next to the old ones first, then swapped
// in together: a crash can't keep one half of a trade and lose the other.
const waiting = new Map(), writing = new Map(); // file -> text
const started = new Set(); // files with a .new beside them
let busy = false;
export function writeFileSoon(file, text) {
  waiting.set(file, text);
  if (!busy) { busy = true; setImmediate(writeWaiting); }
}
async function writeWaiting() {
  for (const [file, text] of waiting) writing.set(file, text);
  waiting.clear();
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
  for (const [file, text] of [...writing, ...waiting]) if (!waiting.has(file) || waiting.get(file) === text) {
    try { writeFileSafe(file, text); } catch (e) { console.error(`[storage] could not write ${file}: ${e.message}`); }
  }
  for (const file of started) try { fs.unlinkSync(`${file}.new`); } catch {} // what was under way is not needed any more
}

// Write to a temporary file, then swap it in: a crash mid-write leaves the old
// file intact instead of half a new one.
export function writeFileSafe(file, text) {
  waiting.delete(file); writing.delete(file); // this is newer
  const tmp = `${file}.tmp`;
  const fd = fs.openSync(tmp, 'w', 0o600);
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}

// Returns `fallback` when the file does not exist. A damaged file is set aside
// (never overwritten) and reported.
export function readJson(file, fallback = null) {
  let text = waiting.get(file) ?? writing.get(file);
  try { text ??= fs.readFileSync(file, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
  try { return JSON.parse(text); }
  catch (e) {
    const aside = `${file}.damaged-${Date.now()}`;
    fs.renameSync(file, aside);
    console.error(`[storage] ${file} is damaged (${e.message}); moved to ${aside}`);
    return fallback;
  }
}
