// controls.js - kontrol sentuh (tombol + joystick) + keyboard. Mode 'drive' (di kursi sopir) atau 'walk' (jalan kaki / di dalam van).
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Controls {
  constructor(root, canvas, h) {
    this.h = h; this.mode = 'walk';
    this.throttle = 0; this.brake = 0; this.steer = 0;
    this.stickX = 0; this.stickY = 0; this._jump = false;
    this.held = { gas: false, brake: false, left: false, right: false, drift: false, slackfront: false, slackrear: false };
    this.keys = new Set(); this.drag = { dx: 0, dy: 0 }; this.dragging = false;
    this.enabled = true;
    const q = (s) => root.querySelector(s);

    const hold = (el, key) => {
      if (!el) return;
      const on = (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) {} this.held[key] = true; el.classList.add('down'); };
      const off = () => { this.held[key] = false; el.classList.remove('down'); };
      el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    const tap = (el, fn) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('down'); fn(); });
      const up = () => el.classList.remove('down');
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    hold(q('#btn-gas'), 'gas'); hold(q('#btn-brake'), 'brake'); hold(q('#btn-left'), 'left'); hold(q('#btn-right'), 'right'); hold(q('#btn-hand'), 'drift');
    tap(q('#btn-hand'), () => h.hand()); tap(q('#gear-up'), () => h.gear(1)); tap(q('#gear-down'), () => h.gear(-1));
    tap(q('#btn-engine'), () => h.engine()); tap(q('#btn-lights'), () => h.lights()); tap(q('#btn-heat'), () => h.heat()); tap(q('#btn-eat'), () => h.eat()); tap(q('#btn-phone'), () => h.phone());
    tap(q('#btn-sleep'), () => h.sleep()); tap(q('#btn-cam'), () => h.camera()); tap(q('#btn-menu'), () => h.menu()); tap(q('#btn-shop'), () => h.shop());
    tap(q('#btn-remote'), () => h.toggleRemote()); tap(q('#remote-close'), () => h.toggleRemote());
    tap(q('#btn-dopen'), () => h.doorOpen()); tap(q('#btn-dclose'), () => h.doorClose()); tap(q('#btn-sit'), () => h.sit()); tap(q('#btn-oven'), () => h.ovenOpen()); tap(q('#btn-stand'), () => h.stand());
    tap(q('#btn-jump'), () => { this._jump = true; });
    for (const id of ['front', 'rear']) {
      tap(q('#w-' + id + '-fire'), () => h.winch(id, 'fire'));
      tap(q('#w-' + id + '-reel'), () => h.winch(id, 'reel'));
      hold(q('#w-' + id + '-slack'), 'slack' + id);
    }

    // joystick virtual
    const stick = q('#stick'), knob = q('#stick-knob');
    if (stick) {
      let sid = null;
      const upd = (e) => {
        const r = stick.getBoundingClientRect(), R = r.width / 2;
        let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R); const l = Math.hypot(dx, dy);
        if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
        this.stickX = dx / R; this.stickY = dy / R;
        if (knob) knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      };
      const end = (e) => { if (e.pointerId !== sid) return; sid = null; this.stickX = this.stickY = 0; if (knob) knob.style.transform = 'translate(0,0)'; };
      stick.addEventListener('pointerdown', (e) => { e.preventDefault(); if (sid !== null) return; sid = e.pointerId; try { stick.setPointerCapture(sid); } catch (_) {} upd(e); });
      stick.addEventListener('pointermove', (e) => { if (e.pointerId === sid) upd(e); });
      stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end); stick.addEventListener('lostpointercapture', end);
    }

    // keyboard
    const KEYMAP = {
      KeyE: () => (this.mode === 'drive' ? h.gear(1) : h.enter()), KeyQ: () => h.gear(-1), PageUp: () => h.gear(1), PageDown: () => h.gear(-1),
      KeyF: () => h.engine(), KeyL: () => h.lights(), KeyH: () => h.heat(), KeyX: () => h.eat(), KeyI: () => h.eat(), KeyK: () => h.shop(), KeyZ: () => h.sleep(),
      Digit1: () => h.slot && h.slot(0), Digit2: () => h.slot && h.slot(1), Digit3: () => h.slot && h.slot(2), Digit4: () => h.slot && h.slot(3),
      KeyV: () => h.camera(), Escape: () => h.menu(), KeyP: () => h.menu(),
      Enter: () => h.enter(), KeyO: () => h.doorToggle(), KeyM: () => h.phone(), KeyH: () => h.sit(), KeyJ: () => h.exit(),
      Digit1: () => h.winch('front', 'fire'), Digit2: () => h.winch('front', 'reel'), Digit3: () => h.winch('rear', 'fire'), Digit4: () => h.winch('rear', 'reel'),
    };
    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const moveKeys = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
      if (e.repeat) { if (KEYMAP[e.code] || moveKeys.includes(e.code)) e.preventDefault(); return; }
      this.keys.add(e.code);
      if (e.code === 'Space') { e.preventDefault(); if (this.enabled) { if (this.mode === 'drive') h.hand(); else this._jump = true; } return; }
      if (KEYMAP[e.code]) { e.preventDefault(); if (this.enabled || e.code === 'Escape' || e.code === 'KeyP') KEYMAP[e.code](); }
      if (e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); for (const k in this.held) this.held[k] = false; this.stickX = this.stickY = 0; });

    // geser layar kosong = lihat sekeliling
    let id = null, lx = 0, ly = 0;
    canvas.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; lx = e.clientX; ly = e.clientY; this.dragging = true; try { canvas.setPointerCapture(id); } catch (_) {} });
    canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; this.drag.dx += e.clientX - lx; this.drag.dy += e.clientY - ly; lx = e.clientX; ly = e.clientY; });
    const end = (e) => { if (e.pointerId === id) { id = null; this.dragging = false; } };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  }

  get slackFront() { return this.held.slackfront || this.keys.has('KeyR'); }
  get slackRear() { return this.held.slackrear || this.keys.has('KeyT'); }
  get driftHold() { return this.held.drift || this.keys.has('Space'); }

  consumeDrag() { const d = { dx: this.drag.dx, dy: this.drag.dy }; this.drag.dx = this.drag.dy = 0; return d; }
  consumeJump() { const j = this._jump; this._jump = false; return j; }

  /** Gerak jalan kaki: {fwd, str, sprint}. */
  getMove() {
    const k = this.keys;
    let fwd = -this.stickY, str = this.stickX;
    if (k.has('KeyW') || k.has('ArrowUp')) fwd += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) fwd -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) str += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) str -= 1;
    const mag = Math.hypot(fwd, str);
    return { fwd: clamp(fwd, -1, 1), str: clamp(str, -1, 1), sprint: k.has('ShiftLeft') || k.has('ShiftRight') || mag > 1.05 || Math.hypot(this.stickX, this.stickY) > 0.92 };
  }

  update(dt) {
    const k = this.keys;
    if (!this.enabled || this.mode !== 'drive') { this.throttle = this.brake = this.steer = 0; if (!this.enabled) return; }
    else {
      const gas = this.held.gas || k.has('KeyW') || k.has('ArrowUp');
      const brk = this.held.brake || k.has('KeyS') || k.has('ArrowDown');
      const l = this.held.left || k.has('KeyA') || k.has('ArrowLeft'), r = this.held.right || k.has('KeyD') || k.has('ArrowRight');
      const ramp = (cur, target, up, down) => cur + clamp(target - cur, -down * dt, up * dt);
      this.throttle = ramp(this.throttle, gas ? 1 : 0, 4.5, 9);
      this.brake = ramp(this.brake, brk ? 1 : 0, 7, 12);
      const st = (r ? 1 : 0) - (l ? 1 : 0);
      this.steer = ramp(this.steer, st, st !== 0 && this.steer !== 0 && Math.sign(st) !== Math.sign(this.steer) ? 9 : 3.4, 6);
    }
  }
}
