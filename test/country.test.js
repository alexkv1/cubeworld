import test from 'node:test';
import assert from 'node:assert/strict';
import { countryName } from '../server/geo/country.js';

test('addresses turn into countries without leaving the server', () => {
  for (const [ip, name] of [['8.8.8.8', 'United States'], ['193.75.75.75', 'Norway'], ['2001:4600:4:fff', 'Norway'], ['192.168.1.4', null], ['10.0.0.1', null], ['::1', null], ['nonsense', null], ['', null], [undefined, null]]) assert.equal(countryName(ip), name, ip);
});
