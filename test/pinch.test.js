// When two fingers on the world are a pinch, and when they are just two thumbs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Pinch } from '../public/js/pinch.js';

test('two fingers that move apart zoom from where the pinch started', () => {
  const p = new Pinch(); p.down(1, 100, 100, false); p.down(2, 200, 100, true);
  assert.equal(p.move(2, 205, 100), 0, 'too little to tell'); assert.equal(p.move(2, 220, 100), 1, 'no jump at the start');
  assert.equal(p.move(2, 340, 100), 2); assert.equal(p.move(1, 280, 100), 0.5);
  assert.equal(p.up(1), true); assert.ok(p.after, 'the last finger does nothing until it is lifted');
  assert.equal(p.move(2, 10, 10), 0); assert.equal(p.up(2), false); assert.ok(!p.after);
});

test('a thumb that digs keeps digging when the other one only rests on the screen', () => {
  const p = new Pinch(); p.down(1, 300, 500, false); p.down(2, 60, 600, false);
  assert.equal(p.move(1, 220, 500), 0); assert.ok(!p.zooming);
  assert.equal(p.move(2, 90, 600), 1, 'both move: a pinch after all'); assert.ok(p.move(2, 120, 600) < 1);
});

test('a third finger changes nothing, and one finger never zooms', () => {
  const p = new Pinch(); p.down(1, 0, 0, false); assert.equal(p.move(1, 300, 0), 0);
  p.down(2, 400, 0, true); p.move(2, 450, 0); p.down(3, 50, 300, false); assert.equal(p.move(3, 90, 300), 0);
  assert.equal(p.up(3), false); assert.ok(p.zooming); assert.equal(p.up(7), false);
});
