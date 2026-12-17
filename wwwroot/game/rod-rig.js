// rod-rig.js - joran pancing spinning realistis (panjang ~1,95 m) dengan bagian bergerak:
//  gagang gabus + EVA, dudukan reel logam, reel spinning (spool, rotor, bail, engkol + knob), blank karbon bertingkat 7 ruas yang MELENGKUNG,
//  mata pancing (guide) di tiap ruas, tip-top. Animasi: ayunan lempar (tarik ke belakang -> lecutan -> lepas), melengkung saat ikan menyambar/ditarik,
//  engkol & bail berputar saat menggulung, hentakan saat ikan terangkat, ayun halus saat menunggu.
// Sumbu: +Y = sepanjang joran (titik asal = genggaman tangan), -Z = sisi bawah tempat reel menggantung. Satuan meter.
const GRIP_Y = 0.16;          // genggaman (dari ujung pantat)
const N_SEG = 7, BLANK_LEN = 1.58, BLANK_Y0 = 0.40 - GRIP_Y;

export function buildRodRig(THREE) {
  const root = new THREE.Group();            // dipasang oleh game (kamera / tangan avatar)
  const pivot = new THREE.Group(); root.add(pivot);   // berputar di tangan (ayunan lempar)
  const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0 }, o));
  const cork = M(0xc99a5b, { roughness: 0.95 }), corkD = M(0x8a6636, { roughness: 0.95 }), eva = M(0x23262b, { roughness: 0.9 });
  const metal = M(0xaeb6c0, { roughness: 0.25, metalness: 0.75 }), red = M(0xd8341f, { roughness: 0.35, metalness: 0.4 }), dark = M(0x1a1d22, { roughness: 0.45, metalness: 0.2 });
  const blankM = M(0x16191f, { roughness: 0.25, metalness: 0.3 }), wrapM = M(0xd8341f, { roughness: 0.6 }), wire = M(0xc9ced4, { roughness: 0.2, metalness: 0.9 });
  const cyl = (rt, rb, h, m, x, y, z, parent, seg = 12) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); parent.add(o); return o; };

  // ---- gagang: pantat karet, gabus bertingkat (cincin EVA), dudukan reel, gagang depan
  const by = -GRIP_Y;
  cyl(0.0185, 0.0165, 0.025, eva, 0, by + 0.0125, 0, pivot);
  for (let i = 0; i < 8; i++) cyl(0.0172, 0.0172, 0.0225, i % 2 ? cork : corkD, 0, by + 0.04 + i * 0.0225 + 0.011, 0, pivot);   // gabus 0,04..0,22
  cyl(0.0195, 0.0195, 0.012, eva, 0, by + 0.226, 0, pivot);
  cyl(0.0205, 0.0205, 0.075, metal, 0, by + 0.27, 0, pivot);                         // dudukan reel (hood)
  cyl(0.0225, 0.0225, 0.014, metal, 0, by + 0.2325, 0, pivot); cyl(0.0225, 0.0225, 0.014, metal, 0, by + 0.3075, 0, pivot);   // mur pengunci
  for (let i = 0; i < 4; i++) cyl(0.0165, 0.0155, 0.0225, i % 2 ? cork : corkD, 0, by + 0.33 + i * 0.0225 + 0.011, 0, pivot);   // gagang depan
  cyl(0.0165, 0.0135, 0.012, eva, 0, by + 0.43, 0, pivot);

  // ---- reel spinning (menggantung di sisi -Z)
  const reel = new THREE.Group(); reel.position.set(0, by + 0.27, -0.0205); pivot.add(reel);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.075, 0.012), metal); foot.position.set(0, 0, -0.004); reel.add(foot);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.02, 0.05), dark); stem.position.set(0, 0, -0.03); reel.add(stem);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), dark); body.scale.set(0.85, 1.2, 0.95); body.position.set(0, 0.005, -0.075); reel.add(body);
  cyl(0.036, 0.038, 0.02, red, 0, 0.044, -0.075, reel, 16);                          // rotor
  cyl(0.034, 0.034, 0.034, metal, 0, 0.072, -0.075, reel, 16);                       // spool
  cyl(0.0345, 0.0345, 0.006, red, 0, 0.092, -0.075, reel, 16);
  const line = cyl(0.0295, 0.0295, 0.026, M(0xeaf2f7, { roughness: 0.9 }), 0, 0.072, -0.075, reel, 14);   // senar tergulung
  const bail = new THREE.Group(); bail.position.set(0, 0.046, -0.075); reel.add(bail);                    // bail arm berputar di sumbu Y
  const arm = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.0022, 6, 18, Math.PI), wire); arm.rotation.set(Math.PI / 2, 0, 0); arm.position.y = 0.012; bail.add(arm);
  cyl(0.0028, 0.0028, 0.03, wire, 0.043, 0.026, 0, bail, 6); cyl(0.0028, 0.0028, 0.03, wire, -0.043, 0.026, 0, bail, 6);
  const crank = new THREE.Group(); crank.position.set(0.034, 0.0, -0.078); reel.add(crank);                 // engkol sisi kanan (+X)
  cyl(0.006, 0.006, 0.012, metal, 0.004, 0, 0, crank, 8).rotation.z = Math.PI / 2;
  const cr = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.075), metal); cr.position.set(0.012, 0, -0.03); crank.add(cr);
  cyl(0.011, 0.011, 0.028, red, 0.03, 0, -0.07, crank, 10).rotation.z = Math.PI / 2;                       // knob engkol

  // ---- blank bertingkat: tiap ruas anak dari ruas sebelumnya -> melengkung mulus bila ruas diputar
  const segs = []; let parent = pivot, py = BLANK_Y0;
  const segL = BLANK_LEN / N_SEG;
  for (let i = 0; i < N_SEG; i++) {
    const g = new THREE.Group(); g.position.y = py; parent.add(g);
    const r0 = 0.0095 - (0.0095 - 0.0026) * (i / N_SEG), r1 = 0.0095 - (0.0095 - 0.0026) * ((i + 1) / N_SEG);
    const m = cyl(r1, r0, segL + 0.002, blankM, 0, segL / 2, 0, g, 8);
    cyl(r0 * 1.15, r0 * 1.15, 0.016, wrapM, 0, 0.012, 0, g, 8);                      // lilitan merah di pangkal ruas
    // mata pancing (guide) di sisi -Z
    const gd = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.0075, 0.016 - i * 0.0018), 0.0014, 5, 14), wire); gd.position.set(0, segL * 0.55, -r0 - 0.009); gd.rotation.y = Math.PI / 2; g.add(gd);
    cyl(0.0012, 0.0012, 0.012, wire, 0, segL * 0.55, -r0 - 0.003, g, 4).rotation.x = Math.PI / 2;
    segs.push(g); parent = g; py = segL;
  }
  const tip = new THREE.Group(); tip.position.set(0, segL, -0.002); parent.add(tip);                       // ujung joran (tempat senar keluar)
  const tt = new THREE.Mesh(new THREE.TorusGeometry(0.0048, 0.0011, 5, 10), wire); tt.rotation.y = Math.PI / 2; tt.position.z = -0.004; tip.add(tt);
  const rootRef = { root, tip, pivot };

  // ---------------- animasi
  const S = { t: 0, cast: -1, tap: 0, catchT: -1, spin: 0, spinV: 0, crankA: 0, state: 'idle', p: 0, bend: 0.06, tw: 0 };
  const sm = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  /** Mulai ayunan lempar. Mengembalikan detik sampai kail lepas (bila game ingin menyelaraskan). */
  rootRef.cast = () => { S.cast = 0; };
  rootRef.tap = () => { S.tap = 1; S.spinV = Math.max(S.spinV, 14); };      // ketukan Tarik: engkol berputar kencang
  rootRef.lift = () => { S.catchT = 0; S.spinV = 18; };                      // ikan terangkat
  rootRef.releaseT = 0.42;                                                    // waktu (dtk) kail terlepas dari ayunan
  rootRef.casting = () => S.cast >= 0 && S.cast < 0.9;
  /** state: 'idle' | 'waiting' | 'bite' | 'fight'; p = progres tarikan 0..1 */
  rootRef.update = (dt, state, p = 0) => {
    S.t += dt; S.state = state; S.p = p; S.tap = Math.max(0, S.tap - dt * 4);
    let pitch = Math.sin(S.t * 0.9) * 0.012, bend = 0.05, twitch = 0, yaw = 0;
    if (state === 'waiting') { bend = 0.11 + Math.sin(S.t * 1.7) * 0.015; pitch += 0.05; }
    else if (state === 'bite') { bend = 0.22 + Math.abs(Math.sin(S.t * 19)) * 0.22; twitch = Math.sin(S.t * 26) * 0.05; pitch += 0.1; }
    else if (state === 'fight') { bend = 0.55 + 0.5 * (1 - p) + Math.sin(S.t * 7) * 0.12 + S.tap * 0.12; twitch = Math.sin(S.t * 11) * 0.06; pitch += 0.16 + 0.1 * (1 - p); yaw = Math.sin(S.t * 5.3) * 0.05 * (1 - p); }
    if (S.cast >= 0) {                                    // ayunan lempar: tarik ke belakang 0,0-0,28 -> lecut 0,28-0,48 -> kembali 0,48-0,9
      S.cast += dt; const c = S.cast;
      const back = sm(0, 0.28, c), fwd = sm(0.28, 0.46, c), rec = sm(0.5, 0.9, c);
      pitch = 0.95 * back - 1.95 * fwd + 1.0 * rec;       // dari 0 -> +0,95 (belakang) -> -1,0 (depan) -> kembali ~0
      bend = 0.12 + 0.9 * back * (1 - fwd) + 1.1 * Math.sin(Math.PI * sm(0.3, 0.52, c)) * (1 - sm(0.5, 0.62, c)) - 0.1 * fwd;   // melengkung ke belakang saat ditarik, menyentak saat lecut
      if (c > 0.9) S.cast = -1;
    }
    if (S.catchT >= 0) { S.catchT += dt; const c = S.catchT; pitch += 0.55 * Math.sin(Math.PI * Math.min(1, c / 0.7)); bend += 0.5 * Math.sin(Math.PI * Math.min(1, c / 0.7)); if (c > 0.7) S.catchT = -1; }
    bend = Math.min(bend, 1.0);
    S.bend += (bend - S.bend) * Math.min(1, dt * 14);
    pivot.rotation.set(pitch, yaw, twitch * 0.5);   // + = ujung naik/ke belakang (menuju pemain), - = condong ke depan/bawah
    // lengkung: sudut per ruas sama, makin besar ke ujung (blank melentur lebih di ujung)
    let tot = 0; for (let i = 0; i < N_SEG; i++) tot += 0.4 + i / (N_SEG - 1);
    const k = S.bend / tot;
    for (let i = 0; i < N_SEG; i++) segs[i].rotation.x = -k * (0.4 + i / (N_SEG - 1)) + (i === N_SEG - 1 ? twitch : 0);
    // reel: engkol + rotor/bail berputar bersama
    S.spinV *= Math.max(0, 1 - dt * 3.2); if (state === 'fight') S.spinV = Math.max(S.spinV, 2.5 + S.tap * 8);
    S.crankA += S.spinV * dt; crank.rotation.x = S.crankA; bail.rotation.y = S.crankA * 3.2;
  };
  rootRef.dispose = () => {};
  rootRef.length = 0.4 + BLANK_LEN - GRIP_Y + 0.15;
  return rootRef;
}
