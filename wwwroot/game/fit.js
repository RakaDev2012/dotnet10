// fit.js - menyesuaikan tampilan game dengan layar HP (landscape/fullscreen) seakurat mungkin.
//  - ukuran viewport nyata (visualViewport/innerWidth) -> variabel CSS --fw/--fh/--vw1/--vh1 (pengganti vw/vh/dvh yang tidak akurat di browser HP)
//  - mendengar resize, rotasi, fullscreen, bar alamat, keyboard; ukur ulang beberapa kali karena browser telat melapor
//  - masuk layar penuh + kunci landscape lewat sentuhan pertama (perlu gestur pengguna), diulang bila keluar dari layar penuh
const listeners = new Set();
const root = document.documentElement;
let last = { w: 0, h: 0 }, timers = [];

export function viewSize() {
  const vv = window.visualViewport;
  let w = window.innerWidth, h = window.innerHeight;
  if (vv && Math.abs(vv.scale - 1) < 0.01) { w = vv.width; h = vv.height; }       // abaikan zoom/pinch
  return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
}

function isTouch() { try { return !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); } catch (_) { return false; } }
function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }

function apply() {
  const { w, h } = viewSize();
  if (w === last.w && h === last.h) return;
  last = { w, h };
  const st = root.style;
  st.setProperty('--fw', w + 'px'); st.setProperty('--fh', h + 'px');
  st.setProperty('--vw1', w / 100 + 'px'); st.setProperty('--vh1', h / 100 + 'px');
  root.classList.toggle('fit-land', w >= h); root.classList.toggle('fit-port', w < h);
  root.classList.toggle('fit-short', h <= 380); root.classList.toggle('fit-wide', w / h >= 2.05);
  for (const f of listeners) { try { f(w, h); } catch (_) {} }
}

/** Ukur sekarang dan ulangi sebentar lagi (browser HP sering melapor ukuran terlambat setelah rotasi/fullscreen). */
function refit() {
  apply();
  for (const t of timers) clearTimeout(t);
  timers = [120, 350, 800, 1600].map((ms) => setTimeout(apply, ms));
}

export function onFit(fn) { listeners.add(fn); fn(last.w, last.h); return () => listeners.delete(fn); }

export function aspectFov(aspect, hMinDeg = 78) {
  // FOV vertikal minimum agar sudut horizontal tidak sempit di layar kurang lebar (mis. tablet 4:3)
  return (2 * Math.atan(Math.tan((hMinDeg * Math.PI) / 360) / Math.max(0.5, aspect)) * 180) / Math.PI;
}

let busy = false;
function request() {
  const el = root, fn = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!fn || isFullscreen() || busy) return Promise.resolve(false);
  busy = true;
  let p; try { p = fn.call(el, { navigationUI: 'hide' }); } catch (_) { busy = false; return Promise.resolve(false); }
  return Promise.resolve(p).then(() => { busy = false; try { isTouch() && screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (_) {} refit(); return true; }).catch(() => { busy = false; return false; });
}
export { isTouch };

/** Halaman admin tidak ikut layar penuh otomatis. */
const isAdminPage = () => /^\/(admin|musik-admin|panel)/i.test(location.pathname);

/** Layar penuh instan: dicoba saat halaman dimuat, lalu pada gestur pertama APA PUN (sentuh/klik/tombol) - browser hanya mengizinkan lewat gestur.
 *  Bila pengguna keluar dari layar penuh, gestur berikutnya langsung memasukkannya lagi. */
let armed = false;
export function autoFullscreen() {
  if (isAdminPage()) return;
  if (!isFullscreen()) request();
  if (armed) return;
  armed = true;
  const again = () => { if (!isFullscreen() && !isAdminPage()) request(); };
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click', 'keydown']) window.addEventListener(ev, again, true);
}
export function immersive() { autoFullscreen(); }

export function toggleFullscreen() {
  if (isFullscreen()) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (_) {} } else request();
}

export function install() {
  apply();
  autoFullscreen();
  const r = () => refit();
  window.addEventListener('resize', r);
  window.addEventListener('orientationchange', r);
  window.addEventListener('pageshow', r);
  document.addEventListener('fullscreenchange', r); document.addEventListener('webkitfullscreenchange', r);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refit(); });
  if (window.visualViewport) { visualViewport.addEventListener('resize', r); visualViewport.addEventListener('scroll', () => window.scrollTo(0, 0)); }
  try { screen.orientation && screen.orientation.addEventListener('change', r); } catch (_) {}
  if (window.ResizeObserver) new ResizeObserver(r).observe(root);
  refit();
}
