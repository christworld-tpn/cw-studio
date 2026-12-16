// TPN Media Studio: opens fast and keeps working on a weak connection. New versions load by themselves.
const V = 'tpnms-11';
const CORE = ['./', 'index.html', 'app.js', 'editor.js', 'picture.js', 'design.js', 'tpl.js', 'ai.js', 'data.js', 'icons.js', 'config.js', 'lib/fabric.min.js', 'logo.png', 'app-icon.png', 'icons/icon-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // the app's own files: newest from the network, the saved copy when offline or slow
  e.respondWith((async () => {
    const c = await caches.open(V);
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    const hit = await c.match(e.request);
    if (!hit) return net;
    return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(() => r(hit), 2500))]);
  })());
});
