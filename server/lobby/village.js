// A village under a giant tree with lanterns in it, and a cottage at every stop.
import { PAPER_LANTERN, FAIRY_LIGHTS, SUNFLOWER, TULIP, ROSE, LAVENDER, DAISY, POPPY, TALL_GRASS, BERRY_BUSH, FLOWER_POT, RED_ROOF, BLUE_ROOF, CHERRY_PLANKS, CHERRY_LOG, MAHOGANY_PLANKS, BIRCH_LOG, BLOSSOM_LEAVES, GOLDEN_LEAVES, FLOWER_PAPER, STRIPED_PAPER, PAPER_WALL, VINES, CANDLE, TABLE, CHAIR } from '../../shared/blocks.js';
import { hash2, noise2D } from '../../shared/terrain.js';
import { block } from './block.js';

const LOG = 5, PLANKS = 6, LEAVES = 7, GLASS = 10, GRASS = 1, COBBLE = 4, MOSSY = 20, BRICK = 9, CLOUD = block('Cloud');
let B; const blocks = () => (B ||= { birch: block('Birch Planks'), spruce: block('Spruce Planks'), dark: block('Dark Planks'), hay: block('Hay Bale'), barrel: block('Barrel'), lamp: 14 });
// [wall, posts, roof, its edge] of the cottages
const HOUSES = { 1: [[PAPER_WALL, LOG, RED_ROOF, MAHOGANY_PLANKS], [PLANKS, LOG, 'hay', PLANKS], [CHERRY_PLANKS, CHERRY_LOG, BLUE_ROOF, 'birch'], ['birch', BIRCH_LOG, RED_ROOF, MAHOGANY_PLANKS]], '-1': [[FLOWER_PAPER, LOG, 'hay', PLANKS], [STRIPED_PAPER, BIRCH_LOG, BLUE_ROOF, 'birch'], [PAPER_WALL, CHERRY_LOG, RED_ROOF, MAHOGANY_PLANKS], [PLANKS, LOG, 'hay', PLANKS]] };

// A ragged ball of leaves with lights hanging out of it. Those of the second kind sit in it in patches.
function crown(p, cx, cy, rx, ry, [most, some = most]) {
  for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
    let low = null;
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (d > 1 - hash2(x, y, 11) * 0.22) continue;
      p.put(x, y, noise2D(x / 3.2, y / 2.4, 5) > 0.62 ? some : most, LOG); low = y;
    }
    if (low === null) continue; const r = hash2(x, cx & 255, 23);
    if (r < 0.22) p.fg(x, low + 1, PAPER_LANTERN); else if (r < 0.62) p.fg(x, low + 1, FAIRY_LIGHTS); else if (r < 0.85) for (let i = 1; i < 2 + r * 4; i++) p.bg(x, low + i, VINES);
  }
}
export default {
  name: 'village', board: 'wood',
  road: (x) => { const r = hash2(x, 3, 77); return Math.abs(x) <= 11 ? (r < 0.5 ? COBBLE : MOSSY) : r < 0.3 ? COBBLE : GRASS; },
  under: () => 2,
  cellar: (x) => (x % 5 === 0 ? LOG : blocks().spruce),
  hub(p) {
    const b = blocks(), g = p.gallery, floor = p.door;
    // the trunk, wide at the foot, with a room in it
    for (let y = 14; y < floor; y++) { const half = y > floor - 3 ? 8 + (y - floor + 3) : y > g ? 7 : y > g - 8 ? 5 : 3; p.box('bg', -half, y, half, y, LOG); }
    p.box('bg', -6, g + 1, 6, floor - 1, b.dark);
    crown(p, -13, 27, 8, 4.6, [LEAVES, BLOSSOM_LEAVES]); crown(p, 13, 26, 8, 4.6, [LEAVES, GOLDEN_LEAVES]);
    crown(p, 0, 21, 15, 8.5, [LEAVES, BLOSSOM_LEAVES]);
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) p.box('bg', s * (4 + i), 33 - (i >> 1), s * (4 + i), 34 - (i >> 1), LOG); // the two great branches
    // the deck around it
    p.box('fg', -12, g, 12, g, PLANKS); for (const x of [-11, 11]) p.box('bg', x, g + 1, x, floor - 1, LOG);
    p.box('bg', -10, g - 6, 10, g - 1, b.spruce); for (const x of [-10, 10]) p.box('bg', x, g - 6, x, g - 1, LOG);
    p.box('fg', -12, g - 7, 12, g - 7, b.hay); p.box('fg', -10, g - 8, 10, g - 8, b.hay);
    for (const x of [-11, 11]) p.fg(x, g - 6, PAPER_LANTERN);
    for (const x of [-11, -5, 5, 11]) p.fg(x, g + 1, PAPER_LANTERN);
    for (const x of [-10, 7]) p.fg(x, g - 1, FLOWER_POT); p.fg(-6, g - 1, CHAIR); p.fg(-5, g - 1, CHAIR);
    p.fg(10, floor - 1, FLOWER_POT); p.fg(-10, floor - 1, FLOWER_POT);
  },
  stop(p, x0, x1, y, i, way) {
    const b = blocks(), [wall, post, roof, edge] = HOUSES[way][i].map((v) => b[v] || v), top = y - 8;
    p.box('bg', x0, top, x1, y - 1, (x) => (x === x0 || x === x1 ? post : wall)); p.box('bg', x0, y - 3, x1, y - 3, post);
    for (const x of [x0 + 1, x1 - 1]) p.bg(x, y - 2, GLASS);
    const chimney = way > 0 ? x1 - 2 : x0 + 2; p.box('fg', chimney, top - 5, chimney, top - 1, BRICK);
    for (const [dx, dy] of [[0, 6], [1, 7], [0, 8], [1, 8], [2, 9]]) p.bg(chimney + dx * way, top - dy, CLOUD);
    p.gable('fg', x0 - 1, x1 + 1, top, roof, 1, edge); p.box('fg', x0 - 1, top, x1 + 1, top, edge);
    const c = (x0 + x1) / 2; for (const x of new Set([Math.floor(c), Math.ceil(c)])) p.fg(x, top - 2, GLASS);
    for (const x of [x0, x1]) p.fg(x, top + 1, PAPER_LANTERN);
    p.fg(way > 0 ? x1 - 1 : x0 + 1, y - 1, i % 2 ? CANDLE : FLOWER_POT);
  },
  between(p) {
    const flora = [SUNFLOWER, TULIP, ROSE, LAVENDER, DAISY, POPPY, TALL_GRASS, BERRY_BUSH, TALL_GRASS];
    for (let x = -60; x <= 60; x++) if ([12, 23, 33, 35, 47, 48, 49, 59, 60].includes(Math.abs(x)) && p.road(x) !== undefined) p.fg(x, p.road(x) - 1, flora[Math.floor(hash2(x, 9, 31) * flora.length)]);
    for (const x of [-46, -23, 23, 48]) { const y = p.road(x); p.box('bg', x, y - 5, x, y - 1, LOG); p.box('bg', x - 1, y - 5, x + 1, y - 5, LOG); for (const d of [-1, 1]) p.fg(x + d, y - 4, PAPER_LANTERN); }
    for (const [x, kinds] of [[-60, [BLOSSOM_LEAVES]], [60, [GOLDEN_LEAVES, LEAVES]]]) { const y = p.road(x); p.box('bg', x, y - 6, x, y - 1, LOG); crown(p, x, y - 8, 3.2, 2.6, kinds); }
  },
};
