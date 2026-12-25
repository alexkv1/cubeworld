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

// Write to a temporary file, then swap it in: a crash mid-write leaves the old
// file intact instead of half a new one.
export function writeFileSafe(file, text) {
  const tmp = `${file}.tmp`;
  const fd = fs.openSync(tmp, 'w', 0o600);
  try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}

// Returns `fallback` when the file does not exist. A damaged file is set aside
// (never overwritten) and reported.
export function readJson(file, fallback = null) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
  try { return JSON.parse(text); }
  catch (e) {
    const aside = `${file}.damaged-${Date.now()}`;
    fs.renameSync(file, aside);
    console.error(`[storage] ${file} is damaged (${e.message}); moved to ${aside}`);
    return fallback;
  }
}
