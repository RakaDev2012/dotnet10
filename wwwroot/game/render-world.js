// render-world.js - mesh dunia tak terbatas: chunk medan, jalan, lumpur, rumah + kumpulan instance pohon/batu/semak/tiang.
import { canvasTexture, pixelTexture, lowResTexture, clamp, smooth } from './util3d.js';
import { applySnow } from './snow.js';
import { buildHouse } from './render-house.js';
import { mulberry32, hash2 } from './noise.js';
import { terrainData } from './terrain-gen.js';
import { CH, ROAD_HALF } from './terrain.js';
import { RIVER } from './river.js';
import { matrix } from './util3d.js';
import { LOD } from './config.js';
import { APPLE_SLOTS, appleSlotWorld } from './life.js';
import { pineGeometry, broadGeometry, birchGeometry, appleGeometry, rockGeometry, bushGeometry, postGeometry, towerGeometry } from './world-models.js';

const BLK = 4;   // ukuran blok medan jauh (chunk)
const POOL = { pine: 6500, broad: 6500, birch: 5000, apple: 2500, rock: 2600, bush: 16000, post: 400 };

export class WorldRenderer {
  constructor(THREE, world, q, scene) {
    this.THREE = THREE; this.world = world; this.q = q; this.scene = scene;
    this.F = q.far || 16; this.seg = q.seg || 20;
    this.group = new THREE.Group(); scene.add(this.group);
    this.loaded = new Map(); this.blocks = new Map(); this.dirty = true;
    this._m = new THREE.Matrix4(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._c = new THREE.Color();
    this.makeMaterials();
    this.makePools();
    this.cx = 1e9; this.cz = 1e9;
  }

  // ---------------------------------------------------------------- bahan & geometri bersama
  makeMaterials() {
    const THREE = this.THREE;
    const tex = pixelTexture(THREE, 64, 64, (ctx, w, h) => {
      const img = ctx.createImageData(w, h), r = mulberry32(5);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const v = 190 + Math.floor(r() * 66);
        const k = (y * w + x) * 4; img.data[k] = v; img.data[k + 1] = v; img.data[k + 2] = v; img.data[k + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    this.terrainMat = applySnow(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.85, metalness: 0 }));

    // jalan tanah: dua jejak roda, jalur tengah berumput tipis, tepi memudar (alfa) ke tanah hutan
    const rt = pixelTexture(THREE, 128, 256, (c, w, h) => {
      c.fillStyle = '#8c6d49'; c.fillRect(0, 0, w, h);
      const r = mulberry32(9);
      for (let i = 0; i < 1400; i++) { const v = 112 + Math.floor(r() * 30); c.fillStyle = 'rgba(' + v + ',' + Math.floor(v * 0.79) + ',' + Math.floor(v * 0.52) + ',0.55)'; c.fillRect(r() * w, r() * h, 2, 2); }
      // jejak roda & jalur rumput: gradasi lembut (tanpa tepi tajam) supaya tidak tampak bergaris-garis saat dilihat miring
      const soft = (x0, x1, col) => { const g = c.createLinearGradient(w * x0, 0, w * x1, 0); g.addColorStop(0, 'rgba(' + col + ',0)'); g.addColorStop(0.5, 'rgba(' + col + ',1)'); g.addColorStop(1, 'rgba(' + col + ',0)'); c.fillStyle = g; c.fillRect(w * x0, 0, w * (x1 - x0), h); };
      soft(0.12, 0.42, '70,50,32'); soft(0.58, 0.88, '70,50,32');
      c.globalAlpha = 0.5; soft(0.36, 0.64, '88,110,56'); c.globalAlpha = 1;
      const img = c.getImageData(0, 0, w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.abs(x / (w - 1) - 0.5) * 2; img.data[(y * w + x) * 4 + 3] = Math.round(255 * (1 - Math.min(1, Math.max(0, (e - 0.6) / 0.4)))); }
      c.putImageData(img, 0, 0);
    });
    rt.wrapS = rt.wrapT = THREE.RepeatWrapping;
    this.terrainMatLow = applySnow(new THREE.MeshStandardMaterial({ vertexColors: true, map: lowResTexture(THREE, tex, LOD.tex), roughness: 0.85, metalness: 0 }));
    const roadMat = (map) => applySnow(new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0.82);
    this.roadMat = roadMat(rt); this.roadMatLow = roadMat(lowResTexture(THREE, rt, LOD.tex));

    // air sungai (riak 64x64 yang bergeser) + kayu jembatan
    const wt = pixelTexture(THREE, 16, 16, (c, w, h) => {
      const r = mulberry32(21); c.fillStyle = '#2f78a8'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { c.fillStyle = r() < 0.5 ? 'rgba(160,215,240,0.45)' : 'rgba(20,70,110,0.35)'; c.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2 + Math.floor(r() * 3), 1); }
    });
    wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(3, 1); this.waterTex = wt;
    this.waterMat = new THREE.MeshStandardMaterial({ map: wt, color: 0xbfe4ff, transparent: true, opacity: 0.78, roughness: 0.12, metalness: 0.15, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const pl = pixelTexture(THREE, 16, 16, (c, w, h) => {
      const r = mulberry32(33); c.fillStyle = '#8a6238'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) { c.fillStyle = 'rgba(40,24,10,0.55)'; c.fillRect(0, y, w, 1); }
      for (let i = 0; i < 50; i++) { const v = 90 + Math.floor(r() * 50); c.fillStyle = 'rgba(' + v + ',' + Math.floor(v * 0.7) + ',' + Math.floor(v * 0.42) + ',0.6)'; c.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 1); }
    });
    pl.wrapS = pl.wrapT = THREE.RepeatWrapping; pl.repeat.set(4, 12);
    this.deckMat = applySnow(new THREE.MeshStandardMaterial({ map: pl, roughness: 0.9 }), 0.85);
    this.railMat = new THREE.MeshStandardMaterial({ color: 0x6d4a28, roughness: 0.9 });
    this.pierMat = new THREE.MeshStandardMaterial({ color: 0x5b5148, roughness: 0.95 });
    const mt = pixelTexture(THREE, 128, 128, (c, w, h) => {
      const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(52,36,22,1)'); gr.addColorStop(0.7, 'rgba(60,42,26,0.95)'); gr.addColorStop(1, 'rgba(60,42,26,0)');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const r = mulberry32(3);
      for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(110,86,60,0.18)'; c.beginPath(); c.arc(w * (0.2 + r() * 0.6), h * (0.2 + r() * 0.6), 2 + r() * 5, 0, 7); c.fill(); }
    });
    this.mudMat = applySnow(new THREE.MeshStandardMaterial({ map: mt, transparent: true, roughness: 0.3, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false }), 0.9);
  }

  makePools() {
    const THREE = this.THREE, M = (x, y, z, sx = 1, sy = 1, sz = 1) => matrix(THREE, x, y, z, 0, 0, 0, sx, sy, sz);
    const mat = applySnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true }));
    this.H = { pine: 9.6, broad: 9.13, birch: 9.53, apple: 9.13 };
    this.mk = (name, geo, m = mat) => { const im = new THREE.InstancedMesh(geo, m, POOL[name]); im.count = 0; im.frustumCulled = false; this.group.add(im); return im; };
    const rm = applySnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    const bm = applySnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
    const vm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    this.fruit = new THREE.InstancedMesh(new THREE.SphereGeometry(0.21, 9, 7), new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0 }), 700); this.fruit.count = 0; this.fruit.frustumCulled = false; this.group.add(this.fruit);
    this.charMap = new Map();   // kunci pohon -> 0..1 tingkat gosong (diisi render-life saat pohon terbakar)
    this.pools = {
      pine: this.mk('pine', pineGeometry(THREE)), broad: this.mk('broad', broadGeometry(THREE)), birch: this.mk('birch', birchGeometry(THREE)), apple: this.mk('apple', appleGeometry(THREE)),
      rock: this.mk('rock', rockGeometry(THREE), rm), bush: this.mk('bush', bushGeometry(THREE), bm),
      post: this.mk('post', postGeometry(THREE), vm),
    };
  }

  /** Buah apel di pohon apel dekat pemain: satu instance per apel; apel yang sudah dipetik (mask bit) tidak digambar. maskOf(key) -> bitmask apel hilang. */
  updateApples(px, pz, maskOf) {
    const f = this.fruit, THREE = this.THREE, m = this._fm || (this._fm = new THREE.Matrix4()), c = this._fc || (this._fc = new THREE.Color()), q = this._fq || (this._fq = new THREE.Quaternion());
    let n = 0; const R2 = 110 * 110, pos = this._fp || (this._fp = new THREE.Vector3()), sc = this._fs || (this._fs = new THREE.Vector3());
    for (const rec of this.loaded.values()) {
      const d = rec.data; if (!d) continue;
      for (const t of d.trees) {
        if (t.kind !== 3 || t.cut || t.hide || t.young) continue; const dx = t.x - px, dz = t.z - pz; if (dx * dx + dz * dz > R2) continue;
        const mask = maskOf(t.x.toFixed(1) + ',' + t.z.toFixed(1)), s = (t.h / 9.13) * 1.1;
        for (let i = 0; i < APPLE_SLOTS && n < 700; i++) {
          if (mask & (1 << i)) continue; const p = appleSlotWorld(t, i);
          pos.set(p[0], p[1], p[2]); sc.set(s, s * 0.92, s); m.compose(pos, q, sc); f.setMatrixAt(n, m);
          c.setHex(i % 3 === 2 ? 0xe2c23a : i % 3 === 1 ? 0xc42a26 : 0xd83a2c); f.setColorAt(n, c); n++;
        }
      }
    }
    f.count = n; f.instanceMatrix.needsUpdate = true; if (f.instanceColor) f.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- chunk
  /** Mesh medan satu persegi (S meter, N x N sel) + rok pinggir. lite = tanpa jalan/lumpur (jauh). */
  /** Mesh medan (sinkron). Perhitungan data ada di terrain-gen.js agar bisa juga dijalankan di Worker. */
  terrainMesh(x0, z0, S, N, drop, lite, low) { return this.meshFrom(terrainData(this.world, x0, z0, S, N, drop, lite), low); }
  meshFrom(d, low) {
    const THREE = this.THREE, tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); tg.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(d.col, 3)); tg.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
    tg.setIndex(new THREE.BufferAttribute(d.idx, 1));
    const tm = new THREE.Mesh(tg, low ? this.terrainMatLow : this.terrainMat); tm.userData.terrain = true; return tm;
  }
  /** Medan lewat Worker bila siap (tanpa menahan frame); selain itu sinkron. cb(mesh) dipanggil setelah mesh masuk scene. */
  terrainFor(rec, x0, z0, S, N, drop, lite, low, async, cb) {
    const tw = this.tw;
    if (async && tw && tw.ready && !tw.dead && tw.busy < 40) {
      tw.job(x0, z0, S, N, drop, lite, (d) => { if (rec.dead) return; const m = this.meshFrom(d, low); this.group.add(m); rec.parts.push(m); if (cb) cb(m); });
    } else { const m = this.terrainMesh(x0, z0, S, N, drop, lite, low); this.group.add(m); rec.parts.push(m); if (cb) cb(m); }
  }

  /** Jembatan kayu: dek lebar bebas 6,14 m (2x lebar van), pagar kedua sisi, tiang penyangga ke dasar sungai. */
  buildBridge(b, add) {
    const THREE = this.THREE, w = this.world, g = new THREE.Group(), HW = RIVER.CLEAR_HALF + 0.4, L = b.L;
    g.position.set(b.x, b.h, b.z); g.rotation.y = b.heading;      // lokal +z = arah jalan
    const box = (sx, sy, sz, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); g.add(m); return m; };
    const deck = box(HW * 2, 0.34, L, 0, -0.07, 0, this.deckMat);
    box(0.3, 0.5, L, HW - 0.1, -0.3, 0, this.railMat); box(0.3, 0.5, L, -HW + 0.1, -0.3, 0, this.railMat);   // balok tepi bawah
    for (const sd of [-1, 1]) {
      const rx = (RIVER.CLEAR_HALF + 0.12) * sd;
      box(0.16, 0.14, L, rx, 1.05, 0, this.railMat); box(0.14, 0.12, L, rx, 0.55, 0, this.railMat);
      for (let u = -L / 2 + 0.2; u <= L / 2 + 0.01; u += 2.4) box(0.2, 1.15, 0.2, rx, 0.52, u, this.railMat);
    }
    // tiang penyangga: sampai dasar sungai
    for (let u = -L / 2 + 3; u <= L / 2 - 2; u += Math.max(5, (L - 6) / 4)) for (const sd of [-1, 1]) {
      const px = b.x + b.tz * (HW - 0.6) * sd + b.tx * u, pz = b.z - b.tx * (HW - 0.6) * sd + b.tz * u, gy = w.height(px + 0, pz + 0);
      const top = b.h - 0.2, bot = Math.min(gy, b.y - 2) - 0.3;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, top - bot, 8), this.pierMat);
      const lx = (HW - 0.6) * sd, lz = u; m.position.set(lx, (top + bot) / 2 - b.h, lz); g.add(m);
    }
    g.traverse((o) => { if (o.geometry) o.geometry.userData.shared = false; });
    add(g);
  }

  buildChunk(cx, cz, tier = 0, async = false) {
    const THREE = this.THREE, w = this.world, near = tier === 0, data = near ? w.chunk(cx, cz) : { mud: [], trees: [], rocks: [], bushes: [], posts: [], obs: [] }, x0 = cx * CH, z0 = cz * CH;
    const rec = { cx, cz, data, parts: [], tier };
    const add = (m) => { this.group.add(m); rec.parts.push(m); return m; };

    // detail medan: dekat = penuh; tengah (<=50% jarak render) = 50%; jauh (>50%) = LOD.detail (25%) + tekstur LOD.tex
    const N = near ? this.seg : tier === 1 ? Math.round(this.seg * 0.5) : Math.max(4, Math.round(this.seg * LOD.detail));
    this.terrainFor(rec, x0, z0, CH, N, near ? 3 : 14, false, tier >= 2, async, (m) => { rec.terrain = m; });
    // tower seluler: terlihat dari jauh (semua tingkat chunk)
    for (const t of w.towers) if (t.x >= x0 && t.x < x0 + CH && t.z >= z0 && t.z < z0 + CH) {
      if (t.y === undefined) t.y = w.height(t.x, t.z);
      const m = new THREE.Mesh(towerKit(THREE), towerMat(THREE)); m.position.set(t.x, t.y, t.z); add(m);
    }
    // ---- sungai: pita air mengikuti poligaris (semua tingkat detail)
    for (const R of w.rivers.list) {
      let lo = -1, hi = -1;
      for (let i = 0; i < R.n; i++) if (R.x[i] >= x0 && R.x[i] < x0 + CH && R.z[i] >= z0 && R.z[i] < z0 + CH) { if (lo < 0) lo = i; hi = i; }
      if (lo < 0) continue;
      lo = Math.max(0, lo - 1); hi = Math.min(R.n - 1, hi + 1);
      const p = [], u = [], ix = [];
      for (let i = lo, n = 0; i <= hi; i++, n++) {
        const a = Math.max(0, i - 1), b = Math.min(R.n - 1, i + 1), dx = R.x[b] - R.x[a], dz = R.z[b] - R.z[a], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
        const half = R.w[i] + RIVER.WATER_EDGE + 0.6;
        for (const sd of [-1, 1]) { p.push(R.x[i] + nx * half * sd, R.y[i], R.z[i] + nz * half * sd); u.push(sd < 0 ? 0 : 1, i * 8 / 6); }
        if (i < hi) { const q0 = n * 2; ix.push(q0, q0 + 1, q0 + 2, q0 + 1, q0 + 3, q0 + 2); }
      }
      if (ix.length) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
        const m = new THREE.Mesh(g, this.waterMat); m.renderOrder = 1; add(m);
      }
    }
    if (!near) return rec;

    // ---- jembatan (pusatnya di chunk ini)
    for (const b of w.bridges) if (b.x >= x0 && b.x < x0 + CH && b.z >= z0 && b.z < z0 + CH) this.buildBridge(b, add);

    // ---- jalan tanah (UV dari panjang busur -> menyambung antar chunk; tiap sampel milik satu chunk saja)
    const R = w.road, mine = (i) => R.px[i] >= x0 && R.px[i] < x0 + CH && R.pz[i] >= z0 && R.pz[i] < z0 + CH;
    const ids = R.samplesIn(x0, z0, x0 + CH, z0 + CH).filter(mine);
    if (ids.length) {
      const lo = Math.max(0, ids[0] - 1), hi = Math.min(R.px.length - 1, ids[ids.length - 1] + 1);
      const p = [], u = [], ix = [], half = ROAD_HALF + 0.5;
      for (let i = lo, n = 0; i <= hi; i++, n++) {
        const h = R.hd[i], nx = -Math.cos(h), nz = Math.sin(h);
        for (const sd of [-1, 1]) { const x = R.px[i] + nx * half * sd, z = R.pz[i] + nz * half * sd; p.push(x, w.height(x, z) + 0.07, z); u.push(sd < 0 ? 0 : 1, R.sOf(i) / 9); }
        if (i < hi) { const q0 = n * 2; ix.push(q0, q0 + 1, q0 + 2, q0 + 1, q0 + 3, q0 + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.setIndex(ix); g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.roadMat); m.userData.road = true; add(m); (rec.roads || (rec.roads = [])).push(m);
    }

    // ---- lumpur
    for (const b of data.mud) {
      const g = new THREE.CircleGeometry(b.r * 1.08, 24); g.rotateX(-Math.PI / 2);
      const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i) + b.x, z = P.getZ(i) + b.z; P.setXYZ(i, x, w.height(x, z) + 0.11, z); }
      g.computeVertexNormals();
      add(new THREE.Mesh(g, this.mudMat));
    }

    // ---- rumah
    for (const hh of data.houses || []) add(buildHouse(THREE, hh));

    return rec;
  }

  /** Blok medan jauh: 4x4 chunk jadi 1 mesh (hemat draw call). */
  buildBlock(bx, bz, async = false) {
    const S = CH * BLK, rec = { bx, bz, parts: [] };
    this.terrainFor(rec, bx * S, bz * S, S, 12, 30, true, true, async);
    return rec;
  }

  removeChunk(rec) {
    rec.dead = true;
    for (const m of rec.parts) {
      this.group.remove(m);
      m.traverse((o) => { if (o.geometry && o.geometry.dispose && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose(); });
    }
  }

  // ---------------------------------------------------------------- kelola chunk di sekitar pemain
  /** Jarak (chunk, Chebyshev) dari chunk (cx,cz) ke blok terdekat. */
  blockDist(bx, bz, cx, cz) {
    const x0 = bx * BLK, z0 = bz * BLK;
    const dx = cx < x0 ? x0 - cx : cx > x0 + BLK - 1 ? cx - (x0 + BLK - 1) : 0, dz = cz < z0 ? z0 - cz : cz > z0 + BLK - 1 ? cz - (z0 + BLK - 1) : 0;
    return Math.max(dx, dz);
  }

  /** Radius zona penuh (collision, detail & tekstur asli) = 50% jarak render di desktop; di HP diperkecil lewat q.nearScale (mis. 0.5 -> 25%). */
  get R() { return Math.max(1, Math.ceil(this.F * LOD.start * (this.q.nearScale || 1))); }

  /** Frustum kamera (dipanggil tiap update). Tanpa kamera / Three tiruan -> semua dianggap terlihat. */
  setCamera(cam) {
    const T = this.THREE;
    if (!cam || !T.Frustum || !T.Box3) { this._fr = null; return; }
    cam.updateMatrixWorld && cam.updateMatrixWorld();
    if (!this._frM) { this._frM = new T.Matrix4(); this._fr = new T.Frustum(); this._bx = new T.Box3(); }
    cam.matrixWorldInverse && this._frM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this._fr.setFromProjectionMatrix(this._frM); this._fr.active = true;
  }
  /** Apakah kotak (x0..x0+w, z0..z0+w) terlihat kamera? (diberi bantalan 25% lebar agar tidak 'pop' saat menoleh) */
  inView(x0, z0, w) {
    const f = this._fr; if (!f || !f.active) return true;
    const pad = w * 0.25, bx = this._bx;
    bx.min.set(x0 - pad, -80, z0 - pad); bx.max.set(x0 + w + pad, 520, z0 + w + pad);
    return f.intersectsBox(bx);
  }

  /** Susunan yang diinginkan. Item: [jarak^2, a, b, tier, terlihat]. tier 0 = dalam 50% jarak render (collision, detail & tekstur penuh);
   *  tier 2 = di luar itu (tanpa collision, detail 25%, tekstur 25%); tier 3 = blok medan jauh. Hanya yang terlihat kamera (atau <=1 chunk dari pemain) dibangun. */
  wanted(cx, cz) {
    const F = this.F, R = this.R, out = [];
    for (let a = -F; a <= F; a++) for (let b = -F; b <= F; b++) {
      const d = Math.max(Math.abs(a), Math.abs(b)), x = cx + a, z = cz + b;
      const vis = d <= 1 || this.inView(x * CH, z * CH, CH);
      if (d <= R) out.push([a * a + b * b, x, z, 0, vis]);
      else if (this.blockDist(Math.floor(x / BLK), Math.floor(z / BLK), cx, cz) <= 8) out.push([a * a + b * b, x, z, 2, vis]);
    }
    for (let bx = Math.floor((cx - F) / BLK); bx <= Math.floor((cx + F) / BLK); bx++) for (let bz = Math.floor((cz - F) / BLK); bz <= Math.floor((cz + F) / BLK); bz++) {
      const d = this.blockDist(bx, bz, cx, cz);
      if (d > 8 && d <= F) { const mx = bx * BLK + 1.5 - cx, mz = bz * BLK + 1.5 - cz; out.push([mx * mx + mz * mz, bx, bz, 3, this.inView(bx * BLK * CH, bz * BLK * CH, BLK * CH)]); }
    }
    out.sort((p, q) => p[0] - q[0]);
    return out;
  }

  /** (dipertahankan untuk kompatibilitas) tingkat tekstur/detail kini ditentukan tier chunk, bukan arah pandang. */
  applyView() {}

  update(px, pz, budgetMs = 5, camera) {
    if (this.waterTex) { const t = performance.now() / 1000; this.waterTex.offset.set((t * 0.03) % 1, (-t * 0.06) % 1); }
    this.setCamera(camera);
    const cx = Math.floor(px / CH), cz = Math.floor(pz / CH), R = this.R, now = performance.now(), HOLD = 2500;
    if (cx !== this._pcx || cz !== this._pcz) { this._pcx = cx; this._pcz = cz; if (this.q.thin) this.dirty = true; }   // kepadatan objek bergantung jarak ke pemain
    let nearChanged = false;
    const wantSet = new Map(), want = [];
    for (const it of this.wanted(cx, cz)) wantSet.set((it[3] === 3 ? 'b' : '') + it[1] + ',' + it[2], it);
    for (const [key, rec] of this.loaded) {
      const it = wantSet.get(key);
      let drop = !it || it[3] !== rec.tier;
      if (!drop) { if (it[4]) rec.hid = 0; else { rec.hid = rec.hid || now; drop = now - rec.hid > HOLD; } }   // tak terlihat > 2,5 dtk -> dilepas
      if (drop) { if (rec.tier === 0) nearChanged = true; this.removeChunk(rec); this.loaded.delete(key); }
    }
    for (const [key, rec] of this.blocks) {
      const it = wantSet.get('b' + key);
      let drop = !it;
      if (!drop) { if (it[4]) rec.hid = 0; else { rec.hid = rec.hid || now; drop = now - rec.hid > HOLD; } }
      if (drop) { this.removeChunk(rec); this.blocks.delete(key); }
    }
    for (const [key, it] of wantSet) {
      if (!it[4]) continue;                                   // tidak terlihat kamera -> tidak dimuat
      if (it[3] === 3) { if (!this.blocks.has(it[1] + ',' + it[2])) want.push(it); } else if (!this.loaded.has(key)) want.push(it);
    }
    want.sort((p, q) => p[0] - q[0]);
    for (const it of want) {
      if (it[3] === 3) this.blocks.set(it[1] + ',' + it[2], this.buildBlock(it[1], it[2], true));
      else { this.loaded.set(it[1] + ',' + it[2], this.buildChunk(it[1], it[2], it[3], true)); if (it[3] === 0) nearChanged = true; }
      if (performance.now() - now > budgetMs) break;
    }
    if (nearChanged) { this.dirty = true; this.world.prune(cx, cz, R + 2); }   // data/collision hanya dalam 50% jarak render (+2 cadangan)
    if (this.dirty) { this.dirty = false; this.rebuildPools(); }
    return want.length;
  }

  /** Daftar yang dimuat saat loading (terdekat dulu). */
  preload(px, pz) { this._fr = null; return this.wanted(Math.floor(px / CH), Math.floor(pz / CH)).filter((it) => it[3] === 3 ? false : Math.max(Math.abs(it[1] - Math.floor(px / CH)), Math.abs(it[2] - Math.floor(pz / CH))) <= 4); }   // awal: hanya sekitar pemain; sisanya mengalir sesuai pandangan kamera
  buildOne(a, b, tier = 0) {
    if (tier === 3) { const k = a + ',' + b; if (!this.blocks.has(k)) this.blocks.set(k, this.buildBlock(a, b)); return; }
    const k = a + ',' + b; if (!this.loaded.has(k)) { this.loaded.set(k, this.buildChunk(a, b, tier)); if (tier === 0) this.dirty = true; }
  }

  // ---------------------------------------------------------------- instance (pohon, batu, ...)
  rebuildPools() {
    const THREE = this.THREE, P = this.pools, cnt = { pine: 0, broad: 0, birch: 0, apple: 0, rock: 0, bush: 0, post: 0 };
    const m = this._m, p = this._p, s = this._s, qn = this._q, col = this._c, up = this._up || (this._up = new THREE.Vector3(0, 1, 0));
    const frac = this.q.treeFrac == null ? 1 : this.q.treeFrac;
    const put = (name, x, y, z, rot, sx, sy, sz, r, g, b) => {
      const i = cnt[name]; if (i >= POOL[name]) return;
      p.set(x, y, z); s.set(sx, sy, sz); qn.setFromAxisAngle(up, rot); m.compose(p, qn, s);
      P[name].setMatrixAt(i, m);
      if (r !== undefined) { col.setRGB(r, g, b); P[name].setColorAt(i, col); }
      cnt[name] = i + 1;
    };
    const cm = this.charMap, thin = this.q.thin, pcx = this._pcx || 0, pcz = this._pcz || 0;
    for (const [ckey, rec] of this.loaded) {
      let tf = 1;
      if (thin) { const ab = ckey.split(','), ring = Math.max(Math.abs(ab[0] - pcx), Math.abs(ab[1] - pcz)); tf = thin[Math.min(ring, thin.length - 1)]; }   // HP: makin jauh makin jarang
      const d = rec.data, fr = (rec.far ? frac * LOD.detail : frac) * tf, kp = (i) => (!rec.far || ((i * 37) % 100) / 100 < LOD.detail) && ((i * 53) % 100) / 100 < tf;   // di zona jauh hanya LOD.detail objek yang digambar
      for (let i = 0; i < d.trees.length; i++) {
        const t = d.trees[i];
        t.hide = fr < 1 && ((i * 37) % 100) / 100 >= fr;
        if (t.hide || t.cut) continue;
        const name = t.kind === 0 ? 'pine' : t.kind === 1 ? 'broad' : t.kind === 3 ? 'apple' : 'birch', sc = t.h / this.H[name], wd = sc * (0.9 + t.tone * 0.2);
        const ch = cm.size ? cm.get(t.x.toFixed(1) + ',' + t.z.toFixed(1)) : 0;
        if (ch) { const bk = 1 - 0.6 * ch; put(name, t.x, t.y - 0.15, t.z, t.x * 7.3 + t.z * 3.1, wd, sc, wd, (0.8 + t.tone * 0.28) * (1 - 0.55 * ch), (0.86 + t.tone * 0.2) * (1 - 0.82 * ch) * bk, (0.8 + t.tone * 0.2) * (1 - 0.85 * ch) * bk); }
        else if (name === 'broad' && t.tone > 0.9) put(name, t.x, t.y - 0.15, t.z, t.x * 7.3 + t.z * 3.1, wd, sc, wd, 1.2, 0.92, 0.45);
        else put(name, t.x, t.y - 0.15, t.z, t.x * 7.3 + t.z * 3.1, wd, sc, wd, 0.8 + t.tone * 0.28, 0.86 + t.tone * 0.2, 0.8 + t.tone * 0.2);
      }
      for (let ri = 0; ri < d.rocks.length; ri++) { if (!kp(ri)) continue; const r = d.rocks[ri]; const v = 0.4 + r.tone * 0.2; put('rock', r.x, r.y + r.sy * 0.25, r.z, r.rot, r.sx, r.sy, r.sz, v + 0.04, v, v - 0.03); }
      for (let bi = 0; bi < d.bushes.length; bi++) {
        if (!kp(bi)) continue; const b = d.bushes[bi];
        if (b.t > 0.92) put('bush', b.x, b.y + b.s * 0.3, b.z, b.t * 60, b.s * 1.3, b.s * 0.8, b.s * 1.3, 0.8, 0.35, 0.45);
        else put('bush', b.x, b.y + b.s * 0.3, b.z, b.t * 60, b.s * 1.3, b.s * 0.8, b.s * 1.3, 0.18 + b.t * 0.14, 0.42 + b.t * 0.18, 0.16);
      }
      for (const o of d.posts) put('post', o.x, o.y, o.z, 0, 1, 1, 1);
    }
    for (const k in cnt) {
      P[k].count = cnt[k];
      P[k].instanceMatrix.needsUpdate = true;
      if (P[k].instanceColor) P[k].instanceColor.needsUpdate = true;
    }
  }
}


let towerG = null, towerM = null;
const towerKit = (THREE) => towerG || (towerG = Object.assign(towerGeometry(THREE), { userData: { shared: true } }));
const towerMat = (THREE) => towerM || (towerM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }));
