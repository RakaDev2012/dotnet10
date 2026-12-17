// fish.js - 46 jenis ikan air tawar dunia nyata + aturan memancing (data & logika murni, tanpa Three.js).
// Tiap ikan: [id, nama, kenyang(+lapar saat matang), kesulitan 0..1, bobot min kg, bobot maks kg, kelangkaan (bobot peluang), warna tubuh, warna sirip/perut]
const D = [
  ['wader', 'Ikan Wader', 8, 0.08, 0.02, 0.08, 14, 0xb9c4c9, 0xe8e2cf], ['bilih', 'Ikan Bilih', 8, 0.09, 0.02, 0.1, 12, 0xcfd6da, 0xf0efe4],
  ['sepat', 'Sepat Siam', 10, 0.1, 0.05, 0.25, 12, 0xb7a35a, 0xe0b85a], ['roach', 'Roach', 8, 0.12, 0.1, 0.5, 10, 0xaab7bd, 0xd94a3a],
  ['bluegill', 'Bluegill', 10, 0.15, 0.1, 0.5, 10, 0x6d8f5a, 0xe8a23a], ['mujair', 'Mujair', 14, 0.15, 0.15, 0.7, 12, 0x6b6a5a, 0xa7a58f],
  ['betok', 'Betok', 12, 0.18, 0.05, 0.3, 10, 0x7a6a3a, 0xc9a85a], ['bream', 'Bream', 14, 0.22, 0.4, 2.0, 9, 0xb7a15a, 0xd9c98a],
  ['nila', 'Ikan Nila', 18, 0.2, 0.3, 1.5, 12, 0x8a8f94, 0xd9707a], ['crappie', 'Crappie', 12, 0.2, 0.2, 0.9, 8, 0xa9b58a, 0x4a5a3a],
  ['mas', 'Ikan Mas', 20, 0.22, 0.4, 3.0, 10, 0xd9a43a, 0xe8c26a], ['chub', 'Chub', 12, 0.22, 0.2, 1.2, 8, 0x8a9a7a, 0xe0a07a],
  ['lele', 'Ikan Lele', 22, 0.25, 0.3, 2.0, 11, 0x4a4540, 0x8a8478], ['tawes', 'Ikan Tawes', 20, 0.28, 0.3, 1.2, 8, 0xc7ccd0, 0xe8a23a],
  ['tench', 'Tench', 18, 0.28, 0.3, 2.0, 7, 0x5a6a3a, 0xc9b86a], ['perch', 'Perch Eropa', 18, 0.3, 0.15, 1.0, 8, 0x7a8a3a, 0xd9501f],
  ['bawal', 'Bawal Tawar', 22, 0.3, 0.3, 1.5, 8, 0xaab4ba, 0xd9d4c0], ['gurame', 'Ikan Gurame', 28, 0.32, 0.6, 4.0, 8, 0x8a7a5a, 0xc9b68a],
  ['grayling', 'Grayling', 14, 0.32, 0.2, 1.0, 6, 0x8a8a9a, 0x7a4a8a], ['belut', 'Belut', 18, 0.35, 0.1, 0.7, 7, 0x6a5a3a, 0xb89a5a],
  ['carp', 'Karper Biasa', 30, 0.4, 1.0, 12, 8, 0x9a8a3a, 0xd9b95a], ['silvercarp', 'Silver Carp', 28, 0.38, 1.0, 10, 6, 0xc3ccd2, 0xe9edf0],
  ['rainbow', 'Trout Pelangi', 24, 0.4, 0.3, 3.0, 8, 0x8aa89a, 0xe0708a], ['gabus', 'Ikan Gabus', 26, 0.4, 0.4, 2.5, 8, 0x4f5a3a, 0xa8a070],
  ['smallmouth', 'Smallmouth Bass', 26, 0.45, 0.4, 3.0, 6, 0x7a7a3a, 0xc9c27a], ['brown', 'Brown Trout', 26, 0.45, 0.4, 5.0, 6, 0x8a7a4a, 0xd9552a],
  ['grasscarp', 'Karper Rumput', 32, 0.45, 2.0, 15, 5, 0x8a9a5a, 0xcfc88a], ['piranha', 'Piranha', 10, 0.45, 0.2, 1.2, 5, 0x7a8a9a, 0xe0502a],
  ['jelawat', 'Ikan Jelawat', 30, 0.46, 0.8, 4.0, 6, 0xb7bcc0, 0xe8d8a8], ['patin', 'Ikan Patin', 30, 0.38, 0.8, 5.0, 7, 0x8a949a, 0xd9dde0],
  ['baung', 'Ikan Baung', 28, 0.42, 0.4, 3.0, 6, 0x7a7468, 0xc9c3b2], ['barbel', 'Barbel', 22, 0.38, 0.5, 4.0, 5, 0x8a7a4a, 0xd9c98a],
  ['largemouth', 'Largemouth Bass', 30, 0.5, 0.6, 6.0, 6, 0x5a7a3a, 0xd9d9a8], ['sidat', 'Sidat', 30, 0.5, 0.4, 3.0, 5, 0x5a5a3a, 0xcfc88a],
  ['walleye', 'Walleye', 32, 0.52, 0.6, 6.0, 5, 0xa8a24a, 0xe0d9a0], ['pike', 'Pike Utara', 34, 0.6, 1.0, 10, 4, 0x5a7a3a, 0xd9d48a],
  ['salmon', 'Salmon Atlantik', 40, 0.55, 2.0, 12, 4, 0xaab8c4, 0xe86a5a], ['chinook', 'Salmon Chinook', 46, 0.62, 4.0, 25, 3, 0x7a8a9a, 0xe0707a],
  ['barramundi', 'Kakap Putih', 42, 0.66, 2.0, 20, 4, 0xb7bcc0, 0xe8e2c0], ['toman', 'Ikan Toman', 44, 0.7, 2.0, 15, 3, 0x4a5a3a, 0xc9b86a],
  ['mahseer', 'Mahseer Emas', 38, 0.72, 2.0, 20, 3, 0xd9a43a, 0xe0572a], ['arwana', 'Arwana Silver', 40, 0.78, 1.0, 6, 2, 0xdfe5e8, 0xe8c24a],
  ['nileperch', 'Nile Perch', 54, 0.8, 5.0, 60, 2, 0x8a8f94, 0xc9ccc0], ['wels', 'Lele Wels', 58, 0.88, 5.0, 80, 1.5, 0x5a5a48, 0xa8a590],
  ['arapaima', 'Arapaima', 60, 0.85, 10, 100, 1.2, 0x5a6a5a, 0xd9503a], ['sturgeon', 'Sturgeon Putih', 62, 0.9, 10, 120, 1, 0x6a6a62, 0xc9c8b8],
  ['patinraksasa', 'Patin Raksasa Mekong', 70, 0.95, 20, 150, 0.8, 0x8a8f98, 0xe6e8ea],
];
export const FISH = D.map((d) => ({ id: d[0], name: d[1], hunger: d[2], diff: d[3], wMin: d[4], wMax: d[5], rarity: d[6], c1: d[7], c2: d[8] }));
export const FISH_BY_ID = Object.fromEntries(FISH.map((f) => [f.id, f]));
const TOTAL = FISH.reduce((a, f) => a + f.rarity, 0);

/** Pilih ikan acak menurut kelangkaan + bobotnya (kg, condong ke ukuran kecil). */
export function rollFish(rnd = Math.random) {
  let r = rnd() * TOTAL, f = FISH[FISH.length - 1];
  for (const x of FISH) { if (r < x.rarity) { f = x; break; } r -= x.rarity; }
  const k = Math.pow(rnd(), 1.8), w = f.wMin + (f.wMax - f.wMin) * k;
  return { id: f.id, w: Math.round(w * 100) / 100 };
}

export const FISH_RULES = {
  WAIT_MIN: 4, WAIT_MAX: 115,        // detik menunggu ikan menyambar (acak, tidak pernah > 2 menit)
  BITE_WINDOW: 4.5,                  // detik tersedia untuk menarik setelah ikan memakan kail
  CAST_RANGE: [3, 15],               // jarak lempar (m)
  COOK_TIME: 20,                     // (cadangan) detik memasak; waktu sebenarnya tergantung bobot -> cookSecs()
  OVEN_SLOTS: 6,
  TAP: 0.1,                          // kemajuan tiap ketukan Tarik
  CATCH_TIME: 40,                    // batas waktu melawan ikan
};

/** Mesin keadaan memancing satu pemain. state: 'idle' | 'waiting' | 'bite' | 'fight'. Murni; waktu lewat update(dt). */
export class Fishing {
  constructor(rnd = Math.random) { this.rnd = rnd; this.events = []; this.reset(); }
  reset() { this.state = 'idle'; this.x = 0; this.z = 0; this.y = 0; this.t = 0; this.wait = 0; this.fish = null; this.p = 0; this.surge = 0; this.age = 0; }
  get casting() { return this.state !== 'idle'; }
  cast(x, z, y) {
    if (this.state !== 'idle') return false;
    this.x = x; this.z = z; this.y = y; this.state = 'waiting'; this.t = 0; this.wait = this._rollWait(); this.fish = null; return true;
  }
  _rollWait() { const R = FISH_RULES; return R.WAIT_MIN + (R.WAIT_MAX - R.WAIT_MIN) * this.rnd(); }
  /** Tombol Tarik: kail kosong -> tarik kembali; ikan makan -> mulai melawan; saat melawan -> ketukan menaikkan progres. Mengembalikan 'empty'|'start'|'tap'|null. */
  reel() {
    if (this.state === 'waiting') { this.reset(); return 'empty'; }
    if (this.state === 'bite') { this.state = 'fight'; this.p = 0.3; this.t = 0; this.surge = 0; return 'start'; }
    if (this.state === 'fight') { this.p += FISH_RULES.TAP; if (this.p >= 1) { this.events.push({ type: 'catch', fish: this.fish }); this.reset(); return 'catch'; } return 'tap'; }
    return null;
  }
  /** Maju waktu. Event: {type:'bite', fish}, {type:'escape'}, {type:'catch', fish}, {type:'lost'} (dikosongkan pemanggil). */
  update(dt) {
    const R = FISH_RULES;
    if (this.state === 'waiting') {
      this.t += dt;
      if (this.t >= this.wait) { const f = rollFish(this.rnd); this.fish = f; this.state = 'bite'; this.t = 0; this.events.push({ type: 'bite', fish: f }); }
    } else if (this.state === 'bite') {
      this.t += dt;
      if (this.t >= R.BITE_WINDOW) { this.events.push({ type: 'escape' }); this.state = 'waiting'; this.t = 0; this.wait = this._rollWait(); this.fish = null; }   // ikan lepas, kail tetap di air
    } else if (this.state === 'fight') {
      this.t += dt; this.age += dt;
      const d = FISH_BY_ID[this.fish.id].diff;
      this.surge = Math.max(0, Math.sin(this.t * (1.6 + d * 1.8)) * (0.35 + 0.4 * d));      // ikan menyentak berkala
      const decay = 0.03 + 0.5 * d, rate = decay * (1 + this.surge);
      this.p -= rate * dt;
      if (this.p >= 1) { this.events.push({ type: 'catch', fish: this.fish }); this.reset(); }
      else if (this.p <= 0 || this.t > R.CATCH_TIME) { this.events.push({ type: 'lost', fish: this.fish }); this.reset(); }
    }
  }
}

/** Lama memasak ikan (detik) menurut bobot: ikan kecil cepat, besar lama (12..60 dtk). Dipakai host (memasak) & UI (estimasi selesai). */
export const cookSecs = (w) => Math.round(Math.min(60, Math.max(12, 10 + 6 * Math.sqrt(Math.max(0, w)))));
