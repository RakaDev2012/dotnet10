// fx.js - tali derek, penanda benda yang bisa diikat, partikel (debu, lumpur, asap, percikan).
import { canvasTexture } from './util3d.js';

const SEG = 22, SIDES = 5;

class RopeMesh {
  constructor(THREE, scene, color) {
    this.THREE = THREE;
    const vc = (SEG + 1) * SIDES;
    this.pos = new Float32Array(vc * 3); this.nor = new Float32Array(vc * 3);
    const idx = [];
    for (let s = 0; s < SEG; s++) for (let k = 0; k < SIDES; k++) {
      const a = s * SIDES + k, b = s * SIDES + (k + 1) % SIDES, c = (s + 1) * SIDES + k, d = (s + 1) * SIDES + (k + 1) % SIDES;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, emissive: 0x000000 });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    scene.add(this.mesh);
    this.hook = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: 0x9a9ea6, metalness: 0.9, roughness: 0.3 }));
    this.hook.visible = false;
    scene.add(this.hook);
    this.t = 0;
  }

  update(view, dt) {
    const THREE = this.THREE;
    if (view.state === 'idle') { this.mesh.visible = false; this.hook.visible = false; return; }
    this.mesh.visible = true; this.hook.visible = true;
    this.t += dt;
    const mx = view.mx, my = view.my, mz = view.mz, ex = view.ex, ey = view.ey, ez = view.ez;
    const dx = ex - mx, dy = ey - my, dz = ez - mz, len = Math.hypot(dx, dy, dz) || 0.001;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    // dua vektor tegak lurus
    let ax = -uz, az = ux, al = Math.hypot(ax, az);
    if (al < 1e-4) { ax = 1; az = 0; al = 1; }
    ax /= al; az /= al;
    const bx = uy * az, by = uz * ax - ux * az, bz = -uy * ax;
    // kendur: melengkung ke bawah; tegang: hampir lurus + bergetar halus saat menarik
    const sag = Math.min(3.2, view.slack * 0.6) + (view.tight ? 0 : 0.02 * len);
    const vib = view.reeling && view.tight ? 0.025 : 0;
    const r = view.tight ? 0.05 : 0.045;
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      let px = mx + dx * t, py = my + dy * t - Math.sin(t * Math.PI) * sag, pz = mz + dz * t;
      const w = Math.sin(t * Math.PI) * vib * Math.sin(this.t * 38 + t * 14);
      px += ax * w; pz += az * w; py += w * 0.6;
      for (let k = 0; k < SIDES; k++) {
        const th = (k / SIDES) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
        const nx = ax * c + bx * sn, ny = by * sn, nz = az * c + bz * sn;
        const i = (s * SIDES + k) * 3;
        this.pos[i] = px + nx * r; this.pos[i + 1] = py + ny * r; this.pos[i + 2] = pz + nz * r;
        this.nor[i] = nx; this.nor[i + 1] = ny; this.nor[i + 2] = nz;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
    this.mat.emissive.setRGB(view.reeling ? 0.25 : 0, view.reeling ? 0.12 : 0, 0);
    this.hook.position.set(ex, ey, ez);
  }
}

export class Fx {
  constructor(THREE, scene, q) {
    this.THREE = THREE; this.scene = scene;
    this.ropes = { front: new RopeMesh(THREE, scene, 0xe0a22e), rear: new RopeMesh(THREE, scene, 0xd6762c) };

    // cincin penanda benda target
    const ringTex = canvasTexture(THREE, 128, 128, (c, w, h) => {
      c.strokeStyle = '#fff'; c.lineWidth = 9; c.beginPath(); c.arc(w / 2, h / 2, w * 0.36, 0, 7); c.stroke();
      c.lineWidth = 5; c.beginPath(); c.arc(w / 2, h / 2, w * 0.2, 0, 7); c.stroke();
    });
    this.hints = {};
    for (const [id, color] of [['front', 0x4ee6c4], ['rear', 0xffa24a]]) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, color, transparent: true, depthTest: false, depthWrite: false, fog: false }));
      m.visible = false; m.renderOrder = 20; scene.add(m);
      this.hints[id] = m;
    }
    this.hintT = 0;

    // partikel
    const N = this.N = q.particles || 260;
    this.pPos = new Float32Array(N * 3); this.pCol = new Float32Array(N * 3); this.pSize = new Float32Array(N); this.pAlpha = new Float32Array(N);
    this.life = new Float32Array(N); this.maxLife = new Float32Array(N);
    this.vel = new Float32Array(N * 3); this.grow = new Float32Array(N); this.size0 = new Float32Array(N); this.a0 = new Float32Array(N); this.grav = new Float32Array(N);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.pAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.u = { scale: { value: 500 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: 'attribute float size; attribute float alpha; attribute vec3 color; varying float vA; varying vec3 vC; uniform float scale;' +
        'void main(){ vA = alpha; vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.35, 1.0, d)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC, a); }',
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);
    this.acc = { dust: 0, exhaust: 0, mud: 0, smoke: 0 };
    this._p = { x: 0, y: 0, z: 0 };
  }

  setScale(heightPx, fovDeg) { this.u.scale.value = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360)); }

  emit(x, y, z, vx, vy, vz, size, grow, life, r, g, b, alpha, grav = 0) {
    const i = this.next; this.next = (this.next + 1) % this.N;
    this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y; this.pPos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.pCol[i * 3] = r; this.pCol[i * 3 + 1] = g; this.pCol[i * 3 + 2] = b;
    this.size0[i] = size; this.grow[i] = grow; this.life[i] = life; this.maxLife[i] = life; this.a0[i] = alpha; this.grav[i] = grav;
    this.pSize[i] = size; this.pAlpha[i] = alpha;
  }

  /** Dipanggil tiap frame. model = VanModel (untuk posisi knalpot/roda). */
  updateVan(dt, v, model, night) {
    const surf = v.surface || { type: 'road' };
    const sp = Math.abs(v.v), p = this._p;
    const a = this.acc;
    const dayK = night ? 0.45 : 1;
    // debu / lumpur dari roda belakang
    const rate = surf.type === 'road' ? 0 : sp > 2.5 || v.wheelSpin > 0.1 ? Math.min(70, 4 + sp * 1.4 + v.wheelSpin * 40 + (v.drift ? 30 : 0)) : 0;
    a.dust += rate * dt;
    while (a.dust >= 1) {
      a.dust -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      model.localToWorld(v, side * 1.1, 0.15, -1.9, p);
      if (surf.type === 'mud') this.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 2.5, 2 + Math.random() * 3.5, (Math.random() - 0.5) * 2.5, 0.35, 0.3, 0.8, 0.27, 0.19, 0.11, 0.9, 9);
      else {
        const dc = surf.type === 'dirt' ? [0.62, 0.52, 0.38] : [0.45, 0.55, 0.32];
        this.emit(p.x, p.y + 0.1, p.z, (Math.random() - 0.5) * 1.4, 0.6 + Math.random(), (Math.random() - 0.5) * 1.4, 0.9, 2.2, 1.3, dc[0] * dayK, dc[1] * dayK, dc[2] * dayK, 0.38);
      }
    }
    // asap ban saat rem tangan / selip di aspal
    if ((surf.type === 'road' && (v.drift || (v.braking && sp > 6 && Math.abs(v.vl) > 1.5))) || (surf.type === 'road' && v.wheelSpin > 0.3)) {
      a.smoke += 45 * dt;
      while (a.smoke >= 1) {
        a.smoke -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        model.localToWorld(v, side * 1.1, 0.2, -1.8, p);
        this.emit(p.x, p.y, p.z, (Math.random() - 0.5), 0.5 + Math.random() * 0.8, (Math.random() - 0.5), 0.8, 2.8, 1.1, 0.82 * dayK, 0.82 * dayK, 0.84 * dayK, 0.42);
      }
    }
    // knalpot
    if (v.engineOn) {
      a.exhaust += (3 + (v.rpm - 900) / 600) * dt;
      while (a.exhaust >= 1) {
        a.exhaust -= 1;
        model.localToWorld(v, -0.85, 0.3, -3.1, p);
        const s = Math.sin(v.heading), c = Math.cos(v.heading);
        this.emit(p.x, p.y, p.z, -s * (1 + sp * 0.1) * 0.5, 0.5 + Math.random() * 0.4, -c * (1 + sp * 0.1) * 0.5, 0.3, 1.2, 1.0, 0.7 * dayK, 0.7 * dayK, 0.72 * dayK, 0.22);
      }
    }
    // mesin terjebak: asap putih dari kap
    if (v.stuck) {
      a.smoke += 8 * dt;
      while (a.smoke >= 1) { a.smoke -= 1; model.localToWorld(v, (Math.random() - 0.5) * 0.8, 1.5, 2.2, p); this.emit(p.x, p.y, p.z, 0, 1.2, 0, 0.5, 2.5, 1.8, 0.9, 0.9, 0.9, 0.3); }
    }
    for (const e of v.events) {
      if (e.type === 'hit') {
        const n = Math.round(6 + e.strength * 14);
        for (let k = 0; k < n; k++) {
          model.localToWorld(v, (Math.random() - 0.5) * 2, 0.8, 3, p);
          this.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 6, 1 + Math.random() * 4, (Math.random() - 0.5) * 6, 0.25, 0.3, 0.55, 1, 0.8, 0.4, 1, 9);
        }
      }
    }
  }

  updateParticles(dt) {
    const N = this.N;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) { this.pAlpha[i] = 0; continue; }
      this.life[i] -= dt;
      const t = 1 - Math.max(0, this.life[i]) / this.maxLife[i];
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.vel[i * 3] *= 1 - Math.min(1, dt * 1.2); this.vel[i * 3 + 2] *= 1 - Math.min(1, dt * 1.2);
      this.pPos[i * 3] += this.vel[i * 3] * dt; this.pPos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pPos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.pSize[i] = this.size0[i] + this.grow[i] * t;
      this.pAlpha[i] = this.a0[i] * (1 - t) * Math.min(1, t * 8 + 0.2);
    }
    const g = this.points.geometry.attributes;
    g.position.needsUpdate = true; g.color.needsUpdate = true; g.size.needsUpdate = true; g.alpha.needsUpdate = true;
  }

  /** Tali + penanda target. winches = {front, rear}; van v; world. */
  updateRopes(dt, v, winches, time) {
    this.hintT += dt;
    for (const id of ['front', 'rear']) {
      const w = winches[id];
      this.ropes[id].update(w.view(v), dt);
      const h = this.hints[id];
      if (w.state === 'idle') {
        const p = w.pick(v, this._world);
        if (p) {
          const a = p.anchor, k = 1 + 0.12 * Math.sin(this.hintT * 5);
          h.visible = true; h.position.set(a.x, a.y + a.ah, a.z);
          const s = (1.2 + a.r * 1.2) * k * (1 + p.dist * 0.012);
          h.scale.set(s, s, 1);
        } else h.visible = false;
      } else h.visible = false;
    }
  }
}
