// The browser paces its punches so that the server never has to ignore one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Punches } from '../public/js/punches.js';
import { ConnectionLimits } from '../server/limits.js';

test('however fast you tap, the server takes every punch the browser sends', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e6 });
  for (const every of [16, 60, 110, 180]) {
    const punches = new Punches(), limits = new ConnectionLimits(); let sent = 0, waiting = [];
    for (let ms = 0; ms < 30000; ms += every) {
      if (punches.take(Date.now())) { sent++; waiting.push(Date.now() + (ms % 1000 < 200 ? 200 : 40)); } // now and then the connection stalls
      t.mock.timers.tick(every);
      while (waiting.length && waiting[0] <= Date.now()) { waiting.shift(); assert.ok(limits.allow('hit'), `a punch was ignored, tapping every ${every} ms`); }
    }
    assert.ok(sent >= 30000 / Math.max(every, 1000 / 5.7) - 1, `only ${sent} punches went out, tapping every ${every} ms`);
  }
});
