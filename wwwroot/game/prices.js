// prices.js - harga barang toko dalam Rupiah (Rp), disetarakan dengan harga minimarket di Indonesia. Setiap barang punya harga BERBEDA.
// Sumber tunggal: file ini. `node tools/gen-prices.mjs` menghasilkan prices.json yang dibaca server (server yang menentukan harga bayar sebenarnya).
export const PRICES = {
  // buah
  apel_merah: 7500, apel_hijau: 8200, jeruk: 6300, pisang: 9500, anggur_ungu: 21500, anggur_hijau: 22800, semangka: 11500, melon: 14700,
  nanas: 13400, stroberi: 18900, pir: 10800, kiwi: 15600, kelapa_muda: 16500, pepaya: 12600, alpukat: 17400, durian: 49000,
  // sayur
  wortel: 4800, tomat: 5400, jagung: 5900, brokoli: 9700, terong: 4300, cabai: 6800, kentang: 7100, bawang_merah: 6200,
  bawang_putih: 5100, timun: 3900, paprika_merah: 13200, paprika_kuning: 13800, kubis: 5600, sawi: 3500, labu: 8800, ubi: 7600,
  // roti & kue
  roti_tawar: 16700, roti_sobek: 19800, croissant: 15200, donat_cokelat: 8700, donat_stroberi: 9100, muffin: 12400, cupcake: 13700, tart: 24500,
  bolu_gulung: 14300, bagel: 11900, baguette: 17200, pretzel: 10300, cinnamon: 15900, waffle: 18200, pancake: 21300, roti_keju: 8000,
  // siap saji
  burger: 32000, hotdog: 19500, pizza_keju: 39000, pizza_pepperoni: 45000, sandwich: 21800, nasi_kotak: 27500, mie_cup: 9600, sate: 23400,
  ayam_goreng: 18700, nugget: 20400, kebab: 25900, taco: 22600, sushi: 29900, kentang_goreng: 14800, bakso: 16800, onigiri: 8400,
  // camilan
  keripik: 11600, keripik_balado: 12100, cokelat_batang: 14200, cokelat_susu: 15400, permen: 2500, biskuit: 9200, kacang: 8900, popcorn: 10700,
  es_krim: 12800, wafer: 6900, granola: 13100, kerupuk: 5200, lolipop: 3200, marshmallow: 9800, kue_kering: 10900, jelly: 6000,
  // minuman
  air_mineral: 3600, teh_botol: 5500, kopi_kaleng: 10500, cola: 7700, soda_jeruk: 8100, susu_kotak: 6700, jus_apel: 7300, jus_jeruk: 7400,
  energi: 11200, teh_hijau: 6100, susu_cokelat: 7000, air_kelapa: 9300, yogurt_drink: 8600, isotonik: 7900, kopi_susu: 12700, cokelat_panas: 13500,
  // kalengan & instan
  sarden: 13900, kornet: 23800, tuna: 21200, mie_instan: 3300, bubur: 9400, sup_instan: 8300, baked_beans: 15700, jagung_kaleng: 11400,
  buah_kaleng: 17900, selai_stroberi: 18600, selai_kacang: 20900, madu: 38500, saus_tomat: 12300, sereal: 28700, oatmeal: 33400, spaghetti: 15100,
  // lauk & susu
  telur: 19200, keju: 25400, susu_segar: 17800, mentega: 21600, sosis: 22100, steak: 78000, ikan: 31500, ayam_utuh: 59000,
  tahu: 5700, tempe: 6400, ham: 24200, yogurt: 10200, edamame: 16100, telur_rebus: 4600, udang: 41500, rendang: 36500,
  // obat
  obat_parasetamol: 5800, obat_vitamin_c: 12900, obat_sirup: 16400, obat_antibiotik: 27800, obat_imun: 52500, obat_antivirus: 64000, obat_infus: 85500, obat_p3k: 149000,
  // alat & perlengkapan
  pancing: 185000, powerbank: 349000, kapak: 245000, korek_listrik: 129000, pistol_laser: 875000, pistol_air: 212000, kayu: 2300,
  // daging matang (hasil masak; daging mentah tidak bisa dijual)
  dgm_ayam: 17300, dgm_sapi: 31700, dgm_serigala: 26900, dgm_domba: 29300, dgm_kambing: 27700, dgm_burung: 9850, dgm_beruang: 52300, dgm_harimau: 46100, dgm_rubah: 17950, dgm_kelinci: 14600, dgm_rusa: 41200, dgm_babi: 33800,
};
