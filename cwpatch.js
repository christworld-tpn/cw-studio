// giving: Telecel Cash / MTN MoMo to the church number (tap "I've sent it"), or PayPal in the giver's own currency
const PPCUR = ['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'JPY', 'HKD', 'SGD', 'PLN', 'CZK', 'HUF', 'ILS', 'MXN', 'BRL', 'MYR', 'PHP', 'THB', 'TWD'];
const CURSYM = { GHS: 'GH₵ ', USD: 'US$ ', CAD: 'C$ ', GBP: '£', EUR: '€', AUD: 'A$ ', NZD: 'NZ$ ', JPY: '¥', HKD: 'HK$ ', SGD: 'S$ ' };
const fmtMoney = (n, c) => (CURSYM[c] || c + ' ') + (c === 'GHS' ? Number(n).toLocaleString() : Number(n).toLocaleString('en-US', { minimumFractionDigits: c === 'JPY' ? 0 : 2, maximumFractionDigits: c === 'JPY' ? 0 : 2 }));
function giveCfg() {
  const G = (S.set && S.set.give) || {};
  return { telecel: G.telecel || { num: '0501276371', name: 'Tettey Roberta Akuorkor' }, mtn: G.mtn && G.mtn.num ? G.mtn : null, paypal: G.paypalEmail || 'thepriestnation.inc@gmail.com' };
}
function giveSheet(purpose) {
  const C = giveCfg(); api('/tv/live', { ids: [] }).catch(() => {}); // gets the server address ready for PayPal
  let what = ['Offering', 'Tithe', 'Seed', 'Partner'].includes(purpose) ? purpose : 'Offering', how = 'telecel', cur = 'USD', amt = 50;
  const ic = (bg, fg, t) => '<span class="ic" style="background:' + bg + ';color:' + fg + ';font-weight:800;font-size:12px">' + t + '</span>';
  const AM = c => c === 'GHS' ? [20, 50, 100, 200, 500] : c === 'JPY' ? [1000, 2000, 5000, 10000] : [10, 20, 50, 100];
  const s = sheet('<div id="gbody"></div>');
  const draw = () => {
    const c = how === 'paypal' ? cur : 'GHS';
    $('#gbody', s).innerHTML = '<h3>Give</h3><p class="muted sm" style="margin:2px 0 10px">To The PriestNation. Thank you for giving.</p><label class="f">What for</label><div class="gchips" id="gw">' + ['Offering', 'Tithe', 'Seed', 'Partner'].map(x => '<button type="button" data-w="' + x + '" class="' + (x === what ? 'on' : '') + '">' + x + '</button>').join('') + '</div>' +
      '<label class="f">Pay with</label><div id="gp">' +
        '<button type="button" class="gpm' + (how === 'telecel' ? ' on' : '') + '" data-p="telecel">' + ic('#e4002b', '#fff', 'T') + '<span>Telecel Cash<small>Send to the church number</small></span></button>' +
        '<button type="button" class="gpm' + (how === 'mtn' ? ' on' : '') + '" data-p="mtn"' + (C.mtn ? '' : ' disabled style="opacity:.55"') + '>' + ic('#ffcc00', '#111', 'MTN') + '<span>MTN MoMo<small>' + (C.mtn ? 'Send to the church number' : 'Coming soon') + '</small></span></button>' +
        '<button type="button" class="gpm' + (how === 'paypal' ? ' on' : '') + '" data-p="paypal">' + ic('#0070e0', '#fff', 'P') + '<span>PayPal or card<small>For givers abroad</small></span></button></div>' +
      (how === 'paypal' ? '<label class="f">Currency</label><div class="gchips" id="gc">' + ['USD', 'CAD', 'GBP', 'EUR'].map(x => '<button type="button" data-c="' + x + '" class="' + (x === cur ? 'on' : '') + '">' + esc((CURSYM[x] || '').trim()) + ' ' + x + '</button>').join('') +
        '<select class="in" id="gcm" style="width:auto;padding:8px 12px;border-radius:999px' + (['USD', 'CAD', 'GBP', 'EUR'].includes(cur) ? '' : ';border-color:#e9c46d') + '"><option value="">More…</option>' + PPCUR.slice(4).map(x => '<option' + (x === cur ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></div>' : '') +
      '<label class="f">Amount (' + (c === 'GHS' ? 'GH₵' : c) + ')</label><div class="gchips" id="ga">' + AM(c).map(x => '<button type="button" data-a="' + x + '" class="' + (x === amt ? 'on' : '') + '">' + x.toLocaleString() + '</button>').join('') + '<button type="button" data-a="other"' + (AM(c).includes(amt) ? '' : ' class="on"') + '>Other</button></div>' +
      '<input class="in" id="gother" type="number" inputmode="decimal" min="1" placeholder="Type an amount"' + (AM(c).includes(amt) ? ' hidden' : '') + ' value="' + (AM(c).includes(amt) ? '' : (amt || '')) + '" style="margin-top:8px">' +
      '<div class="gamt" id="gshow"></div><div class="err" id="gerr"></div><button class="btn gold full" id="ggo" style="margin-top:12px"></button>';
    const show = () => { $('#gshow', s).textContent = amt ? fmtMoney(amt, c) : ''; $('#ggo', s).textContent = !amt ? 'Give' : how === 'paypal' ? 'Continue to PayPal: ' + fmtMoney(amt, c) : 'Next: Give ' + fmtMoney(amt, c); };
    $$('#gw button', s).forEach(b => b.onclick = () => { what = b.dataset.w; $$('#gw button', s).forEach(x => x.classList.toggle('on', x === b)); });
    $$('#gp .gpm', s).forEach(b => b.onclick = () => { if (b.disabled) return; const was = how === 'paypal'; how = b.dataset.p; if (was !== (how === 'paypal')) amt = how === 'paypal' ? 50 : 50; draw(); });
    $$('#gc button', s).forEach(b => b.onclick = () => { cur = b.dataset.c; if (!AM(cur).includes(amt)) amt = AM(cur)[2]; draw(); });
    const gm = $('#gcm', s); if (gm) gm.onchange = () => { if (!gm.value) return; cur = gm.value; amt = AM(cur)[2]; draw(); };
    $$('#ga button', s).forEach(b => b.onclick = () => { $$('#ga button', s).forEach(x => x.classList.toggle('on', x === b)); const o = $('#gother', s); if (b.dataset.a === 'other') { o.hidden = false; o.focus(); amt = Number(o.value) || 0; } else { o.hidden = true; amt = Number(b.dataset.a); } show(); });
    $('#gother', s).oninput = e => { amt = Math.round((Number(e.target.value) || 0) * 100) / 100; show(); };
    $('#ggo', s).onclick = () => { const err = $('#gerr', s); err.textContent = ''; if (!(amt >= 1)) { err.textContent = 'Choose or type an amount.'; return; } how === 'paypal' ? payPal() : sendStep(); };
    show();
  };
  const payPal = () => {
    const id = 'pp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const q = new URLSearchParams({ cmd: '_donations', business: C.paypal, item_name: 'The PriestNation: ' + what, amount: cur === 'JPY' ? String(Math.round(amt)) : amt.toFixed(2), currency_code: cur, custom: id, no_shipping: '1', no_note: '1', return: location.origin + location.pathname + '#home', cancel_return: location.origin + location.pathname + '#home' });
    if (S.worker) q.set('notify_url', S.worker + '/pp/ipn');
    api('/tv/give/start', { id, purpose: what, amount: amt, cur }).catch(() => {});
    window.open('https://www.paypal.com/cgi-bin/webscr?' + q.toString(), '_blank');
    $('#gbody', s).innerHTML = '<div class="gc" style="text-align:center;padding:18px 6px"><div style="font-size:40px;color:var(--ok)">✓</div><b style="font-size:18px">Finish in PayPal</b><p class="muted">PayPal opened in a new window for ' + esc(fmtMoney(amt, cur)) + ' (' + esc(what) + '). Thank you for giving.</p><button class="btn full" id="gdone">Done</button></div>';
    $('#gdone', s).onclick = closeSheet;
  };
  const sendStep = () => {
    const n = how === 'mtn' ? C.mtn : C.telecel, label = how === 'mtn' ? 'MTN MoMo' : 'Telecel Cash';
    const pretty = String(n.num).replace(/^(\d{3})(\d{3})(\d+)$/, '$1 $2 $3');
    $('#gbody', s).innerHTML = '<h3 style="margin:0 0 2px">Send your ' + esc(what.toLowerCase()) + '</h3><p class="muted sm" style="margin:0 0 14px">Send the money with ' + label + ', then come back and tap the button.</p>' +
      '<div style="background:#ffffff0a;border:1px solid #ffffff1a;border-radius:18px;padding:20px;text-align:center"><div class="muted sm">Send exactly</div><div style="font-size:34px;font-weight:800;letter-spacing:-.02em">' + esc(fmtMoney(amt, 'GHS')) + '</div>' +
      '<div class="muted sm" style="margin-top:12px">to this ' + label + ' number</div><div style="font-size:28px;font-weight:800;letter-spacing:.04em;color:#f3d891">' + esc(pretty) + '</div><div style="font-weight:700;margin-top:2px">' + esc(n.name || '') + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:16px"><button class="btn" id="gcopy" style="flex:1">Copy number</button><a class="btn" id="gapp" style="flex:1;text-align:center;text-decoration:none;color:inherit" href="tel:' + (how === 'mtn' ? '*170%23' : '*110%23') + '">Open ' + label + '</a></div></div>' +
      '<p class="sm" style="margin:14px 2px;color:#c9ccd2">For: <b style="color:#fff">' + esc(what) + '</b></p><div class="err" id="gerr"></div><button class="btn gold full" id="gsent">I\'ve sent it</button>';
    $('#gcopy', s).onclick = () => { try { navigator.clipboard.writeText(String(n.num)); toast('Number copied'); } catch (e) { toast(String(n.num)); } };
    $('#gsent', s).onclick = async () => {
      const b = $('#gsent', s); b.disabled = true; b.textContent = 'Sending…';
      try { const r = await api('/tv/give/sent', { purpose: what, amount: amt, channel: how }); if (!r.ok) throw new Error(); }
      catch (e) { b.disabled = false; b.textContent = 'I\'ve sent it'; $('#gerr', s).textContent = 'Could not reach the church. Check your internet and tap again.'; return; }
      $('#gbody', s).innerHTML = '<div style="text-align:center;padding:18px 6px"><div style="font-size:44px;color:var(--ok)">✓</div><b style="font-size:19px">Thank you!</b><p class="muted">The treasury has been told about your ' + esc(fmtMoney(amt, 'GHS')) + ' ' + esc(what.toLowerCase()) + '.</p><button class="btn full" id="gdone">Done</button></div>';
      $('#gdone', s).onclick = closeSheet;
    };
  };
  draw();
}

/* ---------- Testimonies: members share what God has done; leaders approve before it shows ---------- */
const TS = { un: [], ok: [], mine: [], wait: [], cat: 'All', amen: {} };
const TCATS = ['Healing', 'Provision', 'Breakthrough', 'Salvation', 'Family', 'Other'];
try { TS.amen = JSON.parse(localStorage.getItem('cw-amen') || '{}'); } catch (e) {}
function testiStop() { TS.un.forEach(f => { try { f(); } catch (e) {} }); TS.un = []; }
function ago(t) { const d = (Date.now() - t) / 1000; if (d < 3600) return Math.max(1, Math.round(d / 60)) + ' min ago'; if (d < 86400) return Math.round(d / 3600) + ' h ago'; if (d < 172800) return 'yesterday'; if (d < 604800) return Math.round(d / 86400) + ' days ago'; if (d < 2592000) return Math.round(d / 604800) + (d < 1209600 ? ' week ago' : ' weeks ago'); return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
function testiHTML() {
  return '<div class="tpage"><div class="thead"><div><h1>Testimonies</h1><p class="muted">What God has done in the lives of The PriestNation family.</p></div><button class="btn gold" id="tshare">+ Share your testimony</button></div>' +
    '<div class="gchips tcats" id="tcats">' + ['All'].concat(TCATS, ['Videos']).map(c => '<button type="button" data-tc="' + c + '" class="' + (c === TS.cat ? 'on' : '') + '">' + c + '</button>').join('') + '</div>' +
    '<div id="twait"></div><div id="tlist" class="tgrid"><div class="empty muted">Loading…</div></div></div>';
}
function tCard(t, staff) {
  const at = t.at && t.at.toMillis ? t.at.toMillis() : Date.now(), n = t.amens || 0, on = !!TS.amen[t.id];
  return '<article class="tc"><div class="tw"><span class="tav">' + esc(initials(t.name || 'Member')) + '</span><div><b>' + esc(t.name || 'Member') + '</b><div class="dim sm">' + esc(t.cat || '') + (t.cat ? ' · ' : '') + ago(at) + '</div></div></div>' +
    '<q>' + esc(t.text || '') + '</q>' +
    (t.photo ? '<img class="tmedia" src="' + esc(t.photo) + '" alt="" loading="lazy">' : '') +
    (t.vkey ? '<button class="tmedia tvid" data-tv="' + esc(t.id) + '" style="' + (t.vthumb ? 'background-image:url(' + esc(t.vthumb) + ')' : '') + '" aria-label="Play video">' + ICON.play + '</button>' : '') +
    (staff ? '<div class="tact"><span class="dim sm">Waiting for a leader</span><span class="sp"></span><button class="btn sm" data-tdel="' + esc(t.id) + '">Remove</button><button class="btn sm gold" data-tok="' + esc(t.id) + '">Approve</button></div>'
      : t.status === 'pending' ? '<div class="tact"><span class="dim sm">Only you can see this until a leader approves it.</span></div>'
      : '<div class="tact"><span class="dim sm">' + (n ? n + (n === 1 ? ' person said Amen' : ' people said Amen') : '') + '</span><span class="sp"></span><button class="btn sm' + (on ? ' gold' : '') + '" data-tam="' + esc(t.id) + '"' + (on ? ' disabled' : '') + '>Amen</button></div>') + '</article>';
}
function drawTesti() {
  const box = $('#tlist'); if (!box) return;
  const mine = TS.mine.filter(t => t.status === 'pending'), list = TS.ok.filter(t => TS.cat === 'All' || (TS.cat === 'Videos' ? t.vkey : t.cat === TS.cat));
  const w = $('#twait'); if (w) w.innerHTML = S.staff && TS.wait.length ? '<h3 class="tsub">Waiting for approval (' + TS.wait.length + ')</h3><div class="tgrid">' + TS.wait.map(t => tCard(t, true)).join('') + '</div><h3 class="tsub">Shared</h3>' : '';
  box.innerHTML = mine.concat(list).map(t => tCard(t)).join('') || '<div class="empty muted">No testimonies here yet. Be the first to share what God has done.</div>';
  $$('[data-tam]').forEach(b => b.onclick = () => amen(b.dataset.tam, b));
  $$('[data-tok]').forEach(b => b.onclick = () => DB.collection('tv_testimonies').doc(b.dataset.tok).update({ status: 'approved', by: S.user.email || '' }).then(() => toast('Approved')).catch(() => toast('Could not approve. Try again.')));
  $$('[data-tdel]').forEach(b => b.onclick = () => { if (confirm('Remove this testimony?')) DB.collection('tv_testimonies').doc(b.dataset.tdel).delete().catch(() => toast('Could not remove it.')); });
  $$('[data-tv]').forEach(b => b.onclick = () => playTesti(b));
}
function bindTesti() {
  testiStop();
  const sort = a => a.sort((x, y) => ((y.at && y.at.toMillis ? y.at.toMillis() : 0) - (x.at && x.at.toMillis ? x.at.toMillis() : 0)));
  const map = q => q.docs.map(d => ({ id: d.id, ...d.data() }));
  const C = DB.collection('tv_testimonies');
  TS.un.push(C.where('status', '==', 'approved').limit(200).onSnapshot(q => { TS.ok = sort(map(q)); drawTesti(); }, () => drawTesti()));
  TS.un.push(C.where('uid', '==', S.uid).limit(50).onSnapshot(q => { TS.mine = sort(map(q)); drawTesti(); }, () => {}));
  if (S.staff) TS.un.push(C.where('status', '==', 'pending').limit(100).onSnapshot(q => { TS.wait = sort(map(q)); drawTesti(); }, () => {}));
  $$('#tcats button').forEach(b => b.onclick = () => { TS.cat = b.dataset.tc; $$('#tcats button').forEach(x => x.classList.toggle('on', x === b)); drawTesti(); });
  $('#tshare').onclick = shareTesti;
}
async function amen(id, b) {
  if (TS.amen[id]) return; b.disabled = true; b.classList.add('gold');
  const ref = DB.collection('tv_testimonies').doc(id), bt = DB.batch();
  bt.set(ref.collection('a').doc(S.uid), { at: firebase.firestore.FieldValue.serverTimestamp() });
  bt.update(ref, { amens: firebase.firestore.FieldValue.increment(1) });
  try { await bt.commit(); } catch (e) { /* already said Amen on another device */ }
  TS.amen[id] = 1; try { localStorage.setItem('cw-amen', JSON.stringify(TS.amen)); } catch (e) {}
}
async function playTesti(b) {
  const id = b.dataset.tv; b.disabled = true;
  try { const r = await api('/tv/tlink', { id }); if (!r.ok) throw new Error(); const v = document.createElement('video'); v.src = r.url; v.controls = true; v.playsInline = true; v.autoplay = true; v.className = 'tmedia'; b.replaceWith(v); }
  catch (e) { b.disabled = false; toast('Could not play the video. Try again.'); }
}
function shareTesti() {
  let cat = '', file = null;
  const s = sheet('<h3>Share your testimony</h3><p class="muted sm" style="margin:2px 0 10px">A leader reads it before it shows to everyone.</p>' +
    '<label class="f">What God did</label><textarea class="in" id="ttx" rows="6" maxlength="2000" placeholder="Tell it in your own words…"></textarea>' +
    '<label class="f">Kind</label><div class="gchips" id="tk">' + TCATS.map(c => '<button type="button" data-k="' + c + '">' + c + '</button>').join('') + '</div>' +
    '<label class="f">Photo or short video <span class="dim">(optional)</span></label><button class="btn" id="tfile" type="button">Add a photo or video</button><div class="dim sm" id="tfn" style="margin-top:6px"></div>' +
    '<div class="err" id="terr"></div><button class="btn gold full" id="tgo" style="margin-top:12px">Share</button>');
  $$('#tk button', s).forEach(b => b.onclick = () => { cat = b.dataset.k; $$('#tk button', s).forEach(x => x.classList.toggle('on', x === b)); });
  $('#tfile', s).onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*,video/*'; i.style.display = 'none'; document.body.appendChild(i); i.onchange = () => { file = i.files[0] || null; i.remove(); if (!file) return; if (file.size > 200 * 1024 * 1024) { file = null; $('#tfn', s).textContent = 'That video is too big. Choose one under 3 minutes.'; return; } $('#tfn', s).textContent = file.name; $('#tfile', s).textContent = 'Change'; }; i.click(); };
  $('#tgo', s).onclick = async () => {
    const text = $('#ttx', s).value.trim(), err = $('#terr', s), b = $('#tgo', s); err.textContent = '';
    if (text.length < 10) { err.textContent = 'Write a little more about what God did.'; return; }
    b.disabled = true; b.textContent = 'Sharing…';
    const d = { uid: S.uid, name: (S.me && S.me.name) || 'Member', text, cat: cat || 'Other', status: 'pending', amens: 0, at: firebase.firestore.FieldValue.serverTimestamp() };
    try {
      if (file && /^image\//.test(file.type)) { const t = await upFile(await shrinkPic(file), 'jpg', 'jpg', p => { b.textContent = 'Sending photo ' + Math.round(p * 100) + '%'; }, true); d.photo = S.worker + '/tv/t/' + t.store + '/' + t.key; }
      else if (file) {
        const info = await videoInfo(file);
        if (info.dur > 200) { err.textContent = 'Please choose a video under 3 minutes.'; b.disabled = false; b.textContent = 'Share'; return; }
        const t = await upFile(file, 'mp4', (file.name.split('.').pop() || 'mp4'), p => { b.textContent = 'Sending video ' + Math.round(p * 100) + '%'; }, true); d.vstore = t.store; d.vkey = t.key;
        if (info.th) { try { const th = await upFile(info.th, 'jpg', 'jpg', null, true); d.vthumb = S.worker + '/tv/t/' + th.store + '/' + th.key; } catch (e) {} }
      }
      await DB.collection('tv_testimonies').add(d);
      closeSheet(); toast('Thank you! A leader will read it soon.');
    } catch (e) { b.disabled = false; b.textContent = 'Share'; err.textContent = 'Could not share it. Check your internet and try again.'; }
  };
}

;window.__css='.tpage{padding:6px 16px 30px}.thead{display:flex;gap:14px;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;margin-bottom:12px}.thead h1{font:800 30px/1.1 var(--serif,Georgia),serif;margin:6px 0 4px}.thead p{margin:0}\n.tcats{margin-bottom:14px}.tsub{font-size:15px;margin:6px 0 10px}\n.tgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;align-items:start}\n.tc{background:linear-gradient(160deg,rgba(78,80,88,.6),rgba(46,47,53,.8));border:1px solid #ffffff1a;border-radius:18px;padding:16px}\n.tw{display:flex;gap:10px;align-items:center}.tav{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font-weight:800;color:#1d1606;background:linear-gradient(#f3d891,#c99a38);flex:none}\n.tc q{display:block;font:500 18px/1.4 Georgia,serif;margin:12px 0;quotes:none;white-space:pre-wrap}\n.tmedia{display:block;width:100%;border-radius:12px;margin:4px 0 2px;max-height:420px;object-fit:cover;background:#1c1d21}\n.tvid{height:190px;background:#26272c center/cover;display:grid;place-items:center;border:0}.tvid svg{width:46px;height:46px;fill:#fff;filter:drop-shadow(0 2px 8px #000a)}\n.tact{display:flex;align-items:center;gap:8px;margin-top:10px}.tact .sp{flex:1}\n';