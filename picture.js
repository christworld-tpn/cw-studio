/* TPN Media Studio: make pictures from words, and edit photos (light, colour, crop, cut-out). */
(function (g) {
  'use strict';
  const { $, $$, esc, icon, toast, pickFile, shrink, saveBlob } = g.U;
  const STY = [['photo', 'Photo', 'realistic photograph, natural light, high detail, professional photography'], ['gold', 'Golden light', 'cinematic golden hour light, warm gold and deep brown tones, soft glow, majestic, reverent'], ['paint', 'Painting', 'fine art oil painting, rich brush strokes, classical'], ['clean', 'Clean', 'minimal clean composition, soft gradients, lots of space, modern'], ['3d', '3D', 'soft 3D render, studio lighting, elegant']];
  const SHAPE = [['sq', 'Square', 1024, 1024], ['post', 'Post 4:5', 896, 1120], ['story', 'Story', 720, 1280], ['wide', 'Wide', 1280, 720]];
  const CROP = [['orig', 'Original', 0], ['sq', 'Square', 1], ['post', '4:5', 0.8], ['story', '9:16', 9 / 16], ['wide', '16:9', 16 / 9]];
  const P = { p: null, o: {}, tab: 'make', made: [], pick: -1, sty: 'gold', shape: 'sq', img: null, url: '', adj: { b: 100, c: 100, s: 100, w: 0, r: 0, crop: 'orig' }, busy: false };
  g.PIC = P;

  P.open = function (proj, o) {
    P.p = proj; P.o = o || {}; P.made = []; P.pick = -1; P.img = null; P.url = ''; P.adj = { b: 100, c: 100, s: 100, w: 0, r: 0, crop: 'orig' };
    P.tab = proj || o.attach ? 'edit' : 'make';
    let w = $('#pic'); if (!w) { w = document.createElement('div'); w.id = 'pic'; w.style.cssText = 'position:fixed;inset:0;z-index:50;background:#0b0b0e;overflow:auto'; document.body.appendChild(w); }
    w.innerHTML = '<div class="amb" style="position:fixed"></div><div class="wrap" style="max-width:980px;padding-top:calc(env(safe-area-inset-top) + 10px);padding-bottom:40px">' +
      '<div class="glass row" style="border-radius:22px;padding:8px 10px;position:sticky;top:8px;z-index:3"><button class="ib" id="pX" aria-label="Back">' + icon('chevron-left') + '</button><b style="font-weight:600;flex:1">' + (P.o.pickFor ? 'Add a picture' : esc((proj && proj.title) || 'Picture')) + '</b>' +
      '<div class="seg" style="width:220px"><button data-tab="make" class="' + (P.tab === 'make' ? 'on' : '') + '">Create</button><button data-tab="edit" class="' + (P.tab === 'edit' ? 'on' : '') + '">Edit</button></div></div><div id="pBody" style="margin-top:14px"></div></div>';
    $('#pX').onclick = close;
    $$('[data-tab]', w).forEach(b => b.onclick = () => { P.tab = b.dataset.tab; $$('[data-tab]', w).forEach(x => x.classList.toggle('on', x === b)); draw(); });
    draw();
    if (proj && proj.url) loadImg(proj.url);
    else if (o && o.attach) loadImg(URL.createObjectURL(o.attach));
    if (o && o.prompt) { const t = $('#mP'); if (t) t.value = o.prompt; if (o.auto) make(); }
  };
  function close() { const w = $('#pic'); if (w) w.remove(); if (!$('#ed').classList.contains('on')) g.App.render(); }
  function draw() { (P.tab === 'make' ? drawMake : drawEdit)($('#pBody')); }

  // ---------- create from words ----------
  function drawMake(b) {
    b.innerHTML = '<div class="glass" style="border-radius:24px;padding:16px"><label class="lb" for="mP" style="margin-top:0">Describe the picture</label><textarea class="in" id="mP" rows="3" placeholder="A golden sunrise over a church sanctuary, people lifting hands in worship…">' + esc(($('#mP') || {}).value || '') + '</textarea>' +
      '<label class="lb">Style</label><div class="row scroll">' + STY.map(([k, n]) => '<button class="chip ' + (P.sty === k ? 'on' : '') + '" data-sty="' + k + '">' + n + '</button>').join('') + '</div>' +
      '<label class="lb">Shape</label><div class="row scroll">' + SHAPE.map(([k, n]) => '<button class="chip ' + (P.shape === k ? 'on' : '') + '" data-sh="' + k + '">' + n + '</button>').join('') + '</div>' +
      '<div class="row" style="margin-top:16px"><span class="muted small sp">Pictures are made online and take a little while each.</span><button class="btn" id="mGo">' + icon('wand-sparkles') + 'Make 4</button></div></div>' +
      '<div class="gen" id="mOut" style="margin-top:14px">' + P.made.map((u, i) => '<button data-pk="' + i + '" class="' + (P.pick === i ? 'on' : '') + '" style="background-image:url(' + u + ')" aria-label="Picture ' + (i + 1) + '"></button>').join('') + '</div>' +
      '<div id="mAct"></div>';
    $$('[data-sty]', b).forEach(x => x.onclick = () => { P.sty = x.dataset.sty; drawMake(b); });
    $$('[data-sh]', b).forEach(x => x.onclick = () => { P.shape = x.dataset.sh; drawMake(b); });
    $('#mGo').onclick = make;
    $$('[data-pk]', b).forEach(x => x.onclick = () => { P.pick = +x.dataset.pk; drawMake(b); });
    if (P.pick >= 0) {
      $('#mAct').innerHTML = '<div class="row" style="margin-top:14px;flex-wrap:wrap;gap:8px">' + (P.o.pickFor ? '<button class="btn" id="mUse">' + icon('check') + 'Use this picture</button>' : '') + '<button class="btn ' + (P.o.pickFor ? 'w' : '') + '" id="mEd">' + icon('sliders-horizontal') + 'Edit it</button><button class="btn w" id="mSv">' + icon('folder') + 'Keep in projects</button><button class="btn w" id="mDl">' + icon('download') + 'Save</button></div>';
      const u = P.made[P.pick];
      const up = async () => { const bl = await (await fetch(u)).blob(); return D.upload(await shrink(URL.createObjectURL(bl), 2200)); };
      const use = $('#mUse'); if (use) use.onclick = async () => { use.disabled = true; try { const url = await up(); const f = P.o.pickFor; close(); f(url); } catch (e) { toast(e.message); use.disabled = false; } };
      $('#mEd').onclick = () => { P.tab = 'edit'; $$('#pic [data-tab]').forEach(x => x.classList.toggle('on', x.dataset.tab === 'edit')); loadImg(u); draw(); };
      $('#mSv').onclick = async () => { try { const url = await up(); await keep(url, (($('#mP') || {}).value || 'Made picture').slice(0, 50)); } catch (e) { toast(e.message); } };
      $('#mDl').onclick = async () => saveBlob(await (await fetch(u)).blob(), 'TPN-picture.jpg');
    }
  }
  async function make() {
    const t = ($('#mP') || {}).value.trim(); if (!t) { $('#mP').focus(); return; } if (P.busy) return;
    P.busy = true; const btn = $('#mGo'); btn.disabled = true; btn.innerHTML = '<span class="busy"></span> Making';
    const sty = STY.find(x => x[0] === P.sty)[2], sh = SHAPE.find(x => x[0] === P.shape);
    const out = $('#mOut'); P.made = []; P.pick = -1; out.innerHTML = [0, 1, 2, 3].map(i => '<button disabled id="mk' + i + '" style="display:grid;place-items:center"><span class="busy"></span></button>').join('');
    const prompt = t + '. ' + sty + '. No text, no letters, no words, no watermark.';
    for (let i = 0; i < 4; i++) {
      try { const u = await AI.picture(prompt, { w: sh[2], h: sh[3] }); P.made.push(u); const c = $('#mk' + i); if (c) { c.style.backgroundImage = 'url(' + u + ')'; c.innerHTML = ''; } }
      catch (e) { const c = $('#mk' + i); if (c) c.innerHTML = '<span class="small muted" style="padding:8px">' + esc(e.message) + '</span>'; if (i === 0) break; }
    }
    P.busy = false; if (P.made.length) P.pick = 0; if (P.tab === 'make') drawMake($('#pBody'));
  }
  async function keep(url, title) {
    const id = (P.p && P.p.id) || D.newId();
    const th = await shrink(url, 360, 'image/jpeg', 0.75); const thumb = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(th); });
    await D.put('media_projects', id, { type: 'picture', title: (P.p && P.p.title) || title || 'Picture', url, thumb });
    P.p = Object.assign(P.p || {}, { id, url, title: (P.p && P.p.title) || title }); toast('Kept in projects, on every device');
  }

  // ---------- edit a photo ----------
  async function loadImg(url) {
    P.url = url;
    P.img = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('Could not open the picture.')); i.src = url; }).catch(e => { toast(e.message); return null; });
    if (P.tab === 'edit') draw();
  }
  function render(maxSide) {
    const im = P.img; if (!im) return null; const a = P.adj;
    const rot = ((a.r % 360) + 360) % 360, side = rot % 180 !== 0, iw = im.naturalWidth, ih = im.naturalHeight, rw = side ? ih : iw, rh = side ? iw : ih;
    const r = (CROP.find(c => c[0] === a.crop) || CROP[0])[2];
    let cw = rw, ch = rh; if (r) { if (rw / rh > r) cw = rh * r; else ch = rw / r; }
    const z = Math.min(1, (maxSide || 2400) / Math.max(cw, ch)), ow = Math.round(cw * z), oh = Math.round(ch * z);
    const c = document.createElement('canvas'); c.width = ow; c.height = oh; const x = c.getContext('2d');
    x.filter = 'brightness(' + a.b + '%) contrast(' + a.c + '%) saturate(' + a.s + '%)';
    x.translate(ow / 2, oh / 2); x.rotate(rot * Math.PI / 180); x.scale(z, z); x.drawImage(im, -iw / 2, -ih / 2);
    x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none';
    if (a.w) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = a.w > 0 ? 'rgba(255,150,40,' + (a.w / 250) + ')' : 'rgba(40,120,255,' + (-a.w / 250) + ')'; x.fillRect(0, 0, ow, oh); x.globalCompositeOperation = 'source-over'; }
    return c;
  }
  function drawEdit(b) {
    if (!P.img) {
      b.innerHTML = '<div class="glass empty" style="border-radius:24px;padding:40px 20px"><p style="margin:0 0 14px">Choose a photo to edit. It stays sharp, and you can cut the person out of the background.</p><button class="btn" id="eOpen">' + icon('image-plus') + 'Choose a photo</button></div>';
      $('#eOpen').onclick = async () => { const f = await pickFile('image/*'); if (f) loadImg(URL.createObjectURL(f)); };
      return;
    }
    const a = P.adj, wide = matchMedia('(min-width:900px)').matches;
    b.innerHTML = '<div style="display:' + (wide ? 'grid;grid-template-columns:minmax(0,1fr) 340px;gap:14px' : 'block') + '"><div class="pic checker" id="eV" style="display:grid;place-items:center;min-height:240px"></div>' +
      '<div class="glass" style="border-radius:24px;padding:16px;margin-top:' + (wide ? 0 : 12) + 'px">' +
      '<div class="row" style="flex-wrap:wrap;gap:8px"><button class="btn sm w" id="eCut">' + icon('scissors') + 'Remove background</button><button class="btn sm w" id="eAuto">' + icon('sparkles') + 'Auto fix</button><button class="btn sm w" id="eRot" aria-label="Turn">' + icon('rotate-cw') + '</button><button class="btn sm w" id="eNew">' + icon('image-plus') + 'Other photo</button></div>' +
      [['b', 'Brightness', 50, 160], ['c', 'Contrast', 50, 160], ['s', 'Colour strength', 0, 200], ['w', 'Warmth', -50, 50]].map(([k, n, lo, hi]) => '<label class="lb">' + n + '</label><input type="range" data-a="' + k + '" min="' + lo + '" max="' + hi + '" value="' + a[k] + '" aria-label="' + n + '">').join('') +
      '<label class="lb">Crop</label><div class="row scroll">' + CROP.map(([k, n]) => '<button class="chip ' + (a.crop === k ? 'on' : '') + '" data-cr="' + k + '">' + n + '</button>').join('') + '</div>' +
      '<div class="row" style="margin-top:16px;flex-wrap:wrap;gap:8px">' + (P.o.pickFor ? '<button class="btn" id="eUse">' + icon('check') + 'Use</button>' : '') + '<button class="btn ' + (P.o.pickFor ? 'w' : '') + '" id="eKeep">' + icon('folder') + 'Keep</button><button class="btn w" id="eFly">' + icon('layout-template') + 'Make a flyer</button><button class="btn w" id="eDl">' + icon('download') + 'Save</button></div></div></div>';
    const show = () => { const c = render(1400); const v = $('#eV'); v.innerHTML = ''; c.style.cssText = 'max-width:100%;max-height:' + (wide ? '78vh' : '52vh') + ';width:auto;height:auto;display:block'; v.appendChild(c); };
    show();
    $$('[data-a]', b).forEach(r => r.oninput = () => { a[r.dataset.a] = +r.value; show(); });
    $$('[data-cr]', b).forEach(x => x.onclick = () => { a.crop = x.dataset.cr; drawEdit(b); });
    $('#eRot').onclick = () => { a.r = (a.r + 90) % 360; show(); };
    $('#eNew').onclick = async () => { const f = await pickFile('image/*'); if (f) { P.adj = { b: 100, c: 100, s: 100, w: 0, r: 0, crop: 'orig' }; loadImg(URL.createObjectURL(f)); } };
    $('#eAuto').onclick = () => { autoFix(); drawEdit(b); };
    $('#eCut').onclick = async () => {
      const btn = $('#eCut'); btn.disabled = true; btn.innerHTML = '<span class="busy"></span> Working';
      try { const c = render(1800); const u = c.toDataURL('image/png'); const tmp = new Image(); await new Promise(r => { tmp.onload = r; tmp.src = u; });
        if (!g.CWCut) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/cut.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
        const out = await g.CWCut.cut(tmp, 'lib/'); P.adj = { b: 100, c: 100, s: 100, w: 0, r: 0, crop: 'orig' }; await loadImg(out.toDataURL('image/png'));
        toast('Background removed');
      } catch (e) { toast('Could not remove the background.'); btn.disabled = false; btn.innerHTML = icon('scissors') + 'Remove background'; }
    };
    const out = async () => { const c = render(2400), png = P.url.startsWith('data:image/png') || /\.png/i.test(P.url); return await new Promise(r => c.toBlob(r, png ? 'image/png' : 'image/jpeg', 0.92)); };
    const up = async () => D.upload(await out());
    const use = $('#eUse'); if (use) use.onclick = async () => { use.disabled = true; try { const url = await up(); const f = P.o.pickFor; close(); f(url); } catch (e) { toast(e.message); use.disabled = false; } };
    $('#eKeep').onclick = async () => { const k = $('#eKeep'); k.disabled = true; try { await keep(await up(), 'Edited picture'); } catch (e) { toast(e.message); } k.disabled = false; };
    $('#eDl').onclick = async () => { const bl = await out(); saveBlob(bl, 'TPN-picture' + (bl.type === 'image/png' ? '.png' : '.jpg')); };
    $('#eFly').onclick = async () => { const k = $('#eFly'); k.disabled = true; try { const bl = await out(); const url = await D.upload(bl); close(); await g.App.createFlyer('New flyer', { photoCut: bl.type === 'image/png' }, url); } catch (e) { toast(e.message); k.disabled = false; } };
  }
  // gentle automatic levels from the picture's own brightness
  function autoFix() {
    const c = document.createElement('canvas'), s = 64; c.width = s; c.height = s; const x = c.getContext('2d'); x.drawImage(P.img, 0, 0, s, s);
    const d = x.getImageData(0, 0, s, s).data; let sum = 0, mn = 255, mx = 0;
    for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += l; mn = Math.min(mn, l); mx = Math.max(mx, l); }
    const avg = sum / (s * s);
    P.adj.b = Math.round(Math.max(85, Math.min(135, 100 * 128 / Math.max(40, avg))));
    P.adj.c = Math.round(Math.max(100, Math.min(130, 100 * 220 / Math.max(120, mx - mn))));
    P.adj.s = 112;
  }
})(window);
