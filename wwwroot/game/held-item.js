// held-item.js - model 3D barang yang dipegang (kamera orang pertama + tangan avatar). Geometri/material dibagi & di-cache per id.
import { ITEM_BY_ID } from './items.js';
import { buildItemGeometry, itemMaterial } from './item-models.js';

/** Ukuran sisi terpanjang (m) barang saat dipegang. */
export const heldSize = (id) => (id === 'pancing' ? 0.95 : id === 'powerbank' ? 0.16 : id === 'kapak' ? 0.72 : id === 'pistol_laser' ? 0.26 : id === 'pistol_air' ? 0.28 : id === 'korek_listrik' ? 0.24 : id === 'kayu' ? 0.38 : 0.24);

export class HeldItems {
  constructor(THREE) { this.T = THREE; this.geo = new Map(); this.mat = itemMaterial(THREE); this.matFp = itemMaterial(THREE); this.matFp.depthTest = false; }
  /** Group berisi 1 mesh item, dinormalkan: sisi terpanjang = size (m), berpusat di titik tengah. fp=true: tanpa depth test (tidak menembus dinding). */
  make(id, size, fp = false) {
    const THREE = this.T, it = ITEM_BY_ID[id]; if (!it) return null;
    let e = this.geo.get(id);
    if (!e) {
      const g = buildItemGeometry(THREE, it, false), bb = g.boundingBox;
      const c = new THREE.Vector3(); bb.getCenter(c); const sz = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) || 1;
      e = { g, c, sz }; this.geo.set(id, e);
    }
    const grp = new THREE.Group(), m = new THREE.Mesh(e.g, fp ? this.matFp : this.mat);
    m.position.copy(e.c).multiplyScalar(-1); const w = new THREE.Group(); w.add(m); w.scale.setScalar(size / e.sz); grp.add(w);
    if (fp) { m.renderOrder = 999; m.frustumCulled = false; }
    return grp;
  }
}
