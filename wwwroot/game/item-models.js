// item-models.js - model 3D prosedural semua item toko (low-poly, warna vertex). Satuan generator = cm; hasil dalam meter.
import { matrix } from './util3d.js';
import { roundBox, lathe, mergeShaded } from './models.js';
import { buildFish } from './fish-models.js';

const BR = 0x5a3a1a, LF = 0x3f8f2f, WH = 0xf4f0e6, TIN = 0xc0c8d0, BK = 0x222222;
const sh = (c, k) => { const r = ((c >> 16) & 255) * k, g = ((c >> 8) & 255) * k, b = (c & 255) * k; return (Math.min(255, r) << 16) | (Math.min(255, g) << 8) | Math.min(255, b); };

class MB {
  constructor(THREE, hi) { this.T = THREE; this.parts = []; this.hi = hi; this.sg = hi ? 14 : 8; this.sh = hi ? 10 : 6; }
  put(g, c, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { this.parts.push({ g, c, m: matrix(this.T, x * 0.01, y * 0.01, z * 0.01, rx, ry, rz, sx, sy, sz) }); }
  S(r, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const re = r * Math.max(sx, sy, sz), big = re >= 3.5, mid = re >= 1.4;   // segmen menyesuaikan ukuran tampak (hemat vertex)
    const ws = this.hi ? (big ? 12 : mid ? 9 : 6) : (big ? 8 : mid ? 6 : 5), hs = this.hi ? (big ? 8 : mid ? 6 : 4) : (big ? 5 : mid ? 4 : 3);
    this.put(new this.T.SphereGeometry(r * 0.01, ws, hs), c, x, y, z, rx, ry, rz, sx, sy, sz);
  }
  C(rt, rb, h, c, x = 0, y = 0, z = 0, rx = 0, rz = 0, seg = this.sg) {
    const T = this.T;
    // silinder lurus berukuran cukup: pakai profil bevel (tepi membulat) agar tidak tampak kaku
    if (rt === rb && rt >= (this.hi ? 0.9 : 3) && h >= 0.9) {
      const b = Math.min(0.32, rt * 0.22, h * 0.3) * 0.01, R = rt * 0.01, Hh = h * 0.005;
      this.put(lathe(T, [[0, -Hh], [R - b, -Hh], [R, -Hh + b], [R, Hh - b], [R - b, Hh], [0, Hh]], seg, false), c, x, y, z, rx, 0, rz);
    } else this.put(new T.CylinderGeometry(rt * 0.01, rb * 0.01, h * 0.01, seg), c, x, y, z, rx, 0, rz);
  }
  B(w, h, d, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = Math.min(w, h, d), r = m >= 1.2 ? Math.min(0.35, m * 0.18) : 0;
    this.put(r > 0 && (this.hi || m >= 4) ? roundBox(this.T, w * 0.01, h * 0.01, d * 0.01, r * 0.01) : new this.T.BoxGeometry(w * 0.01, h * 0.01, d * 0.01), c, x, y, z, rx, ry, rz);
  }
  K(r, h, c, x = 0, y = 0, z = 0, rx = 0, rz = 0, seg = this.sg) { this.put(new this.T.ConeGeometry(r * 0.01, h * 0.01, seg), c, x, y, z, rx, 0, rz); }
  O(R, r, c, x = 0, y = 0, z = 0, rx = Math.PI / 2, ry = 0, rz = 0) { this.put(new this.T.TorusGeometry(R * 0.01, r * 0.01, this.hi ? 7 : 5, this.hi ? 12 : 9), c, x, y, z, rx, ry, rz); }
  leaf(c, x, y, z, rz = 0.5, s = 1) { this.S(1.8 * s, c, x, y, z, 1.4, 0.22, 0.7, 0, 0, rz); }
  stem(h, y, c = BR) { this.C(0.25, 0.3, h, c, 0, y + h / 2, 0); }
}

// ---- pembantu bentuk bersama
const bottle = (b, c, h, r, label, cap) => { b.C(r, r, h, c[0], 0, h / 2); b.C(r * 0.45, r, h * 0.2, c[0], 0, h + h * 0.1); b.C(r * 0.5, r * 0.5, 1.4, cap, 0, h * 1.2 + 0.7); b.C(r + 0.05, r + 0.05, h * 0.38, label, 0, h * 0.5); };
const can = (b, c, h, r) => { b.C(r, r, h, c[0], 0, h / 2); b.C(r + 0.15, r + 0.15, 0.5, TIN, 0, h + 0.2); b.C(r * 0.7, r * 0.7, 0.2, TIN, 0, h + 0.5); b.C(r + 0.05, r + 0.05, h * 0.35, c[1], 0, h * 0.5); b.O(r * 0.5, 0.15, TIN, 0, h + 0.5, 0, Math.PI / 2); };
const tin = (b, c) => { b.C(4, 4, 6, TIN, 0, 3); b.C(4.05, 4.05, 4, c[0], 0, 3); b.C(4.1, 4.1, 0.6, c[1], 0, 5.9); b.C(4.1, 4.1, 0.6, c[1], 0, 0.3); };
const jar = (b, c, h, r, lid) => { b.C(r, r, h, 0xe9eef2, 0, h / 2); b.C(r - 0.3, r - 0.3, h * 0.78, c[0], 0, h * 0.45); b.C(r + 0.1, r + 0.1, 1.6, lid, 0, h + 0.8); b.C(r + 0.1, r + 0.1, h * 0.35, c[1], 0, h * 0.5); };
const bag = (b, c, w, h) => { b.B(w, h, 3, c[0], 0, h / 2, 0); b.B(w, 1.4, 3.4, c[1], 0, h - 0.7, 0); b.B(w, 1.0, 3.4, c[1], 0, 0.5, 0); b.B(w * 0.6, h * 0.35, 3.1, c[1], 0, h * 0.5, 0); b.S(w * 0.18, sh(c[1], 0.7), 0, h * 0.5, 1.6, 1, 1, 0.2); };
const carton = (b, c, w, h) => { b.B(w, h, w, c[0], 0, h / 2, 0); b.B(w * 0.98, h * 0.4, w * 1.02, c[1], 0, h * 0.5, 0); b.K(w * 0.6, 2.6, c[0], 0, h + 1.3, 0, 0, 0, 4); };
const cup = (b, c, h, rt, rb, lid) => { b.C(rt, rb, h, c[0], 0, h / 2); b.C(rt + 0.3, rt + 0.3, 0.8, lid, 0, h + 0.4); b.C(rt, rt, h * 0.3, c[1], 0, h * 0.55); };
const bun = (b, c, w = 9, h = 3.5) => { b.S(w / 2, c[0], 0, h * 0.4, 0, 1, h / (w / 2) * 0.6, 0.85); b.B(w, 0.8, w * 0.85, sh(c[0], 0.85), 0, 0.4, 0); };
const egg = (b, c) => { b.S(2.4, c[0], 0, 3, 0, 0.82, 1.12, 0.82); };
const fish = (b, c) => { b.S(6, c[0], 0, 3, 0, 1.6, 0.7, 0.5); b.K(3, 5, c[0], -11, 3, 0, 0, Math.PI / 2); b.S(0.7, BK, 7, 4, 1.8); b.B(14, 1, 0.4, c[1], 0, 3.4, 2.2); };
const spiky = (b, c, r, n, col) => { b.S(r, c, 0, r, 0); for (let i = 0; i < n; i++) { const a = i * 2.399, y = 1 - (i / n) * 1.9, q = Math.sqrt(Math.max(0, 1 - y * y)); const x = Math.cos(a) * q, z = Math.sin(a) * q; b.K(r * 0.16, r * 0.38, col, x * r, r + y * r, z * r, Math.atan2(z, y) * 0 + z * 1.2, -x * 1.2, 5); } };

const G = {
  // ---- buah
  round: (b, c) => { b.S(4, c[0], 0, 4); b.S(1.4, sh(c[0], 0.75), 0, 7.6, 0, 1, 0.4, 1); b.stem(2, 7.2); b.leaf(c[1], 1.6, 8.6, 0, 0.4); },
  orange: (b, c) => { b.S(4.2, c[0], 0, 4.2); b.S(0.8, sh(c[0], 0.8), 0, 8.3, 0, 1, 0.5, 1); b.leaf(c[1], 1.2, 8.6, 0, 0.3, 0.8); },
  tomato: (b, c) => { b.S(4, c[0], 0, 3.6, 0, 1, 0.85, 1); b.S(2.2, c[1], 0, 7.1, 0, 1, 0.3, 1); b.stem(1.2, 7.3, c[1]); },
  pear: (b, c) => { b.S(3.6, c[0], 0, 3.6); b.S(2.4, c[0], 0, 7.4); b.stem(2.2, 9.4); b.leaf(c[1] === 0x7a5a2a ? LF : c[1], 1.4, 10.4, 0, 0.4, 0.8); },
  avocado: (b, c) => { b.S(3.6, c[0], 0, 3.8, 0, 0.9, 1.05, 0.9); b.S(2.4, c[0], 0, 8, 0, 0.9, 1, 0.9); b.S(1.2, c[1], 0, 10.2, 0, 1, 0.3, 1); },
  papaya: (b, c) => { b.S(4.2, c[0], 0, 6, 0, 0.8, 1.7, 0.8); b.stem(1.8, 15.5, LF); b.S(1.6, c[1], 3, 7, 0, 0.3, 0.5, 0.3); },
  banana: (b, c) => { for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.17; b.S(1.8, c[0], Math.sin(a) * 15, 3 + (1 - Math.cos(a)) * 15, 0, 1.5, 1, 1, 0, 0, a); } b.S(1, c[1], -11, 6.6, 0); b.S(1, c[1], 11, 6.6, 0); b.C(0.7, 0.9, 2.4, c[1], -11.4, 7.6, 0, 0, 0.9); },
  grapes: (b, c) => { let k = 0; for (let r = 0; r < 4; r++) { const n = 5 - r; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r; b.S(1.7, c[0], Math.cos(a) * (1.8 - r * 0.35), 9 - r * 2.2 + 0.5, Math.sin(a) * (1.8 - r * 0.35)); k++; } } b.S(1.5, c[0], 0, 1.4, 0); b.stem(3, 9.5, c[1]); b.leaf(c[1], 2, 12, 0, 0.5, 0.9); },
  wmelon: (b, c) => { b.B(12, 3, 5, c[0], 0, 4.5, 0, 0, 0, 0.35); b.B(12.4, 0.7, 5.2, c[2], -0.2, 2.7, 0, 0, 0, 0.35); b.B(12.6, 0.8, 5.3, c[1], -0.5, 2.2, 0, 0, 0, 0.35); for (let i = 0; i < 5; i++) b.S(0.4, BK, -3.5 + i * 1.8, 4.3 + i * 0.65, 2.6, 1, 1.4, 0.5); },
  melon: (b, c) => { b.S(7, c[0], 0, 7); for (let i = 0; i < 6; i++) { const a = i * 1.047; b.S(6.9, c[1], Math.cos(a) * 0.5, 7, Math.sin(a) * 0.5, 0.06, 1, 1, 0, a, 0); } b.stem(1.8, 13.8); },
  pineapple: (b, c) => { b.S(5, c[0], 0, 7, 0, 0.85, 1.25, 0.85); for (let i = 0; i < 8; i++) { const a = i * 0.785; b.K(1.2, 9, c[1], Math.cos(a) * 1.4, 18, Math.sin(a) * 1.4, Math.sin(a) * 0.35, -Math.cos(a) * 0.35, 5); } b.K(1.1, 10, c[1], 0, 19, 0, 0, 0, 5); for (let i = 0; i < 6; i++) b.B(8, 0.3, 0.3, sh(c[0], 0.65), 0, 3 + i * 1.7, 4.2, 0, 0, i % 2 ? 0.7 : -0.7); },
  strawberry: (b, c) => { b.K(3.6, 7, c[0], 0, 3.5, 0, Math.PI, 0, this_seg(b)); b.S(3.4, c[0], 0, 6.3, 0, 1, 0.6, 1); b.S(2.2, c[1], 0, 9.2, 0, 1.2, 0.25, 1.2); for (let i = 0; i < 7; i++) { const a = i * 2.4; b.S(0.3, 0xffe9a0, Math.cos(a) * 3.1, 3 + (i % 3) * 1.5, Math.sin(a) * 3.1); } },
  kiwi: (b, c) => { b.S(3.6, c[0], 0, 3.6, 0, 0.9, 0.9, 1.05); b.C(2.4, 2.4, 0.4, c[1], 0, 3.6, 3.4, Math.PI / 2, 0); b.C(1.0, 1.0, 0.45, c[2], 0, 3.6, 3.45, Math.PI / 2, 0); },
  coconut: (b, c) => { b.C(4.6, 4.6, 9, c[0], 0, 5.5); b.S(4.6, c[0], 0, 10, 0, 1, 0.55, 1); b.C(1.2, 1.2, 1.2, c[1], 0, 13, 0); b.S(3.2, c[1], 0, 1.4, 0, 1, 0.4, 1); },
  durian: (b, c) => spiky(b, c[0], 6.5, 26, c[1]),

  // ---- sayur
  carrot: (b, c) => { b.K(2.4, 14, c[0], 0, 7, 0, Math.PI, 0, 7); for (let i = 0; i < 3; i++) b.K(0.8, 6, c[1], (i - 1) * 1, 17, 0, 0, (i - 1) * 0.35, 5); },
  corn: (b, c) => { b.S(2.8, c[0], 0, 8, 0, 1, 3, 1); for (let i = 0; i < 3; i++) { const a = i * 2.09; b.S(2, c[1], Math.cos(a) * 1.8, 5, Math.sin(a) * 1.8, 0.35, 2.2, 1, 0, a, 0); } b.K(1.2, 3, sh(c[0], 0.8), 0, 17.5, 0, 0, 0, 6); b.C(0.6, 0.8, 3, c[1], 0, 0.8, 0); },
  broccoli: (b, c) => { b.C(1.3, 1.9, 6, c[1], 0, 3); for (let i = 0; i < 7; i++) { const a = i * 0.9; b.S(2.6, c[0], Math.cos(a) * 2.6, 8.4 + (i % 2) * 0.6, Math.sin(a) * 2.6); } b.S(3, c[0], 0, 9.8); },
  eggplant: (b, c) => { b.S(3.6, c[0], 0, 6, 0, 0.9, 1.55, 0.9); b.S(2.3, c[1], 0, 12.8, 0, 1.2, 0.35, 1.2); b.stem(2, 12.8, c[1]); },
  chili: (b, c) => { b.S(1.4, c[0], 0, 4, 0, 1, 4.4, 1, 0, 0, 0.25); b.K(1.2, 5, c[0], 3.4, 0.3, 0, 0, 1.7, 6); b.S(1.2, c[1], -2, 9.8, 0, 1.2, 0.5, 1.2); b.stem(2, 10.2, c[1]); },
  potato: (b, c) => { b.S(4, c[0], 0, 3, 0, 1.3, 0.85, 0.95); for (let i = 0; i < 5; i++) b.S(0.45, c[1], Math.cos(i * 1.3) * 4.4, 3 + (i % 2), Math.sin(i * 1.3) * 3.2); },
  onion: (b, c) => { b.S(4, c[0], 0, 3.8, 0, 1, 0.9, 1); b.K(1.4, 3.5, c[1], 0, 8.6, 0, 0, 0, 7); b.C(0.7, 0.2, 1.2, c[1], 0, 0.3, 0); },
  garlic: (b, c) => { for (let i = 0; i < 5; i++) { const a = i * 1.257; b.S(1.9, c[0], Math.cos(a) * 1.7, 2.8, Math.sin(a) * 1.7, 0.9, 1.3, 0.9); } b.K(1, 3, c[1], 0, 6.4, 0, 0, 0, 5); b.C(0.5, 0.2, 1, c[1], 0, 0.3, 0); },
  cucumber: (b, c) => { b.C(2.2, 2.2, 17, c[0], 0, 2.2, 0, 0, Math.PI / 2); b.S(2.2, c[0], 8.5, 2.2); b.S(2.2, c[0], -8.5, 2.2); for (let i = 0; i < 5; i++) b.S(0.35, c[1], -6 + i * 3, 4.3, 0.8); },
  pepper: (b, c) => { b.S(4, c[0], 0, 4.4, 0, 1, 1.1, 1); b.S(2.6, c[0], 2.6, 3.2, 1); b.S(2.6, c[0], -2.6, 3.2, -1); b.S(1.8, c[1], 0, 8.6, 0, 1.1, 0.4, 1.1); b.stem(2.2, 8.8, c[1]); },
  cabbage: (b, c) => { b.S(6, c[0], 0, 6, 0, 1, 0.95, 1); for (let i = 0; i < 4; i++) { const a = i * 1.57; b.S(5.2, c[1], Math.cos(a) * 1.2, 6.4, Math.sin(a) * 1.2, 0.18, 1, 1, 0, a, 0.15); } },
  greens: (b, c) => { for (let i = 0; i < 6; i++) { const a = i * 1.047; b.S(3.4, i % 2 ? c[0] : c[1], Math.cos(a) * 2, 5, Math.sin(a) * 2, 0.5, 2, 0.15, 0, a, 0.5); } b.C(1.4, 1.2, 4, 0xe8f0d0, 0, 2, 0); },
  pumpkin: (b, c) => { b.S(7, c[0], 0, 5.5, 0, 1.1, 0.78, 1.1); for (let i = 0; i < 4; i++) { const a = i * 0.785; b.S(6.9, sh(c[0], 0.85), 0, 5.5, 0, 0.1, 0.78, 1.1, 0, a, 0); } b.stem(3, 9.8, c[1]); },
  sweetpotato: (b, c) => { b.S(3.6, c[0], 0, 3.6, 0, 1.9, 0.95, 0.95, 0, 0, 0.12); b.S(2, c[1], 5, 3.4); },

  // ---- roti & kue
  loaf: (b, c) => { b.B(14, 7, 8, c[0], 0, 3.5, 0); b.S(4.3, c[0], -3.4, 7, 0, 1.1, 0.7, 0.95); b.S(4.3, c[0], 3.4, 7, 0, 1.1, 0.7, 0.95); b.B(0.5, 6, 7.4, c[1], 7.05, 3.5, 0); },
  rolls: (b, c) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) b.S(3.4, c[0], (i - 1) * 6.4, 2.6, (j - 0.5) * 6.4, 1, 0.72, 1); b.B(19, 0.4, 13.5, c[1], 0, 0.2, 0); },
  croissant: (b, c) => { const n = 5; for (let i = 0; i < n; i++) { const a = (i - 2) * 0.5, s = 1 - Math.abs(i - 2) * 0.2; b.S(3.4 * s + 0.6, i % 2 ? c[0] : c[1], Math.sin(a) * 7.5, 3.4 * s, (1 - Math.cos(a)) * 4, 0.9, 1, 1.35, 0, -a, 0); } },
  donut: (b, c) => { b.O(4, 2, c[1], 0, 2, 0, Math.PI / 2); b.O(4, 1.85, c[0], 0, 3.1, 0, Math.PI / 2); for (let i = 0; i < 9; i++) { const a = i * 0.7; b.B(0.9, 0.35, 0.35, [0xffd43b, 0x2a8cdc, 0xff4a7a][i % 3], Math.cos(a) * 4, 5, Math.sin(a) * 4, 0, a, 0); } },
  muffin: (b, c) => { b.C(3.8, 2.8, 4.5, 0xe8d0a0, 0, 2.3); b.S(4.6, c[0], 0, 5.6, 0, 1, 0.8, 1); for (let i = 0; i < 5; i++) b.S(0.45, c[1], Math.cos(i * 1.3) * 2.6, 8.2 - Math.abs(Math.sin(i * 1.3)) * 0.4, Math.sin(i * 1.3) * 2.6); },
  cupcake: (b, c) => { b.C(3.8, 2.8, 4.5, c[1], 0, 2.3); b.S(4.2, c[0], 0, 5.4, 0, 1, 0.75, 1); b.S(3.2, c[0], 0, 7.4, 0, 1, 0.75, 1); b.S(2.2, c[0], 0, 9, 0, 1, 0.8, 1); b.S(1, c[2], 0, 10.6); },
  cakeslice: (b, c) => { b.B(8, 4, 12, c[0], 0, 2, 0); b.B(8.1, 0.7, 12.1, c[1], 0, 2, 0); b.B(8.2, 0.6, 12.2, c[0], 0, 4.3, 0); b.B(8.4, 0.5, 12.4, c[1], 0, 4.8, 0); b.S(1.3, c[2], 0, 6, -3); b.S(0.4, c[2], 2, 5.4, 2); },
  rollcake: (b, c) => { b.C(5, 5, 14, c[0], 0, 5, 0, 0, Math.PI / 2); b.C(4, 4, 14.2, c[1], 0, 5, 0, 0, Math.PI / 2); b.C(2.6, 2.6, 14.4, c[0], 0, 5, 0, 0, Math.PI / 2); },
  bagel: (b, c) => { b.O(4.2, 2.3, c[0], 0, 2.4, 0, Math.PI / 2); for (let i = 0; i < 10; i++) { const a = i * 0.63; b.S(0.35, c[1], Math.cos(a) * 4.2, 4.5, Math.sin(a) * 4.2); } },
  baguette: (b, c) => { b.C(2.7, 2.7, 34, c[0], 0, 3, 0, 0, Math.PI / 2); b.S(2.7, c[0], 17, 3); b.S(2.7, c[0], -17, 3); for (let i = 0; i < 5; i++) b.B(1.2, 0.5, 4.6, c[1], -12 + i * 6, 5.5, 0, 0, 0.7, 0); },
  pretzel: (b, c) => { b.O(3.5, 1, c[0], -2.2, 2.4, 0, Math.PI / 2); b.O(3.5, 1, c[0], 2.2, 2.4, 0, Math.PI / 2); b.B(8, 2, 2, c[0], 0, 1.4, 3.8, 0.4, 0, 0); b.B(8, 2, 2, c[0], 0, 1.4, -3.8, -0.4, 0, 0); for (let i = 0; i < 8; i++) b.S(0.3, c[1], -4 + i, 3.5, (i % 2) * 2 - 1); },
  cinnamon: (b, c) => { b.C(6, 6, 4, c[0], 0, 2); b.O(2, 0.9, sh(c[0], 0.7), 0, 4.2, 0, Math.PI / 2); b.O(3.6, 0.9, sh(c[0], 0.7), 0, 4.2, 0, Math.PI / 2); b.C(5.5, 5.5, 0.5, c[1], 0, 4.4, 0); b.O(5.6, 0.8, sh(c[0], 0.7), 0, 4.2, 0, Math.PI / 2); },
  waffle: (b, c) => { b.C(7, 7, 2, c[0], 0, 1); for (let i = -2; i <= 2; i++) { b.B(13, 0.4, 0.4, c[1], 0, 2.1, i * 2.3); b.B(0.4, 0.4, 13, c[1], i * 2.3, 2.1, 0); } },
  pancakes: (b, c) => { for (let i = 0; i < 4; i++) b.C(7, 7, 1.5, c[0], 0, 0.8 + i * 1.7, 0); b.S(3, c[1], 0, 7.8, 0, 1, 0.3, 1); b.B(2.5, 1.2, 2.5, 0xf4e48a, 0, 8.6, 0); b.C(6.7, 6.7, 0.3, c[1], 0, 7, 0); },
  bun: (b, c) => { bun(b, c, 12, 5); b.B(10, 1, 7, c[1], 0, 2.4, 0); },

  // ---- siap saji
  burger: (b, c) => { b.S(6, c[0], 0, 5.2, 0, 1, 0.55, 1); b.C(6.3, 6.3, 1.5, c[1], 0, 2.3, 0); b.C(6.7, 6.7, 0.5, c[2], 0, 3.4, 0); b.C(6.4, 6.4, 0.9, 0xffd43b, 0, 1.2, 0); b.S(6, c[0], 0, 0.8, 0, 1, 0.32, 1); for (let i = 0; i < 7; i++) b.S(0.35, 0xffe9b0, Math.cos(i * 0.9) * 3, 8, Math.sin(i * 0.9) * 3); },
  hotdog: (b, c) => { b.C(2.8, 2.8, 15, c[0], 0, 2.6, 0, 0, Math.PI / 2); b.C(2, 2, 17, c[1], 0, 4.2, 0, 0, Math.PI / 2); b.S(2, c[1], 8.5, 4.2); b.S(2, c[1], -8.5, 4.2); b.B(13, 0.5, 0.5, c[2], 0, 6.1, 0); },
  pizza: (b, c) => { b.K(8, 1.8, c[0], 0, 0.9, 0, 0, 0, 3); b.C(7.2, 7.2, 0.8, c[1], 0, 2.2, 0, 0, 0, 3); for (let i = 0; i < 4; i++) b.C(1.2, 1.2, 0.5, c[1] === 0xf4e08a ? 0x3f9a35 : 0xb8261f, Math.cos(i * 1.6) * 3.2, 2.9, Math.sin(i * 1.6) * 3.2); },
  sandwich: (b, c) => { b.B(11, 1.8, 11, c[0], 0, 1, 0); b.B(11.4, 0.8, 11.4, c[2], 0, 2.2, 0); b.B(10, 0.9, 10, c[1], 0, 3, 0); b.B(11, 1.8, 11, c[0], 0, 4.4, 0); },
  lunchbox: (b, c) => { b.B(14, 5, 10, c[0], 0, 2.5, 0); b.B(14.4, 1.2, 10.4, c[1], 0, 5.4, 0); b.B(14.5, 1.6, 3.6, c[2], 0, 5.6, 0); },
  cupnoodle: (b, c) => { b.C(5.2, 3.6, 9, c[0], 0, 4.5); b.C(5.4, 5.4, 0.8, c[1], 0, 9.2, 0); b.C(5.3, 5.3, 3, c[2], 0, 5, 0); },
  skewer: (b, c) => { b.C(0.3, 0.3, 24, 0xd9b36a, 0, 4, 0, 0, Math.PI / 2); for (let i = 0; i < 4; i++) b.B(3.2, 3.2, 3.2, i % 2 ? c[0] : c[1], -6 + i * 4, 4, 0, 0.3, 0.3, 0); },
  drumstick: (b, c) => { b.S(5, c[0], 3, 5, 0, 1.15, 0.9, 0.9, 0, 0, 0.2); b.C(0.9, 0.9, 8, c[1], -5.5, 3.2, 0, 0, Math.PI / 2 + 0.3); b.S(1.3, c[1], -9.5, 2.1); b.S(1.3, c[1], -9.5, 3.7); },
  nugget: (b, c) => { for (let i = 0; i < 5; i++) b.S(2.6, i % 2 ? c[0] : c[1], Math.cos(i * 1.26) * 3.6, 2 + (i % 2), Math.sin(i * 1.26) * 3.6, 1.2, 0.7, 0.9, 0, i, 0); b.B(12, 0.4, 12, 0xf4efe4, 0, 0.2, 0); },
  kebab: (b, c) => { b.C(2.8, 3.6, 15, c[0], 0, 7.5); b.S(2.8, c[1], 0, 15.4, 0, 1.1, 0.5, 1.1); b.B(5, 1, 0.6, c[2], 0, 11, 3.2, 0, 0, 0.1); b.B(6.5, 3, 0.4, c[1], 0, 10, 3.4); },
  taco: (b, c) => { b.O(5, 1.2, c[0], 0, 1.2, 0, Math.PI / 2); b.S(4.6, c[1], 0, 5, 0, 1, 0.45, 0.8); b.S(1.6, c[2], 1.5, 6.6, 0.6); b.S(1.4, c[2], -1.8, 6.4, -0.6); b.C(5.2, 5.2, 1, c[0], 0, 0.5, 0, 0, 0, 12); },
  sushi: (b, c) => { for (let i = 0; i < 3; i++) { b.B(4, 3, 6, c[0], (i - 1) * 4.6, 1.8, 0); b.B(4.2, 1, 6.4, c[1], (i - 1) * 4.6, 3.6, 0); b.B(0.6, 3.4, 6.2, c[2], (i - 1) * 4.6, 1.8, 0, 0, 0, 0); } b.B(16, 0.8, 8, 0x8a5a2a, 0, 0.4, 0); },
  fries: (b, c) => { b.B(6, 8, 3.4, c[1], 0, 4, 0); for (let i = 0; i < 9; i++) b.B(1, 8 + (i % 3), 1, c[0], -2.5 + (i % 5) * 1.25, 9 + (i % 3) * 0.7, (i % 2) * 0.8 - 0.4, (i - 4) * 0.05, 0, (i % 3 - 1) * 0.08); },
  bowl: (b, c) => { b.C(7, 4, 5, c[0], 0, 2.5); b.C(6.6, 6.6, 0.8, c[2], 0, 5, 0); for (let i = 0; i < 5; i++) b.S(2, c[1], Math.cos(i * 1.26) * 2.6, 5.6, Math.sin(i * 1.26) * 2.6); b.S(1.5, c[1], 0, 6, 0); },
  onigiri: (b, c) => { b.K(5.2, 6.5, c[0], 0, 3.3, 0, 0, 0, 3); b.B(5, 3.4, 0.5, c[1], 0, 1.8, 3.3); },

  // ---- camilan
  chips: (b, c) => bag(b, c, 10, 16), pouch: (b, c) => bag(b, c, 9, 13),
  chocbar: (b, c) => { b.B(14, 1.2, 7, c[0], 0, 0.6, 0); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.B(3.1, 0.7, 3.1, sh(c[0], 1.15), -5.2 + i * 3.5, 1.4, -1.8 + j * 3.6); b.B(15, 0.4, 7.4, c[1], 0, 0.2, 0); },
  candy: (b, c) => { b.S(2.2, c[0], 0, 2.2, 0, 1.4, 1, 1); b.K(1.8, 2.6, c[1], 4.2, 2.2, 0, 0, Math.PI / 2, 5); b.K(1.8, 2.6, c[1], -4.2, 2.2, 0, 0, -Math.PI / 2, 5); },
  biscuit: (b, c) => { for (let i = 0; i < 4; i++) { b.C(3.6, 3.6, 0.9, c[0], 0, 0.5 + i * 1.5, 0, 0, 0, 12); b.C(3.3, 3.3, 0.5, c[1], 0, 1.2 + i * 1.5, 0, 0, 0, 12); } },
  popcorn: (b, c) => { b.C(5.4, 3.6, 10, c[1], 0, 5); b.C(5.45, 4.4, 4.5, c[2], 0, 5, 0); for (let i = 0; i < 9; i++) b.S(1.8, c[0], Math.cos(i * 0.7) * 3, 11 + (i % 3) * 0.8, Math.sin(i * 0.7) * 3); b.S(2, c[0], 0, 12.4, 0); },
  icecream: (b, c) => { b.K(3.6, 9, c[2], 0, 4.5, 0, Math.PI, 0, 8); b.S(4, c[0], 0, 11, 0); b.S(3.4, c[1], 0, 14.6, 0); b.S(1, 0xe8213a, 0, 17.8); },
  wafer: (b, c) => { for (let i = 0; i < 3; i++) b.B(12, 0.8, 5, i % 2 ? c[1] : c[0], 0, 0.6 + i * 1.1, 0); b.B(12.4, 0.5, 5.4, 0xe8341f, 0, 0.25, 0); },
  granola: (b, c) => { b.B(12, 2.2, 3.4, c[0], 0, 1.1, 0); for (let i = 0; i < 7; i++) b.S(0.7, c[1], -5 + i * 1.7, 2.4, (i % 2) - 0.5); },
  cracker: (b, c) => { for (let i = 0; i < 4; i++) b.S(4, i % 2 ? c[0] : c[1], (i % 2) * 2.4 - 1, 0.6 + i * 0.6, (i - 1.5) * 1.5, 1.4, 0.15, 1, 0, i, 0); },
  lollipop: (b, c) => { b.C(0.35, 0.35, 12, 0xf4efe4, 0, 6); b.C(3.8, 3.8, 1.2, c[0], 0, 13, 0, Math.PI / 2, 0); b.C(2.4, 2.4, 1.3, c[1], 0, 13, 0, Math.PI / 2, 0); b.C(1.2, 1.2, 1.4, c[0], 0, 13, 0, Math.PI / 2, 0); },
  marsh: (b, c) => { for (let i = 0; i < 5; i++) b.C(2, 2, 2.6, i % 2 ? c[0] : c[1], Math.cos(i * 1.26) * 3, 1.3, Math.sin(i * 1.26) * 3); b.C(2, 2, 2.6, c[0], 0, 3.9, 0); },
  cookie: (b, c) => { b.C(4.6, 4.4, 1.3, c[0], 0, 0.7, 0, 0, 0, 12); for (let i = 0; i < 6; i++) b.S(0.7, c[1], Math.cos(i * 1.05) * 2.4, 1.4, Math.sin(i * 1.05) * 2.4, 1, 0.6, 1); b.S(0.7, c[1], 0, 1.4, 0, 1, 0.6, 1); },
  jelly: (b, c) => { b.C(3.8, 3, 5, c[0], 0, 2.5); b.S(3.8, c[0], 0, 5, 0, 1, 0.35, 1); b.C(3.9, 3.9, 0.5, c[1], 0, 4.8, 0); },

  // ---- minuman
  pet: (b, c) => { b.C(3.2, 3.2, 15, c[0], 0, 7.8); b.C(1.3, 3.2, 4, c[0], 0, 17.3); b.C(1.4, 1.4, 1.5, c[1], 0, 19.9); b.C(3.3, 3.3, 5, c[1], 0, 8); },
  bottle: (b, c) => { b.C(3.2, 3.2, 14, c[0], 0, 7); b.C(1.4, 3.2, 3.5, c[0], 0, 15.7); b.C(1.5, 1.5, 1.6, c[1], 0, 18.3); b.C(3.3, 3.3, 5.2, c[1], 0, 7); b.C(3.35, 3.35, 1.4, WH, 0, 7.4); },
  can: (b, c) => can(b, c, 12, 3.3),
  tallcan: (b, c) => { can(b, c, 14.5, 2.9); b.B(1.2, 5, 0.3, c[2], 0, 8, 3, 0, 0, 0.2); },
  carton: (b, c) => carton(b, c, 6, 14),
  juicebox: (b, c) => { b.B(5.4, 9, 3.2, c[0], 0, 4.5, 0); b.B(5.5, 3.5, 3.3, c[1], 0, 4.5, 0); b.C(0.25, 0.25, 7, 0xe8341f, 2.4, 10.5, 0, 0, 0.5); b.S(1.2, 0xffd43b, 0, 4.5, 1.7, 1, 1, 0.2); },
  cup: (b, c) => cup(b, c, 9, 3.6, 2.6, WH),
  milkbottle: (b, c) => { b.C(3.6, 3.6, 12, c[0], 0, 6); b.C(1.8, 3.6, 3, c[0], 0, 13.5); b.C(1.9, 1.9, 1.6, c[1], 0, 15.8); b.C(3.65, 3.65, 4.5, c[1], 0, 6); },

  // ---- kalengan & instan
  tin: (b, c) => tin(b, c),
  noodlepack: (b, c) => { b.B(11, 1.8, 15, c[0], 0, 1, 0); b.B(9, 1.9, 8, c[1], 0, 1, 0); b.B(11.4, 0.5, 15.4, sh(c[0], 0.8), 0, 0.3, 0); b.S(2.6, WH, 0, 1.9, 0, 1, 0.2, 1); },
  jar: (b, c) => jar(b, c, 9, 3.6, 0xd9342b),
  honey: (b, c) => { b.C(3.6, 4, 9, c[0], 0, 4.5); b.S(3.7, c[0], 0, 9, 0, 1, 0.35, 1); b.C(1.8, 1.8, 2.2, c[1], 0, 11, 0); b.C(3.9, 3.9, 3.4, WH, 0, 4.4, 0); b.S(1.2, c[1], 0, 4.4, 3.9, 1, 1, 0.1); },
  sauce: (b, c) => { b.C(3.4, 3.8, 12, c[0], 0, 6); b.S(3.4, c[0], 0, 12, 0, 1, 0.5, 1); b.K(1.4, 3.2, c[1], 0, 15.3, 0, 0, 0, 8); b.C(3.9, 3.9, 4, c[1], 0, 6, 0); },
  cereal: (b, c) => { b.B(14, 20, 5, c[0], 0, 10, 0); b.B(14.2, 8, 5.2, c[1], 0, 10, 0); b.S(3.6, 0xe8b85a, 0, 10, 2.7, 1, 1, 0.2); },
  canister: (b, c) => { b.C(5, 5, 14, c[0], 0, 7); b.C(5.1, 5.1, 5, WH, 0, 7, 0); b.C(5.3, 5.3, 1.4, c[1], 0, 14.7, 0); b.S(1.6, c[1], 0, 7, 5.1, 1, 1, 0.1); },
  pasta: (b, c) => { b.B(7, 26, 3, c[0], 0, 13, 0); b.B(7.2, 8, 3.2, c[1], 0, 13, 0); b.B(7.4, 1, 3.4, sh(c[0], 0.8), 0, 25.6, 0); },

  // ---- lauk & susu
  eggcarton: (b, c) => { b.B(18, 3, 12, 0xcfc6b2, 0, 1.5, 0); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) b.S(2.4, c[0], (i - 1) * 5.6, 4.6, (j - 0.5) * 5.6, 0.82, 1.12, 0.82); },
  cheese: (b, c) => { b.B(12, 6, 8, c[0], 0, 3, 0, 0, 0, 0); b.B(12.1, 1.2, 8.1, c[1], 0, 6.1, 0); for (let i = 0; i < 4; i++) b.S(1, sh(c[0], 0.7), -4 + i * 3, 3.5 + (i % 2) * 1.5, 4.1, 1, 1, 0.2); },
  butter: (b, c) => { b.B(11, 4, 5, c[0], 0, 2, 0); b.B(11.4, 4.2, 2.2, c[1], 0, 2.1, 0); b.B(3, 0.7, 5.2, 0xe8341f, 0, 4.2, 0); },
  sausage: (b, c) => { for (let i = 0; i < 3; i++) { b.C(1.7, 1.7, 14, c[0], 0, 2 + i * 3.6, 0, 0, Math.PI / 2); b.S(1.7, c[0], 7, 2 + i * 3.6); b.S(1.7, c[0], -7, 2 + i * 3.6); } b.B(14, 0.4, 0.4, c[1], 0, 0.2, 0); },
  steak: (b, c) => { b.S(6.5, c[0], 0, 2.2, 0, 1.3, 0.42, 0.9); b.S(2.6, c[1], 3, 3.3, 0, 1.4, 0.4, 0.9); b.B(18, 0.8, 12, 0xcfd6dc, 0, 0.4, 0); for (let i = 0; i < 4; i++) b.B(11, 0.2, 0.5, sh(c[0], 0.55), 0, 3.4, -3 + i * 2, 0, 0, 0); },
  fish: (b, c, it) => (it && it.fish ? buildFish(b, it.fish, c[0], c[1]) : fish(b, c)),
  chicken: (b, c) => { b.S(7, c[0], 0, 6, 0, 1.2, 0.95, 1); b.S(2.2, c[1], 7, 9, 2, 1.2, 1, 1); b.S(3, c[1], 6, 4, 4.4, 1.5, 0.8, 0.8, 0, 0, 0.5); b.S(3, c[1], 6, 4, -4.4, 1.5, 0.8, 0.8, 0, 0, 0.5); b.B(18, 1, 12, 0xcfd6dc, 0, 0.5, 0); },
  tofu: (b, c) => { for (let i = 0; i < 3; i++) b.B(5, 4, 5, c[0], (i - 1) * 5.4, 2, 0); b.B(17, 0.5, 6, c[1], 0, 0.25, 0); },
  tempeh: (b, c) => { b.B(13, 3, 6, c[0], 0, 1.5, 0); for (let i = 0; i < 12; i++) b.S(0.7, c[1], -5.5 + (i % 6) * 2.2, 3.1, (Math.floor(i / 6) - 0.5) * 2.6, 1, 0.4, 1); },
  ham: (b, c) => { for (let i = 0; i < 3; i++) b.S(4.6, i === 1 ? c[1] : c[0], 0, 0.8 + i * 1.1, 0, 1.2, 0.18, 1); b.B(13, 0.5, 10, 0x2a8c8a, 0, 0.2, 0); },
  yogurt: (b, c) => cup(b, c, 7, 3.6, 3, c[1]),
  edamame: (b, c) => { for (let i = 0; i < 4; i++) { const a = i * 1.5; b.S(2.5, i % 2 ? c[0] : c[1], Math.cos(a) * 2.5, 2.2, Math.sin(a) * 2.5, 2, 0.7, 0.7, 0, a, 0.2); for (let k = 0; k < 3; k++) b.S(1.2, sh(c[0], 1.25), Math.cos(a) * (2.5 + (k - 1) * 2.2), 2.9, Math.sin(a) * (2.5 + (k - 1) * 2.2) - 0.2); } },
  egg: (b, c) => { egg(b, c); b.S(2.4, c[0], 5, 3, 0, 0.82, 1.12, 0.82); b.S(1.3, c[1], 5, 3.6, 1.8, 1, 1, 0.25); },
  shrimp: (b, c) => { for (let i = 0; i < 5; i++) { const a = i * 0.45; b.S(2.5 - i * 0.28, i < 2 ? c[0] : c[1], Math.cos(a) * 5 - 4, 3 + Math.sin(a) * 4.2, 0, 1.1, 1, 1); } b.K(1, 3, c[1], 4, 4.6, 0, 0, -0.8, 5); b.B(5, 0.3, 0.3, c[1], 3, 7.4, 0, 0, 0, 0.5); },

  // ---- obat
  blister: (b, c) => { b.B(7, 0.7, 11, c[0], 0, 0.5, 0); for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) b.S(1.2, c[1], (i - 0.5) * 2.8, 1.1, (j - 1.5) * 2.4, 1, 0.6, 1); b.B(7.1, 0.3, 2, c[1], 0, 0.55, 5.2); },
  pillbottle: (b, c) => { b.C(3, 3, 9, c[0], 0, 4.5); b.C(3.2, 3.2, 2, 0xf4f0e6, 0, 10); b.C(3.05, 3.05, 4.5, c[1], 0, 4.6); b.B(1.2, 2.4, 0.2, c[0], 0, 4.6, 3.15); },
  syrup: (b, c) => { b.C(3.4, 3.4, 11, 0x7a4a22, 0, 5.5); b.C(1.6, 3.4, 2.4, 0x7a4a22, 0, 12.2); b.C(1.8, 1.8, 1.6, 0xf4f0e6, 0, 14.2); b.C(3.45, 3.45, 5, c[0], 0, 5.8); b.C(3.5, 3.5, 1.2, c[1], 0, 5.8); b.C(3.2, 3.2, 1.2, 0xf4f0e6, 0, 16); },
  medbox: (b, c) => { b.B(11, 6, 3.4, c[0], 0, 3, 0); b.B(11.1, 1.2, 3.5, c[1], 0, 5.4, 0); b.B(2.6, 0.6, 3.5, c[1], 0, 3, 0); b.B(0.6, 2.6, 3.5, c[1], 0, 3, 0); },
  ivbag: (b, c) => { b.B(8, 13, 2, c[0], 0, 8, 0); b.B(8.2, 2, 2.1, 0xf4f0e6, 0, 14, 0); b.C(1.4, 1.4, 3, c[1], 0, 15.5); b.B(5, 6, 2.2, c[1], 0, 7, 0); b.C(0.4, 0.4, 5, 0xc0c8d0, 0, 1.2, 0); },
  firstaid: (b, c) => { b.B(16, 11, 6, c[0], 0, 5.5, 0); b.B(16.2, 1.4, 6.2, c[1], 0, 10, 0); b.B(5.2, 1.6, 0.4, c[1], 0, 5.6, 3.1); b.B(1.6, 5.2, 0.4, c[1], 0, 5.6, 3.1); b.B(4, 1.6, 2, 0x555a60, 0, 11.6, 0); },

  // ---- handphone
  phone: (b, c) => { b.B(7, 15, 0.9, c[0], 0, 7.5, 0); b.B(6.2, 13.4, 0.3, c[1], 0, 7.5, 0.45); b.B(1.2, 1.2, 0.3, c[2], -2, 13.4, -0.5); b.B(1.2, 1.2, 0.3, c[2], 0, 13.4, -0.5); b.B(3, 0.5, 0.2, c[0], 0, 14.1, 0.5); },

  // ---- pancing spinning (statis; versi beranimasi ada di rod-rig.js): pantat karet, gagang gabus, dudukan reel, reel spinning, blank karbon meruncing 7 ruas + guide
  rod: (b, c) => {
    const cork = 0xc99a5b, corkD = 0x8a6636, metal = 0xaeb6c0, blank = 0x16191f;
    b.C(1.85, 1.65, 2.5, 0x23262b, 0, 1.25, 0);
    for (let i = 0; i < 8; i++) b.C(1.72, 1.72, 2.25, i % 2 ? cork : corkD, 0, 4 + i * 2.25 + 1.1, 0);
    b.C(1.95, 1.95, 1.2, 0x23262b, 0, 22.6, 0); b.C(2.05, 2.05, 7.5, metal, 0, 27, 0); b.C(2.25, 2.25, 1.4, metal, 0, 23.2, 0); b.C(2.25, 2.25, 1.4, metal, 0, 30.8, 0);
    for (let i = 0; i < 4; i++) b.C(1.65, 1.55, 2.25, i % 2 ? cork : corkD, 0, 33 + i * 2.25 + 1.1, 0);
    b.C(1.65, 1.35, 1.2, 0x23262b, 0, 43, 0);
    // reel menggantung di sisi bawah (-z)
    b.B(1.2, 7.5, 1.2, metal, 0, 27, -2.5); b.B(1.6, 2.0, 5.0, 0x1a1d22, 0, 27, -5);
    b.S(3.4, 0x1a1d22, 0, 27.5, -7.5); b.C(3.6, 3.8, 2.0, c[2], 0, 31.4, -7.5); b.C(3.4, 3.4, 3.4, metal, 0, 34.2, -7.5); b.C(3.45, 3.45, 0.6, c[2], 0, 36.2, -7.5);
    b.B(0.8, 1.2, 7.5, metal, 3.6, 27, -10.5); b.C(1.1, 1.1, 2.8, c[2], 6.6, 27, -14.5, 0, Math.PI / 2);
    b.O(4.3, 0.22, 0xc9ced4, 0, 32, -7.5);
    // blank: 7 ruas meruncing dengan lilitan merah & guide (mata pancing)
    const L = 158, n = 7, y0 = 44;
    for (let i = 0; i < n; i++) {
      const r0 = 0.95 - 0.69 * (i / n), r1 = 0.95 - 0.69 * ((i + 1) / n), yy = y0 + L / n * i;
      b.C(r1, r0, L / n + 0.2, blank, 0, yy + L / n / 2, 0); b.C(r0 * 1.15, r0 * 1.15, 1.6, c[2], 0, yy + 1.2, 0);
      b.O(Math.max(0.75, 1.6 - i * 0.18), 0.14, 0xc9ced4, 0, yy + L / n * 0.55, -r0 - 0.9);
    }
    b.O(0.5, 0.11, 0xc9ced4, 0, y0 + L + 0.2, -0.4);
  },

  // ---- powerbank: badan tegak (14x7x2,6 cm), strip samping, 4 LED indikator, port USB di ujung atas
  powerbank: (b, c) => {
    b.B(7, 14, 2.6, c[0], 0, 7, 0); b.B(7.1, 0.9, 2.7, sh(c[0], 1.5), 0, 13.5, 0); b.B(7.1, 0.9, 2.7, sh(c[0], 1.5), 0, 0.5, 0);
    // 4 panel surya (2x2) di muka depan/atas + garis sel; LED indikator di atas panel
    for (let i = 0; i < 4; i++) {
      const px = i % 2 ? 1.55 : -1.55, py = i < 2 ? 3.9 : 9.0;
      b.B(3.0, 4.8, 0.3, 0x0f2a55, px, py, 1.4);
      b.B(0.14, 4.6, 0.36, 0x5b8fd6, px - 0.75, py, 1.43); b.B(0.14, 4.6, 0.36, 0x5b8fd6, px + 0.75, py, 1.43);
      b.B(2.9, 0.14, 0.36, 0x5b8fd6, px, py - 0.8, 1.43); b.B(2.9, 0.14, 0.36, 0x5b8fd6, px, py + 0.8, 1.43);
    }
    for (let i = 0; i < 4; i++) b.B(0.9, 0.7, 0.35, c[1], -2.1 + i * 1.4, 12.3, 1.45);
    b.B(2.6, 0.5, 1.4, 0x8c939c, -1.4, 14.2, 0); b.B(1.7, 0.5, 1.0, 0x8c939c, 1.6, 14.2, 0);
    b.B(0.3, 11, 2.7, c[1], 3.5, 7, 0);
  },

  // ---- kapak: gagang kayu bersudut, kepala baja berbentuk baji dengan mata tajam, pengikat kulit
  axe: (b, c) => {
    const wood = c[0], steel = c[1], dark = c[2];
    b.C(1.7, 1.5, 6, 0x2a1d12, 0, 3, 0);                                 // ujung gagang (pantat)
    b.C(1.55, 1.7, 56, wood, 0, 34, 0);                                  // gagang
    for (let i = 0; i < 6; i++) b.O(1.7, 0.18, sh(wood, 0.6), 0, 12 + i * 8, 0, Math.PI / 2);   // serat/lilitan genggam
    b.B(4.6, 11, 4.2, dark, 0, 60, 0);                                    // blok kepala
    b.B(3.2, 12.5, 16, steel, 0, 60, 7.5);                                // bilah (membesar ke depan)
    b.B(0.8, 13.5, 4.5, sh(steel, 1.35), 0, 60, 16.5);                    // mata tajam mengilap
    b.B(3.4, 6, 6, sh(steel, 0.8), 0, 60, -3.4);                          // punggung kepala (palu)
    b.B(5, 1.2, 4.6, 0x4a3320, 0, 54.2, 0); b.B(5, 1.2, 4.6, 0x4a3320, 0, 65.8, 0);   // pengikat kulit
  },
  // ---- korek listrik: gagang silinder + leher panjang + kepala busur plasma bercahaya + tombol & port USB
  lighter: (b, c) => {
    b.B(3.4, 11, 2.6, c[0], 0, 5.5, 0); b.B(3.5, 1.4, 2.7, sh(c[0], 1.6), 0, 0.9, 0);
    b.B(2.2, 3.2, 0.5, c[1], 0, 8, 1.4);                                  // jendela baterai
    b.B(1.2, 1.6, 1, c[2], 0, 4.5, 1.6);                                  // tombol pemicu
    b.C(0.85, 0.85, 8, c[2], 0, 15, 0);                                   // leher
    b.C(1.25, 1.25, 2.8, sh(c[0], 1.4), 0, 19.9, 0);                      // kepala
    b.S(0.7, c[1], 0, 21.6, 0, 1, 1.3, 1);                                // busur listrik
    b.B(1.1, 0.5, 0.2, 0x8c939c, 0, 0.3, 1.4);                            // port USB
  },
  // ---- pistol laser: badan futuristik, laras emitter merah, kapasitor, genggaman
  watergun: (b, c) => {
    b.B(3.6, 5.2, 15, c[0], 0, 8.6, 0);                                   // badan oranye
    b.B(3.7, 1.0, 15.2, sh(c[0], 1.4), 0, 11.4, 0);
    b.C(1.7, 1.7, 6, c[2], 0, 8.9, 10.2, Math.PI / 2);                    // laras
    b.C(1.1, 1.1, 1.0, c[1], 0, 8.9, 13.4, Math.PI / 2);                  // mulut semprot biru
    b.B(4.4, 4.6, 8.5, c[1], 0, 13.6, -1.5);                              // tangki air biru
    b.B(3.6, 3.6, 7.4, sh(c[2], 0.95), 0, 13.9, -1.5);                    // air di dalam tangki (terang)
    b.C(1.2, 1.2, 1.0, c[2], 0, 16.2, -3, 0);                             // tutup isi
    b.B(2.6, 1.8, 7, c[2], 0, 5.2, 3);                                    // pelatuk
    b.B(3, 9.5, 3.8, sh(c[0], 0.8), 0, 2.2, -5, 0.2);                     // genggaman
    b.B(0.5, 2, 0.5, c[1], 0, 5.8, 2.2);
  },
  laser: (b, c) => {
    b.B(3.4, 5.4, 15, c[0], 0, 8.5, 0);                                   // slide/badan
    b.B(3.5, 1.2, 15.2, sh(c[0], 1.5), 0, 11.5, 0);
    b.C(1.5, 1.5, 7, c[2], 0, 8.7, 10, Math.PI / 2);                      // laras
    b.C(1.1, 1.1, 1.4, c[1], 0, 8.7, 14.2, Math.PI / 2);                  // lensa emitter
    b.S(0.9, c[1], 0, 8.7, 14.9, 1, 1, 0.5);
    b.B(2.6, 1.8, 7, c[2], 0, 5.2, 3);                                    // pelatuk
    b.B(3, 9.5, 3.8, sh(c[0], 0.8), 0, 2.2, -5, 0.2);                     // genggaman
    b.B(0.5, 2, 0.5, c[1], 0, 5.8, 2.2);
    for (let i = 0; i < 4; i++) b.B(3.6, 0.35, 0.5, c[1], 0, 9 - i * 1, -3 + i * 0.3 - 4 + 4);   // garis cahaya
    b.B(3.5, 3.2, 3, sh(c[0], 0.7), 0, 8.4, -7.6);                        // kapasitor belakang
    b.B(1.2, 0.5, 0.5, 0x35e08a, 1.8, 10.5, -2);                          // LED baterai
  },
  // ---- benih: 3 biji lonjong + kelopak kecil berwarna jenis pohon
  seed: (b, c) => { for (let i = 0; i < 3; i++) { const a = i * 2.1; b.S(2.4, c[0], Math.cos(a) * 2.6, 2.2, Math.sin(a) * 2.6, 1.3, 0.8, 0.8, 0, a, 0); b.S(1.0, c[1], Math.cos(a) * 2.6, 3.6, Math.sin(a) * 2.6); } },
  // ---- kayu bakar: gelondongan dengan kulit kayu bergaris & penampang cincin tahun
  log: (b, c) => {
    b.C(5.6, 5.6, 34, c[0], 0, 5.6, 0, 0, Math.PI / 2);
    for (let i = 0; i < 5; i++) b.B(34.2, 0.7, 2.4, sh(c[0], 0.6 + i * 0.07), 0, 5.6 + Math.sin(i * 1.3) * 4.6, Math.cos(i * 1.3) * 4.6, i * 1.3, 0, 0);
    for (const sx of [-1, 1]) { b.C(5.1, 5.1, 0.7, c[1], sx * 17, 5.6, 0, 0, Math.PI / 2); b.C(3.0, 3.0, 0.8, sh(c[1], 0.8), sx * 17.1, 5.6, 0, 0, Math.PI / 2); b.C(1.1, 1.1, 0.9, sh(c[1], 0.65), sx * 17.2, 5.6, 0, 0, Math.PI / 2); }
    b.K(1.4, 4, sh(c[0], 0.8), -5, 11, 0, 0, 0.5);                       // sisa dahan
  },
  // ---- daging: paha (ayam/burung) & potongan (sapi, domba, kambing, serigala) dengan tulang & lemak
  meat_drum: (b, c) => {
    b.S(4.8, c[0], 0, 5.4, 0, 1.15, 1.1, 0.95); b.S(2.6, sh(c[0], 0.9), 2.4, 4.6, 1.5, 1, 1, 0.9);
    b.C(0.9, 0.9, 8, c[1], 0, 6.4, -6.4, Math.PI / 2 + 0.2); b.S(1.3, c[1], 0, 6.9, -10.2); b.S(1.2, c[1], 1.3, 6.7, -10.4);
    b.S(2.2, 0xf4d8c0, -1.5, 8.6, 1.8, 1.2, 0.35, 1);
  },
  meat_slab: (b, c) => {
    b.S(7, c[0], 0, 2.6, 0, 1.25, 0.42, 0.95); b.S(3, sh(c[0], 0.78), 3, 3.5, 0, 1.3, 0.35, 0.9);
    b.B(15, 0.9, 1.6, c[1], -1, 5, -4); b.S(1.2, c[1], -8.8, 5.2, -4);     // tulang rusuk
    b.S(2.6, 0xf4d8c0, -4.5, 4.6, 3.5, 1.5, 0.3, 0.8);                     // lemak
    for (let i = 0; i < 3; i++) b.B(11, 0.25, 0.6, sh(c[0], 0.6), 0, 4.9, -2 + i * 2.2);
  },

};
function this_seg(b) { return b.hi ? 14 : 8; }
// alias bentuk khusus
G.pet2 = G.pet;

/** Bangun geometri satu item (merged, warna vertex). hi = detail tinggi (thumbnail). Hasil di meter, alas di y=0. */
export function buildItemGeometry(THREE, item, hi = false) {
  const b = new MB(THREE, hi);
  const gen = G[item.model];
  if (!gen) throw new Error('model item tidak ada: ' + item.model);
  gen(b, item.cols.map((x) => x), item);
  const g = mergeShaded(THREE, b.parts, 0.2);
  g.computeBoundingBox();
  return g;
}

/** Bangun 1 Mesh item dengan material standar (vertex color). */
export function itemMaterial(THREE) { return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.0 }); }
