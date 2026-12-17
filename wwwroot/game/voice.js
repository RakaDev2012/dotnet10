// voice.js - voice room: mesh WebRTC antar pemain (sinyal lewat relay server/host). Audio remote hanya diputar bila pemain
// terjangkau secara jaringan (phone-net.reach) - itulah aturan "satu jaringan / internet".
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];

export class Voice {
  /** send(to, sig): kirim sinyal ke pemain `to` lewat game. */
  constructor(me, send) {
    this.me = me; this.send = send; this.joined = false; this.mic = false; this.stream = null; this.micOk = false;
    this.peers = new Map();      // name -> {pc, audio, pending:[], ready}
    this.error = '';
  }

  async join() {
    if (this.joined) return;
    this.error = '';
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-mic');
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      this.micOk = true;
      for (const t of this.stream.getAudioTracks()) t.enabled = false;     // mulai dalam keadaan bisu
    } catch (e) { this.stream = null; this.micOk = false; this.error = 'Mikrofon tidak tersedia / izin ditolak (hanya mendengar)'; }
    this.joined = true; this.mic = false;
  }

  leave() {
    this.joined = false; this.mic = false;
    for (const n of [...this.peers.keys()]) this.drop(n);
    if (this.stream) { for (const t of this.stream.getTracks()) t.stop(); this.stream = null; }
    this.micOk = false;
  }

  toggleMic() {
    if (!this.joined || !this.micOk) return false;
    this.mic = !this.mic;
    for (const t of this.stream.getAudioTracks()) t.enabled = this.mic;
    return this.mic;
  }

  /** Sinkronkan koneksi dengan daftar anggota voice (names) dan keterjangkauan (reach(name) -> bool). */
  sync(members, reach) {
    if (!this.joined) return;
    const want = new Set(members.filter((n) => n !== this.me));
    for (const n of [...this.peers.keys()]) if (!want.has(n)) this.drop(n);
    for (const n of want) if (!this.peers.has(n) && this.me < n) this.call(n);      // nama yang lebih kecil memulai panggilan
    for (const [n, p] of this.peers) if (p.audio) p.audio.muted = !reach(n);
  }

  _make(name) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = document.createElement('audio'); audio.autoplay = true; audio.volume = 1; audio.playsInline = true; audio.style.display = 'none'; document.body.appendChild(audio);
    const p = { pc, audio, pending: [], remoteSet: false };
    if (this.stream) for (const t of this.stream.getTracks()) pc.addTrack(t, this.stream);
    else pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.ontrack = (e) => { audio.srcObject = e.streams[0] || new MediaStream([e.track]); const pl = audio.play(); if (pl && pl.catch) pl.catch(() => {}); };
    pc.onicecandidate = (e) => { if (e.candidate) this.send(name, { k: 'ice', c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') { if (this.peers.get(name) === p) this.drop(name); } };
    this.peers.set(name, p);
    return p;
  }

  async call(name) {
    if (this.peers.has(name)) return;
    const p = this._make(name);
    try { const o = await p.pc.createOffer(); await p.pc.setLocalDescription(o); this.send(name, { k: 'offer', sdp: o.sdp }); } catch (_) { this.drop(name); }
  }

  /** Sinyal masuk dari pemain `from`. */
  async onSignal(from, sig) {
    if (!this.joined || !sig) return;
    try {
      if (sig.k === 'offer') {
        let p = this.peers.get(from); if (p) this.drop(from);
        p = this._make(from);
        await p.pc.setRemoteDescription({ type: 'offer', sdp: String(sig.sdp) }); p.remoteSet = true;
        const a = await p.pc.createAnswer(); await p.pc.setLocalDescription(a); this.send(from, { k: 'answer', sdp: a.sdp });
        for (const c of p.pending.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
      } else if (sig.k === 'answer') {
        const p = this.peers.get(from); if (!p) return;
        await p.pc.setRemoteDescription({ type: 'answer', sdp: String(sig.sdp) }); p.remoteSet = true;
        for (const c of p.pending.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
      } else if (sig.k === 'ice') {
        const p = this.peers.get(from); if (!p || !sig.c) return;
        if (p.remoteSet) await p.pc.addIceCandidate(sig.c).catch(() => {}); else p.pending.push(sig.c);
      }
    } catch (_) { this.drop(from); }
  }

  drop(name) {
    const p = this.peers.get(name); if (!p) return;
    this.peers.delete(name);
    try { p.pc.close(); } catch (_) {}
    try { p.audio.srcObject = null; p.audio.remove(); } catch (_) {}
  }
}
