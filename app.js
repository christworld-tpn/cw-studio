/* TPN Media Studio: the app shell, home, projects, plan, brand kit and sign-in. */
(function (g) {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (n, c = '') => '<svg class="i ' + c + '" viewBox="0 0 24 24" aria-hidden="true">' + (g.IC[n] || '') + '</svg>';
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const BRAND0 = {
    church: 'The PriestNation', logo: 'logo.png', minister: 'Sir Theophilus Newman', withLbl: 'With',
    colors: ['#f3d891', '#e8c77a', '#ffffff', '#1d2a4a', '#14224d', '#7b3fe4', '#ff453a', '#000000'],
    services: [
      { name: 'Sacred Service', day: 'Saturday', time: '9:00 AM', place: 'TPN Sanctuary, Oyarifa New York, Accra' },
      { name: 'Mid-week Service', day: '', time: '', place: 'TPN Sanctuary, Oyarifa New York, Accra' },
      { name: 'Pneumatourgia Night', day: '', time: '', place: 'TPN Sanctuary, Oyarifa New York, Accra' },
      { name: 'Prophetic Convocation', day: '', time: '7:30 PM', place: 'TPN Sanctuary, Oyarifa New York, Accra' }
    ],
    archives: 'The PriestNation Archives on Telegram', aiKey: ''
  };
  const A = { P: [], plan: [], B: Object.assign({}, BRAND0), ready: false, filter: 'all', q: '', day: ymd(new Date()) };
  g.A = A;

  // ---------- little helpers ----------
  let tt;
  function toast(m, ms = 2600) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms); }
  function sheet(html, mount) {
    const w = document.createElement('div'); w.className = 'sheet'; w.innerHTML = '<div class="glass" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(w);
    const close = () => { w.remove(); document.removeEventListener('keydown', k); };
    const k = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', k);
    w.addEventListener('click', e => { if (e.target === w || e.target.closest('[data-close]')) close(); });
    if (mount) mount(w.firstChild, close);
    return close;
  }
  function confirmBox(text, yes, cb) {
    sheet('<h3>' + esc(text) + '</h3><div class="row" style="margin-top:18px;justify-content:flex-end"><button class="btn w" data-close>Cancel</button><button class="btn d" id="cfy">' + esc(yes) + '</button></div>', (s, close) => { $('#cfy', s).onclick = () => { close(); cb(); }; });
  }
  function pickFile(accept) { return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => res(i.files[0] || null); i.click(); }); }
  // reads a picture and makes it no bigger than max pixels on its longest side
  async function shrink(file, max = 2000, type = 'image/jpeg', q = 0.9) {
    const url = typeof file === 'string' ? file : URL.createObjectURL(file);
    const im = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read that picture.')); i.src = url; });
    const z = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * z); c.height = Math.round(im.naturalHeight * z);
    const x = c.getContext('2d'); if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(im, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, type, q));
  }
  async function saveBlob(blob, name) {
    // phones: offer the share sheet (WhatsApp, Gallery); computers: download
    try { const f = new File([blob], name, { type: blob.type }); if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { await navigator.share({ files: [f], title: name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Saved to Downloads');
  }
  const when = t => { const d = new Date(t), s = (Date.now() - t) / 1000; if (s < 60) return 'Just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
  const KIND = { flyer: 'Flyer', design: 'Design', carousel: 'Carousel', picture: 'Picture', video: 'Sermon video', caption: 'Caption' };
  g.U = { $, $$, esc, icon, toast, sheet, confirmBox, pickFile, shrink, saveBlob, ymd, when };

  // ---------- navigation ----------
  const NAV = [['home', 'house', 'Home'], ['projects', 'folder', 'Projects'], ['plan', 'calendar', 'Plan'], ['brand', 'swatch-book', 'Brand']];
  const SIDE = [['home', 'house', 'Home'], ['flyers', 'layout-template', 'Flyers'], ['pictures', 'image', 'Pictures'], ['videos', 'film', 'Sermon videos'], ['carousels', 'gallery-horizontal-end', 'Carousels'], ['projects', 'folder', 'All projects'], ['plan', 'calendar', 'Plan'], ['brand', 'swatch-book', 'Brand kit']];
  function route() { return (location.hash || '#home').slice(1).split('-')[0] || 'home'; }
  function drawNav() {
    const r = route();
    $('#tab').innerHTML = NAV.map(([id, ic, n]) => '<a href="#' + id + '" class="' + (r === id || (id === 'projects' && ['flyers', 'pictures', 'carousels', 'videos'].includes(r)) ? 'on' : '') + '">' + icon(ic) + n + '</a>').join('');
    const next = A.plan.filter(x => !x.done && x.date >= ymd(new Date())).sort((a, b) => a.date < b.date ? -1 : 1)[0];
    $('#side').innerHTML = '<div class="br"><img src="app-icon.png" alt="" style="border-radius:8px"><b>TPN Media Studio</b></div>' + SIDE.map(([id, ic, n]) => '<a href="#' + id + '" class="' + (r === id ? 'on' : '') + '">' + icon(ic) + n + '</a>').join('') +
      '<div class="wk solid"><b style="font-weight:600">This week</b><div class="muted small" style="margin-top:4px">' + (next ? esc(next.title) + ', ' + new Date(next.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'long' }) : 'Nothing planned yet. Open Plan for ideas.') + '</div></div>';
  }
  function render() {
    if (!D.user || !D.staff) return signin();
    drawNav();
    const r = route(), v = $('#view');
    const map = { home, projects: () => projects(), flyers: () => projects('flyer'), pictures: () => projects('picture'), carousels: () => projects('carousel'), videos, plan, brand };
    (map[r] || home)(v);
    $('#tab').style.display = ''; $('#side').style.display = '';
  }
  addEventListener('hashchange', () => { render(); $('#view').scrollTop = 0; });

  // ---------- sign in ----------
  function signin() {
    $('#tab').style.display = 'none'; $('#side').innerHTML = ''; $('#side').style.display = 'none';
    const v = $('#view');
    if (D.user && !D.staff) {
      v.innerHTML = '<div class="signin glass"><img src="app-icon.png" alt="" style="width:52px;border-radius:12px"><h1 style="font-size:26px;margin:12px 0 6px">No access yet</h1><p class="muted">This account cannot open the studio. Ask your media team leader.</p><button class="btn w" id="so" style="margin-top:12px">Sign out</button></div>';
      $('#so').onclick = () => D.signOut(); return;
    }
    v.innerHTML = '<form class="signin glass" id="sf"><img src="app-icon.png" alt="" style="width:52px;border-radius:12px"><h1 style="font-size:28px;margin:12px 0 8px">TPN Media Studio</h1>' +
      '<label class="lb" for="se">Email</label><input class="in" id="se" type="email" autocomplete="username" required>' +
      '<label class="lb" for="sp">Password</label><input class="in" id="sp" type="password" autocomplete="current-password" required>' +
      '<p class="small" id="serr" style="color:#ff8a80;min-height:20px;margin:10px 0 0"></p><button class="btn" style="width:100%;margin-top:6px" id="sb">Sign in</button>' +
      '<button type="button" class="btn w sm" id="sfg" style="margin-top:12px">Forgot password</button></form>';
    $('#sf').onsubmit = async e => { e.preventDefault(); const b = $('#sb'); b.disabled = true; $('#serr').textContent = ''; try { await D.signIn($('#se').value, $('#sp').value); } catch (x) { $('#serr').textContent = /wrong-password|invalid-credential|user-not-found/.test(x.code || '') ? 'That email or password is not right.' : 'Could not sign in. Check the internet and try again.'; } b.disabled = false; };
    $('#sfg').onclick = async () => { const em = $('#se').value; if (!em) { $('#serr').textContent = 'Type your email first.'; return; } try { await D.reset(em); toast('A reset link was sent to ' + em); } catch (e) { $('#serr').textContent = 'Could not send the reset link.'; } };
  }

  // ---------- home ----------
  function card(p) {
    return '<button class="card" data-open="' + esc(p.id) + '"><div class="th" style="background-image:url(' + esc(p.thumb || '') + ')"></div><div class="tx"><b>' + esc(p.title || 'Untitled') + '</b><small>' + esc(KIND[p.type] || '') + ', ' + when(p.upd || 0) + '</small></div></button>';
  }
  function bindCards(v) { $$('[data-open]', v).forEach(b => b.onclick = () => open(A.P.find(x => x.id === b.dataset.open))); }
  let att = null; // a picture added to the ask box
  function home(v) {
    const rec = A.P.slice(0, 8);
    const first = !A.entered; A.entered = true;
    const strip = A.P.filter(p => p.thumb).slice(0, 10);
    v.innerHTML = '<div class="wrap' + (first ? ' enter' : '') + '"><div class="top r"><img src="app-icon.png" alt="" style="border-radius:8px"><b>TPN Media Studio</b><span class="sp"></span><a class="ib glass" href="#brand" aria-label="Brand kit and settings">' + icon('settings') + '</a></div>' +
      '<h1 class="kh r" style="--d:.08s" aria-label="Make a flyer, carousel, picture or video today">Make a<span class="cy" aria-hidden="true"><span>flyer.<br>carousel.<br>picture.<br>video.<br>flyer.</span></span>today.</h1>' +
      (strip.length ? '<div class="mq r" style="--d:.25s" aria-label="Recent work"><div class="t">' + strip.concat(strip).map(p => '<button data-open="' + esc(p.id) + '" style="background-image:url(' + esc(p.thumb) + ')" aria-label="' + esc(p.title || 'Open') + '"></button>').join('') + '</div></div>' : '<p class="lead r" style="--d:.2s">Say what the service needs. We draft it, you approve it.</p>') +
      '<div class="ask glass live r" style="--d:.35s"><textarea id="ask" rows="2" placeholder="Flyer for Sacred Service this Saturday, 9am, with Sir Theophilus Newman…" aria-label="What do you need">' + esc(A.askText || '') + '</textarea>' +
      '<div id="attv"></div><div class="row"><button class="chip" id="aPic">' + icon('image') + 'Picture</button><button class="chip" id="aMic">' + icon('mic') + 'Speak</button><span class="sp"></span><button class="go" id="aGo" aria-label="Make it">' + icon('arrow-up') + '</button></div></div>' +
      '<div class="tiles">' + [['flyer', 'layout-template', 'Flyer', 'Services and events'], ['picture', 'image', 'Picture', 'Create or edit'], ['video', 'film', 'Sermon video', 'Clips and captions'], ['carousel', 'gallery-horizontal-end', 'Carousel', 'Sermon excerpts']].map(([k, ic, n, d], i) => '<button class="tile solid r" style="--d:' + (0.45 + i * 0.08) + 's" data-new="' + k + '"><span class="ic">' + icon(ic) + '</span><span><b>' + n + '</b><small>' + d + '</small></span></button>').join('') + '</div>' +
      '<div class="sh r" style="--d:.8s"><b>Recent</b><a href="#projects">See all</a></div>' +
      (rec.length ? '<div class="grid">' + rec.map(card).join('') + '</div>' : '<div class="empty solid">Your flyers, pictures and carousels will show here, on every device you sign in on.</div>') + '</div>';
    bindCards(v);
    $$('[data-new]', v).forEach(b => b.onclick = () => newProject(b.dataset.new));
    const drawAtt = () => { $('#attv').innerHTML = att ? '<div class="row" style="margin:6px 0 2px"><img src="' + att.url + '" alt="" style="width:46px;height:46px;object-fit:cover;border-radius:10px"><span class="small muted">' + esc(att.name) + '</span><span class="sp"></span><button class="ib" id="attx" aria-label="Remove picture">' + icon('x') + '</button></div>' : ''; const x = $('#attx'); if (x) x.onclick = () => { att = null; drawAtt(); }; };
    drawAtt();
    $('#aPic').onclick = async () => { const f = await pickFile('image/*'); if (f) { att = { file: f, url: URL.createObjectURL(f), name: f.name }; drawAtt(); } };
    $('#aMic').onclick = () => listen($('#ask'), $('#aMic'));
    $('#aGo').onclick = () => askGo($('#ask').value.trim(), $('#aGo'));
    $('#ask').onkeydown = e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('#aGo').click(); };
    $('#ask').oninput = e => { A.askText = e.target.value; };
    // two tiles glow once after opening, to show where to start
    if (first && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const t = $$('.tile', v); setTimeout(() => t[0] && t[0].classList.add('g'), 2200); setTimeout(() => t[3] && t[3].classList.add('g'), 3400); }
  }
  function listen(box, btn) {
    const R = g.SpeechRecognition || g.webkitSpeechRecognition;
    if (!R) { toast('Speaking is not available on this browser. Use the keyboard microphone instead.'); return; }
    const r = new R(); r.lang = 'en-GH'; r.interimResults = true; const base = box.value ? box.value + ' ' : '';
    btn.classList.add('on'); r.onresult = e => { box.value = base + [...e.results].map(x => x[0].transcript).join(''); };
    r.onend = () => btn.classList.remove('on'); r.onerror = () => { btn.classList.remove('on'); toast('Could not hear you. Try again.'); };
    r.start();
  }
  function servicesText() { return A.B.services.map(s => s.name + (s.day ? ' (' + s.day + (s.time ? ' ' + s.time : '') + ')' : s.time ? ' (' + s.time + ')' : '') + (s.place ? ' at ' + s.place : '')).join('; '); }
  function nextDate(dayName) {
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], i = days.indexOf(String(dayName || '').toLowerCase()); if (i < 0) return '';
    const d = new Date(); d.setDate(d.getDate() + ((i - d.getDay() + 7) % 7)); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  }
  async function askGo(text, btn) {
    if (!text && !att) { $('#ask').focus(); return; }
    btn.innerHTML = '<span class="busy"></span>'; btn.disabled = true;
    try {
      const today = new Date().toDateString();
      const j = await AI.ask('Today is ' + today + '. Our services: ' + servicesText() + '. Our minister: ' + A.B.minister + '.\nRequest from the media team: "' + text + '"' + (att ? ' (they attached a photo)' : '') +
        '\nDecide what to make and reply as JSON with: kind ("flyer", "carousel", "picture", "caption" or "ideas"), title (short project name), ' +
        'flyer {look: one of gold, purple, white, sunrise, olive; title (one or two big words, e.g. "Sacred"); sub (second line, e.g. "Service"); extra (optional theme line or empty); withLbl ("With" or "Ministering" etc); name; day (e.g. "Saturday"); date (e.g. "20 December"); time; place}, ' +
        'carousel {look: ink, paper or royal; slides: [{kind: cover|point|quote|end, kicker, title, body}] 5 to 8 slides}, picture {prompt: a detailed description for an image generator, no text in the picture}, text (for caption or ideas: the finished words).', { json: true });
      const kind = j.kind || 'flyer';
      if (kind === 'flyer') g.DS.open(null, { brief: text, photos: att ? [att.file] : [], auto: true }); else if (kind === 'carousel') await createCarousel(j.title || 'Carousel', (j.carousel || {}).look || 'ink', (j.carousel || {}).slides || []);
      else if (kind === 'picture') g.PIC.open(null, { prompt: (j.picture || {}).prompt || text, auto: true, attach: att && att.file });
      else textSheet(j.title || (kind === 'caption' ? 'Caption' : 'Ideas'), j.text || '');
      att = null; A.askText = ''; const a = $('#ask'); if (a) a.value = '';
    } catch (e) { toast(e.message || 'Something went wrong. Try again.'); }
    btn.innerHTML = icon('arrow-up'); btn.disabled = false;
  }
  function textSheet(title, text) {
    sheet('<h3>' + esc(title) + '</h3><textarea class="in" id="tsx" style="min-height:220px;margin-top:10px">' + esc(text) + '</textarea><div class="row" style="margin-top:12px"><button class="btn w" data-close>Close</button><span class="sp"></span><button class="btn" id="tsc">' + icon('copy') + 'Copy</button></div>',
      s => { $('#tsc', s).onclick = async () => { try { await navigator.clipboard.writeText($('#tsx', s).value); toast('Copied'); } catch (e) { $('#tsx', s).select(); toast('Select the words and copy them'); } }; });
  }
  g.textSheet = textSheet;

  // ---------- making new things ----------
  function flyerData(f) {
    const svc = A.B.services[0] || {};
    return { brand: A.B.church, logo: A.B.logo, title: f.title || 'Sacred', sub: f.sub == null ? 'Service' : f.sub, extra: f.extra || '', withLbl: f.withLbl || A.B.withLbl || 'With', name: f.name == null ? A.B.minister : f.name, day: f.day || svc.day || '', date: f.date || '', time: f.time || svc.time || '', place: f.place || svc.place || '', photo: f.photo || '', photoCut: !!f.photoCut };
  }
  async function createFlyer(title, f, photo) {
    const id = D.newId(), d = flyerData(Object.assign({}, f, { photo: photo || '' }));
    const p = { id, type: 'flyer', title, look: (f && f.look) || 'gold', size: 'post', data: d, pages: [], thumb: '' };
    await D.put('media_projects', id, p); g.ED.open(p, { fresh: true });
  }
  async function createCarousel(title, look, slides) {
    const id = D.newId();
    if (!slides.length) slides = [{ kind: 'cover', kicker: 'Sermon excerpts', title: 'Type the message title' }, { kind: 'point', title: 'The first key point', body: 'A line or two from the message.' }, { kind: 'quote', title: 'A strong line from the sermon.', body: A.B.minister }, { kind: 'end', title: 'Listen to the full message', body: A.B.archives }];
    const p = { id, type: 'carousel', title, look: g.TPL.CLOOKS[look] ? look : 'ink', size: 'post', data: { brand: A.B.church, foot: A.B.minister, slides }, pages: [], thumb: '' };
    await D.put('media_projects', id, p); g.ED.open(p, { fresh: true });
  }
  function newProject(k) {
    if (k === 'flyer') return sheet('<h3>New flyer</h3><button class="glass" id="nfDs" style="display:flex;width:100%;text-align:left;padding:16px;margin:10px 0 14px;border-radius:18px;align-items:center;gap:12px">' + icon('wand-sparkles') + '<span><b style="font-weight:600">Design from nothing</b><br><span class="muted small">Describe it and add photos. A new, professional design every time.</span></span></button><p class="muted small" style="margin:2px 0 8px">Or a quick flyer from a ready look:</p>' +
      A.B.services.map((s, i) => '<button class="solid" data-svc="' + i + '" style="display:flex;width:100%;text-align:left;padding:14px;margin-bottom:8px;border-radius:16px;align-items:center;gap:12px">' + icon('layout-template') + '<span><b style="font-weight:600">' + esc(s.name) + '</b><br><span class="muted small">' + esc([s.day, s.time].filter(Boolean).join(', ') || 'Set the day and time in the flyer') + '</span></span></button>').join('') +
      '<button class="solid" data-svc="-1" style="display:flex;width:100%;text-align:left;padding:14px;border-radius:16px;align-items:center;gap:12px">' + icon('plus') + '<b style="font-weight:600">Another event</b></button>',
      (s, close) => { $('#nfDs', s).onclick = () => { close(); g.DS.open(null, {}); }; $$('[data-svc]', s).forEach(b => b.onclick = async () => {
        close(); const sv = A.B.services[+b.dataset.svc];
        if (!sv) return createFlyer('New event flyer', { title: 'Event', sub: 'Name', name: '', day: '', time: '', place: (A.B.services[0] || {}).place || '' });
        const w = sv.name.split(' '), t = w.length > 1 ? w.slice(0, -1).join(' ') : sv.name, sub = w.length > 1 ? w[w.length - 1] : '';
        createFlyer(sv.name + ' flyer', { title: t, sub, day: sv.day, date: nextDate(sv.day), time: sv.time, place: sv.place, look: 'gold' });
      }); });
    if (k === 'carousel') return sheet('<h3>New carousel</h3><p class="muted small" style="margin:2px 0 8px">Paste the sermon write-up or notes. We pick the strongest lines and lay out the slides.</p><textarea class="in" id="ctx" style="min-height:170px" placeholder="Paste the sermon notes here…"></textarea>' +
      '<div class="row" style="margin-top:12px"><button class="btn w" id="cbl">Start blank</button><span class="sp"></span><button class="btn" id="cgo">' + icon('sparkles') + 'Make slides</button></div>',
      (s, close) => {
        $('#cbl', s).onclick = () => { close(); createCarousel('New carousel', 'ink', []); };
        $('#cgo', s).onclick = async () => {
          const t = $('#ctx', s).value.trim(); if (!t) return $('#ctx', s).focus(); const b = $('#cgo', s); b.innerHTML = '<span class="busy"></span> Working'; b.disabled = true;
          try { const j = await AI.ask('Make an Instagram carousel of sermon excerpts from these notes by ' + A.B.minister + '. Use the speaker\'s own strongest lines, lightly tidied. Reply JSON {title, look: ink|paper|royal, slides:[{kind: cover|point|quote|end, kicker, title, body}]} with 6 to 9 slides: first a cover (title = message title), last an end slide pointing to ' + A.B.archives + '. Keep each title under 18 words and body under 35 words.\n\nNotes:\n' + t.slice(0, 12000), { json: true });
            close(); createCarousel(j.title || 'Sermon excerpts', j.look || 'ink', j.slides || []);
          } catch (e) { toast(e.message); b.innerHTML = icon('sparkles') + 'Make slides'; b.disabled = false; }
        };
      });
    if (k === 'picture') return g.PIC.open(null, {});
    if (k === 'video') return videos($('#view'), true);
  }
  function open(p) {
    if (!p) return;
    if (p.type === 'picture') return g.PIC.open(p, {});
    if (p.type === 'design') return g.DS.open(p, {});
    if (p.type === 'flyer' || p.type === 'carousel') return g.ED.open(p, {});
    toast('This kind opens in the next update.');
  }
  g.App = { open, createFlyer, createCarousel, flyerData, nextDate, start, render };

  // ---------- projects ----------
  function projects(only) {
    const v = $('#view'); if (only) A.filter = only; else if (!['all', 'flyer', 'carousel', 'picture'].includes(A.filter)) A.filter = 'all';
    const list = A.P.filter(p => (A.filter === 'all' || p.type === A.filter || (A.filter === 'flyer' && p.type === 'design')) && (!A.q || (p.title || '').toLowerCase().includes(A.q.toLowerCase())));
    v.innerHTML = '<div class="wrap"><div class="top"><b style="font-size:22px">' + (only ? KIND[only] + 's' : 'Projects') + '</b><span class="sp"></span><button class="btn sm" id="pnew">' + icon('plus') + 'New</button></div>' +
      '<div class="row" style="margin:12px 0"><input class="in" id="pq" placeholder="Search" value="' + esc(A.q) + '" aria-label="Search projects"></div>' +
      '<div class="row scroll" style="margin-bottom:14px">' + [['all', 'All'], ['flyer', 'Flyers'], ['carousel', 'Carousels'], ['picture', 'Pictures']].map(([k, n]) => '<button class="chip ' + (A.filter === k ? 'on' : '') + '" data-f="' + k + '">' + n + '</button>').join('') + '</div>' +
      (list.length ? '<div class="grid">' + list.map(p => '<div style="position:relative">' + card(p) + '<button class="ib glass" data-menu="' + esc(p.id) + '" aria-label="More" style="position:absolute;top:8px;right:8px;width:36px;height:36px">' + icon('pencil') + '</button></div>').join('') + '</div>' : '<div class="empty solid">Nothing here yet.</div>') + '</div>';
    bindCards(v);
    $('#pq').oninput = e => { A.q = e.target.value; clearTimeout(A.qt); A.qt = setTimeout(() => { projects(only); const q = $('#pq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 250); };
    $$('[data-f]', v).forEach(b => b.onclick = () => { A.filter = b.dataset.f; projects(); });
    $('#pnew').onclick = () => newProject(only || 'flyer');
    $$('[data-menu]', v).forEach(b => b.onclick = e => { e.stopPropagation(); const p = A.P.find(x => x.id === b.dataset.menu); projMenu(p); });
  }
  function projMenu(p) {
    sheet('<h3>' + esc(p.title || 'Untitled') + '</h3><label class="lb" for="pmn">Name</label><input class="in" id="pmn" value="' + esc(p.title || '') + '">' +
      '<div class="row" style="margin-top:16px;flex-wrap:wrap"><button class="btn d" id="pmd">' + icon('trash-2') + 'Delete</button><button class="btn w" id="pmc">' + icon('copy') + 'Duplicate</button><span class="sp"></span><button class="btn" id="pms">Save</button></div>',
      (s, close) => {
        $('#pms', s).onclick = async () => { await D.put('media_projects', p.id, { title: $('#pmn', s).value.trim() || 'Untitled' }); close(); toast('Saved'); };
        $('#pmc', s).onclick = async () => { const id = D.newId(), c = JSON.parse(JSON.stringify(p)); delete c.id; c.title = (p.title || 'Untitled') + ' copy'; await D.put('media_projects', id, c); close(); toast('Duplicated'); };
        $('#pmd', s).onclick = () => { close(); confirmBox('Delete "' + (p.title || 'Untitled') + '" on every device?', 'Delete', async () => { await D.del('media_projects', p.id); toast('Deleted'); }); };
      });
  }
  function videos(v, fromTile) {
    v.innerHTML = '<div class="wrap"><div class="top"><b style="font-size:22px">Sermon videos</b></div><div class="glass" style="border-radius:24px;padding:22px;margin-top:14px"><h2 style="margin:0 0 8px">Coming in the next update</h2><p class="muted" style="margin:0">The sermon editor writes out every word of the message, lets you keep lines by highlighting them, adds captions in your styles and makes vertical clips for WhatsApp and Reels. It is being built now, after flyers, pictures and carousels.</p></div></div>';
    if (fromTile) location.hash = '#videos';
  }

  // ---------- plan ----------
  function plan(v) {
    const now = new Date(), mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const days = [...Array(7)].map((_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
    if (!days.some(d => ymd(d) === A.day)) A.day = ymd(now);
    const items = A.plan.filter(x => x.date === A.day);
    v.innerHTML = '<div class="wrap"><div class="top"><b style="font-size:22px">This week</b><span class="sp"></span><button class="btn sm w" id="padd">' + icon('plus') + 'Add</button><button class="btn sm" id="pgen">' + icon('sparkles') + 'New ideas</button></div>' +
      '<div class="days">' + days.map(d => { const k = ymd(d), n = A.plan.filter(x => x.date === k).length; return '<button class="' + (k === A.day ? 'on' : '') + '" data-d="' + k + '">' + d.toLocaleDateString(undefined, { weekday: 'short' }) + '<b>' + d.getDate() + '</b>' + (n ? '<span style="width:5px;height:5px;border-radius:50%;background:currentColor;margin-top:2px"></span>' : '') + '</button>'; }).join('') + '</div>' +
      (items.length ? items.map(x => '<div class="idea solid" style="' + (x.done ? 'opacity:.55' : '') + '"><div class="k">' + esc(KIND[x.kind] || 'Post') + '</div><h3>' + esc(x.title) + '</h3><p>' + esc(x.note || '') + '</p>' +
        '<div class="row" style="margin-top:12px;flex-wrap:wrap"><button class="btn sm" data-make="' + esc(x.id) + '">Make it</button><button class="btn sm w" data-cap="' + esc(x.id) + '">' + icon('message-circle') + 'Caption</button><span class="sp"></span><button class="ib" data-done="' + esc(x.id) + '" aria-label="Mark done">' + icon('check') + '</button><button class="ib" data-del="' + esc(x.id) + '" aria-label="Delete">' + icon('trash-2') + '</button></div></div>').join('')
        : '<div class="empty solid">Nothing planned for this day. Tap New ideas and we will plan the week around your services.</div>') + '</div>';
    $$('[data-d]', v).forEach(b => b.onclick = () => { A.day = b.dataset.d; plan(v); });
    $('#pgen').onclick = async () => {
      const b = $('#pgen'); b.innerHTML = '<span class="busy"></span> Planning'; b.disabled = true;
      try {
        const j = await AI.ask('Plan social media posts for this week (' + days.map(ymd).join(', ') + ') for the church media team. Services: ' + servicesText() + '. Build up to the services, share sermon excerpts after them, invite people, and thank Christ World Partners. Reply JSON {items:[{date: one of those dates, kind: flyer|carousel|picture|caption, title, note}]} with 5 to 9 items, notes under 25 words.', { json: true });
        for (const it of (j.items || [])) { if (!days.some(d => ymd(d) === it.date)) continue; const id = D.newId(); await D.put('media_plan', id, { date: it.date, kind: KIND[it.kind] ? it.kind : 'caption', title: String(it.title || '').slice(0, 140), note: String(it.note || '').slice(0, 400), done: false }); }
        toast('Week planned');
      } catch (e) { toast(e.message); }
      b.innerHTML = icon('sparkles') + 'New ideas'; b.disabled = false;
    };
    $('#padd').onclick = () => sheet('<h3>Add to the plan</h3><label class="lb" for="ati">What</label><input class="in" id="ati" placeholder="Sacred Service reminder"><label class="lb" for="ak">Kind</label><select class="in" id="ak">' + ['flyer', 'carousel', 'picture', 'caption'].map(k => '<option value="' + k + '">' + KIND[k] + '</option>').join('') + '</select><label class="lb" for="an">Note</label><input class="in" id="an"><div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn" id="aok">Add</button></div>',
      (s, close) => { $('#aok', s).onclick = async () => { const t = $('#ati', s).value.trim(); if (!t) return; await D.put('media_plan', D.newId(), { date: A.day, kind: $('#ak', s).value, title: t, note: $('#an', s).value.trim(), done: false }); close(); }; });
    const find = id => A.plan.find(x => x.id === id);
    $$('[data-done]', v).forEach(b => b.onclick = () => { const x = find(b.dataset.done); D.put('media_plan', x.id, { done: !x.done }); });
    $$('[data-del]', v).forEach(b => b.onclick = () => D.del('media_plan', b.dataset.del));
    $$('[data-cap]', v).forEach(b => b.onclick = async () => { const x = find(b.dataset.cap); b.disabled = true; try { const t = await AI.ask('Write a warm social media caption for: ' + x.title + '. ' + (x.note || '') + ' Services: ' + servicesText() + '. Under 70 words, end with 3 to 5 hashtags including #ThePriestNation.'); textSheet('Caption', t); } catch (e) { toast(e.message); } b.disabled = false; });
    $$('[data-make]', v).forEach(b => b.onclick = () => { const x = find(b.dataset.make); if (x.kind === 'caption') return $('[data-cap="' + x.id + '"]').click(); location.hash = '#home'; setTimeout(() => { const a = $('#ask'); if (a) { a.value = 'Make a ' + x.kind + ': ' + x.title + '. ' + (x.note || ''); $('#aGo').click(); } }, 50); });
  }

  // ---------- brand kit ----------
  function brand(v) {
    const B = A.B;
    v.innerHTML = '<div class="wrap" style="max-width:760px"><div class="top"><b style="font-size:22px">Brand kit</b></div><p class="muted" style="margin:6px 4px 0">Used in every flyer and carousel. Changes save for the whole team.</p>' +
      '<div class="glass" style="border-radius:24px;padding:18px;margin-top:16px"><div class="row"><img src="' + esc(B.logo) + '" alt="Logo" style="width:64px;height:64px;object-fit:contain;border-radius:14px;background:#ffffff10"><div class="sp"><b style="font-weight:600">Logo</b><div class="muted small">A see-through PNG looks best.</div></div><button class="btn sm w" id="blogo">Change</button></div>' +
      '<label class="lb" for="bch">Church name</label><input class="in" id="bch" value="' + esc(B.church) + '">' +
      '<label class="lb" for="bmi">Minister</label><input class="in" id="bmi" value="' + esc(B.minister) + '">' +
      '<label class="lb" for="bwl">Word before the name</label><input class="in" id="bwl" value="' + esc(B.withLbl) + '">' +
      '<label class="lb" for="bar">Where full messages are</label><input class="in" id="bar" value="' + esc(B.archives) + '">' +
      '<label class="lb">Colours</label><div class="sw" id="bcol">' + B.colors.map((c, i) => '<button style="background:' + esc(c) + '" data-ci="' + i + '" aria-label="Colour ' + esc(c) + '"></button>').join('') + '<button data-ci="new" aria-label="Add colour" style="display:grid;place-items:center">' + icon('plus') + '</button></div></div>' +
      '<h2>Services</h2>' + B.services.map((s, i) => '<div class="solid" style="padding:14px;margin-bottom:10px;border-radius:18px"><div class="row"><input class="in" data-sv="' + i + '" data-k="name" value="' + esc(s.name) + '" aria-label="Service name" style="font-weight:600"><button class="ib" data-svd="' + i + '" aria-label="Remove service">' + icon('trash-2') + '</button></div>' +
        '<div class="row" style="margin-top:8px"><input class="in" data-sv="' + i + '" data-k="day" value="' + esc(s.day) + '" placeholder="Day" aria-label="Day"><input class="in" data-sv="' + i + '" data-k="time" value="' + esc(s.time) + '" placeholder="Time" aria-label="Time"></div><input class="in" data-sv="' + i + '" data-k="place" value="' + esc(s.place) + '" placeholder="Place" aria-label="Place" style="margin-top:8px"></div>').join('') +
      '<button class="btn w" id="bsadd">' + icon('plus') + 'Add a service</button>' +
      '<h2>Example flyers</h2><div class="solid" style="padding:16px;border-radius:18px"><div class="muted small" style="margin-bottom:12px">Add your past flyers, countdowns and pictures, up to 30. The designer studies each one once and keeps what it learned for every future design. It learns your quality and taste, never copies one.</div><div class="row" style="flex-wrap:wrap;gap:8px">' + (B.examples || []).map((u, i) => '<div style="position:relative"><img src="' + esc(u) + '" alt="Example flyer" style="width:84px;height:105px;object-fit:cover;border-radius:12px;display:block"><button class="ib glass" data-exd="' + i + '" aria-label="Remove example" style="position:absolute;top:-8px;right:-8px;width:28px;height:28px">' + icon('x') + '</button></div>').join('') + ((B.examples || []).length < 30 ? '<button class="solid" id="bexa" style="width:84px;height:105px;border-radius:12px;display:grid;place-items:center" aria-label="Add example flyers">' + icon('image-plus') + '</button>' : '') + '</div>' +
        '<div class="muted small" id="bexs" style="margin-top:10px">' + ((B.examples || []).length ? (B.examplesNote ? 'The designer has studied ' + (B.exampleNotes || []).length + ' of these.' : 'Not studied yet. It happens when you add one.') : '') + '</div></div>' +
      '<h2>Assistant</h2><div class="solid" style="padding:16px;border-radius:18px"><b style="font-weight:600">Last helper used</b><div class="muted small" style="margin:4px 0 14px">' + (AI.LAST.at ? esc(AI.LAST.level) + ': ' + esc(AI.LAST.name) + ', ' + when(AI.LAST.at) : 'Nothing made yet on this device.') + '</div>' +
      '<b style="font-weight:600">Church designer accounts</b><div class="muted small" id="bacc" style="margin:4px 0 14px">Checking…</div><b style="font-weight:600">Top designer this month</b><div class="muted small" id="bbud" style="margin:4px 0 14px">Checking…</div><b style="font-weight:600">Offline helper (this device)</b><div class="muted small" style="margin:4px 0 10px">A smaller AI kept on this device. It takes over only when every online helper is unavailable, and works with no internet and no limits. One download of about ' + (matchMedia('(pointer:coarse)').matches ? '1.5' : '2.5') + ' GB.</div><div id="bloc"></div>' +
      '<div style="height:1px;background:#ffffff1a;margin:14px 0"></div><p class="muted small" style="margin:0 0 8px">Picture key (optional). A free key from the picture service removes waiting and the small mark on made pictures.</p><input class="in" id="bkey" type="password" value="' + esc(B.aiKey || '') + '" placeholder="Free key (optional)" autocomplete="off"></div>' +
      '<h2>Apps</h2><div class="solid" style="padding:16px;border-radius:18px"><div class="row"><span class="sp"><b style="font-weight:600">Windows app</b><br><span class="muted small">For the computer. It opens straight into the studio and updates by itself.</span></span><a class="btn sm" href="TPN-Media-Studio-Setup.exe" download>' + icon('download') + 'Download</a></div>' +
      '<div class="muted small" style="margin-top:12px">On a phone: open this page in Chrome or Safari, then choose Add to Home screen. Everything you make shows on every device.</div></div>' +
      '<h2>Account</h2><div class="solid row" style="padding:14px 16px;border-radius:18px"><span class="sp muted">' + esc(D.user.email) + '</span><button class="btn sm w" id="bout">' + icon('log-out') + 'Sign out</button></div>' +
      '<div class="row" style="margin:20px 0 10px"><span class="sp"></span><button class="btn" id="bsave">Save brand kit</button></div></div>';
    const read = () => { const b = Object.assign({}, A.B, { church: $('#bch').value.trim() || BRAND0.church, minister: $('#bmi').value.trim(), withLbl: $('#bwl').value.trim() || 'With', archives: $('#bar').value.trim(), aiKey: $('#bkey').value.trim() }); b.services = A.B.services.map((s, i) => { const o = {}; $$('[data-sv="' + i + '"]').forEach(x => o[x.dataset.k] = x.value.trim()); return o; }); return b; };
    const save = async b => { A.B = b; AI.S.key = b.aiKey || ''; await D.put('media_brand', 'main', b); };
    $('#bsave').onclick = async () => { await save(read()); toast('Brand kit saved for the team'); };
    $('#bsadd').onclick = async () => { const b = read(); b.services = b.services.concat([{ name: 'New service', day: '', time: '', place: (b.services[0] || {}).place || '' }]); await save(b); brand(v); };
    $$('[data-svd]').forEach(x => x.onclick = async () => { const b = read(); b.services.splice(+x.dataset.svd, 1); await save(b); brand(v); });
    (D.call ? D.call('/tv/ai/status', {}) : Promise.reject()).then(j => { const el = $('#bacc'); if (!el) return; if (!j || !j.ok) { el.textContent = 'Not set up yet on the church server.'; return; } el.textContent = [['Google Gemini', j.gemini], ['OpenRouter', j.openrouter], ['Cloudflare', j.cloudflare]].map(([n, on]) => n + ': ' + (on ? 'connected' : 'not connected')).join(' · '); }).catch(() => { const el = $('#bacc'); if (el) el.textContent = 'Not set up yet on the church server.'; });
    AI.local.topSignedIn().then(on => { if (on) return; const el = $('#bbud'); if (!el) return; el.innerHTML = 'Not signed in on this device. <button class="btn sm w" id="btop" style="margin-top:8px">Sign in to the top designer</button>'; $('#btop').onclick = async () => { try { await AI.local.topSignIn(); toast('Signed in'); brand(v); } catch (e) { toast('Sign-in was closed.'); } }; });
    AI.budget(true).then(b => { const el = $('#bbud'); if (!el || $('#btop')) return; el.textContent = b.left == null ? 'Shown after the first design on this account.' : b.all ? Math.max(0, Math.round(100 * b.left / b.all)) + '% left. When it runs low, the backup designers take over by themselves, and it refills at the start of each month.' : 'Available.'; });
    // each picture is studied once, in small groups, and what was learned is kept for good
    const study = async b => {
      const el = $('#bexs'), all = b.examples || [], notes = {};
      (b.exampleNotes || []).forEach(x => { if (x && all.includes(x.u)) notes[x.u] = x.n; });
      const todo = all.filter(u => !notes[u]); let fails = 0;
      for (let i = 0; i < todo.length; i += 2) {
        const grp = todo.slice(i, i + 2);
        { const e2 = $('#bexs'); if (e2) e2.textContent = 'The designer is studying them… ' + Math.min(i + grp.length, todo.length) + ' of ' + todo.length; }
        try {
          const t = String(await Promise.race([new Promise((_, rj) => setTimeout(() => rj(new Error('slow')), 280000)), AI.vision('These are ' + grp.length + ' past designs or photos of a church media team, in order. For each one write exactly one line, starting with its number, then its kind in capitals (COUNTDOWN, SERVICE POSTER, QUOTE, ANNOUNCEMENT, THANKSGIVING, EVENT, PHOTO, OTHER), then a precise description another designer can learn from: layout, type (kinds of fonts, sizes, case, spacing), colours and light, how photos and cut-out people are used, depth and finishing, how details are placed. For a plain PHOTO, describe the people, setting and light instead. Under 70 words per line. No praise.', grp)]));
          const lines = t.split(/\n+/).map(x => x.trim()).filter(x => /^\W*\d/.test(x));
          grp.forEach((u, k) => { const ln = lines.find(x => new RegExp('^\\W*' + (k + 1) + '\\b').test(x)) || lines[k]; if (ln) notes[u] = ln.replace(/^\W*\d+\W*/, '').slice(0, 600); });
        } catch (e) { if (++fails > 1) break; }
        b.exampleNotes = all.filter(u => notes[u]).map(u => ({ u, n: notes[u] })); b.examplesNote = all.filter(u => notes[u]).map(u => '- ' + notes[u]).join('\n').slice(0, 6000); try { await save(b); } catch (e) {}
      }
      b.exampleNotes = all.filter(u => notes[u]).map(u => ({ u, n: notes[u] }));
      b.examplesNote = all.filter(u => notes[u]).map(u => '- ' + notes[u]).join('\n').slice(0, 6000);
    };
    const ba = $('#bexa'); if (ba) ba.onclick = async () => { const fs = await new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true; i.onchange = () => res([...i.files]); i.click(); }); if (!fs.length) return; toast('Saving…'); try { const b = read(); b.examples = (b.examples || []).slice(); const list = fs.slice(0, 30 - b.examples.length); let k = 0; for (const f of list) { const el = $('#bexs'); if (el) el.textContent = 'Saving ' + (++k) + ' of ' + list.length + '…'; b.examples.push(await D.upload(await shrink(f, 1400))); } await save(b); brand(v); toast('Saved for the team'); studyNow(); } catch (e) { toast(e.message); } };
    // studying runs after the pictures are saved and shown; it needs a designer that can see pictures
    async function studyNow() { const b = Object.assign({}, A.B); const before = (b.exampleNotes || []).length; await study(b); if ((b.exampleNotes || []).length !== before || b.examplesNote !== A.B.examplesNote) { await save(b); if (route() === 'brand') brand(v); } else { const el = $('#bexs'); if (el) el.textContent = (b.examples || []).length + ' saved. Not studied yet: studying needs the top designer, which is resting until its allowance refills. They will be studied then, by themselves.'; } }
    const bst = $('#bexs'); if (bst && (A.B.examples || []).length > (A.B.exampleNotes || []).length && !brand.tried) { brand.tried = true; setTimeout(studyNow, 1500); }
    $$('[data-exd]').forEach(x => x.onclick = async () => { const b = read(); b.examples = (b.examples || []).filter((u, i) => i !== +x.dataset.exd); await study(b); await save(b); brand(v); });
    $('#blogo').onclick = async () => { const f = await pickFile('image/png,image/*'); if (!f) return; toast('Saving the logo…'); try { const url = await D.upload(await shrink(f, 800, 'image/png')); const b = read(); b.logo = url; await save(b); brand(v); } catch (e) { toast(e.message); } };
    $$('[data-ci]').forEach(x => x.onclick = () => {
      const i = x.dataset.ci, cur = i === 'new' ? '#ffffff' : A.B.colors[+i];
      sheet('<h3>Colour</h3><input type="color" id="cc" value="' + esc(cur) + '" style="width:100%;height:120px;border:0;background:none;margin-top:10px"><div class="row" style="margin-top:12px">' + (i !== 'new' ? '<button class="btn d" id="ccd">Remove</button>' : '') + '<span class="sp"></span><button class="btn" id="cco">Use</button></div>',
        (s, close) => { $('#cco', s).onclick = async () => { const b = read(); if (i === 'new') b.colors = b.colors.concat([$('#cc', s).value]); else b.colors[+i] = $('#cc', s).value; await save(b); close(); brand(v); }; const d = $('#ccd', s); if (d) d.onclick = async () => { const b = read(); b.colors.splice(+i, 1); await save(b); close(); brand(v); }; });
    });
    const drawLoc = (msg) => {
      const el = $('#bloc'); if (!el) return;
      if (!AI.local.supported() || drawLoc.no) { el.innerHTML = '<span class="muted small">This device cannot run the offline helper: it needs a computer with a graphics card. The other designers still work here.</span>'; return; }
      el.innerHTML = msg ? '<div class="row"><span class="busy"></span><span class="small">' + esc(msg) + '</span></div>' : AI.local.on() ? '<div class="row"><span class="small" style="color:#9be3b0">' + icon('check') + ' Ready on this device</span><span class="sp"></span><button class="btn sm d" id="blocx">Remove</button></div>' : '<button class="btn sm" id="blocgo">' + icon('download') + 'Download offline helper</button>';
      const go = $('#blocgo'); if (go) go.onclick = async () => { drawLoc('Starting…'); try { await AI.local.setup((p, t) => drawLoc('Downloading ' + Math.round(p * 100) + '%')); toast('Offline helper is ready'); } catch (e) { toast(e.message || 'Could not download it.'); try { localStorage.removeItem('tpnms-local'); } catch (x) {} } drawLoc(); };
      const x = $('#blocx'); if (x) x.onclick = () => confirmBox('Remove the offline helper from this device?', 'Remove', async () => { await AI.local.remove(); drawLoc(); });
    };
    drawLoc(); AI.local.check().then(ok => { if (!ok) { drawLoc.no = true; drawLoc(); } });
    $('#bout').onclick = () => confirmBox('Sign out of TPN Media Studio on this device?', 'Sign out', () => D.signOut());
  }

  // ---------- start ----------
  let unsub = [];
  function start() {
    fabric.FabricObject.customProperties = ['name', 'raw', 'caseMode', 'locked'];
    if (D.demo) { AI.S.demo = !/[?&]live\b/.test(location.search); }
    D.init();
    D.onUser((u, staff) => {
      unsub.forEach(f => f && f()); unsub = [];
      if (u && staff) {
        unsub.push(D.watch('media_projects', l => { A.P = l; if (!$('#ed').classList.contains('on') && !$('#ds') && !$('#pic')) render(); }));
        unsub.push(D.watch('media_plan', l => { A.plan = l; drawNav(); if (route() === 'plan' && !document.querySelector('.sheet')) render(); }));
        unsub.push(D.watchDoc('media_brand', 'main', b => { A.B = Object.assign({}, BRAND0, b || {}); AI.S.key = A.B.aiKey || ''; if (route() === 'brand' && !document.activeElement.matches('input,textarea')) render(); }));
      }
      render();
    });
    if ('serviceWorker' in navigator && !D.demo) navigator.serviceWorker.register('sw.js').catch(() => {});
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
  }
})(window);
