// A white marble palace with blue roofs and gold, and temples along the road.
import { MARBLE_COLUMN, GOLDEN_BRICKS, BLUE_ROOF, ROSE_WINDOW, CHECKER, SUNSTONE, PAPER_LANTERN, ROSE, TULIP, LAVENDER, FLOWER_POT } from '../../shared/blocks.js';
import { block } from './block.js';

let B; const blocks = () => (B ||= { marble: block('White Marble'), smooth: block('Smooth Stone'), quartz: block('Quartz Block'), blue: block('Blue Marble'), red: block('Red Wool'), sky: block('Blue Glass'), leaves: 7, water: 15, gold: 13, glow: block('Glowstone') });
const GEMS = { 1: [24, 13, 26, 25], '-1': [26, 13, 24, 130] };

// A lamp post with flowers at its foot.
function lamp(p, x) {
  const y = p.road(x); p.box('bg', x, y - 4, x, y - 1, MARBLE_COLUMN); p.fg(x, y - 5, blocks().glow); p.fg(x, y - 6, GOLDEN_BRICKS);
}
export default {
  name: 'royal', board: 'royal',
  road: (x) => (Math.abs(x) <= 11 ? CHECKER : x % 6 === 0 ? GOLDEN_BRICKS : blocks().marble),
  under: () => blocks().smooth,
  cellar: (x) => (x % 5 === 0 ? blocks().quartz : blocks().blue),
  hub(p) {
    const b = blocks(), g = p.gallery, floor = p.door;
    p.box('bg', -11, g - 7, 11, floor - 1, b.marble);
    for (const x of [-11, -6, 6, 11]) { p.box('bg', x, g + 1, x, floor - 1, MARBLE_COLUMN); p.box('bg', x, g - 6, x, g - 1, MARBLE_COLUMN); }
    for (const x of [-10, 10]) for (const y of [g + 3, g - 4]) p.bg(x, y, ROSE_WINDOW);
    for (const x of [-5, 5]) p.box('bg', x, g + 1, x, g + 5, b.red);
    p.box('fg', -12, g, 12, g, GOLDEN_BRICKS);
    for (const x of [-10, -5, 5]) p.fg(x, g + 1, PAPER_LANTERN);
    for (const x of [-10, -6, 7]) p.fg(x, g - 1, FLOWER_POT);
    // the roof, a tower on each corner and the great one in the middle
    p.box('fg', -13, g - 7, 13, g - 7, b.quartz);
    for (let i = 0; i < 4; i++) p.box('fg', -8 + i, g - 8 - i, 8 - i, g - 8 - i, BLUE_ROOF);
    for (const s of [-1, 1]) {
      const x = s * 11; p.box('fg', x - 2, g - 12, x + 2, g - 8, b.marble); p.box('fg', x - 1, g - 11, x + 1, g - 9, ROSE_WINDOW); p.box('fg', x, g - 11, x, g - 9, MARBLE_COLUMN);
      p.box('fg', x - 3, g - 13, x + 3, g - 13, GOLDEN_BRICKS); const top = p.gable('fg', x - 2, x + 2, g - 14, BLUE_ROOF); p.fg(x, top - 1, BLUE_ROOF); p.fg(x, top - 2, b.gold);
    }
    p.box('fg', -4, g - 18, 4, g - 11, b.marble); p.box('fg', -2, g - 16, 2, g - 12, b.sky); for (const x of [-3, 0, 3]) p.box('fg', x, g - 17, x, g - 11, MARBLE_COLUMN);
    p.box('fg', -5, g - 19, 5, g - 19, GOLDEN_BRICKS); const top = p.gable('fg', -4, 4, g - 20, BLUE_ROOF); p.fg(0, top - 1, b.gold); p.fg(0, top - 2, SUNSTONE);
  },
  stop(p, x0, x1, y, i, way) {
    const b = blocks(), top = y - 8;
    p.box('bg', x0, top, x1, y - 1, (x) => (x === x0 || x === x1 ? MARBLE_COLUMN : b.blue));
    p.box('fg', x0 - 1, top, x1 + 1, top, GOLDEN_BRICKS);
    p.fg(way > 0 ? x1 - 1 : x0 + 1, y - 1, FLOWER_POT);
    if (i % 2) { // a dome
      const c = (x0 + x1) / 2; [0, 0, 1, 2].forEach((by, k) => p.box('fg', x0 + by, top - 1 - k, x1 - by, top - 1 - k, k ? BLUE_ROOF : b.quartz));
      p.fg(Math.floor(c), top - 5, b.gold); p.fg(Math.ceil(c), top - 5, b.gold); p.fg(Math.floor(c), top - 6, GEMS[way][i]); if (c % 1) p.fg(Math.ceil(c), top - 6, GEMS[way][i]);
    } else { // a temple front
      const peak = p.gable('fg', x0 - 1, x1 + 1, top - 1, b.marble, 1, BLUE_ROOF); const c = (x0 + x1) / 2;
      for (const x of new Set([Math.floor(c), Math.ceil(c)])) { p.fg(x, top - 2, GEMS[way][i]); p.fg(x, peak - 1, b.gold); }
    }
  },
  between(p) {
    for (const x of [-60, -46, -34, -23, 23, 33, 48, 60]) lamp(p, x);
    for (const [x, id] of [[12, ROSE], [-12, ROSE], [-22 - 11, LAVENDER], [-45, TULIP], [47, LAVENDER], [-59, ROSE], [59, ROSE]]) p.fg(x, p.road(x) - 1, id);
  },
};
