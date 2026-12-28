// Blocks that hold data or do something: vending machines, displays, storage,
// donation boxes, mailboxes, bulletin boards, dice, music notes, jammers,
// weather machines, password doors and providers.
//
// world.tiles["x,y"] holds each block's private data; clients only ever get
// what publicTile() returns.
import crypto from 'crypto';
import {
  blockSpecial, isOre, WEATHER_KIND, CHICKEN, COW, GEMMACHINE,
} from '../../shared/blocks.js';
import { getItem, isTradeable, WORLD_LOCK, DIAMOND_LOCK, EGG, MILK } from '../../shared/items.js';
import { addItem, removeItem, hasItem, canHold } from '../profiles.js';

const MAX_PRICE = 20000, MAX_STOCK = 5000;
const key = (x, y) => `${x},${y}`;
export const PROVIDES = {
  [CHICKEN]: { every: 300, item: EGG, min: 1, max: 3 }, [COW]: { every: 300, item: MILK, min: 1, max: 2 }, [GEMMACHINE]: { every: 14400, gems: true, min: 100, max: 200 },
};
// Machines that only their owner can empty or set up. Guests can't have any.
export const OWNED = new Set(['vending', 'display', 'storage', 'donation', 'mailbox', 'bulletin', 'mannequin', 'collector']);
export const INSTRUMENTS = ['Piano', 'Chiptune', 'Bass', 'Bell', 'Drum'];
export const NOTES = ['C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'A#4', 'B4', 'C5', 'C#5', 'D5', 'D#5', 'E5', 'F5', 'F#5', 'G5', 'G#5', 'A5', 'A#5', 'B5'];

export function makeBlocks(g) {
  const data = (w, x, y) => w.tiles[key(x, y)];
  // The block's own owner, whoever owns the world it stands in, or staff.
  const manages = (ws, d) => d.owner === ws.profile.name || g.rules(ws);

  function publicTile(d) {
    if (!d) return null;
    switch (d.k) {
      case 'vending': return { k: d.k, item: d.stock > 0 && d.price > 0 ? d.item : null, price: d.price, per: d.per };
      case 'display': return { k: d.k, item: d.item || null };
      case 'dice': return { k: d.k, n: d.n };
      case 'music': return { k: d.k, n: d.n, i: d.i };
      case 'mailbox': case 'donation': return { k: d.k, full: d.list.length > 0 };
      case 'provider': return { k: d.k, at: d.at };
      case 'mannequin': return { k: d.k, wear: d.wear };
      case 'collector': return { k: d.k, item: d.item };
      default: return { k: d.k };
    }
  }
  function publicTiles(tiles) { const out = {}; for (const k in tiles) out[k] = publicTile(tiles[k]); return out; }
  function changed(ws, x, y) { const r = ws.roomRef; g.broadcast(r, { t: 'tile', x, y, d: publicTile(data(r.world, x, y)) }); r.markDirty(); }

  // --- placing and breaking ---------------------------------------------------
  function placed(ws, x, y, item) {
    const w = ws.roomRef.world, sp = blockSpecial(item), owner = ws.profile.name;
    const fresh = {
      vending: { item: null, stock: 0, price: 0, per: false, earned: 0 }, display: { item: null }, storage: { items: {} }, donation: { list: [] }, mailbox: { list: [] }, bulletin: { list: [] },
      dice: { n: 1 }, music: { n: 0, i: 0 }, mannequin: { wear: {} }, collector: { item: null, n: 0 }, passdoor: { pass: '', target: '' }, provider: { at: Date.now() + (PROVIDES[item] ? PROVIDES[item].every * 1000 : 0) },
    }[sp];
    if (isOre(item)) { w.tiles[key(x, y)] = { k: 'laid' }; return; } // it has paid its gems already, see gemDrop
    if (fresh) { w.tiles[key(x, y)] = { k: sp, owner, ...fresh }; changed(ws, x, y); }
  }
  // A reason why this block can't be broken yet, or null.
  function holds(w, x, y) {
    const d = data(w, x, y); if (!d) return null;
    if (d.k === 'vending' && (d.stock > 0 || d.earned > 0)) return 'Empty this vending machine first.';
    if (d.k === 'display' && d.item) return 'Take the item out first.';
    if (d.k === 'storage' && Object.keys(d.items).length) return 'Empty this box first.';
    if (d.k === 'mannequin' && Object.keys(d.wear).length) return 'Undress the mannequin first.';
    if (d.k === 'collector' && d.n) return 'Take the items out first.';
    if (d.k === 'donation' && d.list.length) return 'Collect the donations first.';
    return null;
  }
  function broken(ws, x, y, was) {
    const room = ws.roomRef, w = room.world, k = key(x, y);
    if (w.tiles[k]) { delete w.tiles[k]; g.broadcast(room, { t: 'tile', x, y, d: null }); }
    if (WEATHER_KIND[was] && w.meta.weather === WEATHER_KIND[was]) setMeta(room, 'weather', null);
    if (blockSpecial(was) === 'jammer' && w.meta.jammed) setMeta(room, 'jammed', false);
  }
  function setMeta(room, k, v) { room.world.meta[k] = v; room.markDirty(); g.broadcast(room, { t: 'worldmeta', meta: g.worlds.publicMeta(room.world) }); }

  // --- first punch on a block ---------------------------------------------------
  function punched(ws, x, y, id) {
    const room = ws.roomRef, w = room.world, sp = blockSpecial(id), d = data(w, x, y);
    if (sp === 'dice' && d) { if (d.only && !g.canBuildAt(ws, x, y)) return g.say(ws, 'Only players with access can roll this one.'); d.n = crypto.randomInt(1, 7); /* people bet on it, and Math.random can be predicted */ changed(ws, x, y); g.broadcast(room, { t: 'dice', x, y, n: d.n, by: ws.profile.name }); return; }
    if (sp === 'provider' && d && Date.now() >= d.at) return collect(ws, x, y, id, d);
    if (!g.canBuildAt(ws, x, y)) return;
    if (sp === 'weather') { const kind = WEATHER_KIND[id]; setMeta(room, 'weather', w.meta.weather === kind ? null : kind); }
    if (sp === 'jammer') jam(room, !w.meta.jammed);
  }
  function jam(room, on) { setMeta(room, 'jammed', on); g.tellRoom(room, on ? 'Signal jammed: this world is hidden from the busy-worlds list.' : 'Signal clear: this world can be listed again.'); }
  function collect(ws, x, y, id, d) {
    if (!d.open && !g.canBuildAt(ws, x, y)) return g.say(ws, 'This area is locked.');
    const p = PROVIDES[id], n = p.min + ((Math.random() * (p.max - p.min + 1)) | 0);
    d.at = Date.now() + p.every * 1000;
    g.spawnDrop(ws.roomRef, p.gems ? 'gem' : 'item', p.gems ? null : p.item, n, x + 0.5, y + 0.5);
    changed(ws, x, y); g.track(ws, 'provide', 1);
  }

  // --- dialogs --------------------------------------------------------------------
  // Runs `fn` only if the player still stands near the same, unchanged block.
  const guard = (ws, x, y, d, fn) => (b, f) => {
    if (!ws.roomRef || data(ws.roomRef.world, x, y) !== d || !g.near(ws, x, y)) return g.say(ws, 'Too far away.');
    fn(b, f);
  };
  function open(ws, x, y) {
    const w = ws.roomRef.world, id = w.get(x, y, 'fg'), sp = blockSpecial(id), d = data(w, x, y);
    if (sp === 'racestart' || sp === 'racefinish') { g.games.raceBoard(ws); return true; }
    if (sp === 'clinic') { g.jobs.clinic(ws, x, y); return true; }
    if (sp === 'furnace') { g.furnace.open(ws, x, y); return true; }
    if (sp === 'stove') { g.jobs.stove(ws, x, y); return true; }
    if (sp === 'battle') { g.games.battleDialog(ws); return true; }
    if (!d) return false;
    const fn = { vending, display, storage, donation, mailbox, bulletin, music, passdoor, mannequin, collector }[sp];
    if (fn) { fn(ws, x, y, d); return true; }
    if (sp === 'provider') { provider(ws, x, y, d, id); return true; }
    if (sp === 'dice') { dice(ws, x, y, d); return true; }
    return false;
  }
  const again = (fn, ws, x, y, d) => fn(ws, x, y, d);

  // World Locks as money: Diamond Locks count as 100 and are broken into change.
  function payLocks(ws, cost) {
    const p = ws.profile, wl = p.inventory[WORLD_LOCK] || 0, dl = p.inventory[DIAMOND_LOCK] || 0;
    if (wl + dl * 100 < cost) return false;
    const breakUp = Math.max(0, Math.ceil((cost - wl) / 100));
    if (breakUp) { removeItem(p, DIAMOND_LOCK, breakUp); addItem(p, WORLD_LOCK, breakUp * 100); }
    removeItem(p, WORLD_LOCK, cost); return true;
  }
  const priceText = (d) => (d.per ? `${d.price} for 1 World Lock` : `${d.price} World Lock${d.price === 1 ? '' : 's'} each`);

  function vending(ws, x, y, d) {
    const p = ws.profile, it = d.item && getItem(d.item), sells = it && d.stock > 0 && d.price > 0;
    const rows = [], mine = manages(ws, d);
    if (it) rows.push({ t: 'item', id: d.item, text: it.name, sub: `${d.stock} in stock${d.price ? ' · ' + priceText(d) : ' · no price set'}` });
    if (mine) {
      if (!it) rows.push({ t: 'text', text: 'Tap the item you want to sell.' }, { t: 'picker', action: 'stock', filter: 'trade' });
      else rows.push(
        { t: 'number', name: 'price', label: 'Price', value: d.price, min: 0, max: MAX_PRICE },
        { t: 'choice', name: 'per', label: 'Sold as', value: d.per ? 1 : 0, options: [[0, 'World Locks for each item'], [1, 'Items for one World Lock']] },
        { t: 'buttons', items: [['fill', `Add all (${p.inventory[d.item] || 0})`], ['empty', 'Take the stock back']] },
      );
      rows.push({ t: 'text', text: `Earned: ${d.earned} World Lock${d.earned === 1 ? '' : 's'}` });
      if (d.earned) rows.push({ t: 'buttons', items: [['earn', 'Collect earnings', 'go']] });
    } else if (sells) {
      const wl = (p.inventory[WORLD_LOCK] || 0) + (p.inventory[DIAMOND_LOCK] || 0) * 100;
      rows.push({ t: 'number', name: 'n', label: d.per ? 'World Locks to spend' : 'How many?', value: 1, min: 1, max: d.per ? Math.max(1, Math.floor(d.stock / d.price)) : d.stock }, { t: 'note', text: `You have ${wl} World Locks.` });
    } else rows.push({ t: 'text', text: 'Out of order. Nothing for sale right now.' });
    const seen = { item: d.item, price: d.price, per: d.per }; // a price change after opening voids the purchase
    g.dialogs.open(ws, { key: 'vending', title: 'Vending Machine', icon: 'vending', rows, ok: mine ? (it ? 'Save' : null) : sells ? 'Buy' : null, cancel: 'Close' }, guard(ws, x, y, d, (b, f) => {
      if (manages(ws, d)) {
        const [cmd, arg] = b.split(':'), id = Number(arg);
        if (cmd === 'stock' && !d.item && isTradeable(id) && hasItem(p, id)) { d.item = id; cmdFill(); }
        else if (d.item) {
          d.price = f.int('price', 0, MAX_PRICE); d.per = f.int('per', 0, 1) === 1;
          if (cmd === 'fill') cmdFill();
          if (cmd === 'empty') { if (!canHold(p, d.item)) g.say(ws, 'Your backpack is full.'); else { addItem(p, d.item, d.stock); d.stock = 0; d.item = null; d.price = 0; } }
        }
        if (cmd === 'earn' && d.earned) { if (!canHold(p, WORLD_LOCK)) g.say(ws, 'Your backpack is full.'); else { addItem(p, WORLD_LOCK, d.earned); d.earned = 0; } }
        g.refresh(ws); changed(ws, x, y); g.saveRoom(ws.roomRef, ws);
        if (cmd !== 'ok') again(vending, ws, x, y, d);
        return;
      }
      if (b !== 'ok' || d.item !== seen.item || d.price !== seen.price || d.per !== seen.per || !d.item || d.price < 1) return g.say(ws, 'This machine just changed. Nothing was bought.');
      if (g.needsAccount(ws, 'buy from other players')) return;
      const n = f.int('n', 1, MAX_STOCK), count = d.per ? n * d.price : n, cost = d.per ? n : n * d.price;
      if (count > d.stock) return g.say(ws, 'Not enough in stock.');
      if (!canHold(p, d.item)) return g.say(ws, 'Your backpack is full.');
      if (!payLocks(ws, cost)) return g.say(ws, `You need ${cost} World Locks for that.`);
      const name = getItem(d.item).name;
      d.stock -= count; d.earned += cost; addItem(p, d.item, count);
      g.refresh(ws); changed(ws, x, y); g.saveRoom(ws.roomRef, ws); g.track(ws, 'vend', 1);
      g.tellRoom(ws.roomRef, `${p.name} bought ${count} ${name} for ${cost} World Lock${cost === 1 ? '' : 's'}.`, ws);
      const o = g.find(d.owner); if (o && o.roomRef !== ws.roomRef) g.say(o, `${p.name} bought ${count} ${name} from your machine in ${ws.roomRef.world.name}.`);
    }));
    function cmdFill() { const n = Math.min(p.inventory[d.item] || 0, MAX_STOCK - d.stock); if (n > 0 && removeItem(p, d.item, n)) d.stock += n; }
  }

  function display(ws, x, y, d) {
    const mine = manages(ws, d), it = d.item && getItem(d.item);
    const rows = it ? [{ t: 'item', id: d.item, text: it.name, sub: `Shown by ${d.owner}`, ...(mine ? { btn: ['take', 'Take back'] } : {}) }] : mine ? [{ t: 'text', text: 'Tap an item to put it on show.' }, { t: 'picker', action: 'put', filter: 'trade' }] : [{ t: 'note', text: 'Nothing on show.' }];
    g.dialogs.open(ws, { title: 'Display Block', icon: 'display', rows, cancel: 'Close' }, guard(ws, x, y, d, (b) => {
      if (!manages(ws, d)) return;
      const [cmd, arg] = b.split(':'), id = Number(arg);
      if (cmd === 'put' && !d.item && isTradeable(id) && removeItem(ws.profile, id, 1)) d.item = id;
      else if (cmd === 'take' && d.item) { if (!canHold(ws.profile, d.item)) return g.say(ws, 'Your backpack is full.'); addItem(ws.profile, d.item, 1); d.item = null; } else return;
      g.refresh(ws); changed(ws, x, y); g.saveRoom(ws.roomRef, ws);
    }));
  }

  function mannequin(ws, x, y, d) {
    const mine = manages(ws, d), worn = Object.values(d.wear), p = ws.profile;
    g.dialogs.open(ws, { key: 'mannequin', title: 'Mannequin', icon: 'mannequin', rows: [
      { t: 'heading', text: mine ? 'Wearing: tap to take off' : 'Wearing' }, { t: 'grid', cells: worn.map((id) => ({ id, n: 1, ...(mine ? { action: `off:${id}` } : {}) })), empty: 'Nothing.' },
      ...(mine ? [{ t: 'heading', text: 'Tap clothes to put them on' }, { t: 'picker', action: 'on', filter: 'wear' }] : []),
    ], cancel: 'Close' }, guard(ws, x, y, d, (b) => {
      if (!manages(ws, d)) return;
      const [cmd, arg] = b.split(':'), id = Number(arg), it = getItem(id);
      if (cmd === 'on' && it && it.kind === 'cosmetic' && it.slot !== 'pet') { if (d.wear[it.slot]) g.say(ws, 'Take the old one off first.'); else if (removeItem(p, id, 1)) d.wear[it.slot] = id; }
      else if (cmd === 'off' && it && d.wear[it.slot] === id) { if (!canHold(p, id)) g.say(ws, 'Your backpack is full.'); else { delete d.wear[it.slot]; addItem(p, id, 1); } }
      g.refresh(ws); changed(ws, x, y); g.saveRoom(ws.roomRef, ws); again(mannequin, ws, x, y, d);
    }));
  }
  // Pulls in one kind of dropped item. Only works in the owner's own world, so
  // it can't be used to grab what people drop elsewhere.
  const MAGNET_RANGE = 8, MAGNET_MAX = 5000;
  function collector(ws, x, y, d) {
    if (!manages(ws, d)) return g.say(ws, `This magnet belongs to ${d.owner}.`);
    const it = d.item && getItem(d.item), p = ws.profile;
    g.dialogs.open(ws, { key: 'collector', title: 'Item Magnet', icon: 'collector', rows: [
      { t: 'note', text: `Collects one kind of dropped item within ${MAGNET_RANGE} blocks, in a world that you own.` },
      ...(it ? [{ t: 'item', id: d.item, text: it.name, sub: `${d.n} of ${MAGNET_MAX} collected` }, { t: 'buttons', items: d.n ? [['take', 'Take everything', 'go']] : [['reset', 'Choose another item']] }] : [{ t: 'heading', text: 'Tap the item to collect' }, { t: 'picker', action: 'pick', filter: 'trade' }]),
    ], cancel: 'Close' }, guard(ws, x, y, d, (b) => {
      if (!manages(ws, d)) return;
      const [cmd, arg] = b.split(':'), id = Number(arg);
      if (cmd === 'pick' && !d.item && isTradeable(id) && hasItem(p, id)) d.item = id;
      else if (cmd === 'take' && d.n) { if (!canHold(p, d.item)) g.say(ws, 'Your backpack is full.'); else { addItem(p, d.item, d.n); d.n = 0; } }
      else if (cmd === 'reset' && !d.n) d.item = null;
      g.refresh(ws); changed(ws, x, y); g.saveRoom(ws.roomRef, ws); again(collector, ws, x, y, d);
    }));
  }
  let pulled = 0;
  function tick(now) {
    if (now - pulled < 1500) return;
    pulled = now;
    for (const room of g.rooms.values()) {
      if (!room.drops.size || !room.world.owner) continue;
      for (const [k, d] of Object.entries(room.world.tiles)) {
        if (d.k !== 'collector' || !d.item || d.n >= MAGNET_MAX || room.world.owner !== d.owner) continue;
        const [x, y] = k.split(',').map(Number);
        for (const [id, e] of room.drops) {
          if (e.kind !== 'item' || e.item !== d.item || now - e.born < 1200 || d.n + e.count > MAGNET_MAX) continue;
          if (Math.abs(e.x - x - 0.5) <= MAGNET_RANGE && Math.abs(e.y - y - 0.5) <= MAGNET_RANGE) { d.n += e.count; g.despawnDrop(room, id); room.markDirty(); }
        }
      }
    }
  }

  const BOX_SLOTS = 40;
  function storage(ws, x, y, d) {
    if (!manages(ws, d)) return g.say(ws, `This box belongs to ${d.owner}.`);
    const ids = Object.keys(d.items).map(Number);
    g.dialogs.open(ws, { key: 'storage', title: 'Storage Box', icon: 'storage', wide: true, rows: [
      { t: 'choice', name: 'n', label: 'Move', value: ws.boxStep || 0, options: [[0, 'Everything'], [1, 'One'], [10, 'Ten'], [100, 'A hundred']] },
      { t: 'heading', text: `In the box (${ids.length} of ${BOX_SLOTS}): tap to take out` }, { t: 'grid', cells: ids.map((id) => ({ id, n: d.items[id], action: `out:${id}` })), empty: 'The box is empty.' },
      { t: 'heading', text: 'Your backpack: tap to put in' }, { t: 'picker', action: 'in', filter: 'trade' },
    ], cancel: 'Close' }, guard(ws, x, y, d, (b, f) => {
      if (!manages(ws, d)) return;
      const [cmd, arg] = b.split(':'), id = Number(arg), step = ws.boxStep = f.int('n', 0, 100), p = ws.profile;
      if (cmd === 'in' && isTradeable(id)) {
        const n = Math.min(p.inventory[id] || 0, step || Infinity);
        if (!d.items[id] && ids.length >= BOX_SLOTS) g.say(ws, 'The box is full.'); else if (n > 0 && removeItem(p, id, n)) d.items[id] = (d.items[id] || 0) + n;
      } else if (cmd === 'out' && Object.hasOwn(d.items, id)) {
        const n = Math.min(d.items[id], step || Infinity);
        if (!canHold(p, id)) g.say(ws, 'Your backpack is full.'); else { addItem(p, id, n); if (!(d.items[id] -= n)) delete d.items[id]; }
      }
      g.refresh(ws); ws.roomRef.markDirty(); g.saveRoom(ws.roomRef, ws); again(storage, ws, x, y, d);
    }));
  }

  function donation(ws, x, y, d) {
    const mine = manages(ws, d);
    const rows = mine
      ? d.list.length ? [...d.list.map((e) => ({ t: 'item', id: e.id, text: `${e.n} × ${getItem(e.id).name}`, sub: e.note ? `${e.from}: “${e.note}”` : `From ${e.from}` })), { t: 'buttons', items: [['take', 'Collect all', 'go']] }] : [{ t: 'note', text: 'No donations yet.' }]
      : [{ t: 'text', text: `Leave something for ${d.owner}. Tap an item to give one.` }, { t: 'input', name: 'note', label: 'Note (optional)', max: 80 }, { t: 'number', name: 'n', label: 'How many?', value: 1, min: 1, max: 9999 }, { t: 'picker', action: 'give', filter: 'trade' }];
    g.dialogs.open(ws, { title: 'Donation Box', icon: 'donation', rows, cancel: 'Close' }, guard(ws, x, y, d, (b, f) => {
      const [cmd, arg] = b.split(':'), id = Number(arg), p = ws.profile;
      if (cmd === 'take' && manages(ws, d)) { d.list = d.list.filter((e) => { if (!canHold(p, e.id)) return true; addItem(p, e.id, e.n); return false; }); if (d.list.length) g.say(ws, 'Your backpack is full: some gifts are still in the box.'); }
      else if (cmd === 'give' && isTradeable(id)) {
        if (g.needsAccount(ws, 'give things to other players')) return;
        if (d.list.length >= 20) return g.say(ws, 'This box is full.');
        const n = Math.min(f.int('n', 1, 9999), p.inventory[id] || 0); if (!removeItem(p, id, n)) return;
        d.list.push({ from: p.name, id, n, note: g.cleanChat(f.str('note', 80)) }); g.say(ws, `You donated ${n} ${getItem(id).name}. Thank you!`);
      } else return;
      g.refresh(ws); changed(ws, x, y); g.saveRoom(ws.roomRef, ws);
    }));
  }

  // Mailboxes: everyone writes, only the owner reads. Boards: everyone reads.
  const paper = (title, icon, secret, max) => function show(ws, x, y, d) {
    const mine = manages(ws, d), rows = [], may = () => mine || !d.only || g.canBuildAt(ws, x, y);
    if (mine || !secret) { for (const [i, e] of [...d.list.entries()].reverse()) rows.push({ t: 'player', name: e.from, sub: e.text, btns: mine ? [[`del:${i}`, 'Remove', 'red']] : [] }); if (!d.list.length) rows.push({ t: 'note', text: secret ? 'No letters.' : 'Nothing here yet.' }); }
    if (!may()) rows.push({ t: 'note', text: 'Only players with access can post here.' });
    else if (!(mine && secret)) rows.push({ t: 'input', name: 'text', label: secret ? `Write to ${d.owner}` : 'Add a message', max: 120 });
    if (mine && !secret) rows.push({ t: 'buttons', items: [['only', d.only ? 'Let everyone post' : 'Let only players with access post']] });
    g.dialogs.open(ws, { key: title, title, icon, rows, ok: (mine && secret) || !may() ? null : 'Post', cancel: 'Close' }, guard(ws, x, y, d, (b, f) => {
      if (b === 'ok') {
        if (!may()) return g.say(ws, 'Only players with access can post here.');
        const text = g.cleanChat(f.str('text', 120)); if (!text || g.needsAccount(ws, 'write messages that stay')) return;
        if (g.isMuted(ws.profile)) return g.say(ws, 'You are muted.');
        if (g.tooFast(ws, 'post', 4, 30000)) return g.say(ws, 'Slow down a little.');
        if (d.list.length >= max) { if (secret) return g.say(ws, 'This mailbox is full.'); d.list.shift(); }
        d.list.push({ from: ws.profile.name, text }); g.say(ws, secret ? 'Letter posted.' : 'Message posted.');
      } else if (b.startsWith('del:') && manages(ws, d)) d.list.splice(Number(b.slice(4)) | 0, 1);
      else if (b === 'only' && !secret && manages(ws, d)) d.only = !d.only; else return;
      changed(ws, x, y); if (!(secret && b === 'ok')) show(ws, x, y, d);
    }));
  };
  const mailbox = paper('Mailbox', 'mail', true, 20), bulletin = paper('Bulletin Board', 'bulletin', false, 30);

  function provider(ws, x, y, d, id) {
    const left = Math.max(0, Math.ceil((d.at - Date.now()) / 1000)), mine = g.canBuildAt(ws, x, y), name = getItem(id).name, may = mine || d.open;
    const when = left ? `Ready in ${Math.floor(left / 60)}m ${left % 60}s.` : 'Ready!';
    if (!may) return g.say(ws, `${name}: ${when} Only players with access can collect.`);
    g.dialogs.open(ws, { title: name, icon: id, rows: [
      { t: 'text', text: when }, ...(left ? [] : [{ t: 'buttons', items: [['collect', 'Collect', 'go']] }]),
      ...(mine ? [{ t: 'check', name: 'open', label: 'Let anyone collect', value: !!d.open }] : []), { t: 'note', text: 'Punching it collects too.' },
    ], ok: mine ? 'Save' : null, cancel: 'Close' }, guard(ws, x, y, d, (b, f) => {
      if (g.canBuildAt(ws, x, y)) { d.open = f.bool('open'); ws.roomRef.markDirty(); if (b === 'ok') g.say(ws, `✔ ${name} saved.`); }
      if (b === 'collect' && Date.now() >= d.at) collect(ws, x, y, id, d);
    }));
  }
  function dice(ws, x, y, d) {
    if (!g.canBuildAt(ws, x, y)) return g.say(ws, d.only ? 'Only players with access can roll this one.' : 'Punch it to roll.');
    g.dialogs.open(ws, { title: 'Dice Block', icon: 'dice', rows: [{ t: 'check', name: 'only', label: 'Only players with access can roll', value: !!d.only }, { t: 'note', text: 'Punch it to roll. Everyone sees the number.' }], ok: 'Save', cancel: 'Cancel' },
      guard(ws, x, y, d, (b, f) => { if (b === 'ok' && g.canBuildAt(ws, x, y)) { d.only = f.bool('only'); ws.roomRef.markDirty(); g.say(ws, '✔ Dice Block saved.'); } }));
  }

  function music(ws, x, y, d) {
    if (!g.canBuildAt(ws, x, y)) return g.say(ws, 'Only players with access can change this note.');
    g.dialogs.open(ws, { title: 'Music Note', icon: 'music', rows: [
      { t: 'choice', name: 'n', label: 'Note', value: d.n, options: NOTES.map((n, i) => [i, n]) }, { t: 'choice', name: 'i', label: 'Instrument', value: d.i, options: INSTRUMENTS.map((n, i) => [i, n]) },
      { t: 'note', text: 'Notes play from left to right, one column at a time. Stack notes in a column for a chord.' },
    ], ok: 'Save', cancel: 'Cancel' }, guard(ws, x, y, d, (b, f) => { if (b === 'ok' && g.canBuildAt(ws, x, y)) { d.n = f.int('n', 0, NOTES.length - 1); d.i = f.int('i', 0, INSTRUMENTS.length - 1); changed(ws, x, y); } }));
  }

  function passdoor(ws, x, y, d, configure = false) {
    if (configure && g.canBuildAt(ws, x, y)) {
      return g.dialogs.open(ws, { title: 'Password Door', icon: 'door', rows: [{ t: 'input', name: 'target', label: 'Leads to (a world, or :LABEL of a door here)', value: d.target, max: 40 }, { t: 'input', name: 'pass', label: 'Password', value: d.pass, max: 24 }], ok: 'Save', cancel: 'Cancel' }, guard(ws, x, y, d, (b, f) => { if (b === 'ok' && g.canBuildAt(ws, x, y)) { d.target = f.str('target', 40); d.pass = f.str('pass', 24); ws.roomRef.markDirty(); g.say(ws, '✔ Door saved.'); } }));
    }
    if (!d.pass) return g.say(ws, 'This door has no password yet.');
    g.dialogs.open(ws, { title: 'Password Door', icon: 'door', rows: [{ t: 'input', name: 'pass', label: 'What’s the password?', max: 24 }], ok: 'Enter', cancel: 'Cancel', focus: 'pass' }, guard(ws, x, y, d, (b, f) => {
      if (b !== 'ok') return;
      if (g.tooFast(ws, 'pass', 5, 30000)) return g.say(ws, 'Too many tries. Wait a moment.');
      if (f.str('pass', 24).toLowerCase() !== d.pass.toLowerCase()) return g.say(ws, 'Wrong password!');
      g.travel(ws, x, y, d.target);
    }));
  }

  return { tick, setMeta, jam, publicTiles, placed, holds, broken, punched, open, configure: (ws, x, y) => { const d = data(ws.roomRef.world, x, y); if (d && d.k === 'passdoor') { passdoor(ws, x, y, d, true); return true; } return open(ws, x, y); } };
}
