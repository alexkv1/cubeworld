// Building blocks for the menus: element builder, line icons, item art, number
// stepper and dialogs. The looks live in css/dialog.css and css/style.css.
import { itemIconURL, iconCanvas } from '/js/textures.js';
import { rarityOf, rarityInfo } from '/shared/items.js';

// h('button.cw-btn.go', { onclick }, 'Buy') builds an element. Text is always
// added as text, never as HTML, so names and signs from players are safe.
export function h(spec, props, ...children) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (tag === 'button') el.type = 'button';
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'style') for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
    else if (k.startsWith('on')) el[k] = v;
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const PATHS = {
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6"/><path d="M16 5a3.3 3.3 0 0 1 0 6.2M18.5 14.5c2 .8 3 2.7 3 5.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  logout: '<path d="M10 4H5v16h5M10 12h10M16 8l4 4-4 4"/>',
  heart: '<path d="M12 20C5 15.5 3 12 3 8.8A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.8c0 3.2-2 6.7-9 11.2z"/>',
  home: '<path d="M4 11l8-7 8 7M6.5 9.5V20h11V9.5"/>',
  drop: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  recycle: '<path d="M5 12a7 7 0 0 1 12-5l2 2M19 4v5h-5M19 12a7 7 0 0 1-12 5l-2-2M5 20v-5h5"/>',
  warn: '<path d="M12 4L2.5 20h19zM12 10v4.5M12 17.3v.1"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.5v.1"/>',
  arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  back: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  check: '<path d="M5 12.5l5 5L19 7"/>',
  turn: '<path d="M4 12a8 8 0 1 1 2.5 5.8M4 19v-5h5"/>',
  chat: '<path d="M4 5h16v11H11l-4 4v-4H4z"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.500v5h3.500L12 18.500V5.500L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
  help: '<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.700a2.500 2.500 0 1 1 3.600 2.200c-.8.400-1.100.900-1.100 1.700M12 16.600v.1"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  share: '<path d="M12 15V3.5M8 7l4-4 4 4M8 10.5H5.5V21h13V10.5H16"/>',
  flag: '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8.5-8.5M16 7l3 3"/>',
};
export function svg(name, size = 22, { stroke = 'currentColor', width = 2.4 } = {}) {
  const t = document.createElement('template');
  t.innerHTML = `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return t.content.firstChild;
}

// Item art, always beside its name, so screen readers can skip it.
export function art(id, size) { return h('img', { src: itemIconURL(id, size), alt: '', width: size, height: size, draggable: false }); }
let gemURL = null;
export function craftArt(size) { return h('img', { src: '/img/craft.svg', alt: '', width: size, height: size, draggable: false }); }
export function gem(size = 26) {
  gemURL ||= iconCanvas('gem', 96).toDataURL();
  return h('img', { src: gemURL, alt: 'gems', width: size, height: size, draggable: false });
}
export function price(n, size = 24) { return h('span.gem-price', null, gem(size), n.toLocaleString('en')); }

export function closeButton(onclick, label = 'Close') { return h('button.cw-btn.icon', { onclick, 'aria-label': label, title: label }, svg('close')); }
export function note(kind, text) { return h('div.cw-note' + (kind === 'info' ? '' : '.' + kind), null, svg(kind === 'info' ? 'info' : 'warn', 18, kind === 'info' ? { stroke: '#ffd24a' } : {}), h('span', null, text)); }

// Row of filter chips. options: [[id, label], ...]
export function chips(options, current, pick) {
  return h('div.chips', { role: 'group' }, options.map(([id, label]) => h('button.chip', { 'aria-pressed': String(id === current), 'data-k': 'chip-' + id, onclick: () => pick(id) }, label)));
}

// The item's rarity on a dark pill, in the rarity's colour.
export function rarityTag(id) { const r = rarityInfo(rarityOf(id)); return h('span.tag', { style: { color: r.color } }, r.name); }
export const rarityColor = (id) => rarityInfo(rarityOf(id)).color;

// − [ 12 ] +  Returns the element; call .set(n) to change it from outside.
export function stepper({ value = 1, max, label, onChange }) {
  const clamp = (n) => Math.max(1, Math.min(max, Math.floor(n) || 1));
  const input = h('input.cw-input', { type: 'number', min: '1', max: String(max), inputmode: 'numeric', 'aria-label': label, 'data-k': 'qty' });
  const less = h('button.cw-btn.icon', { 'aria-label': 'One less', title: 'One less', 'data-k': 'less', onclick: () => el.set(value - 1) }, svg('minus'));
  const more = h('button.cw-btn.icon', { 'aria-label': 'One more', title: 'One more', 'data-k': 'more', onclick: () => el.set(value + 1) }, svg('plus'));
  const el = h('div.cw-number', null, less, input, more);
  const update = () => { less.disabled = value <= 1; more.disabled = value >= max; onChange(value); };
  el.set = (n) => { value = clamp(n); input.value = value; update(); };
  input.oninput = () => { value = clamp(input.value); update(); };
  input.onblur = () => { input.value = value; };
  input.onfocus = () => input.select();
  el.set(value);
  return el;
}

// The stepper plus "1", "Half" and "All" buttons.
export function amountPicker(have, label, onChange) {
  const step = stepper({ value: 1, max: have, label, onChange });
  const jump = (text, n) => h('button.cw-btn', { onclick: () => step.set(n) }, text);
  return [step, h('div.thirds', null, jump('1', 1), jump('Half', Math.ceil(have / 2)), jump('All', have))];
}

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), textarea, select, a[href], [tabindex="0"]';
// Keeps Tab inside `root` while it is open. It moves the focus itself, because
// Safari skips buttons unless the player changed a setting.
export function trapTab(root, e) {
  if (e.key !== 'Tab') return;
  const all = [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
  e.preventDefault(); if (!all.length) return;
  const at = all.indexOf(document.activeElement), next = e.shiftKey ? (at < 0 ? all.length : at) - 1 : at + 1;
  all[(next + all.length) % all.length].focus();
}

const open = [];
// dialog({ title, icon, body, foot, size, head, closable, onClose }) -> { el, close }
// icon: an element. body and foot: elements. focus: the element to start on.
export function dialog({ title, icon, body = [], foot = [], size = '', head = true, closable = true, onClose, focus, label = title }) {
  const before = document.activeElement;
  const d = {
    close(silent) {
      const i = open.indexOf(d); if (i < 0) return;
      open.splice(i, 1); scrim.remove();
      if (before && before.isConnected && before !== document.body) before.focus({ preventScroll: true });
      if (onClose && !silent) onClose();
    },
  };
  const dismiss = () => d.close();
  d.dismiss = () => { if (closable) d.close(); };
  const box = h('div.cw-dialog' + (size ? '.' + size : ''), null,
    head && h('div.cw-head', null, icon, h('h1.cw-title', null, title), closable && closeButton(dismiss)),
    h('div.cw-body', null, body), foot.length ? h('div.cw-foot', null, foot) : null);
  const scrim = h('div.cw-scrim.cw', { role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' }, box);
  scrim.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape' && closable) dismiss(); else trapTab(scrim, e); };
  scrim.onpointerdown = (e) => { if (e.target === scrim && closable) dismiss(); };
  d.el = scrim; open.push(d);
  document.body.append(scrim);
  (focus || scrim).focus({ preventScroll: true });
  return d;
}
// Escape, for when the focus is somewhere else on the page.
export function dismissDialog() { if (open.length) open[open.length - 1].dismiss(); }
export const dialogOpen = () => open.length > 0;
export function closeDialogs() { while (open.length) open[open.length - 1].close(true); }
