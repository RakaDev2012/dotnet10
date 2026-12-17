// audio.js - suara sintetis WebAudio (tanpa file), dibuat natural: lapisan harmonik bergetar halus, derau berwarna (pink), envelope alami,
// variasi nada/volume acak tiap bunyi, gema ruang kecil (reverb), kompresor agar tidak pecah.
// Lapisan terus-menerus: mesin, ban/jalan, selip, angin, hujan, sungai, pemanas, winch.  Efek sesaat: langkah, pintu, kapak, laser, korek, api, makan/minum, luka,
// tabrakan, suara hewan (ayam, sapi, serigala, domba, kambing, burung, ikan), detak jantung, UI.
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

export class GameAudio {
  constructor() { this.ctx = null; this.muted = false; this.ok = false; this.duck = 1; this.k = 1; this._ambT = 0; this._fireT = 0; this._dropT = 0; this._stepT = 0; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.6 * this.duck;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.master.connect(comp); comp.connect(c.destination);
      this.bus = c.createGain(); this.bus.connect(this.master);
      // reverb: impuls derau meluruh (ruang kecil / hutan)
      const ir = c.createBuffer(2, Math.floor(c.sampleRate * 1.3), c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6); }
      this.rev = c.createConvolver(); this.rev.buffer = ir; this.revG = c.createGain(); this.revG.gain.value = 0.2; this.rev.connect(this.revG); this.revG.connect(this.master);
      // derau putih & pink
      const len = c.sampleRate * 3; this.noiseBuf = c.createBuffer(1, len, c.sampleRate); const w = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;
      this.pinkBuf = c.createBuffer(1, len, c.sampleRate); { const d = this.pinkBuf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0; for (let i = 0; i < len; i++) { const x = Math.random() * 2 - 1; b0 = 0.99886 * b0 + x * 0.0555179; b1 = 0.99332 * b1 + x * 0.0750759; b2 = 0.969 * b2 + x * 0.153852; b3 = 0.8665 * b3 + x * 0.3104856; b4 = 0.55 * b4 + x * 0.5329522; b5 = -0.7616 * b5 - x * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11; b6 = x * 0.115926; } }
      const loopNoise = (buf, type, f, q, out) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(out || this.bus); s.start(0, Math.random() * 2); return { s, f: fl, g }; };
      // mesin: 3 lapisan harmonik (sub, dasar, oktaf) + derau intake; getaran frekuensi halus agar tidak 'robot'
      this.eng = { o1: c.createOscillator(), o2: c.createOscillator(), o3: c.createOscillator(), lfo: c.createOscillator(), lg: c.createGain(), f: c.createBiquadFilter(), g: c.createGain() };
      const E = this.eng; E.o1.type = 'sawtooth'; E.o2.type = 'triangle'; E.o3.type = 'sawtooth'; E.lfo.type = 'sine'; E.lfo.frequency.value = 7.3; E.lg.gain.value = 1.2;
      E.f.type = 'lowpass'; E.f.frequency.value = 500; E.f.Q.value = 0.9; E.g.gain.value = 0;
      for (const o of [E.o1, E.o2, E.o3]) { E.lfo.connect(E.lg); E.lg.connect(o.detune); o.connect(E.f); o.start(); } E.lfo.start(); E.f.connect(E.g); E.g.connect(this.bus); E.g.connect(this.rev);
      this.intake = loopNoise(this.pinkBuf, 'bandpass', 700, 0.8);
      this.road = loopNoise(this.pinkBuf, 'bandpass', 380, 0.5);      // ban di jalan
      this.skid = loopNoise(this.noiseBuf, 'bandpass', 1500, 4);      // ban berdecit
      this.wind = loopNoise(this.pinkBuf, 'lowpass', 500, 0.4);
      this.rain = loopNoise(this.noiseBuf, 'highpass', 1800, 0.5);
      this.rainLo = loopNoise(this.pinkBuf, 'lowpass', 500, 0.3);
      this.river = loopNoise(this.pinkBuf, 'bandpass', 900, 0.7);
      this.hum = { o: c.createOscillator(), f: c.createBiquadFilter(), g: c.createGain() }; this.hum.o.type = 'sawtooth'; this.hum.o.frequency.value = 50; this.hum.f.type = 'lowpass'; this.hum.f.frequency.value = 200; this.hum.g.gain.value = 0; this.hum.o.connect(this.hum.f); this.hum.f.connect(this.hum.g); this.hum.g.connect(this.bus); this.hum.o.start();
      this.fan = loopNoise(this.pinkBuf, 'bandpass', 1100, 0.6);
      this.wo = c.createOscillator(); this.wo.type = 'sawtooth'; this.wo.frequency.value = 90; this.wf = c.createBiquadFilter(); this.wf.type = 'lowpass'; this.wf.frequency.value = 800; this.wg = c.createGain(); this.wg.gain.value = 0; this.wo.connect(this.wf); this.wf.connect(this.wg); this.wg.connect(this.bus); this.wo.start();
      this.ok = true;
    } catch (e) { this.ok = false; }
  }

  setDuck(d) { if (d === this.duck) return; this.duck = d; if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.6 * d, this.ctx.currentTime, 0.15); }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.6 * this.duck, this.ctx.currentTime, 0.05); }

  // ---------------------------------------------------------------- pembangun bunyi
  /** Semburan derau berfilter dengan envelope (attack, decay). */
  noise(dur, type, f0, f1, q, vol, att = 0.005, rev = 0, buf = null) {
    vol *= this.k; if (!this.ok || vol < 0.0004) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf || this.noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.bus); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r); r.connect(this.rev); }
    s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
  }
  /** Nada dengan envelope; slide = target frekuensi akhir; vib = [kecepatan Hz, kedalaman Hz]; formant = pusat bandpass. */
  tone(f, dur, type = 'sine', vol = 0.1, o = {}) {
    vol *= this.k; if (!this.ok || vol < 0.0004) return; const c = this.ctx, t = c.currentTime + (o.delay || 0), os = c.createOscillator(), g = c.createGain(); let out = g;
    os.type = type; os.frequency.setValueAtTime(f, t); if (o.slide) os.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t + dur);
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + dur + 0.05); }
    const a = o.att == null ? 0.01 : o.att; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + Math.max(a, dur * (o.hold || 0))); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (o.formant) { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = o.formant; bp.Q.value = o.q || 2; os.connect(bp); bp.connect(g); } else os.connect(g);
    g.connect(this.bus); if (o.rev) { const r = c.createGain(); r.gain.value = o.rev; g.connect(r); r.connect(this.rev); }
    os.start(t); os.stop(t + dur + 0.05);
  }
  blip(freq, dur = 0.08, type = 'square', vol = 0.12, slide = 0) { this.tone(freq, dur, type === 'square' ? 'triangle' : type, vol * 0.8, { slide: slide ? Math.max(30, freq + slide) : 0, att: 0.004 }); }

  // ---------------------------------------------------------------- lapisan terus-menerus
  /** Mesin + ban + winch tiap frame. v = kendaraan; thr 0..1 (rpm normal); */
  update(v, thr, winchPull, sleeping, extra = {}) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, on = v.engineOn && !sleeping, E = this.eng, rpm = v.rpm || 900, f = 24 + (rpm / 6500) * 92, tm = 0.06;
    E.o1.frequency.setTargetAtTime(f, t, tm); E.o2.frequency.setTargetAtTime(f * 0.5, t, tm); E.o3.frequency.setTargetAtTime(f * 2.01, t, tm);
    E.f.frequency.setTargetAtTime(230 + rpm * 0.32 + thr * 360, t, 0.07);
    const inVan = !!extra.inVan, att = inVan ? 0.55 : 1;
    E.g.gain.setTargetAtTime(on ? (0.07 + thr * 0.09 + (rpm / 6500) * 0.05) * att : 0, t, 0.12);
    this.intake.f.frequency.setTargetAtTime(500 + rpm * 0.25, t, 0.1); this.intake.g.gain.setTargetAtTime(on ? (0.02 + thr * 0.05) * att : 0, t, 0.1);
    const sp = Math.abs(v.v), rough = v.surface && v.surface.type !== 'road' ? 1.5 : 1, wet = v.surface && v.surface.type === 'mud' ? 1.3 : 1;
    this.road.f.frequency.setTargetAtTime(200 + sp * 24, t, 0.12); this.road.g.gain.setTargetAtTime(Math.min(0.2, (sp / 38) * 0.15 * rough * wet) * att, t, 0.12);
    const slip = Math.max(0, (v.slip || 0) - 0.16) * 1.8 + (v.wheelSpin > 0.25 ? 0.18 : 0), sk = Math.min(0.12, slip * 0.14) * (sp > 3 ? 1 : 0.3);
    this.skid.g.gain.setTargetAtTime(sk * att, t, 0.06); this.skid.f.frequency.setTargetAtTime(1100 + sp * 22, t, 0.1);
    this.wg.gain.setTargetAtTime(winchPull ? 0.07 : 0, t, 0.08); this.wo.frequency.setTargetAtTime(winchPull ? 95 + Math.sin(t * 9) * 8 : 80, t, 0.05);
    const hp = v.heater && v.heatKW > 0.05 ? 1 : 0; this.hum.g.gain.setTargetAtTime(hp * (inVan ? 0.018 : 0.006), t, 0.3); this.fan.g.gain.setTargetAtTime(hp * (inVan ? 0.016 : 0.004) * (0.6 + v.heatKW / 8), t, 0.3);
  }

  /** Suara lingkungan tiap frame. e = {dt, night, inVan, sheltered, wind, rain, nearWater 0..1, fireDist, speedFoot} */
  world(e) {
    if (!this.ok) return; const t = this.ctx.currentTime, sh = e.sheltered || e.inVan ? 0.35 : 1;
    this.wind.g.gain.setTargetAtTime((0.025 + (e.wind || 0.3) * 0.05 + Math.max(0, Math.sin(t * 0.21) * Math.sin(t * 0.37)) * 0.03) * sh, t, 0.8); this.wind.f.frequency.setTargetAtTime(380 + Math.sin(t * 0.3) * 160, t, 0.5);
    const r = e.rain || 0; this.rain.g.gain.setTargetAtTime(r * (e.sheltered ? 0.05 : 0.1) * (e.inVan ? 0.7 : 1), t, 0.4); this.rain.f.frequency.setTargetAtTime(e.sheltered ? 1000 : 1900, t, 0.3); this.rainLo.g.gain.setTargetAtTime(r * (e.sheltered ? 0.12 : 0.07), t, 0.4);
    this.river.g.gain.setTargetAtTime((e.nearWater || 0) * 0.075 * sh, t, 0.4); this.river.f.frequency.setTargetAtTime(750 + Math.sin(t * 0.9) * 200, t, 0.2);
    const dt = e.dt || 0.016;
    if (r > 0.15) { this._dropT -= dt; if (this._dropT <= 0) { this._dropT = rnd(0.04, 0.18) / (0.3 + r); this.noise(0.04, 'bandpass', rnd(2500, 5200), 0, 6, 0.04 * r * (e.sheltered ? 1.4 : 0.8), 0.001, 0.2); } }
    if (e.fireDist != null && e.fireDist < 18) { this._fireT -= dt; if (this._fireT <= 0) { const k = 1 - e.fireDist / 18; this._fireT = rnd(0.03, 0.22); this.noise(rnd(0.015, 0.06), 'bandpass', rnd(1800, 4500), 0, 3, 0.045 * k * k + 0.004, 0.001); if (Math.random() < 0.15) this.noise(0.12, 'lowpass', 220, 0, 1, 0.05 * k, 0.01); } }
    this._ambT -= dt;
    if (this._ambT <= 0 && !e.inVan) { this._ambT = rnd(2.5, 7); if (e.night < 0.5) { if (Math.random() < 0.8) this.birdSong(0.35 + Math.random() * 0.35); } else this.cricket(); }
  }

  // ---------------------------------------------------------------- efek sesaat
  thud(strength = 0.5) { this.noise(0.4, 'lowpass', 380, 120, 0.8, 0.45 * strength + 0.08, 0.004, 0.1); this.tone(rnd(70, 90), 0.25, 'sine', 0.3 * strength + 0.05, { slide: 40, att: 0.003 }); }
  crash(k = 0.6) { this.thud(k); this.noise(0.3, 'bandpass', rnd(1200, 2400), 500, 1.5, 0.2 * k, 0.002, 0.15); this.tone(rnd(160, 220), 0.3, 'square', 0.05 * k, { slide: 80 }); }
  shift() { this.tone(160, 0.07, 'triangle', 0.1, { slide: 110, att: 0.003 }); this.noise(0.05, 'bandpass', 900, 0, 3, 0.05); }
  click() { this.tone(rnd(1400, 1700), 0.03, 'triangle', 0.045, { att: 0.001 }); this.noise(0.015, 'highpass', 3500, 0, 1, 0.03, 0.001); }
  attach() { this.tone(300, 0.12, 'triangle', 0.12, { slide: 600 }); this.noise(0.06, 'bandpass', 2200, 0, 4, 0.05); setTimeout(() => this.tone(600, 0.1, 'triangle', 0.08), 90); }
  arrive() { this.tone(700, 0.18, 'sine', 0.1, { rev: 0.4 }); this.tone(930, 0.26, 'sine', 0.1, { delay: 0.11, rev: 0.4 }); }
  warn() { this.tone(880, 0.14, 'triangle', 0.1, { rev: 0.2 }); this.tone(660, 0.18, 'triangle', 0.1, { delay: 0.15, rev: 0.2 }); }
  start() { const c = this.ctx; if (!this.ok) return; this.tone(48, 0.55, 'sawtooth', 0.1, { slide: 110, formant: 300, att: 0.05 }); this.noise(0.4, 'bandpass', 500, 900, 1, 0.05, 0.1); }
  eat() { for (let i = 0; i < 5; i++) setTimeout(() => { this.noise(0.07, 'bandpass', rnd(1200, 2600), 500, 2, rnd(0.07, 0.12), 0.002); this.tone(rnd(110, 160), 0.05, 'triangle', 0.05); }, i * rnd(120, 170)); }
  drink() { for (let i = 0; i < 4; i++) setTimeout(() => this.tone(rnd(190, 250), 0.16, 'sine', 0.07, { slide: rnd(120, 160), att: 0.02, rev: 0.1 }), i * 210); }
  hurt(k = 0.5) { const f = rnd(120, 160); this.tone(f, 0.28, 'sawtooth', 0.09 + 0.05 * k, { slide: f * 0.65, formant: 650, q: 3, vib: [30, 5] }); this.noise(0.18, 'bandpass', 900, 500, 1.5, 0.05); }
  heartbeat(v = 0.4) { for (const [d, f, g] of [[0, 62, 1], [0.17, 52, 0.7]]) this.tone(f * 1.5, 0.22, 'sine', v * g * 0.6, { slide: f, delay: d, att: 0.015 }); }
  splash(k = 0.5) { this.noise(0.5, 'bandpass', 1400, 600, 0.8, 0.15 * k + 0.04, 0.01, 0.25); this.noise(0.25, 'lowpass', 500, 200, 0.6, 0.12 * k); }
  door(open = true) { this.noise(0.18, 'lowpass', open ? 400 : 600, 200, 1, 0.2, 0.01, 0.1); this.tone(open ? 140 : 100, 0.14, 'triangle', 0.12, { slide: 70 }); if (!open) this.noise(0.05, 'highpass', 2000, 0, 1, 0.07); }
  swoosh() { this.noise(0.22, 'bandpass', 500, 2200, 1.2, 0.07, 0.04); }
  chop() { this.noise(0.1, 'bandpass', 1100, 400, 1.4, 0.3, 0.001, 0.05); this.tone(rnd(140, 180), 0.2, 'triangle', 0.22, { slide: 70, att: 0.002 }); this.noise(0.25, 'lowpass', 300, 100, 1, 0.18, 0.003); }
  laser() { this.tone(2100, 0.18, 'sawtooth', 0.07, { slide: 260, att: 0.002, formant: 1400, q: 1.2, rev: 0.15 }); this.tone(1050, 0.22, 'sine', 0.07, { slide: 130 }); this.noise(0.05, 'highpass', 4000, 0, 1, 0.04, 0.001); }
  lighter() { this.noise(0.02, 'highpass', 4200, 0, 1, 0.12, 0.001); setTimeout(() => this.noise(0.012, 'highpass', 4800, 0, 1, 0.12, 0.001), 70); setTimeout(() => this.flame(0.5), 110); }
  flame(k = 1) { this.noise(0.5, 'bandpass', 300, 900, 0.7, 0.1 * k, 0.05, 0.1, this.pinkBuf); this.noise(0.4, 'highpass', 1500, 0, 0.6, 0.03 * k, 0.05); }
  waterJet() { this.noise(0.45, 'bandpass', 2600, 1500, 0.7, 0.1, 0.03, 0.1); this.noise(0.3, 'highpass', 4500, 0, 0.7, 0.04, 0.03); this.tone(rnd(520, 640), 0.12, 'sine', 0.025, { slide: 380 }); }
  suck() { for (let i = 0; i < 9; i++) { const d = i * 0.26; this.tone(160 + i * 55, 0.2, 'sine', 0.07, { slide: 300 + i * 70, delay: d, att: 0.03, rev: 0.15 }); this.noise(0.22, 'bandpass', 700 + i * 150, 1100 + i * 150, 1.4, 0.06, 0.03, 0.1); } }
  crackle() { this.noise(rnd(0.02, 0.06), 'highpass', rnd(1800, 3800), 0, 1, rnd(0.03, 0.08), 0.001); if (Math.random() < 0.4) this.noise(0.25, 'lowpass', 420, 200, 0.6, 0.03, 0.05, 0, this.pinkBuf); }
  extinguish() { this.noise(0.9, 'bandpass', 3200, 900, 0.6, 0.12, 0.02, 0.2); }
  pour() { for (let i = 0; i < 5; i++) setTimeout(() => this.tone(rnd(300, 500), 0.12, 'sine', 0.04, { slide: rnd(200, 350) }), i * 90); this.noise(0.5, 'bandpass', 1500, 900, 0.8, 0.06, 0.05); }
  fall(k = 0.5) { this.thud(k * 0.8); this.noise(0.2, 'lowpass', 600, 150, 0.8, 0.12 * k); }
  /** Langkah kaki menurut permukaan: dirt, grass, mud, water, wood (jembatan), van (lantai van). */
  step(surf = 'dirt', sprint = false) {
    const v = rnd(0.7, 1) * (sprint ? 1.25 : 1);
    switch (surf) {
      case 'grass': this.noise(0.13, 'highpass', 2500, 1500, 0.6, 0.06 * v, 0.02); this.noise(0.08, 'lowpass', 400, 150, 0.8, 0.05 * v); break;
      case 'mud': this.noise(0.2, 'bandpass', 500, 220, 1.6, 0.12 * v, 0.01); this.tone(rnd(90, 120), 0.1, 'sine', 0.06 * v, { slide: 60 }); break;
      case 'water': this.noise(0.28, 'bandpass', rnd(900, 1500), 500, 0.9, 0.1 * v, 0.01, 0.1); break;
      case 'wood': this.tone(rnd(120, 150), 0.12, 'triangle', 0.13 * v, { slide: 70, att: 0.002 }); this.noise(0.05, 'bandpass', 1800, 900, 2, 0.05 * v); break;
      case 'van': this.tone(rnd(95, 120), 0.13, 'triangle', 0.1 * v, { slide: 65, att: 0.002 }); this.noise(0.08, 'bandpass', 700, 350, 2, 0.04 * v, 0.003, 0.15); break;
      default: this.noise(0.09, 'bandpass', rnd(650, 950), 350, 1.2, 0.1 * v, 0.003); this.noise(0.05, 'highpass', 3500, 0, 1, 0.02 * v, 0.001);
    }
  }
  // ---- hewan & alam
  chirp(f, dur, vol = 0.05, rev = 0.3) { this.tone(f, dur, 'sine', vol, { slide: f * rnd(1.15, 1.7), att: 0.005, rev }); }
  birdSong(vol = 0.5) { const f = rnd(2300, 4200), n = 2 + ((Math.random() * 4) | 0); for (let i = 0; i < n; i++) this.tone(f * rnd(0.9, 1.15), rnd(0.06, 0.14), 'sine', 0.03 * vol, { slide: f * rnd(0.6, 1.5), delay: i * rnd(0.09, 0.17), att: 0.006, rev: 0.4 }); }
  cricket() { const f = rnd(4200, 5000), n = 5 + ((Math.random() * 5) | 0); for (let i = 0; i < n; i++) this.tone(f, 0.035, 'sine', 0.012, { delay: i * 0.06, att: 0.005, rev: 0.3 }); }
  /** Suara hewan menurut spesies; k = 0..1 (kedekatan -> kenyaringan). mode: 'idle' | 'hurt' | 'die'. */
  animal(sp, k = 1, mode = 'idle') {
    if (!this.ok || k <= 0.02) return; const V = 0.14 * k, hurt = mode !== 'idle', pm = rnd(0.94, 1.06);
    switch (sp) {
      case 'ayam': if (hurt) { for (let i = 0; i < 4; i++) this.tone(rnd(900, 1300) * pm, 0.09, 'sawtooth', V * 0.5, { slide: 600, delay: i * 0.08, formant: 1600, q: 2 }); } else { const n = 2 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) this.tone(rnd(560, 700) * pm, 0.1, 'sawtooth', V * 0.45, { slide: rnd(420, 520), delay: i * 0.14, formant: 1500, q: 2.2, att: 0.01 }); } break;
      case 'sapi': this.tone(rnd(95, 115) * pm, hurt ? 0.7 : 1.3, 'sawtooth', V * 0.9, { slide: rnd(78, 90), formant: rnd(420, 520), q: 3.5, att: 0.12, vib: [5, 3], rev: 0.3, hold: 0.3 }); this.tone(190 * pm, 0.9, 'sine', V * 0.2, { slide: 150, att: 0.12 }); break;
      case 'domba': case 'kambing': { const g = sp === 'kambing', f = (g ? 330 : 250) * pm; this.tone(f, hurt ? 0.45 : 0.8, 'sawtooth', V * 0.7, { slide: f * 0.88, formant: g ? 1000 : 820, q: 4, att: 0.04, vib: [g ? 32 : 24, g ? 22 : 12], rev: 0.25 }); break; }
      case 'serigala': if (hurt) { this.tone(rnd(420, 520), 0.35, 'sawtooth', V * 0.7, { slide: 260, formant: 900, q: 2.5, vib: [18, 20] }); } else { this.tone(rnd(300, 360) * pm, 2.6, 'sine', V * 0.9, { slide: 540, att: 0.5, vib: [5.5, 7], rev: 0.6 }); this.tone(rnd(310, 370) * pm * 2, 2.6, 'sine', V * 0.25, { slide: 1000, att: 0.6, vib: [5.5, 10], rev: 0.6 }); } break;
      case 'beruang': if (hurt) this.tone(rnd(110, 150) * pm, 0.7, 'sawtooth', V, { slide: 70, formant: 500, q: 3, vib: [20, 25] }); else this.tone(rnd(70, 90) * pm, 1.6, 'sawtooth', V * 0.9, { slide: 60, formant: 300, q: 3.5, att: 0.2, vib: [6, 4], rev: 0.3 }); break;
      case 'harimau': if (hurt) this.tone(rnd(300, 380) * pm, 0.5, 'sawtooth', V * 0.9, { slide: 150, formant: 800, q: 2.5, vib: [22, 30] }); else { this.tone(rnd(110, 140) * pm, 1.4, 'sawtooth', V, { slide: 80, formant: 450, q: 3, att: 0.08, vib: [8, 6], rev: 0.35 }); this.tone(rnd(160, 190) * pm, 1.0, 'square', V * 0.4, { slide: 110, delay: 0.1, formant: 700, q: 2 }); } break;
      case 'rubah': this.tone(rnd(900, 1100) * pm, hurt ? 0.25 : 0.18, 'sawtooth', V * 0.6, { slide: hurt ? 500 : 1400, formant: 1800, q: 3 }); if (!hurt) this.tone(rnd(800, 1000) * pm, 0.18, 'sawtooth', V * 0.5, { slide: 1300, delay: 0.25, formant: 1800, q: 3 }); break;
      case 'kelinci': this.tone(rnd(1500, 1900) * pm, hurt ? 0.3 : 0.08, 'sine', V * 0.4, { slide: hurt ? 900 : 1700, formant: 2200, q: 2 }); break;
      case 'rusa': this.tone(rnd(420, 520) * pm, hurt ? 0.4 : 0.7, 'sawtooth', V * 0.6, { slide: 350, formant: 900, q: 4, att: 0.05, vib: [6, 3] }); break;
      case 'babi': for (let i = 0; i < (hurt ? 2 : 3); i++) this.tone(rnd(130, 190) * pm, hurt ? 0.35 : 0.14, 'sawtooth', V * 0.8, { slide: hurt ? 220 : 110, delay: i * 0.2, formant: 600, q: 3 }); break;
      case 'burung': this.birdSong(k); break;
      case 'ikan': this.splash(0.3 * k); break;
    }
  }
  growl() { this.tone(rnd(70, 90), 0.7, 'sawtooth', 0.14, { formant: 300, q: 2, vib: [28, 8], att: 0.08, slide: 60 }); this.noise(0.6, 'bandpass', 400, 250, 1.5, 0.07, 0.1); }
}
