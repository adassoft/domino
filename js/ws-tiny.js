import crypto from 'node:crypto';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export function attachWebSocketServer(httpServer, onConnection) {
  httpServer.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(key + WS_GUID)
      .digest('base64');

    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n'
    ];
    socket.write(headers.join('\r\n'));

    const client = new TinyWebSocketClient(socket);
    onConnection(client, req);
  });
}

class TinyWebSocketClient {
  constructor(socket) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.closed = false;
    this.handlers = { message: [], close: [] };

    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._handleClose());
    socket.on('error', () => this._handleClose());
  }

  on(event, fn) {
    if (this.handlers[event]) this.handlers[event].push(fn);
  }

  send(text) {
    if (this.closed || this.socket.destroyed) return;
    const payload = Buffer.from(String(text), 'utf8');
    const len = payload.length;
    let header;

    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x81; // FIN + text frame
      header[1] = len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x81;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x81;
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }

    this.socket.write(Buffer.concat([header, payload]));
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      const frame = Buffer.from([0x88, 0x00]);
      this.socket.end(frame);
    } catch {
      this.socket.destroy();
    }
  }

  _handleClose() {
    if (this.closed) return;
    this.closed = true;
    this.handlers.close.forEach((fn) => fn());
  }

  _onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        payloadLen = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + payloadLen) return;

      const mask = masked ? this.buffer.subarray(offset, offset + 4) : null;
      const dataStart = offset + maskLen;
      const raw = Buffer.from(this.buffer.subarray(dataStart, dataStart + payloadLen));
      this.buffer = this.buffer.subarray(dataStart + payloadLen);

      if (masked && mask) {
        for (let i = 0; i < raw.length; i++) {
          raw[i] ^= mask[i % 4];
        }
      }

      if (opcode === 0x08) {
        this.close();
        this._handleClose();
        return;
      }
      if (opcode === 0x09) {
        // Ping -> Pong
        const pongHeader = Buffer.from([0x8a, raw.length]);
        this.socket.write(Buffer.concat([pongHeader, raw]));
        continue;
      }
      if (opcode === 0x01 || opcode === 0x00) {
        const text = raw.toString('utf8');
        this.handlers.message.forEach((fn) => fn(text));
      }
    }
  }
}
