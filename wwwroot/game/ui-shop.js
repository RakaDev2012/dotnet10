// ui-shop.js - panel toko (aplikasi HP) & tas (inventori) dengan thumbnail model 3D. THREE diterima sebagai parameter.
import { ITEMS, ITEM_BY_ID, CATEGORIES, GEAR, UNSELLABLE, SELL_RATE } from './items.js';
import { rp } from './wallet.js';
import { FISH_RULES, cookSecs } from './fish.js';
import { isMeat, ovSecs, ovRaw, ovOut, MEAT_COOK_SECS } from './oven-util.js';
const fmtT = (s) => { s = Math.ceil(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
import { buildItemGeometry, itemMaterial } from './item-models.js';

/** Render thumbnail 3D kecil (1 renderer bersama, hasil di-cache sebagai dataURL). */
class Thumbs {
  constructor(THREE, size = 16) {
    this.T = THREE; this.size = size; this.cache = new Map(); this.ok = true;
    try {
      const c = document.createElement('canvas'); c.width = c.height = size;
      this.r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
      this.r.setPixelRatio(1); this.r.setSize(size, size, false); this.r.setClearColor(0x000000, 0);
      this.scene = new THREE.Scene();
      this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 0.95));
      const d = new THREE.DirectionalLight(0xffffff, 0.9); d.position.set(2, 3, 2.5); this.scene.add(d);
      this.cam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
      this.mat = itemMaterial(THREE);
    } catch (e) { this.ok = false; }
  }
  get(id) {
    if (this.cache.has(id)) return this.cache.get(id);
    if (!this.ok) return '';
    const THREE = this.T, it = ITEM_BY_ID[id];
    const g = buildItemGeometry(THREE, it, true); if (it.rod) { g.rotateZ(-0.85); g.computeBoundingBox(); }
    const mesh = new THREE.Mesh(g, this.mat);
    const bb = g.boundingBox, sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z, R = Math.max(sx, sy, sz) * 0.95 + 0.01;
    const cx = (bb.max.x + bb.min.x) / 2, cy = (bb.max.y + bb.min.y) / 2, cz = (bb.max.z + bb.min.z) / 2;
    this.scene.add(mesh);
    this.cam.position.set(cx + R * 1.6, cy + R * 1.15, cz + R * 2.2); this.cam.lookAt(cx, cy, cz);
    this.r.render(this.scene, this.cam);
    let url = ''; try { url = this.r.domElement.toDataURL('image/png'); } catch (_) {}
    this.scene.remove(mesh); g.dispose();
    this.cache.set(id, url);
    return url;
  }
}

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

export class ShopUI {
  /** h: {surv, buy(id,n), sell(id,n), use(id), close()} */
  constructor(THREE, root, h) {
    this.h = h; this.root = root; this.thumbs = new Thumbs(THREE); this.tab = 0; this.mode = null;
    this.box = el('div', 'panel'); this.box.id = 'panel'; this.box.hidden = true;
    this.box.innerHTML = '<div class="pcard" role="dialog" aria-modal="true"><div class="phead"><h2 id="p-title"></h2><button id="p-close" class="btn ghost icon" type="button" aria-label="Tutup"><svg class="ic"><use href="#i-close"/></svg></button></div><div id="p-tabs" class="ptabs"></div><div id="p-grid" class="pgrid"></div><div id="p-foot" class="pfoot"></div></div>';
    root.appendChild(this.box);
    // ketukan yang membuka panel bisa 'menembus' ke tombol X yang muncul tepat di bawah jari -> abaikan klik sesaat setelah dibuka
    const px = this.box.querySelector('#p-close'); px.addEventListener('pointerdown', () => { this._xd = true; }); px.addEventListener('click', () => { if (this._xd) this.close(); this._xd = false; });
    this.box.addEventListener('pointerdown', (e) => { this._bd = e.target === this.box; });
    this.box.addEventListener('click', (e) => { if (this._bd && e.target === this.box) this.close(); this._bd = false; });
    // seret barang dari tas ke slot cepat (hotbar)
    const grid = this.box.querySelector('#p-grid'); let dr = null;
    grid.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'bag' || !this.h.drag) return; const t = e.target.closest && e.target.closest('.ithumb'); if (!t) return;
      const c = t.closest('.icard'); if (!c || !c.dataset.id) return;
      e.preventDefault();
      dr = { id: c.dataset.id, x: e.clientX, y: e.clientY, on: false, pid: e.pointerId };
    });
    grid.addEventListener('pointermove', (e) => {
      if (!dr || e.pointerId !== dr.pid) return;
      if (!dr.on && Math.hypot(e.clientX - dr.x, e.clientY - dr.y) > 9) { dr.on = true; try { grid.setPointerCapture(e.pointerId); } catch (_) {} this.h.drag.beginDrag(e, dr.id, -1); }
      else if (dr.on) this.h.drag.moveDrag(e);
    });
    const dend = (e) => { if (dr && dr.on) this.h.drag.endDrag(e); dr = null; };
    grid.addEventListener('dragstart', (e) => e.preventDefault()); grid.addEventListener('pointerup', dend); grid.addEventListener('pointercancel', () => { if (dr && dr.on) this.h.drag.cancelDrag(); dr = null; });
    this.box.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  }
  get open() { return !this.box.hidden; }
  close() { if (this.box.hidden) return; this.box.hidden = true; this.mode = null; this.h.close && this.h.close(); }
  show(mode) { this.box.classList.toggle('bagmode', mode === 'bag'); this._xd = false; this._bd = false; this.mode = mode; this.box.hidden = false; this.tab = 0; this.render(); }
  /** Thumbnail 3D dibuat bertahap (maks ~6 ms per frame) agar panel langsung muncul & tidak menahan layar/ketukan. */
  fillThumbs(todo, tk) {
    if (!todo.length) return;
    const step = () => {
      if (tk !== this._tk || this.box.hidden) return;
      const t0 = performance.now();
      while (todo.length && performance.now() - t0 < 6) {
        const [ph, it] = todo.shift(), url = this.thumbs.get(it.id);
        if (url && ph.isConnected) { const im = el('img', 'ithumb'); im.alt = it.name; im.width = im.height = 58; im.src = url; ph.replaceWith(im); }
      }
      if (todo.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  refresh() { if (!this.box.hidden) this.render(true); }

  /** Ikan mentah di tas: [{fid, w, k}] (k = urutan ikan jenis itu di tas). */
  bagFish() {
    const s = this.h.surv, out = [];
    for (const id in s.inv) { const it = ITEM_BY_ID[id]; if (it && it.raw && it.fish) s.fishList(it.fish).forEach((w, k) => out.push({ fid: it.fish, w, k })); else if (it && it.rawMeat) out.push({ fid: id, w: 1, k: 0, meat: true, n: s.inv[id] }); }
    return out;
  }
  // ---- oven listrik: ikan tangkapan masuk TAS (mentah); pemain memilih ikan mana yang dimasak, ada estimasi selesai per ikan & total
  renderOven() {
    const q = (x) => this.box.querySelector(x), o = this.h.oven.get(), ic = (n) => '<svg class="ic"><use href="#i-' + n + '"/></svg>';
    q('#p-title').innerHTML = '<span class="pt-ico">🍳</span>Oven Listrik <span class="chip">' + o.items.length + '/' + FISH_RULES.OVEN_SLOTS + '</span>';
    q('#p-tabs').innerHTML = '';
    const sw = el('button', 'btn primary ovsw', ''); sw.type = 'button'; sw.id = 'ov-sw'; sw.addEventListener('click', () => { this.h.oven.toggle(); });
    const all = el('button', 'btn ovall', 'Masak semua'); all.type = 'button'; all.id = 'ov-all'; all.addEventListener('click', () => { this.h.oven.cookAll(); });
    q('#p-tabs').append(sw, all);
    const grid = q('#p-grid'); grid.innerHTML = '';
    const sum = el('div', 'ovsum', ''); sum.id = 'ov-sum'; grid.appendChild(sum);
    if (!o.items.length) grid.appendChild(el('p', 'empty', 'Oven kosong.<br>Masukkan ikan/daging mentah dari tas, lalu pilih yang mau dimasak.'));
    const todo = []; this._tk = (this._tk || 0) + 1;
    const raws = this.bagFish();
    if (o.items.length) grid.appendChild(el('div', 'ovh', 'Di dalam oven'));
    o.items.forEach((f, i) => {
      const raw = ovRaw(f), card = el('div', 'icard'); card.dataset.i = i;
      const url = this.thumbs.cache.get(raw.id); let th;
      if (url) { th = el('img', 'ithumb'); th.alt = raw.name; th.width = th.height = 58; th.src = url; } else { th = el('div', 'ithumb ph', '🐟'); if (this.thumbs.ok) todo.push([th, raw]); }
      card.appendChild(th);
      card.appendChild(el('div', 'iinfo', '<b>' + raw.name + '</b><div class="nut"><span class="f">' + (isMeat(f.id) ? 'Daging' : f.w.toFixed(2) + ' kg') + '</span><span class="h">' + ic('food') + '+' + ITEM_BY_ID[ovOut(f)].hunger + '</span><span class="f">⏱ ' + fmtT(ovSecs(f)) + '</span></div><div class="ovbar"><i></i></div><span class="own ovst"></span>'));
      const b = el('button', 'btn primary', ''); b.type = 'button'; b.addEventListener('click', () => { const it = this.h.oven.get().items[i]; if (!it) return; if (it.t >= 1) this.h.oven.take(i); else this.h.oven.cook(i); }); card.appendChild(b);
      grid.appendChild(card);
    });
    if (raws.length) {
      const hd = el('div', 'ovh', 'Ikan & daging mentah di tas (' + raws.length + ')'); const pa = el('button', 'btn ovall', 'Masukkan semua'); pa.type = 'button'; pa.addEventListener('click', () => this.h.oven.putAll()); hd.appendChild(pa); grid.appendChild(hd);
      for (const r of raws) {
        const raw = r.meat ? ITEM_BY_ID[r.fid] : ITEM_BY_ID['ikan_' + r.fid], card = el('div', 'icard rawc'), url = this.thumbs.cache.get(raw.id); let th;
        if (url) { th = el('img', 'ithumb'); th.alt = raw.name; th.width = th.height = 58; th.src = url; } else { th = el('div', 'ithumb ph', '🐟'); if (this.thumbs.ok) todo.push([th, raw]); }
        card.appendChild(th);
        card.appendChild(el('div', 'iinfo', '<b>' + raw.name + '</b><div class="nut"><span class="f">' + (r.meat ? '×' + r.n : r.w.toFixed(2) + ' kg') + '</span><span class="f">⏱ ' + fmtT(r.meat ? MEAT_COOK_SECS : cookSecs(r.w)) + '</span></div><span class="own">Mentah</span>'));
        const b = el('button', 'btn primary', 'Masukkan'); b.type = 'button'; b.addEventListener('click', () => this.h.oven.put(r.fid, r.k)); card.appendChild(b); grid.appendChild(card);
      }
    }
    this.fillThumbs(todo, this._tk);
    this._ovSig = o.items.length + ':' + raws.map((r) => r.fid + (r.n || '')).join(','); this.updateOven();
    q('#p-foot').textContent = 'Oven memakai 3 kW dari baterai van. Ikan: 12–60 dtk menurut bobot, daging: 20 dtk. Oven & baterai harus menyala.';
  }
  /** Perbarui status/estimasi tanpa membangun ulang (agar tombol tidak 'hilang' saat diketuk). */
  updateOven() {
    if (this.mode !== 'oven' || this.box.hidden) return;
    const o = this.h.oven.get();
    if (o.items.length + ':' + this.bagFish().map((r) => r.fid + (r.n || '')).join(',') !== this._ovSig) { this.renderOven(); return; }
    const sw = this.box.querySelector('#ov-sw'); if (sw) { sw.textContent = o.on ? 'Matikan oven' : 'Nyalakan oven'; sw.classList.toggle('off', !o.on); }
    let cooking = 0, maxLeft = 0, raw = 0, done = 0;
    this.box.querySelectorAll('.icard').forEach((c) => {
      const f = o.items[+c.dataset.i]; if (!f) return; const fin = f.t >= 1, left = Math.max(0, (1 - f.t) * ovSecs(f));
      c.querySelector('.ovbar i').style.width = Math.min(100, Math.round(f.t * 100)) + '%';
      let st, bt;
      if (fin) { st = 'Matang — siap diambil'; bt = 'Ambil'; done++; }
      else if (f.c) { cooking++; maxLeft = Math.max(maxLeft, left); st = o.on ? 'Memasak · selesai dalam ' + fmtT(left) : 'Menunggu oven menyala · ' + fmtT(left); bt = 'Hentikan'; }
      else { raw++; st = 'Mentah · perkiraan masak ' + fmtT(ovSecs(f)); bt = 'Masak'; }
      c.querySelector('.ovst').textContent = st; c.classList.toggle('cooking', !!f.c && !fin && o.on);
      const b = c.querySelector('button'); b.textContent = bt; b.classList.toggle('ghost', !fin && !!f.c);
    });
    const sm = this.box.querySelector('#ov-sum'); if (sm) { sm.hidden = !o.items.length; sm.innerHTML = cooking ? '🔥 Memasak ' + cooking + ' item · <b>semua selesai dalam ' + fmtT(maxLeft) + '</b>' + (o.on ? '' : ' (oven mati)') : raw ? 'Pilih bahan mentah lalu ketuk <b>Masak</b> (atau Masak semua)' : done ? '✅ Semua sudah matang' : ''; }
    const al = this.box.querySelector('#ov-all'); if (al) al.disabled = !raw;
  }

  render(keepScroll) {
    if (this.mode === 'oven') return this.renderOven();
    const s = this.h.surv, q = (x) => this.box.querySelector(x), shop = this.mode === 'shop';
    q('#p-title').innerHTML = shop ? '<span class="pt-ico"><svg class="ic"><use href="#i-cart"/></svg></span>Toko <span class="chip money">' + rp(this.h.money ? this.h.money() : 0) + '</span>' : '<span class="pt-ico"><svg class="ic"><use href="#i-bag"/></svg></span>Tas <span class="chip">' + s.itemTotal + ' barang</span>';
    const tabs = q('#p-tabs'); tabs.innerHTML = '';
    const names = shop ? CATEGORIES.concat([{ id: 'alat', name: 'Alat', icon: '🎣' }, { id: 'jual', name: 'Jual', icon: '💰' }]) : [{ id: 'all', name: 'Semua (' + s.itemTotal + ')', icon: '' }];
    names.forEach((c, i) => { const b = el('button', 'ptab' + (i === this.tab ? ' on' : ''), (c.icon ? c.icon + ' ' : '') + '<span>' + c.name + '</span>'); b.type = 'button'; b.addEventListener('click', () => { this.tab = i; this.render(); }); tabs.appendChild(b); });
    const grid = q('#p-grid'), sc = grid.scrollTop; grid.innerHTML = '';
    let list;
    const sell = shop && this.tab === CATEGORIES.length + 1;       // tab "Jual": isi tas yang bisa dijual
    if (sell) list = Object.keys(s.inv).map((id) => ITEM_BY_ID[id]).filter((it) => it && (it.price > 0 || UNSELLABLE.has(it.id)) && !it.raw && !it.fish).sort((a, b) => (a.cat - b.cat) || (a.idx - b.idx));
    else if (shop) list = this.tab < CATEGORIES.length ? ITEMS.filter((it) => it.cat === this.tab) : GEAR;
    else list = Object.keys(s.inv).map((id) => ITEM_BY_ID[id]).filter(Boolean).sort((a, b) => (a.cat - b.cat) || (a.idx - b.idx));
    if (!list.length) grid.appendChild(el('p', 'empty', sell ? 'Tidak ada barang di tas yang bisa dijual.' : shop ? 'Kosong' : 'Tas kosong.<br>Buka aplikasi Toko di HP.'));
    const todo = []; this._tk = (this._tk || 0) + 1;
    for (const it of list) {
      const card = el('div', 'icard'); card.dataset.id = it.id;
      const url = this.thumbs.cache.get(it.id); let th;
      if (url) { th = el('img', 'ithumb'); th.alt = it.name; th.width = th.height = 58; th.src = url; }
      else { const c = CATEGORIES[it.cat]; th = el('div', 'ithumb ph', it.rod ? '🎣' : it.pb ? '🔋' : it.tool ? (it.tool === 'axe' ? '🪓' : it.tool === 'laser' ? '🔫' : '🔥') : it.wood ? '🪵' : it.meat ? '🍖' : it.fish ? '🐟' : it.special ? '📱' : (c && c.icon) || ''); if (this.thumbs.ok) todo.push([th, it]); }
      card.appendChild(th);
      const have = s.count(it.id);
      const ic = (n) => '<svg class="ic"><use href="#i-' + n + '"/></svg>';
      const nut = it.tool || it.wood ? '<div class="nut"><span class="f">' + it.desc + (it.tank ? ' · Air ' + Math.round(s.tb[it.id] * 40) + ' ml' : it.bat ? ' · Baterai ' + Math.round(s.tb[it.id]) + '%' : '') + '</span></div>' : it.rawMeat ? '<div class="nut"><span class="f">Mentah: +' + it.hunger + ' kenyang · racun -4 darah/dtk 4 dtk</span></div>' : it.phone ? '<div class="nut"><span class="f">Musik · Chat · Voice</span></div>' : it.rod ? '<div class="nut"><span class="f">Memancing di sungai</span></div>' : it.pb ? '<div class="nut"><span class="f">4 panel surya · cas van 0→100% / 100 dtk</span></div>' : it.raw ? '<div class="nut"><span class="f">Mentah ' + (s.fishList(it.fish).map((w) => w.toFixed(1)).join(', ')) + ' kg · masak di oven van</span></div>' : (it.heal ? '<div class="nut"><span class="m">🩸 +' + it.heal + ' darah</span></div>' : '<div class="nut">' + (it.hunger ? '<span class="h">' + ic('food') + '+' + it.hunger + '</span>' : '') + (it.thirst ? '<span class="t">' + ic('cup') + '+' + it.thirst + '</span>' : '') + (it.energy ? '<span class="e">' + ic('bolt') + '+' + it.energy + '</span>' : '') + '</div>');
      const info = el('div', 'iinfo', '<b>' + it.name + '</b>' + nut + (sell ? '<span class="price sellp">' + (UNSELLABLE.has(it.id) ? 'Item starter kit' : 'Jual ' + rp(Math.floor(it.price * SELL_RATE))) + '</span><span class="own">×' + have + '</span>' : shop ? '<span class="price">' + rp(it.price) + '</span>' + (have ? '<span class="own">Punya ' + have + '</span>' : '') : '<span class="own">×' + have + '</span>'));
      card.appendChild(info);
      const b = el('button', 'btn primary', sell ? (UNSELLABLE.has(it.id) ? 'Terkunci' : 'Jual') : shop ? 'Beli' : it.phone ? 'Buka' : it.rod || it.pb || it.tool || it.wood ? 'Pegang' : it.raw ? 'Mentah' : 'Pakai'); b.type = 'button';
      if (it.raw && !shop) b.disabled = true;
      if (sell && UNSELLABLE.has(it.id)) { b.disabled = true; b.classList.add('poor'); }
      else if (!sell && shop && this.h.money && this.h.money() < it.price) { b.disabled = true; b.classList.add('poor'); }
      b.addEventListener('click', () => { if (it.raw && !shop) return; if (sell) { if (!UNSELLABLE.has(it.id)) this.h.sell(it.id, 1); return; } if (shop) this.h.buy(it.id, 1); else if (it.phone) this.h.openPhone(); else if (it.rod || it.pb || it.tool || it.wood) this.h.hold && this.h.hold(it.id); else if (it.special) return; else this.h.use(it.id); this.render(true); });
      card.appendChild(b);
      if (sell && !UNSELLABLE.has(it.id) && have > 1) { const ba = el('button', 'btn', 'Semua'); ba.type = 'button'; ba.addEventListener('click', () => this.h.sell(it.id, have)); card.appendChild(ba); }
      grid.appendChild(card);
    }
    if (keepScroll) grid.scrollTop = sc;
    this.fillThumbs(todo, this._tk);
    q('#p-foot').textContent = sell ? 'Harga jual 50% dari harga beli. Item starter kit (handphone, air mineral, roti tawar, pancing) tidak bisa dijual.' : shop ? 'Harga sesuai minimarket di Indonesia (Rp). Saldo bertambah lewat hadiah dari admin atau menjual barang. Maks 99 barang di tas.' : 'Seret barang ke 4 slot di bawah untuk memegangnya. Handphone mengisi daya di dekat van (16 m) atau di bawah sinar matahari.';
  }
}
