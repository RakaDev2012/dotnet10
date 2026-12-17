import { PRICES } from './prices.js';
// items.js - katalog 128 makanan, buah & minuman yang dijual di toko (aplikasi HP). Data murni (tanpa Three.js).
// Format: [id, nama, model, [warna1, warna2, warna3], (harga lama, diabaikan: harga ada di prices.js), lapar(+), energi(+), darah(+, obat), (tidak dipakai lagi)]
export const CATEGORIES = [
  { id: 'buah', name: 'Buah', icon: '🍎' },
  { id: 'sayur', name: 'Sayur', icon: '🥕' },
  { id: 'roti', name: 'Roti & Kue', icon: '🥐' },
  { id: 'siap', name: 'Siap Saji', icon: '🍔' },
  { id: 'snack', name: 'Camilan', icon: '🍫' },
  { id: 'minum', name: 'Minuman', icon: '🥤' },
  { id: 'kaleng', name: 'Kalengan', icon: '🥫' },
  { id: 'protein', name: 'Lauk & Susu', icon: '🥚' },
  { id: 'obat', name: 'Obat', icon: '💊' },
];

const D = [
  // ---- buah
  ['apel_merah', 'Apel Merah', 'round', [0xe03a3a, 0x3f8f2f], 8, 8, 2], ['apel_hijau', 'Apel Hijau', 'round', [0x8ccf3a, 0x3f8f2f], 8, 8, 2],
  ['jeruk', 'Jeruk', 'orange', [0xff9a1f, 0x3f8f2f], 7, 7, 3], ['pisang', 'Pisang', 'banana', [0xffd43b, 0x6b4f1a], 9, 12, 4],
  ['anggur_ungu', 'Anggur Ungu', 'grapes', [0x6a2c91, 0x4a7a2a], 18, 9, 3], ['anggur_hijau', 'Anggur Hijau', 'grapes', [0xa8d65a, 0x4a7a2a], 18, 9, 3],
  ['semangka', 'Semangka Potong', 'wmelon', [0xe8404f, 0x2e8b3a, 0xf6f1c8], 12, 10, 2], ['melon', 'Melon Madu', 'melon', [0xc8e6a0, 0x8fbf6a], 15, 10, 2],
  ['nanas', 'Nanas', 'pineapple', [0xf2b01e, 0x3f8f2f], 14, 10, 3], ['stroberi', 'Stroberi', 'strawberry', [0xe8213a, 0x3f9a35], 16, 6, 3],
  ['pir', 'Pir', 'pear', [0xc9d94a, 0x7a5a2a], 10, 8, 2], ['kiwi', 'Kiwi', 'kiwi', [0x8a6a3a, 0x7fc23a, 0xd9ecb0], 13, 6, 3],
  ['kelapa_muda', 'Kelapa Muda', 'coconut', [0xe9f0d4, 0xc2a36b], 15, 6, 6], ['pepaya', 'Pepaya', 'papaya', [0xff9f3a, 0xffb866], 12, 11, 2],
  ['alpukat', 'Alpukat', 'avocado', [0x2f4a22, 0x6a8a2a], 14, 13, 3], ['durian', 'Durian', 'durian', [0xc7c34a, 0x5a4a1a], 45, 22, 5],
  // ---- sayur
  ['wortel', 'Wortel', 'carrot', [0xff8a1f, 0x3f9a35], 5, 6, 1], ['tomat', 'Tomat', 'tomato', [0xe8341f, 0x3f9a35], 5, 5, 1],
  ['jagung', 'Jagung Manis', 'corn', [0xffd43b, 0x6bbf3a], 6, 12, 2], ['brokoli', 'Brokoli', 'broccoli', [0x3f8f2f, 0x8fc45a], 9, 7, 1],
  ['terong', 'Terong', 'eggplant', [0x5a2a7a, 0x3f8f2f], 6, 6, 1], ['cabai', 'Cabai Merah', 'chili', [0xe3201a, 0x3f8f2f], 4, 2, 2],
  ['kentang', 'Kentang', 'potato', [0xc9a066, 0xa07a3e], 7, 12, 1], ['bawang_merah', 'Bawang Merah', 'onion', [0xa8345a, 0xe8c4d0], 5, 3, 1],
  ['bawang_putih', 'Bawang Putih', 'garlic', [0xf4efe4, 0xd9d0b8], 5, 3, 1], ['timun', 'Timun', 'cucumber', [0x3f8f2f, 0x9fd96a], 4, 4, 1],
  ['paprika_merah', 'Paprika Merah', 'pepper', [0xe0261c, 0x3f8f2f], 11, 5, 2], ['paprika_kuning', 'Paprika Kuning', 'pepper', [0xffd21f, 0x3f8f2f], 11, 5, 2],
  ['kubis', 'Kubis', 'cabbage', [0xa8d96a, 0xe6f4c8], 8, 6, 1], ['sawi', 'Sawi Hijau', 'greens', [0x3f9a35, 0xa8e06a], 4, 4, 1],
  ['labu', 'Labu Kuning', 'pumpkin', [0xff8a1f, 0x5a7a2a], 12, 12, 2], ['ubi', 'Ubi Jalar', 'sweetpotato', [0xa8456a, 0xd99a4a], 8, 14, 2],
  // ---- roti & kue
  ['roti_tawar', 'Roti Tawar', 'loaf', [0xd9a35a, 0xf4d79a], 16, 22, 2], ['roti_sobek', 'Roti Sobek', 'rolls', [0xe0a85a, 0xf3cf8a], 18, 24, 3],
  ['croissant', 'Croissant', 'croissant', [0xd89a3a, 0xe8b85a], 14, 16, 3], ['donat_cokelat', 'Donat Cokelat', 'donut', [0x6a3a22, 0xe8b85a, 0xffd43b], 9, 12, 5],
  ['donat_stroberi', 'Donat Stroberi', 'donut', [0xff8ab8, 0xe8b85a, 0xffffff], 9, 12, 5], ['muffin', 'Muffin Cokelat', 'muffin', [0xc88a4a, 0x6a3a22], 12, 15, 4],
  ['cupcake', 'Cupcake', 'cupcake', [0xff9ac8, 0xf4e8d0, 0xe8213a], 13, 14, 5], ['tart', 'Kue Tart', 'cakeslice', [0xf4e8d0, 0x6a3a22, 0xe8213a], 22, 18, 5],
  ['bolu_gulung', 'Bolu Gulung', 'rollcake', [0xf0d79a, 0x6a3a22], 14, 16, 3], ['bagel', 'Bagel', 'bagel', [0xd9a35a, 0xf4e0b0], 12, 18, 2],
  ['baguette', 'Baguette', 'baguette', [0xd9a35a, 0xf0c882], 15, 24, 2], ['pretzel', 'Pretzel', 'pretzel', [0xb07a3a, 0xf4efe4], 10, 12, 2],
  ['cinnamon', 'Cinnamon Roll', 'cinnamon', [0xd9a35a, 0xf4efe4], 15, 18, 4], ['waffle', 'Waffle', 'waffle', [0xe0a850, 0xf4d79a], 16, 17, 3],
  ['pancake', 'Pancake Sirup', 'pancakes', [0xe8b86a, 0x6a3a22], 18, 20, 4], ['roti_keju', 'Roti Keju', 'bun', [0xd9a35a, 0xffd43b], 8, 14, 2],
  // ---- siap saji
  ['burger', 'Burger Daging', 'burger', [0xd9a35a, 0x6a3a22, 0x3f9a35], 28, 38, 4], ['hotdog', 'Hot Dog', 'hotdog', [0xe0a85a, 0xc8452a, 0xffd43b], 18, 28, 3],
  ['pizza_keju', 'Pizza Keju', 'pizza', [0xe8b85a, 0xf4e08a, 0xffd43b], 25, 32, 3], ['pizza_pepperoni', 'Pizza Pepperoni', 'pizza', [0xe8b85a, 0xb8261f, 0xffd43b], 28, 34, 3],
  ['sandwich', 'Sandwich Telur', 'sandwich', [0xe0c88a, 0xe8341f, 0x3f9a35], 20, 26, 3], ['nasi_kotak', 'Nasi Kotak Ayam', 'lunchbox', [0xf4f0e6, 0xe8341f, 0x2a8c8a], 30, 45, 4],
  ['mie_cup', 'Mie Cup Panas', 'cupnoodle', [0xe8341f, 0xf4f0e6, 0xffd43b], 10, 26, 2], ['sate', 'Sate Ayam', 'skewer', [0x8a4a22, 0xc8a26a], 22, 24, 3],
  ['ayam_goreng', 'Ayam Goreng', 'drumstick', [0xd9a03a, 0xf4efe4], 20, 30, 4], ['nugget', 'Nugget Ayam', 'nugget', [0xd9a03a, 0xf4d79a], 18, 22, 3],
  ['kebab', 'Kebab', 'kebab', [0xe0c88a, 0x3f9a35, 0xc8452a], 24, 32, 4], ['taco', 'Taco', 'taco', [0xe8b85a, 0x3f9a35, 0xe8341f], 22, 26, 3],
  ['sushi', 'Sushi Salmon', 'sushi', [0xf4f0e6, 0xff8a5a, 0x1a2a1a], 26, 22, 3], ['kentang_goreng', 'Kentang Goreng', 'fries', [0xffd43b, 0xe8341f], 15, 20, 2],
  ['bakso', 'Bakso Kuah', 'bowl', [0xf4f0e6, 0xc8a26a, 0x8a4a22], 17, 30, 3], ['onigiri', 'Onigiri', 'onigiri', [0xf4f0e6, 0x1a2a1a], 9, 16, 2],
  // ---- camilan
  ['keripik', 'Keripik Kentang', 'chips', [0xffd43b, 0xe8341f], 12, 9, 6], ['keripik_balado', 'Keripik Balado', 'chips', [0xe8341f, 0xffd43b], 12, 9, 6],
  ['cokelat_batang', 'Cokelat Batang', 'chocbar', [0x6a3a22, 0xe8341f], 14, 8, 10], ['cokelat_susu', 'Cokelat Susu', 'chocbar', [0xa86a3a, 0x2a8cdc], 14, 8, 9],
  ['permen', 'Permen Gula', 'candy', [0xff4a7a, 0xffd43b], 3, 2, 4], ['biskuit', 'Biskuit Mentega', 'biscuit', [0xd9a35a, 0xf4efe4], 8, 10, 3],
  ['kacang', 'Kacang Goreng', 'pouch', [0xc8a26a, 0x2a8c4a], 9, 9, 5], ['popcorn', 'Popcorn', 'popcorn', [0xf4efe4, 0xe8341f, 0xffd43b], 12, 8, 3],
  ['es_krim', 'Es Krim Cone', 'icecream', [0xf4d79a, 0xff8ab8, 0xc88a4a], 12, 6, 7], ['wafer', 'Wafer Cokelat', 'wafer', [0xe8c88a, 0x6a3a22], 7, 7, 5],
  ['granola', 'Granola Bar', 'granola', [0xc8a26a, 0x6a3a22], 11, 12, 8], ['kerupuk', 'Kerupuk', 'cracker', [0xf4d79a, 0xe8b85a], 5, 5, 2],
  ['lolipop', 'Lolipop', 'lollipop', [0xff4a7a, 0x2a8cdc], 4, 2, 5], ['marshmallow', 'Marshmallow', 'marsh', [0xf4efe4, 0xff9ac8], 8, 5, 4],
  ['kue_kering', 'Kue Kering', 'cookie', [0xc8883a, 0x6a3a22], 10, 9, 4], ['jelly', 'Puding Jelly', 'jelly', [0xff4a4a, 0xf4efe4], 6, 5, 3],
  // ---- minuman
  ['air_mineral', 'Air Mineral', 'pet', [0xe8f4ff, 0x2a8cdc], 4, 0, 1], ['teh_botol', 'Teh Botol', 'bottle', [0x8a4a22, 0xe8341f], 6, 3, 8],
  ['kopi_kaleng', 'Kopi Kaleng', 'can', [0x6a3a22, 0xf4efe4], 10, 2, 22], ['cola', 'Cola', 'can', [0xe8211f, 0xf4f0e6], 8, 3, 10],
  ['soda_jeruk', 'Soda Jeruk', 'can', [0xff9a1f, 0xf4f0e6], 8, 3, 8], ['susu_kotak', 'Susu Kotak', 'carton', [0xf4f0e6, 0x2a8cdc], 8, 8, 4],
  ['jus_apel', 'Jus Apel', 'juicebox', [0xe8c84a, 0xe03a3a], 7, 5, 5], ['jus_jeruk', 'Jus Jeruk', 'juicebox', [0xff9a1f, 0x3f8f2f], 7, 5, 6],
  ['energi', 'Minuman Energi', 'tallcan', [0x2a8cdc, 0xffd43b, 0xc0c8d0], 14, 0, 32], ['teh_hijau', 'Teh Hijau', 'pet', [0x3f9a35, 0xf4efe4], 7, 1, 10],
  ['susu_cokelat', 'Susu Cokelat', 'carton', [0x6a3a22, 0xf4f0e6], 9, 9, 6], ['air_kelapa', 'Air Kelapa', 'can', [0xe9f0d4, 0x3f8f2f], 11, 2, 9],
  ['yogurt_drink', 'Yogurt Minum', 'bottle', [0xf4f0e6, 0xff8ab8], 9, 6, 5], ['isotonik', 'Isotonik', 'pet', [0x2a9cdc, 0xffd43b], 9, 0, 14],
  ['kopi_susu', 'Kopi Susu Botol', 'bottle', [0xc8a26a, 0xf4efe4], 12, 4, 18], ['cokelat_panas', 'Cokelat Panas', 'cup', [0x6a3a22, 0xf4f0e6], 13, 6, 12],
  // ---- kalengan & instan
  ['sarden', 'Sarden Kaleng', 'tin', [0xe8341f, 0xc0c8d0], 14, 22, 2], ['kornet', 'Kornet Sapi', 'tin', [0x2a8cdc, 0xc0c8d0], 22, 26, 2],
  ['tuna', 'Tuna Kaleng', 'tin', [0xffd43b, 0xc0c8d0], 20, 24, 2], ['mie_instan', 'Mie Instan', 'noodlepack', [0xe8341f, 0xffd43b], 4, 24, 2],
  ['bubur', 'Bubur Instan', 'cup', [0xf4f0e6, 0xe8b85a], 9, 22, 2], ['sup_instan', 'Sup Instan', 'cup', [0xe8a04a, 0xf4f0e6], 8, 14, 2],
  ['baked_beans', 'Kacang Panggang', 'tin', [0xe8341f, 0xe8b85a], 15, 20, 2], ['jagung_kaleng', 'Jagung Kaleng', 'tin', [0xffd43b, 0x3f9a35], 12, 16, 2],
  ['buah_kaleng', 'Buah Kaleng', 'tin', [0xff9a1f, 0xf4efe4], 13, 14, 3], ['selai_stroberi', 'Selai Stroberi', 'jar', [0xe8213a, 0xf4efe4], 17, 10, 3],
  ['selai_kacang', 'Selai Kacang', 'jar', [0xc8883a, 0xe8341f], 19, 14, 4], ['madu', 'Madu', 'honey', [0xe8a41e, 0x6a3a22], 35, 10, 12],
  ['saus_tomat', 'Saus Tomat', 'sauce', [0xe8211f, 0xf4f0e6], 12, 2, 1], ['sereal', 'Sereal Sarapan', 'cereal', [0xffd43b, 0x2a8cdc], 28, 24, 6],
  ['oatmeal', 'Oatmeal', 'canister', [0xd9a35a, 0x2a8c4a], 32, 22, 5], ['spaghetti', 'Spaghetti', 'pasta', [0xe8b85a, 0xe8341f], 16, 26, 2],
  // ---- lauk & susu
  ['telur', 'Telur (6 butir)', 'eggcarton', [0xf4e4c8, 0xc8a26a], 16, 16, 3], ['keju', 'Keju Cheddar', 'cheese', [0xffd43b, 0xe8b02a], 24, 14, 3],
  ['susu_segar', 'Susu Segar', 'milkbottle', [0xf4f0e6, 0x2a8cdc], 15, 10, 5], ['mentega', 'Mentega', 'butter', [0xf4e48a, 0xf4f0e6], 17, 8, 1],
  ['sosis', 'Sosis Sapi', 'sausage', [0xc8452a, 0xe8a04a], 20, 20, 2], ['steak', 'Steak Sapi', 'steak', [0xc8453a, 0xf4efe4], 48, 40, 5],
  ['ikan', 'Ikan Segar', 'fish', [0xa0b8c8, 0xe8341f], 32, 26, 4], ['ayam_utuh', 'Ayam Panggang', 'chicken', [0xe8b86a, 0xc8883a], 55, 46, 5],
  ['tahu', 'Tahu Putih', 'tofu', [0xf4e8c0, 0xe8d8a0], 6, 10, 2], ['tempe', 'Tempe', 'tempeh', [0xc8b078, 0xf4efe4], 6, 12, 3],
  ['ham', 'Ham Iris', 'ham', [0xf0a0a0, 0xf4efe4], 22, 14, 2], ['yogurt', 'Yogurt Cup', 'yogurt', [0xf4f0e6, 0xff8ab8], 10, 8, 3],
  ['edamame', 'Edamame', 'edamame', [0x6bbf3a, 0x3f8f2f], 14, 9, 3], ['telur_rebus', 'Telur Rebus', 'egg', [0xf4f0e6, 0xffd43b], 5, 8, 2],
  ['udang', 'Udang Rebus', 'shrimp', [0xff8a5a, 0xe8341f], 38, 22, 3], ['rendang', 'Rendang Kotak', 'lunchbox', [0x8a3a1a, 0xf4f0e6, 0x2a8c4a], 42, 44, 5],
  // ---- obat: [..., harga, 0, 0, +kesehatan, menyembuhkan virus?]
  ['obat_parasetamol', 'Parasetamol', 'blister', [0xe9eef2, 0xe8341f], 6, 0, 0, 10, 0], ['obat_vitamin_c', 'Vitamin C', 'pillbottle', [0xff9a1f, 0xf4f0e6], 12, 0, 0, 15, 0],
  ['obat_sirup', 'Sirup Batuk', 'syrup', [0x6a2c91, 0xf4f0e6], 15, 0, 0, 20, 0], ['obat_antibiotik', 'Antibiotik', 'blister', [0xe9eef2, 0x2a8cdc], 25, 0, 0, 30, 0],
  ['obat_imun', 'Suplemen Imun', 'pillbottle', [0x3f9a35, 0xf4f0e6], 30, 0, 0, 40, 0], ['obat_antivirus', 'Antivirus', 'medbox', [0x2a8c8a, 0xf4f0e6], 45, 0, 0, 55, 1],
  ['obat_infus', 'Infus Elektrolit', 'ivbag', [0xd8f0ff, 0x2a8cdc], 55, 0, 0, 75, 1], ['obat_p3k', 'Kotak P3K', 'firstaid', [0xf4f0e6, 0xe8211f], 80, 0, 0, 100, 1],
];

// kandungan air (+haus). Minuman (kategori 'minum') default 25; buah berair sedikit.
const WATER = { air_mineral: 45, isotonik: 45, air_kelapa: 40, teh_hijau: 35, jus_apel: 32, jus_jeruk: 32, teh_botol: 30, cola: 28, soda_jeruk: 28, susu_kotak: 25, yogurt_drink: 25, energi: 22, kopi_kaleng: 18, kopi_susu: 18, cokelat_panas: 15,
  semangka: 22, melon: 15, jeruk: 10, kelapa_muda: 28, nanas: 8, anggur_ungu: 6, anggur_hijau: 6, apel_merah: 5, apel_hijau: 5, pir: 6, stroberi: 5, timun: 8, tomat: 4, obat_infus: 30 };
export const ITEMS = D.map((d, i) => ({ id: d[0], name: d[1], model: d[2], cols: d[3], price: PRICES[d[0]], hunger: d[5], energy: d[6], heal: d[7] || 0, cat: Math.floor(i / 16), idx: i, thirst: WATER[d[0]] || (Math.floor(i / 16) === 5 ? 25 : 0) }));
export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((it) => [it.id, it]));
export const PHONE = { id: 'hp', name: 'Handphone', model: 'phone', cols: [0x2b2f36, 0x2fa8ff, 0x0b0d10], price: 0, hunger: 0, energy: 0, cat: -1, special: true, phone: true };
ITEM_BY_ID[PHONE.id] = PHONE;
import { FISH } from './fish.js';
// peralatan: pancing (dijual di toko tab Alat)
export const ROD = { id: 'pancing', name: 'Pancing', model: 'rod', cols: [0x7a5230, 0x2b2e33, 0xe8341f], price: PRICES.pancing, hunger: 0, energy: 0, cat: -1, special: true, rod: true };
ITEM_BY_ID[ROD.id] = ROD;
export const POWERBANK = { id: 'powerbank', name: 'Powerbank', model: 'powerbank', cols: [0x2b2f36, 0x2fd07a, 0xdfe3e8], price: PRICES.powerbank, hunger: 0, energy: 0, cat: -1, special: true, pb: true, desc: 'Punya 4 panel surya (maks 64 kW). Taruh di bawah matahari: penuh dalam 100 detik. Mengisi baterai van 0-100% dalam 100 detik.' };
ITEM_BY_ID[POWERBANK.id] = POWERBANK;
// perkakas (starter kit): kapak, korek listrik & pistol laser (dua terakhir berbaterai % seperti HP)
export const AXE = { id: 'kapak', name: 'Kapak', model: 'axe', cols: [0x7a5230, 0xaeb6c0, 0x2e3238], price: PRICES.kapak, hunger: 0, energy: 0, cat: -1, special: true, tool: 'axe', desc: 'Tebang pohon, pukul hewan & pemain' };
export const LIGHTER = { id: 'korek_listrik', name: 'Korek Listrik', model: 'lighter', cols: [0x2b2f36, 0x35c8ff, 0xdfe3e8], price: PRICES.korek_listrik, hunger: 0, energy: 0, cat: -1, special: true, tool: 'lighter', bat: true, desc: 'Menyalakan api: -8% baterai tiap nyala' };
export const LASER = { id: 'pistol_laser', name: 'Pistol Laser', model: 'laser', cols: [0x2f3640, 0xff3b3b, 0xaeb6c0], price: PRICES.pistol_laser, hunger: 0, energy: 0, cat: -1, special: true, tool: 'laser', bat: true, desc: 'Tembak hewan & pemain: -1% baterai per tembakan' };
export const WOOD = { id: 'kayu', name: 'Kayu', model: 'log', cols: [0x6b4a2a, 0xd9b27a], price: PRICES.kayu, hunger: 0, energy: 0, cat: -1, special: true, wood: true, desc: 'Bangun api unggun' };
// benih hasil menebang pohon (sesuai jenis pohon); tidak dijual di toko
export const SEEDS = [['benih_pinus', 'Benih Pinus', 0x2f6a3a], ['benih_jati', 'Benih Pohon Daun Lebar', 0x4f8a3a], ['benih_birch', 'Benih Birch', 0x9bc060], ['benih_apel', 'Benih Apel', 0xc23a2a]]
  .map(([id, name, c]) => ({ id, name, model: 'seed', cols: [0x7a5a34, c], price: 0, hunger: 0, energy: 0, cat: -1, special: true, seed: true, desc: 'Biji pohon hasil menebang' }));
export const SEED_OF_KIND = ['benih_pinus', 'benih_jati', 'benih_birch', 'benih_apel'];
export const WATERGUN = { id: 'pistol_air', name: 'Pistol Air', model: 'watergun', cols: [0xf2a93b, 0x39a7ff, 0xe6f4ff], price: PRICES.pistol_air, hunger: 0, energy: 0, cat: -1, special: true, tool: 'water', bat: true, tank: true, desc: 'Tangki 4 L, -100 ml per tembakan, jangkauan 16 m. Padamkan api; isi ulang dari sungai' };
for (const o of [AXE, LIGHTER, LASER, WATERGUN, WOOD, ...SEEDS]) ITEM_BY_ID[o.id] = o;
export const TOOLS = ['kapak', 'korek_listrik', 'pistol_laser'];
export const BAT_TOOLS = ['korek_listrik', 'pistol_laser'];
export const GEAR = [ROD, POWERBANK, AXE, LIGHTER, LASER, WATERGUN, WOOD];
// daging hewan: mentah (bisa dimakan tapi meracuni -4 darah/dtk selama 4 dtk) & matang (masak di api unggun)
export const MEATS = [['ayam', 'Ayam', 22, 0xe8a58f], ['sapi', 'Sapi', 40, 0xb8323a], ['serigala', 'Serigala', 30, 0x9a3a42], ['domba', 'Domba', 34, 0xd0606a], ['kambing', 'Kambing', 32, 0xc4505a], ['burung', 'Burung', 14, 0xe0907f], ['beruang', 'Beruang', 52, 0x8a2f3a], ['harimau', 'Harimau', 44, 0xb04050], ['rubah', 'Rubah', 18, 0xc86a60], ['kelinci', 'Kelinci', 16, 0xe49a8a], ['rusa', 'Rusa', 38, 0x9c2c3c], ['babi', 'Babi Hutan', 36, 0xe0808a]];
export const MEAT_ITEMS = [];
const brown2 = (c) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; return (Math.round(r * 0.55 + 40) << 16) | (Math.round(g * 0.5 + 30) << 8) | Math.round(b * 0.4 + 12); };
for (const [sp, nm, hg, col] of MEATS) {
  const shape = ['ayam', 'burung', 'kelinci', 'rubah'].includes(sp) ? 'drum' : 'slab';
  const raw = { id: 'dg_' + sp, name: 'Daging ' + nm + ' Mentah', model: 'meat_' + shape, cols: [col, 0xf2ead8], price: 0, hunger: Math.round(hg * 0.6), energy: 0, thirst: 0, cat: -1, rawMeat: true, meat: sp };
  const cooked = { id: 'dgm_' + sp, name: 'Daging ' + nm + ' Matang', model: 'meat_' + shape, cols: [brown2(col), 0xf2ead8], price: PRICES['dgm_' + sp], hunger: hg, energy: 2, thirst: 0, cat: -1, cooked: true, meat: sp };
  ITEM_BY_ID[raw.id] = raw; ITEM_BY_ID[cooked.id] = cooked; MEAT_ITEMS.push(raw, cooked);
}
const browned = (c) => { const r = ((c >> 16) & 255), g = ((c >> 8) & 255), b = (c & 255); return (Math.min(255, Math.round(r * 0.5 + 120)) << 16) | (Math.min(255, Math.round(g * 0.4 + 70)) << 8) | Math.round(b * 0.2 + 30); };
// ikan hasil tangkapan: mentah (hanya hidup di oven) dan matang (masuk tas, bisa dimakan)
export const FISH_ITEMS = [];
for (const f of FISH) {
  const raw = { id: 'ikan_' + f.id, name: f.name, model: 'fish', cols: [f.c1, f.c2], price: 0, hunger: Math.round(f.hunger * 0.6), energy: 0, cat: -1, special: true, raw: true, rawFood: true, fish: f.id };
  const cooked = { id: 'masak_' + f.id, name: f.name + ' Panggang', model: 'fish', cols: [browned(f.c1), browned(f.c2)], price: 0, hunger: f.hunger, energy: 2, thirst: 0, cat: -1, cooked: true, fish: f.id };
  ITEM_BY_ID[raw.id] = raw; ITEM_BY_ID[cooked.id] = cooked; FISH_ITEMS.push(raw, cooked);
}
/** Starter kit: handphone, 16 air mineral, 17 roti tawar, pancing, kapak, korek listrik, pistol laser. Item starter kit TIDAK bisa dijual (lihat UNSELLABLE). */
export const START_INV = { hp: 1, air_mineral: 16, roti_tawar: 17, pancing: 1, kapak: 1, korek_listrik: 1, pistol_laser: 1, pistol_air: 1 };
export const UNSELLABLE = new Set(['hp', 'air_mineral', 'roti_tawar', 'pancing', 'kapak', 'korek_listrik', 'pistol_laser', 'pistol_air']);
export const SELL_RATE = 0.5;   // harga jual = 50% harga beli (dibulatkan ke bawah)

