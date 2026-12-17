// character-ui.js - layar "Karakter" di lobby: pratinjau 3D + pilihan gaya rambut (16), baju (64), warna rambut/baju bebas.
import { Avatar, HAIR_NAMES, PATTERN_NAMES, SKIN_TONES, cleanLook } from './avatar.js';

const hex = (n) => '#' + (n & 0xffffff).toString(16).padStart(6, '0');
const num = (s) => parseInt(String(s).replace('#', ''), 16) || 0;
const HAIR_PRESETS = [0x1c1c1c, 0x2b1f18, 0x4a3020, 0x8a5a2b, 0xd9b45a, 0xf2e2a0, 0xb5421f, 0xe8e8e8, 0x3b82f6, 0xec4899, 0x10b981, 0x8b5cf6];
const COLOR_PRESETS = [0xef4444, 0xf97316, 0xf59e0b, 0x84cc16, 0x10b981, 0x06b6d4, 0x3b82f6, 0x6366f1, 0x8b5cf6, 0xec4899, 0xffffff, 0x9ca3af, 0x374151, 0x111827];

const IC = (n) => '<svg class="ic"><use href="#i-' + n + '"/></svg>';
const TABS = [['Rambut', 'hair'], ['Baju', 'shirt'], ['Kulit', 'skin']];

export class CharacterEditor {
  /** box: elemen kosong; opts: {name, look, onSave(look), onCancel()} */
  constructor(THREE, box, opts) {
    this.T = THREE; this.box = box; this.o = opts; this.look = cleanLook(opts.look, opts.name); this.rot = 0.5; this.run = false; this.tab = 0;
    box.innerHTML =
      '<div class="char-wrap">' +
        '<div class="char-stage"><canvas class="char-prev"></canvas><span class="chip char-tag">' + IC('user') + '<span class="nm"></span></span>' +
          '<button type="button" class="btn ghost char-rand" data-act="rand">' + IC('dice') + 'Acak</button><div class="char-hint">Geser untuk memutar karakter</div></div>' +
        '<div class="char-panel"><div class="char-head"><h2>Karakter</h2></div><div class="ctabs" role="tablist"></div><div class="char-opts"></div>' +
          '<div class="char-foot"><button type="button" class="btn ghost" data-act="back">' + IC('left') + 'Kembali</button><button type="button" class="btn primary" data-act="save">' + IC('check') + 'Simpan</button></div></div>' +
      '</div>';
    box.querySelector('.nm').textContent = opts.name;
    this.cv = box.querySelector('canvas'); this.opts = box.querySelector('.char-opts'); this.tabsEl = box.querySelector('.ctabs');
    try {
      this.r = new THREE.WebGLRenderer({ canvas: this.cv, antialias: true, alpha: true });
      this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.scene = new THREE.Scene();
      this.scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8a9a, 0.95));
      const d = new THREE.DirectionalLight(0xffffff, 0.8); d.position.set(2, 4, 3); this.scene.add(d);
      this.cam = new THREE.PerspectiveCamera(30, 3 / 4, 0.1, 30);
      this.av = new Avatar(THREE, opts.name, this.look); this.av.setTagVisible(false); this.scene.add(this.av.root);
    } catch (e) { this.r = null; }
    let drag = null;
    this.cv.addEventListener('pointerdown', (e) => { drag = e.clientX; try { this.cv.setPointerCapture(e.pointerId); } catch (_) {} });
    this.cv.addEventListener('pointermove', (e) => { if (drag !== null) { this.rot += (e.clientX - drag) * 0.012; drag = e.clientX; } });
    const up = () => { drag = null; }; this.cv.addEventListener('pointerup', up); this.cv.addEventListener('pointercancel', up);
    box.querySelector('[data-act=rand]').addEventListener('click', () => { const r = (n) => Math.floor(Math.random() * n), c = () => (r(256) << 16) | (r(256) << 8) | r(256); this.look = { h: r(16), hc: c(), s: r(64), c1: c(), c2: c(), sk: r(6) }; this.av.setLook(this.look); this.build(true); });
    box.querySelector('[data-act=save]').addEventListener('click', () => this.o.onSave(cleanLook(this.look, this.o.name)));
    box.querySelector('[data-act=back]').addEventListener('click', () => this.o.onCancel());
    this.build();
  }

  start() { if (this.run) return; this.run = true; let last = performance.now(); const loop = (now) => { if (!this.run) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; this.frame(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  stop() { this.run = false; }
  dispose() { this.stop(); if (this.r) { this.r.dispose(); this.r.forceContextLoss && this.r.forceContextLoss(); } }

  frame(dt) {
    if (!this.r) return;
    const w = this.cv.clientWidth || 240, h = this.cv.clientHeight || 320;
    if (this.cv.width !== Math.round(w * this.r.getPixelRatio()) || this.cv.height !== Math.round(h * this.r.getPixelRatio())) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
    this.av.root.rotation.y = this.rot; this.av.update(dt, 0.0);
    this.cam.position.set(0, 1.35, 3.9); this.cam.lookAt(0, 0.95, 0);
    this.r.render(this.scene, this.cam);
  }

  set(k, v) { this.look[k] = v; this.av && this.av.setLook(this.look); this.build(true); }

  build(keep) {
    const L = this.look, o = this.opts, sc = keep ? o.scrollTop : 0, t = TABS[this.tab][1];
    this.tabsEl.innerHTML = TABS.map((x, i) => `<button type="button" role="tab" class="ctab${i === this.tab ? ' on' : ''}" data-tab="${i}">${x[0]}</button>`).join('');
    const chips = (title, names, cur, fn) => `<h4>${title}</h4><div class="chips">${names.map((n, i) => `<button type="button" class="chip-b${i === cur ? ' on' : ''}" data-f="${fn}" data-v="${i}">${n}</button>`).join('')}</div>`;
    const sw = (title, list, cur, fn) => `<h4>${title}</h4><div class="swatches">${list.map((c) => `<button type="button" class="sw${c === cur ? ' on' : ''}" style="background:${hex(c)}" data-f="${fn}" data-v="${c}" aria-label="${hex(c)}"></button>`).join('')}</div><div class="crow"><input type="color" data-i="${fn}" value="${hex(cur)}"><span>Warna bebas · ${hex(cur)}</span></div>`;
    if (t === 'hair') o.innerHTML = chips('Gaya rambut', HAIR_NAMES.map((n, i) => (i + 1) + '. ' + n), L.h, 'h') + sw('Warna rambut', HAIR_PRESETS, L.hc, 'hc');
    else if (t === 'shirt') o.innerHTML = chips('Motif baju', PATTERN_NAMES, L.s % 16, 'pat') + chips('Varian motif', ['Varian 1', 'Varian 2', 'Varian 3', 'Varian 4'], Math.floor(L.s / 16), 'var') + sw('Warna baju utama', COLOR_PRESETS, L.c1, 'c1') + sw('Warna motif', COLOR_PRESETS, L.c2, 'c2');
    else o.innerHTML = `<h4>Warna kulit</h4><div class="swatches">${SKIN_TONES.map((c, i) => `<button type="button" class="sw${i === L.sk ? ' on' : ''}" style="background:${hex(c)}" data-f="sk" data-v="${i}" aria-label="Kulit ${i + 1}"></button>`).join('')}</div>`;
    o.scrollTop = sc;
    this.tabsEl.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.tab = +b.dataset.tab; this.build(); }));
    o.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
      const f = b.dataset.f, v = +b.dataset.v;
      if (f === 'pat') this.set('s', Math.floor(L.s / 16) * 16 + v); else if (f === 'var') this.set('s', v * 16 + (L.s % 16)); else this.set(f, v);
    }));
    o.querySelectorAll('[data-i]').forEach((i) => { i.addEventListener('input', () => { this.look[i.dataset.i] = num(i.value); this.av.setLook(this.look); }); i.addEventListener('change', () => this.build(true)); });
  }
}
