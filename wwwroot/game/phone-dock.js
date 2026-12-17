// phone-dock.js - penempatan layar HP (potret): cari ruang kosong di luar HUD, lalu perkecil HP sesuai ruangnya. Murni (tanpa DOM) agar mudah diuji.
/** Ukuran logis HP (potret, rasio ±9:19). Isi dirancang pada ukuran ini lalu diskalakan. */
export const BASE = Object.freeze({ w: 228, h: 315 });   // 203×280 (75%×50% dari 270×560) lalu +12,5% lebar & tinggi
export const LIM = Object.freeze({ kMin: 0.5, kMax: 1.15, pad: 8, margin: 6 });

const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Skala HP yang diinginkan untuk layar W×H; tinggi tampil ≈47% layar (50% dari 94% sebelumnya); bisa mengecil bila ruangnya sempit. */
export function preferred(W, H, lim = LIM) { return clamp((H * 0.94) / 560, lim.kMin + 0.05, lim.kMax); }

/** Skala terbesar HP potret yang muat di persegi r. */
export const fitK = (r) => Math.min((r[2] - r[0]) / BASE.w, (r[3] - r[1]) / BASE.h);

/**
 * Semua persegi kosong maksimal [x1,y1,x2,y2] yang tidak menyentuh HUD (obs = daftar [x1,y1,x2,y2])
 * dan muat HP dengan skala ≥ kMin. Layar sempit: kMin dilonggarkan bertahap sebelum menyerah.
 */
export function freeRects(W, H, obs, lim = LIM) {
  for (const f of [1, 0.88]) {
    const r = freeRects1(W, H, obs, lim, lim.kMin * f);
    if (r.length) return r;
  }
  return [];
}

function freeRects1(W, H, obs, lim, kMin) {
  const m = lim.margin, p = lim.pad, minW = BASE.w * kMin, minH = BASE.h * kMin;
  const A = [m, m, W - m, H - m];
  const ob = obs.map((o) => [o[0] - p, o[1] - p, o[2] + p, o[3] + p]).filter((o) => hit(o, A));
  const xs = new Set([A[0], A[2]]), ys = new Set([A[1], A[3]]);
  for (const o of ob) { for (const x of [o[0], o[2]]) if (x > A[0] && x < A[2]) xs.add(x); for (const y of [o[1], o[3]]) if (y > A[1] && y < A[3]) ys.add(y); }
  const X = [...xs].sort((a, b) => a - b), Y = [...ys].sort((a, b) => a - b), out = [];
  for (let i = 0; i < X.length; i++) for (let j = i + 1; j < X.length; j++) {
    if (X[j] - X[i] < minW) continue;
    for (let k = 0; k < Y.length; k++) for (let l = k + 1; l < Y.length; l++) {
      if (Y[l] - Y[k] < minH) continue;
      const r = [X[i], Y[k], X[j], Y[l]];
      let ok = true; for (const o of ob) if (hit(r, o)) { ok = false; break; }
      if (ok) out.push(r);
    }
  }
  return out.filter((r, a) => !out.some((s, b) => b !== a && s[0] <= r[0] && s[1] <= r[1] && s[2] >= r[2] && s[3] >= r[3] && (s[0] < r[0] || s[1] < r[1] || s[2] > r[2] || s[3] > r[3])));
}

const dist = (r, x, y) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - y, 0, y - r[3]));

/**
 * Letakkan HP di sekitar titik (cx,cy): pakai ruang kosong yang memuat titik itu (atau yang terdekat);
 * skala = yang diinginkan (kmax) tetapi dipotong agar muat. Hasil {x,y,w,h,k,free}.
 * Tanpa ruang kosong: di tengah layar, tetap potret (free=false).
 */
export function place(rects, W, H, cx, cy, kmax, lim = LIM) {
  if (!rects.length) {
    const k = Math.min(kmax, (W - 2 * lim.margin) / BASE.w, (H - 2 * lim.margin) / BASE.h), w = BASE.w * k, h = BASE.h * k;
    return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w: Math.round(w), h: Math.round(h), k, free: false };
  }
  let best = null, bd = 0, bk = 0;
  for (const r of rects) { const d = dist(r, cx, cy), k = Math.min(kmax, fitK(r)); if (!best || d < bd - 0.5 || (Math.abs(d - bd) <= 0.5 && k > bk)) { best = r; bd = d; bk = k; } }
  const w = BASE.w * bk, h = BASE.h * bk;
  const x = clamp(cx - w / 2, best[0], best[2] - w), y = clamp(cy - h / 2, best[1], best[3] - h);
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), k: bk, free: true };
}

/** Posisi awal: di kanan. Ruang kosong yang memuat HP paling besar; bila setara (selisih skala <0,05), yang tepi kanannya terjauh (HP menempel ke tepi itu). */
export function dockRight(rects, W, H, kmax, lim = LIM) {
  if (!rects.length) return place(rects, W, H, W / 2, H / 2, kmax, lim);
  let best = null, bs = -1;
  for (const r of rects) { const s = Math.round(Math.min(kmax, fitK(r)) * 20) * 1e5 + r[2]; if (s > bs) { bs = s; best = r; } }
  const k = Math.min(kmax, fitK(best));
  return place(rects, W, H, best[2] - BASE.w * k / 2 - 0.5, (best[1] + best[3]) / 2, kmax, lim);
}

export const overlap = (b, obs, lim = LIM) => obs.some((o) => hit([b.x, b.y, b.x + b.w, b.y + b.h], [o[0] - lim.pad + 1, o[1] - lim.pad + 1, o[2] + lim.pad - 1, o[3] + lim.pad - 1]));
