/* TPN Media Studio: the designer. Each flyer is designed from nothing by the assistant, from a short brief and
   the team's photos, then changed in plain words or by typing on it. The design is HTML and CSS, drawn in a closed frame
   and saved as a picture with modern-screenshot (MIT). */
(function (g) {
  'use strict';
  const { $, $$, esc, icon, toast, sheet, pickFile, shrink, saveBlob } = g.U;
  const SIZES = { post: [1080, 1350, 'Post 4:5'], square: [1080, 1080, 'Square'], story: [1080, 1920, 'Status / Story'], wide: [1920, 1080, 'Screen 16:9'] };
  const FONTS = ['Anton', 'Bebas Neue', 'Oswald', 'League Gothic', 'Archivo Black', 'Playfair Display', 'Cormorant Garamond', 'DM Serif Display', 'Cinzel', 'Great Vibes', 'Montserrat', 'Poppins', 'Inter', 'Space Grotesk'];
  const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Anton&family=Bebas+Neue&family=Oswald:wght@400;500;600;700&family=League+Gothic&family=Archivo+Black&family=Playfair+Display:ital,wght@0,400;0,600;0,700;0,900;1,400;1,600&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=DM+Serif+Display:ital@0;1&family=Cinzel:wght@500;700;900&family=Great+Vibes&family=Montserrat:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,500&family=Poppins:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;700&display=swap';
  const IDEAS = [['countdown', 'Countdown', 'A countdown post: a huge number of days left with a photo showing through inside the number, "days to go", progress dots, the service details in a band at the bottom, the minister cut out standing at the side.'], ['behind', 'Big title behind', 'Huge tall condensed title letters filling the page, with the person cut out and standing in front of the letters, on a soft blurred warm background, small details in the corners.'], ['editorial', 'Elegant editorial', 'Calm editorial look: warm off-white paper, large italic serif headline, generous space, a framed photo, small spaced capitals for details.'], ['bold', 'Bold and bright', 'Bold modern poster with strong colour blocks, big type and the person cut out and overlapping the blocks.'], ['night', 'Night glow', 'Dark night background with soft glowing light, gold accents and a cut-out person lit from behind.']];
  const S = { p: null, busy: false, html: '', chat: [], editing: false, ready: false, cb: {} };
  g.DS = S;
  const sz = () => SIZES[S.p.size] || SIZES.post;

  // ---------- the design frame ----------
  function srcdoc(html) {
    const [W, H] = sz(), lib = new URL('lib/modern-screenshot.js', location.href).href;
    return '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="' + FONT_CSS + '">' +
      '<style id="__s">:root{color-scheme:dark}html,body{margin:0;background:transparent;overflow:hidden}#d{transform-origin:0 0}[contenteditable]:focus{outline:3px solid #e09a6b;outline-offset:4px}</style>' +
      '<script src="' + lib + '"><\/script></head><body>' + html + '<script>(function(){var W=' + W + ',H=' + H + ';' +
      'function d(){return document.getElementById("d")}' +
      'function fit(){var e=d();if(!e)return;var z=Math.min(innerWidth/W,innerHeight/H);e.style.transform="scale("+z+")";e.style.marginLeft=Math.max(0,(innerWidth-W*z)/2)+"px"}' +
      'addEventListener("resize",fit);fit();' +
      'function clean(){var c=d().cloneNode(true);c.style.transform="";c.style.marginLeft="";c.querySelectorAll("[contenteditable]").forEach(function(x){x.removeAttribute("contenteditable")});var st=[].slice.call(document.querySelectorAll("style")).filter(function(s){return s.id!=="__s"}).map(function(s){return s.outerHTML}).join("");return st+c.outerHTML}' +
      'function waitImgs(){return Promise.all([].slice.call(document.images).map(function(i){return i.complete?0:new Promise(function(r){i.onload=i.onerror=r})}))}' +
      'addEventListener("message",async function(e){var m=e.data||{};' +
      'if(m.t==="shot"){var el=d(),tf=el.style.transform,ml=el.style.marginLeft;try{el.style.transform="none";el.style.marginLeft="0";await document.fonts.ready;await waitImgs();' +
      'var o={width:W,height:H,scale:m.scale||1,backgroundColor:null,fetch:{requestInit:{mode:"cors",cache:"force-cache"}}};' +
      'var u=m.jpeg?await modernScreenshot.domToJpeg(el,Object.assign(o,{quality:m.q||0.92,backgroundColor:"#ffffff"})):await modernScreenshot.domToPng(el,o);' +
      'parent.postMessage({t:"shot",id:m.id,url:u},"*")}catch(err){parent.postMessage({t:"shot",id:m.id,err:String(err)},"*")}finally{el.style.transform=tf;el.style.marginLeft=ml;fit()}}' +
      'if(m.t==="edit"){var on=!!m.on;d().querySelectorAll("*").forEach(function(x){if([].some.call(x.childNodes,function(n){return n.nodeType===3&&n.textContent.trim()})){if(on)x.setAttribute("contenteditable","true");else x.removeAttribute("contenteditable")}})}' +
      'if(m.t==="get"){parent.postMessage({t:"html",id:m.id,html:clean()},"*")}});' +
      'document.addEventListener("input",function(){clearTimeout(window.__t);window.__t=setTimeout(function(){parent.postMessage({t:"html",html:clean(),typed:true},"*")},600)});' +
      'document.fonts.ready.then(function(){parent.postMessage({t:"ready"},"*")})})()<\/script></body></html>';
  }
  addEventListener('message', e => {
    const f = $('#dsF'); if (!f || e.source !== f.contentWindow) return; const m = e.data || {};
    if (m.t === 'ready') S.ready = true;
    if (m.t === 'html' && m.typed) { S.html = m.html; saveSoon(); }
    if (m.id && S.cb[m.id]) { S.cb[m.id](m); delete S.cb[m.id]; }
  });
  function ask(msg, ms = 60000) { return new Promise((res, rej) => { const id = Math.random().toString(36).slice(2); S.cb[id] = res; const f = $('#dsF'); if (!f) return rej(new Error('closed')); f.contentWindow.postMessage(Object.assign({ id }, msg), '*'); setTimeout(() => { if (S.cb[id]) { delete S.cb[id]; rej(new Error('Saving the picture took too long. Try again.')); } }, ms); }); }
  async function shot(o = {}) { const r = await ask(Object.assign({ t: 'shot' }, o)); if (r.err) throw new Error('Could not save the picture.'); return r.url; }
  function show() { const f = $('#dsF'); if (!f) return; S.ready = false; f.srcdoc = srcdoc(S.html || '<div id="d"></div>'); }

  // only design markup goes in: no scripts, no outside pages, no tricks
  function clean(html) {
    html = String(html || '').replace(/```(?:html)?/gi, '');
    const a = html.search(/<style|<div/i); if (a > 0) html = html.slice(a);
    const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
    doc.querySelectorAll('script,iframe,object,embed,link,meta,form,input,button,base').forEach(x => x.remove());
    doc.querySelectorAll('*').forEach(x => [...x.attributes].forEach(at => { if (/^on/i.test(at.name) || /javascript:/i.test(at.value)) x.removeAttribute(at.name); }));
    let out = doc.body.innerHTML.replace(/@import[^;]+;/g, '');
    if (!/id=["']?d["'\s>]/.test(out)) out = '<div id="d">' + out + '</div>';
    return out;
  }

  // ---------- what the designer is told ----------
  function brief() {
    const B = g.A.B, [W, H] = sz();
    const ph = (S.p.photos || []).map((p, i) => '- Photo ' + (i + 1) + ': ' + (p.note || 'photo') + ', ' + p.w + 'x' + p.h + ' pixels. Full photo: ' + p.url + (p.cut ? '\n  Person cut out (see-through PNG, background removed): ' + p.cut : '')).join('\n');
    return 'Design ONE finished, professional church social media graphic for ' + B.church + ' (always spelled The PriestNation: one word, capital P and N; short form TPN).\n' +
      'Size: exactly ' + W + 'x' + H + ' pixels.\n\nWhat the team asked for:\n' + (S.p.brief || 'A flyer for the next service.') + '\n\n' +
      'Church facts you may use: services: ' + B.services.map(s => s.name + (s.day ? ' (' + s.day + (s.time ? ' ' + s.time : '') + ')' : '') + (s.place ? ' at ' + s.place : '')).join('; ') + '. Minister: ' + B.minister + '. Services stream live on CW Studios. Social handle: @thepriestnation. Logo: ' + new URL(B.logo, location.href).href + '\n\n' +
      (ph ? 'Photos to use (use these exact addresses in <img src> or CSS url()):\n' + ph + '\n\n' : 'No photos were given: make it with typography, colour, light and shapes only.\n\n') +
      'How to answer: reply with only HTML: optional <style> blocks, then one <div id="d"> that is exactly ' + W + 'px wide and ' + H + 'px high (set width, height, position:relative and overflow:hidden on #d). No scripts. No other images than the ones listed. Fonts you may use (already loaded): ' + FONTS.join(', ') + '.\n\n' +
      'Design like a top studio: one dominant element, clear hierarchy, strong contrast, 60px or more margins, every word perfectly spelled and fully visible, nothing cut off by the edge except deliberate bleeds. ' +
      'Use the cut-out person large, often standing in front of huge title letters (z-index), with a soft shadow; a photo can show through big numbers or words (background-image with background-clip:text) or be blurred as a background (filter:blur on a layer). ' +
      'Use real depth: gradients, light glows, subtle grain or texture with CSS, thin rules, small spaced capitals for labels. Avoid clip-art and emoji.\n' +
      'Examples of the church\'s own past designs, for the level expected: (1) countdown story: dark charcoal background, logo and "TPN" top left, "SACRED SERVICE / THE GLORIOUS GATHERING" in spaced capitals top right, a thin rule, "COUNTDOWN" with a small accent bar, a giant "4" with a worship photo inside it in a cool blue tint, "DAYS" in white and "TO GO" in the accent blue, progress dots, the minister cut out at the bottom right, a pale blue band at the bottom with date, time, place, LIVE ON CW STUDIOS and @thepriestnation. ' +
      '(2) gold poster: blurred golden light background, "WORSHIP WITH ___ US AT OUR" above, giant pale cream condensed "SACRED SERVICE" letters filling the page with the minister cut out in front of them, "WITH SIR THEOPHILUS NEWMAN" small at the side, place with a pin at the bottom left, date and time big at the bottom right, LIVE ON CW STUDIOS. ' +
      '(3) editorial recap: warm off-white, large italic Playfair headline, small teal spaced capitals, framed photos with white borders and soft shadows.\n' +
      'Make something fresh for this request, at that level or better.';
  }

  // ---------- open ----------
  S.open = function (p, o = {}) {
    S.p = p ? JSON.parse(JSON.stringify(p)) : { id: D.newId(), type: 'design', title: 'New design', size: 'post', photos: [], brief: o.brief || '', html: '', versions: [] };
    S.p.photos = S.p.photos || []; S.p.versions = S.p.versions || [];
    S.html = S.p.html || ''; S.chat = []; S.editing = false;
    let w = $('#ds'); if (!w) { w = document.createElement('div'); w.id = 'ds'; w.style.cssText = 'position:fixed;inset:0;z-index:40;background:#0b0b0e;display:flex;flex-direction:column'; document.body.appendChild(w); }
    const wide = matchMedia('(min-width:900px)').matches;
    w.innerHTML = '<div class="amb" style="position:absolute"></div><div class="edbar glass" style="' + (wide ? 'margin:12px 12px 0;border-radius:22px' : '') + '"><button class="ib" id="dsX" aria-label="Back">' + icon('chevron-left') + '</button><input class="tt" id="dsT" value="' + esc(S.p.title) + '" aria-label="Design name"><span class="small muted pconly" id="dsSv"></span>' +
      '<button class="ib" id="dsU" aria-label="Previous version">' + icon('undo-2') + '</button><button class="btn w pconly" id="dsSz">' + icon('ratio') + '<span id="dsSzL"></span></button><button class="btn" id="dsDl">' + icon('download') + '<span class="pconly">Save picture</span><span class="phonly">Save</span></button></div>' +
      '<div style="flex:1;display:flex;' + (wide ? 'gap:12px;padding:12px' : 'flex-direction:column') + ';min-height:0;position:relative">' +
      '<div id="dsStage" style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:10px;position:relative"><iframe id="dsF" sandbox="allow-scripts allow-same-origin" title="Design preview" style="border:0;width:100%;height:100%;background:transparent"></iframe></div>' +
      '<div id="dsP" class="glass" style="' + (wide ? 'width:380px;border-radius:22px' : 'max-height:48vh;border-radius:24px 24px 0 0;border-bottom:0') + ';display:flex;flex-direction:column;min-height:0"><div class="pane" id="dsPane" style="flex:1;overflow:auto;padding:14px"></div></div></div>';
    $('#dsX').onclick = close; $('#dsDl').onclick = exportSheet; $('#dsSz').onclick = sizeSheet; $('#dsU').onclick = prevVersion;
    $('#dsT').onchange = () => { S.p.title = $('#dsT').value.trim() || 'Design'; save(); };
    $('#dsSzL').textContent = sz()[2];
    show(); pane();
    if (o.photos && o.photos.length) addPhotos(o.photos).then(() => { if (o.auto && S.p.brief) design(); });
    else if (o.auto && S.p.brief) design();
  };
  function close() { if (S.dirty) save(); const w = $('#ds'); if (w) w.remove(); g.App.render(); }

  // ---------- the side panel ----------
  function pane() {
    const P = $('#dsPane'); if (!P) return;
    const has = !!S.html;
    P.innerHTML =
      '<b style="font-weight:600">Photos</b><div class="row" style="flex-wrap:wrap;gap:8px;margin:8px 0 4px">' + S.p.photos.map((p, i) => '<div style="position:relative"><img src="' + esc(p.cut || p.url) + '" alt="" class="checker" style="width:64px;height:64px;object-fit:cover;border-radius:12px;display:block"><button class="ib glass" data-rm="' + i + '" aria-label="Remove photo" style="position:absolute;top:-8px;right:-8px;width:28px;height:28px">' + icon('x') + '</button></div>').join('') +
      '<button id="dsAdd" class="solid" style="width:64px;height:64px;border-radius:12px;display:grid;place-items:center" aria-label="Add photos">' + icon('image-plus') + '</button></div><p class="muted small" style="margin:2px 0 12px">The person is cut out of each photo for you.</p>' +
      '<label class="lb" for="dsB" style="margin-top:4px">What should it say and feel like?</label><textarea class="in" id="dsB" rows="4" placeholder="Countdown for Sacred Service this Saturday, 9am. 4 days to go. Use the photo of Sir Theophilus Newman. Dark and elegant.">' + esc(S.p.brief || '') + '</textarea>' +
      '<div class="row scroll" style="margin-top:8px">' + IDEAS.map(([k, n]) => '<button class="chip" data-idea="' + k + '">' + n + '</button>').join('') + '</div>' +
      '<div class="row" style="margin-top:12px"><button class="btn ' + (has ? 'w' : '') + '" id="dsGo" style="flex:1">' + icon('wand-sparkles') + (has ? 'New design' : 'Design it') + '</button></div>' +
      (has ? '<div style="height:1px;background:#ffffff1a;margin:16px 0"></div><div class="row"><b style="font-weight:600">Change it</b><span class="sp"></span>' + (AI.LAST.level ? '<span class="small muted">Made by: ' + esc(AI.LAST.level) + '</span>' : '') + '</div><div class="msgs" id="dsM" style="margin-top:8px">' + (S.chat.length ? S.chat.map(m => '<div class="m ' + m.r + '">' + esc(m.t) + '</div>').join('') : '<div class="m a">Say what to change: bigger title, gold instead of blue, move him to the left, add "Holy Communion Service".</div>') + '</div>' +
        '<div class="inp"><textarea id="dsI" rows="1" placeholder="Make the title bigger…" aria-label="What to change"></textarea><button class="go" id="dsSend" aria-label="Send">' + icon('arrow-up') + '</button></div>' +
        '<div class="row" style="margin-top:10px"><button class="btn sm w" id="dsEd">' + icon('type') + (S.editing ? 'Done typing' : 'Type on the design') + '</button></div>' : '');
    $('#dsAdd').onclick = async () => { const fs = await new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true; i.onchange = () => res([...i.files]); i.click(); }); if (fs.length) addPhotos(fs); };
    $$('[data-rm]', P).forEach(b => b.onclick = () => { S.p.photos.splice(+b.dataset.rm, 1); save(); pane(); });
    $('#dsB').oninput = e => { S.p.brief = e.target.value; S.dirty = true; };
    $$('[data-idea]', P).forEach(b => b.onclick = () => { const it = IDEAS.find(x => x[0] === b.dataset.idea); const t = $('#dsB'); t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + 'Style: ' + it[2]; S.p.brief = t.value; });
    $('#dsGo').onclick = design;
    const send = $('#dsSend'); if (send) { send.onclick = change; $('#dsI').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); change(); } }; const m = $('#dsM'); m.scrollTop = m.scrollHeight; }
    const ed = $('#dsEd'); if (ed) ed.onclick = () => { S.editing = !S.editing; $('#dsF').contentWindow.postMessage({ t: 'edit', on: S.editing }, '*'); pane(); if (S.editing) toast('Tap any words on the design and type'); };
  }
  function busy(m) { let b = $('#dsBusy'); if (!m) { if (b) b.remove(); return; } if (!b) { b = document.createElement('div'); b.id = 'dsBusy'; b.className = 'glass'; b.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:14px 18px;border-radius:18px;z-index:5;display:flex;gap:10px;align-items:center;max-width:80%'; $('#dsStage').appendChild(b); } b.innerHTML = '<span class="busy"></span><span>' + esc(m) + '</span>'; }

  // ---------- photos: saved, measured and cut out ----------
  async function addPhotos(files) {
    for (const f of files) {
      try {
        busy('Saving the photo…');
        const blob = await shrink(f, 2000); const url = await D.upload(blob);
        const im = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); });
        const p = { url, w: im.naturalWidth, h: im.naturalHeight, note: 'photo' };
        busy('Cutting out the person…');
        try { p.cut = await g.ED.cutOut(url); p.note = 'photo of a person'; } catch (e) {}
        S.p.photos.push(p); save(); pane();
      } catch (e) { toast(e.message || 'Could not add that photo.'); }
    }
    busy();
  }

  // ---------- designing and changing ----------
  async function design() {
    if (S.busy) return; S.p.brief = ($('#dsB') || {}).value || S.p.brief;
    if (!S.p.brief.trim() && !S.p.photos.length) { $('#dsB').focus(); return toast('Say what the design is for first.'); }
    S.busy = true; busy('Designing… this takes about a minute');
    try {
      const out = await AI.design([{ role: 'system', content: 'You are the senior designer of a world-class studio, designing for The PriestNation church media team. You answer with finished HTML and CSS only.' }, { role: 'user', content: brief() }]);
      keepVersion(); S.html = clean(out); S.chat = []; show(); await save(true); if (!S.p.title || S.p.title === 'New design') { S.p.title = (S.p.brief.split(/[.\n]/)[0] || 'Design').slice(0, 40); $('#dsT').value = S.p.title; }
    } catch (e) { toast(e.message || 'Could not design it. Try again.'); }
    S.busy = false; busy(); pane();
  }
  async function change() {
    const box = $('#dsI'), t = box.value.trim(); if (!t || S.busy) return; box.value = '';
    S.chat.push({ r: 'u', t }); S.busy = true; pane(); busy('Changing the design…');
    try {
      const cur = (await ask({ t: 'get' })).html || S.html;
      const out = await AI.design([{ role: 'system', content: 'You are the senior designer of a world-class studio, designing for The PriestNation church media team. You answer with finished HTML and CSS only.' },
        { role: 'user', content: brief() + '\n\nThis is the current design:\n' + cur + '\n\nChange it as asked, keeping everything else the same: "' + t + '"\nReply with the full updated HTML only.' }], { kind: 'fast' });
      keepVersion(); S.html = clean(out); show(); S.chat.push({ r: 'a', t: 'Done. Say what else to change.' }); await save(true);
    } catch (e) { S.chat.push({ r: 'a', t: e.message || 'That did not work. Try saying it another way.' }); }
    S.busy = false; busy(); pane();
  }
  function keepVersion() { if (S.html) { S.p.versions = [S.html].concat(S.p.versions || []).slice(0, 5); } }
  function prevVersion() { const v = S.p.versions || []; if (!v.length) return toast('No earlier version.'); S.html = v.shift(); show(); save(true); toast('Went back one version'); }

  // ---------- saving ----------
  let st;
  function saveSoon() { S.dirty = true; clearTimeout(st); st = setTimeout(() => save(true), 1500); }
  async function save(withThumb) {
    S.dirty = false; const sv = $('#dsSv'); if (sv) sv.textContent = 'Saving…';
    try {
      const p = { type: 'design', title: S.p.title, size: S.p.size, brief: S.p.brief || '', photos: S.p.photos, html: S.html, versions: S.p.versions || [] };
      if (withThumb && S.html) { await new Promise(r => setTimeout(r, 900)); try { p.thumb = await shot({ jpeg: true, scale: 300 / sz()[0], q: 0.72 }); S.p.thumb = p.thumb; } catch (e) {} }
      await D.put('media_projects', S.p.id, p); if (sv) sv.textContent = 'Saved';
    } catch (e) { if (sv) sv.textContent = 'Not saved'; toast(e.message || 'Could not save. Check the internet.'); }
  }
  function sizeSheet() {
    sheet('<h3>Size</h3><p class="muted small" style="margin:2px 0 12px">The design is made again for the new size, with the same words and photos.</p>' + Object.entries(SIZES).map(([k, v]) => '<button class="solid" data-s="' + k + '" style="display:flex;width:100%;padding:14px;margin-bottom:8px;border-radius:16px;align-items:center;gap:12px;' + (k === S.p.size ? 'outline:2px solid #e09a6b' : '') + '">' + icon('ratio') + '<b style="font-weight:600">' + v[2] + '</b><span class="sp"></span><span class="muted small">' + v[0] + ' × ' + v[1] + '</span></button>').join(''),
      (s, cl) => $$('[data-s]', s).forEach(b => b.onclick = async () => {
        cl(); const old = S.html; S.p.size = b.dataset.s; $('#dsSzL').textContent = sz()[2];
        if (!old) return show();
        S.busy = true; busy('Making the ' + sz()[2] + ' version…');
        try { const out = await AI.design([{ role: 'user', content: brief() + '\n\nThis is the same design at another size:\n' + old + '\n\nRemake it for ' + sz()[0] + 'x' + sz()[1] + ', keeping the look, words and photos. Reply with the full HTML only.' }]); keepVersion(); S.html = clean(out); show(); await save(true); }
        catch (e) { toast(e.message); }
        S.busy = false; busy();
      }));
  }
  function exportSheet() {
    if (!S.html) return toast('Design it first.');
    sheet('<h3>Save picture</h3><p class="muted small" style="margin:2px 0 14px">Full quality, ready for WhatsApp, Instagram and Facebook.</p><div class="seg" id="xf" style="margin-bottom:14px"><button data-f="jpeg" class="on">JPG (smaller)</button><button data-f="png">PNG (sharpest)</button></div><button class="btn" id="xGo" style="width:100%">' + icon('download') + 'Save</button>',
      (s, cl) => { let f = 'jpeg'; $$('[data-f]', s).forEach(b => b.onclick = () => { f = b.dataset.f; $$('[data-f]', s).forEach(x => x.classList.toggle('on', x === b)); });
        $('#xGo', s).onclick = async () => { cl(); busy('Preparing the picture…'); try { const u = await shot(f === 'jpeg' ? { jpeg: true, q: 0.94 } : {}); const b = await (await fetch(u)).blob(); await saveBlob(b, (S.p.title || 'TPN').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') + (f === 'jpeg' ? '.jpg' : '.png')); } catch (e) { toast(e.message); } busy(); }; });
  }
})(window);
