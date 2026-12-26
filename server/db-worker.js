// Runs in its own thread and talks to MySQL, see db.js.
//
// Every record is one JSON document: players, guests (who have no account yet), worlds, wilderness (one row for each strip
// of 32 tiles that somebody changed) and server (guilds, bans and the like). The other
// columns are worked out from it by MySQL, for people who look around in the database.
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { workerData } from 'node:worker_threads';
import mysql from 'mysql2/promise';

// Changes to the tables, in order. A database is brought up to date when the game starts, so
// a new version only has to add its step at the end: a list of SQL statements, or a function
// that gets the connection. Never change a step that is already live.
const { settings, flag, port } = workerData, CHUNK = 200, START_MS = 180000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const from = (type, field) => `${type} AS (NULLIF(data->>'$.${field}', 'null')) VIRTUAL`;
const changed = 'changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP';
const TABLES = {
  players: ['name', `name VARCHAR(16) PRIMARY KEY, data JSON NOT NULL, role ${from('VARCHAR(10)', 'role')}, gems ${from('BIGINT', 'gems')}, xp ${from('BIGINT', 'xp')}, ${changed}`],
  guests: ['name', `name VARCHAR(16) PRIMARY KEY, data JSON NOT NULL, xp ${from('BIGINT', 'xp')}, ${changed}`],
  worlds: ['name', `name VARCHAR(24) PRIMARY KEY, data JSON NOT NULL, owner ${from('VARCHAR(16)', 'owner')}, ${changed}`],
  wilderness: ['part', `part INT PRIMARY KEY, data JSON NOT NULL, ${changed}`],
  server: ['name', `name VARCHAR(40) PRIMARY KEY, data JSON NOT NULL, ${changed}`],
};
const DAMAGED = `CREATE TABLE IF NOT EXISTS damaged (id INT AUTO_INCREMENT PRIMARY KEY, kind VARCHAR(20) NOT NULL, name VARCHAR(40) NOT NULL, data JSON NOT NULL, ${changed})`;
const STEPS = [
  [...Object.entries(TABLES).filter(([name]) => name !== 'guests').map(([name, [, columns]]) => `CREATE TABLE IF NOT EXISTS ${name} (${columns})`), DAMAGED],
  [`CREATE TABLE IF NOT EXISTS guests (${TABLES.guests[1]})`],
];
async function updateTables(c) {
  await c.query('CREATE TABLE IF NOT EXISTS steps (step INT PRIMARY KEY, done_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
  const [[{ done }]] = await c.query('SELECT COALESCE(MAX(step), 0) AS done FROM steps');
  if (done > STEPS.length) throw new Error(`This database belongs to a newer version of the game (step ${done}, this version knows ${STEPS.length}).`);
  for (let n = done; n < STEPS.length; n++) {
    if (typeof STEPS[n] === 'function') await STEPS[n](c); else for (const sql of STEPS[n]) await c.query(sql);
    await c.query('INSERT INTO steps (step) VALUES (?)', [n + 1]); console.log(`[database] tables brought up to step ${n + 1}`);
  }
}

// Half an emoji, as is left when a text is cut to length, is no valid JSON to MySQL.
const whole = (text) => (text.includes('\\ud') ? text.replace(/\\(?:u(d[89a-f][0-9a-f]{2})|[^])/g, (all, half) => (half ? '\\ufffd' : all)) : text);

// One connection for each kind of work, made again when it was lost. The key is asked from
// the server itself, which is fine as long as nobody sits between: keep MySQL on this machine.
function line() {
  let open = null;
  return async () => {
    if (open) return open;
    const c = await mysql.createConnection({ ...settings.connection, charset: 'utf8mb4', connectTimeout: 5000, allowPublicKeyRetrieval: true });
    c.on('error', () => {}); c.connection.stream.on('close', () => { if (open === c) open = null; });
    return (open = c);
  };
}
const reader = line(), writer = line();
const lost = (e) => e.fatal || /^(ECONN|ETIMEDOUT|EPIPE|ENOTFOUND|EAI_AGAIN|PROTOCOL_)/.test(e.code || '') || /closed state/.test(e.message);

async function store(c, rows) { // [[table, key, text], …]
  for (const table of Object.keys(TABLES)) {
    const mine = rows.filter((r) => r[0] === table), [key] = TABLES[table];
    for (let i = 0; i < mine.length; i += CHUNK) {
      const some = mine.slice(i, i + CHUNK);
      await c.query(`INSERT INTO ${table} (${key}, data) VALUES ${some.map(() => '(?, ?)').join(', ')} AS fresh ON DUPLICATE KEY UPDATE data = fresh.data`, some.flatMap(([, k, text]) => [k, whole(text)]));
    }
  }
}
async function inOneGo(work) {
  const c = await writer();
  try { await c.beginTransaction(); const v = await work(c); await c.commit(); return v; }
  catch (e) { await c.rollback().catch(() => {}); throw e; }
}
// Returns what the database refused: [[table, key, why], …]
async function write(rows) {
  const refused = [];
  try { await inOneGo((c) => store(c, rows)); }
  catch (e) {
    if (lost(e)) throw e;
    // The database refuses something in here. Don't let that keep all the rest from being saved.
    refused.length = 0;
    await inOneGo(async (c) => {
      for (const row of rows) {
        await c.query('SAVEPOINT one');
        try { await store(c, [row]); } catch (e2) { if (lost(e2)) throw e2; refused.push([row[0], row[1], e2.message]); await c.query('ROLLBACK TO one'); }
      }
    });
  }
  return refused;
}

// --- moving from files to the database ---------------------------------------------
function savedFiles() {
  const list = [], add = (table, dir, ok) => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) if (f.isFile() && f.name.endsWith('.json') && ok(f.name.slice(0, -5))) list.push([table, f.name.slice(0, -5), path.join(dir, f.name)]);
  };
  add('server', settings.dataDir, (n) => n !== 'package'); add('players', path.join(settings.dataDir, 'players'), (n) => /^\w{1,16}$/.test(n));
  add('guests', path.join(settings.dataDir, 'guests'), (n) => /^guest-\d{6}$/.test(n));
  add('worlds', settings.worldsDir, (n) => /^[A-Z0-9]{1,24}$/.test(n)); add('wilderness', path.join(settings.worldsDir, 'open'), (n) => /^-?\d+$/.test(n));
  return list;
}
async function moveFiles() {
  const c = await writer(), [done] = await c.query("SELECT 1 FROM server WHERE name = 'database'");
  if (done.length) return;
  const files = savedFiles();
  if (files.length) console.log(`[database] moving ${files.length} saved files into MySQL...`);
  let moved = 0;
  await inOneGo(async () => { // all, or start over next time
    for (let i = 0; i < files.length; i += CHUNK) {
      const some = [];
      for (const [table, key, file] of files.slice(i, i + CHUNK)) {
        const text = whole(fs.readFileSync(file, 'utf8'));
        try { JSON.parse(text); some.push([table, key, text]); } catch (e) { console.error(`[database] ${file} is damaged (${e.message}); left where it is`); }
      }
      await store(c, some);
      for (const [table, key, text] of some) { // look whether it really arrived
        const got = await read(c, table, key);
        if (got === null || !isDeepStrictEqual(JSON.parse(got), JSON.parse(text))) throw new Error(`${table} ${key} did not arrive as it was`);
      }
      moved += some.length;
    }
    await store(c, [['server', 'database', JSON.stringify({ movedFiles: moved, at: new Date().toISOString() })]]);
  });
  if (files.length) console.log(`[database] moved and checked ${moved} of ${files.length}. The files are still there, but no longer used.`);
}

async function read(c, table, key) {
  const [rows] = await c.query(`SELECT CAST(data AS CHAR) AS text FROM ${table} WHERE ${TABLES[table][0]} = ?`, [key]);
  return rows.length ? rows[0].text : null;
}
const work = {
  async open() {
    for (const end = Date.now() + START_MS; ;) {
      try { await writer(); break; }
      catch (e) { if (Date.now() > end) throw e; console.log(`[database] waiting for MySQL (${e.code || e.message})`); await sleep(2000); }
    }
    const c = await writer();
    await updateTables(c);
    await moveFiles();
  },
  read: async ({ table, key }) => read(await reader(), table, key),
  async has({ table, key }) { const [rows] = await (await reader()).query(`SELECT 1 FROM ${table} WHERE ${TABLES[table][0]} = ?`, [key]); return rows.length > 0; },
  setAside: ({ table, key }) => inOneGo(async (c) => {
    await c.query(`INSERT INTO damaged (kind, name, data) SELECT ?, ${TABLES[table][0]}, data FROM ${table} WHERE ${TABLES[table][0]} = ?`, [table, key]);
    await c.query(`DELETE FROM ${table} WHERE ${TABLES[table][0]} = ?`, [key]);
  }),
  write,
  // all or nothing: a player must never be in both places, or in neither
  move: ({ from: [table, key], to }) => inOneGo(async (c) => { await store(c, [to]); await c.query(`DELETE FROM ${table} WHERE ${TABLES[table][0]} = ?`, [key]); }),
  async forgetGuests(days) {
    const c = await writer();
    const [done] = await c.query('DELETE FROM guests WHERE changed_at < NOW() - INTERVAL ? DAY OR (COALESCE(xp, 0) = 0 AND changed_at < NOW() - INTERVAL 1 DAY)', [days]);
    return done.affectedRows;
  },
};
// Writes wait for each other, so an older one can never end up over a newer one.
let last = Promise.resolve();
async function answer({ id, op, arg }) {
  const run = async () => {
    try { return { id, value: await work[op](arg) }; }
    catch (e) {
      if (lost(e) && op !== 'open') try { return { id, value: await work[op](arg) }; } catch (e2) { e = e2; } // MySQL was started again: once more over a new connection
      return { id, error: e.message || e.code };
    }
  };
  if (op === 'read' || op === 'has') return run();
  const mine = last.then(run); last = mine; return mine;
}
port.on('message', async (m) => { port.postMessage(await answer(m)); Atomics.add(flag, 0, 1); Atomics.notify(flag, 0); });
