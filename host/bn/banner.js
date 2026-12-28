/* Service banners (CCW Studios Host): eight designs drawn on a canvas, 1080 x 1350.
   The finished banner is saved as one picture, so every phone shows it exactly as it was made. */
(() => {
const W = 1080, H = 1350, NAME = 'Sir Theophilus Newman', DIR = 'bn/';
// photos that come with the app: head position (x, y), head width and picture size, so each design places the person well
const LIB = {
  cm2: { f: 'cm2.webp', w: 1072, h: 1920, x: 403, y: 677, k: 203, cut: 1 }, cm5: { f: 'cm5.webp', w: 1072, h: 1920, x: 395, y: 607, k: 200, cut: 1 }, cm13: { f: 'cm13.webp', w: 1072, h: 1920, x: 311, y: 493, k: 195, cut: 1 },
  c21: { f: 'c21.webp', w: 1080, h: 1920, x: 443, y: 724, k: 186, cut: 1 }, c22: { f: 'c22.webp', w: 1080, h: 1920, x: 242, y: 803, k: 173, cut: 1 }, sh: { f: 'sh.webp', w: 941, h: 1672, x: 287, y: 216, k: 158, cut: 1 },
  pm2: { f: 'pm2.webp', x: 403, y: 677, k: 203 }, pm9: { f: 'pm9.webp', x: 344, y: 535, k: 200 }, pm13: { f: 'pm13.webp', x: 311, y: 493, k: 195 }, p21: { f: 'p21.webp', x: 443, y: 724, k: 186 }, p22: { f: 'p22.webp', x: 242, y: 803, k: 173 }, p28: { f: 'p28.webp', x: 352, y: 973, k: 150 } };
const NAMES = { 1: 'Big word', 2: 'Full photo', 3: 'Side word', 4: 'Three photos', 5: 'Studio colour', 6: 'Black and gold', 7: 'Magazine cover', 8: 'Two portraits' };
const CUT = { 1: 1, 5: 1, 6: 1, 7: 1, 8: 1 }, SLOTS = { 4: ['Left', 'Middle', 'Right'], 8: ['Behind', 'In front'] };
const START = { mid: { 1: ['cm13'], 2: ['pm2'], 3: ['pm9'], 4: ['pm2', 'pm13', 'pm9'], 5: ['cm2'], 6: ['cm13'], 7: ['cm5'], 8: ['cm13', 'cm2'] }, sac: { 1: ['c21'], 2: ['p22'], 3: ['p28'], 4: ['p21', 'p28', 'p22'], 5: ['c21'], 6: ['sh'], 7: ['sh'], 8: ['c22', 'sh'] } };
const COL = { mid: { 1: '#55673f', 2: '#15110e', 3: '#1d3b63', 4: '#7a2f22', 5: '#2f6396', 6: '#5a5752', 7: '#9b3b22', 8: '#a8472a' }, sac: { 1: '#7d5228', 2: '#12152a', 3: '#5b1f2a', 4: '#1f2b6b', 5: '#2c2a86', 6: '#5a5752', 7: '#23356e', 8: '#23356e' } };
const SW = ['#2f6396', '#23356e', '#2c2a86', '#4d2a7a', '#5b1f2a', '#a8472a', '#7a2f22', '#7d5228', '#55673f', '#1c5a4c', '#5a5752', '#15110e'];
const setOf = n => /sacred|sabbath|convocation|pneuma/i.test(n || '') ? 'sac' : 'mid';
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => { a = rgb(a); b = rgb(b); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); }, al = (h, a) => 'rgba(' + rgb(h).join(',') + ',' + a + ')';

/* ---- lettering ---- */
let fontsP = null;
const fonts = () => fontsP || (fontsP = Promise.all([['bnLG', 'lg'], ['bnYT', 'yt'], ['bnGL', 'gl'], ['bnBS', 'bs'], ['bnAR', 'ar', { weight: '100 900', stretch: '62% 125%' }], ['bnBW', 'bw'], ['bnMC', 'mc'], ['bnPF', 'pf']].map(async ([n, f, d]) => { const x = new FontFace(n, 'url(' + DIR + f + '.woff2)', d || {}); await x.load(); document.fonts.add(x); })).catch(e => { fontsP = null; throw e; }));
/* ---- photos ---- */
const cache = new Map();
const pic = src => new Promise((ok, no) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('photo')); i.src = src; });
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function measure(c) { // where the person is in a photo without a background: found from the see-through part
  const s = Math.min(1, 220 / c.width), t = canvas(Math.round(c.width * s), Math.round(c.height * s)), x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, t.width, t.height);
  const d = x.getImageData(0, 0, t.width, t.height).data; let clear = 0, l = t.width, r = 0, top = -1, bot = 0; const rows = [];
  for (let y = 0; y < t.height; y++) { let a = t.width, b = -1, n = 0; for (let q = 0; q < t.width; q++) { if (d[(y * t.width + q) * 4 + 3] > 128) { n++; if (q < a) a = q; if (q > b) b = q; } else clear++; } rows.push([a, b, n]); if (n > 2) { if (top < 0) top = y; bot = y; l = Math.min(l, a); r = Math.max(r, b); } }
  if (clear < t.width * t.height * .06 || top < 0) return { cut: 0 };
  const hh = Math.max(4, (bot - top) * .13), R = rows.slice(top, Math.round(top + hh)).filter(q => q[2] > 2).sort((a, b) => a[2] - b[2]), m = R[Math.floor(R.length * .7)] || [l, r, r - l];
  return { cut: 1, x: (m[0] + m[1]) / 2 / s, y: (top + hh * .6) / s, k: Math.max(8, m[2]) / s, l: l / s, r: r / s, b: bot / s };
}
async function photo(u) { // u: a library name, or the address of an uploaded picture
  if (cache.has(u)) return cache.get(u);
  const L = LIB[u], p = (async () => { const i = await pic(L ? DIR + L.f : u), c = canvas(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); const m = measure(c); return { c, tone: new Map(), ...m, ...(L ? { x: L.x, y: L.y, k: L.k } : {}) }; })();
  cache.set(u, p); p.catch(() => cache.delete(u)); return p;
}
function tone(P, sat, con, bri) { // colour strength, contrast and brightness, done by hand because iPhones cannot do it on a canvas
  const key = [sat, con, bri].map(v => v.toFixed(2)).join(); if (P.tone.has(key)) return P.tone.get(key); if (P.tone.size > 2) P.tone.clear();
  const c = canvas(P.c.width, P.c.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(P.c, 0, 0); const D = x.getImageData(0, 0, c.width, c.height), d = D.data;
  for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const g = .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]; for (let j = 0; j < 3; j++) d[i + j] = ((g + (d[i + j] - g) * sat - 127.5) * con + 127.5) * bri; }
  x.putImageData(D, 0, 0); P.tone.set(key, c); return c;
}
let grainC = null; const grain = () => { if (grainC) return grainC; const c = canvas(360, 450), x = c.getContext('2d'), D = x.createImageData(360, 450); for (let i = 0; i < D.data.length; i += 4) { const v = 128 + (Math.random() + Math.random() - 1) * 62; D.data[i] = D.data[i + 1] = D.data[i + 2] = v; D.data[i + 3] = 255; } x.putImageData(D, 0, 0); return grainC = c; };

/* ---- drawing ---- */
async function draw(cv, ban, scale = 1) {
  await fonts(); const n = ban.d, bri = (ban.b || 100) / 100, c = ban.c || '#2f6396', ps = await Promise.all((ban.p || []).map(p => photo(p.u)));
  const o = canvas(Math.round(W * scale), Math.round(H * scale)), g = o.getContext('2d'); g.scale(scale, scale);
  const fill = (s, x = 0, y = 0, w = W, h = H) => { g.fillStyle = s; g.fillRect(x, y, w, h); };
  const down = (...st) => { const G = g.createLinearGradient(0, 0, 0, H); st.forEach(([p, q]) => G.addColorStop(p, q)); return G; };
  const glow = (x, y, r, ...st) => { const G = g.createRadialGradient(x, y, 0, x, y, r); st.forEach(([p, q]) => G.addColorStop(p, q)); return G; };
  const wide = (t, f, sp) => { g.font = f; return g.measureText(t).width + sp * Math.max(0, [...t].length - 1); };
  const word = (t, x, y, f, col, { a = 'left', sp = 0 } = {}) => { if (!t) return; g.fillStyle = col; g.textBaseline = 'alphabetic'; const w = wide(t, f, sp); let q = a === 'center' ? x - w / 2 : a === 'right' ? x - w : x; g.textAlign = 'left'; if (!sp) return g.fillText(t, q, y); for (const ch of t) { g.fillText(ch, q, y); q += g.measureText(ch).width + sp; } };
  const fit = (t, fam, max, big, sp = 0) => { const w = wide(t, fam(100), sp * 100) / 100; return Math.min(big, max / (w || 1)); }; // the largest size that still fits
  const person = (i, X, Y, K, sat, con, b, shadow) => { // a person without a background, placed by the head
    const P = ps[i], p = ban.p[i]; if (!P) return; const im = tone(P, sat, con, b * bri), z = (p.z || 1);
    if (!P.cut) return cover(i, 0, 0, W, H, X, Y, K, sat, con, b);
    let k = K / P.k; let L = X - P.x * k, T = Y - P.y * k; // a side that was cut by the photo's edge is kept outside the banner
    const lib = P.l !== undefined; if (lib && P.l < P.c.width * .035) L = Math.min(L, -P.l * k); if (lib && P.r > P.c.width * .965) L = Math.max(L, W - P.r * k + 2);
    const cx = L + P.x * k, cy = T + P.y * k; k *= z; g.save(); if (shadow) { g.shadowColor = 'rgba(0,0,0,.34)'; g.shadowBlur = 40 * scale; g.shadowOffsetY = 10 * scale; } g.drawImage(im, cx - P.x * k + (p.x || 0), cy - P.y * k + (p.y || 0), P.c.width * k, P.c.height * k); g.restore(); };
  const cover = (i, bx, by, bw, bh, X, Y, K, sat, con, b) => { // an ordinary photo filling a box
    const P = ps[i], p = ban.p[i]; if (!P) return; const im = tone(P, sat, con, b * bri), iw = P.c.width, ih = P.c.height, min = Math.max(bw / iw, bh / ih); let k = P.k && !P.cut ? Math.max(min, K / P.k) : min; const fx = P.x || iw / 2, fy = P.y || ih * .36; k = Math.max(min, k * (p.z || 1));
    let L = X - fx * k + (p.x || 0), T = Y - fy * k + (p.y || 0); L = Math.min(bx, Math.max(bx + bw - iw * k, L)); T = Math.min(by, Math.max(by + bh - ih * k, T));
    g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip(); g.drawImage(im, L, T, iw * k, ih * k); g.restore(); };
  const text = String(ban.w || '').trim().replace(/\s+/g, ' '), ws = text.split(' '), B = ws.length > 1 ? ws.pop() : '', A = ws.join(' '), small = String(ban.s || '').trim(), who = small.replace(/^with\s+/i, ''), U = s => s.toUpperCase();
  const BW = s => '600 ' + s + 'px bnBW', smalls = (t, x, y, s, col, a, max) => word(t, x, y, BW(Math.min(s, fit(t, BW, max, s))), col, { a });
  const speckle = () => { g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = .28; const q = grain(); for (let y = 0; y < H; y += 450) for (let x = 0; x < W; x += 360) g.drawImage(q, x, y); g.restore(); };
  if (n === 0) { fill('#0b0b0d'); cover(0, 0, 0, W, H, W / 2, H / 2, 0, 1, 1, 1); }
  else if (n === 1) {
    fill(glow(540, 640, 860, [0, mix(c, '#ffffff', .1)], [.5, mix(c, '#000000', .42)], [1, mix(c, '#000000', .74)])); const F = s => '400 ' + s + 'px bnLG', s = fit(U(A), F, 1010, 520); word(U(A), 540, 100 + s * .73, F(s), '#f3e5c4', { a: 'center' });
    person(0, 540, Math.max(430, 100 + s * .73 + 60), 240, .9, 1.03, .94); fill(down([0, al('#000000', 0)], [.58, al(mix(c, '#000000', .85), 0)], [.98, mix(c, '#000000', .85)]));
    if (B) { const Y = q => '400 ' + q + 'px bnYT', q = fit(B, Y, 640, 200); g.save(); g.translate(540, 1080); g.rotate(-.087); word(B, 0, 0, Y(q), '#f3b560', { a: 'center' }); g.restore(); } smalls(small, 540, 1210, 42, '#fff6e2', 'center', 900);
  } else if (n === 2) {
    cover(0, 0, 0, W, H, 330, 410, 252, .8, 1.06, .86); const k = mix('#0b0a0a', c, .3); fill(down([0, al(k, .5)], [.26, al(k, 0)], [.44, al(k, 0)], [.82, al(k, .92)], [1, k]));
    const F = s => '400 ' + s + 'px bnGL', s = Math.min(fit(A, F, 950, 206), B ? fit(B, F, 950, 206) : 999), y = small ? 1160 : 1230; if (B) { word(A, 64, y - s * .95, F(s), '#fbf3e4'); word(B, 64, y, F(s), '#fbf3e4'); } else word(A, 64, y, F(s), '#fbf3e4'); smalls(small, 70, 1246, 44, '#e9c48d', 'left', 940);
  } else if (n === 3) {
    fill(c); cover(0, 318, 0, 762, H, 640, 300, 190, .74, 1.05, .92); const G = down([0, al('#000000', 0)], [.6, al('#000000', 0)], [1, al(mix(c, '#000000', .55), .88)]); fill(G, 318, 0, 762, H);
    const F = s => '900 ' + s + 'px bnBS', s = fit(U(A), F, 1250, 380); g.save(); g.translate(159 + s * .36, 1300); g.rotate(-Math.PI / 2); word(U(A), 0, 0, F(s), '#f6e3bd'); g.restore();
    if (B) { const q = fit(U(B), F, 680, 128); word(U(B), 1028, who ? 1176 : 1236, F(q), '#ffffff', { a: 'right' }); } smalls(who, 1028, 1238, 40, '#ffffff', 'right', 680);
  } else if (n === 4) {
    fill('#efe5d2'); [0, 364, 728].forEach((x, i) => cover(i, x, 0, 352, 1010, x + 176, 330, 200, .74, 1.02, .94)); fill(c, 0, 1010, W, 340);
    const F = s => '850 expanded ' + s + 'px bnAR', s = fit(A, F, 980, 176, -.04); word(A, 540, 1186, F(s), '#f7ead0', { a: 'center', sp: -s * .04 }); smalls([B, small].filter(Boolean).join(' '), 540, 1272, 46, mix(c, '#ffe3b8', .82), 'center', 960);
  } else if (n === 5) {
    fill(glow(540, 560, 900, [0, c], [1, mix(c, '#000000', .42)])); const q = A.replace(/ /g, ''), a = A.includes(' ') ? A.split(' ')[0] : q.length > 5 || B ? q.slice(0, Math.floor(q.length / 2)) : q, b = A.includes(' ') ? A.split(' ').slice(1).join(' ') : a === q ? '' : q.slice(a.length);
    const F = s => '900 ' + s + 'px bnBS', s = Math.min(fit(U(a), F, 1020, 600), b ? fit(U(b), F, 1020, 600) : 600); const t = mix(c, '#ffffff', .15), y = 40 + s * .74; word(U(a), 540, y, F(s), t, { a: 'center' }); word(U(b), 540, y + s * .8, F(s), t, { a: 'center' });
    person(0, 545, 470, 236, .92, 1.01, .97, true); const k = mix(c, '#000000', .55); fill(down([0, al(k, 0)], [.62, al(k, 0)], [.92, al(k, .95)], [1, k])); const z = Math.min(fit(U(A), F, 560, 108), B ? fit(U(B), F, 560, 108) : 108);
    word(U(A), 64, B ? 1282 - z * .87 : 1282, F(z), '#ffffff'); if (B) word(U(B), 64, 1282, F(z), '#ffffff'); if (/^with\s/i.test(small)) smalls('with', 1016, 1234, 38, '#ffffff', 'right', 400); smalls(who, 1016, 1280, 38, '#ffffff', 'right', 440); speckle();
  } else if (n === 6) {
    fill('#0b0b0c'); fill(glow(500, 513, 760, [0, mix('#5a5752', c, .5)], [.45, mix('#2a2826', c, .2)], [1, '#0b0b0c'])); const sh = ban.p[0] && ban.p[0].u === 'sh'; person(0, sh ? 372 : 500, sh ? 300 : 390, sh ? 158 : 218, 0, 1.2, .88); fill(down([0, 'rgba(11,11,12,.4)'], [.25, 'rgba(11,11,12,0)'], [.5, 'rgba(11,11,12,0)'], [.8, 'rgba(11,11,12,.96)'], [1, '#0b0b0c']));
    const F = s => '400 ' + s + 'px bnMC', s = fit(U(text), F, 960, 92, .1); word(U(text), 540, 1128, F(s), '#f2e4c6', { a: 'center', sp: s * .1 }); smalls(small, 540, 1200, 42, '#d3a55a', 'center', 900); speckle();
  } else if (n === 7) {
    fill(glow(540, 607, 950, [0, '#dccdb0'], [1, '#b89c70'])); const F = s => '900 ' + s + 'px bnPF', s = fit(A, F, 1010, 330, -.03); word(A, 540, 70 + s * .79, F(s), c, { a: 'center', sp: -s * .03 }); person(0, ps[0] && LIB[ban.p[0].u] && ban.p[0].u === 'sh' ? 353 : 420, 92 + s * .79 + 92, ban.p[0] && ban.p[0].u === 'sh' ? 163 : 226, .87, 1.02, .95);
    fill(down([0, 'rgba(51,34,15,0)'], [.72, 'rgba(51,34,15,0)'], [1, 'rgba(51,34,15,.92)'])); const q = fit(B, F, 560, 122, -.02); word(B, 58, 1262, F(q), '#fffaf0', { sp: -q * .02 }); smalls(who, 1022, 1258, 42, '#fffaf0', 'right', B ? 440 : 900); speckle();
  } else if (n === 8) {
    fill(c); person(0, 330, 430, 335, 0, 1.12, 1.6); g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = .86; fill(c); g.restore(); const k = mix(c, '#000000', .68); fill(down([0, al(k, 0)], [.35, al(k, 0)], [.86, k], [1, k]));
    const front = ban.p[1] && ban.p[1].u === 'sh'; person(1, front ? 535 : 715, front ? 335 : 395, front ? 134 : 192, .9, 1.01, .96); fill(down([0, al(k, 0)], [.6, al(k, 0)], [.9, k], [1, k]));
    const F = s => '900 ' + s + 'px bnBS', s = Math.min(fit(U(A), F, 965, 330), B ? fit(U(B), F, 965, 330) : 330), y = small ? 1214 : 1268; if (B) { word(U(A), 56, y - s * .78, F(s), '#f3cd8c'); word(U(B), 56, y, F(s), '#ffffff'); } else word(U(A), 56, y, F(s), '#f3cd8c'); smalls(small, 62, 1288, 40, '#ffffff', 'left', 940); speckle();
  }
  cv.width = o.width; cv.height = o.height; cv.getContext('2d').drawImage(o, 0, 0);
}
const start = (name, d) => { const t = setOf(name); return { d, p: START[t][d].map(u => ({ u })), c: COL[t][d], b: 100 }; };
function first(name) { return { ...start(name, /sacred/i.test(name) ? 8 : 5), w: name, s: 'with ' + NAME }; }

/* ---- editing ---- */
async function edit(n, { sheet, esc, toast, upload, save, close }) {
  const old = n.ban && n.ban.d !== undefined ? JSON.parse(JSON.stringify(n.ban)) : first(n.name); const st = { ...old, p: (old.p || []).map(p => ({ ...p })) }; delete st.img; delete st.off; let slot = SLOTS[st.d] && st.d === 8 ? 1 : 0, busy = false; const mine = new Map(); // photos chosen now, sent only when saved
  let own = st.d ? st.p.filter(p => !LIB[p.u]).map(p => p.u) : []; // the person's own photos, newest last: they stay when the design changes
  const s = sheet('<h3 style="margin-bottom:10px">Banner: ' + esc(n.name) + '</h3><div id="bnv" style="position:relative;border-radius:16px;overflow:hidden;border:1px solid #ffffff22;touch-action:none;cursor:grab;background:#0b0b0d;max-width:330px;margin:0 auto"><canvas id="bnc" width="1080" height="1350" style="display:block;width:100%;height:auto" role="img" aria-label="Banner preview"></canvas><span id="bnt" style="position:absolute;left:50%;top:10px;transform:translateX(-50%);background:#000b;border-radius:20px;padding:5px 12px;font-size:13px;white-space:nowrap">Drag the photo to move it</span></div>' +
    '<label class="f">Design</label><div id="bnd" style="display:grid;grid-auto-flow:column;grid-auto-columns:84px;gap:10px;overflow-x:auto;padding:4px 3px 8px;overscroll-behavior-x:contain">' + Object.keys(NAMES).map(k => '<button type="button" data-d="' + k + '" style="background:none;border:0;padding:0;color:#c9c9d0;font:inherit;font-size:12px;line-height:1.25;cursor:pointer"><canvas width="216" height="270" style="display:block;width:84px;height:105px;border-radius:10px;background:#ffffff12;margin-bottom:6px"></canvas>' + NAMES[k] + '</button>').join('') + '</div>' +
    '<label class="f">Photo</label><div id="bns" style="display:flex;gap:8px;margin:6px 0 8px"></div><div id="bnl" style="display:flex;gap:8px;overflow-x:auto;padding:3px"></div><div id="bnh" class="dim sm" style="margin-top:6px"></div><div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn sm" id="bnp" style="flex:1;min-height:46px">Choose my photo</button><button type="button" class="btn sm" id="bnf" style="flex:1;min-height:46px">Use my own flyer</button></div>' +
    '<label class="f" for="bnz">Photo size</label><input type="range" id="bnz" min="50" max="220" style="width:100%;accent-color:#d9ab3f;height:36px"><label class="f" for="bnb">Photo brightness</label><input type="range" id="bnb" min="60" max="140" style="width:100%;accent-color:#d9ab3f;height:36px">' +
    '<div id="bnw"><label class="f" for="bn1">Big words</label><input class="in" id="bn1" maxlength="40"><label class="f" for="bn2">Small words <span class="dim">(leave empty to hide)</span></label><input class="in" id="bn2" maxlength="60"><label class="f">Colour</label><div id="bnk" style="display:flex;gap:10px;margin-top:6px;flex-wrap:wrap"></div></div>' +
    '<p class="dim sm" style="margin:14px 0 0">The day, time and countdown are added by the app, from the service details.</p><div class="err" id="bne" role="alert"></div><button type="button" class="btn gold full" id="bnok" style="margin-top:12px">Save banner</button><button type="button" class="btn full" id="bnx" style="margin-top:8px">Use the plain colour and logo instead</button>');
  const $ = q => s.querySelector(q), $$ = q => [...s.querySelectorAll(q)], cv = $('#bnc'); let on = false, again = false;
  const err = t => { $('#bne').textContent = t || ''; };
  const paint = async () => { if (on) { again = true; return; } on = true; try { do { again = false; await draw(cv, st, .6); } while (again); err(''); } catch (e) { err('A photo or the lettering could not load. Check your internet.'); } on = false; };
  const thumbs = async () => { for (const b of $$('#bnd [data-d]')) { if (!s.isConnected) return; const d = +b.dataset.d, t = { ...start(n.name, d), w: st.w, s: st.s }; try { await draw(b.querySelector('canvas'), t, .2); } catch (e) {} await new Promise(r => setTimeout(r, 0)); } };
  const cur = () => st.p[slot] || st.p[0];
  const ui = () => {
    $$('#bnd [data-d]').forEach(b => { const y = +b.dataset.d === st.d; b.setAttribute('aria-pressed', y); b.style.color = y ? 'var(--gold2)' : '#c9c9d0'; b.style.fontWeight = y ? 700 : 400; b.querySelector('canvas').style.outline = y ? '3px solid var(--gold2)' : ''; });
    const L = SLOTS[st.d]; $('#bns').hidden = !L; $('#bns').style.display = L ? 'flex' : 'none'; $('#bns').innerHTML = (L || []).map((t, i) => '<button type="button" class="btn sm' + (i === slot ? ' gold' : '') + '" data-s="' + i + '" style="flex:1">' + t + '</button>').join(''); $$('#bns [data-s]').forEach(b => b.onclick = () => { slot = +b.dataset.s; ui(); });
    const lib = Object.keys(LIB).filter(k => !!LIB[k].cut === !!CUT[st.d]); $('#bnl').style.display = st.d ? 'flex' : 'none'; $('#bnl').innerHTML = lib.map(k => '<button type="button" data-u="' + k + '" aria-label="Church photo" style="flex:none;width:62px;height:78px;border-radius:10px;padding:0;border:0;cursor:pointer;background:#3a3d46 url(' + DIR + LIB[k].f + ') ' + (31 - LIB[k].x * 32 / LIB[k].k).toFixed(1) + 'px ' + (30 - LIB[k].y * 32 / LIB[k].k).toFixed(1) + 'px/' + ((LIB[k].w || (/2[128]/.test(k) ? 1080 : 1072)) * 32 / LIB[k].k).toFixed(1) + 'px auto no-repeat;' + (cur() && cur().u === k ? 'outline:3px solid var(--gold2)' : '') + '"></button>').join(''); $$('#bnl [data-u]').forEach(b => b.onclick = () => { own = own.filter(u => !cur() || u !== cur().u); st.p[slot] = { u: b.dataset.u }; ui(); paint(); });
    $('#bnw').style.display = st.d ? '' : 'none'; $('#bnh').textContent = CUT[st.d] ? 'This design needs a photo with the background removed. On an iPhone: open the photo, hold your finger on the person, tap Share, then Save Image.' : '';
    $('#bnz').value = Math.round(((cur() && cur().z) || 1) * 100); $('#bnb').value = st.b || 100; $('#bnk').innerHTML = SW.map(c => '<button type="button" data-c="' + c + '" aria-label="Colour ' + c + '" style="width:44px;height:44px;border-radius:12px;padding:0;cursor:pointer;background:' + c + ';border:1px solid #ffffff33;' + (c === st.c ? 'outline:3px solid var(--gold2);outline-offset:1px' : '') + '"></button>').join(''); $$('#bnk [data-c]').forEach(b => b.onclick = () => { st.c = b.dataset.c; ui(); paint(); });
  };
  $$('#bnd [data-d]').forEach(b => b.onclick = () => { const d = +b.dataset.d, t = start(n.name, d); Object.assign(st, { d, c: t.c, p: t.p }); if (own.length) { if (d === 4) own.slice(-3).forEach((u, i) => { st.p[i] = { u }; }); else { st.p[st.p.length - 1] = { u: own[own.length - 1] }; if (d === 8 && own.length > 1) st.p[0] = { u: own[own.length - 2] }; } } slot = d === 8 ? 1 : 0; ui(); paint(); });
  $('#bn1').value = st.w || ''; $('#bn2').value = st.s || ''; let tt = 0; const typed = () => { st.w = $('#bn1').value; st.s = $('#bn2').value; clearTimeout(tt); tt = setTimeout(paint, 120); }; $('#bn1').oninput = $('#bn2').oninput = typed;
  $('#bnz').oninput = e => { if (cur()) { cur().z = +e.target.value / 100; paint(); } }; $('#bnb').oninput = e => { st.b = +e.target.value; clearTimeout(tt); tt = setTimeout(paint, 60); };
  const v = $('#bnv'); let g0 = null; v.onpointerdown = e => { if (!cur()) return; if (st.d === 4) { const q = Math.min(2, Math.floor((e.clientX - v.getBoundingClientRect().left) / v.clientWidth * 3)); if (q !== slot) { slot = q; ui(); } } g0 = { x: e.clientX, y: e.clientY, px: cur().x || 0, py: cur().y || 0 }; try { v.setPointerCapture(e.pointerId); } catch (x) {} $('#bnt').style.display = 'none'; };
  v.onpointermove = e => { if (!g0) return; const k = W / v.clientWidth; cur().x = Math.round(g0.px + (e.clientX - g0.x) * k); cur().y = Math.round(g0.py + (e.clientY - g0.y) * k); paint(); }; v.onpointerup = v.onpointercancel = () => { g0 = null; };
  const choose = flyer => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async () => { const f = i.files[0]; if (!f) return; const u = URL.createObjectURL(f); err('');
    try { const im = await pic(u), k = Math.min(1, (flyer ? 1620 : 1700) / Math.max(im.naturalWidth, im.naturalHeight)), c = canvas(Math.round(im.naturalWidth * k), Math.round(im.naturalHeight * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const cut = measure(c).cut, blob = await new Promise(r => c.toBlob(r, cut ? 'image/png' : 'image/jpeg', .9)), nu = URL.createObjectURL(blob); URL.revokeObjectURL(u); mine.set(nu, blob);
      if (flyer) { Object.assign(st, { d: 0, p: [{ u: nu }] }); slot = 0; } else { if (st.d === 0) { const t = start(n.name, 2); Object.assign(st, { d: 2, c: t.c, p: t.p }); slot = 0; } own = own.filter(u => !cur() || u !== cur().u); own.push(nu); st.p[slot] = { u: nu }; }
      ui(); await paint(); if (!flyer && CUT[st.d] && !cut) err('This photo still has its background, so it fills the banner instead. For this design, choose one with the background removed, or pick design Full photo, Side word or Three photos.');
    } catch (e) { err('That picture could not be opened. Try another one.'); } }; i.click(); };
  $('#bnp').onclick = () => choose(false); $('#bnf').onclick = () => choose(true);
  const lock = (y, t) => { busy = y; $('#bnok').disabled = $('#bnx').disabled = y; $('#bnok').textContent = t || 'Save banner'; };
  $('#bnok').onclick = async () => { if (busy) return; if (st.d && !String(st.w || '').trim()) return err('Type the big words.'); lock(true, 'Saving…'); err('');
    try { const full = canvas(W, H); await draw(full, st, 1); const jpg = await new Promise(r => full.toBlob(r, 'image/jpeg', .9)); if (!jpg) throw new Error('picture');
      const p = []; for (const x of st.p) { let u = x.u; if (mine.has(u)) { const b = mine.get(u); u = await upload(b); cache.set(u, cache.get(x.u)); mine.delete(x.u); own = own.map(q => q === x.u ? u : q); x.u = u; } const y = { u }; ['x', 'y', 'z'].forEach(k => { if (x[k]) y[k] = x[k]; }); p.push(y); }
      await save({ d: st.d, p, c: st.c || '', b: st.b || 100, w: String(st.w || '').trim().slice(0, 40), s: String(st.s || '').trim().slice(0, 60), img: await upload(jpg) }); close(); toast('Banner saved ✓');
    } catch (e) { lock(false); err(String(e && e.message) === 'full' ? 'The storage is full.' : 'Could not save. Check your internet and try again.'); } };
  $('#bnx').onclick = async () => { if (busy) return; lock(true, 'Saving…'); try { await save({ ...(n.ban || {}), off: true }); close(); toast('Plain look is back. Tap Edit to choose its colour.'); } catch (e) { lock(false); err('Could not save. Check your internet.'); } };
  ui(); await paint(); thumbs();
}
window.CWBAN = { edit, draw, first, start, NAMES };
})();
