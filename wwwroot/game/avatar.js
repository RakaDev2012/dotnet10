// avatar.js - tokoh pemain low-poly yang bisa dikustom: 16 gaya rambut, 64 baju bermotif (16 motif x 4 varian) dengan 2 warna bebas, warna rambut bebas.
import { canvasTexture, pixelTexture, lowResTexture } from './util3d.js';
import { Flames } from './flames.js';
import { LOD } from './config.js';
import { roundBox } from './models.js';

export const HAIR_NAMES = ['Pendek rapi', 'Cepak', 'Jambul', 'Spike', 'Belah samping', 'Afro', 'Bob', 'Panjang lurus', 'Kuncir kuda', 'Kuncir dua', 'Cepol', 'Mohawk', 'Poni panjang', 'Keriting', 'Botak + jenggot', 'Kepang'];
export const PATTERN_NAMES = ['Polos', 'Garis datar', 'Garis tegak', 'Kotak-kotak', 'Diagonal', 'Polkadot', 'Zigzag', 'Bintang', 'Hati', 'Kamuflase', 'Gradasi', 'Blok warna', 'Wajik', 'Gelombang', 'Bunga', 'Segitiga'];
export const SKIN_TONES = [0xf6d5b8, 0xe8b98f, 0xd39b6e, 0xb97a4f, 0x8d5a38, 0x5e3b26];
const hexStr = (n) => '#' + (n & 0xffffff).toString(16).padStart(6, '0');

function hash(name) { let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0; return h; }
/** Tampilan awal dari nama (stabil). Format: {h: gaya rambut 0-15, hc: warna rambut, s: baju 0-63, c1, c2: warna baju, sk: kulit 0-5} */
function defaultLook(name) {
  const h = hash(name || 'x'), pal = [0x2b1f18, 0x4a3020, 0x8a5a2b, 0xd9b45a, 0x1c1c1c, 0xb5421f];
  const hsl = (hh, s, l) => { const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + hh / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255); };
  return { h: h % 16, hc: pal[(h >> 4) % pal.length], s: (h >> 8) % 64, c1: hsl(h % 360, 0.55, 0.5), c2: 0xf4f0e6, sk: (h >> 12) % 6 };
}
export function cleanLook(l, name) {
  const d = defaultLook(name), n = (v, lo, hi, df) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : df);
  if (!l || typeof l !== 'object') return d;
  return { h: n(l.h, 0, 15, d.h), hc: n(l.hc, 0, 0xffffff, d.hc), s: n(l.s, 0, 63, d.s), c1: n(l.c1, 0, 0xffffff, d.c1), c2: n(l.c2, 0, 0xffffff, d.c2), sk: n(l.sk, 0, 5, d.sk) };
}

/** Gambar motif baju (kanvas 128x128). pat 0..15, v 0..3 (kerapatan/gaya). */
function drawShirt(c, W, H, pat, v, c1, c2) {
  const A = hexStr(c1), B = hexStr(c2), k = [1, 1.5, 2, 2.6][v];
  c.fillStyle = A; c.fillRect(0, 0, W, H); c.fillStyle = B; c.strokeStyle = B;
  const star = (x, y, r) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); };
  const heart = (x, y, r) => { c.beginPath(); c.moveTo(x, y + r * 0.9); c.bezierCurveTo(x - r * 1.5, y - r * 0.2, x - r * 0.7, y - r * 1.2, x, y - r * 0.4); c.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.5, y - r * 0.2, x, y + r * 0.9); c.fill(); };
  switch (pat) {
    case 0: if (v === 1) c.fillRect(0, H * 0.42, W, 8); else if (v === 2) { c.beginPath(); c.arc(W * 0.3, H * 0.3, 13, 0, 7); c.fill(); } else if (v === 3) { c.fillRect(0, 0, 22, H); c.fillRect(W - 22, 0, 22, H); } break;
    case 1: { const n = Math.round(4 * k), s = H / n; for (let i = 0; i < n; i += 2) c.fillRect(0, i * s, W, s); break; }
    case 2: { const n = Math.round(4 * k), s = W / n; for (let i = 0; i < n; i += 2) c.fillRect(i * s, 0, s, H); break; }
    case 3: { const n = Math.round(3 * k), s = W / n; c.globalAlpha = 0.6; for (let i = 0; i < n; i += 2) { c.fillRect(i * s, 0, s, H); c.fillRect(0, i * s, W, s); } c.globalAlpha = 1; break; }
    case 4: { c.lineWidth = 6 / k + 2; const n = Math.round(5 * k); for (let i = -n; i < n * 2; i++) { c.beginPath(); c.moveTo((i * W) / n, 0); c.lineTo((i * W) / n + W, H); c.stroke(); } break; }
    case 5: { const n = Math.round(4 * k), s = W / n, r = s * (v % 2 ? 0.28 : 0.2); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { c.beginPath(); c.arc((x + 0.5 + (y % 2) * 0.5) * s, (y + 0.5) * s, r, 0, 7); c.fill(); } break; }
    case 6: { c.lineWidth = 5; const n = Math.round(4 * k), s = H / n; for (let i = 0; i < n; i++) { c.beginPath(); for (let x = 0; x <= W; x += W / (4 * k)) c.lineTo(x, i * s + s / 2 + (Math.round(x / (W / (4 * k))) % 2 ? -s * 0.28 : s * 0.28)); c.stroke(); } break; }
    case 7: { const n = Math.round(3 * k), s = W / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) star((x + 0.5 + (y % 2) * 0.5) * s, (y + 0.5) * s, s * 0.32); break; }
    case 8: { const n = Math.round(3 * k), s = W / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) heart((x + 0.5 + (y % 2) * 0.5) * s, (y + 0.5) * s, s * 0.26); break; }
    case 9: { const seed = 7 + v * 13; let r = seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); const cols = [A, B, '#' + ((c1 ^ c2) & 0xffffff).toString(16).padStart(6, '0')]; for (let i = 0; i < 34; i++) { c.fillStyle = cols[i % 3]; c.beginPath(); c.ellipse(rnd() * W, rnd() * H, 10 + rnd() * 18, 7 + rnd() * 12, rnd() * 3, 0, 7); c.fill(); } break; }
    case 10: { const g = c.createLinearGradient(v % 2 ? 0 : W, 0, v > 1 ? W : 0, H); g.addColorStop(0, A); g.addColorStop(1, B); c.fillStyle = g; c.fillRect(0, 0, W, H); break; }
    case 11: { if (v === 0) c.fillRect(0, 0, W, H / 2); else if (v === 1) c.fillRect(0, 0, W / 2, H); else if (v === 2) { c.fillRect(0, H * 0.35, W, H * 0.3); } else { c.fillRect(0, 0, W / 2, H / 2); c.fillRect(W / 2, H / 2, W / 2, H / 2); } break; }
    case 12: { const n = Math.round(2 * k), s = W / n; for (let y = -1; y < n; y++) for (let x = -1; x < n; x++) { const cx = (x + 0.5 + (y % 2) * 0.5) * s, cy = (y + 0.5) * s; c.beginPath(); c.moveTo(cx, cy - s * 0.4); c.lineTo(cx + s * 0.4, cy); c.lineTo(cx, cy + s * 0.4); c.lineTo(cx - s * 0.4, cy); c.closePath(); c.fill(); } break; }
    case 13: { c.lineWidth = 4; const n = Math.round(4 * k), s = H / n; for (let i = 0; i < n; i++) { c.beginPath(); for (let x = 0; x <= W; x += 4) c.lineTo(x, i * s + s / 2 + Math.sin((x / W) * Math.PI * 2 * k * 1.5) * s * 0.3); c.stroke(); } break; }
    case 14: { const n = Math.round(2 * k), s = W / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const cx = (x + 0.5 + (y % 2) * 0.5) * s, cy = (y + 0.5) * s; for (let p = 0; p < 5; p++) { const a = (p * Math.PI * 2) / 5; c.beginPath(); c.arc(cx + Math.cos(a) * s * 0.17, cy + Math.sin(a) * s * 0.17, s * 0.13, 0, 7); c.fill(); } c.fillStyle = A; c.beginPath(); c.arc(cx, cy, s * 0.07, 0, 7); c.fill(); c.fillStyle = B; } break; }
    case 15: { const n = Math.round(3 * k), s = W / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (x + y) % 2; c.beginPath(); if (o) { c.moveTo(x * s, (y + 1) * s); c.lineTo((x + 1) * s, (y + 1) * s); c.lineTo((x + 1) * s, y * s); } else { c.moveTo(x * s, y * s); c.lineTo((x + 1) * s, y * s); c.lineTo(x * s, (y + 1) * s); } c.closePath(); c.fill(); } break; }
  }
}

/** Sudut jatuh ragdoll (rad, pada hips.rotation.x): fwd>0 jatuh tertelungkup ke depan, fwd<0 telentang ke belakang; big = salto penuh dulu. */
export function ragAngle(t, big, fwd) {
  const dir = fwd > 0 ? 1 : -1, total = Math.PI / 2 + (big ? 2 * Math.PI : 0), T = big ? 1.0 : 0.5, x = Math.min(1, t / T);
  return dir * total * (1 - (1 - x) * (1 - x));
}

export class Avatar {
  constructor(THREE, name, look) {
    this.THREE = THREE; this.name = name;
    this.look = cleanLook(look, name);
    this.shirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    this.sleeveMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x2c3a52, roughness: 0.9 });
    const shoe = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.85 });
    const sole = new THREE.MeshStandardMaterial({ color: 0xe9e6de, roughness: 0.9 });
    const hl0 = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.9 }), pantsCuff = new THREE.MeshStandardMaterial({ color: 0x25324a, roughness: 0.9 });
    const belt = new THREE.MeshStandardMaterial({ color: 0x1d1f23, roughness: 0.8 });
    this.skinMat = new THREE.MeshStandardMaterial({ color: 0xe0b48e, roughness: 0.8 });
    this.hairMat = new THREE.MeshStandardMaterial({ color: 0x2b1f18, roughness: 0.95 });
    const root = this.root = new THREE.Group();
    const part = (geo, m, x, y, z, parent = root) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); parent.add(me); return me; };
    const RB = (w, h, d, r) => roundBox(THREE, w, h, d, r);
    this.hips = new THREE.Group(); this.hips.position.set(0, 0.9, 0); root.add(this.hips);
    // badan: torso (baju bermotif), pinggang celana + sabuk, leher
    part(RB(0.46, 0.62, 0.25, 0.05), this.shirtMat, 0, 0.33, 0, this.hips);
    part(new THREE.BoxGeometry(0.47, 0.2, 0.26), pants, 0, 0.02, 0, this.hips);
    part(new THREE.BoxGeometry(0.48, 0.05, 0.27), belt, 0, 0.11, 0, this.hips);
    part(new THREE.CylinderGeometry(0.05, 0.058, 0.1, 8), this.skinMat, 0, 0.68, 0, this.hips);
    // detail badan: bahu membulat, kerah, bawah baju, saku celana, gesper, selangkangan
    for (const s of [-1, 1]) part(new THREE.SphereGeometry(0.095, 8, 6), this.sleeveMat, s * 0.25, 0.58, 0, this.hips).scale.set(1, 0.9, 1.1);
    part(new THREE.CylinderGeometry(0.075, 0.09, 0.05, 10, 1, true), this.sleeveMat, 0, 0.64, 0, this.hips).material = this.sleeveMat;
    part(RB(0.47, 0.05, 0.26, 0.02), this.sleeveMat, 0, 0.065, 0, this.hips);
    part(new THREE.BoxGeometry(0.07, 0.045, 0.012), new THREE.MeshStandardMaterial({ color: 0xc9b037, metalness: 0.6, roughness: 0.4 }), 0, 0.11, -0.139, this.hips);
    for (const s of [-1, 1]) part(new THREE.BoxGeometry(0.09, 0.07, 0.01), pants, s * 0.12, 0.0, -0.135, this.hips).scale.set(1, 1, 1);
    this.head = new THREE.Group(); this.head.position.set(0, 0.84, 0); this.head.rotation.y = Math.PI; this.hips.add(this.head);   // model dibangun menghadap -z; avatar menghadap +z
    part(new THREE.SphereGeometry(0.14, 12, 9), this.skinMat, 0, 0, 0, this.head);
    part(new THREE.SphereGeometry(0.095, 10, 7), this.skinMat, 0, -0.07, -0.045, this.head).scale.set(1, 0.85, 0.95);   // rahang & dagu
    for (const s of [-1, 1]) part(new THREE.SphereGeometry(0.03, 6, 5), this.skinMat, s * 0.075, -0.045, -0.105, this.head).scale.set(1, 0.8, 0.6);   // pipi
    // wajah (menghadap -z lokal): mata + highlight, alis, hidung, mulut, telinga
    const eye = new THREE.MeshBasicMaterial({ color: 0x1b1b1b }), hl = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const s of [-1, 1]) {
      const e = part(new THREE.SphereGeometry(0.02, 6, 4), eye, s * 0.05, 0.012, -0.126, this.head); e.scale.set(1, 1.25, 0.6);
      part(new THREE.SphereGeometry(0.0065, 4, 3), hl, s * 0.05 + 0.006, 0.02, -0.136, this.head);
      const br = part(new THREE.BoxGeometry(0.05, 0.012, 0.012), this.hairMat, s * 0.052, 0.05, -0.128, this.head); br.rotation.z = s * -0.12;
      part(new THREE.SphereGeometry(0.03, 6, 4), this.skinMat, s * 0.14, -0.005, 0.0, this.head).scale.set(0.5, 1, 0.8);   // telinga
    }
    part(new THREE.SphereGeometry(0.02, 6, 4), this.skinMat, 0, -0.018, -0.14, this.head).scale.set(0.9, 0.9, 0.8);             // hidung
    part(new THREE.BoxGeometry(0.05, 0.01, 0.01), new THREE.MeshBasicMaterial({ color: 0x7a3a30 }), 0, -0.06, -0.127, this.head);           // mulut
    this.hairGroup = new THREE.Group(); this.head.add(this.hairGroup);
    const limb = (x, pivotY) => { const g = new THREE.Group(); g.position.set(x, pivotY, 0); this.hips.add(g); return g; };
    // lengan: bahu & lengan baju (warna 1), lengan bawah & tangan (kulit)
    this.armL = limb(0.3, 0.58); this.armR = limb(-0.3, 0.58);
    for (const a of [this.armL, this.armR]) {
      part(new THREE.BoxGeometry(0.14, 0.33, 0.16), this.sleeveMat, 0, -0.14, 0, a);
      part(new THREE.BoxGeometry(0.105, 0.26, 0.125), this.skinMat, 0, -0.4, 0, a);
      part(new THREE.BoxGeometry(0.1, 0.1, 0.11), this.skinMat, 0, -0.56, 0, a);
      part(new THREE.BoxGeometry(0.15, 0.045, 0.17), this.sleeveMat, 0, -0.295, 0, a);                                     // manset lengan baju
      part(new THREE.BoxGeometry(0.095, 0.06, 0.1), this.skinMat, 0, -0.63, 0, a);                                       // jari-jari
      part(new THREE.BoxGeometry(0.03, 0.07, 0.04), this.skinMat, a === this.armL ? 0.055 : -0.055, -0.575, -0.04, a);     // ibu jari
    }
    // kaki: celana + sepatu bersol
    this.legL = limb(0.12, 0.0); this.legR = limb(-0.12, 0.0);
    for (const l of [this.legL, this.legR]) {
      part(RB(0.18, 0.78, 0.21, 0.05), pants, 0, -0.39, 0, l);
      part(RB(0.19, 0.1, 0.29, 0.04), shoe, 0, -0.82, -0.035, l);
      part(new THREE.BoxGeometry(0.2, 0.03, 0.3), sole, 0, -0.885, -0.035, l);
      part(new THREE.BoxGeometry(0.15, 0.04, 0.09), new THREE.MeshStandardMaterial({ color: 0x2d3138, roughness: 0.8 }), 0, -0.79, -0.1, l);   // ujung sepatu
      part(new THREE.BoxGeometry(0.11, 0.012, 0.07), hl0, 0, -0.775, -0.04, l);                                                              // tali sepatu
      part(new THREE.BoxGeometry(0.19, 0.05, 0.22), pantsCuff, 0, -0.76, 0, l);                                                              // lipatan ujung celana
      part(new THREE.BoxGeometry(0.16, 0.05, 0.02), pantsCuff, 0, -0.36, -0.11, l);                                                          // lutut
    }
    // label nama
    const tex = canvasTexture(THREE, 256, 64, (c, w, h) => {
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.roundRect ? c.roundRect(4, 8, w - 8, h - 16, 14) : c.rect(4, 8, w - 8, h - 16); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, w / 2, h / 2 + 1);
    });
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
    this.tag.scale.set(1.3, 0.33, 1); this.tag.position.y = 2.05; this.tag.renderOrder = 30; root.add(this.tag);
    this.t = 0; this.sit = false; this.driving = false;
    this.setLook(this.look);
  }

  /** Terapkan tampilan: gaya rambut, warna rambut, baju (motif + 2 warna), kulit. */
  setLook(look) {
    const L = this.look = cleanLook(look, this.name), THREE = this.THREE;
    this.skinMat.color.setHex(SKIN_TONES[L.sk]);
    this.hairMat.color.setHex(L.hc);
    this.sleeveMat.color.setHex(L.c1);
    if (this._hi) this._hi.dispose(); if (this._lo) this._lo.dispose(); this._lo = null; this._low = false;
    this.shirtMat.map = this._hi = pixelTexture(THREE, 128, 128, (c, w, h) => drawShirt(c, w, h, L.s % 16, Math.floor(L.s / 16), L.c1, L.c2));
    this.shirtMat.needsUpdate = true;
    // rambut
    const hg = this.hairGroup;
    while (hg.children.length) { const o = hg.children.pop(); if (o.geometry) o.geometry.dispose(); }
    buildHair(THREE, hg, this.hairMat, L.h);
  }

  /** Tekstur baju 25% bila avatar jauh/tidak terlihat. */
  setLod(low) {
    if (low === this._low) return; this._low = low;
    if (low && !this._lo) this._lo = lowResTexture(this.THREE, this._hi, LOD.tex);
    this.shirtMat.map = low ? this._lo : this._hi; this.shirtMat.needsUpdate = true;
  }

  /** anim: kecepatan jalan (m/s). Semua gerak diredam (damping eksponensial) agar peralihan diam/jalan/duduk halus. */
  update(dt, anim) {
    if (this.burning && !this.fx) this.fx = new Flames(this.THREE, this.root, { n: 14, rx: 0.32, ry: 0.85, rz: 0.26, cy: 0.9, size: 0.55 });   // pemain terbakar: api menempel di badan
    if (this.fx) this.fx.update(dt, !!this.burning);
    dt = Math.min(dt, 0.1);
    const st = this._st || (this._st = { w: 0, sit: 0, drv: 0, ph: 0, hy: 0.9, lL: 0, lR: 0, aL: 0, aR: 0 });
    const k = (r) => 1 - Math.exp(-r * dt);
    this.t += dt * (2 + anim * 1.6);
    st.w += (Math.min(1, anim / 2.2) - st.w) * k(9);                 // bobot jalan (0..1)
    st.sit += ((this.sit ? 1 : 0) - st.sit) * k(10);                  // 0 berdiri .. 1 duduk
    st.drv += ((this.driving ? 1 : 0) - st.drv) * k(8);
    st.lie = (st.lie || 0) + ((this.lying ? 1 : 0) - (st.lie || 0)) * k(6);
    st.ph += dt * (3.2 + anim * 1.25) * (0.5 + 0.5 * st.w);           // fase langkah: makin cepat bila lari
    const sw = Math.sin(st.ph) * st.w * 0.85, bob = Math.abs(Math.cos(st.ph)) * st.w * 0.035;
    const br = Math.sin(this.t * 1.3) * 0.012 * (1 - st.w) * (1 - st.sit);   // napas saat diam
    const T = (cur, tgt) => cur + (tgt - cur) * k(18);                // titik anggota badan mengikuti target (luwes)
    const sit = st.sit, seatArm = -0.35 - 0.75 * st.drv, hold = this.holding && !sit ? 1 : 0;
    const tLL = (1 - sit) * sw + sit * -1.45, tLR = (1 - sit) * -sw + sit * -1.45;
    const tAL = (1 - sit) * -sw * 0.8 + sit * seatArm, tAR = hold ? -1.15 : (1 - sit) * sw * 0.8 + sit * seatArm;
    st.lL = T(st.lL, tLL); st.lR = T(st.lR, tLR); st.aL = T(st.aL, tAL); st.aR = T(st.aR, tAR);
    const lie = st.lie, ay = this.actK ? (this.actT += dt) : 0;
    this.hips.position.y = (0.9 + (0.52 - 0.9) * sit + bob + br) * (1 - lie) + 0.17 * lie + Math.sin(this.t * 1.1) * 0.006 * lie;
    this.hips.rotation.x = -Math.PI / 2 * lie;
    if (lie > 0.01) { st.lL = T(st.lL, 0.06 * Math.sin(this.t * 0.4)); st.lR = T(st.lR, 0.12); st.aL = T(st.aL, 0.15); st.aR = T(st.aR, -0.12 * lie + 0.05); }
    // aksi singkat: tebas, tembak, nyalakan, makan, minum, petik, obat, taruh, ambil, lempar kayu, masak (masing-masing animasi sendiri)
    let ht = 0, lean = 0, aRo = null, aLo = null;
    if (this.actK && !lie) {
      const t = this.actT, K = this.actK, e = (x) => x * x * (3 - 2 * x), cl = (x) => Math.max(0, Math.min(1, x));
      if (K === 1) { const D = 0.5; if (t > D) this.actK = 0; else aRo = t < 0.16 ? -1.15 - 1.6 * e(cl(t / 0.16)) : -2.75 + 2.3 * e(cl((t - 0.16) / 0.14)) * (t < 0.3 ? 1 : 1) + (t > 0.3 ? 0.35 * e(cl((t - 0.3) / 0.2)) : 0); this.armL.rotation.z = 0.2; }
      else if (K === 2) { if (t > 0.35) this.actK = 0; else aRo = -1.5 - 0.35 * Math.max(0, 1 - t / 0.08); }
      else if (K === 3 || K === 4) { if (t > 0.6) this.actK = 0; else aRo = -1.3 - 0.25 * Math.sin(t / 0.6 * Math.PI); }
      else if (K === 5) { if (t > 1.2) this.actK = 0; else { const u = Math.sin(Math.min(1, t / 0.35) * Math.PI / 2) * (t > 0.9 ? 1 - (t - 0.9) / 0.3 : 1); aRo = -2.0 * u - 0.1; ht = 0.12 * u + 0.1 * Math.sin(t * 14) * u; } }   // makan: tangan ke mulut + mengunyah
      else if (K === 6) { if (t > 1.7) this.actK = 0; else { const u = e(cl(t / 0.4)) * (t > 1.35 ? 1 - e(cl((t - 1.35) / 0.35)) : 1); aRo = -2.25 * u - 0.1; ht = -0.38 * u; } }   // minum: botol ke mulut, kepala mendongak
      else if (K === 7) { if (t > 1.1) this.actK = 0; else { const u = e(cl(t / 0.35)) * (t > 0.7 ? 1 - e(cl((t - 0.7) / 0.4)) : 1); aRo = -3.0 * u; this.armR.rotation.z = -0.25 * u; ht = -0.25 * u; } }   // petik buah: raih ke atas
      else if (K === 8) { if (t > 1.5) this.actK = 0; else { const u = e(cl(t / 0.3)) * (t > 1.1 ? 1 - e(cl((t - 1.1) / 0.4)) : 1); aRo = -1.05 * u; this.armR.rotation.z = -0.6 * u; aLo = -0.5 * u; ht = 0.28 * u; } }   // obat: tangan ke dada/bahu, kepala menunduk
      else if (K === 9) { if (t > 0.7) this.actK = 0; else { const u = Math.sin(t / 0.7 * Math.PI); aRo = -0.9 - 0.7 * u; lean = 0.3 * u; ht = 0.2 * u; } }   // menaruh barang: membungkuk, tangan ke depan-bawah
      else if (K === 10) { if (t > 1.0) this.actK = 0; else { const u = Math.sin(t / 1.0 * Math.PI); aRo = -1.9 * u; aLo = -0.6 * u; lean = 0.75 * u; ht = -0.3 * u; } }   // mengambil dari tanah: membungkuk
      else if (K === 11) { if (t > 0.6) this.actK = 0; else aRo = t < 0.2 ? -0.2 - 0.9 * e(cl(t / 0.2)) : -1.1 + 1.0 * e(cl((t - 0.2) / 0.15)) * (t > 0.35 ? 1 - e(cl((t - 0.35) / 0.25)) : 1); }   // melempar kayu ke api
      else if (K === 13) { if (t > 2.4) this.actK = 0; else { const u = e(cl(t / 0.25)) * (t > 2.1 ? 1 - e(cl((t - 2.1) / 0.3)) : 1); aRo = -1.0 * u + 0.35 * Math.sin(t * 12) * u; aLo = -0.9 * u; lean = 0.35 * u; ht = 0.2 * u; } }   // menyedot air: tangan memompa, badan agak membungkuk
      else if (K === 12) { if (t > 4.5) this.actK = 0; else { aRo = -1.1 + 0.3 * Math.sin(t * 9); aLo = -0.5; lean = 0.25; ht = 0.2; } }   // memasak: mengaduk di atas api
    }
    // peralihan halus masuk/keluar aksi: bobot aksi naik-turun, lengan = campuran pose dasar & pose aksi (tanpa lompatan)
    if (aRo !== null) this._aR = aRo; if (aLo !== null) this._aL = aLo;
    this.actW = (this.actW || 0) + (((this.actK && !lie) ? 1 : 0) - (this.actW || 0)) * k(this.actK ? 16 : 11);
    this.leanV = (this.leanV || 0) + (lean - (this.leanV || 0)) * k(10);
    const aw = this.actW > 0.003 ? this.actW : 0;
    if (aw) { if (this._aR !== undefined) st.aRf = st.aR * (1 - aw) + this._aR * aw; if (aLo !== null || this._aLW) { this._aLW = aw; st.aLf = st.aL * (1 - aw) + (this._aL === undefined ? st.aL : this._aL) * aw; } }
    if (!aw) { st.aRf = undefined; st.aLf = undefined; this._aLW = 0; }
    if (!this.actK) { this.armL.rotation.z = 0; if (!aw) this.armR.rotation.z = 0; }
    if (this.leanV > 0.002) { this.hips.rotation.x += this.leanV; this.hips.position.y -= this.leanV * 0.1; }
    if (!(st.ragK > 0.003)) this.head.rotation.x += (ht - this.head.rotation.x) * k(12);
    this.legL.rotation.x = st.lL; this.legR.rotation.x = st.lR;
    this.armL.rotation.x = st.aLf !== undefined ? st.aLf : st.aL; this.armR.rotation.x = st.aRf !== undefined ? st.aRf : st.aR;
    // ragdoll (tertabrak): berputar di udara, anggota badan mengayun lalu lemas; bangkit pelan saat selesai
    if (st.ragK === undefined) { st.ragK = 0; st.ragA = 0; }
    if (this.rag) { this.rag.t += dt; st.ragA = ragAngle(this.rag.t, this.rag.big, this.rag.fwd); }
    st.ragK += ((this.rag ? 1 : 0) - st.ragK) * k(this.rag ? 40 : 4.5);
    if (st.ragK > 0.003) {
      const K = st.ragK, A = st.ragA * K, t = this.rag ? this.rag.t : 9, fl = Math.max(0, 1 - t / (this.rag && this.rag.big ? 1.4 : 0.9)), w = 2.2 * fl;
      this.hips.rotation.x = A; this.hips.rotation.z = Math.sin(t * 6) * 0.22 * fl * K;
      this.hips.position.y += (0.2 + 0.72 * Math.abs(Math.cos(A)) - this.hips.position.y) * K;
      this.legL.rotation.x = st.lL * (1 - K) + K * (Math.sin(t * 13) * w * 0.8 - 0.25); this.legR.rotation.x = st.lR * (1 - K) + K * (Math.sin(t * 13 + 2.1) * w * 0.8 - 0.05);
      this.armL.rotation.x = st.aL * (1 - K) + K * (Math.sin(t * 11 + 1) * w - 0.5); this.armR.rotation.x = st.aR * (1 - K) + K * (Math.sin(t * 11 + 3.2) * w - 0.2);
      this.armL.rotation.z = K * (0.55 + Math.sin(t * 9) * 0.5 * fl); this.armR.rotation.z = -K * (0.55 + Math.sin(t * 9 + 1.7) * 0.5 * fl);
      this.head.rotation.x = Math.sin(t * 10) * 0.35 * fl * K;
    } else { this.hips.rotation.z = 0; this.armR.rotation.z = 0; }
  }

  /** Mulai/akhiri ragdoll (dari flag pose). */
  setRag(on, fwd, big) { if (on && !this.rag) this.rag = { t: 0, fwd: fwd ? 1 : -1, big: !!big }; else if (!on) this.rag = null; }

  /** Pegang barang di tangan kanan (grp = THREE.Group atau null). Lengan terangkat ke depan. */
  setHeld(id, grp) {
    if (this.heldId === id) return; this.heldId = id;
    if (this.heldGrp) { this.armR.remove(this.heldGrp); this.heldGrp = null; }
    this.holding = !!grp;
    if (grp) { grp.position.set(0, -0.6, -0.08); grp.rotation.x = Math.PI / 2; this.armR.add(grp); this.heldGrp = grp; }
  }
  setSit(b, driving) { this.sit = b; this.driving = !!driving; }
  setLie(b, bed) { this.lying = !!b; this.onBed = !!bed; }
  /** Aksi singkat: 1 tebas kapak, 2 tembak, 3 korek, 4 taruh/siram, 5 makan/minum. */
  trigger(kind) { this.actK = kind; this.actT = 0; }
  setBodyVisible(b) { this.root.children.forEach((c) => { if (c !== this.tag) c.visible = b; }); }
  setTagVisible(b) { this.tag.visible = b; }
}

/** 16 gaya rambut dari bentuk dasar. Koordinat relatif pusat kepala (r=0.14); wajah menghadap -z. */
function buildHair(THREE, g, m, style) {
  const S = (r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 9) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 3)), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
  const B = (w, h, d, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  const C = (rt, rb, h, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 10), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  const K = (r, h, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  const cap = (r = 0.152, sy = 0.78, y = 0.025) => S(r, 0, y, 0.012, 1, sy, 1.03, 14);
  switch (style) {
    case 0: cap(); B(0.3, 0.035, 0.05, 0, 0.075, -0.125); break;                                     // pendek rapi + poni tipis
    case 1: cap(0.146, 0.66, 0.02); break;                                                           // cepak
    case 2: cap(); S(0.1, 0, 0.14, -0.075, 1.15, 0.8, 1.7); break;                                   // jambul
    case 3: cap(0.15, 0.7); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28, r = i % 3 === 0 ? 0 : 0.07 + (i % 2) * 0.03; K(0.032, 0.11 + (i % 3) * 0.02, Math.cos(a) * r, 0.17 + (i % 2) * 0.01, Math.sin(a) * r * 0.9, Math.sin(a) * 0.3, -Math.cos(a) * 0.3); } break;   // spike
    case 4: cap(); B(0.17, 0.05, 0.1, -0.06, 0.1, -0.1, 0, 0.35); B(0.04, 0.12, 0.2, 0.135, -0.02, 0.0); break;       // belah samping
    case 5: S(0.2, 0, 0.05, 0.06, 1, 0.95, 1, 14); break;                                          // afro
    case 6: cap(0.16, 0.8, 0.03); C(0.168, 0.17, 0.13, 0, -0.06, 0.03); B(0.31, 0.06, 0.04, 0, 0.065, -0.135); break; // bob
    case 7: cap(0.16, 0.8, 0.03); B(0.34, 0.5, 0.06, 0, -0.2, 0.125); B(0.05, 0.4, 0.2, 0.15, -0.08, 0.04); B(0.05, 0.4, 0.2, -0.15, -0.08, 0.04); B(0.3, 0.05, 0.04, 0, 0.07, -0.13); break;    // panjang lurus
    case 8: cap(); C(0.035, 0.045, 0.3, 0, -0.06, 0.2, 0.35); S(0.045, 0, 0.09, 0.15); break;         // kuncir kuda
    case 9: cap(); for (const s of [-1, 1]) { S(0.05, s * 0.17, 0.02, 0.02); C(0.03, 0.04, 0.26, s * 0.18, -0.12, 0.02, 0, s * 0.12); } break;      // kuncir dua
    case 10: cap(0.15, 0.7); S(0.075, 0, 0.17, 0.04, 1, 1, 1); break;                               // cepol
    case 11: cap(0.146, 0.5, 0.0); B(0.045, 0.1, 0.27, 0, 0.14, 0.01); B(0.045, 0.06, 0.1, 0, 0.1, -0.12); break;        // mohawk
    case 12: cap(0.16, 0.82, 0.03); B(0.3, 0.09, 0.05, 0, 0.055, -0.13, 0.25); C(0.165, 0.17, 0.16, 0, -0.09, 0.04); B(0.04, 0.22, 0.12, 0.147, -0.02, -0.02); B(0.04, 0.22, 0.12, -0.147, -0.02, -0.02); break;   // poni + panjang
    case 13: for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, r = 0.12 + (i % 2) * 0.03; S(0.058, Math.cos(a) * r, 0.02 + (i % 3) * 0.045, Math.sin(a) * r * 0.9 + 0.01, 1, 1, 1, 8); } S(0.12, 0, 0.1, 0.0, 1, 0.7, 1); break;   // keriting
    case 14: S(0.148, 0, -0.01, 0.01, 1, 0.55, 1.0, 14).position.y = -0.0; for (const s of [-1, 1]) B(0.03, 0.08, 0.16, s * 0.14, -0.01, 0.02); B(0.2, 0.09, 0.05, 0, -0.1, -0.12); B(0.1, 0.11, 0.05, 0, -0.17, -0.11); break;   // botak + jenggot
    case 15: cap(0.158, 0.8, 0.03); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { S(0.035, s * 0.075, 0.0 - i * 0.07, 0.15 + (i % 2) * 0.012, 1, 1.4, 1, 8); } for (let i = 0; i < 5; i++) S(0.034, 0, -0.01 - i * 0.07, 0.17 + (i % 2) * 0.014, 1, 1.3, 1, 8); break;   // kepang
    default: cap();
  }
  if ([0, 1, 2, 4].includes(style)) { for (const x of [-1, 1]) B(0.03, 0.075, 0.05, x * 0.133, -0.02, -0.04); for (let i = -2; i <= 2; i++) B(0.012, 0.01, 0.15, i * 0.045, 0.108 - Math.abs(i) * 0.012, -0.01, 0, i * 0.12); }   // cambang & guratan helai
}
