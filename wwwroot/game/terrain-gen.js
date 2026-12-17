// terrain-gen.js - data mesh medan (posisi/normal/warna/uv/indeks) sebagai typed array murni (tanpa three.js), agar bisa dihitung di Worker.
import { hash2 } from './noise.js';
import { ROAD_HALF } from './road.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const GL = hex(0x4aa03c), GM = hex(0x6fc04a), GH = hex(0xa0b455), ROCK = hex(0x8d8a84), SNOW = hex(0xeef2f5), ALP = hex(0x7f8f4a), SAND = hex(0xb9aa7c), WET = hex(0x5e5238), DIRT = hex(0x8c6c46), MUD = hex(0x5a3f28);

/** Hitung data medan satu chunk/blok. Hasil identik dengan versi lama di render-world (yang memakai THREE.Color). */
export function terrainData(w, x0, z0, S, N, drop, lite) {
  const cell = S / N, G = N + 3, hh = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) hh[j * G + i] = w.height(x0 + (i - 1) * cell, z0 + (j - 1) * cell);
  const V = (N + 1) * (N + 1), pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), col = new Float32Array(V * 3), uv = new Float32Array(V * 2);
  const c = [0, 0, 0], lerp = (t, k) => { c[0] += (t[0] - c[0]) * k; c[1] += (t[1] - c[1]) * k; c[2] += (t[2] - c[2]) * k; };
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = x0 + i * cell, z = z0 + j * cell, k = j * (N + 1) + i, g = (j + 1) * G + (i + 1), h = hh[g];
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    const nx = hh[g - 1] - hh[g + 1], nz = hh[g - G] - hh[g + G], ny = 2 * cell, l = Math.hypot(nx, ny, nz);
    nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l;
    uv[k * 2] = x / 7; uv[k * 2 + 1] = z / 7;
    const slope = 1 - ny / l;
    const nz2 = hash2(Math.round(x * 0.5), Math.round(z * 0.5), w.seed) * 0.5 + hash2(Math.round(x * 0.1), Math.round(z * 0.1), w.seed + 3) * 0.5;
    if (h < 12) { c[0] = GL[0]; c[1] = GL[1]; c[2] = GL[2]; lerp(GM, smooth(-8, 12, h)); } else { c[0] = GM[0]; c[1] = GM[1]; c[2] = GM[2]; lerp(GH, smooth(12, 34, h)); }
    lerp(ALP, smooth(34, 80, h) * 0.8);
    lerp(ROCK, clamp((slope - 0.2) * 4.0, 0, 1) * 0.75);
    lerp(ROCK, smooth(85, 130, h) * 0.7);
    lerp(SNOW, smooth(125, 155, h));
    const d = lite ? 99 : w.roadDist(x, z);
    if (d < ROAD_HALF + 3.5) lerp(DIRT, smooth(ROAD_HALF + 3.5, ROAD_HALF, d) * 0.9);
    { const re = w.riverEdge(x, z); if (re < 7) { lerp(SAND, smooth(7, 2.5, re) * 0.85); if (re < 2.5) lerp(WET, smooth(2.5, -1, re) * 0.9); } }
    const m = lite ? 0 : w.mudAt(x, z); if (m > 0) lerp(MUD, Math.min(1, m * 1.4));
    const f = 0.95 + nz2 * 0.1;
    col[k * 3] = c[0] * f; col[k * 3 + 1] = c[1] * f; col[k * 3 + 2] = c[2] * f;
  }
  // indeks + rok pinggir (skirt) menutup retakan antar tingkat detail
  const nIdx = N * N * 6 + 4 * N * 12, P = V + 4 * (N + 1), idx = P < 65536 ? new Uint16Array(nIdx) : new Uint32Array(nIdx);
  const P2 = new Float32Array(P * 3), N2 = new Float32Array(P * 3), C2 = new Float32Array(P * 3), U2 = new Float32Array(P * 2);
  P2.set(pos); N2.set(nor); C2.set(col); U2.set(uv);
  let q = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, d = a + N + 1, e = d + 1; idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e; }
  const loops = [(i) => i, (i) => N * (N + 1) + i, (i) => i * (N + 1), (i) => i * (N + 1) + N];
  let vb = V;
  for (const f of loops) {
    const base = vb;
    for (let i = 0; i <= N; i++) {
      const k = f(i), o = vb++;
      P2[o * 3] = pos[k * 3]; P2[o * 3 + 1] = pos[k * 3 + 1] - drop; P2[o * 3 + 2] = pos[k * 3 + 2]; N2[o * 3 + 1] = 1;
      C2[o * 3] = col[k * 3]; C2[o * 3 + 1] = col[k * 3 + 1]; C2[o * 3 + 2] = col[k * 3 + 2]; U2[o * 2] = uv[k * 2]; U2[o * 2 + 1] = uv[k * 2 + 1];
      if (i < N) { const a = f(i), b = f(i + 1), cc = base + i, dd = base + i + 1; idx[q++] = a; idx[q++] = cc; idx[q++] = b; idx[q++] = b; idx[q++] = cc; idx[q++] = dd; idx[q++] = a; idx[q++] = b; idx[q++] = cc; idx[q++] = b; idx[q++] = dd; idx[q++] = cc; }
    }
  }
  return { pos: P2, nor: N2, col: C2, uv: U2, idx };
}
