// world-models.js - geometri dunia gaya "rendah-bersih": pohon, batu, semak, tiang. Semua digabung (mergeShaded) + AO vertex-color.
import { Kit, blob } from './models.js';

const BARK = 0x5b3f26;

// Anggaran vertex dijaga ketat: pohon dirender ribuan kali per frame (instancing), jadi tiap segitiga dihitung.
const open = (THREE, rt, rb, h, seg) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, true);
/** Buang segitiga alas rata (tak terlihat) dari geometri non-indexed. */
function trimBottom(THREE, g) {
  const A = g.attributes.position.array; let y0 = 1e9; for (let i = 1; i < A.length; i += 3) if (A[i] < y0) y0 = A[i];
  const keep = []; for (let i = 0; i < A.length; i += 9) if (!(A[i + 1] <= y0 + 1e-5 && A[i + 4] <= y0 + 1e-5 && A[i + 7] <= y0 + 1e-5)) keep.push(i);
  const P = new Float32Array(keep.length * 9); keep.forEach((s, j) => P.set(A.subarray(s, s + 9), j * 9));
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.computeVertexNormals(); return o;
}
const cone = (THREE, r, h, seg) => new THREE.ConeGeometry(r, h, seg, 1, true);

/** Pinus: batang + 5 kerucut terbuka bertingkat (≈156 vertex). Tinggi ≈ 9.5. */
export function pineGeometry(THREE) {
  const k = new Kit(THREE, 0.24);
  k.add(open(THREE, 0.3, 0.55, 3.4, 6), BARK, 0, 1.7, 0, 0, 0, 0, 1, 1, 1, 0.1);
  [[2.9, 3.3, 1.5, 0x275c35], [2.5, 3.1, 3.0, 0x2a6438], [2.05, 2.9, 4.5, 0x2e6c3c], [1.55, 2.7, 5.9, 0x337542], [1.0, 2.5, 7.1, 0x3a8148]]
    .forEach(([r, h, y, c]) => k.add(cone(THREE, r, h, 9), c, 0, y + h / 2, 0, 0, 0, 0, 1, 1, 1, 0.34));
  return k.build();
}

/** Pohon daun lebar: batang + 2 cabang + 2 gumpalan besar + 4 gumpalan kecil (≈820 vertex). Tinggi ≈ 8.8. */
export function broadGeometry(THREE) {
  const k = new Kit(THREE, 0.24);
  k.add(open(THREE, 0.36, 0.6, 4.6, 7), BARK, 0, 2.3, 0, 0, 0, 0, 1, 1, 1, 0.1);
  k.add(open(THREE, 0.14, 0.2, 2.2, 5), BARK, 1.05, 4.9, 0.1, 0, 0, -0.8, 1, 1, 1, 0.1); k.add(open(THREE, 0.13, 0.19, 2.0, 5), BARK, -0.9, 4.8, -0.2, 0.2, 0, 0.8, 1, 1, 1, 0.1);
  [[0, 6.5, 0, 2.8, 0x478536, 1, 1], [1.2, 6.1, 0.5, 2.2, 0x519139, 2, 1]].forEach(([x, y, z, r, c, s, d]) => k.blob(r, c, x, y, z, 1, 0.86, 1, d, s, 0.14, 0.18));
  [[-1.7, 5.7, -0.5, 2.1, 0x438033, 3], [0.2, 7.5, 0.4, 1.9, 0x58993f, 4], [0.3, 5.5, -1.8, 1.8, 0x4c8838, 5], [-0.2, 5.4, 1.7, 1.7, 0x4a8636, 6]]
    .forEach(([x, y, z, r, c, s]) => k.blob(r, c, x, y, z, 1, 0.88, 1, 0, s, 0.12, 0));
  return k.build();
}

/** Pohon apel: seperti pohon daun lebar (buah apel digambar terpisah per buah oleh render-world agar bisa hilang saat dipetik). */
export function appleGeometry(THREE) {
  const k = new Kit(THREE, 0.24);
  k.add(open(THREE, 0.36, 0.6, 4.6, 7), BARK, 0, 2.3, 0, 0, 0, 0, 1, 1, 1, 0.1);
  k.add(open(THREE, 0.14, 0.2, 2.2, 5), BARK, 1.05, 4.9, 0.1, 0, 0, -0.8, 1, 1, 1, 0.1); k.add(open(THREE, 0.13, 0.19, 2.0, 5), BARK, -0.9, 4.8, -0.2, 0.2, 0, 0.8, 1, 1, 1, 0.1);
  [[0, 6.3, 0, 2.7, 0x4f8f3a, 1, 1], [1.2, 5.9, 0.5, 2.1, 0x58993f, 2, 1]].forEach(([x, y, z, r, c, s, d]) => k.blob(r, c, x, y, z, 1, 0.86, 1, d, s, 0.14, 0.18));
  [[-1.7, 5.5, -0.5, 2.0, 0x4a8a38, 3], [0.2, 7.2, 0.4, 1.8, 0x5c9c42, 4], [0.3, 5.3, -1.8, 1.7, 0x508c3a, 5], [-0.2, 5.2, 1.7, 1.6, 0x4e8a39, 6]]
    .forEach(([x, y, z, r, c, s]) => k.blob(r, c, x, y, z, 1, 0.88, 1, 0, s, 0.12, 0));
  return k.build();
}

/** Birch: batang putih + 1 gumpalan besar + 4 kecil (≈520 vertex). Tinggi ≈ 9.7. */
export function birchGeometry(THREE) {
  const k = new Kit(THREE, 0.2);
  k.add(open(THREE, 0.21, 0.42, 6.6, 6), 0xe8e4d8, 0, 3.3, 0, 0, 0, 0, 1, 1, 1, 0.1);
  k.blob(1.7, 0x78a845, 0, 7.5, 0, 1, 0.92, 1, 1, 1, 0.14, 0.1);
  [[0.9, 6.4, 0.3, 1.3, 0x86b350, 2], [-0.9, 6.6, -0.3, 1.4, 0x6f9f40, 3], [0.1, 8.5, 0.1, 1.2, 0x8fbb58, 4], [-0.2, 6.2, 0.9, 1.1, 0x7aa947, 5]]
    .forEach(([x, y, z, r, c, s]) => k.blob(r, c, x, y, z, 1, 0.92, 1, 0, s, 0.14, 0));
  return k.build();
}

/** Batu: 1 gumpalan bersudut tanpa alas (≈200 vertex); warna putih (dikali warna instance). */
export function rockGeometry(THREE) {
  const k = new Kit(THREE, 0.3);
  k.add(trimBottom(THREE, blob(THREE, 1, 1, 7, 0.22, 0.35)), 0xffffff, 0, 0.05, 0, 0, 0, 0, 1, 0.8, 1);
  return k.build();
}

/** Semak: 2 gumpalan tanpa alas (≈90 vertex). */
export function bushGeometry(THREE) {
  const k = new Kit(THREE, 0.3);
  k.add(trimBottom(THREE, blob(THREE, 0.9, 0, 2, 0.14, 0.3)), 0xffffff, 0, 0.5, 0, 0, 0, 0, 1, 0.85, 1);
  k.add(trimBottom(THREE, blob(THREE, 0.62, 0, 5, 0.14, 0.3)), 0xeeeeee, 0.7, 0.35, 0.25, 0, 0, 0, 1, 0.85, 1);
  return k.build();
}

/** Patok jalan reflektif (≈130 vertex). */
export function postGeometry(THREE) {
  const k = new Kit(THREE, 0.15);
  k.add(open(THREE, 0.13, 0.17, 1.7, 6), 0x7a5a38, 0, 0.85, 0, 0, 0, 0, 1, 1, 1, 0.1);
  k.add(cone(THREE, 0.13, 0.12, 6), 0xd33a2c, 0, 1.76, 0, 0, 0, 0, 1, 1, 1, 0);
  k.add(open(THREE, 0.14, 0.14, 0.24, 6), 0xd33a2c, 0, 1.5, 0, 0, 0, 0, 1, 1, 1, 0); k.add(open(THREE, 0.145, 0.145, 0.12, 6), 0xf4f4f0, 0, 1.28, 0, 0, 0, 0, 1, 1, 1, 0);
  return k.build();
}

/** Tower seluler: mast rangka 4 kaki meruncing (tinggi 38 m), antena sektor, lampu merah di puncak. */
export function towerGeometry(THREE) {
  const k = new Kit(THREE, 0.12), H = 38, STEEL = 0xb9bfc6, TILT = Math.atan((1.6 - 0.4) / H);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(open(THREE, 0.09, 0.13, H + 0.02, 4), STEEL, sx * 1.0, H / 2, sz * 1.0, -sz * TILT, 0, sx * TILT, 1, 1, 1, 0.1);
  for (let y = 3; y < H; y += 7) {
    const h = 1.6 - (1.2 * y) / H;
    for (const s of [-1, 1]) { k.box(2 * h, 0.08, 0.08, STEEL, 0, y, s * h, 0, 0, 0, 0); k.box(0.08, 0.08, 2 * h, STEEL, s * h, y, 0, 0, 0, 0, 0); }
  }
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; k.box(0.55, 1.7, 0.14, 0xe9ecef, Math.sin(a) * 0.95, 36.4, Math.cos(a) * 0.95, 0, a, 0, 0); }
  k.box(1.5, 0.15, 1.5, 0x777e86, 0, H, 0, 0, 0, 0, 0);
  k.cyl(0.04, 0.05, 2.2, STEEL, 0, H + 1.1, 0, 4, 0, 0, 0);
  k.cyl(0.14, 0.14, 0.26, 0xff2a1a, 0, H + 2.3, 0, 6, 0, 0, 0);
  return k.build();
}
