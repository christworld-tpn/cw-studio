/* CW Studio: cut a person (or main subject) out of a picture, on this computer, no internet.
   Uses a small U^2-Net model (u2netp) with ONNX Runtime (WebAssembly). Loaded only when asked. */
(function (g) {
  'use strict';
  const b64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const load = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('missing ' + src)); document.head.appendChild(s); });
  let ready = null;
  async function init(base) {
    if (ready) return ready;
    ready = (async () => {
      base = base || '';
      if (!g.ort) await load(base + 'ort.wasm-core.min.js');
      if (!g.CW_CUT_WASM) await load(base + 'cw-cut-wasm.js');
      if (!g.CW_CUT_MODEL) await load(base + 'cw-cut-model.js');
      const wasm = b64(g.CW_CUT_WASM); g.CW_CUT_WASM = '';
      // the runtime asks for its .wasm file by name; hand it the copy we already have (works from file:// too)
      const of = g.fetch;
      g.fetch = function (u, o) { if (String(u && u.url || u).endsWith('.wasm')) return Promise.resolve(new Response(wasm, { headers: { 'Content-Type': 'application/wasm' } })); return of.apply(this, arguments); };
      ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.simd = true; ort.env.wasm.wasmPaths = './';
      const model = b64(g.CW_CUT_MODEL); g.CW_CUT_MODEL = '';
      const sess = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
      return sess;
    })();
    ready.catch(() => { ready = null; });
    return ready;
  }
  // img: HTMLImageElement or canvas. Returns a canvas (same size) with the background made see-through.
  async function cut(img, base) {
    const sess = await init(base), S = 320;
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d'); x.drawImage(img, 0, 0, S, S);
    const d = x.getImageData(0, 0, S, S).data, inp = new Float32Array(3 * S * S), mean = [.485, .456, .406], sd = [.229, .224, .225];
    let mx = 0; for (let i = 0; i < S * S; i++) for (let k = 0; k < 3; k++) mx = Math.max(mx, d[i * 4 + k]);
    for (let i = 0; i < S * S; i++) for (let k = 0; k < 3; k++) inp[k * S * S + i] = (d[i * 4 + k] / (mx || 255) - mean[k]) / sd[k];
    const feeds = {}; feeds[sess.inputNames[0]] = new ort.Tensor('float32', inp, [1, 3, S, S]);
    const out = (await sess.run(feeds))[sess.outputNames[0]].data;
    let lo = 1e9, hi = -1e9; for (let i = 0; i < S * S; i++) { lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); }
    const m = document.createElement('canvas'); m.width = S; m.height = S; const mc = m.getContext('2d'), md = mc.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { const a = (out[i] - lo) / ((hi - lo) || 1); md.data[i * 4 + 3] = Math.max(0, Math.min(255, (a - .08) / .84 * 255)); }
    mc.putImageData(md, 0, 0);
    const r = document.createElement('canvas'); r.width = w; r.height = h; const rc = r.getContext('2d');
    rc.drawImage(img, 0, 0, w, h); rc.globalCompositeOperation = 'destination-in'; rc.imageSmoothingQuality = 'high'; rc.drawImage(m, 0, 0, w, h);
    return r;
  }
  g.CWCut = { init, cut };
})(window);
