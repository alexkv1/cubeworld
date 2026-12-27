// A grand hotel: damask wallpaper over wood panels, chandeliers and one long red
// carpet, from the hall at the Main Door through a room at every stop.
import { DAMASK, IVORY_DAMASK, PANELING, CARPET, CHANDELIER, POTTED_PALM, GOLDEN_BRICKS, SOFA, TABLE, CHAIR, CANDLE, FIREPLACE, FLOWER_POT, CHECKER, LAMP, RED_ROOF } from '../../shared/blocks.js';
import { block } from './block.js';

const LOG = 5, PLANKS = 6, GLASS = 10, GOLD = 13, BOOKS = 123;
let B; const blocks = () => (B ||= { marble: block('White Marble'), black: block('Black Marble'), quartz: block('Quartz Block'), brick: block('Sandstone'), lit: block('Yellow Glass') });
// The floor each part of the house goes by: its rooms are eight high, and stairs belong to the higher one.
const PARTS = [[-60, -46, 49], [-45, -33, 51], [-32, -13, 52], [13, 33, 52], [34, 46, 49], [47, 60, 45]];
// What stands in the rooms, counted from the side of the Main Door: [steps in, block].
const ROOMS = {
  1: [[[4, SOFA], [5, SOFA], [7, POTTED_PALM]], [[4, FIREPLACE], [6, CHAIR], [7, POTTED_PALM]], [[4, TABLE], [5, TABLE], [7, SOFA], [8, SOFA]], [[4, POTTED_PALM], [5, SOFA], [6, SOFA]]],
  '-1': [[[4, POTTED_PALM], [6, SOFA], [7, SOFA]], [[4, CHAIR], [5, TABLE], [7, FLOWER_POT]], [[4, SOFA], [5, SOFA], [7, FIREPLACE]], [[4, TABLE], [5, CHAIR], [7, POTTED_PALM]]],
};

// A wall: panels at the foot, wallpaper above, a golden rail under the ceiling.
const wall = (p, x, top, paper) => { const y = p.road(x); p.box('bg', x, top, x, y - 3, paper); p.box('bg', x, y - 2, x, y - 1, PANELING); };
const pillar = (p, x, top) => { const y = p.road(x); p.box('bg', x, top, x, y - 1, blocks().quartz); p.bg(x, top, GOLD); p.bg(x, y - 1, GOLD); };
// One storey seen from outside, with its windows lit.
function storey(p, x0, x1, y, every = 3) {
  const b = blocks(); p.box('fg', x0, y - 3, x1, y, b.brick);
  for (let x = x0 + 1; x < x1; x++) if ((x - x0) % every === 1 && x + (every > 3 ? 1 : 0) < x1) p.box('fg', x, y - 2, x + (every > 3 ? 1 : 0), y - 1, b.lit);
  p.box('fg', x0, y - 4, x1, y - 4, b.quartz);
}
// Beside the lounge: wallpaper, and in the middle a small cabin for the lock to protect.
function lockRoom(p, x0, x1, y) {
  p.box('fg', x0, y, x1, y, CARPET); p.box('fg', x0, y - 8, x1, y - 8, blocks().quartz); p.box('bg', x0, y - 7, x1, y - 3, DAMASK); p.box('bg', x0, y - 2, x1, y - 1, PANELING);
  p.box('bg', 20, y - 4, 24, y - 1, PLANKS); p.box('bg', 20, y - 5, 24, y - 5, RED_ROOF); for (const x of [20, 24]) p.box('bg', x, y - 4, x, y - 1, LOG);
  p.fg(20, y - 1, FLOWER_POT); for (const x of [13, 26]) p.fg(x, y - 7, CHANDELIER); p.fg(31, y - 1, POTTED_PALM); p.fg(16, y - 1, SOFA); p.fg(17, y - 1, SOFA);
}
export default {
  name: 'hotel', board: 'hotel', floors: true,
  road: (x) => (Math.abs(x) === 12 || Math.abs(x) === 60 ? GOLDEN_BRICKS : CARPET),
  under: (x) => (x % 4 ? blocks().marble : blocks().black),
  cellar: (x, y) => (x % 5 === 0 ? blocks().quartz : y > 55 ? PANELING : DAMASK),
  hub(p) {
    const b = blocks(), g = p.gallery, floor = p.door;
    for (let x = -12; x <= 12; x++) wall(p, x, g + 1, DAMASK);
    for (const x of [-12, -6, 6, 12]) pillar(p, x, g + 1);
    for (const x of [-10, 10]) p.box('bg', x, g + 3, x, g + 5, GLASS);
    p.box('bg', -12, g, 12, g, PANELING);
    p.box('fg', -12, g, 12, g, CHECKER); for (const x of [-9, -5, 5]) p.fg(x, g + 1, CHANDELIER);
    for (const [x, id] of [[-10, POTTED_PALM], [-6, SOFA], [-5, SOFA], [5, SOFA], [6, SOFA], [10, POTTED_PALM]]) p.fg(x, floor - 1, id);
    // the lounge upstairs
    p.box('bg', -12, g - 8, 12, g - 3, IVORY_DAMASK); p.box('bg', -12, g - 2, 12, g - 1, PANELING); for (const x of [-12, 12]) p.box('bg', x, g - 8, x, g - 1, b.quartz);
    p.box('bg', 9, g - 5, 10, g - 3, GLASS); p.box('bg', -11, g - 5, -10, g - 3, GLASS); for (const x of [-1, -11, 6]) p.fg(x, g - 8, CHANDELIER);
    for (const [x, id] of [[-11, POTTED_PALM], [-8, SOFA], [-7, SOFA], [-5, TABLE], [-3, FIREPLACE], [-1, CHAIR], [1, TABLE], [2, TABLE], [4, SOFA], [5, SOFA], [6, POTTED_PALM], [11, POTTED_PALM]]) p.fg(x, g - 1, id);
    for (const x of [-5, 1]) p.fg(x, g - 2, CANDLE);
    p.bg(-9, g - 1, BOOKS); p.bg(-9, g - 2, BOOKS);
    // the floors with the rare items, and the roof
    p.floors.forEach((y, i) => {
      const paper = i % 2 ? IVORY_DAMASK : DAMASK; p.box('bg', -12, y - 8, 12, y - 3, paper); p.box('bg', -12, y - 2, 12, y, PANELING);
      for (const x of [-12, 12]) { p.box('bg', x, y - 8, x, y - 1, b.quartz); p.bg(x, y - 8, GOLD); p.bg(x, y - 1, GOLD); } p.box('bg', 10, y - 6, 11, y - 3, GLASS);
      p.box('fg', -12, y, 12, y, CARPET); for (const x of [-13, 13]) p.fg(x, y, GOLDEN_BRICKS); for (const x of [-7, -2, 3, 9]) p.fg(x, y - 8, CHANDELIER); p.fg(11, y - 1, POTTED_PALM);
    });
    const top = p.floors.at(-1) - 9; p.box('fg', -13, top, 13, top, b.quartz); p.box('fg', -13, top - 1, 13, top - 1, GOLDEN_BRICKS);
    p.box('fg', -3, top - 2, 3, top - 2, b.quartz); p.box('fg', -1, top - 3, 1, top - 3, GOLD); p.fg(0, top - 4, GOLD); p.fg(0, top - 5, LAMP);
    for (const x of [-12, -9, -6, 6, 9, 12]) p.fg(x, top - 2, POTTED_PALM);
  },
  stop(p, x0, x1, y, i, way) {
    const top = y - 8, paper = i % 2 ? DAMASK : IVORY_DAMASK, from = way > 0 ? x0 : x1;
    for (let x = x0; x <= x1; x++) wall(p, x, top, paper); for (const x of [x0, x1]) pillar(p, x, top);
    if (i === 2) p.box('bg', x0 + 1, y - 3, x1 - 1, y - 1, (x) => ((x - x0) % 4 ? BOOKS : PANELING)); // the library
    for (const [n, id] of ROOMS[way][i]) { const x = from + n * way; if (x <= x0 || x >= x1) continue; p.fg(x, y - 1, id); if (id === TABLE && n === 4) p.fg(x, y - 2, CANDLE); }
    for (const x of [x0 + 2, x1 - 2]) p.fg(x, top, CHANDELIER);
  },
  between(p) {
    const b = blocks(), rooms = new Set(); // the passages, with tall windows
    for (const [x0, x1, level] of PARTS) {
      const top = level - 9, room = x0 === 13; // the room with the lock lies over this part
      for (let x = x0; x <= x1; x++) {
        if (!p.has(x, level - 5)) { wall(p, x, top + 1, IVORY_DAMASK); if (x % 2 === 0) p.box('bg', x, p.road(x) - 5, x, p.road(x) - 3, GLASS); rooms.add(x); }
        else for (let y = top + 1; !p.has(x, y); y++) p.bg(x, y, IVORY_DAMASK);
      }
      p.box('fg', x0, top, x1, top, b.quartz); const roof = room ? top - 9 : top - 7;
      if (room) lockRoom(p, x0, x1, top); else { p.box('fg', x0, top - 1, x1, top - 1, GOLDEN_BRICKS); storey(p, x0, x1, top - 2); }
      p.box('fg', x0, roof, x1, roof, GOLDEN_BRICKS); for (let x = x0 + 2; x < x1; x += 5) p.fg(x, roof - 1, POTTED_PALM);
    }
    for (const x of [-60, 60]) pillar(p, x, p.road(x) - (x < 0 ? 7 : 5));
  },
};
