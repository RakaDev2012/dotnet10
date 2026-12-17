// van-body.js - cangkang bodi camper van (gaya VW T2) sebagai SATU permukaan mulus: penampang persegi membulat yang di-"loft" sepanjang sumbu z.
// Jendela = bagian permukaan yang dipisah ke geometri kaca (jadi tidak ada lubang). Mengembalikan {body, glass}: geometri ber-vertex-color.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const BODY = {
  HW: 1.1, YB: 0.42, ZF: 3.0, ZR: -3.0, BELT: 1.38, SILL: 1.55, WIN_H: 0.25,
  WHEELS: [1.8, -1.8], ARCH_R: 0.56, WHEEL_Y: 0.42,
  WINDOWS: [[-2.3, -0.95], [-0.75, 0.7], [0.95, 1.72]],
  C_LOW: 0x2a8c8a, C_BELT: 0xf4f2ea, C_UP: 0xe9e1cd, C_ROOF: 0xf4f2ea,
};
const yTop = (z) => {
  if (z < -2.55) return 2.5 - 0.2 * smooth(-2.55, -3.0, z);
  if (z <= 1.3) return 2.5;
  if (z <= 1.95) return 2.5 - 1.02 * smooth(1.3, 1.95, z);
  return 1.48 - 0.2 * smooth(1.95, 3.0, z);
};
const topR = (z) => (z > 1.95 ? 0.12 : 0.22);

export function buildVanBody(THREE) {
  const B = BODY, HW = B.HW;
  // ---- stasiun z (rapat di sekitar lengkung roda & batas jendela)
  const zs = new Set();
  const add = (a, b, st) => { for (let z = a; z <= b + 1e-6; z += st) zs.add(+z.toFixed(3)); };
  add(-3.0, -2.5, 0.1); add(-2.5, 3.0, 0.25);
  for (const zc of B.WHEELS) add(zc - B.ARCH_R - 0.04, zc + B.ARCH_R + 0.04, 0.07);
  for (const [a, b] of B.WINDOWS) { zs.add(a); zs.add(b); }
  add(1.3, 1.95, 0.1);
  const Z = [...zs].sort((a, b) => a - b);
  // ---- penampang (indeks vertex tetap per cincin)
  const ARC = 4, TARC = 5;
  const topX = (w, rt) => [w - rt, w - 0.32, 0.55, 0.05];   // titik pada bidang atas (kanan), lalu 0
  const rings = Z.map((z) => {
    const yt = yTop(z), rt = topR(z), rb = 0.14, w = HW;
    const archTop = (zc) => { const d = z - zc; return Math.abs(d) < B.ARCH_R ? B.WHEEL_Y + Math.sqrt(B.ARCH_R * B.ARCH_R - d * d) : 0; };
    const arch = Math.max(archTop(B.WHEELS[0]), archTop(B.WHEELS[1]));
    const lim = yt - rt, cl = (y) => Math.min(y, lim);
    const R = [];  // sisi kanan: {x,y,k}
    R.push({ x: 0, y: B.YB, k: 'bot' }); R.push({ x: w - rb, y: B.YB, k: 'bot' });
    for (let i = 1; i <= ARC; i++) { const a = -Math.PI / 2 + (i / ARC) * (Math.PI / 2); R.push({ x: w - rb + Math.cos(a) * rb, y: Math.max(B.YB + rb + Math.sin(a) * rb, arch), k: i === ARC ? 'lv0' : 'arc' }); }
    let prev = R[R.length - 1].y;
    const lv = (name, y) => { prev = Math.max(prev, cl(y)); R.push({ x: w, y: prev, k: name }); };
    lv('lv1', 1.0); lv('lv2', B.BELT); lv('lv3', B.SILL); lv('lv4', Math.max(B.SILL, yt - B.WIN_H));
    prev = Math.max(prev, lim);
    for (let i = 0; i <= TARC; i++) { const a = (i / TARC) * (Math.PI / 2); R.push({ x: w - rt + Math.cos(a) * rt, y: yt - rt + Math.sin(a) * rt, k: i === 0 ? 'ts' : 'tarc' }); }
    for (const x of topX(w, rt)) R.push({ x, y: yt, k: 'tp' });
    R.push({ x: 0, y: yt, k: 'tc' });
    // gabung kanan + cermin kiri -> cincin tertutup berlawanan jarum jam dilihat dari +z
    const right = R.map((p) => ({ ...p, z }));
    const left = R.slice(1, -1).reverse().map((p) => ({ x: -p.x, y: p.y, z, k: p.k, mir: true }));
    return right.concat(left);
  });
  const nj = rings[0].length;
  // ---- warna & kaca per segmen
  const inWin = (zm) => B.WINDOWS.some(([a, b]) => zm > a && zm < b);
  const catOf = (ra, rb2, j0, j1, zm) => {
    const a = ra[j0], b = ra[j1], ka = a.k, kb = b.k;
    const keys = ka + '>' + kb;
    const mir = a.mir || b.mir;
    // pasangan kunci (urutan kanan naik); untuk sisi kiri urutan terbalik
    const pair = mir ? kb + '>' + ka : keys;
    const ym = (a.y + b.y) / 2, xm = Math.abs((a.x + b.x) / 2);
    const hood = zm > 2.0;
    switch (pair) {
      case 'bot>bot': case 'bot>arc': case 'arc>arc': case 'arc>lv0': case 'lv0>lv1': case 'lv1>lv2': return { c: B.C_LOW };
      case 'lv2>lv3': return { c: hood ? B.C_LOW : B.C_BELT };
      case 'lv3>lv4': { if (hood) return { c: B.C_LOW }; if (inWin(zm) && Math.abs(a.y - b.y) > 0.05) return { glass: true }; return { c: B.C_UP }; }
      case 'lv4>ts': return { c: hood ? B.C_LOW : B.C_ROOF };
      case 'ts>tarc': case 'tarc>tarc': return { c: hood ? B.C_LOW : B.C_ROOF };
      case 'tarc>tp': case 'tp>tp': case 'tp>tc': {
        if (hood) return { c: B.C_LOW };
        if (zm > 1.42 && zm < 1.95 && xm < HW - 0.3 && xm > 0.045) return { glass: true };       // kaca depan (2 bagian, tiang tengah)
        if (zm > 1.42 && zm < 1.95 && xm <= 0.045) return { c: B.C_UP };
        return { c: B.C_ROOF };
      }
      default: return { c: B.C_ROOF };
    }
  };
  // ---- normal halus per titik grid
  const P = (i, j) => rings[i][j];
  const nrm = (i, j) => {
    const r = rings[i]; let jp = (j + nj - 1) % nj, jn = (j + 1) % nj, g = 0;
    while (Math.hypot(r[jn].x - r[jp].x, r[jn].y - r[jp].y) < 1e-5 && g++ < 4) { jp = (jp + nj - 1) % nj; jn = (jn + 1) % nj; }
    const t = [r[jn].x - r[jp].x, r[jn].y - r[jp].y, 0];
    const i0 = Math.max(0, i - 1), i1 = Math.min(rings.length - 1, i + 1);
    const d = [rings[i1][j].x - rings[i0][j].x, rings[i1][j].y - rings[i0][j].y, rings[i1][j].z - rings[i0][j].z];
    let n = [t[1] * d[2] - t[2] * d[1], t[2] * d[0] - t[0] * d[2], t[0] * d[1] - t[1] * d[0]];
    const l = Math.hypot(...n); if (l < 1e-8) return [0, 1, 0];
    return [n[0] / l, n[1] / l, n[2] / l];
  };
  const body = { p: [], n: [], c: [] }, glass = { p: [], n: [] };
  const col = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  const quad = (A, Bq, C, D, nA, nB, nC, nD, cat, flip) => {   // A=(i,j) B=(i,j+1) C=(i+1,j) D=(i+1,j+1)
    const tris = flip ? [[A, C, Bq], [Bq, C, D]] : [[A, Bq, C], [Bq, D, C]];
    const nn = { [A]: nA };
    const tgt = cat.glass ? glass : body;
    const pts = { a: A, b: Bq, c: C, d: D }, nrs = { a: nA, b: nB, c: nC, d: nD };
    const tri = flip ? [['a', 'c', 'b'], ['b', 'c', 'd']] : [['a', 'b', 'c'], ['b', 'd', 'c']];
    for (const t of tri) for (const k of t) {
      const p = pts[k], nr = nrs[k]; tgt.p.push(p[0], p[1], p[2]); tgt.n.push(flip ? -nr[0] : nr[0], flip ? -nr[1] : nr[1], flip ? -nr[2] : nr[2]);
      if (!cat.glass) { const cc = col(cat.c); tgt.c.push(cc[0], cc[1], cc[2]); }
    }
  };
  const xyz = (p) => [p.x, p.y, p.z];
  for (let i = 0; i < rings.length - 1; i++) {
    const zm = (rings[i][0].z + rings[i + 1][0].z) / 2;
    for (let j = 0; j < nj; j++) {
      const j2 = (j + 1) % nj;
      const cat = catOf(rings[i], rings[i + 1], j, j2, zm);
      quad(xyz(P(i, j)), xyz(P(i, j2)), xyz(P(i + 1, j)), xyz(P(i + 1, j2)), nrm(i, j), nrm(i, j2), nrm(i + 1, j), nrm(i + 1, j2), cat, false);
    }
  }
  // ---- tutup depan & belakang: cincin menyusut ke tengah (bevel kecil lalu bidang datar)
  const cap = (ring, sign, rear) => {
    let top = -1; for (const p of ring) top = Math.max(top, p.y); const cy = (B.YB + top) / 2;
    const steps = [[1, 0], [0.94, 0.045]]; for (let q = 0.88; q > 0.02; q -= 0.08) steps.push([q, 0.05]); steps.push([0, 0.05]);
    const mk = (s, dz) => ring.map((p) => ({ x: p.x * s, y: cy + (p.y - cy) * s, z: p.z + sign * dz, k: p.k, mir: p.mir }));
    const R = steps.map(([s, dz]) => mk(s, dz));
    for (let k = 0; k < R.length - 1; k++) for (let j = 0; j < nj; j++) {
      const j2 = (j + 1) % nj, a = R[k][j], b = R[k][j2], c = R[k + 1][j], d = R[k + 1][j2];
      const cx = (a.x + b.x + c.x + d.x) / 4, cyy = (a.y + b.y + c.y + d.y) / 4;
      let cat = { c: B.C_LOW };
      const nz = [0, 0, sign];
      const side = (q) => { const l = Math.hypot(q.x, q.y - cy) || 1; return [(q.x / l) * 0.6, ((q.y - cy) / l) * 0.6, sign * 0.8]; };
      const n1 = k === 0 ? side : () => nz;
      // sisi luar menghadap +sign: urutan segitiga sama dengan sisi (depan) , dibalik untuk belakang
      quad(xyz(a), xyz(b), xyz(c), xyz(d), n1(a), n1(b), k === 0 ? nz : nz, nz, cat, rear);
    }
  };
  cap(rings[rings.length - 1], 1, false); cap(rings[0], -1, true);
  const mkGeo = (o, withCol) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(o.n), 3));
    if (withCol) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(o.c), 3));
    return g;
  };
  return { body: mkGeo(body, true), glass: mkGeo(glass, false) };
}
