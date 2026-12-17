// snow.js - salju: (1) "lapisan putih" yang disuntikkan ke material dunia lewat satu uniform bersama; (2) butiran salju yang turun di sekitar kamera.
/** Tutupan salju 0..1 (diisi tiap frame dari Weather.cover). Satu uniform dipakai semua material -> tanpa biaya per material. */
export const SNOW = { value: 0 };

/** Pemutihan menurut arah permukaan: bidang datar (tanah, jalan, atap pohon) putih penuh; sisi miring sebagian; sisi tegak tidak.
 *  k = kekuatan maks (jalan sedikit lebih kelabu agar masih terbaca). Aman dipakai ulang di banyak material. */
export function applySnow(mat, k = 1) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = SNOW; sh.uniforms.uSnowK = { value: k };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vSnowUp;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvSnowUp = clamp(dot(normalize(transformedNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSnowUp;\nuniform float uSnow;\nuniform float uSnowK;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94, 0.96, 1.0), uSnow * uSnowK * smoothstep(0.1, 0.55, vSnowUp));');
  };
  mat.customProgramCacheKey = () => 'snow' + k;
  mat.needsUpdate = true;
  return mat;
}

const N = 900, BOX = 40, TOP = 22;
export class Snowfall {
  constructor(THREE, scene) {
    this.pos = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.ph = new Float32Array(N);   // posisi relatif kamera
    for (let i = 0; i < N; i++) { this.pos[i * 3] = (Math.random() - 0.5) * BOX; this.pos[i * 3 + 1] = Math.random() * TOP; this.pos[i * 3 + 2] = (Math.random() - 0.5) * BOX; this.v[i] = 1.2 + Math.random() * 1.6; this.ph[i] = Math.random() * 6.28; }
    this.out = new Float32Array(N * 3);
    const g = new THREE.BufferGeometry(); this.attr = new THREE.BufferAttribute(this.out, 3); g.setAttribute('position', this.attr);
    this.mat = new THREE.PointsMaterial({ color: 0xffffff, size: 3.2, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; scene.add(this.mesh);
    this.level = 0; this.t = 0;
  }
  /** level 0..1 (intensitas), cam = posisi kamera, shelter = kamera di dalam van / di bawah atap. */
  update(dt, level, cam, shelter) {
    this.level += ((shelter ? 0 : level) - this.level) * Math.min(1, dt * 3);
    const L = this.level; this.mesh.visible = L > 0.02; if (!this.mesh.visible) return;
    this.t += dt; const n = Math.max(40, Math.floor(N * L)), p = this.pos, o = this.out, w = 1.4 * dt;
    for (let i = 0; i < n; i++) {
      let x = p[i * 3] - w, y = p[i * 3 + 1] - this.v[i] * dt, z = p[i * 3 + 2];
      if (y < -4) { y += TOP; x = (Math.random() - 0.5) * BOX; z = (Math.random() - 0.5) * BOX; }
      if (x < -BOX / 2) x += BOX;
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
      o[i * 3] = cam.x + x + Math.sin(this.t * 0.9 + this.ph[i]) * 0.5; o[i * 3 + 1] = cam.y + y; o[i * 3 + 2] = cam.z + z + Math.cos(this.t * 0.7 + this.ph[i]) * 0.5;
    }
    this.mesh.geometry.setDrawRange(0, n); this.attr.needsUpdate = true; this.mat.opacity = 0.55 + 0.4 * L;
  }
}
