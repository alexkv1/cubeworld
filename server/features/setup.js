// What the Wrench opens on doors, signs and the machines that are switched on
// and off. Access is checked when a dialog opens and again when it is saved.
import { blockSpecial, WEATHER_KIND } from '../../shared/blocks.js';
import { getItem } from '../../shared/items.js';

const SIGN_MAX = 140;
// Blocks without settings say what they do instead.
const WORKS = {
  bounce: 'Jump on it to fly up.', platform: 'Jump up through it and stand on top.', spike: 'Touching it hurts.', checkpoint: 'Walk through it to come back here when you get hurt.',
};

export function makeSetup(g) {
  const key = (x, y) => `${x},${y}`;
  // The other doors whose labels work from here; in the Open World only nearby ones do (see arriveAt).
  const otherDoors = (w, x, y) => Object.entries(w.doors).filter(([k, o]) => k !== key(x, y) && o.label && (!w.open || Math.abs(parseInt(k, 10) - x) <= 60)).map(([, o]) => o);
  // Runs `fn` only if the same kind of block still stands there and the player
  // is near it and may still change it.
  const guard = (ws, x, y, id, fn) => {
    const room = ws.roomRef;
    return (b, f) => {
      if (ws.roomRef !== room || room.world.get(x, y, 'fg') !== id || !g.near(ws, x, y)) return g.say(ws, 'Too far away.');
      if (!g.canBuildAt(ws, x, y)) return g.say(ws, 'You no longer have access here.');
      fn(b, f, room);
    };
  };

  function door(ws, x, y, id, sp) {
    const w = ws.roomRef.world, d = w.doors[key(x, y)] || {}, name = getItem(id).name, gate = sp === 'gate';
    if (!g.canBuildAt(ws, x, y)) return g.say(ws, `Only players with access can set up this ${name.toLowerCase()}.`);
    const others = otherDoors(w, x, y).map((o) => `:${o.label}`);
    const locked = gate ? !w.doors[key(x, y)] || !!d.locked : !!d.locked; // a new entrance is closed to strangers
    g.dialogs.open(ws, { title: name, icon: id, focus: gate ? undefined : 'target', rows: [
      ...(gate ? [] : [
        { t: 'input', name: 'target', label: 'Where it leads', value: d.target, max: 40, ph: 'WORLD, WORLD:LABEL or :LABEL' },
        { t: 'note', text: `Type a world’s name, or : and the label of another door here. Leave it empty for the main door.${others.length ? ` Labels here: ${others.slice(0, 8).join(', ')}` : ''}` },
        { t: 'input', name: 'label', label: `This ${name.toLowerCase()}’s label`, value: d.label, max: 24, ph: 'A name of its own' },
        { t: 'check', name: 'outside', label: 'Doors in other worlds, and other people’s doors, can lead here', value: !!d.outside },
      ]),
      { t: 'check', name: 'locked', label: gate ? 'Only players with access may pass' : 'Only players with access may use it', value: locked },
    ], ok: 'Save', cancel: 'Cancel' }, guard(ws, x, y, id, (b, f, room) => {
      if (b !== 'ok') return;
      const next = gate ? { target: '', label: '', locked: f.bool('locked') } : { target: f.str('target', 40), label: f.str('label', 24).replace(/:/g, ''), locked: f.bool('locked'), outside: f.bool('outside') };
      w.doors[key(x, y)] = next; room.markDirty();
      g.broadcast(room, { t: 'doordata', x, y, door: next });
      const here = (label) => otherDoors(w, x, y).some((o) => o.label.toLowerCase() === label.toLowerCase());
      if (next.target[0] === ':' && !here(next.target.slice(1))) g.say(ws, `Saved, but no door here has the label “${next.target.slice(1)}” yet.`);
      else if (next.label && here(next.label)) g.say(ws, `Saved, but another door here has the label “${next.label}” too.`);
      else g.say(ws, `✔ ${name} saved.`);
    }));
  }

  function sign(ws, x, y, id) {
    const text = ws.roomRef.world.signs[key(x, y)] || '';
    if (!g.canBuildAt(ws, x, y)) return g.send(ws, { t: 'signtext', x, y, text: text || '(blank sign)' }); // others just read it
    g.dialogs.open(ws, { title: 'Sign', icon: id, focus: 'text', rows: [
      { t: 'area', name: 'text', label: 'Message', value: text, max: SIGN_MAX, ph: 'What should this sign say?', look: 'sign' },
      { t: 'note', text: `Up to ${SIGN_MAX} characters. Everyone can read it.` },
    ], ok: 'Save', cancel: 'Cancel' }, guard(ws, x, y, id, (b, f, room) => {
      if (b !== 'ok') return;
      const now = room.world.signs[key(x, y)] = f.str('text', SIGN_MAX); room.markDirty();
      g.broadcast(room, { t: 'signdata', x, y, text: now }); g.say(ws, '✔ Sign saved.');
    }));
  }

  // A machine for the whole world with one switch.
  function machine(ws, x, y, id, { on, label, about, set }) {
    const name = getItem(id).name;
    if (!g.canBuildAt(ws, x, y)) return g.say(ws, `${name}: ${on ? 'on' : 'off'}.`);
    g.dialogs.open(ws, { title: name, icon: id, rows: [{ t: 'check', name: 'on', label, value: on }, { t: 'note', text: about }], ok: 'Save', cancel: 'Cancel' }, guard(ws, x, y, id, (b, f, room) => {
      if (b === 'ok' && f.bool('on') !== on) set(room, f.bool('on'));
      if (b === 'ok') g.say(ws, `✔ ${name} is ${f.bool('on') ? 'on' : 'off'}.`);
    }));
  }

  // -> true if the block had something to show
  function open(ws, x, y) {
    const w = ws.roomRef.world, id = w.get(x, y, 'fg'), sp = blockSpecial(id);
    if (sp === 'door' || sp === 'portal' || sp === 'gate') door(ws, x, y, id, sp);
    else if (sp === 'sign') sign(ws, x, y, id);
    else if (sp === 'maindoor') { if (w.open) g.bases.open(ws); else g.worlds.worldLock(ws); }
    else if (sp === 'weather') machine(ws, x, y, id, { on: w.meta.weather === WEATHER_KIND[id], label: 'Turn this weather on', about: 'Changes the sky for everyone here. One weather machine works at a time. Punching it does the same.', set: (room, on) => g.blocks.setMeta(room, 'weather', on ? WEATHER_KIND[id] : null) });
    else if (sp === 'jammer') machine(ws, x, y, id, { on: !!w.meta.jammed, label: 'Hide this world from the busy-worlds list', about: 'Players who know the name can still come in. Punching it does the same.', set: g.blocks.jam });
    else if (WORKS[sp]) g.say(ws, `${getItem(id).name}: ${WORKS[sp]} It has no settings.`);
    else return false;
    return true;
  }
  return { open };
}
