// config.js - konstanta bersama.

/** Versi kode game (dibandingkan dengan versi di halaman utama untuk mendeteksi file lama yang tersangkut di cache). */
export const VERSION = '3.65';

/** Skala model van terhadap ukuran dasarnya (model, interior, fisika sasis). Interior lebih lega: jalan antar-perabot dan pintu tidak lagi sempit. */
export const VAN_SCALE = 1.6;

export const VAN = {
  LENGTH: 5.8,
  WIDTH: 2.2,
  WHEELBASE: 3.6,
  MOUNT_Z: 2.95,        // jarak winch dari pusat mobil (depan +, belakang -)
  FUEL_MAX: 100,        // persen baterai
};

// LOD jarak: di luar `start` x jarak render, tekstur diturunkan ke `tex` (per sisi) dan detail (segmen medan, kerapatan pohon/batu/semak) ke `detail`.
// tex > 1 = ukuran piksel mutlak per sisi (16 = tekstur 16x16 untuk semua yang melewati 50% jarak render).
export const LOD = { start: 0.5, tex: 16, detail: 0.25 };

/** Profil perangkat: CPU (jumlah inti), RAM (deviceMemory), GPU (nama renderer WebGL), layar. tier 0 = lemah, 1 = sedang, 2 = kuat. Hasil di-cache. */
let _hw = null;
export function hwProfile() {
  if (_hw) return _hw;
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
  let gpu = '';
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (gl) { const e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String((e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || ''); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
  } catch (_) {}
  const g = gpu.toLowerCase(), soft = /swiftshader|llvmpipe|software|softpipe|microsoft basic|mesa offscreen/.test(g);
  let gs = 1;                                                              // 0 lemah, 1 sedang, 2 kuat
  if (soft) gs = 0;
  else if (/rtx|gtx 1[0-9]|gtx 9|rx [5-9]\d{2}|radeon pro|apple (m|a1[2-9])|adreno \(?(6[3-9]|7|8)|adreno \(?[6-9]\d\d|mali-g(7|8|9|[1-9]\d)|xclipse|immortalis|arc|geforce (gtx|rtx)|quadro|m[1-9] (pro|max|ultra)?/.test(g)) gs = 2;
  else if (/mali-4|mali-t|mali-g[1-5]\b|adreno \(?[2-5]\d\d|powervr|sgx|intel.*(hd|uhd|iris)|gma|vivante|videocore|llvm|angle \(intel/.test(g)) gs = /iris xe|uhd 7|arc/.test(g) ? 1 : 0.6;
  const cs = cores >= 8 ? 2 : cores >= 6 ? 1.5 : cores >= 4 ? 1 : 0.4, ms = mem >= 8 ? 2 : mem >= 4 ? 1 : mem >= 3 ? 0.6 : 0.3;
  const score = cs * 0.3 + ms * 0.25 + gs * 0.45, tier = soft || score < 0.75 ? 0 : score < 1.45 ? 1 : 2;
  return (_hw = { cores, mem, gpu, soft, score: +score.toFixed(2), tier });
}

export const GEARS = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8];
export const GEAR_LABEL = { '-1': 'R', '0': 'N', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8' };

// Satu gaya grafik saja: "Roblox" (warna cerah solid, bentuk low-poly, bahan plastik, tanpa bayangan). Jarak render 16 chunk (1 chunk = 128 m).
const ROBLOX = { dpr: 3, treeFrac: 0.35, viewDist: 2100, clouds: true, radius: 3, far: 16, seg: 20 };
// HP (layar sentuh): zona penuh 25% jarak render (4 dari 16 chunk) dan kepadatan pohon/semak menurun menurut jarak; desktop: 50% & kepadatan penuh.
const PHONE = Object.assign({}, ROBLOX, { nearScale: 0.5, thin: [1, 1, 0.8, 0.5, 0.35] });
const isPhone = () => { try { return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) { return false; } };
export const QUALITY = { high: ROBLOX, medium: isPhone() ? PHONE : ROBLOX, low: isPhone() ? PHONE : ROBLOX };

export function defaultQuality() {
  try {
    return window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? 'medium' : 'high';
  } catch { return 'medium'; }
}
