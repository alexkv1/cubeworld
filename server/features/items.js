// Items you use by hand: growth spray, door mover, fireworks, food, and the
// fishing rod.
import { blockSpecial, MAIN_DOOR, isSolid } from '../../shared/blocks.js';
import { getItem, FISH, WORM, LURE, SPRAY, ROD } from '../../shared/items.js';
import { addItem, removeItem, hasItem, canHold } from '../profiles.js';

const WATER = 15, BITE_WINDOW = 2200;

export function makeItems(g) {
  function use(ws, item, x, y, player, point) {
    const d = getItem(item), room = ws.roomRef;
    if (!d || !room) return;
    if (d.util === 'rod') return cast(ws, x, y);
    if (d.kind !== 'consumable' || !hasItem(ws.profile, item)) return;
    if (g.tooFast(ws, 'use', 8, 4000)) return;
    const eat = () => { removeItem(ws.profile, item, 1); g.refresh(ws); };
    switch (d.use) {
      case 'spray': {
        const t = room.world.trees.find((q) => q.x === x && q.y === y);
        if (!t || !g.near(ws, x, y)) return g.say(ws, 'Use the spray on a growing tree.');
        if (!g.canBuildAt(ws, x, y)) return g.say(ws, g.lockedText(ws, x, y));
        if (Date.now() - t.planted >= t.growSeconds * 1000) return g.say(ws, 'This tree is already grown.');
        t.planted -= d.seconds * 1000; eat(); room.markDirty();
        g.broadcast(room, { t: 'tree_update', ...g.treeView(t) }); g.broadcast(room, { t: 'fx', k: 'spray', x: x + 0.5, y: y + 0.5 });
        g.track(ws, 'spray', 1); return;
      }
      case 'doormover': return moveDoor(ws, x, y, eat);
      case 'firework': case 'confetti': eat(); g.broadcast(room, { t: 'fx', k: d.use, x: ws.player.pos[0], y: ws.player.pos[1] - 0.8, seed: (Math.random() * 1e6) | 0 }); return;
      case 'heal': if (!g.mobs.hurting(ws)) return g.say(ws, 'You are already at full health.'); eat(); g.mobs.heal(ws, Math.ceil(g.mobs.full(ws) * d.part)); return;
      case 'boss': return g.mobs.summon(ws, item);
      case 'wand': return g.wands.cast(ws, item, player, point);
      case 'gift': return g.events.openGift(ws, item);
      case 'blast': return blast(ws, item, d);
      case 'megaphone': return g.social.megaphone(ws);
      case 'eat': eat(); g.gainXp(ws, d.xp); g.say(ws, `Yum! +${d.xp} XP`); g.track(ws, 'eat', 1); g.refresh(ws); return;
    }
  }

  // Swaps the natural ground of a world for another kind, after asking.
  function blast(ws, item, d) {
    const room = ws.roomRef, w = room.world;
    if (w.open) return g.say(ws, 'That only works in a world of your own.');
    if (!g.rules(ws)) return g.say(ws, 'Only the world owner can do that.');
    const what = d.info.replace('World owners only: ', '');
    g.dialogs.open(ws, { title: d.name, icon: d.tile, rows: [{ t: 'text', text: what[0].toUpperCase() + what.slice(1) }, { t: 'note', text: 'This can’t be undone.' }], ok: 'Change my world', cancel: 'Cancel' }, (b) => {
      if (b !== 'ok' || ws.roomRef !== room || !g.rules(ws) || !removeItem(ws.profile, item, 1)) return;
      for (const layer of ['fg', 'bg']) { const cells = []; w[layer].forEach((id, i) => { if (d.to[id]) cells.push([i % 100, Math.floor(i / 100), d.to[id]]); }); g.bulkSet(room, ws, cells, layer); }
      g.refresh(ws); g.saveRoom(room, ws); g.tellRoom(room, `${ws.profile.name} gave ${w.name} a makeover!`);
    });
  }

  function moveDoor(ws, x, y, eat) {
    const room = ws.roomRef, w = room.world;
    if (w.open) return g.say(ws, 'That only works in a world of your own.');
    if (!g.rules(ws)) return g.say(ws, 'Only the world owner can move the Main Door.');
    if (!g.near(ws, x, y)) return g.say(ws, 'Too far away.');
    // needs an empty spot with headroom, and nothing we would have to destroy
    if (w.get(x, y, 'fg') !== 0 || w.get(x, y - 1, 'fg') !== 0 || y < 2 || w.trees.some((t) => t.x === x && t.y === y)) return g.say(ws, 'The door needs an empty spot with space above it.');
    const ox = Math.floor(w.spawn.x), oy = Math.floor(w.spawn.y);
    if (w.get(ox, oy, 'fg') !== MAIN_DOOR) return;
    w.set(ox, oy, 0, 'fg', true); w.set(x, y, MAIN_DOOR, 'fg', true);
    w.spawn = { x: x + 0.5, y }; eat();
    g.broadcast(room, { t: 'block', x: ox, y: oy, type: 0, layer: 'fg', by: 0 }); g.broadcast(room, { t: 'block', x, y, type: MAIN_DOOR, layer: 'fg', by: 0 });
    g.broadcast(room, { t: 'spawnpoint', x: x + 0.5, y }); g.saveRoom(room, ws); g.tellRoom(room, `${ws.profile.name} moved the Main Door.`);
  }

  // --- fishing: cast, wait for the bite, click again in time --------------------
  function cast(ws, x, y) {
    const p = ws.profile, room = ws.roomRef;
    if (!hasItem(p, ROD)) return;
    if (ws.fishing) return reel(ws);
    if (room.world.get(x, y, 'fg') !== WATER || !g.near(ws, x, y)) return g.say(ws, 'Cast into water close to you.');
    const bait = hasItem(p, LURE) ? LURE : hasItem(p, WORM) ? WORM : 0;
    if (!bait) return g.say(ws, 'You need bait: buy Worms in the Store, under Tools.');
    if (!(g.perk(p, 'bait') && Math.random() < 0.25)) removeItem(p, bait, 1);
    g.refresh(ws);
    ws.fishing = { room, x, y, from: [...ws.player.pos], luck: getItem(bait).luck, bite: Date.now() + 3000 + Math.random() * 9000, bit: false };
    g.broadcast(room, { t: 'fish', id: ws.player.id, x: x + 0.5, y: y + 0.25 });
  }
  function stop(ws, why) { const f = ws.fishing; if (!f) return; ws.fishing = null; g.broadcast(f.room, { t: 'fish', id: ws.player.id, x: null }); if (why) g.say(ws, why); }
  function reel(ws) {
    const f = ws.fishing, now = Date.now();
    if (!f.bit) return stop(ws, 'You reeled in too early.');
    stop(ws); if (now > f.bite + BITE_WINDOW + 400) return g.say(ws, 'It got away!');
    const pool = FISH.map((x) => ({ ...x, w: f.luck && x.rarity >= 3 ? x.weight * 2 : f.luck && x.rarity === 1 ? x.weight * 0.6 : x.weight }));
    let r = Math.random() * pool.reduce((s, x) => s + x.w, 0); const got = pool.find((x) => (r -= x.w) <= 0) || pool[1];
    if (canHold(ws.profile, got.id)) addItem(ws.profile, got.id, 1); else g.spawnDrop(f.room, 'item', got.id, 1, ws.player.pos[0], ws.player.pos[1] - 0.5);
    g.gainXp(ws, 2 + got.rarity * 3); g.refresh(ws); g.track(ws, 'fish', 1);
    g.say(ws, `🎣 You caught ${/^[AEIOU]/.test(got.name) ? 'an' : 'a'} ${got.name}!`);
    if (got.rarity >= 5) g.tellRoom(f.room, `${ws.profile.name} caught a ${got.name}!`, ws);
  }
  function tick(now) {
    for (const ws of g.online()) {
      const f = ws.fishing; if (!f) continue;
      const [px, py] = ws.player.pos;
      if (ws.roomRef !== f.room || f.room.world.get(f.x, f.y, 'fg') !== WATER) stop(ws);
      else if (Math.abs(px - f.from[0]) > 1 || Math.abs(py - f.from[1]) > 1.5) stop(ws, 'You moved, so the line came in.');
      else if (!f.bit && now >= f.bite) { f.bit = true; f.bite = now; g.broadcast(f.room, { t: 'bite', id: ws.player.id }); }
      else if (f.bit && now > f.bite + BITE_WINDOW + 400) stop(ws, 'It got away!');
    }
  }
  return { use, tick, stop };
}
