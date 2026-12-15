/* TPN Media Studio: flyer and carousel designs.
   Every design is drawn at full size (1080 wide) onto a Fabric canvas. Each piece has a name
   (title, sub, with, name, when, place, brand, logo, photo, extra) so later edits and the assistant can find it. */
(function (g) {
  'use strict';
  const F = () => g.fabric;
  // Fabric 7 measures from the centre by default; these designs measure from the top-left corner
  if (g.fabric) { g.fabric.FabricObject.ownDefaults.originX = 'left'; g.fabric.FabricObject.ownDefaults.originY = 'top'; }
  const SIZES = { post: { w: 1080, h: 1350, label: 'Post 4:5' }, square: { w: 1080, h: 1080, label: 'Square' }, story: { w: 1080, h: 1920, label: 'Status / Story' }, wide: { w: 1920, h: 1080, label: 'Screen 16:9' } };
  const FONTS = ['Cinzel', 'Playfair Display', 'Great Vibes', 'Montserrat', 'Anton', 'Bebas Neue', 'Poppins', 'Cormorant Garamond', 'Dancing Script', 'Oswald'];

  // the looks: colours and fonts for each piece
  const LOOKS = {
    gold: { label: 'Gold royal', bg: ['#3a2610', '#120b05'], glow: '#7a5520', title: ['#fff1c4', '#e0b25a', '#a8731f'], titleFont: 'Cinzel', subFont: 'Great Vibes', sub: '#ffffff', text: '#ffffff', soft: '#d9c49a', pill: '#e8c77a', pillText: '#1a1206', bodyFont: 'Montserrat' },
    purple: { label: 'Purple night', bg: ['#2a1050', '#0b0418'], glow: '#7b3fe4', title: ['#ffffff', '#e6d6ff', '#b998ff'], titleFont: 'Anton', subFont: 'Dancing Script', sub: '#f3d891', text: '#ffffff', soft: '#cbb8f5', pill: '#b998ff', pillText: '#150829', bodyFont: 'Montserrat' },
    white: { label: 'Clean white', bg: ['#ffffff', '#efece6'], glow: '#ffffff', title: ['#1d2a4a', '#1d2a4a', '#1d2a4a'], titleFont: 'Playfair Display', subFont: 'Great Vibes', sub: '#b8872f', text: '#1d2a4a', soft: '#5d6680', pill: '#1d2a4a', pillText: '#ffffff', bodyFont: 'Montserrat' },
    sunrise: { label: 'Sunrise', bg: ['#ff8a3d', '#b2225a'], glow: '#ffd36e', title: ['#ffffff', '#fff3d9', '#ffe0a8'], titleFont: 'Bebas Neue', subFont: 'Dancing Script', sub: '#fff3d9', text: '#ffffff', soft: '#ffe3cf', pill: '#ffffff', pillText: '#8c1d45', bodyFont: 'Poppins' },
    olive: { label: 'Olive', bg: ['#3d4a22', '#141a0a'], glow: '#8a9a4a', title: ['#f6efd9', '#e8dcb3', '#cbbb85'], titleFont: 'Cormorant Garamond', subFont: 'Great Vibes', sub: '#e8c77a', text: '#f6efd9', soft: '#c9cfa8', pill: '#e8c77a', pillText: '#1d230d', bodyFont: 'Montserrat' }
  };

  const grad = (look, W, H) => new (F().Gradient)({ type: 'radial', coords: { x1: W * 0.68, y1: H * 0.3, r1: 0, x2: W * 0.6, y2: H * 0.45, r2: Math.max(W, H) * 0.85 }, colorStops: [{ offset: 0, color: look.glow }, { offset: 0.35, color: look.bg[0] }, { offset: 1, color: look.bg[1] }] });
  const lin = (cols, h) => new (F().Gradient)({ type: 'linear', gradientUnits: 'pixels', coords: { x1: 0, y1: 0, x2: 0, y2: h }, colorStops: cols.map((c, i) => ({ offset: i / (cols.length - 1), color: c })) });
  const caseOf = (t, c) => c === 'upper' ? String(t).toUpperCase() : c === 'title' ? String(t).toLowerCase().replace(/(^|[\s(“"'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : String(t);

  function txt(name, raw, o) {
    const c = o.caseMode || 'as';
    const t = new (F().Textbox)(caseOf(raw, c), Object.assign({ name, editable: true, splitByGrapheme: false, lineHeight: 1.05, objectCaching: false }, o));
    t.raw = raw; t.caseMode = c;
    return t;
  }

  // makes a one-line text smaller until it fits the width
  function fitLine(t, maxW, minSize) { let n = 0; t.set({ width: maxW * 3 }); t.initDimensions(); while (t.calcTextWidth() > maxW && t.fontSize > (minSize || 18) && n++ < 40) { t.set('fontSize', t.fontSize * 0.94); t.initDimensions(); } t.set({ width: Math.min(maxW, t.calcTextWidth() + 8) }); t.initDimensions(); return t; }
  // shrinks text until its longest line fits (keeps the lines the person typed)
  function fitBox(t, maxW) { let n = 0; t.set({ width: maxW * 4 }); t.initDimensions(); while (t.calcTextWidth() > maxW && t.fontSize > 24 && n++ < 50) { t.set('fontSize', t.fontSize * 0.95); t.initDimensions(); } t.set({ width: maxW + 20 }); t.initDimensions(); t.fill && t.fill.coords && (t.fill = lin(t.fill.colorStops.map(c => c.color), t.fontSize * 1.1)); return t; }
  async function loadImg(url) {
    if (!url) return null;
    try { return await F().FabricImage.fromURL(url, { crossOrigin: 'anonymous' }); } catch (e) { return null; }
  }

  // places the picture: a cut-out stands on the bottom; a normal photo sits in a rounded frame
  async function photo(d, W, H, wide) {
    const im = await loadImg(d.photo); if (!im) return null;
    const iw = im.width, ih = im.height;
    if (d.photoCut) {
      const h = (wide ? 0.92 : (W / H > 0.9 ? 0.78 : 0.7)) * H, s = h / ih;
      im.set({ name: 'photo', scaleX: s, scaleY: s, left: W - iw * s * (wide ? 0.92 : 0.86), top: H - ih * s, shadow: new (F().Shadow)({ color: 'rgba(0,0,0,.55)', blur: 60, offsetX: -10, offsetY: 20 }) });
      return im;
    }
    const fw = wide ? W * 0.4 : W * 0.5, fh = wide ? H * 0.78 : Math.min(H * 0.55, fw * 1.3), s = Math.max(fw / iw, fh / ih);
    im.set({ name: 'photo', scaleX: s, scaleY: s, left: W - fw - W * 0.07, top: wide ? H * 0.11 : H * 0.2,
      clipPath: new (F().Rect)({ width: fw / s, height: fh / s, rx: 40 / s, ry: 40 / s, originX: 'center', originY: 'center' }),
      shadow: new (F().Shadow)({ color: 'rgba(0,0,0,.45)', blur: 50, offsetY: 24 }) });
    im.cropX = 0; im.cropY = 0;
    return im;
  }

  // the flyer: fills the canvas with the chosen look and the service details
  async function flyer(cv, lookId, d, W, H) {
    const L = LOOKS[lookId] || LOOKS.gold, f = F(), wide = W / H > 1.4, story = H / W > 1.6;
    cv.clear(); cv.backgroundColor = L.bg[1];
    const k = W / 1080, x = W * 0.075, colW = wide ? W * 0.5 : W * 0.6;
    const add = o => { if (o) cv.add(o); return o; };
    add(new f.Rect({ name: 'bg', left: 0, top: 0, width: W, height: H, fill: grad(L, W, H), selectable: false, evented: false }));
    // soft glow lines for the dark looks
    if (lookId !== 'white') for (let i = 0; i < 3; i++) add(new f.Circle({ name: 'deco', radius: (260 + i * 150) * k, left: W * 0.72 - (260 + i * 150) * k, top: H * (story ? 0.42 : 0.38) - (260 + i * 150) * k, fill: '', stroke: L.pill, strokeWidth: 2 * k, opacity: 0.12 - i * 0.03, selectable: false, evented: false }));
    else add(new f.Rect({ name: 'deco', left: x, top: H * 0.115, width: 120 * k, height: 6 * k, fill: L.sub, selectable: false }));
    const ph = await photo(d, W, H, wide); if (ph) add(ph);
    if (ph && !d.photoCut && lookId === 'white') ph.set({ shadow: new f.Shadow({ color: 'rgba(29,42,74,.25)', blur: 40, offsetY: 20 }) });
    // a dark fade at the bottom keeps the words readable over a cut-out
    if (ph && d.photoCut && lookId !== 'white') add(new f.Rect({ name: 'fade', left: 0, top: H * 0.62, width: W, height: H * 0.38, fill: new f.Gradient({ type: 'linear', gradientUnits: 'pixels', coords: { x1: 0, y1: 0, x2: 0, y2: H * 0.38 }, colorStops: [{ offset: 0, color: 'rgba(0,0,0,0)' }, { offset: 1, color: 'rgba(0,0,0,.55)' }] }), selectable: false, evented: false }));
    let y = H * (story ? 0.07 : 0.06);
    const logo = d.logo ? await loadImg(d.logo) : null;
    if (logo) { const s = 70 * k / logo.height; logo.set({ name: 'logo', left: x, top: y, scaleX: s, scaleY: s }); add(logo); }
    add(txt('brand', d.brand || 'The PriestNation', { left: x + (logo ? logo.getScaledWidth() + 16 * k : 0), top: y + 18 * k, width: colW, fontFamily: L.bodyFont, fontWeight: 700, fontSize: 30 * k, fill: L.soft, charSpacing: 120, caseMode: 'upper' }));
    y = H * (story ? 0.2 : wide ? 0.2 : 0.15);
    const tSize = (wide ? 170 : story ? 190 : 175) * k * (L.titleFont === 'Anton' || L.titleFont === 'Bebas Neue' ? 1.15 : 1);
    // the title keeps clear of a framed photo; it may stand over a cut-out person
    const room = ph && !d.photoCut ? ph.left - x - 24 * k : (wide ? W * 0.55 : W * 0.86) - x;
    const title = add(fitBox(txt('title', d.title || 'Sacred', { left: x - 6 * k, top: y, width: room, fontFamily: L.titleFont, fontWeight: 700, fontSize: tSize, lineHeight: 0.95, fill: lin(L.title, tSize * 1.1), caseMode: d.titleCase || 'upper', shadow: lookId === 'white' ? null : new f.Shadow({ color: 'rgba(0,0,0,.5)', blur: 30, offsetY: 8 }) }), room));
    y = title.top + title.height + 4 * k;
    if (d.sub) { const s = add(txt('sub', d.sub, { left: x + 6 * k, top: y - 20 * k, width: Math.max(room, 200 * k), fontFamily: L.subFont, fontSize: 104 * k, fill: L.sub, lineHeight: 1, caseMode: 'as', shadow: lookId === 'white' ? null : new f.Shadow({ color: 'rgba(0,0,0,.45)', blur: 18, offsetY: 6 }) })); y = s.top + s.height + 10 * k; }
    if (d.extra) { const e = add(txt('extra', d.extra, { left: x, top: y + 6 * k, width: colW, fontFamily: L.bodyFont, fontWeight: 600, fontStyle: 'italic', fontSize: 40 * k, fill: L.text, lineHeight: 1.15, caseMode: 'as' })); y = e.top + e.height + 10 * k; }
    y = Math.max(y + 40 * k, H * (story ? 0.47 : wide ? 0.6 : 0.5));
    if (d.name) {
      add(txt('with', d.withLbl || 'With', { left: x, top: y, width: colW, fontFamily: L.bodyFont, fontWeight: 600, fontSize: 28 * k, fill: L.soft, charSpacing: 200, caseMode: 'upper' }));
      const n = add(txt('name', d.name, { left: x, top: y + 44 * k, width: wide ? colW * 0.8 : colW * 0.62, fontFamily: L.bodyFont, fontWeight: 800, fontSize: 52 * k, fill: L.text, lineHeight: 1.08, caseMode: d.nameCase || 'upper' }));
      y = n.top + n.height;
    }
    const when = [d.day, d.date, d.time].filter(Boolean).join('  |  ');
    const by = H - H * (story ? 0.09 : 0.075);
    if (d.place) {
      const p = fitLine(txt('place', d.place, { left: 0, top: 0, width: 900 * k, fontFamily: L.bodyFont, fontWeight: 800, fontSize: 28 * k, fill: L.pillText, caseMode: 'upper', textAlign: 'left' }), W - 2 * x - 56 * k, 16 * k);
      const pw = p.width + 56 * k, phh = p.height + 30 * k;
      const pill = new f.Rect({ name: 'pill', width: pw, height: phh, rx: phh / 2, ry: phh / 2, fill: L.pill, left: x, top: by - phh });
      p.set({ left: x + 28 * k, top: by - phh + 15 * k }); add(pill); add(p);
      if (when) add(fitLine(txt('when', when, { left: x, top: by - phh - 84 * k, width: W - 2 * x, fontFamily: L.bodyFont, fontWeight: 800, fontSize: 46 * k, fill: L.text, caseMode: 'upper' }), W - 2 * x));
    } else if (when) add(fitLine(txt('when', when, { left: x, top: by - 60 * k, width: W - 2 * x, fontFamily: L.bodyFont, fontWeight: 800, fontSize: 46 * k, fill: L.text, caseMode: 'upper' }), W - 2 * x));
    cv.requestRenderAll();
  }

  // carousel slides (sermon excerpts): cover, quote, point, end
  const CLOOKS = {
    ink: { label: 'Ink', bg: '#0f1116', accent: '#e8c77a', text: '#f5f1e8', soft: '#a9a294', head: 'Playfair Display', body: 'Montserrat' },
    paper: { label: 'Paper', bg: '#f5efe3', accent: '#7a1f2b', text: '#1f1a14', soft: '#6d6355', head: 'Cormorant Garamond', body: 'Montserrat' },
    royal: { label: 'Royal', bg: '#14224d', accent: '#f3d891', text: '#ffffff', soft: '#b9c3e6', head: 'Cinzel', body: 'Montserrat' }
  };
  async function slide(cv, lookId, s, i, n, d, W, H) {
    const L = CLOOKS[lookId] || CLOOKS.ink, f = F(), k = W / 1080, x = 96 * k, w = W - 2 * x;
    cv.clear(); cv.backgroundColor = L.bg;
    cv.add(new f.Rect({ name: 'bg', left: 0, top: 0, width: W, height: H, fill: L.bg, selectable: false, evented: false }));
    cv.add(new f.Rect({ name: 'bar', left: x, top: 110 * k, width: 90 * k, height: 8 * k, fill: L.accent }));
    cv.add(txt('brand', d.brand || 'The PriestNation', { left: x, top: 140 * k, width: w, fontFamily: L.body, fontWeight: 700, fontSize: 28 * k, fill: L.soft, charSpacing: 140, caseMode: 'upper' }));
    cv.add(txt('count', (i + 1) + ' / ' + n, { left: W - x - 200 * k, top: 140 * k, width: 200 * k, textAlign: 'right', fontFamily: L.body, fontWeight: 700, fontSize: 28 * k, fill: L.soft }));
    const kind = s.kind || 'point';
    if (kind === 'cover') {
      cv.add(txt('kicker', s.kicker || 'Sermon excerpts', { left: x, top: H * 0.3, width: w, fontFamily: L.body, fontWeight: 700, fontSize: 34 * k, fill: L.accent, charSpacing: 100, caseMode: 'upper' }));
      cv.add(txt('title', s.title || '', { left: x, top: H * 0.3 + 70 * k, width: w, fontFamily: L.head, fontWeight: 700, fontSize: 118 * k, lineHeight: 1.02, fill: L.text }));
      if (s.body) cv.add(txt('body', s.body, { left: x, top: H * 0.72, width: w, fontFamily: L.body, fontWeight: 500, fontSize: 38 * k, lineHeight: 1.35, fill: L.soft }));
    } else if (kind === 'quote') {
      cv.add(txt('mark', '“', { left: x - 10 * k, top: H * 0.2, width: 300 * k, fontFamily: L.head, fontSize: 300 * k, fill: L.accent, lineHeight: 1 }));
      cv.add(txt('title', s.title || '', { left: x, top: H * 0.36, width: w, fontFamily: L.head, fontWeight: 600, fontStyle: 'italic', fontSize: 80 * k, lineHeight: 1.15, fill: L.text }));
      if (s.body) cv.add(txt('body', s.body, { left: x, top: H * 0.8, width: w, fontFamily: L.body, fontWeight: 700, fontSize: 32 * k, fill: L.soft }));
    } else if (kind === 'end') {
      cv.add(txt('title', s.title || 'Listen to the full message', { left: x, top: H * 0.36, width: w, fontFamily: L.head, fontWeight: 700, fontSize: 96 * k, lineHeight: 1.05, fill: L.text }));
      cv.add(txt('body', s.body || 'The PriestNation Archives on Telegram', { left: x, top: H * 0.62, width: w, fontFamily: L.body, fontWeight: 600, fontSize: 40 * k, lineHeight: 1.35, fill: L.accent }));
    } else {
      cv.add(txt('title', s.title || '', { left: x, top: H * 0.28, width: w, fontFamily: L.head, fontWeight: 700, fontSize: 84 * k, lineHeight: 1.08, fill: L.text }));
      if (s.body) cv.add(txt('body', s.body, { left: x, top: H * 0.56, width: w, fontFamily: L.body, fontWeight: 500, fontSize: 42 * k, lineHeight: 1.45, fill: L.soft }));
    }
    cv.add(txt('foot', d.foot || 'Sir Theophilus Newman', { left: x, top: H - 150 * k, width: w, fontFamily: L.body, fontWeight: 700, fontSize: 30 * k, fill: L.soft }));
    cv.requestRenderAll();
  }

  g.TPL = { SIZES, FONTS, LOOKS, CLOOKS, flyer, slide, caseOf, loadImg };
})(window);
