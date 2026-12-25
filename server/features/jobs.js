// Jobs: small skill games at a block. The doctor treats a patient at a Clinic
// Bed, the cook makes orders at a Stove. The state of a job stays on the
// server, so the browser can only choose the next step.
import { getItem, MEDKIT, POTION, OMELETTE, CAKE } from '../../shared/items.js';
import { addItem, addGems, removeItem, hasItem, canHold } from '../profiles.js';

const FULL_PAY = 10, DAY = 86400000, PER_LEVEL = 4, MAX_LEVEL = 10; // jobs per day at full pay
const pick = (a) => a[(Math.random() * a.length) | 0], int = (a, b) => a + ((Math.random() * (b - a + 1)) | 0);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

const PATIENTS = [
  ['Grandpa Moss', 'swallowed a marble', 1, 'Marble taken out'], ['Tilly the Baker', 'has a sore tooth in a strange place', 1, 'Tooth found and pulled'],
  ['Captain Brine', 'has a fish hook in the thumb', 1, 'Hook removed'], ['Little Pip', 'ate the wrong mushroom', 2, 'Mushroom removed'],
  ['Miner Doug', 'broke an arm in a cave', 2, 'Bone set'], ['Professor Quill', 'has a gem stuck in one ear', 2, 'Gem taken out'],
  ['Sir Clankalot', 'has a dent where the heart is', 3, 'Heart mended'], ['Madame Orla', 'has a crystal growing on her back', 3, 'Crystal removed'],
];
const STEPS = { chop: '🔪 Chop', stir: '🥄 Stir', fry: '🍳 Fry', bake: '🔥 Bake', salt: '🧂 Season', pour: '🥛 Pour' };
const DISHES = ['Cave Stew', 'Slime Jelly', 'Miner’s Pie', 'Cloud Pancakes', 'Lava Curry', 'Sandy Noodles', 'Moonlight Soup', 'Gem Pudding'];

export function makeJobs(g) {
  const record = (p, job) => { const j = ((p.jobs ||= {})[job] ||= { n: 0, day: 0, today: 0 }), day = Math.floor(Date.now() / DAY); if (j.day !== day) { j.day = day; j.today = 0; } return j; };
  const level = (j) => Math.min(MAX_LEVEL, 1 + Math.floor(j.n / PER_LEVEL));
  function pay(ws, job, base, extra) {
    const p = ws.profile, j = record(p, job), was = level(j), full = j.today < FULL_PAY, gems = Math.round((base + was * 6) * (full ? 1 : 0.2)); let got = `${gems} gems`;
    j.n++; j.today++; addGems(p, gems); g.gainXp(ws, full ? 20 : 4);
    if (full && Math.random() < 0.35 && canHold(p, extra)) { addItem(p, extra, 1); got += ` and ${getItem(extra).name}`; }
    if (level(j) > was) { p.tokens = (p.tokens || 0) + 1; g.say(ws, `⭐ You are now a level ${level(j)} ${job}! +1 token`); }
    g.track(ws, job, 1); g.refresh(ws); return got;
  }
  const standing = (p, job) => { const j = record(p, job), lv = level(j); return [{ t: 'bar', label: `Level ${lv} ${job}`, value: lv === MAX_LEVEL ? PER_LEVEL : j.n % PER_LEVEL, max: PER_LEVEL }, { t: 'note', text: j.today < FULL_PAY ? `Full pay for ${FULL_PAY - j.today} more today.` : 'Full pay is back tomorrow. You still earn a little.' }]; };
  // Runs `fn` only while the player still stands at the block the job began at.
  const here = (ws, x, y, fn) => { const room = ws.roomRef, id = room.world.get(x, y, 'fg'); return (b, f) => { if (ws.roomRef !== room || room.world.get(x, y, 'fg') !== id || !g.near(ws, x, y)) return g.say(ws, 'You walked away from the job.'); fn(b, f); }; };

  // --- doctor ------------------------------------------------------------------------
  // Keep the patient asleep, see what you are doing, open up, fix it, close.
  // Every step costs time: open cuts bleed, and germs bring a fever.
  function clinic(ws, x, y) {
    const p = ws.profile, kits = p.inventory[MEDKIT] || 0;
    g.dialogs.open(ws, { key: 'job', title: 'Clinic', icon: 'clinic', rows: [
      { t: 'text', text: 'A patient is waiting. Put them to sleep, open up, fix the problem and close again.' }, ...standing(p, 'doctor'),
      { t: 'item', id: MEDKIT, text: 'Medical Kit', sub: kits ? `You have ${kits}. One is used per patient.` : 'You need one per patient. The Store sells them, under Tools.' },
    ], ok: kits ? 'Treat a patient' : null, cancel: 'Close' }, here(ws, x, y, (b) => {
      if (b !== 'ok' || !removeItem(p, MEDKIT, 1)) return;
      g.refresh(ws); const [name, ill, cuts, done] = pick(PATIENTS);
      operate(ws, x, y, { name, ill, need: cuts, done, cuts: 0, fixed: false, pulse: 6, fever: 0, sleep: 0, blood: 0, mess: 0, stitched: 0, note: `${name} ${ill}.` });
    }));
  }
  const clock = (n, max, on, off) => on.repeat(Math.max(0, n)) + off.repeat(Math.max(0, max - n));
  function operate(ws, x, y, s) {
    const open = s.cuts > s.stitched, ready = s.cuts === s.need && !s.fixed;
    g.dialogs.open(ws, { key: 'job', title: s.name, icon: 'clinic', rows: [
      { t: 'text', text: s.note },
      { t: 'item', text: `Pulse ${clock(s.pulse, 6, '❤️', '🤍')}`, sub: s.blood ? `Bleeding${s.blood > 1 ? ' badly' : ''}: the pulse is dropping` : 'Not bleeding' },
      { t: 'item', text: s.sleep ? `😴 Asleep for ${s.sleep} more step${s.sleep > 1 ? 's' : ''}` : '😳 Awake', sub: `Fever ${clock(s.fever, 5, '🟥', '⬜')}` },
      { t: 'item', text: s.mess > 1 ? '🫥 You can’t see a thing' : s.mess ? '👁 Getting hard to see' : '👁 Clear view', sub: s.fixed ? `${s.done}. Now close up.` : `Opened ${s.cuts} of ${s.need} layers` },
      { t: 'buttons', items: [['sleep', '💤 Sleeping gas'], ['sponge', '🧽 Sponge'], ['cut', '🔪 Scalpel'], ['stitch', '🧵 Stitches'], ['pill', '💊 Medicine'], ...(ready ? [['fix', '✨ Fix it', 'go']] : [])] },
    ], cancel: 'Give up' }, here(ws, x, y, (b) => { turn(s, b, level(record(ws.profile, 'doctor')), open); finish(ws, x, y, s); }));
  }
  function turn(s, b, lv, open) {
    const slip = Math.random() < Math.max(0.04, 0.2 - lv * 0.016) + (s.mess > 1 ? 0.4 : 0);
    if (b === 'sleep') { if (s.sleep > 2) { s.pulse--; s.note = 'That was too much gas. The pulse drops.'; } else { s.sleep = 6; s.note = 'The patient is fast asleep.'; } }
    else if (b === 'sponge') { s.mess = 0; s.note = 'Nice and clean. You can see again.'; }
    else if (b === 'pill') { s.fever = Math.max(0, s.fever - 3); s.note = 'The fever goes down.'; }
    else if (b === 'stitch') { if (s.blood) { s.blood = 0; s.note = 'The bleeding stops.'; } else if (s.fixed && open) { s.stitched++; s.note = 'One layer closed.'; } else s.note = 'There is nothing to stitch.'; }
    else if (b === 'cut') {
      if (!s.sleep) { s.pulse -= 2; s.note = 'OUCH! The patient was awake!'; } else if (s.cuts >= s.need) { s.blood++; s.note = 'That was one cut too many.'; }
      else if (slip) { s.blood++; s.mess++; s.note = 'You slipped, and it bleeds.'; } else { s.cuts++; s.blood += Math.random() < 0.5 ? 1 : 0; s.mess++; s.note = s.cuts === s.need ? 'There is the problem! Now fix it.' : 'A clean cut.'; }
    } else if (b === 'fix' && s.cuts === s.need && !s.fixed) {
      if (!s.sleep) { s.pulse -= 2; s.note = 'The patient woke up and jumped!'; } else if (slip) { s.mess++; s.note = 'Almost! Try again.'; } else { s.fixed = true; s.note = `${s.done}! Close every layer with stitches.`; }
    } else return;
    s.sleep = Math.max(0, s.sleep - 1); s.pulse -= s.blood > 1 ? 1 : s.blood && Math.random() < 0.5 ? 1 : 0; s.blood = Math.min(3, s.blood);
    if (s.blood && Math.random() < 0.5) s.mess++; if (open && Math.random() < 0.4) s.fever++;
  }
  function finish(ws, x, y, s) {
    const lost = s.pulse <= 0 ? `${s.name} fainted, and a real doctor took over.` : s.fever >= 5 ? `The fever got too high, and a real doctor took over.` : null;
    if (lost) return g.dialogs.open(ws, { key: 'job', title: 'Not this time', icon: 'clinic', rows: [{ t: 'text', text: lost }, { t: 'note', text: 'Tip: gas first, sponge when you can’t see, and stitch as soon as it bleeds.' }], ok: 'Back to the clinic', cancel: 'Close' }, here(ws, x, y, () => clinic(ws, x, y)));
    if (!s.fixed || s.stitched < s.cuts || s.blood) return operate(ws, x, y, s);
    const got = pay(ws, 'doctor', 50 + s.need * 20, POTION);
    g.dialogs.open(ws, { key: 'job', title: 'All better!', icon: 'clinic', rows: [{ t: 'text', text: `${s.name} feels great. You got ${got}!` }, ...standing(ws.profile, 'doctor')], ok: 'Next patient', cancel: 'Close' }, here(ws, x, y, () => clinic(ws, x, y)));
  }

  // --- cook ----------------------------------------------------------------------------
  // Remember the recipe, then make it from memory before the guest leaves.
  function stove(ws, x, y) {
    g.dialogs.open(ws, { key: 'job', title: 'Kitchen', icon: 'stove', rows: [{ t: 'text', text: 'Read the recipe, remember it, then cook it in the right order before your guest leaves.' }, ...standing(ws.profile, 'cook')], ok: 'Take an order', cancel: 'Close' }, here(ws, x, y, (b) => {
      if (b !== 'ok' || g.tooFast(ws, 'cook', 6, 60000)) return g.say(ws, 'The next guest is still on the way.');
      const lv = level(record(ws.profile, 'cook')), n = Math.min(7, 3 + Math.floor(lv / 2)), steps = Array.from({ length: n }, () => pick(Object.keys(STEPS)));
      recipe(ws, x, y, { dish: pick(DISHES), steps, at: 0, wrong: 0, ends: 0, ms: 6000 + n * 2500 });
    }));
  }
  function recipe(ws, x, y, s) {
    g.dialogs.open(ws, { key: 'job', title: s.dish, icon: 'stove', rows: [{ t: 'heading', text: 'The recipe' }, ...s.steps.map((k, i) => ({ t: 'text', text: `${i + 1}. ${STEPS[k]}` })), { t: 'note', text: `It disappears when you start. You then have ${Math.round(s.ms / 1000)} seconds.` }], ok: 'Start cooking', cancel: 'Cancel the order' }, here(ws, x, y, (b) => { if (b !== 'ok') return; s.ends = Date.now() + s.ms; cook(ws, x, y, s, 'Go!'); }));
  }
  function cook(ws, x, y, s, note) {
    g.dialogs.open(ws, { key: 'job', title: s.dish, icon: 'stove', rows: [{ t: 'text', text: note }, { t: 'bar', label: `Step ${Math.min(s.at + 1, s.steps.length)} of ${s.steps.length}`, value: s.at, max: s.steps.length }, { t: 'note', text: `${Math.max(0, Math.ceil((s.ends - Date.now()) / 1000))} seconds left. ${s.wrong ? 'One more mistake and it burns!' : 'One mistake is allowed.'}` }, { t: 'buttons', items: shuffle(Object.entries(STEPS)) }], cancel: 'Give up' }, here(ws, x, y, (b) => {
      if (!Object.hasOwn(STEPS, b)) return;
      if (Date.now() > s.ends + 400) return over(ws, x, y, 'Too slow', 'Your guest got hungry and left.');
      if (b !== s.steps[s.at]) { if (++s.wrong > 1) return over(ws, x, y, 'Burnt!', `That was not how you make ${s.dish}.`); return cook(ws, x, y, s, 'Oops, that is not the next step.'); }
      if (++s.at < s.steps.length) return cook(ws, x, y, s, pick(['Smells good!', 'Yes, chef!', 'Keep going!']));
      over(ws, x, y, 'Delicious!', `Your guest loved the ${s.dish}. You got ${pay(ws, 'cook', 20 + s.steps.length * 8 - s.wrong * 10, Math.random() < 0.2 ? CAKE : OMELETTE)}!`);
    }));
  }
  function over(ws, x, y, title, text) { g.dialogs.open(ws, { key: 'job', title, icon: 'stove', rows: [{ t: 'text', text }, ...standing(ws.profile, 'cook')], ok: 'Next order', cancel: 'Close' }, here(ws, x, y, () => stove(ws, x, y))); }

  return { clinic, stove };
}
