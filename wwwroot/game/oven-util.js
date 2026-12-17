// oven-util.js - oven menerima ikan (bobot menentukan lama masak) dan SEMUA daging mentah (dg_<hewan>, 20 dtk) -> dgm_<hewan>.
import { ITEM_BY_ID } from './items.js';
import { FISH_BY_ID, cookSecs } from './fish.js';
export const MEAT_COOK_SECS = 20;
export const isMeat = (id) => typeof id === 'string' && id.startsWith('dg_');
export const ovName = (it) => (isMeat(it.id) ? ITEM_BY_ID[it.id] : FISH_BY_ID[it.id]).name;
export const ovSecs = (it) => (isMeat(it.id) ? MEAT_COOK_SECS : cookSecs(it.w));
export const ovRaw = (it) => (isMeat(it.id) ? ITEM_BY_ID[it.id] : ITEM_BY_ID['ikan_' + it.id]);
export const ovOut = (it) => (isMeat(it.id) ? 'dgm_' + it.id.slice(3) : 'masak_' + it.id);
