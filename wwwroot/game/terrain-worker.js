// terrain-worker.js - menghitung data mesh medan di thread sendiri. Dunia dibuat ulang dari seed yang sama (deterministik).
import { World } from './terrain.js';
import { terrainData } from './terrain-gen.js';
let world = null;
onmessage = (e) => {
  const m = e.data;
  if (m.t === 'init') { world = new World(m.seed); postMessage({ t: 'ready' }); }
  else if (m.t === 'job' && world) {
    const d = terrainData(world, m.x0, m.z0, m.S, m.N, m.drop, m.lite);
    postMessage({ t: 'res', id: m.id, d }, [d.pos.buffer, d.nor.buffer, d.col.buffer, d.uv.buffer, d.idx.buffer]);
  }
};
