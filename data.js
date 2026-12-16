/* TPN Media Studio: sign-in, saving and syncing. Everything is kept in the church database, so a change on one
   device shows on every other device straight away. Pictures go to the church's file storage. */
(function (g) {
  'use strict';
  const D = { demo: /[?&]demo\b/.test(location.search), user: null, staff: false, worker: '' };
  let AUTH, DB;
  const listeners = [];
  D.init = function () {
    if (D.demo) return demoInit();
    firebase.initializeApp(g.TPN_FIREBASE_CONFIG);
    AUTH = firebase.auth(); DB = firebase.firestore();
    try { DB.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) {}
    AUTH.onAuthStateChanged(async u => {
      D.user = u; D.staff = false;
      if (u) {
        const em = (u.email || '').toLowerCase();
        if (em === String(g.TPN_OWNER).toLowerCase()) D.staff = u.emailVerified;
        else try { D.staff = u.emailVerified && (await DB.collection('tv_staff').doc(em).get()).exists; } catch (e) { D.staff = false; }
        DB.collection('settings').doc('app').get().then(d => { if (d.exists) D.worker = (d.data().pushUrl || '').replace(/\/+$/, ''); }).catch(() => {});
      }
      listeners.forEach(f => f(u, D.staff));
    });
  };
  D.onUser = f => listeners.push(f);
  D.signIn = (em, pw) => AUTH.signInWithEmailAndPassword(em.trim(), pw);
  D.reset = em => AUTH.sendPasswordResetEmail(em.trim());
  D.signOut = () => AUTH.signOut();
  // a call to the church server as the signed-in team member
  D.call = async function (path, body) {
    if (D.demo) throw new Error('demo');
    if (!D.worker) { const d = await DB.collection('settings').doc('app').get(); D.worker = ((d.exists && d.data().pushUrl) || '').replace(/\/+$/, ''); }
    if (!D.worker || !AUTH.currentUser) throw new Error('offline');
    const idToken = await AUTH.currentUser.getIdToken();
    const r = await fetch(D.worker + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({}, body, { idToken })) });
    return r.json();
  };
  D.newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  D.watch = function (col, cb) {
    if (D.demo) return demoWatch(col, cb);
    return DB.collection(col).orderBy('upd', 'desc').limit(300).onSnapshot(s => cb(s.docs.map(d => Object.assign({ id: d.id }, d.data()))), e => console.warn(col, e));
  };
  D.watchDoc = function (col, id, cb) {
    if (D.demo) return demoWatch(col, l => cb(l.find(x => x.id === id) || null));
    return DB.collection(col).doc(id).onSnapshot(d => cb(d.exists ? Object.assign({ id: d.id }, d.data()) : null), () => {});
  };
  D.get = async (col, id) => { if (D.demo) return demoGet(col, id); const d = await DB.collection(col).doc(id).get(); return d.exists ? Object.assign({ id: d.id }, d.data()) : null; };
  D.put = async (col, id, data) => {
    const v = Object.assign({}, data, { upd: Date.now(), by: (D.user && D.user.email) || '' }); delete v.id;
    if (D.demo) return demoPut(col, id, v);
    return DB.collection(col).doc(id).set(v, { merge: true });
  };
  D.del = (col, id) => D.demo ? demoDel(col, id) : DB.collection(col).doc(id).delete();

  // a picture into the church storage; returns a web address every device can open
  D.upload = async function (blob, onPct) {
    if (D.demo) return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
    if (!D.worker) { const d = await DB.collection('settings').doc('app').get(); D.worker = ((d.exists && d.data().pushUrl) || '').replace(/\/+$/, ''); }
    if (!D.worker) throw new Error('The church server address is not set yet.');
    const idToken = await AUTH.currentUser.getIdToken();
    const call = async (p, b) => { const r = await fetch(D.worker + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({}, b, { idToken })) }); return r.json(); };
    const type = blob.type || 'image/jpeg', png = type === 'image/png';
    // pictures are kept under a .jpg name so they open without a pass; see-through cut-outs stay PNG inside
    const st = await call('/tv/up/start', png ? { size: blob.size, kind: 'pic', ext: 'jpg', type } : { size: blob.size, kind: 'jpg' });
    if (!st.ok) throw new Error(st.error === 'full' ? 'The storage is full.' : st.error === 'not allowed' ? 'Only the media team can save pictures.' : 'Could not save the picture.');
    const parts = [], n = Math.ceil(blob.size / st.part);
    for (let i = 0; i < n; i++) {
      const chunk = blob.slice(i * st.part, Math.min(blob.size, (i + 1) * st.part));
      let ok = null;
      for (let t = 0; t < 4 && !ok; t++) { try { const r = await fetch(D.worker + '/tv/up/part?t=' + encodeURIComponent(st.tok) + '&n=' + (i + 1), { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: chunk }); const j = await r.json(); if (j.ok) ok = j; } catch (e) { await new Promise(r => setTimeout(r, 2000 * (t + 1))); } }
      if (!ok) { call('/tv/up/done', { tok: st.tok, abort: true }).catch(() => {}); throw new Error('The picture did not upload. Check the internet and try again.'); }
      parts.push({ n: i + 1, etag: ok.etag }); if (onPct) onPct((i + 1) / n);
    }
    const d = await call('/tv/up/done', { tok: st.tok, parts }); if (!d.ok) throw new Error('Could not save the picture.');
    return D.worker + '/tv/t/' + d.store + '/' + d.key;
  };

  // ---- demo mode (for trying the app without signing in; kept on this device only) ----
  const dk = c => 'tpnms-demo-' + c;
  const dread = c => { try { return JSON.parse(localStorage.getItem(dk(c)) || '{}'); } catch (e) { return {}; } };
  const dws = {};
  function dwrite(c, o) { try { localStorage.setItem(dk(c), JSON.stringify(o)); } catch (e) {} (dws[c] || []).forEach(f => f()); }
  function demoInit() { D.user = { email: 'demo@thepriestnation', displayName: 'Demo' }; D.staff = true; setTimeout(() => listeners.forEach(f => f(D.user, true)), 0); }
  function demoWatch(c, cb) { const f = () => cb(Object.entries(dread(c)).map(([id, v]) => Object.assign({ id }, v)).sort((a, b) => b.upd - a.upd)); (dws[c] = dws[c] || []).push(f); f(); return () => { dws[c] = dws[c].filter(x => x !== f); }; }
  function demoGet(c, id) { const v = dread(c)[id]; return v ? Object.assign({ id }, v) : null; }
  function demoPut(c, id, v) { const o = dread(c); o[id] = Object.assign({}, o[id] || {}, v); dwrite(c, o); }
  function demoDel(c, id) { const o = dread(c); delete o[id]; dwrite(c, o); }
  g.D = D;
})(window);
