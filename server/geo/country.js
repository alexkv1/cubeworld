// Turns a player's address into a country name with a table on this server
// (countries.bin.gz, made by tools/build-countries.js). Addresses are never
// sent anywhere or saved.
import fs from 'node:fs';
import net from 'node:net';
import zlib from 'node:zlib';

// home networks and the like belong to no country
const PRIVATE = new net.BlockList();
for (const [at, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]]) PRIVATE.addSubnet(at, bits);

let tables = null;
try {
  const b = zlib.gunzipSync(fs.readFileSync(new URL('./countries.bin.gz', import.meta.url))), n = b.readUInt32LE(0);
  const head = JSON.parse(b.subarray(4, 4 + n)); let at = 4 + n;
  const read = (count) => {
    const raw = new Uint8Array(count * 8); // little-endian numbers from their separate bytes
    for (let k = 0; k < 8; k++) for (let i = 0; i < count; i++) raw[i * 8 + k] = b[at + k * count + i];
    const starts = new BigUint64Array(raw.buffer); for (let i = 1; i < count; i++) starts[i] += starts[i - 1];
    const ids = Uint8Array.from(b.subarray(at + count * 8, at + count * 9)); at += count * 9; return { starts, ids };
  };
  tables = { codes: head.codes, v4: read(head.v4), v6: read(head.v6) };
} catch (e) { console.warn('[country] no table, countries stay unknown:', e.message); }

function find({ starts, ids }, n) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= n) lo = mid; else hi = mid - 1; }
  return ids[lo];
}
// '1.2.3.4', or the first groups of an IPv6 address -> 'NO', or null
export function countryCode(ip) {
  if (!tables || !ip || (net.isIPv4(ip) && PRIVATE.check(ip))) return null;
  let id;
  if (ip.includes(':')) {
    const groups = ip.split('::')[0].split(':'); let n = 0n;
    for (let i = 0; i < 4; i++) n = (n << 16n) | BigInt(parseInt(groups[i], 16) || 0);
    id = find(tables.v6, n);
  } else if (net.isIPv4(ip)) id = find(tables.v4, BigInt(ip.split('.').reduce((n, part) => n * 256 + Number(part), 0)));
  else return null;
  return tables.codes[id] || null;
}
const names = new Intl.DisplayNames(['en'], { type: 'region' });
export function countryName(ip) { const c = countryCode(ip); try { return c && names.of(c); } catch { return null; } }
