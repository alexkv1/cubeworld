// HUD controller: login, the World Menu, everything on screen inside a world
// (player and world cards, gems, chat, quick bar) and opening the big screens
// (panels.js) and small windows (dialogs.js). Talks to the game through `cb`.
import { h, svg, art, craftArt, gem, note, dialogOpen, dismissDialog, closeDialogs, trapTab } from '/js/kit.js';
import { drawPortrait } from '/js/portrait.js';
import { calm, settings, changeSettings } from '/js/settings.js';
import { play } from '/js/sound.js';
import { screenChoice } from '/js/fullscreen.js';
import { Tips, showGoal, unfoldGoal, showWaiting, hideWaiting, showGoing, hideGoing, showFresh, showSave, hideFresh, showWay } from '/js/welcome.js';
import { isGuest } from '/shared/guests.js';
import { wayOut } from '/shared/goals.js';
import { renderInventory, renderPanel, WRENCH } from '/js/panels.js';
import { dropDialog, recycleDialog, packDialog, passwordDialog, claimDialog, leaveGuestDialog, menuDialog, controlsDialog, connectionDialog } from '/js/dialogs.js';
import { getItem, itemName, isSeedId, seedGrowSeconds, formatDuration, FIST, SHOP, WORLD_LOCK, DIAMOND_LOCK } from '/shared/items.js';
import { MAIN_DOOR } from '/shared/blocks.js';
import { parseColors } from '/shared/colors.js';
import { iconURL } from '/js/dialog.js';
import { TIERS, tierAt } from '/shared/wild.js';
import { drawWildScene } from '/js/wildscene.js';

const ROLE_COLOR = { player: '#eef5ff', mod: '#c77dff', admin: '#ff9f43' };
const OPEN = 'OPENWORLD'; // the endless world that everyone shares
const titleOf = (world) => (world === OPEN ? 'The Wilderness' : world);
const FEATURED = ['BUILD', 'SHOP', 'PARKOUR', 'HOME', 'TRADE'];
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
    this.grown = new Set(); // the seed book: blocks whose tree you have harvested
    this.panel = null; this.shopCat = 'blocks'; this.shopSel = null; this.shopQty = 1; this.craftTab = 'craft'; this.takeGroup = 'all'; this.takeSel = null; this.takeQty = 1; this.takeFind = ''; this.wearSlot = 'all'; this.lookLeft = false;
    this.authMode = 'login';
    this.wallMode = false; // touch only: place and break the background, like holding Shift
    this.menuButtons = [];
    this.lists = { mine: [], top: FEATURED.map((name) => ({ name })) };
    this.recents = this.loadRecents();
    this.tips = new Tips(() => this.bar, () => { remember('cw_tips'); this.showGoal(); });
    this.toasts = []; // waiting to be shown
    this.checked = {}; // world name -> true if nobody has used it
    this.wire();
  }

  wire() {
    // title and login
    const sound = this.showMuted = () => { $('title-sound').replaceChildren(svg(settings.muted ? 'mute' : 'sound')); $('title-sound').setAttribute('aria-pressed', String(!settings.muted)); };
    $('title-sound').onclick = () => { changeSettings({ muted: !settings.muted }); sound(); play('item'); }; sound();
    $('title-play').onclick = () => this.cb.onGuest(); $('title-login').onclick = () => this.showLogin('login');
    $('login-back').append(svg('back')); $('login-back').onclick = () => this.showTitle();
    $('tab-login').onclick = () => this.setAuthMode('login');
    $('tab-register').onclick = () => this.setAuthMode('register');
    $('login-form').onsubmit = (e) => { e.preventDefault(); this.doLogin(); };
    // world menu
    $('wm-menu').append(svg('menu')); $('wm-menu').onclick = () => this.openMenu();
    $('wm-logout').append(svg('logout')); $('wm-logout').onclick = () => this.cb.onLogout();
    $('wm-claim').onclick = $('btn-save').onclick = () => this.openClaim();
    $('wm-form').onsubmit = (e) => { e.preventDefault(); this.goWorld($('wm-input').value); };
    $('wm-input').oninput = () => { this.askWorld(); this.worldHint(); };
    $('wm-go').onclick = () => this.goWild(); $('wm-spawn').onclick = () => this.goWild(true);
    addEventListener('resize', () => { if (this.atWorldMenu) this.drawScene(); });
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
    $('chat-close').append(svg('close')); $('chat-close').onpointerdown = (e) => { e.preventDefault(); ci.value = ''; this.closeChat(); };
    // inventory drawer: the grip at its top edge drags it down to close
    this.bag = h('div.bag-inside', { tabIndex: -1 });
    $('inv-drawer').append(h('div.grip', { 'aria-hidden': 'true', onpointerdown: (e) => this.dragDrawer(e) }, h('span')), this.bag);
    // panels
    $('panel').onpointerdown = (e) => { if (e.target === $('panel')) this.closePanel(); };
    for (const id of ['panel', 'inv-drawer']) $(id).addEventListener('keydown', (e) => trapTab($(id), e));
    for (const size of ['(max-height: 480px)', '(max-width: 700px)']) matchMedia(size).addEventListener('change', () => { if (this.panel) this.renderPanel(true); });
    $('sign-close').append(svg('close')); $('sign-pop').onclick = () => this.hideSign();
    this.renderBar();
    this.setAuthMode('register');
  }

  // ---------- login ----------
  setAuthMode(mode) {
    const register = mode === 'register'; this.authMode = mode;
    $('tab-login').setAttribute('aria-pressed', String(!register));
    $('tab-register').setAttribute('aria-pressed', String(register));
    show('confirm-row', register);
    $('login-head').textContent = register ? 'Make your player' : 'Welcome back!';
    $('in-pass').autocomplete = register ? 'new-password' : 'current-password';
    $('in-pass').placeholder = register ? 'At least 8 characters' : 'Your password';
    this.loginError('');
  }
  doLogin() {
    const name = $('in-name').value.trim(), pass = $('in-pass').value;
    if (!/^\w{2,16}$/.test(name)) { this.loginError('Pick a name with 2 to 16 letters, numbers or _.'); $('in-name').focus(); return; }
    if (!pass) { this.loginError('Enter your password.'); $('in-pass').focus(); return; }
    if (this.authMode === 'register') {
      if (pass.length < 8) { this.loginError('Use at least 8 characters for your password.'); $('in-pass').focus(); return; }
      if (pass !== $('in-pass2').value) { this.loginError('The two passwords are different.'); $('in-pass2').focus(); return; }
    }
    this.cb.onLogin(this.authMode, name, pass);
  }
  // busy: not an error but progress, such as "Connecting…"
  loginError(text, busy = false) {
    $('login-error').replaceChildren(...(text ? [busy ? h('div.cw-note', null, h('i.spin'), text) : note('danger', text)] : []));
    $('btn-play').disabled = busy;
    $('btn-play').textContent = this.authMode === 'register' ? 'CREATE ACCOUNT' : 'LOG IN';
  }
  // The screens outside a world: only one shows at a time.
  only(id) { for (const other of ['title', 'waiting', 'login-overlay', 'world-menu', 'hud']) show(other, other === id); if (id !== 'hud') { hideGoing(); this.hideSign(); } }
  clearToasts() { this.toasts = []; $('toasts').replaceChildren(); } // old news must not cover the window that opens; the chat keeps it
  leaveScreens() { this.clearToasts(); closeDialogs(); this.closePanel(); this.closeDrawer(); }
  showTitle() { this.leaveScreens(); this.titleTold(''); this.only('title'); }
  // busy: a guest is on the way in
  titleTold(text, busy = false) {
    $('title-told').replaceChildren(...(text ? [note('danger', text)] : []));
    $('title-play').disabled = busy; $('title-play').textContent = busy ? 'STARTING…' : 'PLAY';
  }
  showLogin(mode = remembered('cw_known') ? 'login' : 'register') {
    this.leaveScreens(); this.setAuthMode(mode);
    $('in-pass').value = ''; $('in-pass2').value = '';
    this.only('login-overlay');
    if (!document.body.classList.contains('touch')) $('in-name').focus();
  }
  // Signing in by itself. kind: 'signin' | 'lost'
  showWaiting(kind, name) {
    this.only('waiting');
    showWaiting(kind, name, { retry: () => this.cb.onRetry(), other: () => this.cb.onLogout(() => this.showLogin('login')) });
  }

  // ---------- world menu ----------
  showWorldMenu(notice = '') {
    if (!this.guest) remember('cw_known');
    this.leaveScreens(); this.only('world-menu');
    $('wm-input').value = '';
    this.showProfile(); this.renderWorlds(); this.worldHint();
    show('wm-told', !!notice); $('wm-told').textContent = notice;
    $('wm-go').focus({ preventScroll: true });
    if (this.cb.onWorldMenu) this.cb.onWorldMenu();
  }
  get atWorldMenu() { return visible('world-menu'); }
  // fresh: nobody has ever used this world
  enterGame(fresh) {
    closeDialogs(); this.hideSign(); this.only('hud'); hideGoing(); hideFresh();
    if (!remembered('cw_tips') && !this.tips.on) this.tips.start();
    this.showGoal();
    this.askedSave = false;
    if (fresh && !this.tips.on) showFresh(this.world.name, this.profile.inventory[WORLD_LOCK] > 0, () => this.getLock());
    if (document.activeElement) document.activeElement.blur();
  }
  getLock() {
    if (this.profile.inventory[WORLD_LOCK] > 0) { this.hold(WORLD_LOCK); return; }
    this.shopCat = SHOP.find((s) => s.id === WORLD_LOCK).cat; this.shopSel = WORLD_LOCK; this.shopQty = 1; this.openPanel('shop');
  }

  drawScene() { drawWildScene($('wm-scene'), $('wm-spawn').parentElement.offsetHeight); }
  // The wilderness: back to where you were, or to its spawn point.
  goWild(spawn = false) {
    this.leaveScreens(); show('world-menu', false); showGoing(titleOf(OPEN), true);
    this.cb.onEnterWorld(OPEN, spawn);
  }
  goWorld(text) {
    const name = worldName(text); if (!name) { this.worldHint(true); $('wm-input').focus(); return; }
    if (name === OPEN || name === 'WILDERNESS') { this.goWild(); return; }
    this.addRecent(name);
    this.leaveScreens(); show('world-menu', false); showGoing(name);
    this.cb.onEnterWorld(name);
  }
  // The line under the name: what will happen.
  worldHint(asked = false) {
    const w = worldName($('wm-input').value), fresh = this.checked[w];
    const known = [...this.lists.mine, ...this.lists.top].some((x) => x.name === w) || this.recents.includes(w);
    $('wm-notice').textContent = !w ? asked ? 'Type a world name first, or pick one below.' : 'A name nobody uses becomes your new world!'
      : known || fresh === false ? `${w} is open. Go on in!` : fresh ? `${w} is unused. It becomes your new world!` : `Press Enter to go to ${w}.`;
    $('wm-enter').textContent = w && fresh && !known ? 'Create World' : 'Enter World';
  }
  // Ask the server, once the player stops typing, whether the name is taken.
  askWorld() {
    clearTimeout(this._askT); const w = worldName($('wm-input').value);
    if (w) this._askT = setTimeout(() => this.cb.onCheckWorld(w), 300);
  }
  worldChecked({ name, fresh }) { this.checked = { [name]: fresh }; if (visible('world-menu')) this.worldHint(); }
  loadRecents() { try { const r = JSON.parse(localStorage.getItem('cw_recent')); return Array.isArray(r) ? r.filter((w) => typeof w === 'string').slice(0, 8) : []; } catch { return []; } }
  addRecent(w) {
    this.recents = [w, ...this.recents.filter((x) => x !== w)].slice(0, 8);
    try { localStorage.setItem('cw_recent', JSON.stringify(this.recents)); } catch { /* private mode */ }
  }
  // Live lists from the server: worlds you own and busy worlds, [{ name, players }].
  setWorldLists({ mine = [], top = [], best = null, liked = [], online, open = 0, resume = false }) {
    this.wild = { players: open, saved: resume }; // resume: you have a place to go back to
    this.best = best; this.liked = liked;
    this.lists = { mine, top: top.length ? top : FEATURED.map((name) => ({ name })) };
    $('wm-online').textContent = online ? ` · ${online} online` : '';
    if (visible('world-menu')) this.renderWorlds();
  }
  renderWorlds() {
    const { players: here = 0, saved } = this.wild || {};
    $('wm-wild-text').textContent = (saved ? 'Continue where you left off, or respawn at the start.' : 'One endless world for everyone. Dig for ores, build a base and lock it.') + (here ? ` ${here} playing now.` : '');
    $('wm-go').textContent = saved ? 'Continue' : 'Play'; show('wm-spawn', !!saved); this.drawScene(); // the words may take more room now
    const { mine, top } = this.lists, players = new Map([...mine, ...top].map((w) => [w.name, w.players]));
    const pill = (own) => ({ name, players: n }) => h('button.world' + (own ? '.own' : ''), { onclick: () => this.goWorld(name) },
      own && svg('home', 16), name, n !== undefined && h('span.players', { 'aria-label': `${n} playing` }, svg('people', 14), String(n)));
    const list = (title, worlds) => worlds.length ? [h('h3', null, title), h('div.world-list', null, worlds.map(pill(false)))] : [];
    $('wm-mine').replaceChildren(...mine.map(pill(true)), h('button.world.new', { onclick: () => this.newWorld() }, svg('plus', 16), 'New world'));
    const recent = this.recents.filter((name) => name !== OPEN && !mine.some((w) => w.name === name)).map((name) => ({ name, players: players.get(name) }));
    const { best, liked = [] } = this, likes = (n) => h('span.players', { 'aria-label': `${n} likes` }, svg('heart', 14), String(n));
    const award = best && h('button.best', { onclick: () => this.goWorld(best.name) }, h('img', { src: iconURL('trophy', 40), alt: '', width: 40, height: 40 }), h('span.what', null, h('small', null, 'World of the Day'), h('b', null, best.name), h('small', null, `by ${best.owner}`)), likes(best.likes));
    const loved = liked.length ? [h('h3', null, 'Most liked'), h('div.world-list', null, liked.map((w) => h('button.world', { onclick: () => this.goWorld(w.name) }, w.name, likes(w.likes))))] : [];
    $('wm-lists').replaceChildren(...(best ? [award] : []), ...loved, ...list(top.some((w) => w.players) ? 'Busy now' : 'Or try one of these', top.filter((w) => !mine.some((m) => m.name === w.name))), ...list('Recently visited', recent));
  }

  newWorld() {
    $('wm-input').value = ''; $('wm-notice').textContent = 'Type a name nobody uses yet. The world is yours once you place a World Lock.'; $('wm-input').focus();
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
    const { name, level } = this.profile; this.profile = me;
    if (this.guest && name === me.name && me.level > level && me.level >= 3) this.suggestSave();
    this.showProfile(); this.computeBar(); this.renderBar();
    // rebuilding a list is slow, so only do it for a change it shows
    const shown = JSON.stringify([me.gems, me.inventory, me.equipped]);
    if (shown === this._shown) return;
    this._shown = shown;
    if (this.panel) this.renderPanel(true);
    if (this.drawerOpen) this.renderDrawer();
  }
  // The current goal of a new player, { at, have }, or null. It waits for the
  // tips, and only shows in the wilderness, where all of it can be done.
  setGoal(goal) {
    const was = this.goal; this.goal = goal;
    if (was && was.at < 3 && goal && goal.at >= 3 && this.tips.on) this.tips.stop(); // who has made a pickaxe knows the basics: the goals take over
    else this.showGoal();
  }
  showGoal() { showGoal(settings.goals && this.goal && !this.tips.on && this.world.open ? this.goal : null, (panel) => { if (panel === 'account') { this.openClaim('lock a place of your own'); return; } if (panel === 'shop') this.shopCat = 'world'; this.openPanel(panel); }, () => this.closeGoals(), this.guest); }
  // Closed for good, on this device. The menu opens them again.
  closeGoals() { changeSettings({ goals: false }); this.showGoal(); this.toast('Goals closed. Find them again in the menu.'); }
  openGoals() { changeSettings({ goals: true }); unfoldGoal(this.goal); this.showGoal(); }
  // Every frame: is the player out of the area nobody can change?
  walked(x, y, safe) { const way = wayOut(safe, x, y); showWay({ ...way, wild: !!safe }); this.tips.walked(x, way.left); }
  // While hurt, the level bar in the player card shows health instead.
  showHealth(hp, max) {
    if (hp === this._hp && max === this._maxHp) return;
    const was = this.unwell; this._hp = hp; this._maxHp = max; this.unwell = hp < max;
    const bar = $('hp-xp'); bar.classList.toggle('hurt', hp < max); bar.classList.toggle('low', hp <= max * 0.3);
    if (hp < max) { $('hp-xpfill').style.width = Math.max(0, hp / max * 100) + '%'; $('hp-level').textContent = `♥ ${Math.max(0, hp)}`; bar.setAttribute('aria-label', `${hp} health of ${max}`); } else if (was) this.showLevel();
  }
  showLevel() {
    if (this.unwell) return;
    const me = this.profile, lv = me.level || 1, from = 40 * (lv - 1) ** 2, to = 40 * lv ** 2, part = Math.max(0, Math.min(100, Math.round(((me.xp - from) / (to - from)) * 100)));
    $('hp-level').textContent = `Lv ${lv}`; $('hp-xpfill').style.width = part + '%'; $('hp-xp').setAttribute('aria-label', `Level ${lv}, ${part} percent to level ${lv + 1}`);
  }
  showProfile() {
    const me = this.profile, lv = me.level || 1, gems = me.gems.toLocaleString('en');
    this.rollGems(me.gems); $('btn-store').setAttribute('aria-label', `${gems} gems, open the Store`);
    $('hp-name').textContent = $('wm-name').textContent = me.name;
    $('wm-level').textContent = `Lv ${lv}`; this.showLevel();
    show('wm-save', this.guest); show('btn-save', this.guest);
    $('wm-gems').replaceChildren(gem(26), gems);
  }
  // The number of gems counts up or down to what it is now.
  rollGems(to) {
    const from = this._gems ?? to, el = $('stat-gems'), start = performance.now(), run = (this._gemRun = (this._gemRun || 0) + 1);
    if (from === to || calm.matches || !visible('hud')) { this._gems = to; el.textContent = to.toLocaleString('en'); return; }
    const icon = $('btn-store').querySelector('img'); if (to > from && icon.animate) icon.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.4) rotate(-8deg)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
    const step = (now) => { if (run !== this._gemRun) return; const k = Math.min(1, Math.max(0, (now - start) / 450)); this._gems = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); el.textContent = this._gems.toLocaleString('en'); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  // n: how many like this world, or null where nobody can. mine: so do you.
  setLikes({ n = null, mine = false, own = false }) {
    const b = $('btn-like'); show('btn-like', n !== null); if (n === null) return;
    b.className = mine ? 'mine' : ''; b.replaceChildren(svg('heart', 18), String(n)); b.title = own ? 'Likes from visitors' : mine ? 'You like this world' : 'Like this world';
    b.setAttribute('aria-label', `${b.title}, ${n} so far`); b.onclick = () => { b.blur(); this.cb.onLike(); };
  }
  setWorld(info) {
    this.world = info;
    $('world-name').textContent = titleOf(info.name); this._distance = null;
    $('world-icon').replaceChildren(art(info.owner ? WORLD_LOCK : info.open ? 1 : MAIN_DOOR, 30));
    $('world-owner').textContent = info.owner ? (info.owner === this.profile.name ? 'Your world' : `Owned by ${info.owner}`) : info.fresh ? 'Nobody owns this yet' : info.open ? 'Everyone’s world' : 'Anyone can build';
    if (info.owner) hideFresh(); else show('btn-like', false);
    if (info.population !== undefined) this.setPopulation(info.population);
  }
  // The Open World: how far the Main Door is, in blocks.
  showDistance(x) {
    const n = Math.round(x); if (n === this._distance) return;
    const tier = tierAt(n);
    if (this._distance !== null && tier !== this._tier) this.toast(tier > this._tier ? `You’ve reached the ${TIERS[tier].name}. Richer ground, tougher monsters.` : `Back in the ${TIERS[tier].name}.`);
    this._distance = n; this._tier = tier;
    $('world-owner').textContent = Math.abs(n) < 5 ? 'At the Main Door' : `${TIERS[tier].name}, ${Math.abs(n).toLocaleString('en')} ${n < 0 ? 'left' : 'right'}`;
  }
  setPopulation(n) { $('pop').replaceChildren(svg('people', 15), String(n)); $('pop').setAttribute('aria-label', `${n} here`); }

  // ---------- chat and messages ----------
  addChat({ name, text, role, owner }) {
    this.pushLine(h('div.line', null, h('b', { style: { color: owner ? '#7cfc6b' : ROLE_COLOR[role] || ROLE_COLOR.player } }, name + ': '), ...parseColors(text).map(([color, part]) => h('span', color ? { style: { color } } : null, part))));
  }
  addSystem(text) { this.pushLine(h('div.line.sys', null, text)); this.toast(text); }
  // On a phone a line goes after a while, unless the chat is open; the button marks what you missed.
  pushLine(line) { const log = $('chatlog'); setTimeout(() => line.classList.add('old'), 9000); if (!this.chatOpen && !line.classList.contains('sys')) $('btn-chat').classList.add('unread'); log.append(line); while (log.children.length > 60) log.firstChild.remove(); log.classList.toggle('more', log.scrollHeight > log.clientHeight); log.scrollTop = log.scrollHeight; }
  // Messages wait their turn, so they never pile up over the player.
  // now: this one can't wait, so it takes the place of an older one.
  toast(text, icon, now = false) {
    if (now) { this.toasts.unshift({ text, icon }); $('toasts').firstChild?.remove(); this.nextToast(); return; }
    if (this.toasts.some((t) => t.text === text)) return;
    this.toasts.push({ text, icon }); if (this.toasts.length > 6) this.toasts.shift(); this.nextToast();
  }
  nextToast() {
    const all = $('toasts'), room = this.tips.on || innerHeight < 480 ? 1 : innerWidth < 700 ? 2 : 3;
    while (this.toasts.length && all.children.length < room) {
      const { text, icon } = this.toasts.shift(), t = h('div.toast', null, icon && art(icon, 28), h('span', null, text)); all.append(t);
      setTimeout(() => t.classList.add('leaving'), Math.min(6000, 2600 + text.length * 22) / (this.toasts.length > 2 ? 2 : 1));
      setTimeout(() => { t.remove(); this.nextToast(); }, Math.min(6000, 2600 + text.length * 22) / (this.toasts.length > 2 ? 2 : 1) + 220);
    }
  }
  levelUp(level) {
    const banner = h('div.level-up', { role: 'status' }, h('span', null, 'Level up!'), h('b', null, String(level))); $('hud').querySelector('.level-up')?.remove(); $('hud').append(banner); setTimeout(() => banner.remove(), 2600);
  }
  openChat() { $('btn-chat').classList.remove('unread'); if (document.body.classList.contains('touch')) $('chatinput').placeholder = 'Say something'; $('chat').classList.add('open'); $('chatinput').focus(); }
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
    const bar = $('invbar'), ids = this.bar.join() + '/' + this.tool;
    if (ids !== this._barIds) { this._barIds = ids; bar.replaceChildren(...Array.from({ length: SLOTS }, (_, i) => this.barSlot(this.bar[i], i))); }
    this.showHeld();
    this.bar.forEach((id, i) => { // same items as before: only counts and the selection can differ
      if (!id) return;
      const s = bar.children[i], n = this.profile.inventory[id] || 0, text = n > 9999 ? `${Math.floor(n / 1000)}k` : String(n), on = String(id === this.selectedId);
      if (s.getAttribute('aria-pressed') !== on) s.setAttribute('aria-pressed', on);
      if (i >= FIXED && s.lastChild.textContent !== text) { s.lastChild.textContent = text; s.setAttribute('aria-label', `${itemName(id)}, ${n}`); }
    });
  }
  get tool() { return this.profile.equipped.tool || FIST; } // what the first place breaks blocks with
  barSlot(id, i) {
    const key = h('span.key', { 'aria-hidden': 'true' }, String(i + 1));
    if (!id) return h('button.slot.free', { title: 'Free place: pick an item from your inventory', 'aria-label': `Place ${i + 1}, free`, onclick: () => this.openDrawer() }, key);
    const lock = id === WORLD_LOCK || id === DIAMOND_LOCK;
    return h('button.slot', { title: itemName(id === FIST ? this.tool : id), 'aria-label': itemName(id === FIST ? this.tool : id), onclick: () => this.selectItem(id), ondblclick: lock ? () => this.cb.onConvert(id) : null }, art(id === FIST ? this.tool : id, 40), key, i >= FIXED && h('span.n'));
  }
  selectItem(id) { this.selectedId = id; this.renderBar(); this.peekHeld(); }
  selectSlot(i) { if (this.bar[i]) this.selectItem(this.bar[i]); }
  cycleSlot(dir) { const full = this.bar.filter(Boolean), n = full.length; this.selectItem(full[(full.indexOf(this.selectedId) + dir + n) % n]); }
  getHeld() { return this.selectedId === WRENCH || this.profile.inventory[this.selectedId] > 0 ? this.selectedId : FIST; }
  // Pointing at a machine: say how to open it.
  aimAt(id) { if (id !== this._aimed) { this._aimed = id; this.showHeld(); } }
  // The line above the hotbar names what is in hand.
  showHeld() {
    const id = this.getHeld(), n = this.profile.inventory[id], what = id === FIST ? (this._aimed ? `${itemName(this._aimed)} · use the Wrench to open it` : `${itemName(this.tool)} · hold to break`) : id === WRENCH ? this._aimed ? `Wrench · click to open the ${itemName(this._aimed)}` : 'Wrench · sets up what you click' : `${itemName(id)} ×${n.toLocaleString('en')}`;
    if (what === this._held) return;
    const which = `${id}/${this._aimed}`; if (which !== this._which) { this._which = which; this.peekHeld(); } // not for each block you place
    this._held = what; $('held-name').replaceChildren(what, ...(isSeedId(id) ? [' · ', svg('clock', 16), ` grows in ${formatDuration(seedGrowSeconds(id))}`] : []));
  }

  // The Down button is only there when there is a platform to drop through.
  showDrop(on) { if (on !== this._drop) { this._drop = on; document.querySelector('#touch [data-key="KeyS"]').classList.toggle('hidden', !on); } }
  // It names it for a moment, and then leaves the view free.
  peekHeld() { const el = $('held-name'); el.classList.remove('quiet'); clearTimeout(this._quiet); this._quiet = setTimeout(() => el.classList.add('quiet'), 2800); }

  // ---------- inventory drawer ----------
  get drawerIsOpen() { return this.drawerOpen; }
  openDrawer() { this.clearToasts();
    this.tips.did('slots');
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
  openPanel(type) { this.clearToasts(); this.closeDrawer(); const fresh = !this.panel; this.panel = type; show('panel', true); this.renderPanel(); if (fresh) { $('panel').classList.add('opening'); setTimeout(() => $('panel').classList.remove('opening'), 260); } $('panel').focus({ preventScroll: true }); }
  closePanel() { if (!this.panel) return; this.panel = null; show('panel', false); $('panel').replaceChildren(); }
  togglePanel(type) { if (this.panel === type) this.closePanel(); else this.openPanel(type); }
  // keepScroll: the same screen again with new numbers
  renderPanel(keepScroll) { if (!keepScroll) $('panel').replaceChildren(); renderPanel(this, $('panel')); this._portraitAt = 0; }

  // ---------- small windows ----------
  closeModal() { dismissDialog(); }
  // Escape closes the topmost thing. True if there was one.
  closeTop() {
    if (dialogOpen()) dismissDialog(); else if (this.panel) this.closePanel(); else if (this.drawerOpen) this.closeDrawer(); else if (this.signOpen) this.hideSign(); else return false;
    return true;
  }
  showSign(text) {
    $('sign-text').textContent = text; show('sign-pop', true);
  }
  hideSign() { show('sign-pop', false); }
  get signOpen() { return visible('sign-pop'); }
  toggleMute() { changeSettings({ muted: !settings.muted }); this.showMuted(); this.toast(settings.muted ? 'Sound is off. Press M to turn it on.' : 'Sound is on.'); }
  // ---------- guests ----------
  get guest() { return isGuest(this.profile.name); }
  openClaim(why = '') {
    if (!this.guest || this._claim?.el.isConnected) return;
    this.clearToasts(); this.closeDrawer(); hideFresh();
    this._claim = claimDialog(why, this.profile, { onSave: (name, password) => this.cb.onClaim(name, password), onLogin: () => this.cb.onLogout(() => this.showLogin('login')) });
  }
  claimResult(res) {
    if (this._claim) this._claim.result(res);
    if (res.ok) { play('level'); this.addSystem(`Saved! From now on you are ${res.name}, on any device.`); hideFresh(); }
  }
  // The quick bar goes along to the new name.
  renamed(was, name) { try { localStorage.setItem('cw_bar_' + name, localStorage.getItem('cw_bar_' + was)); localStorage.removeItem('cw_bar_' + was); } catch { /* private mode */ } remember('cw_known'); }
  // After a new level, once for each visit to a world and not over the tips.
  suggestSave() { if (this.askedSave || this.tips.on || !visible('hud')) return; this.askedSave = true; showSave(this.profile.level, () => this.openClaim()); }
  askLeave(canSave, onLeave, onStay) { leaveGuestDialog(this.guest ? this.profile.name : 'This player', canSave, { onLeave, onStay, onSave: () => this.openClaim() }); }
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
  openMenu() { this.clearToasts();
    const inWorld = visible('hud');
    const goals = inWorld && this.world.open && this.goal && !this.tips.on, place = inWorld && [$('world-name').textContent, $('world-owner').textContent, `${$('pop').textContent} here`].join(' · ');
    menuDialog({ place, goals: goals && (() => this.openGoals()), screen: screenChoice(this.guest && { onSave: () => this.openClaim() }), save: this.guest && (() => this.openClaim()), spawn: inWorld && this.cb.onSpawn, controls: () => controlsDialog(inWorld && (() => { hideFresh(); this.tips.start(); })), password: !this.guest && (() => this.openPasswordChange()), logout: () => this.cb.onLogout(), leave: inWorld && this.cb.onExit },
      this.menuButtons.map((b) => (b.id === 'f-world' && inWorld && this.world.open ? { ...b, label: 'My bases' } : b)));
  }

  // ---------- connection ----------
  // kind: 'lost' | 'full' | 'kicked' | 'elsewhere'. options: { attempt, world, text }
  showConnection(kind, options = {}) {
    hideGoing();
    if (kind !== 'lost' || !this._lost) {
      const d = connectionDialog(kind, { inWorld: visible('hud'), ...options, world: titleOf(options.world) }, (action) => this.cb.onConnection(action, kind, options));
      if (kind === 'lost') this._lost = d;
    }
    if (kind === 'lost') this._lost.attempt(options.attempt);
  }
  hideConnection() { if (this._lost) this._lost.close(); this._lost = null; }
}
