// rain.js - butiran hujan: garis-garis pendek yang jatuh di sekitar kamera (satu LineSegments, tanpa alokasi per frame).
const N = 1100, BOX = 46, TOP = 26, LEN = 0.9, FALL = 26;

export class Rain {
  constructor(THREE, scene) {
    this.T = THREE; this.pos = new Float32Array(N * 6); this.drops = new Float32Array(N * 3);   // x,y,z relatif kamera
    for (let i = 0; i < N; i++) { this.drops[i * 3] = (Math.random() - 0.5) * BOX; this.drops[i * 3 + 1] = Math.random() * TOP; this.drops[i * 3 + 2] = (Math.random() - 0.5) * BOX; }
    const g = new THREE.BufferGeometry(); this.attr = new THREE.BufferAttribute(this.pos, 3); g.setAttribute('position', this.attr);
    this.mat = new THREE.LineBasicMaterial({ color: 0xcfe2f2, transparent: true, opacity: 0.38, depthWrite: false, fog: false });
    this.mesh = new THREE.LineSegments(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false;
    scene.add(this.mesh);
    this.level = 0;
  }

  /** level 0..1 (kekuatan hujan), cam = posisi kamera, shelter = kamera di bawah atap / di dalam van (hujan tidak terlihat), speed = kecepatan relatif (m/s) agar garis condong. */
  update(dt, level, cam, shelter, night) {
    const target = shelter ? 0 : level;
    this.level += (target - this.level) * Math.min(1, dt * 3);
    const L = this.level, vis = L > 0.02;
    this.mesh.visible = vis; if (!vis) return;
    const n = Math.max(40, Math.floor(N * L)), d = this.drops, p = this.pos, fall = FALL * dt, wind = 3.2 * dt;
    const cx = cam.x, cy = cam.y, cz = cam.z;
    for (let i = 0; i < n; i++) {
      let x = d[i * 3], y = d[i * 3 + 1] - fall, z = d[i * 3 + 2];
      x -= wind;
      if (y < -4) { y += TOP; x = (Math.random() - 0.5) * BOX; z = (Math.random() - 0.5) * BOX; }
      if (x < -BOX / 2) x += BOX; else if (x > BOX / 2) x -= BOX;
      d[i * 3] = x; d[i * 3 + 1] = y; d[i * 3 + 2] = z;
      const k = i * 6;
      p[k] = cx + x; p[k + 1] = cy + y; p[k + 2] = cz + z; p[k + 3] = cx + x + 0.12; p[k + 4] = cy + y + LEN; p[k + 5] = cz + z;
    }
    this.mesh.geometry.setDrawRange(0, n * 2); this.attr.needsUpdate = true;
    this.mat.opacity = 0.2 + 0.22 * L - 0.06 * night;
  }
}
