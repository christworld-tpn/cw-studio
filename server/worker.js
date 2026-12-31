// The PriestNation reminder server (Cloudflare Worker).
// - Every 5 minutes: sends queued phone alerts and partner reminder emails from the "outbox".
// - POST /scan: reads a photographed paper form with Cloudflare's AI (admins and the Treasury team only; the photo is not kept).
// - POST /push: instant alerts (expense requests, decisions, messages, calls; calls keep ringing until answered).
// - POST /ice: connection details for in-app calls.
// - POST /formsent: alerts the team when someone sends or updates an online form.
// - POST /formlink: emails a person the private link to update the form they sent.
// Secrets (Settings > Variables and Secrets): SERVICE_ACCOUNT (Firebase JSON key), MAILER_URL, MAILER_SECRET, RESEND_KEY, FIREBASE_API_KEY.
// Optional, for calls on strict networks: TURN_KEY_ID, TURN_KEY_TOKEN (Cloudflare Realtime TURN key).
// CW Studios (the church TV): the videos are in the church's own storage (VIDS, STORES). Optional: R2_KEY_ID and R2_KEY (a read key for the storage,
// so phones fetch the video there directly), YT_ID and YT_SECRET (Google sign-in for sending videos to the church's YouTube channel).
// - POST /tv/play: checks the viewer may watch, then gives a short-lived private link to the video.
// - POST /tv/live: which live services are on air now.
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
// Email goes out as info@thepriestnation.org through Resend (secret: RESEND_KEY).
// If the key is not set, Resend's free daily limit is used up, or Resend is not ready, the church Gmail sends it instead.
const MAIL_FROM = 'The PriestNation <info@thepriestnation.org>';
let resendOffUntil = 0;
async function mail(env, to, subject, body, id, html) {
  if (env.RESEND_KEY && Date.now() >= resendOffUntil) {
    const headers = { authorization: 'Bearer ' + env.RESEND_KEY.trim(), 'content-type': 'application/json', 'user-agent': 'tpn-reminders/1.0' };
    if (id) headers['idempotency-key'] = id; // the same job is never sent twice
    const send = () => fetch('https://api.resend.com/emails', { method: 'POST', headers, body: JSON.stringify({ from: MAIL_FROM, to: [to], reply_to: 'info@thepriestnation.org', subject, text: body, ...(html ? { html } : {}) }) });
    let r = await send(), t = await r.text();
    if (r.status === 429 && !/quota/i.test(t)) { await sleep(1200); r = await send(); t = await r.text(); }
    if (r.ok) return true;
    // a problem with this one email (bad address) is reported; anything else is handed to Gmail
    if (r.status === 400 || r.status === 422) throw new Error('resend: ' + t.slice(0, 200));
    console.log('resend not used', r.status, t.slice(0, 200));
    resendOffUntil = Date.now() + (/quota/i.test(t) ? 3600e3 : 5 * 60e3);
  }
  return gmail(env, to, subject, body);
}
async function gmail(env, to, subject, body) {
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
      if (j.channel === 'email') { if (!/^\S+@\S+\.\S+$/.test(j.to || '')) throw new Error('bad address'); await mail(env, j.to, j.subject || 'Reminder', j.body || '', j.name.split('/').pop()); }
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
/* ---------- live straight from CW Studio (no outside video service) ----------
   CW Studio tells us its tunnel address and whether the service is live (POST /tv/live-in, with the live key).
   Viewers get a signed address on this worker; we fetch the pieces through the tunnel and Cloudflare keeps
   copies, so the church computer uploads each piece about once, however many people watch. */
const liveDoc = env => `projects/${project(env)}/databases/(default)/documents/tv_private/livein`;
// the live pieces are served from the church's own address: Cloudflare only keeps copies there, not on workers.dev
const LIVE_AT = 'https://tv.thepriestnation.org';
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
  if (url && !/^r2:[a-z0-9]{16}$/.test(url) && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url)) return json({ ok: false, error: 'bad address' }, 400);
  const on = b.on && url ? 1 : 0;
  const before = await getDoc(env, 'tv_private/livein'), was = before ? Number(before.on) === 1 : false;
  // another computer that is only open (or stopping) must not end the live this one is sending
  if (!on && was && String(before.url || '').startsWith('r2:') && url !== before.url && Date.parse(before.at) > Date.now() - 70000) return json({ ok: true, on: false, other: true });
  await patch(env, liveDoc(env), { url, on, at: new Date(), picture: String(b.picture || '').slice(0, 20) });
  // phones listen to this record, so they start and stop at once. An old "on" that nobody ended counts as ended,
  // so the next service is always announced (and an old cut is taken away)
  const fresh = was && Date.parse(before.at) > Date.now() - 70000;
  if (on !== (was ? 1 : 0) || (on && (!fresh || url !== before.url))) {
    const pub = `projects/${project(env)}/databases/(default)/documents/tv_settings/live`;
    const p = await getDoc(env, 'tv_settings/live');
    await patch(env, pub, { on, onAt: new Date() });
    // a new service after a cut: live is allowed again by itself
    if (on && isCut(p)) await fetch('https://firestore.googleapis.com/v1/' + pub + '?updateMask.fieldPaths=cut', { method: 'PATCH', headers: { authorization: 'Bearer ' + await accessToken(env), 'content-type': 'application/json' }, body: JSON.stringify({ fields: { cut: { booleanValue: false } } }) });
  }
  liveState = null; return json({ ok: true, on: !!on });
}
// the computer went away without saying the service ended (closed, no internet): say it for it
async function liveStale(env) {
  const d = await getDoc(env, 'tv_private/livein');
  if (!d || Number(d.on) !== 1 || Date.parse(d.at) > Date.now() - 150000) return false;
  await patch(env, liveDoc(env), { on: 0 });
  await patch(env, `projects/${project(env)}/databases/(default)/documents/tv_settings/live`, { on: 0, onAt: new Date() });
  liveState = null; return true;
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
  const key = new Request(LIVE_AT + '/tv/hls-copy/' + encodeURIComponent(st.url) + '/' + piece), cache = caches.default;
  let r = await cache.match(key);
  if (!r) {
    let up;
    if (st.url.startsWith('r2:')) { const o = await env.VIDS.get('live/' + st.url.slice(3) + '/' + piece); up = { ok: !!o, status: 404, body: o && o.body }; } // CW Studio sent it here itself
    else up = await fetch(st.url + '/' + piece, { cf: { cacheTtl: 0 } });
    if (!up.ok) return new Response('not yet', { status: up.status === 404 ? 404 : 502, headers: { ...H, 'cache-control': 'no-store' } });
    r = new Response(up.body, { headers: { 'content-type': list ? 'application/vnd.apple.mpegurl' : 'video/mp2t', 'cache-control': list ? 'public, max-age=1' : 'public, max-age=300' } });
    ctx.waitUntil(cache.put(key, r.clone()));
  }
  const out = new Response(r.body, r); out.headers.set('access-control-allow-origin', '*'); out.headers.set('cache-control', list ? 'no-cache' : 'public, max-age=300');
  return out;
}
/* CW Studio sends each piece of the live here itself, as an ordinary secure upload (no tunnel, so no Wi-Fi blocks it).
   One request carries the piece and the new list; the piece is stored first, so the list never names a missing one. */
const LIVE_KEEP = 60; // pieces kept per quality (about 4 minutes)
async function livePut(req, env, ctx, url) {
  if (!env.CW_LIVE_KEY) return json({ ok: false, error: 'the live key is not set in the worker' }, 503);
  if (!sameKey(req.headers.get('x-cw-key'), env.CW_LIVE_KEY)) return json({ ok: false, error: 'wrong live key' }, 403);
  const len = Number(req.headers.get('content-length')); if (!(len >= 0) || len > 60e6) return json({ ok: false, error: 'size' }, 413);
  if (url.pathname === '/tv/hls/put/test') { const b = await req.arrayBuffer(); return json({ ok: true, got: b.byteLength }); } // "can this computer send?"
  const m = url.pathname.match(/^\/tv\/hls\/put\/([a-z0-9]{16})\/(master\.m3u8|(orig|480|360)\/(index\.m3u8|s(\d{5})\.ts))$/); if (!m) return json({ ok: false, error: 'bad name' }, 400);
  const base = 'live/' + m[1] + '/', ts = m[5] !== undefined;
  const text = ts ? '' : await req.text(); // a list is small: read it, so a second one with direct addresses can be made
  await env.VIDS.put(base + m[2], ts ? req.body || '' : text, { httpMetadata: { contentType: ts ? 'video/mp2t' : 'application/vnd.apple.mpegurl' } });
  const list = req.headers.get('x-cw-list'); if (ts && list && list.length < 8000) await env.VIDS.put(base + m[3] + '/index.m3u8', atob(list), { httpMetadata: { contentType: 'application/vnd.apple.mpegurl' } });
  if (hasDirect(env)) { // the same lists with signed storage addresses: phones then need nothing more from this server
    if (m[2] === 'master.m3u8') await putList(env, base + 'd-master.m3u8', await directList(env, text, base, q => q.replace('/index.m3u8', '/d.m3u8')));
    else { const l = ts ? (list && list.length < 8000 ? atob(list) : '') : text; if (l) { if (await cutNow(env)) ctx.waitUntil(env.VIDS.delete(['orig', '480', '360'].map(q => base + q + '/d.m3u8')).catch(() => {})); else await putList(env, base + m[3] + '/d.m3u8', await directList(env, l, base + m[3] + '/')); } }
  }
  if (ts && Number(m[5]) >= LIVE_KEEP) ctx.waitUntil(env.VIDS.delete(base + m[3] + '/s' + String(Number(m[5]) - LIVE_KEEP).padStart(5, '0') + '.ts').catch(() => {}));
  if (m[2] === 'master.m3u8') ctx.waitUntil(liveClean(env, m[1]).catch(() => {}));
  return json({ ok: true });
}
/* ---------- straight from the storage ----------
   Every request to this server counts, and a video is hundreds of small pieces. So the server only checks the person and
   hands out a signed address; the phone then reads the pieces from Cloudflare's storage itself. The address runs out by itself. */
const R2_AT = { id: 'r2', endpoint: 'https://21bf81dda96f7817686366a00891fbae.r2.cloudflarestorage.com', bucket: 'cw-studios-videos', region: 'auto' };
const hasDirect = env => !!(env.R2_KEY_ID && env.R2_KEY && env.VIDS);
const signKeys = {};
async function signUrl(env, key, { ttl = 8 * 3600, fixed = false, extra = {} } = {}) {
  // fixed: the same piece keeps the same address from one list to the next (the day changes at 4am, when no service is on)
  const now = new Date(fixed ? Math.floor((Date.now() - 4 * 36e5) / 864e5) * 864e5 + 4 * 36e5 : Date.now()), amz = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), day = amz.slice(0, 8), st = R2_AT;
  const ep = new URL(env.R2_TEST || st.endpoint), scope = day + '/' + st.region + '/s3/aws4_request', path = '/' + st.bucket + '/' + key.split('/').map(awsQ).join('/');
  const q = { 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': env.R2_KEY_ID + '/' + scope, 'X-Amz-Date': amz, 'X-Amz-Expires': fixed ? 48 * 3600 : ttl, 'X-Amz-SignedHeaders': 'host', ...extra };
  const qs = Object.keys(q).sort().map(k => awsQ(k) + '=' + awsQ(String(q[k]))).join('&');
  const toSign = ['AWS4-HMAC-SHA256', amz, scope, await sha(['GET', path, qs, 'host:' + ep.host + '\n', 'host', 'UNSIGNED-PAYLOAD'].join('\n'))].join('\n');
  const kn = env.R2_KEY_ID + day; if (!signKeys[kn]) { let k = await hmacRaw('AWS4' + env.R2_KEY, day); for (const x of [st.region, 's3', 'aws4_request']) k = await hmacRaw(k, x); signKeys[kn] = k; }
  return ep.origin + path + '?' + qs + '&X-Amz-Signature=' + hx(await hmacRaw(signKeys[kn], toSign));
}
async function directList(env, text, base, ren = q => q) { const out = []; for (const l of text.split(/\r?\n/)) out.push(l && l[0] !== '#' ? await signUrl(env, base + ren(l.trim()), { fixed: true }) : l); return out.join('\n'); }
const putList = (env, key, text) => env.VIDS.put(key, text, { httpMetadata: { contentType: 'application/vnd.apple.mpegurl', cacheControl: 'no-cache' } });
let cutSeen = { at: 0, cut: false };
async function cutNow(env) { if (cutSeen.at < Date.now() - 4000) cutSeen = { at: Date.now(), cut: isCut(await getDoc(env, 'tv_settings/live').catch(() => null)) }; return cutSeen.cut; }
// where a phone finds the live: the storage first; hls2 is the older way through this server, if the first does not answer
async function liveLinks(env, st) {
  if (!env.CW_LIVE_KEY) return { hls: '' };
  const via = LIVE_AT + '/tv/hls/' + await hlsToken(env) + '/master.m3u8';
  if (st.on && hasDirect(env) && st.url.startsWith('r2:')) { const k = 'live/' + st.url.slice(3) + '/d-master.m3u8'; if (await env.VIDS.head(k).catch(() => null)) return { hls: await signUrl(env, k), hls2: via }; }
  return { hls: via };
}
async function liveClean(env, keep) { // what is left of earlier lives (nothing sent for 15 minutes)
  let cursor; for (let i = 0; i < 5; i++) {
    const l = await env.VIDS.list({ prefix: 'live/', cursor }), old = l.objects.filter(o => !o.key.startsWith('live/' + keep + '/') && Date.parse(o.uploaded) < Date.now() - 15 * 60e3).map(o => o.key);
    if (old.length) await env.VIDS.delete(old); if (!l.truncated) return; cursor = l.cursor;
  }
}
const addQ = (u, q) => u + (u.includes('?') ? '&' : '?') + q;
async function tvPlay(env, who, id, origin) {
  const v = await getDoc(env, 'tv_videos/' + id); if (!v) return { ok: false, error: 'not found' };
  const staff = await tvStaff(env, who);
  if (v.st !== 'pub' && !staff) return { ok: false, error: 'not found' };
  const cat = await getDoc(env, 'tv_cats/' + v.c); if (cat) cat.id = v.c;
  if (!(await tvMay(env, who, cat, staff))) return { ok: false, error: 'locked', lvl: (cat && cat.lvl) || 'member' };
  if (v.src === 'cw') { // live straight from CW Studio
    const st = await cwLive(env); if (!st.on && !st.cut) await liveStale(env).catch(() => {});
    return { ok: true, live: true, state: st.on ? 1 : 0, dur: 0, downloads: [], picture: st.picture, ...(await liveLinks(env, st)) };
  }
  if (v.src === 'store') { // a file uploaded from CW Host
    const u = await fileLinks(env, origin, v.store, v.key);
    const downloads = [], mp4 = [{ label: 'Original', ...u }];
    const full = await getDocDeep(env, 'tv_videos/' + id); // extra copies the media team added (smaller qualities, audio only)
    if (v.dl) downloads.push({ label: 'Original quality', size: v.size || 0, ...(await fileLinks(env, origin, v.store, v.key, String(v.t || 'video'))) });
    for (const a of (full && Array.isArray(full.alt) ? full.alt : [])) {
      if (!a || !a.key || !a.store) continue; const au = await fileLinks(env, origin, a.store, a.key), audio = /audio/i.test(String(a.l || ''));
      if (!audio) mp4.push({ label: String(a.l || 'Copy'), ...au }); // viewers may pick a smaller copy in the player
      if (v.dl) downloads.push({ label: String(a.l || 'Copy'), audio, size: Number(a.size) || 0, ...(await fileLinks(env, origin, a.store, a.key, String(v.t || 'video') + ' ' + String(a.l || ''))) });
    }
    return { ok: true, live: false, state: 1, dur: v.dur || 0, loop: v.lk ? await fileUrl(env, origin, v.lst || v.store, v.lk) : '', mp4, downloads };
  }
  return { ok: false, error: 'no video' };
}
async function tvLive(env, ids) {
  const states = {};
  for (const id of ids.slice(0, 10)) { const v = await getDoc(env, 'tv_videos/' + id); if (v && v.st === 'pub' && v.src === 'cw') states[id] = (await cwLive(env)).on; }
  return states;
}
// view counts: every play counts, also the same person playing it again. n = plays kept on a phone that had no internet.
async function tvView(env, who, id, n) {
  const v = await getDoc(env, 'tv_videos/' + id); if (!v || v.st !== 'pub') return null;
  const add = Math.max(1, Math.min(20, Math.floor(Number(n)) || 1)), root = `projects/${project(env)}/databases/(default)/documents/`;
  const r = await fs(env, ':commit', { method: 'POST', body: JSON.stringify({ writes: [
    { transform: { document: root + 'tv_settings/views', fieldTransforms: [{ fieldPath: 'n.`' + id + '`', increment: { integerValue: String(add) } }] } }] }) });
  if (!r.ok) throw new Error('view: ' + r.status + ' ' + (await r.text()).slice(0, 150));
  const j = await r.json(), t = (((j.writeResults || [])[0] || {}).transformResults || [])[0] || {};
  return { ok: true, n: Number(t.integerValue) || 0 };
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
  try { await env.VIDS.delete(['fs/' + st.id + '/' + key + '.json', 'fs/' + st.id + '/' + key + '.moov']); } catch (e) {}
  if (size) await addUsage(env, st.id, -size);
}
// the address of a stored video: straight from Cloudflare's storage when the file can start playing as it is; u2 is the way through this server
async function fileLinks(env, origin, store, key, name) {
  const via = await fileUrl(env, origin, store, key) + (name ? '?dl=' + encodeURIComponent(name) : '');
  if (store !== 'r2' || !hasDirect(env)) return { url: via };
  let L = 1; try { L = await fsLayout(env, storeOf(env, store), key); } catch (e) {} if (L) return { url: via };
  const extra = name ? { 'response-content-disposition': 'attachment; filename="' + (name.replace(/[^\w .-]/g, '').slice(0, 80) || 'video') + '.' + key.split('.').pop() + '"' } : {};
  return { url: await signUrl(env, key, { extra }), url2: via };
}
async function fileUrl(env, origin, store, key) { const exp = Math.floor(Date.now() / 1000) + 8 * 3600; return origin + '/tv/f/' + exp + '.' + await hmacHex(env, 'f:' + exp + ':' + store + ':' + key) + '/' + store + '/' + key; }
// ---------- quick start for phone recordings ----------
// iPhone (and many camera) recordings keep their index (the "moov" box) at the very end of the file.
// A phone then has to fetch the end before it can show a picture, and every jump waits again.
// The server shows such files with the index moved to the front. Nothing is re-encoded: every byte of the
// picture and sound stays exactly as uploaded. The moved index is worked out once and kept in R2 beside the file.
const FS_VER = 1;
async function fsRead(env, st, key, off, len) { // bytes [off, off+len) of a stored file
  if (st.id === 'r2') { const o = await env.VIDS.get(key, { range: { offset: off, length: len } }); return o ? new Uint8Array(await o.arrayBuffer()) : null; }
  const r = await s3(env, st, 'GET', key, { headers: { range: 'bytes=' + off + '-' + (off + len - 1) } }); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
}
async function fsStream(env, st, key, off, len) {
  if (st.id === 'r2') { const o = await env.VIDS.get(key, { range: { offset: off, length: len } }); return o ? o.body : null; }
  const r = await s3(env, st, 'GET', key, { headers: { range: 'bytes=' + off + '-' + (off + len - 1) } }); return r.ok ? r.body : null;
}
async function fsSize(env, st, key) {
  if (st.id === 'r2') { const o = await env.VIDS.head(key); return o ? o.size : 0; }
  const r = await s3(env, st, 'HEAD', key); return r.ok ? Number(r.headers.get('content-length')) || 0 : 0;
}
const u32 = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const tag = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
// rebuild the index with every chunk position moved by map(p); 32-bit tables that would overflow become 64-bit
function fsPatchMoov(m, map) {
  const CONT = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'mvex', 'moof', 'traf']);
  function walk(b, s, e) { // returns array of Uint8Array pieces for boxes in b[s,e)
    const out = [];
    while (s + 8 <= e) {
      let size = u32(b, s), hdr = 8; const t = tag(b, s + 4);
      if (size === 1) { size = u32(b, s + 8) * 4294967296 + u32(b, s + 12); hdr = 16; } else if (size === 0) size = e - s;
      if (size < hdr || s + size > e) throw new Error('bad box ' + t);
      if (CONT.has(t)) { const kids = walk(b, s + hdr, s + size), len = 8 + kids.reduce((a, k) => a + k.length, 0), h = new Uint8Array(8); new DataView(h.buffer).setUint32(0, len); h.set(b.subarray(s + 4, s + 8), 4); out.push(h, ...kids); }
      else if (t === 'stco' || t === 'co64') {
        const n = u32(b, s + hdr + 4), w = t === 'stco' ? 4 : 8, vals = new Array(n); let big = t === 'co64';
        for (let i = 0; i < n; i++) { const p = s + hdr + 8 + i * w, v = w === 4 ? u32(b, p) : u32(b, p) * 4294967296 + u32(b, p + 4), nv = map(v); vals[i] = nv; if (nv > 0xFFFFFFFF) big = true; }
        const W = big ? 8 : 4, box = new Uint8Array(16 + n * W), dv = new DataView(box.buffer);
        dv.setUint32(0, box.length); box.set([...(big ? 'co64' : 'stco')].map(c => c.charCodeAt(0)), 4); dv.setUint32(8, 0); dv.setUint32(12, n);
        for (let i = 0; i < n; i++) { if (W === 4) dv.setUint32(16 + i * 4, vals[i]); else { dv.setUint32(16 + i * 8, Math.floor(vals[i] / 4294967296)); dv.setUint32(20 + i * 8, vals[i] >>> 0); } }
        out.push(box);
      } else out.push(b.subarray(s, s + size));
      s += size;
    }
    return out;
  }
  const parts = walk(m, 0, m.length), r = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { r.set(p, o); o += p.length; } return r;
}
// the new order of the file, or null when it already starts quickly (or is not an mp4/mov)
async function fsLayout(env, st, key) {
  if (!/\.(mov|mp4|m4v|3gp)$/i.test(key)) return null;
  const mk = 'fs/' + st.id + '/' + key;
  try { const c = await env.VIDS.get(mk + '.json'); if (c) { const j = await c.json(); if (j.v === FS_VER) return j.plain ? null : j; } } catch (e) {}
  const plain = async () => { try { await env.VIDS.put(mk + '.json', JSON.stringify({ v: FS_VER, plain: true })); } catch (e) {} return null; };
  const total = await fsSize(env, st, key); if (!total) return null;
  const boxes = []; let pos = 0;
  while (pos < total && boxes.length < 64) {
    const h = await fsRead(env, st, key, pos, Math.min(16, total - pos)); if (!h || h.length < 8) break;
    let size = u32(h, 0), hdr = 8; if (size === 1) { size = u32(h, 8) * 4294967296 + u32(h, 12); hdr = 16; } else if (size === 0) size = total - pos;
    if (size < hdr) break; boxes.push({ t: tag(h, 4), o: pos, n: Math.min(size, total - pos) }); pos += size;
  }
  const mi = boxes.findIndex(b => b.t === 'moov'), di = boxes.findIndex(b => b.t === 'mdat');
  if (mi < 0 || di < 0 || mi < di || boxes[mi].n > 64 * 1024 * 1024) return plain();
  const moov = await fsRead(env, st, key, boxes[mi].o, boxes[mi].n); if (!moov || moov.length !== boxes[mi].n) return null;
  const head = boxes.filter((b, i) => i < di && b.t === 'ftyp'), rest = boxes.filter(b => b.t !== 'moov' && !head.includes(b));
  let m2 = moov;
  for (let k = 0; k < 4; k++) { // the new index can grow (64-bit tables), which moves everything again
    let p = head.reduce((a, b) => a + b.n, 0) + m2.length; const at = new Map(); for (const b of rest) { at.set(b, p); p += b.n; }
    const map = v => { const b = rest.find(x => v >= x.o && v < x.o + x.n); return b ? v - b.o + at.get(b) : v; };
    const nx = fsPatchMoov(moov, map); if (nx.length === m2.length && k > 0) { m2 = nx; break; } m2 = nx;
  }
  const parts = []; for (const b of head) parts.push({ o: b.o, n: b.n }); parts.push({ m: 1, n: m2.length }); for (const b of rest) parts.push({ o: b.o, n: b.n });
  const L = { v: FS_VER, size: parts.reduce((a, x) => a + x.n, 0), parts };
  await env.VIDS.put(mk + '.moov', m2); await env.VIDS.put(mk + '.json', JSON.stringify(L));
  return L;
}
// serve bytes [a, b] of the reordered file
async function fsServe(req, env, st, key, L, out) {
  const mk = 'fs/' + st.id + '/' + key, total = L.size, range = req.headers.get('range');
  let a = 0, b = total - 1, partial = false;
  const m = range && range.match(/bytes=(\d*)-(\d*)/);
  if (m && (m[1] || m[2])) { partial = true; if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(+m[2], total - 1); } else { a = Math.max(0, total - +m[2]); } }
  if (a > b || a >= total) { out.set('content-range', 'bytes */' + total); return new Response(null, { status: 416, headers: out }); }
  out.set('content-type', 'video/mp4'); out.set('content-length', String(b - a + 1)); out.set('etag', '"fs' + FS_VER + '-' + total + '"');
  if (partial) out.set('content-range', 'bytes ' + a + '-' + b + '/' + total);
  const status = partial ? 206 : 200; if (req.method === 'HEAD') return new Response(null, { status, headers: out });
  const pieces = []; let p = 0;
  for (const x of L.parts) { const s = Math.max(a, p), e = Math.min(b, p + x.n - 1); if (s <= e) pieces.push({ x, off: s - p, len: e - s + 1 }); p += x.n; }
  const open = async q => q.x.m ? (await env.VIDS.get(mk + '.moov', { range: { offset: q.off, length: q.len } })).body : await fsStream(env, st, key, q.x.o + q.off, q.len);
  if (pieces.length === 1) return new Response(await open(pieces[0]), { status, headers: out });
  const { readable, writable } = new TransformStream();
  (async () => { try { for (let i = 0; i < pieces.length; i++) { const s = await open(pieces[i]); await s.pipeTo(writable, { preventClose: i < pieces.length - 1 }); } } catch (e) { try { await writable.abort(e); } catch (x) {} } })();
  return new Response(readable, { status, headers: out });
}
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
  if (!key.endsWith('.jpg')) { let L = null; try { L = await fsLayout(env, st, key); } catch (e) { L = null; } if (L) return fsServe(req, env, st, key, L, out); }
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

// ================= YouTube: the same video, title, description and picture on the church's channel =================
// The church signs in to Google once (Host > Settings). The video goes from the storage to YouTube on the server, so nobody uploads twice.
const YT = { doc: 'tv_private/youtube', scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly', part: 128 * 1024 * 1024 };
const ytName = (env, p) => `projects/${project(env)}/databases/(default)/documents/${p}`;
const ytApi = env => env.YT_TEST || 'https://www.googleapis.com', ytAuthAt = env => env.YT_TEST ? env.YT_TEST + '/token' : 'https://oauth2.googleapis.com/token';
const ytBack = req => new URL(req.url).origin + '/tv/yt/back';
let ytTok = null;
async function ytToken(env) {
  if (ytTok && ytTok.exp > Date.now()) return ytTok.t; const d = await getDoc(env, YT.doc); if (!d || !d.rt) return '';
  const r = await fetch(ytAuthAt(env), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: env.YT_ID, client_secret: env.YT_SECRET, refresh_token: d.rt, grant_type: 'refresh_token' }) });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) { if (j.error === 'invalid_grant') await patch(env, ytName(env, YT.doc), { rt: '', bad: 1 }); return ''; }
  ytTok = { t: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 - 120000 }; return ytTok.t;
}
async function ytStatus(env) { if (!env.YT_ID || !env.YT_SECRET) return { ok: true, set: false, on: false }; const d = await getDoc(env, YT.doc); return { ok: true, set: true, on: !!(d && d.rt), bad: !!(d && Number(d.bad)), ch: (d && d.ch) || '' }; }
async function ytBackPage(req, env, url) {
  const page = (h, p, s = 200) => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>YouTube</title><body style="font:17px/1.5 system-ui;background:#16181c;color:#fff;display:grid;place-content:center;min-height:90vh;text-align:center;padding:24px"><h2>' + h + '</h2><p>' + p + '</p>', { status: s, headers: { 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'no-referrer' } });
  const t = await readTok(env, url.searchParams.get('state')).catch(() => null), code = url.searchParams.get('code');
  if (!t || t.t !== 'yt') return page('This link has run out', 'Go back to CCW Host and tap Connect YouTube again.', 403);
  if (!code) return page('YouTube was not connected', 'Go back to CCW Host to try again.');
  const j = await (await fetch(ytAuthAt(env), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: env.YT_ID, client_secret: env.YT_SECRET, code, redirect_uri: ytBack(req), grant_type: 'authorization_code' }) })).json().catch(() => ({}));
  if (!j.refresh_token || !String(j.scope || YT.scope).includes('youtube.upload')) return page('YouTube was not connected', 'Try again and leave every box ticked on the Google page.');
  const c = await (await fetch(ytApi(env) + '/youtube/v3/channels?part=snippet&mine=true', { headers: { authorization: 'Bearer ' + j.access_token } })).json().catch(() => ({})), ch = c.items && c.items[0] && c.items[0].snippet.title;
  if (!ch) return page('That account has no YouTube channel', 'Choose the church channel and try again.');
  await patch(env, ytName(env, YT.doc), { rt: j.refresh_token, ch, bad: 0, at: new Date() }); ytTok = null;
  return page('YouTube is connected', 'You can close this page and go back to CCW Host.');
}
const ytId = u => { u = String(u || '').trim(); const m = u.match(/(?:v=|youtu\.be\/|\/(?:shorts|live|embed)\/)([A-Za-z0-9_-]{11})/) || u.match(/^([A-Za-z0-9_-]{11})$/); return m ? m[1] : ''; };
async function ytIds(env, id, yt) { const d = await getDoc(env, 'tv_private/ytids'); let m = {}; try { m = JSON.parse((d && d.m) || '{}'); } catch (e) {} if (id) { if (yt) m[id] = yt; else delete m[id]; await patch(env, ytName(env, 'tv_private/ytids'), { m: JSON.stringify(m) }); } return m; }
async function ytSend(env, id, who) { // asked for by the media team: it is sent within a few minutes
  const v = await getDoc(env, 'tv_videos/' + id); if (!v || v.src !== 'store' || !v.key || v.au === true) return { ok: false, error: 'not a video' };
  if (v.yt) return { ok: true, yt: v.yt }; if (!(await ytStatus(env)).on) return { ok: false, error: 'not connected' };
  await patch(env, ytName(env, 'tv_private/ytjob-' + id), { st: 'go', kind: 'yt', vid: id, vis: ['public', 'unlisted', 'private'].includes(who) ? who : 'public', url: '', sent: 0, tries: 0, lock: 0 });
  await patch(env, ytName(env, 'tv_videos/' + id), { yts: 'wait' }); return { ok: true };
}
async function ytRun(env) { // from the 5-minute clock
  if (!env.YT_ID || !env.YT_SECRET) return; const J = await query(env, 'tv_private', [eq('st', 'go')], 5), end = Date.now() + 4 * 60e3; let calls = 0;
  for (const j of J) {
    if (j.kind !== 'yt' || Number(j.lock) > Date.now()) continue; const me = ytName(env, 'tv_private/ytjob-' + j.vid), pub = ytName(env, 'tv_videos/' + j.vid);
    const v = await getDoc(env, 'tv_videos/' + j.vid); if (!v) { await patch(env, me, { st: 'gone' }); continue; }
    const st = storeOf(env, v.store), size = await fsSize(env, st, v.key); let up = j.url, sent = Number(j.sent) || 0, tok = await ytToken(env); if (!tok) return;
    try {
      if (!up) {
        const r = await fetch(ytApi(env) + '/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-length': String(size), 'x-upload-content-type': 'video/*' },
          body: JSON.stringify({ snippet: { title: String(v.t || 'Message').replace(/[<>]/g, '').slice(0, 100), description: String(v.d || '').replace(/[<>]/g, '').slice(0, 4900), categoryId: '29' }, status: { privacyStatus: j.vis || 'public', selfDeclaredMadeForKids: false } }) });
        up = r.headers.get('location') || ''; if (!r.ok || !up) throw new Error('YouTube said ' + r.status + ' ' + (await r.text()).slice(0, 160)); await patch(env, me, { url: up, sent: 0 });
      } else { // carry on from what YouTube really has
        const r = await fetch(up, { method: 'PUT', headers: { 'content-range': 'bytes */' + size, 'content-length': '0' } });
        if (r.status === 308) { const g = (r.headers.get('range') || '').match(/-(\d+)$/); sent = g ? Number(g[1]) + 1 : 0; } else if (r.ok) { await ytDone(env, me, pub, j.vid, v, await r.json(), tok); continue; } else if (r.status === 404 || r.status === 410) { await patch(env, me, { url: '', sent: 0 }); continue; }
      }
      while (Date.now() < end && calls < 9) {
        calls++; const n = Math.min(YT.part, size - sent); await patch(env, me, { lock: Date.now() + 5 * 60e3, sent });
        await patch(env, pub, { yts: 'up ' + Math.floor(sent / size * 100) });
        const body = st.id === 'r2' ? (await env.VIDS.get(v.key, { range: { offset: sent, length: n } })).body : (await s3(env, st, 'GET', v.key, { headers: { range: 'bytes=' + sent + '-' + (sent + n - 1) } })).body;
        const fx = new FixedLengthStream(n), go = body.pipeTo(fx.writable); go.catch(() => {});
        const r = await fetch(up, { method: 'PUT', headers: { 'content-range': 'bytes ' + sent + '-' + (sent + n - 1) + '/' + size }, body: fx.readable }); await go;
        if (r.status === 308) { const g = (r.headers.get('range') || '').match(/-(\d+)$/); sent = g ? Number(g[1]) + 1 : 0; continue; }
        if (!r.ok) throw new Error('YouTube said ' + r.status + ' ' + (await r.text()).slice(0, 160));
        await ytDone(env, me, pub, j.vid, v, await r.json(), tok); break;
      }
      await patch(env, me, { lock: 0, sent });
    } catch (e) { const t = (Number(j.tries) || 0) + 1; await patch(env, me, { tries: t, lock: 0, err: String(e.message || e).slice(0, 200), st: t >= 6 ? 'err' : 'go' }); if (t >= 6) await patch(env, pub, { yts: 'err' }); }
    return; // one video at a time
  }
}
async function ytDone(env, me, pub, id, v, j, tok) {
  await patch(env, me, { st: 'done', yt: j.id, url: '' }); await patch(env, pub, { yt: j.id, yts: 'done' }); await ytIds(env, id, j.id);
  if (v.thk) try { const st = storeOf(env, v.thst || v.store), p = st.id === 'r2' ? await env.VIDS.get(v.thk) : await s3(env, st, 'GET', v.thk); await fetch(ytApi(env) + '/upload/youtube/v3/thumbnails/set?videoId=' + j.id, { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'image/jpeg' }, body: await p.arrayBuffer() }); } catch (e) {}
}
async function ytViews(env, force) { // about once an hour: the YouTube views, shown together with ours
  if (!env.YT_ID || !force && new Date().getUTCMinutes() >= 5) return; const m = await ytIds(env), ids = [...new Set(Object.values(m))]; if (!ids.length) return; const tok = await ytToken(env); if (!tok) return; const n = {};
  for (let i = 0; i < Math.min(ids.length, 500); i += 50) { const j = await (await fetch(ytApi(env) + '/youtube/v3/videos?part=statistics&id=' + ids.slice(i, i + 50).join(','), { headers: { authorization: 'Bearer ' + tok } })).json(); if (!j.items) return; for (const x of j.items) n[x.id] = Number((x.statistics || {}).viewCount) || 0; }
  await patch(env, ytName(env, 'tv_settings/views'), { y: JSON.stringify(Object.fromEntries(Object.entries(m).filter(([, y]) => n[y] !== undefined).map(([k, y]) => [k, n[y]]))) });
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
// ---- paper form reading: the photo is read by Cloudflare's AI and then dropped ----
async function scanForm(env, b) {
  if (!env.AI) return { ok: false, error: 'no ai' };
  const imgs = (Array.isArray(b.images) ? b.images : []).map(String).filter(u => /^data:image\/(jpeg|png|webp);base64,/.test(u) && u.length < 4e6).slice(0, 2);
  const flds = (Array.isArray(b.fields) ? b.fields : []).slice(0, 80).map(f => ({ key: String(f.key || '').slice(0, 40), label: String(f.label || '').slice(0, 160), type: String(f.type || 'text').slice(0, 12), options: Array.isArray(f.options) ? f.options.map(String).slice(0, 20) : undefined })).filter(f => f.key);
  if (!imgs.length || !flds.length) return { ok: false, error: 'empty' };
  const what = b.kind === 'partner' ? 'partnership form' : 'membership form';
  const prompt = `These are photos of a filled-in paper ${what} of The PriestNation church. Read what the person wrote or ticked, including handwriting.
Return ONLY one JSON object, no other words. Use exactly these keys; leave a key out when that part of the form is blank or you cannot read it. Never guess or invent.
Rules: dates as YYYY-MM-DD (the form writes DD / MM / YYYY); months as YYYY-MM; phone numbers as digits (keep a leading + or 0); names in capital letters as written;
"choice" keys must be one of the listed options exactly; "multi" keys are an array of the ticked options (exact text); "yesno" keys are true when the box is ticked.
Fields:
` + flds.map(f => `- ${f.key} (${f.type}${f.options ? ': ' + f.options.join(' | ') : ''}): ${f.label}`).join('\n');
  const content = [{ type: 'text', text: prompt }].concat(imgs.map(u => ({ type: 'image_url', image_url: { url: u } })));
  const tried = [];
  for (const model of ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/google/gemma-3-12b-it', '@cf/mistralai/mistral-small-3.1-24b-instruct']) {
    try {
      const r = await env.AI.run(model, { messages: [{ role: 'user', content }], max_tokens: 2500, temperature: 0.1 });
      let text = r && (r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content));
      if (text && typeof text === 'object') return { ok: true, values: text, model };
      text = String(text || ''); const m = text.match(/\{[\s\S]*\}/);
      if (m) { try { return { ok: true, values: JSON.parse(m[0]), model }; } catch (e) { tried.push(model + ' bad json'); continue; } }
      tried.push(model + ' empty');
    } catch (e) { tried.push(model + ' ' + String(e.message || e).slice(0, 100)); }
  }
  return { ok: false, error: 'not read', tried };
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
// a room can open by itself on its days and times (Ghana time = UTC); "End meeting" skips today's time
function roomAuto(r) { const a = r.auto || {}, ms = Date.now(), day = Math.floor(ms / 864e5), min = Math.floor(ms / 6e4) % 1440, dow = (day + 4) % 7;
  return a.on === true && r.skip !== day && (!Array.isArray(a.days) || !a.days.length || a.days.includes(dow)) && min >= (a.f || 0) && min < (a.t || 0); }
// ---------- CW Studios reminders: everyone who turned reminders on is in one FCM topic, so one send reaches them all ----------
async function cwTopicAdd(env, token) {
  const tok = await accessToken(env);
  const r = await fetch('https://iid.googleapis.com/iid/v1:batchAdd', { method: 'POST', headers: { authorization: 'Bearer ' + tok, access_token_auth: 'true', 'content-type': 'application/json' }, body: JSON.stringify({ to: '/topics/cw', registration_tokens: [token] }) });
  return r.ok;
}
async function cwSend(env, n) {
  const tok = await accessToken(env);
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${project(env)}/messages:send`, { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' },
    body: JSON.stringify({ message: { topic: 'cw', data: { title: String(n.title || 'CW Studios').slice(0, 80), body: String(n.body || '').slice(0, 240), url: String(n.url || '#home').slice(0, 120), tag: 'cw' + Date.now(), kind: 'cw' }, webpush: { headers: { Urgency: 'high', TTL: '21600' } } } }) });
  return r.ok;
}
// reminders the media team set for later go out on the 5-minute check (a few per run, as the free plan allows)
async function runCwNotes(env) {
  const r = await fs(env, ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'tv_notes' }],
    where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'LESS_THAN_OR_EQUAL', value: { timestampValue: new Date().toISOString() } } }, limit: 3 } }) });
  const rows = await r.json().catch(() => []);
  for (const x of (Array.isArray(rows) ? rows : []).filter(x => x.document)) { const n = fields(x.document); await cwSend(env, n).catch(() => {}); await del(env, x.document.name); }
}
async function rtcRoute(req, env) {
  const b = await req.json().catch(() => ({})), t = await readTok(env, b.tok);
  if (!t || t.t !== 'rtc') return json({ ok: false, error: 'expired' }, 401);
  const body = b.body || {}, P = '/sessions/' + t.s, list = a => (Array.isArray(a) ? a : []).slice(0, 60);
  let r;
  if (t.ro && b.op === 'tracks' && list(body.tracks).some(x => x.location !== 'remote')) return json({ ok: false, error: 'listen' }, 403);
  if (b.op === 'tracks') r = await rtc(env, 'POST', P + '/tracks/new', { sessionDescription: sdpOf(body.sessionDescription), tracks: list(body.tracks).map(x => x.location === 'remote'
    ? { location: 'remote', sessionId: String(x.sessionId || '').slice(0, 100), trackName: String(x.trackName || '').slice(0, 80) }
    : { location: 'local', mid: String(x.mid || ''), trackName: String(x.trackName || '').slice(0, 80) }) });
  else if (b.op === 'reneg') r = await rtc(env, 'PUT', P + '/renegotiate', { sessionDescription: sdpOf(body.sessionDescription) });
  else if (b.op === 'close') r = await rtc(env, 'PUT', P + '/tracks/close', { sessionDescription: sdpOf(body.sessionDescription), tracks: list(body.tracks).map(x => ({ mid: String(x.mid || '') })), force: !!body.force });
  else return json({ ok: false }, 400);
  return json(r.j, r.status < 500 ? 200 : 502);
}
// ---------- Guest links: outsiders register with an email and watch the live service from their own private link ----------
// Nobody joins or downloads anything. The link is sent to the email only, works on one phone or computer at a time,
// and a new device must type a 6-digit code sent to the same email. Media team: /tv/ev/list, save, guests, invite, remove.
const EV_SITE = 'https://tv.thepriestnation.org';
const EV0 = { doors2027: { title: 'DOORS OF 2027', sub: 'The Breakthrough Service', at: '2026-12-29T21:00:00Z', by: 'Sir Theophilus Newman', path: '/doors', img: '/doors/flyer.jpg', on: 1 } };
const evId = s => { s = String(s || ''); return /^[a-z0-9-]{3,40}$/.test(s) ? s : ''; };
const evMail = s => { s = String(s || '').trim().toLowerCase(); return s.length <= 120 && /^[^\s@<>"',;:()\\]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(s) ? s : ''; };
const evName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/https?:\S*|www\.\S*/gi, '').replace(/\s+/g, ' ').trim().slice(0, 60);
const evEsc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const evDoc = (env, p) => `projects/${project(env)}/databases/(default)/documents/${p}`;
const evCache = new Map();
async function evGet(env, id) {
  const c = evCache.get(id); if (c && c.t > Date.now() - 20000) return c.v;
  const d = await getDoc(env, 'tv_events/' + id); let v = d || EV0[id] ? { ...(EV0[id] || {}), ...(d || {}), id } : null; if (v) { delete v.name; if (!Date.parse(v.at)) v = null; }
  evCache.set(id, { t: Date.now(), v }); return v;
}
const evPath = e => e.path || '/e/' + e.id;
const evWhen = at => { const D = new Date(at), H = D.getUTCHours(), m = D.getUTCMinutes(); return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][D.getUTCDay()] + ' ' + D.getUTCDate() + ' ' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][D.getUTCMonth()] + ', ' + (H % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (H < 12 ? 'am' : 'pm') + ' GMT'; };
const EV_EARLY = 45 * 60e3, EV_LATE = 8 * 3600e3; // the stream opens 45 minutes before and closes 8 hours after the start
const evOver = e => Number(e.on) === 0 || Date.now() > Date.parse(e.at) + EV_LATE;
const evShut = e => e.reg !== undefined && Number(e.reg) === 0; // registration closed: links already sent keep working
const evPub = e => ({ id: e.id, title: e.title || '', sub: e.sub || '', by: e.by || '', at: Date.parse(e.at), when: evWhen(e.at), img: e.img || '', over: evOver(e), closed: evShut(e), room: e.room ? 1 : 0 });
const evGid = async (id, email) => id + '_' + (await hex(email)).slice(0, 24).toLowerCase();
const evKey = async (env, gid) => gid.split('_')[1] + '.' + await hmacHex(env, 'guest:' + gid);
const evLink = async (env, e, gid) => EV_SITE + evPath(e) + '#k=' + await evKey(env, gid);
async function evFromKey(env, id, k) { const [h, sig] = String(k || '').split('.'); if (!/^[0-9a-f]{24}$/.test(h || '')) return ''; const gid = id + '_' + h; return sameKey(sig, await hmacHex(env, 'guest:' + gid)) ? gid : ''; }
const evHits = new Map(); // slows down anyone sending the form again and again from one connection
function evBusy(req, max) { const ip = (req.headers.get('cf-connecting-ip') || '?') + max, now = Date.now(), a = (evHits.get(ip) || []).filter(t => t > now - 600e3); a.push(now); evHits.set(ip, a); if (evHits.size > 5000) evHits.clear(); return a.length > max; }
async function evAdd(env, path, field) { await fs(env, ':commit', { method: 'POST', body: JSON.stringify({ writes: [{ transform: { document: evDoc(env, path), fieldTransforms: [{ fieldPath: field, increment: { integerValue: '1' } }] } }] }) }); }
async function evSendLink(env, e, gid, name, email) {
  const link = await evLink(env, e, gid), first = name.split(' ')[0] || 'Friend', img = /^https:/.test(e.img || '') ? e.img : e.img ? EV_SITE + e.img : '';
  const rm = !!e.room, W = rm ? { where: 'online, a video and voice meeting', at: 'the time of the meeting', go: 'Join the meeting', on: 'Online, video and voice', what: 'join' } : { where: 'live on CCW Studios', at: 'the time of the service', go: 'Watch the service', on: 'Live on CCW Studios', what: 'watch' };
  const text = `Hello ${first},\n\nYou are registered for ${e.title}${e.sub ? ' (' + e.sub + ')' : ''}.\n\nWhen: ${evWhen(e.at)}\nWhere: ${W.where}\n\nThis is your private link to ${W.what}:\n${link}\n\nOpen it at ${W.at}. There is nothing to download and no account to make.\nThe link is only for you and works on one phone or computer at a time, so please don't share it. A friend can register here: ${EV_SITE + evPath(e)}\n\nWe look forward to being with you.\n\nThe PriestNation`;
  const html = `<div style="background:#f3f4f6;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1b2430"><div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden">${img ? `<img src="${evEsc(img)}" alt="${evEsc(e.title)}" width="520" style="display:block;width:100%;height:auto">` : ''}<div style="padding:26px 26px 30px;font-size:16px;line-height:1.55"><p style="margin:0 0 14px">Hello ${evEsc(first)},</p><p style="margin:0 0 14px">You are registered for <b>${evEsc(e.title)}</b>${e.sub ? ', ' + evEsc(e.sub) : ''}.</p><p style="margin:0 0 20px"><b>${evEsc(evWhen(e.at))}</b><br>${W.on}</p><p style="margin:0 0 22px"><a href="${evEsc(link)}" style="display:inline-block;background:#f9a55a;color:#1b2430;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:10px">${W.go}</a></p><p style="margin:0 0 14px">Open it at ${W.at}. There is nothing to download and no account to make.</p><p style="margin:0 0 20px;color:#5a6472;font-size:14px">This link is only for you and works on one phone or computer at a time, so please don't share it. A friend can <a href="${EV_SITE + evPath(e)}" style="color:#1b2430">register here</a>.</p><p style="margin:0">The PriestNation</p></div></div></div>`;
  const subject = 'Your link: ' + e.title + ', ' + evWhen(e.at);
  try { await mail(env, email, subject, text, '', html); return true; }
  catch (err) { // could not go now: the 5-minute check tries again
    console.log('guest mail', String(err.message || err).slice(0, 200)); if (/resend: /.test(String(err.message))) return false;
    await patch(env, evDoc(env, 'outbox/ev_' + gid), { channel: 'email', to: email, subject, body: text, status: 'pending', sendAt: new Date(Date.now() + 60e3) }); return true;
  }
}
async function evPut(env, e, name, email, extra) { // adds a guest (or finds them) and sends their link, at most 4 times
  const gid = await evGid(e.id, email), old = await getDoc(env, 'tv_guests/' + gid), now = Date.now();
  if (old && Number(old.off) === 1 && !extra) return { ok: true }; // removed by the media team: nothing is sent, nothing is said
  if (old && !extra && (Number(old.sent) >= 4 || Date.parse(old.sentAt) > now - 90e3)) return { ok: true };
  const g = { ev: e.id, name, email, sentAt: new Date(), sent: (old ? Number(old.sent) || 0 : 0) + 1, ...(old ? {} : { at: new Date() }), ...(extra || {}) };
  await patch(env, evDoc(env, 'tv_guests/' + gid), g); if (!old) await evAdd(env, 'tv_events/' + e.id + '_n', 'n').catch(() => {});
  if (!(await evSendLink(env, e, gid, name, email))) return { ok: false, error: 'mail' };
  return { ok: true };
}
// ---- live chat for guests: the same chat the members have under the live service ----
// Few reads: this server keeps the last messages for a moment, asks only for newer ones, and reads the whole list again every minute (so deleted messages go away).
const evChat = { id: '', idAt: 0, list: [], at: 0, full: 0, busy: null };
async function evChatId(env) {
  if (evChat.idAt > Date.now() - 60e3) return evChat.id; const L = (await query(env, 'tv_videos', [eq('src', 'cw')], 20)).filter(v => v.st === 'pub' && String(v.live) === 'true' && String(v.chat) === 'true').sort((a, z) => String(z.at || '').localeCompare(String(a.at || '')));
  const id = L[0] ? L[0].id : ''; if (id !== evChat.id) { evChat.list = []; evChat.full = 0; evChat.at = 0; } evChat.id = id; evChat.idAt = Date.now(); return id;
}
const evGuestTag = ' (Guest)';
async function evChatLoad(env, force) {
  const id = await evChatId(env); if (!id) return null; if (!force && evChat.at > Date.now() - 6000) return evChat.list; if (evChat.busy) return evChat.busy;
  evChat.busy = (async () => {
    const all = evChat.full < Date.now() - 60e3, last = evChat.list.length ? evChat.list[evChat.list.length - 1].ts : '';
    const r = await fs(env, '/tv_chat/' + id + ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'm' }], ...(all || !last ? {} : { where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN', value: { timestampValue: last } } } }), orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }], limit: 40 } }) });
    if (!r.ok) throw new Error('chat ' + r.status); const rows = (await r.json()).filter(x => x.document).map(x => { const f = fields(x.document); return { i: x.document.name.split('/').pop(), n: String(f.n || 'Someone').slice(0, 80), m: String(f.m || '').slice(0, 300), u: String(f.u || ''), ts: String(f.at || '') }; }).reverse();
    const have = new Set(rows.map(m => m.i)); evChat.list = (all || !last ? rows : evChat.list.filter(m => !have.has(m.i)).concat(rows)).slice(-40); evChat.at = Date.now(); if (all || !last) evChat.full = Date.now(); return evChat.list;
  })().finally(() => { evChat.busy = null; });
  return evChat.busy;
}
const evLinks = /https?:|www\.|\b[a-z0-9-]+\.(com|org|net|io|me|co|ly|gh|ng|app|info|xyz|link|site|online|shop|tv)\b/i;
const evSaid = new Map();
async function evSay(env, gid, name, text) {
  const m = String(text || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300); if (!m) return 'empty';
  if (evLinks.test(m)) return 'links';
  if (evSaid.get(gid) > Date.now() - 4000) return 'slow'; evSaid.set(gid, Date.now()); if (evSaid.size > 3000) evSaid.clear();
  const id = await evChatId(env); if (!id) return 'off';
  const r = await fs(env, ':commit', { method: 'POST', body: JSON.stringify({ writes: [{ update: { name: evDoc(env, 'tv_chat/' + id + '/m/' + crypto.randomUUID().replace(/-/g, '').slice(0, 20)), fields: { u: { stringValue: 'guest:' + gid.split('_')[1] }, n: { stringValue: (name || 'Friend').slice(0, 60) + evGuestTag }, m: { stringValue: m } } }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }] }) });
  if (!r.ok) throw new Error('say ' + r.status); return '';
}
// ---- guests in a room meeting: the server writes for them, so guests never touch the church database ----
const evTalk = e => e.talk === undefined || Number(e.talk) === 1;
const evRooms = new Map(); // what this server read a moment ago, shared by every guest in the room, so few reads are used
function evRc(room) { let c = evRooms.get(room); if (!c) { if (evRooms.size > 50) evRooms.clear(); evRooms.set(room, c = { d: null, dAt: 0, p: [], pAt: 0, m: [], mAt: 0, mFull: 0, busy: {} }); } return c; }
const evOnce = (c, k, f) => c.busy[k] || (c.busy[k] = f().finally(() => { c.busy[k] = null; }));
async function evRoomDoc(env, room) { const c = evRc(room); if (c.dAt > Date.now() - 6000) return c.d; return evOnce(c, 'd', async () => { c.d = await getDocDeep(env, 'tv_rooms/' + room); c.dAt = Date.now(); return c.d; }); }
async function evRoomOn(env, room) { const d = await evRoomDoc(env, room); return !!(d && d.on !== false && d.live === true); }
async function evRoomPeople(env, room, force) { const c = evRc(room); if (!force && c.pAt > Date.now() - 4500) return c.p; return evOnce(c, 'p', async () => {
  const r = await fs(env, '/tv_rooms/' + room + '/p?pageSize=100'); if (!r.ok) throw new Error('people ' + r.status); c.p = ((await r.json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, valDeep(v)])) })); c.pAt = Date.now(); return c.p; }); }
async function evRoomChat(env, room, from, force) { const c = evRc(room); if (!force && c.mAt > Date.now() - 4500) return c.m; return evOnce(c, 'm', async () => {
  const all = c.mFull < Date.now() - 60e3 || !c.m.length || c.from !== from, last = all ? from : c.m[c.m.length - 1].ts;
  const r = await fs(env, '/tv_rooms/' + room + ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'm' }], where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN', value: { timestampValue: last } } }, orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }], limit: 40 } }) });
  if (!r.ok) throw new Error('rchat ' + r.status); const rows = (await r.json()).filter(x => x.document).map(x => { const f = fields(x.document); return { i: x.document.name.split('/').pop(), n: String(f.n || 'Someone').slice(0, 80), m: String(f.m || '').slice(0, 500), u: String(f.u || ''), ts: String(f.at || '') }; }).reverse();
  const have = new Set(rows.map(m => m.i)); c.m = (all ? rows : c.m.filter(m => !have.has(m.i)).concat(rows)).slice(-40); c.mAt = Date.now(); c.from = from; if (all) c.mFull = Date.now(); return c.m; }); }
const evPdoc = (e, gid) => 'tv_rooms/' + e.room + '/p/g_' + gid.split('_')[1];
async function evPset(env, p, o, make) { const q = Object.keys(o).map(k => 'updateMask.fieldPaths=' + k).join('&') + (make ? '' : '&currentDocument.exists=true'); const r = await fs(env, '/' + p + '?' + q, { method: 'PATCH', body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fv(v)])) }) }); return r.ok; }
const evOkG = new Map(); // guests checked in the last minute
async function evRoom(env, e, gid, dev, b) {
  if (!e.room) return { ok: false, error: 'none' }; const op = String(b.op || ''), P = evPdoc(e, gid), me = P.split('/').pop();
  if (op === 'leave') { await fs(env, '/' + P, { method: 'DELETE' }); evRc(e.room).pAt = 0; return { ok: true }; }
  if (evOver(e) || Date.now() < Date.parse(e.at) - EV_EARLY || !(await evRoomOn(env, e.room))) return { ok: true, off: true };
  let g = evOkG.get(gid); if (!g || g.t < Date.now() - 60e3 || op !== 'sync' || g.dev !== dev) { const d = await getDoc(env, 'tv_guests/' + gid); if (!d || Number(d.off) === 1 || (d.dev && d.dev !== dev)) { evOkG.delete(gid); return { ok: false, error: 'pass' }; } g = { t: Date.now(), dev, name: String(d.name || 'Friend') }; if (evOkG.size > 3000) evOkG.clear(); evOkG.set(gid, g); }
  const talk = evTalk(e), name = g.name.slice(0, 60) + evGuestTag;
  if (op === 'join') {
    if (!env.RTC_APP || !env.RTC_TOKEN) return { ok: false, error: 'off' };
    const s = await rtc(env, 'POST', '/sessions/new'); if (!s.j.sessionId) return { ok: false, error: 'busy' };
    await evPset(env, P, { name, sid: s.j.sessionId, a: '', v: '', mic: false, cam: false, hand: false, g: gid, at: new Date() }, true); const c = evRc(e.room); c.pAt = 0;
    return { ok: true, sid: s.j.sessionId, talk: talk ? 1 : 0, me, tok: await signTok(env, { t: 'rtc', s: s.j.sessionId, r: e.room, u: me, ro: talk ? 0 : 1, exp: Math.floor(Date.now() / 1000) + 9 * 3600 }) };
  }
  if (op !== 'sync') return { ok: false, error: 'op' };
  const S = b.set && typeof b.set === 'object' ? b.set : null, o = {}; let error = '';
  if (S) { for (const k of ['mic', 'cam', 'hand']) if (k in S) o[k] = !!S[k] && (k === 'hand' || talk); for (const k of ['a', 'v']) if (k in S && talk && /^[a-z0-9]{0,20}$/.test(String(S[k]))) o[k] = String(S[k]); }
  let gone = false; if (S || b.beat) { gone = !(await evPset(env, P, { ...o, at: new Date() }, false)); evRc(e.room).pAt = 0; }
  if (b.say !== undefined) {
    const m = String(b.say || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!m) error = 'empty'; else if (evLinks.test(m)) error = 'links'; else if (evSaid.get(gid) > Date.now() - 3000) error = 'slow';
    else { evSaid.set(gid, Date.now()); if (!(await evPset(env, 'tv_rooms/' + e.room + '/m/' + crypto.randomUUID().replace(/-/g, '').slice(0, 20), { u: me, n: name, m, at: new Date(Date.now()) }, true))) error = 'server'; }
  }
  const d = await evRoomDoc(env, e.room), from = d && Date.parse(d.liveAt) ? new Date(d.liveAt).toISOString() : new Date(Date.parse(e.at) - EV_EARLY).toISOString(); // nothing written before this meeting is shown to guests
  const [L, M] = await Promise.all([evRoomPeople(env, e.room), evRoomChat(env, e.room, from, b.say !== undefined && !error)]), fresh = x => x.sid && Date.parse(x.at) > Date.now() - 110e3, mine = L.find(x => x.id === me);
  return { ok: true, error, gone: gone || undefined, name: String((d && d.name) || e.title), mv: d && d.mv != null ? Number(d.mv) : 40, me: mine ? { mm: Number(mine.mm) || 0, hand: !!mine.hand } : null,
    people: L.filter(x => x.id !== me && fresh(x)).map(x => ({ id: x.id, name: String(x.name || '').slice(0, 80), sid: x.sid, a: x.a || '', v: x.v || '', mu: x.mu || '', mic: !!x.mic, cam: !!x.cam, hand: !!x.hand })), chat: M.map(m => ({ i: m.i, n: m.n, m: m.m, me: m.u === me })) };
}
async function evRoute(req, env, path) {
  try {
    const raw = await req.text(); if (raw.length > 4000) return json({ ok: false }, 413);
    const b = JSON.parse(raw), id = evId(b.id), e = id && await evGet(env, id); if (!e) return json({ ok: false, error: 'none' }, 404);
    if (path === '/tv/ev/info') return json({ ok: true, ev: evPub(e) });
    if (path === '/tv/ev/join') {
      if (evOver(e)) return json({ ok: false, error: 'over' }); if (evShut(e)) return json({ ok: false, error: 'closed' }); if (b.web) return json({ ok: true }); // the hidden box only robots fill
      const name = evName(b.name), email = evMail(b.email); if (name.length < 2) return json({ ok: false, error: 'name' }, 400); if (!email) return json({ ok: false, error: 'email' }, 400);
      if (evBusy(req, 25)) return json({ ok: false, error: 'slow' }, 429);
      const c = await getDoc(env, 'tv_events/' + id + '_n'); if (c && Number(c.n) >= (Number(e.max) || 500)) return json({ ok: false, error: 'full' });
      return json(await evPut(env, e, name, email));
    }
    // everything below needs the private link
    const dev = String(b.dev || ''); if (!/^[a-z0-9]{16,40}$/.test(dev)) return json({ ok: false }, 400);
    const live = async () => { // is it on, and where
      const t = Date.parse(e.at), now = Date.now(); if (evOver(e)) return { state: 'over' }; if (now < t - EV_EARLY) return { state: 'wait' }; if (e.room) return await evRoomOn(env, e.room) ? { state: 'room', talk: evTalk(e) ? 1 : 0 } : { state: 'wait', soon: true };
      const st = await cwLive(env); return st.on ? { state: 'live', ...(await liveLinks(env, st)) } : { state: 'wait', soon: true };
    };
    const pass = b.pass ? await readTok(env, b.pass).catch(() => null) : null;
    if (path === '/tv/ev/chat') { // only with a pass that was checked in the last 10 minutes, and only while the service is open
      if (!pass || pass.t !== 'ev' || pass.e !== id || pass.d !== dev || !pass.g) return json({ ok: false, error: 'pass' }, 403);
      if (evOver(e) || Date.now() < Date.parse(e.at) - EV_EARLY) return json({ ok: true, off: true });
      let error = ''; if (b.say !== undefined) { const g = await getDoc(env, 'tv_guests/' + pass.g); if (!g || Number(g.off) === 1 || (g.dev && g.dev !== dev)) return json({ ok: false, error: 'pass' }, 403); error = await evSay(env, pass.g, g.name, b.say); }
      const L = await evChatLoad(env, b.say !== undefined && !error); if (!L) return json({ ok: true, off: true }); const me = 'guest:' + pass.g.split('_')[1];
      return json({ ok: !error, error, list: L.map(m => ({ i: m.i, n: m.n, m: m.m, me: m.u === me })) });
    }
    if (path === '/tv/ev/room') { if (!pass || pass.t !== 'ev' || pass.e !== id || pass.d !== dev || !pass.g) return json({ ok: false, error: 'pass' }, 403); return json(await evRoom(env, e, pass.g, dev, b)); }
    if (path === '/tv/ev/in' && pass && pass.t === 'ev' && pass.e === id && pass.d === dev) return json({ ok: true, ...(await live()) }); // checked in the last 10 minutes
    const gid = await evFromKey(env, id, b.k); if (!gid) return json({ ok: false, error: 'link' }, 403);
    const g = await getDoc(env, 'tv_guests/' + gid); if (!g || Number(g.off) === 1) return json({ ok: false, error: 'link' }, 403);
    const doc = evDoc(env, 'tv_guests/' + gid), hide = String(g.email).replace(/^(.{1,2})[^@]*/, '$1***');
    const enter = async () => json({ ok: true, name: String(g.name || '').split(' ')[0], ev: evPub(e), pass: await signTok(env, { t: 'ev', e: id, d: dev, g: gid, exp: Math.floor(Date.now() / 1000) + 600 }), ...(await live()) });
    if (path === '/tv/ev/in') {
      if (g.dev && g.dev !== dev) return json({ ok: false, error: 'device', mail: hide, moved: !!b.pass });
      if (!g.dev) await patch(env, doc, { dev, seen: new Date() }); else if (!(Date.parse(g.seen) > Date.now() - 1800e3)) await patch(env, doc, { seen: new Date() });
      return enter();
    }
    if (path === '/tv/ev/code') { // a new phone or computer: a code goes to the same email
      if (Number(g.codes) >= 6) return json({ ok: false, error: 'many' }); if (Date.parse(g.codeAt) > Date.now() - 60e3) return json({ ok: true, mail: hide });
      const n = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
      await patch(env, doc, { code: await hex(gid + ':' + n), codeAt: new Date(), codes: (Number(g.codes) || 0) + 1, tries: 0 });
      await mail(env, g.email, n + ' is your code for ' + e.title, `Your code is ${n}\n\nType it on the page to ${e.room ? 'join' : 'watch'} ${e.title} on this device. It works for 15 minutes. The other device will stop.\n\nIf you did not ask for this, you can ignore this email.\n\nThe PriestNation`);
      return json({ ok: true, mail: hide });
    }
    if (path === '/tv/ev/move') {
      if (!g.code || Number(g.tries) >= 6 || !(Date.parse(g.codeAt) > Date.now() - 15 * 60e3)) return json({ ok: false, error: 'old' });
      if (!sameKey(await hex(gid + ':' + String(b.code || '').replace(/\D/g, '')), g.code)) { await patch(env, doc, { tries: (Number(g.tries) || 0) + 1 }); return json({ ok: false, error: 'code' }); }
      await patch(env, doc, { dev, code: '', tries: 0, seen: new Date() }); return enter();
    }
    return json({ ok: false }, 404);
  } catch (err) { console.log('ev', String(err.message || err)); return json({ ok: false, error: 'server' }, 500); }
}
async function evStaff(env, b, path) { // the media team, from CCW Host
  if (path === '/tv/ev/list') {
    const rows = await query(env, 'tv_events', [], 100), n = {}, all = { ...EV0 }; rows.forEach(r => { if (/_n$/.test(r.id)) n[r.id.slice(0, -2)] = Number(r.n) || 0; else all[r.id] = { ...(all[r.id] || {}), ...r }; });
    return json({ ok: true, evs: Object.keys(all).map(id => ({ ...evPub({ ...all[id], id }), on: Number(all[id].on) !== 0, rid: all[id].room || '', talk: evTalk(all[id]) ? 1 : 0, max: Number(all[id].max) || 500, n: n[id] || 0, link: EV_SITE + evPath({ ...all[id], id }) })).sort((a, z) => z.at - a.at) });
  }
  if (path === '/tv/ev/save') {
    const title = evName(b.title), at = Date.parse(b.at); if (!title || !at) return json({ ok: false, error: 'input' }, 400);
    const id = evId(b.id) || (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'service') + '-' + Math.random().toString(36).slice(2, 6);
    await patch(env, evDoc(env, 'tv_events/' + id), { title, sub: evName(b.sub), by: evName(b.by), at: new Date(at), on: b.on === false ? 0 : 1, reg: b.closed ? 0 : 1, max: Math.min(2000, Math.max(1, Math.round(Number(b.max)) || 500)), ...(b.room === undefined ? {} : { room: /^[A-Za-z0-9_-]{1,80}$/.test(b.room || '') ? b.room : '', talk: b.talk === false ? 0 : 1 }), ...(b.share === undefined ? {} : { share: /^https:\/\/[^\s"'<>]+$/.test(b.share || '') ? b.share : '' }), ...(b.img === undefined ? {} : { img: /^(https:\/\/|\/)[^\s"'<>]+$/.test(b.img || '') ? b.img : '' }) }); evCache.delete(id);
    const e = await evGet(env, id); return json({ ok: true, id, link: EV_SITE + evPath(e) });
  }
  const id = evId(b.id), e = id && await evGet(env, id); if (!e) return json({ ok: false, error: 'none' }, 404);
  if (path === '/tv/ev/reg') { await patch(env, evDoc(env, 'tv_events/' + id), { title: e.title || '', at: new Date(e.at), on: 1, reg: b.closed ? 0 : 1 }); evCache.delete(id); return json({ ok: true }); }
  if (path === '/tv/ev/guests') {
    const L = (await query(env, 'tv_guests', [eq('ev', id)], 1000)).sort((a, z) => String(z.at).localeCompare(String(a.at)));
    return json({ ok: true, guests: await Promise.all(L.map(async g => ({ g: g.id, name: String(g.name || ''), email: g.email, at: g.at, seen: g.seen || '', off: Number(g.off) === 1, link: await evLink(env, e, g.id) }))) });
  }
  if (path === '/tv/ev/invite') { if (evOver(e)) return json({ ok: false, error: 'over' }); // the media team types the emails; each person gets their own link
    const P = (Array.isArray(b.people) ? b.people : []).slice(0, 5), out = []; // the free plan allows few outside calls per request, so the app sends them five at a time
    for (const p of P) { const email = evMail(p && p.email); out.push({ email: String(p && p.email || ''), ok: email ? (await evPut(env, e, evName(p.name) || 'Friend', email, { off: 0 }).catch(() => ({ ok: false }))).ok : false }); }
    return json({ ok: true, out });
  }
  if (path === '/tv/ev/remove') { const g = String(b.g || ''); if (!g.startsWith(id + '_') || !/^[a-z0-9-]+_[0-9a-f]{24}$/.test(g)) return json({ ok: false }, 400); await patch(env, evDoc(env, 'tv_guests/' + g), { off: b.back ? 0 : 1 }); evOkG.delete(g); if (e.room && !b.back) { await fs(env, '/' + evPdoc(e, g), { method: 'DELETE' }); evRc(e.room).pAt = 0; } return json({ ok: true }); }
  return json({ ok: false }, 404);
}
// ---------- The guest page itself, for /e/... links: WhatsApp and others read the name, time and flyer from here ----------
let evPage = { at: 0, h: '' };
async function evHtml(req, env, url) {
  if (evPage.at < Date.now() - 120e3 || !evPage.h) { const r = await fetch('https://cw-studios.pages.dev/go/'); if (r.ok) evPage = { at: Date.now(), h: await r.text() }; }
  let h = evPage.h; if (!h) return fetch(req); const id = evId((url.pathname.match(/^\/e\/([^/]+)\/?$/) || [])[1]);
  try {
    const e = id && await evGet(env, id);
    if (e) {
      const t = evEsc(e.title + (e.sub ? ' | ' + e.sub : '')), d = evEsc(evWhen(e.at) + '. Register to ' + (e.room ? 'join the meeting.' : 'watch live.') + ' Nothing to download.'), p = e.share || e.img || '', im = !p ? '' : /^https:/.test(p) ? p : EV_SITE + p;
      const og = '<meta property="og:title" content="' + t + '"><meta property="og:description" content="' + d + '"><meta property="og:type" content="website"><meta property="og:site_name" content="The PriestNation"><meta property="og:url" content="' + EV_SITE + evPath(e) + '"><meta property="og:image" content="' + evEsc(im || EV_SITE + '/icons/icon-512.png') + '">' + (e.share ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/jpeg">' : '') + '<meta name="twitter:card" content="' + (im ? 'summary_large_image' : 'summary') + '">';
      h = h.replace(/<meta property="og:[^>]*>/g, '').replace(/<title>[^<]*<\/title>/, () => '<title>' + t + '</title>' + og).replace(/<meta name="description"[^>]*>/, () => '<meta name="description" content="' + d + '">');
    }
  } catch (err) { console.log('evHtml', String(err.message || err)); }
  return new Response(h, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'same-origin' } });
}
// ---------- A member forgot their PIN: a link goes to the email they saved, and only there ----------
// Emails are kept in tv_mail, which only this server can open. Nobody is told whether a number has an account.
const RS_MAIL = '@members.cwstudios.tv', RS_LIVE = 30 * 60e3;
const rsHide = m => String(m || '').replace(/^(.{1,2})[^@]*/, '$1***');
function rsNums(d) { // the same number written with or without its country code
  d = String(d || '').replace(/\D/g, '').slice(0, 16); const a = [d]; if (/^1[2-9]\d{9}$/.test(d)) a.push(d.slice(1)); else if (/^[2-9]\d{9}$/.test(d)) a.push('1' + d); if (/^\d{9}$/.test(d)) a.push('233' + d); if (/^2330\d{9}$/.test(d)) a.push('233' + d.slice(4)); return a.filter(x => x.length >= 9 && x.length <= 15);
}
async function rsUsers(env, body) { const tok = await accessToken(env), r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project(env)}/accounts:lookup`, { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error('lookup ' + r.status); return (await r.json()).users || []; }
async function rsRoute(req, env, path) {
  try {
    const raw = await req.text(); if (raw.length > 6000) return json({ ok: false }, 413); const b = JSON.parse(raw);
    if (path === '/tv/pin/mail') { // the signed-in member sees or saves their own email
      const who = await tvWho(env, String(b.idToken || '')); if (!who || !who.email.endsWith(RS_MAIL)) return json({ ok: false, error: 'not signed in' }, 401);
      if (b.email === undefined) { const d = await getDoc(env, 'tv_mail/' + who.uid); return json({ ok: true, mail: d && d.email ? rsHide(d.email) : '' }); }
      const email = evMail(b.email); if (!email) return json({ ok: false, error: 'email' }, 400); const r = await patch(env, evDoc(env, 'tv_mail/' + who.uid), { email, at: new Date(), rh: '' }); return json({ ok: r.ok, mail: rsHide(email) });
    }
    if (evBusy(req, 20)) return json({ ok: false, error: 'slow' }, 429);
    if (path === '/tv/pin/ask') {
      const N = rsNums(b.phone); if (!N.length) return json({ ok: false, error: 'phone' }, 400);
      for (const u of await rsUsers(env, { email: N.map(x => x + RS_MAIL) })) {
        const P = 'tv_mail/' + u.localId, d = await getDoc(env, P); if (!d || !d.email) continue; const now = Date.now(), day = Date.parse(d.day) > now - 864e5, n = day ? Number(d.n) || 0 : 0;
        if (Date.parse(d.askAt) > now - 60e3 || n >= 5) break; // at most one a minute and five a day
        const k = [...crypto.getRandomValues(new Uint8Array(20))].map(x => x.toString(16).padStart(2, '0')).join(''), me = await getDoc(env, 'tv_users/' + u.localId), first = evName(me && me.name).split(' ')[0] || 'Friend', link = EV_SITE + '/#reset/' + u.localId + '.' + k;
        await patch(env, evDoc(env, P), { rh: await hex(k), ex: new Date(now + RS_LIVE), askAt: new Date(now), n: n + 1, ...(day ? {} : { day: new Date(now) }) });
        const text = `Hello ${first},\n\nYou asked to reset your PIN for CCW Studios. Open this link to choose a new one:\n${link}\n\nThe link works once, for 30 minutes.\n\nIf you did not ask for this, you can ignore this email. Your PIN stays the same.\n\nThe PriestNation`;
        const html = `<div style="background:#f3f4f6;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#17181c"><div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:14px;padding:28px 26px 30px;font-size:16px;line-height:1.55"><p style="margin:0 0 14px">Hello ${evEsc(first)},</p><p style="margin:0 0 22px">You asked to reset your PIN for CCW Studios. Tap the button to choose a new one.</p><p style="margin:0 0 22px"><a href="${evEsc(link)}" style="display:inline-block;background:#d0ae5c;color:#17130a;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:10px">Choose a new PIN</a></p><p style="margin:0 0 14px">The link works once, for 30 minutes.</p><p style="margin:0 0 20px;color:#5a6472;font-size:14px">If you did not ask for this, you can ignore this email. Your PIN stays the same.</p><p style="margin:0">The PriestNation</p></div></div>`;
        await mail(env, d.email, 'Reset your CCW Studios PIN', text, '', html).catch(e => console.log('reset mail', String(e.message || e).slice(0, 200))); break;
      }
      return json({ ok: true }); // the same answer every time
    }
    const m = String(b.t || '').match(/^([A-Za-z0-9]{10,40})\.([0-9a-f]{40})$/); if (!m) return json({ ok: false, error: 'link' }, 400);
    const P = 'tv_mail/' + m[1], d = await getDoc(env, P); if (!d || !d.rh || !(Date.parse(d.ex) > Date.now()) || !sameKey(await hex(m[2]), d.rh)) return json({ ok: false, error: 'link' });
    if (path === '/tv/pin/look') { const me = await getDoc(env, 'tv_users/' + m[1]); return json({ ok: true, name: evName(me && me.name).split(' ')[0] || '' }); }
    if (path === '/tv/pin/new') {
      const pin = String(b.pin || ''); if (!/^[0-9]{6,12}$/.test(pin)) return json({ ok: false, error: 'pin' }, 400); const u = (await rsUsers(env, { localId: [m[1]] }))[0]; if (!u || !String(u.email || '').endsWith(RS_MAIL)) return json({ ok: false, error: 'link' });
      await tvSetPin(env, m[1], pin); await patch(env, evDoc(env, P), { rh: '' }); return json({ ok: true, login: u.email });
    }
    return json({ ok: false }, 404);
  } catch (e) { console.log('pin', String(e.message || e)); return json({ ok: false, error: 'server' }, 500); }
}
async function tvRoute(req, env, path) {
  try {
    const b = await req.json(), who = await tvWho(env, String(b.idToken || ''));
    if (!who) return json({ ok: false, error: 'not signed in' }, 401);
    if (path === '/tv/play') { const id = String(b.id || ''); if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return json({ ok: false }, 400); const r = await tvPlay(env, who, id, new URL(req.url).origin); return json(r, r.ok ? 200 : (r.error === 'locked' ? 403 : 404)); }
    if (path === '/tv/view') { const id = String(b.id || ''); const r = /^[A-Za-z0-9_-]{1,80}$/.test(id) ? await tvView(env, who, id, b.n) : null; return r ? json(r) : json({ ok: false }, 400); }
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
    if (path === '/tv/push/reg') { // a viewer turned reminders on
      const t = String(b.token || ''); if (t.length < 20 || t.length > 400) return json({ ok: false }, 400);
      return json({ ok: await cwTopicAdd(env, t) });
    }
    if (path === '/tv/room/join') { // may this person come into the room? then a meeting line is opened for them
      const id = String(b.room || ''); if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return json({ ok: false }, 400);
      if (!env.RTC_APP || !env.RTC_TOKEN) return json({ ok: false, error: 'off' }, 503);
      const room = await getDocDeep(env, 'tv_rooms/' + id); if (!room || room.on === false) return json({ ok: false, error: 'gone' }, 404);
      if (room.live !== true && !roomAuto(room)) return json({ ok: false, error: 'notlive' }, 409);
      const staff = await tvStaff(env, who);
      if (!(await tvMay(env, who, { lvl: room.lvl || 'member', id: room.cat || '' }, staff))) return json({ ok: false, error: 'locked' }, 403);
      const s = await rtc(env, 'POST', '/sessions/new'); if (!s.j.sessionId) return json({ ok: false, error: 'busy' }, 502);
      return json({ ok: true, sid: s.j.sessionId, staff, tok: await signTok(env, { t: 'rtc', s: s.j.sessionId, r: id, u: who.uid, exp: Math.floor(Date.now() / 1000) + 10 * 3600 }) });
    }
    if (!(await tvStaff(env, who))) return json({ ok: false, error: 'not allowed' }, 403);
    if (path === '/tv/notify') { if (!String(b.title || '').trim()) return json({ ok: false }, 400); return json({ ok: await cwSend(env, b) }); }
    if (path === '/tv/ai') return json(await aiChat(env, b));
    if (path === '/tv/ai/status') return json(await aiStatus(env));
    if (path === '/tv/yt/status') return json(await ytStatus(env));
    if (path === '/tv/yt/start') { if (!env.YT_ID || !env.YT_SECRET) return json({ ok: false, error: 'not set' }); return json({ ok: true, url: 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: env.YT_ID, redirect_uri: ytBack(req), response_type: 'code', scope: YT.scope, access_type: 'offline', prompt: 'consent', state: await signTok(env, { t: 'yt', exp: Math.floor(Date.now() / 1000) + 1800 }) }) }); }
    if (path === '/tv/yt/off') { await patch(env, ytName(env, YT.doc), { rt: '', ch: '', bad: 0 }); ytTok = null; return json({ ok: true }); }
    if (path === '/tv/yt/send' || path === '/tv/yt/link') { const id = String(b.id || ''); if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return json({ ok: false }, 400); if (path === '/tv/yt/send') return json(await ytSend(env, id, String(b.vis || ''))); const y = ytId(b.yt); if (b.yt && !y) return json({ ok: false, error: 'link' }); await patch(env, ytName(env, 'tv_videos/' + id), { yt: y, yts: y ? 'done' : '' }); await ytIds(env, id, y); if (y) await ytViews(env, true).catch(() => {}); return json({ ok: true, yt: y }); }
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
    if (path.startsWith('/tv/ev/')) return evStaff(env, b, path);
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
    if (url.pathname === '/tv/hls/put/in' && req.method === 'POST') return liveIn(req, env); // the same, for networks that block the first address
    if (url.pathname.startsWith('/tv/hls/put/') && req.method === 'PUT') { try { return await livePut(req, env, ctx, url); } catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); } }
    if (url.hostname === 'tv.thepriestnation.org' && url.pathname.startsWith('/tv/hls/') && (req.method === 'GET' || req.method === 'HEAD')) return liveHls(req, env, ctx, url);
    if (url.hostname === 'tv.thepriestnation.org') return url.pathname.startsWith('/e/') && (req.method === 'GET' || req.method === 'HEAD') ? evHtml(req, env, url) : fetch(req);
    if (url.pathname === '/' ) return json({ ok: true, service: 'TPN reminders' });
    if (url.pathname === '/tv/yt/back' && req.method === 'GET') return ytBackPage(req, env, url);
    if (url.pathname === '/tv/live-in' && req.method === 'POST') return liveIn(req, env);
    if (url.pathname.startsWith('/tv/hls/') && (req.method === 'GET' || req.method === 'HEAD')) return liveHls(req, env, ctx, url);
    if (url.pathname.startsWith('/cw/') && req.method === 'POST') return cwRoute(req, env, url.pathname);
    if (url.pathname === '/tv/up/part' && req.method === 'POST') { try { return await upPart(req, env, url); } catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); } }
    if ((url.pathname.startsWith('/tv/f/') || url.pathname.startsWith('/tv/t/')) && (req.method === 'GET' || req.method === 'HEAD')) return serveFile(req, env, url);
    if (url.pathname === '/pp/ipn' && req.method === 'POST') { try { return await paypalIpn(req, env); } catch (e) { return new Response('', { status: 500 }); } }
    if (url.pathname === '/rtc' && req.method === 'POST') { try { return await rtcRoute(req, env); } catch (e) { return json({ ok: false }, 500); } }
    if (/^\/tv\/ev\/(info|join|in|code|move|chat|room)$/.test(url.pathname) && req.method === 'POST') return evRoute(req, env, url.pathname);
    if (/^\/tv\/pin\/(mail|ask|look|new)$/.test(url.pathname) && req.method === 'POST') return rsRoute(req, env, url.pathname);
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
    if (url.pathname === '/scan' && req.method === 'POST') { // read a photographed paper form with Cloudflare's AI (the photo is not kept)
      try {
        const b = await req.json(), email = await whoIs(env, String(b.idToken || ''));
        if (!email || !(await member(env, 'admin', email) || await member(env, 'treasury', email))) return json({ ok: false, error: 'not allowed' }, 403);
        return json(await scanForm(env, b));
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
  async scheduled(event, env, ctx) { ctx.waitUntil((async () => { await liveStale(env).catch(() => {}); ctx.waitUntil(ytViews(env).catch(() => {}).then(() => ytRun(env)).catch(() => {})); await runCwNotes(env).catch(() => {}); await runOutbox(env); })()); },
};
