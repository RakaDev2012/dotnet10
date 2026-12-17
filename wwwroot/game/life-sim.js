// life-sim.js - inti simulasi "kehidupan" (hewan, api, apel, pohon tanam, perintah serang/nyalakan/tanam/petik) yang berjalan di thread sendiri
// (life-worker.js). Hanya HOST yang memakainya. Tidak menyentuh DOM/three.js: murni logika di atas World + Life, berkomunikasi lewat pesan.
import { World } from './terrain.js';
import { Life, SPECIES, DMG, FIRE, APPLE_SLOTS, APPLE_RIPEN_MS, appleSlotWorld } from './life.js';
import { SEED_OF_KIND, ITEM_BY_ID } from './items.js';

export class SimCore {
  /** post(msg): kirim pesan ke thread utama. */
  constructor(post) { this.post = post; this.L = null; this.players = []; this.env = { rain: 0, snow: false }; this.van = null; this.cool = {}; this.chopN = new Map(); this.ramT = {}; this.last = 0; this.snapT = 0; this.growT = 0; this.dumpT = 0; }

  handle(m) {
    switch (m.t) {
      case 'init': this.init(m); break;
      case 'in': this.players = m.players; this.env = m.env; this.van = m.van; break;
      case 'cmd': { let r; try { r = this.cmd(m); } catch (e) { r = { msg: null, replies: [], loot: [] }; } this.post({ t: 'res', id: m.id, r }); break; }
    }
  }

  init(m) {
    const w = this.world = m.world || new World(m.seed);
    if (!m.world) {
      for (const k of m.felled || []) w.felled.add(k);
      for (const r of m.planted || []) w.plantTree({ x: r[0], z: r[1], kind: r[2], th: r[3], tone: r[4], ts: r[5] });
    }
    const L = this.L = new Life(w);
    for (const e of m.apples || []) if (Array.isArray(e) && typeof e[0] === 'string' && Array.isArray(e[1])) L.apples.set(e[0], e[1].slice(0, APPLE_SLOTS).map((t) => +t || 0));
    for (const c of m.camps || []) if (Array.isArray(c) && [c[0], c[1], c[2]].every((q) => typeof q === 'number' && isFinite(q))) L.addFire('camp', c[0], c[1], !!c[3] && c[2] > 1, Math.max(1, c[2]));
    this.last = performance.now(); this.post({ t: 'ready' });
  }

  /** Dipanggil ~20x/detik oleh timer. */
  tick() {
    const L = this.L; if (!L) return;
    const now = performance.now(), dt = Math.min(0.1, Math.max(0.001, (now - this.last) / 1000)); this.last = now;
    L.weather = { rain: this.env.rain || 0, snowing: !!this.env.snow };
    const tt = L.t, ang = 0.28 + 0.9 * Math.sin(tt / 140) + 0.35 * Math.sin(tt / 37), mag = 0.5 + 0.22 * Math.sin(tt / 23) + 0.13 * Math.sin(tt / 7.3);
    const players = this.players, o = L.step(dt, players, { rain: this.env.rain || 0, snow: !!this.env.snow, wind: { x: Math.sin(ang) * mag, z: Math.cos(ang) * mag } });
    const out = { t: 'out', burn: o.burn.map((b) => b.name), bites: o.bites.map((b) => ({ name: b.name, dmg: b.dmg, x: b.x, z: b.z })), rams: [], loot: [] };
    const van = this.van;
    if (van && Math.hypot(van.v, van.vl) >= 1.5) {   // tabrakan van: hewan & pemain jalan kaki
      for (const r of L.ramAnimals(van)) if (r.drops) for (const d of r.drops) out.loot.push({ sender: null, x: r.a.x, z: r.a.z, d });
      for (const p of players) {
        if (!p.foot || (this.ramT[p.name] || 0) > L.t) continue; const h = L.ramPlayer(van, p); if (!h) continue;
        this.ramT[p.name] = L.t + 1.6; L.ev('ram', +p.x.toFixed(2), +(p.y + 0.9).toFixed(2), +p.z.toFixed(2), Math.min(1, h.kmh / 60));
        out.rams.push({ name: p.name, dmg: h.dmg, vx: h.vx, vy: h.vy, vz: h.vz, kmh: h.kmh });
      }
    }
    this.growT -= dt; if (this.growT <= 0) { this.growT = 1; L.world.growPlanted(); }
    this.snapT -= dt; if (this.snapT <= 0) { this.snapT = 0.1; out.snap = L.snap(); }
    this.dumpT -= dt; if (this.dumpT <= 0) { this.dumpT = 5; out.dump = { ap: [...L.apples].map(([k, a]) => [k, Array.from(a)]).filter((e) => e[1].some((t) => t > 0)), cf: L.fires.filter((f) => f.kind === 'camp').map((f) => [+f.x.toFixed(1), +f.z.toFixed(1), +f.fuel.toFixed(1), f.lit ? 1 : 0]) }; }
    const ev = L.takeEvents(); if (ev.length) out.ev = ev;
    this.post(out);
  }

  /** Perintah pemain (atk/lit/pln/apl/cfb/cfa/dou). Mengembalikan {msg, replies:[[nama,data]], loot:[{sender,x,z,d}]}. */
  cmd(m) {
    const L = this.L, { sender, cmd, pose, players } = m, k = cmd.split(':')[0], rep = [], loot = [];
    const R = (to, d) => rep.push([to, d]), done = (msg) => ({ msg: msg || null, replies: rep, loot });
    const o = { x: pose[2], y: pose[3], z: pose[4], yaw: pose[5], pitch: pose[6] }, fx = o.x + Math.sin(o.yaw) * 1.1, fz = o.z + Math.cos(o.yaw) * 1.1;
    const now = performance.now(), cd = (n, ms) => { const key = sender + n; if (now - (this.cool[key] || 0) < ms) return true; this.cool[key] = now; return false; };
    const hit = (kind, h) => this.applyHit(sender, kind, h, o, R, loot);
    if (k === 'atk') {
      const kind = cmd[4]; if (cd('atk' + kind, kind === 'a' ? 380 : 200)) return done();
      if (kind === 'a') { const h = L.hitAxe(o, players, sender); if (h) hit('axe', h); return done(); }
      if (kind === 'w') {
        const r = L.waterShot(o, o.yaw, o.pitch), sx = o.x + Math.sin(o.yaw) * 0.55, sz = o.z + Math.cos(o.yaw) * 0.55;
        L.ev('wj', +sx.toFixed(2), +(o.y + 1.3).toFixed(2), +sz.toFixed(2), +r.end[0].toFixed(2), +r.end[1].toFixed(2), +r.end[2].toFixed(2), r.hit ? 1 : 0); return done();
      }
      const h = L.hitRay({ x: o.x, y: o.y + 1.55, z: o.z }, o.yaw, o.pitch, players, sender);
      const sx = o.x + Math.sin(o.yaw) * 0.5, sz = o.z + Math.cos(o.yaw) * 0.5;
      L.ev('bm', +sx.toFixed(2), +(o.y + 1.35).toFixed(2), +sz.toFixed(2), +h.x.toFixed(2), +h.y.toFixed(2), +h.z.toFixed(2));
      if (h.type !== 'none') hit('laser', h);
      return done();
    }
    if (k === 'lit') {
      if (cd('lit', 500)) return done();
      const aim = L.aimPoint(o, o.yaw, o.pitch, 4.0);
      if (!aim) return done('Arahkan crosshair ke tanah atau pohon');
      if (!aim.ok) return done('Terlalu jauh (jangkauan korek 4 m). Dekati titik yang dibidik');
      if (aim.kind === 'tree') { const f = L.igniteTree(aim.tree); if (!f) return done('Pohon ini tidak bisa terbakar'); R(sender, { tb: ['korek_listrik', -8], toast: 'Pohon terbakar!' }); return done(); }
      const r = L.ignite(aim.x, aim.z);
      if (!r.ok) return done(r.msg); R(sender, { tb: ['korek_listrik', -8], toast: r.msg }); return done();
    }
    if (k === 'pln') {
      if (cd('pln', 700)) return done();
      const sid = cmd.split(':')[1], kind = SEED_OF_KIND.indexOf(sid); if (kind < 0) return done();
      const aim = L.aimPoint(o, o.yaw, o.pitch, 4.0);
      if (!aim || aim.kind !== 'ground') return done('Arahkan crosshair ke tanah untuk menanam');
      if (!aim.ok) return done('Terlalu jauh (jangkauan tanam 4 m)');
      const er = L.plantCheck(aim.x, aim.z); if (er) return done(er);
      const p = L.plantAt(aim.x, aim.z, kind); if (!p) return done('Sudah ada tanaman di titik itu');
      L.ev('pl', p.x, L.world.height(p.x, p.z), p.z, p.kind, p.th, p.tone, p.ts); R(sender, { consume: sid, toast: 'Benih ditanam. Pohon dewasa dalam 60 detik' }); return done();
    }
    if (k === 'apl') {
      if (cd('apl', 450)) return done();
      const t = L.treesNear(o.x, o.z, 3.6).filter((q) => q.kind === 3 && !q.young).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z))[0];
      if (!t) return done('Tidak ada pohon apel di dekat sini');
      const key = L.treeKey(t), tnow = Date.now(); let st = L.apples.get(key); if (!st) { st = new Array(APPLE_SLOTS).fill(0); L.apples.set(key, st); }
      let best = -1, bd = 1e9;
      for (let i = 0; i < APPLE_SLOTS; i++) { if (st[i] > tnow) continue; const p = appleSlotWorld(t, i), d = Math.hypot(p[0] - o.x, p[1] - (o.y + 1.4), p[2] - o.z); if (d < bd) { bd = d; best = i; } }
      if (best < 0) { const mn = Math.ceil((Math.min(...st) - tnow) / 60000); return done('Apel belum matang. Tunggu ±' + mn + ' menit lagi'); }
      st[best] = tnow + APPLE_RIPEN_MS;
      const n_left = st.filter((x) => x <= tnow).length, ap = appleSlotWorld(t, best); L.ev('chip', +ap[0].toFixed(2), +ap[1].toFixed(2), +ap[2].toFixed(2));
      const id = Math.random() < 0.7 ? 'apel_merah' : 'apel_hijau';
      R(sender, { give: [id, 1], toast: 'Petik ' + ITEM_BY_ID[id].name + ' (sisa ' + n_left + ')' }); return done();
    }
    if (k === 'cfb') {
      const refund = (msg) => { R(sender, { give: ['kayu', 1] }); return done(msg); };
      if (L.world.waterAt(fx, fz) !== null) return refund('Tidak bisa membangun api unggun di air');
      if (L.campsCount() >= FIRE.MAX_CAMPS) return refund('Terlalu banyak api unggun di dunia');
      if (L.nearCamp(fx, fz, 1.8)) return refund('Sudah ada api unggun di sini');
      L.addFire('camp', fx, fz, false); R(sender, { toast: 'Api unggun dibangun. Nyalakan dengan korek listrik' }); return done();
    }
    if (k === 'cfa') {
      const c = L.nearCamp(o.x, o.z, 2.6); if (!c) { R(sender, { give: ['kayu', 1] }); return done('Tidak ada api unggun di dekat sini'); }
      c.fuel = Math.min(FIRE.CAMP_FUEL * 2.5, c.fuel + FIRE.CAMP_FUEL * 0.7); c.out = false; return done('Kayu ditambahkan ke api unggun');
    }
    if (k === 'dou') {
      const n = L.douse(fx, fz, 3.2); R(sender, { toast: n ? 'Api padam disiram air' : 'Tidak ada api di sini', ...(n ? {} : { give: [cmd.split(':')[1] || 'air_mineral', 1] }) }); return done();
    }
    return done();
  }

  applyHit(sender, kind, h, o, R, loot) {
    const L = this.L, dmgTab = DMG[kind];
    if (h.type === 'animal') {
      const a = h.ref, S = SPECIES[a.sp]; L.ev('hit', +a.x.toFixed(2), +(a.y + S.h * 0.6).toFixed(2), +a.z.toFixed(2), 0xb01c1c);
      const drops = L.damage(a, dmgTab.animal, { name: sender });
      if (drops) for (const d of drops) loot.push({ sender, x: a.x, z: a.z, d });
    } else if (h.type === 'player') {
      const p = h.ref; L.ev('hit', +p.x.toFixed(2), +(p.y + 1.1).toFixed(2), +p.z.toFixed(2), 0xb01c1c);
      R(p.name, { dmg: dmgTab.player, toast: sender + ' menyerangmu!' });
    } else if (h.type === 'tree' && kind === 'axe') {
      const t = h.ref, key = L.treeKey(t), n = (this.chopN.get(key) || 0) + 1; this.chopN.set(key, n);
      L.ev('chip', +t.x.toFixed(2), +(t.y + 1.1).toFixed(2), +t.z.toFixed(2));
      if (n >= 4) {
        this.chopN.delete(key); L.fell(t);
        const dx = t.x - o.x, dz = t.z - o.z, dl = Math.hypot(dx, dz) || 1;
        L.ev('ft', key, +t.x.toFixed(2), +t.y.toFixed(2), +t.z.toFixed(2), +(dx / dl).toFixed(2), +(dz / dl).toFixed(2), t.kind, +t.h.toFixed(1), +t.r.toFixed(2));
        const nw = 2 + ((Math.random() * 5) | 0), ns = 1 + ((Math.random() * 3) | 0), sid = SEED_OF_KIND[t.kind] || 'benih_jati';
        R(sender, { give: ['kayu', nw], toast: 'Pohon tumbang! Dapat Kayu ×' + nw + ' & ' + ITEM_BY_ID[sid].name + ' ×' + ns });
        R(sender, { give: [sid, ns] });
      }
    } else if (h.type === 'camp') { const c = h.ref; const r = L.ignite(c.x, c.z); if (r.ok) R(sender, { toast: 'Api unggun tersulut laser' }); }
  }
}
