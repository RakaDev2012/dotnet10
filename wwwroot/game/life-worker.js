// life-worker.js - thread simulasi kehidupan (AI hewan, api, apel, perintah serang/tanam/dll). Lihat life-sim.js.
import { SimCore } from './life-sim.js';
const core = new SimCore((m) => postMessage(m));
onmessage = (e) => core.handle(e.data);
setInterval(() => core.tick(), 50);
