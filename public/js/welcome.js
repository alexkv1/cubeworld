// What a new player meets around the game itself: the cards shown while signing
// in, "Going into…", the tips, and the note in a brand-new world.
import { h, svg, art, gem, closeButton } from '/js/kit.js';
import { drawPortrait } from '/js/portrait.js';
import { BLOCKS, MAIN_DOOR } from '/shared/blocks.js';
import { WORLD_LOCK, FIST } from '/shared/items.js';
import { GOALS } from '/shared/goals.js';

const $ = (id) => document.getElementById(id);
const touch = () => document.body.classList.contains('touch');
const busyBar = () => h('div.trying', { role: 'progressbar', 'aria-label': 'Working' }, h('i'));

// ---------- before the first screen ----------
// kind: 'signin' | 'lost'. act: { retry, other }
export function showWaiting(kind, name, act) {
  const lost = kind === 'lost', face = h('canvas.portrait', { role: 'img', 'aria-label': name });
  $('waiting').replaceChildren(h('div.card.wait.status', { role: 'status' },
    lost ? art(BLOCKS.findIndex((b) => b && b.name === 'Cloud'), 76) : face,
    h('h1', null, lost ? 'Can’t reach the game' : 'Signing you in…'),
    h('p.cw-text', null, lost ? 'Check your connection. We’ll keep trying.' : `Welcome back, ${name}!`), busyBar(),
    h('div.stack', null, lost && h('button.cw-btn.main', { onclick: act.retry }, 'Try now'), h('button.cw-btn', { onclick: act.other }, 'Use another account'))));
  $('waiting').classList.remove('hidden');
  if (!lost) drawPortrait(face, { name, equipped: {} }, { time: 1 });
}
export function hideWaiting() { $('waiting').classList.add('hidden'); }

// ---------- going into a world ----------
const HINTS = [
  'plant two different seeds in one spot to mix them.',
  'an unused world name becomes your own world.',
  'place a World Lock to keep a world for yourself.',
  'in the wilderness, a Small Lock keeps your base safe.',
  'type /base in the wilderness to go back to your lock.',
  'hold Shift, or press Wall on a phone, to build the back wall.',
  'use the Wrench on a sign to write on it.',
  'recycle what you don’t need for gems.',
];
const WILD_HINTS = [
  'ores get rarer and better the deeper and further you go.',
  'place a Small Lock to keep your base safe, at least 10 blocks outside the lobby.',
  'the Wrench on your lock lets friends build with you.',
  'your place is saved when you leave.',
  'lost? Choose Respawn in the menu.',
];
// wild: it is the wilderness
export function showGoing(world, wild) {
  const hints = wild ? WILD_HINTS : HINTS;
  $('going').replaceChildren(art(MAIN_DOOR, 132), h('div', null, 'Going into'), h('h1', null, world), busyBar(),
    h('p', null, h('b', null, 'Tip: '), hints[Math.floor(Math.random() * hints.length)]));
  $('going').className = '';
}
export function hideGoing() { $('going').classList.add('out'); }

// ---------- the tips ----------
// Each moves on when the player does the thing, or with Next.
const TIPS = [
  { does: 'walk', icon: 650, title: 'Walk', text: 'Hold A or D, or the arrow keys to walk.', keys: () => ['A', 'D'], touch: 'Hold the arrows at the bottom left to walk.' },
  { does: 'jump', icon: 604, title: 'Jump', text: 'Press W or Space. W also takes you through a door you stand in.', keys: () => ['W', 'Space'], touch: 'Tap the up arrow. It also takes you through a door you stand in.' },
  { does: 'out', icon: 650, title: 'Leave the lobby', text: 'Nobody can break or build around the Main Door. Walk until you are out.', keys: () => [], touch: 'Nobody can break or build around the Main Door. Walk until you are out.' },
  { does: 'break', icon: FIST, title: 'Break a block', text: 'Pick the Fist and hold the mouse button on a block near you. Walk over what drops to keep it.', keys: () => ['1', 'Hold click'], touch: 'Pick the Fist, then hold your finger on a block near you. Walk over what drops to keep it.' },
  { does: 'build', icon: 6, title: 'Build', text: 'Pick Planks, then click an empty spot near you.', keys: (at) => [at(6), 'Click'], touch: 'Pick Planks, then tap an empty spot near you.' },
  { does: 'grow', icon: 1027, title: 'Grow something new', text: 'Plant a Red Wool Seed on the ground, then a Blue one on its tree. They mix into Purple!', keys: (at) => [at(1027), 'then', at(1031)], touch: 'Plant a Red Wool Seed, then a Blue one on its tree. They mix into Purple!' },
  { does: 'slots', icon: 121, title: 'Your eight slots', text: 'Fist and Wrench stay put. Fill the rest from your inventory, and press 1 to 8 to switch.', keys: () => ['B'], touch: 'Fist and Wrench stay put. Fill the rest from your inventory.' },
];
const OUT = TIPS.findIndex((t) => t.does === 'out'), OUTSIDE = ['break', 'build', 'grow']; // what the lobby doesn't allow
export class Tips {
  // bar: () => the ids on the hotbar. onEnd: they were finished or skipped.
  constructor(bar, onEnd) { this.bar = bar; this.onEnd = onEnd; this.at = -1; this.done = new Set(); }
  get on() { return this.at >= 0; }
  start() { this.done.clear(); this.waived = false; this.show(0); }
  stop() { clearTimeout(this.timer); this.at = -1; $('tips').classList.add('hidden'); this.onEnd(); }
  // on to the first one after i that the player has not done already
  next(i) { do i++; while (TIPS[i] && this.done.has(TIPS[i].does)); if (TIPS[i]) this.show(i); else this.stop(); }
  show(i) {
    clearTimeout(this.timer);
    this.at = i; this.from = null; this.praised = false;
    const tip = TIPS[i], last = i === TIPS.length - 1, slot = (id) => { const n = this.bar().indexOf(id); return n < 0 ? 'Inventory' : String(n + 1); };
    this.badge = h('div.tile', null, art(tip.icon, 50));
    $('tips').replaceChildren(
      h('div.pair', null, this.badge, h('div', { role: 'status' }, h('h2', null, tip.title), h('p', null, touch() ? tip.touch : tip.text))),
      h('footer', null, h('div', null, i === OUT ? h('b.way', null, wayText()) : touch() ? null : tip.keys(slot).map((k) => (k === 'then' ? h('span', null, k) : h('kbd', null, k)))), h('span', null, `${i + 1} of ${TIPS.length}`),
        !last && h('button.cw-btn', { id: 'tips-skip', onclick: () => this.stop() }, 'Skip'),
        h('button.cw-btn.go', { id: 'tips-next', onclick: () => { if (i === OUT) this.waived = true; this.next(i); } }, last ? 'Start playing' : 'Next')));
    $('tips').classList.remove('hidden');
  }
  did(what) {
    if (!this.on) return;
    this.done.add(what);
    if (this.praised || TIPS[this.at].does !== what) return;
    this.praised = true; this.badge.classList.add('did'); this.badge.append(svg('check', 30, { width: 3.6 }));
    this.timer = setTimeout(() => this.next(this.at), 1100);
  }
  // left: blocks to go until things can be broken and built, 0 when outside the lobby
  walked(x, left) {
    if (!this.on) return;
    const { does } = TIPS[this.at];
    if (does === 'walk') { this.from ??= x; if (Math.abs(x - this.from) > 1.5) this.did('walk'); }
    if (!left) this.did('out');
    else { this.done.delete('out'); if (OUTSIDE.includes(does) && !this.praised && !this.waived) this.show(OUT); } // back in the lobby
  }
}

// ---------- what to do next, after the tips ----------
// goal: { at, have: [so far, needed] } or null. It folds to one line, and
// is folded to begin with on phones.
let way = { left: 0, side: 'right', wild: true };
const wayText = () => (way.left ? `${way.left} block${way.left === 1 ? '' : 's'} ${way.side}` : way.wild ? 'You are out!' : 'In the Wilderness');
// How far it is out of the lobby, kept up to date on the tip and the goal card.
export function showWay(next) {
  if (next.left === way.left && next.side === way.side && next.wild === way.wild) return;
  way = next; for (const e of document.querySelectorAll('.way')) e.textContent = wayText();
  $('goal').classList.toggle('in-lobby', way.left > 0);
}
let shownGoal = '', shownAt = -1, folded = false, goalNews;
export function showGoal(goal, onOpen, onClose, guest) {
  const box = $('goal'), key = JSON.stringify([goal, guest]); box.classList.toggle('hidden', !goal);
  if (!goal || key === shownGoal) return;
  const small = matchMedia('(max-width: 700px), (max-height: 480px)').matches;
  if (small && goal.at !== shownAt) { folded = true; box.classList.add('news'); clearTimeout(goalNews); goalNews = setTimeout(() => box.classList.remove('news'), 5000); } // its name shows for a moment
  shownGoal = key; shownAt = goal.at;
  const { icon, title, text, open, outside } = guest && GOALS[goal.at].owns ? { ...GOALS[goal.at], text: 'Make a free account first, so that the lock and all you have stay yours.', open: 'account', outside: false } : GOALS[goal.at], [n, of] = goal.have || [];
  const top = h('button.top', { 'aria-expanded': String(!folded), 'aria-label': `What to do next: ${title}`, onclick: () => { folded = !folded; box.classList.toggle('folded', folded); top.setAttribute('aria-expanded', String(!folded)); } },
    art(icon, 30), h('span.what', null, title), h('span.at' + (goal.at ? '' : '.way'), null, !goal.at ? wayText() : goal.have ? `${n} / ${of}` : `${goal.at + 1} of ${GOALS.length}`), svg('down', 16));
  box.classList.toggle('folded', folded);
  box.replaceChildren(h('div.head', null, top, h('button.shut', { 'aria-label': 'Close the goals', title: 'Close the goals', onclick: onClose }, svg('close', 16))),
    h('div.more', null, outside && goal.at > 0 && h('p.first', null, 'First leave the lobby: ', h('b.way', null, wayText()), '.'), h('p', null, text), open && h('button.cw-btn.go', { onclick: () => onOpen(open) }, { shop: 'Open the Store', craft: 'Open Craft', account: 'Save my progress' }[open])));
}
// From the menu: show all of it.
export function unfoldGoal({ at }) { folded = false; shownGoal = null; shownAt = at; }

// ---------- a world nobody has used before ----------
export function showFresh(world, hasLock, onLock) {
  const box = $('fresh'), hide = () => box.classList.add('hidden');
  box.replaceChildren(art(WORLD_LOCK, 52), h('div', null, h('h2', null, `${world} is brand new!`), h('p', null, 'Anyone can build here until you place a lock.')),
    h('button.cw-btn.go', { onclick: () => { hide(); onLock(); } }, hasLock ? 'Hold my lock' : [gem(20), 'Get one']), closeButton(hide));
  box.classList.remove('hidden');
}
// A guest is getting somewhere: the same card asks them to keep it.
export function showSave(level, onSave) {
  const box = $('fresh'), hide = () => box.classList.add('hidden');
  box.replaceChildren(art(WORLD_LOCK, 52), h('div', null, h('h2', null, `Level ${level}, well done!`), h('p', null, 'You’re a guest. Make a free account so you don’t lose it.')),
    h('button.cw-btn.go', { onclick: () => { hide(); onSave(); } }, 'Save'), closeButton(hide));
  box.classList.remove('hidden');
}
export function hideFresh() { $('fresh').classList.add('hidden'); }
