// CubicWorld 2D client: Canvas2D side-view renderer, platformer input,
// mouse-to-tile building, render loop, and server message routing.
import { ClientWorld } from '/js/world.js';
import { LocalPlayer } from '/js/player.js';
import { drawName, drawOwner } from '/js/avatar.js';
import { RemotePlayers } from '/js/remote.js';
import { EntityManager } from '/js/entities.js';
import { Particles } from '/js/particles.js';
import { Punches } from '/js/punches.js';
import { drawSky } from '/js/art/sky.js';
import { biomeAt } from '/shared/terrain.js';
import { setTileScale, blockCanvas } from '/js/textures.js';
import { play } from '/js/sound.js';
import { startMusic } from '/js/music.js';
import { settings, changeSettings, calm } from '/js/settings.js';
import { Ambience } from '/js/ambience.js';
import { Effects } from '/js/fx.js';
import { Boards } from '/js/boards.js';
import { drawBackdrop } from '/js/backdrop.js';
import { Pinch, keepPageStill } from '/js/pinch.js';
import { Net, savedSession } from '/js/net.js';
import { HUD } from '/js/ui.js';
import { Features } from '/js/features.js';
import { isGuest } from '/shared/guests.js';
import { STOPS } from '/shared/wands.js';
import { maxHealth } from '/shared/mobs.js';
import { hitsToBreak, getItem, isSeedId, FIST, WRENCH } from '/shared/items.js';
import { getBlockDef, isUnbreakable, isSolid, blockSpecial, BLOCK_COLOR, DIALOG_SPECIALS } from '/shared/blocks.js';
import { allowedAt, barredFrom, wallsFor, inside, lockArea, lockInWay, nearDoor } from '/shared/access.js';

let TILE = 50; // tile size in CSS pixels; smaller on phones, and changed by zooming, see resize()
const ZOOM_OUT = 0.5, ZOOM_IN = 1.6;
const MOST_ACROSS = 120; // tiles; the server sends at least 64 on each side
const SECOND_FINGER = 60; // ms a finger waits before it acts, in case it is the first of a pinch
const REACH = 5;
const HIT_INTERVAL = 0.18;
const TAP_KEPT = 500;  // ms a quick tap waits for its punch
const MOVE_HZ = 15;
const SIGNED_IN_ELSEWHERE = 4001; // close code

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.resize();

    this.world = new ClientWorld();
    this.player = new LocalPlayer(this.world);
    this.ambience = new Ambience(); this.fx = new Effects(this);
    this.player.onEvent = (name, force) => this.fx.body(name, force);
    startMusic((playing) => this.mood(playing));
    this.remotes = new RemotePlayers();
    this.entities = new EntityManager();
    this.particles = new Particles();

    this.net = new Net();
    this.hud = new HUD({
      onLogin: (mode, n, p) => this.login(mode, n, p),
      onGuest: () => { this.hud.titleTold('', true); this.credentials = { mode: 'guest' }; this.connect(); },
      onClaim: (name, password) => this.net.send({ t: 'claim', name, password }),
      onLogout: (after) => this.logout(after),
      onPassword: (old, password) => this.net.send({ t: 'password', old, password }),
      onChat: (t) => this.net.send({ t: 'chat', text: t }),
      onBuy: (id, qty) => this.net.send({ t: 'buy', item: id, qty }),
      onTake: (id, count) => this.net.send({ t: 'take', item: id, count }),
      onCraft: (i) => this.net.send({ t: 'craft', index: i }),
      onUse: (id) => this.net.send({ t: 'use', item: id }),
      onEquip: (id) => this.net.send({ t: 'equip', item: id }),
      onDrop: (id, count) => this.net.send({ t: 'drop', item: id, count }),
      onConvert: (id) => this.net.send({ t: 'convert', item: id }),
      onRecycle: (id, count) => this.net.send({ t: 'recycle', item: id, count }),
      onEnterWorld: (w, spawn) => this.net.send({ t: 'enter', world: w, spawn }),
      onExit: () => { this.leaveWorld(); this.net.send({ t: 'exit' }); },
      onCheckWorld: (name) => this.net.send({ t: 'worldcheck', name }),
      onRetry: () => { if (!this.net.connecting) this.connect(); },
      onLike: () => this.net.send({ t: 'like' }),
      onWorldMenu: () => this.net.send({ t: 'worldlist' }),
      onSpawn: () => this.net.send({ t: 'respawn' }),
      onConnection: (action, kind, about) => this.onConnection(action, kind, about),
    });

    this.features = new Features(this);
    this.boards = new Boards();
    this.keys = new Set();
    this.mouse = { x: -1, y: -1 }; // nowhere yet
    this.pinch = new Pinch(); this.press = null; // press: a finger that has not acted yet
    this.leftDown = false;
    this.inGame = false;
    this.authed = false; this.offline = false; this.kicked = null;
    this.spawnPoint = [0, 0]; // where this world's Main Door is
    this.credentials = null; this.session = null;
    this.moveN = 0; // number of the last teleport, echoed in every move
    this.myId = 0; this.myName = ''; this.population = 1;
    this.cam = { x: 0, y: 0, w: 0, h: 0, TILE };
    this.locks = [];
    const staff = () => this.player.role === 'mod' || this.player.role === 'admin';
    this.player.staff = staff; // the same as staffAt() on the server: in the lobby, staff have their powers only as a ghost
    this.staffAt = (x, y) => staff() && (this.player.ghost || !this.world.lobby || !inside(this.world.lobby, x, y));
    this.player.canPass = (x, y) => this.staffAt(x, y) || allowedAt(this.world, this.locks, this.myName, x, y);
    this.player.wallsAt = (pos) => (staff() ? [] : wallsFor(this.locks, this.myName, pos)); // areas I'm kept out of
    this.aim = null; // { tx, ty, layer, inReach, tree }
    this.breakKey = null; this.breakAcc = 0; this.breakTimer = 0;
    this.punches = new Punches();
    this.tap = null; // what was tapped and still has to be punched, even if the finger is gone
    this.moveAccum = 0;

    this.last = performance.now();
    this.bindEvents();
    requestAnimationFrame((t) => this.loop(t));
    this.resume();
  }

  resize() {
    // Render at device resolution (capped 2x) for sharp tiles/text on Retina &
    // phones, but keep all drawing in CSS pixels via a base context scale.
    const dpr = Math.min(this.maxScale || 2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.vw = innerWidth; this.vh = innerHeight;            // CSS pixels = drawing space
    // about nine tiles across the short side of a phone, 50 px everywhere else
    this.baseTile = this.wholeTile(Math.max(36, Math.min(50, Math.min(this.vw, this.vh) / 9)));
    this.setZoom(settings.zoom); this.artTile = TILE = this.wholeTile(TILE);
    this.canvas.width = Math.round(this.vw * dpr);
    this.canvas.height = Math.round(this.vh * dpr);
    this.canvas.style.width = this.vw + 'px';
    this.canvas.style.height = this.vh + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);           // 1 unit = 1 CSS px, device-res output
    this.ctx.imageSmoothingEnabled = true;                 // smooth, polished look
    setTileScale(dpr);                                     // tile sprites baked at device resolution
    this.backdropShown = false;                            // resizing cleared the canvas
  }

  // half a tile is a whole number of screen pixels
  wholeTile(size) { return Math.round(size * this.dpr / 2) * 2 / this.dpr; }
  // While two fingers zoom, pictures made for `artTile` are stretched. Once they
  // let go, everything is painted sharp for the new size.
  setZoom(zoom) {
    this.zoom = Math.max(ZOOM_OUT, this.vw / MOST_ACROSS / this.baseTile, Math.min(ZOOM_IN, zoom || 1));
    TILE = this.baseTile * this.zoom;
  }
  endZoom() {
    if (Math.abs(this.zoom - 1) < 0.05) this.setZoom(1); // easy to get back to the normal size
    this.artTile = TILE = this.wholeTile(TILE);
    changeSettings({ zoom: Math.round(this.zoom * 1000) / 1000 });
  }

  // ---------- account + connection ----------
  login(mode, name, password) {
    this.hud.loginError('Connecting…', true);
    this.credentials = { mode, name, password };
    this.connect();
  }
  // Sign in with the session remembered from last time, if there is one.
  resume() {
    this.session = savedSession.get();
    if (!this.session) return;
    this.credentials = null;
    this.hud.showWaiting('signin', this.session.name);
    this.connect();
  }
  connect() {
    this.net.onOpen = () => this.signIn();
    this.net.onMessage = (m) => this.onMessage(m);
    this.net.onClose = (code) => this.onDisconnect(code);
    if (this.net.connected) this.signIn(); else this.net.connect();
  }
  signIn() {
    if (this.credentials) this.net.send({ t: 'login', ...this.credentials });
    else if (this.session) this.net.send({ t: 'login', mode: 'resume', ...this.session });
  }
  onAuth(m) {
    const back = this.offline;
    this.setOffline(false);
    if (!m.ok) {
      const guest = this.credentials ? this.credentials.mode === 'guest' : isGuest(this.session?.name);
      if (m.expired) { this.session = null; savedSession.clear(); }
      if (guest) { this.signedOut(); this.hud.titleTold(m.expired ? 'This guest is no longer here. Guests are kept for 30 days after their last visit.' : m.error); return; }
      this.signedOut(m.error || 'Login failed.');
      return;
    }
    const isNew = ['register', 'guest'].includes(this.credentials?.mode);
    this.authed = true; this.credentials = null; this._idSet = false;
    this.net.settled();
    this.myName = m.name;
    this.session = { name: m.name, token: m.token };
    savedSession.set(this.session);
    if (back && this.inGame) this.net.send({ t: 'enter', world: this.hud.world.name }); // pick up where we left off
    else if (isNew) this.hud.goWild(); // a new player starts playing right away
    else this.hud.showWorldMenu();
  }
  onDisconnect(code) {
    if (this.kicked) {
      const why = this.kicked, elsewhere = code === SIGNED_IN_ELSEWHERE; this.kicked = null;
      this.signedOut(elsewhere ? '' : why);
      if (elsewhere) this.hud.showConnection('elsewhere');
      return;
    }
    if (this.authed) { this.net.retry(); this.setOffline(true); return; }
    if (this.session && !this.credentials) { this.hud.showWaiting('lost', this.session.name); this.net.retry(); return; }
    if (this.credentials?.mode === 'guest') this.hud.titleTold('Can’t reach the server. Check your connection and try again.');
    else if (this.credentials) this.hud.loginError('Can’t reach the server. Check your connection and try again.');
  }
  // The world stays on screen but frozen until the connection is back.
  setOffline(on) {
    this.offline = on;
    if (on) { this.stopPrimary(); this.keys.clear(); this.hud.showConnection('lost', { attempt: this.net.attempt }); } else this.hud.hideConnection();
  }
  // A button on one of the connection messages.
  onConnection(action, kind, about) {
    if (action === 'logout') this.logout();
    else if (action === 'worlds') { if (this.inGame) this.leaveWorld(); if (this.offline) { this.hud.hideConnection(); this.setOffline(true); } }
    else if (kind === 'lost') { if (!this.net.connecting) this.net.connect(); }
    else if (kind === 'elsewhere') this.resume();
    else this.hud.goWorld(about.world);
  }
  leaveWorld(reason) { this.inGame = false; this.stopPrimary(); this.keys.clear(); this.hud.showWorldMenu(reason); }
  signedOut(message = '') {
    this.authed = false; this.inGame = false; this.credentials = null; this.session = null;
    this.setOffline(false);
    if (message) { this.hud.showLogin(); this.hud.loginError(message); } else this.hud.showTitle();
  }
  // A guest who logs out loses everything, so ask first. after(): once they are out.
  logout(after, sure = false) {
    const { name } = this.session || savedSession.get() || {};
    if (isGuest(name) && !sure) {
      const stay = () => { if (this.offline) { this.hud.hideConnection(); this.setOffline(true); } else if (!this.authed) this.resume(); };
      this.hud.askLeave(this.authed && !this.offline, () => this.logout(after, true), stay);
      return;
    }
    this.net.send({ t: 'logout' });
    this.net.close();
    savedSession.clear();
    this.signedOut();
    if (after) after();
  }

  // ---------- events ----------
  bindEvents() {
    addEventListener('resize', () => this.resize());
    // a key released while the window is in the background never reports it
    const release = () => { this.keys.clear(); this.stopPrimary(); this.pointer = undefined; if (this.pinch.zooming) this.endZoom(); this.pinch.clear(); };
    addEventListener('blur', release);
    document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    keepPageStill(this.canvas, document.getElementById('touch'), () => this.inGame && !this.busy());
    // mouse, pen and touch. One pointer aims, two fingers zoom; the on-screen buttons track their own.
    this.canvas.addEventListener('pointermove', (e) => {
      const grown = this.pinch.move(e.pointerId, e.clientX, e.clientY);
      if (grown) {
        if (this.pointer !== undefined) { this.stopPrimary(); this.pointer = undefined; this.drag = null; }
        this.zoomFrom ??= this.zoom; this.setZoom(this.zoomFrom * grown);
      }
      if (this.pinch.after || (this.pointer !== undefined && e.pointerId !== this.pointer)) return;
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      // drag up from the bottom of the screen -> open the inventory drawer
      if (this.drag && this.drag.bottom && !this.busy()) {
        if (this.drag.y - e.clientY > 70 && Math.abs(e.clientX - this.drag.x) < 70) {
          this.stopPrimary(); this.drag = null; this.hud.openDrawer();
        }
      }
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') document.body.classList.add('touch');
      if (this.hud.drawerIsOpen) { this.hud.closeDrawer(); return; }
      if (!this.inGame || this.busy() || e.button !== 0) return;
      const finger = e.pointerType === 'touch';
      if (finger) {
        this.pinch.down(e.pointerId, e.clientX, e.clientY, !!this.press); try { this.canvas.setPointerCapture(e.pointerId); } catch {}
        if (this.press) { this.stopPrimary(); this.pointer = undefined; return; } // two at once: a pinch, not a tap
        if (this.pinch.after) return;
      }
      if (this.pointer !== undefined) return;
      this.pointer = e.pointerId; try { this.canvas.setPointerCapture(e.pointerId); } catch {}
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      this.press = { x: e.clientX, y: e.clientY, timer: finger ? setTimeout(() => this.act(), SECOND_FINGER) : 0 };
      if (!finger) this.act();
    });
    const up = (e) => {
      if (this.pinch.up(e.pointerId)) { this.zoomFrom = undefined; this.endZoom(); }
      if (e.pointerId !== this.pointer) return;
      if (this.press && e.type === 'pointerup') this.act(); // a quick tap
      const { tap } = this; this.pointer = undefined; this.stopPrimary(); this.tap = tap; this.drag = null;
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    // on-screen buttons press the same keys as the keyboard
    for (const b of document.querySelectorAll('#touch [data-key]')) {
      const key = b.dataset.key, off = () => { b.classList.remove('on'); this.keys.delete(key); };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); if (this.busy()) return;
        b.setPointerCapture(e.pointerId); b.classList.add('on'); this.keys.add(key); if (key === 'KeyW') this.pressUp(true);
      });
      b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    addEventListener('wheel', (e) => { if (this.inGame && !this.busy()) this.hud.cycleSlot(Math.sign(e.deltaY)); }, { passive: true });
    addEventListener('keydown', (e) => this.onKeyDown(e));
    addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  // What a click or a finger does when it is not part of a pinch.
  act() {
    const { x, y, timer } = this.press; clearTimeout(timer); this.press = null;
    if (!this.inGame || this.busy()) return;
    this.updateAim(); // a finger has not hovered here first
    this.onPrimary();
    this.drag = { x, y, bottom: y > innerHeight * 0.72 && !this.leftDown }; // digging near the bottom is no drag to the inventory
  }

  // A menu, the chat or the inventory has the player's attention.
  busy() { return this.hud.chatOpen || this.hud.panelOpen || this.hud.drawerIsOpen || this.features.dialogs.isOpen; }

  onKeyDown(e) {
    if (e.metaKey) this.keys.clear(); // a Mac never reports keys released while Command is down
    if (this.features.dialogs.isOpen) { this.features.dialogs.onKey(e); return; }
    if (!this.inGame || this.offline || e.ctrlKey || e.metaKey || e.altKey) return;
    const c = e.code === 'NumpadEnter' ? 'Enter' : e.code, hud = this.hud, on = document.activeElement;
    if (c === 'Escape') { if (!hud.closeTop()) hud.openMenu(); return; }
    if (on && (on.tagName === 'INPUT' || on.tagName === 'TEXTAREA')) return;
    if (hud.panelOpen && !hud.panel) return; // a small window is open
    if (c === 'KeyB' || c === 'KeyE') { if (!hud.panel) hud.toggleDrawer(); return; }
    if (c === 'KeyM') { hud.toggleMute(); return; }
    if (c === 'KeyP') { hud.togglePanel('shop'); return; }
    if (c === 'KeyC') { hud.togglePanel('craft'); return; }
    if (c === 'KeyG') { hud.togglePanel('wardrobe'); return; }
    if (hud.drawerIsOpen && c.startsWith('Digit')) { hud.setSlot(parseInt(c.slice(5), 10) - 1, hud.invSel); return; } // put it in that hotbar slot
    if (this.busy()) return;
    if (c.startsWith('Digit')) { hud.selectSlot(parseInt(c.slice(5), 10) - 1); return; }
    if (c === 'KeyQ') { const held = hud.getHeld(); if (hud.profile.inventory[held] > 0) this.net.send({ t: 'drop', item: held, count: e.shiftKey ? 100 : 1 }); return; } // drop held (Shift = 100)
    // A HUD button reached with Tab: Enter presses it, and walking on lets go of it
    const chosen = on && on.tagName === 'BUTTON' && document.getElementById('hud').contains(on);
    if (c === 'Enter' && chosen) return;
    if (c === 'Enter') { e.preventDefault(); hud.openChat(); return; }
    if (chosen && (c === 'Space' || /^(Key[WASD]|Arrow)/.test(c))) on.blur();
    if (c === 'Space' || c.startsWith('Arrow')) e.preventDefault(); // no scrolling, no pressing the last button again
    if (!e.repeat && (c === 'Space' || c === 'KeyW' || c === 'ArrowUp')) this.pressUp(c !== 'Space'); // W/Up enters a door; Space always jumps
    this.keys.add(c);
  }

  pressUp(enter) {
    const it = enter ? this.interactableUnderPlayer() : null;
    if (it) this.net.send({ t: 'interact', x: it.x, y: it.y });
    else { this.player.onJump(); this.hud.tips.did('jump'); }
  }

  toolPower() { const t = this.player.equipped && this.player.equipped.tool; const d = t && getItem(t); return d ? d.power : 1; }
  layerMod() { return (this.hud.wallMode || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) ? 'bg' : 'fg'; }

  // What does the held item do on click? Fist/tool = punch/break, block = place, seed = plant.
  heldMode() {
    const held = this.hud.getHeld();
    const d = getItem(held);
    if (d && (d.kind === 'consumable' || d.util === 'rod')) return 'use';
    if (!d || held === FIST || d.kind === 'fist' || d.kind === 'tool') return 'fist';
    if (d.kind === 'seed') return 'seed';
    if (d.kind === 'block') return 'block';
    return 'fist';
  }
  placeHeld(tx, ty) {
    const held = this.hud.getHeld();
    const d = getItem(held); if (!d) return;
    if (d.kind === 'block' && !this.canPlace(tx, ty, d)) { if (/lock$/.test(blockSpecial(d.blockId) || '')) this.hud.toast('A lock needs an empty spot next to you.'); return; }
    const a = this.aimAngle(tx, ty), dist = this.aimDist(tx, ty);
    this.sent = `${tx},${ty}`; this.splicing = d.kind === 'seed' ? this.entities.getTreeAt(tx, ty) : null; // to notice when it worked
    if (d.kind === 'seed') { this.net.send({ t: 'plant', x: tx, y: ty, seed: held }); this.player.punch(a, dist); }
    else if (d.kind === 'block') { this.net.send({ t: 'place', x: tx, y: ty, item: held, layer: this.layerMod() }); this.player.punch(a, dist); }
  }

  // The part around a shared world's door that nobody can change.
  isSafe(x, y) { const a = this.safe; return !!a && !this.staffAt(x, y) && x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1; }
  // Is this tile free for the held block? A solid block can't go where you stand.
  canPlace(tx, ty, d) {
    const layer = this.layerMod(), p = this.player;
    const there = this.world.get(tx, ty, layer);
    if (there && (layer === 'fg' || there === d.blockId || !this.world.isEarth(tx, ty))) return false;
    if (layer === 'fg' && this.entities.getTreeAt(tx, ty)) return false;
    if (layer === 'bg' || !isSolid(d.blockId) || p.ghost) return true;
    return !(p.x + 0.31 > tx && p.x - 0.31 < tx + 1 && p.y > ty + 0.01 && p.y - 0.94 < ty + 1);
  }

  // tiles the player's body overlaps that respond to "up"/enter
  interactableUnderPlayer() {
    const p = this.player;
    const cols = [Math.floor(p.x - 0.3), Math.floor(p.x + 0.3)];
    const rows = [Math.floor(p.y - 0.9), Math.floor(p.y - 0.45), Math.floor(p.y - 0.05)];
    for (const y of rows) for (const x of cols) {
      const sp = blockSpecial(this.world.get(x, y));
      if (sp === 'door' || sp === 'portal' || (sp === 'sign' && !this.world.signs[`${x},${y}`]) || sp === 'maindoor' || DIALOG_SPECIALS.has(sp)) return { x, y, sp };
    }
    return null;
  }

  // The sign the player walks over: [x, y, its text], or null.
  signUnderPlayer() {
    const { x, y } = this.player, sign = (tx, ty) => (blockSpecial(this.world.get(tx, ty)) === 'sign' ? this.world.signs[`${tx},${ty}`] : '');
    for (const ty of [Math.floor(y - 0.05), Math.floor(y - 0.9)]) for (const tx of [Math.floor(x), Math.floor(x - 0.3), Math.floor(x + 0.3)]) { const text = sign(tx, ty); if (text) return [tx, ty, text]; }
    return null;
  }

  // Where the pointer is, in tiles.
  pointed() { const cam = this.cam; return [cam.x + (this.mouse.x - cam.w / 2) / TILE, cam.y + (this.mouse.y - cam.h / 2) / TILE]; }
  // Is this kind of message pointless now, because of a spell? The server refuses it.
  spellStops(type) { return !this.player.ghost && !!STOPS[this.player.spell]?.has(type); }
  onPrimary() {
    if (!this.aim || this.spellStops('break')) return; // frozen
    // Wrench: set up the block or player you're pointing at
    const heldDef = getItem(this.hud.getHeld());
    if (heldDef && heldDef.util === 'wrench') {
      const cam = this.cam, id = this.features.playerAt(cam.x + (this.mouse.x - cam.w / 2) / TILE, cam.y + (this.mouse.y - cam.h / 2) / TILE);
      if (id !== null) { this.net.send({ t: 'wrench', player: id }); return; }
      if (this.aim.inReach) this.net.send({ t: 'wrench', x: this.aim.tx, y: this.aim.ty }); // the server opens the right dialog
      return;
    }
    // punch the Main Door -> exit to the World Menu
    const mode = this.downMode = this.heldMode();
    if (mode === 'fist' && this.aim.inReach && !this.player.ghost && blockSpecial(this.world.get(this.aim.tx, this.aim.ty, 'fg')) === 'maindoor') {
      this.net.send({ t: 'break', x: this.aim.tx, y: this.aim.ty, layer: 'fg' }); this.leaveWorld(); return;
    }
    if (this.spellStops('hit')) return;
    if (heldDef && heldDef.use === 'wand') {
      const at = this.pointed(), id = this.features.spells.target(...at, heldDef.id);
      this.net.send({ t: 'use', item: heldDef.id, player: id, x: at[0], y: at[1] }); this.player.punch(Math.atan2(at[1] - this.player.eyeY(), at[0] - this.player.x), 0.9); return;
    }
    if (mode === 'fist') {
      if (this.swingAtMonster()) { this.leftDown = true; return; } // hold to keep swinging
      if (this.features.fights.start(...this.pointed(), this.aim)) { this.leftDown = this.fighting = true; return; }
      const cam = this.cam, foe = this.features.targetAt(cam.x + (this.mouse.x - cam.w / 2) / TILE, cam.y + (this.mouse.y - cam.h / 2) / TILE);
      if (foe !== null) { this.net.send({ t: 'strike', id: foe }); this.player.swing(this.aimAngle(this.aim.tx, this.aim.ty), this.aimDist(this.aim.tx, this.aim.ty)); return; }
      if (this.aim.tree && this.entities.treeReady(this.aim.tree)) { this.net.send({ t: 'harvest', id: this.aim.tree }); return; }
      if (this.aim.inReach) { this.leftDown = true; this.tap = { ...this.aim, at: performance.now() }; } // hold to break
    } else if (mode === 'use') {
      this.net.send({ t: 'use', item: heldDef.id, x: this.aim.tx, y: this.aim.ty }); this.player.punch(this.aimAngle(this.aim.tx, this.aim.ty), 0.9);
    } else if (mode === 'seed') {
      if (this.aim.inReach) this.placeHeld(this.aim.tx, this.aim.ty); // plant (single)
    } else { // block — place now, and drag to keep placing
      if (this.aim.inReach) { this.leftDown = true; this.lastPlaced = `${this.aim.tx},${this.aim.ty}`; this.placeHeld(this.aim.tx, this.aim.ty); }
    }
  }
  swingAtMonster() { const cam = this.cam; return !this.player.ghost && !this.features.fights.gun && this.features.mobs.swing(cam.x + (this.mouse.x - cam.w / 2) / TILE, cam.y + (this.mouse.y - cam.h / 2) / TILE); }
  stopPrimary() { if (this.press) { clearTimeout(this.press.timer); this.press = null; } this.leftDown = this.fighting = false; this.tap = null; this.breakKey = null; this.breakAcc = 0; this.lastPlaced = null; }

  updatePrimary(dt) {
    if (this.tap && performance.now() - this.tap.at > TAP_KEPT) this.tap = null;
    if (!this.leftDown && !this.tap) return;
    if (this.spellStops('hit')) { this.stopPrimary(); return; }
    const mode = this.heldMode();
    if (mode !== this.downMode) { this.stopPrimary(); return; } // placed the last one: don't start punching it
    if (this.fighting) { this.features.fights.go(...this.pointed()); return; }
    if (mode === 'fist') { if (this.leftDown && this.swingAtMonster()) this.breakKey = null; else this.updateBreaking(dt); return; }
    if (mode === 'block' && this.aim && this.aim.inReach) {
      const key = `${this.aim.tx},${this.aim.ty}`;
      if (key !== this.lastPlaced) { this.placeHeld(this.aim.tx, this.aim.ty); this.lastPlaced = key; }
    }
  }

  aimAngle(tx, ty) {
    return Math.atan2((ty + 0.5) - this.player.eyeY(), (tx + 0.5) - this.player.x);
  }
  aimDist(tx, ty) {
    const dx = (tx + 0.5) - this.player.x, dy = (ty + 0.5) - this.player.eyeY();
    return Math.sqrt(dx * dx + dy * dy);
  }

  updateAim() {
    const cam = this.cam;
    const tx = Math.floor(cam.x + (this.mouse.x - cam.w / 2) / TILE);
    const ty = Math.floor(cam.y + (this.mouse.y - cam.h / 2) / TILE);
    const dx = (tx + 0.5) - this.player.x, dy = (ty + 0.5) - this.player.eyeY();
    const inReach = this.world.inBounds(tx, ty) && (this.player.ghost || (dx * dx + dy * dy) <= REACH * REACH);
    const tree = this.entities.getTreeAt(tx, ty);
    this.aim = { tx, ty, layer: this.layerMod(), inReach, tree };
    const at = inReach && this.mouse.x >= 0 ? this.world.get(tx, ty) : 0;
    this.hud.aimAt(DIALOG_SPECIALS.has(blockSpecial(at)) ? at : 0);
  }

  updateBreaking(dt) {
    const aim = this.tap || this.aim;
    if (!aim || !aim.inReach) { this.breakKey = null; this.tap = null; return; }
    const { tx, ty, layer } = aim;
    const tree = layer === 'fg' && aim.tree && !this.entities.treeReady(aim.tree) ? this.entities.trees.get(aim.tree) : null; // hold on a young tree to take it out
    let blockId = tree ? tree.blockId : this.world.get(tx, ty, layer);
    let useLayer = layer;
    if (blockId === 0 && layer === 'fg') { blockId = this.world.get(tx, ty, 'bg'); useLayer = 'bg'; } // dig background if fg empty
    if (useLayer === 'bg' && this.world.isEarth(tx, ty)) blockId = 0; // the earth itself stays
    if (blockId === 0) { this.breakKey = null; this.tap = null; return; }
    // bedrock & co: you can still punch it, it just takes no damage (no hit sent)
    const indestructible = useLayer === 'fg' && isUnbreakable(blockId) && !this.player.ghost;
    const key = `${tx},${ty},${useLayer}`;
    if (key !== this.breakKey) { this.breakKey = key; this.breakTimer = HIT_INTERVAL; }
    this.breakTimer += dt;
    if (this.breakTimer >= HIT_INTERVAL && this.punches.take(performance.now())) {
      this.breakTimer = 0; this.tap = null;
      this.player.punch(this.aimAngle(tx, ty), this.aimDist(tx, ty)); // swing the fist regardless
      play(indestructible ? 'thud' : 'hit');
      if (indestructible) { this.particles.burst(tx + 0.5, ty + 0.5, '#aab0ba', 2); return; } // thud, no damage
      // server owns the shared crack; it broadcasts progress + the final break
      this.sent = `${tx},${ty}`;
      this.net.send({ t: 'hit', x: tx, y: ty, layer: useLayer });
      this.particles.burst(tx + 0.5, ty + 0.5, BLOCK_COLOR[blockId] || '#999', 4);
    }
  }

  // ---------- messages ----------
  onMessage(m) {
    switch (m.t) {
      case 'welcome': this.myId = m.id; break;
      case 'auth':
        if (m.ok && this.version && this.version !== m.version) { location.reload(); break; } // the server came back with a new version of the game
        if (m.ok) this.version = m.version;
        this.onAuth(m);
        break;
      case 'kicked': this.kicked = m.reason; break;
      case 'needaccount': this.stopPrimary(); this.keys.clear(); this.hud.openClaim(m.why); break;
      case 'claim':
        if (m.ok) {
          this.hud.renamed(this.myName, m.name);
          this.myName = m.name; this.session = { name: m.name, token: m.token }; savedSession.set(this.session);
          this._idSet = false; // the profile that follows has the new name
        }
        this.hud.claimResult(m);
        break;
      case 'password':
        if (m.ok) { this.session.token = m.token; savedSession.set(this.session); }
        this.hud.passwordResult(m);
        break;
      case 'exited':
        // already back at the World Menu when the player chose to leave
        if (this.inGame || m.reason || m.kicked || !this.hud.atWorldMenu) this.leaveWorld(m.full || m.kicked ? '' : m.reason);
        if (m.full) this.hud.showConnection('full', { world: m.world });
        if (m.kicked) this.hud.showConnection('kicked', { text: [m.by ? `${m.by} removed you from ${m.world}.` : '', m.by && /^You were kicked/.test(m.reason || '') ? '' : m.reason].filter(Boolean).join(' ') || `You were removed from ${m.world}.` });
        break;
      case 'items': this.hud.openPanel('items'); break;
      case 'pack': this.hud.showPack(m); break;
      case 'grown': for (const id of m.ids) this.hud.grown.add(id); break;
      case 'me': {
        if (this._level && m.profile.level > this._level && this.inGame) { play('level'); this.fx.level(); this.hud.levelUp(m.profile.level); }
        this._level = m.profile.level; this.player.setMaxHp(maxHealth(m.profile.level));
        this.hud.setProfile(m.profile); this.hud.setGoal(m.goal);
        if (!this._idSet) { this.player.setIdentity(m.profile.name, m.profile.role, m.profile.equipped); this._idSet = true; }
        else this.player.setCosmetics(m.profile.equipped);
        this.player.role = m.profile.role;
        break;
      }
      case 'init': {
        this.myId = m.id;
        this.world.load(m.world);
        this.locks = m.locks || []; this.safe = m.safe;
        this.remotes.clear(); this.entities.clear(); this.fx.clear(); this.boards.clear(); this.cam.still = false;
        this.player.spawn(m.spawn); if (m.at) this.player.teleport(m.at); this.moveN = m.n; this.spawnPoint = [m.spawn.x, m.spawn.y];
        for (const p of m.players) this.remotes.add(p);
        for (const d of m.drops) this.entities.addDrop(d);
        for (const tr of m.trees) this.entities.addTree(tr);
        this.population = m.population;
        this.hud.setWorld({ name: m.world.name, open: m.world.open, owner: m.world.owner, isPublic: m.world.isPublic, fresh: m.fresh, population: this.population });
        this.player.setOwnerFlag(m.world.owner === this.myName);
        this.player.onInteract = (x, y) => this.net.send({ t: 'interact', x, y });
        this.player.onCheckpoint = () => this.hud.addSystem('Checkpoint set.');
        this.remotes.setOwner(m.world.owner);
        this.features.enter(m.world); for (const p of m.players) this.features.spells.met(p);
        this.hud.enterGame(m.fresh);
        this.inGame = true;
        if (m.resumed) this.hud.toast('Welcome back! You’re where you left off.');
        break;
      }
      // the Open World: a part of it comes into reach, or goes out of it
      case 'col':
        this.world.addColumn(m); this.locks.push(...m.locks);
        for (const d of m.drops) this.entities.addDrop(d);
        for (const tr of m.trees) this.entities.addTree(tr);
        for (const p of m.players) { this.remotes.add(p); this.features.spells.met(p); }
        for (const k in m.tiles) { const [x, y] = k.split(',').map(Number); this.features.setTile(x, y, m.tiles[k]); }
        for (const mob of m.mobs) this.features.onMessage({ t: 'mob', ...mob });
        break;
      case 'coloff': {
        const from = m.cx * 32, to = from + 32;
        this.world.dropColumn(m.cx); this.entities.clearColumns(from, to); this.features.clearColumns(from, to);
        this.locks = this.locks.filter((l) => l.x < from || l.x >= to);
        for (const id of m.players) this.remotes.remove(id);
        for (const id of m.mobs) this.features.onMessage({ t: 'mobgone', id });
        break;
      }
      case 'pop': this.population = m.n; this.hud.setPopulation(m.n); break;
      case 'join': if (this.world.columns) { this.remotes.add(m); this.features.spells.met(m); break; } if (m.id !== this.myId) { this.remotes.add(m); this.features.spells.met(m); this.population++; this.hud.setPopulation(this.population); } break;
      case 'leave': this.remotes.remove(m.id); if (this.world.columns) break; this.population = Math.max(1, this.population - 1); this.hud.setPopulation(this.population); break;
      case 'moves':
        for (const [id, x, y, facing, punch, pa, pd] of m.p) if (id !== this.myId) this.remotes.move(id, [x, y], facing, punch ? { punch, pa, pd } : null);
        break;
      case 'appearance': if (m.id !== this.myId) this.remotes.appearance(m.id, m); break;
      case 'block': {
        const layer = m.layer || 'fg';
        const prev = this.world.get(m.x, m.y, layer);
        this.world.set(m.x, m.y, m.type, layer);
        if (this.sent === `${m.x},${m.y}`) this.hud.tips.did(m.type ? 'build' : 'break');
        if (m.type === 0) { this.world.clearCrack(m.x, m.y, 'fg'); this.world.clearCrack(m.x, m.y, 'bg'); }
        if (m.type === 0 && prev && this.nearView(m.x, m.y)) this.particles.burst(m.x + 0.5, m.y + 0.5, BLOCK_COLOR[prev] || '#999', 10);
        if (!m.quiet && this.nearView(m.x, m.y)) { play(m.type ? 'place' : 'break'); if (m.type && m.type !== prev) this.fx.placed(m.x, m.y); }
        break;
      }
      case 'crack': {
        this.world.setCrack(m.x, m.y, m.layer || 'fg', m.hits, m.needed);
        if (m.by !== this.myId && this.nearView(m.x, m.y)) this.particles.burst(m.x + 0.5, m.y + 0.5, BLOCK_COLOR[this.world.get(m.x, m.y, m.layer || 'fg')] || '#999', 3);
        break;
      }
      case 'crack_reset': this.world.clearCrack(m.x, m.y, m.layer || 'fg'); break;
      case 'signtext': this.hud.showSign(m.text); this.reading = [m.x, m.y]; break;
      case 'worldcheck': this.hud.worldChecked(m); break;
      case 'signdata': this.world.signs[`${m.x},${m.y}`] = m.text; break;
      case 'doordata': this.world.doors[`${m.x},${m.y}`] = m.door; break;
      case 'blockbulk': {
        const layer = m.layer || 'fg';
        for (const [x, y, type] of m.cells) {
          const prev = this.world.get(x, y, layer);
          this.world.set(x, y, type, layer);
          if (type === 0 && prev && Math.random() < 0.15) this.particles.burst(x + 0.5, y + 0.5, BLOCK_COLOR[prev] || '#999', 2);
        }
        break;
      }
      case 'drop_spawn': this.entities.addDrop(m.e); break;
      case 'drop_bulk': for (const e of m.drops) this.entities.addDrop(e); break;
      case 'drop_update': this.entities.updateDrop(m.id, m.count); break;
      case 'drop_pickup': {
        const d = this.entities.drops.get(m.id), by = this.remotes.players.get(m.by);
        if (d && m.by === this.myId) { play(d.kind === 'gem' ? 'gem' : 'item'); this.fx.got(d.kind === 'gem' ? 'gem' : d.item, d.count || 1); }
        this.entities.removeDrop(m.id, by); break;
      }
      case 'drop_despawn': this.entities.despawnDrop(m.id); break;
      case 'tree_spawn': this.entities.addTree(m); break;
      case 'tree_update': this.entities.applyTreeUpdate(m); if (m.id === this.splicing) this.hud.tips.did('grow'); break;
      case 'tree_remove': this.entities.removeTree(m.id); break;
      case 'ownership':
        if (m.owner && m.owner !== this.world.owner) play('lock');
        this.world.owner = m.owner; this.world.isPublic = m.isPublic;
        if (m.access) this.world.access = m.access;
        this.hud.setWorld({ name: this.hud.world.name, owner: m.owner, isPublic: m.isPublic, population: this.population });
        this.player.setOwnerFlag(m.owner === this.myName);
        this.remotes.setOwner(m.owner);
        break;
      case 'chat': this.hud.addChat(m); this.features.say(m.id, m.text); break;
      case 'system': this.hud.addSystem(m.text); if (m.sound) play(m.sound); break;
      case 'ghost': this.player.setGhost(m.on); break;
      case 'lock_add': this.locks.push(m.lock); if (this.nearView(m.lock.x, m.lock.y)) play('lock'); break;
      case 'lock_update': this.locks = this.locks.map((l) => (l.id === m.lock.id ? m.lock : l));
        if (this.player.wallsAt([-9, -9]).some((l) => inside(l, Math.floor(this.player.spawnX), this.player.spawnY - 1))) [this.player.spawnX, this.player.spawnY] = this.spawnPoint; // that checkpoint is off limits now
        break;
      case 'lock_remove': this.locks = this.locks.filter((l) => l.id !== m.id); break;
      case 'teleport': this.moveN = m.n; this.player.teleport(m.pos); break;
      default: this.features.onMessage(m);
    }
  }

  nearView(x, y) { return Math.abs(x - this.cam.x) < this.cam.w / 2 / TILE + 2 && Math.abs(y - this.cam.y) < this.cam.h / 2 / TILE + 2; }

  // ---------- loop ----------
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.max(0, Math.min((now - this.last) / 1000, 0.1));
    if (this.inGame) this.watchSpeed(now - this.last);
    this.last = now;
    if (this.inGame && !this.offline) {
      const busy = this.busy();
      const input = busy ? { jumpHeld: false } : {
        left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
        right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
        down: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
        sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
        jumpHeld: this.keys.has('Space') || this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      };
      this.player.advance(dt, input);
      this.hud.showDrop(this.keys.has('KeyS') || this.player.canDrop());
      this.hud.walked(this.player.x, this.player.y, this.world.lobby || this.safe);
      this.boards.walk(this.signUnderPlayer(), dt);
      if (this.hud.signOpen && Math.hypot(this.player.x - this.reading[0] - 0.5, this.player.y - this.reading[1] - 1) > 3) this.hud.hideSign(); // walked away
      if (this.world.columns) this.hud.showDistance(this.player.x - this.spawnPoint[0]);
      this.player.spring(dt); this.updateCamera(dt);
      this.updateAim();
      this.updatePrimary(dt);
      this.remotes.update(dt);
      this.entities.update(dt, this.player);
      this.emitWingTrails(dt);
      this.particles.update(dt); this.fx.update(dt);
      this.features.update(dt);
      this.sendMove(dt);
    }
    this.render();
    this.hud.tick(now);
  }

  // A device that can't keep up at full sharpness gets a lower resolution, which
  // is far less noticeable than stutter. `ms` = time since the previous frame.
  watchSpeed(ms) {
    if (ms > 250 || document.hidden) { this.slow = 0; return; } // was in the background
    this.slow = (this.slow || 0) + (ms > 24 ? ms : -ms * 2); // sustained: mostly slow frames for about 3 s
    if (this.slow < 0) this.slow = 0;
    if (this.slow > 3000 && this.dpr > 1) { this.slow = 0; this.maxScale = this.dpr > 1.5 ? 1.5 : 1; this.resize(); this.ambience.amount /= 2; } else if (this.slow > 3000) { this.slow = 0; this.ambience.amount = 0; }
  }

  updateCamera(dt) {
    const cam = this.cam;
    cam.w = this.vw; cam.h = this.vh; cam.TILE = TILE;
    const t = this.player.cameraTarget();
    // it follows a little behind, softer up and down, and jumps along with a teleport
    if (cam.still && !calm.matches && Math.abs(t.x - cam.tx) + Math.abs(t.y - cam.ty) < 5) { cam.tx += (t.x - cam.tx) * (1 - Math.exp(-dt * 14)); cam.ty += (t.y - cam.ty) * (1 - Math.exp(-dt * 9)); } else { cam.tx = t.x; cam.ty = t.y; cam.still = true; }
    t.x = cam.tx; t.y = cam.ty;
    const halfW = cam.w / 2 / TILE, halfH = cam.h / 2 / TILE;
    const { w, h, minX, maxX } = this.world;
    cam.x = w <= halfW * 2 ? (minX + maxX) / 2 : Math.max(minX + halfW, Math.min(maxX - halfW, t.x));
    cam.y = h <= halfH * 2 ? h / 2 : Math.max(halfH, Math.min(h - halfH, t.y));
  }

  // wing trails: emit effect particles behind flying players (local + remotes)
  wingEffectOf(equipped) { const b = equipped && equipped.back; const d = b && getItem(b); return d ? d.effect : null; }
  emitWingTrails(dt) {
    this._wingAcc = (this._wingAcc || 0) + dt;
    const tick = this._wingAcc >= 0.03; if (tick) this._wingAcc = 0;
    if (!tick) return;
    const p = this.player, le = this.wingEffectOf(p.equipped);
    if (le && !p.onGround) this.particles.trail(p.rx - p.facing * 0.14, p.ry - 0.52, le, 2);
    for (const e of this.remotes.players.values()) {
      if (!e.airborne) continue;
      const re = this.wingEffectOf(e.cosmetics);
      if (re) this.particles.trail(e.x - e.facing * 0.14, e.y - 0.52, re, 2);
    }
  }

  sendMove(dt) {
    this.moveAccum += dt;
    if (this.moveAccum < 1 / MOVE_HZ) return;
    this.moveAccum = 0;
    const p = this.player;
    this.net.send({ t: 'move', pos: [p.x, p.y], facing: p.facing, anim: { moving: p.moving, punch: p.consumePunch(), pa: p.punchAngle, pd: p.punchDist }, held: this.hud.getHeld() || 0, ts: p.simT, n: this.moveN });
  }

  render() {
    const ctx = this.ctx, cam = this.cam;
    if (!this.inGame) { // behind the login screen and the World Menu
      const now = performance.now(), still = calm.matches; if (this.backdropShown && (still || now - this.backdropAt < 30)) return; // 30 times a second is plenty here
      this.backdropShown = true; this.backdropAt = now; drawBackdrop(ctx, this.vw, this.vh, still ? 0 : now / 1000);
      return;
    }
    this.backdropShown = false;
    // the sky darkens underground
    const ground = this.world.groundAt(cam.x), depth = this.depth = Math.max(0, Math.min(1, (cam.y - ground - 6.24) / 26));
    const horizon = (ground - cam.y) * TILE + cam.h / 2;
    const time = calm.matches ? 0 : performance.now() / 1000;
    const sky = () => { drawSky(ctx, this.vw, this.vh, cam.x, horizon, this.baseTile, time, depth, this.world.open ? biomeAt(cam.x) : 'plains', depth < 0.5 ? this.features.skyWeather(ctx, this.vw, this.vh, time) : null); };
    this.world.prepare(cam, this.dpr, this.pinch.zooming);
    // only paint sky where the ground leaves gaps for it
    const rows = this.world.skyRows;
    if (rows > 0) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, this.vw, rows); ctx.clip(); sky(); ctx.restore(); }
    if (rows < this.vh) { ctx.fillStyle = '#10122c'; ctx.fillRect(0, rows, this.vw, this.vh - rows); }
    this.world.draw(ctx, cam, this.dpr, time);
    // in the middle of a pinch, pictures of the last size are stretched, see setZoom()
    const k = TILE / this.artTile, art = k === 1 ? cam : { ...cam, w: cam.w / k, h: cam.h / k, TILE: this.artTile };
    const stretched = (paint) => { if (k === 1) { paint(); return; } ctx.save(); ctx.scale(k, k); paint(); ctx.restore(); };
    stretched(() => { this.features.drawTiles(ctx, art, this.dpr); this.boards.draw(ctx, art, this.world, this.dpr, this.population); });
    this.drawLobby(ctx, cam); this.drawLocks(ctx, cam);
    stretched(() => {
      this.entities.drawTrees(ctx, art);
      this.entities.drawDrops(ctx, art);
      this.fx.drawBack(ctx, art);
      this.features.drawPets(ctx, art, time, this.dpr);
      this.remotes.draw(ctx, art);
      this.player.draw(ctx, art);
    });
    this.particles.draw(ctx, cam);
    this.ambience.draw(ctx, cam, this.world, time, this.features.darkness, cam.y - ground);
    this.features.drawFront(ctx, cam, time, depth, this.dpr);
    this.boards.drawSign(ctx, cam, this.dpr);
    this.fx.drawFront(ctx, cam);
    this.drawAim(ctx, cam);
    this.drawTreeNote(ctx, cam);
    this.drawVitals(ctx);
  }

  // Which music fits: see js/songs.js. A world that plays its own Music Notes gets none.
  mood(playing) {
    const f = this.features, sky = f.meta.weather;
    if (!this.inGame) return 'day';
    if (f.hasSong) return null;
    if (this.depth > (playing === 'underground' ? 0.15 : 0.35)) return 'underground';
    return f.darkness > 0.5 || sky === 'night' || sky === 'space' ? 'night' : 'day';
  }

  drawNames(ctx, cam) {
    if (!settings.names) return;
    const name = (x, y, o) => { const sx = (x - cam.x) * TILE + cam.w / 2, sy = (y - cam.y) * TILE + cam.h / 2; if (sx > -120 && sx < cam.w + 120 && sy > -20 && sy < cam.h + 120) drawName(ctx, sx, sy, TILE, o); };
    for (const e of this.remotes.players.values()) name(e.x, e.y, e);
    const p = this.player; name(p.rx, p.ry, { name: p.name, role: p.role, owner: p.owner, ghost: p.ghost, cosmetics: p.equipped });
  }

  // a red flash when hurt; the health bar is in the HUD
  drawVitals(ctx) {
    const p = this.player;
    const flash = Math.max(p.hurt * 0.45, p.deathFade * 0.6);
    if (flash > 0.01) {
      const W = this.vw, H = this.vh;
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(200,20,20,0)'); g.addColorStop(1, `rgba(190,10,10,${Math.min(0.6, flash)})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    this.hud.showHealth(p.hp, p.maxHp);
  }

  // Where the lobby of the wilderness ends: a dashed line down each side of it,
  // with a sign at the height of the view.
  drawLobby(ctx, cam) {
    const a = this.world.lobby; if (!a) return;
    const X = (x) => Math.round((x - cam.x) * TILE + cam.w / 2), Y = (y) => Math.round((y - cam.y) * TILE + cam.h / 2);
    const top = Math.max(-20, Y(a.y0)), bottom = Math.min(cam.h + 20, Y(a.y1 + 1)); if (bottom < 0 || top > cam.h) return;
    ctx.save(); ctx.setLineDash([12, 9]); ctx.lineCap = 'round';
    const line = (x0, y0, x1, y1) => { for (const [color, width] of [['rgba(12,36,48,0.55)', 6], ['#ffd640', 3]]) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); } };
    if (Y(a.y1 + 1) < cam.h + 4) line(Math.max(-20, X(a.x0)), bottom, Math.min(cam.w + 20, X(a.x1 + 1)), bottom);
    for (const [edge, out] of [[a.x0, -1], [a.x1 + 1, 1]]) {
      const x = X(edge); if (x < -260 || x > cam.w + 260) continue;
      line(x, top, x, bottom); ctx.setLineDash([]);
      const y = Math.max(top + 16, Math.min(bottom - 50, Math.round(cam.h * 0.22))); ctx.font = '800 14px Nunito, system-ui, sans-serif'; ctx.textAlign = 'left';
      for (const [text, side, color] of [['Lobby', -out, '#ffd640'], ['Dig and build', out, '#7ee08f']]) {
        const w = Math.ceil(ctx.measureText(text).width) + 24, left = side < 0 ? x - 12 - w : x + 12;
        ctx.fillStyle = 'rgba(12,36,48,0.86)'; ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(left, y, w, 30, 15); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillText(text, left + 12, y + 20);
      }
      ctx.setLineDash([12, 9]);
    }
    ctx.restore();
  }

  // Every lock shows its border and owner. The squares inside, and those a held
  // lock would protect, only show while you hold a lock or the Wrench.
  drawLocks(ctx, cam) {
    const held = getItem(this.hud.getHeld()), lock = held && held.kind === 'block' && blockSpecial(held.blockId) === 'lock' ? getBlockDef(held.blockId) : null;
    const grid = !!lock || this.hud.getHeld() === WRENCH;
    for (const l of this.locks) {
      const own = l.owner === this.myName, may = own || l.isPublic || (l.access || []).includes(this.myName);
      if (this.drawArea(ctx, cam, l, may ? '88,206,120' : '255,120,90', grid)) {
        const shut = barredFrom(l, this.myName), text = shut ? `${l.owner} keeps you out` : l.title ? `${l.title} (${l.owner})` : l.owner;
        drawOwner(ctx, (l.x0 - cam.x) * TILE + cam.w / 2, (l.y0 - cam.y) * TILE + cam.h / 2, text, may ? '#7CFC6B' : '#ffb067', shut);
      }
    }
    if (!lock || !this.aim || !this.aim.inReach) return;
    const { tx, ty } = this.aim, area = lockArea(tx, ty, lock.lockR), w = this.world;
    const ok = this.canPlace(tx, ty, held) && !lockInWay(w, this.locks, this.myName, area) && !(w.noLocks && nearDoor(area, w.noLocks));
    this.drawArea(ctx, cam, area, ok ? '255,214,64' : '255,60,60', true, [8, 6]);
  }
  // -> was any of it on the screen?
  drawArea(ctx, cam, a, rgb, grid, dash = []) {
    const sx = Math.round((a.x0 - cam.x) * TILE + cam.w / 2), sy = Math.round((a.y0 - cam.y) * TILE + cam.h / 2);
    const cols = a.x1 - a.x0 + 1, rows = a.y1 - a.y0 + 1, w = cols * TILE, h = rows * TILE;
    if (sx > cam.w || sy - 20 > cam.h || sx + w < 0 || sy + h < 0) return false;
    if (grid) {
      ctx.fillStyle = `rgba(${rgb},0.08)`; ctx.fillRect(sx, sy, w, h);
      ctx.strokeStyle = `rgba(${rgb},0.2)`; ctx.lineWidth = 1; ctx.beginPath();
      for (let gx = 0; gx <= cols; gx++) { const x = Math.round(sx + gx * TILE) + 0.5; ctx.moveTo(x, sy); ctx.lineTo(x, sy + h); }
      for (let gy = 0; gy <= rows; gy++) { const y = Math.round(sy + gy * TILE) + 0.5; ctx.moveTo(sx, y); ctx.lineTo(sx + w, y); }
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(${rgb},${grid ? 0.95 : 0.5})`; ctx.lineWidth = grid ? 2.5 : 2; ctx.setLineDash(dash);
    ctx.strokeRect(sx + 1.5, sy + 1.5, w - 3, h - 3); ctx.setLineDash([]);
    return true;
  }

  // What grows here, for how long yet, and what the seed in your hand would make of it.
  drawTreeNote(ctx, cam) {
    const { x, y } = this.player, touch = document.body.classList.contains('touch');
    const id = (!touch || this.pointer !== undefined) && this.mouse.x >= 0 && this.aim && this.aim.tree ? this.aim.tree : this.entities.getTreeAt(Math.floor(x), Math.floor(y - 0.1));
    if (id) this.entities.drawNote(ctx, cam, id, getItem(this.hud.getHeld()), touch);
  }
  drawAim(ctx, cam) {
    if (!this.aim || this.mouse.x < 0 || (document.body.classList.contains('touch') && this.pointer === undefined)) return; // a lifted finger aims at nothing
    if (getItem(this.hud.getHeld())?.use === 'wand' && this.features.spells.drawTarget(ctx, cam, ...this.pointed(), this.hud.getHeld())) return;
    const sx = (this.aim.tx - cam.x) * TILE + cam.w / 2;
    const sy = (this.aim.ty - cam.y) * TILE + cam.h / 2;
    let ok = this.aim.inReach && !(this.isSafe(this.aim.tx, this.aim.ty) && blockSpecial(this.world.get(this.aim.tx, this.aim.ty)) !== 'maindoor' && this.heldMode() !== 'use');
    const d = getItem(this.hud.getHeld());
    if (ok && d && d.kind === 'block') { // show the block where it would go
      if (this.canPlace(this.aim.tx, this.aim.ty, d)) {
        ctx.globalAlpha = this.layerMod() === 'bg' ? 0.35 : 0.55; ctx.drawImage(blockCanvas(d.blockId, Math.round(TILE * this.dpr)), sx, sy, TILE, TILE); ctx.globalAlpha = 1;
      } else ok = false;
    }
    // four rounded corners around the tile, breathing slowly
    const pad = calm.matches ? 1 : 1.5 - Math.sin(performance.now() / 260) * 1.2, a = sx + pad, b = sy + pad, s = TILE - pad * 2, q = TILE * 0.3, r = TILE * 0.13; ctx.lineCap = 'round'; ctx.beginPath();
    for (const [x, y, dx, dy] of [[a, b, 1, 1], [a + s, b, -1, 1], [a + s, b + s, -1, -1], [a, b + s, 1, -1]]) { ctx.moveTo(x, y + dy * q); ctx.lineTo(x, y + dy * r); ctx.quadraticCurveTo(x, y, x + dx * r, y); ctx.lineTo(x + dx * q, y); }
    ctx.strokeStyle = 'rgba(14,28,52,0.6)'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = ok ? '#ffffff' : '#ff7a7a'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.lineCap = 'butt';
  }
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function boot() {
  try { window.game = new Game(); }
  catch (e) { console.error('CubicWorld failed to start:', e); window.cannotStart('The game could not start', 'Reload the page, or try another browser.'); }
}
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
