// util3d.js - pembantu Three.js: gabung geometri, tekstur kanvas, pencampuran warna.
// THREE selalu diterima sebagai parameter (dimuat lewat <script>, bukan import).

/** Gabungkan banyak geometri jadi satu BufferGeometry ber-warna vertex. parts: [{g, c, m?}] */
export function mergeParts(THREE, parts) {
  const geos = [];
  let n = 0;
  for (const p of parts) {
    const g = p.g.index ? p.g.toNonIndexed() : p.g.clone();
    if (p.m) g.applyMatrix4(p.m);
    geos.push({ g, c: new THREE.Color(p.c) });
    n += g.attributes.position.count;
  }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const { g, c } of geos) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, cnt = g.attributes.position.count;
    pos.set(P, o * 3); nor.set(N, o * 3);
    for (let i = 0; i < cnt; i++) { col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b; }
    o += cnt;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

/** Gabung geometri yang SUDAH punya atribut color: items = [{g, m?}]. Hasil non-indexed. */
export function mergeColored(THREE, items) {
  const geos = []; let n = 0;
  for (const it of items) { const g = it.g.index ? it.g.toNonIndexed() : it.g.clone(); if (it.m) g.applyMatrix4(it.m); geos.push(g); n += g.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

export function matrix(THREE, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  return m;
}

/** Salinan tekstur dengan resolusi f (default 25% per sisi) untuk objek jauh / tak terlihat kamera. */
export function lowResTexture(THREE, tex, f = 0.25) {
  const src = tex.image, c = document.createElement('canvas');
  const abs = f > 1;                                    // f > 1: ukuran piksel mutlak per sisi
  c.width = abs ? f : Math.max(8, Math.round(src.width * f)); c.height = abs ? f : Math.max(8, Math.round(src.height * f));
  const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(src, 0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 1;
  if (tex.magFilter === THREE.NearestFilter) nearest(THREE, t);
  return t;
}

/** Mode piksel: tanpa interpolasi & tanpa mipmap (tepi piksel tetap tegas). */
export function nearest(THREE, t) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.anisotropy = 1; return t; }

/** Tekstur format 16x16 piksel: digambar lewat draw(ctx,w,h) pada resolusi kerja (w,h), lalu dirata-ratakan ke n x n piksel.
 *  Bila w/h < n, kanvas kerja diperbesar bulat (ctx.scale) agar gambar tetap utuh dan tajam di n x n. */
export function pixelTexture(THREE, w, h, draw, n = 16) {
  const fx = Math.max(1, Math.ceil(n / w)), fy = Math.max(1, Math.ceil(n / h));
  const lw = w, lh = h; w *= fx; h *= fy;
  const src = document.createElement('canvas'); src.width = w; src.height = h;
  const sx = src.getContext('2d'); sx.scale(fx, fy); draw(sx, lw, lh);
  const A = sx.getImageData(0, 0, w, h).data;
  const c = document.createElement('canvas'); c.width = n; c.height = n;
  const x = c.getContext('2d'), out = x.createImageData(n, n);
  const bw = w / n, bh = h / n;
  for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
    let r = 0, g = 0, b = 0, a = 0, k = 0;
    for (let yy = Math.floor(py * bh); yy < Math.floor((py + 1) * bh); yy++) for (let xx = Math.floor(px * bw); xx < Math.floor((px + 1) * bw); xx++) {
      const i = (yy * w + xx) * 4, al = A[i + 3]; r += A[i] * al; g += A[i + 1] * al; b += A[i + 2] * al; a += al; k++;
    }
    const o = (py * n + px) * 4;
    if (a > 0) { out.data[o] = r / a; out.data[o + 1] = g / a; out.data[o + 2] = b / a; }
    out.data[o + 3] = k ? a / k : 0;
  }
  x.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  return nearest(THREE, t);
}

export function canvasTexture(THREE, w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

/** Gabungkan mesh statis (anak langsung `base`) per bahan jadi satu mesh -> draw call turun. `skip` = Set objek yang tidak boleh digabung (dipakai/dianimasikan kode lain). */
export function mergeStaticChildren(THREE, base, skip) {
  base.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(base.matrixWorld).invert(), tmp = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), groups = new Map();
  for (const me of base.children.slice()) {
    if (!me.isMesh || skip.has(me) || me.userData.merged || me.renderOrder !== 0 || !me.visible || Array.isArray(me.material) || me.isInstancedMesh) continue;
    const g = me.geometry, A = g.attributes; if (!g.index || !A.normal || !A.uv || A.color || me.material.vertexColors || me.material.transparent) continue;
    let a = groups.get(me.material); if (!a) groups.set(me.material, a = []); a.push(me);
  }
  let removed = 0;
  for (const [m, meshes] of groups) {
    if (meshes.length < 2) continue;
    let nv = 0, ni = 0; for (const me of meshes) { nv += me.geometry.attributes.position.count; ni += me.geometry.index.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni); let vo = 0, io = 0;
    for (const me of meshes) {
      const g = me.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv;
      me.updateMatrix(); tmp.copy(me.matrix); nm.getNormalMatrix(tmp);
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(tmp); P[(vo + i) * 3] = v.x; P[(vo + i) * 3 + 1] = v.y; P[(vo + i) * 3 + 2] = v.z;
        v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); N[(vo + i) * 3] = v.x; N[(vo + i) * 3 + 1] = v.y; N[(vo + i) * 3 + 2] = v.z;
        U[(vo + i) * 2] = ua.getX(i); U[(vo + i) * 2 + 1] = ua.getY(i);
      }
      for (let i = 0; i < g.index.count; i++) I[io + i] = g.index.getX(i) + vo;
      vo += pa.count; io += g.index.count; base.remove(me); removed++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setIndex(new THREE.BufferAttribute(I, 1));
    geo.computeBoundingSphere(); const mm = new THREE.Mesh(geo, m); mm.userData.merged = true; base.add(mm);
  }
  return removed;
}
