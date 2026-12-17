// models.js - pembangun bentuk bersama untuk SEMUA model 3D (gaya rendah-bersih: bevel halus, shading AO yang dipanggang ke warna vertex).
// Hanya memakai BufferGeometry + atribut sendiri (tanpa LatheGeometry dsb.) supaya konsisten di semua versi Three.js. THREE selalu parameter.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function make(THREE, pos, nor, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  return g;
}

/** Kotak ber-bevel (sudut membulat 1 segmen). r = jari-jari bevel. UV per sisi 0..1 (cocok untuk tekstur baju). */
export function roundBox(THREE, w, h, d, r = Math.min(w, h, d) * 0.14) {
  const H = [w / 2, h / 2, d / 2]; r = Math.min(r, H[0], H[1], H[2]);
  const I = H.map((x) => x - r);
  const F = [[1, 0, 0, 0, 0, -1, 0, 1, 0], [-1, 0, 0, 0, 0, 1, 0, 1, 0], [0, 1, 0, 1, 0, 0, 0, 0, -1], [0, -1, 0, 1, 0, 0, 0, 0, 1], [0, 0, 1, 1, 0, 0, 0, 1, 0], [0, 0, -1, -1, 0, 0, 0, 1, 0]];
  const pos = [], nor = [], uv = [], T = [-1, 0, 1];
  for (const f of F) {
    const grid = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const p = [0, 0, 0];
      for (let k = 0; k < 3; k++) p[k] = f[k] * H[k] + f[3 + k] * T[i] * H[k] + f[6 + k] * T[j] * H[k];
      const c = p.map((x, k) => clamp(x, -I[k], I[k])), dd = p.map((x, k) => x - c[k]), l = Math.hypot(dd[0], dd[1], dd[2]);
      let n = [f[0], f[1], f[2]];
      if (l > 1e-6) { n = dd.map((x) => x / l); for (let k = 0; k < 3; k++) p[k] = c[k] + n[k] * r; }
      grid.push({ p, n, u: (T[i] + 1) / 2, v: (T[j] + 1) / 2 });
    }
    const q = (a, b, c) => { for (const V of [grid[a], grid[b], grid[c]]) { pos.push(...V.p); nor.push(...V.n); uv.push(V.u, V.v); } };
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i, b = a + 1, c = a + 4, d = a + 3; q(a, b, c); q(a, c, d); }
  }
  return make(THREE, pos, nor, uv);
}

/**
 * Benda putar dari profil [[radius, y], ...] (bawah -> atas). Normal halus. cap: tutup alas & atas bila radius > 0.
 * seg = jumlah sisi. flat = normal rata per sisi (gaya faceted).
 */
export function lathe(THREE, profile, seg = 10, cap = true, flat = false) {
  const P = profile.map((p) => [p[0], p[1]]), n = P.length, pos = [], nor = [];
  const segN = [];
  for (let i = 0; i < n - 1; i++) { const dr = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], l = Math.hypot(dr, dy) || 1; segN.push([dy / l, -dr / l]); }
  const vn = (i) => { if (flat) return segN[Math.min(i, n - 2)]; const a = segN[Math.max(0, i - 1)], b = segN[Math.min(n - 2, i)], x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const ring = (i, k) => { const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [P[i][0] * c, P[i][1], P[i][0] * s]; };
  const rn = (i, k, fl) => { const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), v = fl ? segN[i] : vn(i); return [v[0] * c, v[1], v[0] * s]; };
  const tri = (A, B, C, NA, NB, NC) => { pos.push(...A, ...B, ...C); nor.push(...NA, ...NB, ...NC); };
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
    const a = ring(i, k), b = ring(i, k + 1), c = ring(i + 1, k + 1), d = ring(i + 1, k);
    const fa = flat, na = rn(i, k, fa), nb = rn(i, k + 1, fa), nc = rn(i + 1, k + 1, fa), nd = rn(i + 1, k, fa);
    if (flat) { const m = (k + 0.5) / seg * Math.PI * 2, v = segN[i], fnm = [v[0] * Math.cos(m), v[1], v[0] * Math.sin(m)]; tri(a, c, b, fnm, fnm, fnm); tri(a, d, c, fnm, fnm, fnm); }
    else { tri(a, c, b, na, nc, nb); tri(a, d, c, na, nd, nc); }
  }
  if (cap) {
    const e = (i, up) => { const r = P[i][0]; if (r < 1e-6) return; const y = P[i][1], nn = [0, up ? 1 : -1, 0]; for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2, b = ((k + 1) / seg) * Math.PI * 2, A = [0, y, 0], B = [r * Math.cos(a), y, r * Math.sin(a)], C = [r * Math.cos(b), y, r * Math.sin(b)]; if (up) tri(A, C, B, nn, nn, nn); else tri(A, B, C, nn, nn, nn); } };
    e(0, false); e(n - 1, true);
  }
  return make(THREE, pos, nor);
}

/** Bola yang dipipihkan & sedikit diacak (batu, daun, semak). seed menentukan variasi. Normal rata (faceted). */
export function blob(THREE, r = 1, detail = 1, seed = 1, jitter = 0.14, flatBottom = 0) {
  const g = new THREE.IcosahedronGeometry(r, detail), P = g.attributes.position, hs = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + seed * 19.19) * 43758.5453; return s - Math.floor(s); };
  const cache = new Map();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), key = Math.round(x * 400) + ',' + Math.round(y * 400) + ',' + Math.round(z * 400);
    let k = cache.get(key); if (k === undefined) { k = 1 - jitter + hs(Math.round(x * 90), Math.round(y * 90), Math.round(z * 90)) * jitter * 2; cache.set(key, k); }
    let yy = y * k; if (flatBottom && yy < -r * (1 - flatBottom)) yy = -r * (1 - flatBottom);
    P.setXYZ(i, x * k, yy, z * k);
  }
  const ng = g.index ? g.toNonIndexed() : g; ng.computeVertexNormals();
  return ng;
}

/**
 * Gabung bagian-bagian {g, c, m?, ao?} jadi 1 BufferGeometry ber-warna vertex + AO yang dipanggang:
 * tiap bagian menggelap ke arah bawahnya (ao 0..1) dan pada muka yang menghadap ke bawah. Hasil non-indexed.
 */
export function mergeShaded(THREE, parts, aoDefault = 0.16) {
  let n = 0; const prep = [];
  for (const p of parts) {
    const g = p.g.index ? p.g.toNonIndexed() : p.g.clone();
    if (p.m) g.applyMatrix4(p.m);
    prep.push({ g, c: new THREE.Color(p.c), ao: p.ao == null ? aoDefault : p.ao }); n += g.attributes.position.count;
  }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0, hasUV = false;
  for (const { g, c, ao } of prep) {
    const A = g.attributes.position.array, N = g.attributes.normal.array, cnt = g.attributes.position.count;
    let y0 = 1e9, y1 = -1e9; for (let i = 0; i < cnt; i++) { const y = A[i * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const sp = Math.max(1e-6, y1 - y0);
    pos.set(A, o * 3); nor.set(N, o * 3);
    if (g.attributes.uv) { uv.set(g.attributes.uv.array, o * 2); hasUV = true; }
    for (let i = 0; i < cnt; i++) {
      const t = (A[i * 3 + 1] - y0) / sp, ny = N[i * 3 + 1], f = (1 - ao * (1 - t)) * (0.93 + 0.07 * clamp(ny * 0.5 + 0.5, 0, 1));
      col[(o + i) * 3] = c.r * f; col[(o + i) * 3 + 1] = c.g * f; col[(o + i) * 3 + 2] = c.b * f;
    }
    o += cnt; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (hasUV) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

/** Matriks translasi/rotasi/skala ringkas. */
function M4(THREE, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  return m;
}

/** Pembangun bagian: kumpulkan bentuk lalu gabung (mergeShaded). Satuan bebas (skala di akhir lewat build(scale)). */
export class Kit {
  constructor(THREE, ao = 0.16) { this.T = THREE; this.parts = []; this.ao = ao; }
  add(g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, ao) { this.parts.push({ g, c, m: M4(this.T, x, y, z, rx, ry, rz, sx, sy, sz), ao }); return this; }
  box(w, h, d, c, x, y, z, r = 0, ry = 0, rz = 0, ao) { return this.add(r > 0 ? roundBox(this.T, w, h, d, r) : new this.T.BoxGeometry(w, h, d), c, x, y, z, 0, ry, rz, 1, 1, 1, ao); }
  cyl(rt, rb, h, c, x, y, z, seg = 10, rx = 0, rz = 0, ao) { return this.add(new this.T.CylinderGeometry(rt, rb, h, seg), c, x, y, z, rx, 0, rz, 1, 1, 1, ao); }
  lathe(profile, c, x, y, z, seg = 10, ao, cap = true) { return this.add(lathe(this.T, profile, seg, cap), c, x, y, z, 0, 0, 0, 1, 1, 1, ao); }
  blob(r, c, x, y, z, sx = 1, sy = 1, sz = 1, detail = 1, seed = 1, jitter = 0.12, flatBottom = 0, ao) { return this.add(blob(this.T, r, detail, seed, jitter, flatBottom), c, x, y, z, 0, 0, 0, sx, sy, sz, ao); }
  build() { return mergeShaded(this.T, this.parts, this.ao); }
}

/** Uji kewarasan geometri: normal tiap segitiga searah normal vertex (winding benar). Kembalikan rasio salah. */
export function windingError(g) {
  const A = g.attributes.position.array, N = g.attributes.normal.array; let bad = 0, tot = 0;
  for (let i = 0; i < A.length; i += 9) {
    const ux = A[i + 3] - A[i], uy = A[i + 4] - A[i + 1], uz = A[i + 5] - A[i + 2], vx = A[i + 6] - A[i], vy = A[i + 7] - A[i + 1], vz = A[i + 8] - A[i + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, d = cx * (N[i] + N[i + 3] + N[i + 6]) + cy * (N[i + 1] + N[i + 4] + N[i + 7]) + cz * (N[i + 2] + N[i + 5] + N[i + 8]);
    if (Math.hypot(cx, cy, cz) < 1e-10) continue; tot++; if (d < 0) bad++;
  }
  return tot ? bad / tot : 0;
}
