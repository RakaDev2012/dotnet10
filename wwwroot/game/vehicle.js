// vehicle.js - fisika camper van (murni, tanpa Three.js).
// Konvensi: arah depan = (sin h, cos h); kanan = (-cos h, sin h); h naik = belok kiri.
// Gigi: R(-1), N(0), 1..5. Gigi rendah = tenaga besar tapi kecepatan terbatas; gigi tinggi sebaliknya.
import { VAN, GEARS, VAN_SCALE as S } from './config.js';
import { hitObs } from './terrain.js';
import { vnoise } from './noise.js';
import { wetGrip, snowGrip } from './weather.js';

// Model fisika berbasis gaya (mirip camper van 2.0 L bensin ~120 hp, bobot ±2.8 ton):
//  gaya roda = torsi mesin(rpm) x rasio gigi x gardan x efisiensi / jari-jari roda; hambatan = angin + gelinding + tanjakan.
//  Hasil: 0-100 km/j ±14 detik, kecepatan maks ±145 km/j di gigi 5, mampu menanjak ±35% di gigi 1 (kecepatan maks gigi 1 ±43 km/j).
const MASS = 2800, G = 9.81, WHEEL_R = 0.36, FINAL = 4.1, ETA = 0.9;
const RATIO = [0, 4.4, 3.43, 2.68, 2.09, 1.63, 1.27, 0.99, 0.77];   // gigi 1..8 (geometris): makin tinggi = tenaga roda makin kecil, kecepatan puncak makin besar
const REV_RATIO = 4.0;
const IDLE = 850, REDLINE = 5800, TORQUE_PEAK = 330;     // Nm
const CDA_HALF_RHO = 0.75;                               // 0.5 * rho * Cd * A
const TORQUE_CURVE = [[800, 0.55], [1500, 0.9], [2500, 1], [3500, 1], [4500, 0.93], [5500, 0.8], [5800, 0.0]];
const torqueAt = (rpm) => {
  if (rpm <= TORQUE_CURVE[0][0]) return TORQUE_CURVE[0][1];
  for (let i = 1; i < TORQUE_CURVE.length; i++) {
    const [r1, t1] = TORQUE_CURVE[i];
    if (rpm <= r1) { const [r0, t0] = TORQUE_CURVE[i - 1]; return t0 + ((rpm - r0) / (r1 - r0)) * (t1 - t0); }
  }
  return 0;
};
const rpmPerMs = (ratio) => (ratio * FINAL * 60) / (2 * Math.PI * WHEEL_R);   // rpm mesin per m/s
const GEAR_MAX = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((g) => (g ? REDLINE / rpmPerMs(RATIO[g]) : 0));   // m/s di redline
const REV_MAX = 6.5;
// badan van = 12 lingkaran kecil (6 memanjang x 2 melebar) yang membentuk kotak 2.36x6.2 (x S) sesuai bodi, bukan 3 lingkaran besar
const CAR_R = 0.62 * S;
const CAR_PTS = []; for (const lo of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) for (const la of [-0.56, 0.56]) CAR_PTS.push([lo * S, la * S]);
const HN = { nx: 0, nz: 0 };
// ---- suspensi (4 pegas+peredam, badan 3 derajat kebebasan: naik-turun, pitch, roll) & dinamika lateral (model satu-jejak)
// Geometri (A, T, H) ikut skala van; inersia ikut S^2 supaya frekuensi pitch/roll sama seperti sebelum van diperbesar.
const SUS = { A: 1.8 * S, T: 0.95 * S, Z0: 0.12, K: 56000, CB: 3600, CR: 5800, STOP_AT: 0.22, K_STOP: 260000, DROOP: -0.14, ARB: 60000, IP: 6500 * S * S, IR: 2600 * S * S, H: 0.85 * S };
const AF = 2.05 * S, BR = 1.55 * S, IZ = 6700 * S * S, H_CG = 1.0 * S, WB = VAN.WHEELBASE * S;       // CG ke gardan depan / belakang (m), inersia yaw, tinggi CG
const TIRE_C = 1.22, BF = 12, BRR = 16.5;                // kekakuan ban depan < belakang -> sedikit understeer; C kecil = gaya samping jatuh PELAN setelah puncak (selip progresif, tidak 'snap')
const SIG_F = 0.5, SIG_R = 0.7;                          // panjang relaksasi ban (m): gaya samping tertinggal sedikit di belakang sudut selip -> peralihan halus
const YAW_ACC = 7, LAT_ACC = 26;                         // batas laju perubahan: yaw (rad/s²) & kecepatan samping (m/s²)
const DRIFT_ON = 0.22, DRIFT_OFF = 0.13;                 // histeresis status drift (rad)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// ---- listrik (v3.29): this.fuel = persen baterai (0..100). Berkurang HANYA bila ada beban menyala; panel surya mengisi.
export const BAT = {
  CAP_KWH: 64,                                 // kapasitas total baterai: 64 kWh
  TIME_K: 60,                                  // detik game per detik nyata (1 menit game = 1 detik nyata); energi dihitung dalam waktu game
  PCT_PER_KWS: 100 / (64 * 3600),              // persen baterai per kW per detik (game)
  IDLE_KW: 0.5,          // sistem mesin listrik menyala (tanpa bergerak)
  ENG_MAX_KW: 16.0,      // daya maksimum yang dipakai mesin (beban penuh)
  ENG_FULL_KW: 110,      // daya mekanis mesin (kW) yang dianggap beban 100% (=16 kW listrik)
  LIGHT_KW: 0.25,       // lampu depan
  HEAT_MAX_KW: 8, HEAT_SET: 30, HEAT_LOSS: 0.4,   // pemanas kabin: maks 8 kW, menjaga 30°C, kebocoran panas 0,4 kW per °C selisih
  OVEN_KW: 3.0,          // oven listrik
  PANELS: 4, PANEL_KW: 16,
  SOLAR_KW: 64,          // 4 panel x 16 kW (puncak teoretis); daya nyata dihitung di solar.js
};

export class Vehicle {
  constructor() {
    this.x = 0; this.z = 0; this.heading = 0; this.y = 0;
    this.v = 0; this.vl = 0; this.omega = 0; this.accel = 0;
    this.pitch = 0; this.roll = 0; this.steerAngle = 0;
    this.gear = 0; this.engineOn = true; this.fuel = 100; this.solarKW = 0; this.pbKW = 0; this.timeK = BAT.TIME_K; this.ovenKW = 0; this.phKW = 0; this.heater = false; this.heatKW = 0; this.drawKW = 0; this.netKW = 0; this.rpm = 900;
    this.wheelSpin = 0; this.wheelRot = 0; this.stuckT = 0; this.stuck = false;
    this.braking = false; this.lights = false; this.speedKmh = 0;
    this.surface = null; this.events = [];
    this.vy = 0; this.pitchRate = 0; this.rollRate = 0;
    this.susp = [0, 0, 0, 0];                               // simpangan tiap roda (FL,FR,RL,RR) dari posisi diam, meter (+ = naik)
    this._c = [SUS.Z0, SUS.Z0, SUS.Z0, SUS.Z0]; this._h = [0, 0, 0, 0]; this._hp = null;
    this.accLong = 0; this.fyTot = 0; this.slip = 0; this.drift = false; this.handK = 0; this._alf = 0; this._alr = 0; this.assist = 0;
    this._w = { x: 0, z: 0 };
  }

  placeAt(x, z, heading, world) {
    this.x = x; this.z = z; this.heading = heading;
    this.v = 0; this.vl = 0; this.omega = 0; this.steerAngle = 0;
    this._groundAt(world);
    const h = this._h, A = SUS.A, T = SUS.T;
    this.y = (h[0] + h[1] + h[2] + h[3]) / 4;
    this.pitch = ((h[0] + h[1]) / 2 - (h[2] + h[3]) / 2) / (2 * A); this.roll = ((h[0] + h[2]) / 2 - (h[1] + h[3]) / 2) / (2 * T);
    this.vy = 0; this.pitchRate = 0; this.rollRate = 0; this.susp.fill(0); this._c.fill(SUS.Z0); this._hp = null;
    this.accLong = 0; this.fyTot = 0; this.slip = 0; this.drift = false; this.handK = 0; this._alf = 0; this._alr = 0; this.assist = 0;
    this.stuckT = 0; this.stuck = false;
  }

  /** Tinggi tanah di empat roda (FL,FR,RL,RR) + kekasaran jalan -> this._h. */
  _groundAt(world) {
    const sH = Math.sin(this.heading), cH = Math.cos(this.heading), lx = cH, lz = -sH, A = SUS.A, T = SUS.T, h = this._h;
    const type = (this.surface && this.surface.type) || 'dirt', amp = type === 'road' ? 0.006 : type === 'grass' ? 0.05 : type === 'mud' ? 0.04 : 0.035;
    for (let i = 0; i < 4; i++) {
      const a = i < 2 ? A : -A, t = i % 2 === 0 ? T : -T, x = this.x + sH * a + lx * t, z = this.z + cH * a + lz * t;
      h[i] = world.height(x, z) + ((vnoise(x * 0.35, z * 0.35, 7) - 0.5) * 2 + (vnoise(x * 0.12, z * 0.12, 11) - 0.5) * 3) * amp;
    }
  }

  // -------------------------------------------------------- kecepatan dunia (dipakai winch)
  worldVel() {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    this._w.x = s * this.v - c * this.vl;
    this._w.z = c * this.v + s * this.vl;
    return this._w;
  }

  setWorldVel(wx, wz) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    this.v = wx * s + wz * c;
    this.vl = -wx * c + wz * s;
  }

  /** Putar badan mobil tanpa mengubah kecepatan dunia. */
  rotate(dh) {
    const w = this.worldVel(), wx = w.x, wz = w.z;
    this.heading += dh;
    this.setWorldVel(wx, wz);
  }

  // -------------------------------------------------------- gigi
  shift(dir) {
    const idx = GEARS.indexOf(this.gear), ni = idx + dir;
    if (ni < 0) return { ok: false, msg: 'Sudah di gigi R' };
    if (ni >= GEARS.length) return { ok: false, msg: 'Sudah di gigi 8' };
    const ng = GEARS[ni];
    if (ng === -1 && this.v > 1.5) return { ok: false, msg: 'Berhenti dulu sebelum masuk R' };
    if (ng >= 1 && this.v < -1.5) return { ok: false, msg: 'Mobil masih mundur, berhenti dulu' };
    if (ng >= 1 && dir < 0 && this.v > GEAR_MAX[ng] * 1.3) return { ok: false, msg: 'Terlalu cepat untuk gigi ' + ng };
    this.gear = ng;
    return { ok: true, msg: null };
  }

  toggleEngine() {
    if (this.engineOn) { this.engineOn = false; return { ok: true, msg: 'Mesin mati' }; }
    if (this.fuel <= 0) return { ok: false, msg: 'Baterai habis! Tunggu sinar matahari mengisi daya' };
    this.engineOn = true;
    return { ok: true, msg: 'Mesin menyala' };
  }

  // -------------------------------------------------------- update
  /** inp: {throttle 0..1, brake 0..1, hand 0..1, steer -1..1}; lim: {speedScale}. */
  update(dt, inp, world, lim) {
    const ev = this.events;
    if (this.fuel <= 0 && (this.engineOn || this.lights || this.heater)) { this.engineOn = false; this.lights = false; this.heater = false; this.heatKW = 0; this.fuel = 0; ev.push({ type: 'outofgas' }); }

    let sH = Math.sin(this.heading), cH = Math.cos(this.heading);
    const surf = world.surface(this.x, this.z);
    this.surface = surf;
    // jalan basah (hujan) licin kecuali di bawah atap: daya cengkeram ban turun hingga 45%
    const wet = world.roofed && world.roofed(this.x, this.z) ? 0 : (lim && lim.wet) || 0;
    this.wetness = wet;
    const snow = world.roofed && world.roofed(this.x, this.z) ? 0 : (lim && lim.snow) || 0;   // salju menutupi jalan: agak licin
    const grip = surf.grip * wetGrip(wet) * snowGrip(snow);
    const thr = this.engineOn ? Math.min(1, Math.max(0, inp.throttle)) : 0;

    // kemiringan jalan di sumbu mobil
    const hF = world.height(this.x + sH * 1.8, this.z + cH * 1.8);
    const hB = world.height(this.x - sH * 1.8, this.z - cH * 1.8);
    const grad = (hF - hB) / (2 * 1.8);

    // ---- tenaga mesin -> gaya roda
    const g = this.gear, ratio = g >= 1 ? RATIO[g] : g === -1 ? REV_RATIO : 0;
    const speedLimit = 60 * lim.speedScale;                      // lapar/lelah membatasi kecepatan
    const wheelRpm = ratio ? Math.abs(this.v) * rpmPerMs(ratio) : 0;
    let thrEff = thr;
    if (this.v > speedLimit || wheelRpm > REDLINE) thrEff = 0;   // pembatas putaran / kecepatan
    let FDrive = 0, engRpm = IDLE; this.engMechKW = 0;
    const dirSign = g === -1 ? -1 : 1;
    const movesWithGear = g >= 1 ? this.v >= -0.2 : g === -1 ? this.v <= 0.2 : false;
    if (this.engineOn && ratio) {
      engRpm = Math.max(IDLE, wheelRpm);
      const launchRpm = IDLE + thr * 1400;                        // kopling selip saat start
      const effRpm = wheelRpm < 1000 ? Math.max(wheelRpm, launchRpm) : wheelRpm;
      const clutch = wheelRpm < 1000 ? 0.85 + 0.15 * (wheelRpm / 1000) : 1;
      if (wheelRpm < 1000) engRpm = Math.max(engRpm, launchRpm);
      const T = TORQUE_PEAK * torqueAt(effRpm) * thrEff * clutch;
      FDrive = dirSign * (T * ratio * FINAL * ETA) / WHEEL_R; this.engMechKW = (T * effRpm * 0.10472) / 1000;   // daya mekanis yang dikeluarkan mesin
      if (thr < 0.05 && movesWithGear && wheelRpm > 1200) FDrive -= dirSign * ((38 * (wheelRpm / 3000) * ratio * FINAL * ETA) / WHEEL_R);   // rem mesin
      if (g === -1 && -this.v > REV_MAX) FDrive = Math.min(FDrive, 0) + 3000;
    } else if (this.engineOn) engRpm = IDLE + thr * (REDLINE - IDLE) * 0.95;
    this.engRpm = engRpm;
    const cosT = 1 / Math.sqrt(1 + grad * grad);
    const cap = grip * 0.9 * 0.58 * MASS * G * cosT;       // traksi roda penggerak (belakang ~58% bobot)
    const wanted = FDrive;
    if (Math.abs(FDrive) > cap) FDrive = Math.sign(FDrive) * cap;
    this.wheelSpin = Math.abs(wanted) > cap ? Math.min(1, (Math.abs(wanted) - cap) / Math.max(1, Math.abs(wanted))) : 0;
    this.driveForce = FDrive;

    // ---- hambatan & integrasi kecepatan
    const crr = surf.roll * 0.0457;                              // koefisien gelinding (aspal ~0.013)
    const FSlope = -MASS * G * grad * cosT;                      // m*g*sin(theta); negatif saat menanjak
    const FAir = CDA_HALF_RHO * this.v * Math.abs(this.v);
    const FRoll = crr * MASS * G * cosT;
    let aNet = (FDrive + FSlope - FAir) / MASS;
    if (Math.abs(this.v) < 0.12 && Math.abs(FDrive + FSlope) <= FRoll * 1.15 + (surf.type === 'mud' ? 900 : 0)) {
      this.v = 0; aNet = 0;                                       // diam / terjebak
    } else {
      aNet -= (Math.sign(this.v || (FDrive + FSlope)) * FRoll) / MASS;
    }
    const v0 = this.v;
    this.v += aNet * dt;
    this.accel = aNet;

    // rem & rem tangan
    const handOn = inp.hand > 0.5 && Math.abs(this.v) > 2;
    this.handK += ((handOn ? 1 : 0) - this.handK) * Math.min(1, dt * (handOn ? 13 : 4.5));   // rem tangan bertahap: mengunci roda belakang pelan-pelan, melepas lebih lambat
    const bd = (9.5 * inp.brake + 2.6 * this.handK + (inp.hand > 0.5 && !handOn ? 6 : 0)) * Math.min(1, grip + 0.15) * dt;
    if (bd > 0) {
      if (Math.abs(this.v) <= bd) this.v = 0;
      else this.v -= Math.sign(this.v) * bd;
    }
    this.braking = inp.brake > 0.05 || inp.hand > 0.5;
    this.accLong += ((this.v - v0) / dt - FSlope / MASS - this.accLong) * Math.min(1, dt * 10);

    // ---- kemudi + dinamika lateral: model satu-jejak (ban depan & belakang, gaya samping Pacejka, lingkaran gesek)
    const va = Math.abs(this.v), mu = grip, vSign = this.v < 0 ? -1 : 1;
    const u0 = -this.vl, beta = Math.atan2(u0, Math.max(va, 3));                                // u = kecepatan ke kiri
    const maxSteer = (0.62 / (1 + (va / 11) * (va / 11))) * (1 + 1.4 * Math.min(1, Math.abs(beta) / 0.35));   // bisa banting setir lawan saat selip
    // bantuan counter-steer saat selip (mirip drifting sungguhan): roda depan otomatis mengarah ke arah luncuran; pemain tetap bisa menambah / melawan
    const bA = Math.abs(beta), ab = clamp((bA - 0.07) / 0.18, 0, 1) * clamp((Math.hypot(this.v, u0) - 5) / 3, 0, 1);   // kecepatan TOTAL (meluncur menyamping tetap dibantu)
    const aDir = -Math.sign(beta), oppose = inp.steer * aDir < 0 ? Math.min(1, Math.abs(inp.steer)) : 0;   // pemain melawan bantuan (memutar lebih jauh ke dalam selip)
    const assistT = aDir * Math.min(0.55, bA * 1.1) * ab * (1 - 0.65 * oppose * (1 - clamp((bA - 0.3) / 0.3, 0, 1)));   // selip besar (>~35°): bantuan penuh agar tidak spin
    this.assist += (assistT - this.assist) * Math.min(1, dt * 10);
    const pg = oppose > 0 ? 1 - 0.8 * clamp((bA - 0.2) / 0.3, 0, 1) : 1;   // selip besar: kunci setir ke arah luncuran dilunakkan (tidak spin); counter-steer pemain tetap penuh
    const steerTgt = clamp(inp.steer * maxSteer * pg + this.assist, -maxSteer * 1.1, maxSteer * 1.1);
    this.steerAngle += (steerTgt - this.steerAngle) * Math.min(1, dt * (9 + 8 * Math.min(1, bA / 0.3)));
    const delta = -this.steerAngle, cd = Math.cos(delta), sd = Math.sin(delta);
        const mg = MASS * G * cosT, aL = clamp(this.accLong, -9, 9);
    const Fzf = clamp(mg * (BR / WB) - MASS * aL * H_CG / WB, 0.15 * mg, 0.8 * mg), Fzr = mg - Fzf;
    const FB = MASS * 9.5 * inp.brake;
    const uxr = Math.min(1, Math.max(Math.abs(FDrive) / (mu * Fzr + 1), (0.35 * FB) / (mu * Fzr + 1)));
    const uxf = Math.min(1, (0.65 * FB) / (mu * Fzf + 1));
    const sr = Math.max(0.4, Math.sqrt(1 - uxr * uxr)) * (1 - 0.34 * this.handK), sf = Math.max(0.3, Math.sqrt(1 - uxf * uxf));
    const Df = mu * Fzf * sf, Dr = mu * Fzr * sr;
    let u = u0, w = this.omega, fyAcc = 0;
    const nSub = Math.max(1, Math.ceil(dt * 120)), hs = dt / nSub;
    for (let n = 0; n < nSub; n++) {
      const vxs = vSign * Math.max(va, 3), uf = u + AF * w, ur = u - BR * w;
      const alf0 = Math.atan2(uf * cd - vxs * sd, Math.abs(vxs * cd + uf * sd)), alr0 = Math.atan2(ur, Math.abs(vxs));
      const vr = Math.max(va, 3) * hs;                                   // relaksasi ban: sudut selip efektif mengejar sudut sesungguhnya dalam ~SIG meter
      this._alf += (alf0 - this._alf) * Math.min(1, vr / SIG_F); this._alr += (alr0 - this._alr) * Math.min(1, vr / SIG_R);
      const alf = this._alf, alr = this._alr;
      const Fyw = -Df * Math.sin(TIRE_C * Math.atan(BF * alf)), Fyr = -Dr * Math.sin(TIRE_C * Math.atan(BRR * alr));
      const Fyf = Fyw * cd, Fxf = -Fyw * sd;
      u += ((Fyf + Fyr) / MASS - w * this.v) * hs;
      w += ((AF * Fyf - BR * Fyr) / IZ) * hs;
      this.v += (Fxf / MASS + w * u - vSign * 0.5 * Math.abs(Fyr * Math.sin(alr)) / MASS) * hs;   // hambatan belok & gesekan ban belakang saat selip
      fyAcc += Fyf + Fyr;
    }
    this.fyTot = fyAcc / nSub;
    // kecepatan rendah: model dinamis tak akurat -> peralihan mulus ke model kinematis (tanpa selip)
    const sp = Math.hypot(this.v, u), kd = this.v < 0 ? clamp((sp - 5) / 2, 0, 1) : clamp((sp - 1.5) / 2.5, 0, 1), wk = -(this.v / WB) * Math.tan(this.steerAngle);
    w = w * kd + wk * (1 - kd); u *= kd;
    // batas percepatan yaw & lateral: tidak ada lonjakan mendadak (peralihan model, tabrakan ban) -> gerak drift selalu mulus
    w = this.omega + clamp(w - this.omega, -YAW_ACC * dt, YAW_ACC * dt);
    const u1 = -this.vl; u = u1 + clamp(u - u1, -LAT_ACC * dt, LAT_ACC * dt);
    u = clamp(u, -30, 30); w = clamp(w, -3.5, 3.5);
    this.vl = -u; this.omega = w; this.heading += w * dt;
    this.slip = Math.abs(Math.atan2(u, Math.max(va, 2)));
    this.drift = this.drift ? va > 4 && this.slip > DRIFT_OFF : va > 5 && this.slip > DRIFT_ON;   // histeresis: asap/bekas ban tidak berkedip

    // posisi
    sH = Math.sin(this.heading); cH = Math.cos(this.heading);
    let wx = sH * this.v - cH * this.vl, wz = cH * this.v + sH * this.vl;
    this.x += wx * dt; this.z += wz * dt;

    // tabrakan dengan pohon/batu/tiang/bangunan
    let hit = 0;
    const list = world.obstaclesNear(this.x, this.z, 4 * S + 4);
    for (let c = 0; c < CAR_PTS.length; c++) {
      const cx = this.x + sH * CAR_PTS[c][0] + cH * CAR_PTS[c][1], cz = this.z + cH * CAR_PTS[c][0] - sH * CAR_PTS[c][1];
      for (let i = 0; i < list.length; i++) {
        const pen = hitObs(list[i], cx, cz, CAR_R, HN);
        if (pen <= 0) continue;
        const nx = HN.nx, nz = HN.nz;
        this.x += nx * pen; this.z += nz * pen;
        const w = this.worldVel();
        const vn = w.x * nx + w.z * nz;
        if (vn < 0) {
          this.setWorldVel(w.x - vn * nx * 1.12, w.z - vn * nz * 1.12);
          if (-vn > hit) hit = -vn;
        }
      }
    }
    if (hit > 1.5) ev.push({ type: 'hit', strength: Math.min(1, hit / 12) });

    // ---- suspensi: 4 pegas-peredam; badan = naik-turun + pitch + roll (gaya ban memberi momen lewat tinggi CG)
    this._groundAt(world);
    const gh = this._h, c = this._c, hp = this._hp || (this._hp = gh.slice()), A = SUS.A, T = SUS.T;
    const tauP = this.accLong * MASS * SUS.H * 0.9, tauR = this.fyTot * SUS.H;
    const sn = Math.max(1, Math.ceil(dt * 120)), sh = dt / sn;
    for (let n = 0; n < sn; n++) {
      let sumF = 0, mP = tauP, mR = tauR - SUS.ARB * this.roll;
      for (let i = 0; i < 4; i++) {
        const a = i < 2 ? A : -A, t = i % 2 === 0 ? T : -T;
        const ci = gh[i] + SUS.Z0 - (this.y + a * this.pitch + t * this.roll), cv = (gh[i] - hp[i]) / dt - this.vy - a * this.pitchRate - t * this.rollRate;
        c[i] = ci;
        let F = 0;
        if (ci > 0) { F = SUS.K * ci + (cv > 0 ? SUS.CB : SUS.CR) * cv; if (ci > SUS.STOP_AT) F += SUS.K_STOP * (ci - SUS.STOP_AT); if (F < 0) F = 0; }
        sumF += F; mP += F * a; mR += F * t;
      }
      this.vy += (sumF / MASS - G) * sh; this.y += this.vy * sh;
      this.pitchRate += (mP / SUS.IP) * sh; this.pitch += this.pitchRate * sh;
      this.rollRate += (mR / SUS.IR) * sh; this.roll += this.rollRate * sh;
    }
    for (let i = 0; i < 4; i++) { hp[i] = gh[i]; this.susp[i] = clamp(c[i] - SUS.Z0, SUS.DROOP, 0.2); }
    this.pitch = clamp(this.pitch, -0.5, 0.5); this.roll = clamp(this.roll, -0.5, 0.5);
    if (this.y < Math.min(gh[0], gh[1], gh[2], gh[3]) - 0.5) { this.y = (gh[0] + gh[1] + gh[2] + gh[3]) / 4; this.vy = 0; }

    // terjebak?
    if (inp.throttle > 0.4 && g !== 0 && this.engineOn && Math.abs(this.v) < 0.25) this.stuckT += dt;
    else this.stuckT = Math.max(0, this.stuckT - dt * 2);
    this.stuck = this.stuckT > 1.2;

    // baterai: beban = mesin (idle + daya tarik) + lampu + oven; pengisian = panel surya. Tanpa beban & tanpa matahari: tetap.
    {
      // daya mesin: idle 0,5 kW sampai maks 4 kW pada beban penuh (daya tarik nyata >= 60 kW = beban 100%); baterai berkurang sebesar daya ini
      const pTr = this.engineOn ? Math.max(0, this.engMechKW) : 0, load = Math.min(1, pTr / BAT.ENG_FULL_KW);
      const pEng = this.engineOn ? BAT.IDLE_KW + (BAT.ENG_MAX_KW - BAT.IDLE_KW) * load : 0;   // kW, 0,5..16
      const draw = pEng + (this.lights ? BAT.LIGHT_KW : 0) + (this.fuel > 0 ? this.ovenKW + (this.phKW || 0) + (this.heatKW || 0) : 0);
      this.drawKW = draw; this.netKW = this.solarKW + (this.pbKW || 0) - draw;   // + powerbank (bila tersambung)
      this.fuel = Math.min(100, Math.max(0, this.fuel + this.netKW * BAT.PCT_PER_KWS * dt * (this.timeK || BAT.TIME_K)));   // energi mengikuti waktu game
      this.fuelRate = draw;
    }

    // RPM (tampilan)
    let target = 0;
    if (this.engineOn) target = g === 0 ? IDLE + thr * (REDLINE - IDLE) * 0.9 : Math.max(this.engRpm, IDLE);
    this.rpm += (target - this.rpm) * Math.min(1, dt * 8);

    this.wheelRot += (this.v / (0.42 * S)) * dt + this.wheelSpin * 18 * dt;
    this.speedKmh = Math.abs(this.v) * 3.6;
  }
}

