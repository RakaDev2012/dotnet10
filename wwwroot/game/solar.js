// solar.js - model daya 4 panel surya di atap campervan (maks 16 kW per panel = 64 kW total).
// Daya tiap panel TIDAK TETAP; bergantung pada keadaan seperti di dunia nyata:
//  - posisi matahari (jam game): sudut elevasi, redaman atmosfer (air mass); malam = 0
//  - sudut datang: normal panel ikut miring van (tanjakan/turunan/miring) & arah hadap van terhadap arah matahari
//  - cuaca: awan menghalangi cahaya langsung (awan bergerak -> tiap panel berfluktuasi sendiri), hujan lebih redup, sedikit cahaya sebar
//  - bayangan pohon: kerapatan hutan di sekitar van; bayangan sela-sela daun berubah saat van bergerak
//  - suhu: sel surya makin panas (cuaca panas + sinar kuat) makin turun efisiensinya (-0,45 %/°C di atas 25 °C)
import { snowSolar } from './weather.js';
import { vnoise } from './noise.js';

export const PANEL_KW = 16;                      // daya puncak 1 panel (kW)
export const PANELS = 4;
// posisi panel di atap (satuan model van): sama dengan van-interior.js
export const PANEL_POS = [[-0.43, -0.12], [-0.43, -1.62], [0.43, -0.12], [0.43, -1.62]];
const VAN_SCALE = 1.6;
const sst = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

/** Vektor arah matahari (dunia): terbit di +X, puncak di atas, terbenam di -X, sedikit condong ke -Z. y = sin(elevasi). */
export function sunVec(hour) {
  const th = Math.PI * (hour - 6) / 12, x = Math.cos(th), y = Math.sin(th), z = -0.25, l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

/**
 * o: { hour, cloud (0..1), rain (0..1), temp (°C), heading, pitch, roll, x, z (posisi van), canopy (0..1 kerapatan pohon), t (detik nyata) }
 * return { p: [kW x4], total, sinEl, cosInc, shade, clear } ; semua dalam kW.
 */
export function solarPanels(o) {
  const out = { p: [0, 0, 0, 0], total: 0, sinEl: 0, cosInc: 0, shade: 0, clear: 0 };
  const s = sunVec(o.hour), sinEl = s[1];
  if (sinEl <= 0.005) return out;
  const H = o.heading || 0, sH = Math.sin(H), cH = Math.cos(H), pitch = o.pitch || 0, roll = o.roll || 0;
  // normal panel (dunia): lokal (-sin roll, 1, -sin pitch) diputar sesuai heading (lokal z = maju (sH,cH), lokal x = (cH,-sH))
  let nx = -Math.sin(roll), ny = 1, nz = -Math.sin(pitch); const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
  const Nw = [nx * cH + nz * sH, ny, -nx * sH + nz * cH];
  const cosInc = Math.max(0, Nw[0] * s[0] + Nw[1] * s[1] + Nw[2] * s[2]);
  const cloud = Math.max(0, Math.min(1, o.cloud || 0)), rain = Math.max(0, Math.min(1, o.rain || 0)), t = o.t || 0, sk = snowSolar(o.snowFall || 0, o.snowCover || 0);   // salju: langit tertutup + panel tertimbun
  const clearT = Math.exp(-0.11 / Math.max(sinEl, 0.06));              // transmisi atmosfer langit cerah
  const canopy = Math.max(0, Math.min(1, o.canopy || 0)), shadeP = Math.max(0, Math.min(0.9, canopy * (1.35 - 0.8 * sinEl)));
  let sumShade = 0;
  for (let i = 0; i < PANELS; i++) {
    const lx = PANEL_POS[i][0] * VAN_SCALE, lz = PANEL_POS[i][1] * VAN_SCALE, wx = (o.x || 0) + lx * cH + lz * sH, wz = (o.z || 0) - lx * sH + lz * cH;
    // awan: bayangan awan melintas, tiap panel berbeda (noise waktu + posisi)
    const nC = vnoise(t * 0.16 + i * 3.7, cloud * 6 + i, 11) * 0.65 + vnoise(t * 0.55 + i * 9.1, 5 + i * 2, 17) * 0.35;
    const ci = Math.max(0, Math.min(1, cloud * (0.45 + 1.1 * nC)));
    // bayangan pohon: bintik terang-gelap yang bergeser saat van bergerak
    const dn = vnoise(wx * 0.23 + sinEl * 3, wz * 0.23, 29) * 0.7 + vnoise(wx * 0.9, wz * 0.9, 31) * 0.3;
    const sh = shadeP > 0 ? sst(1 - shadeP - 0.1, 1 - shadeP + 0.1, dn) : 0;
    sumShade += sh;
    let direct = clearT * cosInc * (1 - 0.93 * ci) * (1 - 0.5 * rain) * (1 - 0.95 * sh) * sk;
    let diffuse = (0.07 + 0.22 * cloud) * Math.sqrt(sinEl) * (0.5 + 0.5 * Nw[1]) * (1 - 0.35 * rain) * (1 - 0.3 * shadeP) * sk;
    const rel = Math.max(0, Math.min(1.02, direct + diffuse));
    const cellT = (o.temp == null ? 28 : o.temp) + 28 * Math.min(1, rel), derate = Math.max(0.72, 1 - 0.0045 * Math.max(0, cellT - 25));
    out.p[i] = Math.max(0, Math.min(PANEL_KW, PANEL_KW * rel * derate));
    out.total += out.p[i];
  }
  out.sinEl = sinEl; out.cosInc = cosInc; out.shade = sumShade / PANELS; out.clear = clearT;
  return out;
}
