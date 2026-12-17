// render-house.js - model rumah prosedural: satu mesh warna-per-titik (1 draw call per rumah). +z lokal = sisi pintu (menghadap jalan).
import { applySnow } from './snow.js';
import { houseLayout, WALL_T, WALL_H, DOOR_W } from './houses.js';

const WALL = [0xe8dcc3, 0xcfd8dc, 0xd9b99b, 0xb8c9a3, 0xe6c9c9];
const ROOF = [0x8a3b2e, 0x4e5a66, 0x6b4a32, 0x2f4a3a];
let MAT = null;

class MB {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  quad(a, b, c, d, nrm, col) {
    const k = this.p.length / 3; for (const v of [a, b, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(col[0], col[1], col[2]); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  tri(a, b, c, nrm, col) { const k = this.p.length / 3; for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(col[0], col[1], col[2]); } this.i.push(k, k + 1, k + 2); }
  box(cx, cy, cz, w, h, d, col) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col);   // alas (terlihat dari bawah mis. langit-langit)
  }
  /** Atap pelana memanjang sumbu x: dasar y0, puncak y1. */
  gable(cx, y0, cz, w, d, rise, col, gcol) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, ym = y0 + rise, o = 0.45, l = Math.hypot(rise, d / 2 + o), ny = (d / 2 + o) / l, nz = rise / l;
    const dk = [col[0] * 0.62, col[1] * 0.62, col[2] * 0.62], gk = [gcol[0] * 0.8, gcol[1] * 0.8, gcol[2] * 0.8];
    // sisi atas (terlihat dari luar) + sisi bawah/dalam (terlihat dari bawah talang & dari dalam loteng) agar atap tak pernah "hilang" dari sudut mana pun
    this.quad([x0 - o, y0, z1 + o], [x1 + o, y0, z1 + o], [x1 + o, ym, cz], [x0 - o, ym, cz], [0, ny, nz], col);
    this.quad([x0 - o, ym, cz], [x1 + o, ym, cz], [x1 + o, y0, z1 + o], [x0 - o, y0, z1 + o], [0, -ny, -nz], dk);
    this.quad([x1 + o, y0, z0 - o], [x0 - o, y0, z0 - o], [x0 - o, ym, cz], [x1 + o, ym, cz], [0, ny, -nz], col);
    this.quad([x1 + o, ym, cz], [x0 - o, ym, cz], [x0 - o, y0, z0 - o], [x1 + o, y0, z0 - o], [0, -ny, nz], dk);
    // dinding ujung (segitiga pelana): urutan titik berlawanan arah jarum jam dilihat dari luar
    this.tri([x1, y0, z0], [x1, ym, cz], [x1, y0, z1], [1, 0, 0], gcol); this.tri([x1, y0, z1], [x1, ym, cz], [x1, y0, z0], [-1, 0, 0], gk);
    this.tri([x0, y0, z1], [x0, ym, cz], [x0, y0, z0], [-1, 0, 0], gcol); this.tri([x0, y0, z0], [x0, ym, cz], [x0, y0, z1], [1, 0, 0], gk);
  }
}
const rgb = (hex, k = 1) => [((hex >> 16) & 255) / 255 * k, ((hex >> 8) & 255) / 255 * k, (hex & 255) / 255 * k];

export function buildHouse(THREE, h) {
  if (!MAT) MAT = applySnow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true }));
  const b = new MB(), wc = WALL[h.wall % WALL.length], rc = ROOF[h.roof % ROOF.length], W = h.w, D = h.d, H = WALL_H, T = WALL_T;
  const trim = rgb(0xf4efe4), wood = rgb(0x6b4a32), wallCol = rgb(wc), inner = rgb(0xf1ead9), glass = rgb(0xa9dcf2);
  const L = houseLayout(W, D);

  // lantai kayu + beranda
  b.box(0, 0.01, 0, W, 0.04, D, rgb(0xa8845a));
  for (let k = -Math.floor(W / 2); k <= Math.floor(W / 2); k++) b.box(k, 0.035, 0, 0.03, 0.01, D - T, rgb(0x8d6c47));
  b.box(0, 0.0, D / 2 + 0.7, 2.6, 0.08, 1.4, rgb(0x9a958c));                       // beranda batu
  b.box(0, 0.12, D / 2 + 1.55, 1.8, 0.06, 0.5, rgb(0x8d8a84));                     // undakan

  // dinding berlubang: potong per segmen dengan bukaan (jendela / pintu)
  // wallRun: dinding sepanjang sumbu lokal; cx,cz pusat, len, axis 'x' (membentang di x) atau 'z'; opens = [{c, w, y0, y1}] posisi c relatif pusat dinding
  const wallRun = (cx, cz, len, axis, opens, outerSign) => {
    const seg = (a0, a1, y0, y1) => {
      if (a1 - a0 < 0.01 || y1 - y0 < 0.01) return;
      const m = (a0 + a1) / 2, l = a1 - a0, ym = (y0 + y1) / 2;
      if (axis === 'x') b.box(cx + m, ym, cz, l, y1 - y0, T, wallCol); else b.box(cx, ym, cz + m, T, y1 - y0, l, wallCol);
    };
    const os = opens.slice().sort((p, q) => p.c - q.c); let a = -len / 2;
    for (const o of os) { seg(a, o.c - o.w / 2, 0.04, H); seg(o.c - o.w / 2, o.c + o.w / 2, 0.04, o.y0); seg(o.c - o.w / 2, o.c + o.w / 2, o.y1, H); a = o.c + o.w / 2; }
    seg(a, len / 2, 0.04, H);
    for (const o of os) {                                                           // kaca + bingkai
      if (o.y0 <= 0.05) continue;
      const m = o.c, ym = (o.y0 + o.y1) / 2, gh = o.y1 - o.y0;
      if (axis === 'x') { b.box(cx + m, ym, cz, o.w - 0.1, gh - 0.1, 0.04, glass); b.box(cx + m, ym, cz + outerSign * (T / 2 + 0.02), o.w + 0.16, 0.08, 0.06, trim); b.box(cx + m, o.y0 - 0.02, cz + outerSign * (T / 2 + 0.05), o.w + 0.24, 0.05, 0.14, trim); b.box(cx + m, ym, cz + outerSign * (T / 2 + 0.02), 0.06, gh, 0.06, trim); }
      else { b.box(cx, ym, cz + m, 0.04, gh - 0.1, o.w - 0.1, glass); b.box(cx + outerSign * (T / 2 + 0.02), ym, cz + m, 0.06, 0.08, o.w + 0.16, trim); b.box(cx + outerSign * (T / 2 + 0.05), o.y0 - 0.02, cz + m, 0.14, 0.05, o.w + 0.24, trim); b.box(cx + outerSign * (T / 2 + 0.02), ym, cz + m, 0.06, gh, 0.06, trim); }
    }
  };
  const win = (c) => ({ c, w: 1.3, y0: 1.0, y1: 2.1 });
  wallRun(0, -D / 2, W, 'x', [win(-W * 0.25), win(W * 0.25)], -1);                   // belakang
  wallRun(-W / 2, 0, D, 'z', [win(-D * 0.2), win(D * 0.22)], -1);                    // kiri
  wallRun(W / 2, 0, D, 'z', [win(-D * 0.2), win(D * 0.22)], 1);                      // kanan
  // depan: pintu di tengah + jendela di kedua sisi
  wallRun(0, D / 2, W, 'x', [{ c: 0, w: DOOR_W, y0: 0.04, y1: 2.1 }, win(-W * 0.3), win(W * 0.3)], 1);
  b.box(0, 2.1 + 0.07, D / 2, DOOR_W + 0.3, 0.14, T + 0.08, trim);                  // kusen atas pintu
  for (const sx of [-1, 1]) b.box(sx * (DOOR_W / 2 + 0.06), 1.05, D / 2, 0.12, 2.1, T + 0.08, trim);   // kusen samping
  b.box(-DOOR_W / 2 + 0.04, 1.02, D / 2 - T / 2 - 0.5, 0.06, 2.04, 1.0, rgb(0x5a3a22));   // daun pintu terbuka (ke dalam)
  b.box(-DOOR_W / 2 + 0.09, 1.0, D / 2 - T / 2 - 0.85, 0.05, 0.08, 0.08, rgb(0xd9b34a));  // gagang
  // sudut / plint
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (W / 2), H / 2, sz * (D / 2), T + 0.1, H, T + 0.1, rgb(wc, 0.86));
  b.box(0, 0.08, D / 2 + 0.02, W + 0.1, 0.16, 0.04, rgb(0x8d8a84));

  // langit-langit + atap pelana + cerobong
  b.box(0, H + 0.08, 0, W + 0.1, 0.16, D + 0.1, inner);
  b.gable(0, H + 0.16, 0, W, D, 2.0, rgb(rc), rgb(wc, 0.92));
  b.box(W * 0.28, H + 2.0, -D * 0.18, 0.7, 2.0, 0.7, rgb(0x7a6a5e));
  b.box(W * 0.28, H + 3.05, -D * 0.18, 0.9, 0.12, 0.9, rgb(0x5f5249));

  // ---- detail luar: kanopi beranda bertiang, lentera, bangku, pot bunga, tumpukan kayu bakar, kotak surat, pagar, fondasi batu, talang & lis atap
  const rcol = rgb(rc), dk = rgb(0x4a3322), stone = rgb(0x8d8a84);
  b.box(0, 0.14, 0, W + 0.12, 0.28, D + 0.12, stone);                                        // fondasi batu
  for (let k = -Math.floor(W / 1.2); k <= Math.floor(W / 1.2); k++) b.box(k * 0.6, 0.14, D / 2 + 0.07, 0.5, 0.2, 0.03, rgb(0x777570));
  const pz = D / 2 + 1.35;
  for (const sx of [-1.25, 1.25]) b.box(sx, 1.2, pz, 0.14, 2.4, 0.14, wood);                 // tiang beranda
  b.box(0, 2.45, pz - 0.1, 3.0, 0.12, 1.5, dk); b.box(0, 2.58, pz - 0.1, 3.2, 0.1, 1.7, rcol); b.box(0, 2.66, pz - 0.1, 2.9, 0.06, 1.4, rcol);   // kanopi
  b.box(0, 2.1, D / 2 + 0.05, 0.05, 0.5, 0.05, rgb(0x333333)); b.box(0.55, 1.9, D / 2 + 0.12, 0.2, 0.3, 0.2, rgb(0xfff2c2)); b.box(0.55, 2.08, D / 2 + 0.12, 0.26, 0.05, 0.26, rgb(0x333333));   // lentera
  b.box(-1.0, 0.5, pz - 0.2, 0.9, 0.06, 0.38, rgb(0x9b7449)); b.box(-1.0, 0.25, pz - 0.2, 0.06, 0.5, 0.32, wood); b.box(-1.4, 0.25, pz - 0.2, 0.06, 0.5, 0.32, wood); b.box(-0.6, 0.25, pz - 0.2, 0.06, 0.5, 0.32, wood); // bangku
  for (const [px, pc] of [[1.1, 0xc4472f], [1.45, 0xe0a82a]]) { b.box(px, 0.17, pz + 0.3, 0.26, 0.34, 0.26, rgb(0xb5651d)); b.box(px, 0.45, pz + 0.3, 0.3, 0.26, 0.3, rgb(0x3f8f3a)); b.box(px, 0.62, pz + 0.3, 0.12, 0.1, 0.12, rgb(pc)); }   // pot bunga
  b.box(0, 0.11, D / 2 + 1.2, 1.1, 0.04, 0.7, rgb(0x6b3b2e));                                   // keset
  b.box(-W / 2 - 0.4, 0.45, -D * 0.2, 0.6, 0.9, 1.2, rgb(0x6b4a32)); for (let i = 0; i < 4; i++) for (let j = 0; j < 2 - (i > 1 ? 1 : 0); j++) b.box(-W / 2 - 0.37, 0.12 + i * 0.22, -D * 0.2 - 0.3 + j * 0.45, 0.5, 0.18, 0.4, rgb(i % 2 ? 0x8a5a2e : 0xa8733a));   // kayu bakar
  b.box(W / 2 + 1.6, 0.55, D / 2 + 1.6, 0.06, 1.1, 0.06, wood); b.box(W / 2 + 1.6, 1.15, D / 2 + 1.6, 0.34, 0.22, 0.22, rgb(0x3a6ea5)); b.box(W / 2 + 1.6, 1.28, D / 2 + 1.6, 0.34, 0.04, 0.22, rgb(0xc0392b));   // kotak surat
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) { const fx = sx * (2.4 + k * 0.7); if (Math.abs(fx) > W / 2 + 1.5) continue; b.box(fx, 0.35, D / 2 + 2.6, 0.08, 0.7, 0.08, rgb(0xefe9dc)); if (k) { b.box(fx - sx * 0.35, 0.5, D / 2 + 2.6, 0.7, 0.05, 0.04, rgb(0xefe9dc)); b.box(fx - sx * 0.35, 0.25, D / 2 + 2.6, 0.7, 0.05, 0.04, rgb(0xefe9dc)); } }   // pagar
  b.box(0, H + 0.12, D / 2 + 0.06, W + 0.5, 0.12, 0.1, trim); b.box(0, H + 0.06, -D / 2 - 0.06, W + 0.5, 0.12, 0.1, trim);  // lis atap / talang
  b.box(0, H + 2.2, 0, W + 0.3, 0.08, 0.14, rgb(0x2b2b2b));                                    // bubungan
  b.box(W * 0.28, H + 3.2, -D * 0.18, 0.16, 0.3, 0.16, rgb(0x444444));                         // tutup cerobong

  // furnitur
  for (const f of L.furn) {
    const { x, z, sx, sz } = f;
    if (f.t === 'bed') {
      b.box(x, 0.2, z, sx, 0.3, sz, wood); b.box(x, 0.45, z, sx - 0.1, 0.18, sz - 0.1, rgb(0xf3efe6)); b.box(x, 0.58, z + 0.35, sx - 0.2, 0.06, sz * 0.55, rgb(0x4f7fb0));
      b.box(x, 0.56, z - sz / 2 + 0.3, sx * 0.7, 0.12, 0.35, rgb(0xffffff)); b.box(x, 0.75, z - sz / 2 + 0.04, sx, 0.9, 0.08, wood);
    } else if (f.t === 'wardrobe') {
      b.box(x, 1.0, z, sx, 2.0, sz, rgb(0x7a5a3a)); b.box(x - 0.2, 1.0, z + sz / 2 + 0.02, 0.04, 1.6, 0.03, rgb(0x4e3a26)); b.box(x - 0.05, 1.0, z + sz / 2 + 0.03, 0.03, 0.2, 0.03, rgb(0xd9b34a)); b.box(x + 0.05, 1.0, z + sz / 2 + 0.03, 0.03, 0.2, 0.03, rgb(0xd9b34a));
    } else if (f.t === 'table') {
      b.box(x, 0.74, z, sx, 0.06, sz, rgb(0x9b7449));
      for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.box(x + dx * (sx / 2 - 0.07), 0.36, z + dz * (sz / 2 - 0.07), 0.07, 0.72, 0.07, wood);
    } else if (f.t === 'chair') {
      b.box(x, 0.45, z, sx, 0.05, sz, rgb(0x8a6a44));
      for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.box(x + dx * 0.19, 0.22, z + dz * 0.19, 0.05, 0.44, 0.05, wood);
      b.box(x, 0.72, z + (f.rot ? 0.2 : -0.2), sx, 0.5, 0.05, rgb(0x8a6a44));
    } else if (f.t === 'counter') {
      b.box(x, 0.45, z, sx, 0.9, sz, rgb(0xd9d4c8)); b.box(x, 0.92, z, sx + 0.04, 0.05, sz + 0.04, rgb(0x4a4a50));
      for (const dz of [-0.3, 0.3]) for (const dd of [-0.12, 0.12]) b.box(x + dd, 0.955, z + dz - 0.35, 0.16, 0.015, 0.16, rgb(0x222222));   // kompor
      b.box(x - 0.05, 1.05, z + 0.7, 0.35, 0.25, 0.4, rgb(0x9aa3ab));                                                                       // wastafel/kran
    } else if (f.t === 'shelf') {
      b.box(x - 0.17, 1.0, z, 0.06, 2.0, sz, wood); for (const y of [0.05, 0.5, 1.0, 1.5, 2.0]) b.box(x, y, z, sx, 0.05, sz, rgb(0x8a6a44));
      for (const sz2 of [-1, 1]) b.box(x, 1.0, z + sz2 * (sz / 2 - 0.03), sx, 2.0, 0.05, wood);
    } else if (f.t === 'rug') {
      b.box(x, 0.05, z, sx, 0.02, sz, rgb(0x9c3d3a)); b.box(x, 0.06, z, sx - 0.35, 0.012, sz - 0.35, rgb(0xe3c27a));
    }
  }
  // lampu gantung kecil
  b.box(0, H - 0.25, 0, 0.04, 0.4, 0.04, rgb(0x333333)); b.box(0, H - 0.5, 0, 0.3, 0.14, 0.3, rgb(0xfff2c2));

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, MAT); m.position.set(h.x, h.y, h.z); m.rotation.y = h.yaw; m.matrixAutoUpdate = true; m.castShadow = true; m.receiveShadow = true;
  return m;
}
