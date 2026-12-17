// life-actions.js - penghubung game.js <-> life.js: simulasi host (hewan, api), perintah serang/nyalakan/bangun api unggun, aksi alat (kapak, korek, pistol laser),
// memasak, pengisian baterai alat, kayu tumbang, dan efek kejadian di klien. Dipasang ke Game.prototype (seperti drops.js).
import { FOOT, IN, SEAT } from './player.js';
import { ITEM_BY_ID, SEED_OF_KIND } from './items.js';
import { Life, SPECIES, DMG, FIRE, SP_LIST, APPLE_SLOTS, APPLE_RIPEN_MS, appleSlotWorld } from './life.js';
import { LifeView } from './render-life.js';
import { LifeLink } from './life-link.js';
import { clamp } from './util3d.js';
import { VAN_SCALE } from './config.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const WIND = { x: 0.45, z: 0.12 };

export const lifeMethods = {
  lifeInit() {
    this.life = new Life(this.world); this.lifeView = new LifeView(this.THREE, this.scene, this.world);
    if (this.role === 'host') {   // simulasi hewan/api/perintah berjalan di thread sendiri (Worker)
      const ws = this._ws || {}, w = this.world;
      this.lsim = new LifeLink((m) => this.onSimMsg(m), w);
      this.lsim.send({ t: 'init', seed: this.seed, felled: [...w.felled], planted: [...w.planted.values()].map((p) => [p.x, p.z, p.kind, p.th, p.tone, p.ts]), apples: ws.ap || [], camps: ws.cf || [], world: this.lsim.mode === 'inline' ? w : null });
      this._dump = { ap: ws.ap || [], cf: ws.cf || [] }; this._simAt = 0;
    }
    this.lifeSnap = { an: [], fr: [] }; this._an = { an: [], fr: [] }; this._anT = 0; this.burnT = 0; this.cool = {}; this.chopN = new Map(); this.cooking = null; this.swing = null; this.actN = 0;
  },

  /** Semua pemain (dunia): {name,x,y,z,foot,yaw,speed}. Pemain di dalam van berposisi di van. */
  lifePlayers() {
    const vs = this.vs, out = [], m = this.me;
    out.push(m.mode === FOOT ? { name: this.user, x: m.x, y: m.y, z: m.z, foot: true, yaw: m.yaw, speed: m.speed } : { name: this.user, x: vs.x, y: vs.y, z: vs.z, foot: false, yaw: 0, speed: 0 });
    for (const p of this.peers.values()) { const a = p.pose; out.push(a[0] === FOOT ? { name: p.name, x: a[2], y: a[3], z: a[4], foot: true, yaw: a[5], speed: a[7] } : { name: p.name, x: vs.x, y: vs.y, z: vs.z, foot: false, yaw: 0, speed: 0 }); }
    return out;
  },

  // ---------------------------------------------------------------- HOST: simulasi (thread Worker)
  /** Per frame: kirim posisi pemain/van/cuaca ke simulasi (~20x/detik). Hasilnya datang lewat onSimMsg. */
  stepLife(dt) {
    if (!this.lsim) return;
    this._simAt -= dt; if (this._simAt > 0) return; this._simAt = 0.05;
    const w = this.weather, vs = this.vs, sc = VAN_SCALE;
    this.lsim.send({ t: 'in', players: this.lifePlayers(), env: { rain: w ? w.rain : 0, snow: w ? !!w.snowing : false }, van: { x: vs.x, y: vs.y, z: vs.z, heading: vs.heading, v: vs.v, vl: vs.vl || 0, hl: 2.95 * sc, hw: 1.15 * sc } });
  },
  /** Keluaran simulasi: kebakaran, gigitan, tabrakan, loot, kejadian, snapshot. */
  onSimMsg(m) {
    if (m.t !== 'out') return;
    for (const n of m.burn) if (n === this.user) this.setBurn(); else this.replyData(n, { burn: 1 });
    for (const b of m.bites) { if (b.name === this.user) this.takeDamage(b.dmg, b.x, b.z); else this.replyData(b.name, { dmg: b.dmg, fx: [b.x, b.z] }); }
    for (const l of m.loot) this.spawnLoot(l.sender, { x: l.x, z: l.z }, l.d);
    for (const h of m.rams) {
      if (h.name === this.user) { this.takeDamage(h.dmg); this.startRagdoll(h.vx, h.vy, h.vz, h.kmh); }
      else this.replyData(h.name, { dmg: h.dmg, rag: [+h.vx.toFixed(2), +h.vy.toFixed(2), +h.vz.toFixed(2), +h.kmh.toFixed(1)], toast: 'Kamu tertabrak van!' });
    }
    if (m.snap) this._an = m.snap;
    if (m.dump) this._dump = m.dump;
    if (m.ev) for (const e of m.ev) { this.lifeEvent(e); if (this.net && this.peers.size) this.evOut.push(['L', ...e]); }
  },

  /** Mulai ragdoll pemain lokal (terlempar). */
  startRagdoll(vx, vy, vz, kmh) {
    const m = this.me; if (m.mode !== FOOT || this.surv.dead) return;
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), fwd = vx * fx + vz * fz;
    m.rag = { vx, vy, vz, t: 0, dur: Math.min(4, 1.7 + kmh / 35), fwd: fwd > 0 ? 1 : -1, big: kmh > 45 ? 1 : 0 }; m.vy = vy; m.ground = false; this.shake = Math.max(this.shake, 0.8); this.audio.fall(0.9);
  },
  setBurn() { if (this.burnT <= 0 && !this.surv.dead) { this.toast('Kamu terbakar! Cari air atau tunggu hujan', 2500); } this.burnT = FIRE.BURN_LINGER; },
  takeDamage(n, fx, fz) {
    if (this.surv.dead) return; this.surv.hitAt = Date.now(); this.surv.blood = Math.max(0, this.surv.blood - n); this.audio.thud(0.5); this.audio.hurt(Math.min(1, n / 40)); this.shake = Math.max(this.shake, 0.35); this.dmgFlash = 0.35;
    if (this.surv.blood <= 0 && !this.surv.dead) { this.surv.dead = true; this.surv.events.push('dead'); }
  },
  /** per frame (semua peran): padam bila kena air / hujan. */
  stepBurn(dt) {
    if (this.burnT <= 0) return; const me = this.me, wet = (me.mode === FOOT && me.inWater) || (this.weather && this.weather.rain > 0.2 && !this.sheltered());
    if (wet) { this.burnT = 0; this.toast('Api padam terkena air'); this.audio.extinguish(); } else this.burnT -= dt;
    if (this.dmgFlash > 0) this.dmgFlash -= dt;
  },

  fireEntries() { return !this.lifeSnap ? [] : this.role === 'host' ? this._an.fr : this.lifeSnap.fr; },
  animalEntries() { return !this.lifeSnap ? [] : this.role === 'host' ? this._an.an : this.lifeSnap.an; },
  /** Api menyala terdekat dari pemain (dunia) dalam r meter, atau null. */
  nearFireLocal(r = 3, camp = false) {
    const m = this.me; if (m.mode !== FOOT) return null; let best = null, bd = r;
    for (const f of this.fireEntries()) { if (!f[5] && !camp) continue; if (camp && !f[1]) continue; const d = Math.hypot(f[2] - m.x, f[4] - m.z); if (d < bd) { bd = d; best = f; } }
    return best;
  },

  // ---------------------------------------------------------------- HOST: perintah (diproses di thread simulasi)
  async lifeCmd(sender, cmd) {
    const pose = this.poseOf(sender); if (!pose || !this.lsim) return null;
    const k = cmd.split(':')[0];
    if (pose[0] !== FOOT) { if (k === 'cfb' || k === 'cfa') this.replyData(sender, { give: ['kayu', 1] }); return 'Turun dari van dulu'; }
    const r = await this.lsim.call({ t: 'cmd', sender, cmd, pose: Array.from(pose), players: this.lifePlayers() });
    for (const [n, d] of r.replies) this.replyData(n, d);
    for (const l of r.loot) this.spawnLoot(l.sender, { x: l.x, z: l.z }, l.d);
    return r.msg;
  },

  spawnLoot(sender, a, d) {
    const x = a.x + rnd(-0.5, 0.5), z = a.z + rnd(-0.5, 0.5);
    if (!sender) { if (this.world.waterAt(x, z) !== null || this.drops.length >= 80) return; }
    else if (this.world.waterAt(x, z) !== null || this.drops.length >= 80) { this.replyData(sender, { give: [d.item, d.n, d.w], toast: 'Dapat ' + ITEM_BY_ID[d.item].name + (d.n > 1 ? ' ×' + d.n : '') }); return; }
    this.drops.push({ id: this.dpSeq++, loc: 'w', x, y: this.world.height(x, z), z, r: rnd(0, 6.28), item: d.item, n: d.n, w: d.w || [] });
  },

  // ---------------------------------------------------------------- efek kejadian (host & klien)
  lifeEvent(e) {
    const V = this.lifeView, a = this.audio; if (!V) return;
    const t = e[0], P = t === 'ft' ? [e[2], e[4]] : (t === 'die' || t === 'bite') ? (() => { const an = this.animalEntries().find((x) => x[0] === e[1]); return an ? [an[2], an[4]] : null; })() : (t === 'bm' || t === 'hit' || t === 'chip' || t === 'out' || t === 'ram' || t === 'ig' || t === 'wj') ? [e[1], e[3]] : null;
    a.k = P ? this.hearK(P[0], P[1]) : 1;                        // semakin jauh sumber, semakin kecil; terlalu jauh = hening
    try { this.lifeEvent2(e, V, a); } finally { a.k = 1; }
  },
  lifeEvent2(e, V, a) {
    switch (e[0]) {
      case 'pl': if (e[4] !== undefined) { this.life.applyPlanted([[e[1], e[3], e[4], e[5], e[6], e[7]]]); this.life.plantDirty = 2.5; this.wr.dirty = true; } V.puff(e[1], e[2] + 0.1, e[3], 0x6b4a2a, 8); a.thud && a.thud(); break;
      case 'wj': V.jet([e[1], e[2], e[3]], [e[4], e[5], e[6]], e[7]); a.waterJet(); break;
      case 'bm': V.beam([e[1], e[2], e[3]], [e[4], e[5], e[6]]); a.laser(); break;
      case 'hit': V.puff(e[1], e[2], e[3], e[4] || 0xb01c1c, 7); a.thud(0.3); break;
      case 'chip': V.puff(e[1], e[2], e[3], 0xc9a066, 8); a.chop(); break;
      case 'ft': { const key = e[1]; this.life.applyFelled([key]); this.life.fellDirty = 2.5; this.wr.dirty = true; V.fellTree({ x: e[2], y: e[3], z: e[4], kind: e[7], h: e[8], r: e[9] }, e[5], e[6]); a.thud(0.9); break; }
      case 'ig': a.flame(1); break;
      case 'out': a.extinguish(); V.puff(e[1], e[2] + 0.2, e[3], 0x777777, 6); break;
      case 'die': { const an = this.animalEntries().find((x) => x[0] === e[1]); if (an) a.animal(SP_LIST[an[1]], 1, 'die'); a.thud(0.4); break; }
      case 'bite': a.growl(); a.thud(0.3); break;
      case 'ram': V.puff(e[1], e[2], e[3], 0xb01c1c, 10); V.puff(e[1], e[2] - 0.3, e[3], 0x9a8a6a, 8); a.crash(0.35 + (e[4] || 0) * 0.65); break;
      case 'thud': a.thud(0.25); break;
    }
  },

  /** KLIEN: terapkan data kehidupan dari snapshot. */
  lifeSnapApply(d) {
    if (!this.lifeSnap) return;
    if (Array.isArray(d.an)) this.lifeSnap.an = d.an; if (Array.isArray(d.fr)) this.lifeSnap.fr = d.fr; if (Array.isArray(d.wd)) this.lifeSnap.wd = d.wd;
    if (Array.isArray(d.fl) && this.life.applyFelled(d.fl)) this.wr.dirty = true;
    if (Array.isArray(d.pt) && this.life.applyPlanted(d.pt)) this.wr.dirty = true;
  },
  hearK(x, z) { const m = this.me, px = m.mode === FOOT ? m.x : this.vs.x, pz = m.mode === FOOT ? m.z : this.vs.z, d = Math.hypot(x - px, z - pz); const q = Math.max(0, 1 - d / 80); return q * q * (m.mode === FOOT ? 1 : 0.5); },   // kurva kuadrat; > 80 m tidak terdengar
  lifeFrame(dt) {
    const V = this.lifeView; if (!V) return;
    this._anS = this._anS || new Map();   // suara hewan: tiap hewan dekat bersuara acak menurut jenis
    if (!this.paused) for (const e of this.animalEntries()) {
      if (e[9] > 0) continue; const id = e[0], k = this.hearK(e[2], e[4]); if (k <= 0.05) continue;
      let t = this._anS.get(id); if (t === undefined) t = rnd(2, 14); t -= dt;
      if (t <= 0) { const sp = SP_LIST[e[1]]; this.audio.animal(sp, k, 'idle'); t = (sp === 'serigala' || sp === 'beruang' || sp === 'harimau') ? rnd(25, 60) : sp === 'burung' ? rnd(5, 14) : sp === 'ikan' ? 1e9 : rnd(9, 26); }
      this._anS.set(id, t);
    }

    if (!this.paused) {   // gemeretak api unggun/api liar yang dekat
      this._crT = (this._crT || 0) - dt;
      if (this._crT <= 0) { this._crT = rnd(0.12, 0.3); let bk = 0; for (const f of this.fireEntries()) { if (!f[5]) continue; const k = this.hearK(f[2], f[4]) * (f[8] ? 1.6 : 1); if (k > bk) bk = k; } if (bk > 0.03) { this.audio.k = Math.min(1, bk); this.audio.crackle(); this.audio.k = 1; } }
    }
    this._wvT = (this._wvT || 0) - dt; if (this._wvT <= 0) { this._wvT = this.role === 'host' ? 20 : 30; this.saveWorld(false); }   // simpan dunia ke server
    this._grT = (this._grT || 0) - dt; if (this._grT <= 0) { this._grT = 1; if (this.world.growPlanted()) this.wr.dirty = true; }   // pohon tanam tumbuh bertahap
    if (this.suck) {   // sedot air: tangki terisi bertahap
      const s = this.suck, m = this.me; s.t += dt;
      if (m.mode !== FOOT || this.surv.held() !== 'pistol_air') { this.suck = null; }
      else { this.surv.tb.pistol_air = Math.min(100, s.from + (100 - s.from) * Math.min(1, s.t / 2.4)); if (Math.abs(this.surv.tb.pistol_air - (s.l || 0)) >= 4) { s.l = this.surv.tb.pistol_air; this.hotbar.sig = ''; } if (Math.random() < dt * 14) V.puff(s.x, (s.y || 0) + 0.1, s.z, 0x7cc8ff, 2);
        if (s.t >= 2.4) { this.surv.tb.pistol_air = 100; this.suck = null; this.toast('Tangki air penuh (4 L)'); this.save(false); } }
    }
    V.updateAnimals(dt, this.animalEntries()); { const wd = (this.role === 'host' ? this._an && this._an.wd : this.lifeSnap && this.lifeSnap.wd) || [WIND.x, WIND.z]; V.updateFires(dt, this.fireEntries(), this.env ? this.env.night : 0, { x: wd[0], z: wd[1] }); } V.updateTemp(dt);
    // gosong pohon terbakar -> render dunia (instance pohon digambar ulang bila tingkat gosong berubah cukup besar, maks ~1x/0,8 dtk)
    { const cm = V.treeChar, wcm = this.wr.charMap; let ch = cm.size !== wcm.size; if (!ch) for (const [k, v] of cm) if (Math.abs((wcm.get(k) || 0) - v) > 0.1) { ch = true; break; }
      if (ch && (this._chT = (this._chT || 0) + dt) > 0.8) { this._chT = 0; this.wr.charMap = new Map(cm); this.wr.dirty = true; } }
    // buah apel di pohon: sinkron dengan stok host (apel yang dipetik hilang)
    this._apT = (this._apT || 0) - dt; if (this._apT <= 0) { this._apT = 0.15; const src = this.role === 'host' ? this._an : this.lifeSnap, mp = new Map(); for (const e of (src && src.ap) || []) mp.set(e[0], e[1]); this.wr.updateApples(this.me.x, this.me.z, (k) => mp.get(k) || 0); }
  },

  // ---------------------------------------------------------------- aksi alat (klien lokal)
  toolBat(id) { return !this.surv.tb || this.surv.tb[id] == null ? 100 : this.surv.tb[id]; },
  startSwing(kind) { this.swing = { t: 0, kind }; this.actN = (this.actN + 1) % 900; this.me.act = kind * 1000 + this.actN; },
  axeSwing() {
    const m = this.me; if (m.mode !== FOOT) { this.toast('Turun dari van untuk memakai kapak'); return; }
    const now = performance.now(); if (now - (this._axeT || 0) < 420) return; this._axeT = now;
    this.startSwing(1); this.audio.swoosh();
    setTimeout(() => this.sendAttack('a'), 160);
  },
  laserShot() {
    const m = this.me; if (m.mode !== FOOT) { this.toast('Turun dari van untuk menembak'); return; }
    const now = performance.now(); if (now - (this._lsT || 0) < 230) return;
    if (this.toolBat('pistol_laser') < 1) { this.toast('Baterai pistol laser habis. Cas dulu'); this.audio.warn(); return; }
    this._lsT = now; this.surv.tb.pistol_laser = Math.max(0, this.toolBat('pistol_laser') - 1); this.hotbar.sig = '';
    this.startSwing(2); this.sendAttack('l');
  },
  plantSeed() {
    const m = this.me; if (m.mode !== FOOT) { this.toast('Turun dari van untuk menanam'); return; }
    const id = this.surv.held(); if (!id || !ITEM_BY_ID[id].seed) return;
    const now = performance.now(); if (now - (this._plT || 0) < 800) return;
    const a = this.aimNow(4.0); if (!a || a.kind !== 'ground') { this.toast('Arahkan crosshair ke tanah untuk menanam'); this.audio.warn(); return; }
    if (!a.ok) { this.toast('Terlalu jauh (jangkauan tanam 4 m)'); this.audio.warn(); return; }
    const er = this.life.plantCheck(a.x, a.z); if (er) { this.toast(er); this.audio.warn(); return; }
    this._plT = now; this.startSwing(10);
    setTimeout(() => { if (this.role === 'host') this.execCmd(this.user, 'pln:' + id); else this.doCmd('pln:' + id); }, 420);
  },
  waterShot() {
    const m = this.me; if (m.mode !== FOOT) { this.toast('Turun dari van untuk menembak'); return; }
    if (this.suck) return;
    const now = performance.now(); if (now - (this._wsT || 0) < 220) return;
    if (this.toolBat('pistol_air') < 2.5) { this.toast('Tangki kosong. Sedot air dari sungai'); this.audio.warn(); return; }
    this._wsT = now; this.surv.tb.pistol_air = Math.max(0, this.toolBat('pistol_air') - 2.5); this.hotbar.sig = '';   // -100 ml (100% = 4000 ml)
    if (m.pitch < -1.0 && this.burnT > 0) { this.burnT = 0; this.toast('Api di tubuhmu padam disiram air'); this.audio.extinguish(); }   // arahkan ke bawah = siram diri sendiri
    this.startSwing(2); this.sendAttack('w');
  },
  /** Titik air terdekat di depan pemain (maks 4 m) atau null. */
  waterAhead() {
    const m = this.me; if (m.mode !== FOOT) return null;
    for (let s = 0.6; s <= 4.01; s += 0.4) { const x = m.x + Math.sin(m.yaw) * s, z = m.z + Math.cos(m.yaw) * s; const wl = this.world.waterAt(x, z); if (wl !== null) return { x, z, y: wl }; }
    return null;
  },
  waterSuck() {
    const m = this.me; if (m.mode !== FOOT) { this.toast('Turun dari van dulu'); return; }
    if (this.suck) return; if (this.toolBat('pistol_air') >= 99.5) { this.toast('Tangki sudah penuh'); return; }
    const w = this.waterAhead(); if (!w) { this.toast('Dekati air (maks 4 m di depan) untuk menyedot'); this.audio.warn(); return; }
    this.suck = { t: 0, from: this.toolBat('pistol_air'), x: w.x, y: w.y, z: w.z }; this.startSwing(13); this.audio.suck();
  },
  /** Animasi ayunan barang di kamera orang pertama. */
  swingFp(dt) {
    const g = this.fpHold, T = this.fpTool, s = this.swing; if (!g || !T) return;
    let rx = T[0], pz = T[1], py = 0;
    if (s) {
      s.t += dt; const t = s.t, e = (x) => x * x * (3 - 2 * x), cl = (x) => Math.max(0, Math.min(1, x));
      if (s.kind === 1) { if (t > 0.5) this.swing = null; else { rx += t < 0.16 ? -0.7 * e(t / 0.16) : -0.7 + 2.5 * e(cl((t - 0.16) / 0.12)) - 1.8 * e(cl((t - 0.3) / 0.2)); pz -= t > 0.16 && t < 0.34 ? 0.1 : 0; py = t < 0.16 ? 0.1 * e(t / 0.16) : -0.12 * e(cl((t - 0.16) / 0.14)) * (1 - e(cl((t - 0.3) / 0.2))); } }
      else if (s.kind === 2) { if (t > 0.25) this.swing = null; else { rx += 0.25 * Math.max(0, 1 - t / 0.12); pz += 0.06 * Math.max(0, 1 - t / 0.12); } }
      else if (s.kind === 13) { if (t > 2.4) this.swing = null; else { const u = Math.min(1, t / 0.25) * (t > 2.1 ? 1 - (t - 2.1) / 0.3 : 1); rx += 0.5 * u; py = -0.05 * u + 0.05 * Math.sin(t * 12) * u; pz += 0.06 * Math.sin(t * 12) * u; } }
      else if (s.kind === 5 || s.kind === 6 || s.kind === 8) { const D = s.kind === 6 ? 1.7 : s.kind === 8 ? 1.5 : 1.2; if (t > D) this.swing = null; else { const u = Math.sin(Math.min(1, t / D) * Math.PI); rx -= 0.6 * u; py = 0.07 * u; pz += 0.05 * u; } }
      else if (s.kind === 7) { if (t > 1.1) this.swing = null; else { const u = Math.sin(t / 1.1 * Math.PI); rx -= 0.9 * u; py = 0.12 * u; } }
      else if (s.kind === 9 || s.kind === 10) { if (t > 0.8) this.swing = null; else { const u = Math.sin(t / 0.8 * Math.PI); py = -0.1 * u; pz -= 0.08 * u; rx += 0.35 * u; } }
      else if (s.kind === 11) { if (t > 0.6) this.swing = null; else { const u = Math.sin(t / 0.6 * Math.PI); rx -= 0.5 * u; pz -= 0.1 * u; } }
      else if (s.kind === 12) { if (t > 4.5) this.swing = null; else { rx += 0.1 * Math.sin(t * 9); py = 0.01 * Math.sin(t * 9); } }
      else if (t > 0.5) this.swing = null; else { py = 0.03 * Math.sin(t / 0.5 * Math.PI); }
    }
    const f = this._fp || (this._fp = { rx, pz, py }), kk = 1 - Math.exp(-(s && s.kind === 1 ? 40 : 22) * dt);   // peredam: awal/akhir gerakan tidak patah
    f.rx += (rx - f.rx) * kk; f.pz += (pz - f.pz) * kk; f.py += (py - f.py) * kk;
    g.rotation.x = f.rx; g.position.z = f.pz; g.position.y += f.py;
  },
  sendAttack(kind) { const cmd = 'atk:' + kind; if (this.role === 'host') this.execCmd(this.user, cmd); else { this.cmdQ.push(cmd); this.flushClient(); } },
  /** Titik bidikan crosshair pemain lokal (untuk korek & indikator). */
  aimNow(reach) { const m = this.me; return this.life.aimPoint({ x: m.x, y: m.y, z: m.z }, m.yaw, m.pitch, reach); },
  lighterUse() {
    const m = this.me; if (m.mode !== FOOT) { this.toast('Turun dari van untuk menyalakan api'); return; }
    if (this.toolBat('korek_listrik') < 8) { this.toast('Baterai korek listrik kurang dari 8%. Cas dulu'); this.audio.warn(); return; }
    const now = performance.now(); if (now - (this._ltT || 0) < 600) return;
    const aim = this.aimNow(4.0); if (!aim) { this.toast('Arahkan crosshair ke tanah atau pohon'); this.audio.warn(); return; } if (!aim.ok) { this.toast('Terlalu jauh (jangkauan korek 4 m)'); this.audio.warn(); return; }
    this._ltT = now; this.startSwing(3); this.audio.lighter();
    if (this.role === 'host') this.execCmd(this.user, 'lit'); else this.doCmd('lit');
  },
  campBuild() {
    if (this.me.mode !== FOOT) { this.toast('Turun dari van dulu'); return; }
    if (!this.surv.take('kayu')) return; this.hotbar.sig = ''; this.save(false); this.ui.refresh(); this.startSwing(4);
    if (this.role === 'host') this.execCmd(this.user, 'cfb'); else this.doCmd('cfb');
  },
  campAdd() {
    if (!this.surv.take('kayu')) return; this.hotbar.sig = ''; this.save(false); this.ui.refresh(); this.startSwing(11);
    if (this.role === 'host') this.execCmd(this.user, 'cfa'); else this.doCmd('cfa');
  },
  douse() {
    const id = this.surv.held(); if (!id || !this.surv.take(id)) return; this.hotbar.sig = ''; this.save(false); this.ui.refresh(); this.startSwing(4);
    const cmd = 'dou:' + id; if (this.role === 'host') this.execCmd(this.user, cmd); else this.doCmd(cmd);
  },
  cookStart() {
    const id = this.surv.held(), f = this.nearFireLocal(3.2); if (!id || !f) { this.toast('Dekati api yang menyala'); return; }
    if (this.cooking) return; this.cooking = { id, t: 0, need: 4.5 }; this.toast('Memasak...'); this.startSwing(12);
  },
  stepCook(dt) {
    const c = this.cooking; if (!c) return;
    if (this.surv.held() !== c.id || !this.nearFireLocal(3.4) || this.surv.sleeping) { this.cooking = null; this.swing = null; this.me.act = 0; this.toast('Memasak dibatalkan'); return; }
    c.t += dt; if (c.t < c.need) return; this.cooking = null;
    const S = this.surv;
    if (c.id.startsWith('dg_')) { if (S.take(c.id)) { S.add('dgm_' + c.id.slice(3)); this.toast('Daging matang!'); this.audio.eat(); } }
    else if (c.id.startsWith('ikan_')) { const fid = c.id.slice(5); if (S.fishTake(fid, 0) != null) { S.add('masak_' + fid); this.toast('Ikan matang!'); this.audio.eat(); } }
    this.hotbar.sig = ''; this.save(false); this.ui.refresh();
  },
  /** Baterai korek & pistol laser terisi seperti HP: di dekat van (16 m) / di dalam van +1%/dtk, di luar dari matahari. */
  stepToolCharge(dt) {
    for (const id of ['korek_listrik', 'pistol_laser']) {
      if (!this.surv.count(id)) continue; const b = this.toolBat(id); if (b >= 100) continue;
      const ch = this.phoneCharge(dt, b); if (ch.rate > 0) this.surv.tb[id] = Math.min(100, b + ch.rate * dt);
    }
  },

  /** Tombol aksi untuk barang yang dipegang (dipakai _heldActs0). Mengembalikan array atau null. */
  toolActs(it) {
    if (it.seed) return [{ k: 'plant', t: 'Tanam', ic: 'food', cls: 'c-hot' }];
    if (it.tool === 'axe') return [{ k: 'axe', t: 'Tebas', ic: 'axe', cls: 'c-hot' }];
    if (it.tool === 'laser') return [{ k: 'laser', t: 'Tembak', ic: 'gun', cls: 'c-hot' }];
    if (it.tool === 'lighter') return [{ k: 'light', t: 'Nyalakan', ic: 'flame', cls: 'c-hot' }];
    if (it.tool === 'water') { const a = [{ k: 'wshot', t: 'Tembak air', ic: 'drop', cls: 'c-info' }]; if (!this.suck && this.toolBat('pistol_air') < 99.5 && this.waterAhead()) a.push({ k: 'wsuck', t: 'Sedot air', ic: 'drop', cls: 'c-info' }); return a; }
    const fire = this.nearFireLocal(3.2), camp = this.nearFireLocal(2.8, true);
    if (it.wood) { const a = [{ k: 'camp', t: 'Bangun api unggun', ic: 'flame', cls: 'c-hot' }]; if (camp) a.push({ k: 'addwood', t: 'Tambah kayu', ic: 'flame' }); return a; }
    const out = [];
    if (fire && (it.rawMeat || it.raw)) out.push({ k: 'cook', t: this.cooking ? 'Memasak...' : 'Masak', ic: 'food', cls: 'c-info' });
    if (fire && (it.id === 'air_mineral' || it.id === 'air_kelapa')) out.push({ k: 'douse', t: 'Siram api', ic: 'drop', cls: 'c-info' });
    return out.length ? out : null;
  },
};
