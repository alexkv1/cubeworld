// HUD controller: login, the World Menu, everything on screen inside a world
// (player and world cards, gems, chat, quick bar) and opening the big screens
// (panels.js) and small windows (dialogs.js). Talks to the game through `cb`.
import { h, svg, art, gem, note, dialogOpen, dismissDialog, closeDialogs, trapTab } from '/js/kit.js';
import { drawPortrait } from '/js/portrait.js';
import { calm } from '/js/settings.js';
import { renderInventory, renderPanel, WRENCH } from '/js/panels.js';
import { dropDialog, recycleDialog, packDialog, signDialog, doorDialog, passwordDialog, menuDialog, connectionDialog } from '/js/dialogs.js';
import { getItem, itemName, isSeedId, seedGrowSeconds, formatDuration, FIST, WORLD_LOCK, DIAMOND_LOCK } from '/shared/items.js';
import { MAIN_DOOR } from '/shared/blocks.js';

const ROLE_COLOR = { player: '#eef5ff', mod: '#c77dff', admin: '#ff9f43' };
const FEATURED = ['START', 'BUILD', 'SHOP', 'PARKOUR', 'HOME', 'TRADE'];
const FISHING_ROD = 510;
const $ = (id) => document.getElementById(id);
const show = (id, on) => $(id).classList.toggle('hidden', !on);
const visible = (id) => !$(id).classList.contains('hidden');
const worldName = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

export class HUD {
  constructor(cb) {
    this.cb = cb;
    this.profile = { name: '', role: 'player', gems: 0, xp: 0, level: 1, inventory: {}, equipped: {} };
    this.world = { name: '', owner: null };
    this.bar = []; this.selectedId = FIST;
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
    for (const b of document.querySelectorAll('#bottombar [data-panel]')) button(b, art(b.dataset.panel === 'craft' ? WRENCH : 601, 42), () => this.togglePanel(b.dataset.panel));
    for (const b of document.querySelectorAll('#touch [data-icon]')) b.append(svg(b.dataset.icon, b.classList.contains('small') ? 22 : 30));
    $('btn-punch').append(art(FIST, 46));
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
    this.computeBar(); this.renderBar();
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
    this.closePanel(); this.closeDrawer(); show('sign-pop', false);
    show('login-overlay', false); show('hud', false); show('world-menu', true);
    $('wm-enter').disabled = false; $('wm-enter').textContent = 'Enter World'; $('wm-input').value = '';
    this.showProfile(); this.renderWorlds(); this.worldHint(notice);
    if (!document.body.classList.contains('touch')) $('wm-input').focus();
    if (this.cb.onWorldMenu) this.cb.onWorldMenu();
  }
  get atWorldMenu() { return visible('world-menu'); }
  enterGame() { closeDialogs(); show('world-menu', false); show('login-overlay', false); show('hud', true); if (document.activeElement) document.activeElement.blur(); }

  goWorld(text) {
    const name = worldName(text); if (!name) { $('wm-input').focus(); return; }
    this.addRecent(name);
    $('wm-enter').disabled = true; $('wm-enter').textContent = 'Entering…';
    this.cb.onEnterWorld(name);
  }
  // The line under the name: what will happen, or why you are back here.
  worldHint(notice = '') {
    const w = worldName($('wm-input').value);
    const known = [...this.lists.mine, ...this.lists.top].some((x) => x.name === w) || this.recents.includes(w);
    $('wm-notice').classList.toggle('told', !!notice);
    $('wm-notice').textContent = notice || (!w ? 'Type a name. An unused name becomes your new world!' : known ? `${w} is open. Press Enter to go in.` : `If nobody uses ${w} yet, it becomes your new world!`);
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
    this.pushLine(h('div.line', null, h('b', { style: { color: owner ? '#7cfc6b' : ROLE_COLOR[role] || ROLE_COLOR.player } }, name + ': '), text));
  }
  addSystem(text) { this.pushLine(h('div.line.sys', null, text)); this.toast(text); }
  pushLine(line) { const log = $('chatlog'); log.append(line); while (log.children.length > 60) log.firstChild.remove(); log.scrollTop = log.scrollHeight; }
  toast(text, icon) {
    const all = $('toasts'), t = h('div.toast', null, icon && art(icon, 28), text);
    all.append(t); while (all.children.length > 4) all.firstChild.remove();
    setTimeout(() => t.remove(), 3200);
  }
  openChat() { $('chat').classList.add('open'); $('chatinput').focus(); }
  closeChat() { $('chat').classList.remove('open'); $('chatinput').blur(); }
  get chatOpen() { return $('chat').classList.contains('open'); }

  // ---------- quick bar: Fist, Wrench, then what you can use on the world ----------
  canHold(id) { const d = getItem(id); return !!d && (['block', 'seed', 'consumable', 'bait'].includes(d.kind) || id === FISHING_ROD); }
  computeBar() {
    const mine = Object.keys(this.profile.inventory).map(Number).filter((id) => this.profile.inventory[id] > 0 && this.canHold(id)).sort((a, b) => a - b);
    this.bar = [FIST, WRENCH, ...mine];
    if (!this.bar.includes(this.selectedId)) this.selectedId = FIST;
  }
  renderBar() {
    const bar = $('invbar'), ids = this.bar.join();
    if (ids !== this._barIds) { this._barIds = ids; bar.replaceChildren(...this.bar.map((id, i) => this.barSlot(id, i))); }
    this.bar.forEach((id, i) => { // same items as before: only counts and the selection can differ
      const s = bar.children[i], n = String(this.profile.inventory[id] || 0), on = id === this.selectedId;
      if (s.getAttribute('aria-pressed') !== String(on)) s.setAttribute('aria-pressed', String(on));
      if (i > 1 && s.lastChild.textContent !== n) { s.lastChild.textContent = n; s.setAttribute('aria-label', `${itemName(id)}, ${n}`); }
    });
  }
  barSlot(id, i) {
    const lock = id === WORLD_LOCK || id === DIAMOND_LOCK;
    return h('button.slot', { title: itemName(id), 'aria-label': itemName(id), onclick: () => this.selectItem(id), ondblclick: lock ? () => this.cb.onConvert(id) : null },
      art(id, 40), i < 10 && h('span.key', { 'aria-hidden': 'true' }, String((i + 1) % 10)), i > 1 && h('span.n'));
  }
  selectItem(id) {
    this.selectedId = id; this.renderBar(); this.flashHeld();
    // scrolls the bar only; scrollIntoView could move the page
    const bar = $('invbar'), s = bar.children[this.bar.indexOf(id)];
    if (s) bar.scrollTo({ left: s.offsetLeft - (bar.clientWidth - s.offsetWidth) / 2, behavior: calm.matches ? 'auto' : 'smooth' });
  }
  selectSlot(i) { if (this.bar[i] !== undefined) this.selectItem(this.bar[i]); }
  cycleSlot(dir) { const n = this.bar.length; this.selectItem(this.bar[(this.bar.indexOf(this.selectedId) + dir + n) % n]); }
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
  // icon: an item id, or the name of a line icon in kit.js.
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
