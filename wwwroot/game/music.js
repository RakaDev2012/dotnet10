// music.js - pemutar musik HP: daftar lagu dari server (api/music) dan pemutaran streaming. Tanpa DOM selain elemen Audio.
const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
export const fmtTime = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export { fmtSize };

export class MusicPlayer {
  /** token: () => token sesi pemain (dipakai di header dan di URL stream karena <audio> tidak bisa kirim header). */
  constructor(token) {
    this.token = token; this.list = []; this.cur = -1; this.state = 'idle'; this.error = '';   // idle | loading | ready | error
    this.audio = new Audio(); this.audio.volume = 1; this.audio.preload = 'none';   // keluaran HP selalu 100%
     this.audio.setAttribute('playsinline', '');
    this.audio.addEventListener('ended', () => this.next(true));
    this.audio.addEventListener('error', () => { if (this.cur >= 0 && this.audio.src) this.error = 'Lagu tidak bisa diputar.'; });
    this.rev = 0;   // naik tiap daftar/pemutaran berubah (UI membandingkan ini)
  }

  get playing() { return !!this.audio.src && !this.audio.paused && !this.audio.ended; }
  get track() { return this.list[this.cur] || null; }
  get time() { return this.audio.currentTime || 0; }
  get duration() { return isFinite(this.audio.duration) ? this.audio.duration : 0; }

  async load() {
    this.state = 'loading'; this.rev++;
    try {
      const r = await fetch('api/music', { headers: { Authorization: 'Bearer ' + this.token() } });
      if (!r.ok) throw new Error('http ' + r.status);
      const id = this.track && this.track.id, d = await r.json();   // id lagu yang sedang dipilih (sebelum daftar diganti)
      this.list = Array.isArray(d) ? d : [];
      if (id) this.cur = this.list.findIndex((t) => t.id === id);   // dihapus admin -> -1 -> berhenti
      if (this.cur < 0 && this.audio.src) this.stop();
      this.state = 'ready'; this.error = '';
    } catch (_) { this.state = 'error'; this.error = 'Gagal memuat daftar musik.'; }
    this.rev++;
  }

  play(i) {
    const t = this.list[i]; if (!t) return;
    this.cur = i; this.error = '';
    this.audio.src = 'api/music/' + encodeURIComponent(t.id) + '/stream?t=' + encodeURIComponent(this.token());
    this.audio.play().catch(() => { this.error = 'Lagu tidak bisa diputar.'; this.rev++; });
    this.rev++;
  }
  toggle() {
    if (!this.audio.src) { if (this.list.length) this.play(Math.max(0, this.cur)); return; }
    if (this.audio.paused) this.audio.play().catch(() => {}); else this.audio.pause();
    this.rev++;
  }
  pause() { if (!this.audio.paused) { this.audio.pause(); this.rev++; } }
  next(auto) { if (!this.list.length) return; this.play((this.cur + 1) % this.list.length); }   // ulang semua daftar
  prev() { if (!this.list.length) return; if (this.time > 3) { this.audio.currentTime = 0; return; } this.play((this.cur - 1 + this.list.length) % this.list.length); }
  seek(f) { if (this.duration) this.audio.currentTime = Math.max(0, Math.min(1, f)) * this.duration; }
  stop() { this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); this.cur = -1; this.rev++; }
}
