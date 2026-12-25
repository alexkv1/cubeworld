// Thin WebSocket client. Set onMessage/onOpen/onClose then call connect().
export class Net {
  constructor() {
    this.ws = null;
    this.queue = [];
    this.onMessage = () => {};
    this.onOpen = () => {};
    this.onClose = () => {};
    this.onError = () => {};
  }

  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${proto}://${location.host}`);
    this.ws.onopen = () => {
      for (const m of this.queue) this.ws.send(m);
      this.queue.length = 0;
      this.onOpen();
    };
    this.ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      this.onMessage(m);
    };
    this.ws.onclose = () => this.onClose();
    this.ws.onerror = () => this.onError();
  }

  send(obj) {
    const data = JSON.stringify(obj);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(data);
    else this.queue.push(data);
  }

  get connected() { return this.ws && this.ws.readyState === WebSocket.OPEN; }
}
