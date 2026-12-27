// Rate limiting: token buckets, per connection and per address.

export class Bucket {
  constructor(perSecond, burst) { this.rate = perSecond; this.burst = burst; this.tokens = burst; this.at = Date.now(); }
  take(n = 1) {
    const now = Date.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1000) * this.rate);
    this.at = now;
    if (this.tokens < n) return false;
    this.tokens -= n;
    return true;
  }
  get level() { return Math.min(this.burst, this.tokens + ((Date.now() - this.at) / 1000) * this.rate); }
  get full() { return this.level >= this.burst; }
}

// Buckets keyed by a string (address, account…); idle ones are forgotten.
export class KeyedLimiter {
  constructor(perSecond, burst) { this.rate = perSecond; this.burst = burst; this.map = new Map(); }
  take(key, n = 1) {
    let b = this.map.get(key);
    if (!b) this.map.set(key, b = new Bucket(this.rate, this.burst));
    return b.take(n);
  }
  empty(key) { const b = this.map.get(key); return !!b && b.level < 1; }
  sweep() { for (const [k, b] of this.map) if (b.full) this.map.delete(k); }
}

// What one connection may send, by kind of message: [per second, burst].
// The client punches every 0.18 s; the rest allows for fast but human play.
const RATES = {
  hit: [6, 7],
  build: [12, 20],     // place, plant, harvest
  use: [4, 8],         // doors, wrench
  fight: [6, 10],      // swings and shots; how often they count depends on the weapon
  trade: [8, 20],      // store, crafting, recycling, equipping, dropping
  chat: [0.8, 6],
  travel: [0.7, 6],    // entering worlds
};
const KIND = {
  hit: 'hit', place: 'build', plant: 'build', harvest: 'build',
  break: 'use', interact: 'use',
  buy: 'trade', take: 'trade', drop: 'trade', convert: 'trade', recycle: 'trade', craft: 'trade', equip: 'trade',
  dialog: 'trade', use: 'build', wrench: 'use', menu: 'use', worldlist: 'use', like: 'use', worldcheck: 'use', strike: 'fight', shoot: 'fight',
  chat: 'chat', claim: 'travel', enter: 'travel', respawn: 'travel',
};

export class ConnectionLimits {
  constructor() {
    this.all = new Bucket(60, 180); // past this the connection is dropped
    this.kinds = {};
    for (const [k, [r, b]] of Object.entries(RATES)) this.kinds[k] = new Bucket(r, b);
  }
  flooding() { return !this.all.take(); }
  allow(type) { return !Object.hasOwn(KIND, type) || this.kinds[KIND[type]].take(); }
}
