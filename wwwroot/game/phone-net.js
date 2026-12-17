// phone-net.js - konektivitas HP dalam game (murni, tanpa DOM/Three.js).
// Sumber internet: tower seluler (jangkauan <=4 km). Hotspot pemain membagikan internet milik pemain itu (100 m).
// "Satu jaringan" = pemain yang terhubung ke hotspot yang sama (termasuk pemilik hotspot), tetap saling terhubung walau tanpa internet.
export const WIFI_R = 100;          // jangkauan hotspot (m)
export const CONNECT_S = 2;         // detik untuk tersambung ke WiFi

/** Kekuatan sinyal q (0..1, turun linear terhadap jarak) -> jumlah bar 0..4; tiap bar = 25% kekuatan. q<=0 = tidak ada sinyal. */
export const barsOf = (q) => (q > 0 ? Math.min(4, Math.max(1, Math.ceil(q * 4 - 1e-9))) : 0);
/** Kekuatan WiFi pada jarak d dari sumbernya (100 m = 0). */
export const wifiQ = (d) => Math.max(0, 1 - d / WIFI_R);

/** state pemain: {name,x,z,on,w,ss,h,c}  on=HP menyala, w=WiFi aktif, ss=SSID tersambung, h=hotspot aktif, c=data seluler aktif */
export class PhoneNet {
  constructor(world) { this.w = world; }

  /** Tower seluler yang menjangkau (x,z): {tower, d, q} (q = kekuatan 0..1) atau null. */
  cell(x, z) {
    let best = null, bq = 0;
    for (const t of this.w.towers) {
      const d = Math.hypot(x - t.x, z - t.z); if (d >= t.r) continue;
      const q = 1 - d / t.r; if (q > bq) { bq = q; best = { tower: t, d, q }; }
    }
    return best;
  }

  /** Internet lewat uplink sendiri (seluler) - dipakai juga untuk dibagikan lewat hotspot. */
  uplink(P) {
    if (!P || !P.on) return false;
    if (P.c && this.cell(P.x, P.z)) return true;
    return false;
  }

  /** Koneksi WiFi P yang masih sah: {kind,src,net,internet,d} atau null. players = {name: state}. */
  link(P, players) {
    if (!P.on || !P.w || !P.ss) return null;
    const Q = players[P.ss];
    if (Q && Q.name !== P.name && Q.on && Q.h) {
      const d = Math.hypot(P.x - Q.x, P.z - Q.z);
      if (d <= WIFI_R) return { kind: 'hotspot', src: Q, net: 'hs:' + Q.name, internet: this.uplink(Q), d, q: wifiQ(d) };
    }
    return null;
  }

  /** Status jaringan lengkap P: {cell, link, internet, nets:Set}. */
  status(P, players) {
    const cell = P.on && P.c ? this.cell(P.x, P.z) : null;
    const link = this.link(P, players);
    const nets = new Set();
    if (link) nets.add(link.net);
    if (P.on && P.h) nets.add('hs:' + P.name);
    return { cell, link, internet: !!(cell || (link && link.internet)), nets, on: !!P.on };
  }

  /** Apakah A dan B bisa saling berkomunikasi (chat/voice)? sa,sb = hasil status(). */
  reach(sa, sb) {
    if (!sa.on || !sb.on) return false;
    if (sa.internet && sb.internet) return true;
    for (const n of sa.nets) if (sb.nets.has(n)) return true;
    return false;
  }

  /** Daftar WiFi yang terlihat dari P: hotspot dalam 100 m. */
  scan(P, players) {
    const out = [];
    if (!P.on || !P.w) return out;
    for (const n in players) {
      const Q = players[n]; if (Q.name === P.name || !Q.on || !Q.h) continue;
      const d = Math.hypot(P.x - Q.x, P.z - Q.z); if (d <= WIFI_R) out.push({ ssid: Q.name, kind: 'hotspot', d });
    }
    return out.sort((a, b) => a.d - b.d);
  }
}
