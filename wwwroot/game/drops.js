// drops.js - barang tergeletak: taruh item dari 4 slot di mana saja (dunia / dalam van), loot rumah yang tergeletak di lantai & perabot,
// tombol "Ambil" saat dekat. Host-authoritative: host menyimpan daftar `drops`, klien menerima lewat snapshot (kunci `dp`).
import { FOOT, IN, SEAT } from './player.js';
import { ITEM_BY_ID } from './items.js';
import { houseLoot, houseWorld, LOOT_RESPAWN_MS } from './houses.js';
import { surfaceY, SCALE } from './van-layout.js';
import { clamp } from './util3d.js';

export const MAX_DROPS = 80, PICK_R = 2.1, PICK_R_VAN = 1.15;
const nm = (id) => (ITEM_BY_ID[id] ? ITEM_BY_ID[id].name : id);

export const dropMethods = {
  dropInit() { this.drops = []; this.dpSeq = 1; this.dpObj = new Map(); this.lootVis = []; this._hlCd = 0; this._gBusy = 0; },

  /** Taruh barang yang dipegang (all: semua yang ada di slot; jika tidak 1 buah). */
  dropHeld(all) {
    if (this.surv.sleeping || this.surv.dead) return;
    const id = this.surv.held(), m = this.me; if (!id || m.mode === SEAT) return;
    const it = ITEM_BY_ID[id]; if (!it || it.pb) return;
    if (it.rod && this.fishing && this.fishing.casting) { this.toast('Tarik kail dulu'); this.audio.warn(); return; }
    const have = this.surv.count(id), n = all ? have : 1; if (n < 1) return;
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw); let loc, x, y, z;
    if (m.mode === IN) { loc = 'v'; x = clamp(m.x + s * 0.45, -0.85, 0.85); z = clamp(m.z + c * 0.45, -2.5, 1.5); y = surfaceY(x, z); }
    else { loc = 'w'; x = m.x + s * 0.9; z = m.z + c * 0.9; if (this.world.waterAt(x, z) !== null) { this.toast('Tidak bisa menaruh barang di air'); this.audio.warn(); return; } y = this.world.height(x, z); }
    const ws = [];
    if (id.startsWith('ikan_')) { for (let i = 0; i < n; i++) { const w = this.surv.fishTake(id.slice(5), 0); if (w != null) ws.push(w); } } else this.surv.take(id, n);
    this.hotbar.sig = ''; this.save(false); this.ui.refresh();
    const cmd = ['dpp', loc, x.toFixed(2), y.toFixed(3), z.toFixed(2), m.yaw.toFixed(2), id, n, ws.map((w) => w.toFixed(2)).join(',')].join(':');
    this.audio.blip(300, 0.06, 'sine', 0.08); this.startSwing(9);
    if (this.role === 'host') this.execCmd(this.user, cmd); else this.doCmd(cmd);
  },

  _dpNear(pose, q) {
    if (!pose) return true;
    return q.loc === 'v' ? pose[0] !== FOOT : (pose[0] === FOOT && Math.hypot(pose[2] - q.x, pose[4] - q.z) < 4.5);
  },

  /** HOST: 'dpp:loc:x:y:z:r:id:n:w1,w2' taruh / 'dpt:id' ambil. */
  dropCmd(sender, cmd) {
    const p = cmd.split(':'), pose = this.poseOf(sender);
    if (p[0] === 'dpp') {
      const loc = p[1] === 'v' ? 'v' : 'w', x = +p[2], y = +p[3], z = +p[4], r = +p[5] || 0, id = p[6], n = Math.max(1, Math.min(99, (+p[7]) | 0));
      const ws = (p[8] || '').split(',').filter(Boolean).map(Number).filter(isFinite);
      const back = (msg) => { this.replyData(sender, { give: [id, n, ws], toast: msg }); return null; };
      const it = ITEM_BY_ID[id];
      if (![x, y, z].every(isFinite) || !it || it.pb) return back('Gagal menaruh barang');
      if (this.drops.length >= MAX_DROPS) return back('Terlalu banyak barang tergeletak di dunia');
      if (!this._dpNear(pose, { loc, x, z })) return back('Terlalu jauh');
      const same = !ws.length && this.drops.find((q) => q.item === id && q.loc === loc && !(q.w && q.w.length) && Math.hypot(q.x - x, q.z - z) < 0.6);
      if (same) same.n = Math.min(99, same.n + n); else this.drops.push({ id: this.dpSeq++, loc, x, y, z, r, item: id, n, w: ws });
      return it.name + (n > 1 ? ' ×' + n : '') + ' ditaruh';
    }
    const i = this.drops.findIndex((d) => d.id === +p[1]); if (i < 0) return 'Barang sudah diambil';
    const q = this.drops[i]; if (!this._dpNear(pose, q)) return 'Terlalu jauh';
    this.drops.splice(i, 1);
    this.replyData(sender, { give: [q.item, q.n, q.w], toast: 'Dapat ' + nm(q.item) + (q.n > 1 ? ' ×' + q.n : '') });
    return null;
  },

  /** Daftar barang yang bisa diambil dekat pemain (taruhan pemain + loot rumah). */
  /** Pohon apel dalam 3,6 m dari pemain (jalan kaki). */
  nearApple() { const m = this.me; return !!(this.life && this.life.treesNear(m.x, m.z, 3.6).some((t) => t.kind === 3)); },
  nearGround() {
    const m = this.me; if (m.mode === SEAT || this.surv.sleeping || (this.ui && this.ui.open)) return null;
    let best = null, bd = 1e9;
    for (const d of this.drops) {
      const dist = d.loc === 'v' ? (m.mode === IN ? Math.hypot(m.x - d.x, m.z - d.z) / 1.0 : 1e9) : (m.mode === FOOT ? Math.hypot(m.x - d.x, m.z - d.z) : 1e9);
      if (dist < (d.loc === 'v' ? PICK_R_VAN : PICK_R) && dist < bd) { bd = dist; best = { kind: 'd', id: d.id, item: d.item, n: d.n }; }
    }
    if (m.mode === FOOT) for (const l of this.lootVis) {
      const dist = Math.hypot(m.x - l.x, m.z - l.z);
      if (dist < PICK_R && dist < bd) { bd = dist; best = { kind: 'h', hid: l.hid, slot: l.slot, item: l.item, n: l.n }; }
    }
    return best;
  },

  groundGet() {
    const g = this.nearGround(), now = performance.now(); if (!g || now - this._gBusy < 950) return; this._gBusy = now;
    const c = this.surv.canBuy(g.item, g.n); if (!c.ok) { this.toast(c.msg); this.audio.warn(); return; }
    this.startSwing(10);   // membungkuk dulu; barang berpindah ke tas saat tangan menyentuhnya
    const cmd = g.kind === 'h' ? 'lt:' + g.hid + ':' + g.slot : 'dpt:' + g.id;
    setTimeout(() => {
      if (g.kind === 'h' && this.role !== 'host') { this.lootKeys = new Set([...this.lootKeys, g.hid + ':' + g.slot]); this.lootVis = this.lootVis.filter((l) => !(l.hid === g.hid && l.slot === g.slot)); }
      if (this.role === 'host') this.execCmd(this.user, cmd); else this.doCmd(cmd);
    }, 400);
  },

  /** Aksi di atas hotbar: Ambil (dekat barang) + Taruh (barang yang dipegang). */
  groundActs() {
    const out = [], g = this.nearGround();
    if (g) out.push({ k: 'gget', t: 'Ambil ' + nm(g.item) + (g.n > 1 ? ' ×' + g.n : ''), ic: 'bag', cls: 'c-hot' });
    if (this.me.mode === FOOT && this.nearApple()) out.push({ k: 'apel', t: 'Petik apel', ic: 'food', cls: 'c-hot' });
    const id = this.surv.held(), it = id ? ITEM_BY_ID[id] : null;
    if (it && !it.pb && this.me.mode !== SEAT) {
      out.push({ k: 'drop1', t: 'Taruh', ic: 'down', cls: 'c-info' });
      const n = this.surv.count(id); if (n > 1) out.push({ k: 'dropall', t: 'Taruh semua ×' + n, ic: 'down', cls: 'c-info' });
    }
    return out;
  },

  /** Loot rumah yang terlihat (belum diambil) di sekitar pemain + respawn loot (host). Dipanggil tiap frame. */
  stepDrops(dt) {
    if (this.role === 'host' && this.lootT.size) {
      const now = Date.now(); let ch = false; for (const [k, t] of this.lootT) if (t <= now) { this.lootT.delete(k); ch = true; }
      if (ch) this.lootKeys = new Set(this.lootT.keys());
    }
    this._hlCd -= dt;
    if (this._hlCd <= 0) {
      this._hlCd = 0.4; const m = this.me, vis = [];
      const px = m.mode === FOOT ? m.x : this.vs.x, pz = m.mode === FOOT ? m.z : this.vs.z;
      for (const h of this.world.housesNear(px, pz, 70)) {
        const loot = houseLoot(h, this.seed), L = this._layoutOf(h);
        loot.forEach((l, i) => {
          if (this.lootKeys.has(h.id + ':' + i)) return;
          const sp = L.spots[l.spot], w = houseWorld(h, sp.x, sp.z, sp.y); vis.push({ hid: h.id, slot: i, item: l.id, n: l.n, x: w.x, y: w.y, z: w.z });
        });
      }
      this.lootVis = vis;
    }
    this.syncDropModels();
  },

  /** Model 3D barang tergeletak (taruhan pemain + loot rumah): satu group per barang + cincin penanda. */
  syncDropModels() {
    if (!this.model || !this.model.body) return;
    const THREE = this.THREE, want = new Map();
    for (const d of this.drops) want.set('d' + d.id, { item: d.item, n: d.n, loc: d.loc, x: d.x, y: d.y, z: d.z, r: d.r });
    for (const l of this.lootVis) want.set('h' + l.hid + ':' + l.slot, { item: l.item, n: l.n, loc: 'w', x: l.x, y: l.y, z: l.z, r: (l.slot * 1.7) % 6.28 });
    for (const [k, o] of this.dpObj) if (!want.has(k)) { if (o.g.parent) o.g.parent.remove(o.g); this.dpObj.delete(k); }
    if (!this._ringG) { this._ringG = new THREE.RingGeometry(0.15, 0.19, 20); this._ringG.rotateX(-Math.PI / 2); this._ringM = new THREE.MeshBasicMaterial({ color: 0xffc247, transparent: true, opacity: 0.7, depthWrite: false }); }
    for (const [k, w] of want) {
      let o = this.dpObj.get(k); const sig = w.item + w.loc + w.x + w.y + w.z;
      if (o && o.sig !== sig) { if (o.g.parent) o.g.parent.remove(o.g); this.dpObj.delete(k); o = null; }
      if (!o) {
        const g = new THREE.Group(), m = this.held3d.make(w.item, 0.22); if (!m) continue;
        m.position.y = 0.11; g.add(m); g.add(new THREE.Mesh(this._ringG, this._ringM));
        o = { g, sig }; this.dpObj.set(k, o);
      }
      const inVan = w.loc === 'v', par = inVan ? this.model.body : this.scene;
      if (o.g.parent !== par) par.add(o.g);
      o.g.scale.setScalar(inVan ? 1 / SCALE : 1); o.g.position.set(w.x, w.y + (inVan ? 0.01 / SCALE : 0.01), w.z); o.g.rotation.y = w.r;
    }
  },

  _layoutOf(h) { return h._lay || (h._lay = houseLayoutCached(h)); },
};

import { houseLayout } from './houses.js';
function houseLayoutCached(h) { return houseLayout(h.w, h.d); }
