// The big screens: Inventory, Store, Craft and Wardrobe. Each is built again
// from the player's profile whenever something it shows changes; swap() keeps
// the scroll position and the focus.
import { h, svg, art, gem, craftArt, price, chips, stepper, closeButton, rarityTag, rarityColor } from '/js/kit.js';
import { itemIconURL } from '/js/textures.js';
import { ITEMS, canTake, maxStack, getItem, itemName, blockIdOfSeed, SHOP, PACK_BY_ID, COSMETIC_SLOTS, WORLD_LOCK, DIAMOND_LOCK, rarityInfo, seedGrowSeconds, formatDuration, hitsToBreak } from '/shared/items.js';
import { CRAFTING, SMELTING, SPLICE_LIST } from '/shared/recipes.js';
import { blockSpecial, isPain, isOre, DIALOG_SPECIALS, SMALL_LOCK, BIG_LOCK, HUGE_LOCK } from '/shared/blocks.js';
import { rateOf } from '/shared/weapons.js';
import { recycleValue } from '/shared/economy.js';
import { firstHarvest, gemDrop } from '/shared/rewards.js';

export const WRENCH = 505;
const WORN = { hat: 'on your head', face: 'on your face', back: 'on your back', hand: 'in your hand', feet: 'on your feet', body: 'over your body' };
const SLOT_NAMES = { hat: 'Hat', face: 'Face', back: 'Back', hand: 'Hand', feet: 'Feet', body: 'Body', pet: 'Pet' };
const short = matchMedia('(max-height: 480px)'); // phones held sideways: the chips move into the title bar

function swap(root, ...nodes) {
  const at = root.contains(document.activeElement) ? document.activeElement.dataset.k : null, had = root.contains(document.activeElement);
  const tops = new Map([...root.querySelectorAll('[data-scroll]')].map((el) => [el.dataset.scroll, el.scrollTop]));
  root.replaceChildren(...nodes);
  for (const el of root.querySelectorAll('[data-scroll]')) el.scrollTop = tops.get(el.dataset.scroll) || 0;
  for (const row of root.querySelectorAll('.chips')) { // a row that scrolls sideways shows the chosen one
    const on = row.querySelector('[aria-pressed=true]'); if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }
  if (!had) return;
  const next = at && root.querySelector(`[data-k="${at}"]:not(:disabled)`);
  (next || root).focus({ preventScroll: true });
}

const owned = (hud, id) => hud.profile.inventory[id] || 0;
const wornIn = (def) => (def.kind === 'tool' ? 'tool' : def.kind === 'cosmetic' ? def.slot : null);
const isWorn = (hud, id) => { const slot = wornIn(getItem(id)); return !!slot && hud.profile.equipped[slot] === id; };
const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]);
const empty = (text, button) => h('div.nothing', null, h('p.cw-text', null, text), button);

// ---------- what an item does, in a sentence or two ----------
const SPECIAL = {
  bounce: 'Launches anyone who steps on it high into the air.',
  worldlock: 'Place it to claim a world. Only you, and players you allow, can build there. It doesn’t work in the wilderness. Set it up with the Wrench.',
  lock: 'Place it to protect the blocks around it. Set it up with the Wrench.',
  door: 'Leads to another door or another world. Use the Wrench to set where.',
  portal: 'Takes you somewhere else when you touch it. Use the Wrench to set where.',
  treasure: 'Break it to take what is inside.',
  gate: 'Only lets in players with access. Use the Wrench to open it for everyone.',
  sign: 'Shows a message. Use the Wrench to write on it.',
  spike: 'Hurts anyone who touches it.',
  checkpoint: 'Players who touch it come back here when they lose.',
  racestart: 'Starts the race clock when a player leaves it.',
  racefinish: 'Stops the race clock. Click a flag to see the best times.',
  battle: 'Click it to join a battle. Fighters have three hearts, and the last one standing wins.',
  mannequin: 'Shows off clothes. Use the Wrench to dress it.',
  collector: 'Collects one kind of dropped item in a world that you own. Use the Wrench to choose it.',
  clinic: 'Work as a doctor here. Uses one Medical Kit per patient.',
  stove: 'Work as a cook here: remember the recipe, then make it.',
  furnace: 'Turns ore into bars, and bars into swords, armor and tools. Place it, then use the Wrench on it.',
  platform: 'Jump up through it and land on top. Hold down to drop through.',
};
function rarities(roll) {
  const names = [];
  for (let r = roll.minRarity || 1; r <= roll.maxRarity; r++) names.push(rarityInfo(r).name);
  return names.length > 2 ? `${names[0]} to ${names[names.length - 1]}` : names.join(' or ');
}
const LOCK_SIZE = { [SMALL_LOCK]: 5, [BIG_LOCK]: 11, [HUGE_LOCK]: 21 };
function gemsIn(id) {
  const { chance, gems: [least, most] } = gemDrop(id), n = least === most ? `${least} ${least === 1 ? 'gem' : 'gems'}` : `${least} to ${most} gems`;
  return isOre(id) ? `Holds ${n} when you dig it out of the ground.` : `${chance === 1 ? 'Always drops' : `${Math.round(chance * 100)}% chance of`} ${n}.`;
}
function describe(id) {
  const d = getItem(id), special = blockSpecial(d.blockId);
  if (d.info) return d.info;
  if (d.kind === 'fish') return 'Sell it with Recycle, trade it, or keep it to show off.';
  if (LOCK_SIZE[id]) return `Place it to protect the ${LOCK_SIZE[id]} by ${LOCK_SIZE[id]} blocks around it, also in the wilderness. Set it up with the Wrench.`;
  if (d.kind === 'bait') return 'Your Fishing Rod uses it by itself.';
  if (d.util === 'rod') return 'Click water to cast, and click again when something bites.';
  if (d.kind === 'seed') { const s = SPLICE_LIST.find((r) => r.out === id); return `Plant it on soil. It grows in ${formatDuration(seedGrowSeconds(id))}.${s ? ` Made by splicing ${itemName(s.a)} with ${itemName(s.b)}.` : ''}`; }
  if (id === WRENCH) return 'Sets up locks, doors, signs and machines. Use it on a player to see their card.';
  if (d.kind === 'tool') return d.power > 1 ? `Digs ore and stone with up to ${d.power} times the strength of a fist. Other blocks break as if by hand.` : 'Breaks blocks like a fist.';
  if (d.kind === 'cosmetic') return d.fly ? 'Jump again in mid-air, and hold jump to glide.' : `Worn ${WORN[d.slot]}.`;
  if (d.kind === 'pack') {
    const r = PACK_BY_ID[id].roll;
    if (r.type === 'pet') return 'Hatches into 1 random pet that follows you around.';
    if (r.type === 'gems') return `Holds between ${r.min} and ${r.max} gems.`;
    if (r.type === 'blocks') return `Holds ${r.each} each of ${listed(r.pool.map(itemName))}.`;
    return r.type === 'seed' ? `Holds ${r.count} random seeds: ${rarities(r)}.` : `Holds 1 random thing to wear: ${rarities(r)}.`;
  }
  if (id === DIAMOND_LOCK) return 'Worth 100 World Locks.';
  if (SPECIAL[special]) return SPECIAL[special];
  if (isPain(d.blockId)) return SPECIAL.spike;
  if (DIALOG_SPECIALS.has(special)) return 'Place it, then use the Wrench on it to set it up.';
  const hits = hitsToBreak(id);
  return d.kind === 'block' ? `Place it in a world. Takes ${hits} ${hits === 1 ? 'punch' : 'punches'} to break. ${gemsIn(id)}` : d.info || '';
}
const about = (hud, id, size) => h('div.about', null,
  h('div.shown', null, art(id, size)),
  h('div', null, h('h2', null, itemName(id)), rarityTag(id), h('span.have', null, owned(hud, id) ? `You have ${owned(hud, id).toLocaleString('en')}` : 'You have none')));

// ---------- inventory ----------
const GROUPS = [
  ['all', 'All', () => true],
  ['blocks', 'Blocks', (d) => d.kind === 'block'],
  ['seeds', 'Seeds', (d) => d.kind === 'seed'],
  ['wear', 'Clothes', (d) => d.kind === 'cosmetic'],
  ['tools', 'Tools', (d) => d.kind === 'tool'],
  ['other', 'Other', (d) => !['block', 'seed', 'cosmetic', 'tool'].includes(d.kind)],
];

export function renderInventory(hud, root) {
  const all = Object.keys(hud.profile.inventory).map(Number).filter((id) => owned(hud, id) > 0 && getItem(id)).sort((a, b) => a - b);
  const groups = GROUPS.filter(([id, , fits]) => id === 'all' || all.some((i) => fits(getItem(i))));
  if (!groups.some(([id]) => id === hud.invGroup)) hud.invGroup = 'all';
  const fits = groups.find(([id]) => id === hud.invGroup)[2], items = all.filter((id) => fits(getItem(id)));
  if (!items.includes(hud.invSel)) hud.invSel = items[0] ?? null;
  const again = () => renderInventory(hud, root);

  const slot = (id) => {
    const n = owned(hud, id), worn = isWorn(hud, id);
    return h('button.cw-slot', {
      'aria-pressed': String(id === hud.invSel), 'data-k': 'item-' + id, style: { '--rc': rarityColor(id) },
      title: itemName(id), 'aria-label': `${itemName(id)}, ${n}${worn ? ', equipped' : ''}`,
      onclick: () => { hud.invSel = id; again(); }, ondblclick: () => { if (hud.canHold(id)) { hud.hold(id); hud.closeDrawer(); } else primary(hud, id)?.run(); },
    }, art(id, 54), n > 1 && h('span.n', null, n > 9999 ? `${Math.floor(n / 1000)}k` : String(n)), worn && h('span.worn', null, svg('check', 14, { width: 3.6 })));
  };
  const jump = (panel, icon, label) => h('button.cw-btn.jump', { onclick: () => hud.openPanel(panel), 'data-k': 'go-' + panel }, icon, label);
  swap(root,
    h('header', null, art(121, 36), h('h1', null, 'Inventory'), h('span.space', { title: 'Kinds of items you carry, and how many fit' }, `${all.length} / ${hud.profile.slots}`),
      chips(groups.map(([id, label]) => [id, label]), hud.invGroup, (id) => { hud.invGroup = id; again(); }),
      jump('wardrobe', art(601, 26), 'Wardrobe'), jump('craft', craftArt(26), 'Craft'), closeButton(() => hud.closeDrawer(), 'Close inventory')),
    h('div.split', null,
      h('div.bag', { 'data-scroll': 'bag-' + hud.invGroup }, items.length ? items.map(slot) : empty('Your bag is empty. Break some blocks, or visit the Store.')),
      hud.invSel !== null && itemDetail(hud, hud.invSel)),
    hotbar(hud));
}

// The same 8 slots as in the world. With an item picked, a tap puts it there.
function hotbar(hud) {
  const id = hud.invSel, can = id !== null && hud.canHold(id);
  return h('div.hotbar', { role: 'group', 'aria-label': 'Hotbar' }, h('p', null, can ? 'Tap a slot to put it there' : 'Your hotbar'),
    hud.bar.map((at, i) => h('button.slot' + (at ? '' : '.free'), {
      'aria-pressed': String(!!at && at === id), 'data-k': 'place-' + i, disabled: i < 2 || (!can && !at),
      'aria-label': `Slot ${i + 1}: ${at ? itemName(at) : 'empty'}`, title: at ? itemName(at) : 'Empty slot',
      onclick: () => { if (can) hud.setSlot(i, id); else { hud.invSel = at; hud.renderDrawer(); } },
    }, at && art(at, 40), h('span.key', { 'aria-hidden': 'true' }, String(i + 1)), i > 1 && at && h('span.n', null, String(owned(hud, at))))));
}

// The green button: what you most likely want to do with this item.
function primary(hud, id) {
  const d = getItem(id);
  if (hud.canHold(id)) return hud.bar.includes(id) ? { label: 'Take out of hotbar', plain: true, run: () => hud.takeOut(id) } : { label: 'Put in hotbar', run: () => hud.hold(id) };
  if (id === WRENCH) return null; // always in the hotbar
  if (wornIn(d)) return { label: isWorn(hud, id) ? 'Take off' : 'Equip', plain: isWorn(hud, id), run: () => hud.cb.onEquip(id) };
  return null;
}
function itemDetail(hud, id) {
  const n = owned(hud, id), act = primary(hud, id);
  const convert = id === WORLD_LOCK && n >= 100 ? 'Combine 100 into a Diamond Lock' : id === DIAMOND_LOCK ? 'Split 1 into 100 World Locks' : null;
  return h('aside.detail', null, about(hud, id, 68),
    h('p.info', null, describe(id)),
    h('div.acts', null,
      act && h('button.cw-btn' + (act.plain ? '' : '.go'), { onclick: act.run, 'data-k': 'act' }, act.label),
      convert && h('button.cw-btn', { onclick: () => hud.cb.onConvert(id), 'data-k': 'convert' }, convert),
      h('div.halves', null,
        h('button.cw-btn.warn', { onclick: () => hud.askDrop(id), 'data-k': 'drop' }, svg('drop', 18), 'Drop'),
        recycleValue(id) > 0 && h('button.cw-btn.recycle', { onclick: () => hud.askRecycle(id), 'data-k': 'recycle' }, svg('recycle', 18), 'Recycle'))));
}

// ---------- the window around Store, Craft and Wardrobe ----------
const TABS = [['shop', 'Store', (size) => art(705, size)], ['craft', 'Craft', craftArt], ['wardrobe', 'Wardrobe', (size) => art(601, size)]];
const ITEMS_TAB = ['items', 'All items', (size) => art(121, size)]; // for admins, opened with /items
const SCREENS = { shop: store, craft, wardrobe, items: allItems };

export function renderPanel(hud, root) {
  const tabs = hud.panel === 'items' ? [ITEMS_TAB, ...TABS] : TABS;
  const [, title, icon] = tabs.find(([id]) => id === hud.panel);
  const { filter, body, look } = SCREENS[hud.panel](hud, () => renderPanel(hud, root));
  root.setAttribute('aria-label', title); root.tabIndex = -1;
  swap(root, h('div.window.' + look, null,
    h('header', null,
      h('div.plain', null, icon(30), h('h1', null, title)),
      h('nav', { 'aria-label': 'Screens' }, tabs.map(([id, label, item]) => h('button.cw-btn.tab', { 'aria-current': id === hud.panel && 'page', 'aria-label': label, 'data-k': 'tab-' + id, onclick: () => hud.openPanel(id) }, item(30), h('span', null, label)))),
      short.matches && filter,
      h('div.gem-pill', null, gem(26), hud.profile.gems.toLocaleString('en')),
      closeButton(() => hud.closePanel())),
    h('div.inside', null, body(short.matches ? null : filter))));
}

// ---------- Store ----------
const SHELVES = [['blocks', 'Blocks'], ['world', 'Locks & doors'], ['machines', 'Machines'], ['wear', 'Clothes'], ['packs', 'Packs'], ['seeds', 'Seeds'], ['tools', 'Tools'], ['mech', 'Traps']];

function store(hud, again) {
  const goods = SHOP.filter((s) => s.cat === hud.shopCat || s.also === hud.shopCat);
  const cur = goods.find((s) => s.id === hud.shopSel) || goods[0], def = getItem(cur.id), many = def.stack > 1 && def.kind !== 'pack';
  if (hud.shopSel !== cur.id) { hud.shopSel = cur.id; hud.shopQty = 1; }
  const pick = (id) => { hud.shopSel = id; hud.shopQty = 1; again(); };
  const card = (s) => h('button.card', { 'aria-pressed': String(s === cur), 'data-k': 'item-' + s.id, onclick: () => pick(s.id), title: itemName(s.id) },
    art(s.id, 62), h('span.name', null, itemName(s.id)), h('span.cost', null, gem(16), s.price.toLocaleString('en')));

  const total = h('div.total', null), action = h('div.buy', null);
  const count = (n) => {
    hud.shopQty = n;
    const cost = cur.price * n, missing = cost - hud.profile.gems;
    total.replaceChildren('Total', price(cost));
    action.replaceChildren(missing > 0
      ? h('div.short', { role: 'status' }, `You need ${missing.toLocaleString('en')} more gems`)
      : h('button.cw-btn.main', { 'data-k': 'buy', onclick: () => hud.cb.onBuy(cur.id, hud.shopQty) }, 'Buy'));
  };
  const amount = many && stepper({ value: hud.shopQty, max: 100, label: 'How many to buy', onChange: count });
  if (!many) count(1);

  return {
    look: 'store',
    filter: chips(SHELVES, hud.shopCat, (id) => { hud.shopCat = id; again(); }),
    body: (filter) => h('div.split', null,
      h('div.main', null, filter, h('div.cards', { 'data-scroll': 'store-' + hud.shopCat }, goods.map(card))),
      h('aside.detail', null, about(hud, cur.id, 96), h('p.info', null, describe(cur.id)), h('div.acts', null, amount, total, action))),
  };
}

// ---------- All items, for admins ----------
// The server checks again who asks (handleTake in server/index.js).
// Drawing every icon at once would stop a phone for a second or two, so each is drawn when it scrolls into view.
const drawn = new Set(), draw = (img) => { drawn.add(+img.dataset.id); img.src = itemIconURL(+img.dataset.id, 54); };
const inView = new IntersectionObserver((seen) => { for (const e of seen) if (e.isIntersecting) { inView.unobserve(e.target); draw(e.target); } }, { rootMargin: '200px' });
function lazyArt(id) { const img = h('img', { alt: '', width: 54, height: 54, draggable: false, 'data-id': id }); if (drawn.has(id)) draw(img); else inView.observe(img); return img; }

function allItems(hud, again) {
  const word = hud.takeFind.trim().toLowerCase(), fits = GROUPS.find(([id]) => id === hud.takeGroup)[2];
  const list = Object.values(ITEMS).filter((d) => canTake(d.id) && fits(d) && d.name.toLowerCase().includes(word)).map((d) => d.id);
  if (!list.includes(hud.takeSel)) hud.takeSel = list[0] ?? null;
  const cur = hud.takeSel, most = cur === null ? 1 : maxStack(cur);

  const find = h('input.cw-input', { type: 'search', value: hud.takeFind, placeholder: 'Search items', 'aria-label': 'Search items', maxlength: '30', 'data-k': 'take-find' });
  find.oninput = () => { const at = find.selectionStart, now = () => document.activeElement; hud.takeFind = find.value; again(); if (now()?.dataset.k === 'take-find') now().setSelectionRange(at, at); };
  const slot = (id) => h('button.cw-slot', { 'aria-pressed': String(id === cur), 'data-k': 'item-' + id, style: { '--rc': rarityColor(id) }, title: itemName(id), 'aria-label': itemName(id), onclick: () => { hud.takeSel = id; again(); } }, lazyArt(id));
  const none = () => empty('No item here has that name.', hud.takeGroup !== 'all' && h('button.cw-btn', { 'data-k': 'take-all', onclick: () => { hud.takeGroup = 'all'; again(); } }, 'Search all items'));

  const amount = most > 1 && stepper({ value: hud.takeQty, max: most, label: 'How many to add', onChange: (n) => { hud.takeQty = n; } });
  const jump = (n) => h('button.cw-btn', { 'data-k': 'take-' + n, onclick: () => amount.set(n) }, String(n));
  return {
    look: 'store.catalog',
    filter: chips(GROUPS.map(([id, label]) => [id, label]), hud.takeGroup, (id) => { hud.takeGroup = id; again(); }),
    body: (filter) => h('div.split', null,
      h('div.main', null, filter, h('div.find', null, find), h('div.bag', { 'data-scroll': `take-${hud.takeGroup}-${word}` }, list.length ? list.map(slot) : none())),
      cur !== null && h('aside.detail', null, about(hud, cur, 96), h('p.info', null, describe(cur)), h('p.have', null, `Item number ${cur}, for /give and /drop`),
        h('div.acts', null, amount, amount && h('div.thirds', null, jump(1), jump(10), jump(most)),
          h('button.cw-btn.main', { 'data-k': 'take', onclick: () => hud.cb.onTake(cur, most > 1 ? hud.takeQty : 1) }, 'Add to inventory')))),
  };
}

// ---------- Craft ----------
function craft(hud, again) {
  const lacking = (inputs) => inputs.find(([id, n]) => owned(hud, id) < n);
  const part = ([id, n], i) => [i > 0 && svg('plus', 18), h('div.part', null, art(id, 44), h('div', null, h('div.name', null, itemName(id)),
    h('div.count' + (owned(hud, id) >= n ? '.ok' : '.low'), null, `${owned(hud, id).toLocaleString('en')} / ${n}`)))];
  const row = (inputs, [out, n], end, shown = out, grown = false) => h('div.recipe' + (grown ? '.grown' : ''), null, h('div.parts', null, inputs.map(part)), svg('arrow', 24),
    h('div.part.out', null, h('div.pic', null, art(shown, 50), grown && h('span.worn', { title: 'You have grown this' }, svg('check', 14, { width: 3.6 }))), h('div', null, h('div.name', null, itemName(out)), n > 1 && h('div.count', null, `×${n}`))), h('div.end', null, end));

  let rows, head = null, tip = 'Uses items from your inventory.';
  if (hud.craftTab === 'splice') {
    tip = `Use a second seed on a young tree. Grown: ${SPLICE_LIST.filter((s) => hud.grown.has(blockIdOfSeed(s.out))).length} of ${SPLICE_LIST.length}`;
    const word = (hud.seedFind || '').trim().toLowerCase(), named = (id) => itemName(id).toLowerCase().replace(/ seed$/, '').includes(word);
    const find = h('input.cw-input', { type: 'search', value: hud.seedFind || '', placeholder: 'Search seeds', 'aria-label': 'Search seeds', maxlength: '30', 'data-k': 'seed-find' });
    find.oninput = () => { const at = find.selectionStart, now = () => document.activeElement; hud.seedFind = find.value; again(); if (now()?.dataset.k === 'seed-find') now().setSelectionRange(at, at); };
    head = h('div.find', null, find, h('button.chip', { 'aria-pressed': String(!!hud.seedMine), 'data-k': 'seed-mine', onclick: () => { hud.seedMine = !hud.seedMine; again(); } }, 'My seeds'),
      h('button.chip', { 'aria-pressed': String(!!hud.seedNew), 'data-k': 'seed-new', onclick: () => { hud.seedNew = !hud.seedNew; again(); } }, 'Not grown'));
    // first how to get what you search for, then what it is good for; the quickest trees on top
    const list = SPLICE_LIST.filter((s) => (named(s.out) || named(s.a) || named(s.b)) && !(hud.seedMine && lacking([[s.a, 1], [s.b, 1]])) && !(hud.seedNew && hud.grown.has(blockIdOfSeed(s.out))))
      .sort((p, q) => (word ? named(q.out) - named(p.out) : 0) || seedGrowSeconds(p.out) - seedGrowSeconds(q.out));
    rows = list.map((s) => row([[s.a, 1], [s.b, 1]], [s.out, 1], h('div.why', null, svg('clock', 16), `Grows in ${formatDuration(seedGrowSeconds(s.out))}`,
      !hud.grown.has(blockIdOfSeed(s.out)) && h('span.first', { title: 'The first time you harvest one' }, gem(14), `+${firstHarvest(blockIdOfSeed(s.out))} first time`)), blockIdOfSeed(s.out), hud.grown.has(blockIdOfSeed(s.out))));
    if (!rows.length) rows = [empty(word ? 'No splice has a seed with that name.' : hud.seedNew ? 'You have grown all of these.' : 'You need two different seeds that go together. Trees and blocks drop them.')];
  } else if (hud.craftTab === 'furnace') {
    tip = 'Place a Furnace and use the Wrench on it.';
    rows = SMELTING.map((r) => { const no = lacking(r.inputs); return row(r.inputs, r.output, h('div.why', null, no ? `Need ${(no[1] - owned(hud, no[0])).toLocaleString('en')} more ${itemName(no[0])}` : 'Ready to make')); });
  } else {
    rows = CRAFTING.map((r, i) => {
      const no = lacking(r.inputs);
      if (no && hud.craftTab === 'can') return null;
      return row(r.inputs, r.output, no ? h('div.why', null, `Need ${(no[1] - owned(hud, no[0])).toLocaleString('en')} more ${itemName(no[0])}`)
        : h('button.cw-btn.go', { 'data-k': 'craft-' + i, 'aria-label': `Craft ${itemName(r.output[0])}`, onclick: () => hud.cb.onCraft(i) }, 'Craft'));
    }).filter(Boolean);
    if (!rows.length) rows = [empty('Nothing yet. Collect some blocks and come back.')];
  }
  return {
    look: 'crafting',
    filter: h('div.filter', null, chips([['craft', 'All recipes'], ['can', 'Can make now'], ['furnace', 'Furnace'], ['splice', 'Splicing']], hud.craftTab, (id) => { hud.craftTab = id; again(); }), h('span.tip', null, tip)),
    body: (filter) => h('div.main', null, filter, head, h('div.recipes', { 'data-scroll': 'craft-' + hud.craftTab }, rows)),
  };
}

// ---------- Wardrobe ----------
function wardrobe(hud, again) {
  const clothes = Object.keys(hud.profile.inventory).map(Number).filter((id) => owned(hud, id) > 0 && getItem(id)?.kind === 'cosmetic').sort((a, b) => a - b);
  const slots = COSMETIC_SLOTS.filter((s) => clothes.some((id) => getItem(id).slot === s));
  if (!slots.includes(hud.wearSlot)) hud.wearSlot = 'all';
  const shown = clothes.filter((id) => hud.wearSlot === 'all' || getItem(id).slot === hud.wearSlot);
  const worn = COSMETIC_SLOTS.map((s) => hud.profile.equipped[s]).filter(Boolean);

  const place = (s) => {
    const id = hud.profile.equipped[s], label = id ? `Take off ${itemName(id)}` : `${SLOT_NAMES[s]}: nothing`;
    return h('button.place', { 'aria-label': label, title: label, disabled: !id, 'data-k': 'slot-' + s, style: id ? { '--rc': rarityColor(id) } : {}, onclick: () => hud.cb.onEquip(id) }, id ? art(id, 34) : h('i'), h('span', null, SLOT_NAMES[s]));
  };
  const card = (id) => {
    const on = isWorn(hud, id);
    return h('div.card' + (on ? '.on' : ''), { style: { '--rc': rarityColor(id) } }, art(id, 66), h('span.name', null, itemName(id)), getItem(id).damage || getItem(id).armor ? h('span.stat', null, getItem(id).damage ? (rateOf(id) ? `${getItem(id).damage} a hit, ${rateOf(id)} a second` : `Hits for ${getItem(id).damage}`) : `Blocks ${Math.round(getItem(id).armor * 100)}%`) : rarityTag(id),
      h('button.cw-btn' + (on ? '' : '.sel'), { 'data-k': 'wear-' + id, 'aria-label': `${on ? 'Take off' : 'Wear'} ${itemName(id)}`, onclick: () => hud.cb.onEquip(id) }, on ? 'Take off' : 'Wear'));
  };
  const visit = h('button.cw-btn.go', { onclick: () => { hud.shopCat = 'wear'; hud.openPanel('shop'); } }, 'Visit the Store');
  return {
    look: 'wardrobe',
    filter: chips([['all', 'All'], ...slots.map((s) => [s, SLOT_NAMES[s]])], hud.wearSlot, (id) => { hud.wearSlot = id; again(); }),
    body: (filter) => h('div.split', null,
      h('div.look', null,
        h('div.stage', null, h('canvas', { id: 'hero', role: 'img', 'aria-label': 'Your character' }), h('button.cw-btn.icon', { 'aria-label': 'Turn around', title: 'Turn around', 'data-k': 'turn', onclick: () => { hud.lookLeft = !hud.lookLeft; } }, svg('turn'))),
        h('div.places', null, COSMETIC_SLOTS.map(place)),
        h('button.cw-btn', { disabled: !worn.length, 'data-k': 'strip', onclick: () => worn.forEach((id) => hud.cb.onEquip(id)) }, 'Take everything off')),
      h('div.main', null, filter, h('div.cards', { 'data-scroll': 'wear-' + hud.wearSlot }, shown.length ? shown.map(card) : empty('You have no clothes yet. Buy some, or open a Clothes Pack.', visit)))),
  };
}
