// CW Studios cutter — runs on the video (PeerTube) server.
// Every minute it looks for edits saved in the app's cut editor (Firestore "tv_edits"),
// downloads the video from PeerTube, keeps only the chosen pieces, joins them,
// and replaces the video in PeerTube. The message keeps its date (the app uses its own "at" date).
//
// Needs:  node 18+, ffmpeg, and   npm i firebase-admin
// Settings (in /etc/cw-cutter.env or the environment):
//   PT_URL=https://videos.example.org   PT_USER=...   PT_PASS=...
//   GOOGLE_APPLICATION_CREDENTIALS=/opt/cw/firebase-admin.json   (service account for tpn-church-admin)
// PeerTube admin setting needed: Administration → Configuration → VOD → "Allow users to replace a video file" ON.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const PT = (process.env.PT_URL || '').replace(/\/$/, '');
const WORK = process.env.CW_WORK || path.join(os.tmpdir(), 'cw-cutter');
const CHUNK = 50 * 1024 * 1024;
const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------- the cutting itself (tested on its own with --test) ----------
function run(cmd, args) {
  return new Promise((ok, bad) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] }); let err = '';
    p.stderr.on('data', d => { err = (err + d).slice(-4000); });
    p.on('close', c => (c === 0 ? ok() : bad(new Error(cmd + ' failed: ' + err.split('\n').slice(-6).join(' ')))));
  });
}
// keep = [{s, e}, ...] in seconds. Each piece is cut exactly (re-encoded), then the pieces are joined.
export async function cutVideo(src, keep, out, dir) {
  const parts = [];
  for (let i = 0; i < keep.length; i++) {
    const { s, e } = keep[i], part = path.join(dir, 'part' + i + '.mp4');
    await run('ffmpeg', ['-y', '-ss', String(s), '-i', src, '-t', String(e - s), '-map', '0:v:0', '-map', '0:a:0?',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', part]);
    parts.push(part);
  }
  const list = path.join(dir, 'list.txt');
  await fsp.writeFile(list, parts.map(p => "file '" + p.replace(/'/g, "'\\''") + "'").join('\n'));
  const tmp = out + '.tmp.mp4';
  await run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', tmp]);
  await fsp.rename(tmp, out);
  for (const p of parts) await fsp.rm(p, { force: true });
}

// ---------- PeerTube ----------
let tok = null;
async function token() {
  if (tok && tok.until > Date.now()) return tok.t;
  const c = await (await fetch(PT + '/api/v1/oauth-clients/local')).json();
  const r = await fetch(PT + '/api/v1/users/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret, grant_type: 'password', username: process.env.PT_USER, password: process.env.PT_PASS }) });
  const j = await r.json(); if (!j.access_token) throw new Error('PeerTube login failed');
  tok = { t: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 }; return tok.t;
}
async function ptj(p, o = {}) {
  const r = await fetch(PT + p, { ...o, headers: { authorization: 'Bearer ' + await token(), ...(o.headers || {}) } });
  if (!r.ok) throw new Error('PeerTube ' + p + ' → ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.status === 204 ? {} : r.json().catch(() => ({}));
}
async function download(url, file) {
  const r = await fetch(url, { headers: { authorization: 'Bearer ' + await token() } });
  if (!r.ok) throw new Error('download → ' + r.status);
  const w = fs.createWriteStream(file);
  for await (const c of r.body) if (!w.write(c)) await new Promise(f => w.once('drain', f));
  await new Promise(f => w.end(f));
}
async function bestFileUrl(v) {
  try { const s = await ptj('/api/v1/videos/' + v.uuid + '/source'); if (s.fileDownloadUrl) return s.fileDownloadUrl; } catch (e) {}
  const files = [...(v.files || []), ...((v.streamingPlaylists || [])[0]?.files || [])].filter(f => f.fileDownloadUrl);
  files.sort((a, b) => (b.resolution?.id || 0) - (a.resolution?.id || 0));
  if (!files.length) throw new Error('no downloadable file');
  return files[0].fileDownloadUrl;
}
// resumable upload: initPath is replace-resumable (swap the file) or upload-resumable (new video)
async function upload(initPath, file, fields) {
  const size = (await fsp.stat(file)).size;
  const init = await fetch(PT + initPath, { method: 'POST', headers: { authorization: 'Bearer ' + await token(), 'content-type': 'application/json',
    'x-upload-content-length': String(size), 'x-upload-content-type': 'video/mp4' }, body: JSON.stringify({ filename: path.basename(file), ...fields }) });
  if (init.status !== 201 && init.status !== 200) throw new Error('upload start → ' + init.status + ' ' + (await init.text()).slice(0, 200));
  let loc = init.headers.get('location'); if (loc.startsWith('//')) loc = 'https:' + loc; else if (loc.startsWith('/')) loc = PT + loc;
  const fh = await fsp.open(file, 'r'); let res;
  try {
    for (let a = 0; a < size; a += CHUNK) {
      const n = Math.min(CHUNK, size - a), buf = Buffer.alloc(n); await fh.read(buf, 0, n, a);
      res = await fetch(loc, { method: 'PUT', headers: { authorization: 'Bearer ' + await token(), 'content-type': 'application/octet-stream',
        'content-range': 'bytes ' + a + '-' + (a + n - 1) + '/' + size, 'content-length': String(n) }, body: buf });
      if (res.status !== 308 && !res.ok) throw new Error('upload part → ' + res.status + ' ' + (await res.text()).slice(0, 200));
    }
  } finally { await fh.close(); }
  return res.json().catch(() => ({}));
}

// ---------- one job ----------
async function doJob(db, ref, job) {
  const dir = path.join(WORK, ref.id); await fsp.mkdir(dir, { recursive: true });
  const vref = db.collection('tv_videos').doc(job.vid);
  try {
    await ref.update({ st: 'working', started: new Date() });
    const vdoc = (await vref.get()).data() || {};
    const ptId = job.pt || vdoc.pt; if (!ptId) throw new Error('video has no PeerTube id');
    const v = await ptj('/api/v1/videos/' + ptId);
    const src = path.join(dir, 'source.mp4'), out = path.join(dir, 'cut.mp4');
    log('job', ref.id, 'downloading', v.name); await download(await bestFileUrl(v), src);
    const keep = (job.keep || []).map(k => ({ s: Math.max(0, +k.s), e: +k.e })).filter(k => k.e > k.s + 0.2);
    if (!keep.length) throw new Error('nothing to keep');
    log('job', ref.id, 'cutting', keep.length, 'pieces'); await cutVideo(src, keep, out, dir);
    let copyPt = null;
    if (job.copy) { // private, uncut copy for the media team
      log('job', ref.id, 'saving the uncut copy');
      const r = await upload('/api/v1/videos/upload-resumable', src, { name: (v.name + ' (uncut)').slice(0, 120), channelId: v.channel.id, privacy: 3, waitTranscoding: true });
      copyPt = r.video?.uuid || null;
    }
    log('job', ref.id, 'replacing the video'); await upload('/api/v1/videos/' + v.uuid + '/source/replace-resumable', out, {});
    const dur = keep.reduce((a, k) => a + k.e - k.s, 0);
    await vref.update({ editing: false, dur: Math.round(dur), ...(copyPt ? { uncutPt: copyPt } : {}) }); // "at" (the date) is not touched
    await ref.update({ st: 'done', ended: new Date(), copyPt });
    log('job', ref.id, 'done');
  } catch (e) {
    log('job', ref.id, 'FAILED', e.message);
    await ref.update({ st: 'failed', msg: String(e.message).slice(0, 300), ended: new Date() }).catch(() => {});
    await vref.update({ editing: false }).catch(() => {});
  } finally { await fsp.rm(dir, { recursive: true, force: true }); }
}

async function main() {
  const admin = (await import('firebase-admin')).default;
  admin.initializeApp({ credential: admin.credential.applicationDefault() });
  const db = admin.firestore();
  log('CW cutter started. PeerTube:', PT);
  for (;;) {
    try {
      const q = await db.collection('tv_edits').where('st', '==', 'waiting').limit(5).get();
      for (const d of q.docs.sort((a, b) => (a.data().at?.toMillis?.() || 0) - (b.data().at?.toMillis?.() || 0))) await doJob(db, d.ref, d.data());
    } catch (e) { log('check failed:', e.message); }
    await new Promise(f => setTimeout(f, 60000));
  }
}

// self-test of the cutting only:  node cw-cutter.mjs --test input.mp4 "10-20,40-55" out.mp4
if (process.argv[2] === '--test') {
  const [, , , src, spec, out] = process.argv; const dir = path.join(WORK, 'test'); await fsp.mkdir(dir, { recursive: true });
  await cutVideo(src, spec.split(',').map(x => { const [s, e] = x.split('-').map(Number); return { s, e }; }), out, dir);
  console.log('ok');
} else if (import.meta.url === 'file://' + process.argv[1]) main();
