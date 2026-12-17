// river.js - sungai acak + jembatan di tempat sungai memotong jalan tanah. Murni (tanpa Three.js), deterministik per seed.
// Tiap sungai = poligaris berkelok yang melintang jalan di satu titik (jembatan); sungai berhenti (menyempit) bila mendekati jalan di tempat lain,
// jadi satu-satunya persilangan sungai-jalan selalu memiliki jembatan.
import { vnoise, hash2 } from './noise.js';

const DS = 8, CELL = 64, REACH = 1500, BANK = 10, WATER_EDGE = 2.2;
const KEY = (a, b) => (a + 40000) * 80021 + (b + 40000);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const RIVER = { BANK, WATER_EDGE, DEPTH: 2.6, EDGE_DEPTH: 0.7, CLEAR_HALF: 12.28 };   // CLEAR_HALF = setengah lebar bebas jembatan = lebar van (3,07 m) x 2 / 2 ... lebar bebas 6,14 m = 2x lebar van

export class Rivers {
  /** road: RoadPath; natural(x,z): tinggi medan alami; roadRaw(s): tinggi jalan (tanpa perataan jembatan). */
  constructor(seed, road, natural, roadRaw) {
    this.seed = seed | 0; this.list = []; this.bridges = []; this.grid = new Map(); this.bgrid = new Map();
    let k = 0;
    for (const dir of [1, -1]) {
      let s = 450;
      for (let q = 0; q < 40; q++) {
        s += 500 + 900 * hash2(q, dir, this.seed + 401);
        this._make(k++, dir * s, road, natural, roadRaw);
      }
    }
    for (const r of this.list) for (let i = 0; i < r.n; i++) {
      const key = KEY(Math.floor(r.x[i] / CELL), Math.floor(r.z[i] / CELL)); const a = this.grid.get(key);
      if (a) a.push([r, i]); else this.grid.set(key, [[r, i]]);
    }
    for (const b of this.bridges) { const key = Math.floor(b.s / 200); const a = this.bgrid.get(key); if (a) a.push(b); else this.bgrid.set(key, [b]); }
    this._q = { d: 99, w: 0, y: 0 };
  }

  _make(id, sb, road, natural, roadRaw) {
    const P = road.point(sb), sg = hash2(id, 5, this.seed + 402) < 0.5 ? 1 : -1;
    const dir0 = P.heading + sg * (Math.PI / 2 + (hash2(id, 6, this.seed + 402) - 0.5) * 0.7);
    const w0 = 6 + 4 * hash2(id, 7, this.seed + 402);                  // setengah lebar (m)
    const hb = roadRaw(sb) , Y0 = hb - 3.0;                           // dek jembatan 3 m di atas air
    const half = Math.ceil(REACH / DS), n = 2 * half + 1;
    const x = new Float32Array(n), z = new Float32Array(n), w = new Float32Array(n), y = new Float32Array(n), hd = new Float32Array(n);
    const head = (u) => dir0 + Math.min(1, Math.max(0, (Math.abs(u) - 70) / 220)) * (vnoise(u / 260 + id * 13.7, 2.5, this.seed + 403) - 0.5) * 2.4;
    x[half] = P.x; z[half] = P.z;
    const ends = [half, half];
    for (const d of [1, -1]) {
      let i = half, stop = false;
      for (let st = 1; st <= half; st++) {
        const u = st * DS * d, h = head(u), hp = head(u - DS * d);
        const ni = half + d * st;
        x[ni] = x[i] + Math.sin((h + hp) / 2) * DS * d; z[ni] = z[i] + Math.cos((h + hp) / 2) * DS * d;
        if (st * DS > 90 && road.query(x[ni], z[ni]).d < 34) { stop = true; break; }   // jangan mendekati jalan di tempat lain
        i = ni; ends[d > 0 ? 1 : 0] = ni;
      }
    }
    const i0 = ends[0], i1 = ends[1], m = i1 - i0 + 1;
    const R = { x: new Float32Array(m), z: new Float32Array(m), w: new Float32Array(m), y: new Float32Array(m), n: m, id };
    const taper = (idx, from) => Math.min(1, Math.abs(idx - from) / 14);
    for (let a = 0; a < m; a++) {
      const gi = i0 + a, u = (gi - half) * DS;
      R.x[a] = x[gi]; R.z[a] = z[gi];
      let wd = w0 * (0.85 + 0.3 * vnoise(u / 180 + id * 3.1, 7.7, this.seed + 404));
      if (gi === i0 && i0 > 0) wd *= 0.15; if (gi === i1 && i1 < n - 1) wd *= 0.15;
      if (a < 14 && i0 > 0) wd *= 0.15 + 0.85 * a / 14; if (a > m - 15 && i1 < n - 1) wd *= 0.15 + 0.85 * (m - 1 - a) / 14;
      R.w[a] = wd;
      const raw = natural(R.x[a], R.z[a]) - 1.4, bw = 1 - sstep(40, 220, Math.abs(u));
      R.y[a] = raw * (1 - bw) + Y0 * bw;
    }
    // haluskan tinggi air (rata-rata bergerak), dekat jembatan dikunci ke Y0
    const ys = Float32Array.from(R.y);
    for (let a = 0; a < m; a++) { let t = 0, c = 0; for (let q = -6; q <= 6; q++) { const b = a + q; if (b >= 0 && b < m) { t += ys[b]; c++; } } R.y[a] = t / c; }
    const ci = half - i0; for (let a = Math.max(0, ci - 6); a <= Math.min(m - 1, ci + 6); a++) R.y[a] = Y0;
    this.list.push(R);
    const wc = R.w[ci], L = 2 * (wc + 9.5);
    this.bridges.push({ s: sb, x: P.x, z: P.z, heading: P.heading, tx: P.tx, tz: P.tz, L, h: hb, y: Y0, river: id, wc });
  }

  /** Sungai terdekat dalam ±CELL: objek bersama {d, w, y} (d=99 bila tak ada). */
  query(x, z) {
    const r = this._q, ca = Math.floor(x / CELL), cb = Math.floor(z / CELL);
    let best = 1e18, bR = null, bi = 0, bt = 0;
    for (let a = ca - 1; a <= ca + 1; a++) for (let b = cb - 1; b <= cb + 1; b++) {
      const l = this.grid.get(KEY(a, b)); if (!l) continue;
      for (let k = 0; k < l.length; k++) {
        const R = l[k][0], i = l[k][1]; if (i + 1 >= R.n) continue;
        const ex = R.x[i + 1] - R.x[i], ez = R.z[i + 1] - R.z[i], wx = x - R.x[i], wz = z - R.z[i];
        let t = (wx * ex + wz * ez) / (ex * ex + ez * ez); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = wx - ex * t, qz = wz - ez * t, d2 = qx * qx + qz * qz;
        if (d2 < best) { best = d2; bR = R; bi = i; bt = t; }
      }
    }
    if (!bR) { r.d = 99; return r; }
    r.d = Math.sqrt(best); r.w = bR.w[bi] + (bR.w[bi + 1] - bR.w[bi]) * bt; r.y = bR.y[bi] + (bR.y[bi + 1] - bR.y[bi]) * bt;
    return r;
  }

  /** Jembatan yang mencakup panjang busur s jalan (margin m), atau null. */
  bridgeAtS(s, margin = 0) {
    const k = Math.floor(s / 200);
    for (let a = k - 1; a <= k + 1; a++) { const l = this.bgrid.get(a); if (l) for (const b of l) if (Math.abs(s - b.s) <= b.L / 2 + margin) return b; }
    return null;
  }
  /** Jembatan yang pengaruh perataannya mencakup s (±L/2+60). */
  bridgeNearS(s) { return this.bridgeAtS(s, 60); }
}
