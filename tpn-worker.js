// The PriestNation reminder server (Cloudflare Worker).
// - Every 5 minutes: sends queued phone alerts and partner reminder emails from the "outbox".
// - POST /push: instant alerts (expense requests, decisions, messages, calls; calls keep ringing until answered).
// - POST /ice: connection details for in-app calls.
// - POST /formsent: alerts the team when someone sends or updates an online form.
// - POST /formlink: emails a person the private link to update the form they sent.
// Secrets (Settings > Variables and Secrets): SERVICE_ACCOUNT (Firebase JSON key), MAILER_URL, MAILER_SECRET, FIREBASE_API_KEY.
// Optional, for calls on strict networks: TURN_KEY_ID, TURN_KEY_TOKEN (Cloudflare Realtime TURN key).
// CW Studios (the church TV): PT_URL (the PeerTube address, e.g. https://studio.example.org), PT_USER and PT_PASS (its admin account).
// - POST /tv/play: checks the viewer may watch, then gives a short-lived private link to the video.
// - POST /tv/live: which live services are on air now.
// - POST /tv/pt: (media team) the videos on PeerTube, ready to publish.
// - POST /tv/pin: (staff) set a new PIN for a viewer who forgot theirs.
const OWNER = 'thepriestnation.inc@gmail.com';
const KINDS = {
  reminder: { title: 'TPN reminder', body: () => 'You have a reminder. Open the app to see it.', url: '#tasks' },
  event:    { title: 'TPN reminder', body: () => 'A service or meeting starts soon. Open the app to see it.', url: '#services' },
  expreq:   { title: 'TPN Treasury', body: () => 'A new expense request is waiting for a decision.', url: '#requests' },
  expwait:  { title: '⏳ Expense request still waiting', body: n => `"${n || 'An expense request'}" is still waiting for your decision.`, url: '#requests' },
  expdec:   { title: 'TPN', body: () => 'Treasury has decided on an expense request.', url: '#services' },
  chat:     { title: 'TPN', body: n => `New message from ${n || 'a team member'}`, url: '#messages' },
  call:     { title: '📞 Incoming call', body: n => `${n || 'Someone'} is calling you. Tap to answer.`, url: '#messages' },
  missed:   { title: 'Missed call', body: n => `Missed call from ${n || 'a team member'}`, url: '#messages' },
  test:     { title: 'TPN', body: () => 'Alerts are working on this device.', url: '#dashboard' },
  form:     { title: '📝 New membership form', body: () => 'Someone has just filled in the membership form. Tap to check it.', url: '#members' },
  formupd:  { title: '📝 Membership form updated', body: () => 'Someone has just updated their membership form. Tap to check the changes.', url: '#members' },
  pform:    { title: '📝 New partnership form', body: () => 'Someone has just filled in the partnership form. Tap to check it.', url: '#partners' },
  pformupd: { title: '📝 Partnership form updated', body: () => 'A partner has just updated their partnership form. Tap to check the changes.', url: '#partners' },
  birthday: { title: '🎂 Birthday today', body: n => `Today is ${n || 'a member'}'s birthday. Remember to wish them well.`, url: '#dashboard' },
  birthdaysoon: { title: '🎂 Birthday tomorrow', body: n => `${n || 'A member'}'s birthday is tomorrow.`, url: '#dashboard' },
  money:    { title: '💰 Money received', body: n => `${n || 'A team member'} has recorded money received.`, url: '#money' },
  cwgift:   { title: '💰 Money from CW Studios', body: n => n || 'A gift was sent from CW Studios.', url: '#cwgifts' },
};
// which on/off switch in "Alerts & sounds" each alert belongs to
const GROUP = { chat: 'msg', call: 'call', missed: 'call', form: 'form', formupd: 'form', pform: 'form', pformupd: 'form', money: 'money', cwgift: 'money', birthday: 'remind', birthdaysoon: 'remind', reminder: 'remind', event: 'remind', expreq: 'exp', expwait: 'exp', expdec: 'exp' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type, range' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...cors } });

let tokenCache = null;
function b64url(buf) { const b = typeof buf === 'string' ? new TextEncoder().encode(buf) : new Uint8Array(buf); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function accessToken(env) {
  if (tokenCache && tokenCache.exp > Date.now() + 60000) return tokenCache.tok;
  const sa = JSON.parse(env.SERVICE_ACCOUNT), now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({ iss: sa.client_email, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/identitytoolkit' }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head + '.' + claim));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + claim + '.' + b64url(sig) });
  const j = await r.json(); if (!j.access_token) throw new Error('token: ' + JSON.stringify(j));
  tokenCache = { tok: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }; return j.access_token;
}
const project = env => JSON.parse(env.SERVICE_ACCOUNT).project_id;
const docsBase = env => `https://firestore.googleapis.com/v1/projects/${project(env)}/databases/(default)/documents`;
const val = v => v == null ? null : v.stringValue ?? v.timestampValue ?? v.booleanValue ?? (v.integerValue != null ? Number(v.integerValue) : v.doubleValue);
const fields = d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, val(v)]));
async function fs(env, path, opts = {}) { const tok = await accessToken(env); return fetch(docsBase(env) + path, { ...opts, headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json', ...(opts.headers || {}) } }); }
async function query(env, col, filters, limit = 300) {
  const where = filters.length === 1 ? { fieldFilter: filters[0] } : { compositeFilter: { op: 'AND', filters: filters.map(f => ({ fieldFilter: f })) } };
  const sq = { from: [{ collectionId: col }], limit }; if (filters.length) sq.where = where;
  const r = await fs(env, ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: sq }) });
  const rows = await r.json(); return (Array.isArray(rows) ? rows : []).filter(x => x.document).map(x => ({ name: x.document.name, id: x.document.name.split('/').pop(), ...fields(x.document) }));
}
const eq = (field, value) => ({ field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } });
async function exists(env, path) { const r = await fs(env, '/' + path); return r.status === 200; }
async function del(env, name) { const tok = await accessToken(env); return fetch('https://firestore.googleapis.com/v1/' + name, { method: 'DELETE', headers: { authorization: 'Bearer ' + tok } }); }
async function patch(env, name, obj) {
  const tok = await accessToken(env), mask = Object.keys(obj).map(k => 'updateMask.fieldPaths=' + k).join('&');
  const f = Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }]));
  return fetch('https://firestore.googleapis.com/v1/' + name + '?' + mask, { method: 'PATCH', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify({ fields: f }) });
}
async function tokensFor(env, app, to) { const filters = [eq('app', app)]; if (to && to !== 'all') filters.push(eq('email', to)); return query(env, 'pushTokens', filters, 200); }
async function sendTo(env, toks, kind, name, skip) {
  const k = KINDS[kind] || KINDS.test, tok = await accessToken(env); let sent = 0;
  for (const t of toks) {
    if (skip && t.email === skip) continue;
    if (GROUP[kind] && String(t.mute || '').split(',').includes(GROUP[kind])) continue;
    // a call and its "missed call" share one alert, so the missed note replaces the ringing one
    const tag = (kind === 'call' || kind === 'missed') ? 'call' : kind + Date.now();
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${project(env)}/messages:send`, { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' },
      body: JSON.stringify({ message: { token: t.id, data: { title: k.title, body: k.body(String(name || '').slice(0, 40)), url: k.url, tag, kind, app: t.app || '' },
        webpush: { headers: { Urgency: 'high', TTL: kind === 'call' ? '30' : '86400' } } } }) });
    if (r.ok) sent++; else if (r.status === 404 || r.status === 400) await del(env, t.name);
  }
  return sent;
}
async function pushTo(env, app, to, kind, name, skip) { return sendTo(env, await tokensFor(env, app, to), kind, name, skip); }
// the shared room: someone using both apps is alerted once, on the app the call or message did NOT come from
async function jointTokens(env, origin) {
  const [a, t] = await Promise.all([tokensFor(env, 'admin', 'all'), tokensFor(env, 'treasury', 'all')]);
  const other = origin === 'admin' ? t : a, mine = origin === 'admin' ? a : t, inOther = new Set(other.map(x => x.email));
  return other.concat(mine.filter(x => !inOther.has(x.email)));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// keep ringing: repeat the call alert every 7 seconds while nobody has answered (up to about 30 seconds)
async function keepRinging(env, toks, name, skip, callId) {
  for (let i = 0; i < 4; i++) {
    await sleep(7000);
    try { const r = await fs(env, '/calls/' + encodeURIComponent(callId)); if (r.status !== 200) return; if (fields(await r.json()).status !== 'ringing') return; } catch (e) { return; }
    await sendTo(env, toks, 'call', name, skip);
  }
}
async function mail(env, to, subject, body) {
  const r = await fetch(env.MAILER_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: env.MAILER_SECRET, to, subject, body, fromName: 'The PriestNation' }), redirect: 'follow' });
  const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) {} if (!j.ok) throw new Error('mailer: ' + t.slice(0, 200)); return true;
}
const PARKED = new Date('2999-01-01T00:00:00Z');
async function runOutbox(env) {
  // only jobs that are due are read (cheap even when hundreds of announcement emails wait for later days);
  // the free Cloudflare plan allows about 50 outside calls per run and each job needs two, so at most 20 go per run (every 5 minutes)
  const now = Date.now(); let done = 0, quotaHit = false;
  const r = await fs(env, ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'outbox' }],
    where: { fieldFilter: { field: { fieldPath: 'sendAt' }, op: 'LESS_THAN_OR_EQUAL', value: { timestampValue: new Date(now).toISOString() } } },
    orderBy: [{ field: { fieldPath: 'sendAt' }, direction: 'ASCENDING' }], limit: 20 } }) });
  const rows = await r.json(), due = (Array.isArray(rows) ? rows : []).filter(x => x.document).map(x => ({ name: x.document.name, ...fields(x.document) }));
  for (const j of due) {
    // finished jobs are parked far in the future so they are never read again
    if (j.status !== 'pending') { await patch(env, j.name, { sendAt: PARKED }); continue; }
    if (quotaHit && j.channel === 'email') { await patch(env, j.name, { sendAt: new Date(now + 6 * 3600e3) }); continue; }
    try {
      if (j.channel === 'email') { if (!/^\S+@\S+\.\S+$/.test(j.to || '')) throw new Error('bad address'); await mail(env, j.to, j.subject || 'Reminder', j.body || ''); }
      else await pushTo(env, j.app || 'admin', j.to || 'all', j.kind || 'reminder', j.toName || '');
      // keep a stripped record so the same reminder is never sent twice
      await patch(env, j.name, { status: 'sent', to: '', body: '', subject: '', toName: '', sentAt: new Date().toISOString(), sendAt: PARKED }); done++;
    } catch (e) {
      const msg = String(e.message || e);
      // Gmail's daily limit reached: try again in 6 hours instead of giving up
      if (j.channel === 'email' && /too many times|quota|limit/i.test(msg)) { quotaHit = true; await patch(env, j.name, { sendAt: new Date(now + 6 * 3600e3) }); continue; }
      await patch(env, j.name, { status: 'failed', error: msg.slice(0, 200), sendAt: PARKED });
    }
  }
  return done;
}
async function whoIs(env, idToken) {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + env.FIREBASE_API_KEY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken }) });
  const j = await r.json(), u = j.users && j.users[0]; if (!u || !u.emailVerified || !u.email) return null; return u.email.toLowerCase();
}
async function member(env, app, email) { if (email === OWNER) return true; return exists(env, (app === 'treasury' ? 'treasurers/' : 'admins/') + encodeURIComponent(email)); }
// ================= CW Studios (the church TV) =================
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
// like getDoc, but also reads lists and maps (used for a video's extra download copies)
const valDeep = v => v == null ? null : v.arrayValue ? (v.arrayValue.values || []).map(valDeep) : v.mapValue ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, valDeep(x)])) : val(v);
async function getDocDeep(env, path) { const r = await fs(env, '/' + path); if (r.status !== 200) return null; const d = await r.json(); return { name: d.name, ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, valDeep(v)])) }; }
async function getDoc(env, path) { const r = await fs(env, '/' + path); if (r.status !== 200) return null; const d = await r.json(); return { name: d.name, ...fields(d) }; }
// who is asking: viewers have no verified email, so they are known by their user id
async function tvWho(env, idToken) {
  if (!idToken) return null;
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + env.FIREBASE_API_KEY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken }) });
  const j = await r.json(), u = j.users && j.users[0]; if (!u) return null;
  return { uid: u.localId, email: (u.email || '').toLowerCase(), verified: !!u.emailVerified };
}
async function tvStaff(env, who) { if (!who || !who.verified || !who.email) return false; if (who.email === OWNER) return true; return exists(env, 'tv_staff/' + encodeURIComponent(who.email)); }
// may this person watch this category?
async function tvMay(env, who, cat, staff) {
  if (staff) return true;
  const u = await getDoc(env, 'tv_users/' + who.uid);
  if (u && u.st === 'blocked') return false;
  const lvl = (cat && cat.lvl) || 'member';
  if (lvl === 'open') return true;
  if (!u || u.st !== 'ok') return false;
  if (lvl === 'member') return true;
  const [g, k] = await Promise.all([getDoc(env, 'tv_grants/' + who.uid + '_' + cat.id), getDoc(env, 'tv_catKeys/' + cat.id)]);
  return !!(g && k && k.kh && await hex(String(g.k || '')) === k.kh);
}
// PeerTube: sign in once with the admin account and keep the pass for a day
let ptAuth = null, ptBusy = null;
// one sign-in at a time, shared by requests that arrive together
function ptLogin(env) { if (!ptBusy) ptBusy = ptLoginNow(env).finally(() => { ptBusy = null; }); return ptBusy; }
async function ptLoginNow(env) {
  const base = env.PT_URL.replace(/\/+$/, '');
  const c = await (await fetch(base + '/api/v1/oauth-clients/local')).json();
  const body = new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret, grant_type: 'password', username: env.PT_USER, password: env.PT_PASS });
  const j = await (await fetch(base + '/api/v1/users/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body })).json();
  if (!j.access_token) throw new Error('PeerTube sign-in failed: ' + JSON.stringify(j).slice(0, 150));
  ptAuth = { tok: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 - 120000 }; return ptAuth.tok;
}
async function pt(env, path, opts = {}) {
  if (!env.PT_URL) throw new Error('PeerTube is not set up yet');
  const base = env.PT_URL.replace(/\/+$/, '');
  for (let i = 0; i < 2; i++) {
    const tok = (ptAuth && ptAuth.exp > Date.now()) ? ptAuth.tok : await ptLogin(env);
    const r = await fetch(base + path, { ...opts, headers: { authorization: 'Bearer ' + tok, ...(opts.headers || {}) } });
    if (r.status === 401 && i === 0) { if (ptAuth && ptAuth.tok === tok) ptAuth = null; continue; }
    if (!r.ok) throw new Error('PeerTube ' + r.status);
    return r.json();
  }
}

/* ---------- live straight from CW Studio (no outside video service) ----------
   CW Studio tells us its tunnel address and whether the service is live (POST /tv/live-in, with the live key).
   Viewers get a signed address on this worker; we fetch the pieces through the tunnel and Cloudflare keeps
   copies, so the church computer uploads each piece about once, however many people watch. */
const liveDoc = env => `projects/${project(env)}/databases/(default)/documents/tv_private/livein`;
let liveState = null;
const isCut = p => !!(p && (p.cut === true || p.cut === 'true'));
async function cwLive(env) {
  if (liveState && liveState.read > Date.now() - 2000) return liveState; // the media team's "cut" works within about 2 seconds
  const [d, p] = await Promise.all([getDoc(env, 'tv_private/livein'), getDoc(env, 'tv_settings/live')]);
  const at = d && d.at ? Date.parse(d.at) : 0, cut = isCut(p);
  liveState = { read: Date.now(), url: (d && d.url) || '', cut, on: !cut && !!(d && Number(d.on) === 1 && at > Date.now() - 70000 && d.url), picture: (d && d.picture) || '' };
  return liveState;
}
const sameKey = (a, b) => { a = String(a || ''); b = String(b || ''); if (!a || a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };
async function liveIn(req, env) {
  if (!env.CW_LIVE_KEY) return json({ ok: false, error: 'the live key is not set in the worker' }, 503);
  let b; try { b = await req.json(); } catch (e) { return json({ ok: false }, 400); }
  if (!sameKey(b.key, env.CW_LIVE_KEY)) return json({ ok: false, error: 'wrong live key' }, 403);
  const url = String(b.url || '').replace(/\/+$/, '');
  if (url && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url)) return json({ ok: false, error: 'bad address' }, 400);
  const on = b.on && url ? 1 : 0;
  const before = await getDoc(env, 'tv_private/livein'), was = before ? Number(before.on) === 1 : false;
  await patch(env, liveDoc(env), { url, on, at: new Date(), picture: String(b.picture || '').slice(0, 20) });
  if (on !== (was ? 1 : 0)) { // phones listen to this record, so they start and stop at once
    const pub = `projects/${project(env)}/databases/(default)/documents/tv_settings/live`;
    const p = await getDoc(env, 'tv_settings/live');
    await patch(env, pub, { on, onAt: new Date() });
    // a new service after a cut: live is allowed again by itself
    if (on && isCut(p)) await fetch('https://firestore.googleapis.com/v1/' + pub + '?updateMask.fieldPaths=cut', { method: 'PATCH', headers: { authorization: 'Bearer ' + await accessToken(env), 'content-type': 'application/json' }, body: JSON.stringify({ fields: { cut: { booleanValue: false } } }) });
  }
  liveState = null; return json({ ok: true, on: !!on });
}
async function hmacHex(env, msg) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('cw-hls:' + env.CW_LIVE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
async function hlsToken(env) { const exp = Math.floor(Date.now() / 1000) + 8 * 3600; return exp + '.' + await hmacHex(env, String(exp)); }
async function hlsOk(env, tok) { const [exp, sig] = String(tok).split('.'); return Number(exp) > Date.now() / 1000 && sig && sameKey(sig, await hmacHex(env, exp)); }
async function liveHls(req, env, ctx, url) {
  const m = url.pathname.match(/^\/tv\/hls\/([0-9]+\.[0-9a-f]{32})\/(master\.m3u8|(?:orig|480|360)\/(?:index\.m3u8|s\d{5}\.ts))$/);
  const H = { 'access-control-allow-origin': '*' };
  if (!m || !env.CW_LIVE_KEY || !(await hlsOk(env, m[1]))) return new Response('not allowed', { status: 403, headers: H });
  const st = await cwLive(env); if (!st.url || st.cut) return new Response(st.cut ? 'cut' : 'not live', { status: st.cut ? 410 : 404, headers: { ...H, 'cache-control': 'no-store' } });
  const piece = m[2], list = piece.endsWith('.m3u8');
  const key = new Request('https://cw-live.cache/' + encodeURIComponent(st.url) + '/' + piece), cache = caches.default;
  let r = await cache.match(key);
  if (!r) {
    const up = await fetch(st.url + '/' + piece, { cf: { cacheTtl: 0 } });
    if (!up.ok) return new Response('not yet', { status: up.status === 404 ? 404 : 502, headers: { ...H, 'cache-control': 'no-store' } });
    r = new Response(up.body, { headers: { 'content-type': list ? 'application/vnd.apple.mpegurl' : 'video/mp2t', 'cache-control': list ? 'public, max-age=1' : 'public, max-age=300' } });
    ctx.waitUntil(cache.put(key, r.clone()));
  }
  const out = new Response(r.body, r); out.headers.set('access-control-allow-origin', '*'); out.headers.set('cache-control', list ? 'no-cache' : 'public, max-age=300');
  return out;
}
const addQ = (u, q) => u + (u.includes('?') ? '&' : '?') + q;
async function tvPlay(env, who, id, origin) {
  const v = await getDoc(env, 'tv_videos/' + id); if (!v) return { ok: false, error: 'not found' };
  const staff = await tvStaff(env, who);
  if (v.st !== 'pub' && !staff) return { ok: false, error: 'not found' };
  const cat = await getDoc(env, 'tv_cats/' + v.c); if (cat) cat.id = v.c;
  if (!(await tvMay(env, who, cat, staff))) return { ok: false, error: 'locked', lvl: (cat && cat.lvl) || 'member' };
  if (v.src === 'cw') { // live straight from CW Studio
    const st = await cwLive(env);
    return { ok: true, live: true, state: st.on ? 1 : 0, dur: 0, downloads: [], picture: st.picture, hls: env.CW_LIVE_KEY ? origin + '/tv/hls/' + await hlsToken(env) + '/master.m3u8' : '' };
  }
  if (v.src === 'store') { // a file uploaded from CW Host
    const u = await fileUrl(env, origin, v.store, v.key);
    const downloads = [];
    if (v.dl) {
      downloads.push({ label: 'Original quality', size: v.size || 0, url: u + '?dl=' + encodeURIComponent(String(v.t || 'video')) });
      const full = await getDocDeep(env, 'tv_videos/' + id); // extra copies the media team added (smaller qualities, audio only)
      for (const a of (full && Array.isArray(full.alt) ? full.alt : [])) { if (!a || !a.key || !a.store) continue; const au = await fileUrl(env, origin, a.store, a.key); downloads.push({ label: String(a.l || 'Copy'), audio: /audio/i.test(String(a.l || '')), size: Number(a.size) || 0, url: au + '?dl=' + encodeURIComponent(String(v.t || 'video') + ' ' + String(a.l || '')) }); }
    }
    return { ok: true, live: false, state: 1, dur: v.dur || 0, loop: v.lk ? await fileUrl(env, origin, v.lst || v.store, v.lk) : '', mp4: [{ label: 'Original', url: u }], downloads };
  }
  if (!env.PT_URL) return { ok: false, error: 'no video server' };
  const base = env.PT_URL.replace(/\/+$/, '');
  const [d, t] = await Promise.all([pt(env, '/api/v1/videos/' + encodeURIComponent(v.pt)), pt(env, '/api/v1/videos/' + encodeURIComponent(v.pt) + '/token', { method: 'POST' })]);
  const T = encodeURIComponent((t.files || {}).token || ''), sp = (d.streamingPlaylists || [])[0];
  const out = { ok: true, live: !!d.isLive, state: (d.state || {}).id || 0, dur: d.duration || 0, downloads: [] };
  if (sp && sp.playlistUrl) out.hls = addQ(sp.playlistUrl, 'videoFileToken=' + T + '&reinjectVideoFileToken=true');
  const web = (d.files || []).filter(f => f.fileUrl).sort((a, b) => (b.resolution || {}).id - (a.resolution || {}).id);
  if (!out.hls && web.length) out.mp4 = web.map(f => ({ label: (f.resolution || {}).label || '', url: addQ(f.fileUrl, 'videoFileToken=' + T) }));
  if (v.dl && !d.isLive) {
    const files = sp ? sp.files || [] : [], audio = files.find(f => f.hasVideo === false || (f.resolution || {}).id === 0);
    const vids = files.filter(f => f !== audio).sort((a, b) => (b.resolution || {}).id - (a.resolution || {}).id);
    for (const f of vids) out.downloads.push({ label: (f.resolution || {}).label || 'Video', size: f.size || 0,
      url: audio ? base + '/download/videos/generate/' + d.uuid + '?videoFileIds=' + f.id + '&videoFileIds=' + audio.id + '&videoFileToken=' + T : addQ(f.fileDownloadUrl, 'videoFileToken=' + T) });
    if (!vids.length) for (const f of web) out.downloads.push({ label: (f.resolution || {}).label || 'Video', size: f.size || 0, url: addQ(f.fileDownloadUrl, 'videoFileToken=' + T) });
    if (audio) out.downloads.push({ label: 'Audio only', audio: true, size: audio.size || 0, url: base + '/download/videos/generate/' + d.uuid + '?videoFileIds=' + audio.id + '&videoFileToken=' + T });
  }
  return out;
}
const liveCache = {};
async function tvLive(env, ids) {
  const states = {};
  for (const id of ids.slice(0, 10)) {
    const v = await getDoc(env, 'tv_videos/' + id); if (!v || v.st !== 'pub') continue;
    if (v.src === 'cw') { states[id] = (await cwLive(env)).on; continue; }
    if (!v.pt) continue;
    const c = liveCache[v.pt];
    if (c && c.at > Date.now() - 15000) { states[id] = c.on; continue; }
    try { const d = await pt(env, '/api/v1/videos/' + encodeURIComponent(v.pt)); const on = !!d.isLive && (d.state || {}).id === 1; liveCache[v.pt] = { on, at: Date.now() }; states[id] = on; } catch (e) { states[id] = false; }
  }
  return states;
}
async function tvList(env, start) {
  const base = env.PT_URL.replace(/\/+$/, '');
  const q = 'isLocal=true&include=1&privacyOneOf=1&privacyOneOf=2&privacyOneOf=3&privacyOneOf=4&privacyOneOf=5&sort=-publishedAt&count=50&start=' + (Number(start) || 0);
  const j = await pt(env, '/api/v1/videos?' + q);
  return { total: j.total || 0, base, data: (j.data || []).map(x => ({ uuid: x.uuid, name: x.name, dur: x.duration || 0, live: !!x.isLive, state: (x.state || {}).id || 0,
    th: x.thumbnailPath ? base + x.thumbnailPath : '', at: x.originallyPublishedAt || x.publishedAt || x.createdAt || '', desc: x.truncatedDescription || '', privacy: (x.privacy || {}).id || 0 })) };
}
async function tvSetPin(env, uid, pin) {
  const tok = await accessToken(env);
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project(env)}/accounts:update`, { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify({ localId: uid, password: pin }) });
  if (!r.ok) throw new Error('could not change the PIN (' + r.status + ')'); return true;
}

// ================= Video storage: free storage from several providers, filled one after another =================
// R2: the worker's VIDS bucket. Others (Backblaze B2, Oracle, Tigris…): S3-style, listed in the STORES variable, e.g.
// [{"id":"b2","endpoint":"https://s3.us-west-004.backblazeb2.com","region":"us-west-004","bucket":"cw-studios-videos","cap":9.5}]
// with secrets <ID>_KEY_ID and <ID>_KEY (e.g. B2_KEY_ID, B2_KEY). "cap" is in GB, kept below the free amount.
function stores(env) {
  let list = []; try { list = JSON.parse(env.STORES || '[]'); } catch (e) {}
  const out = [];
  if (env.VIDS) out.push({ id: 'r2', label: 'Cloudflare', cap: 9.5 });
  for (const x of list) if (x && x.id && x.id !== 'r2' && x.endpoint && x.bucket && env[x.id.toUpperCase() + '_KEY_ID'] && env[x.id.toUpperCase() + '_KEY']) out.push({ label: x.id, region: 'auto', cap: 9.5, ...x });
  return out;
}
const GB = 1024 ** 3;
const enc = s => new TextEncoder().encode(s);
const hx = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function hmacRaw(key, msg) { const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return crypto.subtle.sign('HMAC', k, enc(msg)); }
const sha = async d => hx(await crypto.subtle.digest('SHA-256', typeof d === 'string' ? enc(d) : d));
const awsQ = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
// a signed request to an S3-style store (path style)
async function s3(env, st, method, key, { query = {}, headers = {}, body = null } = {}) {
  const ep = new URL(st.endpoint), host = ep.host, region = st.region || 'auto';
  const path = '/' + st.bucket + '/' + key.split('/').map(awsQ).join('/');
  const qs = Object.keys(query).sort().map(k => awsQ(k) + '=' + awsQ(String(query[k]))).join('&');
  const now = new Date(), amz = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), day = amz.slice(0, 8);
  const h = { host, 'x-amz-date': amz, 'x-amz-content-sha256': 'UNSIGNED-PAYLOAD', ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)])) };
  const names = Object.keys(h).sort(), canon = [method, path, qs, names.map(n => n + ':' + h[n].trim()).join('\n') + '\n', names.join(';'), 'UNSIGNED-PAYLOAD'].join('\n');
  const scope = day + '/' + region + '/s3/aws4_request', toSign = ['AWS4-HMAC-SHA256', amz, scope, await sha(canon)].join('\n');
  let k = await hmacRaw('AWS4' + env[st.id.toUpperCase() + '_KEY'], day); for (const x of [region, 's3', 'aws4_request']) k = await hmacRaw(k, x);
  const sig = hx(await hmacRaw(k, toSign)); delete h.host;
  h.authorization = 'AWS4-HMAC-SHA256 Credential=' + env[st.id.toUpperCase() + '_KEY_ID'] + '/' + scope + ', SignedHeaders=' + names.join(';') + ', Signature=' + sig;
  return fetch(ep.origin + path + (qs ? '?' + qs : ''), { method, headers: h, body });
}
const usageDoc = env => `projects/${project(env)}/databases/(default)/documents/tv_private/storage`;
async function usage(env) { const d = await getDoc(env, 'tv_private/storage'); const u = {}; if (d) for (const [k, v] of Object.entries(d)) if (k !== 'name') u[k] = Number(v) || 0; return u; }
async function addUsage(env, id, bytes) { const u = await usage(env); await patch(env, usageDoc(env), { [id]: Math.max(0, (u[id] || 0) + bytes) }); }
async function signTok(env, obj) { const p = b64url(JSON.stringify(obj)); return p + '.' + await hmacHex(env, 'up:' + p); }
async function readTok(env, t) { const [p, sig] = String(t || '').split('.'); if (!p || !sig || !sameKey(sig, await hmacHex(env, 'up:' + p))) return null; const o = JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))); return o.exp > Date.now() / 1000 ? o : null; }
const storeOf = (env, id) => stores(env).find(x => x.id === id);
async function upStart(env, b) {
  const size = Number(b.size) || 0, kind = b.kind === 'jpg' ? 'jpg' : 'mp4';
  if (size <= 0 || size > 20 * GB) return { ok: false, error: 'bad size' };
  const u = await usage(env), st = stores(env).find(x => (u[x.id] || 0) + size <= x.cap * GB);
  if (!st) return { ok: false, error: 'full' };
  const key = 'v/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + (kind === 'jpg' ? '.jpg' : '.' + (String(b.ext || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'mp4'));
  const type = kind === 'jpg' ? 'image/jpeg' : String(b.type || 'video/mp4').slice(0, 60);
  let up;
  if (st.id === 'r2') up = (await env.VIDS.createMultipartUpload(key, { httpMetadata: { contentType: type } })).uploadId;
  else { const r = await s3(env, st, 'POST', key, { query: { uploads: '' }, headers: { 'content-type': type } }); const x = await r.text(); up = (x.match(/<UploadId>([^<]+)<\/UploadId>/) || [])[1]; if (!up) throw new Error('store said ' + r.status + ' ' + x.slice(0, 200)); }
  await addUsage(env, st.id, size); // keep the space while it uploads
  return { ok: true, store: st.id, key, part: 20 * 1024 * 1024, tok: await signTok(env, { s: st.id, k: key, u: up, n: size, exp: Math.floor(Date.now() / 1000) + 24 * 3600 }) };
}
async function upPart(req, env, url) {
  const o = await readTok(env, url.searchParams.get('t')), n = Number(url.searchParams.get('n'));
  if (!o || !(n >= 1 && n <= 10000)) return json({ ok: false, error: 'not allowed' }, 403);
  const st = storeOf(env, o.s); if (!st) return json({ ok: false }, 404);
  const body = await req.arrayBuffer();
  if (st.id === 'r2') { const p = await env.VIDS.resumeMultipartUpload(o.k, o.u).uploadPart(n, body); return json({ ok: true, etag: p.etag }); }
  const r = await s3(env, st, 'PUT', o.k, { query: { partNumber: n, uploadId: o.u }, headers: { 'content-length': body.byteLength }, body });
  if (!r.ok) return json({ ok: false, error: 'store said ' + r.status }, 502);
  return json({ ok: true, etag: (r.headers.get('etag') || '').replace(/"/g, '') });
}
async function upDone(env, b) {
  const o = await readTok(env, b.tok); if (!o) return { ok: false, error: 'not allowed' };
  const st = storeOf(env, o.s), parts = (Array.isArray(b.parts) ? b.parts : []).map(p => ({ partNumber: Number(p.n), etag: String(p.etag) })).sort((a, c) => a.partNumber - c.partNumber);
  if (b.abort) {
    if (st.id === 'r2') await env.VIDS.resumeMultipartUpload(o.k, o.u).abort().catch(() => {}); else await s3(env, st, 'DELETE', o.k, { query: { uploadId: o.u } });
    await addUsage(env, st.id, -o.n); return { ok: true };
  }
  if (st.id === 'r2') await env.VIDS.resumeMultipartUpload(o.k, o.u).complete(parts);
  else {
    const xml = '<CompleteMultipartUpload>' + parts.map(p => '<Part><PartNumber>' + p.partNumber + '</PartNumber><ETag>"' + p.etag + '"</ETag></Part>').join('') + '</CompleteMultipartUpload>';
    const r = await s3(env, st, 'POST', o.k, { query: { uploadId: o.u }, headers: { 'content-type': 'application/xml' }, body: xml }); const t = await r.text();
    if (!r.ok || /<Error>/.test(t)) throw new Error('store said ' + r.status + ' ' + t.slice(0, 200));
  }
  return { ok: true, store: o.s, key: o.k, size: o.n };
}
async function storeDel(env, store, key, size) {
  const st = storeOf(env, store); if (!st || !/^v\/[a-z0-9]+\.[a-z0-9]+$/.test(key)) return;
  if (st.id === 'r2') await env.VIDS.delete(key); else await s3(env, st, 'DELETE', key);
  if (size) await addUsage(env, st.id, -size);
}
async function fileUrl(env, origin, store, key) { const exp = Math.floor(Date.now() / 1000) + 8 * 3600; return origin + '/tv/f/' + exp + '.' + await hmacHex(env, 'f:' + exp + ':' + store + ':' + key) + '/' + store + '/' + key; }
// plays (and downloads) a stored file; thumbnails (.jpg) need no pass
async function serveFile(req, env, url) {
  const H = { 'access-control-allow-origin': '*' };
  let m = url.pathname.match(/^\/tv\/f\/(\d+)\.([0-9a-f]{32})\/([a-z0-9]+)\/(v\/[a-z0-9]+\.[a-z0-9]+)$/), store, key;
  if (m) { if (!(Number(m[1]) > Date.now() / 1000) || !sameKey(m[2], await hmacHex(env, 'f:' + m[1] + ':' + m[3] + ':' + m[4]))) return new Response('not allowed', { status: 403, headers: H }); store = m[3]; key = m[4]; }
  else if ((m = url.pathname.match(/^\/tv\/t\/([a-z0-9]+)\/(v\/[a-z0-9]+\.jpg)$/))) { store = m[1]; key = m[2]; }
  else return new Response('not found', { status: 404, headers: H });
  const st = storeOf(env, store); if (!st) return new Response('not found', { status: 404, headers: H });
  const out = new Headers(H); out.set('accept-ranges', 'bytes'); out.set('cache-control', key.endsWith('.jpg') ? 'public, max-age=86400' : 'private, max-age=3600');
  if (url.searchParams.get('dl')) out.set('content-disposition', 'attachment; filename="' + (url.searchParams.get('dl').replace(/[^\w .-]/g, '').slice(0, 80) || 'video') + '.' + key.split('.').pop() + '"');
  const range = req.headers.get('range');
  if (st.id === 'r2') {
    const o = await env.VIDS.get(key, range ? { range: req.headers } : {}); if (!o) return new Response('not found', { status: 404, headers: H });
    out.set('content-type', (o.httpMetadata && o.httpMetadata.contentType) || 'video/mp4'); out.set('etag', o.httpEtag);
    if (range && o.range) { const off = o.range.offset || 0, len = o.range.length != null ? o.range.length : o.size - off; out.set('content-range', 'bytes ' + off + '-' + (off + len - 1) + '/' + o.size); out.set('content-length', len); return new Response(req.method === 'HEAD' ? null : o.body, { status: 206, headers: out }); }
    out.set('content-length', o.size); return new Response(req.method === 'HEAD' ? null : o.body, { status: 200, headers: out });
  }
  const r = await s3(env, st, req.method === 'HEAD' ? 'HEAD' : 'GET', key, { headers: range ? { range } : {} });
  for (const h of ['content-type', 'content-length', 'content-range', 'etag', 'last-modified']) { const v = r.headers.get(h); if (v) out.set(h, v); }
  return new Response(r.body, { status: r.status, headers: out });
}

// ================= CW Studio (the church PC) =================
// It proves who it is with the live key it already has (CW_LIVE_KEY), so no sign-in is needed on the PC.
const cwOk = (req, env) => !!env.CW_LIVE_KEY && sameKey(req.headers.get('x-cw-key') || '', env.CW_LIVE_KEY);
const BOOKS = ['Genesis','Exodus','Leviticus','Numbers','Deuteronomy','Joshua','Judges','Ruth','Samuel','Kings','Chronicles','Ezra','Nehemiah','Esther','Job','Psalm','Psalms','Proverbs','Ecclesiastes','Song of Solomon','Isaiah','Jeremiah','Lamentations','Ezekiel','Daniel','Hosea','Joel','Amos','Obadiah','Jonah','Micah','Nahum','Habakkuk','Zephaniah','Haggai','Zechariah','Malachi','Matthew','Mark','Luke','John','Acts','Romans','Corinthians','Galatians','Ephesians','Philippians','Colossians','Thessalonians','Timothy','Titus','Philemon','Hebrews','James','Peter','Jude','Revelation','chapter','verse'];
// one spoken sentence from CW Studio, written down by the online listener (Deepgram)
async function cwListen(req, env) {
  if (!cwOk(req, env)) return json({ ok: false, error: 'not allowed' }, 403);
  if (!env.DEEPGRAM_KEY) return json({ ok: false, error: 'online listening is not set up' }, 503);
  const q = 'model=nova-3&language=en&punctuate=false&smart_format=false&numerals=false&' + BOOKS.map(b => 'keyterm=' + encodeURIComponent(b)).join('&');
  const r = await fetch('https://api.deepgram.com/v1/listen?' + q, { method: 'POST', headers: { authorization: 'Token ' + env.DEEPGRAM_KEY, 'content-type': req.headers.get('content-type') || 'audio/wav' }, body: req.body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return json({ ok: false, error: 'listener said ' + r.status }, 502);
  const alt = ((((j.results || {}).channels || [])[0] || {}).alternatives || [])[0] || {};
  return json({ ok: true, text: String(alt.transcript || ''), confidence: alt.confidence || 0 });
}
const fv = v => typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : v instanceof Date ? { timestampValue: v.toISOString() } : { stringValue: String(v) };
async function cwUpDone(req, env) {
  const b = await req.json();
  const r = await upDone(env, b); if (!r.ok || b.abort || !b.doc) return r;
  // the recording waits in CW Host as a draft, for the media team to check, cut and publish
  const cats = await query(env, 'tv_cats', [], 50).catch(() => []);
  const c = (cats.find(x => x.id === 'sacred') || cats[0] || {}).id || '';
  const th = b.th && b.th.key ? b.th : null, origin = new URL(req.url).origin;
  const doc = { t: String(b.title || 'Recording').slice(0, 140), c, at: String(b.at || new Date().toISOString()), d: '', dl: false, feat: false, live: false, au: false, st: 'draft', src: 'store', store: r.store, key: r.key, size: r.size, dur: Math.round(Number(b.dur) || 0), by: 'CW Studio', cr: new Date() };
  if (th) Object.assign(doc, { th: origin + '/tv/t/' + th.store + '/' + th.key, thk: th.key, ths: Number(th.size) || 0, thst: th.store });
  const w = await fs(env, '/tv_videos', { method: 'POST', body: JSON.stringify({ fields: Object.fromEntries(Object.entries(doc).map(([k, v]) => [k, fv(v)])) }) });
  if (!w.ok) return { ok: false, error: 'could not add it to CW Host (' + w.status + ')' };
  return { ok: true, id: (await w.json()).name.split('/').pop() };
}

// ---------- AI helpers for TPN Media Studio: free accounts of the church, tried in turn. Keys stay here, never in the app. ----------
const AIC = { at: 0, gem: [], orr: [] };
async function aiLists(env) {
  if (Date.now() - AIC.at < 6 * 3600e3 && (AIC.gem.length || AIC.orr.length)) return AIC;
  AIC.at = Date.now();
  const ver = id => { const m = id.match(/(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
  if (env.GEMINI_KEY) try {
    const j = await (await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=' + env.GEMINI_KEY)).json();
    const ids = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace('models/', '')).filter(id => /^gemini-\d/.test(id) && !/image|tts|embed|live|audio|robotics|lite|exp|customtools|computer/.test(id));
    const pro = ids.filter(i => /pro/.test(i)).sort((a, b) => ver(b) - ver(a)), flash = ids.filter(i => /flash/.test(i)).sort((a, b) => ver(b) - ver(a));
    // the free plan covers Flash; Pro is tried after it in case the plan allows it
    AIC.gem = [flash[0], pro[0], flash[1]].filter(Boolean);
  } catch (e) {}
  if (env.OPENROUTER_KEY) try {
    const j = await (await fetch('https://openrouter.ai/api/v1/models')).json();
    const free = (j.data || []).filter(m => /:free$/.test(m.id) && (m.context_length || 0) >= 32000);
    const score = m => (/qwen|deepseek|gemini|llama-4|kimi|glm|mistral|gpt-oss/.test(m.id) ? 2 : 0) + ver(m.id) / 100 + ((m.architecture || {}).input_modalities || []).includes('image') * 0.5;
    AIC.orr = free.sort((a, b) => score(b) - score(a)).slice(0, 6).map(m => ({ id: m.id, eyes: ((m.architecture || {}).input_modalities || []).includes('image') }));
  } catch (e) {}
  return AIC;
}
async function picB64(url, env) {
  // the church's own pictures are read straight from storage (a server cannot fetch its own address)
  const u = new URL(url);
  const r = /\.workers\.dev$/.test(u.hostname) && u.pathname.startsWith('/tv/t/') ? await serveFile(new Request(url), env, u) : await fetch(url);
  if (!r.ok) throw new Error('picture ' + r.status);
  const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
  return { mime: r.headers.get('content-type') || 'image/jpeg', data: btoa(s) };
}
async function aiChat(env, b) {
  const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-12).map(m => ({ role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user', content: String(m.content || '').slice(0, 120000) }));
  if (!msgs.length) return { ok: false, error: 'empty' };
  const imgs = (Array.isArray(b.images) ? b.images : []).map(String).filter(u => /^https:\/\//.test(u)).slice(0, 4);
  const max = Math.max(8000, Math.min(Number(b.max) || 16000, 32000)), L = await aiLists(env), tried = [], T0 = Date.now(); const ms = () => Math.round((Date.now() - T0) / 1000) + 's';
  let pics = null; const getPics = async () => pics || (pics = await Promise.all(imgs.map(u => picB64(u, env))));
  // 1. Google Gemini (free plan, sees pictures)
  for (const model of L.gem) {
    try {
      const sys = msgs.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
      const contents = msgs.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
      if (imgs.length) { const last = contents[contents.length - 1]; (await getPics()).forEach(p => last.parts.push({ inline_data: { mime_type: p.mime, data: p.data } })); }
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + env.GEMINI_KEY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contents, systemInstruction: sys ? { parts: [{ text: sys }] } : undefined, generationConfig: { maxOutputTokens: max, temperature: 0.8 } }), signal: AbortSignal.timeout(150000) });
      const j = await r.json(); const t = (((j.candidates || [])[0] || {}).content || {}).parts;
      const text = (t || []).filter(x => x.text && !x.thought).map(x => x.text).join('');
      if (r.ok && text) { console.log('ai ok gemini', model, ms()); return { ok: true, text, by: 'Gemini', model, tried }; }
      tried.push(model + ' ' + r.status + ' ' + String((j.error && j.error.message) || ((j.candidates || [])[0] || {}).finishReason || '').slice(0, 120) + ' ' + ms());
    } catch (e) { tried.push(model + ' ' + e.message); }
  }
  // 2. OpenRouter free models
  for (const m of L.orr) {
    if (imgs.length && !m.eyes) continue;
    try {
      const content = imgs.length ? (msgs.map(x => x)) : msgs;
      if (imgs.length) { const last = content[content.length - 1]; content[content.length - 1] = { role: last.role, content: [{ type: 'text', text: last.content }].concat((await getPics()).map(p => ({ type: 'image_url', image_url: { url: 'data:' + p.mime + ';base64,' + p.data } }))) }; }
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.OPENROUTER_KEY, 'http-referer': 'https://tpn-media.pages.dev', 'x-title': 'TPN Media Studio' }, body: JSON.stringify({ model: m.id, messages: content, max_tokens: max }), signal: AbortSignal.timeout(120000) });
      const j = await r.json(); const text = ((((j.choices || [])[0] || {}).message) || {}).content;
      if (r.ok && text) { console.log('ai ok openrouter', m.id, ms()); return { ok: true, text: String(text), by: 'OpenRouter', model: m.id, tried }; }
      tried.push(m.id + ' ' + r.status + ' ' + String((j.error && j.error.message) || '').slice(0, 120) + ' ' + ms());
    } catch (e) { tried.push(m.id + ' ' + e.message); }
  }
  // 3. Cloudflare Workers AI (free daily amount on the church's Cloudflare account)
  if (env.AI) for (const model of (imgs.length ? ['@cf/meta/llama-4-scout-17b-16e-instruct'] : ['@cf/openai/gpt-oss-120b', '@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/qwen/qwen2.5-coder-32b-instruct'])) {
    try {
      let messages = msgs;
      if (imgs.length) { const last = msgs[msgs.length - 1]; messages = msgs.slice(0, -1).concat([{ role: 'user', content: [{ type: 'text', text: last.content }].concat((await getPics()).map(p => ({ type: 'image_url', image_url: { url: 'data:' + p.mime + ';base64,' + p.data } }))) }]); }
      const r = await env.AI.run(model, { messages, max_tokens: Math.min(max, 8000) });
      const text = r && (r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content));
      if (text) { console.log('ai ok cloudflare', model, ms(), JSON.stringify(tried)); return { ok: true, text: String(text), by: 'Cloudflare', model, tried }; }
      tried.push(model + ' empty ' + ms());
    } catch (e) { tried.push(model + ' ' + e.message); }
  }
  console.log('ai all failed', JSON.stringify(tried)); return { ok: false, error: 'all busy', tried: tried.slice(0, 12) };
}
async function aiStatus(env) { const L = await aiLists(env); return { ok: true, gemini: !!env.GEMINI_KEY, geminiModels: L.gem, openrouter: !!env.OPENROUTER_KEY, openrouterModels: L.orr.map(m => m.id), cloudflare: !!env.AI }; }
async function cwRoute(req, env, path) {
  try {
    if (path === '/cw/listen') return await cwListen(req, env);
    if (!cwOk(req, env)) return json({ ok: false, error: 'not allowed' }, 403);
    if (path === '/cw/up/start') return json(await upStart(env, await req.json()));
    if (path === '/cw/up/done') return json(await cwUpDone(req, env));
    return json({ ok: false }, 404);
  } catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); }
}

// ---------- giving from CW Studios: kept in tv_gifts, and the treasury team is told at once ----------
const CUR = { GHS: 'GH₵ ', USD: 'US$ ', CAD: 'C$ ', GBP: '£', EUR: '€', AUD: 'A$ ', NZD: 'NZ$ ', CHF: 'CHF ', SEK: 'SEK ', NOK: 'NOK ', DKK: 'DKK ', JPY: '¥', ZAR: 'R ' };
const CHAN = { telecel: 'Telecel Cash', mtn: 'MTN MoMo', paypal: 'PayPal' };
const money = (minor, cur) => (CUR[cur] || cur + ' ') + (minor / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
async function giftAlert(env, g) {
  const text = money(g.minor, g.cur) + ' · ' + (g.purpose || 'Gift') + ' · ' + (g.giver || 'A member') + ' · ' + (CHAN[g.channel] || g.channel) + (g.status === 'paid' ? ' · confirmed by PayPal' : '');
  try { await sendTo(env, await tokensFor(env, 'treasury', 'all'), 'cwgift', text, ''); } catch (e) {}
}
const PURPOSES = ['Offering', 'Tithe', 'Seed', 'Partner', 'Thanksgiving', 'Building', 'Other'];
async function giftFrom(env, who, b, channel, status) {
  const minor = Math.round(Number(b.amount) * 100), cur = String(b.cur || 'GHS').toUpperCase();
  if (!(minor >= 100 && minor <= 100000000) || !/^[A-Z]{3}$/.test(cur)) return null;
  const u = await getDoc(env, 'tv_users/' + who.uid) || {};
  return { minor, cur, purpose: PURPOSES.includes(b.purpose) ? b.purpose : 'Offering', uid: who.uid, giver: String(u.name || '').slice(0, 80), phone: String(u.phone || '').slice(0, 20), channel, status, src: 'CW Studios', at: new Date() };
}
async function paypalIpn(req, env) {
  const raw = await req.text();
  const v = await fetch('https://ipnpb.paypal.com/cgi-bin/webscr', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'TPN-IPN' }, body: 'cmd=_notify-validate&' + raw });
  if ((await v.text()).trim() !== 'VERIFIED') return new Response('', { status: 200 });
  const q = new URLSearchParams(raw), id = String(q.get('custom') || '');
  const to = String(q.get('receiver_email') || q.get('business') || '').toLowerCase();
  if (q.get('payment_status') !== 'Completed' || !/^pp[a-z0-9]{6,30}$/.test(id) || (to && to !== OWNER)) return new Response('', { status: 200 });
  const path = 'tv_gifts/' + id, name = `projects/${project(env)}/databases/(default)/documents/${path}`, old = await getDoc(env, path) || {}; delete old.name;
  if (old.status === 'paid') return new Response('', { status: 200 });
  const g = { minor: Math.round(Number(q.get('mc_gross') || 0) * 100), cur: String(q.get('mc_currency') || old.cur || 'USD'), purpose: old.purpose || String(q.get('item_name') || 'Gift').replace(/^.*: /, '').slice(0, 40), giver: old.giver || [q.get('first_name'), q.get('last_name')].filter(Boolean).join(' ').slice(0, 80), channel: 'paypal', status: 'paid', src: 'CW Studios', txn: String(q.get('txn_id') || ''), paidAt: new Date() };
  if (!old.at) g.at = new Date();
  await patch(env, name, g); await giftAlert(env, g);
  return new Response('', { status: 200 });
}
// ---------- Rooms: video and voice meetings through Cloudflare Realtime (the church server keeps the key) ----------
async function rtc(env, method, path, body) {
  const r = await fetch('https://rtc.live.cloudflare.com/v1/apps/' + env.RTC_APP + path, { method, headers: { authorization: 'Bearer ' + env.RTC_TOKEN, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, j: await r.json().catch(() => ({})) };
}
const sdpOf = d => d && typeof d.sdp === 'string' && (d.type === 'offer' || d.type === 'answer') ? { sdp: d.sdp, type: d.type } : undefined;
async function rtcRoute(req, env) {
  const b = await req.json().catch(() => ({})), t = await readTok(env, b.tok);
  if (!t || t.t !== 'rtc') return json({ ok: false, error: 'expired' }, 401);
  const body = b.body || {}, P = '/sessions/' + t.s, list = a => (Array.isArray(a) ? a : []).slice(0, 60);
  let r;
  if (b.op === 'tracks') r = await rtc(env, 'POST', P + '/tracks/new', { sessionDescription: sdpOf(body.sessionDescription), tracks: list(body.tracks).map(x => x.location === 'remote'
    ? { location: 'remote', sessionId: String(x.sessionId || '').slice(0, 100), trackName: String(x.trackName || '').slice(0, 80) }
    : { location: 'local', mid: String(x.mid || ''), trackName: String(x.trackName || '').slice(0, 80) }) });
  else if (b.op === 'reneg') r = await rtc(env, 'PUT', P + '/renegotiate', { sessionDescription: sdpOf(body.sessionDescription) });
  else if (b.op === 'close') r = await rtc(env, 'PUT', P + '/tracks/close', { sessionDescription: sdpOf(body.sessionDescription), tracks: list(body.tracks).map(x => ({ mid: String(x.mid || '') })), force: !!body.force });
  else return json({ ok: false }, 400);
  return json(r.j, r.status < 500 ? 200 : 502);
}
async function tvRoute(req, env, path) {
  try {
    const b = await req.json(), who = await tvWho(env, String(b.idToken || ''));
    if (!who) return json({ ok: false, error: 'not signed in' }, 401);
    if (path === '/tv/play') { const id = String(b.id || ''); if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return json({ ok: false }, 400); const r = await tvPlay(env, who, id, new URL(req.url).origin); return json(r, r.ok ? 200 : (r.error === 'locked' ? 403 : 404)); }
    if (path === '/tv/live') { const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter(x => /^[A-Za-z0-9_-]{1,80}$/.test(x)); return json({ ok: true, states: await tvLive(env, ids) }); }
    if (path === '/tv/give/ok') { // a gift made in the app: checked with Paystack, then kept for the treasury
      const ref = String(b.ref || ''); if (!/^cw[a-z0-9]{6,30}$/.test(ref) || !env.PAYSTACK_SECRET) return json({ ok: false });
      const r = await fetch('https://api.paystack.co/transaction/verify/' + ref, { headers: { authorization: 'Bearer ' + env.PAYSTACK_SECRET } }); const j = await r.json().catch(() => ({})); const d = j.data || {};
      if (!j.status || d.status !== 'success') return json({ ok: false });
      const md = d.metadata || {}, name = `projects/${project(env)}/databases/(default)/documents/tv_gifts/${ref}`;
      await patch(env, name, { pesewas: Math.round(Number(d.amount || 0)), cur: String(d.currency || 'GHS'), purpose: String(md.purpose || ''), uid: who.uid, giver: String(md.name || ''), email: String((d.customer || {}).email || ''), channel: String(d.channel || ''), at: new Date(d.paid_at || Date.now()) });
      return json({ ok: true });
    }
    if (path === '/tv/give/sent') { // "I've sent it": the money went to the church number; the treasury checks it arrived
      const ch = ['telecel', 'mtn'].includes(b.channel) ? b.channel : 'telecel', g = await giftFrom(env, who, { ...b, cur: 'GHS' }, ch, 'sent'); if (!g) return json({ ok: false, error: 'amount' }, 400);
      const id = 'cw' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      await patch(env, `projects/${project(env)}/databases/(default)/documents/tv_gifts/${id}`, g); await giftAlert(env, g);
      return json({ ok: true, id });
    }
    if (path === '/tv/give/start') { // PayPal: kept now, confirmed when PayPal tells the server
      const id = String(b.id || ''); if (!/^pp[a-z0-9]{6,30}$/.test(id)) return json({ ok: false }, 400);
      const g = await giftFrom(env, who, b, 'paypal', 'started'); if (!g) return json({ ok: false, error: 'amount' }, 400);
      const old = await getDoc(env, 'tv_gifts/' + id); if (old && old.status === 'paid') return json({ ok: true });
      await patch(env, `projects/${project(env)}/databases/(default)/documents/tv_gifts/${id}`, g); return json({ ok: true });
    }
    if (path === '/tv/up/mine') { // a member's photo or short video for a testimony
      if (!(await exists(env, 'tv_users/' + who.uid))) return json({ ok: false, error: 'not allowed' }, 403);
      if (!(Number(b.size) > 0 && Number(b.size) <= 200 * 1024 * 1024)) return json({ ok: false, error: 'too big' }, 400);
      return json(await upStart(env, b));
    }
    if (path === '/tv/up/done') return json(await upDone(env, b));
    if (path === '/tv/tlink') { // a testimony video link for whoever may see it
      const id = String(b.id || ''); if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return json({ ok: false }, 400);
      const t = await getDoc(env, 'tv_testimonies/' + id); if (!t || !t.vkey) return json({ ok: false }, 404);
      if (!(t.status === 'approved' || t.uid === who.uid || await tvStaff(env, who))) return json({ ok: false }, 403);
      return json({ ok: true, url: await fileUrl(env, new URL(req.url).origin, t.vstore, t.vkey) });
    }
    if (path === '/tv/room/join') { // may this person come into the room? then a meeting line is opened for them
      const id = String(b.room || ''); if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return json({ ok: false }, 400);
      if (!env.RTC_APP || !env.RTC_TOKEN) return json({ ok: false, error: 'off' }, 503);
      const room = await getDoc(env, 'tv_rooms/' + id); if (!room || room.on === false) return json({ ok: false, error: 'gone' }, 404);
      const staff = await tvStaff(env, who);
      if (!(await tvMay(env, who, { lvl: room.lvl || 'member', id: room.cat || '' }, staff))) return json({ ok: false, error: 'locked' }, 403);
      const s = await rtc(env, 'POST', '/sessions/new'); if (!s.j.sessionId) return json({ ok: false, error: 'busy' }, 502);
      return json({ ok: true, sid: s.j.sessionId, staff, tok: await signTok(env, { t: 'rtc', s: s.j.sessionId, r: id, u: who.uid, exp: Math.floor(Date.now() / 1000) + 10 * 3600 }) });
    }
    if (!(await tvStaff(env, who))) return json({ ok: false, error: 'not allowed' }, 403);
    if (path === '/tv/ai') return json(await aiChat(env, b));
    if (path === '/tv/ai/status') return json(await aiStatus(env));
    if (path === '/tv/pt') return json({ ok: true, ...(await tvList(env, b.start)) });
    if (path === '/tv/up/start') return json(await upStart(env, b));
    if (path === '/tv/up/done') return json(await upDone(env, b));
    if (path === '/tv/space') { const u = await usage(env); const list = stores(env); const live = await Promise.all(list.map(async x => { if (x.id === 'r2') return true; try { const r = await s3(env, x, 'GET', '', { query: { 'list-type': 2, 'max-keys': 1 } }); return r.ok; } catch (e) { return false; } }));
      return json({ ok: true, stores: list.map((x, i) => ({ id: x.id, label: x.label, used: u[x.id] || 0, cap: x.cap * GB, works: live[i] })) }); }
    if (path === '/tv/del') { const id = String(b.id || ''); if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return json({ ok: false }, 400); const v = await getDoc(env, 'tv_videos/' + id); if (v && v.src === 'store') { await storeDel(env, v.store, v.key, Number(v.size) || 0); if (v.thk) await storeDel(env, v.thst || v.store, v.thk, Number(v.ths) || 0); if (v.lk) await storeDel(env, v.lst || v.store, v.lk, Number(v.ls) || 0); const full = await getDocDeep(env, 'tv_videos/' + id); for (const a of (full && Array.isArray(full.alt) ? full.alt : [])) if (a && a.key) await storeDel(env, a.store, a.key, Number(a.size) || 0); } return json({ ok: true }); }
    if (path === '/tv/delalt') { // remove one extra download copy's file (CW Host then takes it off the list)
      const id = String(b.id || ''), key = String(b.key || ''); if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || !key) return json({ ok: false }, 400);
      const v = await getDocDeep(env, 'tv_videos/' + id), a = v && Array.isArray(v.alt) ? v.alt.find(x => x && x.key === key) : null;
      if (a) await storeDel(env, a.store, a.key, Number(a.size) || 0); return json({ ok: true, found: !!a });
    }
    if (path === '/tv/pin') {
      const uid = String(b.uid || ''), pin = String(b.pin || '');
      if (!/^[A-Za-z0-9]{10,40}$/.test(uid) || !/^[0-9]{6,12}$/.test(pin)) return json({ ok: false, error: 'bad input' }, 400);
      if (!(await getDoc(env, 'tv_users/' + uid))) return json({ ok: false, error: 'not a viewer' }, 404);
      await tvSetPin(env, uid, pin); return json({ ok: true });
    }
    return json({ ok: false }, 404);
  } catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); }
}
export default {
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    if (url.pathname === '/' ) return json({ ok: true, service: 'TPN reminders' });
    if (url.pathname === '/tv/live-in' && req.method === 'POST') return liveIn(req, env);
    if (url.pathname.startsWith('/tv/hls/') && (req.method === 'GET' || req.method === 'HEAD')) return liveHls(req, env, ctx, url);
    if (url.pathname.startsWith('/cw/') && req.method === 'POST') return cwRoute(req, env, url.pathname);
    if (url.pathname === '/tv/up/part' && req.method === 'POST') { try { return await upPart(req, env, url); } catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); } }
    if ((url.pathname.startsWith('/tv/f/') || url.pathname.startsWith('/tv/t/')) && (req.method === 'GET' || req.method === 'HEAD')) return serveFile(req, env, url);
    if (url.pathname === '/pp/ipn' && req.method === 'POST') { try { return await paypalIpn(req, env); } catch (e) { return new Response('', { status: 500 }); } }
    if (url.pathname === '/rtc' && req.method === 'POST') { try { return await rtcRoute(req, env); } catch (e) { return json({ ok: false }, 500); } }
    if (url.pathname.startsWith('/tv/') && req.method === 'POST') return tvRoute(req, env, url.pathname);
    if (url.pathname === '/ice' && req.method === 'POST') {
      try {
        const b = await req.json(), email = await whoIs(env, String(b.idToken || ''));
        if (!email || !(await member(env, 'admin', email) || await member(env, 'treasury', email))) return json({ ok: false }, 403);
        const stun = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
        if (!env.TURN_KEY_ID || !env.TURN_KEY_TOKEN) return json({ ok: true, iceServers: stun });
        const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, { method: 'POST', headers: { authorization: 'Bearer ' + env.TURN_KEY_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 86400 }) });
        const j = await r.json().catch(() => ({})); let list = j.iceServers; if (list && !Array.isArray(list)) list = [list];
        list = (list || []).map(s => ({ ...s, urls: [].concat(s.urls || []).filter(u => !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length);
        return json({ ok: true, iceServers: list.length ? list : stun });
      } catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); }
    }
    if (url.pathname === '/formsent' && req.method === 'POST') {
      try {
        const b = await req.json(), app = b.app === 'treasury' ? 'treasury' : 'admin', id = String(b.id || '');
        if (!/^[A-Za-z0-9_-]{6,60}$/.test(id)) return json({ ok: false }, 400);
        const r = await fs(env, '/' + (app === 'treasury' ? 'partnerRegs/' : 'registrations/') + id); if (r.status !== 200) return json({ ok: false }, 404);
        const d = await r.json(), f = fields(d), at = String(f.at || '');
        // only a form sent in the last 15 minutes, and only one alert for each sending
        if (!at || Date.now() - Date.parse(at) > 15 * 60000) return json({ ok: true, sent: 0 });
        const seen = await fs(env, '/formAlerts/' + id); if (seen.status === 200 && fields(await seen.json()).at === at) return json({ ok: true, sent: 0 });
        await fs(env, '/formAlerts/' + id, { method: 'PATCH', body: JSON.stringify({ fields: { at: { stringValue: at } } }) });
        const upd = Number(f.ed || 0) > 0, kind = app === 'treasury' ? (upd ? 'pformupd' : 'pform') : (upd ? 'formupd' : 'form');
        return json({ ok: true, sent: await pushTo(env, app, 'all', kind, '') });
      } catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); }
    }
    if (url.pathname === '/formlink' && req.method === 'POST') {
      try {
        const b = await req.json(), app = b.app === 'treasury' ? 'treasury' : 'admin', email = String(b.email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return json({ ok: false, error: 'email' }, 400);
        const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(app + ':' + email)))].map(x => x.toString(16).padStart(2, '0')).join('');
        const r = await fs(env, '/' + (app === 'treasury' ? 'pregKeys/' : 'regKeys/') + h);
        if (r.status !== 200) return json({ ok: true }); // never reveal whether an address has sent a form
        const doc = await r.json(), k = fields(doc);
        if (k.sentAt && Date.now() - Date.parse(k.sentAt) < 3 * 60000) return json({ ok: true }); // at most one email every 3 minutes
        const sr = await fs(env, '/settings/app'); const st = sr.status === 200 ? fields(await sr.json()) : {};
        const base = String((app === 'treasury' ? st.urlTreasury : st.urlAdmin) || '');
        if (!/^https:\/\/[^\s?#]+$/.test(base)) return json({ ok: false, error: 'not set up' }, 500);
        const link = base + (app === 'treasury' ? '?partner' : '?join') + '#edit=' + k.rid + '.' + k.k + '.' + k.t;
        const what = app === 'treasury' ? 'partnership form' : 'membership form';
        await mail(env, email, `Your ${what} · The PriestNation`,
          `Hello,\n\nHere is your private link to see and update the ${what} you sent to The PriestNation:\n\n${link}\n\nOpen it, change anything you need, and tap Save. Your form is updated, not sent twice.\n\nKeep this email private: anyone with the link can change your form. If you did not ask for this, you can ignore this email.\n\nGod bless you,\nThe PriestNation`);
        await patch(env, doc.name, { sentAt: new Date().toISOString() });
        return json({ ok: true });
      } catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); }
    }
    if (url.pathname !== '/push' || req.method !== 'POST') return json({ ok: false }, 404);
    try {
      const b = await req.json(), app = b.app === 'treasury' ? 'treasury' : 'admin', kind = KINDS[b.kind] ? b.kind : 'test';
      const email = await whoIs(env, String(b.idToken || '')); if (!email) return json({ ok: false, error: 'not signed in' }, 401);
      if (['form', 'formupd', 'pform', 'pformupd'].includes(kind)) return json({ ok: false, error: 'not allowed' }, 403);
      const team = ['chat', 'call', 'missed'].includes(kind) && (await member(env, 'admin', email) || await member(env, 'treasury', email));
      const ok = team || (kind === 'expreq' && app === 'treasury' && await member(env, 'admin', email)) || (kind === 'expdec' && app === 'admin' && await member(env, 'treasury', email)) || await member(env, app, email);
      if (!ok) return json({ ok: false, error: 'not allowed' }, 403);
      const to = b.to === 'me' ? email : (typeof b.to === 'string' ? b.to.toLowerCase() : 'all');
      const toks = (b.room === 'joint' && team) ? await jointTokens(env, app) : await tokensFor(env, app, to), name = String(b.name || ''), skip = b.except ? email : '';
      const sent = await sendTo(env, toks, kind, name, skip);
      if (kind === 'call' && b.callId && ctx) ctx.waitUntil(keepRinging(env, toks, name, skip, String(b.callId)));
      return json({ ok: true, sent });
    } catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); }
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(runOutbox(env)); },
};
