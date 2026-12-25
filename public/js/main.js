// CubicWorld 2D client: Canvas2D side-view renderer, platformer input,
// mouse-to-tile building, render loop, and server message routing.
import { ClientWorld } from '/js/world.js';
import { LocalPlayer } from '/js/player.js';
import { RemotePlayers } from '/js/remote.js';
import { EntityManager } from '/js/entities.js';
import { Particles } from '/js/particles.js';
import { drawSky } from '/js/art/sky.js';
import { setTileScale } from '/js/textures.js';
import { Net, savedSession } from '/js/net.js';
import { HUD } from '/js/ui.js';
import { hitsToBreak, getItem, isSeedId, FIST } from '/shared/items.js';
import { isUnbreakable, blockSpecial, BLOCK_COLOR } from '/shared/blocks.js';

const TILE = 50; // bigger blocks (zoomed-in Growtopia feel)
const REACH = 5;
const HIT_INTERVAL = 0.18;
const MOVE_HZ = 15;

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.resize();

    this.world = new ClientWorld();
    this.player = new LocalPlayer(this.world);
    this.remotes = new RemotePlayers();
    this.entities = new EntityManager();
    this.particles = new Particles();

    this.net = new Net();
    this.hud = new HUD({
      onLogin: (mode, n, p) => this.login(mode, n, p),
      onLogout: () => this.logout(),
      onPassword: (old, password) => this.net.send({ t: 'password', old, password }),
      onChat: (t) => this.net.send({ t: 'chat', text: t }),
      onBuy: (id, qty) => this.net.send({ t: 'buy', item: id, qty }),
      onCraft: (i) => this.net.send({ t: 'craft', index: i }),
      onEquip: (id) => this.net.send({ t: 'equip', item: id }),
      onDrop: (id, count) => this.net.send({ t: 'drop', item: id, count }),
      onConvert: (id) => this.net.send({ t: 'convert', item: id }),
      onRecycle: (id) => this.net.send({ t: 'recycle', item: id }),
      onEnterWorld: (w) => { this.hud.hideWorldMenu(); this.net.send({ t: 'enter', world: w }); },
      onExit: () => { this.inGame = false; this.net.send({ t: 'exit' }); this.hud.showWorldMenu(); },
    });

    this.keys = new Set();
    this.mouse = { x: 0, y: 0 };
    this.leftDown = false;
    this.inGame = false;
    this.authed = false; this.offline = false; this.kicked = null;
    this.credentials = null; this.session = null;
    this.moveN = 0; // number of the last teleport, echoed in every move
    this.myId = 0; this.myName = ''; this.population = 1;
    this.cam = { x: 0, y: 0, w: 0, h: 0, TILE };
    this.locks = [];
    this.aim = null; // { tx, ty, layer, inReach, tree }
    this.breakKey = null; this.breakAcc = 0; this.breakTimer = 0;
    this.moveAccum = 0;

    this.last = performance.now();
    this.bindEvents();
    requestAnimationFrame((t) => this.loop(t));
    this.resume();
  }

  resize() {
    // Render at device resolution (capped 2x) for sharp tiles/text on Retina &
    // phones, but keep all drawing in CSS pixels via a base context scale.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.vw = innerWidth; this.vh = innerHeight;            // CSS pixels = drawing space
    this.canvas.width = Math.round(this.vw * dpr);
    this.canvas.height = Math.round(this.vh * dpr);
    this.canvas.style.width = this.vw + 'px';
    this.canvas.style.height = this.vh + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);           // 1 unit = 1 CSS px, device-res output
    this.ctx.imageSmoothingEnabled = true;                 // smooth, polished look
    setTileScale(dpr);                                     // tile sprites baked at device resolution
  }

  // ---------- account + connection ----------
  login(mode, name, password) {
    this.hud.loginError('Connecting…');
    this.credentials = { mode, name, password };
    this.connect();
  }
  // Sign in with the session remembered from last time, if there is one.
  resume() {
    this.session = savedSession.get();
    if (!this.session) return;
    this.credentials = null;
    this.hud.loginError('Signing you in…');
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
      if (m.expired) { this.session = null; savedSession.clear(); }
      this.signedOut(m.error || 'Login failed.');
      return;
    }
    this.authed = true; this.credentials = null; this._idSet = false;
    this.net.settled();
    this.myName = m.name;
    this.session = { name: m.name, token: m.token };
    savedSession.set(this.session);
    if (back && this.inGame) this.net.send({ t: 'enter', world: this.hud.world.name }); // pick up where we left off
    else this.hud.showWorldMenu();
  }
  onDisconnect() {
    if (this.kicked) { const why = this.kicked; this.kicked = null; this.signedOut(why); return; }
    if (this.authed) { this.setOffline(true); this.net.retry(); return; }
    if (this.session && !this.credentials) { this.hud.loginError('Can’t reach the server. Trying again…'); this.net.retry(); return; }
    if (this.credentials) this.hud.loginError('Can’t reach the server. Check your connection and try again.');
  }
  // The world stays on screen but frozen until the connection is back.
  setOffline(on) { this.offline = on; this.hud.setOffline(on); if (on) { this.stopPrimary(); this.keys.clear(); } }
  signedOut(message = '') {
    this.authed = false; this.inGame = false; this.credentials = null; this.session = null;
    this.setOffline(false);
    this.hud.closePanel(); this.hud.closeModal(); this.hud.closeDrawer();
    this.hud.showLogin();
    this.hud.loginError(message);
  }
  logout() {
    this.net.send({ t: 'logout' });
    this.net.close();
    this.session = null; savedSession.clear();
    this.signedOut();
  }

  // ---------- events ----------
  bindEvents() {
    addEventListener('resize', () => this.resize());
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      // drag up from the bottom of the screen -> open the inventory drawer
      if (this.drag && this.drag.bottom && !this.busy()) {
        if (this.drag.y - e.clientY > 70 && Math.abs(e.clientX - this.drag.x) < 70) {
          this.stopPrimary(); this.drag = null; this.hud.openDrawer();
        }
      }
    });
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.inGame || this.busy()) return;
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (e.button === 0) { this.drag = { x: e.clientX, y: e.clientY, bottom: e.clientY > innerHeight * 0.72 }; this.onPrimary(); }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) { this.stopPrimary(); this.drag = null; } });
    addEventListener('wheel', (e) => { if (this.inGame && !this.busy()) this.hud.cycleSlot(Math.sign(e.deltaY)); }, { passive: true });
    addEventListener('keydown', (e) => this.onKeyDown(e));
    addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  busy() { return this.hud.chatOpen || this.hud.panelOpen || this.hud.drawerIsOpen; }

  onKeyDown(e) {
    if (this.hud.chatOpen) return;
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) { if (e.code === 'Escape') { this.hud.closeModal(); ae.blur(); } return; }
    const c = e.code;
    if (c.startsWith('Digit')) { this.hud.selectSlot((parseInt(c.slice(5), 10) + 9) % 10); return; }
    if (c === 'KeyB' || c === 'KeyE') { this.hud.toggleDrawer(); return; }
    if (c === 'KeyQ') { const held = this.hud.getHeld(); if (held && held !== FIST) this.net.send({ t: 'drop', item: held, count: e.shiftKey ? 100 : 1 }); return; } // drop held (Shift = 100)
    if (c === 'KeyP') { this.hud.togglePanel('shop'); return; }
    if (c === 'KeyC') { this.hud.togglePanel('craft'); return; }
    if (c === 'KeyG') { this.hud.togglePanel('wardrobe'); return; }
    if (c === 'Escape') { this.hud.closeModal(); if (this.hud.panel) this.hud.closePanel(); else if (this.hud.drawerIsOpen) this.hud.closeDrawer(); return; }
    if (c === 'Enter') { if (this.inGame && !this.hud.panelOpen) this.hud.openChat(); return; }
    if ((c === 'Space' || c === 'KeyW' || c === 'ArrowUp')) {
      e.preventDefault();
      if (!e.repeat && this.inGame && !this.hud.panelOpen) {
        const it = (c !== 'Space') ? this.interactableUnderPlayer() : null; // W/Up enters a door; Space always jumps
        if (it) this.net.send({ t: 'interact', x: it.x, y: it.y });
        else this.player.onJump();
      }
    }
    this.keys.add(c);
  }

  toolPower() { const t = this.player.equipped && this.player.equipped.tool; const d = t && getItem(t); return d ? d.power : 1; }
  layerMod() { return (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) ? 'bg' : 'fg'; }

  // What does the held item do on click? Fist/tool = punch/break, block = place, seed = plant.
  heldMode() {
    const held = this.hud.getHeld();
    const d = getItem(held);
    if (!d || held === FIST || d.kind === 'fist' || d.kind === 'tool') return 'fist';
    if (d.kind === 'seed') return 'seed';
    if (d.kind === 'block') return 'block';
    return 'fist';
  }
  placeHeld(tx, ty) {
    const held = this.hud.getHeld();
    const d = getItem(held); if (!d) return;
    const a = this.aimAngle(tx, ty), dist = this.aimDist(tx, ty);
    if (d.kind === 'seed') { this.net.send({ t: 'plant', x: tx, y: ty, seed: held }); this.player.punch(a, dist); }
    else if (d.kind === 'block') { this.net.send({ t: 'place', x: tx, y: ty, item: held, layer: this.layerMod() }); this.player.punch(a, dist); }
  }

  // tiles the player's body overlaps that respond to "up"/enter
  interactableUnderPlayer() {
    const p = this.player;
    const cols = [Math.floor(p.x - 0.3), Math.floor(p.x + 0.3)];
    const rows = [Math.floor(p.y - 0.9), Math.floor(p.y - 0.45), Math.floor(p.y - 0.05)];
    for (const y of rows) for (const x of cols) {
      const sp = blockSpecial(this.world.get(x, y));
      if (sp === 'door' || sp === 'portal' || sp === 'sign' || sp === 'maindoor') return { x, y, sp };
    }
    return null;
  }

  // Wrench a door/portal/entrance/sign to configure it (Growtopia-style).
  openWrench(tx, ty) {
    const sp = blockSpecial(this.world.get(tx, ty, 'fg'));
    if (sp === 'door' || sp === 'portal' || sp === 'gate') {
      const d = this.world.doorAt(tx, ty) || {};
      this.hud.openDoorConfig(sp, d, (data) => this.net.send({ t: 'doordata', x: tx, y: ty, ...data }));
    } else if (sp === 'sign') {
      this.hud.openSignConfig(this.world.signs[`${tx},${ty}`] || '', (text) => this.net.send({ t: 'signdata', x: tx, y: ty, text }));
    } else {
      this.hud.addSystem('🔧 Point the wrench at a door, portal, entrance or sign.');
    }
  }

  onPrimary() {
    if (!this.aim) return;
    // Wrench: configure the special block you're pointing at
    const heldDef = getItem(this.hud.getHeld());
    if (heldDef && heldDef.util === 'wrench') { if (this.aim.inReach) this.openWrench(this.aim.tx, this.aim.ty); return; }
    // punch the Main Door -> exit to the World Menu
    if (this.aim.solid && blockSpecial(this.world.get(this.aim.solid.x, this.aim.solid.y, 'fg')) === 'maindoor') {
      this.inGame = false; this.net.send({ t: 'break', x: this.aim.solid.x, y: this.aim.solid.y, layer: 'fg' }); this.hud.showWorldMenu(); return;
    }
    const mode = this.heldMode();
    if (mode === 'fist') {
      if (this.aim.tree && this.entities.treeReady(this.aim.tree)) { this.net.send({ t: 'harvest', id: this.aim.tree }); return; }
      if (this.aim.inReach) this.leftDown = true; // hold to break
    } else if (mode === 'seed') {
      if (this.aim.inReach) this.placeHeld(this.aim.tx, this.aim.ty); // plant (single)
    } else { // block — place now, and drag to keep placing
      if (this.aim.inReach) { this.leftDown = true; this.lastPlaced = `${this.aim.tx},${this.aim.ty}`; this.placeHeld(this.aim.tx, this.aim.ty); }
    }
  }
  stopPrimary() { this.leftDown = false; this.breakKey = null; this.breakAcc = 0; this.lastPlaced = null; }

  updatePrimary(dt) {
    if (!this.leftDown) return;
    const mode = this.heldMode();
    if (mode === 'fist') { this.updateBreaking(dt); return; }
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
  }

  updateBreaking(dt) {
    if (!this.leftDown || !this.aim || !this.aim.inReach) { this.breakKey = null; return; }
    const { tx, ty } = this.aim;
    const layer = this.layerMod();
    let blockId = this.world.get(tx, ty, layer);
    let useLayer = layer;
    if (blockId === 0 && layer === 'fg') { blockId = this.world.get(tx, ty, 'bg'); useLayer = 'bg'; } // dig background if fg empty
    if (blockId === 0) { this.breakKey = null; return; }
    // bedrock & co: you can still punch it, it just takes no damage (no hit sent)
    const indestructible = useLayer === 'fg' && isUnbreakable(blockId) && !this.player.ghost;
    const key = `${tx},${ty},${useLayer}`;
    if (key !== this.breakKey) { this.breakKey = key; this.breakTimer = HIT_INTERVAL; }
    this.breakTimer += dt;
    if (this.breakTimer >= HIT_INTERVAL) {
      this.breakTimer = 0;
      this.player.punch(this.aimAngle(tx, ty), this.aimDist(tx, ty)); // swing the fist regardless
      if (indestructible) { this.particles.burst(tx + 0.5, ty + 0.5, '#aab0ba', 2); return; } // thud, no damage
      // server owns the shared crack; it broadcasts progress + the final break
      this.net.send({ t: 'hit', x: tx, y: ty, layer: useLayer });
      this.particles.burst(tx + 0.5, ty + 0.5, BLOCK_COLOR[blockId] || '#999', 4);
    }
  }

  // ---------- messages ----------
  onMessage(m) {
    switch (m.t) {
      case 'welcome': this.myId = m.id; break;
      case 'auth':
        this.onAuth(m);
        break;
      case 'kicked': this.kicked = m.reason; break;
      case 'password':
        if (m.ok) { this.session.token = m.token; savedSession.set(this.session); }
        this.hud.passwordResult(m);
        break;
      case 'exited': this.inGame = false; this.hud.showWorldMenu(m.reason); break;
      case 'me': {
        this.hud.setProfile(m.profile);
        if (!this._idSet) { this.player.setIdentity(m.profile.name, m.profile.role, m.profile.equipped); this._idSet = true; }
        else this.player.setCosmetics(m.profile.equipped);
        this.player.role = m.profile.role;
        break;
      }
      case 'init': {
        this.myId = m.id;
        this.world.load(m.world);
        this.locks = m.locks || [];
        this.remotes.clear(); this.entities.clear();
        this.player.spawn(m.spawn); this.moveN = m.n;
        for (const p of m.players) this.remotes.add(p);
        for (const d of m.drops) this.entities.addDrop(d);
        for (const tr of m.trees) this.entities.addTree(tr);
        this.population = m.players.length + 1;
        this.hud.setWorld({ name: m.world.name, owner: m.world.owner, isPublic: m.world.isPublic, population: this.population });
        this.player.setOwnerFlag(m.world.owner === this.myName);
        this.player.canAccess = this.world.hasAccess(this.myName);
        this.player.onInteract = (x, y) => this.net.send({ t: 'interact', x, y });
        this.player.onCheckpoint = () => this.hud.addSystem('✓ Checkpoint set.');
        this.remotes.setOwner(m.world.owner);
        this.hud.enterGame();
        this.inGame = true;
        break;
      }
      case 'join': if (m.id !== this.myId) { this.remotes.add(m); this.population++; this.hud.setPopulation(this.population); } break;
      case 'leave': this.remotes.remove(m.id); this.population = Math.max(1, this.population - 1); this.hud.setPopulation(this.population); break;
      case 'moves':
        for (const [id, x, y, facing, punch, pa, pd] of m.p) if (id !== this.myId) this.remotes.move(id, [x, y], facing, punch ? { punch, pa, pd } : null);
        break;
      case 'appearance': if (m.id !== this.myId) this.remotes.appearance(m.id, m); break;
      case 'block': {
        const layer = m.layer || 'fg';
        const prev = this.world.get(m.x, m.y, layer);
        this.world.set(m.x, m.y, m.type, layer);
        if (m.type === 0) { this.world.clearCrack(m.x, m.y, 'fg'); this.world.clearCrack(m.x, m.y, 'bg'); }
        if (m.type === 0 && prev) this.particles.burst(m.x + 0.5, m.y + 0.5, BLOCK_COLOR[prev] || '#999', 10);
        break;
      }
      case 'crack': {
        this.world.setCrack(m.x, m.y, m.layer || 'fg', m.hits, m.needed);
        if (m.by !== this.myId) this.particles.burst(m.x + 0.5, m.y + 0.5, BLOCK_COLOR[this.world.get(m.x, m.y, m.layer || 'fg')] || '#999', 3);
        break;
      }
      case 'crack_reset': this.world.clearCrack(m.x, m.y, m.layer || 'fg'); break;
      case 'signtext': this.hud.showSign(m.text); break;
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
      case 'drop_pickup': this.entities.removeDrop(m.id); break;
      case 'drop_despawn': this.entities.despawnDrop(m.id); break;
      case 'tree_spawn': this.entities.addTree(m); break;
      case 'tree_update': this.entities.applyTreeUpdate(m); break;
      case 'tree_remove': this.entities.removeTree(m.id); break;
      case 'ownership':
        this.world.owner = m.owner; this.world.isPublic = m.isPublic;
        if (m.access) this.world.access = m.access;
        this.hud.setWorld({ name: this.hud.world.name, owner: m.owner, isPublic: m.isPublic, population: this.population });
        this.player.setOwnerFlag(m.owner === this.myName);
        this.player.canAccess = this.world.hasAccess(this.myName);
        this.remotes.setOwner(m.owner);
        break;
      case 'chat': this.hud.addChat(m); break;
      case 'system': this.hud.addSystem(m.text); break;
      case 'ghost': this.player.setGhost(m.on); break;
      case 'lock_add': this.locks.push(m.lock); break;
      case 'lock_remove': this.locks = this.locks.filter((l) => l.id !== m.id); break;
      case 'teleport': this.moveN = m.n; this.player.teleport(m.pos); break;
    }
  }

  // ---------- loop ----------
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min((now - this.last) / 1000, 0.05);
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
      this.player.update(dt, input);
      this.updateCamera();
      this.updateAim();
      this.updatePrimary(dt);
      this.remotes.update(dt);
      this.entities.update(dt, this.player);
      this.emitWingTrails(dt);
      this.particles.update(dt);
      this.sendMove(dt);
    }
    this.render();
  }

  updateCamera() {
    const cam = this.cam;
    cam.w = this.vw; cam.h = this.vh; cam.TILE = TILE;
    const t = this.player.cameraTarget();
    const halfW = cam.w / 2 / TILE, halfH = cam.h / 2 / TILE;
    cam.x = this.world.w <= halfW * 2 ? this.world.w / 2 : Math.max(halfW, Math.min(this.world.w - halfW, t.x));
    cam.y = this.world.h <= halfH * 2 ? this.world.h / 2 : Math.max(halfH, Math.min(this.world.h - halfH, t.y));
  }

  // wing trails: emit effect particles behind flying players (local + remotes)
  wingEffectOf(equipped) { const b = equipped && equipped.back; const d = b && getItem(b); return d ? d.effect : null; }
  emitWingTrails(dt) {
    this._wingAcc = (this._wingAcc || 0) + dt;
    const tick = this._wingAcc >= 0.03; if (tick) this._wingAcc = 0;
    if (!tick) return;
    const p = this.player, le = this.wingEffectOf(p.equipped);
    if (le && !p.onGround) this.particles.trail(p.x - p.facing * 0.14, p.y - 0.52, le, 2);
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
    // sky gradient (darkens underground)
    const depth = this.inGame ? Math.max(0, Math.min(1, (cam.y / this.world.h - 0.44) * 2)) : 0;
    const horizon = this.inGame ? (this.world.h * 0.32 - cam.y) * TILE + cam.h / 2 : this.vh * 0.8;
    drawSky(ctx, this.vw, this.vh, cam.x, horizon, TILE, performance.now() / 1000, depth);
    if (!this.inGame) return;

    this.world.draw(ctx, cam);
    this.drawLocks(ctx, cam);
    this.entities.drawTrees(ctx, cam);
    this.entities.drawDrops(ctx, cam);
    this.remotes.draw(ctx, cam);
    this.player.draw(ctx, cam);
    this.particles.draw(ctx, cam);
    this.drawAim(ctx, cam);
    this.drawVitals(ctx);
  }

  // damage flash + health bar (appears when hurt / below full)
  drawVitals(ctx) {
    const p = this.player;
    const flash = Math.max(p.hurt * 0.45, p.deathFade * 0.6);
    if (flash > 0.01) {
      const W = this.vw, H = this.vh;
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(200,20,20,0)'); g.addColorStop(1, `rgba(190,10,10,${Math.min(0.6, flash)})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (p.hp < 100 || p.hurt > 0) {
      const bw = 190, bh = 15, bx = (this.vw - bw) / 2, by = 14;
      ctx.fillStyle = 'rgba(8,14,24,0.72)'; roundRectPath(ctx, bx - 3, by - 3, bw + 6, bh + 6, 7); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRectPath(ctx, bx, by, bw, bh, 5); ctx.fill();
      const f = Math.max(0, p.hp / 100);
      const col = f > 0.5 ? '#4fd36a' : f > 0.25 ? '#e8c838' : '#e8483a';
      roundRectPath(ctx, bx, by, Math.max(4, bw * f), bh, 5); ctx.fillStyle = col; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px "Century Gothic", system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('❤ ' + Math.max(0, p.hp), bx + bw / 2, by + bh - 4); ctx.textAlign = 'left';
    }
  }

  drawLocks(ctx, cam) {
    if (!this.locks.length) return;
    ctx.font = 'bold 12px system-ui, sans-serif';
    for (const l of this.locks) {
      const own = l.owner === this.myName;
      const sx = Math.round((l.x0 - cam.x) * TILE + cam.w / 2);
      const sy = Math.round((l.y0 - cam.y) * TILE + cam.h / 2);
      const cols = l.x1 - l.x0 + 1, rows = l.y1 - l.y0 + 1; // always a square
      const w = cols * TILE, h = rows * TILE;
      const rgb = own ? '88,206,120' : '255,120,90';
      ctx.fillStyle = `rgba(${rgb},0.08)`; ctx.fillRect(sx, sy, w, h);
      // per-tile grid (Growtopia shows the square grid of protected tiles)
      ctx.strokeStyle = `rgba(${rgb},0.2)`; ctx.lineWidth = 1; ctx.beginPath();
      for (let gx = 0; gx <= cols; gx++) { const x = Math.round(sx + gx * TILE) + 0.5; ctx.moveTo(x, sy); ctx.lineTo(x, sy + h); }
      for (let gy = 0; gy <= rows; gy++) { const y = Math.round(sy + gy * TILE) + 0.5; ctx.moveTo(sx, y); ctx.lineTo(sx + w, y); }
      ctx.stroke();
      // bright square boundary where the lock ends
      ctx.strokeStyle = `rgba(${rgb},0.95)`; ctx.lineWidth = 2.5;
      ctx.strokeRect(sx + 1.5, sy + 1.5, w - 3, h - 3);
      ctx.fillStyle = own ? '#7CFC6B' : '#ff9f43';
      ctx.fillText('🔒 ' + l.owner, sx + 5, sy - 5);
    }
  }

  drawAim(ctx, cam) {
    if (!this.aim) return;
    const sx = (this.aim.tx - cam.x) * TILE + cam.w / 2;
    const sy = (this.aim.ty - cam.y) * TILE + cam.h / 2;
    ctx.lineWidth = 2;
    ctx.strokeStyle = this.aim.inReach ? 'rgba(255,255,255,0.8)' : 'rgba(255,90,90,0.6)';
    ctx.strokeRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
  }
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function boot() {
  try { window.game = new Game(); }
  catch (e) { console.error('CubicWorld failed to start:', e); const el = document.getElementById('login-error'); if (el) el.textContent = 'Error starting game: ' + (e && e.message ? e.message : e); }
}
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
