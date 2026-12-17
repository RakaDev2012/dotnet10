// app.js - login/register -> unduh semua resource (progress) -> muat game -> tombol Mulai.
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const THREE_SOURCES = [
    'lib/three.min.js',   // opsional: letakkan three.min.js (r149) di wwwroot/lib/ agar tidak bergantung CDN
    'https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js',
    'https://unpkg.com/three@0.149.0/build/three.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/three.js/r149/three.min.js',
  ];
  const THREE_EST = 650 * 1024;
  const FALLBACK_FILES = ['game/fish-models.js', 'game/fish.js', 'game/held-item.js', 'game/hotbar.js', 'game/rain.js', 'game/river.js', 'game/rod-rig.js', 'game/van-interior.js', 'game/weather.js', 'style.css', 'game/game.js', 'game/config.js', 'game/noise.js', 'game/terrain.js', 'game/road.js', 'game/phone.js', 'game/phone-net.js', 'game/phone-ui.js', 'game/phone-dock.js', 'game/music.js', 'game/phone-sys.js', 'game/voice.js', 'game/vehicle.js', 'game/winch.js', 'game/survival.js',
    'game/net.js', 'game/van-layout.js', 'game/avatar.js', 'game/player.js', 'game/util3d.js', 'game/env.js', 'game/render-world.js', 'game/render-van.js', 'game/fx.js', 'game/audio.js', 'game/controls.js', 'game/minimap.js', 'game/items.js', 'game/item-models.js', 'game/ui-shop.js', 'game/character-ui.js', 'game/van-body.js', 'game/models.js', 'game/world-models.js', 'game/vehicle-models.js', 'game/fit.js'];

  // ---- layar HP: ukur viewport nyata + layar penuh landscape pada sentuhan pertama
  let Fit = { immersive() {} };
  import('./game/fit.js').then((m) => { Fit = m; m.install(); }).catch(() => {});

  // lebar bar loading = lebar tulisan RAKADEV2012
  { const nm = document.querySelector('.ld-name'), sc = document.getElementById('screen-load'); const fit = () => { if (nm && sc) sc.style.setProperty('--nw', nm.getBoundingClientRect().width + 'px'); }; fit(); addEventListener('resize', fit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); if (window.ResizeObserver && nm) new ResizeObserver(fit).observe(nm); }

  const S = { look: null, charEd: null, net: null, token: null, name: null, save: null, mode: 'login', game: null, loadedBytes: 0, totalBytes: 1, files: 0, filesDone: 0 };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} },
    del(k) { try { localStorage.removeItem(k); } catch (_) {} },
  };
  function defaultQuality() {
    const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    if (!coarse) return 'high';
    const weak = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    return weak ? 'low' : 'medium';
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------------------------------------------------------------- jaringan
  async function api(path, opts) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 30000);
    try {
      const res = await fetch(path, Object.assign({ signal: ctl.signal, cache: 'no-store' }, opts));
      let data = null;
      try { data = await res.json(); } catch (_) { /* bukan JSON (mis. halaman error IIS) */ }
      return { status: res.status, data };
    } catch (e) {
      return { status: 0, data: null, error: e && e.name === 'AbortError' ? 'timeout' : 'network' };
    } finally { clearTimeout(t); }
  }

  // ---------------------------------------------------------------- login / register
  function setMode(m) {
    S.mode = m;
    $('#tab-login').classList.toggle('on', m === 'login');
    $('#tab-register').classList.toggle('on', m === 'register');
    $('#lbl-pass2').hidden = m !== 'register';
    $('#auth-submit').textContent = m === 'login' ? 'Masuk' : 'Daftar & Masuk';
    $('#in-pass').autocomplete = m === 'login' ? 'current-password' : 'new-password';
    $('#auth-err').textContent = '';
  }

  async function submitAuth(e) {
    e.preventDefault();
    const name = $('#in-name').value.trim(), pass = $('#in-pass').value, err = $('#auth-err');
    err.textContent = '';
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) { err.textContent = 'Nama 3-16 karakter: huruf, angka, atau _'; return; }
    if (pass.length < 6) { err.textContent = 'Password minimal 6 karakter'; return; }
    if (S.mode === 'register' && pass !== $('#in-pass2').value) { err.textContent = 'Ulangi password tidak sama'; return; }
    const btn = $('#auth-submit'); btn.disabled = true; const old = btn.textContent; btn.textContent = 'Memproses...';
    const r = await api(S.mode === 'login' ? 'api/login' : 'api/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, password: pass }),
    });
    btn.disabled = false; btn.textContent = old;
    if (r.data && r.data.ok) { onAuthed(r.data); return; }
    if (r.data && r.data.error) err.textContent = r.data.error;
    else if (r.error === 'timeout') err.textContent = 'Server lambat merespons. Coba lagi.';
    else if (r.status === 0) err.textContent = 'Tidak bisa terhubung ke server.';
    else err.textContent = 'Server error (HTTP ' + r.status + '). Pastikan file aplikasi ter-upload benar.';
  }

  function onAuthed(d) {
    S.token = d.token; S.name = d.name; S.save = d.save || null; S.money = d.money || 0;
    store.set('cv_token', d.token); store.set('cv_name', d.name);
    $('#in-pass').value = ''; $('#in-pass2').value = '';
    startLoading();
  }

  async function boot() {
    setMode('login');
    $('#tab-login').onclick = () => setMode('login');
    $('#tab-register').onclick = () => setMode('register');
    $('#auth-form').addEventListener('submit', submitAuth);
    $('#auth-switch').onclick = () => { store.del('cv_token'); $('#auth-back').hidden = true; $('#auth-forms').hidden = false; };
    const tok = store.get('cv_token');
    if (tok) {
      const r = await api('api/me', { headers: { Authorization: 'Bearer ' + tok } });
      if (r.data && r.data.ok) {
        $('#auth-back-name').textContent = r.data.name; $('#auth-back-av').textContent = r.data.name.charAt(0);
        $('#auth-back').hidden = false; $('#auth-forms').hidden = true;
        $('#auth-continue').onclick = () => onAuthed({ token: tok, name: r.data.name, save: r.data.save, money: r.data.money });
        let au = null; try { au = sessionStorage.getItem('cv_auto'); } catch (_) {}
        if (au) $('#auth-continue').click();
        return;
      }
      store.del('cv_token');
    }
    const last = store.get('cv_name'); if (last) $('#in-name').value = last;
  }

  // ---------------------------------------------------------------- unduh resource
  function ui(pct, detail, title) {
    pct = Math.max(0, Math.min(1, pct));
    $('#load-bar').style.width = (pct * 100).toFixed(1) + '%';
    $('#load-pct').textContent = Math.round(pct * 100) + '%';
    if (detail !== undefined) $('#load-detail').textContent = detail;
    if (title) S.ldTitle = title;
    $('#load-title').textContent = detail || S.ldTitle || '';   // satu baris: info progres terbaru (mis. 12,3 / 40 MB) bila ada, kalau tidak judul tahap
  }
  const mb = (b) => (b / 1048576).toFixed(2);

  function dlProgress() {
    ui((S.loadedBytes / S.totalBytes) * 0.6, 'Mengunduh ' + mb(S.loadedBytes) + ' / ' + mb(S.totalBytes) + ' MB  ·  ' + S.filesDone + '/' + S.files + ' file');
  }

  /** Unduh satu URL dengan progres byte, ulangi bila gagal (ping tinggi / koneksi putus-putus). */
  async function download(url, tries, asBlob) {
    let lastErr;
    for (let a = 0; a < tries; a++) {
      const ctl = new AbortController(); let timer = setTimeout(() => ctl.abort(), 60000);
      let got = 0;
      try {
        const res = await fetch(url, { signal: ctl.signal, cache: 'no-cache' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const chunks = [];
        if (res.body && res.body.getReader) {
          const rd = res.body.getReader();
          for (;;) {
            const { done, value } = await rd.read();
            if (done) break;
            chunks.push(value); got += value.length; S.loadedBytes += value.length;
            clearTimeout(timer); timer = setTimeout(() => ctl.abort(), 60000);
            dlProgress();
          }
        } else { const buf = await res.arrayBuffer(); chunks.push(new Uint8Array(buf)); got = buf.byteLength; S.loadedBytes += got; }
        clearTimeout(timer);
        return asBlob ? new Blob(chunks, { type: res.headers.get('Content-Type') || 'application/javascript' }) : true;
      } catch (e) {
        clearTimeout(timer); S.loadedBytes = Math.max(0, S.loadedBytes - got); lastErr = e;
        await sleep(400 * (a + 1));
      }
    }
    throw lastErr || new Error('gagal');
  }

  async function pool(items, n, fn) {
    let i = 0;
    const workers = Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k]); } });
    await Promise.all(workers);
  }

  function loadScriptBlob(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob), s = document.createElement('script');
      s.onload = () => { URL.revokeObjectURL(url); resolve(); };
      s.onerror = () => { URL.revokeObjectURL(url); reject(new Error('script error')); };
      s.src = url; document.head.appendChild(s);
    });
  }

  async function loadThree() {
    if (window.THREE && window.THREE.REVISION) return;
    let lastErr;
    for (const src of THREE_SOURCES) {
      try {
        const before = S.loadedBytes;
        const blob = await download(src, src.startsWith('lib/') ? 1 : 2, true);
        if (blob.size < 100000) throw new Error('file terlalu kecil');   // mis. halaman 404 / HTML
        await loadScriptBlob(blob);
        if (window.THREE && window.THREE.REVISION) return;
        S.loadedBytes = before;
      } catch (e) { lastErr = e; }
    }
    throw new Error('Three.js gagal diunduh (' + (lastErr && lastErr.message) + ')');
  }

  async function startLoading() {
    $('#screen-auth').hidden = true; $('#screen-load').hidden = false;
    $('#load-err').textContent = ''; $('#load-retry').hidden = true; $('#load-start').hidden = true;
    S.loadedBytes = 0; S.filesDone = 0;
    try {
      ui(0, 'Mengambil daftar resource...', 'Mengunduh resource game...');
      let files = null;
      const m = await api('api/manifest');
      if (m.data && Array.isArray(m.data)) files = m.data.filter((f) => f && f.p && !/^lib\/three/.test(f.p));
      if (!files || !files.length) files = FALLBACK_FILES.map((p) => ({ p, s: 8000 }));
      S.files = files.length + 1;
      S.totalBytes = files.reduce((a, f) => a + (f.s || 0), 0) + THREE_EST;

      // modul game + css + lain-lain: masuk cache HTTP browser, import() berikutnya langsung dari cache
      await pool(files, 4, async (f) => { await download(f.p, 3, false); S.filesDone++; dlProgress(); });
      await loadThree(); S.filesDone++;
      S.totalBytes = S.loadedBytes; dlProgress();

      ui(0.62, 'Memuat mesin game...', 'Menyiapkan game...');
      const mod = await import('./game/game.js');
      S.mod = mod; S.Net = (await import('./game/net.js')).Net;
      const WM = await import('./game/wallet.js'); S.rp = WM.rp; S.wallet = new WM.Wallet(S.token, S.money || 0);
      const game = new mod.Game(window.THREE, $('#app'), $('#gl'), {
        quality: store.get('cv_quality') || defaultQuality(), wallet: S.wallet,
        user: S.name, onSave: saveProgress, onWorld: saveWorld, onLogout: logout,
      });
      await game.initRenderer();
      S.game = game; window.__cv = game;
      showLobby();
    } catch (e) {
      console.error(e);
      $('#load-err').textContent = 'Gagal: ' + (e && e.message ? e.message : e);
      $('#load-retry').hidden = false; $('#load-retry').onclick = startLoading;
    }
  }

  function logout() { try { sessionStorage.removeItem('cv_auto'); } catch (_) {} store.del('cv_token'); location.reload(); }

  // ---------------------------------------------------------------- lobby
  let roomTimer = null;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  async function refreshRooms() {
    const r = await api('api/rooms', { headers: { Authorization: 'Bearer ' + S.token } });
    const box = $('#lb-list');
    if (!r.data || !Array.isArray(r.data)) { box.innerHTML = '<p class="empty">Tidak bisa memuat daftar host.</p>'; return; }
    const rooms = r.data.filter((x) => x.h !== S.name);
    $('#st-hosts').textContent = r.data.length; $('#st-players').textContent = r.data.reduce((a, x) => a + (x.n || 1), 0);
    if (!rooms.length) { box.innerHTML = '<p class="empty">Belum ada host aktif.<br>Jadilah host dulu!</p>'; return; }
    box.innerHTML = rooms.map((x) => '<div class="room"><span class="avatar">' + esc(String(x.h).charAt(0)) + '</span><div><b>' + esc(x.h) + '</b><small>' + (x.n || 1) + ' pemain</small><small class="rt">Aktif ' + fmtAge(x.t || 0) + '</small></div><button class="btn primary sm2" type="button" data-h="' + esc(x.h) + '">Gabung</button></div>').join('');
    box.querySelectorAll('button').forEach((b) => { b.onclick = () => enter('client', b.dataset.h); });
  }

  // ---------------------------------------------------------------- karakter
  function loadLook() {
    let l = S.save && S.save.look; if (!l) { try { l = JSON.parse(store.get('cv_look_' + S.name) || 'null'); } catch (_) { l = null; } }
    return l;
  }
  async function openChar() {
    const { CharacterEditor } = await import('./game/character-ui.js'); const { cleanLook } = await import('./game/avatar.js');
    S.look = cleanLook(S.look || loadLook(), S.name);
    $('#screen-lobby').hidden = true; $('#screen-char').hidden = false;
    clearInterval(roomTimer);
    const back = () => { if (S.charEd) { S.charEd.dispose(); S.charEd = null; } $('#screen-char').hidden = true; showLobby(); };
    S.charEd = new CharacterEditor(window.THREE, $('#char-box'), {
      name: S.name, look: S.look, onCancel: back,
      onSave: (look) => {
        S.look = look; store.set('cv_look_' + S.name, JSON.stringify(look)); S.save = Object.assign({}, S.save || {}, { look });
        fetch('api/save', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token }, body: JSON.stringify(S.save) }).catch(() => {});
        back();
      },
    });
    S.charEd.start();
  }

  function fmtAge(s) { return s < 60 ? s + ' dtk' : s < 3600 ? Math.floor(s / 60) + ' mnt' : Math.floor(s / 3600) + ' jam'; }
  function updateWallet() {
    const w = S.wallet; if (!w) return;
    const m = $('#lobby-money'); if (m) m.textContent = S.rp(w.money);
    const n = w.gifts.length, b = $('#lb-gift-n'); if (b) { b.hidden = !n; b.textContent = n; } $('#lb-gift').classList.toggle('has', n > 0);
    if (!$('#gift-modal').hidden) drawGifts();
  }
  function giftLabel(g) {
    const base = g.when === 'login' ? 'Hadiah login' : 'Hadiah harian · mulai jam ' + g.time;
    const per = g.perDay || 1, left = g.left == null ? per : g.left;
    return base + (per > 1 ? ' · sisa ' + left + '/' + per + (g.when === 'login' ? ' per login' : ' hari ini') + ' · jeda ' + g.again.replace(':', ' jam ') + ' menit' : '');
  }
  function drawGifts() {
    const box = $('#gift-list'), list = S.wallet.gifts;
    if (!list.length) { box.innerHTML = '<p class="empty">Belum ada hadiah yang bisa diklaim.<br>Cek lagi nanti.</p>'; return; }
    box.innerHTML = list.map((g) => '<div class="gitem"><span class="gi">🎁</span><div><b>' + S.rp(g.amount) + '</b><small>' + esc(giftLabel(g)) + '</small></div><button class="btn primary" type="button" data-id="' + esc(g.id) + '">Klaim</button></div>').join('');
    box.querySelectorAll('button').forEach((b) => {
      b.onclick = async () => {
        b.disabled = true; const msg = $('#gift-msg'); msg.className = 'gmsg'; msg.textContent = 'Mengklaim…';
        const r = await S.wallet.claim(b.dataset.id);
        if (r.ok) { msg.textContent = '+' + S.rp(r.amount) + ' masuk ke saldo!'; } else { msg.className = 'gmsg err'; msg.textContent = r.error; b.disabled = false; S.wallet.refresh(); }
      };
    });
  }
  async function openGifts() {
    const m = $('#gift-modal'); $('#gift-msg').textContent = ''; $('#gift-msg').className = 'gmsg'; m.hidden = false; drawGifts();
    await S.wallet.refresh(); drawGifts();
  }
  function closeGifts() { $('#gift-modal').hidden = true; }

  function showLobby() {
    try { Fit.autoFullscreen && Fit.autoFullscreen(); } catch (_) {}
    $('#screen-load').hidden = true; $('#screen-lobby').hidden = false;
    $('#lobby-name').textContent = S.name; $('#lobby-av').textContent = S.name.charAt(0); $('#lobby-err').textContent = ''; $('#hero-name').textContent = S.name;
    const hasSave = S.save && S.save.seed != null;
    $('#lb-host-cont').hidden = !hasSave;
    $('#lb-host-new').onclick = () => enter('host', null);
    $('#lb-host-cont').onclick = () => enter('host', S.save.seed);
    $('#lb-char').onclick = openChar;
    $('#lb-refresh').onclick = refreshRooms;
    $('#lb-logout').onclick = logout;
    $('#lb-gift').onclick = openGifts; $('#gift-close').onclick = closeGifts;
    $('#gift-modal').onclick = (e) => { if (e.target === $('#gift-modal')) closeGifts(); };
    if (S.wallet && !S.walletBound) { S.walletBound = true; S.wallet.on(updateWallet); }
    if (S.wallet) { updateWallet(); S.wallet.refresh(); S.wallet.start(30000); }
    import('./game/config.js').then((c) => { $('#st-ver').textContent = 'v' + String(c.VERSION).replace(/^v/i, ''); }).catch(() => {});
    refreshRooms(); clearInterval(roomTimer); roomTimer = setInterval(refreshRooms, 3000);
  }

  async function enter(role, arg) {
    clearInterval(roomTimer);
    const g = S.game; g.audio.init();
    $('#screen-lobby').hidden = true; $('#screen-load').hidden = false;
    $('#load-start').hidden = true; $('#load-retry').hidden = true; $('#load-err').textContent = '';
    ui(0.02, 'Menghubungkan ke server...', role === 'host' ? 'Membuat dunia...' : 'Bergabung ke ' + arg + '...');
    const fail = (e) => {
      console.error(e);
      if (S.net) { S.net.onclose = null; S.net.close(); S.net = null; }
      $('#screen-load').hidden = true; $('#screen-lobby').hidden = false;
      $('#lobby-err').textContent = (e && e.message) || 'Gagal';
      refreshRooms(); roomTimer = setInterval(refreshRooms, 3000);
    };
    try {
      const net = S.net = new S.Net(S.token);
      await net.connect();
      let seed, hostName = S.name, save = S.save;
      if (role === 'host') {
        seed = arg != null ? arg : Math.floor(Math.random() * 2147483000) + 1;
        const m = await net.request({ t: 'host', seed }, 'hosted');
        seed = m.seed != null ? m.seed : seed;
      } else {
        const m = await net.request({ t: 'join', h: arg }, 'joined');
        seed = m.seed; hostName = m.host || arg;
      }
      if (save && save.seed !== seed) save = save && role === 'host' ? { s: save.s, ph: save.ph } : { s: save && save.s, ph: save && save.ph };
      g.opts.hostName = hostName; g.opts.look = S.look || loadLook();
      let world = null; if (role === 'host') world = await loadWorld(seed);   // keadaan dunia tersimpan (pohon, apel, loot, api unggun, van)
      await g.enterWorld({ role, seed, save, net, world, progress: (p, t) => ui(p, t) });
      $('#screen-load').hidden = true; $('#hud').hidden = false;
      Fit.immersive();   // masuk layar penuh landscape (bila perangkat sentuh)
      g.start();
    } catch (e) { fail(e); }
  }

  // ---------------------------------------------------------------- keadaan dunia (server, per seed)
  async function loadWorld(seed) {
    try { const r = await fetch('api/world/' + seed, { headers: { Authorization: 'Bearer ' + S.token } }); const d = await r.json(); return d && d.ok ? d.state : null; } catch (_) { return null; }
  }
  let lastWorld = 0;
  function saveWorld(seed, full, state, force) {
    if (!S.token) return;
    const now = Date.now(); if (!force && now - lastWorld < 8000) return; lastWorld = now;
    fetch('api/world/' + seed, { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token }, body: JSON.stringify({ full, state }) }).catch(() => {});
  }

  // ---------------------------------------------------------------- simpan progres (server)
  let lastSave = 0, saving = false;
  function saveProgress(payload, force) {
    if (!S.token) return;
    const now = Date.now();
    if (!force && (saving || now - lastSave < 10000)) return;
    lastSave = now; saving = true;
    fetch('api/save', { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token }, body: JSON.stringify(payload) })
      .catch(() => {}).finally(() => { saving = false; });
  }

  boot();
})();
