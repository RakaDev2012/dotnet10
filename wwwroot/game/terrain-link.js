// terrain-link.js - klien Worker medan. Jika Worker tidak tersedia/gagal, ready tetap false dan pemanggil memakai jalur sinkron.
export class TerrainLink {
  constructor(seed) {
    this.ready = false; this.dead = false; this.id = 1; this.pend = new Map(); this.w = null;
    try {
      if (typeof Worker === 'undefined') { this.dead = true; return; }
      this.w = new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' });
      this.w.onmessage = (e) => { const m = e.data; if (m.t === 'ready') this.ready = true; else if (m.t === 'res') { const f = this.pend.get(m.id); if (f) { this.pend.delete(m.id); f(m.d); } } };
      this.w.onerror = () => { this.ready = false; this.dead = true; };
      this.w.postMessage({ t: 'init', seed });
    } catch (_) { this.dead = true; }
  }
  /** Minta data medan; cb(data) dipanggil saat selesai. */
  job(x0, z0, S, N, drop, lite, cb) { const id = this.id++; this.pend.set(id, cb); this.w.postMessage({ t: 'job', id, x0, z0, S, N, drop, lite }); }
  get busy() { return this.pend.size; }
}
