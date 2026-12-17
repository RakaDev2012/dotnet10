// render-life.js - tampilan hewan (model prosedural beranimasi), api (nyala, asap, bara), api unggun, pohon tumbang & efek tembakan/pukulan.
import { FISH } from './fish.js';
import { SP_LIST, ST } from './life.js';
import { newBlade, Flames } from './flames.js';

const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const SPH = { ayam: 0.2, sapi: 0.7, serigala: 0.45, domba: 0.4, kambing: 0.45, burung: 0.15, ikan: 0, beruang: 0.7, harimau: 0.55, rubah: 0.28, kelinci: 0.15, rusa: 0.75, babi: 0.45 };
const damp = (c, t, r, dt) => c + (t - c) * (1 - Math.exp(-r * dt));

export class LifeView {
  constructor(THREE, scene, world) {
    this.T = THREE; this.scene = scene; this.world = world;
    this.root = new THREE.Group(); this.root.name = 'life'; scene.add(this.root);
    this.mats = new Map(); this.tpl = new Map(); this.an = new Map(); this.fx = new Map(); this.temp = [];
    this.flameTex = this.glowTex(THREE, 'flame'); this.tongueTex = this.glowTex(THREE, 'tongue'); this.smokeTex = this.glowTex(THREE, 'smoke'); this.sparkTex = this.glowTex(THREE, 'spark');
    this.t = 0; this.pool = []; this.treeChar = new Map();
  }

  // ---------------------------------------------------------------- tekstur & material
  glowTex(THREE, kind) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    if (kind === 'tongue') {       // lidah api berbentuk tetes: tepi merah-oranye, inti kuning
      const draw = (sc, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(32, 62 - 60 * sc); g.bezierCurveTo(32 + 4 * sc, 40, 32 + 26 * sc, 40, 32 + 24 * sc, 52 - 6 * (1 - sc)); g.bezierCurveTo(32 + 22 * sc, 64, 32 - 22 * sc, 64, 32 - 24 * sc, 52 - 6 * (1 - sc)); g.bezierCurveTo(32 - 26 * sc, 40, 32 - 4 * sc, 40, 32, 62 - 60 * sc); g.fill(); };
      draw(1, 'rgba(226,60,12,0.92)'); draw(0.78, 'rgba(255,142,24,0.95)'); draw(0.5, 'rgba(255,214,70,1)'); draw(0.24, 'rgba(255,250,205,1)');
      return new THREE.CanvasTexture(c);
    }
    const gr = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    if (kind === 'flame') { gr.addColorStop(0, 'rgba(255,250,200,1)'); gr.addColorStop(0.3, 'rgba(255,170,40,0.9)'); gr.addColorStop(0.7, 'rgba(230,70,10,0.35)'); gr.addColorStop(1, 'rgba(120,20,0,0)'); }
    else if (kind === 'smoke') { gr.addColorStop(0, 'rgba(70,70,70,0.55)'); gr.addColorStop(0.6, 'rgba(60,60,60,0.25)'); gr.addColorStop(1, 'rgba(50,50,50,0)'); }
    else { gr.addColorStop(0, 'rgba(255,240,160,1)'); gr.addColorStop(0.4, 'rgba(255,140,30,0.8)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); }
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t;
  }
  mat(c, rough = 0.85) { const k = c + ':' + rough; let m = this.mats.get(k); if (!m) { m = new this.T.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0 }); this.mats.set(k, m); } return m; }

  // ---------------------------------------------------------------- pembangun model
  /** Helper kecil: kumpulan bentuk bernama. */
  kit(g) {
    const T = this.T, M = (c, r) => this.mat(c, r);
    const add = (geo, c, x, y, z, sx = 1, sy = 1, sz = 1, par = g, r) => { const m = new T.Mesh(geo, M(c, r)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); par.add(m); return m; };
    return {
      S: (rad, c, x, y, z, sx, sy, sz, par, r) => add(new T.SphereGeometry(rad, 10, 7), c, x, y, z, sx, sy, sz, par, r),
      B: (w, h, d, c, x, y, z, par, r) => add(new T.BoxGeometry(w, h, d), c, x, y, z, 1, 1, 1, par, r),
      C: (rt, rb, h, c, x, y, z, par, r) => add(new T.CylinderGeometry(rt, rb, h, 7), c, x, y, z, 1, 1, 1, par, r),
      K: (rad, h, c, x, y, z, par, rx = 0, rz = 0) => { const m = add(new T.ConeGeometry(rad, h, 7), c, x, y, z, 1, 1, 1, par); m.rotation.set(rx, 0, rz); return m; },
      G: (name, x, y, z, par = g) => { const o = new T.Group(); o.name = name; o.position.set(x, y, z); par.add(o); return o; },
    };
  }

  quad(g, o) {   // badan berkaki empat: pivot kaki di pinggul (nama legFL, legFR, legBL, legBR)
    const k = this.kit(g), body = k.G('body', 0, o.legH, 0);
    k.S(1, o.col, 0, o.bh * 0.5, 0, o.bw * 0.5, o.bh * 0.5, o.bl * 0.5, body);
    const neck = k.G('neck', 0, o.bh * 0.75, o.bl * 0.42, body);
    const head = k.G('head', 0, o.neckUp || 0.1, o.neckFw || 0.18, neck);
    for (const [nm, x, z] of [['legFL', 1, 1], ['legFR', -1, 1], ['legBL', 1, -1], ['legBR', -1, -1]]) {
      const l = k.G(nm, x * o.bw * 0.34, o.legH, z * o.bl * 0.32, g);
      k.C(o.legR, o.legR * 0.8, o.legH, o.legCol || o.col, 0, -o.legH / 2, 0, l); k.B(o.legR * 2, o.legR * 1.4, o.legR * 2.4, o.hoof || 0x2a2420, 0, -o.legH + o.legR * 0.5, o.legR * 0.3, l);
    }
    return { k, body, neck, head };
  }

  build(sp, fid) {
    const T = this.T, g = new T.Group(), k = this.kit(g);
    if (sp === 'ayam') {
      const body = k.G('body', 0, 0.2, 0);
      k.S(1, 0xf3efe6, 0, 0.1, 0, 0.12, 0.13, 0.17, body); k.S(1, 0xe0d8c8, 0, 0.1, -0.05, 0.13, 0.13, 0.1, body);
      const head = k.G('head', 0, 0.26, 0.14, body); k.S(1, 0xf6f2ea, 0, 0, 0, 0.06, 0.07, 0.06, head); k.K(0.018, 0.05, 0xe8a82a, 0, -0.005, 0.07, head, Math.PI / 2);
      k.S(1, 0xd9261c, 0, 0.065, 0.005, 0.015, 0.04, 0.05, head); k.S(1, 0xd9261c, 0, -0.045, 0.045, 0.014, 0.03, 0.014, head);
      for (const s of [-1, 1]) k.S(1, 0x111111, s * 0.042, 0.012, 0.035, 0.008, 0.008, 0.008, head);
      for (let i = 0; i < 4; i++) k.S(1, i % 2 ? 0xe8e0d0 : 0x9a5b3a, 0, 0.2 + i * 0.015, -0.16 - i * 0.02, 0.025, 0.09, 0.05, body).rotation.x = -0.5 + i * 0.1;
      for (const s of [-1, 1]) { const w = k.G(s < 0 ? 'wingR' : 'wingL', s * 0.12, 0.17, 0, body); k.S(1, 0xe6dccb, s * 0.03, -0.03, 0, 0.03, 0.09, 0.13, w); }
      for (const [nm, x] of [['legL', 0.05], ['legR', -0.05]]) { const l = k.G(nm, x, 0.12, 0, g); k.C(0.008, 0.008, 0.12, 0xe0a82a, 0, -0.06, 0, l); k.B(0.045, 0.01, 0.07, 0xe0a82a, 0, -0.118, 0.02, l); }
    } else if (sp === 'sapi') {
      const q = this.quad(g, { col: 0xf4f0e8, legH: 0.66, bh: 0.78, bw: 0.62, bl: 1.6, legR: 0.1, legCol: 0xe8e2d6, hoof: 0x302a26, neckUp: -0.02, neckFw: 0.3 });
      const { k: K } = q; for (const [x, y, z, s] of [[0.2, 0.5, 0.1, 0.18], [-0.24, 0.55, -0.25, 0.22], [0.1, 0.62, -0.5, 0.16], [-0.1, 0.45, 0.5, 0.14]]) K.S(1, 0x2a2622, x, y, z, s, s * 0.9, s * 1.1, q.body);
      K.S(1, 0xf0e8dc, 0, 0.1, 0.2, 0.12, 0.2, 0.28, q.neck); K.S(1, 0xf4f0e8, 0, 0, 0.12, 0.17, 0.2, 0.26, q.head); K.S(1, 0xe8b8b0, 0, -0.06, 0.3, 0.11, 0.08, 0.1, q.head);
      K.S(1, 0x2a2622, 0.12, 0.12, 0.08, 0.09, 0.08, 0.08, q.head); for (const s of [-1, 1]) { K.S(1, 0x111111, s * 0.11, 0.06, 0.2, 0.02, 0.02, 0.02, q.head); K.S(1, 0xe8d8c8, s * 0.2, 0.1, 0.0, 0.1, 0.04, 0.06, q.head); K.K(0.03, 0.16, 0xf0e6c8, s * 0.12, 0.2, 0.02, q.head, 0, -s * 0.7); }
      const tail = K.G('tail', 0, 0.62, -0.78, q.body); K.C(0.015, 0.012, 0.5, 0xe8e2d6, 0, -0.25, 0, tail); K.S(1, 0x2a2622, 0, -0.52, 0, 0.04, 0.07, 0.04, tail);
      K.S(1, 0xe8b0a8, 0, 0.1, -0.35, 0.12, 0.1, 0.13, q.body);
    } else if (sp === 'serigala') {
      const q = this.quad(g, { col: 0x77736d, legH: 0.46, bh: 0.42, bw: 0.3, bl: 0.95, legR: 0.06, legCol: 0x6a665f, hoof: 0x1e1b18, neckUp: 0.02, neckFw: 0.18 }), K = q.k;
      K.S(1, 0xa8a49c, 0, 0.12, 0.3, 0.17, 0.2, 0.3, q.body); K.S(1, 0x8a867e, 0, 0.0, 0.1, 0.11, 0.12, 0.2, q.neck);
      K.S(1, 0x7a766e, 0, 0, 0.1, 0.12, 0.12, 0.14, q.head); K.S(1, 0x8a867e, 0, -0.03, 0.24, 0.06, 0.06, 0.13, q.head); K.S(1, 0x15130f, 0, -0.01, 0.35, 0.025, 0.02, 0.02, q.head);
      for (const s of [-1, 1]) { K.K(0.04, 0.12, 0x5e5a54, s * 0.07, 0.13, 0.0, q.head); K.S(1, 0xe8c040, s * 0.055, 0.035, 0.18, 0.015, 0.012, 0.015, q.head); }
      const tail = K.G('tail', 0, 0.33, -0.48, q.body); tail.rotation.x = 0.8; K.S(1, 0x6a665f, 0, -0.12, 0, 0.08, 0.17, 0.08, tail); K.S(1, 0x2a2824, 0, -0.27, 0, 0.05, 0.08, 0.05, tail);
    } else if (sp === 'domba') {
      const q = this.quad(g, { col: 0xf0ece2, legH: 0.38, bh: 0.58, bw: 0.52, bl: 0.95, legR: 0.055, legCol: 0x2a2622, hoof: 0x1a1612, neckUp: 0.0, neckFw: 0.2 }), K = q.k;
      for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.22 + (i % 3) * 0.04; K.S(1, 0xf6f2ea, Math.cos(a) * r, 0.27 + Math.sin(a * 1.7) * 0.12 + 0.12, ((i % 7) - 3) * 0.13, 0.17, 0.15, 0.19, q.body); }
      K.S(1, 0x2e2a26, 0, 0.0, 0.1, 0.09, 0.1, 0.15, q.head); K.S(1, 0xf0ece2, 0, 0.09, 0.0, 0.08, 0.05, 0.08, q.head);
      for (const s of [-1, 1]) { K.S(1, 0x2e2a26, s * 0.13, 0.0, 0.0, 0.09, 0.03, 0.05, q.head); K.S(1, 0x111, s * 0.07, 0.03, 0.15, 0.015, 0.015, 0.015, q.head); }
      const tail = K.G('tail', 0, 0.5, -0.5, q.body); K.S(1, 0xf0ece2, 0, -0.05, 0, 0.06, 0.09, 0.06, tail);
    } else if (sp === 'kambing') {
      const q = this.quad(g, { col: 0xb59a78, legH: 0.5, bh: 0.5, bw: 0.4, bl: 0.95, legR: 0.055, legCol: 0xa28866, hoof: 0x201a14, neckUp: 0.05, neckFw: 0.2 }), K = q.k;
      K.S(1, 0xefe6d4, 0, 0.12, 0.05, 0.14, 0.14, 0.3, q.body); K.S(1, 0xa8906e, 0, 0.0, 0.1, 0.1, 0.1, 0.12, q.neck);
      K.S(1, 0xb59a78, 0, 0, 0.1, 0.09, 0.1, 0.12, q.head); K.S(1, 0xc2aa88, 0, -0.04, 0.2, 0.06, 0.06, 0.12, q.head); K.S(1, 0xe8dcc6, 0, -0.12, 0.17, 0.025, 0.07, 0.025, q.head);
      for (const s of [-1, 1]) { K.K(0.025, 0.24, 0x4a3f33, s * 0.05, 0.16, 0.0, q.head, -0.7, -s * 0.2); K.S(1, 0xa28866, s * 0.14, 0.04, 0.0, 0.1, 0.035, 0.05, q.head); K.S(1, 0xe8c040, s * 0.06, 0.03, 0.14, 0.013, 0.015, 0.013, q.head); }
      const tail = K.G('tail', 0, 0.4, -0.5, q.body); tail.rotation.x = -0.5; K.S(1, 0xefe6d4, 0, 0.04, 0, 0.04, 0.09, 0.04, tail);
    } else if (sp === 'beruang') {
      const q = this.quad(g, { col: 0x4a3426, legH: 0.5, bh: 0.95, bw: 0.85, bl: 1.5, legR: 0.14, legCol: 0x3e2b1f, hoof: 0x181210, neckUp: 0.1, neckFw: 0.3 }), K = q.k;
      K.S(1, 0x573d2c, 0, 0.45, 0.35, 0.3, 0.28, 0.35, q.body); K.S(1, 0x4a3426, 0, 0.05, 0.15, 0.2, 0.22, 0.26, q.neck);
      K.S(1, 0x4f382a, 0, 0, 0.1, 0.17, 0.17, 0.2, q.head); K.S(1, 0x8a6a4c, 0, -0.05, 0.25, 0.09, 0.08, 0.12, q.head); K.S(1, 0x111, 0, -0.02, 0.36, 0.03, 0.025, 0.03, q.head);
      for (const s of [-1, 1]) { K.S(1, 0x3e2b1f, s * 0.13, 0.16, 0.0, 0.06, 0.06, 0.04, q.head); K.S(1, 0x111, s * 0.07, 0.05, 0.2, 0.015, 0.015, 0.015, q.head); }
      const tail = K.G('tail', 0, 0.75, -0.78, q.body); K.S(1, 0x3e2b1f, 0, 0, 0, 0.06, 0.06, 0.06, tail);
    } else if (sp === 'harimau') {
      const q = this.quad(g, { col: 0xd9822b, legH: 0.55, bh: 0.58, bw: 0.45, bl: 1.35, legR: 0.09, legCol: 0xd9822b, hoof: 0x2a1c10, neckUp: 0.05, neckFw: 0.26 }), K = q.k;
      K.S(1, 0xf2e6cf, 0, -0.1, 0.1, 0.22, 0.14, 0.5, q.body);
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) K.B(0.04, 0.34, 0.07, 0x1c140e, s * 0.2, 0.3, -0.55 + i * 0.18, q.body).rotation.z = s * -0.25;
      K.S(1, 0xd9822b, 0, 0.0, 0.1, 0.13, 0.13, 0.17, q.head); K.S(1, 0xf2e6cf, 0, -0.04, 0.2, 0.08, 0.06, 0.1, q.head); K.S(1, 0x111, 0, -0.01, 0.29, 0.025, 0.02, 0.02, q.head);
      for (const s of [-1, 1]) { K.S(1, 0xc87820, s * 0.09, 0.12, 0, 0.04, 0.05, 0.03, q.head); K.S(1, 0xf0d040, s * 0.06, 0.035, 0.16, 0.014, 0.012, 0.014, q.head); }
      const tail = K.G('tail', 0, 0.45, -0.7, q.body); tail.rotation.x = 0.6; K.C(0.035, 0.03, 0.7, 0xd9822b, 0, -0.35, 0, tail); K.S(1, 0x1c140e, 0, -0.72, 0, 0.04, 0.05, 0.04, tail);
    } else if (sp === 'rubah') {
      const q = this.quad(g, { col: 0xd2691e, legH: 0.22, bh: 0.24, bw: 0.2, bl: 0.5, legR: 0.03, legCol: 0x3a2418, hoof: 0x1a120c, neckUp: 0.02, neckFw: 0.12 }), K = q.k;
      K.S(1, 0xf4ead8, 0, 0.0, 0.1, 0.1, 0.1, 0.18, q.body); K.S(1, 0xd2691e, 0, 0, 0.07, 0.07, 0.07, 0.09, q.head); K.S(1, 0xf4ead8, 0, -0.02, 0.15, 0.04, 0.04, 0.08, q.head); K.S(1, 0x111, 0, -0.01, 0.22, 0.015, 0.012, 0.012, q.head);
      for (const s of [-1, 1]) K.K(0.03, 0.09, 0x3a2418, s * 0.045, 0.09, 0, q.head);
      const tail = K.G('tail', 0, 0.2, -0.28, q.body); tail.rotation.x = 0.9; K.S(1, 0xd2691e, 0, -0.1, 0, 0.07, 0.18, 0.07, tail); K.S(1, 0xf6f0e4, 0, -0.26, 0, 0.06, 0.08, 0.06, tail);
    } else if (sp === 'kelinci') {
      const q = this.quad(g, { col: 0xc9b9a3, legH: 0.1, bh: 0.2, bw: 0.17, bl: 0.34, legR: 0.025, legCol: 0xb8a891, hoof: 0x8a7a66, neckUp: 0.0, neckFw: 0.1 }), K = q.k;
      K.S(1, 0xe8dfd0, 0, 0.0, 0.07, 0.07, 0.07, 0.09, q.head); K.S(1, 0x111, 0, 0.0, 0.14, 0.012, 0.012, 0.012, q.head);
      for (const s of [-1, 1]) { K.S(1, 0xc9b9a3, s * 0.03, 0.14, -0.02, 0.025, 0.12, 0.02, q.head); K.S(1, 0x111, s * 0.045, 0.02, 0.1, 0.01, 0.01, 0.01, q.head); }
      const tail = K.G('tail', 0, 0.12, -0.2, q.body); K.S(1, 0xffffff, 0, 0, 0, 0.05, 0.05, 0.05, tail);
    } else if (sp === 'rusa') {
      const q = this.quad(g, { col: 0xa8774a, legH: 0.85, bh: 0.55, bw: 0.4, bl: 1.25, legR: 0.05, legCol: 0x8c6238, hoof: 0x1e1812, neckUp: 0.18, neckFw: 0.22 }), K = q.k;
      K.S(1, 0xe8d8bc, 0, -0.1, 0.1, 0.18, 0.12, 0.4, q.body); K.S(1, 0xa8774a, 0, 0.2, 0.15, 0.09, 0.3, 0.1, q.neck);
      K.S(1, 0xa8774a, 0, 0, 0.1, 0.09, 0.1, 0.15, q.head); K.S(1, 0x2a1e14, 0, -0.03, 0.2, 0.03, 0.03, 0.04, q.head);
      for (const s of [-1, 1]) { K.S(1, 0xa8774a, s * 0.08, 0.08, -0.02, 0.03, 0.08, 0.02, q.head); K.K(0.012, 0.34, 0xd9c8a0, s * 0.05, 0.22, -0.02, q.head, 0, -s * 0.35); K.K(0.01, 0.18, 0xd9c8a0, s * 0.14, 0.34, -0.02, q.head, 0, -s * 0.8); K.S(1, 0x111, s * 0.05, 0.03, 0.12, 0.012, 0.012, 0.012, q.head); }
      const tail = K.G('tail', 0, 0.45, -0.65, q.body); K.S(1, 0xf2ead8, 0, 0, 0, 0.05, 0.07, 0.04, tail);
    } else if (sp === 'babi') {
      const q = this.quad(g, { col: 0x5b4a3c, legH: 0.3, bh: 0.55, bw: 0.55, bl: 1.1, legR: 0.06, legCol: 0x4a3c30, hoof: 0x1a1410, neckUp: -0.02, neckFw: 0.2 }), K = q.k;
      K.S(1, 0x6b5848, 0, 0.18, 0.25, 0.2, 0.2, 0.3, q.body); K.S(1, 0x5b4a3c, 0, 0, 0.12, 0.13, 0.13, 0.17, q.head); K.S(1, 0xc8908a, 0, -0.04, 0.26, 0.07, 0.06, 0.07, q.head);
      for (const s of [-1, 1]) { K.K(0.012, 0.09, 0xf0e8d4, s * 0.05, -0.07, 0.24, q.head, 0.3, 0); K.K(0.04, 0.09, 0x4a3c30, s * 0.08, 0.12, 0.0, q.head); K.S(1, 0x111, s * 0.07, 0.04, 0.14, 0.013, 0.013, 0.013, q.head); }
      const tail = K.G('tail', 0, 0.45, -0.58, q.body); K.S(1, 0x5b4a3c, 0, -0.04, 0, 0.02, 0.07, 0.02, tail);
    } else if (sp === 'burung') {
      const body = k.G('body', 0, 0.12, 0); k.S(1, 0x6a7fa0, 0, 0, 0, 0.06, 0.06, 0.12, body); k.S(1, 0xe8e0cf, 0, -0.03, 0.02, 0.05, 0.04, 0.09, body);
      const head = k.G('head', 0, 0.04, 0.1, body); k.S(1, 0x4f6488, 0, 0, 0, 0.04, 0.04, 0.045, head); k.K(0.014, 0.05, 0xf0a828, 0, -0.004, 0.06, head, Math.PI / 2); for (const s of [-1, 1]) k.S(1, 0x111, s * 0.03, 0.008, 0.025, 0.006, 0.006, 0.006, head);
      for (const s of [-1, 1]) { const w = k.G(s < 0 ? 'wingR' : 'wingL', s * 0.05, 0.02, 0, body); k.S(1, 0x57698a, s * 0.12, 0, 0, 0.14, 0.012, 0.07, w); k.S(1, 0x3f4f6e, s * 0.24, 0, -0.01, 0.07, 0.01, 0.06, w); }
      k.S(1, 0x3f4f6e, 0, 0, -0.15, 0.035, 0.01, 0.08, body);
      for (const [nm, x] of [['legL', 0.02], ['legR', -0.02]]) { const l = k.G(nm, x, -0.03, 0, body); k.C(0.004, 0.004, 0.06, 0xd09a30, 0, -0.03, 0, l); }
    } else {                                              // ikan
      const f = FISH[fid] || FISH[0], c1 = f.c1, c2 = f.c2, body = k.G('body', 0, 0, 0);
      k.S(1, c1, 0, 0, 0, 0.11, 0.15, 0.34, body); k.S(1, c2, 0, -0.05, 0.02, 0.095, 0.08, 0.3, body);
      const tail = k.G('tail', 0, 0, -0.32, body); k.K(0.12, 0.2, c2, 0, 0, -0.06, tail, -Math.PI / 2); tail.children[0].scale.set(0.35, 1, 1);
      k.K(0.1, 0.18, c1, 0, 0.15, -0.02, body, 0, 0).scale.set(0.25, 1, 1.4);
      for (const s of [-1, 1]) { k.K(0.06, 0.12, c2, s * 0.1, -0.06, 0.1, body, -Math.PI / 2, s * 0.6).scale.set(0.3, 1, 1); k.S(1, 0x111, s * 0.09, 0.03, 0.2, 0.014, 0.014, 0.014, body); }
      const sz = Math.max(0.55, Math.min(2.4, 0.5 + Math.cbrt(f.wMax) * 0.28)); g.scale.setScalar(sz);
    }
    return g;
  }

  // ---------------------------------------------------------------- hewan
  /** entries: [[id, spIdx, x,y,z, yaw, st, hpLvl, extra, dead, burn]] */
  updateAnimals(dt, entries, cam) {
    const seen = new Set(), THREE = this.T;
    for (const e of entries) {
      const id = e[0], sp = SP_LIST[e[1]]; seen.add(id);
      let r = this.an.get(id);
      if (!r) { const g = this.build(sp, e[8]); g.position.set(e[2], e[3], e[4]); r = { g, sp, cx: e[2], cy: e[3], cz: e[4], yaw: e[5], ph: Math.random() * 6, pw: 0, fall: 0, parts: {}, tgt: e }; g.traverse((o) => { if (o.name) r.parts[o.name] = o; }); this.root.add(g); this.an.set(id, r); }
      r.tgt = e;
    }
    for (const [id, r] of this.an) if (!seen.has(id)) { this.root.remove(r.g); r.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.an.delete(id); }
    for (const r of this.an.values()) {
      const e = r.tgt, st = e[6], k = 1 - Math.exp(-9 * dt), P = r.parts, dead = e[9] > 0;
      const dx = e[2] - r.cx, dz = e[4] - r.cz, mv = Math.hypot(dx, dz) / Math.max(dt, 1e-3);
      r.cx = Math.abs(dx) > 8 ? e[2] : r.cx + dx * k; r.cz = Math.abs(dz) > 8 ? e[4] : r.cz + dz * k; r.cy += (e[3] - r.cy) * k; r.yaw += wrap(e[5] - r.yaw) * (1 - Math.exp(-10 * dt));
      r.g.position.set(r.cx, r.cy, r.cz); r.g.rotation.y = r.yaw;
      const sp = r.sp, speed = Math.min(8, mv); r.pw = damp(r.pw, dead ? 0 : Math.min(1, speed / (sp === 'serigala' ? 4 : 2.2)), 10, dt);
      r.ph += dt * (3 + speed * (sp === 'ayam' ? 3.2 : sp === 'serigala' ? 1.6 : 2.2));
      const s = Math.sin(r.ph), c = Math.cos(r.ph), amp = 0.75 * r.pw;
      if ((e[10] & 1) && !r.fx) {                                // hewan terbakar: api menempel di tubuhnya
        const sv = { x: r.g.rotation.x, y: r.g.rotation.y, z: r.g.rotation.z }; r.g.rotation.set(0, 0, 0); r.g.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(r.g), sz = bb.getSize(new THREE.Vector3()), ct = bb.getCenter(new THREE.Vector3()); r.g.rotation.set(sv.x, sv.y, sv.z);
        r.fx = new Flames(THREE, r.g, { n: 9 + Math.round(sz.x * sz.z * 6), rx: Math.max(0.1, sz.x / 2), ry: Math.max(0.1, sz.y / 2), rz: Math.max(0.1, sz.z / 2), cy: ct.y - r.g.position.y, size: Math.max(0.25, sz.y * 0.8) });
        r.fx.g.position.x = ct.x - r.g.position.x; r.fx.g.position.z = ct.z - r.g.position.z;
      }
      if (r.fx) r.fx.update(dt, (e[10] & 1) !== 0 && !(e[9] > 0 && e[9] > 6));
      const rg = (e[10] & 2) !== 0;
      if (rg) {                                                  // ragdoll: berputar di udara, kaki mengayun
        if (!r.rag) { r.rag = true; r.sx = 0; r.sz = 0; r.sw = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 6); r.swz = (Math.random() - 0.5) * 7; }
        r.cx += (e[2] - r.cx) * Math.min(1, dt * 25); r.cz += (e[4] - r.cz) * Math.min(1, dt * 25); r.cy += (e[3] - r.cy) * Math.min(1, dt * 25);
        r.sx += r.sw * dt; r.sz += r.swz * dt; r.sw *= Math.exp(-0.6 * dt); r.swz *= Math.exp(-0.6 * dt);
        r.g.rotation.order = 'YXZ'; r.g.rotation.x = r.sx; r.g.rotation.z = r.sz; r.g.position.set(r.cx, r.cy + (SPH[sp] || 0.4), r.cz);
        const fl = Math.sin(this.t * 14 + r.ph) * 1.1; for (const n of ['legFL', 'legBR', 'legL', 'wingL']) if (P[n]) P[n].rotation[n.startsWith('wing') ? 'z' : 'x'] = fl; for (const n of ['legFR', 'legBL', 'legR', 'wingR']) if (P[n]) P[n].rotation[n.startsWith('wing') ? 'z' : 'x'] = -fl;
        continue;
      } else if (r.rag) { r.rag = false; r.sx = wrap(r.sx); r.sz = wrap(r.sz); }
      if (r.sx || r.sz) { r.sx = damp(r.sx, 0, 7, dt); r.sz = damp(r.sz, 0, 7, dt); r.g.rotation.x = r.sx; if (!dead) r.g.rotation.z = r.sz; if (Math.abs(r.sx) < 0.01 && Math.abs(r.sz) < 0.01) r.sx = r.sz = 0; }
      if (dead) { r.fall = damp(r.fall, 1, 6, dt); r.g.rotation.z = r.fall * (sp === 'ikan' ? Math.PI : Math.PI / 2); r.g.position.y += r.fall * (sp === 'ikan' ? 0.4 : 0.1); if (P.head) P.head.rotation.x = damp(P.head.rotation.x, 0.4, 4, dt); continue; }
      if (sp === 'ikan') {
        const sw = Math.sin(this.t * (st === ST.RUN ? 14 : 5) + r.ph) * (st === ST.RUN ? 0.5 : 0.25); if (P.tail) P.tail.rotation.y = sw; if (P.body) P.body.rotation.y = -sw * 0.35; continue;
      }
      if (sp === 'burung') {
        const fly = e[8] ? 1 : 0, fl = Math.sin(this.t * (fly ? 16 : 3) + r.ph) * (fly ? 0.9 : 0.05);
        if (P.wingL) { P.wingL.rotation.z = -fl - (fly ? 0 : 0.5); P.wingR.rotation.z = fl + (fly ? 0 : 0.5); }
        if (P.body) { P.body.rotation.z = damp(P.body.rotation.z, fly ? -0.25 * Math.sign(Math.sin(r.ph * 0.2)) : 0, 3, dt); P.body.rotation.x = fly ? -0.1 : 0; }
        if (P.legL) { P.legL.rotation.x = fly ? 0.8 : s * 0.6 * r.pw; P.legR.rotation.x = fly ? 0.8 : -s * 0.6 * r.pw; }
        if (P.head) P.head.rotation.x = !fly && st === ST.EAT ? 0.7 + Math.sin(this.t * 6 + r.ph) * 0.3 : 0; continue;
      }
      if (sp === 'ayam') {
        if (P.legL) { P.legL.rotation.x = s * amp; P.legR.rotation.x = -s * amp; }
        if (P.body) { P.body.position.y = 0.2 + Math.abs(c) * 0.02 * r.pw; P.body.rotation.x = st === ST.EAT ? 0.35 : 0; }
        if (P.head) P.head.position.z = 0.14 + (r.pw > 0.1 ? Math.sin(r.ph * 2) * 0.025 : 0) + (st === ST.EAT ? 0.04 : 0), P.head.rotation.x = st === ST.EAT ? 0.9 + Math.sin(this.t * 9 + r.ph) * 0.45 : 0;
        if (P.wingL) { const run = st === ST.RUN ? Math.sin(this.t * 30 + r.ph) * 0.8 + 0.7 : 0; P.wingL.rotation.z = -run; P.wingR.rotation.z = run; }
        continue;
      }
      // berkaki empat: diagonal (trot)
      const a2 = sp === 'sapi' ? 0.45 : 0.62;
      if (P.legFL) { P.legFL.rotation.x = s * amp * a2 / 0.62; P.legBR.rotation.x = s * amp * a2 / 0.62; P.legFR.rotation.x = -s * amp * a2 / 0.62; P.legBL.rotation.x = -s * amp * a2 / 0.62; }
      if (P.body) { P.body.position.y = (P.legFL ? P.legFL.position.y : 0) + Math.abs(c) * 0.025 * r.pw + Math.sin(this.t * 1.5 + r.ph) * 0.004; P.body.rotation.z = c * 0.03 * r.pw; P.body.rotation.x = st === ST.ATTACK ? -0.2 : 0; }
      if (P.neck) { const tgtX = st === ST.EAT ? 0.95 : st === ST.ATTACK ? -0.25 : st === ST.RUN && sp === 'serigala' ? 0.15 : 0; P.neck.rotation.x = damp(P.neck.rotation.x, tgtX + (sp === 'serigala' && r.pw > 0.1 ? 0.06 * s : 0), 6, dt); }
      if (P.head) { P.head.rotation.x = st === ST.ATTACK ? -0.3 + Math.sin(this.t * 20) * 0.3 : Math.sin(this.t * 0.8 + r.ph) * 0.05; P.head.rotation.y = Math.sin(this.t * 0.5 + r.ph * 2) * 0.25 * (1 - r.pw); }
      if (P.tail) P.tail.rotation.z = Math.sin(this.t * (sp === 'serigala' ? 2 : 4) + r.ph) * 0.22;
    }
  }

  // ---------------------------------------------------------------- api
  newSprite(tex, additive = true) {
    const m = new this.T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: additive ? this.T.AdditiveBlending : this.T.NormalBlending, fog: true });
    const s = new this.T.Sprite(m); s.renderOrder = 8; return s;
  }
  makeFire(f) {
    const T = this.T, g = new T.Group(), k = this.kit(g), o = { g, f, fl: [], sm: [], sp: [], logs: null, glow: null, t: Math.random() * 10 };
    if (f.kind) {                                        // api unggun: lingkaran batu + kayu bersilang + arang
      for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; const s = k.S(0.14, 0x6b6a66 + (i % 3) * 0x0a0a0a, Math.cos(a) * 0.55, 0.07, Math.sin(a) * 0.55, 1 + (i % 2) * 0.3, 0.7, 1, g); s.rotation.y = a; }
      o.logs = k.G('logs', 0, 0, 0);
      for (let i = 0; i < 4; i++) { const l = k.C(0.06, 0.06, 0.85, 0x5a3d22, 0, 0.12, 0, o.logs); l.rotation.set(Math.PI / 2 - 0.35, i * 0.8, 0); l.rotation.order = 'YXZ'; k.C(0.045, 0.045, 0.02, 0xd9b27a, 0, 0.12, 0, o.logs).visible = false; }
      o.coal = k.S(1, 0x2a1a12, 0, 0.05, 0, 0.28, 0.06, 0.28, g);
    }
    for (let i = 0; i < (f.h ? 16 : f.kind ? 6 : 3); i++) { const s = newBlade(T); s.userData = { i, ph: Math.random() * 6, a: Math.random() * 6.283, r: f.h ? 0.72 + Math.random() * 0.28 : Math.sqrt(Math.random()), y: f.h ? 0.08 + Math.random() * 0.86 : 0, v: 0.65 + Math.random() * 0.5 }; g.add(s); o.fl.push(s); }
    for (let i = 0; i < (f.h ? 12 : 6); i++) { const s = this.newSprite(this.smokeTex, false); s.userData = { age: Math.random() * 3 }; g.add(s); o.sm.push(s); }
    for (let i = 0; i < (f.h ? 14 : 5); i++) { const s = this.newSprite(this.sparkTex); s.userData = { age: Math.random() * 1.5, vx: 0, vz: 0, ox: 0, oy: 0, oz: 0 }; g.add(s); o.sp.push(s); }
    o.glow = this.newSprite(this.flameTex); g.add(o.glow); this.root.add(g); return o;
  }
  /** fires: [[id, camp, x,y,z, lit, size, out]] */
  updateFires(dt, fires, night, wind = { x: 0.4, z: 0.1 }) {
    this.t += dt; const seen = new Set(), T = this.T; this.treeChar = new Map();
    for (const a of fires) {
      const id = a[0]; seen.add(id); let o = this.fx.get(id);
      const f = { id, kind: a[1], x: a[2], y: a[3], z: a[4], lit: a[5], sz: a[6], out: a[7], h: a[8] || 0, wet: a[9] || 0 };
      if (!o) { o = this.makeFire(f); this.fx.set(id, o); o.g.position.set(f.x, f.y, f.z); }
      o.f = f; o.t += dt; const lit = !!f.lit, sz = (f.sz || 1) * (1 - 0.22 * Math.min(4, f.wet || 0)), wx = wind.x, wz = wind.z, wl = Math.hypot(wx, wz) || 1;
      o.lvl = damp(o.lvl || 0, lit ? 1 : 0, 3, dt);
      const L = o.lvl;
      o.fl.forEach((s, i) => {
        const u = s.userData, fl = Math.sin(o.t * 9 + u.ph * 3) * 0.5 + Math.sin(o.t * 15.3 + u.ph) * 0.5, base = f.kind ? 0.42 : 0.28;
        const h = (base + 0.14 * (fl * 0.5 + 0.5)) * sz * L * (1 - i * 0.1), lean = 0.08 * (1 + i);
        s.visible = L > 0.03; s.position.set(Math.sin(o.t * 5 + u.ph) * 0.14 * sz * (i % 3 - 1) + wx / wl * lean * L * 0.6, 0.1, Math.cos(o.t * 4.3 + u.ph) * 0.14 * sz * (i % 2 ? 1 : -1) + wz / wl * lean * L * 0.6);
        if (f.h) {                                                   // pohon terbakar: api menjalar dari pangkal naik ke tajuk, banyak lidah api kecil yang berkedip
          const grow = Math.min(1, o.t / 9), ease = grow * grow * (3 - 2 * grow), cr = f.h * 0.2 * (0.35 + 0.65 * Math.sin(Math.min(1, u.y * 1.1 + 0.15) * Math.PI * 0.85));   // jari-jari tajuk di ketinggian itu
          const vis = Math.max(0, Math.min(1, (0.2 + 0.85 * ease - u.y) / 0.18));            // lidah api muncul bertahap dari bawah ke atas
          const fk = Math.sin(o.t * (7 + u.v * 6) + u.ph * 3) * 0.5 + Math.sin(o.t * 13.7 + u.ph) * 0.3 + 0.5, a = u.a + Math.sin(o.t * 0.7 + u.ph) * 0.25;
          const y0 = 0.25 + f.h * (0.04 + 0.86 * u.y), sway = (wx / wl) * (0.12 + u.y * 0.35) * f.h * 0.1 * L, swz = (wz / wl) * (0.12 + u.y * 0.35) * f.h * 0.1 * L;
          s.visible = vis > 0.02 && L > 0.03;
          s.position.set(Math.cos(a) * cr * u.r + sway, y0, Math.sin(a) * cr * u.r + swz);
          const hh = (1.5 + f.h * 0.17) * (0.75 + 0.5 * fk) * u.v * (0.95 - 0.25 * u.y) * Math.max(0.2, sz), ww = hh * (0.72 + 0.14 * Math.sin(o.t * 5 + u.ph));
          s.scale.set(ww * vis * L, hh * vis * L, ww * vis * L); s.rotation.set(0, a * 2 + u.ph, Math.sin(o.t * 4.3 + u.ph) * 0.12 + (wx / wl) * -0.1 * u.y);
          s.material.opacity = (0.55 + 0.4 * fk) * (1 - u.y * 0.25); return;
        }
        const w = (0.5 - i * 0.05) * sz * L * (f.kind ? 1 : 0.7); s.scale.set(w * 0.9, h * 1.7 + 0.05, w * 0.9); s.rotation.set(0, u.a + o.t * 0.4, Math.sin(o.t * 6 + u.ph) * 0.12); s.material.opacity = 0.9 - i * 0.07;
      });
      if (f.h && f.lit) this.treeChar.set(f.x.toFixed(1) + ',' + f.z.toFixed(1), Math.min(1, o.t / 16));   // gosong bertahap
      o.glow.visible = L > 0.03; o.glow.position.y = f.h ? f.h * 0.45 : 0.3; o.glow.scale.setScalar((f.h ? 4 + f.h * 0.9 : f.kind ? 3.1 : 1.8) * (0.9 + 0.1 * Math.sin(o.t * 12)) * L * sz); o.glow.material.opacity = (night > 0.4 ? 0.5 : 0.1) * L;
      if (o.coal) o.coal.material = L > 0.2 ? (o.coalHot || (o.coalHot = new T.MeshStandardMaterial({ color: 0x401206, emissive: 0xff5a1a, emissiveIntensity: 0.9, roughness: 1 }))) : (o.coalCold || (o.coalCold = new T.MeshStandardMaterial({ color: 0x1c1612, roughness: 1 })));
      // asap: naik & terbawa angin, makin lebar dan pudar
      o.sm.forEach((s) => { const u = s.userData; u.age += dt; const life = f.kind ? 3.4 : 2.2; if (u.age > life) u.age = 0; const q = u.age / life; s.visible = (L > 0.1 || (f.out && q < 0.5)) && true; const hh = (f.kind ? 0.5 : 0.3) + q * 2.6 + (f.h ? f.h * (0.4 + q * 1.1) : 0); s.position.set(wx / wl * q * 1.4 * (0.5 + q) + Math.sin(u.age * 2 + id) * 0.1, hh, wz / wl * q * 1.4 * (0.5 + q)); s.scale.setScalar((0.3 + q * 1.1) * sz * (f.h ? 2.4 : f.kind ? 1 : 0.7)); s.material.opacity = (1 - q) * 0.6 * (L > 0.1 ? 1 : 0.5); });
      // bara beterbangan
      o.sp.forEach((s) => { const u = s.userData; u.age += dt; const life = 1.4; if (u.age > life) { u.age = 0; u.vx = (Math.random() - 0.5) * 0.5 + wx * 0.3; u.vz = (Math.random() - 0.5) * 0.5 + wz * 0.3; if (f.h) { const a = Math.random() * 6.283, r = Math.random() * f.h * 0.18; u.ox = Math.cos(a) * r; u.oz = Math.sin(a) * r; u.oy = f.h * (0.2 + Math.random() * 0.7); } } const q = u.age / life; s.visible = L > 0.3 && (f.kind === 1 || (f.h && o.t > 1.5)); s.position.set(u.ox + u.vx * u.age * (f.h ? 2.4 : 1.2), (f.h ? u.oy : 0.3) + q * (f.h ? 3.5 : 1.5), u.oz + u.vz * u.age * (f.h ? 2.4 : 1.2) + Math.sin(u.age * 6 + u.ox) * 0.05); s.scale.setScalar((f.h ? 0.12 : 0.07) * (1 - q)); s.material.opacity = 1 - q; });
      if (o.logs) o.logs.children.forEach((c) => { c.scale.y = 0.55 + 0.45 * Math.min(1, (f.sz || 1)); });
    }
    for (const [id, o] of this.fx) if (!seen.has(id)) { this.root.remove(o.g); o.g.traverse((x) => { if (x.material && x.material.map === undefined) x.material.dispose(); }); this.fx.delete(id); }
  }

  // ---------------------------------------------------------------- efek sementara
  beam(a, b, color = 0xff3030) {
    const T = this.T, d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    const g = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, len, 6), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending }));
    g.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); this.root.add(g);
    const core = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, len, 4), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); core.position.copy(g.position); core.quaternion.copy(g.quaternion); this.root.add(core);
    this.temp.push({ o: g, ttl: 0.16, t: 0.16, fade: true }, { o: core, ttl: 0.16, t: 0.16, fade: true });
    const s = this.newSprite(this.sparkTex); s.position.set(b[0], b[1], b[2]); s.scale.setScalar(0.5); this.root.add(s); this.temp.push({ o: s, ttl: 0.25, t: 0.25, fade: true, grow: 1.5 });
  }
  /** Semburan air: tabung biru tipis + tetesan sepanjang jalur + percikan di ujung. */
  jet(a, b, hit) {
    const T = this.T, d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = Math.max(0.1, d.length()), dir = d.clone().normalize();
    const g = new T.Mesh(new T.CylinderGeometry(0.035, 0.07, len, 6), new T.MeshBasicMaterial({ color: 0x7cc8ff, transparent: true, opacity: 0.6, depthWrite: false }));
    g.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); this.root.add(g); this.temp.push({ o: g, ttl: 0.22, t: 0.22, fade: true });
    const n = Math.min(16, 5 + Math.round(len));
    for (let i = 0; i < n; i++) { const u = (i + Math.random()) / n, m = new T.Mesh(new T.BoxGeometry(0.08, 0.08, 0.08), this.mat(0xbfe6ff)); m.position.set(a[0] + d.x * u, a[1] + d.y * u - u * u * 0.25, a[2] + d.z * u); this.root.add(m); this.temp.push({ o: m, ttl: 0.35, t: 0.35, vx: (Math.random() - 0.5) * 0.6, vy: Math.random() * 0.4, vz: (Math.random() - 0.5) * 0.6, grav: true }); }
    this.puff(b[0], b[1] + 0.05, b[2], hit ? 0xe8f4ff : 0x9fd4ff, hit ? 9 : 5);
  }
  puff(x, y, z, color = 0xffffff, n = 6) {   // serpihan (kayu/darah/debu)
    const T = this.T;
    for (let i = 0; i < n; i++) { const m = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 0.05), this.mat(color)); m.position.set(x, y, z); this.root.add(m); this.temp.push({ o: m, ttl: 0.7, t: 0.7, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 3 + 1, vz: (Math.random() - 0.5) * 3, grav: true }); }
  }
  /** Pohon tumbang: salinan sederhana (batang + tajuk) rebah ke arah dir lalu hilang. */
  fellTree(t, dirx, dirz) {
    const T = this.T, g = new T.Group(); g.position.set(t.x, t.y, t.z);
    const h = t.h || 8, trunk = new T.Mesh(new T.CylinderGeometry(t.r * 0.55, t.r * 0.9, h * 0.8, 7), this.mat(0x5a3d22)); trunk.position.y = h * 0.4; g.add(trunk);
    const col = t.kind === 1 || t.kind === 3 ? 0x4f8a3a : t.kind === 2 ? 0x7aa84a : 0x2f6a3a;
    for (let i = 0; i < 4; i++) { const c = t.kind === 0 ? new T.Mesh(new T.ConeGeometry(h * 0.2 * (1 - i * 0.18), h * 0.3, 8), this.mat(col)) : new T.Mesh(new T.SphereGeometry(h * (0.2 - i * 0.02), 8, 6), this.mat(col)); c.position.y = h * (0.45 + i * 0.16); g.add(c); }
    this.root.add(g); this.temp.push({ o: g, ttl: 2.6, t: 2.6, fall: { dx: dirx, dz: dirz, ang: 0 }, sink: true });
  }
  updateTemp(dt) {
    for (let i = this.temp.length - 1; i >= 0; i--) {
      const e = this.temp[i]; e.t -= dt; const q = 1 - e.t / e.ttl;
      if (e.grav) { e.vy -= 12 * dt; e.o.position.x += e.vx * dt; e.o.position.y += e.vy * dt; e.o.position.z += e.vz * dt; e.o.rotation.x += dt * 6; }
      if (e.fade && e.o.material) { e.o.material.opacity = Math.max(0, 1 - q); if (e.grow) e.o.scale.setScalar(0.5 + q * e.grow); }
      if (e.fall) { const a = Math.min(Math.PI / 2 - 0.05, e.fall.ang + dt * (0.4 + e.fall.ang * 3.2)); e.fall.ang = a; const ax = new this.T.Vector3(e.fall.dz, 0, -e.fall.dx).normalize(); e.o.quaternion.setFromAxisAngle(ax, a); if (q > 0.7) e.o.position.y -= dt * 1.2; }
      if (e.t <= 0) { this.root.remove(e.o); e.o.traverse((x) => { if (x.geometry && !x.geometry.userData.shared) x.geometry.dispose(); if (x.material && x.material.map === undefined && x.material.dispose && !this.mats.has(x.material)) { /* material bersama tidak dibuang */ } }); this.temp.splice(i, 1); }
    }
  }
}
