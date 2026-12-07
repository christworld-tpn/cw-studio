/* CW Studio — animated TPN lower thirds: names, sermon titles, scriptures, lyrics and social media.
   Round emblem (or picture inside the bar), slanted glass bar, floating lights. */
(function (g) {
  'use strict';
  // a = dark side of the bar, b = light side, line = trim, ring = emblem ring, small = small text, text = main text, glow = floating lights
  const P = (name, a, b, line, ring, small, text, glow) => ({ name, a, b, line, ring, small, text, glow });
  const PALETTES = {
    navy:     P('TPN Navy', '#081a4d', '#1d43a6', '#4f8dff', '#86b4ff', '#cfe0ff', '#ffffff', '#7fb4ff'),
    navygold: P('Navy & Gold', '#06123a', '#16307e', '#d8a848', '#e7c46e', '#f3d98b', '#ffffff', '#f3d98b'),
    emerald:  P('Emerald & Gold', '#06301f', '#127454', '#d8b45a', '#e2c271', '#f0d890', '#ffffff', '#f3d98b'),
    royal:    P('Royal Purple & Silver', '#220b43', '#5b2aa3', '#d9dce6', '#e6e8f0', '#e2d6ff', '#ffffff', '#e9e2ff'),
    purplegold: P('Purple & Gold', '#1e0838', '#4c1d95', '#e7b84a', '#f2cf72', '#f6dc95', '#ffffff', '#f6dc95'),
    copper:   P('Graphite & Copper', '#141518', '#30333a', '#c87a4a', '#e0a27a', '#f0c2a0', '#ffffff', '#f0b48a'),
    gold:     P('Charcoal & Gold', '#0d0d0f', '#2b2b31', '#d8a848', '#e7c46e', '#f0d890', '#ffffff', '#f3d98b'),
    silver:   P('Black & Silver', '#08090b', '#2a2d33', '#c9ced8', '#e3e6ec', '#d5d9e2', '#ffffff', '#e5e9f0'),
    wine:     P('Wine & Gold', '#2a0710', '#6e1428', '#d8a848', '#e7c46e', '#f3d7a0', '#ffffff', '#ffd59a'),
    maroon:   P('Maroon & Cream', '#2b0606', '#7a1414', '#f3e3c3', '#f6ead2', '#f6e7cc', '#ffffff', '#ffe9c7'),
    crimson:  P('Black & Crimson', '#0b0506', '#3a0d12', '#e0383e', '#ff6b6b', '#ffb3b3', '#ffffff', '#ff8080'),
    red:      P('Bold Red', '#5a0508', '#c1121f', '#ffffff', '#ffe1e1', '#ffe1e1', '#ffffff', '#ffc2c2'),
    teal:     P('Teal & Gold', '#042624', '#0f6b66', '#e2bf6a', '#f0d890', '#bff3ee', '#ffffff', '#a6fff5'),
    ocean:    P('Deep Ocean', '#021b2e', '#035c8a', '#38bdf8', '#7dd3fc', '#bae6fd', '#ffffff', '#7dd3fc'),
    forest:   P('Forest Green', '#08200d', '#166534', '#86efac', '#bbf7d0', '#d1fae5', '#ffffff', '#a7f3d0'),
    olive:    P('Olive & Gold', '#171c08', '#4b5a1a', '#d8b45a', '#e8cf86', '#ecf0c0', '#ffffff', '#f1f3a8'),
    ghana:    P('Red, Gold & Green', '#7a0c0c', '#0b6b3a', '#f5c518', '#fcd34d', '#fde68a', '#ffffff', '#fde68a'),
    plum:     P('Plum & Gold', '#1c0920', '#55215f', '#d8a848', '#e7c46e', '#f0d0ff', '#ffffff', '#f3c6ff'),
    indigo:   P('Indigo & Pink', '#14103d', '#3730a3', '#f472b6', '#f9a8d4', '#e0e7ff', '#ffffff', '#f9a8d4'),
    rose:     P('Rose & Gold', '#3b0a1e', '#be185d', '#f5d08a', '#fbcfe8', '#fce7f3', '#ffffff', '#fbcfe8'),
    coral:    P('Coral', '#4a1410', '#e2553f', '#fff1e6', '#ffd6c9', '#ffe4d6', '#ffffff', '#ffd1c2'),
    sunset:   P('Sunset Orange', '#3a1204', '#c2410c', '#fde047', '#fdba74', '#ffedd5', '#ffffff', '#fed7aa'),
    amber:    P('Amber & Black', '#120d02', '#2a1f05', '#f59e0b', '#fbbf24', '#fcd34d', '#ffffff', '#fcd34d'),
    coffee:   P('Coffee & Cream', '#1f130b', '#5c3a21', '#e8c9a0', '#f1dcc0', '#f1dcc0', '#ffffff', '#f3d9b5'),
    slate:    P('Slate Blue', '#0f172a', '#334155', '#94a3b8', '#cbd5e1', '#cbd5e1', '#ffffff', '#cbd5e1'),
    sky:      P('Sky Blue', '#0c3a63', '#0ea5e9', '#ffffff', '#e0f2fe', '#e0f2fe', '#ffffff', '#bae6fd'),
    mint:     P('Mint', '#064e3b', '#10b981', '#ecfdf5', '#d1fae5', '#d1fae5', '#ffffff', '#a7f3d0'),
    black:    P('Pure Black', '#000000', '#141414', '#ffffff', '#e5e5e5', '#d4d4d4', '#ffffff', '#ffffff'),
    goldbar:  P('Gold Bar', '#8a6414', '#d4a73a', '#1a1204', '#2a1d06', '#2a1d06', '#1a1204', '#fff1c2'),
    ruby:     P('Ruby', '#3d0414', '#9f1239', '#fda4af', '#fecdd3', '#ffe4e6', '#ffffff', '#fecdd3'),
    navyred:  P('Navy & Red', '#0a1a3f', '#1e3a8a', '#ef4444', '#fca5a5', '#fecaca', '#ffffff', '#fca5a5'),
    lavender: P('Lavender', '#2e1d5c', '#7c6bd6', '#f5f3ff', '#ddd6fe', '#ede9fe', '#ffffff', '#ddd6fe'),
    peach:    P('Peach', '#7c2d12', '#fb923c', '#fff7ed', '#fed7aa', '#ffedd5', '#ffffff', '#fed7aa'),
    grey:     P('Steel Grey', '#1f2329', '#4b5563', '#e5e7eb', '#f3f4f6', '#e5e7eb', '#ffffff', '#f3f4f6'),
    brown:    P('Brown & Gold', '#24140a', '#6b3f1d', '#e0b04a', '#ecc97a', '#f3dca5', '#ffffff', '#f3d58f'),
    tealcoral: P('Teal & Coral', '#053b3b', '#0e7c7b', '#ff7f6b', '#ffb3a6', '#ffd9d2', '#ffffff', '#ffb3a6'),
    lime:     P('Lime & Black', '#0a0f04', '#1f2a0b', '#a3e635', '#bef264', '#d9f99d', '#ffffff', '#d9f99d'),
    white:    P('Clean White', '#f4f5f7', '#ffffff', '#1d4ed8', '#1d4ed8', '#1d4ed8', '#111827', '#93c5fd'),
    pearl:    P('Pearl & Gold', '#f6f1e7', '#fffdf8', '#b8862b', '#c9993f', '#9a6b14', '#1f1a12', '#f0d79a'),
    cream:    P('Cream & Wine', '#f5ecdf', '#fffaf2', '#7a1430', '#8f1d3b', '#7a1430', '#2a1015', '#f2c6cf')
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lum = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16 & 255) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114) / 255; };
  const darkText = p => lum(p.text) < .5;

  const CSS = `
  .tpl{position:absolute;display:flex;align-items:center;pointer-events:none;transform-origin:left center}
  .tpl-em{position:relative;z-index:3;flex:0 0 auto;border-radius:50%;display:grid;place-items:center;overflow:hidden}
  .tpl-em img{width:78%;height:78%;object-fit:contain}
  .tpl-em.photo{border-radius:0;background:none!important;box-shadow:none!important;border:0!important;overflow:visible;align-self:flex-end}
  .tpl-em.photo img{width:100%;height:100%;object-fit:contain;object-position:bottom}
  .tpl-em.inbar{align-self:center}
  .tpl-em.inbar.photo{align-self:center}
  .tpl-em.inbar.photo img{object-position:center}
  .tpl-bar{position:relative;z-index:2;overflow:hidden;clip-path:polygon(0 0,100% 0,97.6% 100%,0 100%);display:flex;align-items:center}
  .tpl-fx{position:absolute;inset:0;pointer-events:none}
  .tpl-fx i{position:absolute;border-radius:50%;filter:blur(2px);opacity:0;animation:tplFloat linear infinite}
  .tpl-flare{position:absolute;top:-40%;width:28%;height:180%;transform:skewX(-18deg);animation:tplSweep 7s ease-in-out infinite;opacity:.0}
  .tpl-water{position:absolute;left:3%;top:50%;transform:translateY(-50%);font-weight:900;letter-spacing:.12em;white-space:nowrap;opacity:.07;pointer-events:none}
  .tpl-body{position:relative;z-index:2;flex:1 1 auto;min-width:0}
  .tpl-small{font-family:Georgia,'Times New Roman',serif;font-variant:small-caps;letter-spacing:.14em;line-height:1}
  .tpl-main{font-family:'Arial Black','Segoe UI Black',Arial,sans-serif;font-weight:900;letter-spacing:.03em;text-transform:uppercase;line-height:1.08;white-space:nowrap}
  .tpl-sub{font-family:Georgia,'Times New Roman',serif;font-variant:small-caps;letter-spacing:.12em;line-height:1.1}
  .tpl-text{font-family:'Segoe UI',Arial,sans-serif;font-weight:600;line-height:1.3;white-space:pre-wrap;overflow-wrap:anywhere}
  .tpl-text sup{font-weight:800}
  .tpl-names{display:flex;align-items:flex-end}
  .tpl-names .nm{display:flex;flex-direction:column}
  .tpl-names .sep{align-self:center;width:2px;opacity:.9;position:relative}
  .tpl-line{position:absolute;left:0;bottom:0;height:3px;z-index:3}
  .tpl.in .tpl-em{animation:tplPop .55s cubic-bezier(.2,1.3,.4,1) both}
  .tpl.in .tpl-bar{animation:tplWipe .7s .12s cubic-bezier(.2,.8,.2,1) both}
  .tpl.in .tpl-body{animation:tplRise .6s .45s ease both}
  .tpl.in .tpl-line{animation:tplLine .9s .3s ease both}
  .tpl.out,.tps.out{animation:tplOut .45s ease both}
  @keyframes tplPop{from{transform:scale(.2) rotate(-40deg);opacity:0}to{transform:none;opacity:1}}
  @keyframes tplWipe{from{clip-path:polygon(0 0,0 0,0 100%,0 100%)}to{clip-path:polygon(0 0,100% 0,97.6% 100%,0 100%)}}
  @keyframes tplRise{from{transform:translateY(14px);opacity:0}to{transform:none;opacity:1}}
  @keyframes tplLine{from{width:0}}
  @keyframes tplOut{to{opacity:0;transform:translateX(-30px)}}
  @keyframes tplFloat{0%{transform:translate(0,0) scale(.6);opacity:0}15%{opacity:.9}85%{opacity:.7}100%{transform:translate(var(--dx),var(--dy)) scale(1.1);opacity:0}}
  @keyframes tplSweep{0%{left:-35%;opacity:0}15%{opacity:.55}45%{left:110%;opacity:0}100%{left:110%;opacity:0}}
  /* social media */
  .tps{position:absolute;pointer-events:none;display:flex}
  .tps-box{position:relative;overflow:hidden;display:flex;align-items:center}
  .tps-ic{flex:0 0 auto;display:grid;place-items:center;border-radius:50%;overflow:hidden}
  .tps-ic svg{width:58%;height:58%}
  .tps-ic img{width:100%;height:100%;object-fit:cover}
  .tps-ic.logo img{width:82%;height:82%;object-fit:contain}
  .tps-it{display:flex;align-items:center;white-space:nowrap;position:relative;z-index:2}
  .tps-h{font-family:'Segoe UI',Arial,sans-serif;font-weight:700}
  .tps-lb{font-family:Georgia,'Times New Roman',serif;font-variant:small-caps;letter-spacing:.12em;line-height:1}
  .tps-title{font-family:'Arial Black',Arial,sans-serif;font-weight:900;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap;position:relative;z-index:2}
  .tps.in .tps-box{animation:tplRise .55s ease both}
  .tps.in .tps-pill{animation:tpsPop .5s cubic-bezier(.2,1.3,.4,1) both}
  .tps-cyc{display:grid}
  .tps-cyc>*{grid-area:1/1;opacity:0}
  .tps-track{display:flex;align-items:center;animation:tpsScroll linear infinite;position:relative;z-index:2}
  @keyframes tpsPop{from{transform:scale(.3);opacity:0}to{transform:none;opacity:1}}
  @keyframes tpsScroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}
  `;
  function ensureCSS(doc) { if (doc.getElementById('tpl-css')) return; const s = doc.createElement('style'); s.id = 'tpl-css'; s.textContent = CSS; doc.head.appendChild(s); }

  function particles(n, p, k) {
    let h = '';
    for (let i = 0; i < n; i++) {
      const sz = (6 + Math.random() * 26) * k, x = Math.random() * 100, y = 20 + Math.random() * 70, dur = 5 + Math.random() * 7, del = -Math.random() * dur;
      const dx = ((Math.random() - .5) * 120 * k) + 'px', dy = (-20 - Math.random() * 60) * k + 'px';
      h += `<i style="left:${x}%;top:${y}%;width:${sz}px;height:${sz}px;background:radial-gradient(circle,${p.glow}cc,${p.glow}00 70%);animation-duration:${dur}s;animation-delay:${del}s;--dx:${dx};--dy:${dy}"></i>`;
    }
    return h;
  }
  function fadeOut(el) { if (el && !el.classList.contains('out')) { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 480); } }
  function place(el, root, st, k) {
    const H = root.clientHeight || 1080;
    if (st.position === 'top') el.style.top = (st.offsetY || 6) / 100 * H + 'px';
    else if (st.position === 'center') { el.style.top = '50%'; el.style.transform = 'translateY(-50%)'; }
    else el.style.bottom = (st.offsetY != null ? st.offsetY : 8) / 100 * H + 'px';
  }

  /* data: {kind:'name'|'title'|'verse'|'lyrics', small, ref, sub, text, names:[{small,name}], watermark}
     st: {template:<palette>, position, offsetY, width, logo, photo, picShape, picPlace:'out'|'in', showPic, motion (0-3), textSize, maxLines} */
  function render(root, data, st) {
    const doc = root.ownerDocument; ensureCSS(doc);
    const p = PALETTES[st.template] || PALETTES.navy, W = root.clientWidth || 1920, k = W / 1920;
    let el = root.querySelector('.tpl');
    if (!data) { fadeOut(el); return; }
    if (el) el.remove();
    el = doc.createElement('div'); el.className = 'tpl in'; root.appendChild(el);

    const verse = data.kind === 'verse' || data.kind === 'lyrics', ps = (+st.picSize || 100) / 100, emSize = (verse ? 118 : 104) * k * ps;
    const shape = st.picShape || 'round', photo = shape === 'cutout', noPic = st.showPic === false, inBar = st.picPlace === 'in';
    const left = (st.left != null ? st.left : 4) / 100 * W;
    Object.assign(el.style, { left: left + 'px', maxWidth: (verse ? (st.width || 84) : 92) / 100 * W + 'px' });
    place(el, root, st, k);

    // the picture: a badge outside the bar, or sitting inside the bar like the plain style
    const em = doc.createElement('div'); em.className = 'tpl-em' + (photo ? ' photo' : '') + (inBar ? ' inbar' : '');
    const img = (photo && st.photo) || st.logo || 'tpn-logo.png';
    em.innerHTML = `<img src="${esc(img)}" alt="">`;
    const rect = shape === 'rect', base = inBar ? (verse ? 84 : 62) * k * ps : emSize;
    const emW = noPic ? 0 : photo ? (inBar ? base * 1.1 : 150 * k * ps) : rect ? base * 1.45 : base;
    const emH = noPic ? 0 : photo ? (inBar ? base * 1.1 : 190 * k * ps) : base;
    Object.assign(em.style, { width: emW + 'px', height: emH + 'px', display: noPic ? 'none' : '',
      marginRight: noPic ? '0' : inBar ? 20 * k + 'px' : (photo ? -18 : rect ? -22 : -34) * k + 'px',
      background: `radial-gradient(circle at 40% 35%, ${p.b}, ${p.a} 75%)`, border: noPic ? '0' : `${(inBar ? 2.5 : 3.5) * k}px solid ${p.ring}`,
      borderRadius: rect ? 12 * k + 'px' : '',
      boxShadow: inBar ? `0 0 ${10 * k}px ${p.glow}44` : `0 0 ${18 * k}px ${p.glow}66, inset 0 0 ${16 * k}px #0008` });
    if (rect) { const im = em.querySelector('img'); im.style.width = st.logo ? '100%' : '84%'; im.style.height = st.logo ? '100%' : '84%'; im.style.objectFit = st.logo ? 'cover' : 'contain'; }

    const bar = doc.createElement('div'); bar.className = 'tpl-bar';
    const padL = (noPic || photo || inBar ? 34 : 52) * k;
    Object.assign(bar.style, { padding: `${(verse ? 18 : 14) * k}px ${46 * k}px ${(verse ? 20 : 16) * k}px ${padL}px`,
      background: `linear-gradient(100deg, ${p.a}f2 0%, ${p.b}ee 55%, ${p.a}f2 100%)`, minHeight: (verse ? 110 : inBar ? 86 : 80) * k + 'px',
      boxShadow: `inset 0 ${1.5 * k}px 0 #ffffff22` });
    const motion = st.motion == null ? 2 : +st.motion;
    const word = data.watermark || (verse ? (data.ref || '').split(' ')[0] : (data.ref || data.names && data.names[0] && data.names[0].name || ''));
    bar.innerHTML = `<div class="tpl-water" style="font:900 ${150 * k}px 'Arial Black',Arial;color:${p.text}">${esc(word).toUpperCase()}</div>
      <div class="tpl-fx">${motion ? particles(motion * 5, p, k) : ''}${motion ? `<div class="tpl-flare" style="background:linear-gradient(90deg,#fff0,${p.glow}55,#fff0)"></div>` : ''}</div>
      <div class="tpl-body"></div>`;
    if (inBar) { em.style.zIndex = 2; bar.insertBefore(em, bar.querySelector('.tpl-body')); } else el.appendChild(em);
    el.appendChild(bar);
    const outW = inBar ? 0 : emW;
    const line = doc.createElement('div'); line.className = 'tpl-line';
    Object.assign(line.style, { background: `linear-gradient(90deg, ${p.line}, ${p.line} 85%, ${p.line}00)`, height: 3.5 * k + 'px', boxShadow: `0 0 ${10 * k}px ${p.line}` });
    el.appendChild(line);
    el.__side = st.side || 'left';
    requestAnimationFrame(() => { line.style.left = (outW * .45) + 'px'; line.style.width = (el.clientWidth - outW * .45 - 6 * k) + 'px'; });

    const shadow = darkText(p) ? 'none' : `0 ${2 * k}px ${8 * k}px #0007`;
    const body = bar.querySelector('.tpl-body'), small = (s, size) => `<div class="tpl-small" style="font-size:${size * k}px;color:${p.small};margin-bottom:${5 * k}px">${esc(s)}</div>`;
    const main = (s, size) => `<div class="tpl-main" style="font-size:${size * k}px;color:${p.text};text-shadow:${shadow}">${esc(s)}</div>`;
    if (verse) {
      const head = data.ref ? `<div class="tpl-small" style="font-size:${28 * k}px;color:${p.small};margin-bottom:${8 * k}px;font-variant:normal;letter-spacing:.04em;font-weight:700">${esc(data.ref)}${data.small ? ` <span style="font-size:.6em;letter-spacing:.14em;opacity:.8">${esc(data.small)}</span>` : ''}</div>` : '';
      body.innerHTML = head + `<div class="tpl-text" style="color:${p.text};text-shadow:${shadow};${data.kind === 'lyrics' && st.align === 'center' ? 'text-align:center' : ''}"></div>`;
      const tx = body.querySelector('.tpl-text');
      tx.innerHTML = esc(data.text || '').replace(/\[(\d+)\]/g, st.verseNums === false ? '' : `<sup style="color:${p.small};font-size:.6em;margin-right:.2em">$1</sup>`);
      let size = (st.textSize || 36) * k, maxL = st.maxLines || 4; tx.style.fontSize = size + 'px';
      let guard = 40; while (tx.scrollHeight > size * 1.3 * maxL + 2 && size > 20 * k && guard--) { size -= 1.5 * k; tx.style.fontSize = size + 'px'; }
      tx.style.maxHeight = size * 1.3 * maxL + 'px'; tx.style.overflow = 'hidden';
    } else if (data.names && data.names.length > 1) {
      body.innerHTML = `<div class="tpl-names">${data.names.map((n, i) => (i ? `<div class="sep" style="height:${44 * k}px;margin:0 ${26 * k}px;background:linear-gradient(${p.line}00,${p.line},${p.line}00)"></div>` : '') +
        `<div class="nm">${n.small ? small(n.small, 15) : ''}${main(n.name || '', 34)}</div>`).join('')}</div>`;
    } else if (data.kind === 'title') {
      body.innerHTML = (data.small ? small(data.small, 16) : '') + main(data.ref || '', 50) + (data.sub ? `<div class="tpl-sub" style="font-size:${22 * k}px;color:${p.small};margin-top:${4 * k}px">${esc(data.sub)}</div>` : '');
    } else {
      body.innerHTML = (data.small ? small(data.small, 16) : '') + main(data.ref || '', 38) + (data.sub ? `<div class="tpl-sub" style="font-size:${21 * k}px;color:${p.small};margin-top:${3 * k}px">${esc(data.sub)}</div>` : '');
    }
    sideOf(el, W);
  }

  // left, middle or right
  function sideOf(el, W) {
    if (!el || !el.__side || el.__side === 'left') return;
    const w = el.offsetWidth; el.style.left = (el.__side === 'center' ? (W - w) / 2 : W * .96 - w) + 'px';
  }
  /* ---------------- social media ---------------- */
  // simple symbols (not the companies' own logos); a picture can be chosen for any account instead
  const SV = (inner, fill) => `<svg viewBox="0 0 24 24" fill="${fill === false ? 'none' : '#fff'}" stroke="${fill === false ? '#fff' : 'none'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  const PLATFORMS = {
    youtube:   { name: 'YouTube', color: '#e62117', svg: SV('<path d="M9 7.2l8 4.8-8 4.8z"/>') },
    facebook:  { name: 'Facebook', color: '#1877f2', svg: SV('<circle cx="12" cy="8.3" r="3.6"/><path d="M4.5 20c.6-4.2 3.8-6.2 7.5-6.2s6.9 2 7.5 6.2z"/>') },
    instagram: { name: 'Instagram', color: 'linear-gradient(45deg,#f9a03f,#e1306c 50%,#833ab4)', svg: SV('<rect x="4.5" y="6.5" width="15" height="12" rx="3"/><circle cx="12" cy="12.5" r="3.2"/><path d="M9 6.5l1.2-2h3.6l1.2 2"/>', false) },
    tiktok:    { name: 'TikTok', color: '#111111', svg: SV('<path d="M14 4h2.5c.3 1.8 1.6 3 3.5 3.2v2.6c-1.4 0-2.7-.4-3.6-1.1v6.1a4.8 4.8 0 1 1-4.8-4.8v2.7a2.1 2.1 0 1 0 2.4 2.1z"/>') },
    x:         { name: 'X', color: '#111111', svg: SV('<path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-4.5 3.5V16.5h0a2 2 0 0 1-2-2z"/>') },
    telegram:  { name: 'Telegram', color: '#229ed9', svg: SV('<path d="M3.5 11.5l16.5-6.8-3.2 15-5-3.9-2.6 2.4.3-3.8 6.8-6.3-8.6 5.1z"/>') },
    whatsapp:  { name: 'WhatsApp', color: '#1fa855', svg: SV('<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H10l-5 3.5V16.5h0A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z"/>') },
    website:   { name: 'Website', color: '#334155', svg: SV('<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.5 2.5 2.5 13.5 0 16M12 4c-2.5 2.5-2.5 13.5 0 16"/>', false) },
    email:     { name: 'Email', color: '#b45309', svg: SV('<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M4 7l8 6 8-6"/>', false) },
    phone:     { name: 'Phone', color: '#15803d', svg: SV('<path d="M7 4l3 3-1.6 2.2a11 11 0 0 0 6.4 6.4L17 14l3 3-2 3c-7.5-.4-13.6-6.5-14-14z"/>') },
    cwstudios: { name: 'CW Studios', color: '#0b1a40', logo: true }
  };
  function iconHTML(a, size, p, st) {
    const pf = PLATFORMS[a.p] || PLATFORMS.website, match = st.iconColours === 'match';
    const bg = match ? `radial-gradient(circle at 40% 35%, ${p.b}, ${p.a} 80%)` : pf.color;
    const ring = match ? `${Math.max(1.5, size * .045)}px solid ${p.ring}` : '0';
    const inner = a.icon ? `<img src="${esc(a.icon)}" alt="">` : pf.logo ? `<img src="${esc(st.logo || 'tpn-logo.png')}" alt="">` : pf.svg;
    return `<span class="tps-ic${pf.logo && !a.icon ? ' logo' : ''}" style="width:${size}px;height:${size}px;background:${a.icon ? 'transparent' : bg};border:${a.icon ? 0 : ring}">${inner}</span>`;
  }
  /* data: {kind:'social', layout:'row'|'cycle'|'card'|'pills'|'ticker'|'corner', title, common, every, accounts:[{p, handle, icon}]} */
  function renderSocial(root, data, st, plain) {
    const doc = root.ownerDocument; ensureCSS(doc);
    const p = PALETTES[st.palette] || PALETTES.navy, W = root.clientWidth || 1920, k = W / 1920;
    let el = root.querySelector('.tps');
    if (!data) { fadeOut(el); return; }
    if (el) el.remove();
    const acc = (data.accounts || []).filter(a => a && (a.handle || '').trim());
    if (!acc.length) return;
    el = doc.createElement('div'); el.className = 'tps in'; root.appendChild(el);
    place(el, root, st, k);
    const side = st.side || 'left', layout = data.layout || 'row';
    if (layout === 'ticker') { el.style.left = '0'; el.style.right = '0'; }
    else if (side === 'right') el.style.right = '4%';
    else if (side === 'center') { el.style.left = '50%'; el.style.transform = (el.style.transform || '') + ' translateX(-50%)'; }
    else el.style.left = '4%';

    const none = st.socBg === 'none', ps = (+st.picSize || 100) / 100;
    const shadow = darkText(p) ? 'none' : none ? `0 ${2 * k}px ${4 * k}px #000, 0 0 ${12 * k}px #000c` : `0 ${2 * k}px ${6 * k}px #0007`;
    const bg = none ? 'transparent' : plain ? `${p.a}f0` : `linear-gradient(100deg, ${p.a}f2 0%, ${p.b}ee 55%, ${p.a}f2 100%)`;
    const motion = plain || none ? 0 : (st.motion == null ? 2 : +st.motion);
    const fx = motion ? `<div class="tpl-fx">${particles(motion * 4, p, k)}<div class="tpl-flare" style="background:linear-gradient(90deg,#fff0,${p.glow}55,#fff0)"></div></div>` : '';
    const radius = plain ? 12 * k : 6 * k, trim = none ? '0 solid transparent' : `${3 * k}px solid ${p.line}`;
    const fs = (st.textSize ? st.textSize / 38 : 1);
    const handle = (a, size) => `<span class="tps-h" style="font-size:${size * k * fs}px;color:${p.text};text-shadow:${shadow}">${esc(a.handle)}</span>`;
    const label = (t, size) => t ? `<span class="tps-lb" style="font-size:${size * k}px;color:${p.small}">${esc(t)}</span>` : '';
    const title = (t, size) => t ? `<span class="tps-title" style="font-size:${size * k}px;color:${p.small};text-shadow:${shadow}">${esc(t)}</span>` : '';
    const sep = () => `<span style="width:${2 * k}px;height:${36 * k}px;margin:0 ${22 * k}px;background:linear-gradient(${p.line}00,${p.line},${p.line}00);flex:0 0 auto;position:relative;z-index:2"></span>`;
    const box = (inner, pad, extra) => `<div class="tps-box" style="background:${bg};border-radius:${radius}px;padding:${pad};border-bottom:${trim};box-shadow:${none ? 'none' : `0 ${8 * k}px ${30 * k}px #0006`};${extra || ''}">${fx}${inner}</div>`;

    if (layout === 'row') {
      el.innerHTML = box((data.title ? title(data.title, 22) + sep() : '') + acc.map((a, i) => (i ? sep() : '') +
        `<span class="tps-it" style="gap:${12 * k}px">${iconHTML(a, 46 * k * ps, p, st)}${handle(a, 28)}</span>`).join(''), `${14 * k}px ${30 * k}px`);
    } else if (layout === 'cycle') {
      const D = Math.max(3, +data.every || 5), N = acc.length, id = 'tpsc' + N + '_' + D;
      if (!doc.getElementById(id)) {
        const a1 = 100 / N, s = doc.createElement('style'); s.id = id;
        s.textContent = `@keyframes ${id}{0%{opacity:0;transform:translateY(${16 * k}px)}${(a1 * .12).toFixed(2)}%{opacity:1;transform:none}${(a1 * .88).toFixed(2)}%{opacity:1;transform:none}${a1.toFixed(2)}%{opacity:0;transform:translateY(-${10 * k}px)}100%{opacity:0}}`;
        doc.head.appendChild(s);
      }
      el.innerHTML = box(`<div class="tps-cyc" style="position:relative;z-index:2">${acc.map((a, i) => {
        const pf = PLATFORMS[a.p] || PLATFORMS.website;
        return `<div class="tps-it" style="gap:${16 * k}px;animation:${N > 1 ? `${id} ${N * D}s ${i * D}s linear infinite` : 'none'};${N > 1 ? '' : 'opacity:1'}">${iconHTML(a, 64 * k * ps, p, st)}<span style="display:flex;flex-direction:column;gap:${4 * k}px">${label(data.title ? data.title + ' · ' + pf.name : pf.name, 17)}${handle(a, 34)}</span></div>`;
      }).join('')}</div>`, `${14 * k}px ${40 * k}px ${14 * k}px ${18 * k}px`);
    } else if (layout === 'card') {
      el.innerHTML = box(`<div style="position:relative;z-index:2;display:flex;flex-direction:column;gap:${12 * k}px">${title(data.title || 'Follow us', 26)}
        <span style="height:${2 * k}px;background:linear-gradient(90deg,${p.line},${p.line}00)"></span>
        ${acc.map(a => `<span class="tps-it" style="gap:${14 * k}px">${iconHTML(a, 44 * k * ps, p, st)}${handle(a, 26)}</span>`).join('')}</div>`,
        `${22 * k}px ${34 * k}px`, `border-left:${trim};border-bottom:0;flex-direction:column;align-items:stretch`);
    } else if (layout === 'pills') {
      el.style.gap = 14 * k + 'px'; el.style.flexWrap = 'wrap'; el.style.maxWidth = '92%';
      el.innerHTML = (data.title ? `<div class="tps-pill" style="display:flex;align-items:center;padding:${10 * k}px ${22 * k}px;border-radius:999px;background:${p.line}">${`<span class="tps-title" style="font-size:${20 * k}px;color:${lum(p.line) > .6 ? '#111' : '#fff'}">${esc(data.title)}</span>`}</div>` : '') +
        acc.map((a, i) => `<div class="tps-pill" style="animation-delay:${.1 + i * .12}s;display:flex;align-items:center;gap:${12 * k}px;padding:${7 * k}px ${24 * k}px ${7 * k}px ${7 * k}px;border-radius:999px;background:${bg};border:${none ? 0 : 2 * k + 'px solid ' + p.line};box-shadow:${none ? 'none' : `0 ${6 * k}px ${20 * k}px #0005`}">${iconHTML(a, 44 * k * ps, p, st)}${handle(a, 26)}</div>`).join('');
    } else if (layout === 'ticker') {
      const items = acc.map(a => `<span class="tps-it" style="gap:${12 * k}px;margin-right:${70 * k}px">${iconHTML(a, 42 * k * ps, p, st)}${handle(a, 27)}</span>`).join('');
      const secs = Math.max(12, acc.length * 6);
      el.innerHTML = `<div class="tps-box" style="width:100%;background:${bg};border-top:${trim};border-bottom:${trim};height:${66 * k}px">${fx}
        ${data.title ? `<div style="position:relative;z-index:3;height:100%;display:flex;align-items:center;padding:0 ${28 * k}px;background:${p.line};flex:0 0 auto"><span class="tps-title" style="font-size:${20 * k}px;color:${lum(p.line) > .6 ? '#111' : '#fff'}">${esc(data.title)}</span></div>` : ''}
        <div style="overflow:hidden;flex:1;height:100%;display:flex;align-items:center;position:relative;z-index:2"><div class="tps-track" style="animation-duration:${secs}s;padding-left:${40 * k}px">${items}${items}${items}${items}</div></div></div>`;
    } else { // corner: icons with one name
      el.innerHTML = box(`<span class="tps-it" style="gap:${8 * k}px">${acc.map(a => iconHTML(a, 38 * k * ps, p, st)).join('')}</span>
        <span style="display:flex;flex-direction:column;margin-left:${16 * k}px;position:relative;z-index:2;gap:${3 * k}px">${label(data.title || 'Follow us', 15)}${handle({ handle: data.common || acc[0].handle }, 28)}</span>`, `${10 * k}px ${26 * k}px ${10 * k}px ${12 * k}px`);
    }
    // keep it on screen if there are many accounts
    requestAnimationFrame(() => { const w = el.offsetWidth, max = W * .94; if (layout !== 'ticker' && layout !== 'pills' && w > max) { el.style.transformOrigin = side === 'right' ? 'right center' : 'left center'; el.style.transform = (el.style.transform || '') + ` scale(${max / w})`; } });
  }
  g.CWTPN = { sideOf, render, renderSocial, PALETTES, PLATFORMS };
})(window);
