// What of a heap of dropped things is drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import './harness.js'; // finds the browser's modules

test('of a heap the newest two are drawn, in order, and what flies to somebody', async () => {
  const { topOfHeaps } = await import('../public/js/entities.js');
  const d = (id, x, y, removing = 0) => ({ id, x, y, removing }), ids = (all) => topOfHeaps(all).map((e) => e.id);
  assert.deepEqual(ids([d(1, 5.5, 5.5), d(2, 5.5, 5.5), d(3, 5.5, 5.5), d(4, 6.5, 5.5), d(5, 5.5, 6.5)]), [2, 3, 4, 5]);
  assert.deepEqual(ids([d(1, 5.5, 5.5, 0.1), d(2, 5.5, 5.5), d(3, 5.5, 5.5)]), [1, 2, 3]);
  assert.deepEqual(ids([d(1, -1.5, 5.5), d(2, -1.5, 5.5), d(3, 1.5, 5.5)]), [1, 2, 3]);
});
