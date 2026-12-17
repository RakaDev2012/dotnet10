// fish-models.js - model 3D prosedural untuk 46 jenis ikan (bentuk dasar + ciri khas tiap spesies: sirip, ekor, sungut, belang, rahang).
// Dipakai MB (item-models.js): satuan cm, kepala di +X, punggung +Y, sisi ±Z. Dirender sebagai item (tas, tangan, oven, toko).

// bentuk dasar: H = tinggi badan / panjang, W = lebar / panjang, hump = posisi tertinggi (0 kepala..1 ekor)
const ARCH = {
  fus:   { H: 0.24, W: 0.15, hump: 0.38, tail: 'fork', dor: 'single', anal: 'short' },
  slim:  { H: 0.17, W: 0.12, hump: 0.4, tail: 'fork', dor: 'single', anal: 'short' },
  deep:  { H: 0.42, W: 0.11, hump: 0.4, tail: 'fork', dor: 'two', anal: 'short' },
  disk:  { H: 0.58, W: 0.1, hump: 0.45, tail: 'fork', dor: 'long', anal: 'long' },
  stout: { H: 0.31, W: 0.17, hump: 0.4, tail: 'fork', dor: 'long', anal: 'short' },
  long:  { H: 0.15, W: 0.12, hump: 0.45, tail: 'round', dor: 'back', anal: 'back' },
  eel:   { H: 0.11, W: 0.11, hump: 0.3, tail: 'eel', dor: 'eel', anal: 'none' },
  cat:   { H: 0.2, W: 0.22, hump: 0.25, tail: 'fork', dor: 'cat', anal: 'long', barbels: 4 },
};
// id -> [bentuk, ubah-ubahan]
const SP = {
  wader: ['slim', { L: 22 }], bilih: ['slim', { H: 0.15, L: 22 }], sepat: ['deep', { H: 0.36, tail: 'round', dor: 'long', anal: 'long', L: 24 }],
  roach: ['fus', { H: 0.27, finC: 0xd94a3a }], bluegill: ['deep', { H: 0.46, ear: 0x1c2a3a }], mujair: ['deep', { H: 0.4 }], betok: ['deep', { H: 0.37, tail: 'round' }],
  bream: ['disk', { H: 0.5, dor: 'single' }], nila: ['deep', { H: 0.4, stripe: 'bars' }], crappie: ['deep', { H: 0.42, spots: true }],
  mas: ['stout', { barbels: 2, H: 0.33 }], chub: ['fus', { H: 0.26, W: 0.17 }], lele: ['cat', { barbels: 8, H: 0.17, dor: 'cat', tail: 'round', L: 36 }],
  tawes: ['fus', { H: 0.32 }], tench: ['stout', { tail: 'round', dor: 'single', H: 0.3, finC: 0x4a5a2a }], perch: ['fus', { H: 0.33, dor: 'two', stripe: 'bars', finC: 0xd9501f }],
  bawal: ['disk', { H: 0.62 }], gurame: ['deep', { H: 0.46, tail: 'round', fil: true, W: 0.14 }], grayling: ['fus', { H: 0.22, dor: 'sail', finC: 0x7a4a8a }],
  belut: ['eel', { L: 40, R: 1.0 }], carp: ['stout', { barbels: 2, H: 0.34 }], silvercarp: ['stout', { H: 0.3, W: 0.14 }],
  rainbow: ['fus', { H: 0.23, stripe: 'lat', spots: true }], gabus: ['long', { H: 0.17, W: 0.14, L: 34, dor: 'back', flatHead: true }],
  smallmouth: ['fus', { H: 0.27, dor: 'two', bigMouth: true }], brown: ['fus', { H: 0.24, spots: true }], grasscarp: ['long', { H: 0.2, W: 0.15, tail: 'fork', dor: 'single', anal: 'short', L: 34 }],
  piranha: ['deep', { H: 0.45, underbite: true, tail: 'fork', dor: 'single', adipose: true }], jelawat: ['stout', { H: 0.28, barbels: 0 }],
  patin: ['cat', { barbels: 4, H: 0.22, dor: 'cat', L: 36 }], baung: ['cat', { barbels: 8, H: 0.2, L: 34, tail: 'fork' }],
  barbel: ['fus', { H: 0.25, barbels: 4 }], largemouth: ['fus', { H: 0.29, dor: 'two', bigMouth: true, stripe: 'lat2' }], sidat: ['eel', { L: 44, R: 0.9 }],
  walleye: ['fus', { H: 0.22, dor: 'two', bigEye: true }], pike: ['long', { H: 0.15, flatHead: true, dor: 'back', L: 38, spots: true }],
  salmon: ['fus', { H: 0.24, adipose: true }], chinook: ['fus', { H: 0.27, adipose: true, spots: true }], barramundi: ['fus', { H: 0.34, arch: 0.07, dor: 'two' }],
  toman: ['long', { H: 0.18, W: 0.15, L: 38, stripe: 'lat2', dor: 'back' }], mahseer: ['stout', { H: 0.31, barbels: 2, big: true }],
  arwana: ['long', { H: 0.22, tail: 'round', dor: 'back', anal: 'longrear', upMouth: true, barbels: 2, L: 38 }], nileperch: ['fus', { H: 0.31, dor: 'two', L: 36 }],
  wels: ['cat', { barbels: 6, H: 0.19, L: 44, tail: 'round', dor: 'tiny', flatHead: true }], arapaima: ['long', { H: 0.19, L: 44, dor: 'back', anal: 'back', tail: 'round', finC: 0xd9503a }],
  sturgeon: ['cat', { sturgeon: true, barbels: 4, H: 0.16, L: 44, tail: 'het' }], patinraksasa: ['cat', { barbels: 4, H: 0.24, L: 46, dor: 'cat' }],
};

const sh = (c, k) => { const r = ((c >> 16) & 255) * k, g = ((c >> 8) & 255) * k, b = (c & 255) * k; return (Math.min(255, r) << 16) | (Math.min(255, g) << 8) | Math.min(255, b); };

/** Isi builder MB `b` dengan model ikan `id` (c1 punggung, c2 perut/sirip). */
export function buildFish(b, id, c1, c2) {
  const spec = SP[id] || ['fus', {}], P = Object.assign({}, ARCH[spec[0]], { L: 30 }, spec[1]);
  const L = P.L, H = P.H * L, W = P.W * L, fin = P.finC || sh(c2, 0.95), back = sh(c1, 0.8), eelLike = P.tail === 'eel';
  const prof = (t) => { const hm = P.hump, u = t < hm ? t / hm : (t - hm) / (1 - hm); const v = t < hm ? Math.sin(u * Math.PI / 2) ** 0.8 : Math.cos(u * Math.PI / 2) ** 0.9 * 0.93 + 0.07; return Math.max(0.1, v * (t < 0.04 ? 0.6 : 1)); };
  const N = eelLike ? 18 : 13, ls = L / N * 2.7;   // elipsoid saling menimpa banyak -> siluet halus, tanpa guratan ruas
  const wave = (t) => (eelLike ? Math.sin(t * 7 + 1) * L * 0.045 * P.R : 0);          // tubuh belut/sidat meliuk
  const yAt = (t) => (P.arch || 0) * L * Math.sin(t * Math.PI) - 0;
  // ---- badan: rantai elipsoid (punggung c1, perut c2)
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N, x = L * (0.5 - t), p = prof(t), hh = H * p * 0.5, ww = W * Math.pow(p, 0.8) * 0.5, y = yAt(t), z = wave(t);
    b.S(1, c1, x, y, z, ls * 0.5, hh, ww);
    b.S(1, c2, x, y - hh * 0.42, z, ls * 0.46, hh * 0.58, ww * 0.94);
  }
  const hx = L * 0.5, hhh = H * prof(0.06) * 0.5;
  // ---- kepala & mulut
  const hl = L * (P.flatHead ? 0.28 : 0.2);
  if (P.sturgeon) { b.K(hhh * 0.9, L * 0.2, sh(c1, 0.9), hx + L * 0.1, -hhh * 0.1, 0, 0, -Math.PI / 2); }
  else if (P.flatHead) { b.S(1, c1, hx - hl * 0.15, -hhh * 0.25, 0, hl, hhh * 0.6, W * 0.5 * 0.92); b.S(1, 0x15110e, hx + hl * 0.55, -hhh * 0.35, 0, hl * 0.2, hhh * 0.12, W * 0.4); }
  else {
    b.S(1, c1, hx - L * 0.03, 0, 0, L * 0.08, hhh * 0.85, W * 0.45);
    if (P.underbite) { b.S(1, sh(c1, 0.7), hx + L * 0.01, -hhh * 0.55, 0, L * 0.06, hhh * 0.22, W * 0.4); for (const z of [-1, 1]) b.K(0.5, 1.1, 0xf4f0e6, hx + L * 0.05, -hhh * 0.3, z * W * 0.18, Math.PI, 0); }
    else if (P.upMouth) b.S(1, c2, hx - L * 0.005, hhh * 0.1, 0, L * 0.06, hhh * 0.28, W * 0.32, 0, 0, 0.35);
    else { const mw = P.bigMouth ? 0.1 : 0.06; b.S(1, sh(c1, 0.7), hx + L * 0.015, -hhh * 0.2, 0, L * mw, hhh * 0.2, W * 0.34); b.S(1, 0x2a1a14, hx + L * (mw + 0.012), -hhh * 0.12, 0, 0.5, 0.35, W * 0.2); }
  }
  // mata
  const er = Math.max(0.5, L * (P.bigEye ? 0.04 : 0.026)), ex = hx - L * 0.075, ey = hhh * 0.35, ez = W * 0.45 * 0.82;
  for (const z of [-1, 1]) { b.S(er, P.bigEye ? 0xd8e0c0 : 0xf4f0e6, ex, ey, z * ez); b.S(er * 0.55, 0x0e0e10, ex + er * 0.35, ey, z * (ez + er * 0.5)); }
  // insang (garis) & tutup insang
  for (const z of [-1, 1]) b.S(1, sh(c1, 0.6), hx - L * 0.14, -hhh * 0.1, z * W * 0.46 * 0.88, 0.35, hhh * 0.75, 0.25);
  if (P.ear) for (const z of [-1, 1]) b.S(1, P.ear, hx - L * 0.15, hhh * 0.05, z * W * 0.46 * 0.95, L * 0.03, L * 0.03, 0.3);
  // ---- motif: belang vertikal / garis lateral / bintik
  const tx = (t) => L * (0.5 - t);
  if (P.stripe === 'bars') for (let k = 0; k < 5; k++) { const t = 0.28 + k * 0.1, p = prof(t); b.S(1, sh(c1, 0.55), tx(t), 0, 0, ls * 0.12, H * p * 0.5 * 0.98, W * Math.pow(p, 0.8) * 0.5 * 1.0); }
  if (P.stripe === 'lat') for (const z of [-1, 1]) b.S(1, 0xe0708a, tx(0.5), 0, z * W * 0.5 * 0.9, L * 0.34, H * 0.07, 0.3);
  if (P.stripe === 'lat2') for (const z of [-1, 1]) b.S(1, sh(c1, 0.55), tx(0.5), H * 0.05, z * W * 0.5 * 0.92, L * 0.36, H * 0.07, 0.3);
  if (P.spots) for (let k = 0; k < 9; k++) { const t = 0.2 + (k % 5) * 0.14, p = prof(t); for (const z of [-1, 1]) b.S(0.6, sh(c1, 0.45), tx(t), H * p * (0.18 - (k % 2) * 0.3) + 0.0, z * W * Math.pow(p, 0.8) * 0.5 * 0.98, 1, 1, 0.3); }
  // ---- ekor
  const tl = L * 0.5 * -1, th = H * (P.tail === 'lunate' ? 1.5 : 1.15);
  if (P.tail === 'fork') { for (const s of [1, -1]) b.S(1, fin, tl - L * 0.07, s * th * 0.28, 0, L * 0.08, th * 0.42, 0.22, 0, 0, -s * 0.5); }
  else if (P.tail === 'round') b.S(1, fin, tl - L * 0.045, 0, 0, L * 0.07, th * 0.42, 0.22);
  else if (P.tail === 'het') { b.S(1, fin, tl - L * 0.07, th * 0.35, 0, L * 0.09, th * 0.42, 0.22, 0, 0, -0.7); b.S(1, fin, tl - L * 0.03, -th * 0.16, 0, L * 0.045, th * 0.22, 0.22, 0, 0, 0.7); }
  else if (P.tail === 'eel') b.S(1, c1, tl - 0.3, 0, wave(1), L * 0.03, H * 0.35, W * 0.2);
  // ---- sirip punggung
  const dorX = (t) => L * (0.5 - t);
  if (P.dor === 'single') b.S(1, fin, dorX(0.42), H * prof(0.42) * 0.5 + H * 0.2, 0, L * 0.09, H * 0.3, 0.2, 0, 0, 0.5);
  else if (P.dor === 'two') { b.S(1, fin, dorX(0.32), H * prof(0.32) * 0.5 + H * 0.16, 0, L * 0.1, H * 0.22, 0.2, 0, 0, 0.4); b.S(1, fin, dorX(0.58), H * prof(0.58) * 0.5 + H * 0.14, 0, L * 0.07, H * 0.2, 0.2, 0, 0, 0.5); }
  else if (P.dor === 'long') b.S(1, fin, dorX(0.5), H * prof(0.5) * 0.5 + H * 0.1, 0, L * 0.3, H * 0.12, 0.2, 0, 0, 0.05);
  else if (P.dor === 'sail') b.S(1, fin, dorX(0.42), H * prof(0.42) * 0.5 + H * 0.3, 0, L * 0.16, H * 0.45, 0.2, 0, 0, 0.45);
  else if (P.dor === 'back') b.S(1, fin, dorX(0.8), H * prof(0.8) * 0.5 + H * 0.12, 0, L * 0.1, H * 0.22, 0.2, 0, 0, 0.55);
  else if (P.dor === 'cat') { b.S(1, fin, dorX(0.26), H * prof(0.26) * 0.5 + H * 0.2, 0, L * 0.06, H * 0.32, 0.2, 0, 0, 0.35); b.S(1, sh(c1, 0.9), dorX(0.62), H * prof(0.62) * 0.5 + H * 0.05, 0, L * 0.09, H * 0.1, 0.25, 0, 0, 0.1); }
  else if (P.dor === 'tiny') b.S(1, fin, dorX(0.3), H * prof(0.3) * 0.5 + H * 0.12, 0, L * 0.04, H * 0.14, 0.2, 0, 0, 0.3);
  else if (P.dor === 'eel') b.S(1, sh(c1, 0.9), dorX(0.5), H * 0.55, wave(0.5), L * 0.4, 0.5, 0.2);
  if (P.adipose) b.S(1, sh(c1, 0.8), dorX(0.78), H * prof(0.78) * 0.5 + H * 0.04, 0, L * 0.03, H * 0.05, 0.2);
  // ---- sirip perut (anal), dada, pelvis
  if (P.anal === 'short') b.S(1, fin, dorX(0.68), -H * prof(0.68) * 0.5 - H * 0.12, 0, L * 0.07, H * 0.17, 0.2, 0, 0, -0.5);
  else if (P.anal === 'long') b.S(1, fin, dorX(0.58), -H * prof(0.58) * 0.5 - H * 0.08, 0, L * 0.26, H * 0.12, 0.2, 0, 0, -0.1);
  else if (P.anal === 'longrear') b.S(1, fin, dorX(0.62), -H * prof(0.62) * 0.5 - H * 0.1, 0, L * 0.22, H * 0.14, 0.2, 0, 0, -0.1);
  else if (P.anal === 'back') b.S(1, fin, dorX(0.8), -H * prof(0.8) * 0.5 - H * 0.1, 0, L * 0.1, H * 0.2, 0.2, 0, 0, -0.55);
  for (const z of [-1, 1]) {
    b.S(1, fin, hx - L * 0.2, -H * 0.12, z * (W * 0.5 + 0.3), L * 0.07, H * 0.14, 0.2, 0, z * 0.5, -0.9);                     // dada
    b.S(1, fin, hx - L * 0.32, -H * prof(0.3) * 0.5 - H * 0.08, z * W * 0.22, L * 0.05, H * 0.12, 0.2, 0, 0, -0.7);             // pelvis
  }
  if (P.fil) for (const z of [-1, 1]) b.C(0.18, 0.1, L * 0.35, 0xe8c26a, hx - L * 0.3 - L * 0.08, -H * 0.5 - L * 0.08, z * W * 0.2, 0, 0.9);   // gurame: sirip perut berupa benang panjang
  // ---- sungut
  const nb = P.barbels || 0;
  for (let i = 0; i < nb; i++) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), len = L * (nb >= 6 && row === 0 ? 0.28 : 0.15 + (nb <= 2 ? 0 : 0.03 * (2 - row)));
    b.C(0.22, 0.1, len, 0xd8d2c0, hx + L * 0.015 - row * 0.9, -hhh * 0.25 - row * hhh * 0.12, side * (W * 0.12 + len * 0.45), side * 1.25, 0);
  }
  // ---- sturgeon: perisai (scute) di punggung & sisi
  if (P.sturgeon) for (let k = 0; k < 7; k++) { const t = 0.2 + k * 0.1; b.S(1, 0xc8c6b0, tx(t), H * prof(t) * 0.5 + 0.2, 0, 0.9, 0.55, 0.5); for (const z of [-1, 1]) b.S(1, 0xb0ae98, tx(t), 0, z * W * 0.5 * prof(t) ** 0.8 * 0.98, 0.9, 0.5, 0.45); }
}
