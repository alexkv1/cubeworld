// HUD controller: login, the World Menu, everything on screen inside a world
// (player and world cards, gems, chat, quick bar) and opening the big screens
// (panels.js) and small windows (dialogs.js). Talks to the game through `cb`.
import { h, svg, art, craftArt, gem, note, dialogOpen, dismissDialog, closeDialogs, trapTab } from '/js/kit.js';
import { drawPortrait } from '/js/portrait.js';
import { calm } from '/js/settings.js';
import { renderInventory, renderPanel, WRENCH } from '/js/panels.js';
import { dropDialog, recycleDialog, packDialog, signDialog, doorDialog, passwordDialog, menuDialog, connectionDialog } from '/js/dialogs.js';
import { getItem, itemName, isSeedId, seedGrowSeconds, formatDuration, FIST, WORLD_LOCK, DIAMOND_LOCK } from '/shared/items.js';
import { MAIN_DOOR } from '/shared/blocks.js';
import { parseColors } from '/shared/colors.js';

const ROLE_COLOR = { player: '#eef5ff', mod: '#c77dff', admin: '#ff9f43' };
const FEATURED = ['START', 'BUILD', 'SHOP', 'PARKOUR', 'HOME', 'TRADE'];
const SLOTS = 8, FIXED = 2; // the quick bar: Fist, Wrench and six places of your own
const $ = (id) => document.getElementById(id);
const show = (id, on) => $(id).classList.toggle('hidden', !on);
const visible = (id) => !$(id).classList.contains('hidden');
const remember = (key) => { try { localStorage.setItem(key, '1'); } catch { /* private mode */ } };
const remembered = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const worldName = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

export class HUD {
  constructor(cb) {
    this.cb = cb;
    this.profile = { name: '', role: 'player', gems: 0, xp: 0, level: 1, inventory: {}, equipped: {} };
    this.world = { name: '', owner: null };
    this.bar = [FIST, WRENCH]; this.selectedId = FIST; this.barOwner = null;
    this.drawerOpen = false; this.invSel = null; this.invGroup = 'all';
    this.panel = null; this.shopCat = 'blocks'; this.shopSel = null; this.shopQty = 1; this.craftTab = 'craft'; this.wearSlot = 'all'; this.lookLeft = false;
    this.authMode = 'login';
    this.wallMode = false; // touch only: place and break the background, like holding Shift
    this.menuButtons = [];
    this.lists = { mine: [], top: FEATURED.map((name) => ({ name })) };
    this.recents = this.loadRecents();
    this.wire();
  }

  wire() {
    // login
    $('tab-login').onclick = () => this.setAuthMode('login');
    $('tab-register').onclick = () => this.setAuthMode('register');
    $('login-form').onsubmit = (e) => { e.preventDefault(); this.doLogin(); };
    // world menu
    $('wm-door').append(art(MAIN_DOOR, 64));
    $('wm-menu').append(svg('menu')); $('wm-menu').onclick = () => this.openMenu();
    $('wm-logout').append(svg('logout')); $('wm-logout').onclick = () => this.cb.onLogout();
    $('wm-form').onsubmit = (e) => { e.preventDefault(); this.goWorld($('wm-input').value); };
    $('wm-input').oninput = () => this.worldHint();
    // world
    const button = (el, icon, onclick) => { el.append(icon); el.onclick = onclick; };
    $('btn-store').prepend(gem(26)); $('btn-store').onclick = () => this.togglePanel('shop');
    button($('btn-menu'), svg('menu'), () => this.openMenu());
    button($('btn-exit'), art(MAIN_DOOR, 42), () => this.cb.onExit());
    button($('btn-chat'), svg('chat'), () => (this.chatOpen ? this.closeChat() : this.openChat()));
    button($('btn-inv'), art(121, 42), () => this.toggleDrawer());
    for (const b of document.querySelectorAll('#bottombar [data-panel]')) button(b, b.dataset.panel === 'craft' ? craftArt(42) : art(601, 42), () => this.togglePanel(b.dataset.panel));
    for (const b of document.querySelectorAll('#touch [data-icon]')) b.append(svg(b.dataset.icon, b.classList.contains('small') ? 22 : 30));
    $('btn-wall').onclick = () => { this.wallMode = !this.wallMode; $('btn-wall').setAttribute('aria-pressed', String(this.wallMode)); };
    if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
    // clicking a HUD button must not take the keyboard away from the game
    $('hud').addEventListener('mousedown', (e) => { if (e.target !== $('chatinput')) e.preventDefault(); });
    // chat
    const ci = $('chatinput');
    ci.onfocus = () => $('chat').classList.add('open');
    ci.onblur = () => $('chat').classList.remove('open');
    ci.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.isComposing) { const text = ci.value.trim(); if (text) this.cb.onChat(text); ci.value = ''; this.closeChat(); }
      else if (e.key === 'Escape') { ci.value = ''; this.closeChat(); }
    };
    // inventory drawer: the grip at its top edge drags it down to close
    this.bag = h('div.bag-inside', { tabIndex: -1 });
    $('inv-drawer').append(h('div.grip', { 'aria-hidden': 'true', onpointerdown: (e) => this.dragDrawer(e) }, h('span')), this.bag);
    // panels
    $('panel').onpointerdown = (e) => { if (e.target === $('panel')) this.closePanel(); };
    $('panel').addEventListener('keydown', (e) => trapTab($('panel'), e));
    for (const size of ['(max-height: 480px)', '(max-width: 700px)']) matchMedia(size).addEventListener('change', () => { if (this.panel) this.renderPanel(true); });
    $('sign-pop').onclick = () => show('sign-pop', false);
    this.renderBar();
    $('tips-ok').onclick = () => { show('tips', false); remember('cw_tips'); };
    if (!remembered('cw_known')) this.setAuthMode('register'); // a first visit
  }

  // ---------- login ----------
  setAuthMode(mode) {
    const register = mode === 'register'; this.authMode = mode;
    $('tab-login').setAttribute('aria-pressed', String(!register));
    $('tab-register').setAttribute('aria-pressed', String(register));
    show('confirm-row', register);
    $('in-pass').autocomplete = register ? 'new-password' : 'current-password';
    $('in-pass').placeholder = register ? 'At least 8 characters' : 'Protects your account';
    this.loginError('');
  }
  doLogin() {
    const name = $('in-name').value.trim(), pass = $('in-pass').value;
    if (!/^\w{2,16}$/.test(name)) { this.loginError('Names are 2–16 letters, numbers or underscores.'); $('in-name').focus(); return; }
    if (!pass) { this.loginError('Enter your password.'); $('in-pass').focus(); return; }
    if (this.authMode === 'register') {
      if (pass.length < 8) { this.loginError('Choose a password of at least 8 characters.'); $('in-pass').focus(); return; }
      if (pass !== $('in-pass2').value) { this.loginError('The passwords do not match.'); $('in-pass2').focus(); return; }
    }
    this.cb.onLogin(this.authMode, name, pass);
  }
  // busy: not an error but progress, such as "Connecting…"
  loginError(text, busy = false) {
    $('login-error').replaceChildren(...(text ? [busy ? h('div.cw-note', null, h('i.spin'), text) : note('danger', text)] : []));
    $('btn-play').disabled = busy;
    $('btn-play').textContent = this.authMode === 'register' ? 'CREATE ACCOUNT' : 'LOG IN';
  }
  showLogin() {
    closeDialogs(); this.closePanel(); this.closeDrawer();
    $('in-pass').value = ''; $('in-pass2').value = '';
    show('login-overlay', true); show('world-menu', false); show('hud', false);
  }

  // ---------- world menu ----------
  showWorldMenu(notice = '') {
    remember('cw_known');
    this.closePanel(); this.closeDrawer(); show('sign-pop', false);
    show('login-overlay', false); show('hud', false); show('world-menu', true);
    $('wm-enter').disabled = false; $('wm-enter').textContent = 'Enter World'; $('wm-input').value = '';
    this.showProfile(); this.renderWorlds(); this.worldHint(notice);
    if (!document.body.classList.contains('touch')) $('wm-input').focus();
    if (this.cb.onWorldMenu) this.cb.onWorldMenu();
  }
  get atWorldMenu() { return visible('world-menu'); }
  enterGame() { closeDialogs(); show('world-menu', false); show('login-overlay', false); show('hud', true); show('tips', !remembered('cw_tips')); if (document.activeElement) document.activeElement.blur(); }

  goWorld(text) {
    const name = worldName(text) || (this.recents.length ? '' : 'START'); if (!name) { $('wm-input').focus(); return; }
    this.addRecent(name);
    $('wm-enter').disabled = true; $('wm-enter').textContent = 'Entering…';
    this.cb.onEnterWorld(name);
  }
  // The line under the name: what will happen, or why you are back here.
  worldHint(notice = '') {
    const w = worldName($('wm-input').value);
    const known = [...this.lists.mine, ...this.lists.top].some((x) => x.name === w) || this.recents.includes(w);
    $('wm-notice').classList.toggle('told', !!notice);
    $('wm-notice').textContent = notice || (!w ? (this.recents.length ? 'Type a name. An unused name becomes your new world!' : 'New here? Press Enter World to visit START, or type a name to make your own world.') : known ? `${w} is open. Press Enter to go in.` : `If nobody uses ${w} yet, it becomes your new world!`);
  }
  loadRecents() { try { const r = JSON.parse(localStorage.getItem('cw_recent')); return Array.isArray(r) ? r.filter((w) => typeof w === 'string').slice(0, 8) : []; } catch { return []; } }
  addRecent(w) {
    this.recents = [w, ...this.recents.filter((x) => x !== w)].slice(0, 8);
    try { localStorage.setItem('cw_recent', JSON.stringify(this.recents)); } catch { /* private mode */ }
  }
  // Live lists from the server: worlds you own and busy worlds, [{ name, players }].
  setWorldLists({ mine = [], top = [], online }) {
    this.lists = { mine, top: top.length ? top : FEATURED.map((name) => ({ name })) };
    $('wm-online').textContent = online ? ` · ${online} online` : '';
    if (visible('world-menu')) this.renderWorlds();
  }
  renderWorlds() {
    const { mine, top } = this.lists, players = new Map([...mine, ...top].map((w) => [w.name, w.players]));
    const pill = (own) => ({ name, players: n }) => h('button.world' + (own ? '.own' : ''), { onclick: () => this.goWorld(name) },
      own && svg('home', 16), name, n !== undefined && h('span.players', { 'aria-label': `${n} playing` }, svg('people', 14), String(n)));
    const list = (title, worlds, own) => worlds.length ? [h('h2.cw-heading', null, title), h('div.world-list', null, worlds.map(pill(own)))] : [];
    $('wm-lists').replaceChildren(...list('My Worlds', mine, true), ...list('Top Worlds', top), ...list('Recently Visited', this.recents.map((name) => ({ name, players: players.get(name) }))));
  }

  // Called every frame: keeps the visible portrait blinking, 12 times a second.
  tick(now) {
    if (now - (this._portraitAt || 0) < 83) return;
    this._portraitAt = now;
    const canvas = this.panel === 'wardrobe' ? $('hero') : this.panel ? null : visible('world-menu') ? $('wm-portrait') : visible('hud') ? $('portrait') : null;
    if (!canvas) return;
    const facing = canvas.id === 'hero' && this.lookLeft ? -1 : 1, still = calm.matches;
    if (still && canvas.stillFor === this.profile && canvas.stillFacing === facing && canvas.scene?.width === Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1))) return;
    canvas.stillFor = still ? this.profile : null; canvas.stillFacing = facing;
    drawPortrait(canvas, this.profile, { facing, time: still ? 1 : undefined });
  }

  // ---------- state ----------
  setProfile(me) {
    this.profile = me;
    this.showProfile(); this.computeBar(); this.renderBar();
    // rebuilding a list is slow, so only do it for a change it shows
    const shown = JSON.stringify([me.gems, me.inventory, me.equipped]);
    if (shown === this._shown) return;
    this._shown = shown;
    if (this.panel) this.renderPanel(true);
    if (this.drawerOpen) this.renderDrawer();
  }
  showProfile() {
    const me = this.profile, lv = me.level || 1, gems = me.gems.toLocaleString('en');
    $('stat-gems').textContent = gems; $('btn-store').setAttribute('aria-label', `${gems} gems, open the Store`);
    $('hp-name').textContent = $('wm-name').textContent = me.name;
    $('hp-level').textContent = $('wm-level').textContent = `Lv ${lv}`;
    const from = 40 * (lv - 1) ** 2, to = 40 * lv ** 2, part = Math.max(0, Math.min(100, Math.round(((me.xp - from) / (to - from)) * 100)));
    $('hp-xpfill').style.width = part + '%'; $('hp-xp').setAttribute('aria-label', `Level ${lv}, ${part} percent to level ${lv + 1}`);
    $('wm-gems').replaceChildren(gem(26), gems);
  }
  setWorld(info) {
    this.world = info;
    $('world-name').textContent = info.name;
    $('world-icon').replaceChildren(art(info.owner ? WORLD_LOCK : MAIN_DOOR, 30));
    $('world-owner').textContent = info.owner ? (info.owner === this.profile.name ? 'Your world' : `Owned by ${info.owner}`) : 'Not claimed';
    if (info.population !== undefined) this.setPopulation(info.population);
  }
  setPopulation(n) { $('pop').replaceChildren(svg('people', 15), String(n)); $('pop').setAttribute('aria-label', `${n} here`); }

  // ---------- chat and messages ----------
  addChat({ name, text, role, owner }) {
    this.pushLine(h('div.line', null, h('b', { style: { color: owner ? '#7cfc6b' : ROLE_COLOR[role] || ROLE_COLOR.player } }, name + ': '), ...parseColors(text).map(([color, part]) => h('span', color ? { style: { color } } : null, part))));
  }
  addSystem(text) { this.pushLine(h('div.line.sys', null, text)); this.toast(text); }
  pushLine(line) { const log = $('chatlog'); log.append(line); while (log.children.length > 60) log.firstChild.remove(); log.classList.toggle('more', log.scrollHeight > log.clientHeight); log.scrollTop = log.scrollHeight; }
  toast(text, icon) {
    const all = $('toasts'), t = h('div.toast', null, icon && art(icon, 28), text);
    all.append(t); while (all.children.length > 4) all.firstChild.remove();
    setTimeout(() => t.remove(), 3200);
  }
  openChat() { $('chat').classList.add('open'); $('chatinput').focus(); }
  closeChat() { $('chat').classList.remove('open'); $('chatinput').blur(); }
  get chatOpen() { return $('chat').classList.contains('open'); }

  // ---------- quick bar: Fist, Wrench, then six places the player fills ----------
  canHold(id) { const d = getItem(id); return !!d && (['block', 'seed', 'consumable'].includes(d.kind) || d.util === 'rod'); }
  // Things you run out of leave the bar; things you get for the first time take a free place.
  computeBar() {
    const { name, inventory } = this.profile, has = (id) => inventory[id] > 0 && this.canHold(id);
    let before = this._had;
    if (this.barOwner !== name) { // just signed in
      this.barOwner = name; before = null;
      let saved = null; try { saved = JSON.parse(localStorage.getItem('cw_bar_' + name)); } catch { /* start fresh */ }
      this.bar = [FIST, WRENCH, ...Array.from({ length: SLOTS - FIXED }, (_, i) => (Array.isArray(saved) && has(saved[i]) ? saved[i] : null))];
      if (Array.isArray(saved)) before = inventory;
    }
    this.bar = this.bar.map((id, i) => (i < FIXED || has(id) ? id : null));
    for (const id of Object.keys(inventory).map(Number).sort((a, b) => a - b)) {
      const free = this.bar.indexOf(null); if (free < 0) break;
      if (has(id) && !(before && before[id] > 0) && !this.bar.includes(id)) this.bar[free] = id;
    }
    this._had = inventory;
    if (!this.bar.includes(this.selectedId)) this.selectedId = FIST;
    this.saveBar();
  }
  saveBar() {
    const own = JSON.stringify(this.bar.slice(FIXED)); if (own === this._savedBar || !this.barOwner) return;
    this._savedBar = own; try { localStorage.setItem('cw_bar_' + this.barOwner, own); } catch { /* private mode */ }
  }
  // Put an item in place i, swapping if it was elsewhere on the bar.
  setSlot(i, id) {
    const from = this.bar.indexOf(id);
    if (i < FIXED || i >= SLOTS || !this.canHold(id)) return;
    if (from >= 0) this.bar[from] = this.bar[i];
    this.bar[i] = id; this.barChanged();
  }
  takeOut(id) { this.bar = this.bar.map((x, i) => (i >= FIXED && x === id ? null : x)); this.barChanged(); }
  barChanged() {
    if (!this.bar.includes(this.selectedId)) this.selectedId = FIST;
    this.saveBar(); this.renderBar(); if (this.drawerOpen) this.renderDrawer();
  }
  // Take an item in hand, making room on the bar if it isn't there yet.
  hold(id) {
    if (!this.bar.includes(id)) {
      const free = this.bar.indexOf(null), current = this.bar.indexOf(this.selectedId);
      this.setSlot(free >= 0 ? free : current >= FIXED ? current : SLOTS - 1, id);
    }
    this.selectItem(id);
  }
  renderBar() {
    const bar = $('invbar'), ids = this.bar.join();
    if (ids !== this._barIds) { this._barIds = ids; bar.replaceChildren(...Array.from({ length: SLOTS }, (_, i) => this.barSlot(this.bar[i], i))); }
    this.bar.forEach((id, i) => { // same items as before: only counts and the selection can differ
      if (!id) return;
      const s = bar.children[i], n = this.profile.inventory[id] || 0, text = n > 9999 ? `${Math.floor(n / 1000)}k` : String(n), on = String(id === this.selectedId);
      if (s.getAttribute('aria-pressed') !== on) s.setAttribute('aria-pressed', on);
      if (i >= FIXED && s.lastChild.textContent !== text) { s.lastChild.textContent = text; s.setAttribute('aria-label', `${itemName(id)}, ${n}`); }
    });
  }
  barSlot(id, i) {
    const key = h('span.key', { 'aria-hidden': 'true' }, String(i + 1));
    if (!id) return h('button.slot.free', { title: 'Free place: pick an item from your inventory', 'aria-label': `Place ${i + 1}, free`, onclick: () => this.openDrawer() }, key);
    const lock = id === WORLD_LOCK || id === DIAMOND_LOCK;
    return h('button.slot', { title: itemName(id), 'aria-label': itemName(id), onclick: () => this.selectItem(id), ondblclick: lock ? () => this.cb.onConvert(id) : null }, art(id, 40), key, i >= FIXED && h('span.n'));
  }
  selectItem(id) { this.selectedId = id; this.renderBar(); this.flashHeld(); }
  selectSlot(i) { if (this.bar[i]) this.selectItem(this.bar[i]); }
  cycleSlot(dir) { const full = this.bar.filter(Boolean), n = full.length; this.selectItem(full[(full.indexOf(this.selectedId) + dir + n) % n]); }
  getHeld() { return this.selectedId === WRENCH || this.profile.inventory[this.selectedId] > 0 ? this.selectedId : FIST; }
  flashHeld() {
    const id = this.getHeld(), n = this.profile.inventory[id], el = $('held-name');
    el.replaceChildren(itemName(id) + (n && id !== WRENCH ? ` ×${n.toLocaleString('en')}` : ''), ...(isSeedId(id) ? [' · ', svg('clock', 16), ` grows in ${formatDuration(seedGrowSeconds(id))}`] : []));
    el.classList.add('show');
    clearTimeout(this._heldT); this._heldT = setTimeout(() => el.classList.remove('show'), 1600);
  }

  // ---------- inventory drawer ----------
  get drawerIsOpen() { return this.drawerOpen; }
  openDrawer() {
    this.drawerOpen = true; this.renderDrawer();
    const d = $('inv-drawer'); d.inert = false; d.style.transform = ''; d.classList.add('open'); this.bag.focus({ preventScroll: true });
  }
  closeDrawer() { this.drawerOpen = false; const d = $('inv-drawer'); d.classList.remove('open'); d.style.transform = ''; d.inert = true; }
  toggleDrawer() { if (this.drawerOpen) this.closeDrawer(); else this.openDrawer(); }
  renderDrawer() { renderInventory(this, this.bag); }
  dragDrawer(e) {
    const d = $('inv-drawer'), from = e.clientY; let by = 0;
    e.preventDefault(); d.style.transition = 'none';
    const move = (ev) => { by = Math.max(0, ev.clientY - from); d.style.transform = `translateY(${by}px)`; };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      d.style.transition = '';
      if (by < 6 || by > d.offsetHeight / 3) this.closeDrawer(); else d.style.transform = '';
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  askDrop(id) { dropDialog(id, this.profile.inventory[id] || 1, (n) => this.cb.onDrop(id, n)); }
  askRecycle(id) { recycleDialog(id, this.profile.inventory[id] || 1, (n) => this.cb.onRecycle(id, n)); }

  // ---------- Store / Craft / Wardrobe ----------
  get panelOpen() { return !!this.panel || dialogOpen(); }
  openPanel(type) { this.closeDrawer(); this.panel = type; show('panel', true); this.renderPanel(); $('panel').focus({ preventScroll: true }); }
  closePanel() { if (!this.panel) return; this.panel = null; show('panel', false); $('panel').replaceChildren(); }
  togglePanel(type) { if (this.panel === type) this.closePanel(); else this.openPanel(type); }
  // keepScroll: the same screen again with new numbers
  renderPanel(keepScroll) { if (!keepScroll) $('panel').replaceChildren(); renderPanel(this, $('panel')); this._portraitAt = 0; }

  // ---------- small windows ----------
  closeModal() { dismissDialog(); }
  // Escape closes the topmost thing. True if there was one.
  closeTop() {
    if (dialogOpen()) dismissDialog(); else if (this.panel) this.closePanel(); else if (this.drawerOpen) this.closeDrawer(); else return false;
    return true;
  }
  showSign(text) {
    $('sign-pop').textContent = text; show('sign-pop', true);
    clearTimeout(this._signT); this._signT = setTimeout(() => show('sign-pop', false), 4500);
  }
  openDoorConfig(kind, data, cb) { doorDialog(kind, data, cb); }
  openSignConfig(text, cb) { signDialog(text, cb); }
  openPasswordChange() { this._password = passwordDialog((old, next) => this.cb.onPassword(old, next)); }
  passwordResult(res) { if (this._password) this._password.result(res); if (res.ok) this.toast(res.text); }
  // { id: the pack, items: [[item id, count], …], gems }
  showPack(got) {
    const what = got.gems ? `${got.gems} gems` : got.items.map(([id, n]) => (n > 1 ? `${n}× ` : '') + itemName(id)).join(', ');
    this.pushLine(h('div.line.sys', null, `${itemName(got.id)}: ${what}!`));
    packDialog(got, (id) => { if (!Object.values(this.profile.equipped).includes(id)) this.cb.onEquip(id); });
  }
  // Other features put their own buttons at the top of the game menu.
  // icon: an item id or an image address.
  addMenuButton(b) { this.menuButtons = [...this.menuButtons.filter((x) => x.id !== b.id), b]; }
  openMenu() {
    const inWorld = visible('hud');
    menuDialog({ spawn: inWorld && this.cb.onSpawn, password: () => this.openPasswordChange(), logout: this.cb.onLogout, leave: inWorld && this.cb.onExit }, this.menuButtons);
  }

  // ---------- connection ----------
  // kind: 'lost' | 'full' | 'kicked' | 'elsewhere'. options: { attempt, world, text }
  showConnection(kind, options = {}) {
    if (kind !== 'lost' || !this._lost) {
      const d = connectionDialog(kind, { inWorld: visible('hud'), ...options }, (action) => this.cb.onConnection(action, kind, options));
      if (kind === 'lost') this._lost = d;
    }
    if (kind === 'lost') this._lost.attempt(options.attempt);
  }
  hideConnection() { if (this._lost) this._lost.close(); this._lost = null; }
}
