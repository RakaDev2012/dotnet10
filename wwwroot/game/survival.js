// survival.js - lapar, haus (bergantung suhu), energi, darah, inventori, tidur, jam dalam game.
import { ITEM_BY_ID, START_INV } from './items.js';

import { thirstMul } from './weather.js';

export class Survival {
  constructor() {
    this.hunger = 80;       // 100 = kenyang, 0 = lapar sekali
    this.energy = 90;       // 100 = segar, 0 = mengantuk berat
    this.inv = Object.assign({}, START_INV);   // {idItem: jumlah}
    this.slots = [null, null, null, null]; this.sel = -1; this.tb = { korek_listrik: 100, pistol_laser: 100, pistol_air: 100 }; this.pbE = []; this.fishW = {};   // pistol_air: % tangki (100% = 4000 ml)
    this.sleeping = false;
    this.time = 8.0;        // jam dalam game (0-24); 1 menit game = 1 detik nyata
    this.busy = 0;
    this.busyType = null;
    this.odometer = 0;      // km
    this.solo = true;       // true bila tidak ada pemain lain (tidur boleh melompati waktu)
    this.thirst = 85;       // 100 = tidak haus, 0 = haus sekali (berkurang lebih cepat saat suhu naik)
    this.temp = 27;         // suhu udara saat ini (°C), diisi game
    this.blood = 100;       // darah: turun bila lapar/haus habis; pulih saat kenyang & tidak haus (>50). 0 = mati
    this.dead = false; this.hitAt = 0;   // hitAt: waktu cedera terakhir dari serangan/tabrakan/api (menentukan pingsan vs mati)
    this.poison = 0;
    this.bodyT = 36.6;      // suhu tubuh (°C): turun bila terlalu dingin; < 34 = hipotermia (-16 darah/dtk)
    this.events = [];       // 'sick' | 'recovered' | 'dead' (dibaca & dikosongkan oleh game)
  }

  /** Aturan darah (persen per detik). env = {temp}. */
  vitals(dt, env = {}) {
    let db = 0;
    if (this.hunger <= 0) db -= 8;
    if (this.thirst <= 0) db -= 8;
    if (this.poison > 0) { db -= 4; this.poison = Math.max(0, this.poison - dt); }   // daging mentah: -4 darah/dtk selama 4 dtk
    if (env.burn) db -= 16;
    // suhu tubuh: lingkungan efektif (env.amb) < 18°C mendinginkan; >= 20°C menghangatkan kembali (api unggun / pemanas lebih cepat)
    { const amb = typeof env.amb === 'number' ? env.amb : 25, T = this.bodyT;
      if (amb < 18) this.bodyT = Math.max(28, T - (18 - amb) * 0.012 * dt); else if (T < 36.6 && amb >= 20) this.bodyT = Math.min(36.6, T + (0.12 + (env.warm ? 0.25 : 0)) * dt);
      if (this.bodyT < 34) db -= 16; }                                                             // terbakar: -16 darah/dtk
    if (db === 0 && this.blood < 100 && this.hunger > 0) {                              // regen +4/dtk sampai penuh, tiap 4 darah memakan 1 lapar
      const gain = Math.min(4 * dt, 100 - this.blood, this.hunger * 4);
      this.blood += gain; this.hunger = Math.max(0, this.hunger - gain / 4); db = 0;
    }
    this.blood = Math.max(0, Math.min(100, this.blood + db * dt));
    if (this.blood <= 0 && !this.dead) { this.dead = true; this.events.push(Date.now() - this.hitAt < 8000 ? 'dead' : 'faint'); }
  }

  /** Bangkit setelah mati: pulih sebagian, tas tetap. */
  respawn() {
    this.dead = false; this.poison = 0; this.bodyT = 36.6; this.sleeping = false; this.busy = 0; this.busyType = null;
    this.blood = 40; this.hunger = Math.max(this.hunger, 50); this.thirst = Math.max(this.thirst, 50); this.energy = Math.max(this.energy, 60);
  }

  /** Pengali kecepatan maksimum akibat lapar/lelah. */
  get speedScale() {
    let s = 1;
    if (this.blood < 25) s = Math.min(s, 0.45 + 0.55 * (this.blood / 25));   // sekarat: jalan melambat
    if (this.thirst <= 0) s = Math.min(s, 0.6); else if (this.thirst < 15) s = Math.min(s, 0.85);
    if (this.hunger <= 0) s = Math.min(s, 0.55); else if (this.hunger < 15) s = Math.min(s, 0.85);
    if (this.energy <= 0) s = Math.min(s, 0.6); else if (this.energy < 15) s = Math.min(s, 0.85);
    return s;
  }

  /** 0..1, makin besar makin mengantuk (untuk efek layar). */
  get drowsy() { return this.energy < 25 ? (25 - this.energy) / 25 : 0; }

  /** 0..1 seberapa sekarat (darah < 25). */
  get dying() { return this.dead ? 0 : this.blood < 25 ? (25 - this.blood) / 25 : 0; }

  get isNight() { return this.time < 5.5 || this.time > 19.5; }

  /** speed dalam m/s. Mengembalikan 'wake' bila bangun otomatis, 'ate'/'coffee' setelah selesai makan/minum. */
  update(dt, speed, env) {
    let result = null;
    if (this.dead) return result;
    if (env && typeof env.temp === 'number') this.temp = env.temp;
    this.vitals(dt, env);
    if (this.dead) return result;
    if (this.sleeping) {
      this.energy = Math.min(100, this.energy + 4 * dt);
      this.hunger = Math.max(0, this.hunger - 0.12 * dt);
      this.thirst = Math.max(0, this.thirst - (1.8 / 60) * 0.5 * thirstMul(this.temp) * dt);
      this.time = (this.time + (this.skipRate || 1 / 60) * dt) % 24;   // skipRate (jam/dtk) diatur game saat semua pemain tidur
      if (this.energy >= 100) { this.sleeping = false; result = 'wake'; }
      return result;
    }
    const moving = speed > 2;
    this.time = (this.time + dt / 60) % 24;
    this.hunger = Math.max(0, this.hunger - ((moving ? 2.2 : 1.1) / 60) * dt * (env && env.hot ? 1.25 : 1));
    this.thirst = Math.max(0, this.thirst - ((moving ? 2.7 : 1.8) / 60) * thirstMul(this.temp) * dt);   // haus: makin cepat saat suhu naik
    let drain = (moving ? 1.9 : 0.6) / 60;
    if (this.isNight) drain *= 1.4;
    if (this.hunger <= 0) drain *= 1.8;
    this.energy = Math.max(0, this.energy - drain * dt);
    this.odometer += (speed * dt) / 1000;

    if (this.busy > 0) {
      this.busy -= dt;
      if (this.busy <= 0) {
        if (this.busyType === 'med') { const it = ITEM_BY_ID[this.busyItem]; if (it) this.blood = Math.min(100, this.blood + it.heal); result = 'med'; } else if (this.busyType === 'eat') { const it = ITEM_BY_ID[this.busyItem]; if (it) { this.hunger = Math.min(100, this.hunger + it.hunger); this.energy = Math.min(100, this.energy + it.energy); this.thirst = Math.min(100, this.thirst + (it.thirst || 0)); if (it.rawMeat || it.rawFood) { this.poison = 4; result = 'poison'; } } if (!result) result = 'ate'; }
        this.busyType = null;
      }
    }
    return result;
  }

  count(id) { return this.inv[id] || 0; }

  // ---- 4 slot cepat (hotbar): setiap slot menunjuk id barang di tas; sel = slot yang sedang dipegang (-1 = tangan kosong)
  /** Taruh barang `id` di slot i (bila sudah ada di slot lain, keduanya bertukar). id=null mengosongkan slot. */
  setSlot(i, id) {
    if (i < 0 || i > 3) return false;
    if (id == null) { this.slots[i] = null; return true; }
    if (this.count(id) < 1) return false;
    const j = this.slots.indexOf(id);
    if (j >= 0 && j !== i) this.slots[j] = this.slots[i];
    this.slots[i] = id; return true;
  }
  /** Id barang yang dipegang (null bila tangan kosong / barang habis). Membersihkan slot yang barangnya sudah habis. */
  held() {
    for (let i = 0; i < 4; i++) if (this.slots[i] && this.count(this.slots[i]) < 1) this.slots[i] = null;
    const id = this.sel >= 0 ? this.slots[this.sel] : null;
    if (!id && this.sel >= 0) this.sel = -1;
    return id || null;
  }
  select(i) { this.sel = this.sel === i || !this.slots[i] ? -1 : i; }
  get itemTotal() { let n = 0; for (const k in this.inv) n += this.inv[k]; return n; }
  /** Barang yang didapat masuk 4 slot cepat dulu (bila belum ada di slot); slot penuh baru hanya masuk tas. */
  add(id, n = 1) {
    this.inv[id] = (this.inv[id] || 0) + n;
    if (!this.slots.includes(id)) { for (let i = 0; i < 4; i++) if (!this.slots[i] || this.count(this.slots[i]) < 1) { this.slots[i] = id; break; } }
  }
  take(id, n = 1) { if (this.count(id) < n) return false; this.inv[id] -= n; if (this.inv[id] <= 0) delete this.inv[id]; return true; }

  /** Boleh dibeli? (sebelum membayar). Mengembalikan {ok,msg}. */
  canBuy(id, n = 1) {
    const it = ITEM_BY_ID[id]; if (!it) return { ok: false, msg: 'Barang tidak ada' };
    if (it.rod && this.count(id) >= 1) return { ok: false, msg: 'Kamu sudah punya pancing' };
    if (it.tool && this.count(id) >= 1) return { ok: false, msg: 'Kamu sudah punya ' + it.name.toLowerCase() };
    if (it.phone && this.count(id) >= 1) return { ok: false, msg: 'Kamu sudah punya handphone' };
    if (this.itemTotal + n > 99) return { ok: false, msg: 'Tas penuh (maks 99 barang)' };
    return { ok: true, msg: '' };
  }
  /** Masukkan barang yang sudah dibayar (atau hasil loot) ke tas. Mengembalikan {ok,msg}. */
  buy(id, n = 1) {
    const c = this.canBuy(id, n); if (!c.ok) return c;
    const it = ITEM_BY_ID[id];
    this.add(id, n);
    return { ok: true, msg: 'Ambil ' + it.name + (n > 1 ? ' x' + n : '') };
  }

  /** Makan/minum satu item dari tas. */
  use(id, speed) {
    const it = ITEM_BY_ID[id];
    if (!it || (it.special && !it.rawFood)) return { ok: false, msg: 'Tidak bisa dimakan' };
    if (this.sleeping) return { ok: false, msg: 'Sedang tidur' };
    if (this.busy > 0) return { ok: false, msg: 'Tunggu sebentar...' };
        if (this.count(id) < 1) return { ok: false, msg: 'Tidak punya ' + it.name };
    if (it.heal) {
      if (this.blood >= 100) return { ok: false, msg: 'Darah sudah penuh' };
      this.take(id); this.busy = 1.4; this.busyType = 'med'; this.busyItem = id;
      return { ok: true, msg: it.name + ' (+' + it.heal + ' darah)' };
    }
    if (it.fish) this.fishTake(it.fish, 0); else this.take(id);
    this.busy = 1.4; this.busyType = 'eat'; this.busyItem = id;
    return { ok: true, msg: it.name + ' (' + (it.hunger ? '+' + it.hunger + ' kenyang' : '') + (it.thirst ? (it.hunger ? ', ' : '') + '+' + it.thirst + ' haus' : '') + (it.energy ? ', +' + it.energy + ' energi' : '') + ')' };
  }

  startSleep(speed, engineOn) {
    if (this.sleeping) return { ok: false, msg: 'Sudah tidur' };
    if (speed > 0.5) return { ok: false, msg: 'Berhenti total dulu untuk tidur' };
    if (this.energy >= 100) return { ok: false, msg: 'Energi masih penuh, belum bisa tidur' };
    this.sleeping = true;
    return { ok: true, msg: 'Tidur... Zzz' };
  }

  wake() {
    if (!this.sleeping) return false;
    this.sleeping = false;
    return true;
  }

  /** Muatan (%) powerbank yang dibawa: tumpukan; powerbank baru dari toko berisi 20%. */
  pbTop() { return this.pbE.length ? this.pbE[this.pbE.length - 1] : 20; }
  pbPop() { return this.pbE.length ? this.pbE.pop() : 20; }
  pbPush(e) { this.pbE.push(Math.max(0, Math.min(100, +e || 0))); if (this.pbE.length > 99) this.pbE.shift(); }

  /** Bobot (kg) tiap ikan mentah di tas, sejajar dengan jumlahnya (inv['ikan_x']). Bila jumlah turun (dimakan) bobot terlama dipangkas. */
  fishList(fid) {
    const key = 'ikan_' + fid, n = this.inv[key] || 0; let a = this.fishW[fid] || [];
    if (a.length > n) a = a.slice(a.length - n); while (a.length < n) a.unshift(0.5);
    this.fishW[fid] = a; if (!n) delete this.fishW[fid]; return a;
  }
  fishAdd(fid, w) { const a = this.fishList(fid).slice(); a.push(Math.max(0.01, Math.min(200, +w || 0.5))); this.add('ikan_' + fid); this.fishW[fid] = a; }
  /** Ambil ikan mentah ke-idx dari tas; mengembalikan bobotnya (atau null). */
  fishTake(fid, idx) { const a = this.fishList(fid).slice(); if (idx < 0 || idx >= a.length) return null; const w = a.splice(idx, 1)[0]; this.take('ikan_' + fid); this.fishW[fid] = a; if (!a.length) delete this.fishW[fid]; return w; }

  toSave() {
    return {
      fw: this.fishW,
      pbE: this.pbE.map((x) => +x.toFixed(1)),
      hunger: +this.hunger.toFixed(1), energy: +this.energy.toFixed(1), thirst: +this.thirst.toFixed(1), blood: +this.blood.toFixed(1),
      tb: { korek_listrik: +this.tb.korek_listrik.toFixed(1), pistol_laser: +this.tb.pistol_laser.toFixed(1), pistol_air: +this.tb.pistol_air.toFixed(1) }, sk: 1, sk2: 1,
      inv: this.inv, slots: this.slots, time: +this.time.toFixed(2), odo: +this.odometer.toFixed(2),
    };
  }

  fromSave(s) {
    if (!s) return;
    const n = (v, d, lo, hi) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
    this.hunger = n(s.hunger, this.hunger, 0, 100);
    this.energy = n(s.energy, this.energy, 0, 100);
    this.thirst = n(s.thirst, 85, 0, 100); this.blood = n(s.blood, 100, 1, 100);   // darah dimuat minimal 1 agar tidak mati sejak masuk
    if (s.inv && typeof s.inv === 'object') { this.inv = {}; for (const k in s.inv) if (ITEM_BY_ID[k]) { const c = Math.round(n(s.inv[k], 0, 0, 99)); if (c > 0) this.inv[k] = c; } }
    if (Array.isArray(s.slots)) this.slots = [0, 1, 2, 3].map((i) => (typeof s.slots[i] === 'string' && this.inv[s.slots[i]] ? s.slots[i] : null));
    if (s.tb && typeof s.tb === 'object') for (const k in this.tb) this.tb[k] = n(s.tb[k], 100, 0, 100);
    if (!s.sk) { for (const k of ['kapak', 'korek_listrik', 'pistol_laser']) if (!this.inv[k]) this.inv[k] = 1; }
    if (!s.sk2) { if (!this.inv.pistol_air) this.inv.pistol_air = 1; this.tb.pistol_air = 100; }   // pistol air: starter kit baru, pemain lama menerimanya sekali   // pemain lama menerima perkakas starter kit sekali
    if (!this.inv.hp) this.inv.hp = 1;   // semua pemain (termasuk save lama) punya HP sejak awal
    this.time = n(s.time, this.time, 0, 24) % 24;
    this.odometer = n(s.odo, 0, 0, 1e6);
    if (s.fw && typeof s.fw === 'object') { this.fishW = {}; for (const k in s.fw) if (Array.isArray(s.fw[k]) && this.inv['ikan_' + k]) this.fishW[k] = s.fw[k].slice(0, 99).map((x) => n(x, 0.5, 0.01, 200)); }
    if (Array.isArray(s.pbE))this.pbE = s.pbE.slice(0, 99).map((x) => n(x, 0, 0, 100));
  }
}
