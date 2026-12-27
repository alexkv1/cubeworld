// The small windows: drop, recycle, pack opened, password, game
// menu and connection messages. Each function opens one.
import { h, svg, art, gem, note, dialog, amountPicker, rarityTag } from '/js/kit.js';
import { settings, changeSettings } from '/js/settings.js';
import { play } from '/js/sound.js';
import { getItem, itemName, WORLD_LOCK } from '/shared/items.js';
import { recycleValue } from '/shared/economy.js';
import { MAIN_DOOR, BLOCKS } from '/shared/blocks.js';

const button = (look, label, onclick, props) => h('button.cw-btn' + (look ? '.' + look : ''), { onclick, ...props }, label);
const tile = (id) => h('div.tile', null, art(id, 60));

export function dropDialog(id, have, onDrop) {
  let count = 1;
  const keep = h('div.keep'), ok = button('sel', '', () => { d.close(); onDrop(count); });
  const pick = amountPicker(have, 'How many to drop', (n) => { count = n; keep.textContent = `You keep ${have - n} of ${have}.`; ok.textContent = `Drop ${n}`; });
  const d = dialog({
    title: `Drop ${itemName(id)}`, icon: art(id, 34), size: 'small', focus: ok,
    body: [h('div.pair', null, tile(id), h('div', null, 'How many do you want to drop?', keep)), pick, note('info', 'Anyone in this world can pick them up.')],
    foot: [button('', 'Cancel', () => d.close()), ok],
  });
}

export function recycleDialog(id, have, onRecycle) {
  let count = 1;
  const worth = h('span'), ok = button('danger', '', () => { d.close(); onRecycle(count); });
  const pick = amountPicker(have, 'How many to recycle', (n) => { count = n; worth.textContent = (n * recycleValue(id)).toLocaleString('en'); ok.textContent = `Recycle ${n}`; });
  const d = dialog({
    title: `Recycle ${itemName(id)}?`, icon: art(id, 34), size: 'small',
    body: [h('div.pair.middle', null, tile(id), svg('arrow', 30), h('div.tile.worth', { 'aria-live': 'polite' }, gem(34), worth)), pick, note('danger', 'Recycled items are gone for good.')],
    foot: [button('', 'Keep them', () => d.close()), ok],
  });
}

export function packDialog({ id, items, gems }, onEquip) {
  const single = items.length === 1 && !gems, [first] = items[0] || [];
  const wearable = single && getItem(first).kind === 'cosmetic';
  const main = wearable ? button('main', 'Equip now', () => { d.close(); onEquip(first); }) : button('main', 'Great!', () => d.close());
  const prize = gems ? gem(130) : single ? art(first, 150) : art(id, 130);
  const d = dialog({
    head: false, label: itemName(id), size: 'small', focus: main,
    body: [
      h('div.rays', null, h('i'), prize),
      h('div.won', null,
        h('p.cw-text', null, `Your ${itemName(id)} had…`),
        h('h1', null, gems ? `${gems} gems!` : single ? `${itemName(first)}!` : `${items.length} kinds of ${getItem(first).kind === 'seed' ? 'seed' : 'block'}!`),
        single && rarityTag(first),
        items.length > 1 && h('div.haul', null, items.map(([i, n]) => h('div', null, art(i, 40), h('span', null, `${n}× ${itemName(i)}`))))),
    ],
    foot: wearable ? [button('', 'Keep in bag', () => d.close()), main] : [main],
  });
  d.el.classList.add('pack');
}

const field = (text, auto, props) => { const input = h('input.cw-input', { type: 'password', maxlength: '128', autocomplete: auto, ...props }); return { input, el: h('label.cw-field', null, text, input) }; };

// A guest makes an account and keeps everything. why: what they need it for, if they
// were just refused something; it goes on after "Make a free account to".
// Stays open until the server answers; returns { result } for that answer.
export function claimDialog(why, me, { onSave, onLogin }) {
  const name = field('Player name', 'username', { type: 'text', maxlength: '16', autocapitalize: 'off', spellcheck: 'false', placeholder: '2 to 16 letters or numbers' });
  const next = field('Password', 'new-password', { placeholder: 'At least 8 characters' }), again = field('Confirm password', 'new-password', { placeholder: 'Type it again' });
  const message = h('div', { role: 'alert' });
  const say = (text, input) => { message.replaceChildren(...(text ? [note('danger', text)] : [])); if (input) input.focus(); };
  const save = button('main', 'Save', () => {
    const who = name.input.value.trim();
    if (!/^\w{2,16}$/.test(who)) return say('Pick a name with 2 to 16 letters, numbers or _.', name.input);
    if (next.input.value.length < 8) return say('Use at least 8 characters for your password.', next.input);
    if (next.input.value !== again.input.value) return say('The two passwords are different.', again.input);
    say(''); save.disabled = true; save.textContent = 'Saving…';
    onSave(who, next.input.value);
  });
  const d = dialog({
    title: 'Save your progress', icon: art(WORLD_LOCK, 34),
    focus: document.body.classList.contains('touch') ? undefined : name.input, // on phones the keyboard would cover the explanation
    body: [
      h('p.cw-text', null, why ? `Make a free account to ${why}.` : 'Make a free account and play on from any device.', ` You keep your level ${me.level}, your ${me.gems.toLocaleString('en')} gems and everything in your backpack.`),
      name.el, next.el, again.el, message,
      h('p.small.center', null, 'Got an account already? ', h('button.link', { onclick: () => { d.close(); onLogin(); } }, 'Log in instead')),
    ],
    foot: [button('', 'Not now', () => d.close()), save],
  });
  d.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') save.click(); });
  return { el: d.el, result({ ok, error }) { if (ok) d.close(); else { save.disabled = false; save.textContent = 'Save'; say(error); } } };
}

// A guest wants to log out. canSave: the server can be reached.
export function leaveGuestDialog(me, canSave, { onSave, onLeave, onStay }) {
  const then = (fn) => () => { d.close(true); fn(); };
  const save = button('main', 'Save my progress', then(onSave)), stay = button(canSave ? '' : 'main', 'Keep playing', then(onStay));
  const d = dialog({
    head: false, label: 'Leave without saving?', size: 'small', focus: canSave ? save : stay, onClose: onStay,
    body: [h('div.status', null, art(WORLD_LOCK, 76), h('h1', null, 'Leave without saving?'),
      h('p.cw-text', null, `${me} is a guest. Without an account you can’t come back to this player, and everything you have is lost.`),
      h('div.stack', null, canSave && save, stay, button('danger', 'Leave and lose it', then(onLeave))))],
  });
}

// Stays open until the server answers; returns { result } for that answer.
export function passwordDialog(onSave) {
  const old = field('Current password', 'current-password'), next = field('New password, at least 8 characters', 'new-password'), again = field('New password again', 'new-password');
  const message = h('div', { role: 'alert' });
  const say = (text) => message.replaceChildren(...(text ? [note('danger', text)] : []));
  const save = button('sel', 'Save', () => {
    if (!old.input.value) return say('Enter your current password.');
    if (next.input.value.length < 8) return say('Use at least 8 characters.');
    if (next.input.value !== again.input.value) return say('The new passwords are different.');
    say(''); save.disabled = true; save.textContent = 'Saving…';
    onSave(old.input.value, next.input.value);
  });
  const d = dialog({
    title: 'Change password', icon: svg('key', 26), focus: old.input,
    body: [old.el, next.el, again.el, message],
    foot: [button('', 'Cancel', () => d.close()), save],
  });
  d.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') save.click(); });
  return { result({ ok, text }) { if (ok) d.close(); else { save.disabled = false; save.textContent = 'Save'; say(text); } } };
}

const toggle = (text, hint, on, change) => h('label.cw-check', null, h('span', null, text, hint && h('small', null, hint)), h('input', { type: 'checkbox', checked: on, onchange: (e) => change(e.target.checked) }));

// actions: { save, spawn, controls, password, logout, leave } — those left out are not shown.
// extra: buttons from other parts of the game, [{ label, icon, onClick }].
export function menuDialog(actions, extra) {
  const go = (fn) => () => { d.close(); fn(); };
  const icon = (i) => (typeof i === 'number' ? art(i, 24) : i ? h('img', { src: i, alt: '', width: 24, height: 24 }) : null);
  const top = [
    actions.save && button('go', [art(WORLD_LOCK, 24), 'Save my progress'], go(actions.save)),
    actions.screen && button('', [svg('full', 20), actions.screen.label], go(actions.screen.onClick)),
    actions.goals && button('', [svg('flag', 20), 'Goals'], go(actions.goals)),
    actions.spawn && button('', [svg('home', 20), 'Respawn'], go(actions.spawn)),
    ...extra.map((b) => button('', [icon(b.icon), b.label], go(b.onClick))),
    button('', [svg('help', 20), 'How to play'], go(actions.controls)),
    actions.password && button('', [svg('key', 20), 'Change password'], go(actions.password)),
  ].filter(Boolean);
  const slider = (label, key, done) => {
    const shown = h('output.value'), show = () => { shown.textContent = input.value; input.style.setProperty('--at', `${input.value}%`); };
    const input = h('input', {
      type: 'range', min: '0', max: '100', step: '5', value: String(settings[key]), onchange: done,
      oninput: (e) => { changeSettings({ [key]: Number(e.target.value), muted: false }); show(); mute.querySelector('input').checked = false; },
    });
    show(); return h('label.slider', null, h('span', null, label), input, shown);
  };
  const mute = toggle('Mute all sound', 'M on a keyboard', settings.muted, (on) => changeSettings({ muted: on }));
  const d = dialog({
    title: 'Menu', icon: svg('menu', 26),
    body: [
      actions.place && h('p.cw-text.place-now', null, actions.place),
      h('div.halves', null, top),
      h('h2.cw-heading', null, 'Sound'), slider('Music', 'music'), slider('Effects', 'sfx', () => play('item')), mute,
      h('h2.cw-heading', null, 'Screen'),
      toggle('Less motion', 'Stops drifting clouds and other idle movement', settings.lessMotion, (on) => changeSettings({ lessMotion: on })),
      toggle('Show player names', null, settings.names, (on) => changeSettings({ names: on })),
      toggle('Show the way', 'Signs to your nearest base and to friends in the wilderness', settings.ways, (on) => changeSettings({ ways: on })),
      h('div.halves.last', null,
        button('', [svg('logout', 20), 'Log out'], go(actions.logout)),
        actions.leave && button('sel', 'Leave world', go(actions.leave))),
    ],
  });
}

const CONTROLS = [
  ['Walk', ['A', 'D'], 'Left and right arrows'],
  ['Jump', ['W', 'Space'], 'Up arrow'],
  ['Go through a door', ['W'], 'Up arrow, in the door'],
  ['Break or place', ['Click'], 'Tap the world, or hold'],
  ['Zoom', null, 'Two fingers on the world'],
  ['Work on the back wall', ['Shift'], 'Wall button'],
  ['Pick a slot', ['1', 'to', '8'], 'Tap the slot'],
  ['Drop one', ['Q'], 'Drop, in the inventory'],
  ['Inventory', ['B'], 'Crate button'],
  ['Store, Craft, Wardrobe', ['P', 'C', 'G'], 'Gems, or the inventory'],
  ['Chat', ['Enter'], 'Chat button'],
  ['Sound on or off', ['M'], 'In the menu'],
];
// onTips: start the tips again; only given inside a world.
export function controlsDialog(onTips) {
  const list = h('dl.controls'), tabs = h('div.cw-choice', { role: 'group' });
  const show = (phone) => {
    tabs.replaceChildren(...[['Computer', false], ['Phone', true]].map(([label, on]) => h('button', { 'aria-pressed': String(on === phone), onclick: () => show(on) }, label)));
    list.replaceChildren(...CONTROLS.filter(([, keys]) => phone || keys).map(([what, keys, tap]) => h('div', null, h('dt', null, what), h('dd', null, phone ? tap : keys.map((k) => (k === 'to' ? ' to ' : h('kbd', null, k)))))));
  };
  show(document.body.classList.contains('touch'));
  const d = dialog({ title: 'How to play', icon: svg('help', 26), body: [tabs, list], foot: [onTips && button('', 'Show the tips again', () => { d.close(); onTips(); }), button('sel', 'Close', () => d.close())].filter(Boolean) });
}

// One of the four "you are not in the world any more" messages.
// Returns { close, attempt(n) }.
const blockId = (name) => BLOCKS.findIndex((b) => b && b.name === name);
const MESSAGES = {
  lost: { art: blockId('Cloud'), title: () => 'Connection lost', main: ['Try now', 'retry'] },
  full: { art: blockId('Crate'), title: (o) => `${o.world} is full`, text: () => 'Try again in a moment, or visit another world.', main: ['Try again', 'retry'], other: ['Pick another world', 'worlds'] },
  kicked: { art: MAIN_DOOR, title: () => 'You were kicked out', text: (o) => o.text, main: ['Pick another world', 'worlds'] },
  elsewhere: { art: WORLD_LOCK, title: () => 'Playing somewhere else', text: () => 'Your account was opened on another device or tab.', main: ['Play here instead', 'retry'], other: ['Log out', 'logout'] },
};
export function connectionDialog(kind, options, onAction) {
  const m = MESSAGES[kind], lost = kind === 'lost';
  const other = lost ? (options.inWorld ? ['Back to worlds', 'worlds'] : ['Log out', 'logout']) : m.other;
  const act = (action) => () => { if (!lost || action === 'logout') d.close(); onAction(action); };
  const text = h('p.cw-text', { role: 'status' }, lost ? '' : m.text(options));
  const main = button(lost ? 'sel' : 'main', m.main[0], act(m.main[1]));
  const d = dialog({
    head: false, closable: false, label: m.title(options), size: 'small', focus: main,
    body: [h('div.status', null, art(m.art, 76), h('h1', null, m.title(options)), text, lost && h('div.trying', null, h('i')),
      h('div.stack', null, main, other && button('', other[0], act(other[1]))))],
  });
  return { close: () => d.close(), attempt: (n) => { text.textContent = `Trying again… attempt ${n}`; } };
}
