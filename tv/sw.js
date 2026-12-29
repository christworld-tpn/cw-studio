// CCW Studios offline shell. Videos are never stored here (they stream from the studio server).
const CACHE = 'cw-studios-v54';
const SHELL = ['./', 'index.html', 'config.js', 'hls.min.js', 'logo.png', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'emblem.webp', 'logo-t.webp', 'cinzel600.woff2', 'fb/firebase-app-compat.js', 'fb/firebase-auth-compat.js', 'fb/firebase-firestore-compat.js', 'fb/firebase-messaging-compat.js', 'partner/', 'partner/config.js', 'bn/midweek-p.jpg', 'bn/midweek-t.webp', 'bn/sacred-p.jpg', 'bn/sacred-t.webp'];
// message pictures are kept on the phone too, so Home shows at once and the video server is asked for each picture only once
const PICS = 'cw-pics';
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== PICS).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin !== location.origin && /^\/tv\/t\//.test(u.pathname)) return e.respondWith((async () => {
    const c = await caches.open(PICS), hit = await c.match(u.href); if (hit) return hit;
    try { const r = await fetch(u.href, { mode: 'cors', credentials: 'omit' }); if (r.ok && r.status === 200) { const k = r.clone(); e.waitUntil(c.put(u.href, k).then(async () => { const ks = await c.keys(); if (ks.length > 400) await Promise.all(ks.slice(0, ks.length - 400).map(x => c.delete(x))); }).catch(() => {})); } return r; } catch (x) { return fetch(e.request); }
  })());
  if (e.request.method !== 'GET' || u.origin !== location.origin || /^\/windows\/?$/i.test(u.pathname) || /^\/(e|go|doors)(\/|$)/.test(u.pathname)) return; // guest pages and download link: straight to the server
  // the page and settings: newest first, saved copy when offline; everything else: saved copy first
  const fresh = !/\.[a-z0-9]+$/i.test(u.pathname) || u.pathname.endsWith('.html') || u.pathname.endsWith('config.js'); // pages (also /host without .html): newest first
  // pages open at once from the saved copy, and the newest copy is fetched behind; the page itself then checks version.txt and reloads if a newer version is out
  if (fresh) e.respondWith((async () => {
    const saved = await caches.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' ? await caches.match('index.html') : null);
    const net = fetch(e.request, { cache: 'no-store' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; });
    if (!saved) return net.catch(() => caches.match('index.html'));
    e.waitUntil(net.then(() => {}, () => {})); return saved;
  })());
  else e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
// ---- reminders from the media team: shown as phone notifications, even when the app is closed ----
self.addEventListener('push', e => {
  let j = {}; try { j = e.data ? e.data.json() : {}; } catch (x) {}
  const d = j.data || j.notification || j || {};
  e.waitUntil(self.registration.showNotification(d.title || 'CCW Studios', { body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: d.tag || 'cw', renotify: true, data: { url: d.url || '#home' }, vibrate: [250, 120, 250] }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '#home', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if (c.url.startsWith(self.registration.scope)) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return clients.openWindow(url);
  }));
});
