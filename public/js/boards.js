// Things to read in the world: the big boards of the lobby, painted over the
// wall, and the text of a sign, which pops up over it while you stand there.
import { itemIconCanvas } from '/js/textures.js';
import { calm } from '/js/settings.js';
import { eventOn } from '/shared/events.js';
import { rarityInfo } from '/shared/items.js';

const FONT = 'Nunito, system-ui, sans-serif';
// rim, its light and dark side, face from top to bottom, title bar, title, text
const LOOKS = {
  hotel: { rim: '#d4a843', hi: '#fff0bd', lo: '#6e4a14', face: ['#fffaec', '#f3e7cb'], bar: ['#1f6652', '#124234'], title: '#f8dc94', text: '#2f2320', plate: 'rgba(31,102,82,0.1)', arrow: ['#a81f38', '#fff3d6'], edge: '#5c0f20', font: 'Georgia, "Times New Roman", serif' },
  royal: { rim: '#f2b52e', hi: '#ffe58f', lo: '#9c6512', face: ['#fffdf4', '#f1e6cd'], bar: ['#3f78e0', '#2a55b4'], title: '#ffffff', text: '#2b2a4c', plate: 'rgba(63,111,208,0.12)', arrow: ['#ffcf3f', '#8a5208'] },
  wood: { rim: '#8a5230', hi: '#c98a4a', lo: '#4a2a1a', face: ['#f8e6bd', '#e6c98d'], bar: ['#5c9e3c', '#3f7a2c'], title: '#ffffff', text: '#43261a', plate: 'rgba(120,70,30,0.13)', arrow: ['#ffd24a', '#7a3f10'] },
  neon: { rim: '#3fe6ff', hi: '#d6fbff', lo: '#176a92', face: ['#151a40', '#0c1029'], bar: ['#e83fb0', '#8a35d8'], title: '#ffffff', text: '#e6f4ff', plate: 'rgba(80,190,255,0.14)', arrow: ['#5dffb0', '#0a5a48'] },
};
const FADE = 9; // how fast a sign's text comes and goes

function wrap(q, text, width) {
  const lines = ['']; for (const word of text.split(/\s+/)) { const last = lines.length - 1, s = lines[last] ? `${lines[last]} ${word}` : word; if (lines[last] && q.measureText(s).width > width) lines.push(word); else lines[last] = s; }
  return lines;
}
// The largest size at which `text` fits, and its lines.
function fit(q, text, width, height, most, least, weight = 800, font = FONT) {
  for (let size = most; ; size -= 0.5) { q.font = `${weight} ${size}px ${font}`; const lines = wrap(q, text, width), step = size * 1.16; if (size <= least || (lines.length * step <= height && lines.every((l) => q.measureText(l).width <= width))) return { size, lines, step }; }
}
function write(q, { size, lines, step }, x, y, height, weight = 800, font = FONT) { q.font = `${weight} ${size}px ${font}`; lines.forEach((l, i) => q.fillText(l, x, y + (height - lines.length * step) / 2 + i * step + size * 0.86)); }
function arrowShape(q, x, y, w, h, way) { q.save(); q.translate(x + w / 2, y + h / 2); q.scale(way, 1); const a = w / 2, b = h / 2; q.beginPath(); q.moveTo(-a, -b * 0.46); q.lineTo(a - b, -b * 0.46); q.lineTo(a - b, -b); q.lineTo(a, 0); q.lineTo(a - b, b); q.lineTo(a - b, b * 0.46); q.lineTo(-a, b * 0.46); q.closePath(); q.restore(); }

// One board as a picture. w, h and T are in screen units, T is a tile.
function paint(b, T, res, fill) {
  const w = b.w * T, h = b.h * T, k = T / 44, L = LOOKS[b.look], c = document.createElement('canvas'); c.width = Math.round(w * res); c.height = Math.round(h * res);
  const q = c.getContext('2d'); q.scale(res, res); q.textAlign = 'left';
  const box = (x, y, bw, bh, r, style) => { q.beginPath(); q.roundRect(x, y, bw, bh, r); q.fillStyle = style; q.fill(); };
  const down = (y0, y1, [a, z]) => { const g = q.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, z); return g; };
  const R = 9 * k; box(1, 1, w - 2, h - 2, R, L.lo); box(2 * k, 2 * k, w - 4 * k, h - 5.5 * k, R - 1, L.hi); box(3 * k, 3.6 * k, w - 6 * k, h - 7.4 * k, R - 2, L.rim); const e = 7 * k; box(e, e, w - 2 * e, h - 2 * e, R * 0.6, down(e, h - e, L.face));
  const bar = (b.kind === 'way' ? 40 : 31) * k; q.save(); q.beginPath(); q.roundRect(e, e, w - 2 * e, h - 2 * e, R * 0.6); q.clip(); q.fillStyle = down(e, e + bar, L.bar); q.fillRect(e, e, w - 2 * e, bar); q.fillStyle = 'rgba(255,255,255,0.28)'; q.fillRect(e, e, w - 2 * e, 1.5 * k); q.fillStyle = L.rim; q.fillRect(e, e + bar, w - 2 * e, 2 * k); q.restore();
  for (const [x, y] of [[e, e], [w - e, e], [e, h - e], [w - e, h - e]]) { q.beginPath(); q.arc(x, y, 3.6 * k, 0, 7); q.fillStyle = L.lo; q.fill(); q.beginPath(); q.arc(x - 0.4 * k, y - 0.6 * k, 2.6 * k, 0, 7); q.fillStyle = L.hi; q.fill(); }
  q.textAlign = 'center'; q.fillStyle = L.title; q.shadowColor = 'rgba(0,0,0,0.35)'; q.shadowOffsetY = 1.5 * k * res; write(q, fit(q, b.title, w - 4 * e, bar, (b.kind === 'way' ? 25 : 20) * k, 10, 900, L.font), w / 2, e, bar, 900, L.font); q.shadowColor = 'transparent'; q.shadowOffsetY = 0;
  if (b.kind === 'case') return cabinet(q, b, c, { w, h, k, e, T, L, top: e + bar + 2 * k, down });
  const top = e + bar + 6 * k, room = h - e - top - 4 * k; q.fillStyle = L.text;
  if (b.kind === 'way') {
    const ah = 62 * k, half = w / 2 - e - 9 * k;
    for (const way of [-1, 1]) {
      const x = way < 0 ? e + 6 * k : w / 2 + 3 * k; arrowShape(q, x, top + 2 * k, half, ah, way); q.lineJoin = 'round'; q.strokeStyle = L.edge || L.arrow[1]; q.lineWidth = 5 * k; q.stroke(); q.fillStyle = L.arrow[0]; q.fill();
      q.fillStyle = L.arrow[1]; write(q, fit(q, way < 0 ? b.left : b.right, half - 34 * k, ah * 0.46, 21 * k, 9, 900), x + half / 2 - way * 9 * k, top + 2 * k, ah, 900);
    }
    q.fillStyle = L.text; const y = top + ah + 7 * k, left = h - e - y - 3 * k; write(q, fit(q, b.text, w - 2 * e - 20 * k, left, 18.5 * k, 10), w / 2, y, left); return c;
  }
  q.textAlign = 'left'; const row = room / b.lines.length, s = Math.min(row - 5 * k, 27 * k), x = e + 6 * k;
  const sizes = b.lines.map(([, t]) => fit(q, fill(t), w - 2 * e - s - 25 * k, row - 3 * k, 16.5 * k, 9)), size = Math.min(...sizes.map((f) => f.size));
  b.lines.forEach(([icon, t], i) => {
    const y = top + i * row; box(x, y + 1 * k, w - 2 * x, row - 3 * k, 6 * k, L.plate); q.drawImage(itemIconCanvas(icon, Math.round(s * res)), x + 4 * k, y + (row - 1 * k - s) / 2, s, s);
    q.fillStyle = L.text; write(q, fit(q, fill(t), w - 2 * e - s - 25 * k, row - 3 * k, size, 9), x + s + 11 * k, y, row - 1 * k);
  });
  return c;
}

// A display case: the item behind glass under a lamp, how rare it is, and how to get it.
// The item itself is drawn by Boards.draw, so that it can float.
const ITEM = 2.1; // its size in tiles
function cabinet(q, b, c, { w, h, k, e, T, L, top, down }) {
  const x = e + 5 * k, y = top + 5 * k, gw = w - 2 * x, gh = 2.2 * T, { name, color } = rarityInfo(b.rarity || 1);
  q.save(); q.beginPath(); q.roundRect(x, y, gw, gh, 6 * k); q.fillStyle = down(y, y + gh, ['#23344e', '#0e1626']); q.fill(); q.clip();
  const g = q.createRadialGradient(w / 2, y + gh * 0.5, 2, w / 2, y + gh * 0.5, gw * 0.55); g.addColorStop(0, `${color}b0`); g.addColorStop(1, `${color}00`); q.fillStyle = g; q.fillRect(x, y, gw, gh);
  q.fillStyle = 'rgba(255,244,200,0.2)'; q.beginPath(); q.moveTo(w / 2 - 9 * k, y); q.lineTo(w / 2 + 9 * k, y); q.lineTo(w / 2 + gw * 0.4, y + gh); q.lineTo(w / 2 - gw * 0.4, y + gh); q.fill();
  q.fillStyle = L.lo; q.beginPath(); q.ellipse(w / 2, y + gh, gw * 0.34, 9 * k, 0, 0, 7); q.fill(); q.fillStyle = L.rim; q.beginPath(); q.ellipse(w / 2, y + gh + 1.5 * k, gw * 0.31, 7.5 * k, 0, 0, 7); q.fill();
  q.restore(); q.beginPath(); q.roundRect(x, y, gw, gh, 6 * k); q.strokeStyle = L.lo; q.lineWidth = 3 * k; q.stroke(); q.strokeStyle = L.hi; q.lineWidth = 1.2 * k; q.stroke();
  c.item = [w / 2, y + gh * 0.5]; c.glass = [x, y, gw, gh];
  const py = y + gh + 6 * k, ph = 17 * k; q.font = `900 ${12 * k}px ${FONT}`; const pw = q.measureText(name).width + 20 * k; q.beginPath(); q.roundRect((w - pw) / 2, py, pw, ph, ph / 2); q.fillStyle = '#1b2438'; q.fill(); q.fillStyle = color; q.fillText(name, w / 2, py + ph * 0.74);
  const ty = py + ph + 3 * k, th = h - e - ty - 3 * k; q.fillStyle = L.text; write(q, fit(q, b.how, w - 2 * e - 10 * k, th, 15.5 * k, 10), w / 2, ty, th); return c;
}

// The text of a sign on a small plank, with a tip that points down at it.
function plank(text, width, res) {
  const c = document.createElement('canvas'), q = c.getContext('2d'), font = `800 15px ${FONT}`; q.font = font;
  const lines = String(text).split('\n').flatMap((l) => wrap(q, l, width - 28)).slice(0, 8), w = Math.ceil(Math.min(width, Math.max(...lines.map((l) => q.measureText(l).width)) + 28)), h = lines.length * 19 + 17;
  c.w = w + 4; c.h = h + 13; c.width = Math.ceil(c.w * res); c.height = Math.ceil(c.h * res); q.scale(res, res); q.translate(2, 2);
  q.beginPath(); q.roundRect(0, 0, w, h, 9); q.moveTo(w / 2 - 8, h - 1); q.lineTo(w / 2, h + 8); q.lineTo(w / 2 + 8, h - 1); q.lineJoin = 'round'; q.strokeStyle = '#4a2a1a'; q.lineWidth = 3.5; q.stroke(); q.fillStyle = '#dba157'; q.fill();
  q.beginPath(); q.roundRect(3, 3, w - 6, h - 6, 6); q.fillStyle = '#fbeac4'; q.fill(); q.fillStyle = '#43261a'; q.font = font; q.textAlign = 'center'; lines.forEach((l, i) => q.fillText(l, w / 2, 24 + i * 19)); return c;
}

export class Boards {
  constructor() { this.made = new Map(); this.sign = null; }
  draw(ctx, cam, world, res, online) {
    if (!world.boards.length) return;
    const T = cam.TILE, event = eventOn(Date.now()), fonts = document.fonts?.status === 'loaded' || !document.fonts;
    const fill = (t) => t.replace('{online}', online === 1 ? 'You are the first one here' : `${online} players are here`).replace('{event}', event ? `${event.name} is on: open the gifts that land near you` : 'No event today. Five come every year');
    for (const b of world.boards) {
      const x = Math.round(((b.x - cam.x) * T + cam.w / 2) * res) / res, y = Math.round(((b.y - cam.y) * T + cam.h / 2) * res) / res; if (x > cam.w || y > cam.h || x + b.w * T < 0 || y + b.h * T < 0) continue;
      const key = `${T}|${res}|${fonts}|${b.lines ? b.lines.map((l) => fill(l[1])).join() : ''}`; let m = this.made.get(b); if (!m || m.key !== key) this.made.set(b, m = { key, canvas: paint(b, T, res, fill) });
      ctx.drawImage(m.canvas, x, y, b.w * T, b.h * T);
      if (b.item && m.canvas.item) {
        const s = ITEM * T, [ix, iy] = m.canvas.item, [gx, gy, gw, gh] = m.canvas.glass, bob = calm.matches ? 0 : Math.sin(performance.now() / 900 + b.x) * T * 0.05; m.icon ||= itemIconCanvas(b.item, Math.round(s * res));
        ctx.drawImage(m.icon, x + ix - s / 2, y + iy - s / 2 + bob, s, s);
        ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = T * 0.09; ctx.beginPath(); ctx.moveTo(x + gx + gw * 0.06, y + gy + gh * 0.5); ctx.lineTo(x + gx + gw * 0.2, y + gy + gh * 0.12); ctx.moveTo(x + gx + gw * 0.07, y + gy + gh * 0.72); ctx.lineTo(x + gx + gw * 0.28, y + gy + gh * 0.12); ctx.stroke(); // light on the glass
      }
    }
  }
  clear() { this.made.clear(); this.sign = null; }

  // over: [x, y, text] of the sign the player stands on, or null
  walk(over, dt) {
    const s = this.sign;
    if (over && (!s || s.x !== over[0] || s.y !== over[1] || s.text !== over[2])) this.sign = { x: over[0], y: over[1], text: over[2], shown: s ? s.shown * 0.5 : 0 };
    else if (s) { s.shown = Math.max(0, Math.min(1, s.shown + (over ? dt : -dt) * FADE)); if (!over && !s.shown) this.sign = null; }
  }
  drawSign(ctx, cam, res) {
    const s = this.sign; if (!s) return;
    const width = Math.min(300, cam.w - 24), key = `${width}|${res}`; if (s.key !== key) { s.key = key; s.canvas = plank(s.text, width, res); }
    const T = cam.TILE, k = calm.matches ? 1 : 0.85 + 0.15 * s.shown, w = s.canvas.w * k, h = s.canvas.h * k, x = (s.x + 0.5 - cam.x) * T + cam.w / 2, y = (s.y - 0.62 - cam.y) * T + cam.h / 2; // over the heads of those who stand there
    ctx.save(); ctx.globalAlpha = s.shown; ctx.drawImage(s.canvas, Math.max(6, Math.min(cam.w - w - 6, x - w / 2)), Math.max(6, y - h), w, h); ctx.restore();
  }
}
