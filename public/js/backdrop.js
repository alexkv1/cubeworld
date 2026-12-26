// The little world behind the login screen and the World Menu, stretched to cover
// the screen. Its blocks are painted a few times a second, for the water and lava;
// the sky and the people move all the time.
import { ClientWorld } from '/js/world.js';
import { drawSky } from '/js/art/sky.js';
import { drawCharacterCached } from '/js/avatar.js';
import { drawTree } from '/js/textures.js';
import { Ambience } from '/js/ambience.js';
import { BLOCKS } from '/shared/blocks.js';

const MAP = [
  '.............................',
  '.............................',
  '.................bbbbbbbbb...',
  '.LLL............bbbbbbbbbbb..',
  'LLLLL............GPPPuPPPG...',
  'LLLLL.....===....G.......G...',
  'LLTLL............P.HH....P...',
  '..T..............P.HH....P.qN',
  '..T.S.j.U........D.......P.fN',
  'ggggggggwwwwwgggPPPPPPPPPPPgg',
  'ddddddddwwwwwdddddddddddddddd',
  'dddddddaaaaaaaddddd.....ddddd',
  'dssdddddaaaadddss.........sss',
  'soss.....sssssessy......XtsEs',
  'ssz......ssossssssllllssssssr',
  'srs.y..R.sssszsssssllssssssss',
  'KKKKKKKKKKKKKKKKKKKKKKKKKKKKK',
];
const LETTERS = {
  b: 'Brick', L: 'Leaves', G: 'Glass', P: 'Planks', u: 'Lamp', '=': 'Platform', T: 'Wood Log', H: 'Bookshelf', q: 'Diamond Lock', N: 'Pink Neon',
  S: 'Sign', j: 'Pumpkin', U: 'Bounce Pad', D: 'Door', f: 'Checkpoint', g: 'Grass', w: 'Water', d: 'Dirt', a: 'Sand', s: 'Stone', o: 'Gold Ore',
  e: 'Diamond Ore', y: 'Purple Crystal', X: 'Crate', t: 'TNT', E: 'Emerald Ore', z: 'Gem Rock', l: 'Lava', r: 'Ruby Ore', R: 'Barrel', K: 'Bedrock',
};
const PEOPLE = [
  { name: 'Mira', x: 5.35, y: 9, facing: 1, cosmetics: { hat: 602, back: 604 } },
  { name: 'Zoe', x: 23, y: 9, facing: 1, cosmetics: { hat: 614, hand: 644, body: 661 } },
  { name: 'Bo', x: 6.2, y: 16, facing: 1, cosmetics: { body: 662 } },
  { name: 'Kai', x: 11.5, y: 5, facing: -1, cosmetics: { back: 637, hat: 608 } },
  { name: 'Lin', x: 22.6, y: 14, facing: 1, cosmetics: { back: 630, hat: 606, hand: 641 } },
  { name: 'Alex', x: 14.6, y: 9, facing: 1, cosmetics: { hat: 603, back: 634, hand: 646 } },
];
const W = MAP[0].length, H = MAP.length, T = 64;

function paint() {
  const id = (name) => { const b = BLOCKS.find((d) => d && d.name === name); return b ? b.id : 0; };
  const world = new ClientWorld();
  world.w = world.maxX = W; world.h = H; world.fg = new Uint8Array(W * H); world.bg = new Uint8Array(W * H);
  MAP.forEach((row, y) => [...row].forEach((c, x) => {
    if (LETTERS[c]) world.set(x, y, id(LETTERS[c]));
    if (y >= 3 && y <= 8 && x >= 17 && x <= 25) world.set(x, y, id('Planks'), 'bg'); // the house's back wall
    else if (y >= 11 && y < 16) world.set(x, y, id('Stone'), 'bg');
  }));
  const canvas = document.createElement('canvas'); canvas.width = W * T; canvas.height = H * T;
  return { world, canvas, step: -1, air: new Ambience(), cam: { x: W / 2, y: H / 2, w: W * T, h: H * T, TILE: T } };
}
function paintBlocks(s, time) {
  const step = Math.floor(time * 5); if (step === s.step) return; s.step = step;
  const ctx = s.canvas.getContext('2d'); ctx.clearRect(0, 0, s.cam.w, s.cam.h);
  s.world.prepare(s.cam, 1); s.world.draw(ctx, s.cam, 1, time); drawTree(ctx, 7.5 * T, 9 * T, T, 27, 3, time, 0);
}

let scene = null;
// Covers a w × h area, keeping the ground line in view. time: in seconds, 0 to stand still
export function drawBackdrop(ctx, w, h, time = 0) {
  scene ||= paint(); paintBlocks(scene, time);
  const { cam, canvas } = scene, k = Math.max(w / cam.w, h / cam.h), sw = w / k, sh = h / k;
  ctx.save(); ctx.imageSmoothingQuality = 'high';
  ctx.scale(k, k); ctx.translate(-(cam.w - sw) / 2, -Math.min(cam.h - sh, Math.max(0, 9 * T - sh * 0.62)));
  drawSky(ctx, cam.w, cam.h, 3 + time * 0.12, 9 * T, T, time);
  ctx.drawImage(canvas, 0, 0);
  for (const p of PEOPLE) drawCharacterCached(ctx, p.x * T, p.y * T, T, { ...p, role: 'player', walkPhase: 0, punchT: 0, time: time || 1 }, p.look ||= {});
  scene.air.draw(ctx, cam, scene.world, time, 0, 0);
  ctx.restore();
}
