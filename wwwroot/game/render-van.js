// render-van.js - model camper van prosedural DENGAN interior (dinding berlubang jendela, kursi, meja, kasur, setir).
import { VAN, VAN_SCALE as S } from './config.js';
import { wheelGeometry, steeringGeometry } from './vehicle-models.js';
import { canvasTexture, mergeStaticChildren } from './util3d.js';
import { buildVanBody } from './van-body.js';
import { FLOOR_Y, DOORS } from './van-layout.js';
import { buildInterior } from './van-interior.js';

export class VanModel {
  constructor(THREE, scene, q) {
    this.THREE = THREE;
    const root = new THREE.Group(); root.rotation.order = 'YXZ'; root.scale.setScalar(S); this.root = root;   // seluruh model (badan, interior, roda) diperbesar S; koordinat di file ini = satuan model
    const B = this.body = new THREE.Group(); root.add(B);
    const mat = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.7, metalness: 0.0 }, o));
    const add = (parent, g, m, x = 0, y = 0, z = 0) => { const me = new THREE.Mesh(g, m); me.position.set(x, y, z); parent.add(me); return me; };
    const box = (parent, w, h, d, m, x, y, z) => add(parent, new THREE.BoxGeometry(w, h, d), m, x, y, z);
    const W = VAN.WIDTH;


    const dark = mat(0x2b2e33, { roughness: 0.7, metalness: 0.2 });
    const wood = mat(0x9b7650, { roughness: 0.8 });
    const glassM = new THREE.MeshStandardMaterial({ color: 0x86a9bd, transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });

    // ================= EKSTERIOR: satu cangkang mulus (van-body.js) + detail =================
    const white = mat(0xf4f2ea, { roughness: 0.45 }), chrome = mat(0xd8dde3, { roughness: 0.22, metalness: 0.75 });
    const tealD = mat(0x2a8c8a, { roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide });
    const HW = W / 2;
    const shell = buildVanBody(THREE);
    // bukaan pintu: bagian dinding di area pintu dibuang (discard) saat pintu terbuka, jadi interior terlihat dari luar
    const doorU = { s: { value: 0 }, l: { value: 0 }, r: { value: 0 } }; this.doorU = doorU;
    const conds = DOORS.map((d) => `(uD${d.id} > 0.5 && ${d.side > 0 ? 'vDP.x > 0.9' : 'vDP.x < -0.9'} && abs(vDP.z - ${(d.z).toFixed(3)}) < ${(d.hz).toFixed(3)} && vDP.y > 0.62 && vDP.y < ${d.y1.toFixed(2)})`).join(' || ');
    const cut = (m, sc, oy, key) => {
      m.onBeforeCompile = (sh) => {
        for (const d of DOORS) sh.uniforms['uD' + d.id] = doorU[d.id];
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDP;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvDP = position * vec3(${sc[0]}, ${sc[1]}, ${sc[2]}) + vec3(0.0, ${oy}, 0.0);`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDP; uniform float uDs, uDl, uDr;').replace('void main() {', `void main() {\n  if (${conds}) discard;`);
      };
      m.customProgramCacheKey = () => 'vandoor-' + key; return m;
    };
    const skin = new THREE.Mesh(shell.body, cut(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.12 }), [1, 1, 1], 0, 'skin'));
    B.add(skin);
    const lining = new THREE.Mesh(shell.body, cut(new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.9, side: THREE.BackSide }), [0.985, 0.99, 0.997], (1.45 * (1 - 0.99)).toFixed(5), 'lining'));   // sisi dalam dinding
    lining.scale.set(0.985, 0.99, 0.997); lining.position.y = 1.45 * (1 - 0.99); B.add(lining);
    const glassC = cut(glassM.clone(), [1, 1, 1], 0, 'glass'); B.add(new THREE.Mesh(shell.glass, glassC));
    // lis krom: sabuk, bingkai kaca depan, rel pintu geser
    box(B, 0.02, 0.025, 5.0, chrome, HW + 0.004, 1.385, -0.35); box(B, 0.02, 0.025, 5.0, chrome, -HW - 0.004, 1.385, -0.35);
    for (const s of [-1, 1]) { box(B, 0.02, 0.02, 4.6, dark, s * (HW + 0.003), 0.98, -0.1); }
    // pintu geser (kiri +x) dan pintu depan: garis celah, pegangan krom
    for (const z of [-0.8, 0.72]) box(B, 0.015, 1.3, 0.02, dark, HW + 0.004, 1.0, z);
    box(B, 0.015, 0.02, 1.52, dark, HW + 0.004, 0.62, -0.04); box(B, 0.015, 0.02, 1.52, dark, HW + 0.004, 1.64, -0.04);
    // pintu geser: panel yang bergeser ke belakang; lubang gelap tampak saat terbuka
    this.doorPanel = new THREE.Group(); this.doorPanel.position.set(HW + 0.014, 0, 0); B.add(this.doorPanel);
    box(this.doorPanel, 0.03, 0.62, 1.5, white, 0, 0.93, -0.04); box(this.doorPanel, 0.03, 0.4, 1.5, mat(0x24323c, { roughness: 0.15, metalness: 0.3 }), 0, 1.44, -0.04);
    box(this.doorPanel, 0.045, 0.045, 0.2, chrome, 0.012, 1.2, 0.5);
    this.doorT = { s: 0, l: 0, r: 0 };
    // ambang/bingkai bukaan (tampak saat pintu terbuka) + pintu depan berengsel (kiri & kanan)
    this.trim = {}; this.cabDoor = {};
    const seal = mat(0x2b2e33, { roughness: 0.8 }), glassD = mat(0x24323c, { roughness: 0.15, metalness: 0.3 });
    for (const d of DOORS) {
      const g = new THREE.Group(); g.visible = false; B.add(g); this.trim[d.id] = g;
      const x = d.side * (HW - 0.015), h = d.y1 - 0.62;
      box(g, 0.07, 0.04, d.hz * 2 + 0.04, seal, x, d.y1, d.z); box(g, 0.07, 0.06, d.hz * 2 + 0.04, seal, x, 0.62, d.z);
      for (const sz of [-1, 1]) box(g, 0.07, h, 0.04, seal, x, 0.62 + h / 2, d.z + sz * d.hz);
      if (d.hinge) {   // pintu depan: panel berengsel di tepi depan (z = hinge), terbuka ke luar
        const pv = new THREE.Group(); pv.position.set(d.side * (HW + 0.014), 0, d.hinge); B.add(pv); this.cabDoor[d.id] = pv;
        const w = d.hinge - (d.z - d.hz);
        box(pv, 0.03, 0.62, w, white, 0, 0.93, -w / 2); box(pv, 0.03, d.y1 - 1.24, w, glassD, 0, 1.24 + (d.y1 - 1.24) / 2, -w / 2);
        box(pv, 0.045, 0.045, 0.14, chrome, d.side * 0.012, 1.12, -w + 0.12);
      }
    }
    for (const s of [-1, 1]) { for (const z of [0.9, 1.78]) box(B, 0.015, 1.3, 0.02, dark, s * (HW + 0.004), 1.0, z); box(B, 0.045, 0.04, 0.16, chrome, s * (HW + 0.02), 1.22, 1.38); }
    // spion klasik (lengan + kaca persegi krom)
    for (const s of [-1, 1]) { box(B, 0.34, 0.03, 0.03, chrome, s * (HW + 0.17), 1.6, 1.62); box(B, 0.04, 0.22, 0.16, chrome, s * (HW + 0.35), 1.6, 1.62); box(B, 0.02, 0.18, 0.12, mat(0x9bb4c4, { metalness: 0.8, roughness: 0.1 }), s * (HW + 0.372), 1.6, 1.62); }
    // lantai + rangka bawah + dasbor
    box(B, W - 0.2, 0.1, 5.7, wood, 0, 0.5, -0.05);                 // lantai (atas = FLOOR_Y)
    box(B, W - 0.1, 0.22, 5.7, dark, 0, 0.36, -0.05);               // rangka bawah
    box(B, W - 0.3, 0.28, 0.42, mat(0x34373d, { roughness: 0.8 }), 0, 1.42, 1.62);   // dasbor
    // atap: garis jahitan pop-top, ventilasi, rak atap ramping, talang
    const seam = mat(0xb9b5a6, { roughness: 0.6 });
    box(B, 1.7, 0.012, 0.02, seam, 0, 2.505, 0.8); box(B, 1.7, 0.012, 0.02, seam, 0, 2.505, -2.4);
    for (const s of [-1, 1]) box(B, 0.02, 0.012, 3.2, seam, s * 0.85, 2.505, -0.8);
    // (rak atap & ventilasi diganti 4 panel surya: lihat van-interior.js)
    for (const s of [-1, 1]) { const g = add(B, new THREE.CylinderGeometry(0.02, 0.02, 4.2, 8), chrome, s * (HW - 0.12), 2.5, -0.9); g.rotation.x = Math.PI / 2; }
    // lengkung roda: flare hitam setengah lingkaran
    for (const s of [-1, 1]) for (const z of [1.8, -1.8]) { const f = add(B, new THREE.TorusGeometry(0.58, 0.03, 6, 22, Math.PI), mat(0x15161a, { roughness: 0.9 }), s * (HW + 0.004), 0.42, z); f.rotation.y = Math.PI / 2; }
    // rocker panel hitam
    for (const s of [-1, 1]) box(B, 0.04, 0.1, 2.3, dark, s * (HW + 0.004), 0.5, 0.0);

    // ---- depan: grill V, lampu bulat, bemper krom
    const FZ = 3.05;
    box(B, 1.5, 0.05, 0.03, chrome, 0, 1.12, FZ);                                                     // lis krom atas hidung
    for (let i = 0; i < 4; i++) box(B, 0.7, 0.025, 0.03, dark, 0, 0.62 + i * 0.07, FZ);              // kisi udara bawah
    { const em = add(B, new THREE.CylinderGeometry(0.11, 0.11, 0.03, 18), chrome, 0, 0.95, FZ + 0.01); em.rotation.x = Math.PI / 2; const e2 = add(B, new THREE.CylinderGeometry(0.085, 0.085, 0.035, 18), tealD, 0, 0.95, FZ + 0.012); e2.rotation.x = Math.PI / 2; }
    this.headMats = [];
    for (const s of [-1, 1]) {
      const hm = mat(0xfff6dc, { emissive: 0xfff2c0, emissiveIntensity: 0.1, roughness: 0.2 });
      const rim = add(B, new THREE.CylinderGeometry(0.19, 0.19, 0.05, 20), chrome, s * 0.7, 0.9, FZ); rim.rotation.x = Math.PI / 2;
      const hl = add(B, new THREE.CylinderGeometry(0.155, 0.155, 0.06, 18), hm, s * 0.7, 0.9, FZ + 0.015); hl.rotation.x = Math.PI / 2; this.headMats.push(hm);
      box(B, 0.16, 0.08, 0.04, mat(0xffa000, { emissive: 0xffa000, emissiveIntensity: 0.25 }), s * 0.98, 0.9, FZ - 0.02);
    }
    box(B, W + 0.14, 0.14, 0.14, chrome, 0, 0.5, 3.12);
    for (const x of [-0.7, 0.7]) { const o = add(B, new THREE.CylinderGeometry(0.04, 0.05, 0.3, 10), chrome, x, 0.5, 3.22); o.rotation.x = Math.PI / 2; }
    for (const s of [-1, 1]) box(B, 0.1, 0.2, 0.1, dark, s * (HW - 0.12), 0.5, 3.1);
    box(B, 0.5, 0.15, 0.02, mat(0xf4f4f0), 0, 0.5, 3.2);
    // wiper kaca depan
    for (const s of [-1, 1]) { const wp = box(B, 0.02, 0.5, 0.012, dark, s * 0.4, 1.78, 1.84); wp.rotation.x = -0.6; wp.rotation.z = s * 0.5; }

    // ---- belakang: kisi mesin, lambang, lampu, bemper, knalpot
    const RZ = -3.05;
    box(B, 1.9, 0.64, 0.02, mat(0xe9e1cd, { roughness: 0.5 }), 0, 1.82, RZ + 0.006);                // panel krem atas belakang
    box(B, 1.78, 0.5, 0.02, mat(0x0f1114, { roughness: 0.6 }), 0, 1.84, RZ - 0.004);              // karet kaca belakang
    box(B, 1.66, 0.4, 0.022, new THREE.MeshStandardMaterial({ color: 0x3d566a, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.8 }), 0, 1.84, RZ - 0.012);
    for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) box(B, 0.5, 0.025, 0.03, dark, sx * 0.7, 0.62 + i * 0.07, RZ);
    { const em = add(B, new THREE.CylinderGeometry(0.1, 0.1, 0.03, 18), chrome, 0, 1.0, RZ - 0.005); em.rotation.x = Math.PI / 2; const e2 = add(B, new THREE.CylinderGeometry(0.078, 0.078, 0.035, 18), tealD, 0, 1.0, RZ - 0.01); e2.rotation.x = Math.PI / 2; }
    this.tailMats = [];
    for (const s of [-1, 1]) { const tm = mat(0x8a0f0f, { emissive: 0xff1010, emissiveIntensity: 0.2 }); box(B, 0.16, 0.34, 0.05, tm, s * 0.94, 1.12, RZ + 0.01); box(B, 0.16, 0.1, 0.05, mat(0xffa000, { emissive: 0xffa000, emissiveIntensity: 0.2 }), s * 0.94, 1.36, RZ + 0.01); this.tailMats.push(tm); }
    this.revMat = mat(0xdddddd, { emissive: 0xffffff, emissiveIntensity: 0 });
    box(B, 0.14, 0.08, 0.05, this.revMat, 0.55, 0.9, RZ + 0.01); box(B, 0.14, 0.08, 0.05, this.revMat, -0.55, 0.9, RZ + 0.01);
    box(B, W + 0.14, 0.14, 0.14, chrome, 0, 0.5, -3.12);
    for (const x of [-0.7, 0.7]) { const o = add(B, new THREE.CylinderGeometry(0.04, 0.05, 0.3, 10), chrome, x, 0.5, -3.22); o.rotation.x = Math.PI / 2; }
    box(B, 0.5, 0.15, 0.02, mat(0xf4f4f0), 0, 0.5, -3.2);
    // ---- aksesori luar: tangga belakang ke atap, ban serep, jerigen, gulungan tenda samping, kotak pendingin, tali pengikat
    for (const sx of [-1, 1]) box(B, 0.04, 1.5, 0.04, chrome, sx * 0.32, 1.7, RZ - 0.1);
    for (let i = 0; i < 6; i++) box(B, 0.64, 0.035, 0.035, chrome, 0, 1.05 + i * 0.26, RZ - 0.1);
    for (const sx of [-1, 1]) for (const yy of [1.2, 2.3]) box(B, 0.04, 0.04, 0.1, dark, sx * 0.32, yy, RZ - 0.05);
    { const tire = add(B, new THREE.TorusGeometry(0.26, 0.09, 8, 20), mat(0x1c1c1e, { roughness: 0.95 }), -0.62, 1.0, RZ - 0.2); const rim = add(B, new THREE.CylinderGeometry(0.17, 0.17, 0.06, 14), mat(0xb9bcc1, { metalness: 0.6, roughness: 0.4 }), -0.62, 1.0, RZ - 0.2); rim.rotation.x = Math.PI / 2; }
    box(B, 0.22, 0.3, 0.12, mat(0xd8452b, { roughness: 0.6 }), 0.72, 0.78, RZ - 0.19); box(B, 0.1, 0.05, 0.06, dark, 0.72, 0.96, RZ - 0.2);   // jerigen
    { const aw = add(B, new THREE.CylinderGeometry(0.075, 0.075, 2.6, 12), mat(0xc94f3a, { roughness: 0.8 }), HW + 0.12, 2.34, -0.3); aw.rotation.x = Math.PI / 2; box(B, 0.04, 0.04, 2.7, dark, HW + 0.12, 2.24, -0.3); }   // gulungan tenda
    box(B, 0.9, 0.4, 0.6, mat(0x2d6fa3, { roughness: 0.5 }), 0.1, 2.72, -1.4); box(B, 0.92, 0.04, 0.62, mat(0xeeeeee), 0.1, 2.94, -1.4);                  // kotak pendingin
    for (const z of [-1.7, -1.1]) box(B, 0.04, 0.5, 0.05, mat(0x222222), 0.1, 2.72, z);
    for (const sx of [-1, 1]) box(B, 0.05, 0.12, 0.08, dark, sx * (HW + 0.02), 0.52, 1.0);   // step samping
    // van listrik: tanpa knalpot; lencana EV hijau di belakang
    box(B, 0.16, 0.07, 0.02, mat(0x2fbf71, { emissive: 0x1d8f52, emissiveIntensity: 0.4 }), 0.4, 1.0, RZ - 0.02);
    // winch depan & belakang: rumah grafit + penutup oranye, drum baja, kait
    const winchMat = mat(0xe4a000, { roughness: 0.5, metalness: 0.4 }), winchHouse = mat(0x2b2e33, { roughness: 0.55, metalness: 0.5 }), steel = mat(0x8d9299, { metalness: 0.7, roughness: 0.3 });
    for (const d of [1, -1]) {
      box(B, 0.5, 0.24, 0.2, winchHouse, 0, 0.3, d * 3.3);
      for (const sx of [-1, 1]) box(B, 0.06, 0.28, 0.24, winchMat, sx * 0.28, 0.3, d * 3.3);
      const dr = add(B, new THREE.CylinderGeometry(0.075, 0.075, 0.46, 14), steel, 0, 0.3, d * 3.43); dr.rotation.z = Math.PI / 2;
      box(B, 0.5, 0.03, 0.05, winchHouse, 0, 0.2, d * 3.46);
      box(B, 0.05, 0.1, 0.03, steel, 0, 0.14, d * 3.46);
    }

    // ---- interior (dapur + oven listrik, bangku, meja, kasur, kabin) & panel surya: van-interior.js
    const IN = buildInterior(THREE, B); this.interior = IN; this.lampMats = IN.lampMats; this.ovenGlass = IN.ovenGlass; this.ovenLight = null; this.rings = IN.rings || [];

    // setir (berputar mengikuti kemudi)
    this.wheelGroup = new THREE.Group(); this.wheelGroup.position.set(-0.55, 1.3, 1.27); this.wheelGroup.rotation.x = -2.64; B.add(this.wheelGroup);   // roda setir menghadap sopir, miring ~30° dari tegak, di depan dasbor
    { const wm = new THREE.MeshStandardMaterial({ color: 0x25282d, roughness: 0.7 });   // lingkar + 3 jari + boss (bahan biasa, tanpa warna-vertex)
      this.wheelMesh = add(this.wheelGroup, new THREE.TorusGeometry(0.17, 0.028, 8, 22), wm);
      const sp1 = add(this.wheelGroup, new THREE.BoxGeometry(0.34, 0.03, 0.03), wm), sp2 = add(this.wheelGroup, new THREE.BoxGeometry(0.03, 0.17, 0.03), wm); sp2.position.y = -0.085;
      const hub = add(this.wheelGroup, new THREE.CylinderGeometry(0.05, 0.06, 0.05, 12), new THREE.MeshStandardMaterial({ color: 0x3a3e45, roughness: 0.6 })); hub.rotation.x = Math.PI / 2; }
    { const col = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.2, 10), dark); col.position.set(-0.55, 1.256, 1.349); col.rotation.x = Math.PI / 2 + 0.5; B.add(col); }   // kolom setir searah sumbu roda

    // ---- roda
    this.wheels = [];
    const tireM = mat(0x161618, { roughness: 0.95 }), rimM = mat(0xc4c8ce, { roughness: 0.35, metalness: 0.6 }), hubM = mat(0x555a62, { roughness: 0.5, metalness: 0.5 });
    const R = 0.42, wheelGeo = wheelGeometry(THREE, R), wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 });
    for (const [s, z, front] of [[1, 1.8, true], [-1, 1.8, true], [1, -1.8, false], [-1, -1.8, false]]) {
      const pivot = new THREE.Group(); pivot.position.set(s * 1.04, R, z); root.add(pivot);   // sumbu 1,04: ban nyaris rata dengan bodi (dulu mencuat 0,2 keluar), tidak menembus kasur/lemari
      const spin = new THREE.Group(); pivot.add(spin);
      const wm = new THREE.Mesh(wheelGeo, wheelMat); wm.scale.x = 0.8; spin.add(wm);   // ban sedikit lebih ramping (0,24)
      this.wheels.push({ pivot, spin, front, s });
    }

    // lampu depan
    this.spot = new THREE.SpotLight(0xfff0cf, 0, 90, 0.6, 0.5, 1.1);
    this.spot.position.set(0, 1.0, 2.9);
    this.spotTarget = new THREE.Object3D(); this.spotTarget.position.set(0, 0.3, 22);
    root.add(this.spot); root.add(this.spotTarget); this.spot.target = this.spotTarget;

    const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 7.2), new THREE.MeshBasicMaterial({
      map: canvasTexture(THREE, 64, 128, (c, w, h) => { c.translate(w / 2, h / 2); c.scale(1, 2); const g = c.createRadialGradient(0, 0, 2, 0, 0, w / 2); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-w, -h, w * 2, h * 2); }),
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }));
    blob.rotation.x = -Math.PI / 2; blob.rotation.z = Math.PI; blob.position.y = 0.1; this.blob = blob; root.add(blob);
    // optimisasi: mesh bodi statis (anak langsung B) digabung per bahan; objek yang direferensikan/dianimasikan (pintu, setir, dll.) dikecualikan
    { const skip = new Set(); for (const k in this) { if (k === 'body' || k === 'root') continue; const o = this[k]; if (o && o.isObject3D) { skip.add(o); o.traverse(c => skip.add(c)); } else if (Array.isArray(o)) for (const e of o) if (e && e.isObject3D) skip.add(e); }
      this.mergedParts = mergeStaticChildren(THREE, B, skip); }
    scene.add(root);
    this._tmp = new THREE.Vector3();
  }

  /** Layar baterai di dasbor (diperbarui hanya bila angka berubah) */
  _bat(v) {
    const pct = Math.round(v.fuel * 10) / 10, kw = Math.round((v.netKW || 0) * 10) / 10, sp = Math.round(Math.abs(v.v || 0) * 3.6);
    const key = pct + '|' + kw + '|' + sp; if (key === this.interior.batt.last) return; this.interior.batt.last = key; this.interior.batt.draw(pct, kw, sp);
  }
  /** Oven listrik: kaca & kumparan menyala saat oven hidup (dan ada isi / baterai). */
  setOven(on) {
    const k = on ? 1 : 0; this.ovenGlass.emissiveIntensity = on ? 1.6 : 0;
    for (const r of this.rings) r.material.emissiveIntensity = on ? 1.4 : 0;
  }
  /** Animasi semua pintu: doors = {s,l,r} (boolean). Pintu geser bergeser ke belakang; pintu depan berayun ke luar. */
  setDoors(doors, dt) {
    const step = Math.min(dt, 0.1) * 2.2;   // ±0,45 s lalu dihaluskan
    for (const d of DOORS) {
      const tg = doors && doors[d.id] ? 1 : 0, t0 = this.doorT[d.id], t = t0 < tg ? Math.min(tg, t0 + step) : Math.max(tg, t0 - step);
      this.doorT[d.id] = t; const u = t * t * (3 - 2 * t);
      if (d.id === 's') this.doorPanel.position.z = -1.58 * u; else this.cabDoor[d.id].rotation.y = -d.side * 1.15 * u;
      this.doorU[d.id].value = t > 0.02 ? 1 : 0; this.trim[d.id].visible = t > 0.02;
    }
  }

  update(v, dt) {
    const r = this.root;
    r.position.set(v.x, v.y, v.z);
    r.rotation.y = v.heading; r.rotation.x = -v.pitch; r.rotation.z = v.roll;
    const sp = v.susp;
    for (let i = 0; i < 4; i++) { const w = this.wheels[i]; if (w.front) w.pivot.rotation.y = -v.steerAngle; w.spin.rotation.x = v.wheelRot; w.pivot.position.y = 0.42 + (sp ? sp[i] / S : 0); }   // sp dalam meter dunia
    this.wheelMesh.parent.rotation.z = -v.steerAngle * 3;
    const on = !!v.lights;
    for (const m of this.headMats) m.emissiveIntensity = on ? 1.8 : 0.1;
    this.spot.intensity = on ? 2.6 : 0; this.spot.visible = on;   // lampu mati = tidak dihitung shader (hemat per-piksel); kombinasi shader dipanaskan di game.js _warmLights
    for (const m of this.lampMats) m.emissiveIntensity = on ? 1.5 : 0.1;
    this._bat(v);
    for (const m of this.tailMats) m.emissiveIntensity = v.braking ? 2.0 : on ? 0.8 : 0.15;
    this.revMat.emissiveIntensity = v.gear === -1 && v.engineOn ? 1.4 : 0;
    r.updateMatrixWorld(true);
  }

  /** Titik lokal (badan van) -> dunia (memakai transform badan termasuk goyangan). */
  bodyToWorld(lx, ly, lz, out) {
    this._tmp.set(lx, ly, lz); this.body.localToWorld(this._tmp);
    out.x = this._tmp.x; out.y = this._tmp.y; out.z = this._tmp.z; return out;
  }

  localToWorld(v, lx, ly, lz, out) {
    const s = Math.sin(v.heading), c = Math.cos(v.heading);
    out.x = v.x + S * (s * lz + c * lx); out.y = v.y + S * ly; out.z = v.z + S * (c * lz - s * lx);
    return out;
  }
}
