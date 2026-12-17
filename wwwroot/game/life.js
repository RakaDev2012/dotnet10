// life.js - kehidupan dunia (HOST-authoritative, tanpa Three.js): hewan (ayam, sapi, serigala, domba, kambing, burung, ikan sungai), api (api unggun & nyala liar),
// pohon tumbang, serta penentuan kena pukul / kena tembak. Klien hanya menerima hasilnya lewat snapshot (kunci `an`, `fr`, `fl`).
import { FISH } from './fish.js';
import { ROAD_HALF } from './terrain.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/** Tabel spesies. hp = darah; walk/run = m/s; r = radius kena; h = tinggi; dist = jarak terbang/kabur. */
export const SPECIES = {
  ayam:     { i: 0, name: 'Ayam',     hp: 10, walk: 0.7, run: 3.0, r: 0.3,  h: 0.42, meat: 'ayam',     n: 4, spook: 5 },
  sapi:     { i: 1, name: 'Sapi',     hp: 90, walk: 0.7, run: 3.2, r: 0.95, h: 1.4,  meat: 'sapi',     n: 2, spook: 3 },
  serigala: { i: 2, name: 'Serigala', hp: 55, walk: 1.3, run: 6.4, r: 0.5,  h: 0.85, meat: 'serigala', n: 2, spook: 0 },
  domba:    { i: 3, name: 'Domba',    hp: 36, walk: 0.8, run: 3.8, r: 0.55, h: 0.8,  meat: 'domba',    n: 3, spook: 6 },
  kambing:  { i: 4, name: 'Kambing',  hp: 34, walk: 1.0, run: 4.4, r: 0.5,  h: 0.85, meat: 'kambing',  n: 3, spook: 6 },
  burung:   { i: 5, name: 'Burung',   hp: 6,  walk: 0.6, run: 7.5, r: 0.28, h: 0.25, meat: 'burung',  n: 5, spook: 7 },
  ikan:     { i: 6, name: 'Ikan',     hp: 6,  walk: 0.6, run: 2.6, r: 0.32, h: 0.2,  meat: null,      n: 6, spook: 4 },
  beruang:  { i: 7, name: 'Beruang',  hp: 170, walk: 1.0, run: 5.6, r: 0.85, h: 1.25, meat: 'beruang',  n: 1, spook: 0, pred: true, aggro: 22, bite: 14, reach: 2.3, cd: 1.7 },
  harimau:  { i: 8, name: 'Harimau',  hp: 115, walk: 1.2, run: 8.2, r: 0.6,  h: 1.0,  meat: 'harimau',  n: 1, spook: 0, pred: true, aggro: 30, bite: 11, reach: 2.0, cd: 1.1 },
  rubah:    { i: 9, name: 'Rubah',    hp: 24,  walk: 1.0, run: 6.0, r: 0.3,  h: 0.45, meat: 'rubah',    n: 2, spook: 0, pred: true, aggro: 14, bite: 3,  reach: 1.2, cd: 1.0 },
  kelinci:  { i: 10, name: 'Kelinci', hp: 6,  walk: 0.7, run: 6.5, r: 0.2,  h: 0.3,  meat: 'kelinci',  n: 4, spook: 8 },
  rusa:     { i: 11, name: 'Rusa',    hp: 62, walk: 1.0, run: 8.5, r: 0.55, h: 1.5,  meat: 'rusa',     n: 2, spook: 14 },
  babi:     { i: 12, name: 'Babi Hutan', hp: 75, walk: 0.9, run: 5.2, r: 0.55, h: 0.8, meat: 'babi',    n: 2, spook: 8 },
};
export const SP_LIST = Object.keys(SPECIES);
/** Apel di pohon apel: 6 posisi tetap per pohon (lokal, sebelum rotasi/skala instance). Dipakai host (apel terdekat) & render (visual) agar selalu sama. */
export const APPLE_SLOTS = 6, APPLE_RIPEN_MS = 24 * 60000;
export function appleSlotWorld(t, i) {
  const a = i * 1.047 + 0.35 + ((i * 7) % 3) * 0.2, e = [-0.25, 0.15, -0.1, 0.3, 0.05, -0.3][i % 6], R = 2.5, ce = Math.cos(e);
  const lx = ce * Math.cos(a) * R, ly = 6.0 + Math.sin(e) * 2.4, lz = ce * Math.sin(a) * R;
  const rot = t.x * 7.3 + t.z * 3.1, c = Math.cos(rot), s = Math.sin(rot), sc = t.h / 9.13, wd = sc * (0.9 + t.tone * 0.2);
  return [t.x + (lx * c + lz * s) * wd, t.y - 0.15 + ly * sc, t.z + (-lx * s + lz * c) * wd];
}
export const ST = { IDLE: 0, WALK: 1, RUN: 2, ATTACK: 3, DEAD: 4, FLY: 5, EAT: 6 };
export const DMG = { axe: { animal: 20, player: 25 }, laser: { animal: 40, player: 22 } };
export const FIRE = { CAMP_FUEL: 150, FLAME_FUEL: 18, RADIUS_CAMP: 1.0, RADIUS_FLAME: 0.8, MAX_FIRES: 70, MAX_CAMPS: 12, BURN_LINGER: 3 };

const TARGET = { ayam: 6, sapi: 4, serigala: 2, domba: 5, kambing: 4, burung: 6, beruang: 1, harimau: 1, rubah: 2, kelinci: 6, rusa: 3, babi: 3 };
const FISH_PICK = FISH.filter((f) => f.rarity >= 3);   // yang umum saja agar sering terlihat

export class Life {
  constructor(world) {
    this.world = world; this.animals = new Map(); this.fires = []; this.felled = world.felled; this.chops = new Map();
    this.seq = 1; this.fseq = 1; this._pop = 0; this.fellDirty = 0; this.events = [];
    this.apples = new Map(); this.weather = null; this.t = 0; this.treeFire = new Map(); this.burnt = new Map(); this.wind = { x: 0.45, z: 0.12 };
  }

  // ---------------------------------------------------------------- util dunia
  walkable(x, z, r = 0.4) {
    const w = this.world;
    if (w.waterAt(x, z) !== null) return false;
    if (w.roofed && w.roofed(x, z)) return false;
    return !w.nearObs(x, z, r);
  }

  // ---------------------------------------------------------------- populasi
  spawn(sp, x, z, extra = {}) {
    const S = SPECIES[sp], w = this.world;
    const a = { id: this.seq++, sp, x, z, y: 0, yaw: rnd(-3, 3), vx: 0, vz: 0, hp: S.hp, st: ST.IDLE, t: rnd(0.5, 4), tx: x, tz: z, cd: 0, dead: 0, tgt: null, wt: 0, fid: -1, alt: 0, fl: 0, ph: Math.random() * 6 };
    if (sp === 'ikan') { const f = FISH_PICK[(Math.random() * FISH_PICK.length) | 0]; a.fid = FISH.indexOf(f); a.wt = +rnd(f.wMin, Math.min(f.wMax, f.wMin * 3 + 0.4)).toFixed(2); const wy = w.waterAt(x, z); a.y = (wy == null ? 0 : wy) - rnd(0.35, 1.0); }
    else if (sp === 'burung') { a.alt = rnd(7, 20); a.fl = 1; a.y = w.height(x, z) + a.alt; a.t = rnd(8, 20); a.ang = rnd(0, 6.28); a.cx = x; a.cz = z; a.rad = rnd(10, 26); a.st = ST.FLY; }
    else a.y = w.height(x, z);
    Object.assign(a, extra); this.animals.set(a.id, a); return a;
  }

  /** Atur jumlah hewan di sekitar pemain. players = [{x,z}] */
  manage(players) {
    const w = this.world, cnt = {}; for (const a of this.animals.values()) { if (a.dead) continue; cnt[a.sp] = (cnt[a.sp] || 0) + 1; }
    // buang yang jauh dari semua pemain
    for (const a of [...this.animals.values()]) {
      let dmin = 1e9; for (const p of players) dmin = Math.min(dmin, Math.hypot(p.x - a.x, p.z - a.z));
      if (dmin > 190 || (a.dead && a.dead > 40)) this.animals.delete(a.id);
    }
    if (!players.length) return;
    for (const sp of SP_LIST) {
      if (sp === 'ikan') continue;
      const want = Math.min(TARGET[sp] * players.length, TARGET[sp] * 3), have = [...this.animals.values()].filter((a) => a.sp === sp && !a.dead).length;
      if (have >= want) continue;
      for (let tries = 0; tries < 6; tries++) {
        const p = players[(Math.random() * players.length) | 0], ang = rnd(0, 6.283), d = rnd(SPECIES[sp].pred ? 60 : 38, 110), x = p.x + Math.cos(ang) * d, z = p.z + Math.sin(ang) * d;
        if (!this.walkable(x, z, 0.8) || w.roadDist(x, z) < ROAD_HALF + 3) continue;
        const gy = w.height(x, z), slope = Math.abs(w.height(x + 2, z) - gy) + Math.abs(w.height(x, z + 2) - gy); if (slope > 2.8) continue;
        const grp = sp === 'ayam' || sp === 'kelinci' ? 3 : sp === 'domba' || sp === 'kambing' || sp === 'rusa' || sp === 'babi' ? 2 : 1;   // berkelompok kecil
        for (let k = 0; k < grp; k++) { const gx = x + rnd(-2.5, 2.5), gz = z + rnd(-2.5, 2.5); if (this.walkable(gx, gz, 0.5)) this.spawn(sp, gx, gz); }
        break;
      }
    }
    // ikan: cari titik air dekat pemain
    const fishHave = [...this.animals.values()].filter((a) => a.sp === 'ikan' && !a.dead).length;
    if (fishHave < 8 * players.length) for (let tries = 0; tries < 14; tries++) {
      const p = players[(Math.random() * players.length) | 0], ang = rnd(0, 6.283), d = rnd(4, 70), x = p.x + Math.cos(ang) * d, z = p.z + Math.sin(ang) * d, wy = w.waterAt(x, z);
      if (wy != null && w.height(x, z) < wy - 0.5) { this.spawn('ikan', x, z); break; }
    }
  }

  // ---------------------------------------------------------------- langkah simulasi
  /** players = [{name,x,y,z,foot,yaw,speed}] dunia; ctx = {rain, wind, roofedFn}. Mengembalikan {burn:[{name}], bites:[{name,dmg}]}. */
  step(dt, players, ctx = {}) {
    this.t += dt; const out = { burn: [], bites: [] }, w = this.world;
    this._pop -= dt; if (this._pop <= 0) { this._pop = 1.2; this.manage(players); }
    for (const a of this.animals.values()) { try { this.stepAnimal(a, dt, players, out); } catch (e) { a.dead = a.dead || 99; } }
    this.stepFires(dt, players, ctx, out);
    if (this.fellDirty > 0) this.fellDirty -= dt; if (this.plantDirty > 0) this.plantDirty -= dt;
    return out;
  }

  nearestPlayer(a, players, foot = true) {
    let best = null, bd = 1e9;
    for (const p of players) { if (foot && !p.foot) continue; const d = Math.hypot(p.x - a.x, p.z - a.z); if (d < bd) { bd = d; best = p; } }
    return best ? { p: best, d: bd } : null;
  }

  stepAnimal(a, dt, players, out) {
    const S = SPECIES[a.sp], w = this.world;
    if (a.ramCd > 0) a.ramCd -= dt;
    if (a.rg) return this.stepRag(a, dt);
    if (a.dead) { a.dead += dt; a.st = ST.DEAD; return; }
    a.t -= dt; a.cd = Math.max(0, a.cd - dt);
    if (a.burn > 0) { a.burn -= dt; this.damage(a, 16 * dt, null); if (a.dead) return; }
    if (a.sp === 'burung') return this.stepBird(a, dt, players, S);
    if (a.sp === 'ikan') return this.stepFish(a, dt, players, S);
    const np = this.nearestPlayer(a, players, true);
    let want = 0, tx = a.tx, tz = a.tz, speed = 0;
    if (S.pred) {
      let tgt = a.tgt ? players.find((p) => p.name === a.tgt) : null;
      if (tgt && (!tgt.foot || Math.hypot(tgt.x - a.x, tgt.z - a.z) > 48)) { tgt = null; a.tgt = null; }
      if (!tgt && np && np.d < (S.aggro || 26) && a.hp > S.hp * 0.25) { tgt = np.p; a.tgt = tgt.name; }
      if (a.hp < S.hp * 0.25 && np && np.d < 14) { a.tgt = null; const ang = Math.atan2(a.z - np.p.z, a.x - np.p.x); tx = a.x + Math.cos(ang) * 20; tz = a.z + Math.sin(ang) * 20; speed = S.run; a.st = ST.RUN; }   // terluka parah: kabur
      else if (tgt) {
        const dx = tgt.x - a.x, dz = tgt.z - a.z, d = Math.hypot(dx, dz);
        if (d < (S.reach || 1.7)) {
          a.st = ST.ATTACK; a.yaw += wrap(Math.atan2(dx, dz) - a.yaw) * Math.min(1, dt * 12);
          if (a.cd <= 0) { a.cd = S.cd || 1.3; out.bites.push({ name: tgt.name, dmg: S.bite || 7, x: a.x, z: a.z }); this.ev('bite', a.id); }
          return this.place(a, dt, 0, 0);
        }
        tx = tgt.x; tz = tgt.z; speed = S.run; a.st = ST.RUN;
      } else this.wander(a, dt, S, np);
    } else {
      const spook = a.fear > 0 || (np && np.d < S.spook && np.p.speed > 0.6 && a.sp !== 'sapi') || (np && np.d < S.spook * 0.6);
      if (a.fear > 0) a.fear -= dt;
      if (spook && np) { const ang = Math.atan2(a.z - np.p.z, a.x - np.p.x) + rnd(-0.5, 0.5); tx = a.x + Math.cos(ang) * 12; tz = a.z + Math.sin(ang) * 12; speed = S.run; a.st = ST.RUN; }
      else this.wander(a, dt, S, np);
    }
    if (a.st === ST.RUN) { a.tx = tx; a.tz = tz; this.walkTo(a, dt, S.run, w); }
    else if (a.st === ST.WALK) this.walkTo(a, dt, S.walk, w);
    else this.place(a, dt, 0, 0);
  }

  wander(a, dt, S, np) {
    if (a.t > 0) { if (a.st === ST.RUN) a.st = ST.WALK; return; }
    if (a.st === ST.IDLE || a.st === ST.EAT || a.st === ST.RUN) { a.st = ST.WALK; a.t = rnd(3, 9); const ang = rnd(0, 6.283), d = rnd(4, 12); a.tx = a.x + Math.cos(ang) * d; a.tz = a.z + Math.sin(ang) * d; }
    else { a.st = Math.random() < 0.5 ? ST.EAT : ST.IDLE; a.t = rnd(2.5, 8); }
  }

  walkTo(a, dt, sp, w) {
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    if (d < 0.6 && a.st !== ST.RUN) { a.st = ST.IDLE; a.t = rnd(1.5, 5); return this.place(a, dt, 0, 0); }
    const want = Math.atan2(dx, dz); a.yaw += wrap(want - a.yaw) * Math.min(1, dt * (a.st === ST.RUN ? 9 : 4));
    const sx = Math.sin(a.yaw), cz = Math.cos(a.yaw), nx = a.x + sx * sp * dt, nz = a.z + cz * sp * dt;
    if (this.walkable(nx, nz, 0.45)) { this.place(a, dt, sx * sp, cz * sp); } else { a.yaw += 1.4 * Math.sign(Math.sin(a.ph)); a.tx = a.x + Math.sin(a.yaw) * 6; a.tz = a.z + Math.cos(a.yaw) * 6; if (a.st === ST.RUN) a.st = ST.WALK; this.place(a, dt, 0, 0); }
  }
  place(a, dt, vx, vz) { a.x += vx * dt; a.z += vz * dt; a.vx = vx; a.vz = vz; const gy = this.world.height(a.x, a.z); a.y += (gy - a.y) * Math.min(1, dt * 14); }

  /** Ragdoll hewan: terlempar balistik (gravitasi, pantulan, gesekan, berhenti di pohon/batu), lalu bangun (hidup) / tergeletak (mati). */
  stepRag(a, dt) {
    const r = a.rg, w = this.world; r.t += dt; if (a.dead) a.dead += dt;
    a.vy -= 18 * dt; const nx = a.x + a.vx * dt, nz = a.z + a.vz * dt;
    if (w.nearObs(nx, nz, 0.4) || w.waterAt(nx, nz) !== null && a.sp !== 'ikan') { a.vx *= -0.2; a.vz *= -0.2; } else { a.x = nx; a.z = nz; }
    a.y += a.vy * dt; const gy = w.height(a.x, a.z);
    if (a.y <= gy) { a.y = gy; if (a.vy < -2.5) { a.vy = -a.vy * 0.3; a.vx *= 0.65; a.vz *= 0.65; this.ev('thud', a.x, gy, a.z); } else { a.vy = 0; const f = Math.exp(-4.5 * dt); a.vx *= f; a.vz *= f; } }
    if (r.t > 0.35 && a.y <= gy + 0.03 && Math.hypot(a.vx, a.vz) < 0.7 || r.t > 3.2) { a.rg = null; a.vx = a.vz = a.vy = 0; if (!a.dead) { a.st = ST.IDLE; a.t = 0.6; a.fear = Math.max(a.fear || 0, 3); } }
    else a.st = a.dead ? ST.DEAD : ST.IDLE;
  }

  /** Van menabrak hewan. van = {x,z,heading,v,vl,hl,hw}. Mengembalikan [{a, dmg, drops}] (drops bila mati). Damage = kecepatan (km/j). */
  ramAnimals(van) {
    const res = [], vv = Math.hypot(van.v, van.vl); if (vv < 1.5) return res;
    const s = Math.sin(van.heading), c = Math.cos(van.heading), wx = s * van.v - c * van.vl, wz = c * van.v + s * van.vl;
    for (const a of this.animals.values()) {
      if (a.sp === 'ikan' || a.fl || a.rg && !a.dead && a.rg.t < 0.6 || a.ramCd > 0) continue;
      const S = SPECIES[a.sp], dx = a.x - van.x, dz = a.z - van.z, lon = dx * s + dz * c, lat = -dx * c + dz * s;
      if (Math.abs(lon) > van.hl + S.r || Math.abs(lat) > van.hw + S.r || a.y > van.y + 2.4) continue;
      a.ramCd = 1.2; const kmh = vv * 3.6, k = Math.min(1.25, 0.55 + vv * 0.03), side = lat >= 0 ? 1 : -1;
      a.vx = wx * k - c * side * 0.15 * vv; a.vz = wz * k + s * side * 0.15 * vv; a.vy = 3 + Math.min(6.5, vv * 0.22); a.rg = { t: 0 }; a.y += 0.05;
      const drops = this.damage(a, kmh, null); a.st = a.dead ? ST.DEAD : ST.IDLE;
      this.ev('ram', +a.x.toFixed(2), +(a.y + S.h * 0.6).toFixed(2), +a.z.toFixed(2), Math.min(1, kmh / 60));
      res.push({ a, dmg: kmh, drops });
    }
    return res;
  }

  /** Kena tabrak pemain (jalan kaki). Mengembalikan {dmg, vx, vy, vz, kmh} atau null. */
  ramPlayer(van, p) {
    const vv = Math.hypot(van.v, van.vl); if (vv < 1.5 || !p.foot) return null;
    const s = Math.sin(van.heading), c = Math.cos(van.heading), dx = p.x - van.x, dz = p.z - van.z, lon = dx * s + dz * c, lat = -dx * c + dz * s;
    if (Math.abs(lon) > van.hl + 0.35 || Math.abs(lat) > van.hw + 0.35 || p.y > van.y + 2.4) return null;
    const wx = s * van.v - c * van.vl, wz = c * van.v + s * van.vl, k = Math.min(1.2, 0.5 + vv * 0.03), side = lat >= 0 ? 1 : -1;
    return { dmg: vv * 3.6, vx: wx * k - c * side * 0.12 * vv, vz: wz * k + s * side * 0.12 * vv, vy: 3.2 + Math.min(6, vv * 0.2), kmh: vv * 3.6 };
  }

  stepBird(a, dt, players, S) {
    const np = this.nearestPlayer(a, players, false);
    if (a.fl) {
      a.ang += dt * (S.walk * 3.2 / a.rad) * (a.dir || (a.dir = Math.random() < 0.5 ? 1 : -1));
      const tx = a.cx + Math.cos(a.ang) * a.rad, tz = a.cz + Math.sin(a.ang) * a.rad;
      a.yaw = Math.atan2(tx - a.x, tz - a.z); a.x += (tx - a.x) * Math.min(1, dt * 2); a.z += (tz - a.z) * Math.min(1, dt * 2);
      const gy = this.world.height(a.x, a.z); a.y += (gy + a.alt + Math.sin(this.t * 0.6 + a.ph) * 2 - a.y) * Math.min(1, dt * 1.2);
      a.st = ST.FLY;
      if (a.t <= 0) { // mendarat di tanah dekat
        const lx = a.x + rnd(-6, 6), lz = a.z + rnd(-6, 6);
        if (Math.random() < 0.55 && this.walkable(lx, lz, 0.3)) { a.fl = 0; a.tx = lx; a.tz = lz; a.t = rnd(6, 12); a.st = ST.WALK; } else a.t = rnd(8, 20);
      }
      // pusat lingkaran mengikuti pemain agar tidak ditinggal
      if (np && np.d > 90) { a.cx += (np.p.x - a.cx) * dt * 0.05; a.cz += (np.p.z - a.cz) * dt * 0.05; }
    } else {
      const gy = this.world.height(a.x, a.z); a.y += (gy + 0.12 - a.y) * Math.min(1, dt * 6);
      const near = np && np.d < S.spook, tk = a.t <= 0 || near || a.fear > 0;
      if (a.fear > 0) a.fear -= dt;
      if (tk) { a.fl = 1; a.alt = rnd(7, 18); a.cx = a.x + rnd(-6, 6); a.cz = a.z + rnd(-6, 6); a.ang = Math.atan2(a.z - a.cz, a.x - a.cx); a.rad = Math.max(8, Math.hypot(a.x - a.cx, a.z - a.cz)) + rnd(6, 14); a.t = rnd(8, 20); a.st = ST.FLY; return; }
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      if (d > 0.5) { a.yaw = Math.atan2(dx, dz); a.x += (dx / d) * S.walk * dt; a.z += (dz / d) * S.walk * dt; a.st = ST.WALK; } else { a.st = ST.EAT; if (Math.random() < dt * 0.6) { a.tx = a.x + rnd(-2, 2); a.tz = a.z + rnd(-2, 2); } }
    }
  }

  stepFish(a, dt, players, S) {
    const w = this.world, np = this.nearestPlayer(a, players, false);
    if (a.fear > 0) a.fear -= dt;
    const scared = a.fear > 0 || (np && np.d < 3.2 && np.p.speed > 1.2);
    if (a.t <= 0 || scared) {
      a.t = rnd(2, 6); const ang = scared && np ? Math.atan2(a.z - np.p.z, a.x - np.p.x) + rnd(-0.6, 0.6) : rnd(0, 6.283), d = rnd(2, 6);
      a.tx = a.x + Math.cos(ang) * d; a.tz = a.z + Math.sin(ang) * d;
    }
    const sp = scared ? S.run : S.walk, dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    a.st = scared ? ST.RUN : ST.WALK;
    if (d > 0.15) {
      a.yaw += wrap(Math.atan2(dx, dz) - a.yaw) * Math.min(1, dt * 6);
      const nx = a.x + Math.sin(a.yaw) * sp * dt, nz = a.z + Math.cos(a.yaw) * sp * dt, wy = w.waterAt(nx, nz);
      if (wy != null && w.height(nx, nz) < wy - 0.45) { a.x = nx; a.z = nz; a.y += ((wy - 0.5 - Math.sin(this.t * 0.7 + a.ph) * 0.15) - a.y) * Math.min(1, dt * 3); }
      else { a.tx = a.x - Math.sin(a.yaw) * 3 + rnd(-1, 1); a.tz = a.z - Math.cos(a.yaw) * 3 + rnd(-1, 1); a.t = rnd(1, 3); }
    }
  }

  // ---------------------------------------------------------------- kerusakan
  /** Beri damage; mengembalikan daftar drop [{item,n,w}] bila mati. */
  damage(a, dmg, src) {
    if (a.dead) return null;
    a.hp -= dmg;
    if (src) {
      if (SPECIES[a.sp].pred) a.tgt = src.name; else { a.fear = 6; a.st = ST.RUN; }
      if (a.sp === 'sapi' && src) { a.fear = 3; }
    }
    if (a.hp > 0) return null;
    a.dead = 0.001; a.st = ST.DEAD;
    const S = SPECIES[a.sp], drops = [];
    if (a.sp === 'ikan') { const f = FISH[a.fid]; drops.push({ item: 'ikan_' + f.id, n: 1, w: [a.wt] }); }
    else if (S.meat) drops.push({ item: 'dg_' + S.meat, n: 1 + ((Math.random() * 5) | 0), w: [] });   // acak 1..5
    this.ev('die', a.id);
    return drops;
  }

  ev(type, ...a) { this.events.push([type, ...a]); }

  /** Kena pukul kapak dari pos {x,y,z,yaw}. Mengembalikan {type, ...}. */
  hitAxe(o, players, self) {
    const reach = 2.5, cone = 0.85, sx = Math.sin(o.yaw), cz = Math.cos(o.yaw);
    let best = null, bs = 1e9;
    const consider = (type, ref, x, z, r, y0, y1, nm) => {
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz) - r; if (d > reach || d < -r) return;
      const ang = Math.abs(wrap(Math.atan2(dx, dz) - o.yaw)), lim = cone + Math.atan2(r, Math.max(0.3, Math.hypot(dx, dz)));
      if (ang > lim) return; if (o.y > y1 + 0.4 || o.y + 1.5 < y0) return;
      const sc = Math.max(0, d) + ang * 0.6; if (sc < bs) { bs = sc; best = { type, ref, x, z, nm }; }
    };
    for (const a of this.animals.values()) {
      if (a.dead) continue; const S = SPECIES[a.sp];
      if (a.sp === 'ikan' && this.world.waterAt(a.x, a.z) !== null && o.y > a.y + 1.6) continue;
      consider('animal', a, a.x, a.z, S.r, a.y, a.y + S.h, a.sp);
    }
    for (const p of players) { if (p.name === self || !p.foot) continue; consider('player', p, p.x, p.z, 0.4, p.y, p.y + 1.8, p.name); }
    // pohon
    const trees = this.treesNear(o.x + sx * 1.6, o.z + cz * 1.6, 2.4);
    for (const t of trees) consider('tree', t, t.x, t.z, Math.max(0.25, t.r), t.y, t.y + t.h, 'pohon');
    // api unggun belum menyala / api: tidak dipukul
    return best;
  }

  /** Pohon (belum tumbang) dalam radius r dari titik. */
  treesNear(x, z, r) {
    const out = [], W = this.world, CHs = 128;
    const a0 = Math.floor((x - r) / CHs), a1 = Math.floor((x + r) / CHs), b0 = Math.floor((z - r) / CHs), b1 = Math.floor((z + r) / CHs);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) for (const t of W.chunk(a, b).trees) { if (t.cut) continue; if (Math.hypot(t.x - x, t.z - z) < r) out.push(t); }
    return out;
  }
  treeKey(t) { return t.x.toFixed(1) + ',' + t.z.toFixed(1); }
  /** Cek titik tanam: tanah (bukan sungai/air), bukan jalan, tidak menimpa pohon/rumah/lumpur. null = boleh, selain itu pesan kesalahan. */
  plantCheck(x, z) {
    const w = this.world, g = w.height(x, z), wl = w.waterAt(x, z);
    if (wl !== null && wl > g - 0.02) return 'Benih tidak bisa ditanam di air/sungai';
    if (w.roadDist(x, z) < 6) return 'Tidak bisa menanam di jalan';
    if (w.inMud && w.inMud(x, z, 1)) return 'Tanah berlumpur, tidak bisa ditanam';
    if (this.treesNear(x, z, 1.5).length) return 'Terlalu dekat dengan pohon lain';
    if (w.nearHouse(x, z, 7)) return 'Terlalu dekat dengan rumah';
    return null;
  }
  plantAt(x, z, kind) {
    x = +x.toFixed(1); z = +z.toFixed(1);
    const p = { x, z, kind, th: +(8 + Math.random() * 4).toFixed(1), tone: +Math.random().toFixed(2), ts: Date.now() };
    if (!this.world.plantTree(p)) return null; this.plantDirty = 2.5; return p;
  }
  applyPlanted(list) {
    let n = 0; for (const a of list) if (this.world.plantTree({ x: a[0], z: a[1], kind: a[2], th: a[3], tone: a[4], ts: a[5] })) n++; return n;
  }
  fell(t) { t.cut = true; this.felled.add(this.treeKey(t)); this.fellDirty = 2.5; }
  /** Tandai pohon tumbang dari daftar kunci (klien). Mengembalikan true bila ada yang baru. */
  applyFelled(keys) {
    let n = 0;
    for (const k of keys) {
      if (this.felled.has(k)) continue; this.felled.add(k); n++;
      const [x, z] = k.split(',').map(Number); for (const t of this.treesNear(x, z, 0.6)) if (this.treeKey(t) === k) t.cut = true;
    }
    return n;
  }

  /** Sinar (laser) dari o={x,y,z}, arah (yaw,pitch). Mengembalikan {type,...,dist}. */
  hitRay(o, yaw, pitch, players, self, range = 60) {
    const cp = Math.cos(pitch), d = { x: Math.sin(yaw) * cp, y: Math.sin(pitch), z: Math.cos(yaw) * cp }, w = this.world;
    let best = null, bt = range;
    // oklusi medan
    let tGround = range; for (let t = 2; t < range; t += 1.5) { const px = o.x + d.x * t, pz = o.z + d.z * t, py = o.y + d.y * t; if (py < w.height(px, pz) - 0.1) { tGround = t; break; } }
    bt = Math.min(bt, tGround);
    const test = (type, ref, x, y, z, r) => {
      const vx = x - o.x, vy = y - o.y, vz = z - o.z, t = vx * d.x + vy * d.y + vz * d.z; if (t < 0.2 || t > bt) return;
      const px = vx - d.x * t, py = vy - d.y * t, pz = vz - d.z * t; if (Math.hypot(px, py, pz) > r + t * 0.05) return;
      bt = t; best = { type, ref, dist: t };
    };
    for (const a of this.animals.values()) { if (a.dead) continue; const S = SPECIES[a.sp]; test('animal', a, a.x, a.y + S.h * 0.5, a.z, S.r + 0.5 + a.y * 0); }
    for (const p of players) { if (p.name === self || !p.foot) continue; for (const hh of [0.35, 0.85, 1.35, 1.7]) test('player', p, p.x, p.y + hh, p.z, 0.4); }   // badan setinggi ±1,8 m
    for (const f of this.fires) if (f.kind === 'camp' && !f.lit) test('camp', f, f.x, f.y + 0.3, f.z, 0.7);
    return best ? Object.assign(best, { x: o.x + d.x * best.dist, y: o.y + d.y * best.dist, z: o.z + d.z * best.dist }) : { type: 'none', dist: bt, x: o.x + d.x * bt, y: o.y + d.y * bt, z: o.z + d.z * bt };
  }

  // ---------------------------------------------------------------- api
  addFire(kind, x, z, lit, fuel) {
    const y = this.world.height(x, z);
    const f = { id: this.fseq++, kind, x, y, z, lit: !!lit, fuel: fuel || (kind === 'camp' ? FIRE.CAMP_FUEL : FIRE.FLAME_FUEL), gen: 0, sz: 1 };
    if (kind !== 'camp') this.burnt.set(this.burntKey(x, z), this.t + 150);
    this.fires.push(f); return f;
  }
  campsCount() { let n = 0; for (const f of this.fires) if (f.kind === 'camp') n++; return n; }
  nearFire(x, z, r, litOnly = true) { let best = null, bd = r; for (const f of this.fires) { if (litOnly && !f.lit) continue; const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } } return best; }
  nearCamp(x, z, r) { let best = null, bd = r; for (const f of this.fires) { if (f.kind !== 'camp') continue; const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } } return best; }
  /** Nyalakan api di (x,z): menyulut api unggun terdekat bila ada, jika tidak nyala liar kecil. Mengembalikan {ok,msg,fire}. */
  /** Titik yang dibidik crosshair (tengah layar) dari mata pemain o={x,y,z} arah (yaw,pitch): tanah / batang pohon / api unggun. dh = jarak mendatar dari pemain; ok = dh <= reach. */
  aimPoint(o, yaw, pitch, reach = 1.0) {
    const w = this.world, cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp, ey = o.y + 1.55;
    const trees = this.treesNear(o.x, o.z, 9);
    for (let s = 0.1; s <= 8; s += 0.04) {
      const x = o.x + dx * s, y = ey + dy * s, z = o.z + dz * s;
      for (const t of trees) { if (Math.abs(t.x - x) > t.r + 0.06 || Math.abs(t.z - z) > t.r + 0.06) continue; if (Math.hypot(t.x - x, t.z - z) < t.r + 0.04 && y > t.y && y < t.y + t.h * 0.85) { const dh = Math.hypot(t.x - o.x, t.z - o.z) - t.r; return { kind: 'tree', tree: t, x, y, z, dh, ok: dh <= reach + 0.03 }; } }
      const g = w.height(x, z); if (y <= g + 0.03) { const dh = Math.hypot(x - o.x, z - o.z); return { kind: 'ground', x, y: g, z, dh, ok: dh <= reach + 0.03 }; }
    }
    return null;
  }
  ignite(x, z) {
    const w = this.world; if (w.waterAt(x, z) !== null) return { ok: false, msg: 'Tidak bisa menyalakan api di air' };
    const c = this.nearCamp(x, z, 1.8);
    if (c) { if (c.lit) return { ok: false, msg: 'Api unggun sudah menyala' }; if (c.fuel <= 1) return { ok: false, msg: 'Kayu habis terbakar. Tambah kayu dulu' }; c.out = false; c.lit = true; this.ev('ig', c.x, c.y + 0.3, c.z); return { ok: true, msg: 'Api unggun menyala', fire: c }; }
    if (this.fires.length >= FIRE.MAX_FIRES) return { ok: false, msg: 'Terlalu banyak api' };
    if (this.weather && this.weather.rain > 0.3 && !(w.roofed && w.roofed(x, z))) return { ok: false, msg: 'Hujan memadamkan api, cari tempat berteduh' };
    const f = this.addFire('flame', x, z, true, FIRE.FLAME_FUEL * rnd(0.8, 1.3)); this.ev('ig', x, f.y + 0.2, z); return { ok: true, msg: 'Api menyala', fire: f };
  }
  /** Semprotan air: sinar dari mata sampai 16 m; berhenti di tanah/pohon. Api yang terkena basah (+1); basah 4 = padam. */
  waterShot(o, yaw, pitch) {
    const w = this.world, cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp, ey = o.y + 1.55, trees = this.treesNear(o.x, o.z, 17);
    let end = null, hit = null;
    for (let s = 0.4; s <= 16; s += 0.12) {
      const x = o.x + dx * s, y = ey + dy * s, z = o.z + dz * s; end = [x, y, z];
      for (const f of this.fires) {
        if (!f.lit) continue; const h = f.kind === 'tree' ? Math.max(3, f.h || 8) : 1.1, hr = f.kind === 'tree' ? 1.4 : 1.0;
        if (y > f.y - 0.3 && y < f.y + h && Math.hypot(f.x - x, f.z - z) < hr) { hit = f; break; }
      }
      if (hit) break;
      for (const an of this.animals.values()) if (an.burn > 0 && !an.dead && Math.hypot(an.x - x, an.z - z) < 0.9 && y > an.y - 0.2 && y < an.y + 1.6) { an.burn = 0; hit = { animal: an.id }; break; }   // hewan terbakar disiram padam
      if (hit) break;
      const g = w.height(x, z); if (y <= g + 0.02) break;
      let blocked = false; for (const t of trees) { if (Math.hypot(t.x - x, t.z - z) < t.r + 0.05 && y > t.y && y < t.y + t.h * 0.85) { blocked = true; break; } } if (blocked) break;
    }
    if (hit && hit.id !== undefined && hit.lit !== undefined) { hit.wet = (hit.wet || 0) + 1; hit.wetT = 6; if (hit.wet >= 4) { hit.wet = 0; this.extinguish(hit); } }
    return { end, hit: !!hit };
  }
  extinguish(f, burnedOut = false) { f.lit = false; f.out = true; if (burnedOut || f.kind === 'flame' || f.kind === 'tree') f.fuel = 0; if (f.kind === 'tree' && f.tree) { const k = this.treeKey(f.tree); this.treeFire.delete(k); this.burnt.set('t' + k, this.t + 60); } this.ev('out', f.x, f.y, f.z); }
  /** Siram air di sekitar: padamkan semua api dalam radius. */
  douse(x, z, r) { let n = 0; for (const f of this.fires) if (f.lit && Math.hypot(f.x - x, f.z - z) < r) { this.extinguish(f); n++; } return n; }

  burntKey(x, z) { return Math.floor(x / 1.5) + ',' + Math.floor(z / 1.5); }
  /** Pohon mulai terbakar: nyala besar setinggi pohon, menjalar ke pohon/rumput sekitar, lalu tumbang jadi abu. */
  igniteTree(t) {
    if (t.cut || this.fires.length >= FIRE.MAX_FIRES) return null; const key = this.treeKey(t);
    if (this.treeFire.has(key) || (this.burnt.get('t' + key) || 0) > this.t) return null;
    const f = this.addFire('tree', t.x, t.z, true, rnd(26, 40)); f.tree = t; f.h = t.h; f.gen = 1; this.treeFire.set(key, f); this.ev('ig', t.x, f.y + 1, t.z); return f;
  }
  /** Pohon terbakar habis: tumbang (searah angin) + bara di sekitar pangkal. */
  collapse(f) {
    const t = f.tree, key = t && this.treeKey(t); f.lit = false; f.out = true; f.fuel = 0; this.treeFire.delete(key);
    if (!t || t.cut) return; const wd = this.wind || { x: 1, z: 0 }, l = Math.hypot(wd.x, wd.z) || 1;
    this.fell(t); this.ev('ft', key, +t.x.toFixed(2), +t.y.toFixed(2), +t.z.toFixed(2), +(wd.x / l).toFixed(2), +(wd.z / l).toFixed(2), t.kind, +t.h.toFixed(1), +t.r.toFixed(2));
    for (let i = 0; i < 2; i++) if (this.fires.length < FIRE.MAX_FIRES) { const a = rnd(0, 6.283), nf = this.addFire('flame', t.x + Math.cos(a) * 1.3, t.z + Math.sin(a) * 1.3, true, FIRE.FLAME_FUEL * 0.7); nf.gen = 2; }
  }

  stepFires(dt, players, ctx, out) {
    const rain = ctx.rain || 0, wind = this.wind = ctx.wind || { x: 0.4, z: 0.1 }, w = this.world, ws = Math.hypot(wind.x, wind.z), wa = Math.atan2(wind.x, wind.z);
    const dry = ctx.snow ? 0 : Math.max(0, 1 - rain * 2.2);                // salju/hujan: api tidak menjalar
    this.tk = (this.tk || 0) + dt; const doTree = this.tk >= 0.5; if (doTree) this.tk = 0;
    for (const f of this.fires) {
      if (f.wet > 0) { if (f.wetT > 0) f.wetT -= dt; else f.wet = Math.max(0, f.wet - dt / 8); }              // api yang basah perlahan menyala lagi
      if (!f.lit) { if (f.out && (f.kind === 'flame' || f.kind === 'tree')) f.fuel = 0; continue; }
      const sheltered = w.roofed && w.roofed(f.x, f.z), tree = f.kind === 'tree';
      if (rain > 0.12 && !sheltered) {                                     // hujan memadamkan: nyala liar cepat, pohon/api unggun jauh lebih lambat
        const k = f.kind === 'camp' ? Math.max(0, rain - 0.35) * 0.18 : tree ? rain * 0.12 : rain * 0.9;
        f.fuel -= dt * (f.kind === 'camp' ? 25 : tree ? 3 : 14) * rain; if (Math.random() < k * dt * 2.2) { this.extinguish(f); continue; }
      }
      f.fuel -= dt; const endAt = tree ? 8 : 6; f.sz += ((f.fuel < endAt ? Math.max(0.25, f.fuel / endAt) : 1) - f.sz) * Math.min(1, dt * 2);
      if (f.fuel <= 0) { if (tree) this.collapse(f); else this.extinguish(f, true); continue; }
      // menjalar seperti api nyata: arah angin (makin kencang makin sempit & jauh), menanjak lebih cepat, tidak membakar bekas hangus, butuh kering
      if (f.kind !== 'camp') {
        f.sp = (f.sp || 0) + dt; if (f.sp > (tree ? 1.0 : 1.5) / (0.6 + ws * 0.9)) {
          f.sp = 0;
          const camp = this.nearCamp(f.x, f.z, tree ? 4 : 2.6); if (camp && !camp.lit && camp.fuel > 1) { camp.out = false; camp.lit = true; this.ev('ig', camp.x, camp.y + 0.3, camp.z); }
          for (let k = 0; k < (tree ? 3 : 1); k++) {
            if (this.fires.length >= FIRE.MAX_FIRES || Math.random() > dry * 0.55 * Math.max(0.15, 1 - f.gen * 0.07)) continue;
            const spread = Math.max(0.45, 2.1 - ws * 1.5), ang = wa + rnd(-spread, spread); let d = rnd(1.1, 2.4) * (1 + ws * 1.3) * (tree ? 1.6 : 1);
            let nx = f.x + Math.sin(ang) * d, nz = f.z + Math.cos(ang) * d; const up = Math.max(0, (w.height(nx, nz) - f.y) / d); if (up > 0) { d *= 1 + up * 1.5; nx = f.x + Math.sin(ang) * d; nz = f.z + Math.cos(ang) * d; }
            const bk = this.burntKey(nx, nz); if ((this.burnt.get(bk) || 0) > this.t) continue;
            if (w.waterAt(nx, nz) === null && !this.fires.some((o) => o.lit && Math.hypot(o.x - nx, o.z - nz) < 0.9)) { const nf = this.addFire('flame', nx, nz, true, FIRE.FLAME_FUEL * (0.9 - f.gen * 0.04 + rnd(0, 0.4))); nf.gen = f.gen + 1; }
          }
        }
      }
      // pohon di sekitar bisa terbakar (lebih mudah searah angin & dekat api)
      if (doTree) {
        const R = tree ? 5.5 : f.kind === 'flame' ? 2.3 : 3;
        for (const t of this.treesNear(f.x, f.z, R)) {
          const dx = t.x - f.x, dz = t.z - f.z, dd = Math.hypot(dx, dz) || 0.1, down = ws > 0.01 ? Math.max(0, (dx * wind.x + dz * wind.z) / (dd * ws)) : 0;
          const p = (tree ? 0.2 : f.kind === 'flame' ? 0.1 : 0.02) * dry * Math.max(0, 1 - dd / (R + 0.5)) * (0.7 + down * 0.9 + ws * 0.5);
          if (Math.random() < p) this.igniteTree(t);
        }
      }
      // membakar pemain & hewan di dekatnya
      const R = (f.kind === 'camp' ? FIRE.RADIUS_CAMP : tree ? 2.4 : FIRE.RADIUS_FLAME) * (0.6 + 0.4 * f.sz);
      for (const p of players) { if (!p.foot) continue; if (Math.hypot(p.x - f.x, p.z - f.z) < R && p.y < f.y + (tree ? 4 : 1.6)) out.burn.push({ name: p.name }); }
      for (const a of this.animals.values()) if (!a.dead && a.sp !== 'ikan' && a.sp !== 'burung' && Math.hypot(a.x - f.x, a.z - f.z) < R) { a.burn = Math.max(a.burn || 0, 2.5); a.fear = 4; a.st = ST.RUN; }
    }
    // buang api yang sudah mati (nyala liar/pohon segera; api unggun tetap sebagai arang); sisa hangus tidak bisa terbakar lagi sebentar
    this.fires = this.fires.filter((f) => !((f.kind === 'flame' || f.kind === 'tree') && !f.lit) && !(f.kind === 'camp' && !f.lit && f.out && (f.cold = (f.cold || 0) + dt) > 90));
    if (this.burnt.size > 600) for (const [k, v] of this.burnt) if (v < this.t) this.burnt.delete(k);
  }

  // ---------------------------------------------------------------- snapshot
  snap() {
    const r1 = (n) => Math.round(n * 10) / 10, r2 = (n) => Math.round(n * 100) / 100;
    const an = [];
    for (const a of this.animals.values()) an.push([a.id, SPECIES[a.sp].i, r1(a.x), r1(a.y), r1(a.z), r2(a.yaw), a.st, a.hp / SPECIES[a.sp].hp > 0.5 ? 2 : a.hp / SPECIES[a.sp].hp > 0.2 ? 1 : 0, a.sp === 'ikan' ? a.fid : a.fl || 0, a.dead ? r1(a.dead) : 0, (a.burn > 0 ? 1 : 0) | (a.rg ? 2 : 0)]);
    const fr = this.fires.map((f) => [f.id, f.kind === 'camp' ? 1 : 0, r1(f.x), r1(f.y), r1(f.z), f.lit ? 1 : 0, r2(f.sz), f.out ? 1 : 0, f.kind === 'tree' ? r1(f.h || 8) : 0, r2(f.wet || 0)]);
    const ap = [], now = Date.now();
    for (const [k, a] of this.apples) { let m = 0, any = false; for (let i = 0; i < APPLE_SLOTS; i++) if (a[i] > now) m |= 1 << i; else if (a[i]) a[i] = 0; if (m) ap.push([k, m]); }
    return { an, fr, wd: [r2(this.wind.x), r2(this.wind.z)], ap };
  }
  takeEvents() { const e = this.events; this.events = []; return e; }
}
