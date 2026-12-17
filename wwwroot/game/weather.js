// weather.js - cuaca acak: cerah, panas, mendung, hujan, salju. Logika murni (tanpa Three.js) agar mudah diuji.
// Host yang menentukan cuaca; klien hanya meniru jenisnya (set) lalu mengikuti transisi halus yang sama.
export const KINDS = ['cerah', 'panas', 'mendung', 'hujan', 'salju'];
export const LABEL = { cerah: 'Cerah', panas: 'Panas', mendung: 'Mendung', hujan: 'Hujan', salju: 'Salju' };
export const ICON = { cerah: '☀️', panas: '🔥', mendung: '☁️', hujan: '🌧️', salju: '❄️' };
/** Durasi acak tiap cuaca (detik nyata): [min, maks]. */
export const DURATION = { cerah: [90, 240], panas: [60, 150], mendung: [45, 120], hujan: [60, 200], salju: [100, 320] };
/** Cuaca berikutnya: peluang berurutan; hujan selalu didahului mendung. */
const NEXT = { cerah: [['panas', 0.4], ['mendung', 0.6]], panas: [['cerah', 0.5], ['mendung', 0.5]], mendung: [['hujan', 0.4], ['salju', 0.2], ['cerah', 0.4]], hujan: [['mendung', 0.55], ['cerah', 0.45]], salju: [['mendung', 0.55], ['cerah', 0.45]] };
/** Target tingkat tiap kind: awan (0..1), hujan (0..1), panas (0..1). */
const TARGET = { cerah: [0.1, 0, 0], panas: [0, 0, 1], mendung: [0.85, 0, 0], hujan: [1, 1, 0], salju: [0.9, 0, 0] };
const EASE = 1 / 10;          // transisi ±10 detik
/** Salju: tutupan tanah naik ±30 dtk saat turun salju, mencair ±150 dtk setelahnya. */
export const SNOW_UP = 1 / 30, SNOW_DOWN = 1 / 150;
export const WET_UP = 1 / 35, WET_DOWN = 1 / 80;   // jalan basah dalam ±35 dtk, kering dalam ±80 dtk

export class Weather {
  constructor(rnd = Math.random, kind) {
    this.rnd = rnd;
    this.kind = kind || KINDS[Math.floor(rnd() * 4)];   // salju tidak muncul sebagai cuaca awal
    this.timer = this.dur(this.kind);
    const t = TARGET[this.kind];
    this.cloud = t[0]; this.rain = t[1]; this.heat = t[2];   // tingkat saat ini (halus)
    this.wet = this.kind === 'hujan' ? 0.6 : 0;               // kebasahan permukaan 0..1
    this.snow = this.kind === 'salju' ? 1 : 0;                // intensitas salju turun 0..1 (halus)
    this.cover = this.kind === 'salju' ? 1 : 0;               // tutupan salju di tanah 0..1 (dunia memutih)
  }
  dur(k) { const d = DURATION[k]; return d[0] + this.rnd() * (d[1] - d[0]); }
  next(from) { let r = this.rnd(), a = NEXT[from]; for (const [k, p] of a) { if (r < p) return k; r -= p; } return a[a.length - 1][0]; }
  /** Paksa jenis cuaca (klien / uji). */
  set(kind) { if (KINDS.includes(kind) && kind !== this.kind) { this.kind = kind; this.timer = this.dur(kind); } }
  get snowing() { return this.snow > 0.15; }
  get raining() { return this.rain > 0.15; }
  /** isAuthority=false: klien tidak mengganti cuaca sendiri (menunggu dari host). */
  update(dt, isAuthority = true) {
    if (isAuthority) { this.timer -= dt; if (this.timer <= 0) { this.kind = this.next(this.kind); this.timer = this.dur(this.kind); } }
    const t = TARGET[this.kind], k = Math.min(1, dt * EASE);
    this.cloud += (t[0] - this.cloud) * k; this.rain += (t[1] - this.rain) * k; this.heat += (t[2] - this.heat) * k;
    this.snow += ((this.kind === 'salju' ? 1 : 0) - this.snow) * k;
    if (this.kind === 'salju') this.cover = Math.min(1, this.cover + SNOW_UP * this.snow * dt); else this.cover = Math.max(0, this.cover - SNOW_DOWN * dt);
    if (this.cover > 0.2) this.wet = Math.max(0, this.wet - WET_DOWN * 3 * dt);
    if (this.rain > 0.3) this.wet = Math.min(1, this.wet + WET_UP * this.rain * dt); else this.wet = Math.max(0, this.wet - WET_DOWN * dt);
  }
}

/** Pengali daya cengkeram ban: jalan basah licin (tanpa atap) sampai 45% lebih rendah. */
export const wetGrip = (wet) => 1 - 0.45 * Math.max(0, Math.min(1, wet));
/** Salju menutupi jalan: agak licin (sampai 30% lebih rendah, tidak seekstrem es). */
export const snowGrip = (cover) => 1 - 0.3 * Math.max(0, Math.min(1, cover));
/** Daya panel surya turun karena salju: langit tertutup + panel tertimbun (sampai ±85% lebih kecil). */
export const snowSolar = (fall, cover) => (1 - 0.4 * Math.max(0, Math.min(1, fall))) * (1 - 0.6 * Math.max(0, Math.min(1, cover)));

/** Suhu udara (°C) seperti dunia nyata tropis: siklus harian (terendah ±05:00, tertinggi ±14:00) + cuaca + naik-turun alami lambat + ketinggian.
 *  hour: jam game 0..24; w: {heat,cloud,rain} (0..1, sudah halus); alt: ketinggian (m); sec: detik nyata (untuk fluktuasi). */
export function temperature(hour, w, alt = 0, sec = 0) {
  const h = ((hour % 24) + 24) % 24;
  let f;
  if (h >= 5 && h < 14) f = (1 - Math.cos(Math.PI * (h - 5) / 9)) / 2;
  else f = (1 + Math.cos(Math.PI * (h >= 14 ? h - 14 : h + 10) / 15)) / 2;
  let t = 22.5 + 9 * f;
  if (w) t += 6 * (w.heat || 0) - 3.5 * (w.cloud || 0) - 2.5 * (w.rain || 0) - 12 * (w.cover || 0);
  t += 1.1 * Math.sin(sec / 137) + 0.6 * Math.sin(sec / 53 + 1.3) + 0.25 * Math.sin(sec / 17 + 4);   // naik-turun alami
  t -= 0.0065 * Math.max(0, alt);                                                                     // makin tinggi makin dingin
  return t;
}
/** Pengali laju haus menurut suhu: 24°C = 1x, 37°C ≈ 2.2x, di bawah 15°C = 0.5x. */
export const thirstMul = (t) => Math.max(0.5, 1 + (t - 24) * 0.09);
