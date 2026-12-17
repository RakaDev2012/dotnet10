// winch.js - derek (winch) depan/belakang dengan tali. Tali HARUS terikat pada benda (pohon/batu/tiang/tonggak).
// Remot memicu: Pasang/Lepas, Tarik otomatis (mobil tertarik ke arah benda), Kendur.
import { VAN, VAN_SCALE } from './config.js';

export const WINCH_RANGE = 38;
const CONE = 0.75;           // sudut bidik (rad) dari sumbu mobil
const REEL_SPEED = 3.2;      // m/s
const STOP_DIST = 2.2;       // berhenti otomatis saat sedekat ini
const EXTEND_TIME = 0.35;

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

export class Winch {
  constructor(id) {
    this.id = id;                                // 'front' | 'rear'
    this.dir = id === 'front' ? 1 : -1;
    this.label = id === 'front' ? 'depan' : 'belakang';
    this.state = 'idle';                         // idle | extending | attached
    this.anchor = null;
    this.L = 0;
    this.reeling = false;
    this.extendT = 0;
    this.endX = 0; this.endY = 0; this.endZ = 0;
    this.dist = 0;
    this.events = [];
    this._view = { state: 'idle', mx: 0, my: 0, mz: 0, ex: 0, ey: 0, ez: 0, slack: 0, reeling: false, tight: false };
    this._m = { x: 0, y: 0, z: 0 };
  }

  mount(v) {
    const f = this.dir * VAN.MOUNT_Z * VAN_SCALE, m = this._m;
    m.x = v.x + Math.sin(v.heading) * f;
    m.z = v.z + Math.cos(v.heading) * f;
    m.y = v.y + 0.75;
    return m;
  }

  /** Benda terbaik untuk diikat (tanpa efek samping): {anchor, dist} atau null. */
  pick(v, world) {
    const m = this.mount(v);
    const dx = Math.sin(v.heading) * this.dir, dz = Math.cos(v.heading) * this.dir;
    let best = null, bs = 1e9, bd = 0;
    const list = world.obstaclesNear(m.x, m.z, WINCH_RANGE);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.anchor) continue;
      const vx = a.x - m.x, vz = a.z - m.z, d = Math.hypot(vx, vz);
      if (d < 1.5 || d > WINCH_RANGE) continue;
      const ang = Math.acos(Math.min(1, Math.max(-1, (vx * dx + vz * dz) / d)));
      if (ang > CONE) continue;
      const score = d * (1 + ang * 1.5);
      if (score < bs) { bs = score; best = a; bd = d; }
    }
    return best ? { anchor: best, dist: bd } : null;
  }

  fire(v, world) {
    if (this.state !== 'idle') return { ok: false, msg: 'Tali ' + this.label + ' sudah terpasang' };
    const p = this.pick(v, world);
    if (!p) return { ok: false, msg: 'Tidak ada benda untuk mengikat tali ' + this.label + ' (maks ' + WINCH_RANGE + ' m)' };
    const m = this.mount(v), a = p.anchor;
    const nx = (a.x - m.x) / p.dist, nz = (a.z - m.z) / p.dist;
    const ex = a.x - nx * a.r, ez = a.z - nz * a.r, ey = a.y + a.ah;
    this.anchor = a;
    this.L = Math.hypot(ex - m.x, ez - m.z, ey - m.y) + 1.0;
    this.state = 'extending';
    this.extendT = EXTEND_TIME;
    this.reeling = false;
    return { ok: true, msg: 'Tali ' + this.label + ' terikat ke ' + this.nameOf(a) + ' (' + Math.round(p.dist) + ' m)' };
  }

  nameOf(a) {
    return a.type === 'tree' ? 'pohon' : a.type === 'rock' ? 'batu' : a.type === 'post' ? 'tonggak' : 'benda';
  }

  release() {
    if (this.state === 'idle') return { ok: false, msg: 'Tali ' + this.label + ' belum terpasang' };
    this.state = 'idle'; this.anchor = null; this.reeling = false;
    return { ok: true, msg: 'Tali ' + this.label + ' dilepas' };
  }

  toggleReel() {
    if (this.state !== 'attached') return { ok: false, msg: 'Pasang tali ' + this.label + ' ke benda dulu' };
    this.reeling = !this.reeling;
    return { ok: true, msg: this.reeling ? 'Menarik ke ' + this.label + '...' : 'Tarik dihentikan' };
  }

  stop() { this.reeling = false; }

  consumeEvents() { const e = this.events.slice(); this.events.length = 0; return e; }

  update(dt, v, world, slackHeld) {
    if (this.state === 'idle') return;
    const m = this.mount(v), a = this.anchor;
    let vx = a.x - m.x, vz = a.z - m.z;
    const dc = Math.hypot(vx, vz) || 0.001;
    this.endX = a.x - (vx / dc) * a.r;
    this.endZ = a.z - (vz / dc) * a.r;
    this.endY = a.y + a.ah;
    const ex = this.endX - m.x, ez = this.endZ - m.z, ey = this.endY - m.y;
    const d = Math.hypot(ex, ez) || 0.001;
    this.dist = Math.hypot(d, ey);

    if (this.state === 'extending') {
      this.extendT -= dt;
      if (this.extendT <= 0) { this.state = 'attached'; this.events.push({ type: 'attached' }); }
      return;
    }

    const enx = ex / d, enz = ez / d;
    const w = v.worldVel();

    if (slackHeld) { this.L = Math.min(48, this.L + 3 * dt); this.reeling = false; }

    if (this.reeling) {
      const speed = Math.min(REEL_SPEED, 0.7 + Math.max(0, d - STOP_DIST) * 0.6);
      const dvx = enx * speed - w.x, dvz = enz * speed - w.z;
      const dl = Math.hypot(dvx, dvz), maxd = 12 * dt, k = dl > maxd ? maxd / dl : 1;
      v.setWorldVel(w.x + dvx * k, w.z + dvz * k);
      // luruskan badan mobil menghadap/membelakangi benda saat ditarik
      const dirHeading = v.heading + (this.dir < 0 ? Math.PI : 0);
      const err = wrap(Math.atan2(enx, enz) - dirHeading);
      if (Math.abs(err) > 0.02) v.rotate(Math.max(-0.9, Math.min(0.9, err * 2.2)) * dt);
      this.L = Math.max(0.5, this.dist);
      if (d <= STOP_DIST) { this.reeling = false; this.events.push({ type: 'arrived' }); }
    } else if (this.dist > this.L) {
      // tali sebagai tambatan: mobil tidak bisa menjauh lebih dari panjang tali
      const stretch = this.dist - this.L;
      const vr = w.x * enx + w.z * enz;
      if (vr < 0) v.setWorldVel(w.x - vr * enx, w.z - vr * enz);
      const c = Math.min(stretch, stretch * Math.min(1, 10 * dt));
      v.x += enx * c; v.z += enz * c;
    }
  }

  /** Data untuk menggambar tali. */
  view(v) {
    const o = this._view;
    if (this.state === 'idle') { o.state = 'idle'; return o; }
    const m = this.mount(v);
    o.state = this.state;
    o.mx = m.x; o.my = m.y; o.mz = m.z;
    let ex = this.endX, ey = this.endY, ez = this.endZ;
    if (this.state === 'extending') {
      const p = 1 - Math.max(0, this.extendT) / EXTEND_TIME;
      ex = m.x + (ex - m.x) * p; ey = m.y + (ey - m.y) * p; ez = m.z + (ez - m.z) * p;
    }
    o.ex = ex; o.ey = ey; o.ez = ez;
    o.slack = this.state === 'attached' ? Math.max(0, this.L - this.dist) : 0;
    o.reeling = this.reeling;
    o.tight = this.state === 'attached' && o.slack < 0.15;
    return o;
  }
}
