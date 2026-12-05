(() => {
  const encoder = new TextEncoder(), decoder = new TextDecoder();
  const CONNECT = 1, CONNACK = 2, PUBLISH = 3, SUBACK = 9, PINGRESP = 13;

  const utf8 = value => { const bytes = encoder.encode(value); return [bytes.length >> 8, bytes.length & 255, ...bytes]; };
  function varint(n) {
    const out = [];
    do { let digit = n % 128; n = Math.floor(n / 128); if (n) digit |= 128; out.push(digit); } while (n);
    return out;
  }
  function packet(header, ...parts) {
    const size = parts.reduce((total, part) => total + part.length, 0);
    const head = [header, ...varint(size)], out = new Uint8Array(head.length + size);
    out.set(head);
    let offset = head.length;
    for (const part of parts) { out.set(part, offset); offset += part.length; }
    return out;
  }

  class MqttClient extends EventTarget {
    constructor(url, { will = null, keepAlive = 30 } = {}) {
      super();
      this.url = url; this.will = will; this.keepAlive = keepAlive;
      this.id = 'lw-' + crypto.getRandomValues(new Uint32Array(2)).join('').slice(0, 18);
      this.buffer = new Uint8Array(0); this.packetId = 0; this.socket = null; this.connected = false; this.pinger = 0;
    }
    connect(timeout = 8000) {
      return new Promise((resolve, reject) => {
        let settled = false;
        const fail = error => { if (settled) return; settled = true; clearTimeout(timer); this.socket?.close(); reject(error); };
        const timer = setTimeout(() => fail(new Error('Connection timed out')), timeout);
        const socket = this.socket = new WebSocket(this.url, 'mqtt');
        socket.binaryType = 'arraybuffer';
        socket.onopen = () => socket.send(this.connectPacket());
        socket.onerror = () => fail(new Error('Could not reach the server'));
        socket.onclose = () => {
          clearInterval(this.pinger);
          const was = this.connected; this.connected = false;
          if (!settled) fail(new Error('Connection closed'));
          else if (was) this.dispatchEvent(new Event('close'));
        };
        socket.onmessage = event => this.receive(new Uint8Array(event.data), code => {
          if (settled) return;
          settled = true; clearTimeout(timer);
          if (code) { socket.close(); reject(new Error('Server refused the connection (' + code + ')')); return; }
          this.connected = true;
          this.pinger = setInterval(() => this.send(new Uint8Array([0xc0, 0])), this.keepAlive * 800);
          resolve(this);
        });
      });
    }
    connectPacket() {
      let flags = 2;
      const payload = utf8(this.id);
      if (this.will) {
        flags |= 4 | (this.will.retain ? 32 : 0);
        payload.push(...utf8(this.will.topic), ...utf8(this.will.payload));
      }
      return packet(CONNECT << 4, [...utf8('MQTT'), 4, flags, this.keepAlive >> 8, this.keepAlive & 255], payload);
    }
    receive(chunk, onConnack) {
      const merged = new Uint8Array(this.buffer.length + chunk.length);
      merged.set(this.buffer); merged.set(chunk, this.buffer.length);
      let offset = 0;
      while (merged.length - offset >= 2) {
        let multiplier = 1, size = 0, cursor = offset + 1, digit;
        do {
          if (cursor >= merged.length) { this.buffer = merged.slice(offset); return; }
          digit = merged[cursor++]; size += (digit & 127) * multiplier; multiplier *= 128;
        } while (digit & 128);
        if (cursor + size > merged.length) break;
        const type = merged[offset] >> 4, body = merged.subarray(cursor, cursor + size);
        if (type === CONNACK) onConnack(body[1]);
        else if (type === PUBLISH) {
          const topicLength = (body[0] << 8) | body[1];
          const qos = (merged[offset] >> 1) & 3;
          const topic = decoder.decode(body.subarray(2, 2 + topicLength));
          const payload = decoder.decode(body.subarray(2 + topicLength + (qos ? 2 : 0)));
          this.dispatchEvent(new CustomEvent('message', { detail: { topic, payload } }));
        } else if (type !== SUBACK && type !== PINGRESP) break;
        offset = cursor + size;
      }
      this.buffer = merged.slice(offset);
    }
    send(bytes) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(bytes); }
    subscribe(topic) {
      this.packetId = this.packetId % 65535 + 1;
      this.send(packet(0x82, [this.packetId >> 8, this.packetId & 255], [...utf8(topic), 0]));
    }
    publish(topic, payload, { retain = false } = {}) {
      this.send(packet((PUBLISH << 4) | (retain ? 1 : 0), utf8(topic), encoder.encode(payload)));
    }
    close() {
      clearInterval(this.pinger);
      this.connected = false;
      const socket = this.socket;
      if (!socket) return;
      socket.onclose = null;
      this.send(new Uint8Array([0xe0, 0]));
      socket.close();
    }
  }

  window.osuMqtt = MqttClient;
})();
