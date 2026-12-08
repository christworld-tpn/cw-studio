// CW Studios offline shell. Videos are never stored here (they stream from the studio server).
const CACHE = 'cw-studios-v3';
const SHELL = ['./', 'index.html', 'config.js', 'hls.min.js', 'logo.png', 'manifest.webmanifest', 'host.html', 'host.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // the page and settings: newest first, saved copy when offline; everything else: saved copy first
  const fresh = !/\.[a-z0-9]+$/i.test(u.pathname) || u.pathname.endsWith('.html') || u.pathname.endsWith('config.js'); // pages (also /host without .html): newest first
  if (fresh) e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
  else e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
