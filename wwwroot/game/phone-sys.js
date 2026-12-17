// phone-sys.js - menyatukan HP dengan game: state & konektivitas, sinkron multiplayer, chat teks, voice room, peredam suara game.
import { MusicPlayer } from './music.js';
import { PhoneState } from './phone.js';
import { PhoneNet } from './phone-net.js';
import { PhoneUI } from './phone-ui.js';
import { Voice } from './voice.js';
import { FOOT } from './player.js';

const MAX_TEXT = 300, MAX_HIST = 200;
const DEF = Object.freeze({ on: false, w: false, ss: '', h: false, c: false, vj: false, cv: false });

export class PhoneSystem {
  constructor(g, save) {
    this.g = g; this.me = g.user;
    this.phone = new PhoneState(); this.phone.fromSave(save);
    this.pnet = new PhoneNet(g.world);
    this.remote = {};                 // name -> {on,w,ss,h,c,vj} dari pemain lain
    this.players = {}; this.stat = {};
    this.chat = new Map(); this.unread = new Map(); this.outQ = [];
    this.vjoin = false;
    this.voice = new Voice(this.me, (to, sig) => this.sendTo(to, { k: 'v', sig }));
    this.info = { cell: null, link: null, internet: false, scan: [] };
    this._t = 1; this._pubSig = ''; this._pubT = 0; this._badge = -1;
    this.music = new MusicPlayer(() => (g.net && g.net.token) || '');
    this.ui = new PhoneUI(g.root, this.api());
    window.addEventListener('pagehide', () => this.voice.leave());
  }

  get has() { return this.g.surv.count('hp') > 0; }
  get open() { return this.ui.open; }

  toggle() {
    if (!this.has) { this.g.toast('Kamu belum punya handphone. Ambil di Toko (menu tas / belanja)'); return; }
    if (this.ui.open) { this.ui.hide(); return; }
    this.g.ui && this.g.ui.close(); this.ui.show();
  }

  // ------------------------------------------------------------ api untuk UI
  api() {
    const s = this;
    return {
      phone: s.phone, myName: () => s.me, hours: () => s.g.surv.time, info: () => s.info,
      close: () => { s.g.ctl.enabled = true; },
      openShop: () => s.g.openShopApp(),
      people: () => s.people(),
      chat: {
        history: (n) => s.chat.get(n) || [], send: (n, t) => s.sendChat(n, t),
        unread: (n) => s.unread.get(n) || 0, read: (n) => { if (s.unread.get(n)) { s.unread.delete(n); s._badge = -1; } },
        totalUnread: () => { let n = 0; for (const v of s.unread.values()) n += v; return n; },
      },
      music: s.music,
      voice: {
        get joined() { return s.voice.joined; }, get mic() { return s.voice.mic; }, get micOk() { return s.voice.micOk; }, get error() { return s.voice.error; },
        members: () => s.voiceMembers(),
        join: async () => { await s.voice.join(); s.vjoin = true; s.publish(true); },
        leave: () => { s.voice.leave(); s.vjoin = false; s.publish(true); },
        toggleMic: () => s.voice.toggleMic(),
      },
    };
  }

  // ------------------------------------------------------------ posisi & jaringan
  posOf(name) {
    const g = this.g;
    if (name === this.me) return g.me.mode === FOOT ? [g.me.x, g.me.z] : [g.vs.x, g.vs.z];
    let pose = null;
    if (g.role === 'host') { const p = g.peers.get(name); pose = p && p.pose; }
    else { const a = (g.remotePoses || []).find((r) => r[0] === name); pose = a && a.slice(1); }
    if (!pose) return null;
    return pose[0] === FOOT ? [pose[2], pose[4]] : [g.vs.x, g.vs.z];
  }

  names() {
    const g = this.g, out = new Set([this.me]);
    if (g.role === 'host') for (const n of g.peers.keys()) out.add(n);
    else { for (const a of g.remotePoses || []) out.add(a[0]); if (g.opts.hostName) out.add(g.opts.hostName); }
    return [...out];
  }

  hostName() { return this.g.role === 'host' ? this.me : this.g.opts.hostName; }

  /** Hitung ulang status jaringan semua pemain (±4x/detik). */
  recompute() {
    const pl = {};
    for (const n of this.names()) {
      const p = this.posOf(n); if (!p) continue;
      const st = n === this.me ? Object.assign({ vj: this.vjoin }, this.phone.pub()) : (this.remote[n] || DEF);
      pl[n] = { name: n, x: p[0], z: p[1], on: !!st.on, w: !!st.w, ss: st.ss || '', h: !!st.h, c: !!st.c, vj: !!st.vj };
    }
    this.players = pl;
    const N = this.pnet, stat = {};
    for (const n in pl) stat[n] = N.status(pl[n], pl);
    this.stat = stat;
    const me = pl[this.me]; if (!me) return;
    if (this.phone.ssid && !stat[this.me].link) this.phone.ssid = '';        // di luar jangkauan: WiFi putus
    const st = stat[this.me];
    this.info = { cell: st.cell, link: st.link ? { ssid: this.phone.ssid, kind: st.link.kind, internet: st.link.internet, q: st.link.q, d: st.link.d } : null, internet: st.internet, scan: N.scan(me, pl) };
  }

  reach(name) { const a = this.stat[this.me], b = this.stat[name]; return !!(a && b && this.pnet.reach(a, b)); }

  people() {
    const host = this.hostName();
    return this.names().filter((n) => n !== this.me).sort((a, b) => (a === host ? -1 : b === host ? 1 : a.localeCompare(b))).map((n) => ({ name: n, host: n === host, online: this.reach(n) }));
  }

  voiceMembers() {
    const out = [{ name: this.me, me: true }];
    for (const n in this.players) if (n !== this.me && this.players[n].vj && this.reach(n)) out.push({ name: n, me: false });
    return out;
  }

  // ------------------------------------------------------------ pembaruan per frame
  update(dt) {
    const ph = this.phone;
    const g = this.g;
    const ch = g.phoneCharge(dt, ph.battery); ph.chg = ch.mode; ph.chgRate = ch.rate;
    ph.update(dt, () => this.info.scan);
    // ada keluaran suara dari HP (musik / voice room, juga saat HP ditutup): HP 100%, suara game 50%
    const out = this.music.playing || (this.voice.joined && this.voiceMembers().length > 1);
    g.audio && g.audio.setDuck && g.audio.setDuck(out ? 0.5 : 1);
    this._t += dt;
    if (this._t >= 0.25) {
      this._t = 0; this.recompute();
      if (this.music.playing && !(this.info.internet && this.phone.on)) this.music.pause();   // tanpa internet / baterai habis: musik berhenti
      if (this.voice.joined) this.voice.sync(Object.values(this.players).filter((p) => p.vj).map((p) => p.name), (n) => this.reach(n));
      if (this.ui.open) this.ui.refresh();
      this.publish(false);
      const b = this.totalUnread(); if (b !== this._badge) { this._badge = b; const el = g.$('#v-phone'); if (el) { el.hidden = !b; el.textContent = b; } }
    }
    const btn = g.$('#btn-phone'); if (btn) { btn.classList.toggle('dim', !this.has); btn.classList.toggle('on', this.ui.open); btn.classList.toggle('ph-act', !this.ui.open && (this.music.playing || this.voice.joined)); btn.classList.toggle('ph-chg', !this.ui.open && this.phone.battery < 100); btn.setAttribute('aria-pressed', this.ui.open ? 'true' : 'false'); }
  }

  totalUnread() { let n = 0; for (const v of this.unread.values()) n += v; return n; }

  // ------------------------------------------------------------ sinkron
  /** Status HP milik sendiri dikirim ke host (client) / disimpan (host) saat berubah atau tiap 2 dtk. */
  publish(force) {
    const g = this.g, s = this.phone.pub(), arr = [s.on ? 1 : 0, s.w ? 1 : 0, s.ss, s.h ? 1 : 0, s.c ? 1 : 0, this.vjoin ? 1 : 0, this.phone.charging && this.phone.chg === 'van' ? 1 : 0], sig = arr.join('|');
    this._pubT += 0.25;
    if (!force && sig === this._pubSig && this._pubT < 2) return;
    this._pubSig = sig; this._pubT = 0; this._arr = arr;
    if (g.role !== 'host') g.flushClient(true);
  }

  /** Client: tambahkan data HP ke paket yang dikirim ke host. */
  collect(d) {
    this._sendN = (this._sendN || 0) + 1;
    if (this._arr && (this._sentSig !== this._pubSig || this._sendN % 40 === 0)) { d.ph = this._arr; this._sentSig = this._pubSig; }
    if (this.outQ.length) { d.x = this.outQ.splice(0); }
  }

  static parse(a) { return Array.isArray(a) ? { on: !!a[0], w: !!a[1], ss: String(a[2] || '').slice(0, 40), h: !!a[3], c: !!a[4], vj: !!a[5], cv: !!a[6] } : null; }

  /** Host: data HP dari pemain `from` (ph = status, x = pesan untuk diteruskan). */
  onPeerData(from, d) {
    if (d.ph) { const p = PhoneSystem.parse(d.ph); if (p) this.remote[from] = p; }
    if (Array.isArray(d.x)) for (const e of d.x.slice(0, 8)) {
      if (!e || typeof e.to !== 'string' || !e.m || typeof e.m !== 'object') continue;
      if (e.m.k === 'chat' && !this.reach_pair(from, e.to)) continue;   // aturan jaringan ditegakkan di host (sinyal voice selalu diteruskan; suara disaring di penerima)
      if (e.to === this.me) this.receive(from, e.m); else this.g.net.send({ t: 'to', p: e.to, d: { px: { from, m: e.m } } });
    }
  }
  reach_pair(a, b) { const x = this.stat[a], y = this.stat[b]; return !!(x && y && this.pnet.reach(x, y)); }

  /** Host: status semua pemain untuk snapshot. */
  snapshotStates() {
    const o = {}, me = this.phone.pub();
    o[this.me] = [me.on ? 1 : 0, me.w ? 1 : 0, me.ss, me.h ? 1 : 0, me.c ? 1 : 0, this.vjoin ? 1 : 0];
    for (const n in this.remote) { const r = this.remote[n]; if (this.g.peers.has(n)) o[n] = [r.on ? 1 : 0, r.w ? 1 : 0, r.ss, r.h ? 1 : 0, r.c ? 1 : 0, r.vj ? 1 : 0]; }
    return o;
  }
  dropPeer(name) { delete this.remote[name]; this.voice.drop(name); this.chat.delete(name); this.unread.delete(name); }

  /** Client: snapshot dari host. */
  onSnap(d) {
    if (!d.ph) return;
    for (const n in d.ph) { if (n === this.me) continue; const p = PhoneSystem.parse(d.ph[n]); if (p) this.remote[n] = p; }
    for (const n of Object.keys(this.remote)) if (!(n in d.ph)) delete this.remote[n];
  }

  /** Pesan HP masuk (client: dari host; host: langsung). */
  onMsg(px) { if (px && typeof px.from === 'string' && px.m) this.receive(px.from, px.m); }

  receive(from, m) {
    if (m.k === 'chat' && typeof m.text === 'string') {
      const h = this.chat.get(from) || []; h.push({ mine: false, text: m.text.slice(0, MAX_TEXT), t: Date.now() }); if (h.length > MAX_HIST) h.shift(); this.chat.set(from, h);
      const viewing = this.ui.open && this.phone.app === 'chat' && this.ui.chatWith === from;
      if (!viewing) { this.unread.set(from, (this.unread.get(from) || 0) + 1); this.g.audio && this.g.audio.blip && this.g.audio.blip(880, 0.1, 'sine', 0.12); }
      if (this.ui.open) this.ui.refresh(true);
    } else if (m.k === 'v') this.voice.onSignal(from, m.sig);
  }

  sendTo(to, m) {
    if (this.g.role === 'host') this.g.net.send({ t: 'to', p: to, d: { px: { from: this.me, m } } });
    else { this.outQ.push({ to, m }); this.g.flushClient(true); }
  }

  sendChat(to, text) {
    text = String(text || '').trim().slice(0, MAX_TEXT);
    if (!text) return { ok: false, msg: 'Pesan kosong' };
    if (!this.phone.on) return { ok: false, msg: 'HP mati' };
    if (!this.reach(to)) return { ok: false, msg: 'Offline: pesan tidak terkirim' };
    const h = this.chat.get(to) || []; h.push({ mine: true, text, t: Date.now() }); if (h.length > MAX_HIST) h.shift(); this.chat.set(to, h);
    this.sendTo(to, { k: 'chat', text });
    return { ok: true };
  }
}
