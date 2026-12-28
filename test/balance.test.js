// The pace of the game, by the same sums as tools/balance.js. When one of these
// fails after a change of numbers, run that and look at the whole picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mining, farming, breaking, hunting, fishing, simulate, sources, uses, tunnelPerGem } from '../tools/balance.js';
import { ITEMS, SHOP, PACKS, hitsToBreak, seedIdFor } from '../shared/items.js';
import { SMELTING, SPLICE_RARITY } from '../shared/recipes.js';
import { gemDrop, meanGems, dropChance, SEED_CHANCE } from '../shared/rewards.js';
import { recycleValue, buyPrice, ORE_WORTH } from '../shared/economy.js';
import { isOre, ORE, BLOCKS } from '../shared/blocks.js';
import { oldSeedsInBag, oldSeedsInTiles, withoutOreTrees } from '../server/oldseeds.js';

test('no activity earns far more than the others', () => {
  const field = Math.max(...Object.values(ITEMS).filter((d) => d.kind === 'seed').map((d) => farming(d.grows).perMin));
  const best = { field, mine: mining(80, 9000, 8).perMin, hunt: hunting('magma', 8, 873) };
  const [low, high] = [Math.min(...Object.values(best)), Math.max(...Object.values(best))];
  assert.ok(high < 350 && high < low * 2, JSON.stringify(best));
  assert.ok(fishing() > 60 && fishing() < 200); assert.ok(mining(15, 100, 2).perMin > 40, 'a beginner earns something too');
});

test('a first hour buys a World Lock or nearly, and the best gear takes days', () => {
  const { log } = simulate(840, 7), at = (what) => log.find((l) => l.what === what)?.t ?? Infinity;
  assert.ok(at('World Lock') > 30 && at('World Lock') < 90, `${at('World Lock')}`);
  assert.ok(at('Iron Sword') < 60); assert.ok(at('Diamond Sword') > 240 && at('Diamond Armor') < 840);
  assert.ok(at('Stone Pickaxe') > 15 && at('Stone Pickaxe') < 60 && at('Iron Pickaxe') > at('Diamond Armor'));
  const long = simulate(7200, 60).log, pick = (what) => long.find((l) => l.what === what)?.t / 60; // hours
  assert.ok(pick('Iron Pickaxe') > 10 && pick('Iron Pickaxe') < 30 && pick('Diamond Pickaxe') > 40 && pick('Diamond Pickaxe') < 100, `${pick('Iron Pickaxe')} ${pick('Diamond Pickaxe')}`);
});

test('every item can be had and is good for something', () => {
  const from = sources(), never = new Set(['Bedrock', 'Main Door', 'Treasure Chest', 'Diamond Lock']); // the last is made of 100 World Locks
  for (const d of Object.values(ITEMS)) { if (!never.has(d.name)) assert.ok(from.has(d.id), `no way to get ${d.name}`); if (!never.has(d.name)) assert.ok(uses(d.id).length, `${d.name} has no use`); }
  for (const id of Object.values(ORE)) assert.deepEqual([...from.get(id)], ['wilderness'], 'ore only comes from the ground');
});

test('sapphires are extremely rare, and no pickaxe is for sale', () => {
  const near = tunnelPerGem(ORE.sapphire), far = tunnelPerGem(ORE.sapphire, 4);
  assert.ok(near > 4000 && far < near && far > 3000, `${near} ${far}`);
  for (const id of [ORE.opal, ORE.pinkDiamond]) assert.ok(tunnelPerGem(id) > near, ITEMS[id].name);
  for (const d of Object.values(ITEMS)) if (d.kind === 'tool' && d.power > 1) assert.ok(!SHOP.some((s) => s.id === d.id), d.name);
  const from = sources(); for (const id of [501, 502, 503, 504]) assert.deepEqual([...from.get(id)], [id < 503 ? 'crafting' : 'furnace'], 'pickaxes are only made');
  assert.deepEqual([503, 504].map((id) => SMELTING.find((r) => r.output[0] === id).inputs.find(([i]) => i === ORE.sapphire)[1]), [3, 10]);
});

test('buying to recycle never pays', () => {
  for (const s of SHOP) if (ITEMS[s.id].kind !== 'pack') assert.ok(recycleValue(s.id) <= s.price, ITEMS[s.id].name);
  for (const p of PACKS) { if (p.roll.type === 'gems') { assert.ok((p.roll.min + p.roll.max) / 2 <= p.price); continue; }
    const pool = p.roll.pool ? p.roll.pool : Object.values(ITEMS).filter((d) => (p.roll.type === 'seed' ? d.kind === 'seed' : d.kind === 'cosmetic')).map((d) => d.id);
    assert.ok(Math.max(...pool.map(recycleValue)) * (p.roll.each ? 0 : p.roll.count) <= p.price, p.name); }
  for (const r of SMELTING) if (!r.inputs.some(([id]) => isOre(id) || ITEMS[id].kind === 'material')) assert.ok(recycleValue(r.output[0]) * r.output[1] <= r.inputs.reduce((n, [id, c]) => n + Math.max(1, recycleValue(id)) * c, 0));
});

test('the rarer the block, the more gems it drops', () => {
  const grown = BLOCKS.filter((b) => b && b.growable && buyPrice(b.id) === Infinity), by = new Map(grown.map((b) => [SPLICE_RARITY[b.id], meanGems(b.id)]));
  for (const b of grown) assert.equal(meanGems(b.id), by.get(SPLICE_RARITY[b.id]), b.name);
  for (const list of [[...by].sort((a, b) => a[0] - b[0]), Object.entries(ORE_WORTH).map(([id, worth]) => [worth, meanGems(+id)]).sort((a, b) => a[0] - b[0])]) {
    assert.ok(list.length > 8); list.reduce((a, b) => { assert.ok(b[1] > a[1], `${a} ${b}`); return b; });
  }
  for (const id of Object.values(ORE)) assert.equal(gemDrop(id, true).chance, 0, 'placing ore again pays nothing');
});

test('neither buying blocks to break them nor breaking a harvest beats playing', () => {
  for (const b of BLOCKS) if (b && b.growable) {
    const earns = (meanGems(b.id) + SEED_CHANCE * recycleValue(seedIdFor(b.id))) / (1 - dropChance(b.id)); // until it is gone
    if (meanGems(b.id) > 0.31) assert.ok(earns <= buyPrice(b.id) * 1.05, `${b.name}: ${earns} for ${buyPrice(b.id)}`);
    assert.ok(breaking(b.id) < 350, `${b.name}: ${breaking(b.id)}`);
  }
});

test('ore seeds from older saves turn into ore', () => {
  const bag = { 1099: 3, 99: 2, 1003: 4 }; oldSeedsInBag(bag); assert.deepEqual(bag, { 99: 5, 1003: 4 });
  assert.deepEqual(withoutOreTrees([{ blockId: 101 }, { blockId: 3 }]), [{ blockId: 3 }]);
  assert.deepEqual(oldSeedsInTiles({ '1,1': { k: 'storage', items: { 1101: 1 } }, '2,1': { k: 'vending', item: 1098 }, '3,1': { k: 'donation', list: [{ id: 1105, n: 1 }] } }),
    { '1,1': { k: 'storage', items: { 101: 1 } }, '2,1': { k: 'vending', item: 98 }, '3,1': { k: 'donation', list: [{ id: 105, n: 1 }] } });
});

test('pickaxes never break a block in one hit, and only help with ore and ground', () => {
  for (const b of BLOCKS) if (b && b.hardness > 1) for (const id of [501, 502, 503, 504]) {
    const hits = hitsToBreak(b.id, ITEMS[id].power), fist = hitsToBreak(b.id);
    assert.ok(hits >= 2 && hits <= fist, `${ITEMS[id].name} on ${b.name}: ${hits}`);
    if (b.special) assert.equal(hits, fist, b.name);
  }
  assert.deepEqual([501, 502, 503, 504].map((id) => hitsToBreak(ORE.iron, ITEMS[id].power)), [4, 3, 3, 2]);
});
