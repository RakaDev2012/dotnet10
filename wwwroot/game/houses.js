// houses.js - tata letak rumah (dinding, furnitur, titik loot) + isi loot (murni, deterministik dari seed + id rumah).
// Koordinat lokal rumah: x = lebar (kanan), z = kedalaman (+z = sisi pintu menghadap jalan), y = tinggi dari lantai.
import { ITEMS } from './items.js';
import { mulberry32, hash2 } from './noise.js';

/** Jeda isi ulang loot setelah diambil (ms): 25 menit nyata. */
export const LOOT_RESPAWN_MS = 25 * 60 * 1000;
export const WALL_T = 0.3, WALL_H = 2.9, DOOR_W = 1.3;

const POOL = ITEMS.filter((it) => it.price > 0 && !it.rod && !it.pb && !it.phone);
const WEIGHT = POOL.map((it) => 1 / Math.sqrt(Math.max(1, it.price / 1000)));    // barang murah lebih sering, barang mahal langka
const SUM = WEIGHT.reduce((a, b) => a + b, 0);

/** Furnitur + titik taruh barang untuk rumah berukuran w x d. solid = dipakai sebagai penghalang tabrakan. */
export function houseLayout(w, d) {
  const ix = w / 2 - WALL_T / 2, iz = d / 2 - WALL_T / 2;
  const furn = [
    { t: 'bed', x: -ix + 0.75, z: -iz + 1.05, sx: 1.5, sz: 2.1, solid: true },
    { t: 'wardrobe', x: ix - 0.65, z: -iz + 0.35, sx: 1.2, sz: 0.6, solid: true },
    { t: 'table', x: 0.5, z: -0.2, sx: 1.3, sz: 0.8, solid: true },
    { t: 'chair', x: 0.5, z: -1.0, sx: 0.45, sz: 0.45, rot: 0 }, { t: 'chair', x: 0.5, z: 0.75, sx: 0.45, sz: 0.45, rot: 2 },
    { t: 'counter', x: ix - 0.3, z: iz - 1.3, sx: 0.6, sz: 2.2, solid: true },
    { t: 'shelf', x: -ix + 0.2, z: iz - 1.4, sx: 0.4, sz: 1.6, solid: true },
    { t: 'rug', x: 0, z: 1.0, sx: 2.6, sz: 1.8 },
  ];
  const spots = [
    { x: 0.2, z: -0.2, y: 0.78 }, { x: 0.85, z: -0.2, y: 0.78 },                    // meja makan
    { x: ix - 0.3, z: iz - 0.8, y: 0.93 }, { x: ix - 0.3, z: iz - 1.8, y: 0.93 },   // meja dapur
    { x: -ix + 0.2, z: iz - 1.0, y: 1.08 }, { x: -ix + 0.2, z: iz - 1.8, y: 1.58 }, // rak
    { x: -ix + 0.75, z: -iz + 1.2, y: 0.58 },                                        // kasur
    { x: -0.9, z: 0.9, y: 0.03 }, { x: -0.8, z: -1.8, y: 0.03 }, { x: 1.9, z: 0.9, y: 0.03 }, { x: -ix + 0.6, z: 0.0, y: 0.03 },   // lantai
  ];
  return { furn, spots, ix, iz };
}

/** Posisi dunia titik (lx,lz,y) rumah h. */
export function houseWorld(h, lx, lz, y) { return { x: h.x + h.tx * lx + h.ux * lz, z: h.z + h.tz * lx + h.uz * lz, y: h.y + y }; }

/** Potongan dinding sebagai kotak lokal {x,z,sx,sz} (tinggi penuh) untuk tabrakan; celah pintu di dinding depan. */
export function houseWalls(w, d) {
  const T = WALL_T, g = DOOR_W / 2, side = (w / 2 - g);
  return [
    { x: 0, z: -d / 2, sx: w, sz: T },                                           // belakang
    { x: -w / 2, z: 0, sx: T, sz: d }, { x: w / 2, z: 0, sx: T, sz: d },        // samping
    { x: -(g + side / 2), z: d / 2, sx: side, sz: T }, { x: g + side / 2, z: d / 2, sx: side, sz: T },   // depan kiri/kanan pintu
  ];
}

/** @returns {{id:string,n:number,spot:number}[]} 2..6 slot di titik berbeda, tiap slot 1..5 buah (barang mahal cenderung lebih sedikit). */
export function houseLoot(h, seed) {
  const r = mulberry32((Math.imul(hash2(h.x | 0, h.z | 0, seed + 5) * 1e9 | 0, 2654435761) ^ seed) | 0), out = [], used = new Set();
  const slots = 2 + Math.floor(r() * 5), ns = 11, perm = Array.from({ length: ns }, (_, i) => i);
  for (let i = ns - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < slots; i++) {
    let t = r() * SUM, k = 0; while (k < POOL.length - 1 && t > WEIGHT[k]) { t -= WEIGHT[k]; k++; }
    const it = POOL[k], sp = perm[i]; if (used.has(it.id)) continue; used.add(it.id);
    const mx = it.price > 40000 ? 2 : it.price > 15000 ? 3 : 5;
    out.push({ id: it.id, n: 1 + Math.floor(r() * mx), spot: sp });
  }
  return out;
}
