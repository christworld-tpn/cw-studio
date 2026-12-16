/* TPN Media Studio: the assistant. Free online helpers, tried in turn; the app never shows their names.
   Writing: Pollinations (no sign-up), then Puter (free sign-in) if the first is busy.
   Pictures: Pollinations, then Puter. */
(function (g) {
  'use strict';
  const S = { key: '', demo: false };
  // which helper answered last: shown in the app as a level, and by name in Brand kit
  const LAST = { level: '', name: '', at: 0 };
  function used(level, name) { LAST.level = level; LAST.name = name; LAST.at = Date.now(); try { localStorage.setItem('tpnms-last', JSON.stringify(LAST)); } catch (e) {} }
  try { Object.assign(LAST, JSON.parse(localStorage.getItem('tpnms-last') || '{}')); } catch (e) {}
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let puterP = null;
  function puter() {
    if (g.puter) return Promise.resolve(g.puter);
    if (!puterP) puterP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://js.puter.com/v2/'; s.onload = () => res(g.puter); s.onerror = () => { puterP = null; rej(new Error('offline')); }; document.head.appendChild(s); });
    return puterP;
  }
  const SYS = 'You are the media assistant inside TPN Media Studio, the media team app of The PriestNation (always spelled as one word with capital P and N), a church in Accra, Ghana. ' +
    'Its weekly Sabbath service is Sacred Service (Saturdays 9am, TPN Sanctuary, Oyarifa New York, Accra) and the man of God is Sir Theophilus Newman. Partners are called Christ World Partners, the choir is TPNRC, sermons go to the Telegram channel The PriestNation Archives. ' +
    'Write warm, reverent, clear English. Never mention which AI or company you are; you are simply the studio assistant.';

  async function viaPoll(messages, json) {
    const body = { model: 'openai', messages, temperature: 0.7, private: true, referrer: 'tpn-media-studio' };
    if (json) body.response_format = { type: 'json_object' };
    const url = S.key ? 'https://gen.pollinations.ai/v1/chat/completions' : 'https://text.pollinations.ai/openai';
    const h = { 'content-type': 'application/json' }; if (S.key) h.authorization = 'Bearer ' + S.key;
    const r = await fetch(url, { method: 'POST', headers: h, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('busy ' + r.status);
    const j = await r.json(); const t = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if (!t) throw new Error('empty'); used('Free helper', 'Pollinations'); return t;
  }
  async function viaPuterChain(messages) { const p = await puter(); const can = await affordable(); let last; for (const model of (await chain('fast')).slice(1)) { if (!can(model)) continue; try { const t = textOf(await p.ai.chat(messages, { model })); if (t) { used(/claude/.test(model) ? 'Top designer' : 'Backup designer', model); return t; } } catch (e) { last = e; if (outOfAllowance(e)) break; } } throw last || new Error('busy'); }
  async function viaPuter(messages) {
    const p = await puter(); const r = await p.ai.chat(messages.map(m => ({ role: m.role, content: m.content })));
    const t = typeof r === 'string' ? r : (r && r.message && (typeof r.message.content === 'string' ? r.message.content : (r.message.content || []).map(c => c.text || '').join(''))) || String(r || '');
    if (!t) throw new Error('empty'); return t;
  }
  function parseJSON(t) {
    t = String(t).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(t); } catch (e) {}
    const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error('not json');
  }
  // ask for writing; with json:true the answer is an object
  async function ask(prompt, o = {}) {
    if (S.demo && g.DEMO_AI) return g.DEMO_AI(prompt, o);
    const messages = [{ role: 'system', content: SYS + (o.json ? ' Answer with one JSON object only, no other words.' : '') + (o.system ? ' ' + o.system : '') }].concat(o.history || []).concat([{ role: 'user', content: prompt }]);
    let last;
    const tries = [m => viaServer(m, null, 4000), viaPoll, viaPuterChain, viaPoll]; if (localOn()) tries.push(m => viaLocal(m, 3000));
    for (const fn of tries) {
      try { const t = await fn(messages, o.json); return o.json ? parseJSON(t) : t.trim(); } catch (e) { last = e; await sleep(1200); }
    }
    throw new Error('The assistant is busy right now. Try again in a minute.');
  }
  // make a picture from words; returns a blob URL
  async function picture(prompt, o = {}) {
    const w = o.w || 1024, h = o.h || 1024, seed = o.seed || Math.floor(Math.random() * 1e9);
    if (S.demo && g.DEMO_PIC) return g.DEMO_PIC(prompt, o);
    const tries = [
      async () => { const u = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) + '?width=' + w + '&height=' + h + '&seed=' + seed + '&nologo=true&enhance=true&model=flux' + (S.key ? '&token=' + encodeURIComponent(S.key) : ''); const r = await fetch(u); if (!r.ok) throw new Error('busy'); const b = await r.blob(); if (!/^image\//.test(b.type) || b.size < 2000) throw new Error('bad'); return URL.createObjectURL(b); },
      async () => { const p = await puter(); if (p.auth && p.auth.isSignedIn && !p.auth.isSignedIn()) throw new Error('not signed in'); const im = await p.ai.txt2img(prompt); const r = await fetch(im.src); return URL.createObjectURL(await r.blob()); }
    ];
    let last;
    for (const fn of tries) { try { return await fn(); } catch (e) { last = e; await sleep(1500); } }
    throw new Error('Pictures are busy right now. Try again in a minute.');
  }
  // the designer: the strongest writing model available through Puter (free account, one sign-in)
  // many AIs, tried in turn, so the work never stops. Best for design first; each family uses its newest model.
  let listP = null;
  function models() {
    if (!listP) listP = (async () => { try { const p = await puter(); if (p.auth && p.auth.isSignedIn && !p.auth.isSignedIn()) { listP = null; return []; } return (await p.ai.listModels()).map(m => String(m.id || '')).filter(id => id && !id.includes(':')); } catch (e) { listP = null; return []; } })();
    return listP;
  }
  const ver = id => { const m = id.match(/\d+(?:[.-]\d{1,2}(?!\d))?/); return m ? parseFloat(m[0].replace('-', '.')) : 0; };
  const FAMILIES = [
    ['opus', /^claude-opus-\d/],
    ['sonnet', /^claude-sonnet-\d/],
    ['gpt', /^gpt-\d/, /mini|nano|codex|-pro|audio|realtime|search/],
    ['gemini', /^gemini-\d/, /lite|robotics|customtools|image|tts|embed/],
    ['grok', /^grok-\d/, /multi-agent|non-reasoning|mini|image/],
    ['deepseek', /^deepseek-v\d/, /economy/],
    ['qwen', /^qwen\d?[.\d]*-max/, /mt-|vl-|omni|character/],
    ['kimi', /^kimi-k\d/, /code/],
    ['glm', /^glm-\d/, /flash|air|legal/],
    ['mistral', /^mistral-large/]
  ];
  async function chain(kind) {
    const ids = await models(), out = [];
    for (const [fam, ok, bad] of FAMILIES) {
      const c = ids.filter(id => ok.test(id) && !(bad && bad.test(id))).sort((x, y) => ver(y) - ver(x));
      if (c[0]) out.push(c[0]);
    }
    if (kind === 'fast' && out[1] && /sonnet/.test(out[1]) && /opus/.test(out[0])) out.unshift(out.splice(1, 1)[0]); // small changes: Sonnet first
    return out.length ? out : ['claude-sonnet-5-5', 'gpt-5.5-2026-04-23', 'gemini-2.5-pro'];
  }
  // how much of this month's free top-designer allowance is left on the signed-in account (Puter counts in microcents: $1 = 100,000,000)
  const BUD = { at: 0, left: null, all: null };
  async function budget(force) {
    if (S.demo) return BUD;
    if (!force && Date.now() - BUD.at < 60000) return BUD;
    try { const p = await puter(); if (p.auth && p.auth.isSignedIn && !p.auth.isSignedIn()) return BUD; const u = await p.auth.getMonthlyUsage(); const a = u && u.allowanceInfo; if (a && typeof a.remaining === 'number') Object.assign(BUD, { at: Date.now(), left: a.remaining, all: a.monthUsageAllowance || null }); } catch (e) {}
    return BUD;
  }
  // a model is only tried when there is clearly enough allowance left for one full design, so the upgrade box never appears
  const NEED = m => /opus/.test(m) ? 50e6 : /claude|gpt-\d|gemini/.test(m) ? 25e6 : 8e6;
  async function affordable() { let on = false; try { const p = await puter(); on = !p.auth || !p.auth.isSignedIn || p.auth.isSignedIn(); } catch (e) {} if (!on && !S.demo) return () => false; const b = await budget(); if (b.left == null) return () => true; if (b.left <= 0) return () => false; if (b.all) { const f = b.left / b.all; return m => f >= (/opus/.test(m) ? 0.5 : /claude|gpt-\d|gemini/.test(m) ? 0.25 : 0.06); } return m => b.left >= NEED(m); }
  const levelOf = m => /claude/.test(m) ? 'Top designer' : 'Backup designer';
  const textOf = r => typeof r === 'string' ? r : (r && r.message && (typeof r.message.content === 'string' ? r.message.content : (r.message.content || []).map(c => c.text || '').join(''))) || (r && r.text) || '';
  const outOfAllowance = e => /fund|credit|quota|allowance|usage|limit|payment|balance/i.test(String((e && (e.message || e.code || e.error && e.error.message)) || e));
  async function design(messages, o = {}) {
    if (S.demo && g.DEMO_DESIGN) return g.DEMO_DESIGN(messages, o);
    let p = null; try { p = await puter(); } catch (e) {}
    const can = p ? await affordable() : null;
    if (p) for (const model of await chain(o.kind)) {
      if (!can(model)) continue;
      try { const t = textOf(await p.ai.chat(messages, { model, max_tokens: o.max || 16000 })); BUD.at = 0; if (t && t.length > 200) { used(levelOf(model), model); return t; } }
      catch (e) {
        if (/cancel|closed|denied/i.test(String((e && e.message) || e))) throw new Error('Sign-in was closed. Tap Design again to sign in.');
        if (outOfAllowance(e)) break; // the shared free use is spent: go to the free helper
      }
    }
    try { const t = await viaServer(messages, null, o.max || 16000); if (t && t.length > 200) return t; } catch (e1) {}
    try { return await viaPoll(messages, false); } catch (e2) {}
    if (localOn()) { try { return await viaLocal(messages, o.max || 6000); } catch (e3) {} }
    throw new Error('All the designers are busy right now. Try again in a minute.');
  }
  // looking at pictures: checks a finished design, or studies the church's example flyers. urls must be web addresses.
  async function vision(prompt, urls, o = {}) {
    if (S.demo) return g.DEMO_VISION ? g.DEMO_VISION(prompt, urls, o) : 'OK';
    let p = null; try { p = await puter(); } catch (e) {}
    if (p) {
      const can = await affordable();
      for (const model of (await chain('fast')).filter(m => /claude|gpt-\d|gemini/.test(m))) {
        if (!can(model)) continue;
        try { const t = textOf(await p.ai.chat(prompt, urls, false, { model, max_tokens: o.max || 16000 })); BUD.at = 0; if (t) { used(levelOf(model), model); return t; } }
        catch (e) { if (/cancel|closed|denied/i.test(String((e && e.message) || e))) break; if (outOfAllowance(e)) break; }
      }
    }
    try { return await viaServer([{ role: 'user', content: prompt }], urls, o.max || 16000); } catch (e) {}
    if (S.key) { try { return await viaPoll([{ role: 'user', content: [{ type: 'text', text: prompt }].concat(urls.map(u => ({ type: 'image_url', image_url: { url: u } }))) }], false); } catch (e) {} }
    throw new Error('noeyes');
  }
  // the church's own free AI accounts (Google Gemini, OpenRouter, Cloudflare), reached through the church server; keys stay on the server
  async function viaServer(messages, images, max) {
    if (S.demo || !g.D || !g.D.call) throw new Error('none');
    const j = await g.D.call('/tv/ai', { messages: messages.map(m => ({ role: m.role, content: typeof m.content === 'string' ? m.content : (m.content || []).map(c => c.text || '').join('') })), images: images || [], max: max || 16000 });
    if (!j || !j.ok || !j.text) throw new Error('busy');
    used(j.by === 'Gemini' ? 'Backup designer' : 'Free designer', j.by + ' ' + (j.model || '')); return j.text;
  }
  // the offline helper: a smaller AI that runs on this device (WebLLM). Downloaded once, then works with no internet and no limits.
  const L = { engine: null, loading: null, model: '' };
  const localOn = () => { try { return localStorage.getItem('tpnms-local') === '1'; } catch (e) { return false; } };
  const localModel = () => matchMedia('(pointer:coarse)').matches ? 'Qwen3.5-2B-q4f16_1-MLC' : 'Qwen3.5-4B-q4f16_1-MLC';
  async function localLoad(onProgress) {
    if (L.engine) return L.engine;
    if (!navigator.gpu) throw new Error('This device cannot run the offline helper.');
    if (!L.loading) L.loading = (async () => {
      const w = await import('https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm');
      L.model = localModel();
      L.engine = await w.CreateMLCEngine(L.model, { initProgressCallback: r => onProgress && onProgress(r.progress || 0, r.text || '') });
      return L.engine;
    })().catch(e => { L.loading = null; throw e; });
    return L.loading;
  }
  async function viaLocal(messages, max) {
    const e = await localLoad();
    const r = await e.chat.completions.create({ messages: messages.map(m => ({ role: m.role, content: m.content })), max_tokens: max || 3000, temperature: 0.7, extra_body: { enable_thinking: false } });
    const t = String((r.choices[0].message || {}).content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    if (!t) throw new Error('empty'); used('Offline helper', L.model); return t;
  }
  async function localSetup(onProgress) { try { localStorage.setItem('tpnms-local', '1'); } catch (e) {} return localLoad(onProgress); }
  async function localRemove() {
    try { localStorage.removeItem('tpnms-local'); } catch (e) {}
    try { if (L.engine) await L.engine.unload(); } catch (e) {} L.engine = null; L.loading = null;
    try { for (const k of await caches.keys()) if (/webllm|mlc|tvmjs/i.test(k)) await caches.delete(k); } catch (e) {}
  }
  g.AI = { S, ask, picture, design, vision, budget, puter, LAST, local: { on: localOn, setup: localSetup, remove: localRemove, supported: () => !!navigator.gpu, check: async () => { try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch (e) { return false; } }, topSignIn: async () => { const p = await puter(); await p.auth.signIn(); BUD.at = 0; }, topSignedIn: async () => { try { const p = await puter(); return !!p.auth.isSignedIn(); } catch (e) { return false; } }, model: localModel } };
})(window);
