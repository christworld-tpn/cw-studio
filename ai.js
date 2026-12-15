/* TPN Media Studio: the assistant. Free online helpers, tried in turn; the app never shows their names.
   Writing: Pollinations (no sign-up), then Puter (free sign-in) if the first is busy.
   Pictures: Pollinations, then Puter. */
(function (g) {
  'use strict';
  const S = { key: '', demo: false };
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
    if (!t) throw new Error('empty'); return t;
  }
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
    for (const fn of [viaPoll, viaPoll, viaPuter]) {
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
      async () => { const p = await puter(); const im = await p.ai.txt2img(prompt); const r = await fetch(im.src); return URL.createObjectURL(await r.blob()); }
    ];
    let last;
    for (const fn of tries) { try { return await fn(); } catch (e) { last = e; await sleep(1500); } }
    throw new Error('Pictures are busy right now. Try again in a minute.');
  }
  // the designer: the strongest writing model available through Puter (free account, one sign-in)
  // newest Opus for whole new designs, newest Sonnet for small changes (faster and uses less of the free allowance)
  let listP = null;
  async function pickModel(kind) {
    if (!listP) listP = (async () => { try { const p = await puter(); return (await p.ai.listModels()).map(m => String(m.id || '')).filter(id => /^claude-(opus|sonnet)-\d/.test(id)); } catch (e) { listP = null; return []; } })();
    const ids = await listP, fam = kind === 'fast' ? 'sonnet' : 'opus';
    const ver = id => { const m = id.match(/-(\d+)(?:-(\d{1,2}))?(?:-|$)/); return m ? +m[1] + (m[2] ? +m[2] / 10 : 0) : 0; };
    const newest = f => ids.filter(id => id.includes(f)).sort((a, b) => ver(b) - ver(a))[0];
    // if a family is retired, use the other one; if the list can't be read, ask for any Claude
    return newest(fam) || newest(fam === 'opus' ? 'sonnet' : 'opus') || 'claude-sonnet-5-5';
  }
  async function design(messages, o = {}) {
    if (S.demo && g.DEMO_DESIGN) return g.DEMO_DESIGN(messages, o);
    try {
      const p = await puter(), model = await pickModel(o.kind);
      const r = await p.ai.chat(messages, { model, max_tokens: o.max || 16000 });
      const t = typeof r === 'string' ? r : (r && r.message && (typeof r.message.content === 'string' ? r.message.content : (r.message.content || []).map(c => c.text || '').join(''))) || String(r || '');
      if (t && t.length > 200) return t;
      throw new Error('empty');
    } catch (e) {
      if (e && /cancel|closed|denied/i.test(String(e.message || e))) throw new Error('Sign-in was closed. Tap Design again to sign in.');
      // fall back to the free writer so the team is never stuck
      try { return await viaPoll(messages, false); } catch (e2) { throw new Error('The designer is busy right now. Try again in a minute.'); }
    }
  }
  g.AI = { S, ask, picture, design, puter };
})(window);
