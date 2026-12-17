// phone-ui.js - tampilan HP di dalam game: status bar (jam, sinyal, WiFi, baterai), layar utama, Musik/Chat/Voice, control center (tarik dari atas).
import { fmtTime, fmtSize } from './music.js';
import { barsOf, wifiQ } from './phone-net.js';
import { freeRects, place, dockRight, preferred, BASE } from './phone-dock.js';

const I = {
  wifi: '<svg viewBox="0 0 24 24"><path d="M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0"/><circle cx="12" cy="19.5" r="1.2" fill="currentColor" stroke="none"/></svg>',
  wifi4: '<svg viewBox="0 0 24 24"><circle class="w1" cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"/><path class="w2" d="M9 15.8a4.6 4.6 0 0 1 6 0"/><path class="w3" d="M5.8 12.4a9.2 9.2 0 0 1 12.4 0"/><path class="w4" d="M2.6 9a13.8 13.8 0 0 1 18.8 0"/></svg>',
  hotspot: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/></svg>',
  data: '<svg viewBox="0 0 24 24"><path d="M8 4v16M8 4 5 7M8 4l3 3M16 20V4M16 20l-3-3M16 20l3-3"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  micoff: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M4 4l16 16"/></svg>',
  music: '<svg viewBox="0 0 24 24"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="3.2"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M7 5v14M19 5v14L9 12z" fill="currentColor"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M17 5v14M5 5v14l10-7z" fill="currentColor"/></svg>',
  reload: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M4 12 20 4l-4 16-4-6z"/></svg>',
  out: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>',
  fuel: '<svg viewBox="0 0 24 24"><path d="M5 20V5h9v15M3 20h13M14 9h3l2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  torch: '<svg viewBox="0 0 24 24"><path d="M8 3h8l-1.5 5h-5zM9.5 8v12a2.5 2.5 0 0 0 5 0V8M12 11v3"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2.5l2 11h10.5l2-8H7"/><circle cx="9.5" cy="20" r="1.2"/><circle cx="17" cy="20" r="1.2"/></svg>',
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class PhoneUI {
  constructor(root, api) {
    this.api = api; this.root = root; this.chatWith = null; this.ccOpen = false; this.wifiMenu = false; this._sig = {}; this.box = null; this.anchor = null; this.obs = []; this._osig = ''; this.dragging = false;
    const el = this.el = document.createElement('div'); el.id = 'phone'; el.hidden = true;
    el.innerHTML = `
      <div class="ph-dev" role="dialog" aria-label="Handphone">
        <div class="ph-top"><div class="ph-grip" id="ph-grip" title="Geser HP"><i></i></div><button class="ph-x" type="button" aria-label="Tutup HP">${I.close}</button></div>
        <div class="ph-screen">
          <div class="ph-bar" id="ph-bar">
            <span class="ph-clock">--:--</span><span class="ph-grow"></span>
            <span class="ph-net" hidden>4G</span><span class="ph-wf" data-b="0" hidden>${I.wifi4}</span><span class="ph-sig" hidden><i></i><i></i><i></i><i></i></span>
            <span class="ph-bat"><span class="ph-batb"><i></i></span><b>100%</b></span>
          </div>
          <div class="ph-body">
            <div class="ph-view ph-home">
              <div class="ph-apps">
                <button class="ph-app" data-app="music" type="button"><span class="ph-ai a1">${I.music}</span>Musik</button>
                <button class="ph-app" data-app="chat" type="button"><span class="ph-ai a2">${I.chat}</span>Chat<em class="ph-badge" id="ph-chat-badge" hidden>0</em></button>
                <button class="ph-app" data-app="voice" type="button"><span class="ph-ai a3">${I.mic}</span>Voice</button>
                <button class="ph-app" data-app="shop" type="button"><span class="ph-ai a4">${I.cart}</span>Toko</button>
              </div>
              <p class="ph-hint">Tarik dari atas layar untuk Control Center.</p>
            </div>
            <div class="ph-view ph-appv" id="ph-music" hidden>
              <div class="ph-head"><button class="ph-back" type="button" aria-label="Kembali">${I.back}</button><b>Musik</b><button class="ph-mre" type="button" aria-label="Muat ulang daftar" title="Muat ulang">${I.reload}</button></div>
              <div class="ph-list" id="ph-mlist"></div>
              <div class="ph-mplay" hidden>
                <div class="ph-mnow"><b class="ph-mname"></b><small class="ph-merr"></small></div>
                <input class="ph-mseek" type="range" min="0" max="1000" value="0" aria-label="Posisi lagu">
                <div class="ph-mtime"><span class="ph-mt0">0:00</span><span class="ph-mt1">0:00</span></div>
                <div class="ph-mctl"><button class="ph-mb" data-m="prev" type="button" aria-label="Sebelumnya">${I.prev}</button><button class="ph-mb big" data-m="play" type="button" aria-label="Putar atau jeda">${I.play}</button><button class="ph-mb" data-m="next" type="button" aria-label="Berikutnya">${I.next}</button></div>
              </div>
              <div class="ph-nonet" hidden><div class="ph-nonet-i">${I.music}</div><b>Tidak ada internet</b><span>Sambungkan hotspot teman atau aktifkan data seluler di jangkauan tower.</span></div>
            </div>
            <div class="ph-view ph-appv" id="ph-chat" hidden>
              <div class="ph-head"><button class="ph-back" type="button" aria-label="Kembali">${I.back}</button><b class="ph-title">Chat</b><span class="ph-off" hidden>OFFLINE</span></div>
              <div class="ph-list" id="ph-people"></div>
              <div class="ph-conv" hidden><div class="ph-msgs"></div><form class="ph-send"><input type="text" maxlength="300" autocomplete="off" placeholder="Tulis pesan"><button type="submit" aria-label="Kirim">${I.send}</button></form></div>
            </div>
            <div class="ph-view ph-appv" id="ph-voice" hidden>
              <div class="ph-head"><button class="ph-back" type="button" aria-label="Kembali">${I.back}</button><b>Voice Room</b><span class="ph-off" hidden>OFFLINE</span></div>
              <div class="ph-vbox">
                <div class="ph-vctl"><button class="ph-join" type="button"></button><button class="ph-micbtn" type="button" aria-label="Mikrofon"></button></div>
                <p class="ph-note ph-verr" hidden></p>
                <div class="ph-list" id="ph-vlist"></div>
                <p class="ph-note ph-vnote"></p>
              </div>
            </div>
          </div>
          <div class="ph-cc" id="ph-cc">
            <div class="ph-ccmain">
              <div class="ph-tiles3">
                <button class="ph-tile" data-t="wifi" type="button"><span class="ph-ti">${I.wifi}</span><b>WiFi</b><small></small></button>
                <button class="ph-tile" data-t="hotspot" type="button"><span class="ph-ti">${I.hotspot}</span><b>Hotspot</b><small></small></button>
                <button class="ph-tile" data-t="cell" type="button"><span class="ph-ti">${I.data}</span><b>Data seluler</b><small></small></button>
              </div>
            </div>
            <div class="ph-ccmain ph-ccp2" hidden>
              <div class="ph-tiles3">
                <button class="ph-tile" data-t="torch" type="button"><span class="ph-ti">${I.torch}</span><b>Senter</b><small></small></button>
              </div>
            </div>
            <div class="ph-pager"><button type="button" class="ph-pg" data-pg="0" aria-label="Halaman 1"></button><button type="button" class="ph-pg" data-pg="1" aria-label="Halaman 2"></button></div>
            <div class="ph-ccwifi" hidden>
              <div class="ph-head"><button class="ph-back" type="button" aria-label="Kembali">${I.back}</button><b>WiFi</b><label class="ph-sw"><input type="checkbox" class="ph-wsw"><i></i></label></div>
              <div class="ph-list" id="ph-wlist"></div>
            </div>
            <button class="ph-grab" type="button" aria-label="Tutup Control Center"><i></i></button>
          </div>
          <div class="ph-dead" hidden></div>
        </div>
        <button class="ph-homebar" type="button" aria-label="Beranda"><i></i></button>
      </div>`;
    root.appendChild(el);
    this.q = (s) => el.querySelector(s); this.qa = (s) => [...el.querySelectorAll(s)];
    this.bind();
  }

  get open() { return !this.el.hidden; }

  // ------------------------------------------------------------ penempatan (di luar HUD, ukuran menyesuaikan)
  /** Kotak HUD yang tidak boleh ditimpa HP, dalam koordinat lapisan #phone. */
  collect() {
    const L = this.el.getBoundingClientRect(), out = [];
    for (const n of document.querySelectorAll('#hud > *:not(#toast)')) {
      const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = n.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
      out.push([Math.round(r.left - L.left), Math.round(r.top - L.top), Math.round(r.right - L.left), Math.round(r.bottom - L.top)]);
    }
    return out;
  }
  /** Tempatkan ulang di sekitar posisi terakhir (atau di kanan bila belum pernah digeser). */
  layout() {
    if (!this.open) return;
    const W = this.el.clientWidth, H = this.el.clientHeight; if (W < 50 || H < 50) return;
    this.obs = this.collect(); this._osig = this.obs.join('|');
    const rects = freeRects(W, H, this.obs), km = preferred(W, H);
    this.apply(this.anchor ? place(rects, W, H, this.anchor.cx * W, this.anchor.cy * H, km) : dockRight(rects, W, H, km));
  }
  /** Pasang kotak: HP selalu potret berukuran BASE (228×315) lalu diperkecil (scale) sesuai ruang; teks dijaga ≥ ±9,5 px. */
  apply(b) {
    const d = this.q('.ph-dev');
    d.style.transform = 'translate(' + b.x + 'px,' + b.y + 'px) scale(' + b.k.toFixed(4) + ')';
    if (!this.box || Math.abs(this.box.k - b.k) > 0.005) d.style.setProperty('--pz', Math.min(1.5, Math.max(1, 9.5 / (b.k * 13))).toFixed(3));
    this.box = b; this.k = b.k;
  }
  bindDrag() {
    const grip = this.q('#ph-grip'); let d = null;
    grip.addEventListener('pointerdown', (e) => {
      if (!this.box) return; e.preventDefault();
      const W = this.el.clientWidth, H = this.el.clientHeight; this.obs = this.collect(); this._osig = this.obs.join('|');
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: this.box.x + this.box.w / 2, cy: this.box.y + this.box.h / 2, W, H, rects: freeRects(W, H, this.obs), km: preferred(W, H) };
      this.dragging = true; this.el.classList.add('drag'); try { grip.setPointerCapture(e.pointerId); } catch (_) {}
    });
    grip.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      this.apply(place(d.rects, d.W, d.H, d.cx + e.clientX - d.x, d.cy + e.clientY - d.y, d.km));
    });
    const end = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const W = d.W, H = d.H; d = null; this.dragging = false; this.el.classList.remove('drag');
      if (this.box) this.anchor = { cx: (this.box.x + this.box.w / 2) / W, cy: (this.box.y + this.box.h / 2) / H };
    };
    grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
    window.addEventListener('resize', () => this.layout());
  }

  show() { this._xd = this._hd = false; this.api.phone.open = true; this.el.hidden = false; this.go(this.api.phone.app || 'home'); this.setCC(false);   // lanjut di aplikasi terakhir; aktivitas HP tetap jalan saat ditutup
    this.layout(); this.refresh(true); }
  hide() { this.el.hidden = true; this.api.phone.open = false; this.api.close(); }
  go(app) {
    if (app === 'shop') { if (this.api.openShop) this.api.openShop(); return; }
    this.api.phone.app = app;
    for (const v of this.qa('.ph-view')) v.hidden = true;
    (app === 'home' ? this.q('.ph-home') : this.q('#ph-' + app)).hidden = false;
    if (app !== 'chat') this.chatWith = null;
    this.refresh(true);
  }

  bind() {
    const a = this.api;
    const px = this.q('.ph-x'); px.addEventListener('pointerdown', () => { this._xd = true; }); px.addEventListener('click', () => { if (this._xd) this.hide(); this._xd = false; });
    this.bindDrag();
    this.el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) b.blur(); });
    this.q('.ph-homebar').addEventListener('click', () => { if (this.ccOpen) this.setCC(false); else if (a.phone.app !== 'home') this.go('home'); else if (this._hd) this.hide(); this._hd = false; });
    this.q('.ph-homebar').addEventListener('pointerdown', () => { this._hd = true; });
    for (const b of this.qa('.ph-app')) b.addEventListener('click', () => this.go(b.dataset.app));
    for (const b of this.qa('.ph-appv .ph-back')) b.addEventListener('click', () => { if (a.phone.app === 'chat' && this.chatWith) { this.chatWith = null; this.refresh(true); } else this.go('home'); });
    // musik
    const mu = a.music, mlist = this.q('#ph-mlist');
    mlist.addEventListener('click', (e) => { const r = e.target.closest('[data-i]'); if (!r) return; const i = +r.dataset.i; if (mu.cur === i) mu.toggle(); else mu.play(i); this.refresh(true); });
    this.q('.ph-mre').addEventListener('click', () => { mu.load(); this.refresh(true); });
    for (const b of this.qa('.ph-mb')) b.addEventListener('click', () => { const k = b.dataset.m; if (k === 'play') mu.toggle(); else if (k === 'next') mu.next(); else mu.prev(); this.refresh(true); });
    const seek = this.q('.ph-mseek'); seek.addEventListener('pointerdown', () => { this._seeking = true; }); seek.addEventListener('change', () => { mu.seek(seek.value / 1000); this._seeking = false; }); seek.addEventListener('pointerup', () => { this._seeking = false; });
    // chat
    this.q('.ph-send').addEventListener('submit', (e) => {
      e.preventDefault(); const i = e.target.querySelector('input'), t = i.value.trim(); if (!t || !this.chatWith) return;
      const r = a.chat.send(this.chatWith, t); if (r.ok) i.value = ''; else this.flash(r.msg); this.refresh(true);
    });
    this.q('#ph-people').addEventListener('click', (e) => { const r = e.target.closest('[data-p]'); if (r) { this.chatWith = r.dataset.p; a.chat.read(this.chatWith); this.refresh(true); } });
    // voice
    this.q('.ph-join').addEventListener('click', async () => { if (a.voice.joined) a.voice.leave(); else await a.voice.join(); this.refresh(true); });
    this.q('.ph-micbtn').addEventListener('click', () => { a.voice.toggleMic(); this.refresh(true); });
    // control center
    for (const g of this.qa('.ph-pg')) g.addEventListener('click', () => { this.ccPage = +g.dataset.pg; this.refresh(true); });
    { let sx = null; const cc = this.q('#ph-cc'); cc.addEventListener('pointerdown', (e) => { sx = e.clientX; }); cc.addEventListener('pointerup', (e) => { if (sx === null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 30) { this.ccPage = dx < 0 ? 1 : 0; this.refresh(true); } }); }
    for (const tl of this.qa('.ph-tiles3')) tl.addEventListener('click', (e) => {
      const t = e.target.closest('[data-t]'); if (!t || !a.phone.on) return;
      if (t.dataset.t === 'torch') { a.phone.toggleTorch(); this.refresh(true); return; }
      if (t.dataset.t === 'wifi') { this.wifiMenu = true; this.refresh(true); }
      else { if (t.dataset.t === 'hotspot') a.phone.toggleHotspot(); else a.phone.toggleCellular(); this.refresh(true); }
    });
    this.q('.ph-ccwifi .ph-back').addEventListener('click', () => { this.wifiMenu = false; this.refresh(true); });
    this.q('.ph-wsw').addEventListener('change', (e) => { a.phone.setWifi(e.target.checked); this.refresh(true); });
    this.q('#ph-wlist').addEventListener('click', (e) => { const r = e.target.closest('[data-s]'); if (r && a.phone.wifi) { a.phone.connect(r.dataset.s); this.refresh(true); } });
    this.q('.ph-grab').addEventListener('click', () => this.setCC(false));
    // tarik dari atas = buka; tarik ke atas = tutup
    const bar = this.q('#ph-bar'), cc = this.q('#ph-cc'), scr = this.q('.ph-screen');
    let drag = null;
    const down = (e, open) => { drag = { y: e.clientY, open, done: false }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {} };
    const move = (e) => { if (!drag || drag.done) return; const dy = e.clientY - drag.y; if (!drag.open && dy > 22) { drag.done = true; this.setCC(true); } else if (drag.open && dy < -22) { drag.done = true; this.setCC(false); } };
    const up = () => { drag = null; };
    bar.addEventListener('pointerdown', (e) => down(e, this.ccOpen)); bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
    cc.addEventListener('pointerdown', (e) => { if (!e.target.closest('input,label,button')) down(e, true); }); cc.addEventListener('pointermove', move); cc.addEventListener('pointerup', up); cc.addEventListener('pointercancel', up);
    scr.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    for (const s of ['keydown', 'keyup']) this.el.addEventListener(s, (e) => { e.stopPropagation(); if (s === 'keydown' && e.key === 'Escape') this.hide(); });
  }

  setCC(on) { this.ccOpen = on; if (!on) this.wifiMenu = false; this.q('#ph-cc').classList.toggle('open', on); this.refresh(true); }

  flash(msg) { const n = this.q('.ph-send input'); n.placeholder = msg; setTimeout(() => { n.placeholder = 'Tulis pesan'; }, 2200); }

  /** Perbarui tampilan (dipanggil ±4x/detik saat terbuka; force=true setelah aksi). */
  refresh(force) {
    if (!this.open) return;
    if (!this.dragging && !force) { const o = this.collect().join('|'); if (o !== this._osig) this.layout(); }
    const a = this.api, ph = a.phone, inf = a.info(), set = (k, v, fn) => { if (force || this._sig[k] !== v) { this._sig[k] = v; fn(v); } };
    const hrs = a.hours(), hh = Math.floor(hrs), mm = Math.floor((hrs - hh) * 60);
    set('clock', hh * 60 + mm, () => { this.q('.ph-clock').textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); });
    const pct = Math.max(0, Math.min(100, Math.ceil(ph.battery)));
    set('bat', pct + (ph.charging ? 'c' : ''), () => {
      const b = this.q('.ph-bat'); b.querySelector('b').textContent = pct + '%'; b.querySelector('i').style.width = pct + '%';
      b.classList.toggle('low', pct <= 15); b.classList.toggle('chg', ph.charging);
    });
    const sigq = ph.on && ph.cellular && inf.cell ? barsOf(inf.cell.q) : 0;
    set('sig', sigq + '|' + (ph.on && ph.cellular) + '|' + !!inf.cell, () => {
      // ikon jaringan di status bar HANYA yang aktif: bar sinyal + "4G" muncul bila data seluler menyala, hilang bila dimatikan
      const cellOn = !!(ph.on && ph.cellular), sg = this.q('.ph-sig'), nt = this.q('.ph-net');
      sg.hidden = !cellOn; nt.hidden = !cellOn; nt.textContent = '4G'; nt.classList.toggle('nosvc', cellOn && !inf.cell);
      this.qa('.ph-sig i').forEach((e, i) => e.classList.toggle('on', i < sigq)); sg.title = sigq ? 'Sinyal ' + sigq * 25 + '%' : 'Di luar jangkauan'; nt.title = inf.cell ? 'Data seluler 4G' : 'Data seluler: tanpa layanan';
    });
    const wb = ph.on && inf.link ? barsOf(inf.link.q) : 0;   // tiap bar = 25% kekuatan; kekuatan turun linear sampai batas 100 m
    set('wifiic', wb + (ph.connecting ? 'c' : '') + (ph.wifi && ph.on ? 'w' : '') + (inf.link ? 'L' : ''), () => { const w = this.q('.ph-wf'); w.hidden = !(ph.on && ph.wifi && inf.link && !ph.connecting); w.dataset.b = wb; w.classList.toggle('on', wb > 0); ['w1', 'w2', 'w3', 'w4'].forEach((c, i) => w.querySelector('.' + c).classList.toggle('on', i < wb)); w.classList.toggle('conn', !!ph.connecting); w.title = wb ? 'WiFi ' + wb * 25 + '%' : ''; });
    set('dead', ph.on, (on) => { this.q('.ph-dead').hidden = on; });
    const online = inf.internet && ph.on;
    // ---- control center
    set('cc', [this.ccPage | 0, ph.torch, Math.round(ph.battery), ph.wifi, ph.ssid, !!ph.connecting, ph.hotspot, ph.cellular, !!inf.link, this.wifiMenu, ph.on].join('|'), () => {
      const t = (n) => this.q('[data-t="' + n + '"]');
      t('wifi').classList.toggle('on', ph.wifi && ph.on); t('wifi').querySelector('small').textContent = !ph.wifi ? 'Mati' : ph.connecting ? 'Menyambung…' : inf.link ? inf.link.ssid : 'Tidak tersambung';
      t('hotspot').classList.toggle('on', ph.hotspot && ph.on); t('hotspot').querySelector('small').textContent = ph.hotspot ? 'Aktif · ' + this.api.myName() : 'Mati';
      t('cell').classList.toggle('on', ph.cellular && ph.on); t('cell').querySelector('small').textContent = !ph.cellular ? 'Mati' : inf.cell ? 'Tersambung' : 'Di luar jangkauan';
      { const tt = t('torch'); tt.classList.toggle('on', !!ph.torch && ph.on); tt.querySelector('small').textContent = ph.torch ? 'Menyala · baterai −1%/4 dtk' : 'Mati'; }
      const pg = this.ccPage | 0; this.qa('.ph-ccmain').forEach((m, i) => { m.hidden = this.wifiMenu || i !== pg; }); this.qa('.ph-pg').forEach((g, i) => g.classList.toggle('on', i === pg)); this.q('.ph-pager').hidden = this.wifiMenu;
      this.q('.ph-ccwifi').hidden = !this.wifiMenu;
      this.q('.ph-wsw').checked = ph.wifi;
    });
    if (this.wifiMenu) {
      const list = ph.wifi && ph.on ? inf.scan : [];
      const sig = JSON.stringify([list.map((n) => [n.ssid, Math.round(n.d / 20)]), ph.ssid, ph.connecting && ph.connecting.ssid, ph.wifi, inf.link && inf.link.internet]);
      set('wl', sig, () => {
        const w = this.q('#ph-wlist');
        if (!ph.wifi) { w.innerHTML = '<p class="ph-empty">WiFi mati. Nyalakan untuk mencari jaringan.</p>'; return; }
        if (!list.length) { w.innerHTML = '<p class="ph-empty">Tidak ada jaringan dalam jangkauan (100 m).</p>'; return; }
        w.innerHTML = list.map((n) => {
          const cur = ph.ssid === n.ssid, ing = ph.connecting && ph.connecting.ssid === n.ssid, bars = barsOf(wifiQ(n.d));
          const st = ing ? 'Menyambung…' : cur ? (inf.link && inf.link.internet ? 'Tersambung' : 'Tersambung · tanpa internet') : 'Hotspot';
          return `<button class="ph-row${cur ? ' cur' : ''}" data-s="${esc(n.ssid)}" type="button"><span class="ph-ri">${I.hotspot}</span><span class="ph-rt"><b>${esc(n.ssid)}</b><small>${st} · ${Math.round(n.d)} m</small></span><span class="ph-rb">${[1, 2, 3, 4].map((k) => '<i' + (k <= bars ? ' class="on"' : '') + '></i>').join('')}</span></button>`;
        }).join('');
      });
    }
    // ---- aplikasi
    const app = ph.app;
    if (app === 'home') set('badge', a.chat.totalUnread(), (n) => { const b = this.q('#ph-chat-badge'); b.hidden = !n; b.textContent = n; });
    if (app === 'music') {
      const mu = a.music; this.q('#ph-music .ph-nonet').hidden = online;
      if (online && mu.state === 'idle') mu.load();
      set('mlist', [mu.rev, mu.cur, mu.playing, online].join('|'), () => {
        const L = this.q('#ph-mlist'), cur = mu.track;
        L.hidden = !online;
        L.innerHTML = mu.state === 'loading' ? '<p class="ph-empty">Memuat…</p>' : mu.state === 'error' ? '<p class="ph-empty">' + esc(mu.error) + '</p>' : !mu.list.length ? '<p class="ph-empty">Belum ada musik di server.</p>'
          : mu.list.map((t, i) => `<button class="ph-row${cur && cur.id === t.id ? ' cur' : ''}" data-i="${i}" type="button"><span class="ph-ri">${cur && cur.id === t.id && mu.playing ? I.pause : I.play}</span><span class="ph-rt"><b>${t.no ? t.no + '. ' : ''}${esc(t.name)}</b><small>${fmtSize(t.size)}</small></span></button>`).join('');
        const pl = this.q('.ph-mplay'); pl.hidden = !online || !cur;
        if (cur) { this.q('.ph-mname').textContent = (cur.no ? cur.no + '. ' : '') + cur.name; this.q('.ph-mb.big').innerHTML = mu.playing ? I.pause : I.play; this.q('.ph-merr').textContent = mu.error; }
      });
      if (online && mu.track) {   // posisi lagu: diperbarui tiap refresh tanpa membangun ulang daftar
        const d = mu.duration, t = mu.time;
        if (!this._seeking) this.q('.ph-mseek').value = d ? Math.round((t / d) * 1000) : 0;
        this.q('.ph-mt0').textContent = fmtTime(t); this.q('.ph-mt1').textContent = fmtTime(d);
      }
    }
    if (app === 'chat') {
      this.q('#ph-chat .ph-off').hidden = online;
      const people = a.people();
      if (!this.chatWith) {
        set('plist', JSON.stringify(people.map((p) => [p.name, p.online, a.chat.unread(p.name), p.host])), () => {
          this.q('#ph-people').hidden = false; this.q('.ph-conv').hidden = true; this.q('#ph-chat .ph-title').textContent = 'Chat';
          this.q('#ph-people').innerHTML = people.length ? people.map((p) => { const u = a.chat.unread(p.name); return `<button class="ph-row" data-p="${esc(p.name)}" type="button"><span class="ph-av">${esc(p.name.slice(0, 1).toUpperCase())}</span><span class="ph-rt"><b>${esc(p.name)}${p.host ? ' <small>host</small>' : ''}</b><small class="${p.online ? 'on' : 'offl'}">${p.online ? 'Online' : 'Offline'}</small></span>${u ? '<em class="ph-badge">' + u + '</em>' : ''}</button>`; }).join('') : '<p class="ph-empty">Belum ada pemain lain di server ini.</p>';
        });
      } else {
        const who = this.chatWith, p = people.find((x) => x.name === who), hist = a.chat.history(who);
        a.chat.read(who);
        set('conv', JSON.stringify([who, hist.length, hist.length ? hist[hist.length - 1].t : 0, !!(p && p.online)]), () => {
          this.q('#ph-people').hidden = true; this.q('.ph-conv').hidden = false;
          this.q('#ph-chat .ph-title').innerHTML = esc(who) + ' <small class="' + (p && p.online ? 'on' : 'offl') + '">' + (p && p.online ? 'Online' : 'Offline') + '</small>';
          const m = this.q('.ph-msgs');
          m.innerHTML = hist.length ? hist.map((h) => `<div class="ph-m ${h.mine ? 'me' : 'th'}">${esc(h.text)}</div>`).join('') : '<p class="ph-empty">Belum ada pesan.</p>';
          m.scrollTop = m.scrollHeight;
          this.q('.ph-send button').disabled = !(p && p.online);
        });
      }
    }
    if (app === 'voice') {
      const v = a.voice; this.q('#ph-voice .ph-off').hidden = online;
      const mem = v.joined ? v.members() : [];
      set('voice', JSON.stringify([v.joined, v.mic, v.micOk, v.error, mem, online]), () => {
        const jb = this.q('.ph-join'); jb.textContent = v.joined ? 'Keluar Voice Room' : 'Gabung Voice Room'; jb.classList.toggle('danger', v.joined);
        const mb = this.q('.ph-micbtn'); mb.hidden = !v.joined; mb.innerHTML = v.mic ? I.mic : I.micoff; mb.classList.toggle('on', v.mic); mb.disabled = !v.micOk; mb.setAttribute('aria-pressed', v.mic ? 'true' : 'false');
        const er = this.q('.ph-verr'); er.hidden = !v.error; er.textContent = v.error;
        this.q('#ph-vlist').innerHTML = v.joined ? mem.map((n) => `<div class="ph-row"><span class="ph-av">${esc(n.name.slice(0, 1).toUpperCase())}</span><span class="ph-rt"><b>${esc(n.name)}${n.me ? ' (kamu)' : ''}</b></span></div>`).join('') : '<p class="ph-empty">Belum bergabung.</p>';
        this.q('.ph-vnote').textContent = online ? 'Mikrofon: ' + (v.mic ? 'AKTIF' : 'mati') : 'Tanpa internet: hanya pemain satu jaringan yang muncul.';
      });
    }
  }
}
