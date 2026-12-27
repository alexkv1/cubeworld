// A station under a dome of northern lights, with neon screens along the road.
import { AURORA_GLASS, STARRY_SKY, MOONSTONE, DISCO_FLOOR, STEEL_PANEL, STEEL_GRATE, CIRCUIT, PRISM, COSMIC_CRYSTAL, RAINBOW } from '../../shared/blocks.js';
import { block } from './block.js';

let B; const blocks = () => (B ||= { basalt: block('Basalt'), black: block('Black Marble'), cloud: block('Cloud'), cyan: block('Cyan Neon'), pink: block('Pink Neon'), yellow: block('Yellow Neon'), green: block('Green Neon'), blue: block('Blue Neon'), orange: block('Orange Neon'), white: block('White Neon'), red: block('Red Neon') });
const COLORS = { 1: ['cyan', 'orange', 'yellow', 'pink'], '-1': ['green', 'yellow', 'blue', 'pink'] };

// A small island in the sky with a crystal on it.
function island(p, x, y, half, id) { const b = blocks(); p.box('fg', x - half, y, x + half, y, MOONSTONE); p.box('fg', x - half + 1, y + 1, x + half - 1, y + 1, b.basalt); if (half > 2) p.box('fg', x - half + 2, y + 2, x + half - 2, y + 2, b.basalt); p.fg(x, y - 1, id); }
export default {
  name: 'skyport', board: 'neon',
  road: (x) => (Math.abs(x) <= 11 ? DISCO_FLOOR : x % 4 === 0 ? blocks().cyan : STEEL_PANEL),
  under: (x) => (x % 3 ? blocks().basalt : CIRCUIT),
  cellar: (x) => (x % 5 === 0 ? blocks().blue : STARRY_SKY),
  hub(p) {
    const b = blocks(), g = p.gallery, floor = p.door, R = 13;
    p.box('bg', -11, g + 1, 11, floor - 1, STARRY_SKY);
    for (const [x, id] of [[-11, b.pink], [-6, b.cyan], [6, b.cyan], [11, b.pink]]) p.box('bg', x, g + 1, x, floor - 1, id);
    p.box('fg', -13, g, 13, g, STEEL_PANEL); for (const x of [-13, -12, 12, 13]) p.fg(x, g, b.pink); for (const x of [-9, -6, -3, 0, 3, 6]) p.fg(x, g, b.cyan);
    // the dome
    for (let x = -R; x <= R; x++) for (let y = g - R; y < g; y++) {
      const d = Math.hypot(x, y - g); if (d > R + 0.4) continue;
      if (d > R - 0.7) p.fg(x, y, x % 4 === 0 ? b.white : AURORA_GLASS); else p.bg(x, y, STARRY_SKY);
    }
    for (let i = 0; i < 3; i++) p.box('fg', -2 + i, g - R - 1 - i, 2 - i, g - R - 1 - i, i ? STEEL_PANEL : b.pink);
    p.box('fg', 0, g - R - 6, 0, g - R - 3, b.cyan); p.fg(0, g - R - 7, COSMIC_CRYSTAL); for (const s of [-1, 1]) for (let i = 1; i < 4; i++) p.fg(s * i, g - R - 3 - i, b.pink);
    for (const x of [-10, 10]) p.fg(x, g - 1, COSMIC_CRYSTAL);
    for (const [x, y] of [[0, g - 9], [-5, g - 8], [5, g - 8]]) p.fg(x, y, PRISM);
    for (const s of [-1, 1]) { island(p, s * 19, g - 12, 3, PRISM); island(p, s * 31, g - 8, 2, COSMIC_CRYSTAL); island(p, s * 44, g - 14, 3, RAINBOW); }
  },
  stop(p, x0, x1, y, i, way) {
    const b = blocks(), neon = b[COLORS[way][i]], top = y - 8;
    p.box('bg', x0 + 1, top, x1 - 1, y - 3, b.black); p.box('bg', x0 + 1, y - 2, x1 - 1, y - 1, STARRY_SKY);
    for (const x of [x0, x1]) { p.box('bg', x, top, x, y - 1, STEEL_PANEL); p.box('fg', x, top - 1, x, top, neon); }
    p.box('fg', x0 + 1, top, x1 - 1, top, neon); p.box('bg', x0 + 1, y - 3, x1 - 1, y - 3, neon);
    const c = (x0 + x1) / 2, mid = [...new Set([Math.floor(c), Math.ceil(c)])];
    if (i % 2) { for (const x of mid) { p.box('fg', x, top - 4, x, top - 1, STEEL_PANEL); p.fg(x, top - 5, neon); } for (const d of [1, 2, 3]) { p.fg(mid[0] - d, top - 2 - d, neon); p.fg(mid.at(-1) + d, top - 2 - d, neon); } } // a dish
    else { p.box('fg', x0 + 2, top - 1, x1 - 2, top - 1, STEEL_PANEL); p.box('fg', x0 + 3, top - 2, x1 - 3, top - 2, AURORA_GLASS); for (const x of mid) p.fg(x, top - 3, PRISM); }
  },
  between(p) {
    const b = blocks();
    for (const x of [-60, -46, -34, -23, 23, 33, 48, 60]) { const y = p.road(x); p.box('bg', x, y - 5, x, y - 1, STEEL_PANEL); p.fg(x, y - 6, Math.abs(x) === 60 ? b.green : b.pink); p.fg(x, y - 7, STEEL_GRATE); }
  },
};
