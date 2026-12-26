// The game's side of the MySQL database. The connections live in a thread of their own
// (db-worker.js), for two reasons: a slow database doesn't hold up the game, and the
// game can still ask for one record and wait for it, as it would with a file.
import { Worker, MessageChannel, receiveMessageOnPort } from 'node:worker_threads';

const WAIT_MS = 10000;
export async function openDatabase(settings) {
  const flag = new Int32Array(new SharedArrayBuffer(4)), { port1: port, port2 } = new MessageChannel(); // one line for everything, so all is done in the order it was asked
  const worker = new Worker(new URL('./db-worker.js', import.meta.url), { workerData: { settings, flag, port: port2 }, transferList: [port2] });
  const answers = new Map(); let next = 1;
  const heard = ({ id, error, value }) => { const a = answers.get(id); answers.delete(id); if (!a) return; if (error) a.reject(new Error(error)); else a.resolve(value); };
  port.on('message', heard);
  worker.on('error', (e) => { console.error('[database]', e); process.exit(1); });
  const ask = (op, arg) => new Promise((resolve, reject) => { const id = next++; answers.set(id, { resolve, reject }); port.postMessage({ id, op, arg }); });
  // Stops this thread until the answer is there.
  function now(op, arg) {
    const id = next++, end = Date.now() + WAIT_MS; port.postMessage({ id, op, arg });
    for (;;) {
      const seen = Atomics.load(flag, 0), got = receiveMessageOnPort(port);
      if (!got) { if (Date.now() >= end || Atomics.wait(flag, 0, seen, end - Date.now()) === 'timed-out') throw new Error('the database does not answer'); continue; }
      if (got.message.id !== id) { heard(got.message); continue; }
      if (got.message.error) throw new Error(got.message.error);
      return got.message.value;
    }
  }
  try { await ask('open'); } catch (e) { await worker.terminate(); port.close(); throw e; }
  worker.unref(); port.unref(); // the game decides when the program ends
  return {
    read: (table, key) => now('read', { table, key }),
    has: (table, key) => now('has', { table, key }),
    setAside: (table, key) => now('setAside', { table, key }),
    writeNow: (rows) => now('write', rows),
    move: (from, to) => now('move', { from, to }),
    forgetGuests: (days) => ask('forgetGuests', days),
    write: (rows) => ask('write', rows), // all together; returns what the database refused
  };
}
