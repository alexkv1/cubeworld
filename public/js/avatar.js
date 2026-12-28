// Draws the player: a chunky, expressive character about one tile tall. It
// blinks, breathes, swings its arms and reacts to punching, and it wears the
// art in art/wearables.js. The body still fits a one-tile gap.
import { SKIN, pal, fromHsl, alpha, el, fill, stroke, line, curve, cel, E, R, spark } from '/js/art/core.js';
import { FEET, OUTFIT, TORSO, item, hatInfo, drawHat, drawFaceItem, drawHandItem, drawBackItem, drawCapeCollar } from '/js/art/wearables.js';
import { SWING } from '/shared/weapons.js';
import { drawFlash } from '/js/art/weapons.js';
import { drawLabel } from '/js/textures.js';

const ROLE_COLOR = { player: '#f2fbff', mod: '#c77dff', admin: '#ff9f43' };
const W = 3.5;
function hashHue(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0xffff; return h; }

// Four hair styles, chosen by name so everyone keeps the same one.
const HEAD = 'M-25 -76C-25 -92 -14 -99 2 -99S29 -92 29 -76C29 -60 19 -50 2 -50S-25 -60 -25 -76Z';
const HAIR = [
  { front: 'M-24 -60C-31 -64 -32 -82 -27 -92L-34 -97L-22 -101L-23 -110L-10 -106L-3 -115L6 -107L18 -111L20 -103L31 -101L28 -94C32 -89 32 -84 31 -79L25 -86L21 -78L14 -88L8 -79L1 -89L-6 -78L-12 -83C-13 -74 -17 -64 -24 -60Z' },
  { front: 'M-24 -58C-31 -64 -33 -84 -26 -95C-19 -107 -5 -110 8 -108C24 -106 33 -95 31 -79C24 -80 13 -84 8 -93C2 -84 -7 -80 -14 -80C-13 -70 -17 -61 -24 -58Z' },
  { back: 'M-28 -84C-36 -66 -34 -44 -28 -34C-20 -36 -10 -38 -4 -46L26 -50C32 -58 34 -72 30 -84Z', front: 'M-24 -56C-31 -62 -33 -84 -26 -95C-19 -107 -5 -109 6 -108C22 -107 33 -96 31 -80C20 -84 6 -84 -13 -82C-13 -70 -17 -58 -24 -56Z' },
  { front: 'M-23 -62C-30 -60 -35 -67 -31 -73C-37 -77 -36 -86 -30 -88C-33 -96 -26 -102 -20 -100C-18 -109 -7 -111 -2 -106C4 -113 15 -111 17 -104C25 -106 33 -99 29 -92C35 -88 34 -80 29 -79C25 -77 21 -80 21 -84C16 -80 9 -81 8 -86C3 -81 -4 -82 -5 -86C-10 -81 -14 -82 -14 -78C-12 -70 -17 -62 -23 -62Z' },
];

// sx,sy = screen position of the FEET (bottom centre). T = tile px. Up = -y.
export function drawCharacter(ctx, sx, sy, T, o) {
  const t = (o.time ?? performance.now() / 1000), h = hashHue(o.name || 'x'), hue = h % 360, ph = (h % 97) / 9, cos = o.cosmetics || {};
  const f = o.facing < 0 ? -1 : 1, walk = o.moving ? o.walkPhase * Math.PI : 0, sw = o.moving ? Math.sin(walk) : 0;
  const punch = o.punchT || 0, punching = punch > 0 && o.punchAngle !== undefined && o.punchAngle !== null;
  const bob = o.moving ? -Math.abs(Math.cos(walk)) * 3.4 : 0, br = o.moving ? 0 : Math.sin(t * 2.4 + ph) * 0.9;
  const kick = Math.round(sw * 12) / 12; // few different legs, so their outlines are kept
  const m = { moving: !!o.moving, air: !!o.air, shirt: o.doll ? '#e2b478' : fromHsl(hue, 0.74, 0.56), pants: o.doll ? '#c99658' : fromHsl(hue + 185, 0.44, 0.46) }; // doll: a wooden mannequin
  const bodyIt = item(cos.body), fit = (bodyIt && OUTFIT[bodyIt.style] ? OUTFIT[bodyIt.style] : OUTFIT.plain)(bodyIt, m);
  const skin = cos.skin ? pal(cos.skin) : SKIN, shirt = pal(fit.shirt), pants = pal(fit.pants), glove = fit.glove ? pal(fit.glove) : skin;
  const hairP = pal(fromHsl(hue + 25, 0.52, 0.34)), hair = HAIR[(h >> 4) % 4], hat = hatInfo(cos.hat);
  const prevA = ctx.globalAlpha; if (o.ghost) ctx.globalAlpha = 0.6;

  ctx.save(); ctx.translate(sx, sy); ctx.scale(f * T / 100, T / 100);
  ctx.save(); ctx.translate(0, bob);
  if (cos.back) drawBackItem(ctx, cos.back, t + ph, m);
  if (hair.back && !o.doll && (!hat || hat.hair !== 'none')) cel(ctx, hair.back, hairP, { w: W, sh: [-3, -4] });
  if (fit.hood) cel(ctx, 'M-31 -78C-32 -98 -18 -106 0 -106L10 -48H-22C-28 -56 -31 -66 -31 -78Z', fit.hood, { w: W });
  arm(ctx, -16, -45, o.moving ? sw * 0.75 : o.air ? 0.9 : 0.14 + br * 0.03, shirt, glove, fit); // far arm
  ctx.restore();

  // legs and shoes
  const feet = item(cos.feet), shoe = (feet && FEET[feet.style]) || FEET.none;
  for (const s of [-1, 1]) {
    const k = s * sw, lift = o.moving ? Math.max(0, Math.cos(walk) * s) * 6 : o.air ? (s > 0 ? 5 : 1) : 0, x = s * 8.6 + k * 10;
    ctx.save(); ctx.translate(x, -lift); cel(ctx, `M${-6.6 - s * kick * 5} -28H${6.4 - s * kick * 5}L5.8 -7H-6.4Z`, pants, { w: W, sh: [-2.4, 0], li: [2, 0] });
    ctx.save(); ctx.translate(-0.4, -9.2); ctx.rotate(o.moving ? -k * 0.22 : o.air ? 0.25 : 0); shoe(ctx, t, m, feet); ctx.restore(); ctx.restore();
  }

  ctx.translate(0, bob);
  // torso
  ctx.save(); ctx.translate(0, -22); ctx.scale(1 - br * 0.006, 1 + br * 0.014); ctx.translate(0, 22);
  if (fit.long) cel(ctx, 'M-18 -40L-23 -13C-8 -8 10 -8 23 -13L18 -40Z', shirt, { w: W, in: (c) => line(c, [5, -40, 5, -6], shirt.dp, 2.4) });
  cel(ctx, TORSO, shirt, { w: W, sh: [-4, -3], li: [3, 2], in: (c) => { if (fit.torso) fit.torso(c); c.fillStyle = alpha(shirt.ol, 0.35); c.fillRect(-26, -56, 52, 6.4); } });
  ctx.restore();

  // head
  ctx.save(); ctx.translate(0, -50); ctx.rotate(o.moving ? sw * 0.035 : Math.sin(t * 1.2 + ph) * 0.014); ctx.translate(0, 50 + br * 0.7);
  cel(ctx, HEAD, skin, { w: W, sh: [-4, -5], li: [3, 4] });
  if (fit.collar) fit.collar(ctx);
  if (cos.back) drawCapeCollar(ctx, cos.back);
  if (!o.doll) face(ctx, t + ph, punching, o.air);
  cel(ctx, E(-18, -70, 4.6, 5.6), skin, { w: 2.6, sh: [-1.6, -2] }); curve(ctx, 'M-19.4 -72Q-16.4 -71.4 -17.6 -68', skin.dp, 1.6);
  const drawHair = () => cel(ctx, hair.front, hairP, { w: W, sh: [-3, -4], li: [2.6, 3.4], in: (c) => { curve(c, 'M-19 -93Q-12 -102 0 -103', alpha(hairP.hi, 0.75), 3.4); } });
  if (o.doll) ; else if (!hat || hat.hair === 'all') drawHair();
  else if (hat.hair === 'sides') { ctx.save(); ctx.beginPath(); ctx.rect(-60, -89, 120, 80); ctx.clip(); drawHair(); ctx.restore(); }
  if (cos.face) drawFaceItem(ctx, cos.face, t);
  if (cos.hat) drawHat(ctx, cos.hat, t + ph);
  if (fit.over) fit.over(ctx, t);
  ctx.restore();

  // near arm and whatever it holds
  if (!punching) {
    const a = o.moving ? -sw * 0.75 : o.air ? -1.1 : cos.hand ? -0.62 : -0.16 - br * 0.03; let hx = 17 - Math.sin(a) * 18, hy = -45 + Math.cos(a) * 18;
    if (cos.hand) { ctx.save(); ctx.translate(hx, hy); const it = item(cos.hand); ctx.rotate(it && it.style === 'shield' ? 0 : (it && it.shoots ? 1.2 : 0.2) + (o.moving ? sw * 0.12 : br * 0.02)); if (it && it.style === 'shield') ctx.translate(3, 0); else drawHandItem(ctx, cos.hand, t); ctx.restore(); }
    arm(ctx, 17, -45, a, shirt, glove, fit);
    if (cos.hand && item(cos.hand) && item(cos.hand).style === 'shield') { ctx.save(); ctx.translate(hx + 3, hy); drawHandItem(ctx, cos.hand, t); ctx.restore(); }
  }
  ctx.restore();
  if (punching && o.arm) Object.assign(o.arm, { x: f * 0.14 * T, y: (bob - 44) * T / 100, sleeve: shirt, hand: glove }); // the caller draws it
  else if (punching) punchArm(ctx, sx + f * 0.14 * T, sy + (bob - 44) * T / 100, T, o.punchAngle, punch, shirt, glove, o.punchDist);

  ctx.globalAlpha = prevA;
}

// Painted to a small canvas 15 times a second, 8 when idle (staggered, so players
// never all repaint on one frame) and simply moved in between. o.fps asks for
// another pace. A punch reaches far outside that canvas: its arm is a picture of its own.
let nextPhase = 0;
const FPS = 15, IDLE_FPS = 8, BOX = 2, TOP = 2.1, FOOT = 0.5;
export function drawCharacterCached(ctx, sx, sy, T, o, cache) {
  const punching = o.punchT > 0 && o.punchAngle !== undefined && o.punchAngle !== null, t = o.time ?? performance.now() / 1000, s = o.res || Math.max(1, ctx.getTransform().a);
  cache.phase ??= (nextPhase = (nextPhase + 0.618) % 1); // golden-ratio steps spread any number of players evenly
  const step = Math.floor(t * (o.fps || (o.moving || o.air ? FPS : IDLE_FPS)) + cache.phase), c = o.cosmetics || {};
  const key = `${step}|${o.facing < 0 ? -1 : 1}|${o.moving ? 1 : 0}|${o.air ? 1 : 0}|${punching ? 1 : 0}|${o.ghost ? 1 : 0}|${c.hat}|${c.face}|${c.back}|${c.hand}|${c.feet}|${c.body}|${c.skin}|${T * s}`;
  const w = Math.ceil(T * s * BOX * 2), hh = Math.ceil(T * s * (TOP + FOOT));
  if (!cache.sprite || cache.sprite.width !== w || cache.sprite.height !== hh) { cache.sprite = document.createElement('canvas'); cache.sprite.width = w; cache.sprite.height = hh; cache.key = ''; }
  if (cache.key !== key) { const x = cache.sprite.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, hh); x.scale(s, s); drawCharacter(x, T * BOX, T * TOP, T, { ...o, time: t, arm: punching ? (cache.arm = {}) : null }); cache.key = key; }
  ctx.drawImage(cache.sprite, Math.round((sx - T * BOX) * s) / s, Math.round((sy - T * TOP) * s) / s, w / s, hh / s);
  if (punching) { const a = cache.arm, was = ctx.globalAlpha; if (o.ghost) ctx.globalAlpha = was * 0.6; drawPunch(ctx, sx + a.x, sy + a.y, T, o, a, s); ctx.globalAlpha = was; }
}
// The arm of a punch, from a picture for each of a few steps and lengths.
const punches = new Map(), STEPS = 10, HAND = 40; // HAND: room around the arm, in hundredths of a tile
function drawPunch(ctx, x, y, T, o, { sleeve, hand }, s) {
  const held = o.punchDist === SWING && item(o.cosmetics?.hand); if (held && held.damage) return drawSwing(ctx, x, y, T, o, sleeve, hand, s, held);
  const step = Math.max(1, Math.round(o.punchT * STEPS)), dist = Math.round(Math.max(0.6, Math.min(o.punchDist || 0.9, 6)) * 4) / 4, k = T * s / 100, key = `${step}|${dist}|${sleeve.c}|${hand.c}|${k}`;
  let c = punches.get(key);
  if (!c) {
    if (punches.size >= 240) punches.delete(punches.keys().next().value); // the oldest
    const len = 24 + Math.sin(step / STEPS * Math.PI) * (dist * 100 - 24); c = document.createElement('canvas'); c.width = Math.ceil((len + HAND * 2) * k); c.height = Math.ceil(HAND * 2 * k);
    const q = c.getContext('2d'); q.scale(s, s); punchArm(q, HAND * T / 100, HAND * T / 100, T, 0, step / STEPS, sleeve, hand, dist); punches.set(key, c);
  }
  ctx.save(); ctx.translate(x, y); ctx.rotate(o.punchAngle); if (Math.cos(o.punchAngle) < 0) ctx.scale(1, -1);
  ctx.drawImage(c, -HAND * T / 100, -HAND * T / 100, c.width / s, c.height / s); ctx.restore();
}

// The same for an arm with a weapon: it cuts down, stabs, or points and recoils.
const swings = new Map(), ROOM = 150;
function drawSwing(ctx, x, y, T, o, sleeve, hand, s, held) {
  const step = Math.max(1, Math.round(o.punchT * STEPS)), k = T * s / 100, key = `${step}|${held.id}|${sleeve.c}|${hand.c}|${k}`; let c = swings.get(key);
  if (!c) {
    if (swings.size >= 60) swings.delete(swings.keys().next().value);
    const p = 1 - step / STEPS, still = held.shoots || held.style === 'spear', turn = still ? 0 : -1.5 + 2.3 * p ** 0.7, len = held.shoots ? 30 - 9 * Math.max(0, 1 - p * 3) : held.style === 'spear' ? 16 + Math.sin(p * Math.PI) * 44 : 30;
    c = document.createElement('canvas'); c.width = c.height = Math.ceil(ROOM * 2 * k); const q = c.getContext('2d'); q.scale(k, k); q.translate(ROOM, ROOM); q.rotate(turn);
    q.save(); q.translate(len, 0); q.rotate(Math.PI / 2 + turn * 0.25); drawHandItem(q, held.id, 0.4); if (held.shoots) drawFlash(q, held.style, 1 - p * 2.4); q.restore();
    cel(q, `M0 -6H${len}V6H0Z`, hand, { w: W, sh: [0, -3], li: [0, 2] }); cel(q, `M-4 -7.6H${len * 0.62}V7.6H-4C-10 6 -10 -6 -4 -7.6Z`, sleeve, { w: W, sh: [0, -3.4], li: [0, 2.6] }); cel(q, E(len, 0, 7.4), hand, { w: W, sh: [-2, -2.4], li: [1.6, 2] });
    swings.set(key, c);
  }
  ctx.save(); ctx.translate(x, y); ctx.rotate(o.punchAngle); if (Math.cos(o.punchAngle) < 0) ctx.scale(1, -1);
  ctx.drawImage(c, -ROOM * T / 100, -ROOM * T / 100, c.width / s, c.height / s); ctx.restore();
}

function arm(ctx, x, y, a, sleeve, hand, fit) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  cel(ctx, E(0, 19.5, 6.4, 6.2), hand, { w: W, sh: [-2, -2.4], li: [1.6, 2] });
  cel(ctx, 'M-6.4 0C-6.4 -8 6.4 -8 6.4 0L7 14.4C3 16.4 -3 16.4 -7 14.4Z', sleeve, { w: W, sh: [-2.4, -1], li: [2, 2], in: (c) => curve(c, 'M-8 11.6Q0 14 8 11.6', sleeve.dk, 2) });
  if (fit.shoulder) fit.shoulder(ctx);
  ctx.restore();
}

// Big readable eyes, brows and a mouth that opens with effort. Blinks on its own.
function face(ctx, t, effort, air) {
  const cyc = t % 4.3, blink = cyc < 0.13 ? Math.sin(cyc / 0.13 * Math.PI) : 0, look = Math.sin(t * 0.6) > 0.86 ? -1.2 : 0;
  for (const [x, rx] of [[2, 6.7], [18.6, 5.5]]) {
    const ry = 8.6 * (1 - blink * 0.9), y = -72;
    el(ctx, x, y, rx + 1.7, ry + 1.7); fill(ctx, '#4a2030'); el(ctx, x, y + 0.5, rx, ry); fill(ctx, '#ffffff');
    if (blink < 0.6) { ctx.save(); el(ctx, x, y + 0.5, rx, ry); ctx.clip(); el(ctx, x + 1.4 + look, y + 1, 4.4, 6); fill(ctx, '#33203e'); el(ctx, x + 1.4 + look, y + 3.6, 2.9, 2.8); fill(ctx, '#7a4c8c'); el(ctx, x - 0.4 + look, y - 1.8, 1.9, 2.1); fill(ctx, '#ffffff'); el(ctx, x + 3 + look, y + 3.6, 0.9); fill(ctx, '#ffffff'); ctx.restore(); }
  }
  const b = effort ? 2.4 : 0; line(ctx, [-3.6, -84 - (effort ? 1 : 0), 5.4, -84.6 + b], '#6a3a34', 2.8); line(ctx, [15.6, -84.6 + b, 22.8, -83.8 - (effort ? 1 : 0)], '#6a3a34', 2.8);
  el(ctx, -7, -61.4, 4.2, 2.6); fill(ctx, 'rgba(255,110,110,0.42)'); el(ctx, 22.4, -61.4, 2.7, 2.3); fill(ctx, 'rgba(255,110,110,0.42)');
  if (effort || air) { ctx.beginPath(); ctx.ellipse(10.6, -58.6, 4.8, 4.4, 0, 0, Math.PI * 2); fill(ctx, '#5a1c2c'); el(ctx, 10.6, -56.2, 3, 1.7); fill(ctx, '#ff7a80'); }
  else { curve(ctx, 'M6 -60.6Q11 -54.4 16 -60.6', '#6a2430', 2.8); }
}

// The long-reach punch: a stretchy arm, a big fist, speed lines and an impact star.
function punchArm(ctx, x, y, T, angle, punch, sleeve, hand, dist) {
  const reach = Math.max(0.6, Math.min(dist || 0.9, 6)), ext = Math.sin(punch * Math.PI), k = T / 100, len = (24 + ext * (reach * 100 - 24));
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(k, k); if (Math.cos(angle) < 0) ctx.scale(1, -1);
  if (ext > 0.5) for (const [dy, a] of [[-15, 0.85], [15, 0.7], [-23, 0.45]]) line(ctx, [len * 0.4, dy, len * 0.8, dy], `rgba(255,255,255,${a * (ext - 0.4)})`, 3);
  cel(ctx, `M0 -7Q${len * 0.5} ${-7 + ext * 2.4} ${len} -5V5Q${len * 0.5} ${7 - ext * 2.4} 0 7Z`, hand, { w: W, sh: [0, -3.4], li: [0, 2.4] });
  cel(ctx, 'M-4 -8.6H15C18 -5 18 5 15 8.6H-4C-10 8 -10 -8 -4 -8.6Z', sleeve, { w: W, sh: [0, -4], li: [0, 3] });
  if (ext > 0.78) { const p = [], n = 9; for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI, r = i % 2 ? 13 : 24; p.push(`${i ? 'L' : 'M'}${len + 9 + Math.cos(a) * r} ${Math.sin(a) * r}`); } cel(ctx, p.join('') + 'Z', pal('#ffd53a'), { w: 3, flat: true, in: (c) => { el(c, len + 9, 0, 11); fill(c, '#fff6c8'); } }); }
  cel(ctx, `M${len - 5} -10C${len + 4} -13 ${len + 14} -11 ${len + 15} -4C${len + 16} 4 ${len + 14} 10 ${len + 6} 11C${len - 2} 12 ${len - 8} 9 ${len - 8} 0C${len - 8} -6 ${len - 7} -9 ${len - 5} -10Z`, hand, { w: W, sh: [-2, -4], li: [2, 3], in: (c) => { for (const yy of [-4.4, 0.6, 5.4]) line(c, [len + 7, yy, len + 16, yy], hand.dp, 1.8); } });
  cel(ctx, R(len - 3, -4, 10, 6, 3), hand, { w: 2.2, sh: [0, -2] });
  ctx.restore();
}

const NAME_FONT = 'bold 13px Nunito, "Century Gothic", "Avenir Next", ui-rounded, system-ui, sans-serif';
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
// Who owns a lock: a sign that hangs from the top left corner (sx, sy) of its area.
export function drawOwner(ctx, sx, sy, text, color, shut) {
  ctx.font = NAME_FONT; const w = ctx.measureText(text).width;
  drawLabel(ctx, Math.round(sx + w / 2 + 24), Math.round(sy - 6), NAME_FONT, text, `lock${shut ? '-shut' : ''} ${color}`, 26, (c, tw) => {
    const x = -tw / 2 - 11; c.fillStyle = 'rgba(16,34,64,0.86)'; rr(c, -tw / 2 - 24, -16, tw + 32, 20, 7); c.fill(); c.fillStyle = c.strokeStyle = color; c.lineWidth = 2;
    if (shut) { c.beginPath(); c.arc(x, -6, 4.8, 0, 7); c.moveTo(x - 3.2, -9.2); c.lineTo(x + 3.2, -2.8); c.stroke(); } else { rr(c, x - 4.8, -7.4, 9.6, 7.4, 1.8); c.fill(); c.beginPath(); c.arc(x, -8, 3, Math.PI, 0); c.stroke(); }
    c.textBaseline = 'middle'; c.fillText(text, 0, -5.6);
  });
}
// The name above a player whose feet are at sx, sy. Drawn after the night, so it stays readable.
export function drawName(ctx, sx, sy, T, o) {
  const cx = sx, y = sy - (o.cosmetics?.hat ? 1.5 : 1.26) * T;
  const base = o.owner ? `${o.name} 🔑` : (o.role && o.role !== 'player' ? `[${o.role.toUpperCase()}] ${o.name}` : o.name);
  const label = o.ghost ? `👻 ${base}` : base;
  const color = o.owner ? '#7CFC6B' : (ROLE_COLOR[o.role] || '#f2fbff');
  drawLabel(ctx, cx, y, NAME_FONT, label, color, 9, (c, tw) => {
    c.fillStyle = 'rgba(16,34,64,0.86)'; rr(c, -tw / 2 - 8, -16, tw + 16, 20, 7); c.fill();
    c.fillStyle = color; c.textBaseline = 'middle'; c.fillText(label, 0, -5.6);
  });
}
