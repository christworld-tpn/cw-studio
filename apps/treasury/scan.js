/* TPN paper-form scanner: reads a photographed membership form on this device.
   Nothing is uploaded: the OCR engine runs in the browser. */
(function(){
const MAPS = {member:{"anchors":[{"p":1,"t":"DATE (DD / MM / YYYY)","xy":[0.67589,0.24207]},{"p":1,"t":"FULL NAME","xy":[0.08346,0.31921]},{"p":1,"t":"PREFERRED NAME / TITLE","xy":[0.08346,0.35664]},{"p":1,"t":"DATE OF BIRTH (DD / MM / YYYY)","xy":[0.08346,0.39408]},{"p":1,"t":"GENDER","xy":[0.41827,0.39408]},{"p":1,"t":"PHONE (CALL / WHATSAPP)","xy":[0.08346,0.43151]},{"p":1,"t":"EMAIL ADDRESS","xy":[0.41827,0.43151]},{"p":1,"t":"MARITAL STATUS","xy":[0.08346,0.46894]},{"p":1,"t":"OCCUPATION","xy":[0.51283,0.46894]},{"p":1,"t":"RESIDENTIAL ADDRESS / LANDMARK","xy":[0.08346,0.50638]},{"p":1,"t":"SPOUSE'S NAME (IF APPLICABLE)","xy":[0.08346,0.58351]},{"p":1,"t":"CHILDREN / DEPENDANTS (NAMES & AGES, IF APPLICABLE)","xy":[0.08346,0.62095]},{"p":1,"t":"EMERGENCY CONTACT NAME","xy":[0.08346,0.65838]},{"p":1,"t":"RELATIONSHIP","xy":[0.51283,0.65838]},{"p":1,"t":"EMERGENCY CONTACT PHONE","xy":[0.08346,0.69581]},{"p":1,"t":"ALTERNATIVE PHONE (OPTIONAL)","xy":[0.51283,0.69581]},{"p":1,"t":"YOUR PRIESTNATION FAMILY (E.G. HEADQUARTERS)","xy":[0.08346,0.7877]},{"p":1,"t":"DATE YOU STARTED ATTENDING (MM / YYYY)","xy":[0.51283,0.7877]},{"p":1,"t":"SPIRITUAL STATUS (TICK ALL THAT APPLY)","xy":[0.08346,0.82627]},{"p":1,"t":"PREVIOUS CHURCH (IF ANY)","xy":[0.08346,0.86937]},{"p":1,"t":"HOW DID YOU HEAR ABOUT THE PRIESTNATION?","xy":[0.51283,0.86937]},{"p":2,"t":"OTHER GIFTS, SKILLS OR MINISTRY INTEREST","xy":[0.08346,0.21534]},{"p":2,"t":"BLOOD GROUP","xy":[0.08346,0.32878]},{"p":2,"t":"KNOWN MEDICAL CONDITIONS (TICK ALL THAT APPLY)","xy":[0.08346,0.35146]},{"p":2,"t":"REGULAR EMERGENCY-RELEVANT MEDICATION (E.G. INHALER, EPIPEN, INSULIN)","xy":[0.08346,0.49212]},{"p":2,"t":"PREFERRED HOSPITAL / CLINIC (OPTIONAL)","xy":[0.08346,0.53296]},{"p":2,"t":"MEMBER SIGNATURE","xy":[0.08346,0.71219]},{"p":2,"t":"DATE (DD / MM / YYYY)","xy":[0.67589,0.71219]},{"p":2,"t":"ADMINISTRATOR SIGNATURE","xy":[0.08346,0.75529]},{"p":2,"t":"DATE (DD / MM / YYYY)","xy":[0.67589,0.75529]},{"p":2,"t":"MEMBER ID","xy":[0.09951,0.82108]},{"p":2,"t":"DATE RECEIVED","xy":[0.37185,0.82108]},{"p":2,"t":"RECEIVED BY","xy":[0.64419,0.82108]}],"fields":[{"p":1,"key":"formDate","type":"date","r":[0.67589,0.24548,0.91654,0.26816]},{"p":1,"key":"fullName","type":"name","r":[0.08346,0.32261,0.72741,0.3487]},{"p":1,"key":"preferredName","type":"name","r":[0.08346,0.36005,0.72741,0.38614]},{"p":1,"key":"dob","type":"date","r":[0.08346,0.39748,0.3926,0.42357]},{"p":1,"key":"phone","type":"tel","r":[0.08346,0.43491,0.3926,0.461]},{"p":1,"key":"email","type":"email","r":[0.41827,0.43491,0.72741,0.461]},{"p":1,"key":"occupation","type":"text","r":[0.51283,0.47235,0.91654,0.49844]},{"p":1,"key":"address","type":"text","r":[0.08346,0.50978,0.91654,0.53587]},{"p":1,"key":"spouse","type":"name","r":[0.08346,0.58692,0.91654,0.61301]},{"p":1,"key":"children","type":"text","r":[0.08346,0.62435,0.91654,0.65044]},{"p":1,"key":"emergencyName","type":"name","r":[0.08346,0.66178,0.48717,0.68787]},{"p":1,"key":"emergencyRelation","type":"text","r":[0.51283,0.66178,0.91654,0.68787]},{"p":1,"key":"emergencyPhone","type":"tel","r":[0.08346,0.69922,0.48717,0.72531]},{"p":1,"key":"altPhone","type":"tel","r":[0.51283,0.69922,0.91654,0.72531]},{"p":1,"key":"familyText","type":"text","r":[0.08346,0.7911,0.48717,0.81719]},{"p":1,"key":"startedAttending","type":"month","r":[0.51283,0.7911,0.91654,0.81719]},{"p":1,"key":"previousChurch","type":"text","r":[0.08346,0.87277,0.48717,0.89886]},{"p":1,"key":"heardAbout","type":"text","r":[0.51283,0.87277,0.91654,0.89886]},{"p":2,"key":"otherGifts","type":"text","r":[0.08346,0.21874,0.91654,0.24824]},{"p":2,"key":"allergies","type":"text","r":[0.47019,0.41499,0.91654,0.4354]},{"p":2,"key":"otherNeeds","type":"text","r":[0.46355,0.45129,0.91654,0.4717]},{"p":2,"key":"medication","type":"text","r":[0.08346,0.49553,0.91654,0.52502]},{"p":2,"key":"hospital","type":"text","r":[0.08346,0.53636,0.91654,0.56585]},{"p":2,"key":"dateSigned","type":"date","r":[0.67589,0.71559,0.91654,0.74735]},{"p":2,"key":"dateReceived","type":"date","r":[0.37185,0.82449,0.62815,0.84717]},{"p":2,"key":"receivedBy","type":"name","r":[0.64419,0.82449,0.90049,0.84717]}],"ticks":[{"p":1,"key":"gender","mode":"r","val":"Male","r":[0.41988,0.40485,0.43431,0.41506]},{"p":1,"key":"gender","mode":"r","val":"Female","r":[0.51234,0.40485,0.52678,0.41506]},{"p":1,"key":"marital","mode":"r","val":"Single","r":[0.08507,0.47972,0.09951,0.48993]},{"p":1,"key":"marital","mode":"r","val":"Married","r":[0.18541,0.47972,0.19985,0.48993]},{"p":1,"key":"marital","mode":"r","val":"Widowed","r":[0.30007,0.47972,0.31451,0.48993]},{"p":1,"key":"spiritual","mode":"c","val":"Born Again","r":[0.08507,0.83591,0.09951,0.84612]},{"p":1,"key":"spiritual","mode":"c","val":"Water Baptized","r":[0.29334,0.83591,0.30777,0.84612]},{"p":1,"key":"spiritual","mode":"c","val":"Holy Spirit Baptized","r":[0.5016,0.83591,0.51604,0.84612]},{"p":1,"key":"spiritual","mode":"c","val":"Seeking / New to Faith","r":[0.70987,0.83591,0.72431,0.84612]},{"p":2,"key":"interests","mode":"c","val":"Choir / Music","r":[0.08507,0.16146,0.09951,0.17167]},{"p":2,"key":"interests","mode":"c","val":"Ushering / Protocol","r":[0.36276,0.16146,0.3772,0.17167]},{"p":2,"key":"interests","mode":"c","val":"Children / Youth","r":[0.64045,0.16146,0.65489,0.17167]},{"p":2,"key":"interests","mode":"c","val":"Media / Tech","r":[0.08507,0.18188,0.09951,0.19209]},{"p":2,"key":"interests","mode":"c","val":"Welfare / Outreach","r":[0.36276,0.18188,0.3772,0.19209]},{"p":2,"key":"interests","mode":"c","val":"Prayer Team","r":[0.64045,0.18188,0.65489,0.19209]},{"p":2,"key":"bloodGroup","mode":"r","val":"A+","r":[0.2086,0.32027,0.22304,0.33048]},{"p":2,"key":"bloodGroup","mode":"r","val":"A-","r":[0.27213,0.32027,0.28657,0.33048]},{"p":2,"key":"bloodGroup","mode":"r","val":"B+","r":[0.33209,0.32027,0.34653,0.33048]},{"p":2,"key":"bloodGroup","mode":"r","val":"B-","r":[0.39403,0.32027,0.40847,0.33048]},{"p":2,"key":"bloodGroup","mode":"r","val":"AB+","r":[0.45241,0.32027,0.46685,0.33048]},{"p":2,"key":"bloodGroup","mode":"r","val":"AB-","r":[0.52614,0.32027,0.54058,0.33048]},{"p":2,"key":"bloodGroup","mode":"r","val":"O+","r":[0.59631,0.32027,0.61075,0.33048]},{"p":2,"key":"bloodGroup","mode":"r","val":"O-","r":[0.6606,0.32027,0.67503,0.33048]},{"p":2,"key":"bloodGroup","mode":"r","val":"Unknown","r":[0.72132,0.32027,0.73576,0.33048]},{"p":2,"key":"conditions","mode":"c","val":"Asthma / Respiratory","r":[0.08507,0.36224,0.09951,0.37245]},{"p":2,"key":"conditions","mode":"c","val":"Hypertension (High BP)","r":[0.29334,0.36224,0.30777,0.37245]},{"p":2,"key":"conditions","mode":"c","val":"Diabetes","r":[0.5016,0.36224,0.51604,0.37245]},{"p":2,"key":"conditions","mode":"c","val":"Epilepsy / Seizures","r":[0.70987,0.36224,0.72431,0.37245]},{"p":2,"key":"conditions","mode":"c","val":"Heart Condition","r":[0.08507,0.38266,0.09951,0.39287]},{"p":2,"key":"conditions","mode":"c","val":"Sickle Cell Disease","r":[0.29334,0.38266,0.30777,0.39287]},{"p":2,"key":"conditions","mode":"c","val":"None Known","r":[0.5016,0.38266,0.51604,0.39287]},{"p":2,"key":"allergiesTick","mode":"b","val":true,"r":[0.08507,0.41782,0.09951,0.42803]},{"p":2,"key":"otherNeedsTick","mode":"b","val":true,"r":[0.08507,0.45412,0.09951,0.46433]},{"p":2,"key":"consentPhoto","mode":"b","val":true,"r":[0.08507,0.66511,0.09951,0.67532]},{"p":2,"key":"consentMessages","mode":"b","val":true,"r":[0.08507,0.68326,0.09951,0.69347]},{"p":2,"key":"office","mode":"c","val":"Welcome pack given","r":[0.10111,0.86022,0.11555,0.87043]},{"p":2,"key":"office","mode":"c","val":"Pastoral follow-up assigned","r":[0.29394,0.86022,0.30838,0.87043]},{"p":2,"key":"office","mode":"c","val":"Added to WhatsApp / Telegram","r":[0.52709,0.86022,0.54153,0.87043]}]},
partner:{"anchors":[{"p":1,"t":"PARTNER & CONTACT DETAILS","xy":[0.14111,0.18903]},{"p":1,"t":"FULL NAME / ORGANIZATION NAME","xy":[0.10079,0.21991]},{"p":1,"t":"DATE (DD / MM / YYYY)","xy":[0.63042,0.21991]},{"p":1,"t":"PHONE / WHATSAPP NUMBER","xy":[0.10079,0.27693]},{"p":1,"t":"EMAIL ADDRESS","xy":[0.52016,0.27693]},{"p":1,"t":"MAILING ADDRESS","xy":[0.10079,0.33394]},{"p":1,"t":"FINANCIAL COMMITMENT & CURRENCY","xy":[0.14111,0.40046]},{"p":1,"t":"SELECT CURRENCY","xy":[0.10079,0.43134]},{"p":1,"t":"COMMITMENT AMOUNT","xy":[0.10079,0.48598]},{"p":1,"t":"PREFERRED START DATE (DD / MM / YYYY)","xy":[0.52016,0.48598]},{"p":1,"t":"GIVING FREQUENCY","xy":[0.10079,0.543]},{"p":1,"t":"PAYMENT METHOD (OPTIONAL)","xy":[0.14111,0.60714]},{"p":1,"t":"ACKNOWLEDGMENT & SIGNATURE","xy":[0.14111,0.71166]},{"p":1,"t":"PARTNER SIGNATURE","xy":[0.10079,0.79481]},{"p":1,"t":"DATE SIGNED (DD / MM / YYYY)","xy":[0.63042,0.79481]}],"fields":[{"p":1,"key":"name","type":"name","r":[0.09407,0.22348,0.59683,0.25198]},{"p":1,"key":"date","type":"date","r":[0.6237,0.22348,0.90593,0.25198]},{"p":1,"key":"phone","type":"tel","r":[0.09407,0.28049,0.48656,0.309]},{"p":1,"key":"email","type":"email","r":[0.51344,0.28049,0.90593,0.309]},{"p":1,"key":"mailingAddress","type":"text","r":[0.09407,0.33751,0.90593,0.36601]},{"p":1,"key":"amount","type":"number","r":[0.09407,0.48954,0.48656,0.51805]},{"p":1,"key":"startDate","type":"date","r":[0.51344,0.48954,0.90593,0.51805]},{"p":1,"key":"dateSigned","type":"date","r":[0.6237,0.79837,0.90593,0.83401]}],"ticks":[{"p":1,"key":"currency","mode":"r","val":"GHS","r":[0.10247,0.44084,0.12263,0.4551]},{"p":1,"key":"currency","mode":"r","val":"USD","r":[0.24045,0.44084,0.26061,0.4551]},{"p":1,"key":"currency","mode":"r","val":"CAD","r":[0.41511,0.44084,0.43527,0.4551]},{"p":1,"key":"currency","mode":"r","val":"EUR","r":[0.63646,0.44084,0.65662,0.4551]},{"p":1,"key":"currency","mode":"r","val":"GBP","r":[0.77083,0.44084,0.79099,0.4551]},{"p":1,"key":"frequency","mode":"r","val":"Weekly","r":[0.10247,0.5525,0.12263,0.56675]},{"p":1,"key":"frequency","mode":"r","val":"Bi-Weekly","r":[0.29383,0.5525,0.31399,0.56675]},{"p":1,"key":"frequency","mode":"r","val":"Monthly","r":[0.62416,0.5525,0.64432,0.56675]},{"p":1,"key":"frequency","mode":"r","val":"Yearly","r":[0.82228,0.5525,0.84244,0.56675]},{"p":1,"key":"methods","mode":"c","val":"Mobile Money / Bank Transfer","r":[0.10583,0.63446,0.12599,0.64871]},{"p":1,"key":"methods","mode":"c","val":"Standing Order / Direct Debit","r":[0.4442,0.63446,0.46436,0.64871]},{"p":1,"key":"methods","mode":"c","val":"PayPal","r":[0.76607,0.63446,0.78622,0.64871]},{"p":1,"key":"methods","mode":"c","val":"Card / Online Portal","r":[0.10583,0.65584,0.12599,0.67009]},{"p":1,"key":"methods","mode":"c","val":"Cash / Cheque","r":[0.4442,0.65584,0.46436,0.67009]}]}};
let MAP = MAPS.member;
const norm = s => String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
let LABELW = new Set();
function useMap(kind){ MAP = MAPS[kind]||MAPS.member; LABELW = new Set(); MAP.anchors.forEach(a=>a.t.split(/\s+/).forEach(w=>{ const n=norm(w); if(n.length>1) LABELW.add(n); })); MAP.ticks.forEach(t=>String(t.val).split(/\s+/).forEach(w=>{ const n=norm(w); if(n.length>2) LABELW.add(n); })); ['HEADQUARTERS','EG'].forEach(w=>LABELW.delete(w)); }
useMap('member');
let workerP = null;
function getWorker(progress){
  if(!workerP){
    const base = new URL('ocr/', location.href).href;
    workerP = Tesseract.createWorker('eng', 1, {
      workerPath: base+'worker.min.js', corePath: base, langPath: base, gzip: true,
      logger: m => { if(progress && m && typeof m.progress==='number') progress(m.status, m.progress); }
    }).then(async w => { await w.setParameters({tessedit_pageseg_mode: '11', preserve_interword_spaces: '1'}); return w; })
      .catch(e => { workerP = null; throw e; });
  }
  return workerP;
}
async function loadImage(file){
  const bmp = await createImageBitmap(file, {imageOrientation:'from-image'});
  const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)) * (Math.max(bmp.width,bmp.height) < 1600 ? 1600/Math.max(bmp.width,bmp.height) : 1);
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width*scale); c.height = Math.round(bmp.height*scale);
  const g = c.getContext('2d', {willReadFrequently:true}); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close && bmp.close();
  // greyscale + contrast stretch (helps faint pen and phone shadows)
  const id = g.getImageData(0,0,c.width,c.height), d = id.data, hist = new Uint32Array(256);
  for(let i=0;i<d.length;i+=4){ const v = (d[i]*299 + d[i+1]*587 + d[i+2]*114)/1000|0; d[i]=d[i+1]=d[i+2]=v; hist[v]++; }
  let lo=0, hi=255, acc=0, n=d.length/4; for(;lo<255;lo++){ acc+=hist[lo]; if(acc>n*0.01) break; } acc=0; for(;hi>0;hi--){ acc+=hist[hi]; if(acc>n*0.05) break; }
  const span = Math.max(30, hi-lo); for(let i=0;i<d.length;i+=4){ let v=(d[i]-lo)*255/span; v = v<0?0:v>255?255:v; d[i]=d[i+1]=d[i+2]=v; }
  g.putImageData(id,0,0);
  return {canvas:c, ctx:g, w:c.width, h:c.height, gray:id.data};
}
function wordsOf(data){
  const out=[];
  (data.blocks||[]).forEach(b=>(b.paragraphs||[]).forEach(p=>(p.lines||[]).forEach((l,li)=>(l.words||[]).forEach(w=>out.push({t:w.text, c:w.confidence, x0:w.bbox.x0,y0:w.bbox.y0,x1:w.bbox.x1,y1:w.bbox.y1, line:l})))));
  return out;
}
// find printed labels -> pairs (page u,v) -> (image x,y)
function anchorPairs(words, page){
  const pairs=[];
  const toks = words.map(w=>norm(w.t));
  for(const a of MAP.anchors){ if(a.p!==page) continue;
    const parts = a.t.split(/\s+/).map(norm).filter(Boolean);
    const want = parts.slice(0, Math.min(2, parts.length)).join('');
    if(want.length < 4) continue;
    for(let i=0;i<words.length;i++){
      let s=toks[i], j=i;
      while(s.length < want.length && j+1<words.length && Math.abs(words[j+1].y1-words[i].y1) < (words[i].y1-words[i].y0)*0.8){ j++; s+=toks[j]; }
      if(s.startsWith(want) && (want.length>=6 || s===want)){ pairs.push({u:a.xy[0], v:a.xy[1], x:words[i].x0, y:words[i].y1, label:a.t, wi:i}); }
    }
  }
  // one label text can appear more than once (e.g. DATE): keep nearest-to-expected later via robust fit
  return pairs;
}
function solve3(A, b){ // least squares for x = a*u + c*v + e
  let s=[[0,0,0],[0,0,0],[0,0,0]], r=[0,0,0];
  A.forEach((row,i)=>{ for(let p=0;p<3;p++){ r[p]+=row[p]*b[i]; for(let q=0;q<3;q++) s[p][q]+=row[p]*row[q]; } });
  const det = m => m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1]) - m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0]) + m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]);
  const D = det(s); if(Math.abs(D) < 1e-12) return null;
  return [0,1,2].map(k=>{ const m=s.map((row,i)=>row.map((v,j)=>j===k?r[i]:v)); return det(m)/D; });
}
function fitAffine(pairs){
  let use = pairs.slice(), T=null;
  for(let round=0; round<6; round++){
    if(use.length < 3) return null;
    const A = use.map(p=>[p.u,p.v,1]);
    const ax = solve3(A, use.map(p=>p.x)), ay = solve3(A, use.map(p=>p.y)); if(!ax||!ay) return null;
    T = {ax, ay};
    const res = use.map(p=>Math.hypot(ax[0]*p.u+ax[1]*p.v+ax[2]-p.x, ay[0]*p.u+ay[1]*p.v+ay[2]-p.y));
    const med = res.slice().sort((a,b)=>a-b)[res.length>>1];
    const lim = Math.max(med*3, 8);
    const keep = use.filter((p,i)=>res[i] <= lim);
    if(keep.length === use.length) break; use = keep;
  }
  T.n = use.length; return T;
}
const map = (T,u,v) => [T.ax[0]*u+T.ax[1]*v+T.ax[2], T.ay[0]*u+T.ay[1]*v+T.ay[2]];
function inv(T){ const [a,b,c]=T.ax, [d,e,f]=T.ay, det=a*e-b*d; return (x,y)=>{ const X=x-c, Y=y-f; return [(e*X-b*Y)/det, (-d*X+a*Y)/det]; }; }
function bounds(T, r){ const pts=[map(T,r[0],r[1]),map(T,r[2],r[1]),map(T,r[0],r[3]),map(T,r[2],r[3])]; return [Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))]; }
function darkness(img, T, r){
  const I = inv(T), mu=(r[2]-r[0])*0.26, mv=(r[3]-r[1])*0.26, u0=r[0]+mu, u1=r[2]-mu, v0=r[1]+mv, v1=r[3]-mv;
  const [bx0,by0,bx1,by1] = bounds(T, r);
  let dark=0, tot=0;
  for(let y=Math.max(0,Math.floor(by0)); y<=Math.min(img.h-1,Math.ceil(by1)); y++) for(let x=Math.max(0,Math.floor(bx0)); x<=Math.min(img.w-1,Math.ceil(bx1)); x++){
    const [u,v]=I(x,y); if(u<u0||u>u1||v<v0||v>v1) continue; tot++; if(img.gray[(y*img.w+x)*4] < 110) dark++; }
  return tot ? dark/tot : 0;
}
function textIn(words, T, r, used){
  const I = inv(T), h=(r[3]-r[1]);
  const inside = words.filter((w,i)=>{ if(used.has(i)) return false; const [u,v]=I((w.x0+w.x1)/2,(w.y0+w.y1)/2);
    if(!(u>=r[0]-0.005 && u<=r[2]+0.005 && v>=r[1]-h*0.15 && v<=r[3]+h*0.12 && w.c > 20 && /[A-Za-z0-9@]/.test(w.t))) return false;
    if(v > r[3]-h*0.2 && LABELW.has(norm(w.t))) return false;
    return true; });
  inside.forEach(w=>{ const c=I((w.x0+w.x1)/2,(w.y0+w.y1)/2); w._u=c[0]; w._v=c[1]; });
  const lh=(r[3]-r[1])*0.5;
  inside.sort((a,b)=> Math.abs(a._v-b._v) > lh ? a._v-b._v : a._u-b._u);
  inside.forEach(w=>used.add(words.indexOf(w)));
  return {text: inside.map(w=>w.t).join(' ').replace(/\s+/g,' ').trim(), conf: inside.length ? inside.reduce((s,w)=>s+w.c,0)/inside.length : 0};
}
const pad2 = n => String(n).padStart(2,'0');
function parseDate(s){ const m = String(s).replace(/[Oo]/g,'0').replace(/[Il|]/g,'1').match(/(\d{1,2})\s*[\/\-. ]\s*(\d{1,2})\s*[\/\-. ]\s*(\d{2,4})/); if(!m) return '';
  let [_,d,mo,y]=m; d=+d; mo=+mo; y=+y; if(y<100) y += y>40?1900:2000; if(d<1||d>31||mo<1||mo>12||y<1900||y>2100) return ''; return `${y}-${pad2(mo)}-${pad2(d)}`; }
function parseMonth(s){ const m = String(s).replace(/[Oo]/g,'0').match(/(\d{1,2})\s*[\/\-. ]\s*(\d{4})/); if(!m) return ''; const mo=+m[1]; return mo>=1&&mo<=12 ? `${m[2]}-${pad2(mo)}` : ''; }
function clean(type, s){
  if(!s) return '';
  if(type==='date') return parseDate(s);
  if(type==='month') return parseMonth(s);
  if(type==='number'){ const t=s.replace(/[Oo]/g,'0').replace(/[Il|]/g,'1').replace(/,/g,'').match(/\d+(\.\d+)?/); return t?t[0]:''; }
  if(type==='tel'){ const t = s.replace(/[Oo]/g,'0').replace(/[Il|]/g,'1').replace(/[^\d+]/g,''); return t.length>=7 ? t : ''; }
  if(type==='email'){ const t = s.replace(/\s+/g,'').toLowerCase(); return /\S+@\S+\.\S+/.test(t) ? t : t; }
  if(type==='name') return s.toUpperCase().replace(/[^A-Z0-9 .'\-]/g,'').replace(/\s+/g,' ').trim();
  return s.trim();
}
async function readPage(file, progress){
  const img = await loadImage(file);
  const worker = await getWorker(progress);
  const {data} = await worker.recognize(img.canvas, {}, {blocks:true});
  const words = wordsOf(data);
  const best = [...new Set(MAP.anchors.map(a=>a.p))].map(p=>{ const pr = anchorPairs(words,p); const T = fitAffine(pr); return {p, T, n: T?T.n:0}; }).sort((a,b)=>b.n-a.n)[0];
  return {img, words, page: best.n>=3 ? best.p : 0, T: best.T, anchors: best.n};
}
async function read(files, progress, kind){
  useMap(kind||'member');
  const values={}, filled=new Set(), report=[];
  let i=0;
  for(const f of files){ i++;
    const pg = await readPage(f, (s,p)=>progress && progress(i, files.length, s, p));
    report.push({page:pg.page, anchors:pg.anchors});
    if(!pg.page) continue;
    const used = new Set();
    for(const fd of MAP.fields.filter(x=>x.p===pg.page)){
      const {text} = textIn(pg.words, pg.T, fd.r, used);
      const v = clean(fd.type, text);
      if(v){ values[fd.key] = v; filled.add(fd.key); }
    }
    const ticks = MAP.ticks.filter(x=>x.p===pg.page).map(t=>({...t, d: darkness(pg.img, pg.T, t.r)}));
    const ds = ticks.map(t=>t.d).sort((a,b)=>a-b), base = ds[Math.floor(ds.length*0.3)] || 0;
    for(const t of ticks){
      const on = t.d > Math.max(0.2, base*3 + 0.1);
      if(!on) continue;
      if(t.mode==='r'){ values[t.key]=t.val; }
      else if(t.mode==='c'){ (values[t.key] = values[t.key] || []).push(t.val); }
      else values[t.key]=true;
      filled.add(t.key);
    }
  }
  if(kind==='partner') return {values, filled:[...filled], report};
  if(values.formDate && !values.dateSigned) { values.dateSigned = values.formDate; filled.add('dateSigned'); }
  delete values.formDate;
  if(values.allergiesTick && !values.allergies){ values.allergies='Yes (not specified)'; filled.add('allergies'); }
  if(values.otherNeedsTick && !values.otherNeeds){ values.otherNeeds='Yes (not specified)'; filled.add('otherNeeds'); }
  delete values.allergiesTick; delete values.otherNeedsTick;
  return {values, filled:[...filled], report};
}
window.TPNScan = { read, available: () => typeof Tesseract !== "undefined", _dbg: {readPage, anchorPairs, fitAffine, textIn, darkness, get MAP(){ return MAP; }} };
})();
