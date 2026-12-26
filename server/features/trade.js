// Player trading. Both sides see the same offer; any change clears both
// "accept" marks and replaces both dialogs, so an accept can only ever apply to
// the offer that was on screen. Everything is checked again before the swap.
import { getItem, isTradeable } from '../../shared/items.js';
import { isGuest } from '../../shared/guests.js';
import { addItem, removeItem, hasItem, canHold } from '../profiles.js';

const MAX_OFFER = 4;

export function makeTrade(g) {
  const requests = new Map(); // "from>to" (player ids) -> time asked

  function request(ws, other) {
    if (other === ws || g.needsAccount(ws, 'trade with other players')) return;
    if (!other || other.roomRef !== ws.roomRef) return g.say(ws, 'That player is no longer here.');
    if (isGuest(other.profile.name)) return g.say(ws, `${other.profile.name} is a guest. They can trade once they have an account.`);
    if (ws.trade || other.trade) return g.say(ws, ws.trade ? 'You are already trading.' : `${other.profile.name} is busy trading.`);
    if ((other.profile.blocked || []).includes(ws.profile.name)) return g.say(ws, `${other.profile.name} isn't accepting trades.`);
    const back = `${other.player.id}>${ws.player.id}`, mine = `${ws.player.id}>${other.player.id}`, asked = requests.get(back);
    if (asked && Date.now() - asked < 60000) { requests.delete(back); return begin(ws, other); }
    if (Date.now() - (requests.get(mine) || 0) < 5000) return g.say(ws, 'You just asked. Give them a moment.');
    if (requests.size > 500) for (const [k, at] of requests) if (Date.now() - at > 60000) requests.delete(k);
    requests.set(mine, Date.now());
    g.say(ws, `Trade request sent to ${other.profile.name}.`);
    g.say(other, `${ws.profile.name} wants to trade. Wrench them and choose Trade, or type /trade ${ws.profile.name}.`);
  }

  function begin(a, b) {
    const side = (ws) => ({ ws, offer: new Map(), world: false, ok: false, sure: false, picking: null });
    const t = { sides: [side(a), side(b)], done: false };
    a.trade = b.trade = t;
    g.dialogs.close(a); g.dialogs.close(b);
    draw(t);
  }

  function cancel(t, why) {
    if (!t || t.done) return;
    t.done = true;
    for (const s of t.sides) { s.ws.trade = null; g.dialogs.close(s.ws); g.say(s.ws, why); }
  }

  const world = (ws) => ws.roomRef && ws.roomRef.world;
  function draw(t) { for (const s of t.sides) drawFor(t, s); }
  function drawFor(t, me) {
    const them = t.sides.find((s) => s !== me), ws = me.ws, confirm = t.sides.every((s) => s.ok);
    const col = (s, mine) => ({
      title: mine ? 'You give' : `${s.ws.profile.name} gives`, ok: confirm ? s.sure : s.ok,
      rows: [
        ...(s.offer.size || s.world ? [] : [{ t: 'note', text: 'Nothing yet' }]),
        ...(s.world ? [{ t: 'text', text: `The world ${world(s.ws).name}` }] : []),
        ...[...s.offer].map(([id, n]) => ({ t: 'item', id, text: `${n} × ${getItem(id).name}`, ...(mine && !confirm ? { btn: [`drop:${id}`, 'Remove'] } : {}) })),
      ],
    });
    const rows = [{ t: 'cols', cols: [col(me, true), col(them, false)] }];
    let ok = 'Accept', spec = {};
    if (confirm) {
      rows.push({ t: 'text', text: me.sure ? `Waiting for ${them.ws.profile.name} to confirm…` : 'Check both sides once more. This can’t be undone.' });
      ok = me.sure ? null : 'Confirm trade';
    } else if (me.picking) {
      const have = ws.profile.inventory[me.picking] || 0;
      rows.push({ t: 'item', id: me.picking, text: getItem(me.picking).name, sub: `You have ${have}` });
      rows.push({ t: 'number', name: 'n', label: 'How many?', value: Math.min(have, me.offer.get(me.picking) || 1), min: 1, max: have });
      ok = null; spec.focus = 'n'; spec.enter = 'put';
      rows.push({ t: 'buttons', items: [['put', 'Add to offer', 'go'], ['back', 'Back']] });
    } else {
      if (me.ok) rows.push({ t: 'text', text: `Waiting for ${them.ws.profile.name} to accept…` });
      if (world(ws) && world(ws).owner === ws.profile.name) rows.push({ t: 'buttons', items: [['world', me.world ? 'Keep this world' : 'Offer this world']] });
      if (me.offer.size < MAX_OFFER) rows.push({ t: 'heading', text: 'Tap an item to offer it' }, { t: 'picker', action: 'add', filter: 'trade' });
      if (me.ok) ok = null;
    }
    g.dialogs.open(ws, { key: 'trade', title: `Trade with ${them.ws.profile.name}`, icon: 'trade', wide: true, rows, ok, cancel: 'Cancel trade', ...spec,
      onClose: () => cancel(t, `${ws.profile.name} cancelled the trade.`) }, (b, f) => act(t, me, b, f));
  }

  function changed(t) { for (const s of t.sides) { s.ok = false; s.sure = false; } draw(t); }

  function act(t, me, button, f) {
    if (t.done) return;
    const ws = me.ws, inv = ws.profile.inventory, [cmd, arg] = button.split(':'), id = Number(arg);
    const locked = t.sides.every((s) => s.ok); // confirm stage: only confirming or cancelling is possible
    if (cmd === 'ok') {
      if (!locked) {
        if (!t.sides.some((s) => s.offer.size || s.world)) { g.say(ws, 'Both sides are empty.'); return drawFor(t, me); }
        me.ok = true; return draw(t);
      }
      me.sure = true;
      return t.sides.every((s) => s.sure) ? finish(t) : draw(t);
    }
    if (locked) return drawFor(t, me);
    if (cmd === 'add' && isTradeable(id) && inv[id] > 0 && (me.offer.size < MAX_OFFER || me.offer.has(id))) {
      if (inv[id] === 1) { me.offer.set(id, 1); return changed(t); }
      me.picking = id; return drawFor(t, me);
    }
    if (cmd === 'back') { me.picking = null; return drawFor(t, me); }
    if (cmd === 'put' && me.picking) {
      const pid = me.picking, have = inv[pid] || 0; me.picking = null;
      if (have > 0) me.offer.set(pid, f.int('n', 1, have));
      return changed(t);
    }
    if (cmd === 'drop' && me.offer.delete(id)) return changed(t);
    if (cmd === 'world' && world(ws) && world(ws).owner === ws.profile.name) { me.world = !me.world; return changed(t); }
    drawFor(t, me);
  }

  function finish(t) {
    const [a, b] = t.sides;
    const fail = (why) => cancel(t, `Trade cancelled: ${why}`);
    if (!a.ws.roomRef || a.ws.roomRef !== b.ws.roomRef) return fail('you are in different worlds.');
    for (const s of t.sides) {
      for (const [id, n] of s.offer) if (!hasItem(s.ws.profile, id, n)) return fail(`${s.ws.profile.name} no longer has the items.`);
      if (s.world && world(s.ws).owner !== s.ws.profile.name) return fail('the world changed owner.');
    }
    // room for what arrives, counting the slots that empty first
    for (const [s, o] of [[a, b], [b, a]]) {
      const after = { ...s.ws.profile, inventory: { ...s.ws.profile.inventory } };
      for (const [id, n] of s.offer) if (!(after.inventory[id] -= n)) delete after.inventory[id];
      if (!canHold(after, ...o.offer.keys())) return fail(`${s.ws.profile.name}'s backpack is full.`);
    }
    t.done = true;
    for (const s of t.sides) for (const [id, n] of s.offer) removeItem(s.ws.profile, id, n);
    for (const [s, o] of [[a, b], [b, a]]) for (const [id, n] of s.offer) addItem(o.ws.profile, id, n);
    for (const [s, o] of [[a, b], [b, a]]) if (s.world) g.worlds.setOwner(s.ws.roomRef, o.ws);
    for (const s of t.sides) {
      s.ws.trade = null; g.dialogs.close(s.ws);
      g.track(s.ws, 'trade', 1); g.refresh(s.ws);
      g.say(s.ws, '✔ Trade complete.');
    }
    g.tellRoom(a.ws.roomRef, `${a.ws.profile.name} and ${b.ws.profile.name} traded.`, a.ws);
  }

  return { request, leave: (ws) => { if (ws.trade) cancel(ws.trade, `Trade cancelled: ${ws.profile.name} left.`); } };
}
