// terrain.js - dunia hutan TAK TERBATAS, dibangkitkan acak dari seed (deterministik: semua pemain di satu room melihat dunia yang sama).
// Murni (tanpa Three.js). Dunia = fungsi tinggi + SATU jalan tanah berliku (road.js) + objek per "chunk" 128 m.
import { houseLayout, houseWalls, houseWorld } from './houses.js';
import { fbm, hash2, mulberry32 } from './noise.js';
import { RoadPath, ROAD_HALF } from './road.js';
import { Rivers, RIVER } from './river.js';
export { ROAD_HALF };

/** Uji tabrak lingkaran (x,z,rad) dengan rintangan o (lingkaran / kotak berputar k=1 / elips k=2). Mengisi out.nx,nz (arah dorong) & mengembalikan kedalaman tembus (0 = tidak kena). */
export function hitObs(o, x, z, rad, out) {
  const dx = x - o.x, dz = z - o.z;
  if (!o.k) {
    const d = Math.hypot(dx, dz), m = rad + o.r;
    if (d >= m) return 0;
    if (d < 1e-4) { out.nx = 1; out.nz = 0; return m; }
    out.nx = dx / d; out.nz = dz / d; return m - d;
  }
  if (dx * dx + dz * dz > (o.R + rad) * (o.R + rad)) return 0;
  const lx = dx * o.axx + dz * o.axz, lz = dx * o.azx + dz * o.azz;
  let nx, nz, pen;
  if (o.k === 1) {
    const cx = Math.max(-o.hx, Math.min(o.hx, lx)), cz = Math.max(-o.hz, Math.min(o.hz, lz)), ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez);
    if (d >= rad) return 0;
    if (d < 1e-5) { const px = o.hx - Math.abs(lx), pz = o.hz - Math.abs(lz); if (px < pz) { nx = lx < 0 ? -1 : 1; nz = 0; pen = px + rad; } else { nx = 0; nz = lz < 0 ? -1 : 1; pen = pz + rad; } }
    else { nx = ex / d; nz = ez / d; pen = rad - d; }
  } else {
    const a = o.a, b = o.b, q = Math.hypot(lx / a, lz / b);
    if (q < 1e-4) { nx = 1; nz = 0; pen = rad + Math.min(a, b); }
    else {
      const L = Math.hypot(lx, lz), sd = L * (1 - 1 / q);   // jarak bertanda ke tepi elips (hampiran)
      if (sd >= rad) return 0;
      const gx = lx / (a * a), gz = lz / (b * b), g = Math.hypot(gx, gz) || 1; nx = gx / g; nz = gz / g; pen = rad - sd;
    }
  }
  out.nx = nx * o.axx + nz * o.azx; out.nz = nx * o.axz + nz * o.azz; return pen;
}
/** Bentuk rintangan: kotak berputar (sumbu x = (ax,az) dunia, sumbu z = tegak lurusnya). */
export const boxObs = (o, hx, hz, ax, az) => Object.assign(o, { k: 1, hx, hz, axx: ax, axz: az, azx: -az, azz: ax, r: Math.hypot(hx, hz), R: Math.hypot(hx, hz) });
export const ellObs = (o, a, b, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return Object.assign(o, { k: 2, a, b, R: Math.max(a, b), axx: c, axz: -s, azx: s, azz: c }); };

export const CH = 128;          // ukuran chunk (m)
const SEGL = 100;               // panjang segmen fitur tepi jalan (lumpur)

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const DIRT = Object.freeze({ type: 'dirt', grip: 0.86, roll: 0.46, mud: 0 });   // jalan tanah
const GRASS = Object.freeze({ type: 'grass', grip: 0.72, roll: 0.9, mud: 0 });
const WATER = Object.freeze({ type: 'water', grip: 0.4, roll: 2.4, mud: 0 });
const ck = (cx, cz) => (cx + 30000) * 60001 + (cz + 30000);

const x_key = (p) => p.x.toFixed(1) + ',' + p.z.toFixed(1);
export class World {
  constructor(seed = 1337) {
    this.seed = seed | 0;
    this.chunks = new Map(); this.blobMap = new Map(); this.felled = new Set(); this.planted = new Map();   // kunci pohon tumbang 'x,z'
    this._obs = [];
    this.road = new RoadPath(this.seed);
    this.rivers = new Rivers(this.seed, this.road, (x, z) => this.lowH(x, z) + this.detail(x, z), (s) => this._roadRaw(s));
    this.bridges = this.rivers.bridges;
    const p = this.road.point(0);
    this.spawn = { x: p.x, z: p.z, heading: p.heading };   // titik awal di jalan, menghadap arah jalan
    this._buildTowers();
  }

  // ------------------------------------------------------------ bentuk tanah
  lowH(x, z) { return (fbm(x * 0.0022, z * 0.0022, this.seed, 2) - 0.5) * 30; }   // hutan landai: tanpa bukit curam & gunung (v3.30)

  /** Bukit besar yang bisa didaki: puncak 33-55 m, jari-jari ~8x tinggi -> kemiringan lereng maks ~20% (jalan terjal, dapat didaki di gigi 1-2). */
  hills(x, z) {
    return 0;
    // eslint-disable-next-line no-unreachable
    const G = 900, ix = Math.floor(x / G), iz = Math.floor(z / G);
    let h = 0;
    for (let a = ix - 1; a <= ix + 1; a++) for (let b = iz - 1; b <= iz + 1; b++) {
      if (hash2(a, b, this.seed + 61) > 0.55) continue;
      const hx = (a + 0.25 + 0.5 * hash2(a, b, this.seed + 62)) * G, hz = (b + 0.25 + 0.5 * hash2(a, b, this.seed + 63)) * G;
      const dx = x - hx, dz = z - hz, d2 = dx * dx + dz * dz;
      const r = 300 + 170 * hash2(a, b, this.seed + 64);
      if (d2 >= r * r) continue;
      const ht = r / (8.6 - 1.6 * hash2(a, b, this.seed + 65));
      h += ht * 0.5 * (1 + Math.cos(Math.PI * Math.sqrt(d2) / r)) * sstep(180, 520, Math.hypot(x, z));   // area awal tetap datar
    }
    return h;
  }

  detail(x, z) { return (fbm(x * 0.012, z * 0.012, this.seed + 5, 3) - 0.5) * 9; }
  mountain(x, z) {
    return 0;
    // eslint-disable-next-line no-unreachable
    const zone = sstep(0.52, 0.72, fbm(x * 0.0009 + 5.5, z * 0.0009 + 2.2, this.seed + 13, 2));
    if (zone <= 0) return 0;
    const far = sstep(250, 650, Math.hypot(x, z));
    if (far <= 0) return 0;
    const ridge = 1 - Math.abs(fbm(x * 0.0035, z * 0.0035, this.seed + 9, 3) * 2 - 1);
    return zone * far * Math.pow(ridge, 2.2) * 125;
  }


  // ------------------------------------------------------------ jalan (satu jalur, arah acak per seed)
  /** Objek bersama {d,h,dx,dz,s,tx,tz,heading,x,z}: jalan terdekat; h (tinggi jalan) valid bila d<30. Jangan disimpan (ditimpa panggilan berikutnya). */
  roadQuery(x, z) {
    const q = this.road.query(x, z);
    q.h = q.d < 60 ? this.roadH(q.s, q.x, q.z) : 0;
    return q;
  }
  /** Tinggi jalan mentah di panjang busur s: medan + tanjakan/turunan acak. */
  _roadRaw(s) { const p = this.road.point(s); return this.lowH(p.x, p.z) + this.road.rampAt(s); }
  /** Tinggi jalan di (x,z) pada busur s: dataran jembatan dibuat rata di sekitar jembatan. */
  roadH(s, x, z) {
    const raw = this.lowH(x, z) + this.road.rampAt(s), b = this.rivers.bridgeNearS(s);
    if (!b) return raw;
    const w = 1 - sstep(b.L / 2, b.L / 2 + 60, Math.abs(s - b.s));
    return raw * (1 - w) + b.h * w;
  }
  /** Kerapatan tajuk pohon di sekitar titik (0..1): dasar bayangan untuk panel surya. Sama dengan kerapatan penanaman pohon; nol di badan jalan. */
  canopyAt(x, z) {
    const d = this.roadDist(x, z), f = fbm(x * 0.006 + 7, z * 0.006 - 3, this.seed + 41, 3);
    let dens = 0.34 + sstep(0.4, 0.6, f) * 0.5; dens *= sstep(ROAD_HALF + 3.4, ROAD_HALF + 12, d);
    return Math.min(1, dens * 1.15);
  }
  roadDist(x, z) { return this.road.query(x, z).d; }
  /** Titik jalan terdekat dari (x,z) (objek baru). */
  nearestRoadPoint(x, z) { const s = this.road.query(x, z).s; return this.road.point(s); }

  // ------------------------------------------------------------ tower seluler (1 tiap 4-6 km sepanjang jalan, melenceng <=1 km dari jalan, jangkauan 2-4 km)
  _buildTowers() {
    this.towers = [];
    for (let i = -12; i < 12; i++) {
      const s = (i + 0.5) * 5000 + (hash2(i, 9, this.seed + 71) - 0.5) * 1000, P = this.road.point(s), off = (hash2(i, 9, this.seed + 72) - 0.5) * 2000;
      const x = P.x - P.tz * off, z = P.z + P.tx * off;
      this.towers.push({ id: String(i), x, z, r: 2000 + hash2(i, 9, this.seed + 73) * 2000, h: 38 });
    }
  }

  // ------------------------------------------------------------ lumpur (di jalan & tepi jalan)
  blob(seg) {
    let b = this.blobMap.get(seg);
    if (b !== undefined) return b;
    b = null;
    const s = this.seed + 51;
    if (hash2(seg, 1, s) < 0.2) {
      const t = hash2(seg, 2, s), r = 7 + hash2(seg, 3, s) * 6;
      const on = hash2(seg, 4, s) < 0.4;
      const side = hash2(seg, 5, s) < 0.5 ? -1 : 1, off = on ? 0 : side * (9 + hash2(seg, 6, s) * 18);
      const P = this.road.point((seg + t) * SEGL);
      const x = P.x - P.tz * off, z = P.z + P.tx * off;
      if (Math.hypot(x - this.spawn.x, z - this.spawn.z) > 45) b = { x, z, r, seg, onRoad: on };
    }
    this.blobMap.set(seg, b);
    return b;
  }

  _blobs(x, z, margin, cb) {
    const q = this.road.query(x, z); if (q.d > 52 + margin) return;
    const s0 = Math.floor(q.s / SEGL);
    for (let s = s0 - 1; s <= s0 + 1; s++) { const b = this.blob(s); if (b) cb(b); }
  }

  mudAt(x, z) {
    let best = 0;
    this._blobs(x, z, 0, (b) => {
      const d = Math.hypot(x - b.x, z - b.z);
      if (d < b.r) { const v = 1 - sstep(b.r * 0.5, b.r, d); if (v > best) best = v; }
    });
    return best;
  }

  inMud(x, z, extra = 0) {
    let hit = false;
    this._blobs(x, z, extra, (b) => { if (Math.hypot(x - b.x, z - b.z) < b.r + extra) hit = true; });
    return hit;
  }

  /** Semua blob lumpur yang pusatnya di dalam persegi (untuk chunk). */
  blobsIn(x0, z0, x1, z1) {
    const out = [], seen = new Set();
    for (const i of this.road.samplesIn(x0 - 60, z0 - 60, x1 + 60, z1 + 60)) {
      const seg = Math.floor(this.road.sOf(i) / SEGL);
      if (seen.has(seg)) continue; seen.add(seg);
      for (let sg = seg - 1; sg <= seg + 1; sg++) { if (seen.has('b' + sg)) continue; seen.add('b' + sg); const b = this.blob(sg); if (b && b.x >= x0 && b.x < x1 && b.z >= z0 && b.z < z1) out.push(b); }
    }
    return out;
  }

  // ------------------------------------------------------------ tinggi & permukaan
  /** Tinggi permukaan air sungai di (x,z) bila ada air (dasar lebih rendah dari air), selain itu null. */
  waterAt(x, z) {
    const r = this.rivers.query(x, z);
    if (r.d > r.w + RIVER.WATER_EDGE + 0.3) return null;
    const y = r.y;
    return this.height(x, z) < y - 0.08 ? y : null;
  }
  /** Jarak ke tepi air terdekat (<0 di dalam sungai); 99 bila jauh. */
  riverEdge(x, z) { const r = this.rivers.query(x, z); return r.d >= 99 ? 99 : r.d - r.w; }

  /** Tinggi tanah + lantai rata di bawah rumah (pad) agar rumah bisa dimasuki tanpa tangga. */
  height(x, z) {
    let h = this.heightBase(x, z);
    const ho = this.houseOf(Math.floor(x / CH), Math.floor(z / CH));
    if (ho) {
      const dx = x - ho.x, dz = z - ho.z, lx = dx * ho.tx + dz * ho.tz, lz = dx * ho.ux + dz * ho.uz;
      const ex = Math.max(0, Math.abs(lx) - ho.w / 2 - 1.0), ez = Math.max(0, Math.abs(lz) - ho.d / 2 - 1.6), dd = Math.hypot(ex, ez);
      if (dd < 3.5) { const m = 1 - sstep(0, 3.5, dd); h = h * (1 - m) + ho.y * m; }
    }
    return h;
  }
  /** Tinggi tanah alami (tanpa pad rumah). */
  heightBase(x, z) {
    const q = this.roadQuery(x, z), d = q.d, rh = q.h;
    if (d < RIVER.CLEAR_HALF + 0.5) { const b = this.rivers.bridgeAtS(q.s); if (b) return b.h; }   // dek jembatan rata
    let h = this.lowH(x, z) + this.detail(x, z);
    const mt = this.mountain(x, z);
    if (mt > 0) h += mt * sstep(30, 100, d);
    if (d < 56) { const m = 1 - sstep(8, 56, d); h = h * (1 - m) + rh * m; }
    const mud = this.mudAt(x, z);
    if (mud > 0) h -= 0.3 * mud;
    const rv = this.rivers.query(x, z);
    if (rv.d < rv.w + RIVER.BANK + 8) {
      if (rv.d < rv.w) { const t = rv.d / rv.w; h = rv.y - RIVER.EDGE_DEPTH - RIVER.DEPTH * (1 - t * t); }
      else {
        const dd = rv.d - rv.w, t = sstep(0, RIVER.BANK, dd), WE = RIVER.WATER_EDGE;
        const bankH = rv.y - RIVER.EDGE_DEPTH + Math.min(dd, WE) * (RIVER.EDGE_DEPTH / WE) + Math.max(0, dd - WE) * 0.16;   // lereng tepi: naik sampai permukaan air di WATER_EDGE
        h = bankH * (1 - t) + h * t;
        // tanah pembatas tidak boleh lebih rendah dari lereng tepi (air tidak pernah lebih tinggi dari tanah di sekitarnya); pengangkatan memudar mulus ke medan alami
        const f = 1 - sstep(WE + 0.8, RIVER.BANK + 8, dd), lift = bankH - h; if (lift > 0) h += lift * f;
      }
    }
    return h;
  }

  normal(x, z, out = { x: 0, y: 1, z: 0 }) {
    const e = 1.0;
    const dx = this.height(x + e, z) - this.height(x - e, z);
    const dz = this.height(x, z + e) - this.height(x, z - e);
    const l = Math.hypot(dx, 2 * e, dz);
    out.x = -dx / l; out.y = (2 * e) / l; out.z = -dz / l;
    return out;
  }

  surface(x, z) {
    const mud = this.mudAt(x, z);
    if (mud > 0.06) return { type: 'mud', grip: 1 - 0.74 * mud, roll: 0.8 + 3.7 * mud, mud };
    { const wl = this.waterAt(x, z); if (wl !== null && wl - this.height(x, z) > 0.3) return WATER; }
    const q = this.road.query(x, z), d = q.d;
    if (d < RIVER.CLEAR_HALF + 0.4 && this.rivers.bridgeAtS(q.s)) return DIRT;   // dek jembatan
    return d < ROAD_HALF + 0.4 ? DIRT : GRASS;
  }


  // ------------------------------------------------------------ rumah (jarak acak dari jalan, isi loot acak)
  /** Rumah milik chunk (cx,cz) atau null. Murni deterministik dari seed (tidak bergantung pohon), jadi chunk tetangga bisa menyingkirkan pohon di sekitarnya. */
  houseOf(cx, cz) {
    const key = ck(cx, cz), hc = this._hc || (this._hc = new Map());
    if (hc.has(key)) return hc.get(key);
    let h = null; hc.set(key, null);                     // penjaga: height() di dalam perhitungan ini tidak memakai pad rumah yang sedang dibuat
    const r = (k) => hash2(cx, cz, this.seed + 900 + k);
    let x = cx * CH + 16 + r(1) * (CH - 32), z = cz * CH + 16 + r(2) * (CH - 32), d = this.roadDist(x, z);
    const side = d < 130 && r(7) < 0.85;                        // sebagian rumah di pinggir jalan, sisanya acak di hutan
    if (r(0) < (d < 130 ? 0.6 : 0.14)) {
      if (side) {                                              // geser ke pinggir jalan (±15-22 m dari sumbu jalan)
        const P = this.nearestRoadPoint(x, z), dx = x - P.x, dz = z - P.z, l = Math.hypot(dx, dz) || 1, dd = ROAD_HALF + 11 + r(8) * 7;
        x = P.x + dx / l * dd; z = P.z + dz / l * dd; d = this.roadDist(x, z);
        if (x < cx * CH + 12 || x > cx * CH + CH - 12 || z < cz * CH + 12 || z > cz * CH + CH - 12) d = 0;   // keluar chunk: batal
      }
      if ((side ? d > 12 : d > 24) && d < 320 && this.riverEdge(x, z) > 9 && this.waterAt(x, z) === null && !this.inMud(x, z, 6)) {
        const w = 7 + r(3) * 3.5, dp = 6 + r(4) * 2.5, y0 = this.heightBase(x, z);
        let lo = y0, hi = y0, sum = y0;
        for (const [ox, oz] of [[w / 2, dp / 2], [-w / 2, dp / 2], [w / 2, -dp / 2], [-w / 2, -dp / 2]]) { const q = this.heightBase(x + ox, z + oz); lo = Math.min(lo, q); hi = Math.max(hi, q); sum += q; }
        if (hi - lo < 1.8 && y0 < 40) {
          const P = this.nearestRoadPoint(x, z), dx = P.x - x, dz = P.z - z, l = Math.hypot(dx, dz) || 1;
          const ux = dx / l, uz = dz / l;                      // pintu menghadap jalan terdekat
          h = { id: cx + '_' + cz, x, z, y: sum / 5 + 0.05, w, d: dp, ux, uz, tx: uz, tz: -ux, yaw: Math.atan2(ux, uz), roof: Math.floor(r(5) * 4), wall: Math.floor(r(6) * 5), dist: d,
                door: { x: x + ux * (dp / 2 + 1.1), z: z + uz * (dp / 2 + 1.1) } };
        }
      }
    }
    hc.set(key, h); return h;
  }
  /** Penghalang tabrakan rumah: dinding (celah pintu) + furnitur padat. Di-cache per rumah. */
  houseSolids(h) {
    if (h._solids) return h._solids;
    const out = [], L = houseLayout(h.w, h.d), add = (b, hx, hz) => { const p = houseWorld(h, b.x, b.z, 0); out.push(boxObs({ x: p.x, z: p.z, y: h.y, type: 'building', anchor: false, ah: 1 }, hx, hz, h.tx, h.tz)); };
    for (const b of houseWalls(h.w, h.d)) add(b, b.sx / 2, b.sz / 2);
    for (const f of L.furn) if (f.solid) add(f, f.sx / 2, f.sz / 2);
    return (h._solids = out);
  }
  /** Titik (x,z) berada di bawah atap rumah? (bagi hujan/surya) */
  roofed(x, z) {
    const ho = this.houseOf(Math.floor(x / CH), Math.floor(z / CH)); if (!ho) return false;
    const dx = x - ho.x, dz = z - ho.z, lx = dx * ho.tx + dz * ho.tz, lz = dx * ho.ux + dz * ho.uz;
    return Math.abs(lx) < ho.w / 2 && Math.abs(lz) < ho.d / 2;
  }
  /** Rumah di chunk (cx,cz) dan 8 tetangganya. */
  housesAround(cx, cz) { const out = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const h = this.houseOf(cx + a, cz + b); if (h) out.push(h); } return out; }
  /** Rumah dalam radius r dari (x,z). */
  housesNear(x, z, r) {
    const out = [], a0 = Math.floor((x - r) / CH), a1 = Math.floor((x + r) / CH), b0 = Math.floor((z - r) / CH), b1 = Math.floor((z + r) / CH);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const h = this.houseOf(a, b); if (h && Math.hypot(h.x - x, h.z - z) <= r) out.push(h); }
    return out;
  }
  /** Rumah yang pintunya dalam jarak r dari (x,z) atau null. */
  houseDoorNear(x, z, r) {
    let best = null, bd = r;
    for (const h of this.housesNear(x, z, r + 12)) { const d = Math.hypot(h.door.x - x, h.door.z - z); if (d < bd) { bd = d; best = h; } }
    return best;
  }

  // ------------------------------------------------------------ chunk & rintangan
  nearHouse(x, z, r) { const hs = this.housesAround(Math.floor(x / CH), Math.floor(z / CH)); for (let i = 0; i < hs.length; i++) if (Math.hypot(x - hs[i].x, z - hs[i].z) < r) return true; return false; }
  /** Tahap tumbuh pohon tanam: bibit 10%; 15 dtk 25%, 30 dtk 50%, 45 dtk 75%, 60 dtk 100% tinggi dewasa. */
  plantFrac(p) { const a = (Date.now() - p.ts) / 1000; return a < 15 ? 0.1 : a < 30 ? 0.25 : a < 45 ? 0.5 : a < 60 ? 0.75 : 1; }
  mkPlanted(p) {
    const k = p.kind, fr = this.plantFrac(p), th = p.th * fr, tt = p.tone, tr0 = k === 0 ? 0.55 : k === 2 ? 0.42 : 0.6, tH = k === 0 ? 9.6 : k === 2 ? 9.53 : 9.13;
    return { x: p.x, z: p.z, y: this.height(p.x, p.z), r: Math.max(0.2, tr0 * (th / tH) * (0.9 + tt * 0.2) * 0.85), h: th, kind: k, tone: tt, type: 'tree', anchor: true, ah: 1.1, pl: p, young: fr < 1 };
  }
  /** Tanam pohon baru (p = {x,z,kind,th,tone,ts}). false bila kunci sudah ada. */
  plantTree(p) {
    const key = x_key(p); if (this.planted.has(key)) return false; this.planted.set(key, p);
    const c = this.chunks.get(ck(Math.floor(p.x / CH), Math.floor(p.z / CH))); if (c) { const t = this.mkPlanted(p); c.trees.push(t); c.obs.push(t); }
    return true;
  }
  /** Perbarui ukuran pohon tanam sesuai umurnya. true bila ada yang berubah (mesh perlu dibangun ulang). */
  growPlanted() {
    let ch = false;
    for (const c of this.chunks.values()) for (const t of c.trees) if (t.pl) { const fr = this.plantFrac(t.pl), h = t.pl.th * fr; if (Math.abs(h - t.h) > 0.01) { const k = t.kind, tr0 = k === 0 ? 0.55 : k === 2 ? 0.42 : 0.6, tH = k === 0 ? 9.6 : k === 2 ? 9.53 : 9.13; t.h = h; t.r = Math.max(0.2, tr0 * (h / tH) * (0.9 + t.tone * 0.2) * 0.85); t.young = fr < 1; ch = true; } }
    return ch;
  }
  chunk(cx, cz) {
    const key = ck(cx, cz);
    let c = this.chunks.get(key);
    if (!c) { c = this._gen(cx, cz); this.chunks.set(key, c); }
    return c;
  }

  prune(cx, cz, R) {
    for (const [key, c] of this.chunks) if (Math.abs(c.cx - cx) > R || Math.abs(c.cz - cz) > R) this.chunks.delete(key);
  }

  _gen(cx, cz) {
    const x0 = cx * CH, z0 = cz * CH, x1 = x0 + CH, z1 = z0 + CH;
    const rnd = mulberry32((Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ Math.imul(this.seed, 83492791)) | 0);
    const c = { cx, cz, x0, z0, trees: [], rocks: [], bushes: [], posts: [], mud: [], towers: [], houses: [], obs: [] };
    const add = (list, o) => { o.y = this.height(o.x, o.z); list.push(o); c.obs.push(o); return o; };
    const hs = this.housesAround(cx, cz), nearH = (x, z) => { for (let i = 0; i < hs.length; i++) if (Math.hypot(x - hs[i].x, z - hs[i].z) < 13) return true; return false; };
    const clear = (x, z) => !this.inMud(x, z, 3) && this.riverEdge(x, z) > 3.5 && !nearH(x, z);

    // pohon: hutan lebat bergerombol (kerapatan dari noise), merapat sampai tepi jalan, menipis di ketinggian
    const TC = 6;
    for (let i = 0; i < CH / TC; i++) for (let j = 0; j < CH / TC; j++) {
      const x = x0 + (i + 0.15 + 0.7 * rnd()) * TC, z = z0 + (j + 0.15 + 0.7 * rnd()) * TC, r1 = rnd(), r2 = rnd(), r3 = rnd();
      const d = this.roadDist(x, z);
      if (d < ROAD_HALF + 3.4) continue;
      const f = fbm(x * 0.006 + 7, z * 0.006 - 3, this.seed + 41, 3);
      let dens = 0.34 + sstep(0.4, 0.6, f) * 0.5;
      dens *= sstep(ROAD_HALF + 3.4, ROAD_HALF + 12, d);
      if (r1 > dens) continue;
      const h = this.height(x, z);
      if (h > 46 || r2 > 1 - sstep(30, 46, h)) continue;
      if (!clear(x, z)) continue;
      const g = Math.abs(this.height(x + 2, z) - h) + Math.abs(this.height(x, z + 2) - h);
      if (g > 2.6) continue;
      const b = fbm(x * 0.004 + 99, z * 0.004 - 17, this.seed + 43, 2);
      let kind;
      if (h > 26) kind = r3 < 0.85 ? 0 : 1;
      else if (b < 0.4) kind = r3 < 0.82 ? 0 : r3 < 0.92 ? 2 : 1;
      else if (b < 0.62) kind = r3 < 0.35 ? 0 : r3 < 0.7 ? 1 : 2;
      else kind = r3 < 0.12 ? 0 : r3 < 0.6 ? 1 : 2;
      const th = 6 + rnd() * 7, tt = rnd(); if (kind === 1 && tt < 0.18) kind = 3;   // pohon apel (daun lebar berbuah)
      const tr0 = kind === 0 ? 0.55 : kind === 2 ? 0.42 : 0.6, tH = kind === 0 ? 9.6 : kind === 2 ? 9.53 : 9.13;
      const t = { x, z, y: h, r: Math.max(0.25, tr0 * (th / tH) * (0.9 + tt * 0.2) * 0.85), h: th, kind, tone: tt, type: 'tree', anchor: true, ah: 1.1 };
      if (this.felled.size && this.felled.has(x.toFixed(1) + ',' + z.toFixed(1))) t.cut = true;
      c.trees.push(t); c.obs.push(t);
    }
    for (const p of this.planted.values()) if (p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1) { const t = this.mkPlanted(p); if (this.felled.has(x_key(p))) t.cut = true; c.trees.push(t); c.obs.push(t); }   // pohon hasil tanam pemain

    // batu: bongkahan tunggal + kelompok di zona berbatu
    const RC = 22;
    for (let i = 0; i < CH / RC; i++) for (let j = 0; j < CH / RC; j++) {
      const x = x0 + (i + rnd()) * RC, z = z0 + (j + rnd()) * RC, p = rnd();
      const d = this.roadDist(x, z);
      if (d < ROAD_HALF + 3) continue;
      const zone = sstep(0.55, 0.72, fbm(x * 0.005 + 3, z * 0.005 + 8, this.seed + 47, 2));
      if (p > 0.07 + zone * 0.55) continue;
      if (!clear(x, z)) continue;
      const n = zone > 0.3 ? 1 + Math.floor(rnd() * 3) : 1;
      for (let q = 0; q < n; q++) {
        const rx = x + (q ? (rnd() - 0.5) * 7 : 0), rz = z + (q ? (rnd() - 0.5) * 7 : 0);
        if (q && (this.roadDist(rx, rz) < ROAD_HALF + 3 || !clear(rx, rz))) continue;
        const rad = (0.7 + rnd() * rnd() * 3.0) * (1 + zone * 0.7) * (q ? 0.6 : 1);
        { const sx = rad * (0.9 + rnd() * 0.5), sy = rad * (0.6 + rnd() * 0.5), sz = rad * (0.9 + rnd() * 0.5), rot = rnd() * 6.28;
          add(c.rocks, ellObs({ x: rx, z: rz, r: (sx + sz) * 0.45, sx, sy, sz, rot, tone: rnd(), type: 'rock', anchor: rad >= 1.2, ah: rad * 0.8 }, sx * 0.92, sz * 0.92, rot)); }
      }
    }

    // semak (hiasan)
    const BC = 9;
    for (let i = 0; i < CH / BC; i++) for (let j = 0; j < CH / BC; j++) {
      const x = x0 + (i + rnd()) * BC, z = z0 + (j + rnd()) * BC, p = rnd(), t = rnd(), s = 0.6 + rnd() * 0.9;
      const d = this.roadDist(x, z);
      if (d < ROAD_HALF + 1.5) continue;
      const f = fbm(x * 0.006 + 7, z * 0.006 - 3, this.seed + 41, 3);
      if (p > 0.14 + sstep(0.38, 0.6, f) * 0.3) continue;
      const h = this.height(x, z);
      if (h > 40 || this.inMud(x, z, 2) || this.riverEdge(x, z) < 3 || nearH(x, z)) continue;
      c.bushes.push({ x, z, y: h, s, t });
    }

    // rumah milik chunk ini + penghalang tubuh rumah (van & pejalan kaki)
    const ho = this.houseOf(cx, cz);
    if (ho) {
      c.houses.push(ho);
      for (const o of this.houseSolids(ho)) c.obs.push(o);
    }

    // lumpur + tonggak tambat di sekitarnya
    for (const b of this.blobsIn(x0, z0, x1, z1)) {
      c.mud.push(b);
      for (let k = 0; k < 2; k++) {
        const a = (k ? 3.1 : 0.6) + b.seg;
        const x = b.x + Math.cos(a) * (b.r + 2), z = b.z + Math.sin(a) * (b.r + 2);
        if (x < x0 || x >= x1 || z < z0 || z >= z1 || this.inMud(x, z, 0.5) || this.roadDist(x, z) < ROAD_HALF + 2) continue;
        add(c.posts, { x, z, r: 0.2, h: 1.7, type: 'post', anchor: true, ah: 0.9 });
      }
    }

    // pagar jembatan: potongan balok 4 m di kedua sisi, lebar bebas 6,14 m (2x lebar van)
    for (const b of this.bridges) {
      if (Math.abs(b.x - (x0 + CH / 2)) > CH / 2 + b.L || Math.abs(b.z - (z0 + CH / 2)) > CH / 2 + b.L) continue;
      for (let u = -b.L / 2 + 2; u < b.L / 2; u += 4) for (const sd of [-1, 1]) {
        const x = b.x + b.tx * u + b.tz * (RIVER.CLEAR_HALF + 0.12) * sd, z = b.z + b.tz * u - b.tx * (RIVER.CLEAR_HALF + 0.12) * sd;
        if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
        c.obs.push(boxObs({ x, z, y: b.h, type: 'rail', anchor: false, ah: 1 }, 2.05, 0.14, b.tx, b.tz));
      }
    }

    // tower seluler (penghalang tiang di dasar)
    for (const t of this.towers) if (t.x >= x0 && t.x < x1 && t.z >= z0 && t.z < z1) { t.y = this.height(t.x, t.z); c.towers.push(t); c.obs.push(boxObs({ x: t.x, z: t.z, y: t.y, type: 'tower', anchor: false, ah: 1 }, 1.15, 1.15, 1, 0)); }

    return c;
  }

  /** Rintangan dalam radius r (array bersama; jangan disimpan). */
  obstaclesNear(x, z, r) {
    const out = this._obs; out.length = 0;
    const a0 = Math.floor((x - r) / CH), a1 = Math.floor((x + r) / CH), b0 = Math.floor((z - r) / CH), b1 = Math.floor((z + r) / CH);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
      const o = this.chunk(a, b).obs;
      for (let i = 0; i < o.length; i++) if (!o[i].hide && !o[i].cut) out.push(o[i]);
    }
    return out;
  }

  nearObs(x, z, r) {
    const list = this.obstaclesNear(x, z, r + 4);
    const out = this._hn || (this._hn = { nx: 0, nz: 0 });
    for (const o of list) if (hitObs(o, x, z, r, out) > 0) return true;
    return false;
  }
}
