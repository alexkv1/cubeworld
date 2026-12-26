// The server ignores punches that come too fast, see RATES in server/limits.js.
// Waiting a moment instead of sending those means that every punch you see counts.
const PER_SECOND = 5.7, AT_ONCE = 5; // a little less than the server takes, for a connection that bunches them up

export class Punches {
  constructor() { this.left = AT_ONCE; this.at = 0; }
  // May one go out now (in ms)? If so, it is counted.
  take(now) {
    this.left = Math.min(AT_ONCE, this.left + (now - this.at) / 1000 * PER_SECOND); this.at = now;
    if (this.left < 1) return false;
    this.left--; return true;
  }
}
