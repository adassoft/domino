class DominoNetClient {
  constructor() {
    this.ws = null;
    this.onMessage = null;
    this.onDisconnect = null;
  }

  connect() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve, reject) => {
        this.ws.addEventListener('open', () => resolve(), { once: true });
        this.ws.addEventListener('error', (e) => reject(e), { once: true });
      });
    }

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}`;

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', () => resolve(), { once: true });
      ws.addEventListener('error', (err) => reject(err), { once: true });

      ws.addEventListener('message', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (this.onMessage) this.onMessage(data);
        } catch {
          // ignore malformed
        }
      });

      ws.addEventListener('close', () => {
        if (this.ws === ws) this.ws = null;
        if (this.onDisconnect) this.onDisconnect();
      });
    });
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export const netClient = new DominoNetClient();
