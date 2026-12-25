// The Furnace: turns ore into bars, and bars and gems into gear. The recipes
// are in shared/recipes.js. The browser only names one; everything is checked here.
import { getItem } from '../../shared/items.js';
import { SMELTING } from '../../shared/recipes.js';
import { addItem, removeItem, hasItem, canHold, wearNew } from '../profiles.js';

const TABS = [['smelt', 'Smelt'], ['gear', 'Gear'], ['other', 'Other']], TIMES = [1, 5, 25];

export function makeFurnace(g) {
  function open(ws, x, y, tab = 'smelt', times = 1) {
    const room = ws.roomRef, id = room.world.get(x, y, 'fg'), p = ws.profile, have = (i) => p.inventory[i] || 0;
    const list = SMELTING.map((r, i) => [r, i]).filter(([r]) => r.tab === tab), one = tab === 'gear';
    const n = one ? 1 : times;
    g.dialogs.open(ws, { key: 'furnace', title: 'Furnace', icon: id, wide: true, rows: [
      { t: 'buttons', items: TABS.map(([k, label]) => [`tab:${k}`, label, k === tab ? 'sel' : undefined]) },
      ...(one ? [] : [{ t: 'buttons', items: TIMES.map((k) => [`times:${k}`, k === 1 ? 'Once' : `${k} times`, k === times ? 'sel' : undefined]) }]),
      ...list.map(([r, i]) => ({
        t: 'item', id: r.output[0], text: `${r.output[1] * n > 1 ? `${r.output[1] * n} × ` : ''}${getItem(r.output[0]).name}`,
        sub: r.inputs.map(([k, c]) => `${getItem(k).name} ${have(k).toLocaleString('en')}/${c * n}`).join(' · '),
        btn: [`make:${i}`, tab === 'smelt' ? 'Smelt' : 'Make', 'go'], off: r.inputs.some(([k, c]) => have(k) < c * n),
      })),
      { t: 'note', text: 'Ore lies under the wilderness. The deeper you dig, the better it gets.' },
    ], cancel: 'Close' }, (b) => {
      if (ws.roomRef !== room || room.world.get(x, y, 'fg') !== id || !g.near(ws, x, y)) return g.say(ws, 'You walked away from the furnace.');
      const [cmd, arg] = b.split(':');
      if (cmd === 'tab' && TABS.some(([k]) => k === arg)) return open(ws, x, y, arg, times);
      if (cmd === 'times' && TIMES.includes(Number(arg))) return open(ws, x, y, tab, Number(arg));
      const r = cmd === 'make' && SMELTING[Number(arg)];
      if (r && r.tab === tab) make(ws, r, n);
      open(ws, x, y, tab, times);
    });
  }
  function make(ws, r, n) {
    const p = ws.profile, [out, count] = r.output;
    if (r.inputs.some(([id, c]) => !hasItem(p, id, c * n))) return g.say(ws, 'You don’t have everything for that.');
    if (!canHold(p, out) && !r.inputs.some(([id, c]) => p.inventory[id] === c * n)) return g.say(ws, 'Your backpack is full.');
    for (const [id, c] of r.inputs) removeItem(p, id, c * n);
    addItem(p, out, count * n); const worn = wearNew(p, out); g.gainXp(ws, (r.xp || 1) * n); g.track(ws, 'smelt', n); g.refresh(ws);
    g.send(ws, { t: 'system', sound: 'forge', text: `🔥 You made ${count * n > 1 ? `${count * n} × ` : ''}${getItem(out).name}.${worn}` });
  }
  return { open };
}
