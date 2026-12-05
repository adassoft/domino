class DominoNetClient {
  constructor() {
    this.ws = null;
    this.onMessage = null;
    this.onDisconnect = null;
    this.onReconnect = null;
    this._pingTimer = null;
    this._reconnectTimer = null;
    this._intentionalClose = false;
    this.clientId = this._getOrCreateClientId();
  }

  _getOrCreateClientId() {
    try {
      let id = sessionStorage.getItem('domino_client_id');
      if (!id) {
        id = Math.random().toString(36).slice(2) + Date.now().toString(36);
        sessionStorage.setItem('domino_client_id', id);
      }
      return id;
    } catch {
      return Math.random().toString(36).slice(2);
    }
  }

  connect() {
    this._intentionalClose = false;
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

      ws.addEventListener(
        'open',
        () => {
          this._startPing();
          resolve();
        },
        { once: true }
      );
      ws.addEventListener('error', (err) => reject(err), { once: true });

      ws.addEventListener('message', (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === 'pong') return;
          if (this.onMessage) this.onMessage(data);
        } catch {
          // ignore malformed
        }
      });

      ws.addEventListener('close', () => {
        if (this.ws === ws) this.ws = null;
        this._stopPing();
        if (this.onDisconnect) this.onDisconnect();
        if (!this._intentionalClose && this.onReconnect) {
          clearTimeout(this._reconnectTimer);
          this._reconnectTimer = setTimeout(() => {
            this.onReconnect();
          }, 1200);
        }
      });
    });
  }

  _startPing() {
    this._stopPing();
    this._pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 12000);
  }

  _stopPing() {
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  disconnect() {
    this._intentionalClose = true;
    clearTimeout(this._reconnectTimer);
    this._stopPing();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export const netClient = new DominoNetClient();
