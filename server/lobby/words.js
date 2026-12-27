// What the lobby tells people: its boards, and the signs and arrows to walk on.
// Icons are item ids. The browser fills in {online} and {event} (public/js/boards.js).
import { ORE, FURNACE, SMALL_LOCK, BIG_LOCK, HUGE_LOCK, VENDING, TREASURE, PORTAL, MAIN_DOOR, DOOR, GLOW_SHROOM } from '../../shared/blocks.js';
import { FIST, WRENCH, WORLD_LOCK, SHOP_PRICE } from '../../shared/items.js';

export const WELCOME = { kind: 'way', title: 'Welcome to CubicWorld!', left: 'Walk left', right: 'Walk right', text: 'You can’t build in the lobby. Walk 60 blocks left or right, then dig and build!' };
// Upstairs, and in the cellar.
export const TODAY = { title: 'Right now', lines: [[MAIN_DOOR, '{online}'], [840, '{event}'], [WRENCH, 'New things to do every day: see Quests in the menu']] };
export const CONTROLS = { title: 'Get around', lines: [[PORTAL, 'Up takes you through doors'], [WRENCH, 'The Wrench sets up locks, signs and doors'], [FIST, 'Lost? Choose Respawn in the menu']] };
export const DEEP = { title: 'How deep to dig', lines: [[ORE.coal, 'Coal from 4 blocks, iron from 8'], [ORE.gold, 'Gold from 32, emerald from 52'], [ORE.diamond, 'Diamond from 72, sapphires deeper still']] };
// The eight stops along the road, from the door outwards.
export const RIGHT = [
  { title: 'Dig and build', lines: [[FIST, 'Fist: hold it on a block to break it'], [6, 'Pick a block, then an empty spot'], [11, 'Wall mode builds behind you']],
    sign: 'Whatever you break drops as a block. Walk over it to pick it up.' },
  { title: 'Craft and smelt', lines: [[5, '1 Wood Log makes 4 Planks'], [501, '40 Planks make a Wood Pickaxe'], [FURNACE, '20 Stone and 5 Coal Ore make a Furnace']],
    sign: 'Make a Wood Pickaxe first. It digs stone and ore twice as fast as your Fist.' },
  { title: 'Lock your base', lines: [[SMALL_LOCK, 'Small Lock: 5 × 5 blocks'], [BIG_LOCK, 'Big Lock: 11 × 11 blocks'], [HUGE_LOCK, 'Huge Lock: 21 × 21 blocks']],
    sign: 'A lock keeps others from changing your base. Upstairs, beside the lounge, you can see one at work.', plainSign: 'A lock keeps others from changing your base. It has to stand at least 10 blocks outside the lobby.' },
  { title: 'Explore', lines: [[TREASURE, 'Ruins and caves hide chests'], [ORE.ruby, 'Further out, ore gets better'], [GLOW_SHROOM, 'Monsters live in the caves']],
    sign: 'Slimes come out at night. A room with a wall built behind it is safe.' },
];
export const LEFT = [
  { title: 'Grow and mix', lines: [[1006, 'Plant seeds on open ground'], [1027, 'Two different seeds in one spot mix'], [1032, 'Red and Blue Wool give Purple']],
    sign: 'Trees take time. Stand next to yours to see when it is ripe.' },
  { title: 'Trade and sell', lines: [[WRENCH, 'Use the Wrench on a player to trade'], [VENDING, 'A Vending Machine sells for you'], [37, 'Gem Rock gives you gems']],
    sign: 'In a trade, both players have to accept. Any change clears both, so look twice.' },
  { title: 'Your own world', lines: [[MAIN_DOOR, 'Leave, then type a new world name'], [WORLD_LOCK, 'A World Lock makes it yours'], [DOOR, 'Doors lead from world to world']],
    sign: 'World Locks don’t work out here. Use Small, Big or Huge Locks in the wilderness.' },
  { title: 'Handy commands', lines: [[SMALL_LOCK, '/base takes you to your lock'], [MAIN_DOOR, '/respawn brings you back here'], [WRENCH, '/help lists all of them']],
    sign: 'Open the chat to type a command, or to say hello to everyone nearby.' },
];
export const toGo = (left) => `${left} ${left === 1 ? 'block' : 'blocks'} to go. Then you can dig and build!`;
export const NEAR_DOOR = ['New here? Follow the arrows. The boards on the way tell you how everything works.', 'This is the lobby. It stays as it is, so everyone finds the way out.'];
// Beside the lounge: how a lock works, with one to look at.
export const LOCK_HOW = { title: 'How a lock works', lines: [[SMALL_LOCK, 'Place it in the middle of your base'], [6, 'Only you can build and break in the square around it'], [WRENCH, 'Use the Wrench on it to add friends or keep monsters out']] };
export const LOCK_SIZES = { title: 'Pick your lock', lines: [[SMALL_LOCK, '5 × 5'], [BIG_LOCK, '11 × 11'], [HUGE_LOCK, '21 × 21']].map(([id, size]) => [id, `${size} blocks, ${SHOP_PRICE[id]} gems`]) };
export const TO_LOCK = 'This way: see how a lock protects your base.', LOCK_WHERE = 'Buy a lock in the Store. You need an account, and it has to stand at least 10 blocks outside the lobby.', DROP = 'Drop down here to go on to the wilderness.';
export const floorAbove = (name) => `One floor up: ${name}. Jump up through the planks.`;
export const TOP = 'This is the top floor. Hold down on the planks to go back down.';
export const UP = 'Up here: what is going on right now, and floors full of rare items.', DOWN = 'Down here: the ore museum. Hold down on the hatch to drop in.', MUSEUM = 'You are walking on real ore. The best of it lies deep.';
