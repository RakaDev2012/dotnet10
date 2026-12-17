// life-link.js - jembatan thread utama <-> simulasi kehidupan. Memakai Web Worker; bila tidak tersedia/gagal dimuat, jalan di thread utama (SimCore langsung).
import { SimCore } from './life-sim.js';

export class LifeLink {
  /** onMsg(m): pesan keluaran dari simulasi ('ready' | 'out'). world dipakai bersama hanya pada mode tanpa Worker. */
  constructor(onMsg, world) {
    this.onMsg = onMsg; this.world = world; this.id = 1; this.pend = new Map(); this.q = []; this.mode = 'worker'; this.ready = false; this.core = null; this.w = null;
    let ok = false;
    try {
      if (typeof Worker !== 'undefined') {
        this.w = new Worker(new URL('./life-worker.js', import.meta.url), { type: 'module' });
        this.w.onmessage = (e) => this._in(e.data);
        this.w.onerror = () => { if (!this.ready) this._inline(); };
        ok = true;
      }
    } catch (_) { ok = false; }
    if (!ok) this._inline();
  }
  _inline() {
    if (this.w) { try { this.w.terminate(); } catch (_) {} this.w = null; }
    this.mode = 'inline'; this.core = new SimCore((m) => this._in(m)); this.timer = setInterval(() => this.core.tick(), 50);
    const q = this.q; this.q = []; for (const m of q) this._send(m);
  }
  _in(m) { if (m.t === 'ready') this.ready = true; if (m.t === 'res') { const f = this.pend.get(m.id); if (f) { this.pend.delete(m.id); f(m.r); } return; } this.onMsg(m); }
  _send(m) { if (this.core) this.core.handle(m); else if (this.w) this.w.postMessage(m); }
  /** init = pesan 'init' pertama; harus dikirim sebelum yang lain. */
  send(m) { if (!this.core && !this.w) this.q.push(m); else this._send(m); }
  call(m) { return new Promise((res) => { m.id = this.id++; this.pend.set(m.id, res); this.send(m); }); }
  stop() { if (this.w) this.w.terminate(); if (this.timer) clearInterval(this.timer); }
}
