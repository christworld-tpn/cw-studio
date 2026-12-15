/* TPN Media Studio: the flyer and carousel editor (Fabric.js, MIT). */
(function (g) {
  'use strict';
  const { $, $$, esc, icon, toast, sheet, confirmBox, pickFile, shrink, saveBlob } = g.U;
  const T = g.TPL, F = () => g.fabric;
  const E = { p: null, cv: null, page: 0, dirty: false, hist: [], hi: -1, busy: false, tab: 'details', chat: [], unsub: null, lastSave: 0, loading: false };
  g.ED = E;
  const FIELD = { title: 'title', sub: 'sub', extra: 'extra', with: 'withLbl', name: 'name', place: 'place', brand: 'brand' };
  const SFIELD = { title: 'title', body: 'body', kicker: 'kicker' };
  let fontsOk = null;
  // the flyer fonts must be ready before drawing, or words are measured in the wrong font
  const loadF = list => Promise.all(list.flatMap(f => ['400', '700', '800', 'italic 600'].map(w => document.fonts.load(w + ' 40px "' + f + '"').catch(() => {}))));
  async function fonts() {
    const l = document.querySelector('link[href*="fonts.googleapis"]');
    if (l && !l.sheet) await new Promise(r => { l.addEventListener('load', r, { once: true }); l.addEventListener('error', r, { once: true }); setTimeout(r, 8000); });
    const L = (isCar() ? T.CLOOKS : T.LOOKS)[E.p.look] || {};
    await loadF([L.titleFont, L.subFont, L.bodyFont, L.head, L.body, 'Montserrat'].filter(Boolean));
    if (!fontsOk) fontsOk = loadF(T.FONTS); // the rest, in the background
  }
  const dims = () => T.SIZES[E.p.size] || T.SIZES.post;
  const isCar = () => E.p.type === 'carousel';
  const pageCount = () => isCar() ? (E.p.data.slides || []).length : 1;

  // ---------- open / close ----------
  async function open(p, o = {}) {
    E.p = JSON.parse(JSON.stringify(p)); E.page = 0; E.hist = []; E.hi = -1; E.chat = []; E.dirty = false; E.tab = 'details';
    E.p.pages = E.p.pages || []; E.p.data = E.p.data || {};
    const ed = $('#ed'); ed.classList.add('on');
    ed.innerHTML = '<div class="amb"></div>' +
      '<div class="edbar glass"><button class="ib" id="eBack" aria-label="Back">' + icon('chevron-left') + '</button><input class="tt" id="eTitle" value="' + esc(E.p.title || 'Untitled') + '" aria-label="Project name"><span class="small muted pconly" id="eSaved"></span>' +
      '<button class="ib" id="eUndo" aria-label="Undo">' + icon('undo-2') + '</button><button class="ib pconly" id="eRedo" aria-label="Redo">' + icon('redo-2') + '</button>' +
      '<button class="btn w pconly" id="eSize">' + icon('ratio') + '<span id="eSizeL"></span></button><button class="btn" id="eSave">' + icon('download') + '<span class="pconly">Save picture</span><span class="phonly">Save</span></button></div>' +
      '<div class="edbody"><div id="strip" class="glass"></div><div id="stage"><div class="cvw"><canvas id="ecv"></canvas></div></div>' +
      '<div id="insp" class="glass"><div class="ptabs" id="eTabs"></div><div class="pane" id="ePane"></div></div></div>';
    $('#eBack').onclick = close; $('#eUndo').onclick = undo; $('#eRedo').onclick = redo; $('#eSave').onclick = exportSheet; $('#eSize').onclick = sizeSheet;
    $('#eTitle').onchange = () => { E.p.title = $('#eTitle').value.trim() || 'Untitled'; saveNow(); };
    const W = dims();
    E.dw = W.w; E.z = 1;
    E.cv = new (F().Canvas)('ecv', { width: W.w, height: W.h, preserveObjectStacking: true, backgroundColor: '#111', selectionColor: 'rgba(224,154,107,.14)', selectionBorderColor: '#e09a6b' });
    F().FabricObject.ownDefaults.borderColor = '#e09a6b'; F().FabricObject.ownDefaults.cornerColor = '#ffffff'; F().FabricObject.ownDefaults.cornerStrokeColor = '#c0703f'; F().FabricObject.ownDefaults.transparentCorners = false; F().FabricObject.ownDefaults.cornerSize = 14; F().FabricObject.ownDefaults.borderScaleFactor = 2;
    ['object:modified', 'object:added', 'object:removed', 'text:changed'].forEach(ev => E.cv.on(ev, e => changed(e)));
    E.cv.on('selection:created', sel); E.cv.on('selection:updated', sel); E.cv.on('selection:cleared', sel);
    addEventListener('keydown', keys); E.ro = new ResizeObserver(() => fit()); E.ro.observe($('#stage'));
    busy('Opening…'); await fonts();
    if (o.fresh && isCar()) { for (let i = pageCount() - 1; i > 0; i--) await loadPage(i, true); } // every slide gets its picture in the strip
    await loadPage(0, !!o.fresh); if (!E.cv) return; busy();
    drawTabs(); drawStrip();
    // other devices: show their changes when nothing is being edited here
    E.unsub = D.watchDoc('media_projects', E.p.id, async r => {
      if (!r || !E.cv || E.loading || E.dirty || (r.upd || 0) <= E.lastSave + 50 || r.by === (D.user && D.user.email) && Date.now() - E.lastSave < 4000) return;
      E.p = Object.assign(E.p, JSON.parse(JSON.stringify(r))); $('#eTitle').value = E.p.title || ''; await loadPage(Math.min(E.page, pageCount() - 1)); drawStrip(); toast('Updated from another device');
    });
  }
  async function close() {
    if (E.closing) return; E.closing = true;
    try { if (E.dirty) await saveNow(); } catch (e) {}
    if (E.unsub) E.unsub(); if (E.ro) E.ro.disconnect(); removeEventListener('keydown', keys); clearTimeout(st);
    try { E.cv.dispose(); } catch (e) {} E.cv = null; E.closing = false;
    $('#ed').classList.remove('on'); $('#ed').innerHTML = ''; g.App.render();
  }
  function keys(e) {
    if (!$('#ed').classList.contains('on') || e.target.matches('input,textarea,select')) return;
    const o = E.cv.getActiveObject();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && o && !(o.isEditing)) { e.preventDefault(); delSel(); }
    else if (o && !o.isEditing && e.key.startsWith('Arrow')) { e.preventDefault(); const st = e.shiftKey ? 10 : 2; if (e.key === 'ArrowLeft') o.left -= st; if (e.key === 'ArrowRight') o.left += st; if (e.key === 'ArrowUp') o.top -= st; if (e.key === 'ArrowDown') o.top += st; o.setCoords(); E.cv.requestRenderAll(); changed(); }
  }

  // ---------- pages ----------
  async function loadPage(i, fresh) {
    if (!E.cv) return;
    E.loading = true; E.page = i;
    const W = dims(); E.dw = W.w; fit();
    const pg = E.p.pages[i];
    if (pg && pg.json && !fresh) { try { await E.cv.loadFromJSON(JSON.parse(pg.json)); } catch (e) { await draw(); } }
    else await draw();
    fit();
    E.cv.discardActiveObject(); E.cv.requestRenderAll();
    E.hist = [snap()]; E.hi = 0; E.loading = false;
    if (fresh) { E.dirty = true; await saveNow(); }
    $('#eSizeL') && ($('#eSizeL').textContent = W.label);
    drawPane();
  }
  // draws the page from its details (the template)
  async function draw(keepUser, fromW) {
    if (!E.cv) return;
    const W = dims(), keep = keepUser ? E.cv.getObjects().filter(o => String(o.name || '').startsWith('u_')) : [];
    const oldW = fromW || E.dw || W.w; E.dw = W.w;
    if (isCar()) { const sl = E.p.data.slides || []; await T.slide(E.cv, E.p.look || 'ink', sl[E.page] || {}, E.page, sl.length, E.p.data, W.w, W.h); }
    else await T.flyer(E.cv, E.p.look || 'gold', E.p.data, W.w, W.h);
    const k = W.w / (oldW || W.w);
    keep.forEach(o => { o.set({ left: o.left * k, top: o.top * k, scaleX: o.scaleX * k, scaleY: o.scaleY * k }); E.cv.add(o); });
    E.cv.requestRenderAll();
  }
  function fit() {
    if (!E.cv || !E.cv.lowerCanvasEl) return; const st = $('#stage'); if (!st) return; const W = dims();
    const r = st.getBoundingClientRect(); if (r.width < 40 || r.height < 40) return;
    const z = Math.min((r.width - 20) / W.w, (r.height - 20) / W.h);
    // the design stays full size (1080 wide); the screen shows it zoomed to fit
    E.z = z; E.cv.setDimensions({ width: Math.floor(W.w * z), height: Math.floor(W.h * z) }); E.cv.setZoom(z); E.cv.calcOffset(); E.cv.requestRenderAll();
  }
  const snap = () => JSON.stringify(E.cv.toObject());

  // ---------- changes, history, saving ----------
  let st;
  function changed(e) {
    if (E.loading) return;
    const o = e && e.target;
    if (o && o.type === 'textbox' && e && (e.e || e.action || o.isEditing !== undefined)) { if (o.caseMode === 'as' || !o.caseMode) o.raw = o.text; syncField(o); }
    clearTimeout(E.ht); E.ht = setTimeout(() => { const s = snap(); if (s !== E.hist[E.hi]) { E.hist = E.hist.slice(0, E.hi + 1).concat([s]).slice(-40); E.hi = E.hist.length - 1; } }, 250);
    E.dirty = true; $('#eSaved') && ($('#eSaved').textContent = 'Saving…');
    clearTimeout(st); st = setTimeout(saveNow, 1200);
  }
  function syncField(o) {
    if (isCar()) { const k = SFIELD[o.name]; if (k) { const s = E.p.data.slides[E.page]; if (s) s[k] = o.raw; } return; }
    const k = FIELD[o.name]; if (k) E.p.data[k] = o.raw;
  }
  async function undo() { if (E.hi <= 0) return; E.hi--; await restore(E.hist[E.hi]); }
  async function redo() { if (E.hi >= E.hist.length - 1) return; E.hi++; await restore(E.hist[E.hi]); }
  async function restore(s) { E.loading = true; await E.cv.loadFromJSON(JSON.parse(s)); E.cv.requestRenderAll(); E.loading = false; E.dirty = true; clearTimeout(st); st = setTimeout(saveNow, 800); drawPane(); }
  async function saveNow() {
    if (!E.p || !E.cv || E.closing && !E.dirty) return; clearTimeout(st);
    try {
      await uploadInline();
      const W = dims(), thumb = E.cv.toDataURL({ format: 'jpeg', quality: 0.72, multiplier: 300 / (W.w * E.z) });
      E.p.pages[E.page] = { json: snap(), thumb };
      const n = pageCount(); E.p.pages = E.p.pages.slice(0, n);
      E.lastSave = Date.now(); E.dirty = false;
      await D.put('media_projects', E.p.id, { type: E.p.type, title: E.p.title, look: E.p.look, size: E.p.size, data: E.p.data, pages: E.p.pages.map(x => x || null), thumb: (E.p.pages[0] || { thumb }).thumb });
      $('#eSaved') && ($('#eSaved').textContent = 'Saved'); drawStripThumbs();
    } catch (e) { $('#eSaved') && ($('#eSaved').textContent = 'Not saved'); toast(e.message || 'Could not save. It will try again.'); E.dirty = true; st = setTimeout(saveNow, 8000); }
  }
  // pictures added on this device are sent to the church storage first, so other devices can open them
  async function uploadInline() {
    for (const o of E.cv.getObjects()) {
      if (o.type !== 'image') continue; const src = o.getSrc && o.getSrc();
      if (src && (src.startsWith('data:') || src.startsWith('blob:'))) {
        if (D.demo && src.startsWith('data:')) continue;
        const b = await (await fetch(src)).blob(); const url = await D.upload(b.type === 'image/png' ? b : await shrink(src, 2200));
        await o.setSrc(url, { crossOrigin: 'anonymous' }); E.cv.requestRenderAll();
        if (o.name === 'photo') E.p.data.photo = url;
      }
    }
  }

  // ---------- strip (slides, or sizes for a flyer on a computer) ----------
  function drawStrip() {
    const s = $('#strip'); if (!s || !E.cv) return;
    if (isCar()) {
      s.style.display = '';
      s.innerHTML = (E.p.data.slides || []).map((x, i) => '<button data-pg="' + i + '" class="' + (i === E.page ? 'on' : '') + '" aria-label="Slide ' + (i + 1) + '">' + (E.p.pages[i] && E.p.pages[i].thumb ? '<img src="' + E.p.pages[i].thumb + '" alt="">' : '<div class="add" style="height:78px">' + (i + 1) + '</div>') + '</button>').join('') + '<button class="add" id="sAdd" aria-label="Add a slide">' + icon('plus') + '</button>';
      $$('[data-pg]', s).forEach(b => b.onclick = async () => { if (E.dirty) await saveNow(); await loadPage(+b.dataset.pg); drawStrip(); });
      $('#sAdd').onclick = async () => { if (E.dirty) await saveNow(); E.p.data.slides.splice(E.page + 1, 0, { kind: 'point', title: 'A new point', body: 'Words from the message.' }); E.p.pages.splice(E.page + 1, 0, null); await loadPage(E.page + 1, true); drawStrip(); renumber(); };
    } else {
      s.style.display = matchMedia('(min-width:900px)').matches ? '' : 'none';
      s.innerHTML = Object.entries(T.SIZES).map(([k, v]) => '<button data-sz="' + k + '" class="' + (k === E.p.size ? 'on' : '') + '" aria-label="' + esc(v.label) + '"><div class="add" style="height:' + Math.round(80 * v.h / v.w * 0.75) + 'px;font-size:11px;padding:4px;text-align:center">' + esc(v.label) + '</div></button>').join('');
      $$('[data-sz]', s).forEach(b => b.onclick = () => setSize(b.dataset.sz));
    }
  }
  function drawStripThumbs() { if (isCar()) $$('#strip [data-pg]').forEach(b => { const t = E.p.pages[+b.dataset.pg]; if (t && t.thumb) b.innerHTML = '<img src="' + t.thumb + '" alt="">'; }); }
  async function renumber() { /* slide numbers are redrawn when each slide is next drawn from its details */ }
  // lays the page out again for another size, keeping words and anything added by hand
  async function layout(k) { const oldW = E.dw; E.p.size = k; const W = dims(); fit(); await draw(true, oldW); fit(); $('#eSizeL') && ($('#eSizeL').textContent = W.label); }
  async function setSize(k) {
    if (k === E.p.size) return;
    if (isCar()) E.p.pages = E.p.pages.map((x, i) => i === E.page ? x : null);
    E.loading = true; await layout(k); E.loading = false; E.dirty = true; saveNow(); drawStrip();
  }
  function sizeSheet() {
    sheet('<h3>Size</h3><p class="muted small" style="margin:2px 0 12px">The flyer is laid out again for the new size. Your words stay.</p>' + Object.entries(T.SIZES).map(([k, v]) => '<button class="solid" data-s="' + k + '" style="display:flex;width:100%;padding:14px;margin-bottom:8px;border-radius:16px;align-items:center;gap:12px;' + (k === E.p.size ? 'outline:2px solid #e09a6b' : '') + '">' + icon('ratio') + '<b style="font-weight:600">' + esc(v.label) + '</b><span class="sp"></span><span class="muted small">' + v.w + ' × ' + v.h + '</span></button>').join(''),
      (s, cl) => $$('[data-s]', s).forEach(b => b.onclick = () => { cl(); setSize(b.dataset.s); }));
  }

  // ---------- inspector ----------
  const TABS = [['details', 'Details'], ['edit', 'Edit'], ['looks', 'Looks'], ['add', 'Add'], ['ask', 'Ask']];
  function drawTabs() {
    if (!$('#eTabs')) return;
    $('#eTabs').innerHTML = TABS.map(([k, n]) => '<button class="chip ' + (E.tab === k ? 'on' : '') + '" data-t="' + k + '">' + n + '</button>').join('') + '<span class="sp phonly"></span><button class="ib phonly" id="eMin" aria-label="Show more or less">' + icon('layers') + '</button>';
    $$('[data-t]', $('#eTabs')).forEach(b => b.onclick = () => { E.tab = b.dataset.t; $('#insp').classList.remove('min'); drawTabs(); drawPane(); });
    $('#eMin').onclick = () => { $('#insp').classList.toggle('min'); setTimeout(fit, 50); };
  }
  function sel() { const o = E.cv.getActiveObject(); if (o && E.tab !== 'ask') { E.tab = 'edit'; drawTabs(); } drawPane(); }
  function drawPane() {
    const P = $('#ePane'); if (!P) return;
    ({ details: paneDetails, edit: paneEdit, looks: paneLooks, add: paneAdd, ask: paneAsk })[E.tab](P);
  }
  const fld = (id, label, val, area) => '<label class="lb" for="' + id + '">' + label + '</label>' + (area ? '<textarea class="in" id="' + id + '" rows="2">' + esc(val || '') + '</textarea>' : '<input class="in" id="' + id + '" value="' + esc(val || '') + '">');
  function paneDetails(P) {
    if (isCar()) {
      const s = (E.p.data.slides || [])[E.page] || {};
      P.innerHTML = '<div class="row"><b style="font-weight:600">Slide ' + (E.page + 1) + ' of ' + pageCount() + '</b><span class="sp"></span><select class="in" id="dk" style="width:auto;min-height:36px;padding:4px 10px" aria-label="Slide kind">' + [['cover', 'Cover'], ['point', 'Point'], ['quote', 'Quote'], ['end', 'Last slide']].map(([k, n]) => '<option value="' + k + '"' + (s.kind === k ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div>' +
        (s.kind === 'cover' ? fld('dki', 'Small line above', s.kicker) : '') + fld('dt', s.kind === 'quote' ? 'Quote' : 'Title', s.title, true) + fld('db', 'More words', s.body, true) + fld('df', 'Bottom line', E.p.data.foot) +
        '<div class="row" style="margin-top:14px;flex-wrap:wrap"><button class="btn sm w" id="dl" aria-label="Move left">' + icon('chevron-left') + '</button><button class="btn sm w" id="dr" aria-label="Move right">' + icon('chevron-right') + '</button><button class="btn sm d" id="dx">' + icon('trash-2') + 'Remove slide</button><span class="sp"></span><button class="btn sm" id="dok">Apply</button></div>';
      $('#dok').onclick = async () => { Object.assign(s, { kind: $('#dk').value, kicker: $('#dki') ? $('#dki').value : s.kicker, title: $('#dt').value, body: $('#db').value }); E.p.data.foot = $('#df').value; await draw(true); changed(); toast('Slide updated'); };
      const mv = async d => { const a = E.page, b = a + d, sl = E.p.data.slides; if (b < 0 || b >= sl.length) return; if (E.dirty) await saveNow(); [sl[a], sl[b]] = [sl[b], sl[a]]; [E.p.pages[a], E.p.pages[b]] = [E.p.pages[b], E.p.pages[a]]; E.page = b; await saveNow(); drawStrip(); drawPane(); };
      $('#dl').onclick = () => mv(-1); $('#dr').onclick = () => mv(1);
      $('#dx').onclick = () => { if (pageCount() < 2) return toast('A carousel needs at least one slide.'); confirmBox('Remove this slide?', 'Remove', async () => { E.p.data.slides.splice(E.page, 1); E.p.pages.splice(E.page, 1); await loadPage(Math.max(0, E.page - 1)); E.dirty = true; await saveNow(); drawStrip(); }); };
      return;
    }
    const d = E.p.data;
    P.innerHTML = '<p class="muted small" style="margin:2px 0 4px">Change the words here, or tap any word on the flyer.</p>' +
      fld('dT', 'Big title', d.title, true) + fld('dS', 'Second line', d.sub) + fld('dE', 'Theme line (optional)', d.extra) +
      '<div class="row"><div style="flex:1">' + fld('dW', 'Word before name', d.withLbl) + '</div><div style="flex:2">' + fld('dN', 'Name', d.name) + '</div></div>' +
      '<div class="row"><div style="flex:1">' + fld('dD', 'Day', d.day) + '</div><div style="flex:1">' + fld('dDt', 'Date', d.date) + '</div><div style="flex:1">' + fld('dTm', 'Time', d.time) + '</div></div>' + fld('dP', 'Place', d.place) +
      '<label class="lb">Photo</label><div class="row" style="flex-wrap:wrap">' + (d.photo ? '<img src="' + esc(d.photo) + '" alt="" style="width:52px;height:52px;object-fit:cover;border-radius:10px" class="checker">' : '') + '<button class="btn sm w" id="dPh">' + icon('image-plus') + (d.photo ? 'Change' : 'Add photo') + '</button>' + (d.photo ? '<button class="btn sm w" id="dCut">' + icon('scissors') + (d.photoCut ? 'Keep background' : 'Cut out person') + '</button><button class="btn sm w" id="dPx">' + icon('x') + 'Remove</button>' : '') + '</div>' +
      '<div class="row" style="margin-top:16px"><span class="sp"></span><button class="btn" id="dOk">Update flyer</button></div>';
    $('#dOk').onclick = async () => { Object.assign(d, { title: $('#dT').value, sub: $('#dS').value, extra: $('#dE').value, withLbl: $('#dW').value, name: $('#dN').value, day: $('#dD').value, date: $('#dDt').value, time: $('#dTm').value, place: $('#dP').value }); await draw(true); changed(); toast('Flyer updated'); };
    $('#dPh').onclick = async () => { const f = await pickFile('image/*'); if (!f) return; busy('Saving the photo…'); try { d.photo = await D.upload(await shrink(f, 2200)); d.photoOrig = d.photo; d.photoCut = false; await draw(true); changed(); } catch (e) { toast(e.message); } busy(); drawPane(); };
    const cb = $('#dCut'); if (cb) cb.onclick = async () => {
      if (d.photoCut) { d.photo = d.photoOrig || d.photo; d.photoCut = false; await draw(true); changed(); return drawPane(); }
      busy('Cutting out the person… this takes a few seconds'); try { d.photoOrig = d.photoOrig || d.photo; d.photo = await cutOut(d.photo); d.photoCut = true; await draw(true); changed(); } catch (e) { toast(e.message || 'Could not cut out the picture.'); } busy(); drawPane();
    };
    const px = $('#dPx'); if (px) px.onclick = async () => { d.photo = ''; d.photoCut = false; await draw(true); changed(); drawPane(); };
  }
  function busy(m) { let b = $('#eBusy'); if (!m) { if (b) b.remove(); return; } if (!$('#stage')) return; if (!b) { b = document.createElement('div'); b.id = 'eBusy'; b.className = 'glass'; b.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:14px 18px;border-radius:18px;z-index:5;display:flex;gap:10px;align-items:center;max-width:80%'; $('#stage').appendChild(b); } b.innerHTML = '<span class="busy"></span><span>' + esc(m) + '</span>'; }
  // removes the background on this device (no internet needed once loaded)
  let cutP = null;
  async function cutOut(url) {
    if (!cutP) cutP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/cut.js'; s.onload = res; s.onerror = () => { cutP = null; rej(new Error('Could not load the cut-out tool.')); }; document.head.appendChild(s); });
    await cutP;
    const im = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read the photo.')); i.src = url; });
    const c = await g.CWCut.cut(im, 'lib/');
    const b = await new Promise(r => c.toBlob(r, 'image/png'));
    return await D.upload(b);
  }
  g.ED.cutOut = cutOut; E.open = open; E.close = close;

  function paneEdit(P) {
    const o = E.cv.getActiveObject();
    if (!o) { P.innerHTML = '<p class="muted" style="margin:10px 2px">Tap a word, picture or shape on the design to change it. Or use Details to change all the words at once.</p>'; return; }
    const cols = (g.A.B.colors || []).concat(['#ffffff', '#000000']).filter((c, i, a) => a.indexOf(c) === i);
    const common = '<div class="row" style="margin-top:16px;flex-wrap:wrap"><button class="btn sm w" id="oFw" aria-label="Bring forward">' + icon('bring-to-front') + '</button><button class="btn sm w" id="oBk" aria-label="Send back">' + icon('send-to-back') + '</button><button class="btn sm w" id="oDup">' + icon('copy') + 'Copy</button><span class="sp"></span><button class="btn sm d" id="oDel">' + icon('trash-2') + 'Delete</button></div>' +
      '<label class="lb">See-through</label><input type="range" id="oOp" min="0.1" max="1" step="0.05" value="' + (o.opacity == null ? 1 : o.opacity) + '" aria-label="See-through">';
    if (o.type === 'textbox') {
      const fill = typeof o.fill === 'string' ? o.fill : '';
      P.innerHTML = '<label class="lb" for="oT">Words (Enter for a new line)</label><textarea class="in" id="oT" rows="3">' + esc(o.raw != null ? o.raw : o.text) + '</textarea>' +
        '<label class="lb">Capitals</label><div class="seg" id="oC">' + [['as', 'As typed'], ['upper', 'ALL CAPS'], ['title', 'Title Case']].map(([k, n]) => '<button data-c="' + k + '" class="' + ((o.caseMode || 'as') === k ? 'on' : '') + '">' + n + '</button>').join('') + '</div>' +
        '<label class="lb" for="oF">Font</label><select class="in" id="oF">' + T.FONTS.map(f => '<option' + (o.fontFamily === f ? ' selected' : '') + ' style="font-family:\'' + f + '\'">' + f + '</option>').join('') + '</select>' +
        '<label class="lb">Size</label><input type="range" id="oS" min="12" max="400" value="' + Math.round(o.fontSize * (o.scaleY || 1)) + '" aria-label="Size">' +
        '<label class="lb">Colour</label><div class="sw" id="oCol">' + cols.map(c => '<button style="background:' + esc(c) + '" data-col="' + esc(c) + '" class="' + (fill.toLowerCase() === c.toLowerCase() ? 'on' : '') + '" aria-label="' + esc(c) + '"></button>').join('') + '<label style="width:34px;height:34px;border-radius:50%;border:1px dashed #ffffff60;display:grid;place-items:center;cursor:pointer" aria-label="Any colour">' + icon('plus') + '<input type="color" id="oAny" style="position:absolute;opacity:0;width:1px;height:1px"></label></div>' +
        '<div class="row" style="margin-top:12px"><button class="btn sm w ' + (o.fontWeight >= 700 || o.fontWeight === 'bold' ? 'on' : '') + '" id="oB" aria-label="Bold">' + icon('bold') + '</button><button class="btn sm w" id="oI" aria-label="Italic">' + icon('italic') + '</button>' + ['left', 'center', 'right'].map(a => '<button class="btn sm w" data-al="' + a + '" aria-label="Align ' + a + '">' + icon('align-' + a) + '</button>').join('') + '<button class="btn sm w" id="oSh" aria-label="Shadow">' + (o.shadow ? 'Shadow on' : 'Shadow off') + '</button></div>' +
        '<label class="lb">Line spacing</label><input type="range" id="oLh" min="0.7" max="2" step="0.05" value="' + (o.lineHeight || 1) + '" aria-label="Line spacing">' +
        '<label class="lb">Letter spacing</label><input type="range" id="oCs" min="-100" max="600" step="10" value="' + (o.charSpacing || 0) + '" aria-label="Letter spacing">' + common;
      const apply = () => { o.set('text', T.caseOf(o.raw, o.caseMode)); o.initDimensions && o.initDimensions(); syncField(o); E.cv.requestRenderAll(); changed(); };
      $('#oT').oninput = e => { o.raw = e.target.value; apply(); };
      $$('[data-c]', P).forEach(b => b.onclick = () => { if (o.raw == null) o.raw = o.text; o.caseMode = b.dataset.c; apply(); paneEdit(P); });
      $('#oF').onchange = async e => { await document.fonts.load('700 40px "' + e.target.value + '"').catch(() => {}); o.set('fontFamily', e.target.value); apply(); };
      $('#oS').oninput = e => { o.set({ fontSize: +e.target.value / (o.scaleY || 1) }); apply(); };
      const setCol = c => { o.set('fill', c); E.cv.requestRenderAll(); changed(); };
      $$('[data-col]', P).forEach(b => b.onclick = () => { setCol(b.dataset.col); paneEdit(P); });
      $('#oAny').oninput = e => setCol(e.target.value);
      $('#oB').onclick = () => { o.set('fontWeight', o.fontWeight >= 700 || o.fontWeight === 'bold' ? 400 : 700); apply(); };
      $('#oI').onclick = () => { o.set('fontStyle', o.fontStyle === 'italic' ? 'normal' : 'italic'); apply(); };
      $$('[data-al]', P).forEach(b => b.onclick = () => { o.set('textAlign', b.dataset.al); apply(); });
      $('#oSh').onclick = () => { o.set('shadow', o.shadow ? null : new (F().Shadow)({ color: 'rgba(0,0,0,.5)', blur: 24, offsetY: 6 })); apply(); paneEdit(P); };
      $('#oLh').oninput = e => { o.set('lineHeight', +e.target.value); apply(); };
      $('#oCs').oninput = e => { o.set('charSpacing', +e.target.value); apply(); };
    } else if (o.type === 'image') {
      const fv = n => { const f = (o.filters || []).find(x => x.type === n); return f ? f[n.toLowerCase()] : 0; };
      P.innerHTML = '<div class="row" style="flex-wrap:wrap"><button class="btn sm w" id="iRep">' + icon('image-plus') + 'Replace</button><button class="btn sm w" id="iCut">' + icon('scissors') + 'Cut out</button><button class="btn sm w" id="iFlip">' + icon('flip-horizontal') + 'Flip</button></div>' +
        '<label class="lb">Brightness</label><input type="range" id="iBr" min="-0.5" max="0.5" step="0.02" value="' + fv('Brightness') + '">' +
        '<label class="lb">Contrast</label><input type="range" id="iCo" min="-0.5" max="0.5" step="0.02" value="' + fv('Contrast') + '">' +
        '<label class="lb">Colour strength</label><input type="range" id="iSa" min="-1" max="1" step="0.05" value="' + fv('Saturation') + '">' + common;
      const filt = () => { const F_ = F().filters, b = +$('#iBr').value, c = +$('#iCo').value, s = +$('#iSa').value; o.filters = [b && new F_.Brightness({ brightness: b }), c && new F_.Contrast({ contrast: c }), s && new F_.Saturation({ saturation: s })].filter(Boolean); o.applyFilters(); E.cv.requestRenderAll(); changed(); };
      ['iBr', 'iCo', 'iSa'].forEach(id => $('#' + id).oninput = filt);
      $('#iFlip').onclick = () => { o.set('flipX', !o.flipX); E.cv.requestRenderAll(); changed(); };
      $('#iRep').onclick = async () => { const f = await pickFile('image/*'); if (!f) return; busy('Saving the picture…'); try { const url = await D.upload(await shrink(f, 2200)); const w = o.getScaledWidth(); await o.setSrc(url, { crossOrigin: 'anonymous' }); o.scaleToWidth(w); if (o.name === 'photo') { E.p.data.photo = url; E.p.data.photoOrig = url; E.p.data.photoCut = false; } E.cv.requestRenderAll(); changed(); } catch (e) { toast(e.message); } busy(); };
      $('#iCut').onclick = async () => { busy('Cutting out… this takes a few seconds'); try { const h = o.getScaledHeight(); const url = await cutOut(o.getSrc()); await o.setSrc(url, { crossOrigin: 'anonymous' }); o.set({ clipPath: null }); o.scaleToHeight(h); if (o.name === 'photo') { E.p.data.photoOrig = E.p.data.photoOrig || E.p.data.photo; E.p.data.photo = url; E.p.data.photoCut = true; } E.cv.requestRenderAll(); changed(); } catch (e) { toast(e.message || 'Could not cut it out.'); } busy(); };
    } else {
      P.innerHTML = '<label class="lb">Colour</label><div class="sw">' + cols.map(c => '<button style="background:' + esc(c) + '" data-col="' + esc(c) + '" aria-label="' + esc(c) + '"></button>').join('') + '</div>' + common;
      $$('[data-col]', P).forEach(b => b.onclick = () => { o.set(o.type === 'line' ? 'stroke' : 'fill', b.dataset.col); E.cv.requestRenderAll(); changed(); });
    }
    $('#oFw').onclick = () => { E.cv.bringObjectForward(o); E.cv.requestRenderAll(); changed(); };
    $('#oBk').onclick = () => { E.cv.sendObjectBackwards(o); E.cv.requestRenderAll(); changed(); };
    $('#oDup').onclick = async () => { const c = await o.clone(); c.set({ left: o.left + 30, top: o.top + 30, name: 'u_' + Date.now().toString(36) }); E.cv.add(c); E.cv.setActiveObject(c); E.cv.requestRenderAll(); };
    $('#oDel').onclick = delSel;
    $('#oOp').oninput = e => { o.set('opacity', +e.target.value); E.cv.requestRenderAll(); changed(); };
  }
  function delSel() { const a = E.cv.getActiveObjects(); a.forEach(o => E.cv.remove(o)); E.cv.discardActiveObject(); E.cv.requestRenderAll(); drawPane(); }
  function paneLooks(P) {
    const L = isCar() ? T.CLOOKS : T.LOOKS;
    P.innerHTML = '<p class="muted small" style="margin:2px 0 10px">The design is drawn again in the new look. Your words stay.</p><div class="row" style="flex-wrap:wrap;gap:8px">' + Object.entries(L).map(([k, v]) => '<button class="chip ' + (E.p.look === k ? 'on' : '') + '" data-l="' + k + '"><span style="width:14px;height:14px;border-radius:50%;background:' + esc(Array.isArray(v.bg) ? v.bg[0] : v.bg) + ';border:1px solid #ffffff50"></span>' + esc(v.label) + '</button>').join('') + '</div>' +
      '<label class="lb">Size</label><div class="row" style="flex-wrap:wrap;gap:8px">' + Object.entries(T.SIZES).map(([k, v]) => '<button class="chip ' + (E.p.size === k ? 'on' : '') + '" data-sz="' + k + '">' + esc(v.label) + '</button>').join('') + '</div>';
    $$('[data-l]', P).forEach(b => b.onclick = async () => { E.p.look = b.dataset.l; await fonts(); if (isCar()) E.p.pages = E.p.pages.map((x, i) => i === E.page ? x : null); await draw(true); changed(); paneLooks(P); });
    $$('[data-sz]', P).forEach(b => b.onclick = async () => { await setSize(b.dataset.sz); paneLooks(P); });
  }
  function paneAdd(P) {
    P.innerHTML = '<div class="tools">' + [['aTx', 'type', 'Words'], ['aPic', 'image-plus', 'Picture'], ['aMade', 'wand-sparkles', 'Make a picture'], ['aLogo', 'swatch-book', 'Logo'], ['aRect', 'square', 'Box'], ['aCirc', 'circle', 'Circle'], ['aLine', 'minus', 'Line']].map(([id, ic, n]) => '<button id="' + id + '">' + icon(ic) + n + '</button>').join('') + '</div>';
    const W = dims(), k = W.w / 1080, nm = () => 'u_' + Date.now().toString(36);
    const put = o => { o.set({ name: o.name || nm() }); E.cv.add(o); E.cv.setActiveObject(o); E.cv.requestRenderAll(); };
    $('#aTx').onclick = () => { const t = new (F().Textbox)('New words', { left: W.w * 0.1, top: W.h * 0.4, width: W.w * 0.6, fontFamily: 'Montserrat', fontWeight: 700, fontSize: 64 * k, fill: '#ffffff' }); t.raw = 'New words'; t.caseMode = 'as'; put(t); };
    const addImg = async url => { const im = await T.loadImg(url); if (!im) return toast('Could not open the picture.'); im.scaleToWidth(W.w * 0.5); im.set({ left: W.w * 0.25, top: W.h * 0.25 }); put(im); };
    $('#aPic').onclick = async () => { const f = await pickFile('image/*'); if (!f) return; busy('Saving the picture…'); try { await addImg(await D.upload(await shrink(f, 2200))); } catch (e) { toast(e.message); } busy(); };
    $('#aMade').onclick = () => g.PIC.open(null, { pickFor: async url => { busy('Adding the picture…'); try { await addImg(url); } catch (e) { toast(e.message); } busy(); } });
    $('#aLogo').onclick = () => addImg(g.A.B.logo);
    $('#aRect').onclick = () => put(new (F().Rect)({ left: W.w * 0.2, top: W.h * 0.4, width: W.w * 0.5, height: 140 * k, rx: 24 * k, ry: 24 * k, fill: '#e8c77a' }));
    $('#aCirc').onclick = () => put(new (F().Circle)({ left: W.w * 0.35, top: W.h * 0.35, radius: 120 * k, fill: '#e8c77a' }));
    $('#aLine').onclick = () => put(new (F().Line)([0, 0, 400 * k, 0], { left: W.w * 0.1, top: W.h * 0.5, stroke: '#e8c77a', strokeWidth: 8 * k }));
  }

  // ---------- the assistant, for changes in plain words ----------
  function paneAsk(P) {
    P.innerHTML = '<div class="msgs" id="aM">' + (E.chat.length ? E.chat.map(m => '<div class="m ' + m.r + '">' + esc(m.t) + '</div>').join('') : '<div class="m a">Tell me what to change. For example: make the name bigger, use purple, add "Holy Communion Service" under the title, or make a WhatsApp status size.</div>') + '</div>' +
      '<div class="inp"><textarea id="aIn" rows="1" placeholder="Make the picture brighter…" aria-label="What to change"></textarea><button class="go" id="aGo" aria-label="Send">' + icon('arrow-up') + '</button></div>';
    const m = $('#aM'); m.scrollTop = m.scrollHeight; P.scrollTop = P.scrollHeight;
    $('#aGo').onclick = askEdit; $('#aIn').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); askEdit(); } };
  }
  async function askEdit() {
    const box = $('#aIn'), t = box.value.trim(); if (!t || E.busy) return; box.value = '';
    E.chat.push({ r: 'u', t }); E.busy = true; drawPane(); const go = $('#aGo'); if (go) go.innerHTML = '<span class="busy"></span>';
    const objs = E.cv.getObjects().map((o, i) => ({ i, name: o.name || '', type: o.type, text: o.type === 'textbox' ? o.raw || o.text : undefined, font: o.fontFamily, size: o.fontSize ? Math.round(o.fontSize * (o.scaleY || 1)) : undefined, fill: typeof o.fill === 'string' ? o.fill : undefined, left: Math.round(o.left), top: Math.round(o.top), w: Math.round(o.getScaledWidth()), h: Math.round(o.getScaledHeight()) })).filter(o => o.name !== 'bg' && o.name !== 'deco');
    const W = dims();
    try {
      const j = await AI.ask('You are editing a ' + (isCar() ? 'carousel slide' : 'church flyer') + ' of ' + W.w + 'x' + W.h + ' pixels. Look: ' + E.p.look + ' (choices: ' + Object.keys(isCar() ? T.CLOOKS : T.LOOKS).join(', ') + '). Sizes: ' + Object.keys(T.SIZES).join(', ') + ' (now ' + E.p.size + ').' +
        (isCar() ? ' Slides: ' + JSON.stringify(E.p.data.slides) + ' (this is slide ' + (E.page + 1) + ').' : ' Details: ' + JSON.stringify(Object.assign({}, E.p.data, { photo: E.p.data.photo ? 'yes' : 'none', logo: undefined, photoOrig: undefined }))) +
        '\nObjects on the canvas: ' + JSON.stringify(objs) + '\nRequest: "' + t + '"\n' +
        'Reply JSON {say: one short sentence telling what you changed, ops: [ {i: object index, set: {text, size, fill (hex), font, left, top, opacity, bold (true/false), italic (true/false), align}} | {add: {text, left, top, size, fill, font, width}} | {del: object index} ], ' +
        (isCar() ? 'slide: {kind, kicker, title, body} to redraw this slide, ' : 'fields: {title, sub, extra, withLbl, name, day, date, time, place} only for details that change (the flyer is redrawn), ') + 'look, size, photo: {brightness -0.5..0.5, contrast -0.5..0.5, saturation -1..1, cut: true}}. Use only the keys you need. Fonts allowed: ' + T.FONTS.join(', ') + '.', { json: true, history: E.chat.slice(-6, -1).map(m => ({ role: m.r === 'u' ? 'user' : 'assistant', content: m.t })) });
      await applyOps(j);
      E.chat.push({ r: 'a', t: j.say || 'Done.' });
    } catch (e) { E.chat.push({ r: 'a', t: e.message || 'That did not work. Try saying it another way.' }); }
    E.busy = false; if (E.tab === 'ask') drawPane();
  }
  async function applyOps(j) {
    const W = dims(), objs = E.cv.getObjects();
    let redraw = false;
    if (j.look && (isCar() ? T.CLOOKS : T.LOOKS)[j.look] && j.look !== E.p.look) { E.p.look = j.look; await fonts(); redraw = true; }
    if (j.fields && !isCar()) { Object.entries(j.fields).forEach(([k, v]) => { if (v != null && k in g.App.flyerData({})) E.p.data[k] = String(v); }); redraw = true; }
    if (j.slide && isCar()) { Object.assign(E.p.data.slides[E.page], j.slide); redraw = true; }
    if (j.size && T.SIZES[j.size] && j.size !== E.p.size) { await setSize(j.size); }
    else if (redraw) await draw(true);
    const live = redraw ? E.cv.getObjects() : objs;
    for (const op of (j.ops || [])) {
      if (op.del != null && !redraw) { const o = objs[op.del]; if (o) E.cv.remove(o); continue; }
      if (op.add) { const a = op.add; const t = new (F().Textbox)(String(a.text || ''), { left: +a.left || W.w * 0.1, top: +a.top || W.h * 0.5, width: +a.width || W.w * 0.7, fontSize: +a.size || 56, fill: a.fill || '#ffffff', fontFamily: T.FONTS.includes(a.font) ? a.font : 'Montserrat', fontWeight: 700, name: 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4) }); t.raw = t.text; t.caseMode = 'as'; E.cv.add(t); continue; }
      if (op.i == null || !op.set || redraw) continue; const o = live[op.i]; if (!o) continue; const s = op.set;
      if (s.text != null && o.type === 'textbox') { o.raw = String(s.text); o.set('text', T.caseOf(o.raw, o.caseMode)); syncField(o); }
      if (s.size) o.set('fontSize', +s.size / (o.scaleY || 1));
      if (s.fill) o.set('fill', s.fill);
      if (s.font && T.FONTS.includes(s.font)) { await document.fonts.load('700 40px "' + s.font + '"').catch(() => {}); o.set('fontFamily', s.font); }
      ['left', 'top', 'opacity'].forEach(k => { if (s[k] != null) o.set(k, +s[k]); });
      if (s.bold != null) o.set('fontWeight', s.bold ? 800 : 400);
      if (s.italic != null) o.set('fontStyle', s.italic ? 'italic' : 'normal');
      if (s.align) o.set('textAlign', s.align);
      o.initDimensions && o.initDimensions(); o.setCoords();
    }
    if (j.photo) {
      const ph = E.cv.getObjects().find(o => o.name === 'photo');
      if (ph) {
        if (j.photo.cut && !E.p.data.photoCut) { busy('Cutting out the person…'); try { E.p.data.photoOrig = E.p.data.photoOrig || E.p.data.photo; E.p.data.photo = await cutOut(E.p.data.photo); E.p.data.photoCut = true; await draw(true); } catch (e) {} busy(); }
        const p2 = E.cv.getObjects().find(o => o.name === 'photo'), F_ = F().filters;
        const v = n => +j.photo[n] || 0;
        if (p2 && (v('brightness') || v('contrast') || v('saturation'))) { p2.filters = [v('brightness') && new F_.Brightness({ brightness: v('brightness') }), v('contrast') && new F_.Contrast({ contrast: v('contrast') }), v('saturation') && new F_.Saturation({ saturation: v('saturation') })].filter(Boolean); p2.applyFilters(); }
      }
    }
    E.cv.requestRenderAll(); changed();
  }

  // ---------- saving pictures ----------
  const fname = (s) => (String(E.p.title || 'TPN').replace(/[^\w\- ]+/g, '').trim() || 'TPN').replace(/\s+/g, '-');
  async function pageBlob(fmt) {
    E.cv.discardActiveObject(); E.cv.requestRenderAll();
    const u = E.cv.toDataURL({ format: fmt, quality: 0.95, multiplier: 1 / E.z });
    return await (await fetch(u)).blob();
  }
  function exportSheet() {
    sheet('<h3>Save picture</h3><p class="muted small" style="margin:2px 0 14px">' + (isCar() ? 'Save this slide, or all slides together.' : 'Full quality, ready for WhatsApp, Instagram and Facebook.') + '</p>' +
      '<div class="seg" id="xf" style="margin-bottom:14px"><button data-f="jpeg" class="on">JPG (smaller)</button><button data-f="png">PNG (sharpest)</button></div>' +
      '<button class="btn" id="x1" style="width:100%;margin-bottom:8px">' + icon('download') + (isCar() ? 'This slide' : 'This size') + '</button>' +
      (isCar() ? '<button class="btn w" id="xAll" style="width:100%;margin-bottom:8px">' + icon('layers') + 'All slides (one by one)</button><button class="btn w" id="xZip" style="width:100%">' + icon('download') + 'All slides in one zip file</button>' : '<button class="btn w" id="xZip" style="width:100%">' + icon('layers') + 'All four sizes in one zip file</button>'),
      (s, cl) => {
        let fmt = 'jpeg'; $$('[data-f]', s).forEach(b => b.onclick = () => { fmt = b.dataset.f; $$('[data-f]', s).forEach(x => x.classList.toggle('on', x === b)); });
        const ext = () => fmt === 'png' ? '.png' : '.jpg';
        $('#x1', s).onclick = async () => { cl(); await saveBlob(await pageBlob(fmt), fname() + (isCar() ? '-' + (E.page + 1) : '-' + E.p.size) + ext()); };
        const all = async (zip) => {
          cl(); if (E.dirty) await saveNow(); const start = E.page, size0 = E.p.size, files = [];
          busy('Preparing the pictures…');
          try {
            if (isCar()) for (let i = 0; i < pageCount(); i++) { await loadPage(i); files.push([fname() + '-' + (i + 1) + ext(), await pageBlob(fmt)]); }
            else for (const k of Object.keys(T.SIZES)) { E.loading = true; if (k !== E.p.size) await layout(k); files.push([fname() + '-' + k + ext(), await pageBlob(fmt)]); }
          } finally { E.p.size = size0; await loadPage(start); busy(); }
          if (zip && g.JSZip) { const z = new JSZip(); files.forEach(([n, b]) => z.file(n, b)); await saveBlob(await z.generateAsync({ type: 'blob' }), fname() + '.zip'); }
          else for (const [n, b] of files) { await saveBlob(b, n); await new Promise(r => setTimeout(r, 400)); }
        };
        const a = $('#xAll', s); if (a) a.onclick = () => all(false);
        $('#xZip', s).onclick = () => all(true);
      });
  }
  // keep the layout right when the phone turns or the window changes
})(window);
