// hotbar.js - 4 slot cepat di bawah tengah layar + tombol aksi (Makan/Minum/Pakai/Lempar/Tarik) di atasnya. Seret item dari tas ke slot.
import { ITEM_BY_ID } from './items.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

export class Hotbar {
  /** h: {surv, thumb(id)->url, select(i), act(key), vis()} */
  constructor(root, h) {
    this.h = h; this.sig = ''; this.drag = null;
    this.bar = el('div', 'hotbar'); this.bar.id = 'hotbar'; this.bar.hidden = true;
    this.actBox = el('div', 'hb-act'); this.actBox.id = 'hb-act';
    root.appendChild(this.actBox); root.appendChild(this.bar);
    this.slots = [];
    for (let i = 0; i < 4; i++) {
      const b = el('button', 'hslot'); b.type = 'button'; b.dataset.i = i; b.setAttribute('aria-label', 'Slot ' + (i + 1));
      b.innerHTML = '<span class="hk">' + (i + 1) + '</span><span class="hi"></span><span class="hn"></span>';
      let sx = 0, sy = 0, down = false, moved = false;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); sx = e.clientX; sy = e.clientY; down = true; moved = false; try { b.setPointerCapture(e.pointerId); } catch (_) {} });
      b.addEventListener('pointermove', (e) => {
        if (!down) return;
        if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) > 9 && this.h.surv.slots[i]) { moved = true; this.beginDrag(e, this.h.surv.slots[i], i); }
        else if (moved) this.moveDrag(e);
      });
      const up = (e) => { if (!down) return; down = false; if (moved) { this.endDrag(e); } else if (e.type === 'pointerup') this.h.select(i); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', (e) => { if (moved) this.cancelDrag(); down = false; });
      this.bar.appendChild(b); this.slots.push(b);
    }
  }

  // ---- seret: dari tas (src=-1) atau dari slot (src=0..3). Lepas di slot -> pasang; lepas di luar slot (dari slot) -> kosongkan.
  beginDrag(e, id, src) {
    this.cancelDrag();
    const g = el('div', 'hdrag'); const url = this.h.thumb(id), it = ITEM_BY_ID[id];
    g.innerHTML = url ? '<img alt="" src="' + url + '">' : '<span>' + (it ? it.name.slice(0, 2) : '?') + '</span>';
    document.body.appendChild(g); this.drag = { id, src, g }; this.bar.classList.add('dragging'); this.moveDrag(e);
  }
  moveDrag(e) {
    const d = this.drag; if (!d) return; d.g.style.left = e.clientX + 'px'; d.g.style.top = e.clientY + 'px';
    const t = this.slotAt(e.clientX, e.clientY); for (const s of this.slots) s.classList.toggle('over', s === t);
  }
  slotAt(x, y) { const t = document.elementFromPoint(x, y); const s = t && t.closest && t.closest('.hslot'); return s && this.bar.contains(s) ? s : null; }
  endDrag(e) {
    const d = this.drag; if (!d) return; const s = this.slotAt(e.clientX, e.clientY), sv = this.h.surv;
    if (s) {
      const i = +s.dataset.i;
      if (d.src >= 0 && d.src !== i) { const other = sv.slots[i]; sv.slots[i] = d.id; sv.slots[d.src] = other || null; if (sv.sel === d.src) sv.sel = i; else if (sv.sel === i) sv.sel = d.src; }   // tukar antar-slot
      else if (d.src < 0) sv.setSlot(i, d.id);
    } else if (d.src >= 0) sv.setSlot(d.src, null);   // seret keluar slot = kosongkan
    this.cancelDrag(); this.h.changed && this.h.changed(); this.sig = '';
  }
  cancelDrag() { if (!this.drag) return; this.drag.g.remove(); this.drag = null; this.bar.classList.remove('dragging'); for (const s of this.slots) s.classList.remove('over'); }

  /** acts = [{k, t, ic, cls}] aksi untuk barang yang dipegang. */
  refresh(visible, acts) {
    const sv = this.h.surv, held = sv.held();
    const sig = visible + '|' + sv.slots.map((id) => (id ? id + sv.count(id) : '-')).join(',') + '|' + sv.sel + '|' + acts.map((a) => a.k + a.t).join(',');
    if (sig === this.sig) return; this.sig = sig;
    this.bar.hidden = !visible;
    for (let i = 0; i < 4; i++) {
      const id = sv.slots[i], b = this.slots[i], it = id ? ITEM_BY_ID[id] : null;
      b.classList.toggle('on', sv.sel === i && !!id); b.classList.toggle('empty', !id);
      const hi = b.querySelector('.hi'), hn = b.querySelector('.hn');
      if (it) { const u = this.h.thumb(id); hi.innerHTML = u ? '<img alt="' + it.name + '" src="' + u + '">' : ''; hn.textContent = it.special || it.noCount ? '' : '×' + sv.count(id); b.title = it.name; }
      else { hi.innerHTML = ''; hn.textContent = ''; b.title = 'Slot kosong'; }
    }
    this.actBox.innerHTML = '';
    if (visible) for (const a of acts) {
      const b = el('button', 'act show ' + (a.cls || 'c-info'), '<svg class="ic"><use href="#i-' + a.ic + '"/></svg><span>' + a.t + '</span>'); b.type = 'button';
      let pd = false; b.addEventListener('pointerdown', (e) => { e.preventDefault(); pd = true; this.h.act(a.k); });
      this.actBox.appendChild(b);
    }
  }
}
