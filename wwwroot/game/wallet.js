// wallet.js - saldo Rp & hadiah (giveaway). Uang disimpan SERVER per akun; klien hanya menampilkan dan meminta transaksi.
export const rp = (n) => 'Rp ' + Math.round(+n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Tanggal & jam LOKAL perangkat (zona waktu pemain) untuk aturan giveaway harian. */
export function localClock(now = new Date()) {
  const p = (x) => String(x).padStart(2, '0');
  return { d: now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate()), t: p(now.getHours()) + ':' + p(now.getMinutes()) };
}

export class Wallet {
  constructor(token, money = 0) { this.token = token; this.money = money; this.gifts = []; this.listeners = []; this.timer = null; }
  on(fn) { this.listeners.push(fn); }
  emit() { for (const f of this.listeners) { try { f(this); } catch (_) {} } }
  async call(method, url, body) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(url, { method, cache: 'no-store', signal: ctl.signal, headers: Object.assign({ Authorization: 'Bearer ' + this.token }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
      let d = null; try { d = await r.json(); } catch (_) {}
      return { status: r.status, d: d || {} };
    } catch (_) { return { status: 0, d: { error: 'Tidak bisa terhubung ke server' } }; } finally { clearTimeout(t); }
  }
  /** Ambil saldo + hadiah yang bisa diklaim (sekaligus menandai pemain online). */
  async refresh() {
    const c = localClock(), r = await this.call('GET', 'api/wallet?d=' + c.d + '&t=' + c.t);
    if (r.d.ok) { this.money = r.d.money; this.gifts = r.d.gifts || []; this.emit(); }
    return r.d.ok;
  }
  start(ms = 30000) { this.stop(); this.timer = setInterval(() => this.refresh(), ms); }
  stop() { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
  async buy(id, qty = 1) {
    const r = await this.call('POST', 'api/shop/buy', { id, qty });
    if (r.d.money != null) { this.money = r.d.money; this.emit(); }
    return { ok: !!r.d.ok, error: r.d.error || (r.status ? 'Pembelian gagal' : 'Tidak bisa terhubung ke server'), money: this.money };
  }
  async sell(id, qty = 1) {
    const r = await this.call('POST', 'api/shop/sell', { id, qty });
    if (r.d.money != null) { this.money = r.d.money; this.emit(); }
    return { ok: !!r.d.ok, got: r.d.got || 0, error: r.d.error || 'Penjualan gagal' };
  }
  async claim(id) {
    const c = localClock(), r = await this.call('POST', 'api/gifts/claim', { id, d: c.d, t: c.t });
    if (r.d.ok) { this.money = r.d.money; this.gifts = this.gifts.filter((g) => g.id !== id); this.emit(); }
    return { ok: !!r.d.ok, amount: r.d.amount || 0, error: r.d.error || 'Klaim gagal' };
  }
}
