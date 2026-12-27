// The lobby: the 60 blocks to each side of the Main Door, where everyone arrives.
// The road, stairs, rooms, boards and signs are the same in every look; a look
// (hotel.js, royal.js, village.js, skyport.js) builds the houses around them.
import { PLATFORM, SIGN, ARROW, ORE, LAMP, SMALL_LOCK } from '../../shared/blocks.js';
import { surfaceAt } from '../../shared/terrain.js';
import * as words from './words.js';
import { FLOORS } from './exhibits.js';
import royal from './royal.js';
import village from './village.js';
import skyport from './skyport.js';
import hotel from './hotel.js';

export const LOOKS = { hotel, royal, village, skyport };
export const REACH = 60;               // blocks to each side
export const DOOR_ROW = surfaceAt(0);  // the Main Door is part of the road
const DIRT = 2, HUB = 11, GALLERY = DOOR_ROW - 9, CELLAR = DOOR_ROW + 6;

export const floorRow = (i) => GALLERY - 9 * (i + 1); // the row people stand on, for each floor above the lounge

// The road. It follows the land, level under each stop and with stairs of one block between them.
const STEPS = [[-58, 48], [-47, 49], [-46, 50], [-33, 51], [34, 52], [35, 51], [36, 50], [46, 49], [47, 48], [48, 47], [49, 46], [57, 45], [58, 44], [59, 43], [60, 42]];
export const roadAt = (x) => STEPS.find(([to]) => x <= to)[1];
const STOPS = [[13, 21], [24, 32], [37, 46], [50, 57]], LEFT_STOPS = [[-21, -13], [-32, -24], [-44, -35], [-57, -48]];

function make(look) {
  const tiles = new Map(), signs = {}, boards = [];
  // fg, bg: undefined leaves that layer as it is
  const put = (x, y, fg, bg) => { if (Math.abs(x) > REACH || y < 0) return; const k = `${x},${y}`, t = tiles.get(k) || tiles.set(k, [undefined, undefined]).get(k); if (fg !== undefined) t[0] = fg; if (bg !== undefined) t[1] = bg; };
  const pen = {
    put, road: roadAt, gallery: GALLERY, cellar: CELLAR, hub: HUB, door: DOOR_ROW,
    floors: FLOORS.map((_, i) => floorRow(i)),
    has: (x, y) => !!tiles.get(`${x},${y}`)?.[1], // is there a wall yet?
    fg: (x, y, id) => put(x, y, id), bg: (x, y, id) => put(x, y, undefined, id),
    box(layer, x0, y0, x1, y1, id) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) pen[layer](x, y, typeof id === 'function' ? id(x, y) : id); },
    // rows from `top` down, each `by` wider on both sides than the one above it
    gable(layer, x0, x1, y, id, by = 1, edge = id) { for (; x0 <= x1; y--, x0 += by, x1 -= by) for (let x = x0; x <= x1; x++) pen[layer](x, y, x < x0 + by || x > x1 - by ? edge : id); return y + 1; },
    sign(x, y, text, id = SIGN) { put(x, y, id); signs[`${x},${y}`] = text; },
    board(x, y, w, h, what) { boards.push({ x, y, w, h, look: look.board, ...what }); },
  };
  // the land: open air above the road, solid ground below it
  for (let x = -REACH; x <= REACH; x++) {
    const y = roadAt(x);
    for (let up = 0; up < y; up++) put(x, up, 0, 0);
    for (let down = y; down < Math.max(y + 1, surfaceAt(x)) + 1; down++) put(x, down, DIRT);
    put(x, y, look.road(x)); put(x, y + 1, look.under(x));
  }
  // the cellar under the door, with a hatch to drop through and jump back out of
  pen.box('bg', -HUB, DOOR_ROW, HUB, CELLAR, look.cellar); pen.box('fg', -HUB, DOOR_ROW + 1, HUB, CELLAR - 1, 0);
  for (let y = DOOR_ROW + 1; y <= CELLAR; y++) for (const x of [-HUB - 1, HUB + 1]) put(x, y, look.under(x));
  const veins = [ORE.coal, ORE.iron, ORE.lapis, ORE.gold, ORE.amethyst, ORE.emerald, ORE.ruby, ORE.diamond];
  for (let x = -HUB; x <= HUB; x++) { put(x, CELLAR, veins[Math.min(7, Math.floor((x + HUB) / 3))]); put(x, CELLAR + 1, look.under(x)); }

  look.hub(pen);
  STOPS.forEach(([x0, x1], i) => look.stop(pen, x0, x1, roadAt(x0), i, 1)); LEFT_STOPS.forEach(([x0, x1], i) => look.stop(pen, x0, x1, roadAt(x0), i, -1));
  look.between(pen);

  for (const x of [-9, -8]) for (const y of [DOOR_ROW, DOOR_ROW + 3]) put(x, y, PLATFORM);
  for (const x of [8, 9]) for (const y of [DOOR_ROW - 3, DOOR_ROW - 6, GALLERY]) put(x, y, PLATFORM);
  for (const x of [-10, 10]) put(x, DOOR_ROW + 2, LAMP);
  const on = DOOR_ROW - 1;
  pen.board(-4, GALLERY + 1, 9, 5, words.WELCOME);
  pen.board(-9, GALLERY - 6, 8, 4, words.TODAY); pen.board(0, GALLERY - 6, 8, 4, words.CONTROLS); pen.board(-4, DOOR_ROW + 1, 9, 3, words.DEEP);
  pen.sign(-2, on, words.NEAR_DOOR[1]); pen.sign(2, on, words.NEAR_DOOR[0]);
  pen.sign(7, on, words.UP, ARROW.up); pen.sign(-7, on, words.DOWN, ARROW.down); pen.sign(6, CELLAR - 1, words.MUSEUM);
  for (const [stops, texts, way] of [[STOPS, words.RIGHT, 1], [LEFT_STOPS, words.LEFT, -1]]) {
    stops.forEach(([x0, x1], i) => {
      const y = roadAt(x0), first = way > 0 ? x0 : x1;
      pen.board(x0 + 1, y - 7, x1 - x0 - 1, 4, texts[i]); pen.sign(first + way * 2, y - 1, (!look.floors && texts[i].plainSign) || texts[i].sign);
    });
    for (const x of [4, 11, 22, 34, 46, 58]) pen.sign(x * way, roadAt(x * way) - 1, words.toGo(REACH + 1 - x), way > 0 ? ARROW.right : ARROW.left);
  }
  // the floors above the lounge, each with four rare items on display, when the look has them
  if (look.floors) {
    // beside the lounge, a small base with a lock; the browser plays what the lock does
    const y = GALLERY, [lx, ly] = [22, y - 3];
    put(lx, ly, SMALL_LOCK); for (const x of [-1, 0, 1]) put(lx + x, ly + 1, PLATFORM);
    pen.board(14, y - 6.5, 6, 4.6, words.LOCK_HOW); pen.board(28, y - 6.5, 6, 4.6, words.LOCK_SIZES); pen.board(lx - 2, ly - 2, 5, 5, { kind: 'lock', title: 'Your base' });
    pen.sign(12, y - 1, words.TO_LOCK, ARROW.right); pen.sign(29, y - 1, words.LOCK_WHERE); pen.sign(33, y - 1, words.DROP, ARROW.right);
    pen.sign(10, GALLERY - 1, words.floorAbove(FLOORS[0].name), ARROW.up);
    FLOORS.forEach(({ cases }, i) => {
      const y = floorRow(i), next = FLOORS[i + 1]; for (const x of [8, 9]) for (const up of [0, 3, 6]) put(x, y + up, PLATFORM);
      cases.forEach((c, n) => pen.board(-11 + n * 5, y - 7.6, 4, 5.9, c));
      if (next) pen.sign(10, y - 1, words.floorAbove(next.name), ARROW.up); else pen.sign(10, y - 1, words.TOP);
    });
  }
  return { name: look.name, tiles, signs, boards };
}

const made = new Map();
export function lobby(name) { if (!made.has(name)) made.set(name, make(LOOKS[name])); return made.get(name); }
