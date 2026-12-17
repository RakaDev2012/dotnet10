// van-layout.js - tata letak interior van (koordinat LOKAL van: x = ke kiri, z = ke depan, y = naik dari tanah). Murni (tanpa Three.js).
// Dipakai fisika pemain (jalan/duduk), model 3D, dan kamera.
// Semua koordinat di sini dalam SATUAN MODEL; model 3D diskalakan VAN_SCALE, jadi toWorld/toLocal mengalikan/membagi skala itu.
import { VAN_SCALE } from './config.js';

export const FLOOR_Y = 0.55;                 // tinggi lantai dari tanah
export const EYE_STAND = 1.70 / VAN_SCALE;   // tinggi mata berdiri di atas lantai (satuan model: tinggi manusia tidak ikut membesar)
export const EYE_SEAT = 1.30 / VAN_SCALE;     // tinggi mata duduk (kursi biasa) di atas lantai: sama dengan mata avatar
export const EYE_DRIVE = 1.36 / VAN_SCALE;    // kursi sopir (sandaran kepala & posisi setir lebih tinggi)
export const EYE_FOOT = 1.70;                // tinggi mata berjalan kaki di luar (m), sama dengan mata avatar (kepala 1,75 m)
export const BOX = { hx: 1.18, hz: 3.08 };   // kotak tabrak luar (tidak bisa ditembus dari luar)
export const DOOR = { z: -0.04, hz: 0.76 };    // pintu geser sisi kiri (+x): pusat z & setengah lebar
/** Semua pintu van. side: +1 = kiri (+x), -1 = kanan (-x). Pintu depan = pintu engsel (kursi seat terdekat). */
export const DOORS = [
  { id: 's', side: 1, z: -0.04, hz: 0.76, name: 'Pintu geser', cmd: 'door', y1: 1.64 },
  { id: 'l', side: 1, z: 1.34, hz: 0.44, name: 'Pintu depan kiri', cmd: 'dl', seat: 1, y1: 1.5, hinge: 1.78 },
  { id: 'r', side: -1, z: 1.34, hz: 0.44, name: 'Pintu depan kanan', cmd: 'dr', seat: 0, y1: 1.5, hinge: 1.78 },
];
export const DOOR_BY_ID = Object.fromEntries(DOORS.map((d) => [d.id, d]));
/** Pintu TERBUKA di sisi `side` yang lebar bukaannya mencakup z (margin mempersempit). doors = {s,l,r}. */
export function openDoorAt(doors, side, z, margin = 0) {
  for (const d of DOORS) if (d.side === side && doors && doors[d.id] && Math.abs(z - d.z) < d.hz - margin) return d;
  return null;
}
/** Pintu terdekat (terbuka atau tertutup) di sisi `side` dalam jarak z; null bila tak ada. */
export function doorNear(side, z, reach) {
  let best = null, bd = 1e9;
  for (const d of DOORS) { if (d.side !== side) continue; const dz = Math.abs(z - d.z); if (dz < d.hz + reach && dz < bd) { bd = dz; best = d; } }
  return best;
}
export const doorsFromMask = (m) => ({ s: !!(m & 1), l: !!(m & 2), r: !!(m & 4) });
export const doorsToMask = (d) => (d.s ? 1 : 0) | (d.l ? 2 : 0) | (d.r ? 4 : 0);

export const OVEN = { x: -0.7, z: -1.3, reach: 1.0 };   // oven listrik (dapur sisi kanan belakang): jangkauan buka oven (satuan model)
export const INT = { xMin: -0.88, xMax: 0.88, zMin: -2.55, zMax: 1.55 };   // batas jalan di dalam

// eye = posisi mata duduk: y di atas lantai (setinggi sandaran kepala kursi) & back = geser ke belakang (searah sandaran) agar kamera tepat di depan headrest
// yaw relatif terhadap van: 0 = menghadap depan, positif = menoleh ke kiri (+x)
export const SEATS = [
  { id: 0, name: 'Sopir', x: -0.55, z: 1.15, yaw: 0, eye: { y: 1.2, back: 0.14 } },
  { id: 1, name: 'Penumpang depan', x: 0.55, z: 1.15, yaw: 0, eye: { y: 1.2, back: 0.14 } },
  { id: 2, name: 'Bangku kanan 1', x: -0.74, z: 0.3, yaw: Math.PI / 2, eye: { y: 1.0, back: 0.12 } },
  { id: 3, name: 'Bangku kanan 2', x: -0.74, z: -0.55, yaw: Math.PI / 2, eye: { y: 1.0, back: 0.12 } },
  { id: 4, name: 'Bangku kiri belakang', x: 0.72, z: -1.25, yaw: -Math.PI / 2, eye: { y: 0.98, back: 0.12 } },   // di belakang pintu geser, jalan ke pintu tetap lapang
  // kasur belakang (maks 2 orang rebahan, kepala di sisi belakang): x,z = titik pinggul; avatar rebah menghadap atas
  { id: 5, name: 'Kasur kiri', x: -0.27, z: -1.82, yaw: 0, bed: true, lie: true, top: 0.56, eye: { y: 0.2, back: -0.62 } },
  { id: 6, name: 'Kasur kanan', x: 0.27, z: -1.82, yaw: 0, bed: true, lie: true, top: 0.56, eye: { y: 0.2, back: -0.62 } },
];

// penghalang di dalam (persegi: x0,x1,z0,z1)
export const COLLIDERS = [
  { x0: -0.95, x1: -0.5, z0: 0.0, z1: 0.6 },        // bangku kanan 1
  { x0: -0.95, x1: -0.5, z0: -0.85, z1: -0.25 },    // bangku kanan 2
  { x0: 0.5, x1: 0.95, z0: -1.55, z1: -0.95 },      // bangku kiri belakang
  { x0: -0.5, x1: -0.1, z0: -0.85, z1: 0.6 },       // meja
  { x0: -0.95, x1: 0.95, z0: -2.6, z1: -1.75 },     // kasur belakang
  { x0: -0.95, x1: -0.55, z0: -1.65, z1: -1.05 },   // lemari
  { x0: -0.85, x1: -0.25, z0: 0.95, z1: 1.35 },     // kursi sopir
  { x0: 0.25, x1: 0.85, z0: 0.95, z1: 1.35 },       // kursi penumpang depan
];

// tinggi permukaan atas tiap penghalang di atas lantai (satuan model) -> benda yang ditaruh (powerbank) bertumpu di permukaan, bukan menembus furnitur
const TOPS = [0.46, 0.46, 0.46, 0.77, 0.56, 0.88, 0.46, 0.46, 0.56];
COLLIDERS.forEach((c, i) => { c.top = TOPS[i]; });
export function surfaceY(x, z) { let t = 0; for (const c of COLLIDERS) if (x >= c.x0 - 0.03 && x <= c.x1 + 0.03 && z >= c.z0 - 0.03 && z <= c.z1 + 0.03) t = Math.max(t, c.top); return FLOOR_Y + t; }

export const SCALE = VAN_SCALE;

/** Konversi lokal van (satuan model) -> dunia (meter, heading h). */
export function toWorld(v, lx, lz, out) {
  const s = Math.sin(v.heading), c = Math.cos(v.heading);
  out.x = v.x + SCALE * (s * lz + c * lx); out.z = v.z + SCALE * (c * lz - s * lx);
  return out;
}
/** Konversi dunia (meter) -> lokal van (satuan model). */
export function toLocal(v, wx, wz, out) {
  const s = Math.sin(v.heading), c = Math.cos(v.heading), dx = wx - v.x, dz = wz - v.z;
  out.x = (dx * c - dz * s) / SCALE; out.z = (dx * s + dz * c) / SCALE;
  return out;
}
