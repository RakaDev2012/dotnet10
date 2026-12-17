// van-interior.js - interior campervan (satuan model; lantai y = FLOOR_Y) dan 4 panel surya atap. Dipanggil dari render-van.js.
// Tata letak mengikuti COLLIDERS/SEATS di van-layout.js: dapur kanan-belakang (oven di OVEN), bangku makan kanan + meja, bangku kiri belakang pintu geser, kasur belakang.
import { FLOOR_Y as F, OVEN } from './van-layout.js';
import { pixelTexture } from './util3d.js';
import { mulberry32 } from './noise.js';

export function buildInterior(THREE, B) {
  const out = { lampMats: [], ovenGlass: null, ovenLight: null, batt: null };
  const matCache = new Map(), list = [];   // bahan di-cache (warna+opsi sama = 1 bahan) & semua mesh dicatat untuk digabung per bahan
  const mat = (color, o = {}) => { const k = color + JSON.stringify(o); let m = matCache.get(k); if (!m) { m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, o)); matCache.set(k, m); } return m; };
  const add = (g, m, x, y, z, parent = B) => { const me = new THREE.Mesh(g, m); me.position.set(x, y, z); parent.add(me); list.push(me); return me; };
  const box = (w, h, d, m, x, y, z, parent = B) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, parent);
  const cyl = (r, h, m, x, y, z, rx = 0, rz = 0, parent = B, seg = 14) => { const me = add(new THREE.CylinderGeometry(r, r, h, seg), m, x, y, z, parent); me.rotation.x = rx; me.rotation.z = rz; return me; };
  const tex = (n, w, h, draw, rep) => { const t = pixelTexture(THREE, w, h, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); return t; };

  // ---------------- bahan
  const wood = mat(0xb08a5c, { roughness: 0.8 }), woodD = mat(0x7c5a38, { roughness: 0.8 }), cream = mat(0xece4d0, { roughness: 0.9 });
  const dark = mat(0x2b2e33, { roughness: 0.6, metalness: 0.3 }), steel = mat(0xc4c9cf, { roughness: 0.3, metalness: 0.8 }), black = mat(0x15161a, { roughness: 0.5 });
  const fab = mat(0x4b6a8a, { roughness: 0.95 }), fabD = mat(0x344a63, { roughness: 0.95 }), leather = mat(0x2f3b4c, { roughness: 0.85 });
  const white = mat(0xf2f0ea, { roughness: 0.5 }), counter = mat(0x3a3d42, { roughness: 0.35, metalness: 0.15 });
  const floorT = tex(16, 32, 32, (c, w, h) => { const r = mulberry32(7); c.fillStyle = '#a98258'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { c.fillStyle = 'rgba(60,36,16,0.6)'; c.fillRect(0, y, w, 1); const o = (y / 8) % 2 ? 16 : 0; c.fillRect(o, y, 1, 8); } for (let i = 0; i < 40; i++) { const v = 130 + (r() * 50) | 0; c.fillStyle = `rgba(${v},${(v * 0.72) | 0},${(v * 0.45) | 0},0.5)`; c.fillRect((r() * w) | 0, (r() * h) | 0, 3, 1); } }, [2, 5]);
  const rugT = tex(16, 32, 32, (c, w, h) => { c.fillStyle = '#7d3b3b'; c.fillRect(0, 0, w, h); c.fillStyle = '#e6d6b8'; c.fillRect(2, 2, w - 4, 2); c.fillRect(2, h - 4, w - 4, 2); c.fillRect(2, 2, 2, h - 4); c.fillRect(w - 4, 2, 2, h - 4); c.fillStyle = '#c9a15a'; for (let i = 8; i < h - 6; i += 8) c.fillRect(8, i, w - 16, 2); });

  // ---------------- lantai: papan kayu + karpet; kabin depan: karet hitam
  const fl = box(2.04, 0.006, 3.6, new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.8 }), 0, F + 0.004, -0.75);
  box(0.9, 0.007, 1.3, new THREE.MeshStandardMaterial({ map: rugT, roughness: 1 }), -0.12, F + 0.008, -0.12);
  box(2.0, 0.006, 1.0, mat(0x232428, { roughness: 0.95 }), 0, F + 0.004, 1.3);

  // ---------------- panel dinding kayu rendah + list (hindari bukaan pintu: kiri z -0.8..0.72 & 0.9..1.78; kanan 0.9..1.78)
  const wall = (side, z0, z1) => { const L = z1 - z0, zc = (z0 + z1) / 2; box(0.03, 0.62, L, wood, side * 1.045, F + 0.34, zc); box(0.04, 0.035, L, woodD, side * 1.04, F + 0.66, zc); box(0.04, 0.05, L, woodD, side * 1.04, F + 0.03, zc); };
  wall(-1, -2.5, 0.88); wall(1, -2.5, -0.82);

  // ---------------- kabin depan: dasbor, panel instrumen, layar tengah (baterai), ventilasi, pedal, kunci, kaca spion dalam
  const dash = mat(0x34373d, { roughness: 0.75 });
  box(2.0, 0.06, 0.5, dash, 0, 1.58, 1.6); box(1.96, 0.2, 0.04, mat(0x25272b, { roughness: 0.9 }), 0, 1.4, 1.37);   // bibir atas & panel lutut
  const pod = box(0.46, 0.2, 0.1, black, -0.55, 1.68, 1.46); pod.rotation.x = 0.35;   // sama arah dengan muka layar instrumen (menghadap sopir)
  const gcv = document.createElement('canvas'); gcv.width = 128; gcv.height = 64; const gx = gcv.getContext('2d');
  const gt = new THREE.CanvasTexture(gcv);
  const draw = (pct, kw, spd) => {
    gx.fillStyle = '#04090d'; gx.fillRect(0, 0, 128, 64);
    gx.strokeStyle = '#22d3ee'; gx.lineWidth = 3; gx.beginPath(); gx.arc(34, 38, 22, Math.PI * 0.8, Math.PI * 2.2); gx.stroke();
    gx.fillStyle = '#fff'; gx.font = 'bold 15px sans-serif'; gx.textAlign = 'center'; gx.fillText(Math.round(spd), 34, 42);
    gx.font = '8px sans-serif'; gx.fillStyle = '#7dd3fc'; gx.fillText('km/h', 34, 52);
    const col = pct > 40 ? '#4ade80' : pct > 15 ? '#facc15' : '#f87171';
    gx.strokeStyle = '#6b7280'; gx.lineWidth = 1; gx.strokeRect(66, 14, 52, 20); gx.fillStyle = col; gx.fillRect(68, 16, Math.max(0, 48 * pct / 100), 16);
    gx.fillStyle = '#fff'; gx.font = 'bold 13px sans-serif'; gx.textAlign = 'center'; gx.fillText(pct.toFixed(1) + '%', 92, 50);
    gx.font = '9px sans-serif'; gx.fillStyle = kw >= 0 ? '#facc15' : '#fca5a5'; { const A = Math.abs(kw), s = A >= 1e6 ? (A / 1e6).toFixed(1) + ' GW' : A >= 1000 ? (A / 1000).toFixed(1) + ' MW' : A >= 100 ? Math.round(A) + ' kW' : A.toFixed(1) + ' kW'; gx.fillText((kw >= 0 ? '+' : '\u2212') + s, 92, 61); }
    gt.needsUpdate = true;
  };
  draw(80, 0, 0);
  const gm = new THREE.MeshBasicMaterial({ map: gt });
  const gface = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.17), gm); gface.position.set(-0.55, 1.68, 1.4); gface.rotation.x = -0.35 + Math.PI * 0 ; gface.rotation.y = Math.PI; B.add(gface);
  gface.rotation.set(0.35 - 0 , Math.PI, 0); gface.position.set(-0.55, 1.685, 1.405);
  out.batt = { draw, last: '' };
  box(0.34, 0.2, 0.06, black, 0.0, 1.56, 1.42);   // layar tengah (gelap bila mati)
  box(0.3, 0.16, 0.01, mat(0x0b2233, { emissive: 0x0a3a55, emissiveIntensity: 0.6 }), 0, 1.56, 1.388);
  for (const x of [-0.25, 0.25, 0.85]) for (let i = 0; i < 3; i++) box(0.16, 0.012, 0.02, black, x, 1.5 + i * 0.03, 1.385);
  box(0.4, 0.2, 0.04, mat(0x2a2c31), 0.55, 1.42, 1.37); box(0.03, 0.04, 0.02, steel, 0.55, 1.42, 1.345);   // laci dasbor
  box(0.03, 0.03, 0.14, black, -0.37, 1.33, 1.38);   // tuas lampu/wiper (kolom setir ada di render-van.js)
  box(0.12, 0.012, 0.18, black, -0.6, F + 0.06, 1.45).rotation.x = 0.5; box(0.07, 0.012, 0.16, black, -0.78, F + 0.06, 1.45).rotation.x = 0.5; box(0.07, 0.012, 0.16, black, -0.44, F + 0.06, 1.45).rotation.x = 0.5;   // pedal
  box(0.16, 0.1, 0.04, black, 0, 2.2, 1.78); cyl(0.012, 0.14, dark, 0, 2.28, 1.78);                             // kaca spion dalam
  for (const s of [-1, 1]) { box(0.4, 0.015, 0.22, fabD, s * 0.55, 2.3, 1.7).rotation.x = 0.1; }               // sun visor
  // panel pintu depan
  for (const s of [-1, 1]) { box(0.035, 0.5, 0.84, mat(0x2d3139), s * 1.045, F + 0.45, 1.34); box(0.05, 0.05, 0.2, steel, s * 1.03, F + 0.62, 1.4); box(0.04, 0.05, 0.12, black, s * 1.03, F + 0.46, 1.0); }

  // ---------------- kursi kabin (sopir 0 & penumpang 1): bantal, sandaran, headrest, sabuk, sandaran tangan
  for (const [x, ex] of [[-0.55, -1], [0.55, 1]]) {
    const g = new THREE.Group(); g.position.set(x, F, 1.15); B.add(g);
    box(0.52, 0.12, 0.54, leather, 0, 0.36, 0, g); box(0.5, 0.1, 0.1, fabD, 0, 0.44, 0.22, g);                      // dudukan + lengkung depan
    box(0.1, 0.32, 0.4, dark, 0, 0.18, 0, g); box(0.5, 0.06, 0.3, dark, 0, 0.04, 0, g);                              // kaki + rel
    box(0.52, 0.66, 0.13, leather, 0, 0.78, -0.24, g); box(0.1, 0.62, 0.1, fabD, -0.23, 0.78, -0.2, g); box(0.1, 0.62, 0.1, fabD, 0.23, 0.78, -0.2, g);   // sandaran + bolster
    box(0.3, 0.2, 0.1, leather, 0, 1.2, -0.24, g); cyl(0.012, 0.1, steel, -0.08, 1.08, -0.24, 0, 0, g); cyl(0.012, 0.1, steel, 0.08, 1.08, -0.24, 0, 0, g);   // headrest
    box(0.06, 0.04, 0.3, fabD, -ex * 0.27, 0.58, -0.05, g);                                                           // sandaran tangan sisi pintu
    const belt = box(0.05, 0.62, 0.012, mat(0x1c1d20), ex * -0.12, 0.8, -0.32, g); belt.rotation.z = ex * 0.45;
  }
  box(0.28, 0.1, 0.5, dark, 0, F + 0.18, 1.1);                                                                       // konsol tengah
  cyl(0.03, 0.05, steel, 0, F + 0.27, 1.0); box(0.05, 0.08, 0.05, black, 0, F + 0.31, 1.0);                          // tuas gigi

  // ---------------- bangku makan kanan (dinding -x): 2 bantal, sandaran, laci penyimpanan, sandaran tangan
  box(0.5, 0.34, 1.62, wood, -0.8, F + 0.17, -0.1); box(0.46, 0.02, 1.62, woodD, -0.8, F + 0.35, -0.1);
  for (const z of [0.3, -0.55]) { box(0.5, 0.12, 0.74, fab, -0.8, F + 0.4, z); box(0.08, 0.5, 0.7, fab, -1.0, F + 0.8, z); box(0.03, 0.4, 0.55, fabD, -0.96, F + 0.82, z); }
  box(0.52, 0.06, 0.03, woodD, -0.8, F + 0.34, 0.72); box(0.46, 0.2, 0.03, fab, -0.8, F + 0.46, -0.9);               // pegangan & sandaran samping
  for (const z of [0.3, -0.55]) box(0.012, 0.3, 0.3, steel, -0.545, F + 0.17, z);                                    // gagang laci
  // meja lipat: papan, tepi, kaki tunggal + dasar, benda di atas meja
  box(0.46, 0.04, 1.28, wood, -0.3, F + 0.74, -0.12); box(0.47, 0.025, 1.3, woodD, -0.3, F + 0.725, -0.12);
  cyl(0.03, 0.7, dark, -0.3, F + 0.37, -0.12); cyl(0.14, 0.02, dark, -0.3, F + 0.02, -0.12);
  box(0.16, 0.012, 0.16, white, -0.3, F + 0.766, 0.2); cyl(0.04, 0.09, mat(0xd24a3a, { roughness: 0.5 }), -0.22, F + 0.81, -0.35); cyl(0.032, 0.015, mat(0x3a2a1a), -0.22, F + 0.86, -0.35);   // piring + cangkir kopi
  box(0.1, 0.02, 0.14, mat(0xf0e6d0), -0.34, F + 0.77, -0.55); cyl(0.03, 0.06, mat(0x2f8f5a), -0.36, F + 0.8, 0.45);

  // ---------------- bangku kiri belakang pintu geser + penyimpanan
  box(0.56, 0.34, 0.66, wood, 0.76, F + 0.17, -1.25); box(0.5, 0.12, 0.62, fab, 0.76, F + 0.4, -1.25); box(0.08, 0.46, 0.62, fab, 1.0, F + 0.78, -1.25);
  box(0.012, 0.2, 0.3, steel, 0.47, F + 0.17, -1.25); box(0.3, 0.08, 0.2, mat(0xc99a5a, { roughness: 1 }), 0.8, F + 0.5, -1.1);   // gagang laci + bantal kecil
  box(0.3, 0.34, 0.1, mat(0x7a5a3a, { roughness: 0.9 }), 0.95, F + 1.2, -1.5); box(0.22, 0.26, 0.012, mat(0xe8e2cf), 0.95, F + 1.2, -1.449);   // papan tulis/bingkai di dinding

  // ---------------- dapur (kanan belakang): kabinet, meja dapur, bak cuci, kompor, OVEN LISTRIK, rak atas
  const kx = -0.8;   // pusat x kabinet (x -1.06 .. -0.54)
  box(0.52, 0.86, 0.62, wood, kx, F + 0.43, -1.35);                                                                  // badan
  box(0.58, 0.04, 0.68, counter, kx, F + 0.88, -1.35); box(0.02, 0.1, 0.68, counter, -1.07, F + 0.95, -1.35);        // meja + backsplash
  box(0.26, 0.018, 0.26, steel, kx - 0.04, F + 0.905, -1.58); box(0.2, 0.03, 0.2, black, kx - 0.04, F + 0.9, -1.58);   // bak cuci
  cyl(0.014, 0.2, steel, -1.0, F + 1.02, -1.58); box(0.14, 0.014, 0.014, steel, -0.94, F + 1.11, -1.58); cyl(0.016, 0.03, steel, -0.9, F + 1.1, -1.58);   // keran
  for (const z of [-1.22, -1.4]) { cyl(0.075, 0.01, mat(0x101014, { roughness: 0.3, metalness: 0.4 }), kx + 0.02, F + 0.91, z); const ring = add(new THREE.TorusGeometry(0.05, 0.006, 6, 20), mat(0xff5a36, { emissive: 0xff3a10, emissiveIntensity: 0.0 }), kx + 0.02, F + 0.918, z); ring.rotation.x = Math.PI / 2; (out.rings = out.rings || []).push(ring); }   // kompor induksi
  // muka kabinet menghadap +x (x = -0.54): laci atas, pintu oven, laci bawah
  const fx = -0.535;
  box(0.014, 0.12, 0.58, woodD, fx, F + 0.78, -1.35); box(0.014, 0.012, 0.3, steel, fx + 0.012, F + 0.78, -1.35);       // laci atas + gagang
  box(0.02, 0.38, 0.54, mat(0x24262b, { roughness: 0.4, metalness: 0.4 }), fx, F + 0.47, -1.35);                       // bingkai oven (baja)
  const og = mat(0x15110c, { roughness: 0.1, metalness: 0.2, emissive: 0xff8a2a, emissiveIntensity: 0 }); out.ovenGlass = og;
  box(0.012, 0.26, 0.42, og, fx + 0.012, F + 0.46, -1.35);                                                              // kaca oven
  cyl(0.012, 0.44, steel, fx + 0.04, F + 0.63, -1.35, Math.PI / 2, 0, B, 8).rotation.set(Math.PI / 2, 0, 0); box(0.03, 0.03, 0.03, steel, fx + 0.03, F + 0.63, -1.58); box(0.03, 0.03, 0.03, steel, fx + 0.03, F + 0.63, -1.12);   // gagang oven
  for (const z of [-1.5, -1.42, -1.28, -1.2]) cyl(0.017, 0.02, steel, fx + 0.012, F + 0.68, z, 0, Math.PI / 2, B, 10);   // knob
  box(0.012, 0.03, 0.05, mat(0x35e08a, { emissive: 0x35e08a, emissiveIntensity: 0.9 }), fx + 0.01, F + 0.665, -1.12);    // lampu indikator daya
  // (lampu titik oven dihapus: cahaya oven cukup dari kaca emisif; satu lampu dinamis lebih sedikit = shader seluruh dunia lebih ringan)
  box(0.014, 0.2, 0.58, woodD, fx, F + 0.16, -1.35); box(0.014, 0.012, 0.3, steel, fx + 0.012, F + 0.2, -1.35);          // laci bawah
  // rak dinding atas dapur + rak rempah
  box(0.3, 0.34, 0.62, woodD, -0.9, F + 1.62, -1.35); box(0.012, 0.28, 0.54, wood, -0.745, F + 1.62, -1.35); box(0.012, 0.03, 0.2, steel, -0.738, F + 1.62, -1.35);
  box(0.12, 0.02, 0.4, wood, -1.0, F + 1.1, -0.98); for (let i = 0; i < 3; i++) cyl(0.022, 0.07, mat([0xc23b3b, 0x3b8f4a, 0xd9a43a][i]), -1.0, F + 1.145, -0.84 - i * 0.12);

  // ---------------- kasur belakang: rangka + kasur + selimut + 2 bantal + sandaran kepala + rak & lampu baca
  box(1.96, 0.3, 0.86, wood, 0, F + 0.15, -2.15); box(1.9, 0.012, 0.8, woodD, 0, F + 0.31, -2.15);
  box(1.88, 0.2, 0.84, mat(0xe9eef4, { roughness: 1 }), 0, F + 0.42, -2.15);
  box(1.88, 0.07, 0.56, mat(0x4f7a9a, { roughness: 1 }), 0, F + 0.55, -2.0); box(1.88, 0.05, 0.12, mat(0x6a93b3, { roughness: 1 }), 0, F + 0.56, -1.72);   // selimut + lipatan
  for (const x of [-0.45, 0.45]) { const p = box(0.6, 0.12, 0.28, mat(0xfaf3e6, { roughness: 1 }), x, F + 0.56, -2.4); p.rotation.x = -0.12; }
  // perpanjangan kasur (lipat) ke arah lorong: dua orang bisa rebahan penuh
  box(1.0, 0.3, 0.7, wood, 0, F + 0.15, -1.37); box(0.96, 0.012, 0.66, woodD, 0, F + 0.31, -1.37); box(0.96, 0.2, 0.68, mat(0xe9eef4, { roughness: 1 }), 0, F + 0.42, -1.37); box(0.96, 0.05, 0.4, mat(0x4f7a9a, { roughness: 1 }), 0, F + 0.55, -1.45);
  box(1.96, 0.7, 0.05, woodD, 0, F + 0.7, -2.58); box(1.84, 0.5, 0.012, fabD, 0, F + 0.74, -2.545);                      // sandaran kepala
  for (const x of [-0.4, 0.4]) { box(0.1, 0.04, 0.1, steel, x, F + 1.25, -2.48); const lt = box(0.07, 0.015, 0.07, mat(0xfff2c0, { emissive: 0xfff1b0, emissiveIntensity: 0.1 }), x, F + 1.225, -2.48); out.lampMats.push(lt.material); }
  box(1.9, 0.05, 0.4, wood, 0, F + 1.45, -2.38); box(1.9, 0.18, 0.012, woodD, 0, F + 1.54, -2.19);                       // rak atas di atas kasur
  box(0.4, 0.07, 0.28, mat(0x3a5a7a), -0.45, F + 1.51, -2.38); box(0.3, 0.1, 0.2, mat(0x8a6a4a), 0.4, F + 1.53, -2.38);   // barang di rak

  // ---------------- langit-langit: strip LED, lampu kubah, kisi ventilasi
  for (const z of [-0.2, -1.4]) { const m = mat(0xfff6d8, { emissive: 0xfff1b0, emissiveIntensity: 0.1 }); box(0.34, 0.03, 0.34, m, 0, 2.43, z); box(0.38, 0.015, 0.38, white, 0, 2.445, z); out.lampMats.push(m); }
  { const m = mat(0xdff6ff, { emissive: 0xbfeaff, emissiveIntensity: 0.05 }); box(0.04, 0.012, 2.6, m, 0, 2.448, -0.6); out.lampMats.push(m); }
  box(0.4, 0.014, 0.4, black, 0, 2.446, -2.1); for (let i = 0; i < 4; i++) box(0.34, 0.016, 0.012, steel, 0, 2.44, -2.2 + i * 0.07);

  // ---------------- tirai jendela (diikat) + pegangan langit-langit + sakelar
  for (const [x, z] of [[1.035, -1.75], [1.035, -0.95], [-1.035, -1.2], [-1.035, 0.55]]) { box(0.02, 0.62, 0.16, mat(0xd8c39a, { roughness: 1 }), x, 1.75, z); box(0.02, 0.62, 0.16, mat(0xd8c39a, { roughness: 1 }), x, 1.75, z + 0.6); box(0.02, 0.025, 0.8, steel, x, 2.1, z + 0.3); }
  for (const s of [-1, 1]) box(0.03, 0.03, 0.34, black, s * 0.95, 2.28, 0.9);
  box(0.06, 0.1, 0.02, white, 1.045, F + 0.9, -1.55).rotation.y = Math.PI / 2; box(0.03, 0.04, 0.012, steel, 1.03, F + 0.9, -1.55);

  // ---------------- 4 panel surya di atap (2 x 2), rangka aluminium + sel biru 64x64 + rel penyangga
  const cellT = tex(16, 32, 32, (c, w, h) => { c.fillStyle = '#122a52'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d4a8c'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) c.fillRect(x * 8 + 1, y * 8 + 1, 6, 6); c.fillStyle = 'rgba(190,210,240,0.55)'; for (let i = 0; i < 4; i++) { c.fillRect(i * 8 + 3, 0, 1, h); } c.fillStyle = '#9fb4d0'; for (let i = 0; i <= 4; i++) c.fillRect(0, Math.min(h - 1, i * 8), w, 1); }, [3, 5]);
  const cellM = new THREE.MeshStandardMaterial({ map: cellT, roughness: 0.22, metalness: 0.35 });
  const frameM = mat(0xaab0b8, { roughness: 0.4, metalness: 0.8 }), railM = mat(0x23262a, { roughness: 0.5, metalness: 0.5 });
  out.panels = [];
  for (const x of [-0.43, 0.43]) for (const z of [-0.12, -1.62]) {
    const g = new THREE.Group(); g.position.set(x, 2.545, z); B.add(g);
    box(0.78, 0.03, 1.4, frameM, 0, 0, 0, g); const face = box(0.7, 0.012, 1.32, cellM, 0, 0.018, 0, g); face.userData.solar = true;
    box(0.7, 0.04, 0.03, railM, 0, -0.03, 0.5, g); box(0.7, 0.04, 0.03, railM, 0, -0.03, -0.5, g);
    out.panels.push(g);
  }
  box(0.14, 0.05, 0.1, black, 0, 2.55, -2.35); cyl(0.012, 0.3, black, 0, 2.52, -2.2, Math.PI / 2, 0);   // kotak pengontrol + kabel
  // ---------------- optimisasi: gabungkan semua mesh statis per bahan jadi 1 mesh (draw call & beban CPU turun drastis)
  B.updateWorldMatrix(true, true);   // juga memperbarui induk (root berskala) agar invers konsisten
  const keep = new Set(out.rings || []);
  const inv = new THREE.Matrix4().copy(B.matrixWorld).invert(), tmp = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  const groups = new Map();
  for (const me of list) {
    if (keep.has(me)) continue;
    me.updateWorldMatrix(true, false);
    let a = groups.get(me.material); if (!a) groups.set(me.material, a = []); a.push(me);
  }
  for (const [m, meshes] of groups) {
    let nv = 0, ni = 0; for (const me of meshes) { nv += me.geometry.attributes.position.count; ni += me.geometry.index.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni); let vo = 0, io = 0;
    for (const me of meshes) {
      const g = me.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv;
      tmp.multiplyMatrices(inv, me.matrixWorld); nm.getNormalMatrix(tmp);
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(tmp); P.set([v.x, v.y, v.z], (vo + i) * 3);
        v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); N.set([v.x, v.y, v.z], (vo + i) * 3);
        U[(vo + i) * 2] = ua.getX(i); U[(vo + i) * 2 + 1] = ua.getY(i);
      }
      for (let i = 0; i < g.index.count; i++) I[io + i] = g.index.getX(i) + vo;
      vo += pa.count; io += g.index.count;
      me.parent.remove(me); g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setIndex(new THREE.BufferAttribute(I, 1));
    geo.computeBoundingSphere(); const mm = new THREE.Mesh(geo, m); mm.userData.merged = true; B.add(mm);
  }
  return out;
}
