// road.js - SATU jalan tanah berliku (1 jalur, tanpa persimpangan) yang arahnya acak per seed.
// Murni (tanpa Three.js). Jalan = poligaris dari arah (heading) yang berubah halus; tidak pernah berbalik/melingkar
// karena heading dibatasi ±HEAD_MAX dari arah dasar. Pencarian jarak memakai grid spasial.
import { vnoise, hash2 } from './noise.js';
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const ROAD_HALF = 3.6;       // setengah lebar jalur jalan tanah (m)
const ROAD_LEN = 60000;      // panjang jalan ke tiap arah dari titik awal (m)
const DS = 8;                       // jarak antar sampel (m)
const CELL = 64;                    // sel grid spasial (m); jarak pencarian efektif >= CELL
const HEAD_MAX = 2.7;               // simpangan heading maksimum dari arah dasar (rad ≈ 155°): jalan berkelok bebas ke segala arah tapi tetap satu jalur menyambung

export class RoadPath {
  constructor(seed) {
    this.seed = seed | 0;
    this.base = hash2(this.seed, 7, 991) * Math.PI * 2;     // arah dasar acak (0..2π)
    const N = Math.round(ROAD_LEN / DS), n = 2 * N + 1;
    this.N = N;
    this.px = new Float32Array(n); this.pz = new Float32Array(n); this.hd = new Float32Array(n);
    // heading(s): dua oktaf noise halus, dijepit ±HEAD_MAX
    const head = (s) => this.base + Math.max(-HEAD_MAX, Math.min(HEAD_MAX, ((vnoise(s / 640 + 3.3, 0.5, this.seed + 61) - 0.5) * 2 * 2.5 + (vnoise(s / 230 + 9.1, 1.5, this.seed + 63) - 0.5) * 2 * 0.55)));
    for (let i = 0; i < n; i++) this.hd[i] = head((i - N) * DS);
    // integrasi dua arah dari titik awal (indeks N = s 0 di (0,0))
    for (let i = N + 1; i < n; i++) { const h = (this.hd[i - 1] + this.hd[i]) / 2; this.px[i] = this.px[i - 1] + Math.sin(h) * DS; this.pz[i] = this.pz[i - 1] + Math.cos(h) * DS; }
    for (let i = N - 1; i >= 0; i--) { const h = (this.hd[i + 1] + this.hd[i]) / 2; this.px[i] = this.px[i + 1] - Math.sin(h) * DS; this.pz[i] = this.pz[i + 1] - Math.cos(h) * DS; }
    this.ramp = buildRamp(this.seed, N, DS);   // tanjakan & turunan acak sepanjang jalan (m, relatif medan)
    // grid spasial: sel -> indeks sampel
    this.grid = new Map();
    for (let i = 0; i < n; i++) {
      const key = this._key(Math.floor(this.px[i] / CELL), Math.floor(this.pz[i] / CELL));
      const a = this.grid.get(key); if (a) a.push(i); else this.grid.set(key, [i]);
    }
    this._r = { d: 99, s: 0, x: 0, z: 0, dx: 0, dz: 0, tx: 0, tz: 1, heading: 0 };
  }

  /** Tinggi tanjakan/turunan (m) pada panjang busur s (interpolasi linear antar sampel). */
  rampAt(s) {
    const f = Math.max(-ROAD_LEN, Math.min(ROAD_LEN - 1e-6, s)) / DS + this.N, i = Math.floor(f), t = f - i;
    return this.ramp[i] + (this.ramp[i + 1] - this.ramp[i]) * t;
  }

  _key(a, b) { return (a + 40000) * 80021 + (b + 40000); }

  /** Titik di jalan pada panjang busur s: {x,z,heading,tx,tz} (objek baru). */
  point(s) {
    const f = Math.max(-ROAD_LEN, Math.min(ROAD_LEN - 1e-6, s)) / DS + this.N, i = Math.floor(f), t = f - i;
    const h = this.hd[i] + (this.hd[i + 1] - this.hd[i]) * t;
    return { x: this.px[i] + (this.px[i + 1] - this.px[i]) * t, z: this.pz[i] + (this.pz[i + 1] - this.pz[i]) * t, heading: h, tx: Math.sin(h), tz: Math.cos(h), s };
  }

  /**
   * Jalan terdekat dalam ±CELL: objek bersama {d,s,x,z,dx,dz,tx,tz,heading} (d=99 bila tak ada). Jangan disimpan.
   * dx,dz = vektor dari titik jalan ke (x,z); d = jaraknya.
   */
  query(x, z) {
    const r = this._r, ca = Math.floor(x / CELL), cb = Math.floor(z / CELL), px = this.px, pz = this.pz;
    let best = 1e18, bi = -1, bt = 0;
    for (let a = ca - 1; a <= ca + 1; a++) for (let b = cb - 1; b <= cb + 1; b++) {
      const list = this.grid.get(this._key(a, b)); if (!list) continue;
      for (let k = 0; k < list.length; k++) {
        const i = list[k]; if (i + 1 >= px.length) continue;
        const ex = px[i + 1] - px[i], ez = pz[i + 1] - pz[i], wx = x - px[i], wz = z - pz[i];
        let t = (wx * ex + wz * ez) / (ex * ex + ez * ez); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = wx - ex * t, qz = wz - ez * t, d2 = qx * qx + qz * qz;
        if (d2 < best) { best = d2; bi = i; bt = t; }
      }
    }
    if (bi < 0) { r.d = 99; return r; }
    const h = this.hd[bi] + (this.hd[bi + 1] - this.hd[bi]) * bt;
    r.x = px[bi] + (px[bi + 1] - px[bi]) * bt; r.z = pz[bi] + (pz[bi + 1] - pz[bi]) * bt;
    r.dx = x - r.x; r.dz = z - r.z; r.d = Math.sqrt(best); r.s = (bi - this.N + bt) * DS;
    r.heading = h; r.tx = Math.sin(h); r.tz = Math.cos(h);
    return r;
  }

  /** Rentang indeks sampel yang berada di (sel) sekitar persegi: untuk chunk. Mengembalikan array indeks terurut. */
  samplesIn(x0, z0, x1, z1) {
    const out = [];
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) { const l = this.grid.get(this._key(a, b)); if (l) for (const i of l) out.push(i); }
    return out.sort((p, q) => p - q);
  }
  sOf(i) { return (i - this.N) * DS; }
}

/** Profil tanjakan: simpul tiap 70-220 m, tinggi tiap simpul berubah acak (kemiringan puncak <= ~16%), dibatasi -10..+12 m; halus antar simpul. */
function buildRamp(seed, N, DS) {
  const n = 2 * N + 1, out = new Float32Array(n);
  for (const dir of [1, -1]) {
    let s = 0, v = 0, j = 0;
    while (s < N * DS + 300) {
      const L = 70 + 150 * hash2(j, dir, seed + 301), dv = (hash2(j, dir, seed + 302) - 0.5) * 2 * Math.min(0.11 * L, 14);
      const v2 = Math.max(-10, Math.min(12, v + dv));
      const i0 = Math.round(s / DS), i1 = Math.round((s + L) / DS);
      for (let i = i0; i <= i1 && i <= N; i++) { const t = (i * DS - s) / L; out[N + dir * i] = v + (v2 - v) * sstep(0, 1, t); }
      s += L; v = v2; j++;
    }
  }
  out[N] = 0;
  return out;
}
