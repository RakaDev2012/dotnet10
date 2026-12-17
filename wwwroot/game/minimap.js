// minimap.js - peta mini dinamis (dunia tak terbatas): disampel bertahap per frame di sekitar van, arah depan = atas layar.
const N = 48, RADIUS = 150;

export class Minimap {
  constructor(canvas, world) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.world = world;
    this.buf = document.createElement('canvas'); this.buf.width = this.buf.height = N;
    this.bctx = this.buf.getContext('2d'); this.img = this.bctx.createImageData(N, N);
    this.row = N; this.cx = 0; this.cz = 0; this.h = 0; this.ready = false; this.icons = [];
  }

  begin(v) { this.cx = v.x; this.cz = v.z; this.h = v.heading; this.row = 0; this.houses = this.world.housesNear ? this.world.housesNear(v.x, v.z, RADIUS * 1.5) : []; }

  step(rows) {
    const w = this.world, s = Math.sin(this.h), c = Math.cos(this.h), d = this.img.data, scale = (RADIUS * 2) / N;
    for (let n = 0; n < rows && this.row < N; n++, this.row++) {
      const j = this.row, sy = (N / 2 - j - 0.5) * scale;
      for (let i = 0; i < N; i++) {
        const sx = (i - N / 2 + 0.5) * scale;
        // kanan layar = vektor kanan van (-cos h, sin h); atas layar = depan (sin h, cos h)
        const x = this.cx - c * sx + s * sy, z = this.cz + s * sx + c * sy;
        const rd = w.roadDist(x, z);
        let r, g, b;
        if (w.rivers.bridgeAtS(w.road.query(x, z).s, 2) && rd < 12.8) { r = 120; g = 84; b = 50; }
        else if (rd < 3.8) { r = 150; g = 120; b = 82; }
        else if (w.riverEdge(x, z) < 2.2) { r = 56; g = 128; b = 190; }
        else if (w.mudAt(x, z) > 0.2) { r = 92; g = 66; b = 42; }
        else {
          const h = w.height(x, z);
          if (h > 62) { r = 226; g = 230; b = 232; } else if (h > 38) { r = 128; g = 122; b = 110; }
          else if (h > 16) { r = 112; g = 140; b = 74; } else { r = 74 + h * 1.2; g = 128 + h * 0.8; b = 64; }
        }
        const k = (j * N + i) * 4; d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
      }
    }
    if (this.row >= N && !this.done) { this.done = true; this.bctx.putImageData(this.img, 0, 0); this.ready = true; this.drawn = { x: this.cx, z: this.cz, h: this.h, icons: this.icons, houses: this.houses || [] }; }
  }

  /** Inisial nama: huruf pertama (maks 2 kata). */
  ini(n) { const w = String(n || '?').split(/[\s_.\-]+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?')[0]).toUpperCase(); }
  /** Warna tetap per nama. */
  color(n) { let h = 0; for (const ch of String(n)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return 'hsl(' + (h % 360) + ',68%,42%)'; }
  /** Pointer pemain: lingkaran berwarna + inisial; a = sudut arah hadap (rad, searah jarum jam dari atas) atau null. */
  pointer(c, x, y, m, a, alpha, r = 9) {
    c.save(); c.globalAlpha = alpha; c.translate(x, y);
    if (a != null) { c.save(); c.rotate(a); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -r - 5); c.lineTo(4.5, -r + 1); c.lineTo(-4.5, -r + 1); c.closePath(); c.fill(); c.restore(); }
    c.fillStyle = this.color(m.n); c.strokeStyle = m.me ? '#fff' : 'rgba(0,0,0,.6)'; c.lineWidth = m.me ? 2.5 : 1.5;
    c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.font = 'bold ' + (r > 7 ? 10 : 8) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(this.ini(m.n), 0, 0.5);
    c.restore();
  }

  draw(v, marks) {
    if (this.row >= N) { this.done = false; this.begin(v); }
    this.step(8);
    const c = this.ctx, W = this.cv.width, H = this.cv.height;
    c.clearRect(0, 0, W, H);
    c.save(); c.beginPath(); c.arc(W / 2, H / 2, W / 2 - 2, 0, 7); c.clip();
    c.fillStyle = '#2b3a2a'; c.fillRect(0, 0, W, H);
    if (this.ready) {
      const d = this.drawn, px = W / N, scale = (RADIUS * 2) / N;
      // geser/putar sedikit agar peta terakhir tetap sejajar dengan posisi & arah van sekarang
      const dh = v.heading - d.h, dx = v.x - d.x, dz = v.z - d.z;
      const s0 = Math.sin(d.h), c0 = Math.cos(d.h);
      const ox = (-c0 * dx + s0 * dz) / scale * px, oy = -((s0 * dx + c0 * dz) / scale) * px;      // geser dalam piksel layar
      c.translate(W / 2, H / 2); c.rotate(-dh); c.translate(-ox, -oy);
      c.imageSmoothingEnabled = true;
      c.drawImage(this.buf, -W / 2, -H / 2, W, H);
      for (const ho of d.houses) {     // rumah: kotak kecil beratap
        const rx = ho.x - d.x, rz = ho.z - d.z, sx = (-c0 * rx + s0 * rz) / scale * px, sy = -((s0 * rx + c0 * rz) / scale) * px;
        c.fillStyle = '#f5b942'; c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 1.2; c.fillRect(sx - 3.5, sy - 2.5, 7, 6); c.strokeRect(sx - 3.5, sy - 2.5, 7, 6);
        c.beginPath(); c.moveTo(sx - 5, sy - 2.5); c.lineTo(sx, sy - 7); c.lineTo(sx + 5, sy - 2.5); c.closePath(); c.fillStyle = '#c4572a'; c.fill(); c.stroke();
      }
      c.fillStyle = '#e0392b';
      for (const st of d.icons) {
        const rx = st.px - d.x, rz = st.pz - d.z;
        const sx = (-c0 * rx + s0 * rz) / scale * px, sy = -((s0 * rx + c0 * rz) / scale) * px;
        c.beginPath(); c.arc(sx, sy, 7, 0, 7); c.fill();
        c.fillStyle = '#fff'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillText('P', sx, sy + 4); c.fillStyle = '#e0392b';
      }
    }
    c.restore();
    // pointer pemain yang berjalan kaki (lingkaran + inisial + ujung arah hadap); di luar jangkauan -> menempel di tepi
    const hs = Math.sin(v.heading), hc = Math.cos(v.heading), k = W / (RADIUS * 2), R = W / 2 - 11;
    const occ = [];
    for (const m of marks || []) {
      if (!m.foot) { occ.push(m); continue; }
      const rx = m.x - v.x, rz = m.z - v.z; let ux = (-hc * rx + hs * rz) * k, uy = -(hs * rx + hc * rz) * k;
      const l = Math.hypot(ux, uy), out = l > R; if (out) { ux = ux / l * R; uy = uy / l * R; }
      this.pointer(c, W / 2 + ux, H / 2 + uy, m, v.heading - m.yaw, out ? 0.7 : 1);
    }
    // pointer campervan: segitiga sama kaki menghadap depan van, inisial pengemudi di dalamnya
    {
      const drv = (marks || []).find((m) => !m.foot && m.drv);
      c.save(); c.translate(W / 2, H / 2);
      c.fillStyle = drv ? this.color(drv.n) : '#8a93a0'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(0, -14); c.lineTo(10, 10); c.lineTo(-10, 10); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.font = 'bold 10px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(drv ? this.ini(drv.n) : 'V', 0, 4); c.textBaseline = 'alphabetic';
      c.restore();
      // penumpang di dalam van: chip kecil di bawah segitiga
      const pas = occ.filter((m) => !m.drv);
      pas.forEach((m, i) => { const x = W / 2 + (i - (pas.length - 1) / 2) * 15, y = H / 2 + 22; this.pointer(c, x, y, m, null, 1, 6); });
    }
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2; c.beginPath(); c.arc(W / 2, H / 2, W / 2 - 1.5, 0, 7); c.stroke();
  }
}
