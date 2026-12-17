// game.js - pengendali utama multiplayer. HOST menjalankan fisika van (satu van bersama); CLIENT mengirim input & pose lewat server relay
// dan menampilkan snapshot. Pemain bisa turun/naik van, duduk di kursi, melihat 360 derajat. Dunia tak terbatas dari seed room.
import { World } from './terrain.js';
import { Vehicle } from './vehicle.js';
import { Winch, WINCH_RANGE } from './winch.js';
import { Survival } from './survival.js';
import { Weather, LABEL as WX_LABEL, ICON as WX_ICON, temperature } from './weather.js';
import { Rain } from './rain.js';
import { Snowfall, SNOW } from './snow.js';
import { houseLoot, houseWorld, LOOT_RESPAWN_MS } from './houses.js';
import { dropMethods } from './drops.js';
import { lifeMethods } from './life-actions.js';
import { ShopUI } from './ui-shop.js';
import { ITEM_BY_ID, UNSELLABLE } from './items.js';
import { rp } from './wallet.js';
import { BAT } from './vehicle.js';
import { Hotbar } from './hotbar.js';
import { HeldItems, heldSize } from './held-item.js';
import { Fishing, FISH, FISH_RULES, FISH_BY_ID, cookSecs } from './fish.js';
import { isMeat, ovName, ovSecs, ovOut } from './oven-util.js';
import { PhoneSystem } from './phone-sys.js';
import { CHARGE_RADIUS, VAN_CHARGE_PER_S, VAN_DRAW_KW, sunRate } from './phone.js';
import { VAN, GEAR_LABEL, QUALITY, VERSION, hwProfile } from './config.js';
const RES = [{ l: 'Otomatis' }, { l: '360p', px: 360 }, { l: '540p', px: 540 }, { l: '720p (HD)', px: 720 }, { l: '1080p (1K)', px: 1080 }, { l: '1440p (2K)', px: 1440 }, { l: '1620p (3K)', px: 1620 }, { l: '2160p (4K)', px: 2160 }];
import { viewSize, onFit, toggleFullscreen, aspectFov } from './fit.js';
import { TerrainLink } from './terrain-link.js';
import { WorldRenderer } from './render-world.js';
import { VanModel } from './render-van.js';
import { Environment } from './env.js';
import { Fx } from './fx.js';
import { GameAudio } from './audio.js';
import { Minimap } from './minimap.js';
import { Controls } from './controls.js';
import { Avatar, cleanLook, ragAngle } from './avatar.js';
import { Player, FOOT, IN, SEAT } from './player.js';
import { OVEN, SEATS, FLOOR_Y, BOX, DOOR, DOORS, DOOR_BY_ID, EYE_FOOT, surfaceY, doorNear, doorsFromMask, doorsToMask, SCALE, toWorld, toLocal } from './van-layout.js';
import { clamp, wrapAngle } from './util3d.js';
import { buildRodRig } from './rod-rig.js';
import { solarPanels, PANEL_KW, PANELS } from './solar.js';
const AV_ROD = { x: 0, y: -0.58, z: -0.05, rx: 1.94, ry: 0 };   // pemasangan joran di tangan avatar (orang ketiga)
const PB_RANGE = 6;
const fmtN = (x, d) => x.toFixed(d).replace('.', ',');
/** Format daya: W / kW / MW / GW (koma desimal) */
const fmtW = (w) => fmtN(w / 1000, w < 1e7 ? 2 : 0) + ' kW';   // selalu kW

const STEP = 1 / 60;
const SURF = ['road', 'dirt', 'grass', 'mud'];
const tick = () => new Promise((r) => setTimeout(r, 0));
const r2 = (x, n = 2) => +x.toFixed(n);

export class Game {
  constructor(THREE, root, canvas, opts) {
    this.THREE = THREE; this.root = root; this.canvas = canvas; this.opts = opts;
    this.user = opts.user; this.quality = opts.quality || 'medium';
    this.paused = false; this.menuOpen = false; this.started = false;
    this.camMode = 0; this.orbitYaw = 0; this.orbitPitch = 0; this.camHead = 0; this.shake = 0; this.lastDrag = 0;
    this.cache = {}; this.perfLevel = 0; this.perfT = 0; this.fpsAcc = 0; this.fpsN = 0;
    this.handSet = false; this.peers = new Map(); this.remote = new Map(); this.cmdQ = []; this.evOut = [];
    this.snapT = 0; this.sendT = 0; this.saveT = 0; this.noDriverT = 0;
    this.exposure = 1.0;
    this.oven = { on: false, items: [] }; this.pbs = []; this.lootT = new Map(); this.lootKeys = new Set(); this.lootOpen = false; this.pbSeq = 1; this.pbObj = new Map(); this.pbSig = ''; this.dropInit(); this.fishing = new Fishing(); this.fishVis = null; this.doors = { s: false, l: false, r: false }; this.looks = {};
    try { const e = parseFloat(localStorage.getItem('cv_exposure')); if (e > 0.3 && e < 2) this.exposure = e; } catch (_) {}
    this._v3 = null;
  }

  $(s) { return this.root.querySelector(s); }

  // ------------------------------------------------------------------ renderer (sebelum masuk dunia)
  async initRenderer() {
    const THREE = this.THREE, q = QUALITY[this.quality] || QUALITY.medium;
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: (window.devicePixelRatio || 1) < 2, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
    renderer.toneMapping = THREE.LinearToneMapping; renderer.toneMappingExposure = this.exposure;
    if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
    this.audio = new GameAudio();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(66, 1, 0.15, 2500);
    this.camera.rotation.order = 'YXZ';
    this._v3 = new THREE.Vector3(); this._qa = new THREE.Quaternion(); this._qb = new THREE.Quaternion(); this._eu = new THREE.Euler(0, 0, 0, 'YXZ');
    this.resIdx = 0;
    try { const r = parseInt(localStorage.getItem('cv_res'), 10); if (r >= 0 && r < RES.length) this.resIdx = r; } catch (_) {}
    this.resize();
    onFit(() => this.resize());   // ukuran viewport nyata (rotasi, fullscreen, bar alamat) dikelola fit.js
  }

  /** Resolusi render: 'Otomatis' = piksel asli layar (maks. q.dpr); selain itu tinggi render tetap (sisi pendek layar) -> mis. 720 = 720p. */
  /** Otomatis: baca spek perangkat, pilih resolusi satu tingkat di bawah resolusi layar (lemah: dua tingkat; desktop kuat: asli). Mengembalikan tinggi render (px) atau 0 = asli. */
  autoPx() {
    const dpr = window.devicePixelRatio || 1, sw = (screen.width || innerWidth) * dpr, sh = (screen.height || innerHeight) * dpr, native = Math.min(sw, sh);
    const hw = hwProfile(), coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (hw.tier === 2 && (!coarse || native <= 1100)) return 0;            // CPU+RAM+GPU kuat -> resolusi asli
    const steps = RES.filter((r) => r.px).map((r) => r.px);
    let i = steps.filter((p) => p < native - 1).length - 1;                // indeks preset terbesar yang < resolusi layar
    i -= hw.tier === 0 ? 2 : hw.tier === 1 && coarse ? 1 : 0;              // CPU/RAM/GPU lemah: turun dua tingkat; sedang di HP: satu
    return steps[Math.max(0, i)];
  }
  resLabel() { const r = RES[this.resIdx] || RES[0]; if (r.px) return r.l; const a = this.autoPx(); return 'Otomatis (' + (a ? a + 'p' : 'asli') + ')'; }
  applyRes(w, h) {
    const r = RES[this.resIdx] || RES[0], native = Math.min(window.devicePixelRatio || 1, (this.q && this.q.dpr) || 3);
    const px = r.px || this.autoPx();
    let pr = px ? px / Math.max(1, Math.min(w, h)) : native;
    if (!r.px) pr = Math.min(pr, native);                                  // otomatis tidak pernah melebihi piksel asli
    pr = Math.min(pr, 6, 8192 / Math.max(w, h));
    this.renderer.setPixelRatio(pr);
  }
  setRes(i) {
    this.resIdx = clamp(i, 0, RES.length - 1); this.resize();
    const v = this.$('#m-res-val'); if (v) v.textContent = this.resLabel();
    try { localStorage.setItem('cv_res', String(this.resIdx)); } catch (_) {}
  }

  resize() {
    const { w, h } = viewSize();
    this.applyRes(w, h);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.fovMin = aspectFov(w / h); this.camera.updateProjectionMatrix();
    if (this.fx) this.fx.setScale(this.renderer.domElement.height, this.camera.fov);
  }

  // ------------------------------------------------------------------ masuk dunia
  /** opts: {role:'host'|'client', seed, save, net, progress(p,text)} */
  async enterWorld(o) {
    const THREE = this.THREE, progress = o.progress || (() => {});
    this.role = o.role; this.seed = o.seed; this.net = o.net;
    const base = QUALITY[this.quality] || QUALITY.medium;
    const q = this.q = Object.assign({}, base, { particles: this.quality === 'low' ? 140 : 280 });
    progress(0.05, 'Membangun dunia (seed ' + o.seed + ')...');
    try { const f = parseInt(localStorage.getItem('cv_far'), 10); if (f >= 4 && f <= 16) q.far = f; } catch (_) {}
    try { if (!localStorage.getItem('cv_far')) { const t = hwProfile().tier; q.far = t === 0 ? 8 : t === 1 ? 12 : q.far; if (t === 0) q.treeFrac = Math.min(q.treeFrac, 0.25); } } catch (_) {}   // jarak render otomatis menurut CPU/GPU/RAM
    q.viewDist = q.far * 128;
    this.world = new World(o.seed);
    const w = this.world;
    const ws = o.world && typeof o.world === 'object' ? o.world : null; this._ws = ws; this.seed = o.seed;   // keadaan dunia tersimpan di server (per seed)
    if (ws && this.role === 'host') { if (Array.isArray(ws.fl)) for (const k of ws.fl.slice(0, 30000)) if (typeof k === 'string') w.felled.add(k); if (Array.isArray(ws.pt)) for (const r of ws.pt.slice(0, 6000)) if (Array.isArray(r) && r.slice(0, 6).every((q) => typeof q === 'number' && isFinite(q))) w.plantTree({ x: r[0], z: r[1], kind: r[2], th: r[3], tone: r[4], ts: r[5] }); }
    this.surv = new Survival(); this.me = new Player(this.user);
    this.winches = { front: new Winch('front'), rear: new Winch('rear') };
    const save = o.save || null;
    if (save && save.s) this.surv.fromSave(save.s);

    if (this.role === 'host') {
      this.veh = new Vehicle();
      const sv = ws && ws.v ? ws.v : save && save.v && save.seed === o.seed ? save.v : null;
      if (sv && isFinite(sv.x + sv.z)) { this.veh.placeAt(sv.x, sv.z, sv.h || 0, w); if (w.nearObs(sv.x, sv.z, 2)) this.veh.placeAt(w.spawn.x, w.spawn.z, w.spawn.heading, w); this.veh.fuel = clamp(sv.f == null ? 80 : sv.f, 0, VAN.FUEL_MAX); }
      else { this.veh.placeAt(w.spawn.x, w.spawn.z, w.spawn.heading, w); this.veh.fuel = 80; }
      this.veh.gear = 0; this.veh.engineOn = this.veh.fuel > 0; this.vs = this.veh;
      const pbL = ws && Array.isArray(ws.pb) ? ws.pb : save && save.seed === o.seed && Array.isArray(save.pb) ? save.pb : null, dpL = ws && Array.isArray(ws.dp) ? ws.dp : save && save.seed === o.seed && Array.isArray(save.dp) ? save.dp : null;
      if (pbL) {   // powerbank yang ditaruh tetap di tempat terakhirnya
        for (const a of pbL.slice(0, 12)) if (Array.isArray(a) && [a[1], a[2], a[3]].every((q) => typeof q === 'number' && isFinite(q))) this.pbs.push({ id: this.pbSeq++, loc: a[0] === 'v' ? 'v' : 'w', x: a[1], y: a[2], z: a[3], r: +a[4] || 0, e: clamp(+a[5] || 0, 0, 100), sp: 0 });
      }
      if (dpL) {     // barang yang ditaruh tetap di tempatnya
        for (const a of dpL.slice(0, 80)) if (Array.isArray(a) && ITEM_BY_ID[a[5]] && [a[1], a[2], a[3]].every((q) => typeof q === 'number' && isFinite(q))) this.drops.push({ id: this.dpSeq++, loc: a[0] === 'v' ? 'v' : 'w', x: a[1], y: a[2], z: a[3], r: +a[4] || 0, item: a[5], n: clamp(a[6] | 0, 1, 99), w: Array.isArray(a[7]) ? a[7].slice(0, 99).map(Number).filter(isFinite) : [] });
      }
      this.me.sit(0);
      this.camMode = 1;
      this.bindNetHost();
    } else {
      progress(0.08, 'Menunggu data dari host...');
      this.vc = this.makeClientState();
      this.vs = this.vc;
      this.bindNetClient();
      const got = await new Promise((res) => { this.firstSnap = res; setTimeout(() => res(false), 12000); });
      if (!got) throw new Error('Host tidak mengirim data (mungkin host sudah keluar)');
      const p = toWorld(this.vc, 2.5, 0, { x: 0, z: 0 });
      this.me.placeFoot(p.x, p.z, this.vc.heading - Math.PI / 2, w);
      this.camMode = 0;
      if (Math.abs(this.vt.v) > 1.5) {            // van sedang melaju: muncul di dalam van (kursi kosong, atau lorong)
        const free = [1, 2, 3, 4, 5].find((id) => !this.seatOccupied(id));
        if (free !== undefined) this.me.sit(free); else { this.me.mode = IN; this.me.seat = -1; this.me.x = 0.2; this.me.z = -0.1; this.me.y = FLOOR_Y; this.me.yaw = 0; }
      }
    }
    this.camHead = this.vs.heading;

    progress(0.12, 'Membuat grafik...');
    this.wr = new WorldRenderer(THREE, w, q, this.scene);
    this.wr.tw = new TerrainLink(o.seed);   // data medan dihitung di Worker; bila gagal otomatis sinkron
    this.env = new Environment(THREE, this.scene, this.renderer, q);
    this.weather = new Weather(); this.rain = new Rain(THREE, this.scene); this.snowfall = new Snowfall(THREE, this.scene);   // cuaca acak; klien mengikuti host lewat snapshot
    this.model = new VanModel(THREE, this.scene, q);
    this.fx = new Fx(THREE, this.scene, q); this.fx._world = w; this.lifeInit();
    if (ws && this.role === 'host') this.restoreWorld(ws);
    this.mini = new Minimap(this.$('#mini'), w);
    this.look = cleanLook(this.opts.look, this.user); this.myAv = new Avatar(THREE, this.user, this.look); this.scene.add(this.myAv.root); this.myAv.setTagVisible(false);
    this.resize();
    this.env.setViewDist(q.viewDist);
    this.scene.fog.near = 220;

    // muat chunk di sekitar van (bertahap supaya layar loading tetap bergerak)
    const list = this.wr.preload(this.vs.x, this.vs.z);
    for (let i = 0; i < list.length; i++) {
      this.wr.buildOne(list[i][1], list[i][2], list[i][3]);
      progress(0.15 + (i / list.length) * 0.8, 'Membuat medan ' + (i + 1) + '/' + list.length);
      if (i % 12 === 11) await tick();
    }
    this.wr.rebuildPools(); this.wr.dirty = false;
    this.model.update(this.vs, 0.016);
    this.bindUI();
    { const v = this.$('#ver-js'); if (v) v.textContent = 'js v' + VERSION; }
    this.phoneSys = new PhoneSystem(this, save && save.ph);
    this.updateCamera(0.016, true);
    this.env.update(0.016, this.surv.time, this.camera);
    try { this.renderer.compile(this.scene, this.camera); } catch (_) {}
    this.renderer.render(this.scene, this.camera);
    progress(1, 'Siap!');
  }


  makeClientState() {
    return { x: 0, z: 0, heading: 0, y: 0, v: 0, vl: 0, omega: 0, accel: 0, pitch: 0, roll: 0, steerAngle: 0, gear: 0, engineOn: true, fuel: 50, rpm: 900,
      wheelSpin: 0, wheelRot: 0, susp: [0, 0, 0, 0], slip: 0, drift: false, stuck: false, braking: false, lights: false, speedKmh: 0, surface: { type: 'road' }, events: [], hand: false, _init: false };
  }

  // ------------------------------------------------------------------ jaringan: HOST
  bindNetHost() {
    const n = this.net; if (!n) return;
    n.on('peer+', (m) => { this.peers.set(m.p, { name: m.p, pose: [FOOT, -1, 0, 0, 0, 0, 0, 0], inp: [0, 0, 0, 0, 0, 0, 0], ss: 1, last: performance.now() }); this.toast(m.p + ' bergabung'); });
    n.on('peer-', (m) => { this.peers.delete(m.p); if (this.phoneSys) this.phoneSys.dropPeer(m.p); this.dropRemote(m.p); this.toast(m.p + ' keluar'); });
    n.on('c', (m) => this.onClientMsg(m.f, m.d));
    n.onclose = () => this.onDisconnect();
  }

  onClientMsg(name, d) {
    let p = this.peers.get(name);
    if (!p) { p = { name, pose: [FOOT, -1, 0, 0, 0, 0, 0, 0], inp: [0, 0, 0, 0, 0, 0], ss: 1, last: 0 }; this.peers.set(name, p); }
    p.last = performance.now();
    if (d.lk) { this.looks[name] = cleanLook(d.lk, name); this.lookDirty = true; const r = this.remote.get(name); if (r) r.av.setLook(this.looks[name]); }
    if (Array.isArray(d.p) && d.p.length >= 8) {
      const np = d.p;
      if (np[0] === SEAT && this.seatTaken(np[1], name)) { this.net.send({ t: 'to', p: name, d: { deny: np[1], toast: 'Kursi sudah terisi' } }); np[0] = IN; np[1] = -1; }
      p.pose = np;
    }
    if (Array.isArray(d.i)) p.inp = d.i;
    if (this.phoneSys) this.phoneSys.onPeerData(name, d);
    if (typeof d.ss === 'number') p.ss = d.ss; p.sl = d.sl | 0;
    if (Array.isArray(d.c)) for (const cmd of d.c) this.execCmd(name, cmd);
  }

  seatTaken(id, except) {
    if (id < 0) return false;
    if (except !== this.user && this.me.mode === SEAT && this.me.seat === id) return true;
    for (const p of this.peers.values()) if (p.name !== except && p.pose[0] === SEAT && p.pose[1] === id) return true;
    return false;
  }

  driverName() {
    if (this.role === 'host') {
      if (this.me.mode === SEAT && this.me.seat === 0) return this.user;
      for (const p of this.peers.values()) if (p.pose[0] === SEAT && p.pose[1] === 0) return p.name;
      return null;
    }
    return this.drv || null;
  }

  get door() { return this.doors.s; }   // kompatibilitas: pintu geser
  set door(v) { this.doors.s = !!v; }
  get anyDoor() { const d = this.doors; return d.s || d.l || d.r; }

  poseOf(name) { return name === this.user ? this.me.pose() : (this.peers.get(name) || {}).pose; }

  /** HOST: buka/tutup pintu `id` (s = geser kiri, l/r = pintu depan). Hanya dari dekat pintu (luar atau dalam); buka hanya saat van hampir berhenti. */
  doorCmd(sender, id, open) {
    const pose = this.poseOf(sender), d = DOOR_BY_ID[id]; if (!pose || !d) return null;
    let near = false;
    if (pose[0] === FOOT) { const l = toLocal(this.veh, pose[2], pose[4], { x: 0, z: 0 }); near = l.x * d.side > 0 && Math.abs(l.x) < BOX.hx + 1.8 && Math.abs(l.z - d.z) < d.hz + 1.0; }
    else if (pose[0] === IN) near = pose[2] * d.side > 0.1 && Math.abs(pose[4] - d.z) < d.hz + 0.45;
    else if (pose[0] === SEAT) near = d.seat === pose[1];
    if (!near) return 'Dekati ' + d.name.toLowerCase();
    if (open && Math.abs(this.veh.v) > 2) return 'Berhenti dulu untuk membuka pintu';
    this.doors[id] = open; return null;
  }

  nearVanPose(pose) {
    if (!pose) return false;
    if (pose[0] !== FOOT) return true;
    return Math.hypot(pose[2] - this.vs.x, pose[4] - this.vs.z) < 28;
  }

  /** HOST: hitung daya tiap panel (solar.js) dari jam, cuaca, kemiringan/arah van, bayangan pohon, suhu. Hasil di-cache untuk HUD & disinkronkan ke klien. */
  solarCalc(dt) {
    const v = this.veh, w = this.weather;
    this._cnT = (this._cnT || 0) - dt; if (this._cnT <= 0 || this._cn == null) { this._cnT = 0.4; this._cn = this.world.canopyAt(v.x, v.z); }
    const r = solarPanels({ hour: this.surv.time, cloud: w ? w.cloud : 0, rain: w ? w.rain : 0, snowFall: w ? w.snow : 0, snowCover: w ? w.cover : 0, temp: this.temp, heading: v.heading, pitch: v.pitch, roll: v.roll, x: v.x, z: v.z, canopy: this._cn, t: performance.now() / 1000 });
    this.solarP = r.p; this.solarT = r.total; return r.total;
  }
  /** Daya total panel (kW) - host: hasil hitung; klien: dari snapshot. */
  solarKW() { return this.solarT || 0; }
  /** Daya powerbank agar mengisi tepat 1% baterai per detik NYATA (0->100% = 100 dtk), dalam kW setara. */
  pbPowerKW() { return 1 / (BAT.PCT_PER_KWS * ((this.vs && this.vs.timeK) || BAT.TIME_K)); }

  // ------------------------------------------------------------------ rumah & loot
  /** HOST: 'lt:idRumah:slot' ambil satu slot loot (sekali; isi ulang setelah LOOT_RESPAWN_MS). */
  lootCmd(sender, cmd) {
    const p = cmd.split(':'), pose = this.poseOf(sender); if (!pose) return null;
    if (pose[0] !== FOOT) return 'Turun dari van dulu';
    const h = this.world.housesNear(pose[2], pose[4], 24).find((q) => q.id === p[1]);
    if (!h) return 'Terlalu jauh dari rumah';
    const l = houseLoot(h, this.seed)[+p[2]]; if (!l) return null;
    { const sp = this._layoutOf(h).spots[l.spot], w = houseWorld(h, sp.x, sp.z, sp.y); if (Math.hypot(w.x - pose[2], w.z - pose[4]) > 4.5) return 'Terlalu jauh dari barang'; }
    const key = h.id + ':' + (+p[2]); if (this.lootT.has(key)) return 'Sudah diambil pemain lain';
    this.lootT.set(key, Date.now() + LOOT_RESPAWN_MS); this.lootKeys = new Set(this.lootT.keys());
    this.replyData(sender, { give: [l.id, l.n], toast: 'Dapat ' + ITEM_BY_ID[l.id].name + (l.n > 1 ? ' x' + l.n : '') });
    return null;
  }

  /** HOST: jalankan perintah dari pemain. */
  execCmd(sender, cmd) {
    const v = this.veh; let msg = null;
    const isDrv = this.driverName() === sender;
    switch (cmd) {
      case 'g+': case 'g-': if (!isDrv) { msg = 'Duduk di kursi sopir dulu'; break; } { const r = v.shift(cmd === 'g+' ? 1 : -1); if (!r.ok) msg = r.msg; } break;
      case 'eng': if (!isDrv) { msg = 'Duduk di kursi sopir dulu'; break; } { const r = v.toggleEngine(); msg = r.msg; } break;
      case 'door+': case 'door-': case 'dl+': case 'dl-': case 'dr+': case 'dr-': { const id = cmd[1] === 'o' ? 's' : cmd[1]; msg = this.doorCmd(sender, id, cmd[cmd.length - 1] === '+'); break; }
      case 'lig': if (!this.nearVanPose(this.poseOf(sender))) break; if (!v.lights && v.fuel <= 0) { msg = 'Baterai habis, lampu tidak bisa menyala'; break; } v.lights = !v.lights; msg = v.lights ? 'Lampu menyala' : 'Lampu mati'; break;
      case 'hot': if (!this.nearVanPose(this.poseOf(sender))) break; if (!v.heater && v.fuel <= 0) { msg = 'Baterai habis, pemanas tidak bisa menyala'; break; } v.heater = !v.heater; msg = v.heater ? 'Pemanas menyala (menjaga 30°C)' : 'Pemanas mati'; break;
      case 'hand': if (!isDrv) { msg = 'Duduk di kursi sopir dulu'; break; } this.handSet = !this.handSet; msg = this.handSet ? 'Rem tangan: AKTIF' : 'Rem tangan: lepas'; break;
      case 'oven': if (!this.nearVanPose(this.poseOf(sender))) break; if (!this.oven.on && v.fuel <= 0) { msg = 'Baterai habis, oven tidak bisa menyala'; break; } this.oven.on = !this.oven.on; msg = this.oven.on ? 'Oven listrik menyala' : 'Oven listrik mati'; break;
      case 'hand1': this.handSet = true; break;
      default: {
        if (cmd.startsWith('ovp:') || cmd.startsWith('ovt:') || cmd.startsWith('ovc:') || cmd === 'ova') { msg = this.ovenCmd(sender, cmd); break; }
        if (cmd.startsWith('pbp:') || cmd.startsWith('pbt:')) { msg = this.pbCmd(sender, cmd); break; }
        if (cmd.startsWith('lt:')) { msg = this.lootCmd(sender, cmd); break; }
        if (cmd.startsWith('dpp:') || cmd.startsWith('dpt:')) { msg = this.dropCmd(sender, cmd); break; }
        if (['atk', 'lit', 'cfb', 'cfa', 'dou', 'apl', 'pln'].includes(cmd.split(':')[0])) { this.lifeCmd(sender, cmd).then((m) => { if (m) this.replyTo(sender, m); }); break; }
        const mm = /^([fr]):(fire|reel)$/.exec(cmd);
        if (!mm) break;
        if (!this.nearVanPose(this.poseOf(sender))) { msg = 'Terlalu jauh dari van'; break; }
        const w = this.winches[mm[1] === 'f' ? 'front' : 'rear'];
        let r;
        if (mm[2] === 'fire') r = w.state === 'idle' ? w.fire(v, this.world) : w.release();
        else { r = w.toggleReel(); if (r.ok && w.reeling) this.winches[mm[1] === 'f' ? 'rear' : 'front'].stop(); }
        msg = r.msg;
      }
    }
    if (msg) this.replyTo(sender, msg);
  }

  replyTo(name, msg) { this.replyData(name, { toast: msg }); }
  replyData(name, d) { if (name === this.user) this.applyReply(d); else if (this.net) this.net.send({ t: 'to', p: name, d }); }
  applyReply(d) {
    if (d.toast) this.toast(d.toast, 2600);
    if (d.give) { const gid = d.give[0], gw = d.give[2]; if (typeof gid === 'string' && gid.startsWith('ikan_') && Array.isArray(gw) && gw.length) { for (const w of gw) this.surv.fishAdd(gid.slice(5), w); } else this.surv.add(gid, d.give[1]); this.hotbar.sig = ''; this.save(false); this.audio.blip(660, 0.08, 'sine', 0.1); if (this.ui) this.ui.refresh(); }
    if (d.dmg) this.takeDamage(d.dmg); if (d.rag) this.startRagdoll(d.rag[0], d.rag[1], d.rag[2], d.rag[3]); if (d.burn) this.setBurn(); if (d.wake) { this.surv.wake(); this.toast('Pagi hari! Semua bangun'); }
    if (d.tb) { this.surv.tb[d.tb[0]] = Math.max(0, this.toolBat(d.tb[0]) + d.tb[1]); this.hotbar.sig = ''; }
    if (d.consume) { this.surv.take(d.consume); if (this.ui) this.ui.refresh(); }
    if (d.deny !== undefined && this.me.mode === SEAT && this.me.seat === d.deny) { this.me.stand(); this.camReset(); }
  }

  // ------------------------------------------------------------------ jaringan: CLIENT
  bindNetClient() {
    const n = this.net;
    n.on('s', (m) => this.onSnap(m.d));
    n.on('m', (m) => {
      const dd = m.d || {};
      if (dd.px && this.phoneSys) this.phoneSys.onMsg(dd.px);
      this.applyReply(dd);
    });
    n.on('closed', () => this.onDisconnect('Host menutup dunia'));
    n.onclose = () => this.onDisconnect();
  }

  onSnap(d) {
    const t = d.v; if (!t) return;
    this.vt = { x: t[0], z: t[1], h: t[2], y: t[3], v: t[4], vl: t[5], pitch: t[6], roll: t[7], steer: t[8], gear: t[9], eng: !!t[10], lights: !!t[11], fuel: t[12], rpm: t[13], hand: !!t[14], omega: t[15], accel: t[16], spin: t[17], brake: !!t[18], stuck: !!t[19], surf: t[20], susp: t[21] || [0, 0, 0, 0] };
    this.vtT = performance.now();
    if (this.phoneSys) this.phoneSys.onSnap(d);
    if (d.wx && this.weather) this.weather.set(d.wx);
    if (typeof d.nk === 'number') this.vs.netKW = d.nk; if (d.ht !== undefined) { this.vc.heater = !!d.ht; this.vc.heatKW = d.hk || 0; } if (Array.isArray(d.sp)) { this.solarP = d.sp; this.solarT = d.sp.reduce((a, b) => a + b, 0); } if (Array.isArray(d.lt)) this.lootKeys = new Set(d.lt); if (Array.isArray(d.dp)) this.drops = d.dp.map((a) => ({ id: a[0], loc: a[1], x: a[2], y: a[3], z: a[4], r: a[5], item: a[6], n: a[7] })); if (Array.isArray(d.pb)) this.pbs = d.pb.map((a) => ({ id: a[0], loc: a[1], x: a[2], y: a[3], z: a[4], r: a[5], e: a[6] || 0, sp: a[7] || 0 })); if (this.oven) { this.oven.on = !!d.ov; if (Array.isArray(d.ovi)) this.oven.items = d.ovi.map((a) => ({ id: a[0], w: a[1], t: a[2], c: a[3] ? 1 : 0 })); }
    this.lifeSnapApply(d); this.surv.time = d.tm; this.doors = doorsFromMask(d.dr | 0); this.drv = d.drv || null; this.handSet = !!d.hs;
    const vc = this.vc;
    if (!vc._init) { vc._init = true; vc.x = t[0]; vc.z = t[1]; vc.heading = t[2]; vc.y = t[3]; vc.pitch = t[6]; vc.roll = t[7]; if (this.firstSnap) { this.firstSnap(true); this.firstSnap = null; } }
    ['front', 'rear'].forEach((id, i) => {
      const a = d.w[i], w = this.winches[id];
      w.state = a[0] === 0 ? 'idle' : a[0] === 1 ? 'extending' : 'attached'; w.reeling = !!a[1];
      w.endX = a[2]; w.endY = a[3]; w.endZ = a[4]; w.dist = a[6]; w.L = a[6] + a[5]; w.extendT = 0.1;
    });
    if (d.lk) for (const nm in d.lk) { if (nm === this.user) continue; const l = cleanLook(d.lk[nm], nm); const old = this.looks[nm]; this.looks[nm] = l; const r = this.remote.get(nm); if (r && JSON.stringify(old) !== JSON.stringify(l)) r.av.setLook(l); }
    this.remotePoses = d.p || [];
    for (const e of d.ev || []) {
      if (e[0] === 'h') { vc.events.push({ type: 'hit', strength: e[1] }); this.audio && this.audio.thud(e[1]); this.shake = Math.max(this.shake, 0.1 + e[1] * 0.4); }
      else if (e[0] === 'L') this.lifeEvent(e.slice(1));
      else if (e[0] === 'att') this.audio && this.audio.attach();
      else if (e[0] === 'arr') this.audio && this.audio.arrive();
      else if (e[0] === 'give') { if (e[1] === this.user && ITEM_BY_ID[e[2]]) { this.surv.add(e[2]); if (e[2] === 'powerbank') this.surv.pbPush(e[3]); else if (e[2].startsWith('ikan_')) { this.surv.take(e[2]); this.surv.fishAdd(e[2].slice(5), e[3]); } this.save(false); this.ui.refresh(); } }
      else if (e[0] === 'take') { if (e[1] === this.user && e[2] === 'powerbank') { this.surv.take(e[2]); this.surv.pbPop(); this.hotbar.sig = ''; this.save(false); this.ui.refresh(); } }
      else if (e[0] === 'gas') this.toast('Baterai habis! Tunggu matahari mengisi daya', 4000);
    }
    this.applyRemotes(this.remotePoses);
  }

  stepClientVan(dt) {
    const vc = this.vc, t = this.vt; if (!t) return;
    const age = Math.min(0.25, (performance.now() - this.vtT) / 1000), s = Math.sin(t.h), c = Math.cos(t.h);
    const tx = t.x + (s * t.v - c * t.vl) * age, tz = t.z + (c * t.v + s * t.vl) * age;
    const k = Math.min(1, dt * 14);
    if (Math.hypot(tx - vc.x, tz - vc.z) > 12) { vc.x = tx; vc.z = tz; } else { vc.x += (tx - vc.x) * k; vc.z += (tz - vc.z) * k; }
    vc.heading += wrapAngle(t.h + t.omega * age - vc.heading) * k;
    vc.y += (t.y - vc.y) * k; vc.pitch += (t.pitch - vc.pitch) * k; vc.roll += (t.roll - vc.roll) * k; vc.steerAngle += (t.steer - vc.steerAngle) * Math.min(1, dt * 10);
    vc.v = t.v; vc.vl = t.vl; vc.omega = t.omega; vc.accel = t.accel; vc.gear = t.gear; vc.engineOn = t.eng; vc.lights = t.lights; vc.fuel = t.fuel; vc.rpm += (t.rpm - vc.rpm) * Math.min(1, dt * 8);
    for (let i = 0; i < 4; i++) vc.susp[i] += (t.susp[i] - vc.susp[i]) * Math.min(1, dt * 16);
    vc.slip = Math.abs(Math.atan2(t.vl, Math.max(Math.abs(t.v), 2))); vc.drift = Math.abs(t.v) > 5 && vc.slip > 0.22;
    vc.wheelSpin = t.spin; vc.braking = t.brake; vc.stuck = t.stuck; vc.hand = t.hand;
    vc.wheelRot += (t.v / 0.42) * dt + t.spin * 18 * dt; vc.speedKmh = Math.abs(t.v) * 3.6; vc.surface = { type: SURF[t.surf] || 'road' };
  }

  onDisconnect(msg) {
    if (this._dc) return; this._dc = true;
    this.toast(msg || 'Koneksi terputus. Kembali ke lobby...', 4000);
    this.save(true);
    setTimeout(() => { try { sessionStorage.setItem('cv_auto', '1'); } catch (_) {} location.reload(); }, 2200);
  }

  // ------------------------------------------------------------------ pemain jarak jauh
  applyRemotes(list) {
    const seen = new Set();
    for (const a of list) {
      const name = a[0]; if (name === this.user) continue;
      seen.add(name);
      let rec = this.remote.get(name);
      if (!rec) { const av = new Avatar(this.THREE, name, this.looks[name]); this.scene.add(av.root); rec = { av, mode: -1, cur: null, t: null, parent: this.scene }; this.remote.set(name, rec); }
      rec.t = { mode: a[1], seat: a[2], x: a[3], y: a[4], z: a[5], yaw: a[6], pitch: a[7], speed: a[8], held: a[9] || 0, act: a[10] || 0, flags: a[11] || 0 };
      rec.seen = performance.now();
    }
    if (this.role !== 'host') for (const name of [...this.remote.keys()]) if (!seen.has(name)) this.dropRemote(name);
  }

  dropRemote(name) {
    const rec = this.remote.get(name); if (!rec) return;
    if (rec.av.root.parent) rec.av.root.parent.remove(rec.av.root);
    this.remote.delete(name);
  }

  /** Pasang avatar sesuai pose: di luar -> scene (dunia); di dalam -> badan van (lokal). */
  placeAvatar(av, pose, rec, dt) {
    const inVan = pose.mode !== FOOT, parent = inVan ? this.model.body : this.scene;
    const snap = !rec || !rec.cur || rec.mode !== pose.mode;
    if (av.root.parent !== parent) { if (av.root.parent) av.root.parent.remove(av.root); parent.add(av.root); av.root.scale.setScalar(inVan ? 1 / SCALE : 1); }   // badan van diskalakan: avatar dikembalikan ke ukuran manusia
    let c = rec ? rec.cur : null;
    if (!c || snap) { c = { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw }; if (rec) { rec.cur = c; rec.mode = pose.mode; } }
    else { const k = Math.min(1, dt * 12); c.x += (pose.x - c.x) * k; c.y += (pose.y - c.y) * k; c.z += (pose.z - c.z) * k; c.yaw += wrapAngle(pose.yaw - c.yaw) * k; }
    if (!rec) { c.x = pose.x; c.y = pose.y; c.z = pose.z; c.yaw = pose.yaw; }
    const sd = pose.mode === SEAT ? SEATS[pose.seat] : null, bedLie = !!(sd && sd.lie), lying = bedLie || (((pose.flags | 0) & 4) !== 0 && pose.mode !== SEAT);
    av.root.position.set(c.x, c.y + (sd && sd.top ? sd.top : 0), c.z);
    av.root.rotation.y = bedLie ? sd.yaw : c.yaw;
    av.setSit(pose.mode === SEAT && !bedLie, pose.mode === SEAT && pose.seat === 0); av.setLie(lying, bedLie);
    if (pose.act !== undefined) { if (av._act !== undefined && av._act !== pose.act && pose.act) av.trigger(Math.floor(pose.act / 1000)); av._act = pose.act; }
    av.burning = (((pose.flags | 0) & 2) !== 0); { const fl = pose.flags | 0; av.setRag((fl & 8) !== 0 && pose.mode === FOOT, (fl & 16) !== 0, (fl & 32) !== 0); }
    { const hid = pose.held || 0;
      if ((av.heldId || 0) !== hid) {
        if (av === this.myAv) this.avRig = null;
        if (hid === 'pancing' && av === this.myAv) { const rig = this.avRig = buildRodRig(this.THREE); av.setHeld(hid, rig.root); rig.root.position.set(AV_ROD.x, AV_ROD.y, AV_ROD.z); rig.root.rotation.set(AV_ROD.rx, AV_ROD.ry, 0); }
        else av.setHeld(hid, hid ? this.held3d.make(hid, hid === 'pancing' ? 0.95 : 0.2) : null);
      }
    }
    av.update(dt, pose.mode === SEAT ? 0 : pose.speed || 0);
    { const cp = this.camera.position, wp = av.root.getWorldPosition(this._ap || (this._ap = new this.THREE.Vector3())); av.setLod(Math.hypot(wp.x - cp.x, wp.y - cp.y, wp.z - cp.z) > 30); }
  }

  updateAvatars(dt) {
    for (const [name, rec] of this.remote) {
      if (this.role === 'host') { const p = this.peers.get(name); if (!p) { this.dropRemote(name); continue; } const a = p.pose; rec.t = { mode: a[0], seat: a[1], x: a[2], y: a[3], z: a[4], yaw: a[5], pitch: a[6], speed: a[7], held: a[8] || 0, act: a[9] || 0, flags: a[10] || 0 }; }
      if (!rec.t) continue;
      this.placeAvatar(rec.av, rec.t, rec, dt);
    }
    // peer baru di host belum punya avatar
    if (this.role === 'host') for (const p of this.peers.values()) if (!this.remote.has(p.name)) this.applyRemotes([[p.name, ...p.pose]]);
    // avatar sendiri (terlihat hanya di kamera luar)
    const me = this.me, fp = this.camMode === 0;
    this.myAv.setBodyVisible(!fp);
    this.placeAvatar(this.myAv, { mode: me.mode, seat: me.seat, x: me.x, y: me.mode === FOOT ? me.y : FLOOR_Y, z: me.z, yaw: me.yaw, speed: me.speed, held: me.held, act: me.act, flags: me.flags }, null, dt);
  }

  // ------------------------------------------------------------------ UI
  bindUI() {
    this.ctl = new Controls(this.root, this.canvas, {
      gear: (d) => this.doGear(d), engine: () => this.driverCmd('eng'), lights: () => this.doCmd('lig'), heat: () => this.doCmd('hot'), hand: () => { if (Math.abs(this.vs.v) > 3) return; this.driverCmd('hand'); },
      eat: () => this.toggleBag(), phone: () => this.phoneSys && this.phoneSys.toggle(), coffee: () => {},
      sleep: () => this.doSleep(), camera: () => this.cycleCam(), menu: () => this.toggleMenu(), shop: () => this.doShop(),
      winch: (id, act) => this.doWinch(id, act), toggleRemote: () => this.root.classList.toggle('remote-hidden'),
      slot: (i) => this.selectSlot(i),
      enter: () => this.doEnterExit(), exit: () => this.doExit(), doorOpen: () => this.doDoor(true), doorClose: () => this.doDoor(false), doorToggle: () => this.doDoor(), ovenOpen: () => this.ovenOpen(), sit: () => this.doSitStand(), stand: () => this.doStand(),
    });
    this.ui = new ShopUI(this.THREE, this.root, {
      surv: this.surv,
      buy: (id, n) => this.buyItem(id, n), sell: (id, n) => this.sellItem(id, n), money: () => (this.opts.wallet ? this.opts.wallet.money : 0),
      use: (id) => { const r = this.surv.use(id, this.localSpeed()); this.toast(r.msg); r.ok ? this.eatSound(id) : this.audio.warn(); },
      hold: (id) => { this.holdItem(id); this.ui.close(); },
      oven: { get: () => this.oven, put: (fid, idx) => this.ovenPut(fid, idx), putAll: () => this.ovenPutAll(), toggle: () => this.doCmd('oven'), take: (i) => this.doCmd('ovt:' + i), cook: (i) => this.doCmd('ovc:' + i), cookAll: () => this.doCmd('ova') },
      openPhone: () => { this.ui.close(); this.phoneSys.toggle(); },
      close: () => { this.ctl.enabled = true; },
    });
    if (this.opts.wallet) this.opts.wallet.on(() => { if (this.ui.mode === 'shop') this.ui.refresh(); });
    // senter HP: SpotLight di kamera, parameter sama dengan lampu depan van (dibuat sekali, intensitas 0 = mati, agar tidak recompile shader)
    { const T = this.THREE; this.torchL = new T.SpotLight(0xfff0cf, 0, 90, 0.6, 0.5, 1.1); this.torchT = new T.Object3D(); this.torchT.position.set(0, 0, -20); this.torchL.target = this.torchT; this.camera.add(this.torchL); this.camera.add(this.torchT); if (!this.camera.parent) this.scene.add(this.camera); }
    this.torchL.visible = false;
    // lampu mati tidak ikut dihitung shader; kombinasi (lampu depan van, senter) dikompilasi bertahap di latar agar nyala pertama tidak patah-patah
    this._warmLights = () => { const combos = [[1, 0], [0, 1], [1, 1]]; let i = 0; const step = () => { if (i >= combos.length || !this.model || !this.model.spot) return; const [a, b] = combos[i++], sp = this.model.spot, tl = this.torchL, va = sp.visible, vb = tl.visible; sp.visible = !!a; tl.visible = !!b; try { this.renderer.compile(this.scene, this.camera); } catch (e) {} sp.visible = va; tl.visible = vb; setTimeout(step, 3000); }; setTimeout(step, 8000); };
    this._warmLights();
    this.held3d = new HeldItems(this.THREE);
    this.hotbar = new Hotbar(this.root, { surv: this.surv, thumb: (id) => this.ui.thumbs.get(id), select: (i) => this.selectSlot(i), act: (k) => this.heldAct(k), changed: () => this.save(false) });
    this.ui.h.drag = this.hotbar;
    const wake = this.$('#btn-wake'); if (wake) wake.addEventListener('pointerdown', (e) => { e.preventDefault(); this.surv.wake(); });
    // klik hanya sah bila sentuhan/tekan juga bermula di tombol itu (ketukan pembuka menu tidak 'menembus' ke tombol yang muncul di bawah jari)
    const m = (id, fn) => { const el = this.$(id); if (!el) return; let pd = false; el.addEventListener('pointerdown', () => { pd = true; }); el.addEventListener('click', (e) => { if (pd || e.detail === 0) fn(e); pd = false; }); };
    m('#m-resume', () => this.toggleMenu()); 
    m('#m-sound', () => { this.audio.setMuted(!this.audio.muted); this.paintSound(); });
    m('#m-close', () => this.toggleMenu());
    m('#m-bright-dn', () => this.setExposure(this.exposure - 0.1)); m('#m-bright-up', () => this.setExposure(this.exposure + 0.1));
    m('#m-road', () => { this.toRoad(); this.toggleMenu(); }); m('#m-full', () => this.fullscreen());
    m('#m-logout', () => { this.save(true); if (this.net) this.net.send({ t: 'leave' }); this.opts.onLogout && this.opts.onLogout(); });
    m('#m-lobby', () => { this.save(true); if (this.net) this.net.close(); try { sessionStorage.setItem('cv_auto', '1'); } catch (_) {} location.reload(); });
    this.$('#m-far-val').textContent = this.q.far + ' chunk';
    this.$('#m-res-val').textContent = this.resLabel();
    m('#m-res-dn', () => this.setRes(this.resIdx - 1)); m('#m-res-up', () => this.setRes(this.resIdx + 1));
    m('#m-far-dn', () => this.setFar(this.q.far - 1)); m('#m-far-up', () => this.setFar(this.q.far + 1));
    this.paintSound();
    this.$('#m-bright-val').textContent = Math.round(this.exposure * 100) + '%';
    const wb = this.$('#m-road'); if (wb) wb.hidden = this.role !== 'host';
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.save(true); this.saveWorld(true); } });
    window.addEventListener('pagehide', () => { this.save(true); this.saveWorld(true); });
  }

  paintSound() {
    const b = this.$('#m-sound'); if (!b) return; const mu = this.audio.muted;
    b.innerHTML = '<svg class="ic"><use href="#i-' + (mu ? 'mute' : 'vol') + '"/></svg><span>Suara: ' + (mu ? 'mati' : 'hidup') + '</span>';
  }

  setFar(n) {
    n = clamp(n, 4, 16); this.q.far = n; this.wr.F = n; this.wr.dirty = true; this.q.viewDist = n * 128;
    this.env.setViewDist(this.q.viewDist); this.scene.fog.near = Math.min(220, n * 30);
    this.$('#m-far-val').textContent = n + ' chunk';
    try { localStorage.setItem('cv_far', String(n)); } catch (_) {}
  }

  setExposure(e) { this.exposure = clamp(e, 0.4, 1.8); this.renderer.toneMappingExposure = this.exposure; this.$('#m-bright-val').textContent = Math.round(this.exposure * 100) + '%'; try { localStorage.setItem('cv_exposure', String(this.exposure)); } catch (_) {} }

  fullscreen() { toggleFullscreen(); }

  soloHost() { return this.role === 'host' && this.peers.size === 0; }

  /** Penahan ketukan ganda: menu yang baru dibuka tidak boleh langsung ditutup oleh ketukan susulan (mis. saat frame tersendat). */
  _uiGuard() { const n = performance.now(); if (n - (this._uiT || 0) < 450) return true; this._uiT = n; return false; }

  toggleMenu() {
    if (this._uiGuard()) return;
    this.menuOpen = !this.menuOpen;
    this.root.classList.toggle('paused', this.menuOpen);
    this.ctl.enabled = !this.menuOpen;
    this.paused = this.menuOpen && this.soloHost();
    if (this.menuOpen) this.save(true); else this.last = performance.now();
  }

  toast(msg, ms = 2400) {
    const el = this.$('#toast'); if (!el) return;
    el.textContent = msg; el.classList.add('show'); clearTimeout(this._tt); this._tt = setTimeout(() => el.classList.remove('show'), ms);
  }

  localSpeed() { return this.me.mode === FOOT ? 0 : Math.abs(this.vs.v); }
  isDriver() { return this.me.mode === SEAT && this.me.seat === 0; }

  // ---- perintah pemain
  /** Kirim/jalankan perintah ke host. */
  doCmd(cmd) {
    if (this.surv.sleeping) return;
    if (this.role === 'host') this.execCmd(this.user, cmd); else { this.cmdQ.push(cmd); this.flushClient(); }
    this.audio.click();
  }
  driverCmd(cmd) {
    if (this.surv.sleeping) return;
    if (!this.isDriver()) { this.toast('Duduk di kursi sopir dulu'); this.audio.warn(); return; }
    this.doCmd(cmd);
  }
  doGear(d) {
    if (this.surv.sleeping) return;
    if (!this.isDriver()) { this.toast('Duduk di kursi sopir dulu'); this.audio.warn(); return; }
    this.doCmd(d > 0 ? 'g+' : 'g-'); this.audio.shift();
  }
  doWinch(id, act) {
    if (this.surv.sleeping) return;
    if (!this.nearVan()) { this.toast('Dekati van untuk memakai remot derek'); return; }
    this.doCmd((id === 'front' ? 'f:' : 'r:') + act);
  }
  nearVan() { return this.me.mode !== FOOT || this.me.distToVan(this.vs) < 26; }

  toggleBag() {
    if (this.surv.sleeping) return;
    if (this._uiGuard()) return;
    if (this.ui.open) { this.ui.close(); return; }
    this.ctl.enabled = false; this.ui.show('bag'); this._uiT = performance.now();
  }
  doSleep() {
    if (this.surv.sleeping || this.surv.dead) return;
    const m = this.me, vsp = m.mode === FOOT ? m.speed : Math.abs(this.vs.v);
    if (this.surv.energy >= 100) { this.toast('Energi masih penuh, belum bisa tidur'); this.audio.warn(); return; }
    if (m.mode === IN) { const id = this.freeSeatNear(); if (id >= 5) { m.sit(id); this.camReset(); this.camMode = 0; this.flushClient(true); } }   // dekat kasur: langsung rebahan lalu tidur
    const r = this.surv.startSleep(vsp, false);
    this.toast(r.msg); if (!r.ok) { this.audio.warn(); return; }
    if (this.isDriver() && !this.handSet) this.doCmd('hand1');
    this.flushClient(true);
  }
  /** HOST: semua pemain di dunia tidur -> waktu melaju ke pukul 04.00 dalam 8 detik lalu semua bangun. */
  stepSleepSkip(dt) {
    const s = this.surv; let all = s.sleeping && !s.dead;
    if (all) for (const p of this.peers.values()) if (!p.sl) { all = false; break; }
    if (!all) { if (this.skip) { this.skip = null; s.skipRate = 0; } return; }
    if (!this.skip) { let h = (4 - s.time + 24) % 24; if (h < 0.25) h = 24; this.skip = { rate: h / 8, left: 8 }; }
    s.skipRate = this.skip.rate; this.skip.left -= dt;
    if (this.skip.left <= 0) {
      s.time = 4; s.skipRate = 0; this.skip = null; s.wake(); this.toast('Pagi hari! Pukul 04.00');
      for (const p of this.peers.values()) { p.sl = 0; this.replyData(p.name, { wake: 1 }); }
    }
  }

  // ================================================================ memancing & oven
  /** Taruh barang di slot (slot terpilih / slot kosong pertama) dan pegang. */
  holdItem(id) {
    const sv = this.surv; let i = sv.slots.indexOf(id);
    if (i < 0) { i = sv.sel >= 0 && !sv.slots[sv.sel] ? sv.sel : sv.slots.findIndex((x) => !x); if (i < 0) i = sv.sel >= 0 ? sv.sel : 0; sv.setSlot(i, id); }
    sv.sel = i; this.hotbar.sig = ''; this.save(false);
  }
  // ---------------- pengisian HP (v3.40)
  /** Faktor cahaya matahari (0..1; 1 = siang cerah) di titik (x,z): memakai model solar.js (cuaca, awan, bayangan pohon); di bawah atap = 0. */
  sunFactorAt(x, z) {
    if (this.world.roofed && this.world.roofed(x, z)) return 0;
    const w = this.weather;
    const o = solarPanels({ hour: this.surv.time, cloud: w ? w.cloud : 0, rain: w ? w.rain : 0, snowFall: w ? w.snow : 0, snowCover: w ? w.cover : 0, temp: this.temp, heading: 0, pitch: 0, roll: 0, x, z, canopy: this.world.canopyAt(x, z), t: performance.now() / 1000 });
    return clamp(o.total / (PANELS * PANEL_KW) / 0.82, 0, 1);   // 0,82 = keluaran panel datar di siang cerah
  }
  /** Mode isi daya HP pemain ini: di dalam van / radius 16 m = dari baterai van (+1%/dtk); di luar = dari matahari (1% / 2 dtk, makin redup makin lambat). */
  phoneCharge(dt, bat) {
    const none = { mode: '', rate: 0 }, m = this.me, vs = this.vs;
    if (!m || !vs || bat >= 100) return none;
    const inVan = m.mode !== FOOT, near = inVan || Math.hypot(m.x - vs.x, m.z - vs.z) <= CHARGE_RADIUS;
    if (near && (vs.fuel || 0) > 0) return { mode: 'van', rate: VAN_CHARGE_PER_S };
    if (inVan) return none;
    this._sunT = (this._sunT || 0) - dt; if (this._sunT <= 0) { this._sunT = 0.5; this._sunF = this.sunFactorAt(m.x, m.z); }
    const r = sunRate(this._sunF || 0); return r > 0 ? { mode: 'sun', rate: r } : none;
  }
  /** HOST: daya (kW) yang diambil dari baterai van oleh HP semua pemain yang sedang mengisi dari van. */
  phoneDrawKW() {
    const ps = this.phoneSys; if (!ps) return 0;
    let n = ps.phone.charging && ps.phone.chg === 'van' ? 1 : 0;
    for (const k in ps.players) if (k !== this.user && ps.players[k].cv) n++;
    return n * VAN_DRAW_KW;
  }

  // ---------------- powerbank: ditaruh di mana saja (dunia / dalam van), mengisi baterai van 1%/dtk (0->100% dalam 100 dtk) selama tersambung
  // Powerbank punya 4 panel surya di permukaan atas: ditaruh di luar & kena matahari = mengisi sendiri (4 x 16 kW = 64 kW -> penuh 100 dtk nyata);
  // di dalam van terhalang atap (tidak mengisi). Muatan e (%) berkurang 1%/dtk saat mengisi baterai van.
  pbConnected(p) { return (p.e || 0) > 0.01 && (p.loc === 'v' || Math.hypot(p.x - this.vs.x, p.z - this.vs.z) <= PB_RANGE); }
  /** HOST: isi powerbank dari matahari (sistem sama dengan panel van: solar.js) & kuras saat mengisi van. dt = detik nyata. */
  stepPb(dt) {
    const v = this.veh, need = (v.fuel || 0) < 99.95, w = this.weather;
    this._pbAcc = (this._pbAcc || 0) + dt; const sun = this._pbAcc >= 0.25, adt = this._pbAcc; if (sun) this._pbAcc = 0;
    let n = 0;
    for (const p of this.pbs) {
      if (need && this.pbConnected(p)) { p.e = Math.max(0, p.e - dt * 1); n++; }
      if (sun) {
        let kw = 0;
        if (p.loc === 'w' && p.e < 100) {
          p.cnT = (p.cnT || 0) - adt; if (p.cnT <= 0 || p.cn == null) { p.cnT = 1; p.cn = this.world.canopyAt(p.x, p.z); }
          kw = solarPanels({ hour: this.surv.time, cloud: w ? w.cloud : 0, rain: w ? w.rain : 0, snowFall: w ? w.snow : 0, snowCover: w ? w.cover : 0, temp: this.temp, heading: p.r, pitch: 0, roll: 0, x: p.x, z: p.z, canopy: p.cn, t: performance.now() / 1000 }).total;
          p.e = Math.min(100, p.e + kw / (PANEL_KW * 4) * adt);   // 64 kW = 1%/dtk
        }
        p.sp = kw;
      }
    }
    v.pbKW = n ? n * this.pbPowerKW() : 0;
  }
  pbActive() { return (this.vs.fuel || 0) < 99.95 && this.pbs.some((p) => this.pbConnected(p)); }
  nearPb() {
    const m = this.me; if (m.mode === SEAT || this.surv.sleeping || this.ui.open) return null;
    let best = null, bd = 1e9;
    for (const p of this.pbs) {
      const d = p.loc === 'v' ? (m.mode === IN ? Math.hypot(m.x - p.x, m.z - p.z) / 1.0 : 1e9) : (m.mode === FOOT ? Math.hypot(m.x - p.x, m.z - p.z) : 1e9);
      if (d < (p.loc === 'v' ? 1.1 : 2.5) && d < bd) { bd = d; best = p; }
    }
    return best;
  }
  pbAction(k) {
    const m = this.me;
    if (k === 'pbget') { const p = this.nearPb(); if (!p) { this.toast('Tidak ada powerbank di dekatmu'); return; } this.startSwing(10); setTimeout(() => this.doCmd('pbt:' + p.id), 400); return; }
    if (k === 'pbput' && this.surv.held() !== 'powerbank') return;
    if (this.surv.held() !== 'powerbank') return;
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw); let loc, x, z, y;
    if (m.mode === IN) { loc = 'v'; x = clamp(m.x + s * 0.45, -0.85, 0.85); z = clamp(m.z + c * 0.45, -2.5, 1.5); y = surfaceY(x, z); }
    else if (m.mode === FOOT) { loc = 'w'; x = m.x + s * 0.9; z = m.z + c * 0.9; if (this.world.waterAt(x, z) !== null) { this.toast('Tidak bisa menaruh powerbank di air'); this.audio.warn(); return; } y = this.world.height(x, z); }
    else return;
    this.doCmd(['pbp', loc, x.toFixed(2), y.toFixed(3), z.toFixed(2), m.yaw.toFixed(2), this.surv.pbTop().toFixed(1)].join(':'));
  }
  /** HOST: 'pbp:loc:x:y:z:r' taruh powerbank (item dipakai dari pengirim) / 'pbt:id' ambil kembali. */
  pbCmd(sender, cmd) {
    const p = cmd.split(':'), pose = this.poseOf(sender);
    if (p[0] === 'pbp') {
      if (this.pbs.length >= 12) return 'Maksimal 12 powerbank di dunia';
      const loc = p[1] === 'v' ? 'v' : 'w', x = +p[2], y = +p[3], z = +p[4], r = +p[5] || 0;
      if (![x, y, z].every(isFinite)) return null;
      if (loc === 'v' && !this.nearVanPose(pose)) return 'Terlalu jauh dari van';
      let e = +p[6]; e = isFinite(e) ? clamp(e, 0, 100) : 20;
      if (sender === this.user) e = this.surv.pbTop();
      this.pbs.push({ id: this.pbSeq++, loc, x, y, z, r, e, sp: 0 });
      if (sender === this.user) { this.surv.take('powerbank'); this.surv.pbPop(); this.hotbar.sig = ''; this.save(true); this.ui.refresh(); } else this.evOut.push(['take', sender, 'powerbank']);
      return loc === 'v' ? 'Powerbank ditaruh di dalam van (panel surya terhalang atap)' : 'Powerbank ditaruh di bawah matahari: mengisi sendiri. Dekat van = mengisi baterai van';
    }
    const i = this.pbs.findIndex((q) => q.id === +p[1]); if (i < 0) return null;
    const q = this.pbs[i];
    if (pose) { const ok = q.loc === 'v' ? pose[0] !== FOOT : (pose[0] === FOOT && Math.hypot(pose[2] - q.x, pose[4] - q.z) < 4); if (!ok) return 'Terlalu jauh dari powerbank'; }
    this.pbs.splice(i, 1);
    if (sender === this.user) { this.surv.add('powerbank'); this.surv.pbPush(q.e); this.save(true); this.ui.refresh(); } else this.evOut.push(['give', sender, 'powerbank', +q.e.toFixed(1)]);
    return 'Powerbank diambil (' + Math.round(q.e) + '%)';
  }
  /** Sinkronkan model 3D powerbank yang ditaruh (dunia / anak badan van) + LED berkedip saat mengisi. */
  syncPbModels() {
    const sig = this.pbs.map((p) => p.id + p.loc + p.x + p.y + p.z + p.r).join('|');
    if (sig !== this.pbSig && this.model && this.model.body) {
      this.pbSig = sig;
      for (const [id, o] of this.pbObj) if (!this.pbs.some((p) => p.id === id)) { if (o.g.parent) o.g.parent.remove(o.g); this.pbObj.delete(id); }
      const THREE = this.THREE;
      for (const p of this.pbs) {
        let o = this.pbObj.get(p.id);
        if (!o) {
          const g = new THREE.Group(), m = this.held3d.make('powerbank', 0.16), lay = new THREE.Group(); lay.rotation.x = -Math.PI / 2; lay.add(m); g.add(lay);
          const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: 0x38ff8a })); led.position.y = 0.019; g.add(led);
          const cv = document.createElement('canvas'); cv.width = 128; cv.height = 40;
          const tex = new THREE.CanvasTexture(cv), spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false })); spr.scale.set(0.46, 0.144, 1); spr.position.y = 0.3; spr.renderOrder = 9; spr.visible = false; g.add(spr);
          o = { g, led, spr, cv, tex, lbl: '' }; this.pbObj.set(p.id, o);
        }
        const inVan = p.loc === 'v', par = inVan ? this.model.body : this.scene;
        if (o.g.parent !== par) par.add(o.g);
        const up = 0.0155;   // setengah tebal (m)
        if (inVan) { o.g.scale.setScalar(1 / SCALE); o.g.position.set(p.x, p.y + up / SCALE, p.z); } else { o.g.scale.setScalar(1); o.g.position.set(p.x, p.y + up, p.z); }
        o.g.rotation.y = p.r;
      }
    }
    const act = this.pbActive(), t = performance.now() / 1000;
    const me = this.me;
    for (const p of this.pbs) {
      const o = this.pbObj.get(p.id); if (!o) continue;
      const dis = act && this.pbConnected(p), sun = (p.sp || 0) > 0.05;
      o.led.visible = (dis || sun) && Math.sin(t * 6) > -0.3; o.led.material.color.setHex(dis ? 0x38ff8a : 0xffb020);
      // label muatan: tampil bila pemain dekat (dunia: 8 m)
      const wx = p.loc === 'v' ? this.vs.x + 0 : p.x, wz = p.loc === 'v' ? this.vs.z : p.z, near = p.loc === 'w' && Math.hypot(me.x - wx, me.z - wz) < 8;
      o.spr.visible = near;
      if (near) {
        const pc = Math.round(p.e || 0), kw = p.sp || 0, lbl = pc + '|' + (kw >= 0.05 ? Math.round(kw) : 0) + '|' + (dis ? 1 : 0);
        if (lbl !== o.lbl) {
          o.lbl = lbl; const c = o.cv.getContext('2d'); c.clearRect(0, 0, 128, 40);
          c.fillStyle = 'rgba(10,14,20,.72)'; c.fillRect(0, 0, 128, 40);
          c.fillStyle = '#3a4350'; c.fillRect(6, 27, 116, 8); c.fillStyle = pc >= 100 ? '#38ff8a' : (dis ? '#38c6ff' : '#ffb020'); c.fillRect(6, 27, 116 * pc / 100, 8);
          c.fillStyle = '#fff'; c.font = 'bold 17px sans-serif'; c.textAlign = 'left'; c.fillText('⚡ ' + pc + '%', 6, 20);
          c.textAlign = 'right'; c.font = 'bold 13px sans-serif'; c.fillStyle = dis ? '#7dffb0' : '#ffd36b'; c.fillText(dis ? 'ke van' : (kw >= 0.05 ? '+' + Math.round(kw) + ' kW' : (pc >= 100 ? 'penuh' : 'tanpa sinar')), 122, 20);
          o.tex.needsUpdate = true;
        }
      }
    }
  }
  nearOven() { const m = this.me; return m.mode === IN && Math.hypot(m.x - OVEN.x, m.z - OVEN.z) < OVEN.reach; }
  ovenOpen() { if (this.surv.sleeping || this.ui.open || !this.nearOven()) return; this.ctl.enabled = false; this.ui.show('oven'); this._uiT = performance.now(); }
  /** Pemain memasukkan ikan mentah dari tas ke oven (fid = id ikan, idx = urutan di tas). */
  ovenPut(fid, idx) {
    if (!this.nearOven()) { this.toast('Terlalu jauh dari oven'); return false; }
    if (this.oven.items.length >= FISH_RULES.OVEN_SLOTS) { this.toast('Oven penuh (' + FISH_RULES.OVEN_SLOTS + ' ikan)'); this.audio.warn(); return false; }
    const w = isMeat(fid) ? (this.surv.take(fid, 1) ? 1 : null) : this.surv.fishTake(fid, idx); if (w == null) return false;
    const cmd = 'ovp:' + fid + ':' + w; this.hotbar.sig = ''; this.save(true);
    if (this.role === 'host') { const r = this.ovenCmd(this.user, cmd); if (r) this.toast(r, 3000); } else { this.cmdQ.push(cmd); this.flushClient(); }
    this.ui.refresh(); return true;
  }
  ovenPutAll() {
    if (!this.nearOven()) return;
    let n = 0; const base = this.oven.items.length;
    for (const id of Object.keys(this.surv.inv)) { if (!isMeat(id)) continue; while (this.surv.inv[id] && base + n < FISH_RULES.OVEN_SLOTS) { if (!this.ovenPutQuiet(id)) break; n++; } }
    for (const f of FISH) { while (this.surv.inv['ikan_' + f.id] && base + n < FISH_RULES.OVEN_SLOTS) { if (!this.ovenPutQuiet(f.id)) break; n++; } }
    if (!n) this.toast('Tidak ada ikan mentah di tas / oven penuh');
  }
  ovenPutQuiet(fid) { const w = isMeat(fid) ? (this.surv.take(fid, 1) ? 1 : null) : this.surv.fishTake(fid, 0); if (w == null) return false; const cmd = 'ovp:' + fid + ':' + w; if (this.role === 'host') this.ovenCmd(this.user, cmd); else { this.cmdQ.push(cmd); this.flushClient(); } this.hotbar.sig = ''; this.save(true); this.ui.refresh(); return true; }
  /** HOST: ikan masuk oven ('ovp:id:berat') / ambil ikan matang ('ovt:indeks'). Mengembalikan pesan untuk pengirim. */
  ovenCmd(sender, cmd) {
    const o = this.oven, p = cmd.split(':');
    if (p[0] === 'ovp') {
      const meat = isMeat(p[1]), f = meat ? ITEM_BY_ID[p[1]] : FISH_BY_ID[p[1]], w = meat ? 1 : Math.max(0.01, Math.min(200, +p[2] || 0));
      if (!f || meat && !f.rawMeat) return null;
      if (o.items.length >= FISH_RULES.OVEN_SLOTS) {   // penuh: barang (sudah keluar dari tas pengirim) dikembalikan
        if (meat) { if (sender === this.user) { this.surv.add(p[1]); this.save(true); this.ui.refresh(); } else this.evOut.push(['give', sender, p[1]]); }
        else if (sender === this.user) { this.surv.fishAdd(f.id, w); this.save(true); this.ui.refresh(); } else this.evOut.push(['give', sender, 'ikan_' + f.id, w]);
        return 'Oven penuh! Dikembalikan ke tas';
      }
      o.items.push({ id: meat ? p[1] : f.id, w, t: 0, c: 0 });
      return f.name + (meat ? '' : ' (' + w.toFixed(2) + ' kg)') + ' masuk oven. Ketuk Masak';
    }
    if (p[0] === 'ova') { let n = 0; for (const it of o.items) if (it.t < 1 && !it.c) { it.c = 1; n++; } return n ? n + ' item mulai dimasak' + (o.on ? '' : ' — nyalakan oven') : null; }
    if (p[0] === 'ovc') { const it = o.items[+p[1]]; if (!it || it.t >= 1) return null; it.c = it.c ? 0 : 1; return it.c ? (o.on ? 'Mulai memasak ' + ovName(it) : 'Nyalakan oven agar dimasak') : 'Memasak dihentikan'; }
    const i = +p[1], it = o.items[i];
    if (!it || it.t < 1) return it ? 'Ikan belum matang' : null;
    o.items.splice(i, 1);
    const id = ovOut(it);
    if (sender === this.user) { this.surv.add(id); this.save(false); this.ui.refresh(); } else this.evOut.push(['give', sender, id]);
    return (isMeat(it.id) ? ITEM_BY_ID[id].name : ovName(it) + ' panggang') + ' diambil';
  }
  /** HOST: masak ikan selama oven menyala & baterai ada. */
  stepOven(dt) {
    const o = this.oven; if (!o.on || this.veh.fuel <= 0) return;
    for (const it of o.items) if (it.c && it.t < 1) it.t = Math.min(1, it.t + dt / ovSecs(it));   // hanya ikan yang dipilih (c=1) yang dimasak
  }
  /** Titik air di depan pemain (jarak CAST_RANGE) atau null. */
  castTarget() {
    const m = this.me, w = this.world, sy = Math.sin(m.yaw), cy = Math.cos(m.yaw), [a, b] = FISH_RULES.CAST_RANGE;
    for (let d = a; d <= b; d += 0.75) { const x = m.x + sy * d, z = m.z + cy * d, y = w.waterAt(x, z); if (y !== null && w.waterAt(x + sy * 0.8, z + cy * 0.8) !== null) return { x, z, y }; }
    return null;
  }
  fishAction(k) {
    const f = this.fishing, m = this.me;
    if (k === 'cast') {
      if (m.mode !== FOOT) { this.toast('Berdiri di luar van untuk memancing'); return; }
      const t = this.castTarget(); if (!t) { this.toast('Arahkan ke air sungai (3–15 m di depan)'); this.audio.warn(); return; }
      f.cast(t.x, t.z, t.y); for (const r of [this.fpRig, this.avRig]) if (r) r.cast(); this.fishFly = -0.42 / 0.55;   // kail terbang setelah ayunan melecut
      this.toast('Kail dilempar. Tunggu ikan memakan kail…'); this.audio.click();
    } else {
      const r = f.reel(); for (const rr of [this.fpRig, this.avRig]) if (rr) rr.tap();
      if (r === 'empty') this.toast('Kail ditarik kembali');
      else if (r === 'start') this.toast('Ikan menyambar! Ketuk Tarik berulang kali!');
      this.fishHandle(); this.audio.click();
    }
    this.hotbar.sig = '';
  }
  fishHandle() {
    const f = this.fishing;
    for (const e of f.events.splice(0)) {
      if (e.type === 'bite') { this.toast('❗ Ikan memakan kail! Tarik sekarang!', 2500); this.audio.warn(); try { navigator.vibrate && navigator.vibrate([90, 60, 90]); } catch (_) {} }
      else if (e.type === 'escape') this.toast('Ikan lepas. Kail masih di air, tunggu lagi…');
      else if (e.type === 'lost') this.toast('Ikan lepas! Talinya kendor.');
      else if (e.type === 'catch') {
        for (const rr of [this.fpRig, this.avRig]) if (rr) rr.lift();
        // ikan masuk TAS sebagai ikan mentah (bobot tersimpan); dimasukkan ke oven lewat menu oven
        const fi = FISH_BY_ID[e.fish.id]; this.surv.fishAdd(e.fish.id, e.fish.w);
        this.toast('🎣 Dapat ' + fi.name + ' ' + e.fish.w.toFixed(2) + ' kg! Masuk tas (mentah)', 3500); this.audio.eat();
        this.hotbar.sig = ''; this.save(true); this.ui.refresh();
      }
    }
    this.hotbar.sig = '';
  }
  /** Tiap frame: waktu memancing, batalkan bila pindah/ganti barang, gambar pelampung & tali, HUD. */
  stepFishing(dt) {
    const f = this.fishing, m = this.me;
    if (f.casting) {
      const bad = this.surv.held() !== 'pancing' || m.mode !== FOOT || Math.hypot(m.x - f.x, m.z - f.z) > 22 || this.surv.sleeping;
      if (bad) { f.reset(); this.toast('Kail ditarik kembali'); this.hotbar.sig = ''; }
    }
    f.update(dt); if (f.events.length) this.fishHandle();
    { const st = f.casting ? f.state : 'idle'; for (const r of [this.fpRig, this.avRig]) if (r) r.update(dt, st, f.p || 0); }
    this.drawFishing(dt);
    const hud = this.$('#fish-hud');
    if (hud) {
      const st = f.state;
      const txt = st === 'waiting' ? 'Menunggu ikan…' : st === 'bite' ? '❗ IKAN MEMAKAN KAIL! TARIK!' : st === 'fight' ? 'Melawan ikan — ketuk Tarik berulang!' : '';
      this.set('#fish-hud', 'st', st, (el, x) => { el.hidden = x === 'idle'; el.classList.toggle('bite', x === 'bite'); el.classList.toggle('fight', x === 'fight'); });
      this.set('#fh-t', 't', txt, (el, x) => { el.textContent = x; });
      if (st === 'fight') { const b = this.$('#fh-b'); if (b) b.style.width = Math.round(Math.max(0, Math.min(1, f.p)) * 100) + '%'; }
    }
  }
  drawFishing(dt) {
    const T = this.THREE, f = this.fishing, m = this.me;
    if (!this.fishVis) {
      const g = new T.Group(), bob = new T.Group();
      bob.add(new T.Mesh(new T.SphereGeometry(0.1, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })));
      const top = new T.Mesh(new T.SphereGeometry(0.1, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xe8341f, roughness: 0.5 })); top.scale.y = -1; bob.add(top);
      const ring = new T.Mesh(new T.RingGeometry(0.2, 0.26, 20), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2;
      const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(9), 3));
      const line = new T.Line(lg, new T.LineBasicMaterial({ color: 0xeeeeee })); line.frustumCulled = false;
      g.add(bob, ring, line); g.visible = false; this.scene.add(g); this.fishVis = { g, bob, ring, line, t: 0 };
    }
    const V = this.fishVis; V.g.visible = f.casting; if (!f.casting) { this.fishFly = 0; return; }
    V.t += dt; this.fishFly = Math.min(1, (this.fishFly || 0) + dt / 0.55);
    const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw);
    let hx = m.x + sy * 0.8 + cy * 0.32, hy = m.y + 1.35, hz = m.z + cy * 0.8 - sy * 0.32;   // cadangan: perkiraan ujung joran
    { const rig = this.camMode === 0 && this.fpRig ? this.fpRig : this.avRig; if (rig) { const tp = rig.tip.getWorldPosition(this._tipP || (this._tipP = new T.Vector3())); hx = tp.x; hy = tp.y; hz = tp.z; } }   // ujung joran sebenarnya (ikut melengkung)
    const k = Math.max(0, this.fishFly), ax = hx + (f.x - hx) * k, az = hz + (f.z - hz) * k, ay = hy + (f.y - hy) * k + Math.sin(k * Math.PI) * 2.2;
    let by = f.y + 0.02 + Math.sin(V.t * 2.1) * 0.015;
    if (f.state === 'bite') by -= 0.07 + Math.abs(Math.sin(V.t * 22)) * 0.1; else if (f.state === 'fight') by -= 0.05 + Math.abs(Math.sin(V.t * 14)) * 0.08;
    V.bob.position.set(ax, k < 1 ? ay : by, az);
    V.ring.position.set(f.x, f.y + 0.03, f.z); V.ring.visible = k >= 1 && (f.state === 'bite' || f.state === 'fight' || (V.t % 3) < 1.2);
    const rs = f.state === 'bite' || f.state === 'fight' ? 1 + ((V.t * 2.5) % 1) * 2.2 : 1 + ((V.t % 3) / 1.2) * 1.2; V.ring.scale.setScalar(Math.min(rs, 3.4)); V.ring.material.opacity = f.state === 'waiting' ? 0.35 : 0.7;
    const P = V.line.geometry.attributes.position, bp = V.bob.position, sag = k < 1 ? 0 : 0.35;
    P.setXYZ(0, hx, hy, hz); P.setXYZ(1, (hx + bp.x) / 2, (hy + bp.y) / 2 - sag, (hz + bp.z) / 2); P.setXYZ(2, bp.x, bp.y + 0.08, bp.z); P.needsUpdate = true;
  }

  /** Pilih slot cepat i (ketuk lagi = tangan kosong). */
  selectSlot(i) {
    if (this.surv.sleeping || this.me.mode === SEAT && !this.ui.open) return;
    this.surv.select(i); this.audio.click(); this.hotbar.sig = '';
  }
  /** Aksi untuk barang yang dipegang (tombol di atas slot). */
  heldActs() { let a = this._heldActs0(); const n = this.nearPb(); if (n) a = [{ k: 'pbget', t: 'Ambil powerbank', ic: 'bolt' }].concat(a); return this.groundActs().concat(a); }
  _heldActs0() {
    const id = this.surv.held(); if (!id) return [];
    const it = ITEM_BY_ID[id]; if (!it) return [];
    const base = this._heldActs1(), ta = this.toolActs(it);
    return ta ? (it.tool || it.wood ? ta : ta.concat(base)) : base;
  }
  _heldActs1() {
    const id = this.surv.held(); if (!id) return [];
    const it = ITEM_BY_ID[id]; if (!it) return [];
    if (it.phone) return [{ k: 'phone', t: 'Buka HP', ic: 'phone' }];
    if (it.rod) { const f = this.fishing; return !f.casting ? [{ k: 'cast', t: 'Lempar kail', ic: 'fish' }] : [{ k: 'reel', t: f.state === 'fight' ? 'Tarik!' : 'Tarik kail', ic: 'fish', cls: f.state === 'bite' ? 'c-hot' : 'c-info' }]; }
    if (it.pb) return [{ k: 'pbput', t: 'Taruh powerbank', ic: 'bolt', cls: 'c-info' }];
    if (it.special && !it.rawFood) return [];
    if (it.heal) return [{ k: 'use', t: 'Pakai', ic: 'bolt', cls: 'c-hot' }];
    if (it.cat === 5) return [{ k: 'use', t: 'Minum', ic: 'cup' }];
    return [{ k: 'use', t: 'Makan', ic: 'food' }];
  }
  heldAct(k) {
    if (this.surv.sleeping || this.surv.dead) return;
    if (k === 'pbput' || k === 'pbget') { this.pbAction(k); return; }
    if (k === 'gget') { this.groundGet(); return; }
    if (k === 'apel') { const now = performance.now(); if (now - (this._apB || 0) < 1100) return; this._apB = now; this.startSwing(7); setTimeout(() => { if (this.role === 'host') this.execCmd(this.user, 'apl'); else this.doCmd('apl'); }, 380); return; }   // apel dipetik saat tangan sampai
    if (k === 'drop1' || k === 'dropall') { this.dropHeld(k === 'dropall'); return; }
    const id = this.surv.held(); if (!id) return;
    if (k === 'use') { const r = this.surv.use(id, this.localSpeed()); this.toast(r.msg); if (r.ok) { this.eatSound(id); const _i = ITEM_BY_ID[id]; this.startSwing(_i.heal ? 8 : (_i.cat === 5 || /air|susu|kopi|teh|jus|soda|cola/.test(id)) ? 6 : 5); } else this.audio.warn(); this.hotbar.sig = ''; this.save(false); }
    else if (k === 'plant') this.plantSeed(); else if (k === 'axe') this.axeSwing(); else if (k === 'laser') this.laserShot(); else if (k === 'wshot') this.waterShot(); else if (k === 'wsuck') this.waterSuck(); else if (k === 'light') this.lighterUse(); else if (k === 'camp') this.campBuild(); else if (k === 'addwood') this.campAdd(); else if (k === 'cook') this.cookStart(); else if (k === 'douse') this.douse();
    else if (k === 'phone') this.phoneSys && this.phoneSys.toggle();
    else if (k === 'cast' || k === 'reel') this.fishAction(k);
  }
  /** Aplikasi Toko di HP: tutup HP lalu buka menu toko di layar game (bisa di mana saja). */
  openShopApp() {
    if (this.surv.sleeping) return;
    if (this.phoneSys && this.phoneSys.open) this.phoneSys.ui.hide();
    this.ctl.enabled = false; this.ui.show('shop'); this._uiT = performance.now(); if (this.opts.wallet) this.opts.wallet.refresh();
  }
  doShop() { this.openShopApp(); }
  /** Jual dari tas: kurangi tas dulu, lalu server menambah saldo (gagal -> barang dikembalikan). */
  async sellItem(id, n = 1) {
    const it = ITEM_BY_ID[id], w = this.opts.wallet; if (!it || !w || this._buying || UNSELLABLE.has(id)) return;
    n = Math.min(n, this.surv.count(id)); if (n < 1) return;
    this._buying = true; this.surv.take(id, n);
    const r = await w.sell(id, n); this._buying = false;
    if (!r.ok) { this.surv.add(id, n); this.toast(r.error); this.audio.warn(); this.ui.refresh(); return; }
    for (let i = 0; i < 4; i++) if (this.surv.slots[i] === id && !this.surv.count(id)) this.surv.slots[i] = null;
    this.toast('Jual ' + it.name + (n > 1 ? ' x' + n : '') + ' · +' + rp(r.got)); this.audio.blip(520, 0.08, 'sine', 0.1); this.hotbar.sig = ''; this.save(false); this.ui.refresh();
  }
  /** Beli di toko: cek tas -> bayar ke server (saldo & harga ditentukan server) -> barang masuk tas. */
  async buyItem(id, n = 1) {
    const it = ITEM_BY_ID[id], w = this.opts.wallet; if (!it || this._buying) return;
    const c = this.surv.canBuy(id, n); if (!c.ok) { this.toast(c.msg); this.audio.warn(); return; }
    if (!w) { this.toast('Dompet tidak tersedia'); this.audio.warn(); return; }
    if (w.money < it.price * n) { this.toast('Uang tidak cukup (butuh ' + rp(it.price * n) + ')'); this.audio.warn(); return; }
    this._buying = true; const r = await w.buy(id, n); this._buying = false;
    if (!r.ok) { this.toast(r.error); this.audio.warn(); this.ui.refresh(); return; }
    this.surv.add(id, n); this.toast('Beli ' + it.name + (n > 1 ? ' x' + n : '') + ' · ' + rp(it.price * n));
    this.audio.blip(660, 0.08, 'sine', 0.1); this.hotbar.sig = ''; this.save(false); this.ui.refresh();
  }

  camReset() { this.orbitYaw = this.orbitPitch = 0; }
  cycleCam() {
    const n = this.me.mode === FOOT ? 2 : 3;
    this.camMode = (this.camMode + 1) % n;
    this.audio.click();
  }

  doEnterExit() { if (this.me.mode === FOOT) this.doEnter(); else this.doExit(); }
  doEnter() {
    if (this.surv.sleeping) return;
    const d = this.me.nearDoorOutside(this.vs);
    if (!d) { this.toast('Dekati salah satu pintu van'); return; }
    if (!this.doors[d.id]) { this.toast(d.name + ' tertutup. Buka dulu'); this.audio.warn(); return; }
    this.me.enter(this.vs, d);
    this.audio.click(); this.camMode = 0; this.camReset();
  }
  doExit() {
    if (this.surv.sleeping) return;
    if (this.me.mode === FOOT) return;
    if (Math.abs(this.vs.v) > 3) { this.toast('Van masih melaju, berhenti dulu'); this.audio.warn(); return; }
    const d = this.me.nearDoorInside();
    if (!d) { this.toast('Dekati pintu untuk turun'); return; }
    if (!this.doors[d.id]) { this.toast(d.name + ' tertutup. Buka dulu'); this.audio.warn(); return; }
    this.me.exit(this.vs, this.world, d); this.audio.click(); this.camMode = 0; this.camReset();
  }
  /** Pintu terdekat dari pemain (luar/dalam/duduk di kursi depan) atau null. */
  nearestDoor() { return this.me.mode === FOOT ? this.me.nearDoorOutside(this.vs) : this.me.nearDoorInside(); }
  doDoor(open) {
    if (this.surv.sleeping) return;
    const d = this.nearestDoor(); if (!d) { this.toast('Dekati salah satu pintu van'); return; }
    this.audio.door(open === undefined ? !this.doors[d.id] : !!open);
    this.doCmd(d.cmd + (open === undefined ? (this.doors[d.id] ? '-' : '+') : (open ? '+' : '-')));
  }
  freeSeatNear() {
    const me = this.me; if (me.mode !== IN) return -1;
    let best = -1, bd = 1.05;
    for (const s of SEATS) {
      const d = Math.hypot(me.x - s.x, me.z - s.z) - (s.lie ? 0.45 : 0);
      if (d < bd && !this.seatOccupied(s.id)) { bd = d; best = s.id; }
    }
    return best;
  }
  seatOccupied(id) {
    if (this.role === 'host') return this.seatTaken(id, this.user);
    for (const a of this.remotePoses || []) if (a[0] !== this.user && a[1] === SEAT && a[2] === id) return true;
    return false;
  }
  doSitStand() { if (this.me.mode === SEAT) this.doStand(); else this.doSit(); }
  doSit() {
    if (this.surv.sleeping) return;
    const id = this.freeSeatNear();
    if (id < 0) { this.toast('Dekati kursi yang kosong'); return; }
    this.me.sit(id); this.audio.click(); this.camReset();
    this.camMode = id === 0 ? 1 : 0;
    if (id >= 5) this.toast('Rebahan. Tekan Tidur untuk tidur');
    this.flushClient(true);
  }
  doStand() {
    if (this.surv.sleeping) return;
    if (this.me.stand()) { this.audio.click(); this.camMode = 0; this.camReset(); this.flushClient(true); }
  }

  toRoad() {
    if (this.role !== 'host') return;
    const v = this.veh, p = this.world.nearestRoadPoint(v.x, v.z); let h = p.heading;
    if (Math.abs(wrapAngle(h - v.heading)) > Math.PI / 2) h += Math.PI;
    for (const k in this.winches) this.winches[k].release();
    v.placeAt(p.x, p.z, h, this.world); v.gear = 0; this.camHead = h;
  }

  // ------------------------------------------------------------------ simpan
  payload() {
    const o = { s: this.surv.toSave(), seed: this.seed, look: this.look };
    if (this.phoneSys) o.ph = this.phoneSys.phone.toSave();
    if (this.role === 'host') { const v = this.veh; o.v = { x: r2(v.x, 1), z: r2(v.z, 1), h: r2(v.heading, 3), f: r2(v.fuel, 4) }; o.pb = this.pbs.map((p) => [p.loc, r2(p.x, 2), r2(p.y, 3), r2(p.z, 2), r2(p.r, 2), r2(p.e, 1)]); o.dp = this.drops.map((d) => [d.loc, r2(d.x, 2), r2(d.y, 3), r2(d.z, 2), r2(d.r, 2), d.item, d.n, d.w && d.w.length ? d.w : 0]); }
    return o;
  }
  /** Keadaan dunia untuk disimpan di server. Host: lengkap; pemain lain: hanya pohon tumbang/tanam yang mereka ketahui (digabung di server). */
  worldState() {
    const w = this.world, s = { fl: [...w.felled], pt: [...w.planted.values()].map((p) => [p.x, p.z, p.kind, p.th, p.tone, p.ts]) };
    if (this.role !== 'host') return s;
    const p = this.payload(), L = this.life;
    s.v = p.v; s.pb = p.pb; s.dp = p.dp;
    s.ap = this._dump ? this._dump.ap : [];
    s.lt = [...this.lootT].filter((e) => e[1] > Date.now());
    s.cf = this._dump ? this._dump.cf : [];
    s.ov = { on: !!this.oven.on, items: this.oven.items };
    return s;
  }
  restoreWorld(ws) {
    if (Array.isArray(ws.lt)) { for (const e of ws.lt.slice(0, 2000)) if (Array.isArray(e) && typeof e[0] === 'string' && +e[1] > Date.now()) this.lootT.set(e[0], +e[1]); this.lootKeys = new Set(this.lootT.keys()); }
    if (ws.ov && typeof ws.ov === 'object' && Array.isArray(ws.ov.items)) { this.oven.items = ws.ov.items.slice(0, 12); this.oven.on = !!ws.ov.on; }
  }
  /** Kirim keadaan dunia ke server (host tiap 20 dtk; pemain lain tiap 30 dtk bila ada perubahan pohon). */
  saveWorld(force) {
    if (!this.opts.onWorld || !this.world) return;
    const host = this.role === 'host', w = this.world, sig = w.felled.size + ':' + w.planted.size;
    if (!host && !force && sig === this._wsig) return;
    this._wsig = sig; this.opts.onWorld(this.seed, host, this.worldState(), force);
  }
  save(force) { if (this.opts.onSave && this.surv) this.opts.onSave(this.payload(), force); }

  // ------------------------------------------------------------------ loop
  start() {
    this.started = true; this.last = performance.now(); this.acc = 0;
    this.root.classList.remove('paused'); this.ctl.enabled = true;
    const loop = (now) => { this.frame(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  frame(now) {
    let dt = (now - this.last) / 1000; this.last = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.1);
    if (!this.paused) {
      this.localInput(dt);
      this.acc += dt; let n = 0;
      while (this.acc >= STEP && n < 6) { this.step(STEP); this.acc -= STEP; n++; }
      if (n === 6) this.acc = 0;
      if (this.phoneSys) this.phoneSys.update(dt);
      if (this.role !== 'host') this.stepClientVan(dt);
      this.afterSteps(dt);
    }
    this.updateCamera(dt, false);
    this.stepWeather(dt);
    this.lifeFrame(dt);
    this.env.update(dt, this.surv.time, this.camera);
    { const cw = this._cdir || (this._cdir = new this.THREE.Vector3()); this.camera.getWorldDirection(cw); const ex = this.me.mode === FOOT ? this.me.x : this.vs.x, ez = this.me.mode === FOOT ? this.me.z : this.vs.z; this._lvT = (this._lvT || 0) + dt; if (this._lvT > 0.25) { this._lvT = 0; this.wr.applyView(ex, ez, cw.x, cw.z); } }
    // saat menu/tas/toko terbuka jangan membangun terrain: satu chunk bisa menahan main-thread puluhan ms sehingga ketukan menumpuk & menutup menu
    if (!(this.menuOpen || this.ui.open)) this.wr.update(this.me.mode === FOOT ? this.me.x : this.vs.x, this.me.mode === FOOT ? this.me.z : this.vs.z, 5, this.camera);
    this.renderer.render(this.scene, this.camera);
    this.perf(dt);
  }

  localInput(dt) {
    const c = this.ctl, me = this.me;
    c.mode = this.isDriver() ? 'drive' : 'walk';
    c.update(dt);
    // melihat sekeliling
    const d = c.consumeDrag();
    if (me.mode === FOOT || (this.camMode === 0 && me.mode !== FOOT)) {
      me.yaw -= d.dx * 0.006; me.pitch = clamp(me.pitch - d.dy * 0.005, -1.45, 1.45);
      if (me.mode !== FOOT) me.yaw = wrapAngle(me.yaw);
    } else if (d.dx || d.dy) { this.orbitYaw = clamp(this.orbitYaw - d.dx * 0.006, -2.8, 2.8); this.orbitPitch = clamp(this.orbitPitch + d.dy * 0.004, -0.3, 0.6); this.lastDrag = performance.now(); }
    if (!c.dragging && performance.now() - this.lastDrag > 1800) { const f = Math.min(1, dt * 2.2); this.orbitYaw -= this.orbitYaw * f; this.orbitPitch -= this.orbitPitch * f; }
    // jalan
    const mv = c.getMove();
    const inp = this.surv.sleeping || this.surv.dead || !c.enabled || me.rag ? { fwd: 0, str: 0, sprint: false, jump: false } : { fwd: mv.fwd, str: mv.str, sprint: mv.sprint, jump: c.consumeJump(), scale: this.surv.speedScale };
    if (!inp.jump) c.consumeJump();
    me.update(dt, inp, { world: this.world, van: this.vs, doors: this.doors });
    if (me.mode === IN && me.outPush) { me.outPush = false; this.doExit(); }   // berjalan keluar lewat pintu yang terbuka
    else if (me.mode === FOOT && me.inPush) { me.inPush = false; this.doEnter(); }   // berjalan masuk lewat pintu yang terbuka
  }

  /** input gas/rem/setir untuk van dari pengemudi (lokal atau jarak jauh). */
  driverInput() {
    const name = this.driverName();
    if (name === this.user) { const c = this.ctl; return { name, thr: c.throttle, brk: c.brake, st: c.steer, hnd: c.driftHold ? 1 : 0, ss: this.surv.speedScale, slf: this.nearVan() && c.slackFront, slr: this.nearVan() && c.slackRear }; }
    if (name) { const p = this.peers.get(name); if (p) return { name, thr: clamp(p.inp[0] || 0, 0, 1), brk: clamp(p.inp[1] || 0, 0, 1), st: clamp(p.inp[2] || 0, -1, 1), hnd: p.inp[6] ? 1 : 0, ss: clamp(p.ss || 1, 0.3, 1) }; }
    return { name: null, thr: 0, brk: 0, st: 0, ss: 1 };
  }

  step(dt) {
    this._dt = dt;
    const s = this.surv;
    s.solo = this.soloHost();
    const speed = Math.max(this.me.mode === FOOT ? this.me.speed : 0, this.me.mode === FOOT ? 0 : Math.abs(this.vs.v));
    const r = s.update(dt, speed, this.vitalEnv());
    if (r === 'poison') { this.toast('Makanan mentah! Kamu keracunan (-4 darah/dtk, 4 dtk)', 3000); this.audio.warn(); }
    this.stepBurn(dt); this.stepToolCharge(dt); this.stepCook(dt);
    if (this.role !== 'host') return;

    const v = this.veh, c = this.ctl, W = this.winches;
    const dr = this.driverInput();
    const hand = this.handSet || dr.hnd || (!dr.name && Math.abs(v.v) < 1.2) ? 1 : 0;
    if (v.fuel <= 0 && this.oven.on) this.oven.on = false;
    this.stepSleepSkip(dt); v.timeK = this.surv.sleeping && this.skip ? BAT.TIME_K * Math.min(20, this.skip.rate * 60) : BAT.TIME_K;   // energi mengikuti waktu game (tidur sendirian = 20x)
    v.solarKW = this.solarCalc(dt); v.ovenKW = this.oven && this.oven.on ? BAT.OVEN_KW : 0;
    v.phKW = this.phoneDrawKW();
    { const amb = this.temp == null ? 25 : this.temp; if (v.fuel <= 0) v.heater = false; v.heatKW = v.heater && v.fuel > 0 && amb < BAT.HEAT_SET ? Math.min(BAT.HEAT_MAX_KW, BAT.HEAT_LOSS * (BAT.HEAT_SET - amb)) : 0; }
    v.update(dt, { throttle: dr.thr, brake: dr.brk, hand, steer: dr.st }, this.world, { speedScale: dr.ss, wet: this.weather ? this.weather.wet : 0, snow: this.weather ? this.weather.cover : 0 });
    let slf = c.slackFront && this.nearVan(), slr = c.slackRear && this.nearVan();
    for (const p of this.peers.values()) { if (p.inp[3]) slf = true; if (p.inp[4]) slr = true; }
    W.front.update(dt, v, this.world, slf); W.rear.update(dt, v, this.world, slr);
    this.stepDrops(dt); this.stepFishing(dt); if (this.role === 'host') { this.stepOven(dt); this.stepPb(dt); this.stepLife(dt); } this.syncPbModels();
    if (this.ui.open && this.ui.mode === 'oven') { this._ovT = (this._ovT || 0) + dt; if (this._ovT > 0.35) { this._ovT = 0; this.ui.updateOven(); } }
    if (this.anyDoor && Math.abs(v.v) > 3) this.doors = { s: false, l: false, r: false };   // semua pintu menutup sendiri saat van melaju
    // tanpa sopir lama -> mesin mati otomatis
    if (!dr.name && v.engineOn && Math.abs(v.v) < 0.5) { this.noDriverT += dt; if (this.noDriverT > 8) { v.engineOn = false; this.noDriverT = 0; } } else this.noDriverT = 0;
  }

  /** Animasi oven & pintu van. */
  updateHose() {
    this.model.setOven(this.oven.on); this.model.setDoors(this.doors, this._dt || 0.016);
  }

  afterSteps(dt) {
    const a = this.audio, vs = this.vs;
    this.updateHose();
    if (this.role === 'host') {
      const v = this.veh;
      for (const ev of v.events) {
        if (ev.type === 'hit') { a.thud(ev.strength); this.shake = Math.max(this.shake, 0.1 + ev.strength * 0.4); this.evOut.push(['h', r2(ev.strength)]); }
        else if (ev.type === 'outofgas') { this.toast('Baterai habis! Mesin & lampu mati. Tunggu matahari mengisi daya', 4000); a.warn(); this.evOut.push(['gas']); }
      }
      this.fx.updateVan(dt, v, this.model, this.env.night > 0.5); v.events.length = 0;
      for (const id of ['front', 'rear']) for (const e of this.winches[id].consumeEvents()) {
        if (e.type === 'attached') { a.attach(); this.evOut.push(['att']); } else if (e.type === 'arrived') { a.arrive(); this.evOut.push(['arr']); }
      }
      if (v.stuck && performance.now() - (this.stuckHint || 0) > 25000) { this.stuckHint = performance.now(); this.toast('Terjebak! Pasang tali derek ke pohon di remot, lalu TARIK', 5000); }
      this.snapT += dt; if (this.snapT >= 0.066) { this.snapT = 0; this.broadcast(); }
    } else {
      this.fx.updateVan(dt, vs, this.model, this.env.night > 0.5); vs.events.length = 0;
      this.sendT += dt; if (this.sendT >= 0.066) { this.sendT = 0; this.flushClient(true); }
    }
    if (vs.fuel < 10 && vs.fuel > 0 && performance.now() - (this.warnT || 0) > 9000) { this.warnT = performance.now(); a.warn(); this.toast('Baterai hampir habis!'); }
    this.vitalEvents();
    if (this.surv.thirst < 12 && !this.surv.dead && performance.now() - (this._lw || 0) > 20000) { this._lw = performance.now(); this.toast('Kamu haus! Minum (🥤)', 4000); }
    if (this.surv.hunger < 12 && performance.now() - (this._hw || 0) > 20000) { this._hw = performance.now(); this.toast('Kamu lapar! Makan (🍖)'); }
    if (this.surv.energy < 12 && performance.now() - (this._ew || 0) > 20000) { this._ew = performance.now(); this.toast('Kamu mengantuk! Minum kopi ☕ atau tidur 😴'); }
    this.saveT += dt; if (this.saveT > 20) { this.saveT = 0; this.save(false); }
    const pulling = this.winches.front.reeling || this.winches.rear.reeling;
    a.update(vs, clamp((vs.rpm - 900) / 5600, 0, 1), pulling, this.surv.sleeping, { inVan: this.me.mode !== FOOT });
    this.stepFoot(dt);
    this.updateAvatars(dt);
  }

  lookTick(host) { this._lt = (this._lt || 0) + 1; if (this.lookDirty || this._lt % 30 === 1) { this.lookDirty = false; return true; } return false; }

  broadcast() {
    if (!this.net) return;
    const v = this.veh;
    const wv = (id) => { const w = this.winches[id], vw = w.view(v); return [w.state === 'idle' ? 0 : w.state === 'extending' ? 1 : 2, w.reeling ? 1 : 0, r2(vw.ex), r2(vw.ey), r2(vw.ez), r2(vw.slack), r2(w.dist, 1), vw.tight ? 1 : 0]; };
    const players = [[this.user, ...this.me.pose()]];
    for (const p of this.peers.values()) players.push([p.name, ...p.pose]);
    const d = {
      nk: r2(this.veh.netKW || 0, 2), ht: this.veh.heater ? 1 : 0, hk: r2(this.veh.heatKW || 0, 2), sp: (this.solarP || [0, 0, 0, 0]).map((x) => r2(x, 2)), ov: this.oven && this.oven.on ? 1 : 0, pb: this.pbs.map((p) => [p.id, p.loc, p.x, p.y, p.z, p.r, +p.e.toFixed(1), +(p.sp || 0).toFixed(1)]), ovi: this.oven.items.map((i) => [i.id, i.w, +i.t.toFixed(3), i.c ? 1 : 0]), tm: r2(this.surv.time, 3), wx: this.weather ? this.weather.kind : 'cerah', lt: [...this.lootKeys], dp: this.drops.map((d) => [d.id, d.loc, d.x, d.y, d.z, d.r, d.item, d.n]),
      v: [r2(v.x), r2(v.z), r2(v.heading, 3), r2(v.y), r2(v.v), r2(v.vl), r2(v.pitch, 3), r2(v.roll, 3), r2(v.steerAngle, 3), v.gear, v.engineOn ? 1 : 0, v.lights ? 1 : 0, r2(v.fuel, 4), Math.round(v.rpm), this.handSet ? 1 : 0, r2(v.omega, 3), r2(v.accel), r2(v.wheelSpin), v.braking ? 1 : 0, v.stuck ? 1 : 0, Math.max(0, SURF.indexOf(v.surface ? v.surface.type : 'road')), v.susp.map((x) => r2(x, 3))],
      w: [wv('front'), wv('rear')], p: players, ...(this.lookTick(true) ? { lk: Object.assign({ [this.user]: this.look }, this.looks) } : {}), ev: this.evOut, an: this._an.an, fr: this._an.fr, ...(this.life.felled.size && (this.life.fellDirty > 0 || this._lt % 40 === 1) ? { fl: [...this.life.felled] } : {}), ...(this.world.planted.size && (this.life.plantDirty > 0 || this._lt % 40 === 2) ? { pt: [...this.world.planted.values()].map((p) => [p.x, p.z, p.kind, p.th, p.tone, p.ts]) } : {}), drv: this.driverName() || '', hs: this.handSet ? 1 : 0, dr: doorsToMask(this.doors), ph: this.phoneSys ? this.phoneSys.snapshotStates() : {},
    };
    this.evOut = [];
    this.net.send({ t: 's', d });
  }

  flushClient(force) {
    if (this.role !== 'client' || !this.net) return;
    if (!force && !this.cmdQ.length) return;
    const c = this.ctl, me = this.me;
    const d = { p: me.pose(), i: [r2(c ? c.throttle : 0), r2(c ? c.brake : 0), r2(c ? c.steer : 0), c && c.slackFront && this.nearVan() ? 1 : 0, c && c.slackRear && this.nearVan() ? 1 : 0, 0, c && c.driftHold ? 1 : 0], ss: r2(this.surv.speedScale), sl: this.surv.sleeping ? 1 : 0 };
    if (this.cmdQ.length) { d.c = this.cmdQ; this.cmdQ = []; }
    if (this.phoneSys) this.phoneSys.collect(d);
    if (!this._lkT || performance.now() - this._lkT > 6000) { this._lkT = performance.now(); d.lk = this.look; }
    this.net.send({ t: 'c', d });
  }

  // ------------------------------------------------------------------ kamera
  updateCamera(dt, snap) {
    const THREE = this.THREE, cam = this.camera, me = this.me, vs = this.vs, w = this.world;
    const v3 = this._v3;
    let fov = 66;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.6);
    const sx = (Math.random() - 0.5) * this.shake * 0.4, sy = (Math.random() - 0.5) * this.shake * 0.4;
    this.model.update(vs, snap ? 0.016 : dt);
    if (this.camMode === 0) {
      // orang pertama (mata pemain). Di dalam van: ikut gerak badan van, bebas menoleh 360 derajat
      if (me.mode === FOOT) {
        let eyeH = EYE_FOOT, pt = me.pitch, rl = 0;
        if (me.rag) { const th = ragAngle(me.rag.t, me.rag.big, me.rag.fwd); pt = clamp(me.pitch + th * 0.9, -2.9, 2.9); eyeH = EYE_FOOT * (0.2 + 0.8 * Math.abs(Math.cos(th))); rl = Math.sin(me.rag.t * 7) * 0.2 * Math.max(0, 1 - me.rag.t / 1.2); }
        cam.position.set(me.x + sx, me.y + eyeH + sy, me.z);
        cam.quaternion.setFromEuler(this._eu.set(pt, me.yaw + Math.PI, rl, 'YXZ'));
      } else {
        const eye = me.eyeLocal({ x: 0, y: 0, z: 0 });
        this.model.bodyToWorld(eye.x, eye.y, eye.z, v3);
        cam.position.set(v3.x + sx, v3.y + sy, v3.z);
        this.model.body.getWorldQuaternion(this._qa);
        this._qb.setFromEuler(this._eu.set(me.pitch, me.yaw + Math.PI, 0, 'YXZ'));
        cam.quaternion.copy(this._qa).multiply(this._qb);
      }
      fov = 74;
    } else if (me.mode === FOOT) {
      const dist = 4.2, sn = Math.sin(me.yaw), cs = Math.cos(me.yaw);
      let cx = me.x - sn * dist * Math.cos(me.pitch), cz = me.z - cs * dist * Math.cos(me.pitch), cy = me.y + 2.0 + Math.sin(me.pitch) * dist;
      const gy = w.height(cx, cz) + 0.6; if (cy < gy) cy = gy;
      cam.position.set(cx + sx, cy + sy, cz); cam.lookAt(me.x, me.y + 1.4, me.z);
    } else {
      const target = wrapAngle(vs.heading + this.orbitYaw);
      this.camHead += wrapAngle(target - this.camHead) * (snap ? 1 : Math.min(1, dt * 3.4));
      const sn = Math.sin(this.camHead), cs = Math.cos(this.camHead), spd = Math.abs(vs.v);
      const dist = ((this.camMode === 2 ? 14 : 9.2) + Math.min(3, spd * 0.06)) * SCALE, hgt = ((this.camMode === 2 ? 5.8 : 3.5) + this.orbitPitch * 7) * SCALE;
      const cx = vs.x - sn * dist, cz = vs.z - cs * dist; let cy = vs.y + hgt;
      const gy = w.height(cx, cz) + 1.1; if (cy < gy) cy = gy;
      cam.position.set(cx + sx, cy + sy, cz); cam.lookAt(vs.x + sn * 2.5, vs.y + 1.6, vs.z + cs * 2.5);
      fov = 62 + Math.min(14, spd * 3.6 * 0.11);
    }
    if (this.fovMin && fov < this.fovMin) fov = this.fovMin;   // layar sempit: jaga sudut horizontal
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * (snap ? 1 : Math.min(1, dt * 4)); cam.updateProjectionMatrix(); if (this.fx) this.fx.setScale(this.renderer.domElement.height, cam.fov); }
    if (!snap) {
      this.fx.updateRopes(dt, vs, this.winches, 0); this.fx.updateParticles(dt);
      this.hud(dt);
    }
  }

  // ------------------------------------------------------------------ HUD
  /** Ganti ikon + label tombol aksi (ikon dari sprite #i-*). */
  setAct(id, icon, text) { this.set(id, 'ui', icon + '|' + text, (el) => { el.innerHTML = '<svg class="ic"><use href="#i-' + icon + '"/></svg><span>' + text + '</span>'; }); }
  set(id, key, val, fn) { if (this.cache[id + key] === val) return; this.cache[id + key] = val; const el = this.$(id); if (el) fn(el, val); }
  cls(name, on) { on = !!on; if (this.cache['cls' + name] === on) return; this.cache['cls' + name] = on; this.root.classList.toggle(name, on); }

  /** Pemain terlindung dari hujan? (di dalam van, atau di bawah atap) */
  sheltered() {
    const me = this.me;
    if (me.mode !== FOOT) return true;
    return this.world.roofed(me.x, me.z);
  }

  vitalEnv() {
    const w = this.weather;
    const alt = this.me.mode === FOOT ? this.me.y : this.vs.y;
    this.temp = temperature(this.surv.time, w, alt || 0, performance.now() / 1000);
    // suhu efektif untuk tubuh: dalam van = suhu kabin (dihangatkan pemanas), dekat api unggun/api = hangat, hujan/air = lebih dingin
    let amb = this.temp, warm = false;
    if (this.me.mode !== FOOT) { const vs = this.vs; amb += (vs.heater && vs.heatKW > 0 ? vs.heatKW / BAT.HEAT_LOSS : 0); if (vs.heater && vs.fuel > 0 && amb < BAT.HEAT_SET && vs.heatKW <= 0) amb = Math.max(amb, this.temp); if (vs.heatKW > 0) warm = true; }
    else { if (this.nearFireLocal && this.nearFireLocal(4.5)) { amb = Math.max(amb, 26); warm = true; } if (this.me.inWater) amb -= 6; else if (w && w.raining && !this.sheltered()) amb -= 3; }
    return { burn: this.burnT > 0, amb, warm, exposedRain: !!(w && w.raining && !this.sheltered()), hot: !!(w && w.kind === 'panas' && w.heat > 0.5), temp: this.temp };
  }

  stepWeather(dt) {
    const w = this.weather; if (!w || this.paused) return;
    w.update(dt, this.role === 'host');
    this.env.setWeather(w);
    const sh = this.sheltered(), cp = this.camera.position;
    const camShelter = (this.camMode === 0 && this.me.mode !== FOOT) || this.world.roofed(cp.x, cp.z);   // kamera di dalam van / di bawah atap: tak ada butiran hujan
    this.rain.update(dt, w.rain, cp, camShelter, this.env.night);
    this.snowfall.update(dt, w.snow, cp, camShelter); SNOW.value = w.cover;
    { const vs = this.vs, px = this.me.mode === FOOT ? this.me.x : vs.x, pz = this.me.mode === FOOT ? this.me.z : vs.z, wl = this.world.waterAt(px, pz);
      let nw = 0; if (wl !== null) nw = 1; else { for (const d of [6, 14]) for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.4; if (this.world.waterAt(px + Math.cos(a) * d, pz + Math.sin(a) * d) !== null) { nw = Math.max(nw, d === 6 ? 0.8 : 0.4); } } }
      let fd = null; for (const f of this.fireEntries()) { if (!f[5]) continue; const d = Math.hypot(f[2] - px, f[4] - pz); if (fd === null || d < fd) fd = d; }
      this.audio.world({ dt, night: this.env.night, inVan: this.me.mode !== FOOT, sheltered: sh, wind: 0.4 + w.rain * 0.4, rain: w.rain, nearWater: nw, fireDist: fd }); }
    const hot = w.heat > 0.5; const ov = this._wxov || (this._wxov = this.$('#wxov')); if (ov && this._hot !== hot) { this._hot = hot; ov.classList.toggle('hot', hot); }
  }

  eatSound(id) { const it = ITEM_BY_ID[id]; (it && (it.cat === 'minum' || /air|susu|kopi|teh|jus|soda|cola/.test(id)) ? this.audio.drink() : this.audio.eat()); }

  /** Suara langkah kaki menurut permukaan & kecepatan. */
  stepFoot(dt) {
    const me = this.me, a = this.audio; if (this.paused || this.surv.sleeping || this.surv.dead || me.mode === SEAT) return;
    const was = this._wasGround; const gnd = me.mode !== FOOT || me.ground; this._wasGround = gnd;
    if (me.mode === FOOT && gnd && was === false && !me.rag) { a.fall(0.4); }
    if (me.speed < 0.6 || !gnd || me.rag) { this._stepD = 0; return; }
    this._stepD = (this._stepD || 0) + me.speed * dt;
    const stride = me.mode === FOOT ? 1.35 : 0.9;
    if (this._stepD >= stride) {
      this._stepD = 0; let s = 'van';
      if (me.mode === FOOT) { const sf = this.world.surface(me.x, me.z); s = me.inWater ? 'water' : sf.type === 'mud' ? 'mud' : this.world.rivers && this.world.rivers.bridgeAtS(this.world.road.query(me.x, me.z).s) && this.world.road.query(me.x, me.z).d < 12.5 ? 'wood' : sf.type === 'grass' ? 'grass' : 'dirt'; }
      a.step(s, me.speed > 4.5);
    }
  }

  /** Kejadian vital: pingsan. */
  vitalEvents() {
    const s = this.surv; if (!s.events.length) return;
    for (const e of s.events.splice(0)) {
      if (e === 'dead') this.die(); else if (e === 'faint') this.faint();
    }
  }

  /** Darah habis karena lapar/haus/dingin/racun: PINGSAN. Tergeletak di tempat, layar gelap, lalu bangun di tempat yang sama dengan darah 40%. */
  faint() {
    this.audio.thud(0.8); this._fainted = true;
    const ov = this.$('#deadov'); if (ov) { ov.querySelector('h2').textContent = 'Kamu pingsan…'; ov.querySelector('p').textContent = 'Darah habis. Kamu akan sadar di tempat yang sama.'; ov.classList.add('show'); }
    this.ctl.enabled = false;
    setTimeout(() => {
      this.surv.respawn(); this._fainted = false; this.ctl.enabled = true;
      if (ov) ov.classList.remove('show');
      this.toast('Kamu sadar. Makan, minum, dan hangatkan badan!', 4000);
      this.save(true);
    }, 5000);
  }

  /** Mati karena serangan/tabrakan/api: layar gelap, lalu hidup lagi di dalam campervan, rebahan di kasur. */
  die() {
    this.audio.thud(0.9); this._fainted = true;
    const ov = this.$('#deadov'); if (ov) { ov.querySelector('h2').textContent = 'Kamu mati…'; ov.querySelector('p').textContent = 'Kamu akan hidup lagi di kasur campervan.'; ov.classList.add('show'); }
    this.ctl.enabled = false;
    setTimeout(() => {
      this.surv.respawn(); this._fainted = false;
      if (this.myAv) this.myAv.rag = null; this.me.rag = null; this.burnT = 0;
      const bed = [5, 6].find((id) => !this.seatOccupied(id)) || 5;
      this.me.sit(bed); this.camMode = 0; this.camReset(); this.flushClient(true);
      this.ctl.enabled = true;
      if (ov) ov.classList.remove('show');
      this.toast('Kamu hidup lagi di kasur campervan. Makan dan minum obat!', 4000);
      this.save(true);
    }, 4200);
  }

  hud(dt) {
    const v = this.vs, s = this.surv, W = this.winches, me = this.me;
    this.set('#b-hunger', 'w', Math.round(s.hunger), (el, x) => { el.style.width = x + '%'; el.classList.toggle('low', x < 20); });
    this.set('#b-energy', 'w', Math.round(s.energy), (el, x) => { el.style.width = x + '%'; el.classList.toggle('low', x < 20); });
    this.set('#b-thirst', 'w', Math.round(s.thirst), (el, x) => { el.style.width = x + '%'; el.classList.toggle('low', x < 20); });
    this.set('#v-thirst', 't', Math.round(s.thirst), (el, x) => { el.textContent = x; });
    this.set('#b-blood', 'w', Math.round(s.blood), (el, x) => { el.style.width = x + '%'; el.classList.toggle('low', x < 30); });
    this.set('#v-blood', 't', Math.round(s.blood), (el, x) => { el.textContent = x; });
    this.set('#wx-temp', 't', Math.round(this.temp == null ? s.temp : this.temp), (el, x) => { el.textContent = x + '°C'; const c = this.$('#wxchip'); if (c) { c.classList.toggle('hotc', x >= 33); c.classList.toggle('coldc', x <= 18); } });
    if (this.weather) { const k = this.weather.kind; this.set('#wx-t', 't', k, (el, x) => { el.textContent = WX_LABEL[x]; const i = this.$('#wx-i'); if (i) i.textContent = WX_ICON[x]; }); }
    const fp = Math.round((v.fuel / VAN.FUEL_MAX) * 100);
    this.set('#b-fuel', 'w', fp, (el, x) => { el.style.width = x + '%'; el.classList.toggle('low', x < 15); });
    this.set('#v-fuel', 't', Math.round(v.fuel), (el, x) => { el.textContent = x + '%'; });
    { const solW0 = Math.round((this.solarKW ? this.solarKW() : 0) * 1000), pbW = this.pbActive() ? Math.round(this.pbPowerKW() * 1000) : 0, solW = solW0 + pbW, netW = Math.round((v.netKW || 0) * 1000), outW = Math.max(0, solW - netW);   // masuk = 4 panel x daya per panel; keluar = mesin + lampu + oven (klien: dihitung dari net)
      this.set('#w-in', 't', solW, (el) => { el.textContent = '+' + fmtW(solW); el.classList.toggle('off', solW <= 0); });
      this.set('#w-out', 't', outW, (el) => { el.textContent = '\u2212' + fmtW(outW); el.classList.toggle('off', outW <= 0); });
      this.set('#v-solar', 't', solW0, (el) => { el.textContent = (solW0 > 0 ? '\u2600 ' : '\u263e ') + fmtW(solW0) + ' kW'; el.classList.toggle('up', solW0 > 0); el.title = 'Panel 1-4: ' + (this.solarP || [0, 0, 0, 0]).map((x) => fmtN(x, 1) + ' kW').join(' · '); }); }
    this.set('#v-hunger', 't', Math.round(s.hunger), (el, x) => { el.textContent = x; });
    this.set('#v-energy', 't', Math.round(s.energy), (el, x) => { el.textContent = x; });
    const hh = Math.floor(s.time), mm = Math.floor((s.time - hh) * 60);
    this.set('#clock', 't', hh * 60 + mm, (el) => { el.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); });
    this.set('#v-bag', 't', s.itemTotal, (el, x) => { el.textContent = x > 99 ? '99+' : x; el.hidden = !x; });
    this.set('#speed', 't', Math.round(v.speedKmh), (el, x) => { el.textContent = x; });
    this.set('#gear-disp', 't', v.gear, (el, x) => { el.textContent = GEAR_LABEL[x]; el.className = x === -1 ? 'rev' : x === 0 ? 'neutral' : ''; });
    this.set('#rpm', 'w', Math.round(v.rpm / 60), (el, x) => { el.style.width = Math.min(100, x) + '%'; el.classList.toggle('red', x > 85); });
    this.set('#btn-engine', 'on', v.engineOn, (el, x) => el.classList.toggle('on', x));
    this.set('#lamp-eng', 'on', v.engineOn, (el, x) => el.classList.toggle('on', x));
    this.set('#lamp-lig', 'on', v.lights, (el, x) => el.classList.toggle('on', x));
    this.set('#lamp-fuel', 'on', fp < 15, (el, x) => el.classList.toggle('on', x));
    this.set('#btn-lights', 'on', v.lights, (el, x) => el.classList.toggle('on', x));
    this.set('#btn-hand', 'on', this.handSet, (el, x) => el.classList.toggle('on', x));
    this.set('#hand-warn', 'on', this.handSet && me.mode !== FOOT, (el, x) => el.classList.toggle('show', x));
    this.set('#sleepov', 'on', s.sleeping, (el, x) => el.classList.toggle('show', x));
    { const dy = Math.round(s.dying * 50) / 50; this.set('#dying', 'o', dy, (el, x) => { el.style.opacity = x ? String(Math.min(1, 0.25 + x)) : '0'; el.style.backdropFilter = el.style.webkitBackdropFilter = x ? 'blur(' + (x * 5).toFixed(1) + 'px) saturate(' + (1 - x * 0.6).toFixed(2) + ')' : 'none'; });
      if (dy > 0 && this.audio.ok && !this.paused) { this._hbT = (this._hbT || 0) - 1 / 60; if (this._hbT <= 0) { this._hbT = 0.9 - dy * 0.4; this.audio.heartbeat(0.25 + dy * 0.5); } }
      this.set('#v-bodyt', 't', s.bodyT.toFixed(1), (el, x) => { el.textContent = x + '°'; }); this.set('#b-bodyt', 'w', Math.round(Math.max(0, Math.min(100, (s.bodyT - 30) / 6.6 * 100))), (el, x) => { el.style.width = x + '%'; el.classList.toggle('low', s.bodyT < 35); }); this.set('#vt-temp', 'h', s.bodyT < 36.1, (el, x) => { el.hidden = !x; }); }
    this.set('#btn-heat', 'on', !!v.heater, (el, x) => el.classList.toggle('on', x));
    this.set('#vig', 'o', Math.round(s.drowsy * 100) / 100, (el, x) => { el.style.opacity = String(x * 0.9); });

    // mode HUD
    const drv = this.isDriver();
    this.cls('m-drive', drv); this.cls('m-foot', me.mode === FOOT); this.cls('m-in', me.mode === IN); this.cls('m-seat', me.mode === SEAT);
    const nv = this.nearVan();
    this.cls('near-van', nv);
    const nd = this.nearestDoor(), dOpen = !!(nd && this.doors[nd.id]);
    this.set('#btn-dopen', 'show', !!nd && !dOpen, (el, x) => el.classList.toggle('show', x));
    this.set('#btn-dclose', 'show', !!nd && dOpen, (el, x) => el.classList.toggle('show', x));
    const seatId = this.freeSeatNear();
    this.set('#btn-sit', 'show', me.mode === IN && seatId >= 0, (el, x) => el.classList.toggle('show', x));
    this.setAct('#btn-sit', seatId >= 5 ? 'bed' : 'seat', seatId === 0 ? 'Duduk (sopir)' : seatId >= 5 ? 'Rebahan' : 'Duduk');
    this.setAct('#btn-stand', 'stand', me.mode === SEAT && me.seat >= 5 ? 'Bangun' : 'Berdiri');
    this.set('#btn-oven', 'show', this.nearOven() && !this.ui.open, (el, x) => el.classList.toggle('show', x));
    this.set('#btn-stand', 'show', me.mode === SEAT, (el, x) => el.classList.toggle('show', x));
    this.set('#btn-jump', 'show', me.mode === FOOT, (el, x) => el.classList.toggle('show', x));

    { const on = !!(this.phoneSys && this.phoneSys.phone && this.phoneSys.phone.torch); const want = on ? 2.6 : 0; if (this.torchL.intensity !== want) this.torchL.intensity = want; this.torchL.visible = on; }
    // slot cepat + barang di tangan
    { const hid = this.surv.held(); me.held = hid || 0; me.flags = (this.surv.sleeping || this._fainted ? 4 : 0) | (this.burnT > 0 ? 2 : 0) | (me.rag ? 8 | (me.rag.fwd > 0 ? 16 : 0) | (me.rag.big ? 32 : 0) : 0);
      const bag = this.ui.open && this.ui.mode === 'bag', phoneOpen = !!(this.phoneSys && this.phoneSys.open);
      const vis = (me.mode !== SEAT || bag) && (!this.ui.open || bag) && !this.menuOpen && !this.surv.sleeping && !this.surv.dead && !phoneOpen;
      this.hotbar.refresh(vis, vis ? this.heldActs() : []);
      if ((hid === 'pistol_laser' || hid === 'pistol_air' || hid === 'korek_listrik' || (ITEM_BY_ID[hid] && ITEM_BY_ID[hid].seed)) && this._aimHid !== hid && me.mode === FOOT && this.camMode !== 0) this.camMode = 0;   // pistol/korek: pandangan orang pertama (crosshair di tengah layar)
      this._aimHid = hid;
      { const xh = this.$('#xhair'); if (xh) { const gun = hid === 'pistol_laser' || hid === 'pistol_air', sd = !!(ITEM_BY_ID[hid] && ITEM_BY_ID[hid].seed), lt = hid === 'korek_listrik' || sd, on = (gun || lt) && vis && this.camMode === 0 && me.mode === FOOT && !me.rag;
          let cls = 'show ' + (gun ? 'gun' : 'lit'); if (on && lt) { const a = this.aimNow(4.0); cls += a && a.ok && (!sd || (a.kind === 'ground' && !this.life.plantCheck(a.x, a.z))) ? '' : ' far'; }
          if (this._xhC !== (on ? cls : '')) { this._xhC = on ? cls : ''; xh.className = on ? cls : ''; } } }
      const want = vis && me.mode !== SEAT && this.camMode === 0 && !bag ? hid : null;
      if (this._fpId !== want) {
        this._fpId = want; this.fpTool = null;
        if (this.fpHold) { this.camera.remove(this.fpHold); this.fpHold = null; this.fpRig = null; }
        if (want === 'pancing') { const rig = this.fpRig = buildRodRig(this.THREE); const rg = rig.root; rg.position.set(0.3, -0.4, -0.45); rg.rotation.set(-0.85, 0.1, -0.12); this.camera.add(rg); this.fpHold = rg; this.fpBase = [0.3, -0.4]; if (!this.camera.parent) this.scene.add(this.camera); }
        else if (want) { this.fpBase = [0.3, -0.26]; this.fpTool = null; const g = this.held3d.make(want, heldSize(want), true); if (g) { if (want === 'pancing') { g.position.set(0.32, -0.42, -0.7); g.rotation.set(-1.0, 0.0, -0.18); } else if (want === 'kapak') { g.position.set(0.36, -0.3, -0.62); g.rotation.set(0.45, -0.25, 0.3); this.fpBase = [0.36, -0.3]; this.fpTool = [0.45, -0.62, 1]; } else if (want === 'pistol_laser' || want === 'pistol_air') { g.position.set(0.22, -0.2, -0.5); g.rotation.set(0.05, Math.PI + 0.12, 0); this.fpBase = [0.22, -0.2]; this.fpTool = [0.05, -0.5, 2]; } else if (want === 'korek_listrik') { g.position.set(0.24, -0.2, -0.5); g.rotation.set(-1.0, Math.PI, 0); this.fpBase = [0.24, -0.2]; this.fpTool = [-1.0, -0.5, 3]; } else { g.position.set(0.3, -0.26, -0.55); g.rotation.set(0.25, -0.5, 0.15); } this.camera.add(g); this.fpHold = g; if (!this.camera.parent) this.scene.add(this.camera); } }
      }
      if (this.fpHold) { const t = performance.now() / 1000, sp = Math.min(1, me.speed / 4), b = this.fpBase || [0.3, -0.26]; this.fpHold.position.y = b[1] + Math.sin(t * 8) * 0.012 * sp + Math.sin(t * 1.3) * 0.004; this.fpHold.position.x = b[0] + Math.cos(t * 4) * 0.01 * sp; if (this.fpTool) this.swingFp(this._dt || 0.016); }
    }
    // remot derek
    for (const id of ['front', 'rear']) {
      const w = W[id]; let status, led = 'off';
      if (w.state === 'idle') { const p = w.pick(v, this.world); status = p ? 'Bidik: ' + w.nameOf(p.anchor) + ' ' + Math.round(p.dist) + ' m' : 'Tidak ada benda (maks ' + WINCH_RANGE + ' m)'; led = p ? 'ready' : 'off'; }
      else if (w.state === 'extending') { status = 'Menembak tali...'; led = 'busy'; }
      else { status = (w.reeling ? 'MENARIK · ' : 'Terikat · ') + Math.round(w.dist) + ' m'; led = w.reeling ? 'pull' : 'on'; }
      this.set('#w-' + id + '-st', 't', status, (el, x) => { el.textContent = x; });
      this.set('#w-' + id + '-led', 'c', led, (el, x) => { el.className = 'led ' + x; });
      this.set('#w-' + id + '-fire', 't', w.state === 'idle' ? 'PASANG' : 'LEPAS', (el, x) => { el.textContent = x; el.classList.toggle('on', x === 'LEPAS'); });
      this.set('#w-' + id + '-reel', 'r', w.reeling ? 1 : 0, (el, x) => { el.textContent = x ? 'STOP' : 'TARIK'; el.classList.toggle('on', !!x); });
      this.set('#w-' + id + '-reel', 'd', w.state === 'attached', (el, x) => el.classList.toggle('dis', !x));
      this.set('#w-' + id + '-slack', 'd', w.state === 'attached', (el, x) => el.classList.toggle('dis', !x));
    }

    // daftar pemain + ping
    this._pt = (this._pt || 0) + dt;
    if (this._pt > 1) {
      this._pt = 0;
      const names = this.role === 'host' ? [this.user + ' (host)', ...[...this.peers.keys()]] : (this.remotePoses || []).map((a) => a[0] + (a[0] === this.opts.hostName ? ' (host)' : ''));
      if (this.role !== 'host' && !names.includes(this.user)) names.push(this.user);
      const ping = this.role === 'host' ? '' : '  ·  ' + Math.round(this.net ? this.net.ping : 0) + ' ms';
      this.set('#plist-t', 't', names.length + ping, (el) => { el.textContent = names.length + (names.length === 1 ? ' pemain' : ' pemain') + ping; const pl = this.$('#plist'); if (pl) pl.title = names.join(', '); });
      this.set('#m-players', 't', names.join(', ') + ping, (el, x) => { el.textContent = x; });
    }
    this._mf = ((this._mf || 0) + 1) % 4; if (this._mf === 0) this.mini.draw(v, this.minimapMarks());
  }

  /** Penanda minimap: tiap pemain {n nama, foot (di luar van), x, z, yaw, me, drv (pengemudi)}. */
  minimapMarks() {
    const raw = this.role === 'host' ? [[this.user, ...this.me.pose()], ...[...this.peers.values()].map((p) => [p.name, ...p.pose])] : (this.remotePoses || []).slice();
    if (!raw.some((a) => a[0] === this.user)) raw.push([this.user, ...this.me.pose()]);
    const drv = this.driverName(), out = [];
    for (const a of raw) {
      const mine = a[0] === this.user, q = mine ? [this.user, ...this.me.pose()] : a;
      out.push({ n: q[0], foot: q[1] === FOOT, x: q[3], z: q[5], yaw: q[6] || 0, me: mine, drv: q[0] === drv });
    }
    return out;
  }

  /** Resolusi selalu mengikuti layar perangkat (tidak pernah diturunkan). Bila FPS rendah hanya jumlah pohon yang dikurangi. */
  perf(dt) {
    if (this.paused) return;
    this.perfT += dt; this.fpsAcc += dt; this.fpsN++;
    if (this.perfT < 3) return;
    const fps = this.fpsN / this.fpsAcc; this.perfT = 0; this.fpsAcc = 0; this.fpsN = 0;
    if (fps < 24 && this.perfLevel < 1) {
      this.perfLevel = 1;
      this.wr.q.treeFrac = Math.min(this.wr.q.treeFrac, 0.2); this.wr.dirty = true;
    }
  }
}

Object.assign(Game.prototype, dropMethods, lifeMethods);
