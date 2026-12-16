/* TPN Media Studio: the designer. Designing is a conversation, like working with a designer in a chat:
   say what you need and add photos, a finished design comes back, then ask for changes in plain words.
   Before a design is shown, the app measures it for problems and the designer looks at the finished picture and fixes them.
   The design is HTML and CSS, drawn in a closed frame and saved as a picture with modern-screenshot (MIT). */
(function (g) {
  'use strict';
  const { $, $$, esc, icon, toast, sheet, shrink, saveBlob } = g.U;
  const SIZES = { post: [1080, 1350, 'Post 4:5'], square: [1080, 1080, 'Square'], story: [1080, 1920, 'Status / Story'], wide: [1920, 1080, 'Screen 16:9'] };
  const FONTS = ['Anton', 'Bebas Neue', 'Oswald', 'League Gothic', 'Archivo Black', 'Playfair Display', 'Cormorant Garamond', 'DM Serif Display', 'Cinzel', 'Great Vibes', 'Montserrat', 'Poppins', 'Inter', 'Space Grotesk'];
  const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Anton&family=Bebas+Neue&family=Oswald:wght@400;500;600;700&family=League+Gothic&family=Archivo+Black&family=Playfair+Display:ital,wght@0,400;0,600;0,700;0,900;1,400;1,600&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=DM+Serif+Display:ital@0;1&family=Cinzel:wght@500;700;900&family=Great+Vibes&family=Montserrat:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,500&family=Poppins:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;700&display=swap';
  const LOOKS = {
    countdown: 'A countdown post: a huge number of days left with a photo showing through inside the number, "days to go", progress dots, the service details in a band at the bottom, the minister cut out standing at the side.',
    behind: 'Huge tall condensed title letters filling the page, with the person cut out and standing in front of the letters, on a soft blurred warm background, small details in the corners.',
    editorial: 'Calm editorial look: warm off-white paper, large italic serif headline, generous space, a framed photo, small spaced capitals for details.',
    bold: 'Bold modern poster with strong colour blocks, big type and the person cut out and overlapping the blocks.',
    night: 'Dark night background with soft glowing light, gold accents and a cut-out person lit from behind.'
  };
  const CHIPS = [['Bigger title', 'Make the main title bigger and stronger.'], ['Brighter', 'Make it brighter and lighter overall, keeping it classy.'], ['Darker', 'Make it darker and richer, keeping everything readable.'], ['Story size', '#story'], ['Countdown', 'Turn it into a countdown post. ' + LOOKS.countdown], ['Another look', '#again']];
  const S = { p: null, busy: '', html: '', editing: false, ready: false, cb: {}, pend: [], frame: null };
  g.DS = S;
  const sz = () => SIZES[S.p.size] || SIZES.post;
  const wide = () => matchMedia('(min-width:900px)').matches;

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
      'function txt(x){return [].some.call(x.childNodes,function(n){return n.nodeType===3&&n.textContent.trim()})}' +
      'function words(x){var t=x.textContent.replace(/\\s+/g," ").trim();return t.length>40?t.slice(0,40)+"…":t}' +
      // measures the design for problems a reader would notice
      'function check(){var el=d(),out=[];if(!el)return ["The design is empty."];var tf=el.style.transform,ml=el.style.marginLeft;el.style.transform="none";el.style.marginLeft="0";var b=el.getBoundingClientRect(),T=[];' +
      'el.querySelectorAll("*").forEach(function(x){if(!txt(x))return;var cs=getComputedStyle(x);if(cs.display==="none"||cs.visibility==="hidden"||+cs.opacity===0)return;var rg=document.createRange();rg.selectNodeContents(x);var r=rg.getBoundingClientRect();if(!r.width||!r.height)return;T.push([x,r]);' +
      'if(r.left<b.left-2||r.right>b.right+2||r.top<b.top-2||r.bottom>b.bottom+2)out.push("The words \\""+words(x)+"\\" go past the edge of the design.");' +
      'if(x!==el&&(x.scrollWidth>x.clientWidth+3||x.scrollHeight>x.clientHeight+3)&&/hidden|clip/.test(cs.overflow+cs.overflowX+cs.overflowY))out.push("The words \\""+words(x)+"\\" are cut off inside their box.");' +
      'var fs=parseFloat(cs.fontSize);if(fs<22)out.push("The words \\""+words(x)+"\\" are too small to read on a phone ("+Math.round(fs)+"px; use 24px or more).")});' +
      'for(var i=0;i<T.length;i++)for(var j=i+1;j<T.length;j++){var a=T[i],c=T[j];if(a[0].contains(c[0])||c[0].contains(a[0]))continue;var w=Math.min(a[1].right,c[1].right)-Math.max(a[1].left,c[1].left),h=Math.min(a[1].bottom,c[1].bottom)-Math.max(a[1].top,c[1].top);if(w>0&&h>0&&w*h>0.15*Math.min(a[1].width*a[1].height,c[1].width*c[1].height))out.push("The words \\""+words(a[0])+"\\" and \\""+words(c[0])+"\\" sit on top of each other.")}' +
      '[].forEach.call(document.images,function(im){if(im.complete&&!im.naturalWidth)out.push("A photo did not load: "+im.getAttribute("src"))});' +
      'el.style.transform=tf;el.style.marginLeft=ml;return out.filter(function(v,k,a){return a.indexOf(v)===k}).slice(0,12)}' +
      'addEventListener("message",async function(e){var m=e.data||{};' +
      'if(m.t==="shot"){var el=d(),tf=el.style.transform,ml=el.style.marginLeft;try{el.style.transform="none";el.style.marginLeft="0";await document.fonts.ready;await waitImgs();' +
      'var o={width:W,height:H,scale:m.scale||1,backgroundColor:null,fetch:{requestInit:{mode:"cors",cache:"force-cache"}}};' +
      'var u=m.jpeg?await modernScreenshot.domToJpeg(el,Object.assign(o,{quality:m.q||0.92,backgroundColor:"#ffffff"})):await modernScreenshot.domToPng(el,o);' +
      'parent.postMessage({t:"shot",id:m.id,url:u},"*")}catch(err){parent.postMessage({t:"shot",id:m.id,err:String(err)},"*")}finally{el.style.transform=tf;el.style.marginLeft=ml;fit()}}' +
      'if(m.t==="check"){await document.fonts.ready;await waitImgs();parent.postMessage({t:"check",id:m.id,list:check()},"*")}' +
      'if(m.t==="edit"){var on=!!m.on;d().querySelectorAll("*").forEach(function(x){if(txt(x)){if(on)x.setAttribute("contenteditable","true");else x.removeAttribute("contenteditable")}})}' +
      'if(m.t==="get"){parent.postMessage({t:"html",id:m.id,html:clean()},"*")}});' +
      'document.addEventListener("input",function(){clearTimeout(window.__t);window.__t=setTimeout(function(){parent.postMessage({t:"html",html:clean(),typed:true},"*")},600)});' +
      'document.fonts.ready.then(function(){parent.postMessage({t:"ready"},"*")})})()<\/script></body></html>';
  }
  addEventListener('message', e => {
    const f = S.frame; if (!f || e.source !== f.contentWindow) return; const m = e.data || {};
    if (m.t === 'ready') { S.ready = true; (S.onReady || []).splice(0).forEach(fn => fn()); }
    if (m.t === 'html' && m.typed) { S.html = m.html; saveSoon(); }
    if (m.id && S.cb[m.id]) { S.cb[m.id](m); delete S.cb[m.id]; }
  });
  const ready = () => S.ready ? Promise.resolve() : new Promise(r => { (S.onReady = S.onReady || []).push(r); setTimeout(r, 8000); });
  async function ask(msg, ms = 60000) {
    await ready();
    return new Promise((res, rej) => { const id = Math.random().toString(36).slice(2); S.cb[id] = res; const f = S.frame; if (!f || !f.contentWindow) return rej(new Error('closed')); f.contentWindow.postMessage(Object.assign({ id }, msg), '*'); setTimeout(() => { if (S.cb[id]) { delete S.cb[id]; rej(new Error('Saving the picture took too long. Try again.')); } }, ms); });
  }
  async function shot(o = {}) { const r = await ask(Object.assign({ t: 'shot' }, o)); if (r.err) throw new Error('Could not save the picture.'); return r.url; }
  function show() { const f = S.frame; if (!f) return; S.ready = false; f.srcdoc = srcdoc(S.html || '<div id="d"></div>'); if (S.editing) S.editing = false; }

  // only design markup goes in: no scripts, no outside pages, no tricks. The short note before the HTML is kept for the chat.
  function parse(t) {
    t = String(t || '').replace(/```(?:html)?/gi, '');
    const a = t.search(/<style|<div/i);
    let note = a > 0 ? t.slice(0, a) : '';
    note = note.replace(/<[^>]*>/g, '').replace(/^\s*(note|designer|reply)\s*:\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 320);
    return { note, html: a >= 0 ? clean(t.slice(a)) : '' };
  }
  function clean(html) {
    const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
    doc.querySelectorAll('script,iframe,object,embed,link,meta,form,input,button,base').forEach(x => x.remove());
    doc.querySelectorAll('*').forEach(x => [...x.attributes].forEach(at => { if (/^on/i.test(at.name) || /javascript:/i.test(at.value)) x.removeAttribute(at.name); }));
    let out = doc.body.innerHTML.replace(/@import[^;]+;/g, '');
    if (!/id=["']?d["'\s>]/.test(out)) out = '<div id="d">' + out + '</div>';
    return out;
  }
  // a background or picture the designer asked for: made by the picture helper, saved, then put in
  async function fillPictures(html) {
    if (!/data-gen=/.test(html)) return html;
    const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
    const imgs = [...doc.querySelectorAll('img[data-gen]')].filter(i => !i.getAttribute('src')).slice(0, 1);
    for (const im of imgs) {
      setBusy('Painting the background picture…');
      try {
        const [W, H] = sz(); const r = Math.min(1, 1280 / Math.max(W, H));
        const u = await AI.picture(im.dataset.gen + '. No words, no letters, no logos.', { w: Math.round(W * r), h: Math.round(H * r) });
        const b = await (await fetch(u)).blob(); im.setAttribute('src', await D.upload(b)); im.removeAttribute('data-gen');
      } catch (e) { im.remove(); }
    }
    doc.querySelectorAll('img[data-gen]').forEach(i => { if (!i.getAttribute('src')) i.remove(); });
    return doc.body.innerHTML;
  }

  // ---------- what the designer is told ----------
  // the design rules come from the frontend-design, ui-ux-pro-max and canvas-design skills, written for church flyers
  const RULES = 'DESIGN RULES (follow all):\n' +
    '1. One idea, one hero. Decide the single most important thing (usually the service name or the person) and make it dominant: the title is huge (often 200 to 500px tall on a 1080px design). Everything else is clearly smaller.\n' +
    '2. Clear reading order in three levels: hero, then the key line (who or what), then the details (day, time, place). Never more than three text sizes plus one tiny label size.\n' +
    '3. At most two type families: one expressive display face for the hero and one calm face for details. Use weight, size, spacing and case for contrast, not more fonts.\n' +
    '4. Fewer words. Use only the words that matter; details go in one tidy band or corner. Spell every name and word exactly as given.\n' +
    '5. Space is a material. Keep 64px or more of clear margin at every edge; align everything to a simple grid; give the hero room to breathe. Nothing touches an edge unless it clearly bleeds on purpose.\n' +
    '6. Strong contrast for every word: light text on dark or dark on light, never mid on mid. Text over a photo gets a shade, glow or band behind it.\n' +
    '7. Colour with intent: one main mood colour, one accent, and neutrals. Gold, cream, deep charcoal, deep blue and warm light suit this church. Avoid purple-to-pink gradients and generic tech looks.\n' +
    '8. Depth and finish like a top studio: layered light, soft shadows under cut-out people, subtle grain or texture, thin rules, small spaced capitals for labels. No clip-art, no emoji, no stock icons.\n' +
    '9. People are the heart: a cut-out person should be large, sharply placed, often standing in front of giant title letters, with a soft shadow, never squashed or cut awkwardly at the joints.\n' +
    '10. Smallest text is 24px or more so it reads on a phone. No words overlap other words. Nothing is cut off.\n' +
    '11. Make it unmistakably for The PriestNation: logo and "TPN" or "The PriestNation" small and neat, never the hero.\n' +
    '12. Be original: do not repeat the same centred-everything layout. Try asymmetry, big type crops, numbers, framing, layering, when it serves the message.';

  // the online design skills (Anthropic's canvas-design and frontend-design, from GitHub), read fresh once a week and kept on the device
  const SKILL_URLS = ['https://raw.githubusercontent.com/anthropics/skills/main/skills/canvas-design/SKILL.md', 'https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md'];
  let skillP = null;
  function skills() {
    if (skillP) return skillP;
    skillP = (async () => {
      try { const c = JSON.parse(localStorage.getItem('tpnms-skills') || 'null'); if (c && Date.now() - c.at < 7 * 864e5 && c.t) return c.t; } catch (e) {}
      try {
        const parts = await Promise.all(SKILL_URLS.map(u => fetch(u).then(r => r.ok ? r.text() : '')));
        const t = parts.map(x => x.replace(/^---[\s\S]*?---/, '')
          .split('\n').filter(l => !/\.(md|pdf|png)\b|output only|download|license|file\b/i.test(l)).join('\n')
          .replace(/\n{3,}/g, '\n\n').trim().slice(0, 4200)).filter(Boolean).join('\n\n---\n\n');
        if (t) { try { localStorage.setItem('tpnms-skills', JSON.stringify({ at: Date.now(), t })); } catch (e) {} }
        return t;
      } catch (e) { return ''; }
    })();
    return skillP;
  }
  // creative directions: each new design starts from a different one, so the work never settles into one way
  const DIRS = [
    'Monumental type: one or two giant words fill the page edge to edge, cropped on purpose, the person cut out in front.',
    'Swiss grid: strict columns, big clean sans-serif, generous white or dark space, one strong accent colour, numbers as graphics.',
    'Cinematic: like a film poster, a dramatic lit person, deep shadows, a thin elegant title, credits-style details at the bottom.',
    'Editorial magazine cover: masthead at the top, a large photo, refined serif headline, small cover lines.',
    'Light and glory: rays, soft haze and glowing light from above, warm gold and cream, reverent and calm.',
    'Layered collage: torn paper edges, overlapping photo pieces, tape and texture, handmade but tidy.',
    'Bold colour blocks: two or three flat shapes of strong colour, big type set across the blocks, the person overlapping.',
    'Minimal luxury: lots of space, tiny spaced capitals, one fine serif title, thin gold lines, quiet and expensive.',
    'Big number: a date or countdown number as the hero, with a photo inside the number.',
    'Split frame: the page divided in two, photo on one side, typography on the other, a strong line between.',
    'Night and neon glow: dark blue night, soft glowing outlines, light trails, modern and alive.',
    'Classic invitation: centred, ornamental frame lines, elegant script with a serif, cream and deep green or burgundy.',
    'Diagonal energy: the layout runs on a slant, motion lines, a lively youthful feel.',
    'Circle stage: the person inside a big circle or arch of light, type wrapped around or beneath it.',
    'Texture and paper: warm grain, letterpress feel, earthy tones, honest and human.',
    'Stained-glass colour: jewel tones and light coming through shapes, sacred and rich, still clean and modern.'
  ];
  function pickDir() {
    let used = []; try { used = JSON.parse(localStorage.getItem('tpnms-dirs') || '[]'); } catch (e) {}
    const free = DIRS.filter(d => !used.includes(d)); const d = (free.length ? free : DIRS)[Math.floor(Math.random() * (free.length || DIRS.length))];
    try { localStorage.setItem('tpnms-dirs', JSON.stringify([d].concat(used).slice(0, 8))); } catch (e) {}
    return d;
  }
  function brief(dir, sk) {
    const B = g.A.B, [W, H] = sz();
    const ph = (S.p.photos || []).map((p, i) => '- Photo ' + (i + 1) + ': ' + (p.note || 'photo') + ', ' + p.w + 'x' + p.h + ' pixels. Full photo: ' + p.url + (p.cut ? '\n  Person cut out (see-through PNG, background removed): ' + p.cut : '')).join('\n');
    const asks = S.p.chat.filter(m => m.r === 'u' && m.t).map(m => '- ' + m.t).join('\n');
    return 'Design ONE finished, professional church social media graphic for ' + B.church + ' (always spelled The PriestNation: one word, capital P and N; short form TPN).\n' +
      'Size: exactly ' + W + 'x' + H + ' pixels.\n\nWhat the team asked for, in order:\n' + (asks || S.p.brief || 'A flyer for the next service.') + '\n\n' +
      'Church facts you may use: services: ' + B.services.map(s => s.name + (s.day ? ' (' + s.day + (s.time ? ' ' + s.time : '') + ')' : '') + (s.place ? ' at ' + s.place : '')).join('; ') + '. Minister: ' + B.minister + '. Services stream live on CW Studios. Social handle: @thepriestnation. Logo: ' + new URL(B.logo, location.href).href + '\n\n' +
      (ph ? 'Photos to use (use these exact addresses in <img src> or CSS url()):\n' + ph + '\n\n' : 'No photos were given. You may ask for one picture to be painted for you (see below), or use typography, colour, light and shapes only.\n\n') +
      RULES + '\n\n' +
      'Painted picture (optional, at most one): if a picture would make the design much better and no photo fits, put <img data-gen="a detailed description of the picture, its light, colours and mood, with no words in it"> in the design with its size and position set in CSS. It will be painted and put in for you. Never ask for people\'s faces this way.\n\n' +
      'The level expected, from the church\'s own past designs: (1) countdown story: dark charcoal background, logo and "TPN" top left, "SACRED SERVICE / THE GLORIOUS GATHERING" in spaced capitals top right, a thin rule, "COUNTDOWN" with a small accent bar, a giant "4" with a worship photo inside it in a cool blue tint, "DAYS" in white and "TO GO" in the accent blue, progress dots, the minister cut out at the bottom right, a pale blue band at the bottom with date, time, place, LIVE ON CW STUDIOS and @thepriestnation. ' +
      '(2) gold poster: blurred golden light background, "WORSHIP WITH US AT OUR" above, giant pale cream condensed "SACRED SERVICE" letters filling the page with the minister cut out in front of them, "WITH SIR THEOPHILUS NEWMAN" small at the side, place with a pin at the bottom left, date and time big at the bottom right, LIVE ON CW STUDIOS. ' +
      '(3) editorial recap: warm off-white, large italic Playfair headline, small teal spaced capitals, framed photos with white borders and soft shadows.' +
      (B.examplesNote ? '\n\nWhat the designer learned from the team\'s own past flyers and photos (learn their quality, taste and the church\'s feel; NEVER copy any one of them, this design must be a new idea):\n' + B.examplesNote : '') + '\n\n' +
      (dir ? 'CREATIVE DIRECTION for this design (a starting spark, the team\'s request always comes first): ' + dir + '\nBefore building, decide a short design philosophy for this piece in your head (its mood, form, space, colour and light), then express it with craftsmanship.\n\n' : '') +
      (sk ? 'DESIGN SKILLS TO APPLY (from studio guides; ignore any part about files or code tools):\n' + sk + '\n\n' : '') +
      'How to answer: first one short friendly sentence for the team in plain words (no technical terms) saying what you made. Then the HTML: optional <style> blocks, then one <div id="d"> that is exactly ' + W + 'px wide and ' + H + 'px high (set width, height, position:relative and overflow:hidden on #d). No scripts. No other images than the ones listed. Fonts you may use (already loaded): ' + FONTS.join(', ') + '.';
  }
  const SYSD = 'You are the senior designer of a world-class design studio, designing for The PriestNation church media team. Your first try is always finished and excellent. You answer with one short sentence, then finished HTML and CSS only.';

  // ---------- open ----------
  S.open = function (p, o = {}) {
    S.p = p ? JSON.parse(JSON.stringify(p)) : { id: D.newId(), type: 'design', title: 'New design', size: 'post', photos: [], brief: '', html: '', versions: [], chat: [] };
    S.p.photos = S.p.photos || []; S.p.versions = S.p.versions || []; S.p.chat = S.p.chat || [];
    S.html = S.p.html || ''; S.editing = false; S.busy = ''; S.pend = [];
    if (S.html && !S.p.chat.length) S.p.chat = [{ r: 'a', t: 'Here is the design. Say what to change.', d: 1 }];
    let w = $('#ds'); if (!w) { w = document.createElement('div'); w.id = 'ds'; document.body.appendChild(w); }
    w.innerHTML = '<div class="dsTop"><button class="ib" id="dsX" aria-label="Back">' + icon('chevron-left') + '</button><input class="tt" id="dsT" value="' + esc(S.p.title) + '" aria-label="Design name"><span class="small muted pconly" id="dsSv"></span>' +
      '<button class="ib" id="dsU" aria-label="Go back one version">' + icon('undo-2') + '</button><button class="btn" id="dsDl">' + icon('download') + 'Save</button></div>' +
      '<div class="dsBody"><div class="dsChat"><div class="dsMsgs" id="dsM"><div id="dsHist" aria-live="polite"></div><div class="dsLB off" id="dsLB"><div class="dsLF" id="dsLF"></div><div id="dsLA"></div></div><div id="dsTail" aria-live="polite"></div></div>' +
      '<div class="dsChips row scroll" id="dsC">' + CHIPS.map(([n], i) => '<button class="chip" data-c="' + i + '">' + n + '</button>').join('') + '</div>' +
      '<div class="dsIn"><div id="dsAtt" class="dsAtt"></div><div class="dsBox"><button class="ib" id="dsAdd" aria-label="Add photos">' + icon('plus') + '</button><textarea id="dsI" rows="1" placeholder="Say what you need…" aria-label="Message to the designer"></textarea><button class="ib" id="dsMic" aria-label="Speak">' + icon('mic') + '</button><button class="go" id="dsSend" aria-label="Send">' + icon('arrow-up') + '</button></div></div></div>' +
      '<div class="dsStage pconly" id="dsStage"><div class="dsFrameBox" id="dsFB"></div><div class="row" style="justify-content:center;gap:8px;margin-top:14px"><button class="chip" id="dsEd">' + icon('type') + 'Edit text on it</button><button class="chip" id="dsSz">' + icon('ratio') + '<span id="dsSzL"></span></button><button class="chip" id="dsDl2">' + icon('download') + 'Download</button></div></div></div>' +
      '';
    S.frame = document.createElement('iframe'); S.frame.id = 'dsF'; S.frame.title = 'Design'; S.frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    $('#dsX').onclick = close; $('#dsDl').onclick = exportSheet; $('#dsDl2').onclick = exportSheet; $('#dsSz').onclick = sizeSheet; $('#dsU').onclick = prevVersion; $('#dsEd').onclick = toggleEdit;
    $('#dsT').onchange = () => { S.p.title = $('#dsT').value.trim() || 'Design'; save(); };
    $('#dsSzL').textContent = sz()[2];
    $('#dsAdd').onclick = pickPhotos; $('#dsMic').onclick = listen; $('#dsSend').onclick = () => send();
    const ti = $('#dsI'); ti.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer:coarse)').matches) { e.preventDefault(); send(); } };
    ti.oninput = () => { ti.style.height = 'auto'; ti.style.height = Math.min(ti.scrollHeight, 140) + 'px'; };
    $$('[data-c]', w).forEach(b => b.onclick = () => chip(+b.dataset.c));
    S.wasWide = wide(); addEventListener('resize', onResize);
    render(); show();
    if (o.brief || (o.photos && o.photos.length)) { S.pend = (o.photos || []).map(f => ({ f, url: URL.createObjectURL(f) })); send(o.brief || ''); }
    else if (!S.html) setTimeout(() => ti.focus(), 200);
  };
  function onResize() { if (!$('#ds')) return removeEventListener('resize', onResize); if (wide() !== S.wasWide) { S.wasWide = wide(); render(); } }
  function close() { if (S.dirty) save(); removeEventListener('resize', onResize); const w = $('#ds'); if (w) w.remove(); S.frame = null; g.App.render(); }

  // ---------- the conversation ----------
  function lastDesignIndex() { for (let i = S.p.chat.length - 1; i >= 0; i--) if (S.p.chat[i].d) return i; return -1; }
  function bubble(m, i, img) {
    if (m.r === 'u') return '<div class="bub u">' + (m.ph && m.ph.length ? '<div class="phs">' + m.ph.map(u => '<img src="' + esc(u) + '" alt="">').join('') + '</div>' : '') + (m.t ? '<div>' + esc(m.t) + '</div>' : '') + '</div>';
    return '<div class="bub a">' + (m.t ? '<p>' + esc(m.t) + '</p>' : '') + (img && m.d && m.th ? '<img class="dsTh" src="' + esc(m.th) + '" alt="Design" data-v="' + i + '">' : '') + (img === 2 ? acts(m) : '') + '</div>';
  }
  function acts(m) {
    return (S.busy ? '' : '<div class="row acts"><button class="chip k" data-a="use">' + icon('download') + 'Use this</button><button class="chip" data-a="again">' + icon('refresh-cw') + 'Another look</button><button class="chip" data-a="size">' + icon('ratio') + 'Sizes</button>' + (wide() ? '' : '<button class="chip" data-a="edit">' + icon('type') + (S.editing ? 'Done typing' : 'Edit text') + '</button>') + '</div>') +
      (m.by ? '<span class="made">Made by: ' + esc(m.by) + (m.ok ? ', checked' : '') + '</span>' : '');
  }
  function render() {
    const M = $('#dsM'); if (!M) return;
    const L = lastDesignIndex(), W = wide(), C = S.p.chat;
    const hello = C.length ? '' : '<div class="dsHello"><b>What are we making?</b><p class="muted">Say what it is for, when and where, and how it should feel. Add photos with the + button. The person in a photo is cut out for you.</p><div class="row" style="flex-wrap:wrap;gap:8px;justify-content:center">' +
      [['Sacred Service flyer for this Saturday, 9am, with Sir Theophilus Newman. Gold and dark, classy.', 'Sacred Service flyer'], ['Countdown post: 3 days to Prophetic Convocation, 7:30pm.', 'Countdown post'], ['Thank-you post after today\'s service, warm and joyful.', 'Thank-you post']].map(([t, n]) => '<button class="chip" data-hi="' + esc(t) + '">' + n + '</button>').join('') + '</div></div>';
    const busy = S.busy ? '<div class="bub a"><div class="typing"><i></i><i></i><i></i></div><p class="muted small" style="margin-top:6px">' + esc(S.busy) + '</p></div>' : '';
    const LB = $('#dsLB');
    if (W) {
      // computer: the chat shows small pictures of each version; the live design is big on the right
      $('#dsHist').innerHTML = hello + C.map((m, i) => bubble(m, i, i === L ? 2 : 1)).join('');
      $('#dsTail').innerHTML = busy; LB.classList.add('off'); $('#dsLA').innerHTML = '';
    } else {
      // phone: the live design sits inside the chat, under its message; it is never moved, so typing on it keeps working
      const cut = L < 0 ? C.length - 1 : L;
      $('#dsHist').innerHTML = hello + C.slice(0, cut + 1).map((m, i) => bubble(m, i, i === L ? (S.busy ? 1 : 0) : 1)).join('');
      $('#dsTail').innerHTML = C.slice(cut + 1).map((m, k) => bubble(m, cut + 1 + k, 1)).join('') + busy;
      LB.classList.toggle('off', L < 0 || !!S.busy);
      $('#dsLA').innerHTML = L >= 0 ? acts(C[L]) : '';
      $('#dsLF').style.aspectRatio = sz()[0] + '/' + sz()[1];
    }
    $$('[data-hi]', M).forEach(b => b.onclick = () => { $('#dsI').value = b.dataset.hi; $('#dsI').focus(); });
    $$('[data-a]', M).forEach(b => b.onclick = () => ({ use: exportSheet, again: () => send('Show me a completely different look.', { again: true }), size: sizeSheet, edit: toggleEdit })[b.dataset.a]());
    $$('[data-v]', M).forEach(b => b.onclick = () => { if (+b.dataset.v !== L || !W) viewer(b.src); });
    const target = W ? $('#dsFB') : $('#dsLF');
    if (W) $('#dsFB').style.aspectRatio = sz()[0] + '/' + sz()[1];
    if (S.frame.parentNode !== target) { target.appendChild(S.frame); if (S.html || S.frame.srcdoc) show(); }
    $('#dsSend').disabled = !!S.busy; $$('#dsC .chip').forEach(c => c.disabled = !!S.busy || !S.html);
    $('#dsAtt').innerHTML = S.pend.map((p, i) => '<span class="att"><img src="' + esc(p.url) + '" alt=""><button class="ib" data-rp="' + i + '" aria-label="Remove photo">' + icon('x') + '</button></span>').join('');
    $$('[data-rp]').forEach(b => b.onclick = () => { S.pend.splice(+b.dataset.rp, 1); render(); });
    M.scrollTop = M.scrollHeight; requestAnimationFrame(() => { M.scrollTop = M.scrollHeight; });
  }
  function viewer(src) { sheet('<img src="' + esc(src) + '" alt="Earlier design" style="width:100%;border-radius:14px;display:block">', () => {}); }
  function setBusy(t) { S.busy = t || ''; render(); }
  function say(t, extra) { S.p.chat.push(Object.assign({ r: 'a', t }, extra || {})); trim(); }
  function trim() {
    S.p.chat = S.p.chat.slice(-24);
    let n = 0; for (let i = S.p.chat.length - 1; i >= 0; i--) if (S.p.chat[i].th && ++n > 6) delete S.p.chat[i].th;
  }
  function chip(i) {
    const [n, t] = CHIPS[i]; if (S.busy || !S.html) return;
    if (t === '#story') { S.p.size = 'story'; $('#dsSzL').textContent = sz()[2]; return send('Make the Status / Story size.', { resize: true }); }
    if (t === '#again') return send('Show me a completely different look.', { again: true });
    send(n + '. ' + t);
  }
  async function pickPhotos() {
    const fs = await new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true; i.onchange = () => res([...i.files]); i.click(); });
    S.pend = S.pend.concat(fs.map(f => ({ f, url: URL.createObjectURL(f) }))); render();
  }
  function listen() {
    const R = g.SpeechRecognition || g.webkitSpeechRecognition, box = $('#dsI'), btn = $('#dsMic');
    if (!R) return toast('Speaking is not available on this browser. Use the keyboard microphone instead.');
    const r = new R(); r.lang = 'en-GH'; r.interimResults = true; const base = box.value ? box.value + ' ' : '';
    btn.classList.add('on'); r.onresult = e => { box.value = base + [...e.results].map(x => x[0].transcript).join(''); };
    r.onend = () => btn.classList.remove('on'); r.onerror = () => { btn.classList.remove('on'); toast('Could not hear you. Try again.'); };
    r.start();
  }

  // photos: saved, measured and cut out
  async function addPhotos(list) {
    const urls = [];
    for (const it of list) {
      try {
        setBusy('Saving the photo…');
        const blob = await shrink(it.f, 2000); const url = await D.upload(blob);
        const im = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); });
        const p = { url, w: im.naturalWidth, h: im.naturalHeight, note: 'photo' };
        setBusy('Cutting out the person…');
        try { p.cut = await g.ED.cutOut(url); p.note = 'photo of a person'; } catch (e) {}
        S.p.photos.push(p); urls.push(p.cut || url);
      } catch (e) { toast(e.message || 'Could not add that photo.'); }
    }
    return urls;
  }

  async function send(text, o = {}) {
    const box = $('#dsI'); text = (text != null && text !== '' ? text : (box ? box.value : '')).trim();
    if (S.busy) return; if (!text && !S.pend.length) { if (box) box.focus(); return; }
    if (box && !o.again && !o.resize) { box.value = ''; box.style.height = ''; }
    const pend = S.pend; S.pend = [];
    const msg = { r: 'u', t: text, ph: pend.map(p => p.url) }; S.p.chat.push(msg); trim(); render();
    try {
      if (pend.length) { msg.ph = await addPhotos(pend); }
      if (!S.p.brief) S.p.brief = text;
      if (!S.p.title || S.p.title === 'New design') { S.p.title = ((text || 'Design').split(/[.\n,]/)[0] || 'Design').slice(0, 40); $('#dsT').value = S.p.title; }
      if (!S.html || o.again) await design(o.again);
      else if (o.resize) await remake();
      else await change(text, !!pend.length);
    } catch (e) { say(e.message || 'That did not work. Try saying it another way.'); }
    setBusy(''); save(true);
  }

  // a new design from nothing, checked before it is shown
  async function design(again) {
    setBusy(again ? 'Trying a different look…' : 'Designing… about a minute');
    const sk = await skills();
    let msgs = [{ role: 'system', content: SYSD }, { role: 'user', content: brief(pickDir(), sk) + (again && S.html ? '\n\nThe team saw this design and wants a completely different one: a different layout idea, type and colour mood. Do not repeat it:\n' + S.html.slice(0, 6000) : '') }];
    const out = parse(await AI.design(msgs));
    if (!out.html) throw new Error('The designer did not send a design. Try again.');
    const by = AI.LAST.level;
    let html = await fillPictures(out.html);
    keepVersion(); S.html = html; show();
    const ok = await review(true);
    say(out.note || 'Here is the design.', { d: 1, by, ok });
    await thumb();
  }
  async function change(t, newPhotos) {
    setBusy('Changing it…');
    const cur = (await ask({ t: 'get' })).html || S.html;
    const out = parse(await AI.design([{ role: 'system', content: SYSD }, { role: 'user', content: brief() + '\n\nThis is the current design:\n' + cur + '\n\n' + (newPhotos ? 'New photos were just added (see the photo list above). ' : '') + 'Change it as the team now asks, keeping everything else the same: "' + t + '"\nReply with one short sentence saying what you changed, then the full updated HTML.' }], { kind: 'fast' }));
    if (!out.html) throw new Error('That did not work. Try saying it another way.');
    const by = AI.LAST.level;
    keepVersion(); S.html = await fillPictures(out.html); show();
    const ok = await review(false);
    say(out.note || 'Done. Say what else to change.', { d: 1, by, ok });
    await thumb();
  }
  async function remake() {
    setBusy('Making the ' + sz()[2] + ' version…');
    const old = S.html;
    const out = parse(await AI.design([{ role: 'system', content: SYSD }, { role: 'user', content: brief() + '\n\nThis is the same design at another size:\n' + old + '\n\nRemake it for ' + sz()[0] + 'x' + sz()[1] + ', keeping the look, words and photos, and recomposing it so it fits this shape beautifully. Reply with one short sentence, then the full HTML.' }], { kind: 'fast' }));
    if (!out.html) throw new Error('That did not work. Try again.');
    const by = AI.LAST.level;
    keepVersion(); S.html = out.html; show(); render();
    const ok = await review(false);
    say(out.note || 'Here is the ' + sz()[2] + ' version.', { d: 1, by, ok });
    await thumb();
  }
  // the check before showing: measure for problems, then (for new designs) the designer looks at the picture itself and fixes anything off
  async function review(look) {
    let probs = [];
    try { await ready(); probs = (await ask({ t: 'check' }, 20000)).list || []; } catch (e) {}
    if (!look && !probs.length) return true;
    setBusy('Checking every detail…');
    const ask2 = 'You are checking a finished church flyer before the team sees it. The picture shows it exactly as it will be posted.\n' + RULES + '\n\n' +
      (probs.length ? 'Measured problems that must be fixed:\n- ' + probs.join('\n- ') + '\n\n' : '') +
      'Look closely: spelling of every word (The PriestNation, Sir Theophilus Newman), anything cut off or crowded, weak contrast, awkward cut-out edges, poor balance, anything that looks cheap. ' +
      'If it is already excellent and nothing needs fixing, reply with only: OK\nOtherwise reply with one short sentence saying what you improved, then the full corrected HTML.\n\nThe current HTML:\n' + S.html;
    let fixed = null;
    if (look) {
      try {
        const u = await shot({ jpeg: true, scale: 720 / sz()[0], q: 0.86 });
        const url = D.demo ? u : await D.upload(await (await fetch(u)).blob());
        const t = await AI.vision(ask2, [url]);
        if (/^\s*OK\b/i.test(t) && !probs.length) return true;
        const o = parse(t); if (o.html && o.html.length > 200) fixed = o;
      } catch (e) {}
    }
    if (!fixed && probs.length) {
      try { const o = parse(await AI.design([{ role: 'system', content: SYSD }, { role: 'user', content: brief() + '\n\n' + ask2 }], { kind: 'fast' })); if (o.html && o.html.length > 200) fixed = o; } catch (e) {}
    }
    if (!fixed) return false;
    S.html = await fillPictures(fixed.html); show();
    return true;
  }
  async function thumb() { try { await new Promise(r => setTimeout(r, 400)); const t = await shot({ jpeg: true, scale: 300 / sz()[0], q: 0.72 }); S.p.thumb = t; const m = S.p.chat[lastDesignIndex()]; if (m) m.th = t; } catch (e) {} }
  function keepVersion() { if (S.html) S.p.versions = [S.html].concat(S.p.versions || []).slice(0, 5); }
  function prevVersion() {
    if (S.busy) return; const v = S.p.versions || []; if (!v.length) return toast('No earlier version.');
    S.html = v.shift(); show(); say('Went back to the version before.', { d: 1 }); render(); thumb().then(() => { render(); save(true); });
  }
  function toggleEdit() {
    if (!S.html) return; S.editing = !S.editing; S.frame.contentWindow.postMessage({ t: 'edit', on: S.editing }, '*');
    const b = $('#dsEd'); if (b) b.innerHTML = icon('type') + (S.editing ? 'Done typing' : 'Edit text on it');
    if (!wide()) $('#dsLA').innerHTML = acts(S.p.chat[lastDesignIndex()] || {}), $$('#dsLA [data-a]').forEach(b => b.onclick = () => ({ use: exportSheet, again: () => send('Show me a completely different look.', { again: true }), size: sizeSheet, edit: toggleEdit })[b.dataset.a]());
    if (S.editing) toast('Tap any words on the design and type');
    if (!S.editing) thumb().then(() => { render(); save(true); });
  }

  // ---------- saving ----------
  let st;
  function saveSoon() { S.dirty = true; clearTimeout(st); st = setTimeout(() => save(false), 1500); }
  async function save() {
    S.dirty = false; const sv = $('#dsSv'); if (sv) sv.textContent = 'Saving…';
    try {
      const p = { type: 'design', title: S.p.title, size: S.p.size, brief: S.p.brief || '', photos: S.p.photos, html: S.html, versions: S.p.versions || [], chat: S.p.chat };
      if (S.p.thumb) p.thumb = S.p.thumb;
      await D.put('media_projects', S.p.id, p); if (sv) sv.textContent = 'Saved';
    } catch (e) { if (sv) sv.textContent = 'Not saved'; toast(e.message || 'Could not save. Check the internet.'); }
  }
  function sizeSheet() {
    if (S.busy) return;
    sheet('<h3>Size</h3><p class="muted small" style="margin:2px 0 12px">The design is made again for the new size, with the same words and photos.</p>' + Object.entries(SIZES).map(([k, v]) => '<button class="solid" data-s="' + k + '" style="display:flex;width:100%;padding:14px;margin-bottom:8px;border-radius:16px;align-items:center;gap:12px;' + (k === S.p.size ? 'outline:2px solid #e09a6b' : '') + '">' + icon('ratio') + '<b style="font-weight:600">' + v[2] + '</b><span class="sp"></span><span class="muted small">' + v[0] + ' × ' + v[1] + '</span></button>').join(''),
      (s, cl) => $$('[data-s]', s).forEach(b => b.onclick = () => {
        cl(); if (b.dataset.s === S.p.size) return; S.p.size = b.dataset.s; $('#dsSzL').textContent = sz()[2];
        if (!S.html) { render(); return show(); }
        send('Make the ' + sz()[2] + ' size.', { resize: true });
      }));
  }
  function exportSheet() {
    if (!S.html) return toast('Design it first.');
    sheet('<h3>Save picture</h3><p class="muted small" style="margin:2px 0 14px">Full quality, ready for WhatsApp, Instagram and Facebook.</p><div class="seg" id="xf" style="margin-bottom:14px"><button data-f="jpeg" class="on">JPG (smaller)</button><button data-f="png">PNG (sharpest)</button></div><button class="btn" id="xGo" style="width:100%">' + icon('download') + 'Save</button>',
      (s, cl) => { let f = 'jpeg'; $$('[data-f]', s).forEach(b => b.onclick = () => { f = b.dataset.f; $$('[data-f]', s).forEach(x => x.classList.toggle('on', x === b)); });
        $('#xGo', s).onclick = async () => { cl(); toast('Preparing the picture…'); try { const u = await shot(f === 'jpeg' ? { jpeg: true, q: 0.94 } : {}); const b = await (await fetch(u)).blob(); await saveBlob(b, (S.p.title || 'TPN').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') + (f === 'jpeg' ? '.jpg' : '.png')); } catch (e) { toast(e.message); } }; });
  }
})(window);
