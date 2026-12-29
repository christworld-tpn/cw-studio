/* The meeting screen for guests: the same call the members have in CCW Studios Rooms. Sound and video go through Cloudflare;
   who is inside, hands and chat come from the church server every few seconds. */
(() => {
const I = p => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
const RI = { mic: I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'), micoff: I('<path d="M15 9.500V6a3 3 0 0 0-5.700-1.300M9 9v2a3 3 0 0 0 4.600 2.500M5 11a7 7 0 0 0 11.500 5.400M19 11a7 7 0 0 1-.6 2.800M12 18v3M3 3l18 18"/>'), cam: I('<rect x="3" y="6" width="13" height="12" rx="2.500"/><path d="m16 10.500 5-3v9l-5-3z"/>'), camoff: I('<path d="M16 16v.5A2.500 2.500 0 0 1 13.500 19h-8A2.500 2.500 0 0 1 3 16.500v-8A2.500 2.500 0 0 1 5.500 6H6m4 0h3.500A2.500 2.500 0 0 1 16 8.500v3l5-3v9M3 3l18 18"/>'), hand: I('<path d="M8 13V5.500a1.500 1.500 0 0 1 3 0V12m0-7.500v-1a1.500 1.500 0 0 1 3 0V12m0-6.500a1.500 1.500 0 0 1 3 0V14m-9-1-1.400-1.600a1.600 1.600 0 0 0-2.500 2l3 4.400A7 7 0 0 0 10 21h2a5 5 0 0 0 5-5v-2"/>'), chat: I('<path d="M21 12a8 8 0 0 1-11.800 7L4 20l1-4.600A8 8 0 1 1 21 12z"/>'), flip: I('<path d="M4 8h11.500a4.500 4.500 0 0 1 0 9H9m-5-9 3-3M4 8l3 3m13 9-3-3m3 3H8.500"/>'), end: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 9c-3.200 0-6.200.9-8.600 2.600-.9.6-1.100 1.800-.6 2.700l.9 1.500c.5.8 1.500 1.100 2.400.7l2.300-1c.7-.3 1.100-1 1-1.800l-.2-1.300a13 13 0 0 1 5.600 0l-.2 1.300c-.1.8.3 1.500 1 1.800l2.300 1c.9.4 1.900.1 2.400-.7l.9-1.500c.5-.9.3-2.100-.6-2.700A15.200 15.200 0 0 0 12 9z"/></svg>' };
const CSS = '.gr{position:fixed;inset:0;z-index:20;background:#141b25;color:#fffdf8;display:flex;flex-direction:column;padding-top:env(safe-area-inset-top)}.gr header{padding:14px 16px 8px}.gr header b{display:block;font:700 25px/1.100 BC,sans-serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gr header small{color:#c3cbd6;font-size:14px}.gr-s{display:none;margin:0 16px 8px;padding:9px 14px;border-radius:10px;background:#26313f;font-size:15px;text-align:center}.gr-s.on{display:block}.gr-g{flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(var(--c,2),1fr);gap:8px;padding:4px 12px 12px;align-content:center}.gr-g.one{align-content:stretch}.gr-g.one .gr-t{aspect-ratio:auto;min-height:0}' +
  '.gr-t{position:relative;aspect-ratio:4/3;border-radius:14px;background:#26313f;overflow:hidden;display:grid;place-items:center;outline:3px solid transparent;outline-offset:-3px;transition:outline-color .15s}.gr-t.talk{outline-color:#fbaa5c}.gr-t video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}.gr-t video.mi{transform:scaleX(-1)}.gr-a{width:min(30%,84px);aspect-ratio:1;border-radius:50%;display:grid;place-items:center;font:700 26px BC,sans-serif;background:#fbaa5c;color:#1b2430}.gr-n{position:absolute;left:8px;bottom:8px;max-width:calc(100% - 16px);display:flex;align-items:center;gap:5px;padding:3px 10px;border-radius:8px;background:#0b1018c8;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden}.gr-n span{overflow:hidden;text-overflow:ellipsis}.gr-n svg{width:15px;height:15px;flex:none;color:#ffb4a6}' +
  '.gr-f{display:flex;justify-content:center;gap:8px;padding:8px 8px calc(14px + env(safe-area-inset-bottom))}.gr-b{position:relative;display:flex;flex-direction:column;align-items:center;gap:5px;width:62px;padding:0;border:0;background:none;color:#fffdf8;font:600 13px/1.200 B,sans-serif;cursor:pointer}.gr-b svg{width:54px;height:54px;padding:15px;border-radius:50%;background:#33415a}.gr-b.off svg{color:#ffb4a6;background:#26313f}.gr-b.hi svg{background:#fbaa5c;color:#1b2430}.gr-b.red svg{background:#c62828}.gr-b i{position:absolute;right:2px;top:-2px;min-width:21px;height:21px;border-radius:11px;background:#c62828;font:700 13px/21px B,sans-serif;text-align:center;padding:0 5px}' +
  '.gr-c{display:none;position:absolute;z-index:3;left:0;right:0;bottom:0;height:66%;background:#212c39;border-radius:18px 18px 0 0;flex-direction:column;box-shadow:0 -14px 40px #0008;padding-bottom:env(safe-area-inset-bottom)}.gr-c.on{display:flex}.gr-c>div:first-child{display:flex;align-items:center;justify-content:space-between;padding:8px 8px 8px 16px;border-bottom:1px solid #3b485a;font:700 21px BC,sans-serif}.gr-x{border:0;background:none;color:#fbaa5c;font:600 16px B,sans-serif;padding:12px;cursor:pointer}.gr-p{position:absolute;left:50%;top:74px;transform:translateX(-50%);max-width:90%;padding:9px 16px;border-radius:10px;background:#0b1018e6;font-size:15px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .2s;overflow:hidden;text-overflow:ellipsis;z-index:4;text-align:center}.gr-p.on{opacity:1}@media(min-width:760px){.gr-c{left:auto;top:0;height:auto;width:370px;border-radius:0}.gr.side>header,.gr.side .gr-g,.gr.side .gr-f,.gr.side .gr-s{margin-right:370px}.gr-g{padding:8px 20px 14px;gap:12px}}@media(min-width:700px){.gr-g{grid-auto-rows:minmax(0,1fr);align-content:stretch}.gr-t{aspect-ratio:auto;min-height:0}}@media(max-height:480px){.gr header{padding:6px 16px 4px}.gr-b span{display:none}.gr-b svg{width:44px;height:44px;padding:12px}}@media(prefers-reduced-motion:reduce){.gr *{transition:none!important}}';
let C = null, X = null;
const esc = s => X.esc(s), $ = q => C && C.el.querySelector(q), nm = n => String(n || '?').trim().split(/\s+/).map(x => x[0] || '').slice(0, 2).join('').toUpperCase(), rnd = p => p + Math.random().toString(36).slice(2, 10);
const status = t => { const e = $('.gr-s'); if (e) { e.textContent = t; e.classList.toggle('on', !!t); } };
const ping = (t, ms) => { const e = $('.gr-p'); if (!e) return; e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), ms || 2800); };
async function call(b) { // one question to the church server; if the pass ran out, a new one is asked for
  let j = await X.api('room', { pass: X.pass(), dev: X.dev, ...b }); if (j.error === 'pass' && await X.renew()) j = await X.api('room', { pass: X.pass(), dev: X.dev, ...b }); return j;
}
const line = fn => { const K = C, p = K.chain.then(() => C === K ? fn() : null); K.chain = p.catch(e => console.warn('room', e)); return p; };
async function sfu(op, body) { const r = await fetch(X.W + '/rtc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tok: C.tok, op, body }) }); const j = await r.json().catch(() => ({})); if (r.status === 401) throw new Error('expired'); return j; }
async function push(track, name) {
  const pc = C.pc, tr = pc.addTransceiver(track, { direction: 'sendonly' }), off = await pc.createOffer(); await pc.setLocalDescription(off);
  const r = await sfu('tracks', { sessionDescription: { sdp: off.sdp, type: 'offer' }, tracks: [{ location: 'local', mid: tr.mid, trackName: name }] }); if (!r.sessionDescription) throw new Error(r.errorDescription || 'push failed'); await pc.setRemoteDescription(r.sessionDescription); return tr;
}
async function pull(items) {
  const K = C, pc = K.pc, r = await sfu('tracks', { tracks: items.map(i => ({ location: 'remote', sessionId: i.sid, trackName: i.name })) }), back = r.tracks || [];
  items.forEach(i => { const t = back.find(x => x.trackName === i.name && (!x.sessionId || x.sessionId === i.sid)); if (!t || t.errorCode || !t.mid) { i.p[i.k + 'Got'] = ''; return; } K.mids.set(t.mid, i); i.p[i.k + 'Mid'] = t.mid; });
  if (r.requiresImmediateRenegotiation && r.sessionDescription) { await pc.setRemoteDescription(r.sessionDescription); const a = await pc.createAnswer(); await pc.setLocalDescription(a); await sfu('reneg', { sessionDescription: { sdp: a.sdp, type: 'answer' } }); }
}
async function shut(mids) {
  const pc = C.pc, trs = pc.getTransceivers().filter(t => t.mid && mids.includes(t.mid)); if (!trs.length) return; trs.forEach(t => { try { t.stop(); } catch (e) {} });
  const off = await pc.createOffer(); await pc.setLocalDescription(off); const r = await sfu('close', { tracks: mids.map(mid => ({ mid })), sessionDescription: { sdp: off.sdp, type: 'offer' }, force: false }); if (r.sessionDescription) await pc.setRemoteDescription(r.sessionDescription); mids.forEach(m => C.mids.delete(m));
}
const meter = st => { try { const a = C.ac.createAnalyser(); a.fftSize = 512; C.ac.createMediaStreamSource(st).connect(a); return a; } catch (e) { return null; } };
const sound = () => { const a = document.createElement('audio'); a.autoplay = true; a.playsInline = true; $('.gr-au').appendChild(a); return a; };
function vol() { if (C) C.peers.forEach(p => { if (p.mug) p.mug.gain.value = C.mv / 100; }); }
function track(e) {
  const it = C && C.mids.get(e.transceiver.mid); if (!it) return; const p = it.p, st = new MediaStream([e.track]);
  if (it.k === 'mu') { p.mue = p.mue || sound(); p.mue.muted = true; p.mue.srcObject = st; p.mue.play().catch(() => {}); try { if (p.mug) p.mug.disconnect(); p.mug = C.ac.createGain(); C.ac.createMediaStreamSource(st).connect(p.mug); p.mug.connect(C.ac.destination); vol(); } catch (x) { p.mue.muted = false; } return; }
  if (it.k === 'a') { p.au = p.au || sound(); p.au.srcObject = st; p.au.play().catch(() => status('Tap anywhere to hear the meeting')); p.an = meter(st); } else { p.vs = st; draw(); }
}
function levels() {
  const K = C; if (!K) return; const buf = new Uint8Array(256), l = a => { if (!a) return 0; a.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) * (v - 128); return Math.sqrt(s / buf.length); };
  if (K.local && K.mic && !K.an) K.an = meter(K.local); const set = (id, on) => { const t = K.el.querySelector('[data-u="' + id + '"]'); if (t) t.classList.toggle('talk', on); }; set('me', K.mic && l(K.an) > 6); K.peers.forEach((p, id) => set(id, p.mic && l(p.an) > 6));
}
function drop(id) { const p = C.peers.get(id); if (!p) return; C.peers.delete(id); [p.au, p.mue].forEach(a => { if (a) { a.srcObject = null; a.remove(); } }); try { p.mug && p.mug.disconnect(); } catch (e) {} const m = [p.aMid, p.vMid, p.muMid].filter(Boolean); if (m.length) line(() => shut(m)).catch(() => {}); }
function wanted() {
  const w = []; let n = [...C.peers.values()].filter(p => p.vGot).length; const max = innerWidth < 700 ? 6 : 12;
  C.peers.forEach(p => { [['a', p.a], ['mu', p.mu]].forEach(([k, t]) => { if (t && p[k + 'Got'] !== t) { p[k + 'Got'] = t; w.push({ p, k, sid: p.sid, name: t }); } }); if (p.v && p.cam && p.vGot !== p.v && n < max) { p.vGot = p.v; n++; w.push({ p, k: 'v', sid: p.sid, name: p.v }); } });
  if (w.length) line(() => pull(w)).catch(() => { w.forEach(i => { i.p[i.k + 'Got'] = ''; }); });
}
function people(L) {
  const seen = new Set(); L.forEach(x => { seen.add(x.id); let p = C.peers.get(x.id); if (p && p.sid !== x.sid) { drop(x.id); p = null; } if (!p) { p = { id: x.id, sid: x.sid, j: Date.now() }; C.peers.set(x.id, p); if (C.ready) ping(x.name + ' joined'); } Object.assign(p, { name: x.name, a: x.a, v: x.v, mu: x.mu, mic: x.mic, cam: x.cam, hand: x.hand }); });
  [...C.peers.keys()].forEach(id => { if (!seen.has(id)) drop(id); }); C.ready = true; wanted(); draw();
}
function chat(L) { const n = L.filter(m => !m.me && !C.seen.has(m.i)); L.forEach(m => C.seen.add(m.i)); if (C.chatOk && n.length && !C.open) { C.unread += n.length; const m = n[n.length - 1]; ping(m.n + ': ' + m.m.slice(0, 60)); } C.chatOk = true; C.msgs = L; msgs(); }
function msgs() { const b = $('.cl'); if (!b) return; const k = C.msgs.map(m => m.i).join(); if (k === C.mk) return; const near = !C.mk || b.scrollHeight - b.scrollTop - b.clientHeight < 90; C.mk = k; b.innerHTML = C.msgs.length ? C.msgs.map(m => '<div' + (m.me ? ' class="me"' : '') + '><b>' + esc(m.me ? 'You' : m.n) + '</b>' + esc(m.m) + '</div>').join('') : '<p>No messages yet. Say hello.</p>'; if (near) b.scrollTop = 1e6; }
function took(j, K) {
  if (C !== K) return j; if (j.off) { leave(true); X.ended(); return j; } if (j.error === 'pass') { leave(true); X.recheck(); return j; } if (!j.people) return j; K.bad = 0; if (K.lost) { K.lost = 0; status(''); }
  if (j.gone && !K.re) { K.re = 1; setTimeout(() => C === K && redo(), 400); return j; }
  K.mv = j.mv; vol(); if (j.me) { if (K.mm === undefined) K.mm = j.me.mm; else if (j.me.mm !== K.mm) { K.mm = j.me.mm; if (K.mic) { mic(false); ping('A leader muted you.'); } } if (K.hand && !j.me.hand && Date.now() - K.handAt > 9000) K.hand = false; }
  people(j.people); chat(j.chat); return j;
}
async function sync(b) { const K = C; if (!K) return {}; const beat = !K.beat || Date.now() - K.beat > 40000; if (beat || (b && b.set)) K.beat = Date.now(); return took(await call({ op: 'sync', ...(beat ? { beat: 1 } : {}), ...(b || {}) }), K); }
const tell = set => sync({ set }).catch(() => { if (C) C.beat = 0; });
function loop(K) { clearTimeout(K.t); K.t = setTimeout(async () => { if (C !== K) return; try { await sync(); } catch (e) { if (C === K && ++K.bad > 1) { K.lost = 1; status('Weak connection. Trying again…'); } } if (C === K) loop(K); }, 5000 + Math.random() * 600); }
function mic(on) { if (!C) return; if (!C.local) return ping('The microphone is not allowed. Allow it in your browser, then join again.', 5000); C.mic = on === undefined ? !C.mic : on; C.local.getAudioTracks().forEach(t => t.enabled = C.mic); draw(); tell({ mic: C.mic }); }
const camOn = () => navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 20, max: 24 }, facingMode: C.front ? 'user' : 'environment' } });
async function cam() {
  const K = C; if (!K || K.busy) return; K.busy = true;
  try {
    if (K.cam) { K.cam = false; if (K.vtr) await K.vtr.sender.replaceTrack(null); K.cs.getTracks().forEach(t => t.stop()); K.cs = null; tell({ cam: false }); }
    else { K.cs = await camOn(); if (C !== K) return K.cs.getTracks().forEach(t => t.stop()); const t = K.cs.getVideoTracks()[0]; if (K.vtr) await K.vtr.sender.replaceTrack(t); else { K.vn = rnd('v'); K.vtr = await line(() => push(t, K.vn)); try { const s = K.vtr.sender.getParameters(); s.encodings = s.encodings && s.encodings.length ? s.encodings : [{}]; s.encodings[0].maxBitrate = 380000; await K.vtr.sender.setParameters(s); } catch (e) {} } K.cam = true; tell({ cam: true, v: K.vn }); }
  } catch (e) { K.cam = false; if (K.cs) K.cs.getTracks().forEach(t => t.stop()); ping('Could not start the camera. Allow it in your browser and try again.', 4500); } K.busy = false; draw();
}
async function flip() { const K = C; if (!K || !K.cam) return; K.front = !K.front; try { K.cs.getTracks().forEach(t => t.stop()); K.cs = await camOn(); await K.vtr.sender.replaceTrack(K.cs.getVideoTracks()[0]); K.sig = ''; draw(); } catch (e) { ping('Could not switch the camera.'); } }
const tile = (id, n, o) => '<div class="gr-t" data-u="' + esc(id) + '">' + (o.video ? '<video autoplay playsinline muted' + (o.me && C.front ? ' class="mi"' : '') + '></video>' : '<span class="gr-a">' + esc(nm(n)) + '</span>') + '<span class="gr-n">' + (o.hand ? '✋ ' : '') + '<span>' + esc(o.me ? 'You' : n) + '</span>' + (o.mic ? '' : RI.micoff) + '</span></div>';
function draw() {
  if (!C) return; const g = $('.gr-g'), ps = [...C.peers.values()].sort((a, b) => (b.cam && b.vs ? 1 : 0) - (a.cam && a.vs ? 1 : 0) || (b.hand ? 1 : 0) - (a.hand ? 1 : 0) || a.j - b.j), wide = innerWidth >= 700, cap = wide ? 15 : 7, show = ps.slice(0, cap), more = ps.length - show.length, n = show.length + 1 + (more ? 1 : 0), cols = wide ? (n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4) : n <= 2 ? 1 : 2;
  const sig = JSON.stringify([cols, C.cam, C.mic, C.hand, C.front, more, show.map(p => [p.id, p.name, !!(p.cam && p.vs), p.mic, p.hand])]);
  if (sig !== C.sig) { C.sig = sig; g.style.setProperty('--c', cols); g.classList.toggle('one', n <= 2); g.innerHTML = show.map(p => tile(p.id, p.name, { video: p.cam && p.vs, mic: p.mic, hand: p.hand })).join('') + tile('me', X.name() || 'You', { me: 1, video: C.cam, mic: C.mic, hand: C.hand }) + (more ? '<div class="gr-t"><span class="gr-a">+' + more + '</span><span class="gr-n">' + more + ' more</span></div>' : ''); show.forEach(p => { const v = g.querySelector('[data-u="' + p.id + '"] video'); if (v && p.vs) v.srcObject = p.vs; }); const v = g.querySelector('[data-u="me"] video'); if (v && C.cs) v.srcObject = C.cs; }
  const t = C.peers.size + 1; $('header small').textContent = t === 1 ? 'Only you so far' : t + ' people in the meeting';
  const f = (id, i, l, c) => '<button class="gr-b ' + (c || '') + '" data-b="' + id + '" aria-label="' + l + '">' + i + '<span>' + l + '</span>' + (id === 'chat' && C.unread ? '<i>' + Math.min(C.unread, 99) + '</i>' : '') + '</button>', h = (C.talk ? f('mic', C.mic ? RI.mic : RI.micoff, C.mic ? 'Mute' : 'Unmute', C.mic ? '' : 'off') + f('cam', C.cam ? RI.cam : RI.camoff, 'Camera', C.cam ? '' : 'off') + (C.cam && innerWidth < 900 ? f('flip', RI.flip, 'Switch') : '') : '') + f('hand', RI.hand, C.hand ? 'Lower' : 'Hand', C.hand ? 'hi' : '') + f('chat', RI.chat, 'Chat', C.open ? 'hi' : '') + f('end', RI.end, 'Leave', 'red');
  if (h !== C.fh) { C.fh = h; $('.gr-f').innerHTML = h; }
}
function panel(on) { C.open = on; if (on) C.unread = 0; $('.gr-c').classList.toggle('on', on); C.el.classList.toggle('side', on); draw(); if (on) { $('.cl').scrollTop = 1e6; if (innerWidth > 700) $('.cf input').focus(); } }
function build(title) {
  if (!document.getElementById('grcss')) { const s = document.createElement('style'); s.id = 'grcss'; s.textContent = CSS; document.head.appendChild(s); } const d = document.createElement('div'); d.className = 'gr'; C.el = d;
  d.innerHTML = '<header><b>' + esc(title) + '</b><small>Connecting…</small></header><div class="gr-s" role="status"></div><div class="gr-g"></div><div class="gr-f"></div><div class="gr-p" role="status"></div><div class="gr-au" hidden></div><section class="gr-c"><div>Meeting chat<button class="gr-x">Close</button></div><div class="cl" aria-live="polite"></div><form class="cf"><input maxlength="500" placeholder="Write a message" aria-label="Your message" autocomplete="off" enterkeyhint="send"><button>Send</button></form><p class="ce" role="alert"></p></section>';
  document.body.appendChild(d); document.body.style.overflow = 'hidden';
  d.addEventListener('click', e => { if (!C) return; try { C.ac && C.ac.resume(); } catch (x) {} C.peers.forEach(p => p.au && p.au.paused && p.au.play().catch(() => {})); if ($('.gr-s').textContent.startsWith('Tap')) status(''); const b = e.target.closest('[data-b]'); if (b) ({ mic: () => mic(), cam, flip, hand: () => { C.hand = !C.hand; C.handAt = Date.now(); draw(); tell({ hand: C.hand }); }, chat: () => panel(!C.open), end: () => { leave(); X.left(); } })[b.dataset.b](); });
  $('.gr-x').onclick = () => panel(false);
  $('.cf').onsubmit = async e => { e.preventDefault(); const i = $('.cf input'), b = $('.cf button'), er = $('.ce'), t = i.value.trim(); if (!t || b.disabled) return; b.disabled = true; er.textContent = ''; try { const j = await sync({ say: t }); if (!C) return; if (j.ok && !j.error) { i.value = ''; $('.cl').scrollTop = 1e6; } else er.textContent = { links: 'Links can\u2019t be sent here.', slow: 'Wait a few seconds, then send again.' }[j.error] || 'Could not send it. Please try again.'; } catch (x) { er.textContent = 'Could not connect. Check your internet and try again.'; } b.disabled = false; };
}
async function join(x, talk) {
  if (C) return; X = x; const K = C = { peers: new Map(), mids: new Map(), chain: Promise.resolve(), mic: false, cam: false, hand: false, front: true, msgs: [], seen: new Set(), unread: 0, mv: 40, bad: 0, talk }; try { K.ac = new (window.AudioContext || window.webkitAudioContext)(); K.ac.resume(); } catch (e) {} build(X.title()); draw(); $('header small').textContent = 'Connecting…';
  if (talk) try { K.local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); K.local.getAudioTracks().forEach(t => t.enabled = false); } catch (e) { K.local = null; }
  if (C !== K) return K.local && K.local.getTracks().forEach(t => t.stop());
  let j; try { j = await call({ op: 'join' }); } catch (e) { j = {}; } if (C !== K) return;
  if (!j.ok || j.off) { leave(true); return j.off ? X.recheck() : j.error === 'pass' ? X.recheck() : X.left('Could not connect. Check your internet and try again.'); }
  K.tok = j.tok; K.talk = !!j.talk; const pc = K.pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }], bundlePolicy: 'max-bundle' }); pc.ontrack = track;
  pc.onconnectionstatechange = () => { if (C !== K) return; const s = pc.connectionState; if (s === 'connected') status(''); if (s === 'disconnected') status('Weak connection…'); if (s === 'failed') { status('Connection lost. Joining again…'); setTimeout(() => C === K && redo(), 1500); } };
  K.beat = Date.now(); try { if (K.local && K.talk) { const an = rnd('a'); await line(() => push(K.local.getAudioTracks()[0], an)); await sync({ set: { a: an } }); } else await sync(); } catch (e) { if (C !== K) return; leave(); return X.left('Could not connect. Check your internet and try again.'); }
  if (C !== K) return; loop(K); K.lv = setInterval(levels, 180); try { K.wake = await navigator.wakeLock.request('screen'); } catch (e) {}
  if (C === K) ping(!K.talk ? 'You are in. You can listen, raise a hand and use the chat.' : K.local ? 'You are in, and muted. Tap Unmute to speak.' : 'You are in. To speak, allow the microphone in your browser, then join again.', 5000);
}
function leave(quiet) {
  const K = C; if (!K) return; if (!quiet) X.api('room', { op: 'leave', pass: X.pass(), dev: X.dev }).catch(() => {}); C = null; clearTimeout(K.t); clearInterval(K.lv);
  try { K.pc && K.pc.close(); } catch (e) {} [K.local, K.cs].forEach(s => s && s.getTracks().forEach(t => t.stop())); try { K.wake && K.wake.release(); } catch (e) {} try { K.ac && K.ac.close(); } catch (e) {} K.el.remove(); document.body.style.overflow = '';
}
function redo() { const x = X, t = C && C.talk; leave(true); join(x, t); }
addEventListener('pagehide', () => { if (C) try { navigator.sendBeacon(X.W + '/tv/ev/room', JSON.stringify({ id: X.id, op: 'leave', pass: X.pass(), dev: X.dev })); } catch (e) {} });
addEventListener('pageshow', e => { if (e.persisted && C) redo(); }); addEventListener('resize', () => C && draw());
document.addEventListener('visibilitychange', () => { if (C && !document.hidden) { sync().catch(() => {}); if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { if (C) C.wake = w; }, () => {}); } });
window.CWROOM = { join, leave: () => leave(true), on: () => !!C };
})();
