// Buildings of the wilderness, left behind by nobody knows whom: cabins, ruins,
// towers, dungeons, mine shafts and islands in the sky. Most hide a chest.
//
// Drawn as pictures, one letter per tile. "." is empty with a wall behind it, a
// space leaves the land as it is. Lower-case letters stand on that same wall.
import { hash2 } from './world.js';
import { PLATFORM, SPIKES, TREASURE, DEATH_SPIKES } from '../shared/blocks.js';

const GRASS = 1, DIRT = 2, STONE = 3, COBBLE = 4, LOG = 5, PLANKS = 6, LEAVES = 7, GLASS = 10, STONEBRICK = 11, SNOW = 12, LAMP = 14, ICE = 18;
const OBSIDIAN = 19, MOSSY = 20, SANDSTONE = 21, GEM_ROCK = 37, SPRUCE = 81, DARK = 82, BASALT = 89, REDSANDSTONE = 111, HAY = 113, MUSHROOM = 117, CRATE = 121, BARREL = 122, BOOKS = 123, CLOUD = 124, CRYSTAL = 132, GLOW = 133, WATER = 15, SAIL = 34, BONE = 118, QUARTZ = 129;
const THINGS = { '*': TREASURE, k: BOOKS, x: CRATE, b: BARREL, o: LAMP, h: HAY, g: GEM_ROCK, '=': PLATFORM, '^': SPIKES, '!': DEATH_SPIKES, y: CRYSTAL, l: GLOW };

const CABIN = ['    RRRRR    ', '  RRRRRRRRR  ', ' RR.......RR ', '  #.ww.ww.#  ', '  .k..o...#  ', '  .kxb..*.#  ', '  #########  '];
const BARN = ['     RRR     ', '   RRRRRRR   ', ' RRR.....RRR ', '  #.......#  ', '  #hh.....#  ', '  #hhh..x..  ', '  #hhhb.x*.  ', '  #########  '];
const HOUSE_RUIN = [' #         # ', ' ##.     .## ', ' #...   ...# ', '  ......... #', ' #...=...... ', ' #.b....*... ', ' ########### '];
const TOWER = [' # # # ', ' ##### ', ' #*..# ', ' #===# ', ' #...# ', ' #...# ', ' #===# ', ' #..x# ', ' #...# ', ' #===# ', ' .....#', ' ..b...', ' ##### '];
const IGLOO = ['   #####   ', '  #.....#  ', ' ##..o..## ', '  .....*.# ', ' ######### '];
const HUT = ['  RRRRRRR  ', ' RRRRRRRRR ', '  #.w.w.#  ', '  .......  ', '  ..x.*b.  ', ' ######### ', '  L     L  ', '  L     L  ', '  L     L  '];
const DUNGEON = ['###############', '#.....l.l.....#', '#.............#', '...............', '...==.....==...', '#.......*.....#', '#.x..^^^#^^^.b#', '###############'];
const VAULT = ['#################', '#...l.......l...#', '#...............#', '....====.====....', '................#', '#y.....g*g.....y#', '#^^^^^####^^^^^^#', '#################'];
const SHAFT = ['R    RRRR    RRRR    RRRR    R', '.............................', '..............o..............', '.............................', '..x......b.........xx*.......'];
const ISLAND = ['    LL        ', '   LLLL    *  ', '    TT   GGGG ', ' GGGGGGGGGGGG ', '  DDDDDDDDD   ', '~~~DSSSDD~~~~ ', '   ~~~~~~     '];
const TEMPLE = ['   ~~#######~~   ', '    ##.....##    ', '    #..l.l..#    ', '    ....*....    ', '   ###########   ', ' ~~~~#######~~~~ ', '   ~~~~~~~~~~    '];

const SHIP = ['       |        ', '       |ww      ', '       |www     ', ' #     |     ## ', ' ##..x....*b### ', '  ############  ', '   ##########   '];
const CAMP = ['  .........  ', ' ........... ', ' ........... ', ' ..x.o..*b.. ', ' ########### '];
const GEODE = ['   #####   ', ' ##QQQQQ## ', ' #QQ...QQ# ', '#QQ.....QQ#', '#Q...y...Q#', '#QQ.y*y.QQ#', ' #QQQQQQQ# ', '  #######  '];
const FOSSIL = ['          BBB ', 'B B B B B BB B', ' BBBBBBBBBBBB ', ' B B B B B    ', 'B B B B B     '];
const TOADHOUSE = ['   RRRRR   ', '  RRRRRRR  ', ' RRRRRRRRR ', '   #...#   ', '   .l.*.   ', '   #####   '];
// The bricks of a dungeon go with the rock around it.
const BRICKS = { ice: 94, sand: SANDSTONE, fungus: MOSSY, crystal: 90, ember: 95 };

// Every 96 tiles there is room for one of each kind of place.
const CELL = 96, REACH = 20;           // no building is wider than twice REACH
const pyramid = (x, y, tall) => { // the ground row is its lowest one
  const up = tall - 1 - y, off = Math.abs(x); if (off > tall - 1 - up) return null;
  if (up >= 1 && up <= 4 && off <= 4) return up === 1 && x === 0 ? '*' : up === 1 && (x === -3 || x === 3) ? 'x' : up === 4 && x === 0 ? 'l' : '.';
  return up === 1 && x < 0 ? '.' : '#'; // the way in is at the bottom left
};

// seedOf(k): the number that decides about cell k.
// put(x, y, fg, bg): replaces a tile; an undefined layer stays as it is.
// ground: { surfaceAt, biomeAt, regionAt, sea, tierAt }
export function build(x0, x1, seedOf, ground, put) {
  for (let k = Math.floor((x0 - REACH) / CELL); k <= Math.floor((x1 + REACH) / CELL); k++) {
    const seed = seedOf(k), roll = (n) => hash2(k, n, seed), spot = (n) => k * CELL + REACH + Math.floor(roll(n) * (CELL - 2 * REACH));
    const draw = (picture, cx, top, mat, { worn = 0, wall, legs, wet } = {}) => {
      const left = cx - (picture[0].length >> 1);
      if (left > x1 || left + picture[0].length <= x0) return;
      picture.forEach((row, j) => { for (let i = Math.max(0, x0 - left); i < row.length && left + i < x1; i++) {
        const c = row[i], x = left + i, y = top + j, none = wet && y >= ground.sea ? WATER : 0; if (c === ' ') continue;
        if (c === '#' || c === 'R') { const r = worn && hash2(x, y, seed ^ 7); if (!(r && r < worn) || j === picture.length - 1) put(x, y, r > 1 - worn ? MOSSY : c === 'R' ? mat.R : mat['#'], wall); }
        else if (c === 'w') put(x, y, none, wet ? SAIL : GLASS);
        else if (c === '|') put(x, y, none, LOG);
        else if (c in mat) put(x, y, mat[c]);
        else put(x, y, THINGS[c] || none, wall);
      } });
      if (legs) for (let i = 0; i < picture[0].length; i++) { // no gap between the floor and lower ground
        if (picture.at(-1)[i] === ' ') continue; const x = left + i; if (x < x0 || x >= x1) continue;
        for (let y = top + picture.length; y < ground.surfaceAt(x); y++) put(x, y, legs, undefined);
      }
    };
    // on the ground
    const a = spot(1), tier = ground.tierAt(a), biome = ground.biomeAt(a), r = roll(2), wet = [-6, 0, 6].some((d) => ground.surfaceAt(a + d) > ground.sea);
    if (Math.abs(a) > 75 && r < 0.5 + tier * 0.05) {
      let floor = 999; for (let d = -7; d <= 7; d++) floor = Math.min(floor, ground.surfaceAt(a + d)); // level with the highest ground, so doors stay free
      const at = (picture) => floor - picture.length + 1;
      if (wet) { if (biome === 'swamp') draw(HUT, a, ground.sea - 7, { R: DARK, '#': SPRUCE, L: LOG }, { wall: DARK, legs: LOG }); else if (ground.surfaceAt(a) - ground.sea > 3) draw(SHIP, a, ground.surfaceAt(a) - SHIP.length + 2, { '#': SPRUCE }, { worn: 0.1, wall: DARK, wet: true }); }
      else if (biome === 'desert' || biome === 'badlands') {
        const tall = 11 + Math.floor(roll(3) * 3), stone = biome === 'desert' ? SANDSTONE : REDSANDSTONE;
        if (r < 0.3) { for (let x = Math.max(x0, a - tall); x < Math.min(x1, a + tall + 1); x++) { for (let y = 0; y < tall; y++) { const c = pyramid(x - a, y, tall); if (c) put(x, floor - tall + 1 + y, c === '#' ? stone : THINGS[c] || 0, stone); } if (Math.abs(x - a) < tall) for (let y = floor + 1; y < ground.surfaceAt(x); y++) put(x, y, stone, undefined); } }
        else draw(HOUSE_RUIN, a, at(HOUSE_RUIN), { '#': stone }, { worn: 0.22, wall: stone, legs: stone });
      } else if (biome === 'snow') draw(r < 0.3 ? IGLOO : CABIN, a, at(r < 0.3 ? IGLOO : CABIN), { '#': r < 0.3 ? SNOW : SPRUCE, R: DARK }, { wall: r < 0.3 ? ICE : SPRUCE, legs: r < 0.3 ? SNOW : COBBLE });
      else if (r < 0.15) draw(CABIN, a, at(CABIN), { '#': LOG, R: DARK }, { wall: PLANKS, legs: COBBLE });
      else if (r < 0.25) draw(BARN, a, at(BARN), { '#': PLANKS, R: 94 }, { wall: PLANKS, legs: COBBLE });
      else if (r < 0.38) draw(TOWER, a, at(TOWER), { '#': STONEBRICK }, { worn: 0.12, wall: STONEBRICK, legs: COBBLE });
      else draw(HOUSE_RUIN, a, at(HOUSE_RUIN), { '#': biome === 'mushroom' ? MUSHROOM : COBBLE }, { worn: 0.28, wall: STONE, legs: COBBLE });
    }
    // under it; monsters come into rooms with a natural wall
    const b = spot(4), deep = roll(5);
    if (Math.abs(b) > 60 && deep < 0.55) { const under = 14 + Math.floor(roll(6) * 26); draw(DUNGEON, b, ground.surfaceAt(b) + under, { '#': BRICKS[ground.regionAt(b, under + 4)] || STONEBRICK }, { worn: 0.1 }); }
    const c = spot(7), rich = roll(8);
    if (Math.abs(c) > 60 && rich < 0.2 + ground.tierAt(c) * 0.08) draw(VAULT, c, ground.surfaceAt(c) + 48 + Math.floor(roll(9) * 20), { '#': rich < 0.1 ? OBSIDIAN : BASALT });
    const d = spot(10);
    if (Math.abs(d) > 60 && roll(11) < 0.4) draw(SHAFT, d, ground.surfaceAt(d) + 24 + Math.floor(roll(12) * 30), { R: PLANKS });
    const camp = spot(16); if (Math.abs(camp) > 60 && roll(17) < 0.35) draw(CAMP, camp, ground.surfaceAt(camp) + 10 + Math.floor(roll(18) * 55), { '#': PLANKS });
    const geode = spot(19); if (Math.abs(geode) > 60 && roll(20) < 0.35) draw(GEODE, geode, ground.surfaceAt(geode) + 42 + Math.floor(roll(21) * 25), { '#': BASALT, Q: QUARTZ });
    const bones = spot(22); if (Math.abs(bones) > 60 && roll(23) < 0.4) draw(FOSSIL, bones, ground.surfaceAt(bones) + 9 + Math.floor(roll(24) * 25), { B: BONE });
    for (const n of [25, 28]) { const at = spot(n), under = 10 + Math.floor(roll(n + 1) * 45); if (Math.abs(at) > 60 && roll(n + 2) < 0.6 && ground.regionAt(at, under + 5) === 'fungus') draw(TOADHOUSE, at, ground.surfaceAt(at) + under, { R: MUSHROOM, '#': BONE }); }
    // and above
    const e = spot(13), high = roll(14);
    if (Math.abs(e) > 200 && high < 0.16 + ground.tierAt(e) * 0.06) {
      const y = 5 + Math.floor(roll(15) * 5); let clear = true; for (let dx = -10; dx <= 10; dx += 5) if (ground.surfaceAt(e + dx) < 36) clear = false;
      if (clear) draw(high < 0.08 ? TEMPLE : ISLAND, e, y, { G: GRASS, D: DIRT, S: STONE, L: LEAVES, T: LOG, '#': 90, '~': CLOUD }, { wall: 90 });
    }
  }
}
