// player.js - pemain berjalan kaki: di luar (dunia), di dalam van (koordinat lokal), atau duduk di kursi. Murni (tanpa Three.js).
import { hitObs } from './terrain.js';
import { FLOOR_Y, INT, SEATS, COLLIDERS, BOX, DOOR, DOORS, openDoorAt, doorNear, SCALE, toWorld, toLocal, EYE_STAND, EYE_SEAT, EYE_DRIVE } from './van-layout.js';

const C_PASS = COLLIDERS[7], C_DRV = COLLIDERS[6];   // kursi depan: dilewati saat pintu depan terbuka (bisa melangkah masuk)

export const FOOT = 0, IN = 1, SEAT = 2;
const RAD = 0.35;
const HN = { nx: 0, nz: 0 };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Player {
  constructor(name) {
    this.name = name; this.mode = FOOT; this.seat = -1;
    this.x = 0; this.y = 0; this.z = 0;        // FOOT: dunia. IN/SEAT: lokal van
    this.act = 0; this.flags = 0; this.yaw = 0; this.pitch = 0;              // FOOT: yaw dunia. IN/SEAT: relatif van (0 = depan, + = ke kiri)
    this.vx = 0; this.vz = 0; this.vy = 0; this.speed = 0; this.ground = true;
    this._l = { x: 0, z: 0 }; this._w = { x: 0, z: 0 };
  }

  pose() { return [this.mode, this.seat, +this.x.toFixed(2), +this.y.toFixed(2), +this.z.toFixed(2), +this.yaw.toFixed(2), +this.pitch.toFixed(2), +this.speed.toFixed(1), this.held || 0, this.act | 0, this.flags | 0]; }

  placeFoot(x, z, yaw, world) { this.mode = FOOT; this.seat = -1; this.x = x; this.z = z; this.y = world.height(x, z); this.yaw = yaw; this.vx = this.vz = this.vy = 0; }

  // ---------------------------------------------------------------- jarak ke van (dari luar)
  distToVan(van) {
    const l = toLocal(van, this.x, this.z, this._l);
    const dx = Math.max(Math.abs(l.x) - BOX.hx, 0), dz = Math.max(Math.abs(l.z) - BOX.hz, 0);
    return Math.hypot(dx, dz) * SCALE;   // meter
  }

  // ---------------------------------------------------------------- update
  /** in: {fwd, str, sprint, jump}; ctx: {world, van}. */
  update(dt, inp, ctx) {
    if (this.mode === SEAT) { this.speed = 0; return; }
    const sprint = inp.sprint ? 1.7 : 1;
    if (this.mode === FOOT) this.updateFoot(dt, inp, sprint, ctx); else this.updateInside(dt, inp, ctx);
  }

  updateFoot(dt, inp, sprint, { world, van, doors }) {
    this.inPush = false;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let mx = s * inp.fwd - c * inp.str, mz = c * inp.fwd + s * inp.str;
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    this.inWater = world.waterAt(this.x, this.z) !== null && world.surface(this.x, this.z).type === 'water';
    const sp = 3.2 * sprint * (this.inWater ? 0.5 : 1) * (inp.scale || 1);   // berarung: setengah kecepatan; sekarat/lapar/lelah: melambat
    const k = Math.min(1, dt * 10), rg = this.rag;
    if (rg) {                                                                    // ragdoll: terlempar, tak bisa dikendalikan
      rg.t += dt; const f = Math.exp(-(this.ground ? 2.6 : 0.12) * dt); rg.vx *= f; rg.vz *= f; this.vx = rg.vx; this.vz = rg.vz;
      if (rg.t >= rg.dur) this.rag = null;
    } else { this.vx += (mx * sp - this.vx) * k; this.vz += (mz * sp - this.vz) * k; }
    this.x += this.vx * dt; this.z += this.vz * dt;
    // pohon, batu, tiang, bangunan
    const list = world.obstaclesNear(this.x, this.z, 6);
    for (let i = 0; i < list.length; i++) {
      const o = list[i]; if (o.vanOnly) continue; const pen = hitObs(o, this.x, this.z, RAD, HN);
      if (pen > 0) { this.x += HN.nx * pen; this.z += HN.nz * pen; }
    }
    // badan van (tidak bisa ditembus dari luar)
    if (van) {
      const lc = toLocal(van, this.x, this.z, this._l), hx = BOX.hx + RAD / SCALE, hz = BOX.hz + RAD / SCALE;
      const side = lc.x >= 0 ? 1 : -1, inDoor = !!openDoorAt(doors, side, lc.z, 0.1);   // pintu terbuka: boleh melangkah masuk
      if (Math.abs(lc.x) < hx && Math.abs(lc.z) < hz && inDoor) this.inPush = Math.abs(lc.x) < BOX.hx - 0.05;
      else if (Math.abs(lc.x) < hx && Math.abs(lc.z) < hz) {
        const px = hx - Math.abs(lc.x), pz = hz - Math.abs(lc.z);
        if (px < pz) lc.x = Math.sign(lc.x || 1) * hx; else lc.z = Math.sign(lc.z || 1) * hz;
        toWorld(van, lc.x, lc.z, this._w); this.x = this._w.x; this.z = this._w.z;
      }
    }
    this.speed = Math.hypot(this.vx, this.vz);
    // tanah + lompat
    const gy = world.height(this.x, this.z);
    if (inp.jump && this.ground && !this.rag) { this.vy = 6.0; this.ground = false; }
    this.vy -= 20 * dt; this.y += this.vy * dt;
    if (this.y <= gy) { this.y = gy; if (this.rag && this.vy < -3) { this.vy = -this.vy * 0.3; this.rag.vx *= 0.65; this.rag.vz *= 0.65; this.ground = false; } else { this.vy = 0; this.ground = true; } } else this.ground = this.y - gy < 0.05;
  }

  updateInside(dt, inp, ctx) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);      // arah lokal: (sinψ, cosψ)
    let mx = s * inp.fwd - c * inp.str, mz = c * inp.fwd + s * inp.str;
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const sp = (2.0 / SCALE) * (inp.sprint ? 1.4 : 1), k = Math.min(1, dt * 10);   // kecepatan dalam satuan model (dunia 2 m/s)
    this.vx += (mx * sp - this.vx) * k; this.vz += (mz * sp - this.vz) * k;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.resolveInside(ctx && ctx.doors);
    this.outPush = Math.abs(this.x) >= BOX.hx - 0.08;   // berjalan keluar lewat pintu terbuka (game.js lalu memanggil doExit)
    this.y = FLOOR_Y; this.speed = Math.hypot(this.vx, this.vz) * SCALE;
  }

  /** Di lebar pintu geser yang terbuka, dinding kiri tembus: pemain boleh terus berjalan ke luar. */
  inDoorway(doors) { return !!openDoorAt(doors, 1, this.z, 0.12); }

  resolveInside(doors) {
    const dL = openDoorAt(doors, 1, this.z, 0.12), dR = openDoorAt(doors, -1, this.z, 0.12);
    const xMax = dL ? BOX.hx + 0.05 : INT.xMax, xMin = dR ? -BOX.hx - 0.05 : INT.xMin;
    this.x = clamp(this.x, xMin, xMax); this.z = clamp(this.z, INT.zMin, INT.zMax);
    const r = 0.22;
    for (const b of COLLIDERS) {
      if ((b === C_PASS && dL && dL.id === 'l') || (b === C_DRV && dR && dR.id === 'r')) continue;   // pintu depan terbuka: kursi bisa dilewati
      const cx = clamp(this.x, b.x0, b.x1), cz = clamp(this.z, b.z0, b.z1);
      let dx = this.x - cx, dz = this.z - cz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d < 1e-5) {                                  // pusat di dalam kotak: dorong keluar lewat sisi terdekat
          const l = this.x - b.x0, rr = b.x1 - this.x, t = this.z - b.z0, u = b.z1 - this.z, m = Math.min(l, rr, t, u);
          if (m === l) this.x = b.x0 - r; else if (m === rr) this.x = b.x1 + r; else if (m === t) this.z = b.z0 - r; else this.z = b.z1 + r;
        } else { this.x = cx + (dx / d) * r; this.z = cz + (dz / d) * r; }
      }
    }
    this.x = clamp(this.x, xMin, xMax); this.z = clamp(this.z, INT.zMin, INT.zMax);
  }

  // ---------------------------------------------------------------- masuk / keluar / duduk
  /** Di luar van dan cukup dekat dengan sebuah pintu (geser / depan kiri / depan kanan): mengembalikan pintunya atau null. */
  nearDoorOutside(van) {
    if (this.mode !== FOOT) return null;
    const l = toLocal(van, this.x, this.z, this._l), side = l.x >= 0 ? 1 : -1;
    if (Math.abs(l.x) > BOX.hx + 1.6) return null;
    return doorNear(side, l.z, 0.9);
  }

  /** Di dalam van (berdiri atau duduk di kursi depan) dan dekat sebuah pintu: mengembalikan pintunya atau null. */
  nearDoorInside() {
    if (this.mode === SEAT) { const sd = SEATS[this.seat]; return sd && sd.id <= 1 ? DOORS.find((d) => d.seat === sd.id) || null : null; }
    if (this.mode !== IN) return null;
    const side = this.x >= 0 ? 1 : -1;
    if (Math.abs(this.x) < 0.2) return null;
    return doorNear(side, this.z, 0.2);
  }

  canEnter(van) { return !!this.nearDoorOutside(van); }

  /** Masuk lewat pintu `d` (harus terbuka): pintu geser -> di lorong; pintu depan -> di ambang pintu (lalu Duduk). */
  enter(van, d) {
    d = d || this.nearDoorOutside(van); if (!d) return false;
    const l = toLocal(van, this.x, this.z, this._l);
    const yawRel = this.yaw - van.heading;
    this.mode = IN; this.seat = -1;
    if (d.id === 's') { this.x = 0.3; this.z = clamp(l.z, d.z - 0.3, d.z + 0.3); }
    else { this.x = d.side * 0.95; this.z = d.z; }
    this.resolveInside({ [d.id]: true });
    this.y = FLOOR_Y; this.vx = this.vz = 0; this.yaw = yawRel;
    return true;
  }

  /** Keluar lewat pintu `d`. */
  exit(van, world, d) {
    if (this.mode === FOOT) return false;
    d = d || this.nearDoorInside() || DOORS[0];
    if (this.mode === SEAT) this.stand();
    const w = toWorld(van, d.side * (BOX.hx + 0.55), d.id === 's' ? clamp(this.z, d.z - 0.5, d.z + 0.5) : d.z, this._w);
    this.mode = FOOT; this.seat = -1;
    this.x = w.x; this.z = w.z; this.y = world.height(w.x, w.z); this.yaw = van.heading + this.yaw; this.vx = this.vz = this.vy = 0; this.ground = true;
    return true;
  }

  sit(id) {
    const s = SEATS[id]; if (!s) return false;
    this.mode = SEAT; this.seat = id; this.x = s.x; this.z = s.z; this.y = FLOOR_Y; this.yaw = s.yaw; this.pitch = s.lie ? 0.7 : 0; this.vx = this.vz = 0;
    return true;
  }

  stand() {
    if (this.mode !== SEAT) return false;
    const s = SEATS[this.seat];
    this.mode = IN; this.seat = -1;
    this.x = s.x + (s.x < 0 ? 0.62 : -0.62); this.z = s.z - (s.id <= 1 ? 0.15 : 0);
    if (s.lie) { this.x = 0; this.z = -0.7; }
    if (s.id <= 1) this.x = s.x < 0 ? -0.1 : 0.1;
    this.resolveInside(); this.vx = this.vz = 0;
    return true;
  }

  /** Posisi mata dalam koordinat lokal van (IN/SEAT). */
  eyeLocal(out) {
    out.x = this.x; out.z = this.z;
    if (this.mode === SEAT && SEATS[this.seat] && SEATS[this.seat].eye) {   // duduk: mata di sandaran kepala kursi
      const s = SEATS[this.seat], e = s.eye;
      if (s.lie) { out.x = s.x; out.z = s.z + e.back; out.y = FLOOR_Y + s.top + e.y; return out; }
      out.x -= Math.sin(s.yaw) * e.back; out.z -= Math.cos(s.yaw) * e.back; out.y = FLOOR_Y + e.y;
      return out;
    }
    out.y = FLOOR_Y + (this.mode === SEAT ? (this.seat === 0 ? EYE_DRIVE : EYE_SEAT) : EYE_STAND);
    return out;
  }
}
