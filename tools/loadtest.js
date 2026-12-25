// Simulated players walking, punching and chatting, to see what a machine can take.
//   MAX_CONN_PER_IP=1000 REGISTER_PER_HOUR=100000 MAX_PLAYERS=1000 PORT=3100 DATA_DIR=/tmp/load WORLDS_DIR=/tmp/load/worlds npm start
//   node tools/loadtest.js ws://localhost:3100 150 50      (players, players per world)
//   add OPENWORLD to put them all in the wilderness instead
// Only run it against a throwaway server: it creates accounts.
import WebSocket from 'ws';

const [url = 'ws://localhost:3100', players = 100, perWorld = 50, world = ''] = process.argv.slice(2);
const SECONDS = 20, STEP = 1 / 15;
const stats = { bytes: 0, messages: 0, corrections: 0, closed: 0, delays: [] };
const run = Date.now().toString(36).slice(-5);
let measuring = false;

function join(i) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const me = { simT: 0, dir: 1, start: 0, pos: null, n: 0 };
    const send = (m) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
    ws.on('open', () => send({ t: 'login', mode: 'register', name: `L${run}_${i}`, password: 'load test only' }));
    ws.on('error', reject);
    ws.on('close', () => { stats.closed++; });
    ws.on('message', (data) => {
      if (measuring) { stats.bytes += data.length; stats.messages++; }
      const m = JSON.parse(data);
      if (m.t === 'auth') m.ok ? send({ t: 'enter', world: world || `LOAD${Math.floor(i / perWorld)}` }) : reject(new Error(m.error));
      else if (m.t === 'init') { me.pos = [m.spawn.x, m.spawn.y]; me.start = m.spawn.x; me.n = m.n; me.id = m.id; resolve(me); }
      else if (m.t === 'teleport') { me.pos = m.pos; me.n = m.n; if (measuring) stats.corrections++; }
      else if (m.t === 'chat' && m.id === me.id && measuring) stats.delays.push(performance.now() - Number(m.text));
    });
    setTimeout(() => setInterval(() => {
      if (!me.pos) return;
      me.simT += STEP;
      const x = me.pos[0] + me.dir * 0.04; // pace on top of the door
      if (Math.abs(x - me.start) > 0.18) me.dir = -me.dir; else me.pos = [x, me.pos[1]];
      send({ t: 'move', pos: me.pos, facing: me.dir, ts: me.simT, n: me.n, held: 0, anim: { punch: Math.random() < 0.1, pa: 1, pd: 1 } });
    }, STEP * 1000), Math.random() * 66);
    setInterval(() => send({ t: 'chat', text: String(performance.now()) }), 5000 + Math.random() * 1000);
  });
}

const all = [];
for (let i = 0; i < Number(players); i += 10) all.push(...await Promise.all(Array.from({ length: Math.min(10, players - i) }, (_, k) => join(i + k))));
console.log(`${all.length} players in, measuring for ${SECONDS} s…`);
measuring = true;
await new Promise((r) => setTimeout(r, SECONDS * 1000));
stats.delays.sort((a, b) => a - b);
const at = (q) => stats.delays[Math.floor(stats.delays.length * q)]?.toFixed(1);
console.log({
  'KB/s per player': (stats.bytes / 1024 / SECONDS / players).toFixed(1),
  'messages/s per player': (stats.messages / SECONDS / players).toFixed(1),
  'chat round trip ms (median, 99%)': `${at(0.5)}, ${at(0.99)}`,
  corrections: stats.corrections, disconnected: stats.closed,
});
process.exit();
