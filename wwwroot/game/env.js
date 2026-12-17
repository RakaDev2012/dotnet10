// env.js - langit, matahari/bulan, bintang, awan, kabut, pencahayaan siang-malam.
import { canvasTexture, clamp, smooth } from './util3d.js';

// Pencahayaan sederhana: 1 cahaya hemisfer (ambient) + 1 cahaya arah (matahari siang / cahaya bulan malam).
// Semua diturunkan dari satu nilai: d = tingkat siang (0 malam .. 1 siang) menurut ketinggian matahari.
const NIGHT = { top: 0x0b1530, hor: 0x1d2c4d, sky: 0x6f86c0, ground: 0x2a2f3a, hemi: 0.5, sun: 0x8fa8ff, sunI: 0.25 };
const DAY = { top: 0x4a9bf5, hor: 0xd4e9fc, sky: 0xe3efff, ground: 0x98a287, hemi: 0.85, sun: 0xfffaf0, sunI: 0.6 };
const DUSK = { top: 0x1c2a52, hor: 0x5b4f78, sun: 0xffb98a };     // semburat fajar/senja
const MOON_DIR = [-0.4, 0.8, 0.3];

export class Environment {
  constructor(THREE, scene, renderer, q) {
    this.THREE = THREE; this.scene = scene; this.q = q;
    this._b = new THREE.Color(); this._c = new THREE.Color();

    scene.fog = new THREE.Fog(0xbcdcf4, 70, q.viewDist);
    scene.background = new THREE.Color(0xbcdcf4);

    this.hemi = new THREE.HemisphereLight(DAY.sky, DAY.ground, DAY.hemi);
    this.sun = new THREE.DirectionalLight(DAY.sun, DAY.sunI);     // satu-satunya cahaya arah; target tetap di (0,0,0) sehingga arah = posisi
    scene.add(this.hemi, this.sun);

    // kubah langit
    this.skyU = {
      top: { value: new THREE.Color() }, hor: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: new THREE.Color() }, glowK: { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 glow; uniform float glowK; varying vec3 vD;' +
        'void main(){ float h = clamp(vD.y,0.0,1.0); vec3 c = mix(hor, top, pow(h,0.5));' +
        ' float g = pow(max(dot(normalize(vD), normalize(sunDir)),0.0), 16.0); c += glow * g * glowK * (1.0 - h*0.7);' +
        ' gl_FragColor = vec4(c,1.0); }',
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(2300, 24, 14), skyMat);
    this.dome.renderOrder = -10; this.dome.frustumCulled = false;
    scene.add(this.dome);

    const glowTex = canvasTexture(THREE, 128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.9)');
      gr.addColorStop(0.3, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const spriteMat = (color) => new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true });
    this.sunSprite = new THREE.Sprite(spriteMat(0xfff2cc)); this.sunSprite.scale.set(70, 70, 1);
    this.moonSprite = new THREE.Sprite(spriteMat(0xcfe0ff)); this.moonSprite.scale.set(70, 70, 1);
    this.sunSprite.renderOrder = -9; this.moonSprite.renderOrder = -9;
    scene.add(this.sunSprite); scene.add(this.moonSprite);

    // bintang
    const N = 520, sp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const y = Math.abs(u) * 0.95 + 0.05;
      sp[i * 3] = Math.cos(a) * s * 850; sp[i * 3 + 1] = y * 850; sp[i * 3 + 2] = Math.sin(a) * s * 850;
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.0, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.stars = new THREE.Points(sg, this.starMat); this.stars.frustumCulled = false; this.stars.renderOrder = -9;
    scene.add(this.stars);

    // awan
    this.clouds = [];
    if (q.clouds) {
      const ct = canvasTexture(THREE, 256, 128, (g, w, h) => {
        for (let i = 0; i < 26; i++) {
          const x = w * (0.2 + Math.random() * 0.6), y = h * (0.4 + Math.random() * 0.25), r = h * (0.18 + Math.random() * 0.26);
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.fillRect(0, 0, w, h);
        }
      });
      for (let i = 0; i < 16; i++) {
        const m = new THREE.SpriteMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, opacity: 0.9 });
        const s = new THREE.Sprite(m);
        const w = 150 + Math.random() * 170;
        s.scale.set(w, w * 0.4, 1);
        s.userData = { w, ox: (Math.random() - 0.5) * 1400, oz: (Math.random() - 0.5) * 1400, y: 170 + Math.random() * 90, sp: 2 + Math.random() * 3 };
        scene.add(s); this.clouds.push(s);
      }
    }
    this.night = 0; this.sunElev = 1; this._drift = 0;
    this.wx = { cloud: 0, rain: 0, heat: 0 };
    this._fogFar = q.viewDist;
  }

  setViewDist(d) { this._fogFar = d; this.scene.fog.far = d; }

  /** Cuaca: {cloud, rain, heat} 0..1 (halus). Dipakai di update() berikutnya. */
  setWeather(w) { this.wx = w; }

  /** Campur dua warna heks ke `out` (tanpa alokasi). */
  _mix(out, ha, hb, f) { return out.setHex(ha).lerp(this._b.setHex(hb), f); }

  update(dt, hours, camera) {
    const dm = (x, y, f) => x + (y - x) * f;
    // posisi matahari: terbit jam 6, terbenam jam 19
    const ang = ((hours - 6) / 13) * Math.PI;
    const sx = -Math.cos(ang), sy = Math.sin(ang), sz = 0.35, sl = Math.hypot(sx, sy, sz);
    const dx = sx / sl, dy = sy / sl, dz = sz / sl;
    this.sunElev = dy;
    const d = smooth(-0.08, 0.3, dy);                                   // tingkat siang
    const w = smooth(-0.12, 0.05, dy) * (1 - smooth(0.05, 0.3, dy));    // semburat fajar/senja di dekat horizon
    this.night = 1 - smooth(-0.1, 0.25, dy);

    // langit & kabut
    const top = this._mix(this.skyU.top.value, NIGHT.top, DAY.top, d).lerp(this._c.setHex(DUSK.top), w * 0.5);
    const hor = this._mix(this.skyU.hor.value, NIGHT.hor, DAY.hor, d).lerp(this._c.setHex(DUSK.hor), w * 0.8);
    // cuaca: langit & kabut meredup keabu-abuan (mendung/hujan), kabut makin dekat; panas = langit hangat kekuning-putihan
    const wx = this.wx, grey = Math.min(1, wx.cloud * 0.75 + wx.rain * 0.25);
    if (grey > 0.001) {
      const gv = 0.2 + d * 0.55, gc = this._c.setRGB(gv * 0.86, gv * 0.9, gv * 0.96);
      top.lerp(gc, grey * 0.8); hor.lerp(gc, grey * 0.9);
    }
    const sn = wx.cover || 0, sf = wx.snow || 0;
    if (sn > 0.001 || sf > 0.001) {     // salju: langit putih keabu-abuan, kabut putih tebal, jarak pandang pendek
      const sv = 0.38 + d * 0.5, sc = this._c.setRGB(sv * 0.96, sv * 0.98, sv); top.lerp(sc, Math.max(sf * 0.85, sn * 0.5)); hor.lerp(sc, Math.max(sf, sn * 0.7));
    }
    if (wx.heat > 0.001) { hor.lerp(this._c.setHex(0xfff0c8), wx.heat * 0.45 * d); top.lerp(this._c.setHex(0x3f8fe8), wx.heat * 0.2 * d); }
    this.scene.fog.color.copy(hor); this.scene.background.copy(hor);
    this.scene.fog.far = this._fogFar * (1 - 0.5 * wx.rain - 0.18 * wx.cloud - 0.35 * (wx.snow || 0)); this.scene.fog.near = 220 * (1 - 0.65 * wx.rain - 0.2 * wx.cloud - 0.5 * (wx.snow || 0));

    // cahaya (disederhanakan): hemisfer + satu cahaya arah, keduanya hanya bergantung pada tingkat siang `d` dan mendung
    this.hemi.intensity = dm(NIGHT.hemi, DAY.hemi, d) * (1 + 0.28 * wx.cloud);
    this._mix(this.hemi.color, NIGHT.sky, DAY.sky, d); this._mix(this.hemi.groundColor, NIGHT.ground, DAY.ground, d);
    this.sun.position.set(...(dy > 0.02 ? [dx, Math.max(dy, 0.12), dz] : MOON_DIR));
    this.sun.intensity = dm(NIGHT.sunI, DAY.sunI, d) * (1 - 0.75 * wx.cloud);
    this._mix(this.sun.color, NIGHT.sun, DAY.sun, d).lerp(this._c.setHex(DUSK.sun), w);

    this.skyU.sunDir.value.set(dx, dy, dz);
    this.skyU.glow.value.setHex(DAY.sun).lerp(this._c.setHex(DUSK.sun), w);
    this.skyU.glowK.value = smooth(-0.15, 0.1, dy) * (1 - smooth(0.25, 0.6, dy) * 0.6);

    const cp = camera.position;
    this.dome.position.copy(cp);
    this.sunSprite.position.set(cp.x + dx * 800, cp.y + dy * 800, cp.z + dz * 800);
    this.sunSprite.material.opacity = 0.55 * smooth(-0.12, 0.05, dy) * (1 - 0.9 * wx.cloud) * (1 + 0.5 * wx.heat);
    this.moonSprite.position.set(cp.x - 480, cp.y + 560, cp.z + 320);
    this.moonSprite.material.opacity = this.night;
    this.stars.position.copy(cp);
    this.starMat.opacity = Math.max(0, this.night * 1.1 - 0.1);

    this._drift += dt;
    const bright = clamp(0.25 + d * 0.8 + (1 - this.night) * 0.2, 0.18, 1) * (1 - 0.42 * wx.cloud);
    const cl = 1 + wx.cloud * 0.9, covered = wx.cloud;
    for (const s of this.clouds) {
      const u = s.userData;
      let x = u.ox + this._drift * u.sp, rel = ((x - cp.x + 700) % 1400 + 1400) % 1400 - 700;
      s.position.set(cp.x + rel, u.y, cp.z + ((u.oz - cp.z * 0.0 + 700) % 1400 + 1400) % 1400 - 700);
      s.material.color.setRGB(bright, bright * 0.97 + 0.02, bright * 0.95 + 0.04);
      s.scale.set(u.w * cl, u.w * 0.4 * cl, 1); s.material.opacity = 0.9 * (1 - 0.85 * wx.heat) * (0.75 + 0.25 * covered);
    }
  }
}
