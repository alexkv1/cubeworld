// HUD controller (Growtopia-style): Register/Login, the World Menu (enter
// worlds by name + recents + popular), the in-game top HUD (avatar portrait,
// level/XP, gems, world name), a scrollable inventory bar, chat, and the
// Backpack / Store / Craft / Wardrobe panels.
import { itemIconURL } from '/js/textures.js';
import { drawCharacter } from '/js/avatar.js';
import { isMuted, setMuted } from '/js/sound.js';
import { parseColors } from '/shared/colors.js';
import {
  getItem, itemName, isSeedId, SHOP, COSMETIC_SLOTS,
  seedGrowSeconds, formatDuration, FIST, rarityOf, rarityInfo, WORLD_LOCK, DIAMOND_LOCK,
} from '/shared/items.js';
import { CRAFTING, SPLICE_LIST } from '/shared/recipes.js';

const ROLE_COLOR = { player: '#eef5ff', mod: '#c77dff', admin: '#ff9f43' };
const FEATURED = ['START', 'BUILD', 'SHOP', 'PARKOUR', 'HOME', 'TRADE'];
const $ = (id) => document.getElementById(id);

export class HUD {
  constructor(cb) {
    this.cb = cb;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.profile = { name: '', role: 'player', gems: 0, xp: 0, level: 1, inventory: {}, equipped: {} };
    this.world = { name: '', owner: null };
    this.bar = [];
    this.selectedId = null;
    this.drawerOpen = false;
    this.invSel = null;
    this.panel = null;
    this.shopCat = 'blocks';
    this.craftTab = 'craft';
    this.authMode = 'login';
    this.recents = this.loadRecents();
    this.wire();
  }

  wire() {
    $('tab-login').onclick = () => this.setAuthMode('login');
    $('tab-register').onclick = () => this.setAuthMode('register');
    $('btn-play').onclick = () => this.doLogin();
    $('in-pass').onkeydown = (e) => { if (e.key === 'Enter') this.doLogin(); };
    $('in-pass2').onkeydown = (e) => { if (e.key === 'Enter') this.doLogin(); };
    // world menu
    $('wm-enter').onclick = () => this.goWorld();
    $('wm-input').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') this.goWorld(); };
    $('wm-logout').onclick = () => this.cb.onLogout();
    $('wm-password').onclick = () => this.openPasswordChange();
    // hud
    $('panel-close').onclick = () => this.closePanel();
    $('btn-store').onclick = () => this.togglePanel('shop');
    $('hud-gems').onclick = (e) => { if (e.target.id !== 'btn-store') this.togglePanel('shop'); }; // Growtopia: tap the gem to open Store
    $('btn-exit').onclick = () => this.cb.onExit();
    for (const b of document.querySelectorAll('#bottombar button[data-panel]')) b.onclick = () => this.togglePanel(b.dataset.panel);
    // inventory drawer: drag the handle / grip to open & close
    $('inv-handle').addEventListener('pointerdown', (e) => this.startDrawerDrag(e, false));
    $('inv-grip').addEventListener('pointerdown', (e) => this.startDrawerDrag(e, true));
    for (const b of document.querySelectorAll('#inv-actions button')) b.onclick = () => this.invAction(b.dataset.act);
    $('btn-chat').onclick = () => { if (this.chatOpen) this.closeChat(); else this.openChat(); };
    const snd = $('btn-sound'), showSound = () => { snd.textContent = isMuted() ? '🔇' : '🔊'; snd.setAttribute('aria-pressed', String(isMuted())); };
    snd.onclick = () => { setMuted(!isMuted()); showSound(); snd.blur(); }; showSound();
    this.wallMode = false; // touch only: place and break the background, like holding Shift
    $('btn-wall').onclick = () => { this.wallMode = !this.wallMode; $('btn-wall').classList.toggle('on', this.wallMode); };
    if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
    const ci = $('chatinput');
    ci.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const v = ci.value.trim(); if (v) this.cb.onChat(v); ci.value = ''; this.closeChat(); }
      else if (e.key === 'Escape') { ci.value = ''; this.closeChat(); }
    };
    this.renderBar();
    this.renderFeatured();
  }

  // ---------- auth ----------
  setAuthMode(mode) {
    this.authMode = mode;
    $('tab-login').classList.toggle('active', mode === 'login');
    $('tab-register').classList.toggle('active', mode === 'register');
    $('confirm-row').classList.toggle('hidden', mode !== 'register');
    $('in-pass').autocomplete = mode === 'register' ? 'new-password' : 'current-password';
    $('btn-play').textContent = mode === 'register' ? 'CREATE ACCOUNT' : 'LOG IN';
    this.loginError('');
  }
  doLogin() {
    const name = $('in-name').value.trim();
    const pass = $('in-pass').value;
    if (!/^\w{2,16}$/.test(name)) { this.loginError('Names are 2–16 letters, numbers or underscores.'); return; }
    if (!pass) { this.loginError('Enter your password.'); return; }
    if (this.authMode === 'register') {
      if (pass.length < 8) { this.loginError('Choose a password of at least 8 characters.'); return; }
      if (pass !== $('in-pass2').value) { this.loginError('Passwords do not match.'); return; }
    }
    this.cb.onLogin(this.authMode, name, pass);
  }
  loginError(msg) { $('login-error').textContent = msg; }
  setOffline(on) { $('net-status').classList.toggle('hidden', !on); }
  openPasswordChange() {
    const field = (id, label, auto) => `<label class="mfield">${label} <input id="${id}" type="password" maxlength="128" autocomplete="${auto}"></label>`;
    this.openModal('Change password', field('m-old', 'Current password', 'current-password') + field('m-new', 'New password (at least 8 characters)', 'new-password')
      + field('m-new2', 'New password again', 'new-password') + '<div id="m-error" class="error" role="alert"></div>', () => {
      const say = (text) => { $('m-error').textContent = text; return false; };
      if ($('m-new').value.length < 8) return say('Choose a password of at least 8 characters.');
      if ($('m-new').value !== $('m-new2').value) return say('The new passwords do not match.');
      this.cb.onPassword($('m-old').value, $('m-new').value);
      return say('Saving…'); // stays open until the server answers
    });
  }
  passwordResult({ ok, text }) {
    if (ok) { this.closeModal(); $('wm-notice').textContent = text; }
    else if ($('m-error')) $('m-error').textContent = text;
  }
  showLogin() {
    $('in-pass').value = ''; $('in-pass2').value = '';
    $('login-overlay').classList.remove('hidden'); $('world-menu').classList.add('hidden'); $('hud').classList.add('hidden');
  }

  // ---------- world menu ----------
  showWorldMenu(notice = '') {
    $('wm-notice').textContent = notice;
    $('login-overlay').classList.add('hidden');
    $('hud').classList.add('hidden');
    $('world-menu').classList.remove('hidden');
    $('wm-name').textContent = this.profile.name;
    $('wm-gems').textContent = this.profile.gems;
    $('wm-level').textContent = 'Lv ' + (this.profile.level || 1);
    this.drawPortrait($('wm-portrait'));
    this.renderRecents();
    setTimeout(() => $('wm-input').focus(), 60);
  }
  hideWorldMenu() { $('world-menu').classList.add('hidden'); }
  enterGame() { this.hideWorldMenu(); $('login-overlay').classList.add('hidden'); $('hud').classList.remove('hidden'); }

  goWorld() {
    const w = $('wm-input').value.trim();
    if (!w) return;
    this.addRecent(w.toUpperCase());
    this.cb.onEnterWorld(w);
  }
  loadRecents() { try { return JSON.parse(localStorage.getItem('cw_recent') || '[]'); } catch { return []; } }
  addRecent(w) {
    this.recents = [w, ...this.recents.filter((x) => x !== w)].slice(0, 8);
    try { localStorage.setItem('cw_recent', JSON.stringify(this.recents)); } catch {}
  }
  renderRecents() {
    const el = $('wm-recent'); el.innerHTML = '';
    if (!this.recents.length) { el.innerHTML = '<span class="empty">None yet — type a name and GO!</span>'; return; }
    for (const w of this.recents) { const b = document.createElement('button'); b.textContent = w; b.onclick = () => { this.addRecent(w); this.cb.onEnterWorld(w); }; el.appendChild(b); }
  }
  renderFeatured() {
    const el = $('wm-featured'); el.innerHTML = '';
    for (const w of FEATURED) { const b = document.createElement('button'); b.textContent = w; b.onclick = () => { this.addRecent(w); this.cb.onEnterWorld(w); }; el.appendChild(b); }
  }

  drawPortrait(canvas) {
    // the canvas keeps its size on the page and gets the screen's own resolution
    const w = canvas.cssW ??= canvas.width, h = canvas.cssH ??= canvas.height, k = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; }
    const ctx = canvas.getContext('2d'); ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const T = h / 1.55;
    drawCharacter(ctx, w / 2, h - 6, T, {
      time: this.calm.matches ? 1 : undefined,
      facing: 1, walkPhase: 0, moving: false, punchT: 0, cosmetics: this.profile.equipped,
      name: this.profile.name || 'x', role: this.profile.role, owner: false, noName: true,
    });
  }

  // Called every frame: keeps the visible portrait blinking, 12 times a second.
  tick(now) {
    if (now - (this._portraitAt || 0) < 83 || this.calm.matches) return;
    this._portraitAt = now;
    if (!$('world-menu').classList.contains('hidden')) this.drawPortrait($('wm-portrait'));
    else if (!$('hud').classList.contains('hidden')) this.drawPortrait($('portrait'));
  }

  // ---------- state ----------
  setProfile(me) {
    this.profile = me;
    $('stat-gems').textContent = me.gems;
    $('hp-name').textContent = me.name;
    $('hp-level').textContent = 'Lv ' + (me.level || 1);
    // xp bar within the current level
    const lv = me.level || 1, cur = 40 * (lv - 1) * (lv - 1), next = 40 * lv * lv;
    const pct = Math.max(0, Math.min(100, ((me.xp - cur) / (next - cur)) * 100));
    $('hp-xpfill').style.width = pct + '%';
    this.drawPortrait($('portrait'));
    if (!$('world-menu').classList.contains('hidden')) { $('wm-gems').textContent = me.gems; $('wm-level').textContent = 'Lv ' + lv; this.drawPortrait($('wm-portrait')); }
    this.computeBar();
    this.renderBar();
    // rebuilding a list is slow and loses its place, so only do it for a change it shows
    const shown = JSON.stringify([me.gems, me.inventory, me.equipped]);
    if (shown === this._shown) return;
    this._shown = shown;
    if (this.panel) this.renderPanel(true);
    if (this.drawerOpen) this.renderDrawer();
  }
  setWorld(info) {
    this.world = info;
    $('world-name').textContent = info.name;
    const o = $('world-owner');
    if (info.owner) { o.textContent = '🔒 ' + info.owner; }
    else { o.textContent = '🔓 unlocked'; }
    if (info.population !== undefined) $('pop').textContent = '· 👥 ' + info.population;
  }
  setPopulation(n) { $('pop').textContent = '· 👥 ' + n; }

  // ---------- chat ----------
  addChat({ name, text, role, owner }) {
    const line = document.createElement('div'); line.className = 'line';
    const nm = document.createElement('span'); nm.className = 'nm';
    nm.textContent = (owner ? '🔒' : '') + name + ': ';
    nm.style.color = owner ? '#7CFC6B' : (ROLE_COLOR[role] || '#eef5ff');
    line.appendChild(nm); for (const [color, part] of parseColors(text)) { const s = document.createElement('span'); if (color) s.style.color = color; s.textContent = part; line.appendChild(s); }
    this.pushLine(line);
  }
  addSystem(text) { const line = document.createElement('div'); line.className = 'line sys'; line.textContent = text; this.pushLine(line); this.toast(text); }
  pushLine(line) { const log = $('chatlog'); log.appendChild(line); while (log.children.length > 60) log.removeChild(log.firstChild); log.scrollTop = log.scrollHeight; }
  toast(text) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = text; const all = $('toasts'); all.appendChild(t); while (all.children.length > 4) all.firstChild.remove(); setTimeout(() => t.remove(), 3200); }
  openChat() { const ci = $('chatinput'); ci.classList.remove('hidden'); ci.focus(); }
  closeChat() { const ci = $('chatinput'); ci.classList.add('hidden'); ci.blur(); }
  get chatOpen() { return !$('chatinput').classList.contains('hidden'); }

  // ---------- inventory bar (slot 1 is always the Fist) ----------
  computeBar() {
    const placeable = Object.keys(this.profile.inventory).map(Number)
      .filter((id) => { const d = getItem(id); return this.profile.inventory[id] > 0 && d && (d.kind === 'block' || d.kind === 'seed'); })
      .sort((a, b) => a - b);
    this.bar = [FIST, ...placeable];
    if (!this.selectedId || !this.bar.includes(this.selectedId)) this.selectedId = FIST;
  }
  renderBar() {
    const bar = $('invbar'), ids = this.bar.join();
    if (ids !== this._barIds) { this._barIds = ids; bar.replaceChildren(...this.bar.map((id, i) => this.barSlot(id, i))); }
    this.bar.forEach((id, i) => { // same items as before: only counts and the selection can differ
      const s = bar.children[i], n = String(this.profile.inventory[id] || 0);
      s.classList.toggle('sel', id === this.selectedId);
      if (id !== FIST && s.lastChild.textContent !== n) s.lastChild.textContent = n;
    });
  }
  barSlot(id, i) {
    const s = document.createElement('div'); s.className = 'slot';
    if (i < 10) { const k = document.createElement('span'); k.className = 'key'; k.textContent = (i + 1) % 10; s.appendChild(k); }
    const img = document.createElement('img'); img.src = itemIconURL(id, 40); img.draggable = false; s.appendChild(img);
    if (id !== FIST) { const cnt = document.createElement('span'); cnt.className = 'cnt'; s.appendChild(cnt); }
    s.title = id === FIST ? 'Fist — hold to punch/break'
      : id === WORLD_LOCK ? 'World Lock — double-click to combine 100 into a Diamond Lock'
      : id === DIAMOND_LOCK ? 'Diamond Lock — double-click to shatter into 100 World Locks'
      : itemName(id) + (isSeedId(id) ? ` — grows in ${formatDuration(seedGrowSeconds(id))}` : '');
    s.onclick = () => this.selectItem(id);
    if (id === WORLD_LOCK || id === DIAMOND_LOCK) s.ondblclick = () => this.cb.onConvert(id);
    return s;
  }
  selectItem(id) { this.selectedId = id; this.renderBar(); this.flashHeld(); const sel = $('invbar').querySelector('.slot.sel'); if (sel) sel.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  selectSlot(i) { if (this.bar[i] !== undefined) this.selectItem(this.bar[i]); }
  cycleSlot(dir) { if (!this.bar.length) return; let i = this.bar.indexOf(this.selectedId); i = (i + dir + this.bar.length) % this.bar.length; this.selectItem(this.bar[i]); }
  assignHotbar(id) { this.selectItem(id); }
  getHeld() { if (this.selectedId === FIST) return FIST; return (this.selectedId && this.profile.inventory[this.selectedId] > 0) ? this.selectedId : FIST; }

  // ---------- drag-up inventory drawer ----------
  get drawerIsOpen() { return this.drawerOpen; }
  openDrawer() { this.drawerOpen = true; this.renderDrawer(); const d = $('inv-drawer'); d.style.transform = 'translateY(0)'; $('inv-handle').style.visibility = 'hidden'; }
  closeDrawer() { this.drawerOpen = false; const d = $('inv-drawer'); d.style.transform = 'translateY(100%)'; $('inv-handle').style.visibility = 'visible'; }
  toggleDrawer() { this.drawerOpen ? this.closeDrawer() : this.openDrawer(); }
  startDrawerDrag(e, fromOpen) {
    e.preventDefault();
    const d = $('inv-drawer'); d.style.transition = 'none';
    const H = d.offsetHeight || innerHeight * 0.64;
    const startY = e.clientY, startPct = fromOpen ? 0 : 100;
    let moved = 0, pct = startPct;
    const move = (ev) => {
      const dy = ev.clientY - startY; moved = Math.max(moved, Math.abs(dy));
      pct = Math.max(0, Math.min(100, startPct + (dy / H) * 100));
      d.style.transform = `translateY(${pct}%)`;
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      d.style.transition = '';
      if (moved < 6) { this.toggleDrawer(); return; }       // tap toggles
      if (pct < 50) this.openDrawer(); else this.closeDrawer();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }
  renderDrawer() {
    const grid = $('inv-grid'); grid.innerHTML = '';
    const items = Object.keys(this.profile.inventory).map(Number).filter((id) => this.profile.inventory[id] > 0).sort((a, b) => a - b);
    if (this.invSel && !this.profile.inventory[this.invSel]) this.invSel = null;
    if (!items.length) { grid.innerHTML = '<div class="empty-note" style="grid-column:1/-1">Empty — punch blocks or visit the Store!</div>'; this.updateInvHead(); return; }
    for (const id of items) {
      const def = getItem(id); const count = this.profile.inventory[id];
      const rar = rarityOf(id); const ri = rarityInfo(rar);
      const slot = document.createElement('div'); slot.className = 'slot';
      slot.style.setProperty('--rc', ri.color);
      if (this.invSel === id) slot.classList.add('selected');
      const eqSlot = def.kind === 'tool' ? 'tool' : (def.kind === 'cosmetic' ? def.slot : null);
      if (eqSlot && this.profile.equipped[eqSlot] === id) slot.classList.add('equipped');
      const img = document.createElement('img'); img.src = itemIconURL(id, 56); img.draggable = false; slot.appendChild(img);
      if (count > 1) { const c = document.createElement('span'); c.className = 'scnt'; c.textContent = count > 999 ? (count / 1000 | 0) + 'k' : count; slot.appendChild(c); }
      slot.onclick = () => this.selectInv(id);
      slot.ondblclick = () => { if (id === WORLD_LOCK || id === DIAMOND_LOCK) this.cb.onConvert(id); };
      grid.appendChild(slot);
    }
    this.updateInvHead();
  }
  selectInv(id) {
    this.invSel = id;
    const def = getItem(id); if (!def) return;
    if (def.kind === 'block' || def.kind === 'seed') this.selectItem(id);       // hold to hotbar
    else if (def.kind === 'tool' || def.kind === 'cosmetic') this.cb.onEquip(id); // equip toggle
    this.renderDrawer();
  }
  updateInvHead() {
    const el = $('inv-sel-name'); if (!el) return;
    if (!this.invSel) { el.textContent = 'Backpack — tap an item'; return; }
    const d = getItem(this.invSel); const ri = rarityInfo(rarityOf(this.invSel));
    el.innerHTML = `${itemName(this.invSel)} <b style="color:${ri.color}">· ${ri.name}</b> <span style="color:var(--muted)">×${this.profile.inventory[this.invSel] || 0}</span>`;
  }
  invAction(act) {
    const id = this.invSel;
    if (act === 'store') { this.togglePanel('shop'); return; }
    if (!id) { this.toast('Pick an item first.'); return; }
    const d = getItem(id);
    if (act === 'drop') this.cb.onDrop(id, 1);
    else if (act === 'info') {
      const ri = rarityInfo(rarityOf(id));
      const extra = isSeedId(id) ? ` · grows in ${formatDuration(seedGrowSeconds(id))}` : (id === WORLD_LOCK || id === DIAMOND_LOCK ? ' · double-tap to combine/split' : '');
      this.toast(`${itemName(id)} — ${ri.name} · ×${this.profile.inventory[id] || 0}${extra}`);
    } else if (act === 'recycle') this.cb.onRecycle(id);
  }
  flashHeld() {
    const id = this.getHeld(); const el = $('held-name');
    if (!id) { el.classList.remove('show'); return; }
    const grow = isSeedId(id) ? `  ·  ⏱ grows in ${formatDuration(seedGrowSeconds(id))}` : '';
    el.textContent = itemName(id) + ' ×' + (this.profile.inventory[id] || 0) + grow;
    el.classList.add('show');
    clearTimeout(this._heldT); this._heldT = setTimeout(() => el.classList.remove('show'), 1600);
  }

  // ---------- panels ----------
  get panelOpen() { return !!this.panel || !$('modal').classList.contains('hidden'); }
  openPanel(type) { this.panel = type; $('panel').classList.remove('hidden'); this.renderPanel(); }
  closePanel() { this.panel = null; $('panel').classList.add('hidden'); }
  togglePanel(type) { if (this.panel === type) this.closePanel(); else this.openPanel(type); }

  // ---------- sign popup + wrench config modal ----------
  showSign(text) {
    const el = $('sign-pop'); el.textContent = text; el.classList.remove('hidden');
    clearTimeout(this._signT); this._signT = setTimeout(() => el.classList.add('hidden'), 4500);
    el.onclick = () => el.classList.add('hidden');
  }
  closeModal() { $('modal').classList.add('hidden'); $('modal-body').innerHTML = ''; }
  openModal(title, bodyHTML, onOk) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = bodyHTML;
    $('modal').classList.remove('hidden');
    $('modal-cancel').onclick = () => this.closeModal();
    $('modal-ok').onclick = () => { if (onOk() !== false) this.closeModal(); };
    const first = $('modal-body').querySelector('input,textarea'); if (first) setTimeout(() => first.focus(), 30);
  }
  openDoorConfig(kind, data, cb) {
    const title = kind === 'gate' ? 'Entrance' : kind === 'portal' ? 'Portal' : 'Door';
    const esc = (s) => String(s || '').replace(/"/g, '&quot;');
    const body = `
      <label class="mfield">Destination world <input id="m-target" maxlength="40" placeholder="WORLD  or  :LABEL  (blank = main door)" value="${esc(data.target)}"></label>
      <label class="mfield">This ${title.toLowerCase()}'s label <input id="m-label" maxlength="24" placeholder="optional id for :LABEL links" value="${esc(data.label)}"></label>
      <label class="mcheck"><input type="checkbox" id="m-locked" ${data.locked ? 'checked' : ''}> Require access ${kind === 'gate' ? '(else anyone may pass)' : '(else anyone may enter)'}</label>`;
    this.openModal('🔧 ' + title, body, () => {
      cb({ target: $('m-target').value.trim(), label: $('m-label').value.trim(), locked: $('m-locked').checked });
    });
  }
  openSignConfig(text, cb) {
    const esc = String(text || '').replace(/</g, '&lt;');
    this.openModal('🔧 Sign', `<label class="mfield">Message <textarea id="m-sign" maxlength="140" rows="3" placeholder="What should this sign say?">${esc}</textarea></label>`, () => {
      cb($('m-sign').value);
    });
  }

  renderPanel(keepScroll) {
    const tabs = $('panel-tabs'), sub = $('panel-sub'), body = $('panel-body'), top = keepScroll ? body.scrollTop : 0;
    tabs.innerHTML = ''; sub.innerHTML = ''; body.innerHTML = '';
    for (const [id, label] of [['shop', '🛒 Store'], ['craft', '⚒ Craft'], ['wardrobe', '👕 Wardrobe']]) {
      const b = document.createElement('button'); b.textContent = label;
      if (id === this.panel) b.className = 'active';
      b.onclick = () => this.openPanel(id);
      tabs.appendChild(b);
    }
    if (this.panel === 'backpack') this.renderBackpack(body);
    else if (this.panel === 'shop') this.renderShop(sub, body);
    else if (this.panel === 'craft') this.renderCraft(sub, body);
    else if (this.panel === 'wardrobe') this.renderWardrobe(body);
    body.scrollTop = top;
  }

  card(id, { count, price, actionLabel, action, disabled, rare, equipped, onCard } = {}) {
    const c = document.createElement('div'); c.className = 'card' + (rare ? ' rare' : '');
    const grow = isSeedId(id) ? formatDuration(seedGrowSeconds(id)) : null;
    c.title = itemName(id) + (grow ? ` — grows in ${grow}` : '');
    if (onCard) { c.style.cursor = 'pointer'; c.onclick = onCard; }
    const img = document.createElement('img'); img.src = itemIconURL(id, 48); c.appendChild(img);
    if (count !== undefined) { const q = document.createElement('div'); q.className = 'cnt'; q.textContent = count; c.appendChild(q); }
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = itemName(id); c.appendChild(nm);
    const rar = rarityOf(id);
    if (rar >= 2) { const info = rarityInfo(rar); const rb = document.createElement('div'); rb.className = 'rarity'; rb.textContent = info.name; rb.style.color = info.color; c.appendChild(rb); c.style.borderColor = info.color; }
    if (grow) { const g = document.createElement('div'); g.className = 'grow'; g.textContent = '⏱ ' + grow; c.appendChild(g); }
    if (price !== undefined) { const p = document.createElement('div'); p.className = 'price'; p.textContent = price; c.appendChild(p); }
    if (actionLabel) { const btn = document.createElement('button'); btn.textContent = actionLabel; if (equipped) btn.className = 'equipped'; btn.disabled = !!disabled; btn.onclick = (e) => { e.stopPropagation(); action(); }; c.appendChild(btn); }
    return c;
  }

  renderBackpack(body) {
    const items = Object.keys(this.profile.inventory).map(Number).filter((id) => this.profile.inventory[id] > 0);
    if (!items.length) { body.innerHTML = '<div class="empty-note">Your backpack is empty. Break blocks or visit the Store!</div>'; return; }
    const grid = document.createElement('div'); grid.className = 'grid'; items.sort((a, b) => a - b);
    for (const id of items) {
      const def = getItem(id); const count = this.profile.inventory[id];
      let actionLabel, action, equipped, onCard;
      if (def.kind === 'block' || def.kind === 'seed') { onCard = () => { this.selectItem(id); this.closePanel(); }; actionLabel = 'Hold'; action = onCard; }
      else if (def.kind === 'tool' || def.kind === 'cosmetic') { const slot = def.kind === 'tool' ? 'tool' : def.slot; equipped = this.profile.equipped[slot] === id; actionLabel = equipped ? 'Unequip' : 'Equip'; action = () => this.cb.onEquip(id); }
      else { actionLabel = 'Use'; action = () => this.cb.onBuy(id, 1); }
      grid.appendChild(this.card(id, { count, actionLabel, action, equipped, onCard }));
    }
    body.appendChild(grid);
  }

  renderShop(sub, body) {
    const cats = [['blocks', 'Blocks'], ['wear', 'Wearables'], ['packs', 'Packs'], ['seeds', 'Seeds'], ['tools', 'Tools'], ['world', 'World'], ['mech', 'Mechanisms']];
    for (const [id, label] of cats) { const b = document.createElement('button'); b.textContent = label; if (id === this.shopCat) b.className = 'active'; b.onclick = () => { this.shopCat = id; this.renderPanel(); }; sub.appendChild(b); }
    const grid = document.createElement('div'); grid.className = 'grid';
    for (const s of SHOP.filter((e) => e.cat === this.shopCat)) {
      const def = getItem(s.id); const afford = this.profile.gems >= s.price; const rare = (def.rarity || 1) >= 4;
      grid.appendChild(this.card(s.id, { price: s.price, rare, actionLabel: 'Buy', disabled: !afford, action: () => this.cb.onBuy(s.id, 1) }));
      if (def.stack > 1 && def.kind !== 'pack') {
        const b10 = document.createElement('button'); b10.textContent = '×10'; b10.style.marginTop = '4px'; b10.disabled = this.profile.gems < s.price * 10; b10.onclick = () => this.cb.onBuy(s.id, 10);
        grid.lastChild.appendChild(b10);
      }
    }
    body.appendChild(grid);
  }

  renderCraft(sub, body) {
    for (const [id, label] of [['craft', 'Crafting'], ['splice', 'Splicing']]) { const b = document.createElement('button'); b.textContent = label; if (id === this.craftTab) b.className = 'active'; b.onclick = () => { this.craftTab = id; this.renderPanel(); }; sub.appendChild(b); }
    if (this.craftTab === 'craft') {
      for (let i = 0; i < CRAFTING.length; i++) {
        const r = CRAFTING[i]; const can = r.inputs.every(([id, n]) => (this.profile.inventory[id] || 0) >= n);
        const row = document.createElement('div'); row.className = 'recipe';
        const io = document.createElement('div'); io.className = 'io';
        for (const [id, n] of r.inputs) io.appendChild(this.ioChip(id, n));
        const arr = document.createElement('span'); arr.className = 'arrow'; arr.textContent = '→'; io.appendChild(arr);
        io.appendChild(this.ioChip(r.output[0], r.output[1])); row.appendChild(io);
        const btn = document.createElement('button'); btn.textContent = 'Craft'; btn.disabled = !can; btn.onclick = () => this.cb.onCraft(i); row.appendChild(btn);
        body.appendChild(row);
      }
    } else {
      const note = document.createElement('div'); note.className = 'empty-note'; note.innerHTML = 'Plant a seed, then plant a <b>different</b> seed on the growing tree to splice it into something new!'; body.appendChild(note);
      for (const sp of SPLICE_LIST) {
        const row = document.createElement('div'); row.className = 'recipe'; const io = document.createElement('div'); io.className = 'io';
        io.appendChild(this.ioChip(sp.a, 1)); const plus = document.createElement('span'); plus.className = 'arrow'; plus.textContent = '+'; io.appendChild(plus);
        io.appendChild(this.ioChip(sp.b, 1)); const arr = document.createElement('span'); arr.className = 'arrow'; arr.textContent = '→'; io.appendChild(arr);
        io.appendChild(this.ioChip(sp.out, 1)); row.appendChild(io); body.appendChild(row);
      }
    }
  }
  ioChip(id, n) { const chip = document.createElement('div'); chip.className = 'io'; const img = document.createElement('img'); img.src = itemIconURL(id, 32); chip.appendChild(img); const m = document.createElement('span'); m.className = 'mini'; m.textContent = '×' + n + ' ' + itemName(id); chip.appendChild(m); return chip; }

  renderWardrobe(body) {
    const note = document.createElement('div'); note.className = 'empty-note'; note.textContent = 'Dress up your avatar! Equip wearables you own (buy more in Store → Wearables).'; body.appendChild(note);
    for (const slot of COSMETIC_SLOTS) {
      const owned = Object.keys(this.profile.inventory).map(Number).filter((id) => { const d = getItem(id); return d && d.kind === 'cosmetic' && d.slot === slot && this.profile.inventory[id] > 0; });
      const title = document.createElement('div'); title.className = 'section-title'; title.textContent = slot; body.appendChild(title);
      if (!owned.length) { const e = document.createElement('div'); e.className = 'mini'; e.style.marginBottom = '10px'; e.textContent = 'none owned'; body.appendChild(e); continue; }
      const grid = document.createElement('div'); grid.className = 'grid'; grid.style.marginBottom = '12px';
      for (const id of owned) { const eq = this.profile.equipped[slot] === id; grid.appendChild(this.card(id, { actionLabel: eq ? 'Equipped' : 'Equip', equipped: eq, action: () => this.cb.onEquip(id) })); }
      body.appendChild(grid);
    }
  }
}
