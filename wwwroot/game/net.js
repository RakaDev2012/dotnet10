// net.js - klien WebSocket ke server relay (lobby host/join, pesan client<->host).
export class Net {
  constructor(token) {
    this.token = token; this.ws = null; this.open = false; this.handlers = {}; this.ping = 0; this.timer = null; this.onclose = null;
  }

  connect() {
    return new Promise((resolve, reject) => {
      let done = false;
      try {
        const u = new URL('ws', document.baseURI);
        u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
        u.searchParams.set('t', this.token);
        const ws = this.ws = new WebSocket(u.toString());
        const to = setTimeout(() => { if (!done) { done = true; try { ws.close(); } catch (_) {} reject(new Error('Koneksi ke server timeout')); } }, 15000);
        ws.onopen = () => { clearTimeout(to); this.open = true; done = true; this.timer = setInterval(() => this.send({ t: 'ping', c: Date.now() }), 4000); resolve(); };
        ws.onmessage = (e) => {
          let m; try { m = JSON.parse(e.data); } catch (_) { return; }
          if (m.t === 'pong') { this.ping = Date.now() - m.c; return; }
          const h = this.handlers[m.t]; if (h) for (const f of h) f(m);
        };
        ws.onerror = () => { if (!done) { done = true; clearTimeout(to); reject(new Error('WebSocket gagal tersambung (server/hosting tidak mendukung WebSocket?)')); } };
        ws.onclose = () => { this.open = false; clearInterval(this.timer); clearTimeout(to); if (!done) { done = true; reject(new Error('Koneksi ditolak server')); } if (this.onclose) this.onclose(); };
      } catch (e) { reject(e); }
    });
  }

  on(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); }
  off(type) { delete this.handlers[type]; }
  send(o) { if (this.open && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }

  /** Kirim lalu tunggu balasan pertama bertipe okType atau 'err'. */
  request(msg, okType, timeout = 8000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { cleanup(); reject(new Error('Server tidak merespons')); }, timeout);
      const ok = (m) => { cleanup(); resolve(m); }, er = (m) => { cleanup(); reject(new Error(m.m || 'Gagal')); };
      const cleanup = () => { clearTimeout(t); this.handlers[okType] = (this.handlers[okType] || []).filter((f) => f !== ok); this.handlers.err = (this.handlers.err || []).filter((f) => f !== er); };
      this.on(okType, ok); this.on('err', er);
      this.send(msg);
    });
  }

  close() { try { this.open = false; this.ws && this.ws.close(); } catch (_) {} }
}
