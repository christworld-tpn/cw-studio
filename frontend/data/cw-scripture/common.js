/* CW Scripture — shared code for the control page and the OBS overlay. */
(function (g) {
  'use strict';

  /* ---------------- books ---------------- */
  const BOOKS = ['Genesis','Exodus','Leviticus','Numbers','Deuteronomy','Joshua','Judges','Ruth','1 Samuel','2 Samuel','1 Kings','2 Kings','1 Chronicles','2 Chronicles','Ezra','Nehemiah','Esther','Job','Psalms','Proverbs','Ecclesiastes','Song of Solomon','Isaiah','Jeremiah','Lamentations','Ezekiel','Daniel','Hosea','Joel','Amos','Obadiah','Jonah','Micah','Nahum','Habakkuk','Zephaniah','Haggai','Zechariah','Malachi','Matthew','Mark','Luke','John','Acts','Romans','1 Corinthians','2 Corinthians','Galatians','Ephesians','Philippians','Colossians','1 Thessalonians','2 Thessalonians','1 Timothy','2 Timothy','Titus','Philemon','Hebrews','James','1 Peter','2 Peter','1 John','2 John','3 John','Jude','Revelation'];
  const ONE_CHAPTER = new Set([30, 56, 62, 63, 64]); // Obadiah, Philemon, 2 John, 3 John, Jude
  // extra ways a book is said or written (all lower case, numbers as digits)
  const ALIAS = {
    'Genesis': ['gen', 'gn'], 'Exodus': ['exo', 'exod', 'ex'], 'Leviticus': ['lev'], 'Numbers': ['num'], 'Deuteronomy': ['deut', 'deu', 'deuteronomies'],
    'Joshua': ['josh'], 'Judges': ['judg'], 'Ruth': [], 'Ezra': [], 'Nehemiah': ['neh'], 'Esther': ['est', 'esth'], 'Job': [],
    'Psalms': ['psalm', 'psalms', 'ps', 'psa', 'sams', 'salms', 'palms'], 'Proverbs': ['proverb', 'prov', 'pro'], 'Ecclesiastes': ['eccl', 'ecc', 'ecclesiastics'],
    'Song of Solomon': ['song of songs', 'songs of solomon', 'song of soloman', 'songs', 'song'], 'Isaiah': ['isa', 'isaya'], 'Jeremiah': ['jer'],
    'Lamentations': ['lam', 'lamentation'], 'Ezekiel': ['ezek', 'eze', 'ezekial'], 'Daniel': ['dan'], 'Hosea': ['hos'], 'Joel': [], 'Amos': [], 'Obadiah': ['obad'],
    'Jonah': [], 'Micah': ['mic'], 'Nahum': ['nah'], 'Habakkuk': ['hab', 'habakuk', 'habakkok'], 'Zephaniah': ['zeph'], 'Haggai': ['hag'], 'Zechariah': ['zech', 'zachariah'],
    'Malachi': ['mal'], 'Matthew': ['matt', 'mat', 'mathew'], 'Mark': ['mk'], 'Luke': ['lk'], 'John': ['jn'], 'Acts': ['acts of the apostles', 'act'],
    'Romans': ['rom', 'roman'], 'Galatians': ['gal', 'galatian'], 'Ephesians': ['eph', 'ephesian'], 'Philippians': ['phil', 'phillipians', 'philipians', 'philippian'],
    'Colossians': ['col', 'colossian'], 'Titus': ['tit'], 'Philemon': ['phlm', 'philemon'], 'Hebrews': ['heb', 'hebrew'], 'James': ['jas'], 'Jude': [],
    'Revelation': ['revelations', 'rev', 'revelation of john'],
    'Samuel': ['sam'], 'Kings': ['kgs', 'king'], 'Chronicles': ['chron', 'chr', 'chronicle'], 'Corinthians': ['cor', 'corinthian'],
    'Thessalonians': ['thess', 'thes', 'thessalonian'], 'Timothy': ['tim'], 'Peter': ['pet', 'pt'], 'John#': ['jn']
  };
  const NUMBERED = { 'Samuel': [8, 9], 'Kings': [10, 11], 'Chronicles': [12, 13], 'Corinthians': [45, 46], 'Thessalonians': [51, 52], 'Timothy': [53, 54], 'Peter': [59, 60] };

  // alias -> book index (or -1 + base name for numbered books)
  const names = [];
  BOOKS.forEach((b, i) => {
    if (/^\d /.test(b)) return;
    names.push([b.toLowerCase(), i]);
    (ALIAS[b] || []).forEach(a => names.push([a, i]));
  });
  Object.keys(NUMBERED).forEach(base => { [base.toLowerCase()].concat(ALIAS[base] || []).forEach(a => names.push([a, 'N:' + base])); });
  names.sort((a, b) => b[0].length - a[0].length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const BOOK_RE = names.map(n => esc(n[0]).replace(/ /g, '\\s+')).join('|');
  const nameMap = new Map(names.map(([a, i]) => [a, i]));

  /* ---------------- spoken numbers -> digits ---------------- */
  const UNITS = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30 };
  function wordsToDigits(text) {
    const toks = text.split(/(\s+|-)/);
    const out = []; let i = 0;
    const isW = t => t && (t in UNITS || t in TENS || t === 'hundred');
    while (i < toks.length) {
      const t = toks[i];
      if (!isW(t) || t === 'hundred') { out.push(t); i++; continue; }
      // read a run of number words: [unit] hundred [and] [tens] [unit]
      let val = 0, cur = 0, used = i, j = i, any = false;
      const next = k => { let m = k + 1; while (m < toks.length && /^(\s+|-)$/.test(toks[m])) m++; return m; };
      while (j < toks.length) {
        const w = toks[j];
        if (w in UNITS) { if (cur % 10 !== 0 && cur > 0 && cur < 100) break; if (cur >= 10 && cur < 20) break; cur += UNITS[w]; any = true; }
        else if (w in TENS) { if (cur % 100 !== 0) break; cur += TENS[w]; any = true; }
        else if (w in ORD) { if (!any || (cur % 10 !== 0 && cur > 0)) break; cur += ORD[w]; any = true; used = j; j = next(j); break; }
        else if (w === 'hundred' && any) { cur = (cur || 1) * 100; }
        else if (w === 'and' && any && cur >= 100) { const n = next(j); if (n < toks.length && (toks[n] in UNITS || toks[n] in TENS)) { j = n; continue; } break; }
        else break;
        used = j; j = next(j);
      }
      out.push(String(val + cur));
      // keep the space after the number
      i = used + 1;
    }
    return out.join('');
  }

  /* ---------------- reference finder ---------------- */
  const PRE = '(?:(1|2|3|i{1,3}|1st|2nd|3rd)\\s+)?';
  const SEP_V = '(?:\\s*[:.,]\\s*|\\s+(?:verse|verses|vs|v)\\s+|\\s*,?\\s+(?:and\\s+)?(?:verse|verses)\\s+)';
  const SEP_R = '(?:\\s*(?:-|–|—)\\s*|\\s+(?:to|through|thru|till|until|unto|and)\\s+(?:verse\\s+)?)';
  const FULL = new RegExp('\\b' + PRE + '(' + BOOK_RE + ')\\b\\.?\\s*(?:chapter\\s+)?(\\d{1,3})(?:' + SEP_V + '(\\d{1,3})(?:' + SEP_R + '(\\d{1,3}))?|\\s+(\\d{1,3})(?:' + SEP_R + '(\\d{1,3}))?)?(?!\\d)', 'gi');
  const VERSE_ONLY = /\b(?:(?:chapter\s+(\d{1,3})\s*,?\s+)?(?:verse|verses)\s+(\d{1,3})(?:(?:\s*(?:-|–)\s*|\s+(?:to|through|till|and)\s+(?:verse\s+)?)(\d{1,3}))?)(?!\d)/gi;

  function normalize(text) {
    let t = ' ' + String(text).toLowerCase().replace(/[“”"’']/g, '').replace(/(\d)(st|nd|rd|th)\b/g, '$1') + ' ';
    // "first/second/third" mean 1/2/3 only before a book name (First Corinthians), not in ordinary speech ("first we see…")
    const NB = '(?=\\s+(?:book\\s+of\\s+)?(?:corinthians|cor|thessalonians|thess|thes|timothy|tim|peter|pet|pt|john|jn|jhn|kings|kgs|samuel|sam|sm|chronicles|chron|chr|letter))';
    t = t.replace(new RegExp('\\b(first|1st)\\b' + NB, 'g'), '1').replace(new RegExp('\\b(second|2nd)\\b' + NB, 'g'), '2').replace(new RegExp('\\b(third|3rd)\\b' + NB, 'g'), '3');
    // "the fifth verse" → "verse 5"
    t = t.replace(new RegExp('\\b(?:(' + Object.keys(TENS).join('|') + ')[\\s-]+)?(' + Object.keys(ORD).join('|') + ')\\s+verse\\b', 'g'), (m0, tn, w) => 'verse ' + ((tn ? TENS[tn] : 0) + ORD[w]));
    t = wordsToDigits(t);
    return t;
  }
  function bookIndex(pre, name) {
    const key = name.toLowerCase().replace(/\s+/g, ' ');
    let idx = nameMap.get(key);
    const p = pre ? ({ i: 1, ii: 2, iii: 3 }[pre.toLowerCase()] || parseInt(pre, 10)) : 0;
    if (typeof idx === 'string') { const base = idx.slice(2); if (!p || p > 2) return -1; return NUMBERED[base][p - 1]; }
    if (idx === 42 && p >= 1 && p <= 3) return [61, 62, 63][p - 1]; // 1/2/3 John
    return idx == null ? -1 : idx;
  }
  /* Find scripture references in text. ctx = {book, chapter} last reference (for "verse 17" follow-ups). */
  function findRefs(text, ctx, opts) {
    opts = opts || {};
    const t = normalize(text), out = [];
    FULL.lastIndex = 0; let m;
    const taken = [];
    while ((m = FULL.exec(t))) {
      const b = bookIndex(m[1], m[2]); if (b < 0) continue;
      let ch = +m[3], v1 = m[4] ? +m[4] : (m[6] ? +m[6] : 0), v2 = m[5] ? +m[5] : (m[7] ? +m[7] : 0);
      if (ONE_CHAPTER.has(b) && !v1) { v1 = ch; ch = 1; }
      // a bare book name + one small number, e.g. "the mark 2 people", is too unsure without a verse
      const strong = v1 > 0 || /chapter/.test(m[0]);
      out.push({ book: b, chapter: ch, verse: v1 || 0, to: v2 && v2 > v1 ? v2 : 0, at: m.index, end: m.index + m[0].length, strong, raw: m[0].trim() });
      taken.push([m.index, m.index + m[0].length]);
    }
    // one-chapter books said with "verse": "Jude verse 24", "third John verse 2"
    const ONE = new RegExp('\\b' + PRE + '(' + BOOK_RE + ')\\b\\s+(?:verse|verses|v)\\s+(\\d{1,3})(?:' + SEP_R + '(\\d{1,3}))?(?!\\d)', 'gi');
    while ((m = ONE.exec(t))) {
      if (taken.some(([a, z]) => m.index < z && m.index + m[0].length > a)) continue;
      const b = bookIndex(m[1], m[2]); if (b < 0 || !ONE_CHAPTER.has(b)) continue;
      out.push({ book: b, chapter: 1, verse: +m[3], to: m[4] && +m[4] > +m[3] ? +m[4] : 0, at: m.index, end: m.index + m[0].length, strong: true, raw: m[0].trim() });
      taken.push([m.index, m.index + m[0].length]);
    }
    // "Genesis 5. Verse 5." / "Genesis 5, starting from verse 5": a verse said soon after a chapter
    VERSE_ONLY.lastIndex = 0;
    while ((m = VERSE_ONLY.exec(t))) {
      if (taken.some(([a, z]) => m.index < z && m.index + m[0].length > a)) continue;
      const prev = out.filter(r => !r.verse && r.end <= m.index && m.index - r.end <= 40).pop();
      if (!prev || m[1]) continue;
      prev.verse = +m[2]; prev.to = m[3] && +m[3] > +m[2] ? +m[3] : 0; prev.end = m.index + m[0].length; prev.strong = true; prev.raw += ' … ' + m[0].trim();
      taken.push([m.index, m.index + m[0].length]);
    }
    if (ctx && ctx.book != null && opts.follow !== false) {
      VERSE_ONLY.lastIndex = 0;
      while ((m = VERSE_ONLY.exec(t))) {
        if (taken.some(([a, z]) => m.index < z && m.index + m[0].length > a)) continue;
        // ignore "verse 3" said right after a book name was matched in this same text, which FULL already handled
        out.push({ book: ctx.book, chapter: m[1] ? +m[1] : ctx.chapter, verse: +m[2], to: m[3] && +m[3] > +m[2] ? +m[3] : 0, at: m.index, end: m.index + m[0].length, strong: true, follow: true, raw: m[0].trim() });
      }
    }
    out.sort((a, b) => a.at - b.at);
    out.textLength = t.length;
    return out;
  }
  function refLabel(r) {
    return BOOKS[r.book] + ' ' + r.chapter + (r.verse ? ':' + r.verse + (r.to ? '–' + r.to : '') : '');
  }
  /* Look a reference up in a Bible. Returns {ok, verses:[{n,text}], label} */
  function lookup(bible, r) {
    const b = bible && bible.books[r.book]; if (!b) return { ok: false, why: 'This Bible is not loaded.' };
    const c = b[r.chapter - 1]; if (!c) return { ok: false, why: BOOKS[r.book] + ' has ' + b.length + ' chapters.' };
    if (!r.verse) return { ok: false, why: 'No verse given.' };
    if (r.verse > c.length) return { ok: false, why: BOOKS[r.book] + ' ' + r.chapter + ' has ' + c.length + ' verses.' };
    const last = Math.min(r.to || r.verse, c.length, r.verse + 39);
    const verses = []; for (let v = r.verse; v <= last; v++) verses.push({ n: v, text: c[v - 1] });
    return { ok: true, verses, label: refLabel({ ...r, to: last > r.verse ? last : 0 }) };
  }
  /* Parse what someone typed into the search box ("jn 3 16", "Romans 8:28-30", "1 cor 13 4") */
  function parseTyped(s) {
    const r = findRefs(s, null, { follow: false });
    return r.length ? r[0] : null;
  }

  /* ---------------- lower third ---------------- */
  const DEFAULT_STYLE = {
    theme: 'gold', position: 'bottom', width: 86, offsetY: 6, font: "'Segoe UI', Arial, sans-serif", refFont: "Georgia, 'Times New Roman', serif",
    textSize: 38, refSize: 30, minTextSize: 22, maxLines: 4, textColor: '#ffffff', refColor: '#f2c14e', accent: '#c9a227',
    bg: '#0b1a2e', bgOpacity: 88, radius: 14, showVersion: true, upperRef: false, align: 'left', anim: 'slide', autoHide: 0, logo: '', logoSize: 64, shadow: true, verseNums: true, template: 'lively', palette: 'navy', motion: 2, photo: '', picShape: 'round', showPic: true, customColours: false, namePosition: 'bottom', picPlace: 'out', iconColours: 'brand', side: '', picSize: 100, socBg: 'box', bgFx: 'mix', picIn: 'pop', picLoop: 'none', badge: 'logo', service: '', looks: {}
  };
  // each kind of lower third (scripture, names, social media, lyrics) can have its own look
  const LAYER_KEYS = ['template', 'palette', 'logo', 'photo', 'showPic', 'picShape', 'picPlace', 'motion', 'textSize', 'width', 'position', 'font', 'bgOpacity', 'side', 'iconColours', 'align', 'maxLines', 'picSize', 'socBg', 'bgFx', 'picIn', 'picLoop', 'badge', 'service', 'lyrBg'];
  const LAYER_DEFAULTS = { name: { position: 'bottom' }, social: { position: 'top', side: 'right' }, sermon: { palette: 'navygold', width: 70 }, lyrics: { align: 'center', showPic: false, width: 84, maxLines: 3 } };
  function layerStyle(st, layer) {
    st = st || {}; const out = Object.assign({}, DEFAULT_STYLE, st), d = LAYER_DEFAULTS[layer] || {};
    Object.keys(d).forEach(key => { out[key] = d[key]; });
    if (layer === 'name' && st.namePosition) out.position = st.namePosition;
    if (layer === 'lyrics') out.position = st.position || 'bottom';
    return Object.assign(out, (st.looks || {})[layer] || {});
  }
  const THEMES = {
    gold: { bg: '#0b1a2e', accent: '#c9a227', refColor: '#f2c14e', textColor: '#ffffff', bgOpacity: 88 },
    royal: { bg: '#2a0f4a', accent: '#d4af37', refColor: '#ffd86b', textColor: '#ffffff', bgOpacity: 90 },
    clean: { bg: '#ffffff', accent: '#1d4ed8', refColor: '#1d4ed8', textColor: '#111827', bgOpacity: 94 },
    dark: { bg: '#000000', accent: '#ffffff', refColor: '#ffffff', textColor: '#f3f4f6', bgOpacity: 70 },
    green: { bg: '#06281f', accent: '#22c55e', refColor: '#86efac', textColor: '#ffffff', bgOpacity: 88 }
  };
  function hexA(hex, a) { const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h, 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
  const escH = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /* Draw (or update) the lower third inside `root`. data = {ref, version, text} or null to hide. */
  function renderLT(root, data, st, scale) {
    st = Object.assign({}, DEFAULT_STYLE, st || {}); scale = scale || 1;
    // the animated TPN designs (tpn-lt.js)
    // the full-screen live screen made from a picture (tpn-lt.js)
    if ((data && data.kind === 'screen') || (!data && root.querySelector('.tscr'))) {
      const key = data ? JSON.stringify([Object.assign({}, data, { pic: (data.pic || '').length + ':' + (data.pic || '').slice(-40), bg: (data.bg || '').length + ':' + (data.bg || '').slice(-40) }), root.clientWidth, root.clientHeight]) : '';
      if (key && root.__tplKey === key) return; root.__tplKey = key;
      if (g.CWTPN && g.CWTPN.renderScreen) g.CWTPN.renderScreen(root, data); return;
    }
    // scrolls: a Strong's word, or a sermon title with a scroll design (tpn-lt.js)
    const scr = data && (data.kind === 'scroll' || (data.kind === 'sermon' && /^scroll-/.test(data.design || '')));
    if (scr || (!data && root.querySelector('.tsc:not(.out)'))) {
      root.querySelectorAll('.cwlt, .tpl, .tsm').forEach(x => x.remove());
      const key = data ? JSON.stringify([data, st.palette, st.position, st.offsetY, st.width, st.textSize, root.clientWidth]) : '';
      if (key && root.__tplKey === key) return; root.__tplKey = key;
      if (g.CWTPN) g.CWTPN.renderScroll(root, data && Object.assign({}, data, { design: String(data.design || '').replace('scroll-', '') }), st); return;
    }
    if (data) root.querySelectorAll('.tsc').forEach(x => x.remove());
    // sermon / message titles (tpn-lt.js)
    if ((data && data.kind === 'sermon') || (!data && root.querySelector('.tsm'))) {
      const old = root.querySelector('.cwlt'); if (old) old.remove();
      const key = data ? JSON.stringify([data, st, root.clientWidth]) : '';
      if (key && root.__tplKey === key) return; root.__tplKey = key;
      if (g.CWTPN) g.CWTPN.renderSermon(root, data, st); return;
    }
    // lyrics have their own music backgrounds (tpn-lt.js)
    if ((data && data.kind === 'lyrics') || (!data && root.querySelector('.tly'))) {
      const old = root.querySelector('.cwlt'); if (old) old.remove(); const ot = root.querySelector('.tpl'); if (ot) ot.remove();
      const ls = Object.assign({}, st); if (!ls.lyrBg) ls.lyrBg = ls.socBg === 'none' ? 'none' : 'stage';
      const key = data ? JSON.stringify([data, ls.lyrBg, ls.palette, ls.motion, ls.position, ls.offsetY, ls.side, ls.width, ls.textSize, ls.maxLines, ls.align, ls.font, root.clientWidth]) : '';
      if (key && root.__tplKey === key) return; root.__tplKey = key;
      if (g.CWTPN) g.CWTPN.renderLyrics(root, data, ls); return;
    }
    // social media designs (tpn-lt.js)
    if ((data && data.kind === 'social') || (!data && root.querySelector('.tps'))) {
      const old = root.querySelector('.cwlt'); if (old) old.remove();
      const key = data ? JSON.stringify([data, st.template, st.palette, st.motion, st.logo, st.position, st.offsetY, st.side, st.iconColours, st.textSize, st.picSize, st.socBg, st.bgFx, root.clientWidth]) : '';
      if (key && root.__tplKey === key) return; root.__tplKey = key;
      if (g.CWTPN) g.CWTPN.renderSocial(root, data, st, st.template === 'plain'); return;
    }
    if (st.template === 'lively') st.template = st.palette || 'navy';
    if (st.template && st.template !== 'simple' && st.template !== 'plain' && g.CWTPN) {
      const old = root.querySelector('.cwlt'); if (old) old.remove();
      const key = data ? JSON.stringify([data, st.template, st.motion, st.logo, st.photo, st.picShape, st.picPlace, st.picSize, st.side, st.bgFx, st.picIn, st.picLoop, st.socBg, st.showPic, st.badge, st.service, st.align, st.verseNums, st.position, st.offsetY, st.width, st.textSize, st.maxLines, root.clientWidth]) : '';
      if (key && root.__tplKey === key) return; root.__tplKey = key;
      const d = data ? Object.assign({ kind: 'verse' }, data) : null;
      if (d && d.kind === 'verse' && st.showVersion && d.version && !d.small) d.small = d.version;
      g.CWTPN.render(root, d, st); return;
    }
    { const t = root.querySelector('.tpl'); if (t) t.remove(); root.__tplKey = ''; }
    // plain style: take its colours from the chosen colour set
    const pal = g.CWTPN && g.CWTPN.PALETTES[st.palette];
    if (pal && !st.customColours) Object.assign(st, { bg: pal.a, accent: pal.line, refColor: pal.small === '#1d4ed8' ? pal.line : pal.small, textColor: pal.text });
    if (data && data.kind === 'lyrics') data = { ref: data.ref || '', version: '', text: data.text || '' };
    else if (data && data.kind && data.kind !== 'verse') data = { ref: (data.small ? data.small + ' · ' : '') + (data.names ? data.names.map(n => n.name).join('  |  ') : data.ref || ''), version: '', text: data.sub || '' };
    let box = root.querySelector('.cwlt');
    if (!box) { box = document.createElement('div'); box.className = 'cwlt'; box.innerHTML = '<div class="cwlt-in"><img class="cwlt-logo" alt=""><div class="cwlt-body"><div class="cwlt-ref"></div><div class="cwlt-text"></div></div></div>'; root.appendChild(box); }
    const W = root.clientWidth || 1920, H = root.clientHeight || 1080, k = (W / 1920) * scale;
    const pos = st.position, side = st.side || 'center';
    Object.assign(box.style, {
      position: 'absolute', left: side === 'left' ? '4%' : side === 'right' ? 'auto' : '50%', right: side === 'right' ? '4%' : 'auto', width: st.width + '%', maxWidth: '92%', boxSizing: 'border-box',
      top: pos === 'top' ? st.offsetY + '%' : pos === 'center' ? '50%' : 'auto', bottom: pos === 'bottom' ? st.offsetY + '%' : 'auto',
      transition: 'opacity .45s ease, transform .45s ease'
    });
    const inner = box.querySelector('.cwlt-in');
    Object.assign(inner.style, {
      display: 'flex', alignItems: 'center', gap: 22 * k + 'px', padding: (22 * k) + 'px ' + (30 * k) + 'px',
      background: hexA(st.bg, st.bgOpacity / 100), borderRadius: st.radius * k + 'px', borderLeft: (st.align === 'center' ? 0 : 8 * k) + 'px solid ' + st.accent,
      borderTop: st.align === 'center' ? (5 * k) + 'px solid ' + st.accent : '0', boxShadow: st.shadow ? '0 ' + 10 * k + 'px ' + 40 * k + 'px rgba(0,0,0,.35)' : 'none'
    });
    const logo = box.querySelector('.cwlt-logo');
    let wordEl = box.querySelector('.cwlt-word');
    const useWord = st.showPic !== false && st.badge === 'service' && st.service && g.CWTPN;
    if (useWord) {
      if (!wordEl) { wordEl = document.createElement('div'); wordEl.className = 'cwlt-word'; logo.after(wordEl); }
      const wh = Math.max(84, st.logoSize * 1.35) * (+st.picSize || 100) / 100 * k;
      wordEl.innerHTML = g.CWTPN.wordmark(st.service, st.accent, wh, st.accent);
      Object.assign(wordEl.style, { display: 'flex', alignItems: 'center', flex: '0 0 auto', alignSelf: 'stretch', paddingRight: 22 * k + 'px', borderRight: (2.5 * k) + 'px solid ' + st.accent });
      wordEl.firstChild.style.animation = ''; g.CWTPN.picFx(document.createElement('span'), wordEl.firstChild, st, k, 0);
    } else if (wordEl) wordEl.style.display = 'none';
    const pic = st.showPic === false || useWord ? '' : (st.logo || 'tpn-logo.png');
    logo.style.display = pic ? 'block' : 'none'; if (pic && logo.getAttribute('src') !== pic) logo.src = pic;
    const sh = st.picShape || 'round';
    const lsz = st.logoSize * (+st.picSize || 100) / 100;
    Object.assign(logo.style, { width: (sh === 'rect' ? 1.4 : 1) * lsz * k + 'px', height: lsz * k + 'px', objectFit: sh === 'cutout' ? 'contain' : 'cover', flex: '0 0 auto',
      borderRadius: sh === 'round' ? '50%' : sh === 'rect' ? 8 * k + 'px' : '0', border: sh === 'cutout' ? '0' : (2.5 * k) + 'px solid ' + st.accent });
    logo.style.animation = ''; if (g.CWTPN && pic) g.CWTPN.picFx(document.createElement('span'), logo, st, k, 0);
    if (st.socBg === 'none') { inner.style.background = 'none'; inner.style.boxShadow = 'none'; inner.style.borderLeft = '0'; inner.style.borderTop = '0'; }
    const body = box.querySelector('.cwlt-body'); body.style.flex = '1'; body.style.minWidth = '0'; body.style.textAlign = st.align;
    const ref = box.querySelector('.cwlt-ref'), tx = box.querySelector('.cwlt-text');
    Object.assign(ref.style, { font: '700 ' + st.refSize * k + 'px/1.15 ' + st.refFont, color: st.refColor, marginBottom: 8 * k + 'px', textTransform: st.upperRef ? 'uppercase' : 'none', letterSpacing: st.upperRef ? '.04em' : '0', textShadow: st.shadow ? '0 2px 8px rgba(0,0,0,.35)' : 'none' });
    Object.assign(tx.style, { color: st.textColor, lineHeight: '1.32', fontFamily: st.font, fontWeight: '500', textShadow: st.socBg === 'none' ? '0 2px 4px #000, 0 0 12px #000d' : st.shadow && st.bgOpacity < 60 ? '0 2px 6px rgba(0,0,0,.6)' : 'none', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' });
    if (data) {
      ref.innerHTML = escH(data.ref || '') + (st.showVersion && data.version ? ' <span style="opacity:.75;font-weight:600;font-size:.62em;letter-spacing:.06em">' + escH(data.version) + '</span>' : '');
      ref.style.display = data.ref ? 'block' : 'none'; ref.style.marginBottom = data.text ? 8 * k + 'px' : '0';
      tx.innerHTML = escH(data.text || '').replace(/\[(\d+)\]/g, st.verseNums ? '<sup style="color:' + st.refColor + ';font-size:.6em;font-weight:700;margin-right:.2em">$1</sup>' : '').replace(/\[([^\]]*[^\]\d][^\]]*)\]/g, '<span style="color:' + st.refColor + '">[$1]</span>');
      // shrink the text until it fits in the allowed lines
      let size = st.textSize * k; tx.style.fontSize = size + 'px';
      const maxH = () => size * 1.32 * st.maxLines + 2;
      let guard = 40; while (tx.scrollHeight > maxH() && size > st.minTextSize * k && guard--) { size -= 1.5 * k; tx.style.fontSize = size + 'px'; }
      tx.style.maxHeight = maxH() + 'px'; tx.style.overflow = 'hidden';
    }
    const shown = !!data;
    const hiddenT = st.anim === 'fade' ? '' : pos === 'top' ? ' translateY(-30px)' : ' translateY(30px)';
    box.style.transform = (side === 'center' ? 'translateX(-50%)' : '') + (pos === 'center' ? ' translateY(-50%)' : '') + (shown ? '' : hiddenT);
    box.style.opacity = shown ? '1' : '0';
    box.setAttribute('aria-hidden', shown ? 'false' : 'true');
  }

  /* ---------------- tiny SHA-256 (OBS pages are not always allowed crypto.subtle) ---------------- */
  function sha256(bytes) {
    const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n); m.set(bytes); m[l] = 0x80;
    const bits = l * 8; for (let i = 0; i < 4; i++) m[n - 1 - i] = (bits >>> (8 * i)) & 255; m[n - 5] = Math.floor(bits / 4294967296) & 255;
    const w = new Uint32Array(64), r = (x, y) => (x >>> y) | (x << (32 - y));
    for (let o = 0; o < n; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = (m[o + 4 * i] << 24) | (m[o + 4 * i + 1] << 16) | (m[o + 4 * i + 2] << 8) | m[o + 4 * i + 3];
      for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, b, c, d, e, f, g2, h] = H;
      for (let i = 0; i < 64; i++) { const S1 = r(e, 6) ^ r(e, 11) ^ r(e, 25), ch = (e & f) ^ (~e & g2), t1 = (h + S1 + ch + K[i] + w[i]) | 0, S0 = r(a, 2) ^ r(a, 13) ^ r(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0; h = g2; g2 = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0; }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g2; H[7] += h;
    }
    const out = new Uint8Array(32); for (let i = 0; i < 8; i++) { out[4 * i] = H[i] >>> 24; out[4 * i + 1] = H[i] >>> 16 & 255; out[4 * i + 2] = H[i] >>> 8 & 255; out[4 * i + 3] = H[i] & 255; }
    return out;
  }
  const utf8 = s => new TextEncoder().encode(s);
  const b64 = u8 => btoa(String.fromCharCode.apply(null, u8));

  /* ---------------- OBS WebSocket (v5, built into OBS 28 and newer) ---------------- */
  function OBSLink(opts) {
    const self = { ok: false, onEvent: null, onState: null };
    let ws = null, tries = 0, closedByUs = false, reqId = 0;
    function state(s, why) { self.ok = s === 'ok'; self.onState && self.onState(s, why); }
    function connect() {
      closedByUs = false; state('connecting');
      try { ws = new WebSocket('ws://' + (opts.host || '127.0.0.1') + ':' + (opts.port || 4455)); } catch (e) { state('error', e.message); return retry(); }
      ws.onmessage = ev => {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.op === 0) {
          const ident = { rpcVersion: 1, eventSubscriptions: opts.events || 1 /* general (custom events) */ };
          if (m.d.authentication) {
            if (!opts.password) { state('error', 'OBS asks for a password. Type it in Settings.'); closedByUs = true; ws.close(); return; }
            const secret = b64(sha256(utf8(opts.password + m.d.authentication.salt)));
            ident.authentication = b64(sha256(utf8(secret + m.d.authentication.challenge)));
          }
          ws.send(JSON.stringify({ op: 1, d: ident }));
        } else if (m.op === 2) { tries = 0; state('ok'); }
        else if (m.op === 7 && m.d && pending[m.d.requestId]) { const p = pending[m.d.requestId]; delete pending[m.d.requestId]; (m.d.requestStatus && m.d.requestStatus.result ? p.ok : p.no)(m.d); }
        else if (m.op === 5 && m.d.eventType !== 'CustomEvent') { self.onObsEvent && self.onObsEvent(m.d.eventType, m.d.eventData || {}); }
        else if (m.op === 5 && m.d.eventType === 'CustomEvent' && m.d.eventData && m.d.eventData.app === 'cwscripture') { self.onEvent && self.onEvent(m.d.eventData); }
      };
      ws.onclose = ev => {
        const why = ev.code === 4009 ? 'Wrong OBS password.' : ev.code === 4008 || ev.code === 4007 ? 'OBS refused the connection.' : '';
        if (why) { closedByUs = true; state('error', why); return; }
        if (closedByUs) return; // we closed it ourselves (e.g. password missing): keep the message shown
        state('off'); retry();
      };
      ws.onerror = () => { };
    }
    function retry() { tries++; setTimeout(() => { if (!closedByUs) connect(); }, Math.min(10000, 1000 * tries)); }
    self.send = data => { if (!ws || ws.readyState !== 1 || !self.ok) return false; ws.send(JSON.stringify({ op: 6, d: { requestType: 'BroadcastCustomEvent', requestId: 'cw' + (++reqId), requestData: { eventData: Object.assign({ app: 'cwscripture' }, data) } } })); return true; };
    const pending = {};
    // ask CW Studio to do something (e.g. add a source) and wait for the answer
    self.request = (type, data) => new Promise((ok, no) => {
      if (!ws || ws.readyState !== 1 || !self.ok) return no({ requestStatus: { comment: 'Not linked to CW Studio yet.' } });
      const id = 'cwr' + (++reqId); pending[id] = { ok, no };
      ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data || {} } }));
      setTimeout(() => { if (pending[id]) { delete pending[id]; no({ requestStatus: { comment: 'No answer from CW Studio.' } }); } }, 8000);
    });
    self.close = () => { closedByUs = true; ws && ws.close(); };
    self.reconnect = o => { Object.assign(opts, o || {}); self.close(); setTimeout(connect, 200); };
    connect();
    return self;
  }

  g.CW = { ALIAS, NUMBERED, layerStyle, LAYER_KEYS, BOOKS, findRefs, refLabel, lookup, parseTyped, normalize, renderLT, DEFAULT_STYLE, THEMES, OBSLink, sha256, b64, utf8 };
})(window);
