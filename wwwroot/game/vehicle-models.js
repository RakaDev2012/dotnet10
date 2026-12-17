// vehicle-models.js - roda & setir gaya "rendah-bersih": 1 geometri bersama per bagian (sebelumnya ±40 mesh per roda).
import { Kit, lathe } from './models.js';

const mark = (g) => { g.userData = g.userData || {}; g.userData.shared = true; return g; };

/** Roda: sumbu = x, jari-jari 0.42, lebar 0.3. Ban karet bertapak, dinding putih, pelek, tutup chrome, 5 baut, 5 jari. */
export function wheelGeometry(THREE, R = 0.42) {
  const k = new Kit(THREE, 0.2), H = Math.PI / 2;
  const ring = (profile, c, sd = 1, ao) => k.add(lathe(THREE, profile, 14, false), c, 0, 0, 0, 0, 0, H * sd, 1, 1, 1, ao);
  // ban (profil membulat) — [r, y] pada sumbu lokal
  ring([[R * 0.62, -0.145], [R * 0.92, -0.15], [R, -0.07], [R, 0.07], [R * 0.92, 0.15], [R * 0.62, 0.145]], 0x141416, 1, 0.1);
  // dinding putih (cincin tipis di kedua sisi)
  for (const sd of [-1, 1]) k.cyl(R * 0.84, R * 0.84, 0.01, 0xe8e6de, sd * 0.152, 0, 0, 16, 0, H, 0);
  for (const sd of [-1, 1]) k.cyl(R * 0.66, R * 0.66, 0.012, 0x141416, sd * 0.1525, 0, 0, 14, 0, H, 0);     // karet di sekeliling pelek
  // pelek (barel) + cakram
  k.cyl(R * 0.62, R * 0.62, 0.3, 0xaeb4bb, 0, 0, 0, 14, 0, H, 0.05);
  for (const sd of [-1, 1]) {
    k.cyl(R * 0.6, R * 0.6, 0.02, 0x6f7a86, sd * 0.152, 0, 0, 14, 0, H, 0);
    k.cyl(0.075, 0.09, 0.03, 0xdfe3e8, sd * 0.168, 0, 0, 14, 0, H, 0.05); k.cyl(0.04, 0.05, 0.03, 0xf4f6f8, sd * 0.183, 0, 0, 12, 0, H, 0);   // tutup chrome
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; k.cyl(0.018, 0.018, 0.03, 0x2a2d32, sd * 0.172, Math.cos(a) * 0.115, Math.sin(a) * 0.115, 5, 0, H, 0); }
  }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI; k.add(new THREE.BoxGeometry(0.31, 0.05, R * 1.15), 0x555a62, 0, 0, 0, a, 0, 0, 1, 1, 1, 0); }
  return mark(k.build());
}

/** Setir: lingkar + 3 jari + boss tengah (bidang yz, menghadap +x? sama dengan Torus asli: sumbu z). */
export function steeringGeometry(THREE) {
  const k = new Kit(THREE, 0.1), C = 0x1d1f23;
  k.add(new THREE.TorusGeometry(0.17, 0.025, 5, 16), C, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0);
  k.box(0.3, 0.035, 0.03, C, 0, 0, 0, 0.01, 0, 0, 0); k.box(0.035, 0.17, 0.03, C, 0, -0.085, 0, 0.01, 0, 0, 0);
  k.cyl(0.05, 0.06, 0.05, 0x2f3238, 0, 0, 0.0, 12, Math.PI / 2, 0, 0);
  return mark(k.build());
}
