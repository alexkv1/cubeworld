// The small windows: drop, recycle, pack opened, sign, door, password, game
// menu and connection messages. Each function opens one.
import { h, svg, art, gem, note, dialog, amountPicker, rarityTag } from '/js/kit.js';
import { settings, changeSettings } from '/js/settings.js';
import { play } from '/js/sound.js';
import { getItem, itemName, WORLD_LOCK } from '/shared/items.js';
import { recycleValue } from '/shared/economy.js';
import { PORTAL, GATE, MAIN_DOOR, BLOCKS } from '/shared/blocks.js';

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

export function signDialog(text, onSave) {
  const preview = h('div.sign', { 'aria-hidden': 'true' });
  const input = h('textarea.cw-input', { maxlength: '140', rows: '3', placeholder: 'What should this sign say?' });
  const show = () => { preview.textContent = input.value || 'Your message'; };
  input.value = text; input.oninput = show; show();
  const d = dialog({
    title: 'Sign', icon: art(40, 34), focus: input,
    body: [preview, h('label.cw-field', null, 'Message', input), h('p.small', null, 'Up to 140 characters. Everyone can read it.')],
    foot: [button('', 'Cancel', () => d.close()), button('sel', 'Save', () => { d.close(); onSave(input.value); })],
  });
}

const DOORS = { door: 39, portal: PORTAL, gate: GATE };
export function doorDialog(kind, data, onSave) {
  const id = DOORS[kind], title = itemName(id);
  const target = h('input.cw-input', { maxlength: '40', placeholder: 'WORLD or :LABEL', autocapitalize: 'characters', spellcheck: 'false' });
  const label = h('input.cw-input', { maxlength: '24', placeholder: 'A name of its own', spellcheck: 'false' });
  const locked = h('input', { type: 'checkbox' });
  target.value = data.target || ''; label.value = data.label || ''; locked.checked = !!data.locked;
  const gate = kind === 'gate';
  const d = dialog({
    title, icon: art(id, 34), focus: gate ? undefined : target,
    body: [
      !gate && h('label.cw-field', null, 'Where it leads', target),
      !gate && h('p.small', null, 'Type a world’s name, or : and the label of another door here. Leave it empty for the main door.'),
      !gate && h('label.cw-field', null, `This ${title.toLowerCase()}’s label`, label),
      h('label.cw-check', null, h('span', null, 'Require access', h('small', null, gate ? 'Off: anyone may pass' : 'Off: anyone may use it')), locked),
    ].filter(Boolean),
    foot: [button('', 'Cancel', () => d.close()), button('sel', 'Save', () => { d.close(); onSave({ target: target.value.trim(), label: label.value.trim(), locked: locked.checked }); })],
  });
}

// Stays open until the server answers; returns { result } for that answer.
export function passwordDialog(onSave) {
  const field = (text, auto) => { const input = h('input.cw-input', { type: 'password', maxlength: '128', autocomplete: auto }); return { input, el: h('label.cw-field', null, text, input) }; };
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

// actions: { spawn, controls, password, logout, leave } — those left out are not shown.
// extra: buttons from other parts of the game, [{ label, icon, onClick }].
export function menuDialog(actions, extra) {
  const go = (fn) => () => { d.close(); fn(); };
  const icon = (i) => (typeof i === 'number' ? art(i, 24) : i ? h('img', { src: i, alt: '', width: 24, height: 24 }) : null);
  const top = [
    actions.spawn && button('', [svg('home', 20), 'Back to spawn'], go(actions.spawn)),
    ...extra.map((b) => button('', [icon(b.icon), b.label], go(b.onClick))),
    button('', [svg('help', 20), 'How to play'], go(actions.controls)),
    button('', [svg('key', 20), 'Change password'], go(actions.password)),
  ].filter(Boolean);
  const shown = h('output.value', null, String(settings.sfx));
  const effects = h('label.slider', null, h('span', null, 'Effects'), h('input', {
    type: 'range', min: '0', max: '100', step: '5', value: String(settings.sfx),
    oninput: (e) => { changeSettings({ sfx: Number(e.target.value) }); shown.textContent = e.target.value; },
    onchange: () => play('item'),
  }), shown);
  const d = dialog({
    title: 'Menu', icon: svg('menu', 26),
    body: [
      h('div.halves', null, top),
      h('h2.cw-heading', null, 'Sound'), effects,
      h('h2.cw-heading', null, 'Screen'),
      toggle('Less motion', 'Stops drifting clouds and other idle movement', settings.lessMotion, (on) => changeSettings({ lessMotion: on })),
      toggle('Show player names', null, settings.names, (on) => changeSettings({ names: on })),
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
  ['Work on the back wall', ['Shift'], 'Wall button'],
  ['Pick a slot', ['1', 'to', '8'], 'Tap the slot'],
  ['Drop one', ['Q'], 'Drop, in the inventory'],
  ['Inventory', ['B'], 'Crate button'],
  ['Store, Craft, Wardrobe', ['P', 'C', 'G'], 'Gems, or the inventory'],
  ['Chat', ['Enter'], 'Chat button'],
];
// onTips: start the tips again; only given inside a world.
export function controlsDialog(onTips) {
  const list = h('dl.controls'), tabs = h('div.cw-choice', { role: 'group' });
  const show = (phone) => {
    tabs.replaceChildren(...[['Computer', false], ['Phone', true]].map(([label, on]) => h('button', { 'aria-pressed': String(on === phone), onclick: () => show(on) }, label)));
    list.replaceChildren(...CONTROLS.map(([what, keys, tap]) => h('div', null, h('dt', null, what), h('dd', null, phone ? tap : keys.map((k) => (k === 'to' ? ' to ' : h('kbd', null, k)))))));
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
