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
  .tpl-em.word{border-radius:0;overflow:visible}
  .tpl-word{display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:'Trajan Pro','Cinzel',Georgia,'Times New Roman',serif;font-weight:700;line-height:1.02;letter-spacing:.05em;white-space:nowrap;text-align:center}
  .tpl-word svg{display:block;width:92%;margin-top:.12em;overflow:visible}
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
  .tps.in .tps-pop{animation:tpsPop .55s cubic-bezier(.2,1.4,.4,1) both}@keyframes tpsPop{0%{opacity:0;transform:scale(.4) translateY(10px)}100%{opacity:1;transform:none}}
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
  /* moving backgrounds */
  .fx-wave{position:absolute;border-radius:50%;filter:blur(18px);animation:fxWave ease-in-out infinite alternate}
  .fx-tw{position:absolute;border-radius:50%;animation:fxTw ease-in-out infinite}
  .fx-rays{position:absolute;left:50%;top:50%;width:260%;aspect-ratio:1;transform:translate(-50%,-50%);animation:fxSpin 30s linear infinite;opacity:.22}
  .fx-flow{position:absolute;inset:0;background-size:300% 100%;animation:fxFlow 9s ease-in-out infinite alternate}
  .fx-stripe{position:absolute;inset:-50%;animation:fxStripe 4s linear infinite;opacity:.12}
  @keyframes fxWave{from{transform:translate(0,0) scale(1)}to{transform:translate(var(--dx),var(--dy)) scale(1.3)}}
  @keyframes fxTw{0%,100%{opacity:0;transform:scale(.3)}50%{opacity:1;transform:scale(1)}}
  @keyframes fxSpin{to{transform:translate(-50%,-50%) rotate(360deg)}}
  @keyframes fxFlow{from{background-position:0% 50%}to{background-position:100% 50%}}
  @keyframes fxStripe{from{transform:translateX(0)}to{transform:translateX(60px)}}
  /* picture entrances and loops */
  @keyframes piSpin{from{transform:rotate(-540deg) scale(.2);opacity:0}to{transform:none;opacity:1}}
  @keyframes piFlip{from{transform:perspective(400px) rotateY(180deg);opacity:0}to{transform:none;opacity:1}}
  @keyframes piZoom{from{transform:scale(2.4);opacity:0;filter:blur(6px)}to{transform:none;opacity:1;filter:none}}
  @keyframes piDrop{0%{transform:translateY(-140%);opacity:0}60%{transform:translateY(8%);opacity:1}80%{transform:translateY(-4%)}100%{transform:none}}
  @keyframes piFade{from{opacity:0}to{opacity:1}}
  @keyframes plGlow{0%,100%{filter:drop-shadow(0 0 0 #ffd76a00)}50%{filter:drop-shadow(0 0 var(--g) #ffd76a) brightness(1.15)}}
  @keyframes plCoin{from{transform:perspective(500px) rotateY(0)}to{transform:perspective(500px) rotateY(360deg)}}
  @keyframes plFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-7%)}}
  @keyframes plBeat{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
  .pi-shine{position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none}
  .pi-shine:after{content:'';position:absolute;top:-30%;left:-60%;width:40%;height:160%;transform:skewX(-20deg);background:linear-gradient(90deg,#fff0,#fff9,#fff0);animation:tplSweep 4s ease-in-out infinite}
  /* sermon */
  .tsm{position:absolute;pointer-events:none}
  .tsm-rail{position:absolute;border-radius:999px}
  .tsm-panel{position:relative;overflow:hidden}
  .tsm-tab{position:absolute;display:flex;align-items:center;white-space:nowrap}
  .tsm-title{width:fit-content;font-family:'Arial Black','Segoe UI Black',Arial,sans-serif;font-weight:900;text-transform:uppercase;letter-spacing:.02em;line-height:1.02;white-space:nowrap;position:relative;z-index:2}
  .tsm-sub{font-family:'Palatino Linotype',Georgia,serif;font-variant:small-caps;letter-spacing:.1em;line-height:1.15;position:relative;z-index:2}
  .tsm-wm{position:absolute;z-index:1;pointer-events:none}
  .tsm-wmf{animation:smDrift 18s ease-in-out infinite alternate}
  @keyframes smDrift{0%{transform:translate(0,0) scale(1)}50%{transform:translate(-4%,2%) scale(1.06)}100%{transform:translate(3%,-2%) scale(1.03)}}
  .tsm.in .tsm-rail{animation:smRail .6s cubic-bezier(.2,.8,.2,1) both}
  .tsm.in .tsm-panel{animation:smUp .7s .5s cubic-bezier(.2,.8,.2,1) both}
  .tsm.in .tsm-tab{animation:smTab .5s 1.05s cubic-bezier(.2,1.2,.4,1) both}
  .tsm.in .tsm-title{animation:smReveal .8s 1.1s cubic-bezier(.2,.8,.2,1) both}
  .tsm.in .tsm-sub{animation:smReveal 1.1s 1.5s ease both}
  .tsm.out{animation:tplOut .45s ease both}
  @keyframes smRail{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
  @keyframes smUp{from{clip-path:inset(100% 0 0 0)}to{clip-path:inset(0 0 0 0)}}
  @keyframes smTab{from{transform:translateY(60%);opacity:0}to{transform:none;opacity:1}}
  @keyframes smReveal{from{clip-path:inset(0 100% 0 0);transform:translateX(-12px)}to{clip-path:inset(0 0 0 0);transform:none}}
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
  // moving background inside a bar or panel. kind: lights, shine, waves, sparkle, rays, flow, stripes, mix
  function fxLayer(st, p, k) {
    const m = st.motion == null ? 2 : +st.motion; if (!m) return '';
    const kind = st.bgFx || 'mix', R = Math.random; let h = '';
    const want = t => kind === t || (kind === 'mix' && (t === 'lights' || t === 'shine' || t === 'waves'));
    if (want('waves')) for (let i = 0; i < 2 + m; i++) { const sz = (160 + R() * 220) * k;
      h += `<i class="fx-wave" style="left:${R() * 90}%;top:${-40 + R() * 80}%;width:${sz}px;height:${sz * .7}px;background:radial-gradient(circle,${i % 2 ? p.glow : p.b}88,${p.b}00 70%);animation-duration:${5 + R() * 5}s;animation-delay:${-R() * 6}s;--dx:${(R() - .5) * 260 * k}px;--dy:${(R() - .5) * 60 * k}px"></i>`; }
    if (want('flow')) h += `<i class="fx-flow" style="background-image:linear-gradient(100deg,${p.a}00 0%,${p.glow}40 25%,${p.a}00 45%,${p.b}66 65%,${p.a}00 85%)"></i>`;
    if (want('rays')) h += `<i class="fx-rays" style="background:repeating-conic-gradient(from 0deg,${p.glow}66 0deg 6deg,${p.glow}00 6deg 22deg);animation-duration:${36 / m}s"></i>`;
    if (want('stripes')) h += `<i class="fx-stripe" style="background:repeating-linear-gradient(115deg,${p.glow} 0 ${8 * k}px,transparent ${8 * k}px ${30 * k}px);animation-duration:${6 / m}s"></i>`;
    if (want('sparkle')) for (let i = 0; i < m * 10; i++) { const sz = (3 + R() * 6) * k;
      h += `<i class="fx-tw" style="left:${R() * 100}%;top:${R() * 100}%;width:${sz}px;height:${sz}px;background:${p.glow};box-shadow:0 0 ${sz * 2}px ${p.glow};animation-duration:${1.5 + R() * 2.5}s;animation-delay:${-R() * 4}s"></i>`; }
    if (want('lights')) h += particles(m * 5, p, k);
    if (want('shine')) h += `<div class="tpl-flare" style="background:linear-gradient(90deg,#fff0,${p.glow}66,#fff0)"></div>`;
    return `<div class="tpl-fx">${h}</div>`;
  }
  // how the picture comes in, and what it does while on screen
  function picFx(box, img, st, k, delay) {
    const IN = { spin: 'piSpin .9s', flip: 'piFlip .8s', zoom: 'piZoom .7s', drop: 'piDrop .8s', fade: 'piFade .8s' }[st.picIn];
    if (IN) box.style.animation = IN + ' ' + (delay || 0) + 's cubic-bezier(.2,.8,.2,1) both';
    const LOOP = { glow: 'plGlow 2.6s ease-in-out infinite', coin: 'plCoin 6s linear infinite', float: 'plFloat 3.2s ease-in-out infinite', beat: 'plBeat 1.8s ease-in-out infinite' }[st.picLoop];
    if (img && LOOP) { img.style.animation = LOOP; img.style.setProperty('--g', 14 * k + 'px'); }
    if (st.picLoop === 'shine' && box.ownerDocument) { const sh = box.ownerDocument.createElement('span'); sh.className = 'pi-shine'; box.appendChild(sh); }
  }
  function fadeOut(el) { if (el && !el.classList.contains('out')) { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 480); } }
  function place(el, root, st, k) {
    const H = root.clientHeight || 1080;
    if (st.position === 'top') el.style.top = (st.offsetY || 6) / 100 * H + 'px';
    else if (st.position === 'center') { el.style.top = '50%'; el.style.transform = 'translateY(-50%)'; }
    else el.style.bottom = (st.offsetY != null ? st.offsetY : 8) / 100 * H + 'px';
  }

  /* a service name written like a logo (e.g. SACRED / SERVICE with a small curve under it) */
  function splitName(n) {
    const w = String(n || '').trim().toUpperCase().split(/\s+/).filter(Boolean); if (w.length < 2) return [w[0] || ''];
    let best = 1, bd = 1e9;
    for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } }
    return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
  }
  function wordmark(name, col, h, swoosh) {
    const L = splitName(name), fs = h * (L.length > 1 ? .3 : .4) * Math.min(1, 9 / Math.max(6, ...L.map(x => x.length)) * 1.25);
    return `<div class="tpl-word" style="color:${col};font-size:${fs}px">${L.map(x => `<span>${esc(x)}</span>`).join('')}` +
      `<svg viewBox="0 0 100 10" preserveAspectRatio="none" style="height:${fs * .32}px"><path d="M3 8 Q45 -1 97 5" fill="none" stroke="${swoosh || col}" stroke-width="1.4" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg></div>`;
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
    const word = !noPic && st.badge === 'service' && st.service;
    const em = doc.createElement('div'); em.className = 'tpl-em' + (photo && !word ? ' photo' : '') + (inBar ? ' inbar' : '') + (word ? ' word' : '');
    const img = (photo && st.photo) || st.logo || 'tpn-logo.png';
    em.innerHTML = `<img src="${esc(img)}" alt="">`;
    const rect = shape === 'rect', base = inBar ? (verse ? 84 : 62) * k * ps : emSize;
    const emW = noPic ? 0 : photo ? (inBar ? base * 1.1 : 150 * k * ps) : rect ? base * 1.45 : base;
    const emH = noPic ? 0 : photo ? (inBar ? base * 1.1 : 190 * k * ps) : base;
    Object.assign(em.style, { width: emW + 'px', height: emH + 'px', display: noPic ? 'none' : '',
      marginRight: noPic ? '0' : inBar ? 20 * k + 'px' : (photo ? -18 : rect ? -22 : -34) * k + 'px',
      background: photo ? 'none' : `radial-gradient(circle at 40% 35%, ${p.b}, ${p.a} 75%)`, border: noPic ? '0' : `${(inBar ? 2.5 : 3.5) * k}px solid ${p.ring}`,
      borderRadius: rect ? 12 * k + 'px' : '',
      boxShadow: inBar ? `0 0 ${10 * k}px ${p.glow}44` : `0 0 ${18 * k}px ${p.glow}66, inset 0 0 ${16 * k}px #0008` });
    if (word) {
      const hh = inBar ? (verse ? 84 : 66) * k * ps : emSize * .86;
      em.innerHTML = wordmark(st.service, inBar ? p.ring : p.text, hh, p.line);
      Object.assign(em.style, { width: 'auto', height: hh + 'px', borderRadius: inBar ? '0' : 14 * k + 'px', padding: inBar ? `0 ${20 * k}px 0 ${4 * k}px` : `0 ${20 * k}px`,
        marginRight: inBar ? 24 * k + 'px' : -14 * k + 'px', background: inBar ? 'none' : `linear-gradient(160deg, ${p.b}, ${p.a})`,
        border: inBar ? '0' : `${3 * k}px solid ${p.ring}`, borderRight: inBar ? `${2.5 * k}px solid ${p.line}` : `${3 * k}px solid ${p.ring}`,
        boxShadow: inBar ? 'none' : `0 0 ${16 * k}px ${p.glow}55` });
    } else if (rect) { const im = em.querySelector('img'); im.style.width = st.logo ? '100%' : '84%'; im.style.height = st.logo ? '100%' : '84%'; im.style.objectFit = st.logo ? 'cover' : 'contain'; }

    const bar = doc.createElement('div'); bar.className = 'tpl-bar';
    const padL = (noPic || photo || inBar ? 34 : 52) * k;
    Object.assign(bar.style, { padding: `${(verse ? 18 : 14) * k}px ${46 * k}px ${(verse ? 20 : 16) * k}px ${padL}px`,
      background: `linear-gradient(100deg, ${p.a}f2 0%, ${p.b}ee 55%, ${p.a}f2 100%)`, minHeight: (verse ? 110 : inBar ? 86 : 80) * k + 'px',
      boxShadow: `inset 0 ${1.5 * k}px 0 #ffffff22` });
    const noBg = st.socBg === 'none';
    const wmText = data.watermark || (verse ? (data.ref || '').split(' ')[0] : (data.ref || data.names && data.names[0] && data.names[0].name || ''));
    bar.innerHTML = `<div class="tpl-water" style="font:900 ${150 * k}px 'Arial Black',Arial;color:${p.text}">${esc(wmText).toUpperCase()}</div>
      ${noBg ? '' : fxLayer(st, p, k)}
      <div class="tpl-body"></div>`;
    if (noBg) { bar.style.background = 'none'; bar.style.boxShadow = 'none'; bar.querySelector('.tpl-water').remove(); }
    picFx(em, em.querySelector('img') || em.querySelector('.tpl-word'), st, k, 0);
    if (inBar) { em.style.zIndex = 2; bar.insertBefore(em, bar.querySelector('.tpl-body')); } else el.appendChild(em);
    el.appendChild(bar);
    const outW = inBar ? 0 : emW;
    const line = doc.createElement('div'); line.className = 'tpl-line';
    Object.assign(line.style, { background: `linear-gradient(90deg, ${p.line}, ${p.line} 85%, ${p.line}00)`, height: 3.5 * k + 'px', boxShadow: `0 0 ${10 * k}px ${p.line}` });
    if (!noBg) el.appendChild(line);
    el.__side = st.side || 'left';
    requestAnimationFrame(() => { const ow = inBar ? 0 : word ? em.offsetWidth : outW; line.style.left = (ow * .45) + 'px'; line.style.width = (el.clientWidth - ow * .45 - 6 * k) + 'px'; });

    const shadow = darkText(p) ? 'none' : noBg ? `0 ${2 * k}px ${4 * k}px #000, 0 0 ${14 * k}px #000d` : `0 ${2 * k}px ${8 * k}px #0007`;
    const body = bar.querySelector('.tpl-body'), small = (s, size) => `<div class="tpl-small" style="font-size:${size * k}px;color:${p.small};margin-bottom:${5 * k}px">${esc(s)}</div>`;
    const main = (s, size) => `<div class="tpl-main" style="font-size:${size * k}px;color:${p.text};text-shadow:${shadow};text-transform:${capsCss(data.caps)}">${lines(s)}</div>`;
    if (verse) {
      const head = data.ref ? `<div class="tpl-small" style="font-size:${28 * k}px;color:${p.small};margin-bottom:${8 * k}px;font-variant:normal;letter-spacing:.04em;font-weight:700">${esc(data.ref)}${data.small ? ` <span style="font-size:.6em;letter-spacing:.14em;opacity:.8">${esc(data.small)}</span>` : ''}</div>` : '';
      body.innerHTML = head + `<div class="tpl-text" style="color:${p.text};text-shadow:${shadow};${data.kind === 'lyrics' && st.align === 'center' ? 'text-align:center' : ''}"></div>`;
      const tx = body.querySelector('.tpl-text');
      tx.innerHTML = esc(data.text || '').replace(/\[(\d+)\]/g, st.verseNums === false ? '' : `<sup style="color:${p.small};font-size:.6em;margin-right:.2em">$1</sup>`)
        .replace(/\[([^\]]*[^\]\d][^\]]*)\]/g, `<span style="color:${p.small}">[$1]</span>`); // a Strong's meaning inside the verse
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
  const BRAND = d => `<svg viewBox="0 0 24 24" fill="#fff"><path d="${d}"/></svg>`;
  const SV = (inner, fill) => `<svg viewBox="0 0 24 24" fill="${fill === false ? 'none' : '#fff'}" stroke="${fill === false ? '#fff' : 'none'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  const PLATFORMS = {
    youtube:   { name: 'YouTube', color: '#ff0000', svg: BRAND('M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z') },
    facebook:  { name: 'Facebook', color: '#0866ff', svg: BRAND('M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z') },
    instagram: { name: 'Instagram', color: 'radial-gradient(circle at 30% 107%,#fdf497 0%,#fdf497 5%,#fd5949 45%,#d6249f 60%,#285aeb 90%)', svg: BRAND('M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077') },
    tiktok:    { name: 'TikTok', color: '#000000', svg: BRAND('M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z') },
    x:         { name: 'X', color: '#000000', svg: BRAND('M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z') },
    telegram:  { name: 'Telegram', color: '#26a5e4', svg: BRAND('M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z') },
    whatsapp:  { name: 'WhatsApp', color: '#25d366', svg: BRAND('M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z') },
    website:   { name: 'Website', color: '#334155', svg: SV('<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.5 2.5 2.5 13.5 0 16M12 4c-2.5 2.5-2.5 13.5 0 16"/>', false) },
    email:     { name: 'Email', contact: true, color: '#ea4335', svg: SV('<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M4 7l8 6 8-6"/>', false) },
    phone:     { name: 'Phone', contact: true, color: '#15803d', svg: SV('<path d="M7 4l3 3-1.6 2.2a11 11 0 0 0 6.4 6.4L17 14l3 3-2 3c-7.5-.4-13.6-6.5-14-14z"/>') },
    cwstudios: { name: 'CCW Studios', color: '#0b1a40', logo: true }
  };
  // the words above an account: email and phone say "Contact us", the platforms "Follow us" (or your own heading)
  const isContact = a => !!(PLATFORMS[a.p] || {}).contact;
  const headOf = (a, title) => isContact(a) ? 'Contact us' : (title || 'Follow us');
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
    if (acc.every(isContact)) data = Object.assign({}, data, { title: 'Contact us' });
    const side = st.side || 'left', layout = data.layout || 'row';
    if (layout === 'ticker') { el.style.left = '0'; el.style.right = '0'; }
    else if (side === 'right') el.style.right = '4%';
    else if (side === 'center') { el.style.left = '50%'; el.style.transform = (el.style.transform || '') + ' translateX(-50%)'; }
    else el.style.left = '4%';

    const none = st.socBg === 'none', ps = (+st.picSize || 100) / 100;
    const shadow = darkText(p) ? 'none' : none ? `0 ${2 * k}px ${4 * k}px #000, 0 0 ${12 * k}px #000c` : `0 ${2 * k}px ${6 * k}px #0007`;
    const bg = none ? 'transparent' : plain ? `${p.a}f0` : `linear-gradient(100deg, ${p.a}f2 0%, ${p.b}ee 55%, ${p.a}f2 100%)`;
    const motion = plain || none ? 0 : (st.motion == null ? 2 : +st.motion);
    const fx = motion ? fxLayer(st, p, k) : '';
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
        return `<div class="tps-it" style="gap:${16 * k}px;animation:${N > 1 ? `${id} ${N * D}s ${i * D}s linear infinite` : 'none'};${N > 1 ? '' : 'opacity:1'}">${iconHTML(a, 64 * k * ps, p, st)}<span style="display:flex;flex-direction:column;gap:${4 * k}px">${label(isContact(a) ? 'Contact us · ' + pf.name : data.title ? data.title + ' · ' + pf.name : pf.name, 17)}${handle(a, 34)}</span></div>`;
      }).join('')}</div>`, `${14 * k}px ${40 * k}px ${14 * k}px ${18 * k}px`);
    } else if (layout === 'glass') { // a frosted glass row with the platforms' own colours
      el.innerHTML = `<div class="tps-box" style="background:#ffffff1c;backdrop-filter:blur(${14 * k}px);-webkit-backdrop-filter:blur(${14 * k}px);border:${1.5 * k}px solid #ffffff40;border-radius:${26 * k}px;padding:${14 * k}px ${30 * k}px;gap:${22 * k}px;box-shadow:0 ${10 * k}px ${34 * k}px #0005">
        ${data.title ? `<span class="tps-title" style="font-size:${22 * k}px;color:#f3d891;letter-spacing:.24em;text-shadow:0 ${2 * k}px ${6 * k}px #000,0 0 ${14 * k}px #000a">${esc(data.title)}</span>` : ''}
        ${acc.map((a, i) => `<span class="tps-it tps-pop" style="gap:${12 * k}px;animation-delay:${.15 + i * .12}s">${iconHTML(a, 46 * k * ps, p, Object.assign({}, st, { iconColours: 'brand' }))}<span style="display:flex;flex-direction:column">${isContact(a) && data.title !== 'Contact us' ? label('Contact us', 13) : ''}<span class="tps-h" style="font-size:${26 * k * fs}px;color:#fff;text-shadow:0 ${2 * k}px ${8 * k}px #000a">${esc(a.handle)}</span></span></span>`).join('')}</div>`;
      el.querySelectorAll('.tps-ic').forEach(x => x.style.borderRadius = 14 * k + 'px');
    } else if (layout === 'spotlight') { // one at a time: a big glowing icon tile and a bar that slides out of it
      const D = Math.max(3, +data.every || 5), N = acc.length, id = 'tpss' + N + '_' + D;
      if (!doc.getElementById(id)) {
        const a1 = 100 / N, s = doc.createElement('style'); s.id = id;
        s.textContent = `@keyframes ${id}{0%{opacity:0;transform:translateX(-${30 * k}px) scale(.96)}${(a1 * .1).toFixed(2)}%{opacity:1;transform:none}${(a1 * .9).toFixed(2)}%{opacity:1;transform:none}${a1.toFixed(2)}%{opacity:0;transform:translateX(${20 * k}px)}100%{opacity:0}}`;
        doc.head.appendChild(s);
      }
      const T = 110 * k * ps;
      el.innerHTML = `<div style="position:relative;height:${T}px;min-width:${640 * k}px">${acc.map((a, i) => {
        const pf = PLATFORMS[a.p] || PLATFORMS.website, head = (headOf(a, data.title) + (isContact(a) ? '' : ' on ' + pf.name)).toUpperCase();
        return `<div style="position:absolute;left:0;top:0;display:flex;align-items:center;animation:${N > 1 ? `${id} ${N * D}s ${i * D}s linear infinite` : 'none'};opacity:${N > 1 ? 0 : 1}">
          <span style="position:relative;z-index:2;filter:drop-shadow(0 ${8 * k}px ${18 * k}px ${pf.color.startsWith('#') ? pf.color + '88' : '#d6249f66'})">${iconHTML(a, T, p, Object.assign({}, st, { iconColours: 'brand' }))}</span>
          <div style="margin-left:${-16 * k}px;padding:${16 * k}px ${70 * k}px ${16 * k}px ${38 * k}px;background:${none ? 'transparent' : `linear-gradient(100deg, ${p.a}f2, ${p.b}ee)`};clip-path:polygon(0 0,100% 0,calc(100% - ${26 * k}px) 100%,0 100%);border-bottom:${trim}">
            <div style="font:900 ${16 * k}px 'Arial Black',Arial;letter-spacing:.3em;color:${p.line};white-space:nowrap">${esc(head)}</div>${handle(a, 42)}</div></div>`;
      }).join('')}</div>`;
      el.querySelectorAll('.tps-ic').forEach(x => x.style.borderRadius = 26 * k + 'px');
      const wrap = el.firstElementChild; let mw = 0; wrap.querySelectorAll(':scope > div').forEach(c => { mw = Math.max(mw, c.scrollWidth); }); wrap.style.width = mw + 'px';
    } else if (layout === 'gold') { // a gold-trimmed card: your name once, then every platform's icon
      const contactOnly = acc.every(isContact);
      el.innerHTML = `<div class="tps-box" style="background:linear-gradient(135deg,#1b1406f2,#3a2a0af2);border:${2.5 * k}px solid ${p.line === '#ffffff' ? '#d6ad4a' : '#d6ad4a'};border-radius:${26 * k}px;padding:${20 * k}px ${32 * k}px;gap:${30 * k}px;box-shadow:0 ${10 * k}px ${34 * k}px #0007, inset 0 0 ${30 * k}px #d6ad4a22">${fx}
        <span style="display:flex;flex-direction:column;position:relative;z-index:2;gap:${2 * k}px"><span style="font:900 ${17 * k}px 'Arial Black',Arial;letter-spacing:.3em;color:#f3d891">${esc((contactOnly ? 'Contact us' : data.title || 'Follow us').toUpperCase())}</span>
          <span class="tps-h" style="font-size:${38 * k * fs}px;color:#fff;font-family:Georgia,'Times New Roman',serif;font-weight:700">${esc(data.common || acc[0].handle)}</span>
          ${contactOnly ? '' : `<span style="font:600 ${18 * k}px Arial;color:#e6d6ad">on all platforms</span>`}</span>
        <span style="display:flex;gap:${12 * k}px;position:relative;z-index:2">${acc.map((a, i) => `<span class="tps-pop" style="animation-delay:${.3 + i * .1}s">${iconHTML(a, 52 * k * ps, p, Object.assign({}, st, { iconColours: 'brand' }))}</span>`).join('')}</span></div>`;
      el.querySelectorAll('.tps-ic').forEach(x => x.style.borderRadius = 14 * k + 'px');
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

  /* ---------------- sermon / message title (from the TPN samples) ----------------
     data: {kind:'sermon', design:'classic'|'centre'|'split'|'ribbon'|'minimal'|'card', tab, title, sub}
     In the title, *words* are shown in the gold colour; a number at the end glows. */
  // capital letters: 'upper' (ALL CAPITALS, the old way), 'title' (First Letters Capital) or 'as' (exactly as typed)
  const capsCss = c => c === 'as' ? 'none' : c === 'title' ? 'capitalize' : 'uppercase';
  const lines = t => esc(t).replace(/\r?\n/g, '<br>');
  function titleHTML(t, p, k, glow) {
    const L = String(t || '').split(/\r?\n/);
    if (L.length > 1) return L.map((x, i) => i === L.length - 1 ? titleLine(x, p, k, glow) : titleLine(x, p, k, false, true)).join('<br>');
    return titleLine(t, p, k, glow);
  }
  function titleLine(t, p, k, glow, noNum) {
    const parts = String(t || '').split(/(\*[^*]+\*)/g).map(x => /^\*[^*]+\*$/.test(x) ? `<span style="color:${p.line}">${esc(x.slice(1, -1))}</span>` : esc(x)).join('');
    // the number at the end keeps its gold colour; the glow around it is optional
    const glowCss = glow === false ? '' : `;text-shadow:0 0 ${18 * k}px ${p.glow}, 0 0 ${36 * k}px ${p.glow}aa`;
    return noNum ? parts : parts.replace(/(\s)(\d+)\s*$/, `$1<span style="color:${p.line}${glowCss}">$2</span>`);
  }
  function renderSermon(root, data, st) {
    const doc = root.ownerDocument; ensureCSS(doc);
    const p = PALETTES[st.palette] || PALETTES.navygold, W = root.clientWidth || 1920, k = W / 1920;
    let el = root.querySelector('.tsm');
    if (!data) { fadeOut(el); return; }
    if (el) el.remove();
    const design = data.design || 'classic', noBg = st.socBg === 'none', plain = st.template === 'plain';
    const ps = (+st.picSize || 100) / 100, fs = (st.textSize || 38) / 38, pic = st.showPic === false ? '' : (st.logo || 'tpn-logo.png');
    const gold = `linear-gradient(180deg, ${p.ring} 0%, ${p.line} 55%, ${p.line} 100%)`;
    const tabInk = lum(p.line) > .55 ? '#141022' : '#ffffff';
    const shadow = darkText(p) ? 'none' : `0 ${3 * k}px ${10 * k}px #000a`;
    const panelBg = noBg ? 'transparent' : plain ? `${p.a}f2` : `linear-gradient(100deg, ${p.a} 0%, ${p.b} 58%, ${p.a} 100%)`;
    el = doc.createElement('div'); el.className = 'tsm in'; root.appendChild(el);
    place(el, root, st, k);
    const full = design === 'ribbon';
    if (full) { el.style.left = '0'; el.style.right = '0'; } else el.style.left = '4%';
    const tabH = 42 * k, slant = 28 * k;
    const tab = (extra) => data.tab ? `<div class="tsm-tab" style="height:${tabH}px;padding:0 ${30 * k}px 0 ${12 * k}px;background:${gold};clip-path:polygon(0 0,calc(100% - ${16 * k}px) 0,100% 100%,0 100%);gap:${10 * k}px;${extra || ''}">
        ${pic ? `<img src="${esc(pic)}" style="height:${30 * k * Math.min(ps, 1.3)}px;width:auto">` : ''}<span style="font:900 ${17 * k}px 'Arial Black',Arial;letter-spacing:.24em;color:${tabInk};text-transform:uppercase">${esc(data.tab)}</span></div>` : '';
    const rail = (extra) => noBg && design !== 'minimal' ? '' : `<div class="tsm-rail" style="height:${12 * k}px;background:linear-gradient(180deg,${p.ring},${p.line} 50%,${p.a});box-shadow:0 0 ${14 * k}px ${p.line}aa, inset 0 0 0 ${1.5 * k}px ${p.line};${extra}"></div>`;
    // the big logo that floats slowly behind the words, as in the TPN sample, with flickering lights
    const flick = () => { let h = ''; for (let i = 0; i < 7; i++) { const sz = (14 + Math.random() * 22) * k;
      h += `<i class="fx-tw" style="left:${25 + Math.random() * 50}%;top:${20 + Math.random() * 45}%;width:${sz}px;height:${sz}px;background:radial-gradient(circle,${p.glow},${p.glow}00 70%);animation-duration:${1.2 + Math.random() * 2}s;animation-delay:${-Math.random() * 3}s"></i>`; } return h; };
    const wm = (extra, fade) => pic && !noBg ? `<div class="tsm-wm" style="${extra};${fade ? `-webkit-mask-image:linear-gradient(${fade},#0000,#000 35%);mask-image:linear-gradient(${fade},#0000,#000 35%)` : ''}">
        <div class="tsm-wmf" style="height:100%;position:relative;animation-duration:${18 / Math.max(1, +(st.motion == null ? 2 : st.motion) || 1)}s">
        <i style="position:absolute;inset:-10%;border-radius:50%;background:radial-gradient(circle at 50% 45%,${p.glow}50,${p.glow}00 60%)"></i>
        <img src="${esc(pic)}" style="height:100%;width:auto;position:relative;opacity:.5;mix-blend-mode:screen">${st.motion == 0 ? '' : flick()}</div></div>` : '';
    const fx = noBg ? '' : fxLayer(st, p, k);
    const title = (size, align) => `<div class="tsm-title" style="${align === 'center' ? 'margin:0 auto;' : ''}font-size:${size * k * fs}px;color:${p.text};text-shadow:${shadow};text-align:${align || 'left'};text-transform:${capsCss(data.caps)}">${titleHTML(data.title, p, k, data.glowNum)}</div>`;
    const sub = (size, align) => data.sub ? `<div class="tsm-sub" style="max-width:${(design === 'card' ? 560 : 1000) * k}px;${align === 'center' ? 'margin-left:auto;margin-right:auto;' : ''}font-size:${size * k * fs}px;color:${p.small};margin-top:${8 * k}px;text-shadow:${noBg ? shadow : 'none'};text-align:${align || 'left'}">${lines(data.sub)}</div>` : '';
    const maxW = (full ? 100 : (st.width || 70)) / 100 * W;
    let html = '';
    if (design === 'classic' || design === 'split') {
      const split = design === 'split' && pic, logoW = 150 * k * ps;
      html = `<div style="position:relative;padding-top:${data.tab ? tabH : 0}px;max-width:${maxW}px">
        ${tab(`left:${(split ? logoW : 0) + 64 * k}px;top:0`)}
        <div style="display:flex;align-items:stretch">
          ${split ? `<div class="tsm-panel" style="flex:0 0 ${logoW}px;background:${noBg ? 'transparent' : `radial-gradient(circle at 40% 35%, ${p.b}, ${p.a} 80%)`};border:${noBg ? 0 : 3 * k + 'px solid ' + p.line};display:grid;place-items:center"><img class="tsm-pic" src="${esc(pic)}" style="width:78%;height:auto"></div>` : ''}
          <div class="tsm-panel" style="flex:1;min-width:${560 * k}px;background:${panelBg};border-top:${noBg ? 0 : 2 * k + 'px solid ' + p.line};clip-path:polygon(0 0,100% 0,calc(100% - ${slant}px) 100%,0 100%);padding:${22 * k}px ${170 * k * ps}px ${28 * k}px ${64 * k}px">
            ${fx}${split ? '' : wm(`right:${-10 * k}px;top:50%;height:${290 * ps}%;transform:translateY(-47%)`, '90deg')}${title(64)}${sub(26)}</div>
        </div>
        ${rail(`position:relative;margin:${-6 * k}px ${-20 * k}px 0 ${-6 * k}px`)}</div>`;
    } else if (design === 'centre') {
      el.__side = 'center';
      html = `<div style="position:relative;padding-top:${data.tab ? tabH : 0}px;max-width:${maxW}px">
        ${tab(`left:50%;top:0;transform:translateX(-50%);clip-path:polygon(${16 * k}px 0,calc(100% - ${16 * k}px) 0,100% 100%,0 100%);padding:0 ${34 * k}px`)}
        <div class="tsm-panel" style="min-width:${700 * k}px;background:${panelBg};border-top:${noBg ? 0 : 2 * k + 'px solid ' + p.line};clip-path:polygon(${slant}px 0,calc(100% - ${slant}px) 0,100% 100%,0 100%);padding:${22 * k}px ${110 * k}px ${28 * k}px;text-align:center">
          ${fx}${wm(`left:50%;top:50%;height:${280 * ps}%;transform:translate(-50%,-47%)`)}${title(62, 'center')}${sub(25, 'center')}</div>
        ${rail(`position:relative;margin:${-6 * k}px ${-24 * k}px 0`)}</div>`;
    } else if (design === 'ribbon') {
      html = `<div style="position:relative">${rail(`position:relative;margin-bottom:${-6 * k}px;border-radius:0`)}
        <div class="tsm-panel" style="background:${panelBg};display:flex;align-items:center;gap:${36 * k}px;padding:${18 * k}px ${80 * k}px;min-height:${118 * k}px">
          ${fx}${wm(`right:${40 * k}px;top:50%;height:${300 * ps}%;transform:translateY(-47%)`, '90deg')}
          ${data.tab ? `<div style="position:relative;z-index:2;flex:0 0 auto;display:flex;align-items:center;gap:${12 * k}px;padding:${10 * k}px ${22 * k}px;background:${gold};border-radius:${6 * k}px">${pic ? `<img src="${esc(pic)}" style="height:${40 * k * ps}px">` : ''}<span style="font:900 ${18 * k}px 'Arial Black',Arial;letter-spacing:.22em;color:${tabInk};text-transform:uppercase">${esc(data.tab)}</span></div>` : ''}
          <div style="position:relative;z-index:2;min-width:0">${title(54)}${sub(24)}</div></div></div>`;
    } else if (design === 'minimal') {
      html = `<div style="position:relative;max-width:${maxW}px;padding-top:${data.tab ? tabH + 10 * k : 0}px">${tab('left:0;top:0')}
        <div class="tsm-panel" style="padding:0 ${20 * k}px ${14 * k}px 0;overflow:visible">${title(66)}${sub(27)}</div>
        ${rail(`position:relative;width:70%;height:${8 * k}px`)}</div>`;
    } else { // card
      html = `<div style="position:relative;padding-top:${data.tab ? tabH : 0}px;width:${Math.min(maxW, 640 * k)}px">${tab('left:0;top:0')}
        <div class="tsm-panel" style="background:${panelBg};border-left:${noBg ? 0 : 6 * k + 'px solid ' + p.line};border-top:${noBg ? 0 : 2 * k + 'px solid ' + p.line};padding:${26 * k}px ${34 * k}px ${30 * k}px">
          ${fx}${wm(`right:${-60 * k}px;top:50%;height:${170 * ps}%;transform:translateY(-50%)`, '90deg')}
          <div class="tsm-title" style="font-size:${50 * k * fs}px;color:${p.text};text-shadow:${shadow};white-space:normal;text-transform:${capsCss(data.caps)}">${titleHTML(data.title, p, k, data.glowNum)}</div>${sub(24)}</div>
        ${rail(`position:relative;margin:${-6 * k}px ${-10 * k}px 0`)}</div>`;
    }
    el.innerHTML = html;
    // picture effects on the logo(s)
    el.querySelectorAll('.tsm-wmf, .tsm-pic').forEach(x => { const pic = x.classList.contains('tsm-pic'); picFx(pic ? x.parentNode : { style: {} }, pic ? x : x.querySelector('img'), st, k, .9); });
    // shrink a long title so it fits
    el.querySelectorAll('.tsm-title').forEach(t => {
      if (design === 'card') return;
      const panel = t.closest('.tsm-panel'); let size = parseFloat(t.style.fontSize), guard = 40;
      const limit = (full ? W * .62 : maxW - 260 * k);
      while (t.scrollWidth > limit && size > 26 * k && guard--) { size -= 2 * k; t.style.fontSize = size + 'px'; }
      if (panel) panel.style.maxWidth = (full ? W : maxW) + 'px';
    });
    if (!el.__side) el.__side = full ? 'left' : (st.side || 'left');
    if (!full) sideOf(el, W);
  }

  /* ---------------- scrolls: Strong's words, sermon and exposition titles ----------------
     design: 'parch' (old parchment) and 'navy' (the chosen colours) open from the middle to the sides; 'down' rolls downwards.
     data: {kind:'scroll', design, word, say, num, right, text, rows:[[label, text]]}  or a sermon title {tab, title, sub, caps, glowNum}
     Words that do not fit move up slowly, wait, and come back. */
  const SERIF = "'Palatino Linotype','Book Antiqua',Palatino,'Noto Serif',Georgia,'Times New Roman',serif";
  const SCROLL_CSS = `
  .tsc{position:absolute;pointer-events:none;box-sizing:border-box}
  .tsc *{box-sizing:border-box}
  .tsc-pg{position:relative;overflow:hidden}
  .tsc-in{position:relative}
  .tsc-rod{position:absolute;z-index:3}
  .tsc-rod b{position:absolute;overflow:hidden}
  .tsc-rod b::after{content:"";position:absolute;inset:0;opacity:0}
  .tsc-h .tsc-rod b::after{background:repeating-linear-gradient(90deg,#0000 0 30%,#0005 38%,#fff5 46%,#0000 54%);background-size:60% 100%}
  .tsc-v .tsc-rod b::after{background:repeating-linear-gradient(180deg,#0000 0 30%,#0005 38%,#fff5 46%,#0000 54%);background-size:100% 60%}
  .tsc-rod i{position:absolute}
  .tsc-pgw{will-change:clip-path}
  .tsc.in .tsc-pgw{animation:var(--o) 1.7s .15s cubic-bezier(.55,.05,.2,1) both}
  .tsc.in .tsc-rod{animation:scA .35s ease both}
  .tsc.in .tsc-mv{animation:scA .3s ease both,var(--m) 1.7s .15s cubic-bezier(.55,.05,.2,1) both}
  .tsc.in .tsc-rod b::after{animation:scSpin 1.7s .15s cubic-bezier(.55,.05,.2,1) both}
  .tsc.in .tsc-in>*{animation:scInk .9s 1.05s ease both}
  .tsc.out .tsc-pgw{animation:var(--o) .85s cubic-bezier(.8,0,.45,.95) reverse both}
  .tsc.out .tsc-mv{animation:var(--m) .85s cubic-bezier(.8,0,.45,.95) reverse both}
  .tsc.out{animation:scA .3s .75s ease reverse both}
  .tsc-run{animation:scRun linear infinite alternate}
  @keyframes scA{from{opacity:0}to{opacity:1}}
  @keyframes scInk{from{opacity:0;filter:blur(3px)}to{opacity:1;filter:none}}
  @keyframes scOH{from{clip-path:inset(-20% 50% -20% 50%)}to{clip-path:inset(-20% 0 -20% 0)}}
  @keyframes scOV{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0 0 0 0)}}
  @keyframes scML{from{left:var(--d)}to{left:0}}
  @keyframes scMR{from{right:var(--d)}to{right:0}}
  @keyframes scMV{from{bottom:var(--d)}to{bottom:0}}
  @keyframes scSpin{0%{opacity:.9;background-position:0 0}85%{opacity:.9}100%{opacity:0;background-position:var(--s)}}
  @keyframes scRun{0%,14%{transform:none}86%,100%{transform:translateY(var(--r))}}`;
  const SC_OLD = { ink: '#2b1a0b', hot: '#7a2e12', rod: '#8d6a3a,#f4e3ba 28%,#dfc48c 56%,#866130', cap: '#2d1608,#96602c 38%,#3a1d0b' };
  function renderScroll(root, data, st) {
    const doc = root.ownerDocument;
    if (!doc.getElementById('tsc-css')) { const c = doc.createElement('style'); c.id = 'tsc-css'; c.textContent = SCROLL_CSS; doc.head.appendChild(c); }
    const was = root.querySelector('.tsc:not(.out)');
    if (!data) { if (was) { was.classList.remove('in'); was.classList.add('out'); setTimeout(() => was.remove(), 1060); } return; }
    const W = root.clientWidth || 1920, H = root.clientHeight || W * 9 / 16, k = W / 1920, fs = (st.textSize || 38) / 38;
    const design = ['parch', 'navy', 'down'].includes(data.design) ? data.design : 'parch', vert = design === 'down', dark = design === 'navy';
    const p = (data.title == null ? 0 : PALETTES[st.palette]) || PALETTES.navygold; // Strong's keeps navy and gold; titles follow Look > Sermon
    const c = dark ? { ink: p.text, hot: p.line, rod: `${p.a},${p.b} 32%,${p.a}`, cap: `#7a5212,${p.ring} 38%,#8a5e18` } : SC_OLD;
    const still = was && was.dataset.d === design; root.querySelectorAll('.tsc').forEach(x => x.remove());
    const el = doc.createElement('div'); el.className = `tsc ${vert ? 'tsc-v' : 'tsc-h'}${still ? '' : ' in'}`; el.dataset.d = design; root.appendChild(el);
    el.style.setProperty('--o', vert ? 'scOV' : 'scOH'); el.style.fontFamily = SERIF; el.style.color = c.ink;
    el.style.filter = `drop-shadow(0 ${10 * k}px ${16 * k}px #0008)`;
    const title = data.title != null, R = (vert ? 42 : 54) * k, capL = 26 * k, padX = (vert ? 60 : 74) * k, padY = (vert ? 34 : 24) * k;
    const body = title
      ? `<div class="tsc-in" style="text-align:center">${data.tab ? `<div style="font:700 ${25 * k}px ${SERIF};letter-spacing:.2em;color:${c.hot};text-transform:uppercase;margin-bottom:${4 * k}px">${esc(data.tab)}</div>` : ''}
          <div class="tsc-t" style="font-weight:700;font-size:${86 * k * fs}px;line-height:1.08;white-space:nowrap;text-transform:${capsCss(data.caps)}">${titleHTML(data.title, Object.assign({}, p, { line: c.hot, glow: dark ? p.glow : '#d9a44155' }), k, dark ? data.glowNum : false)}</div>
          ${data.sub ? `<div style="font-size:${36 * k * fs}px;line-height:1.25;margin-top:${6 * k}px;opacity:.9">${lines(data.sub)}</div>` : ''}</div>`
      : `<div class="tsc-in"><div style="display:flex;align-items:baseline;gap:${18 * k}px;line-height:1.1"><b style="font-size:${58 * k * fs}px;color:${c.hot}">${esc(data.word)}</b><span style="font-size:${32 * k * fs}px">${esc([data.say, data.num].filter(Boolean).join(', '))}</span>
          <span style="margin-left:auto;font-size:${27 * k * fs}px;font-weight:700;color:${dark ? c.hot : c.ink}">${esc(data.right || '')}</span></div>
          <div style="font-size:${34 * k * fs}px;line-height:1.3;margin-top:${8 * k}px">${lines(data.text)}</div>
          ${(data.rows || []).map(([a, b]) => `<div style="font-size:${31 * k * fs}px;line-height:1.3;margin-top:${8 * k}px">${a ? `<b style="color:${c.hot}">${esc(a)}:</b> ` : ''}${esc(b)}</div>`).join('')}</div>`;
    const paper = dark ? `background:linear-gradient(90deg,${p.a},${p.b} 16%,${p.b} 84%,${p.a});box-shadow:inset 0 ${3 * k}px ${p.line},inset 0 -${3 * k}px ${p.line}` : `background:url(scroll-paper.jpg) center/100% 100% #e3c48d`;
    // one roller: the turned paper, with a wooden (or gold) knob at each end
    const rod = mv => vert
      ? `<div class="tsc-rod${mv ? ' tsc-mv' : ''}" style="left:${-26 * k}px;right:${-26 * k}px;height:${R}px;${mv ? 'bottom:0' : 'top:0'}"><i style="left:${-capL}px;width:${capL + 6 * k}px;top:22%;bottom:22%;border-radius:${9 * k}px 0 0 ${9 * k}px;background:linear-gradient(180deg,${c.cap})"></i><i style="right:${-capL}px;width:${capL + 6 * k}px;top:22%;bottom:22%;border-radius:0 ${9 * k}px ${9 * k}px 0;background:linear-gradient(180deg,${c.cap})"></i><b style="inset:0;border-radius:${10 * k}px;background:linear-gradient(180deg,${c.rod});--s:0 ${600 * k}px"></b></div>`
      : `<div class="tsc-rod tsc-mv" style="width:${R}px;top:${-14 * k}px;bottom:${-14 * k}px;${mv ? 'right:0' : 'left:0'}"><i style="top:${-capL}px;height:${capL + 6 * k}px;left:24%;right:24%;border-radius:${10 * k}px ${10 * k}px 0 0;background:linear-gradient(90deg,${c.cap})"></i><i style="bottom:${-capL}px;height:${capL + 6 * k}px;left:24%;right:24%;border-radius:0 0 ${10 * k}px ${10 * k}px;background:linear-gradient(90deg,${c.cap})"></i><b style="inset:0;border-radius:${9 * k}px;background:linear-gradient(90deg,${c.rod});${dark ? `box-shadow:inset 0 ${3 * k}px ${p.line},inset 0 -${3 * k}px ${p.line};` : ''}--s:${(mv ? 1 : -1) * 1100 * k}px 0"></b></div>`;
    el.innerHTML = `<div class="tsc-pgw" style="${vert ? `padding:${R / 2}px 0` : `padding:0 ${R / 2}px`}"><div class="tsc-pg" style="${paper};padding:${padY}px ${padX}px">${body}</div></div>${rod(false)}${rod(true)}`;
    const pg = el.querySelector('.tsc-pg'), inn = el.querySelector('.tsc-in');
    // width: a title is as wide as its words; a word study uses most of the screen
    const maxW = data.full ? .9 * W : (title ? Math.max(60, Math.min(92, (st.width || 70) + 18)) : vert ? 80 : 90) / 100 * W;
    el.style.width = maxW + 'px';
    if (title) {
      const t = el.querySelector('.tsc-t'); let z = parseFloat(t.style.fontSize), n = 60; const side = vert ? 0 : R, room = maxW - side - 2 * padX;
      while (t.scrollWidth > room + 1 && z > 28 * k && n--) { z *= .96; t.style.fontSize = z + 'px'; }
      if (t.scrollWidth > room + 1 || z < 60 * k * fs) { t.style.fontSize = 64 * k * fs + 'px'; t.style.whiteSpace = 'normal'; t.style.textWrap = 'balance'; } // a long title: two bigger lines
      else { inn.style.width = 'max-content'; const w = Math.min(maxW, Math.max(900 * k, inn.offsetWidth + side + 2 * padX)); inn.style.width = ''; el.style.width = w + 'px'; }
    }
    el.style.left = (W - el.offsetWidth) / 2 + 'px';
    // height: longer words are kept in a window and move up slowly
    const cap = data.full ? Math.min(H * .8, 860 * k) : (title ? 420 : vert ? 330 : 280) * k, full = inn.offsetHeight + 2 * padY;
    if (full > cap + 4) {
      pg.style.height = cap + 'px'; const far = full - cap;
      inn.classList.add('tsc-run'); inn.style.setProperty('--r', -far + 'px'); inn.style.animationDuration = Math.max(9, far / (30 * k) / .72) + 's'; inn.style.animationDelay = '2.4s';
      const m = `linear-gradient(180deg,#0000 0,#000 ${padY}px,#000 calc(100% - ${padY}px),#0000 100%)`, box = doc.createElement('div'); box.style.cssText = `position:absolute;inset:0;padding:${padY}px ${padX}px;-webkit-mask-image:${m};mask-image:${m}`; pg.appendChild(box); box.appendChild(inn);
    }
    if (data.full) { el.style.top = (H - el.offsetHeight) / 2 + 'px'; el.style.boxShadow = '0 0 0 9999px #000a'; }
    else { place(el, root, st, k); } if (data.full) { /* centred above */ } else if (st.position === 'top') el.style.top = Math.max((st.offsetY || 6) / 100 * H, 46 * k) + 'px'; else if (st.position !== 'center') el.style.bottom = Math.max((st.offsetY != null ? st.offsetY : 8) / 100 * H, 46 * k) + 'px';
    const w = el.offsetWidth, h = el.offsetHeight;
    el.querySelectorAll('.tsc-mv').forEach((x, i) => { x.style.setProperty('--m', vert ? 'scMV' : i ? 'scMR' : 'scML'); x.style.setProperty('--d', (vert ? h - R : (w - R) / 2) + 'px'); });
  }

  /* ---------------- lyrics: their own music backgrounds ---------------- */
  const LYR_CSS = `
  .tly{position:absolute;left:50%;transform:translateX(-50%);pointer-events:none;text-align:center;opacity:0;transition:opacity .5s ease,transform .5s ease}
  .tly.in{opacity:1}
  .tly.out{opacity:0}
  .tly-bg{position:absolute;inset:0;overflow:hidden}
  .tly-body{position:relative;z-index:2}
  .tly-t{font-weight:600;line-height:1.28;white-space:pre-wrap;overflow-wrap:anywhere}
  .tly-h{font-weight:700;letter-spacing:.14em;text-transform:uppercase;opacity:.9}
  .tly-beam{position:absolute;top:-60%;width:28%;height:220%;transform-origin:50% 0;filter:blur(6px);animation:lyBeam 7s ease-in-out infinite alternate}
  .tly-dot{position:absolute;border-radius:50%;animation:lyDrift linear infinite}
  .tly-bok{position:absolute;border-radius:50%;filter:blur(2px);animation:lyBok ease-in-out infinite alternate}
  .tly-wave{position:absolute;left:-50%;width:200%;animation:lyWave linear infinite}
  .tly-eq{position:absolute;bottom:18%;display:flex;align-items:flex-end;gap:4px;height:64%}
  .tly-eq i{display:block;width:6px;border-radius:3px;animation:lyEq ease-in-out infinite alternate}
  @keyframes lyBeam{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}
  @keyframes lyDrift{from{transform:translate(0,0)}to{transform:translate(var(--dx),-120px);opacity:0}}
  @keyframes lyBok{from{transform:translate(0,0) scale(1)}to{transform:translate(var(--dx),var(--dy)) scale(1.25)}}
  @keyframes lyWave{from{transform:translateX(0)}to{transform:translateX(25%)}}
  @keyframes lyEq{from{height:18%}to{height:100%}}`;
  function ensureLyrCSS(doc) { if (doc.getElementById('tly-css')) return; const s = doc.createElement('style'); s.id = 'tly-css'; s.textContent = LYR_CSS; doc.head.appendChild(s); }
  const LYR_BGS = { stage: 'Stage lights', waves: 'Sound waves', bokeh: 'Soft lights', equalizer: 'Music bars', glow: 'Worship glow', glass: 'Frosted glass', none: 'No background' };
  function renderLyrics(root, data, st) {
    const doc = root.ownerDocument; ensureLyrCSS(doc);
    const p = PALETTES[st.palette] || PALETTES.navy, W = root.clientWidth || 1920, H = root.clientHeight || 1080, k = W / 1920;
    let el = root.querySelector('.tly');
    if (!data) { if (el && !el.classList.contains('out')) { el.classList.remove('in'); el.classList.add('out'); const e2 = el; setTimeout(() => e2.remove(), 520); } return; }
    if (el) el.remove();
    el = doc.createElement('div'); el.className = 'tly'; root.appendChild(el);
    const kind = st.lyrBg || 'stage', m = [0, .6, 1, 1.5][st.motion == null ? 2 : st.motion] || 1;
    const w = (st.width || 84) / 100 * W, side = st.side || 'center';
    Object.assign(el.style, { width: w + 'px', padding: `${26 * k}px ${60 * k}px ${30 * k}px` });
    if (side === 'left') Object.assign(el.style, { left: 4 / 100 * W + 'px', transform: 'none' });
    else if (side === 'right') Object.assign(el.style, { left: (W * .96 - w) + 'px', transform: 'none' });
    if (st.position === 'top') el.style.top = (st.offsetY || 6) / 100 * H + 'px';
    else if (st.position === 'center') { el.style.top = '50%'; el.style.transform = (side === 'center' ? 'translateX(-50%) ' : '') + 'translateY(-50%)'; }
    else el.style.bottom = (st.offsetY != null ? st.offsetY : 6) / 100 * H + 'px';
    const R = (() => { let x = 7; return () => (x = (x * 9301 + 49297) % 233280) / 233280; })();
    let bg = '', box = '';
    const fadeSides = `linear-gradient(90deg, ${p.a}00 0%, ${p.a}e6 14%, ${p.b}d9 50%, ${p.a}e6 86%, ${p.a}00 100%)`;
    if (kind === 'stage') {
      box = `background:${fadeSides}`;
      for (let i = 0; i < 4; i++) bg += `<i class="tly-beam" style="left:${8 + i * 24}%;background:linear-gradient(${p.glow}55, ${p.glow}00 70%);animation-duration:${(6 + i * 1.7) / m}s;animation-delay:${-i * 1.3}s"></i>`;
      for (let i = 0; i < 14; i++) { const sz = (2 + R() * 4) * k; bg += `<i class="tly-dot" style="left:${R() * 100}%;top:${60 + R() * 40}%;width:${sz}px;height:${sz}px;background:${p.glow};box-shadow:0 0 ${sz * 3}px ${p.glow};--dx:${(R() - .5) * 60 * k}px;animation-duration:${(4 + R() * 5) / m}s;animation-delay:${-R() * 6}s"></i>`; }
      bg += `<i style="position:absolute;left:10%;right:10%;bottom:0;height:${3 * k}px;background:linear-gradient(90deg,${p.line}00,${p.line},${p.line}00)"></i>`;
    } else if (kind === 'waves') {
      box = `background:${fadeSides}`;
      [[p.line, .9, 0, 9], [p.glow, .6, 6, 13], [p.ring, .45, 12, 17]].forEach(([c, o, y, d], i) => {
        bg += `<svg class="tly-wave" viewBox="0 0 400 40" preserveAspectRatio="none" style="bottom:${(y - 16) * k}px;height:${30 * k}px;opacity:${o};animation-duration:${d / m}s"><path d="M0 20 Q25 ${4 + i * 3} 50 20 T100 20 T150 20 T200 20 T250 20 T300 20 T350 20 T400 20" fill="none" stroke="${c}" stroke-width="2"/></svg>`;
        bg += `<svg class="tly-wave" viewBox="0 0 400 40" preserveAspectRatio="none" style="top:${(i * 6 - 14) * k}px;height:${24 * k}px;opacity:${o * .6};animation-duration:${(d + 4) / m}s;animation-direction:reverse"><path d="M0 20 Q25 ${36 - i * 3} 50 20 T100 20 T150 20 T200 20 T250 20 T300 20 T350 20 T400 20" fill="none" stroke="${c}" stroke-width="2"/></svg>`;
      });
    } else if (kind === 'bokeh') {
      box = `background:linear-gradient(90deg, ${p.a}00, ${p.a}c8 15%, ${p.a}c8 85%, ${p.a}00);border-radius:${18 * k}px`;
      for (let i = 0; i < 12; i++) { const sz = (30 + R() * 70) * k, c = [p.glow, p.line, p.ring, p.b][i % 4]; bg += `<i class="tly-bok" style="left:${R() * 95}%;top:${R() * 80 - 10}%;width:${sz}px;height:${sz}px;background:radial-gradient(circle,${c}66,${c}00 70%);--dx:${(R() - .5) * 80 * k}px;--dy:${(R() - .5) * 30 * k}px;animation-duration:${(5 + R() * 5) / m}s;animation-delay:${-R() * 5}s"></i>`; }
    } else if (kind === 'equalizer') {
      box = `background:${fadeSides}`;
      [['left', 6], ['right', 6]].forEach(([sd]) => { let bars = ''; for (let i = 0; i < 7; i++) bars += `<i style="background:linear-gradient(${p.line},${p.glow});width:${6 * k}px;animation-duration:${(.45 + R() * .6) / m}s;animation-delay:${-R()}s"></i>`; bg += `<div class="tly-eq" style="${sd}:${4}%;gap:${4 * k}px">${bars}</div>`; });
    } else if (kind === 'glow') {
      box = `background:radial-gradient(ellipse at 50% 55%, ${p.a}d9 0%, ${p.a}8c 45%, ${p.a}00 72%)`;
      bg += `<i style="position:absolute;left:30%;right:30%;top:40%;bottom:10%;border-radius:50%;background:radial-gradient(${p.glow}33,${p.glow}00 70%);animation:lyBok ${6 / m}s ease-in-out infinite alternate;--dx:0px;--dy:-6px"></i>`;
    } else if (kind === 'glass') {
      box = `background:linear-gradient(180deg, #ffffff1f, #ffffff0a), ${p.a}99;border-radius:${22 * k}px;border-top:${2 * k}px solid ${p.line};border-bottom:${2 * k}px solid ${p.line};backdrop-filter:blur(${10 * k}px);box-shadow:0 ${10 * k}px ${40 * k}px #0006`;
    }
    const dark = lum(p.text) < .5 && kind !== 'none';
    const shadow = kind === 'none' ? `0 ${2 * k}px ${4 * k}px #000, 0 0 ${16 * k}px #000e` : kind === 'glow' ? `0 0 ${18 * k}px ${p.glow}88, 0 ${2 * k}px ${6 * k}px #000a` : dark ? 'none' : `0 ${2 * k}px ${8 * k}px #0008`;
    const tc = kind === 'none' ? '#ffffff' : p.text, al = st.align === 'left' ? 'left' : 'center';
    el.innerHTML = `<div class="tly-bg" style="${box}">${bg}</div><div class="tly-body" style="text-align:${al}">` +
      (data.ref ? `<div class="tly-h" style="font-size:${20 * k}px;color:${kind === 'none' ? '#fff' : p.small};margin-bottom:${8 * k}px;text-shadow:${shadow}">♪ ${esc(data.ref)}</div>` : '') +
      `<div class="tly-t" style="color:${tc};text-shadow:${shadow};font-family:${st.font || "'Segoe UI', Arial, sans-serif"}"></div></div>`;
    const tx = el.querySelector('.tly-t'); tx.textContent = data.text || '';
    let size = (st.textSize || 44) * k * 1.1; tx.style.fontSize = size + 'px';
    const maxL = st.maxLines || 3; let guard = 50;
    while (tx.scrollHeight > size * 1.28 * maxL + 2 && size > 22 * k && guard--) { size -= 1.5 * k; tx.style.fontSize = size + 'px'; }
    requestAnimationFrame(() => el.classList.add('in'));
  }

  /* ---------------- the live screen made from a picture (shown full screen before or during a service) ----------------
     data: {kind:'screen', pic (picture), cut (true = background already removed), brand, big, script, withLbl, name, day, date, timeLbl, time, place, live} */
  const SCR_CSS = `
  .tscr{position:absolute;inset:0;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#fff;background:#1a0f0b}
  .tscr.in{animation:scrIn .9s ease both}.tscr.out{animation:scrOut .7s ease both}
  @keyframes scrIn{from{opacity:0}to{opacity:1}}@keyframes scrOut{to{opacity:0}}
  .tscr-bg{position:absolute;inset:-6%;background-size:cover;background-position:center;filter:blur(28px) saturate(1.15) brightness(.78);animation:scrZoom 26s ease-in-out infinite alternate}
  @keyframes scrZoom{from{transform:scale(1.08)}to{transform:scale(1.2) translate(-1.5%,-1%)}}
  .tscr-shade{position:absolute;inset:0;background:radial-gradient(ellipse at 72% 40%,#0000 25%,#000a 100%),linear-gradient(90deg,#140905d9 0,#14090566 46%,#0000 72%)}
  .tscr-dot{position:absolute;border-radius:50%;background:radial-gradient(circle,#ffe7a8,#ffd27a88 45%,#ffd27a00 70%);animation:scrFloat linear infinite}
  @keyframes scrFloat{0%{transform:translateY(0);opacity:0}15%{opacity:.85}85%{opacity:.7}100%{transform:translateY(-140px);opacity:0}}
  .tscr .tscr-ri{opacity:0;animation:scrRise .9s cubic-bezier(.2,.9,.3,1) both}
  @keyframes scrRise{from{opacity:0;transform:translateY(34px)}to{opacity:1;transform:none}}
  .tscr .tscr-sl{opacity:0;animation:scrSlide 1.1s cubic-bezier(.2,.9,.3,1) both}
  @keyframes scrSlide{from{opacity:0;transform:translateX(70px)}to{opacity:1;transform:none}}
  .tscr-pic{position:absolute;animation-delay:.5s}
  .tscr-pic.cut img{height:100%;width:auto;filter:drop-shadow(0 30px 50px #000a)}
  .tscr-pic.frame{border-radius:28px;overflow:hidden;box-shadow:0 30px 80px #000c,0 0 0 3px #f3d89155}
  .tscr-pic.frame img{width:100%;height:100%;object-fit:cover;animation:scrZoom 30s ease-in-out infinite alternate}
  .tscr-float{animation:scrBob 7s ease-in-out infinite}@keyframes scrBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
  .tscr-big,.tscr-script{width:max-content}
  .tscr-big{font-family:Impact,'Arial Black','Haettenschweiler',Arial,sans-serif;font-weight:900;line-height:.9;letter-spacing:-.01em;background:linear-gradient(180deg,#fff7de 0%,#f1cf7c 45%,#c4902e 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 14px #0008);white-space:nowrap}
  .tscr-script{font-family:'Brush Script MT','Segoe Script','Lucida Handwriting',Georgia,serif;font-style:italic;color:#fff;text-shadow:0 4px 14px #000a;white-space:nowrap}
  .tscr-box{border:2px solid #f3d89199;border-radius:16px;background:#2a160dcc;display:inline-flex;flex-direction:column;justify-content:center}
  .tscr-live{position:absolute;display:flex;align-items:center;background:#d7192b;font-weight:900;border-radius:12px}
  .tscr-live i{border-radius:50%;background:#fff;animation:scrBlink 1.4s ease-in-out infinite}@keyframes scrBlink{50%{opacity:.25}}
  `;
  function renderScreen(root, data) {
    const doc = root.ownerDocument;
    if (!doc.getElementById('tscr-css')) { const c = doc.createElement('style'); c.id = 'tscr-css'; c.textContent = SCR_CSS; doc.head.appendChild(c); }
    let el = root.querySelector('.tscr');
    if (!data) { if (el && !el.classList.contains('out')) { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 700); } return; }
    const W = root.clientWidth || 1920, H = root.clientHeight || W * 9 / 16, k = Math.min(W / 1920, H / 1080);
    const fresh = !el; if (el) el.remove();
    el = doc.createElement('div'); el.className = 'tscr' + (fresh ? ' in' : ''); root.appendChild(el);
    const pic = data.pic || '', x0 = 120 * k, d = (s) => `animation-delay:${s}s`;
    let dots = ''; for (let i = 0; i < 22; i++) { const z = (6 + Math.random() * 16) * k;
      dots += `<i class="tscr-dot" style="left:${Math.random() * 100}%;top:${20 + Math.random() * 80}%;width:${z}px;height:${z}px;animation-duration:${9 + Math.random() * 10}s;animation-delay:${-Math.random() * 15}s"></i>`; }
    const big = String(data.big || ''), bigSize = Math.min(210, 1250 / Math.max(3, big.length * .62)) * k;
    const picHtml = !pic ? '' : data.cut
      ? `<div class="tscr-pic cut tscr-sl" style="right:${150 * k}px;bottom:0;height:${H * .86}px;${d(.45)}"><div class="tscr-float" style="height:100%"><img src="${esc(pic)}" alt=""></div></div>`
      : `<div class="tscr-pic tscr-sl" style="right:${120 * k}px;top:${170 * k}px;width:${640 * k}px;height:${760 * k}px;${d(.45)}"><div class="tscr-pic frame tscr-float" style="position:relative;width:100%;height:100%"><img src="${esc(pic)}" alt=""></div></div>`;
    el.innerHTML = `<div class="tscr-bg" style="background-image:${pic ? `url('${esc(data.bg || pic)}')` : 'radial-gradient(circle at 60% 40%,#6b4a2e,#1a0f0b)'}"></div><div class="tscr-shade"></div>${dots}${picHtml}
      <div class="tscr-ri" style="position:absolute;left:${x0}px;top:${80 * k}px;display:flex;align-items:center;gap:${16 * k}px;font:800 ${34 * k}px Arial;${d(.2)}"><img src="${esc(data.logo || 'tpn-logo.png')}" style="height:${62 * k}px" alt="">${esc(data.brand || '')}</div>
      ${data.live !== false ? `<div class="tscr-live tscr-ri" style="right:${120 * k}px;top:${80 * k}px;font-size:${28 * k}px;padding:${12 * k}px ${30 * k}px;gap:${14 * k}px;${d(.3)}"><i style="width:${18 * k}px;height:${18 * k}px"></i>LIVE</div>` : ''}
      <div style="position:absolute;left:${x0 - 5 * k}px;top:${190 * k}px">
        <div class="tscr-big tscr-ri" style="font-size:${bigSize}px;${d(.55)}">${esc(big)}</div>
        ${data.script ? `<div class="tscr-script tscr-ri" style="font-size:${118 * k}px;margin:${-40 * k}px 0 0 ${Math.min(360, big.length * 46) * k}px;${d(.85)}">${esc(data.script)}</div>` : ''}
      </div>
      <div class="tscr-ri" style="position:absolute;left:${x0}px;top:${560 * k}px;${d(1.1)}">${data.withLbl ? `<div style="font:800 ${22 * k}px Arial;letter-spacing:.3em;color:#f3d891">${esc(data.withLbl)}</div>` : ''}<div style="font:900 ${52 * k}px Arial;margin-top:${4 * k}px;text-shadow:0 3px 10px #0008;white-space:nowrap">${esc(data.name || '')}</div></div>
      <div style="position:absolute;left:${x0}px;top:${690 * k}px;display:flex;gap:${26 * k}px">
        ${data.date ? `<div class="tscr-box tscr-ri" style="padding:${14 * k}px ${26 * k}px;${d(1.35)}"><small style="font:800 ${18 * k}px Arial;letter-spacing:.1em;color:#f3d891">${esc(data.day || '')}</small><b style="font:900 ${32 * k}px Arial">${esc(data.date)}</b></div>` : ''}
        ${data.time ? `<div class="tscr-box tscr-ri" style="padding:${14 * k}px ${26 * k}px;${d(1.5)}"><small style="font:800 ${18 * k}px Arial;letter-spacing:.1em;color:#f3d891">${esc(data.timeLbl || 'TIME')}</small><b style="font:900 ${32 * k}px Arial">${esc(data.time)}</b></div>` : ''}
      </div>
      ${data.place ? `<div class="tscr-ri tscr-place" style="position:absolute;left:${x0}px;top:${830 * k}px;background:linear-gradient(#f6dd9b,#d2a647);color:#2a1a05;font:900 ${28 * k}px Arial;padding:${18 * k}px ${34 * k}px;border-radius:${16 * k}px;max-width:${900 * k}px;${d(1.7)}">${esc(data.place)}</div>` : ''}`;
    // long words: shrink them so they never run into the picture
    const room = (pic ? W * .55 : W * .86) - x0;
    const fit = (sel, min) => { const t = el.querySelector(sel); if (!t) return; const r = room - (parseFloat(t.style.marginLeft) || 0); let z = parseFloat(t.style.fontSize || getComputedStyle(t).fontSize), g = 60; while (t.scrollWidth > r && z > min && g--) { z *= .95; t.style.fontSize = z + 'px'; } };
    fit('.tscr-big', 60 * k); fit('.tscr-script', 40 * k);
    el.querySelectorAll('.tscr-ri > div:last-child').forEach(t => { if (t.scrollWidth > room) { let z = parseFloat(getComputedStyle(t).fontSize), g = 40; while (t.scrollWidth > room && g--) { z *= .95; t.style.fontSize = z + 'px'; } } });
  }
  g.CWTPN = { renderScreen, renderLyrics, LYR_BGS, wordmark, splitName, picFx, sideOf, render, renderSocial, renderSermon, renderScroll, PALETTES, PLATFORMS };
})(window);
