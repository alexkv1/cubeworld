// Draws the dialogs that the server describes (server/features/dialogs.js) and
// sends back the pressed button with the field values. It never decides
// anything: a button is only a request. Styles: css/dialog.css.
import { itemIconURL, tileDataURL } from '/js/textures.js';
import { svg, gem, trapTab } from '/js/kit.js';
import { getItem, rarityOf, rarityInfo, isTradeable } from '/shared/items.js';

const ICON = { mail: 'mailbox', music: 'musicnote', lock: 'lock_big', door: 'passdoor', megaphone: 'use_megaphone' };
for (const n of ['player', 'friends', 'trade', 'gift', 'quest', 'trophy', 'token', 'guild', 'worlds', 'race']) ICON[n] = 'ui_' + n;
export const iconURL = (name, size = 34) => (typeof name === 'number' ? itemIconURL(name, size) : tileDataURL(ICON[name] || name, size * 2)); // art by name, or a block by id
const STYLE = { go: 'go', red: 'warn', sel: 'sel' };

function h(tag, cls, ...kids) {
  const e = document.createElement(tag); if (cls) e.className = cls;
  for (const k of kids) if (k !== null && k !== undefined) e.append(k);
  return e;
}
function image(src) { const i = h('img'); i.src = src; i.alt = ''; i.draggable = false; return i; }

export class Dialogs {
  // `inventory()` -> the player's backpack; `send(message)` -> to the server
  constructor(send, inventory) { this.send = send; this.inventory = inventory; this.root = null; this.spec = null; }
  get isOpen() { return !!this.root; }

  open(spec) {
    // the same dialog with new contents keeps its place, so lists don't jump
    const again = this.spec && spec.key && this.spec.key === spec.key, old = again && this.root;
    const scroll = old ? [...old.querySelectorAll('.cw-body, .cw-grid')].map((e) => e.scrollTop) : [];
    const typing = old && old.contains(document.activeElement) && document.activeElement.name;
    if (!old) this.back = document.activeElement;
    this.remove(); this.spec = spec; this.fields = {};
    const title = h('h1', 'cw-title', spec.title); title.id = 'cw-dialog-title';
    const x = this.button('', svg('close'), 'icon'); x.setAttribute('aria-label', 'Close');
    const box = h('div', `cw-dialog${spec.wide ? ' wide' : ''}`, h('div', 'cw-head', spec.icon ? image(iconURL(spec.icon)) : null, title, x));
    if (again) box.style.animation = 'none';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', title.id); box.tabIndex = -1;
    const body = h('div', 'cw-body'); this.rows(body, spec.rows); box.append(body);
    if (spec.ok || spec.cancel) box.append(h('div', 'cw-foot', spec.cancel ? this.button('', spec.cancel) : null, spec.ok ? this.button('ok', spec.ok, 'sel') : null));
    this.root = h('div', 'cw-scrim cw', box); document.body.append(this.root);
    this.root.addEventListener('keydown', (e) => this.onKey(e));
    if (again) [...this.root.querySelectorAll('.cw-body, .cw-grid')].forEach((e, i) => { e.scrollTop = scroll[i] || 0; });
    const want = typing || spec.focus, field = want && this.root.querySelector(`[name="${CSS.escape(want)}"]`);
    if (field) { field.focus(); if (!typing) field.select?.(); } else if (again && this.pressed >= 0) (this.buttons()[this.pressed] || box).focus({ preventScroll: true }); // stay on the button for the next press
    else box.focus();
    this.pressed = -1;
  }
  buttons() { return [...this.root.querySelectorAll('button')]; }
  remove() { if (this.root) this.root.remove(); this.root = null; }
  close() {
    if (!this.root) return;
    this.remove(); this.spec = null;
    if (this.back && this.back.isConnected && this.back !== document.body) this.back.focus(); else document.activeElement?.blur?.();
  }
  press(action) {
    const { id } = this.spec, fields = Object.fromEntries(Object.entries(this.fields).map(([k, get]) => [k, get()]));
    // a dialog with a key is redrawn by the server's answer; the rest close now
    if (!action || !this.spec.key || action === 'ok') this.close(); else { this.pressed = this.buttons().indexOf(document.activeElement); this.root.inert = true; }
    this.send({ t: 'dialog', id, button: action, fields });
  }
  onKey(e) {
    e.stopPropagation(); // the game must not walk or dig behind a dialog
    if (e.key === 'Escape') { e.preventDefault(); this.press(''); return; }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { const a = this.spec.enter || (this.spec.ok && 'ok'); if (a) { e.preventDefault(); this.press(a); } return; }
    trapTab(this.root, e);
  }

  button(action, label, style) {
    const b = h('button', `cw-btn${style ? ' ' + (STYLE[style] || style) : ''}`, label); b.type = 'button';
    b.onclick = () => this.press(action); return b;
  }
  rows(into, rows) { for (const r of rows || []) { const e = ROWS[r.t] && ROWS[r.t](this, r); if (e) into.append(e); } }
  slot(id, n, action) {
    const s = h(action ? 'button' : 'div', 'cw-slot', image(itemIconURL(id, 40)), n > 1 ? h('span', 'n', String(n)) : null), d = getItem(id);
    s.style.setProperty('--rc', rarityInfo(rarityOf(id)).color); s.title = d ? d.name : ''; s.setAttribute('aria-label', `${d ? d.name : 'Item'}${n > 1 ? `, ${n}` : ''}`);
    if (action) { s.type = 'button'; s.onclick = () => this.press(action); }
    return s;
  }
}

const ROWS = {
  heading: (d, r) => h('h2', 'cw-heading', r.text),
  text: (d, r) => h('p', 'cw-text', r.text),
  note: (d, r) => h('div', 'cw-note', r.text),
  input(d, r) {
    const i = h('input', 'cw-input'); i.name = r.name; i.value = r.value || ''; i.maxLength = r.max || 100; i.autocomplete = 'off'; i.placeholder = r.ph || '';
    d.fields[r.name] = () => i.value; return h('label', 'cw-field', r.label, i);
  },
  // `look: 'sign'` shows the text on a sign while you type
  area(d, r) {
    const i = h('textarea', 'cw-input'); i.name = r.name; i.value = r.value || ''; i.maxLength = r.max || 200; i.rows = 3; i.placeholder = r.ph || ''; d.fields[r.name] = () => i.value;
    const field = h('label', 'cw-field', r.label, i); if (r.look !== 'sign') return field;
    const board = h('div', 'sign'), show = () => { board.textContent = i.value || 'Your message'; }; board.setAttribute('aria-hidden', 'true'); i.oninput = show; show();
    const both = document.createDocumentFragment(); both.append(board, field); return both;
  },
  number(d, r) {
    const i = h('input', 'cw-input'), lo = r.min ?? 0, hi = r.max ?? 1e6; i.type = 'number'; i.name = r.name; i.min = lo; i.max = hi; i.value = r.value ?? lo; i.inputMode = 'numeric'; i.setAttribute('aria-label', r.label);
    const get = () => Math.max(lo, Math.min(hi, Math.floor(Number(i.value)) || lo)); d.fields[r.name] = get;
    const step = (by, sign, name) => { const b = h('button', 'cw-btn icon', sign); b.type = 'button'; b.setAttribute('aria-label', `${name} ${r.label}`); b.onclick = () => { i.value = Math.max(lo, Math.min(hi, get() + by)); }; return b; };
    const max = h('button', 'cw-btn', 'Max'); max.type = 'button'; max.onclick = () => { i.value = hi; };
    return h('div', 'cw-field', r.label, h('div', 'cw-number', step(-1, svg('minus'), 'Less'), i, step(1, svg('plus'), 'More'), hi > 1 && hi <= 9999 ? max : null));
  },
  check(d, r) { const i = h('input'); i.type = 'checkbox'; i.name = r.name; i.checked = !!r.value; d.fields[r.name] = () => i.checked; return h('label', 'cw-check', r.label, i); },
  choice(d, r) {
    let value = r.value; d.fields[r.name] = () => value;
    if (r.options.length > 5) { // long lists fold away
      const s = h('select', 'cw-input'); s.name = r.name;
      for (const [v, label] of r.options) { const o = h('option', '', label); o.value = String(v); o.selected = v === value; s.append(o); }
      s.onchange = () => { value = r.options[s.selectedIndex][0]; }; return h('label', 'cw-field', r.label, s);
    }
    const long = r.options.some(([, l]) => String(l).length > 14), box = h('div', `cw-choice${long || r.options.length > 4 ? ' stack' : ''}`); box.setAttribute('role', 'group'); box.setAttribute('aria-label', r.label);
    const all = r.options.map(([v, label]) => { const b = h('button', '', label); b.type = 'button'; b.setAttribute('aria-pressed', String(v === value)); b.onclick = () => { value = v; all.forEach((q) => q.setAttribute('aria-pressed', String(q === b))); }; return b; });
    box.append(...all); return h('div', 'cw-field', r.label, box);
  },
  item(d, r) {
    const b = r.btn && d.button(r.btn[0], r.btn[1], r.btn[2]); if (b) b.disabled = !!r.off;
    return h('div', 'cw-row', r.id ? image(itemIconURL(r.id, 44)) : null, h('div', 'grow', h('div', 'name', r.text), r.sub ? h('div', 'sub', r.sub) : null), b || null);
  },
  grid: (d, r) => (r.cells.length ? h('div', 'cw-grid', ...r.cells.map((c) => d.slot(c.id, c.n, c.action))) : h('div', 'cw-note', r.empty || 'Empty.')),
  picker(d, r) {
    const inv = d.inventory(), ids = Object.keys(inv).map(Number).filter((id) => inv[id] > 0 && getItem(id) && (r.filter !== 'trade' || isTradeable(id)) && (r.filter !== 'wear' || (getItem(id).kind === 'cosmetic' && getItem(id).slot !== 'pet')));
    return ids.length ? h('div', 'cw-grid', ...ids.map((id) => d.slot(id, inv[id], `${r.action}:${id}`))) : h('div', 'cw-note', 'Nothing in your backpack fits here.');
  },
  buttons(d, r) { const box = h('div', 'cw-acts', ...r.items.map(([a, label, style]) => d.button(a, label, style))); return box; },
  player: (d, r) => h('div', 'cw-row', h('div', 'grow', h('div', 'name', r.name), r.sub ? h('div', `sub${r.on ? ' online' : ''}`, r.sub) : null), r.btns && r.btns.length ? h('div', 'acts', ...r.btns.map(([a, label, style]) => d.button(a, label, style))) : null),
  bar(d, r) {
    const fill = h('i'), num = (n) => n.toLocaleString('en-US'), bar = h('div', 'cw-bar', fill, h('span', '', `${num(r.value)} / ${num(r.max)}`)); fill.style.width = `${Math.min(100, r.value / r.max * 100)}%`;
    bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', r.label); bar.setAttribute('aria-valuemin', 0); bar.setAttribute('aria-valuemax', r.max); bar.setAttribute('aria-valuenow', r.value);
    return h('div', 'cw-field', r.label, bar, r.sub ? h('span', 'cw-sub', r.sub) : null);
  },
  // something to reach: { icon, name, sub, value, max, done, gems, tokens }
  feat(d, r) {
    const fill = h('i'), num = (n) => n.toLocaleString('en-US'); fill.style.width = `${Math.min(100, r.value / r.max * 100)}%`;
    const prize = (n, what, art) => { if (!n) return null; const p = h('span', 'prize', art, num(n)); p.title = what; return p; };
    return h('div', `cw-row cw-feat${r.done ? ' done' : ''}`, image(iconURL(r.icon, 40)), h('div', 'grow', h('div', 'name', r.name), h('div', 'sub', r.sub), r.done ? null : h('div', 'cw-bar', fill, h('span', '', `${num(r.value)} / ${num(r.max)}`))),
      r.done ? h('span', 'tick', '✔') : h('div', 'prizes', prize(r.gems, 'gems', gem(18)), prize(r.tokens, 'tokens', image(iconURL('token', 18)))));
  },
  cols(d, r) {
    const side = (c) => { const s = h('div', `cw-side${c.ok ? ' ok' : ''}`, h('h2', 'cw-heading', `${c.title}${c.ok ? ' ✔' : ''}`)); d.rows(s, c.rows); return s; };
    const swap = h('div', 'cw-swap', image(iconURL('trade', 30))); swap.firstChild.width = 30;
    return h('div', 'cw-sides', side(r.cols[0]), swap, side(r.cols[1]));
  },
};
