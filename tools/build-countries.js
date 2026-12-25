// Rebuilds server/geo/countries.bin.gz, the table that turns an address into a
// country without asking any outside service. Run it now and then to refresh it:
//   npm pack @ip-location-db/geo-whois-asn-country && tar xzf ip-location-db-*.tgz
//   node tools/build-countries.js package
// Data: @ip-location-db/geo-whois-asn-country, CC BY 4.0 by the NRO (nro.net).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const dir = process.argv[2]; if (!dir) { console.error('Usage: node tools/build-countries.js <unpacked package>'); process.exit(1); }
const codes = [''];
const codeOf = (c) => { let i = codes.indexOf(c); if (i < 0) i = codes.push(c) - 1; return i; };
// Turns the ranges into a list of points where the country changes. Ranges can
// lie inside others; the inner one counts. IPv4 is exact, IPv6 goes down to /64.
function table(file, shift) {
  const starts = [0n], ids = [0], open = []; // open: ranges around the current point, innermost last
  const put = (at, id) => { if (starts.at(-1) === at) { starts.pop(); ids.pop(); } if (ids.at(-1) !== id) { starts.push(at); ids.push(id); } };
  const closeUntil = (at) => { while (open.length && open.at(-1).end <= at) { const { end } = open.pop(); while (open.length && open.at(-1).end <= end) open.pop(); put(end, open.length ? open.at(-1).id : 0); } };
  for (const line of fs.readFileSync(path.join(dir, file), 'utf8').split('\n')) {
    const [a, b, c] = line.trim().split(','); if (!c) continue;
    const from = BigInt(a) >> shift, end = (BigInt(b) >> shift) + 1n, id = codeOf(c);
    closeUntil(from); put(from, id); open.push({ end, id });
  }
  closeUntil(1n << 65n);
  return { starts, ids };
}
const v4 = table('geo-whois-asn-country-ipv4-num.csv', 0n), v6 = table('geo-whois-asn-country-ipv6-num.csv', 64n);
const head = Buffer.from(JSON.stringify({ codes, v4: v4.ids.length, v6: v6.ids.length, made: new Date().toISOString().slice(0, 10) }));
const size = Buffer.alloc(4); size.writeUInt32LE(head.length);
// The distances between points, stored byte by byte so that they compress well.
const pack = ({ starts, ids }) => {
  const n = starts.length, planes = Buffer.alloc(n * 8); let was = 0n;
  starts.forEach((s, i) => { let d = s - was; was = s; for (let k = 0; k < 8; k++, d >>= 8n) planes[k * n + i] = Number(d & 255n); });
  return [planes, Buffer.from(ids)];
};
const out = zlib.gzipSync(Buffer.concat([size, head, ...pack(v4), ...pack(v6)]), { level: 9 });
fs.writeFileSync(new URL('../server/geo/countries.bin.gz', import.meta.url), out);
console.log(`${v4.ids.length} + ${v6.ids.length} ranges, ${codes.length - 1} countries, ${(out.length / 1024).toFixed(0)} KB`);
