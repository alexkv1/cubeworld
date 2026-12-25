// A player's character standing on grass under a clear sky, for the menus.
import { drawCharacter } from '/js/avatar.js';
import { warmTile, drawSprite } from '/js/textures.js';

const GRASS = 1, DIRT = 2;
const ground = (x, y) => (y === 0 ? GRASS : y > 0 ? DIRT : 0);

function scene(w, h, k, feet, tile) {
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const ctx = c.getContext('2d'); ctx.scale(k, k);
  const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#8fd0ff'); sky.addColorStop(1, '#cdeaff');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  for (let y = 0; feet + y * tile < h; y++) for (let x = 0; x * tile < w; x++) {
    drawSprite(ctx, warmTile(ground, x, y, ground(x, y), Math.round(tile * k), false), x * tile - tile / 2, feet + y * tile - tile / 2, tile * 2);
  }
  return c;
}

// Draws at the size the canvas has on the page, at the screen's resolution.
export function drawPortrait(canvas, profile, { facing = 1, time } = {}) {
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  const k = Math.min(2, devicePixelRatio || 1), small = h < 120;
  const feet = small ? h * 0.86 : h - 70, size = small ? h * 0.59 : Math.min(w * 0.62, feet / 1.75);
  const key = `${w}x${h}@${k}`;
  if (canvas.sceneKey !== key) {
    canvas.sceneKey = key; canvas.scene = scene(w, h, k, feet, small ? h * 0.375 : 64);
    canvas.width = canvas.scene.width; canvas.height = canvas.scene.height;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(canvas.scene, 0, 0);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  drawCharacter(ctx, w / 2, feet, size, {
    time, facing, walkPhase: 0, moving: false, punchT: 0, cosmetics: profile.equipped,
    name: profile.name || 'x', role: profile.role, owner: false, noName: true,
  });
}
