// Makes DATA_DIR/.snapshot: all saved files as they are at this moment, for
// deploy/backup.sh. They are links, so this takes no space and no time, and as
// the game never writes into a finished file (see storage.js), they don't change.
//   node server/snapshot.js          make it
//   node server/snapshot.js --done   remove it
import fs from 'fs';
import path from 'path';
import { DATA_DIR, WORLDS_DIR } from './storage.js';

const OUT = path.join(DATA_DIR, '.snapshot');
const unfinished = (name) => /\.(new|tmp)$/.test(name);

function link(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (a === OUT || unfinished(e.name)) continue;
    if (e.isDirectory()) { if (a !== WORLDS_DIR) link(a, b); } else if (e.isFile()) fs.linkSync(a, b);
  }
}
fs.rmSync(OUT, { recursive: true, force: true });
if (!process.argv.includes('--done')) {
  link(DATA_DIR, OUT);
  link(WORLDS_DIR, path.join(OUT, 'worlds'));
}
