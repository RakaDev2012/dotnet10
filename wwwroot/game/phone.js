// phone.js - status HP: baterai, WiFi, hotspot, data seluler. Murni (tanpa DOM). Konektivitas dihitung di phone-net.js.
import { CONNECT_S } from './phone-net.js';

export const DRAIN_PER_S = 1 / 16;     // terbuka: -1% tiap 16 detik
export const TORCH_DRAIN_PER_S = 1 / 4;   // senter menyala: -1% tiap 4 detik (tidak mengisi daya)
// Mengisi daya (v3.40): HP TIDAK lagi mengisi sendiri saat ditutup.
//  - di dalam van atau radius CHARGE_RADIUS dari van: ambil daya baterai van (VAN_DRAW_KW), +1% tiap detik
//  - di luar jangkauan van: sinar matahari, +1% tiap 2 detik pada cahaya penuh; makin redup makin lambat (SUN_FULL_S .. SUN_FULL_S + SUN_SLOW_S detik per 1%); malam/teduh/di bawah atap = tidak mengisi
export const CHARGE_RADIUS = 16;       // meter dari van
export const VAN_CHARGE_PER_S = 1;     // %/dtk dari baterai van
export const VAN_DRAW_KW = 0.1;        // daya yang diambil dari baterai van saat HP mengisi
export const SUN_FULL_S = 2;           // detik per 1% pada cahaya matahari penuh
export const SUN_SLOW_S = 2;           // tambahan detik per 1% pada cahaya paling redup (melambat 1 dtk di cahaya 50%)
/** Laju isi (%/dtk) dari matahari untuk faktor cahaya f (0..1). */
export const sunRate = (f) => (f < 0.03 ? 0 : 1 / (SUN_FULL_S + SUN_SLOW_S * (1 - Math.min(1, f))));

export class PhoneState {
  constructor() {
    this.battery = 100; this.open = false; this.torch = false;
    this.wifi = false; this.ssid = ''; this.connecting = null;     // connecting: {ssid, t}
    this.hotspot = false; this.cellular = false;
    this.app = 'home'; this.chg = ''; this.chgRate = 0;   // chg: '' | 'van' | 'sun' (diisi phone-sys tiap frame)
  }

  get on() { return this.battery > 0; }
  get charging() { return !!this.chg && this.chgRate > 0 && this.battery < 100; }
  toggleTorch() { if (this.battery <= 0) { this.torch = false; return false; } this.torch = !this.torch; return this.torch; }

  /** scan(): daftar WiFi yang terlihat (phone-net.scan). */
  update(dt, scan) {
    let d = 0; if (this.open) d += DRAIN_PER_S; if (this.torch) d += TORCH_DRAIN_PER_S;
    const gain = this.charging ? this.chgRate : 0;   // mengisi tetap berjalan saat HP terbuka / senter menyala (bersih = isi - pakai)
    this.battery = Math.max(0, Math.min(100, this.battery + (gain - d) * dt));
    if (this.battery <= 0) this.torch = false;
    if (!this.on) { this.ssid = ''; this.connecting = null; return; }
    const c = this.connecting;
    if (c) {
      if (!this.wifi) { this.connecting = null; return; }
      c.t -= dt;
      if (c.t <= 0) { this.connecting = null; if (scan().some((n) => n.ssid === c.ssid)) this.ssid = c.ssid; }
    }
  }

  setWifi(on) { this.wifi = !!on; if (!on) { this.ssid = ''; this.connecting = null; } }
  connect(ssid) { if (!this.on || !this.wifi) return; this.ssid = ''; this.connecting = { ssid, t: CONNECT_S }; }
  toggleHotspot() { if (this.on) this.hotspot = !this.hotspot; }
  toggleCellular() { if (this.on) this.cellular = !this.cellular; }

  /** Status yang dibagikan ke pemain lain. */
  pub() { return { on: this.on, w: this.wifi, ss: this.ssid, h: this.hotspot, c: this.cellular }; }

  toSave() { return { b: +this.battery.toFixed(2), w: this.wifi, h: this.hotspot, c: this.cellular }; }
  fromSave(s) {
    if (!s || typeof s !== 'object') return;
    if (typeof s.b === 'number' && isFinite(s.b)) this.battery = Math.min(100, Math.max(0, s.b));
    this.wifi = !!s.w; this.hotspot = !!s.h; this.cellular = !!s.c;
  }
}
