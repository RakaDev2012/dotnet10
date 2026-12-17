// flames.js - api 3D sungguhan (mesh, bukan sprite layar): bilah api silang dua bidang berwarna per-vertex, menempel pada permukaan objek.
const GEO = new WeakMap();
const ROWS = [[0, 0.5, [1, 0.95, 0.55]], [0.22, 0.46, [1, 0.72, 0.16]], [0.5, 0.34, [1, 0.42, 0.06]], [0.76, 0.18, [0.62, 0.14, 0.02]], [1, 0, [0.12, 0.02, 0]]];
/** Bilah api: dasar di y=0, tinggi 1, lebar ~1, dua bidang saling silang (terlihat dari segala arah). */
export function bladeGeo(T) {
  if (GEO.has(T)) return GEO.get(T);
  const pos = [], col = [], idx = [];
  for (let p = 0; p < 2; p++) {
    const base = pos.length / 3, c = Math.cos(p * Math.PI / 2), s = Math.sin(p * Math.PI / 2);
    for (const [y, w, rgb] of ROWS) { const bend = 0.12 * y * y; for (const sg of [-1, 1]) { pos.push((sg * w) * c + bend * s, y, (sg * w) * s - bend * c); col.push(rgb[0] * 0.6, rgb[1] * 0.55, rgb[2] * 0.5); } }
    for (let r = 0; r < ROWS.length - 1; r++) { const a = base + r * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  GEO.set(T, g); return g;
}
export function bladeMat(T, opacity = 1) { return new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: true }); }
export function newBlade(T) { const m = new T.Mesh(bladeGeo(T), bladeMat(T)); m.renderOrder = 8; m.frustumCulled = false; return m; }

/** Kumpulan api yang menempel di permukaan elipsoid (pusat 0,cy,0; jari-jari rx,ry,rz) pada grup `parent`: ikut bergerak, berputar, jatuh bersama objeknya. */
export class Flames {
  constructor(T, parent, { n = 10, rx = 0.3, ry = 0.5, rz = 0.3, cy = 0.5, size = 0.6 } = {}) {
    this.T = T; this.g = new T.Group(); this.g.visible = false; parent.add(this.g); this.o = { rx, ry, rz, cy, size }; this.lvl = 0; this.t = Math.random() * 9; this.b = [];
    this.mat = bladeMat(T);
    for (let i = 0; i < n; i++) { const m = new T.Mesh(bladeGeo(T), this.mat); m.renderOrder = 8; m.frustumCulled = false; m.userData = { a: (i / n) * 6.283 + Math.random() * 0.8, y: 0.12 + ((i * 0.618) % 1) * 0.8, ph: Math.random() * 6, v: 0.7 + Math.random() * 0.6 }; this.g.add(m); this.b.push(m); }
    this.light = null;
  }
  update(dt, on) {
    this.lvl += ((on ? 1 : 0) - this.lvl) * (1 - Math.exp(-(on ? 4 : 2.5) * dt)); this.t += dt;
    const L = this.lvl; this.g.visible = L > 0.03; if (!this.g.visible) return;
    const { rx, ry, rz, cy, size } = this.o, t = this.t;
    for (const m of this.b) {
      const u = m.userData, e = 2 * u.y - 1, f = Math.sqrt(Math.max(0, 1 - e * e)), a = u.a + Math.sin(t * 0.8 + u.ph) * 0.2;
      const fk = Math.sin(t * (8 + u.v * 5) + u.ph * 3) * 0.5 + Math.sin(t * 14.3 + u.ph) * 0.3 + 0.5, h = size * (0.55 + 0.5 * fk) * u.v * L, w = h * (0.55 + 0.1 * Math.sin(t * 6 + u.ph));
      m.position.set(Math.cos(a) * rx * f * 0.92, cy + ry * e, Math.sin(a) * rz * f * 0.92);
      m.rotation.set(0, a + t * 0.3, Math.sin(t * 5 + u.ph) * 0.18); m.scale.set(w, h, w);
    }
    this.mat.opacity = 0.75 + 0.25 * Math.sin(t * 11);
  }
  dispose() { this.g.parent && this.g.parent.remove(this.g); this.mat.dispose(); }
}
