// The little landscape on the world menu's wilderness card: grass, a cave and
// ores, drawn with the game's own tiles.
import { drawTile } from '/js/textures.js';
import { drawSky } from '/js/art/sky.js';
import { BLOCKS } from '/shared/blocks.js';

const id = (name) => BLOCKS.findIndex((b) => b && b.name === name);
const KEY = { g: 'Grass', d: 'Dirt', s: 'Stone', w: 'Wood Log', l: 'Leaves', c: 'Coal Ore', i: 'Iron Ore', o: 'Gold Ore', e: 'Emerald Ore', x: 'Diamond Ore' };
const ROWS = [
  '                             ',
  '     lll                l    ',
  '    lllll   gg         lll   ',
  '     lwl   gddggg     lllll  ',
  '      w  ggdddsddggg   lwl   ',
  'ggggggggggddsssssdddggggggggg',
  'ddddsdddsss    ssscdddddsdddd',
  'dcsssssiss      ssssssossdscd',
  'sssxsssss   e  sssissssssesss',
];

export function drawWildScene(canvas) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const T = Math.max(20, Math.ceil(w / ROWS[0].length)), ctx = canvas.getContext('2d');
  const top = h - (ROWS.length - 0.5) * T, left = (w - ROWS[0].length * T) / 2;
  const clamp = (n, max) => Math.max(0, Math.min(max, n));
  const at = (x, y) => { const row = ROWS[clamp(y, ROWS.length - 1)], tile = KEY[row[clamp(x, row.length - 1)]]; return tile ? id(tile) : 0; };
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSky(ctx, w, h, 3, top + 5 * T, T, 0);
  ROWS.forEach((row, y) => { for (let x = 0; x < row.length; x++) {
    const b = at(x, y), sx = left + x * T, sy = top + y * T;
    if (b) drawTile(ctx, at, x, y, b, sx, sy, T);
    else if (y > 5) { drawTile(ctx, () => id('Stone'), x, y, id('Stone'), sx, sy, T, true); ctx.fillStyle = 'rgba(6,20,30,.45)'; ctx.fillRect(sx, sy, T + 0.5, T + 0.5); }
  } });
}
