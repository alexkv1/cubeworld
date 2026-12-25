// WebSocket client. Set onMessage/onOpen/onClose, then call connect(). After an
// unexpected close, retry() connects again with growing pauses.
export class Net {
  constructor() {
    this.ws = null;
    this.attempt = 0;
    this.retryTimer = null;
    this.onMessage = () => {};
    this.onOpen = () => {};
    this.onClose = () => {};
    this.onError = () => {};
  }

  connect() {
    clearTimeout(this.retryTimer);
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = this.ws = new WebSocket(`${proto}://${location.host}`);
    ws.onopen = () => { if (ws === this.ws) this.onOpen(); };
    ws.onmessage = (e) => {
      if (ws !== this.ws) return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      this.onMessage(m);
    };
    ws.onclose = (e) => { if (ws === this.ws) this.onClose(e.code); };
    ws.onerror = () => { if (ws === this.ws) this.onError(); };
  }

  // 0.5 s, 1 s, 2 s, 4 s, then every 8 s. The random part keeps everyone from
  // coming back in the same instant after a server restart.
  retry() {
    clearTimeout(this.retryTimer);
    const wait = Math.min(8000, 500 * 2 ** this.attempt++) * (0.75 + Math.random() * 0.5);
    this.retryTimer = setTimeout(() => this.connect(), wait);
  }
  settled() { this.attempt = 0; }

  // Drop the connection on purpose; onClose is not called.
  close() {
    clearTimeout(this.retryTimer);
    const ws = this.ws; this.ws = null;
    if (ws) ws.close();
  }

  // Messages sent while offline are discarded: by the time the connection is
  // back they would describe the past.
  send(obj) { if (this.connected) this.ws.send(JSON.stringify(obj)); }

  get connecting() { return !!this.ws && this.ws.readyState === WebSocket.CONNECTING; }
  get connected() { return !!this.ws && this.ws.readyState === WebSocket.OPEN; }
}

// The signed-in account, remembered between visits: { name, token }.
const KEY = 'cw_session';
export const savedSession = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
  set(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: sign in each time */ } },
  clear() { try { localStorage.removeItem(KEY); } catch { /* nothing saved */ } },
};
