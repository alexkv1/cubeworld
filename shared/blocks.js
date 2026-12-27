// Shared voxel block registry. Imported by the Node server AND served to the
// browser, so it must stay plain ESM with no platform-specific imports.
//
// A "block" here is a renderable voxel type stored in the world's Uint8Array.
// Blocks are ALSO inventory items (see items.js) with item id == block id.
//
// Fields:
//   id        voxel id (1..255; 0 = air)
//   name      display name
//   solid     participates in physics collision (default true)
//   opaque    hides neighbouring faces (default true). false => see-through.
//   light     emits light (brighter render)
//   hardness  hit-points; fist deals 1 dmg/hit, tools more (see items.js)
//   tiles     atlas tile per face: { all } or { top, bottom, side }
//   special   gameplay behaviour: 'bounce'|'worldlock'|'door'|'sign'|'spike'|
//             'checkpoint'|'platform'|'portal'|'gate'|'maindoor'|'lock'
//   slippery  low-friction surface (ice)
//   pain      hurts the player on contact (spikes, lava) — 5 charges = death
//   deadly    instant death on contact (death spikes)
//   oneway    solid only from above (platforms)
//   gems      gems dropped when broken (gem rock)
//   unbreakable  can never be removed (bedrock)
//   growable  a seed exists for it (see items.js); default derived below

function B(id, name, tiles, opts = {}) {
  return {
    id, name, tiles,
    solid: opts.solid !== false,
    opaque: opts.opaque !== false,
    light: !!opts.light,
    hardness: opts.hardness ?? 3,
    special: opts.special || null,
    slippery: !!opts.slippery,
    pain: !!opts.pain,
    deadly: !!opts.deadly,
    oneway: !!opts.oneway,
    gems: opts.gems || 0,
    unbreakable: !!opts.unbreakable,
    growable: opts.growable,
    translucent: !!opts.translucent, // rendered in the see-through pass
    gen: opts.gen || null,           // procedural-texture descriptor (type + color)
    plant: !!opts.plant,             // keeps its colours in the background
    clings: opts.clings || 0,        // falls with the block under it (1) or over it (-1)
  };
}

export const BLOCKS = [
  null, // 0 = air
  B(1,  'Grass',        { top: 'grass_top', bottom: 'dirt', side: 'grass_side' }, { hardness: 2 }),
  B(2,  'Dirt',         { all: 'dirt' }, { hardness: 2 }),
  B(3,  'Stone',        { all: 'stone' }, { hardness: 6 }),
  B(4,  'Cobblestone',  { all: 'cobble' }, { hardness: 6 }),
  B(5,  'Wood Log',     { top: 'log_top', bottom: 'log_top', side: 'log_side' }, { hardness: 4, plant: true }),
  B(6,  'Planks',       { all: 'planks' }, { hardness: 4 }),
  B(7,  'Leaves',       { all: 'leaves' }, { opaque: false, hardness: 2, plant: true }),
  B(8,  'Sand',         { all: 'sand' }, { hardness: 2 }),
  B(9,  'Brick',        { all: 'brick' }, { hardness: 6 }),
  B(10, 'Glass',        { all: 'glass' }, { opaque: false, translucent: true, hardness: 2 }),
  B(11, 'Stone Bricks', { all: 'stonebrick' }, { hardness: 6 }),
  B(12, 'Snow',         { all: 'snow' }, { hardness: 2 }),
  B(13, 'Gold Block',   { all: 'gold' }, { hardness: 10 }),
  B(14, 'Lamp',         { all: 'lamp' }, { light: true, hardness: 4 }),
  B(15, 'Water',        { all: 'water' }, { solid: false, opaque: false, translucent: true, hardness: 2 }),
  B(16, 'Bedrock',      { all: 'bedrock' }, { unbreakable: true, growable: false, hardness: 999 }),
  B(17, 'Lava',         { all: 'lava' }, { light: true, hardness: 2, pain: true }),
  B(18, 'Ice',          { all: 'ice' }, { opaque: false, translucent: true, slippery: true, hardness: 2 }),
  B(19, 'Obsidian',     { all: 'obsidian' }, { hardness: 14 }),
  B(20, 'Mossy Stone',  { all: 'mossy' }, { hardness: 6 }),
  B(21, 'Sandstone',    { all: 'sandstone' }, { hardness: 4 }),
  B(22, 'Gravel',       { all: 'gravel' }, { hardness: 2 }),
  B(23, 'Iron Block',   { all: 'iron' }, { hardness: 10 }),
  B(24, 'Diamond Block',{ all: 'diamond' }, { hardness: 14 }),
  B(25, 'Ruby Block',   { all: 'ruby' }, { hardness: 10 }),
  B(26, 'Emerald Block',{ all: 'emerald' }, { hardness: 10 }),
  B(27, 'Red Wool',     { all: 'wool_red' }, { hardness: 2 }),
  B(28, 'Orange Wool',  { all: 'wool_orange' }, { hardness: 2 }),
  B(29, 'Yellow Wool',  { all: 'wool_yellow' }, { hardness: 2 }),
  B(30, 'Green Wool',   { all: 'wool_green' }, { hardness: 2 }),
  B(31, 'Blue Wool',    { all: 'wool_blue' }, { hardness: 2 }),
  B(32, 'Purple Wool',  { all: 'wool_purple' }, { hardness: 2 }),
  B(33, 'Pink Wool',    { all: 'wool_pink' }, { hardness: 2 }),
  B(34, 'White Wool',   { all: 'wool_white' }, { hardness: 2 }),
  B(35, 'Black Wool',   { all: 'wool_black' }, { hardness: 2 }),
  B(36, 'Bounce Pad',   { all: 'bounce' }, { special: 'bounce', hardness: 4 }),
  B(37, 'Gem Rock',     { all: 'gemrock' }, { hardness: 10, gems: 25, growable: false }),
  B(38, 'World Lock',   { all: 'worldlock' }, { special: 'worldlock', hardness: 8, growable: false }),
  B(39, 'Door',         { all: 'door' }, { special: 'door', solid: false, opaque: false, hardness: 4, growable: false }),
  B(40, 'Sign',         { all: 'sign' }, { special: 'sign', solid: false, opaque: false, hardness: 4, growable: false }),
];

// ---------------------------------------------------------------------------
// Generated block families (ids auto-assigned from 41+). Each carries a `gen`
// descriptor so textures.js can draw it from a single source of truth.
// ---------------------------------------------------------------------------
const NICE = { lightblue: 'Light Blue', skyblue: 'Sky Blue', marblewhite: 'White Marble', marbleblack: 'Black Marble', marbleblue: 'Blue Marble', smoothstone: 'Smooth Stone' };
const cap = (s) => NICE[s] || s.charAt(0).toUpperCase() + s.slice(1);
function add(name, tile, gen, opts = {}) {
  const id = BLOCKS.length;
  BLOCKS.push(B(id, name, { all: tile }, { ...opts, gen }));
  return id;
}

const CONCRETE = [['white', '#e9ecef'], ['orange', '#e8862a'], ['magenta', '#c845b0'], ['lightblue', '#4aa3e0'],
  ['yellow', '#f0c020'], ['lime', '#86c020'], ['pink', '#e87aa8'], ['gray', '#4a4f58'], ['silver', '#9aa0aa'],
  ['cyan', '#1b9aaa'], ['purple', '#7a30b0'], ['blue', '#2a44b0'], ['brown', '#7a4a2a'], ['green', '#4a7a2a'],
  ['red', '#b02a2a'], ['black', '#15171c']];
for (const [k, hex] of CONCRETE) add(`${cap(k)} Concrete`, `concrete_${k}`, { type: 'solid', color: hex }, { hardness: 4 });

const WOOL2 = [['gray', '#5a5f68'], ['silver', '#aab0ba'], ['cyan', '#2bb0bf'], ['lime', '#96d030'],
  ['magenta', '#d85ac0'], ['brown', '#8a5a3a'], ['skyblue', '#6ab8f0']];
for (const [k, hex] of WOOL2) add(`${cap(k)} Wool`, `wool2_${k}`, { type: 'solid', color: hex }, { hardness: 2 });

const GLASSC = [['red', '#e05a5a'], ['orange', '#e89a4a'], ['yellow', '#e8d24a'], ['green', '#5ac86a'],
  ['blue', '#5a8ae0'], ['purple', '#a05ae0'], ['pink', '#e87ab0'], ['black', '#404048']];
for (const [k, hex] of GLASSC) add(`${cap(k)} Glass`, `glassc_${k}`, { type: 'glass', color: hex }, { opaque: false, translucent: true, hardness: 2 });

const NEON = [['white', '#f4f4ff'], ['red', '#ff4d5e'], ['green', '#4dff7a'], ['blue', '#4d9bff'],
  ['yellow', '#ffe24d'], ['cyan', '#4df0ff'], ['pink', '#ff6ad0'], ['orange', '#ff9a3d']];
for (const [k, hex] of NEON) add(`${cap(k)} Neon`, `glow_${k}`, { type: 'glow', color: hex }, { light: true, hardness: 2 });

const PLANKV = [['birch', '#d8c89a'], ['spruce', '#6a4a2e'], ['dark', '#4a3420'], ['acacia', '#b85a2a'], ['bamboo', '#c8b860']];
for (const [k, hex] of PLANKV) add(`${cap(k)} Planks`, `plank_${k}`, { type: 'plank', color: hex }, { hardness: 4 });

const STONEV = [['granite', '#a87060'], ['diorite', '#d6d6d6'], ['andesite', '#8a8f96'], ['slate', '#4a4f58'],
  ['basalt', '#3a3d44'], ['marblewhite', '#ececec'], ['marbleblack', '#2a2d34'], ['marbleblue', '#b8c8e0'], ['smoothstone', '#9a9aa0']];
for (const [k, hex] of STONEV) add(`${cap(k)}`, `stonev_${k}`, { type: 'stone', color: hex }, { hardness: 6 });

const BRICKV = [['blue', '#3a5a9a'], ['dark', '#40281e'], ['clay', '#c07040'], ['white', '#d0d0d8']];
for (const [k, hex] of BRICKV) add(`${cap(k)} Bricks`, `brickv_${k}`, { type: 'brick', color: hex }, { hardness: 6 });

const ORES = [['coal', '#26262a'], ['iron', '#d0b090'], ['gold', '#f0d060'], ['diamond', '#6fe0d8'],
  ['ruby', '#e0405a'], ['emerald', '#40c060'], ['lapis', '#2a52c0'], ['amethyst', '#a060e0']];
for (const [k, hex] of ORES) add(`${cap(k)} Ore`, `ore_${k}`, { type: 'ore', color: hex }, { hardness: 8, growable: false }); // only from the ground

const NATURAL = [
  ['Clay', 'clay', '#b0b4bc', 3], ['Terracotta', 'terracotta', '#b5694a', 4], ['Mud', 'mud', '#4a3a2e', 2],
  ['Podzol', 'podzol', '#5a3a22', 2], ['Red Sand', 'redsand', '#c86a3a', 2], ['Red Sandstone', 'redsandstone', '#b85a30', 4],
  ['Coarse Dirt', 'coarsedirt', '#6a4a30', 2], ['Hay Bale', 'hay', '#d8b830', 2], ['Cactus', 'cactus', '#4a8a3a', 2],
  ['Pumpkin', 'pumpkin', '#e0802a', 3], ['Melon', 'melon', '#6aa83a', 3], ['Mushroom Block', 'mushroomblock', '#d8c8b0', 2],
  ['Bone Block', 'bone', '#e8e4d8', 4], ['Coral', 'coral', '#e86a8a', 2], ['Sponge', 'sponge', '#d8d060', 2],
  ['Crate', 'crate', '#b2864a', 3], ['Barrel', 'barrel', '#8a5a30', 3], ['Bookshelf', 'bookshelf', '#a06a3a', 3],
];
for (const [name, k, hex, h] of NATURAL) add(name, `nat_${k}`, { type: 'solid', color: hex }, { hardness: h, plant: ['cactus', 'mushroomblock', 'bone'].includes(k) });

const CLOUD = add('Cloud', 'cloud', { type: 'solid', color: '#eef2fa' }, { opaque: false, translucent: true, hardness: 1 });
const SLIME = add('Slime Block', 'slime', { type: 'solid', color: '#6ad06a' }, { opaque: false, translucent: true, hardness: 2 });

const METAL = [['Copper Block', 'copper', '#c87a4a', 8], ['Silver Block', 'silver', '#d8dce0', 9],
  ['Bronze Block', 'bronze', '#b08040', 9], ['Quartz Block', 'quartz', '#ececec', 6], ['Amethyst Block', 'amethystb', '#a060e0', 9]];
for (const [name, k, hex, h] of METAL) add(name, `metal_${k}`, { type: 'sparkle', color: hex }, { hardness: h });

add('TNT', 'deco_tnt', { type: 'solid', color: '#c03028' }, { hardness: 2 });
add('Purple Crystal', 'deco_crystal', { type: 'sparkle', color: '#b070f0' }, { light: true, hardness: 6 });
add('Glowstone', 'deco_glowstone', { type: 'glow', color: '#f0d878' }, { light: true, hardness: 3 });

// Area locks (Growtopia-style): protect a square region of radius `lockR`.
function addLock(name, tile, type, r) {
  const id = BLOCKS.length;
  const b = B(id, name, { all: tile }, { special: 'lock', hardness: 8, growable: false });
  b.lockType = type; b.lockR = r;
  BLOCKS.push(b);
  return id;
}
export const SMALL_LOCK = addLock('Small Lock', 'lock_small', 'small', 2); // 5×5
export const BIG_LOCK = addLock('Big Lock', 'lock_big', 'big', 5);         // 11×11
export const HUGE_LOCK = addLock('Huge Lock', 'lock_huge', 'huge', 10);    // 21×21

// The Main Door — spawn point; punch it to exit to the World Menu. Unbreakable.
export const MAIN_DOOR = (() => {
  const id = BLOCKS.length;
  BLOCKS.push(B(id, 'Main Door', { all: 'maindoor' }, { special: 'maindoor', unbreakable: true, hardness: 999, growable: false, opaque: false }));
  return id;
})();

// Diamond Lock — a shiny premium world lock worth 100 World Locks (currency).
export const DIAMOND_LOCK = (() => {
  const id = BLOCKS.length;
  BLOCKS.push(B(id, 'Diamond Lock', { all: 'diamondlock' }, { special: 'worldlock', hardness: 12, growable: false }));
  return id;
})();

// --- Functional / interactive blocks (Growtopia-style mechanisms) ----------
function pushB(name, tiles, opts) { const id = BLOCKS.length; BLOCKS.push(B(id, name, tiles, opts)); return id; }

// Pain blocks: 5 contacts (with ~5s decay) = death. Deadly = instant kill.
export const SPIKES      = pushB('Spikes',       { all: 'spikes' },      { special: 'spike', pain: true,  opaque: false, hardness: 4, growable: false });
export const DEATH_SPIKES = pushB('Death Spikes', { all: 'deathspikes' }, { special: 'spike', deadly: true, opaque: false, hardness: 6, growable: false, light: true });
// Checkpoint: walk through to set your respawn point. Non-solid.
export const CHECKPOINT  = pushB('Checkpoint',   { all: 'checkpoint' },  { special: 'checkpoint', solid: false, opaque: false, hardness: 4, growable: false, light: true });
// Platform: one-way — jump up through it, land/stand on top.
export const PLATFORM    = pushB('Platform',     { all: 'platform' },    { special: 'platform', solid: false, oneway: true, opaque: false, hardness: 3, growable: false });
// Portal: touch to teleport (access-gated). Door (39): press up to teleport.
export const PORTAL      = pushB('Portal',       { all: 'portal' },      { special: 'portal', solid: false, opaque: false, hardness: 5, growable: false, light: true });
// Entrance / Gate: run through only if you have world access, else it's solid.
export const GATE        = pushB('Entrance',     { all: 'gate' },        { special: 'gate', solid: false, opaque: false, hardness: 5, growable: false });

export const DOOR = 39, SIGN = 40;

// --- Machines and community blocks -------------------------------------------
// Walk-through blocks that open a dialog (Up or wrench) or react to a punch.
// Their behaviour lives in server/features/; each tile's data in world.tiles.
const machine = (name, tile, special, opts = {}) => pushB(name, { all: tile }, { special, solid: false, opaque: false, hardness: 5, growable: false, ...opts });
export const VENDING    = machine('Vending Machine', 'vending', 'vending', { light: true });
export const DISPLAY    = machine('Display Block', 'display', 'display');
export const STORAGE    = machine('Storage Box', 'storage', 'storage');
export const DONATION   = machine('Donation Box', 'donation', 'donation');
export const MAILBOX    = machine('Mailbox', 'mailbox', 'mailbox');
export const BULLETIN   = machine('Bulletin Board', 'bulletin', 'bulletin');
export const DICE       = machine('Dice Block', 'dice', 'dice', { solid: true });
export const MUSIC      = machine('Music Note', 'musicnote', 'music', { hardness: 2 });
export const JAMMER     = machine('Signal Jammer', 'jammer', 'jammer', { light: true });
export const PASSDOOR   = machine('Password Door', 'passdoor', 'passdoor');
export const CHICKEN    = machine('Chicken Coop', 'chicken', 'provider');
export const COW        = machine('Dairy Cow', 'cow', 'provider');
export const GEMMACHINE = machine('Gem Machine', 'gemmachine', 'provider', { light: true });
export const WEATHER_NIGHT  = machine('Weather Machine: Night', 'weather_night', 'weather');
export const WEATHER_RAIN   = machine('Weather Machine: Rain', 'weather_rain', 'weather');
export const WEATHER_SNOW   = machine('Weather Machine: Snow', 'weather_snow', 'weather');
export const WEATHER_SUNSET = machine('Weather Machine: Sunset', 'weather_sunset', 'weather');
export const WEATHER_SPACE  = machine('Weather Machine: Space', 'weather_space', 'weather');
export const RACE_START  = machine('Race Start Flag', 'racestart', 'racestart');
export const RACE_FINISH = machine('Race Finish Flag', 'racefinish', 'racefinish');
export const BATTLE      = machine('Battle Block', 'battle', 'battle', { light: true });
export const MANNEQUIN   = machine('Mannequin', 'mannequin', 'mannequin');
export const COLLECTOR   = machine('Item Magnet', 'collector', 'collector', { light: true });
// jobs, see server/features/jobs.js
export const CLINIC = machine('Clinic Bed', 'clinic', 'clinic');
export const STOVE = machine('Stove', 'stove', 'stove', { light: true });
// Found in the wilderness (server/ruins.js). Breaking it gives what is inside,
// see server/features/treasure.js; nobody can own or place one.
export const TREASURE = pushB('Treasure Chest', { all: 'treasure' }, { special: 'treasure', solid: false, opaque: false, hardness: 6, growable: false, light: true });
export const FURNACE = machine('Furnace', 'furnace', 'furnace', { light: true });
// Growing and lying around in the wilderness (server/openworld.js).
// They have seeds as well, except for the plants that need water around them.
const wild = (name, tile, color, opts = {}) => pushB(name, { all: tile }, { gen: { type: 'solid', color }, ...opts });
const leafy = { opaque: false, hardness: 2, plant: true }, flora = { solid: false, opaque: false, hardness: 1, plant: true, clings: 1 };
export const BIRCH_LOG      = wild('Birch Log', 'log_birch', '#e9e4d6', { hardness: 4, plant: true });
export const PINE_LEAVES    = wild('Pine Leaves', 'leaves_pine', '#2f8f63', leafy);
export const GOLDEN_LEAVES  = wild('Golden Leaves', 'leaves_gold', '#f2a02c', leafy);
export const BLOSSOM_LEAVES = wild('Blossom Leaves', 'leaves_blossom', '#ff9ccb', leafy);
export const POPPY      = wild('Poppy', 'flora_poppy', '#ef4444', flora);
export const BLUEBELL   = wild('Bluebell', 'flora_bluebell', '#5a7bff', flora);
export const DAISY      = wild('Daisy', 'flora_daisy', '#ffffff', flora);
export const TALL_GRASS = wild('Tall Grass', 'flora_grass', '#5cc234', flora);
export const BERRY_BUSH = wild('Berry Bush', 'flora_bush', '#3f9a3a', flora);
export const DEAD_BUSH  = wild('Dead Bush', 'flora_dead', '#a87848', flora);
export const VINES      = wild('Vines', 'flora_vines', '#4aa83a', { ...flora, clings: -1 });
export const GLOW_SHROOM = wild('Glowing Mushroom', 'flora_shroom', '#4de0d0', { ...flora, light: true });
export const LILY_PAD   = wild('Lily Pad', 'flora_lily', '#46ad4e', { ...flora, clings: 0, oneway: true, growable: false });
export const KELP       = wild('Kelp', 'flora_kelp', '#3a9a5a', { ...flora, growable: false });
export const ICICLE     = wild('Icicle', 'flora_icicle', '#bfeaff', { ...flora, clings: -1 });
export const FROST_ROCK    = wild('Frost Rock', 'rock_frost', '#8fb4d8', { hardness: 6 });
export const VIOLET_ROCK   = wild('Violet Rock', 'rock_violet', '#8a6cc0', { hardness: 6 });
export const SCORCHED_ROCK = wild('Scorched Rock', 'rock_scorched', '#6a3a3a', { hardness: 6 });
// Grown by splicing (shared/recipes.js), drawn in public/js/art/grown.js. Add new
// ones at the end only: worlds store the numbers, and 255 is the highest there is.
const grown = (name, tile, color, opts = {}) => pushB(name, { all: `grown_${tile}` }, { gen: { type: 'solid', color }, hardness: 4, ...opts });
const lit = { light: true }, stands = { solid: false, opaque: false, hardness: 2 };
export const ROSE = grown('Rose', 'rose', '#e8305a', flora);
export const SUNFLOWER = grown('Sunflower', 'sunflower', '#ffc72e', flora);
export const LAVENDER = grown('Lavender', 'lavender', '#a57bf0', flora);
export const TULIP = grown('Tulip', 'tulip', '#ff8a3a', flora);
export const MOONFLOWER = grown('Moonflower', 'moonflower', '#8fd0ff', { ...flora, ...lit });
export const THORN_BUSH = grown('Thorn Bush', 'thorns', '#4f7a3a', { pain: true, opaque: false, hardness: 3 });
export const PALM_LOG = grown('Palm Log', 'palmlog', '#c79a5e');
export const PALM_LEAVES = grown('Palm Leaves', 'palmleaves', '#5fc23a', leafy);
export const CHERRY_LOG = grown('Cherry Log', 'cherrylog', '#8a4a4e');
export const CHERRY_PLANKS = grown('Cherry Planks', 'cherryplanks', '#f0a3a8');
export const MAHOGANY_PLANKS = grown('Mahogany Planks', 'mahogany', '#a8443a');
export const CANDY_CANE = grown('Candy Cane Block', 'candycane', '#ff5a6e', { hardness: 3 });
export const CHOCOLATE = grown('Chocolate Block', 'chocolate', '#7a4630', { hardness: 3 });
export const GINGERBREAD = grown('Gingerbread', 'gingerbread', '#c9823f', { hardness: 3 });
export const ICING = grown('Strawberry Icing', 'icing', '#ff9ec4', { hardness: 2 });
export const GUMDROP = grown('Gumdrop Block', 'gumdrop', '#4fd6a0', { opaque: false, hardness: 2 });
export const RED_ROOF = grown('Red Roof Tiles', 'redroof', '#d8493a');
export const BLUE_ROOF = grown('Blue Roof Tiles', 'blueroof', '#3f6fd0');
export const CHECKER = grown('Checkered Tiles', 'checker', '#cfd6e6');
export const MOSAIC = grown('Mosaic Tiles', 'mosaic', '#3fb8c8');
export const MARBLE_COLUMN = grown('Marble Column', 'column', '#e6e9f4', { opaque: false, hardness: 6 });
export const STRIPED_PAPER = grown('Striped Wallpaper', 'stripes', '#8cc4ee', { hardness: 2 });
export const FLOWER_PAPER = grown('Flower Wallpaper', 'flowers', '#f6d9c8', { hardness: 2 });
export const PAPER_WALL = grown('Paper Wall', 'paperwall', '#f4ead2', { hardness: 2 });
export const STRAW_MAT = grown('Straw Mat', 'strawmat', '#c9c46a', { hardness: 2 });
export const STEEL_PANEL = grown('Steel Panel', 'steel', '#8fa0b8', { hardness: 8 });
export const STEEL_GRATE = grown('Steel Grate', 'grate', '#7a8aa2', { special: 'platform', solid: false, oneway: true, opaque: false });
export const HAZARD = grown('Hazard Stripes', 'hazard', '#ffc72e');
export const GEARS = grown('Gear Block', 'gears', '#c08a4a', { hardness: 6 });
export const CIRCUIT = grown('Circuit Block', 'circuit', '#1f8a5a', { ...lit, hardness: 6 });
export const DISCO_FLOOR = grown('Disco Floor', 'disco', '#c86af0', lit);
export const PAPER_LANTERN = grown('Paper Lantern', 'lantern', '#ff6a4a', { ...stands, ...lit });
export const CANDLE = grown('Candle', 'candle', '#fff0d0', { ...stands, ...lit, clings: 1 });
export const FAIRY_LIGHTS = grown('Fairy Lights', 'fairylights', '#ffe28a', { ...stands, ...lit, clings: -1 });
export const ROSE_WINDOW = grown('Stained Window', 'window', '#6a8cf0', { opaque: false, translucent: true, hardness: 3 });
export const FLOWER_POT = grown('Flower Pot', 'pot', '#cf7650', { ...stands, clings: 1 });
export const TABLE = grown('Wooden Table', 'table', '#c98a4a', { special: 'platform', solid: false, oneway: true, opaque: false });
export const CHAIR = grown('Wooden Chair', 'chair', '#c98a4a', stands);
export const SOFA = grown('Red Sofa', 'sofa', '#d8404a', stands);
export const FIREPLACE = grown('Fireplace', 'fireplace', '#b8573f', { ...lit, opaque: false, hardness: 6 });
export const MAGMA_ROCK = grown('Magma Rock', 'magma', '#ff7a2a', { ...lit, hardness: 8 });
export const MOONSTONE = grown('Moonstone', 'moonstone', '#a9c8ff', { ...lit, hardness: 10 });
export const SUNSTONE = grown('Sunstone', 'sunstone', '#ffb02e', { ...lit, hardness: 10 });
export const DRAGON_SCALE = grown('Dragon Scale', 'dragon', '#2fa36a', { hardness: 12 });
export const RAINBOW = grown('Rainbow Block', 'rainbow', '#ff7ac0', lit);
export const STARRY_SKY = grown('Starry Sky', 'starry', '#2c2a6e', { ...lit, hardness: 8 });
export const AURORA_GLASS = grown('Aurora Glass', 'aurora', '#5ff0c0', { ...lit, opaque: false, translucent: true });
export const BOUNCY_SHROOM = grown('Bouncy Mushroom', 'bouncy', '#ff5a5a', { special: 'bounce', opaque: false });
export const PRISM = grown('Prism Block', 'prism', '#d8e8ff', { ...lit, hardness: 12 });
export const GOLDEN_BRICKS = grown('Golden Bricks', 'goldbrick', '#ffc02e', { hardness: 8 });
export const COSMIC_CRYSTAL = grown('Cosmic Crystal', 'cosmic', '#8a5cff', { ...lit, hardness: 14 });
// Signs in the shape of an arrow, for showing the way.
const arrow = (way) => pushB(`Arrow Sign: ${way}`, { all: `arrow_${way.toLowerCase()}` }, { special: 'sign', solid: false, opaque: false, hardness: 4, growable: false, light: true });
export const ARROW = { left: arrow('Left'), right: arrow('Right'), up: arrow('Up'), down: arrow('Down') };
// For grand rooms, made by crafting. The numbers run out at 255.
const fine = (name, tile, color, opts = {}) => grown(name, tile, color, { growable: false, ...opts });
export const DAMASK = fine('Emerald Damask', 'damask', '#1f6a54', { hardness: 2 });
export const IVORY_DAMASK = fine('Ivory Damask', 'ivorydamask', '#f3e6c8', { hardness: 2 });
export const PANELING = fine('Wood Paneling', 'paneling', '#7a432a');
export const CARPET = fine('Red Carpet', 'carpet', '#b3243c', { hardness: 2 });
export const CHANDELIER = fine('Chandelier', 'chandelier', '#ffd66a', { ...stands, ...lit, clings: -1 });
export const POTTED_PALM = fine('Potted Palm', 'pottedpalm', '#4fa83a', { ...stands, clings: 1 });
// The rarest finds of all: single gems, deep down (gemsIn in server/openworld.js).
const gemOre = (name, tile, color) => pushB(name, { all: `ore_${tile}` }, { gen: { type: 'ore', color }, hardness: 8, growable: false });
export const SAPPHIRE = gemOre('Sapphire Ore', 'sapphire', '#2f7bff');
export const BLACK_OPAL = gemOre('Black Opal Ore', 'opal', '#2b2546');
export const PINK_DIAMOND = gemOre('Pink Diamond Ore', 'pinkdiamond', '#ff8fd2');
export const LAMP = 14, SANDSTONE = 21, MOSSY_STONE = 20, MUD = 108;
export const ORE = { coal: 98, iron: 99, gold: 100, diamond: 101, ruby: 102, emerald: 103, lapis: 104, amethyst: 105, sapphire: SAPPHIRE, opal: BLACK_OPAL, pinkDiamond: PINK_DIAMOND };
const ORE_IDS = new Set(Object.values(ORE));
export const isOre = (id) => ORE_IDS.has(id);
// What a pickaxe is for: ore and the ground itself. Everything else takes as many
// punches as with the bare Fist, so that nobody breaks a Dice Block by rolling it.
// Worlds of your own have Iron, Gold and Diamond Blocks (23, 13, 24) for veins.
const DIGGABLE = new Set([...Object.values(ORE), 13, 23, 24, 37,
  1, 2, 8, 12, 18, 22, 106, 107, MUD, 109, 110, 112,                      // grass, dirt, sand, snow, ice, gravel, clay, terracotta, podzol, red sand, coarse dirt
  3, 4, 19, MOSSY_STONE, SANDSTONE, 111, 85, 86, 87, 88, 89, 132, 133,    // stone, cobblestone, obsidian, sandstones, granite to basalt, crystal, glowstone
  FROST_ROCK, VIOLET_ROCK, SCORCHED_ROCK, MAGMA_ROCK]);
export const isDiggable = (id) => DIGGABLE.has(id);
export const WEATHER_KIND = {
  [WEATHER_NIGHT]: 'night', [WEATHER_RAIN]: 'rain', [WEATHER_SNOW]: 'snow', [WEATHER_SUNSET]: 'sunset', [WEATHER_SPACE]: 'space',
};
// Specials whose dialog opens when you press Up in front of them.
export const DIALOG_SPECIALS = new Set(['vending', 'display', 'storage', 'donation', 'mailbox', 'bulletin', 'passdoor', 'racestart', 'racefinish', 'battle', 'mannequin', 'collector', 'clinic', 'stove', 'furnace']);

export const MAX_BLOCK_ID = BLOCKS.length - 1;

// Default growable: anything not explicitly set and not special/unbreakable.
for (const b of BLOCKS) {
  if (!b) continue;
  if (b.growable === undefined) {
    b.growable = !b.unbreakable && b.special !== 'worldlock';
  }
}

export function getBlockDef(id) {
  return (id > 0 && id <= MAX_BLOCK_ID) ? BLOCKS[id] : null;
}
export function isSolid(id)       { const b = getBlockDef(id); return !!(b && b.solid); }
export function isOpaque(id)      { const b = getBlockDef(id); return !!(b && b.opaque); }
export function isUnbreakable(id) { const b = getBlockDef(id); return !!(b && b.unbreakable); }
export function blockHardness(id) { const b = getBlockDef(id); return b ? b.hardness : 1; }
export function blockSpecial(id)  { const b = getBlockDef(id); return b ? b.special : null; }
export function isPain(id)        { const b = getBlockDef(id); return !!(b && b.pain); }
export function isDeadly(id)      { const b = getBlockDef(id); return !!(b && b.deadly); }
export function isOneWay(id)      { const b = getBlockDef(id); return !!(b && b.oneway); }

export function tileForFace(id, face) {
  const b = getBlockDef(id);
  if (!b) return null;
  return b.tiles[face] || b.tiles.all || null;
}

// A representative colour for each block (used for seed tints / UI accents).
// Representative colour per block — tints break particles, seeds & trees.
// Kept in sync with the art base tones in public/js/art/blocks.js.
export const BLOCK_COLOR = {
  1: '#5cc234', 2: '#a4683a', 3: '#8f93a6', 4: '#8d8fa2', 5: '#9a653a', 6: '#d2914a',
  7: '#46ad34', 8: '#f2d98a', 9: '#d4553c', 10: '#bfe6ff', 11: '#9296a8', 12: '#eceff8',
  13: '#ffc02e', 14: '#f0c460', 15: '#3a76ce', 16: '#424246', 17: '#f4511e',
  18: '#9adcff', 19: '#3a2c5a', 20: '#6a8a52', 21: '#e3c581', 22: '#8a8278', 23: '#c3c8d6',
  24: '#7fe8e0', 25: '#e0405a', 26: '#40c060', 27: '#e0402f', 28: '#f58a22', 29: '#fbd22e',
  30: '#4fc03a', 31: '#3d6fe6', 32: '#9a48dc', 33: '#f77cba', 34: '#f2f4fa', 35: '#3a3a48',
  36: '#e85aa0', 37: '#5a5a66', 38: '#d4b84a', 39: '#8a5a30', 40: '#b2864a',
};
// Fill colours for every generated block from its gen descriptor.
for (const b of BLOCKS) {
  if (b && BLOCK_COLOR[b.id] === undefined) BLOCK_COLOR[b.id] = (b.gen && b.gen.color) || '#9aa0aa';
}

// Blocks rendered in the see-through pass (glass, water, ice, stained glass…).
export const TRANSLUCENT = new Set();
for (const b of BLOCKS) if (b && b.translucent) TRANSLUCENT.add(b.id);
