/* CW Studio — animated TPN lower thirds (Navy, Emerald & Gold, Royal Purple & Silver, Graphite & Copper).
   Same look for names, sermon titles and scriptures: round emblem, slanted glass bar, floating lights. */
(function (g) {
  'use strict';
  // a = dark side of the bar, b = light side, line = trim, ring = emblem ring, small = small text, text = main text, glow = floating lights
  const PALETTES = {
    navy:     { name: 'TPN Navy',             a: '#081a4d', b: '#1d43a6', line: '#4f8dff', ring: '#86b4ff', small: '#cfe0ff', text: '#ffffff', glow: '#7fb4ff' },
    emerald:  { name: 'Emerald & Gold',       a: '#06301f', b: '#127454', line: '#d8b45a', ring: '#e2c271', small: '#f0d890', text: '#ffffff', glow: '#f3d98b' },
    royal:    { name: 'Royal Purple & Silver', a: '#220b43', b: '#5b2aa3', line: '#d9dce6', ring: '#e6e8f0', small: '#e2d6ff', text: '#ffffff', glow: '#e9e2ff' },
    copper:   { name: 'Graphite & Copper',    a: '#141518', b: '#30333a', line: '#c87a4a', ring: '#e0a27a', small: '#f0c2a0', text: '#ffffff', glow: '#f0b48a' },
    gold:     { name: 'Charcoal & Gold',      a: '#0d0d0f', b: '#2b2b31', line: '#d8a848', ring: '#e7c46e', small: '#f0d890', text: '#ffffff', glow: '#f3d98b' },
    wine:     { name: 'Wine & Gold',          a: '#2a0710', b: '#6e1428', line: '#d8a848', ring: '#e7c46e', small: '#f3d7a0', text: '#ffffff', glow: '#ffd59a' },
    crimson:  { name: 'Black & Crimson',      a: '#0b0506', b: '#3a0d12', line: '#e0383e', ring: '#ff6b6b', small: '#ffb3b3', text: '#ffffff', glow: '#ff8080' },
    teal:     { name: 'Teal & Gold',          a: '#042624', b: '#0f6b66', line: '#e2bf6a', ring: '#f0d890', small: '#bff3ee', text: '#ffffff', glow: '#a6fff5' },
    olive:    { name: 'Olive & Gold',         a: '#171c08', b: '#4b5a1a', line: '#d8b45a', ring: '#e8cf86', small: '#ecf0c0', text: '#ffffff', glow: '#f1f3a8' },
    plum:     { name: 'Plum & Gold',          a: '#1c0920', b: '#55215f', line: '#d8a848', ring: '#e7c46e', small: '#f0d0ff', text: '#ffffff', glow: '#f3c6ff' },
    sunset:   { name: 'Sunset Orange',        a: '#3a1204', b: '#c2410c', line: '#fde047', ring: '#fdba74', small: '#ffedd5', text: '#ffffff', glow: '#fed7aa' },
    sky:      { name: 'Sky Blue',             a: '#0c3a63', b: '#0ea5e9', line: '#ffffff', ring: '#e0f2fe', small: '#e0f2fe', text: '#ffffff', glow: '#bae6fd' },
    rose:     { name: 'Rose & Gold',          a: '#3b0a1e', b: '#be185d', line: '#f5d08a', ring: '#fbcfe8', small: '#fce7f3', text: '#ffffff', glow: '#fbcfe8' },
    white:    { name: 'Clean White',          a: '#f4f5f7', b: '#ffffff', line: '#1d4ed8', ring: '#1d4ed8', small: '#1d4ed8', text: '#111827', glow: '#93c5fd' }
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const CSS = `
  .tpl{position:absolute;display:flex;align-items:center;pointer-events:none;transform-origin:left center}
  .tpl-em{position:relative;z-index:3;flex:0 0 auto;border-radius:50%;display:grid;place-items:center;overflow:hidden}
  .tpl-em img{width:78%;height:78%;object-fit:contain}
  .tpl-em.photo{border-radius:0;background:none!important;box-shadow:none!important;border:0!important;overflow:visible;align-self:flex-end}
  .tpl-em.photo img{width:100%;height:100%;object-fit:contain;object-position:bottom}
  .tpl-bar{position:relative;z-index:2;overflow:hidden;clip-path:polygon(0 0,100% 0,97.6% 100%,0 100%)}
  .tpl-fx{position:absolute;inset:0;pointer-events:none}
  .tpl-fx i{position:absolute;border-radius:50%;filter:blur(2px);opacity:0;animation:tplFloat linear infinite}
  .tpl-flare{position:absolute;top:-40%;width:28%;height:180%;transform:skewX(-18deg);animation:tplSweep 7s ease-in-out infinite;opacity:.0}
  .tpl-water{position:absolute;left:3%;top:50%;transform:translateY(-50%);font-weight:900;letter-spacing:.12em;white-space:nowrap;opacity:.07;pointer-events:none}
  .tpl-body{position:relative;z-index:2}
  .tpl-small{font-family:Georgia,'Times New Roman',serif;font-variant:small-caps;letter-spacing:.14em;line-height:1}
  .tpl-main{font-family:'Arial Black','Segoe UI Black',Arial,sans-serif;font-weight:900;letter-spacing:.03em;text-transform:uppercase;line-height:1.08;white-space:nowrap}
  .tpl-sub{font-family:Georgia,'Times New Roman',serif;font-variant:small-caps;letter-spacing:.12em;line-height:1.1}
  .tpl-text{font-family:'Segoe UI',Arial,sans-serif;font-weight:600;line-height:1.3;white-space:pre-wrap;overflow-wrap:anywhere}
  .tpl-text sup{font-weight:800}
  .tpl-names{display:flex;align-items:flex-end}
  .tpl-names .nm{display:flex;flex-direction:column}
  .tpl-names .sep{align-self:center;width:2px;opacity:.9;position:relative}
  .tpl-names .sep:after{content:'';position:absolute;left:50%;top:50%;width:6px;height:6px;transform:translate(-50%,-50%) rotate(45deg)}
  .tpl-line{position:absolute;left:0;bottom:0;height:3px;z-index:3}
  /* in and out */
  .tpl.in .tpl-em{animation:tplPop .55s cubic-bezier(.2,1.3,.4,1) both}
  .tpl.in .tpl-bar{animation:tplWipe .7s .12s cubic-bezier(.2,.8,.2,1) both}
  .tpl.in .tpl-body{animation:tplRise .6s .45s ease both}
  .tpl.in .tpl-line{animation:tplLine .9s .3s ease both}
  .tpl.out{animation:tplOut .45s ease both}
  @keyframes tplPop{from{transform:scale(.2) rotate(-40deg);opacity:0}to{transform:none;opacity:1}}
  @keyframes tplWipe{from{clip-path:polygon(0 0,0 0,0 100%,0 100%)}to{clip-path:polygon(0 0,100% 0,97.6% 100%,0 100%)}}
  @keyframes tplRise{from{transform:translateY(14px);opacity:0}to{transform:none;opacity:1}}
  @keyframes tplLine{from{width:0}}
  @keyframes tplOut{to{opacity:0;transform:translateX(-30px)}}
  @keyframes tplFloat{0%{transform:translate(0,0) scale(.6);opacity:0}15%{opacity:.9}85%{opacity:.7}100%{transform:translate(var(--dx),var(--dy)) scale(1.1);opacity:0}}
  @keyframes tplSweep{0%{left:-35%;opacity:0}15%{opacity:.55}45%{left:110%;opacity:0}100%{left:110%;opacity:0}}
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

  /* data: {kind:'name'|'title'|'verse', small, ref, sub, text, names:[{small,name}], watermark}
     st: {template:'navy'|..., position, offsetY, width, logo, photo, motion (0-3), textSize, maxLines} */
  function render(root, data, st) {
    const doc = root.ownerDocument; ensureCSS(doc);
    const p = PALETTES[st.template] || PALETTES.navy, W = root.clientWidth || 1920, k = W / 1920;
    let el = root.querySelector('.tpl');
    if (!data) { if (el && !el.classList.contains('out')) { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 480); } return; }
    if (el) el.remove();
    el = doc.createElement('div'); el.className = 'tpl in'; root.appendChild(el);

    const verse = data.kind === 'verse', emSize = (verse ? 118 : 104) * k;
    const shape = st.picShape || (st.photo && !verse ? 'cutout' : 'round'), photo = shape === 'cutout', noPic = st.showPic === false;
    const left = (st.left != null ? st.left : 4) / 100 * W;
    Object.assign(el.style, { left: left + 'px', maxWidth: (verse ? (st.width || 84) : 92) / 100 * W + 'px' });
    if (st.position === 'top') el.style.top = (st.offsetY || 6) / 100 * root.clientHeight + 'px';
    else el.style.bottom = (st.offsetY != null ? st.offsetY : 8) / 100 * (root.clientHeight || 1080) + 'px';

    const em = doc.createElement('div'); em.className = 'tpl-em' + (photo ? ' photo' : '');
    const img = (photo && st.photo) || st.logo || 'tpn-logo.png';
    em.innerHTML = `<img src="${esc(img)}" alt="">`;
    const rect = shape === 'rect';
    const emW = noPic ? 0 : photo ? 150 * k : rect ? emSize * 1.45 : emSize, emH = noPic ? 0 : photo ? 190 * k : emSize;
    Object.assign(em.style, { width: emW + 'px', height: emH + 'px', marginRight: noPic ? '0' : (photo ? -18 : rect ? -22 : -34) * k + 'px',
      background: `radial-gradient(circle at 40% 35%, ${p.b}, ${p.a} 75%)`, border: noPic ? '0' : `${3.5 * k}px solid ${p.ring}`,
      borderRadius: rect ? 12 * k + 'px' : '', display: noPic ? 'none' : '',
      boxShadow: `0 0 ${18 * k}px ${p.glow}66, inset 0 0 ${16 * k}px #0008` });
    if (rect) { const im = em.querySelector('img'); im.style.width = st.logo ? '100%' : '84%'; im.style.height = st.logo ? '100%' : '84%'; im.style.objectFit = st.logo ? 'cover' : 'contain'; }
    el.appendChild(em);

    const bar = doc.createElement('div'); bar.className = 'tpl-bar';
    const padL = (noPic ? 34 : photo ? 34 : 52) * k;
    Object.assign(bar.style, { padding: `${(verse ? 18 : 14) * k}px ${46 * k}px ${(verse ? 20 : 16) * k}px ${padL}px`,
      background: `linear-gradient(100deg, ${p.a}f2 0%, ${p.b}ee 55%, ${p.a}f2 100%)`, minHeight: (verse ? 110 : 74) * k + 'px',
      boxShadow: `inset 0 ${1.5 * k}px 0 #ffffff22` });
    const motion = st.motion == null ? 2 : +st.motion;
    const word = data.watermark || (verse ? (data.ref || '').split(' ')[0] : (data.ref || data.names && data.names[0] && data.names[0].name || ''));
    bar.innerHTML = `<div class="tpl-water" style="font:900 ${150 * k}px 'Arial Black',Arial;color:${p.text}">${esc(word).toUpperCase()}</div>
      <div class="tpl-fx">${motion ? particles(motion * 5, p, k) : ''}${motion ? `<div class="tpl-flare" style="background:linear-gradient(90deg,#fff0,${p.glow}55,#fff0)"></div>` : ''}</div>
      <div class="tpl-body"></div>`;
    el.appendChild(bar);
    const line = doc.createElement('div'); line.className = 'tpl-line';
    Object.assign(line.style, { background: `linear-gradient(90deg, ${p.line}, ${p.line} 85%, ${p.line}00)`, height: 3.5 * k + 'px', boxShadow: `0 0 ${10 * k}px ${p.line}` });
    el.appendChild(line);
    requestAnimationFrame(() => { line.style.left = (emW * .45) + 'px'; line.style.width = (el.clientWidth - emW * .45 - 6 * k) + 'px'; });
    if (p.text === '#111827') bar.querySelectorAll('.tpl-main,.tpl-text').forEach(x => x.style.textShadow = 'none');

    const body = bar.querySelector('.tpl-body'), small = (s, size) => `<div class="tpl-small" style="font-size:${size * k}px;color:${p.small};margin-bottom:${5 * k}px">${esc(s)}</div>`;
    const main = (s, size) => `<div class="tpl-main" style="font-size:${size * k}px;color:${p.text};text-shadow:0 ${2 * k}px ${8 * k}px #0007">${esc(s)}</div>`;
    if (verse) {
      body.innerHTML = `<div class="tpl-small" style="font-size:${28 * k}px;color:${p.small};margin-bottom:${8 * k}px;font-variant:normal;letter-spacing:.04em;font-weight:700">${esc(data.ref || '')}${data.small ? ` <span style="font-size:.6em;letter-spacing:.14em;opacity:.8">${esc(data.small)}</span>` : ''}</div>
        <div class="tpl-text" style="color:${p.text};text-shadow:0 ${2 * k}px ${8 * k}px #0008"></div>`;
      const tx = body.querySelector('.tpl-text');
      tx.innerHTML = esc(data.text || '').replace(/\[(\d+)\]/g, `<sup style="color:${p.small};font-size:.6em;margin-right:.2em">$1</sup>`);
      let size = (st.textSize || 36) * k, maxL = st.maxLines || 4; tx.style.fontSize = size + 'px';
      let guard = 40; while (tx.scrollHeight > size * 1.3 * maxL + 2 && size > 20 * k && guard--) { size -= 1.5 * k; tx.style.fontSize = size + 'px'; }
      tx.style.maxHeight = size * 1.3 * maxL + 'px'; tx.style.overflow = 'hidden';
    } else if (data.names && data.names.length > 1) {
      body.innerHTML = `<div class="tpl-names">${data.names.map((n, i) => (i ? `<div class="sep" style="height:${44 * k}px;margin:0 ${26 * k}px;background:linear-gradient(${p.line}00,${p.line},${p.line}00)"></div>` : '') +
        `<div class="nm">${small(n.small || '', 15)}${main(n.name || '', 34)}</div>`).join('')}</div>`;
      body.querySelectorAll('.sep').forEach(s => s.style.setProperty('--c', p.line));
      doc.querySelectorAll('.tpl-names .sep').forEach(s => { s.style.background = `linear-gradient(${p.line}00,${p.line},${p.line}00)`; });
    } else if (data.kind === 'title') {
      body.innerHTML = (data.small ? small(data.small, 16) : '') + main(data.ref || '', 50) + (data.sub ? `<div class="tpl-sub" style="font-size:${22 * k}px;color:${p.small};margin-top:${4 * k}px">${esc(data.sub)}</div>` : '');
    } else {
      body.innerHTML = (data.small ? small(data.small, 16) : '') + main(data.ref || '', 38) + (data.sub ? `<div class="tpl-sub" style="font-size:${21 * k}px;color:${p.small};margin-top:${3 * k}px">${esc(data.sub)}</div>` : '');
    }
  }
  g.CWTPN = { render, PALETTES };
})(window);
