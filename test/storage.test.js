// Files written in the background must read back at once, and never go backwards.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-storage-')); process.env.DATA_DIR = dir; process.env.WORLDS_DIR = dir;
const { writeFileSoon, writeFileSafe, writeAllNow, readJson } = await import('../server/storage.js');
const file = (n) => path.join(dir, n + '.json'), disk = (n) => JSON.parse(fs.readFileSync(file(n))), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('what waits to be written is read back, and the newest text wins', async () => {
  for (let i = 0; i < 40; i++) { writeFileSoon(file('a'), `{"n":${i}}`); writeFileSoon(file('b' + i), '{"n":1}'); assert.equal(readJson(file('a')).n, i); if (i % 7 === 0) await sleep(1); }
  await sleep(300); assert.equal(disk('a').n, 39); assert.equal(disk('b39').n, 1);
  assert.deepEqual(fs.readdirSync(dir).filter((f) => /\.(new|tmp)$/.test(f)), []);
});
test('a file written at once is not overwritten by an older one on its way', async () => {
  for (let i = 0; i < 20; i++) { writeFileSoon(file('c'), '{"n":"old"}'); if (i % 2) await sleep(i % 3); writeFileSafe(file('c'), `{"n":${i}}`); await sleep(15); assert.equal(disk('c').n, i); }
});
test('nothing is lost when the program ends', () => {
  for (let i = 0; i < 30; i++) writeFileSoon(file('d' + i), `{"n":${i}}`);
  writeAllNow(); for (let i = 0; i < 30; i++) assert.equal(disk('d' + i).n, i);
});
test('a write that fails is tried again', async () => {
  fs.mkdirSync(file('e') + '.new'); const log = console.error; console.error = () => {}; // in the way
  writeFileSoon(file('e'), '{"n":5}'); await sleep(200); assert.equal(readJson(file('e')).n, 5);
  fs.rmdirSync(file('e') + '.new'); await sleep(3300); console.error = log; assert.equal(disk('e').n, 5);
});

test('writes cut short when the program ends leave nothing half done behind', async () => {
  const files = Array.from({ length: 12 }, (_, i) => path.join(dir, `cut${i}.json`));
  for (const f of files) writeFileSoon(f, '{"n":2}');
  while (!files.some((f) => fs.existsSync(`${f}.new`))) await new Promise((r) => setImmediate(r));
  writeAllNow(); // the server does this twice, a moment apart
  await new Promise((r) => setTimeout(r, 300));
  writeAllNow();
  for (const f of files) assert.equal(fs.readFileSync(f, 'utf8'), '{"n":2}');
  assert.deepEqual(fs.readdirSync(dir).filter((f) => /\.(new|tmp)$/.test(f)), []);
});
