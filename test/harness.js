// Starts a real server on a spare port and plays against it over WebSockets.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

register('./browser-modules.mjs', import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASSWORD = 'correct horse';
process.env.WORLD_SECRET ||= 'none'; // the same ore and ruins in every run, here and in the servers
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const unpack = (text) => { const b = Buffer.from(text, 'base64'), a = []; for (let i = 0; i < b.length; i += 2) for (let n = b[i]; n--;) a.push(b[i + 1]); return a; };
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
export function makeServer(env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cubicworld-test-')); let server;
  return {
    port: 0, dir,
    async start() {
      this.port ||= await freePort();
      server = spawn(process.execPath, ['server/index.js'], {
        cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'],
        env: { ...process.env, PORT: this.port, DATA_DIR: dir, WORLDS_DIR: path.join(dir, 'worlds'), NODE_ENV: 'production', NIGHT: 'never', REGISTER_PER_HOUR: 100, LOGIN_TRIES: 300, NEW_WORLDS_PER_HOUR: 1000, MAX_CONN_PER_IP: 60, ...env },
      });
      await new Promise((resolve, reject) => { server.stdout.on('data', (d) => { if (String(d).includes('CubicWorld →')) resolve(); }); server.on('exit', () => reject(new Error('server exited'))); });
    },
    async stop() { const gone = new Promise((r) => server.on('exit', r)); server.kill('SIGTERM'); await gone; },
    async end() { await this.stop(); fs.rmSync(dir, { recursive: true, force: true }); },
  };
}

export class Player {
  static async join(server, name, world, address) { // address: for a server with TRUST_PROXY=1
    const p = new Player(); p.server = server; p.log = []; p.simT = 0; p.name = name; p.tiles = {};
    p.ws = new WebSocket(`ws://127.0.0.1:${server.port}`, address ? { headers: { 'x-forwarded-for': address } } : {});
    p.ws.on('message', (d) => {
      const m = JSON.parse(d); p.log.push(m);
      if (m.t === 'me') p.me = m.profile;
      if (m.t === 'init') { p.world = m.world; p.pos = [m.spawn.x, m.spawn.y]; p.n = m.n; p.id = m.id; p.cols = new Map(); p.seen = new Set(); if (m.at) p.pos = m.at; else p.fg = Buffer.from(m.world.fg, 'base64'); p.tiles = m.world.tiles; }
      if (m.t === 'col') { p.cols.set(m.cx, unpack(m.fg)); for (const o of m.players) p.seen.add(o.name); }
      if (m.t === 'coloff') p.cols.delete(m.cx);
      if (m.t === 'join') p.seen?.add(m.name);
      if (m.t === 'teleport') { p.pos = m.pos; p.n = m.n; }
      if (m.t === 'block' && m.layer === 'fg' && p.cols?.size) p.cols.get(m.x >> 5)[(m.x & 31) + m.y * 32] = m.type;
      else if (m.t === 'block' && m.layer === 'fg' && p.fg) p.fg[m.x + m.y * 100] = m.type;
      if (m.t === 'tile') p.tiles[`${m.x},${m.y}`] = m.d;
      if (m.t === 'dialog') p.dialog = m;
      if (m.t === 'dialog_close') p.dialog = null;
    });
    await new Promise((resolve, reject) => { p.ws.on('open', resolve); p.ws.on('error', reject); });
    const known = fs.existsSync(path.join(server.dir, 'players', name.toLowerCase() + '.json'));
    const auth = await p.ask({ t: 'login', mode: known ? 'login' : 'register', name, password: PASSWORD }, 'auth'); assert.ok(auth.ok, auth.error);
    if (world) { await p.ask({ t: 'enter', world }, 'init'); await p.quiet(60); if (p.dialog) p.press(''); }
    return p;
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
  at(x, y) { return this.cols.get(x >> 5)?.[(x & 31) + y * 32]; } // in the Open World
  // Walk to x with the browser's own physics: jump over what is in the way, or cut
  // through it, such as the trunk of a tree.
  async walk(to) {
    const { LocalPlayer } = await import('../public/js/player.js');
    const has = (x) => this.cols.has(x >> 5), body = new LocalPlayer({ w: 1e6, minX: -1e6, maxX: 1e6, h: 160, has, get: (x, y) => (y < 0 ? 0 : this.at(x, y) ?? 16), doorAt: () => null });
    body.canPass = this.canPass || (() => false); body.teleport(this.pos); body.simT = this.simT;
    const dir = Math.sign(to - this.pos[0]), started = this.n; let last = performance.now(), stuck = 0, hit = 0;
    for (let i = 0; (to - body.x) * dir > 0.1; i++) {
      await sleep(16); const now = performance.now(), before = body.x;
      if (stuck > 2) body.onJump();
      body.advance((now - last) / 1000, { left: dir < 0, right: dir > 0, jumpHeld: true }); last = now;
      stuck = Math.abs(body.x - before) < 0.01 ? stuck + 1 : 0;
      if (stuck > 60 && now - hit > 190) { hit = now; this.send({ t: 'hit', x: Math.floor(body.x + dir * 0.8), y: Math.floor(body.y - 0.5), layer: 'fg' }); }
      assert.ok(stuck < 400, `stuck at ${body.x}, ${body.y}`);
      this.pos = [body.x, body.y]; this.simT = body.simT;
      if (i % 4 === 3) this.send({ t: 'move', pos: this.pos, facing: dir, ts: this.simT, n: this.n, held: 0, anim: {} });
      assert.equal(this.n, started, 'an honest walk was corrected');
    }
    this.send({ t: 'move', pos: this.pos, facing: dir, ts: this.simT, n: this.n, held: 0, anim: {} }); await this.quiet(60);
  }
  async wait(type, from = 0, ms = 10000) {
    const match = typeof type === 'function' ? type : (m) => m.t === type;
    for (const end = Date.now() + ms; Date.now() < end; await sleep(5)) { const m = this.log.slice(from).find(match); if (m) return m; }
    throw new Error(`${this.name} timed out waiting for ${type}; last: ${JSON.stringify(this.log.slice(-3)).slice(0, 500)}`);
  }
  ask(m, type) { const from = this.log.length; this.send(m); return this.wait(type, from); }
  chat(text) { return this.ask({ t: 'chat', text }, 'system'); }
  // Everything sent so far has been dealt with, however slow the machine is.
  settled() { return new Promise((r) => { if (this.ws.readyState !== 1) return r(); this.ws.once('pong', r); this.ws.once('close', r); this.ws.ping(); }).then(() => sleep(5)); }
  async quiet(ms = 150) { const from = this.log.length; await Promise.all([sleep(ms), this.settled()]); return this.log.slice(from); }
  has(id) { return this.me.inventory[id] || 0; }
  // Presses a button of the open dialog, or of an older one if `id` is given.
  press(button, fields = {}, id = this.dialog && this.dialog.id) { this.dialog = null; this.send({ t: 'dialog', id, button, fields }); }
  async pressed(button, fields) { this.press(button, fields); return this.quiet(80); }
  async opens(m) { const d = await this.ask(m, 'dialog'); return d; }
  labels() { return JSON.stringify(this.dialog); }
  // Leaves, and waits until the server has written the player down. It does that in the
  // background, so on a slow machine it could undo what a test writes in the file next.
  async close() {
    const gone = new Promise((r) => this.ws.on('close', r)); this.ws.close(); await gone; if (!this.server) return;
    const file = path.join(this.server.dir, 'players', this.name.toLowerCase() + '.json');
    const state = () => (fs.existsSync(file + '.new') ? NaN : fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs);
    for (let i = 0, was = NaN, now; i < 100; i++, was = now) { await sleep(30); now = state(); if (now === was) return; } // NaN: still writing
  }
}
