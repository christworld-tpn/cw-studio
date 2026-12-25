// Keeps the app shell available offline, and shows phone alerts even when the app is closed.
// Records sync through Firebase.
const CACHE = 'tpn-treasury-v38';
const SHELL = ['./', './index.html', './config.js', './logo.png', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './fb/firebase-app-compat.js', './fb/firebase-auth-compat.js', './fb/firebase-firestore-compat.js', './fb/firebase-messaging-compat.js'];

// ---- phone alerts ----
// Every alert from the reminder server arrives here, whether the app is open, in the
// background or fully closed, and is always shown as a real notification with the
// phone's alert sound (unless the phone itself is on silent or Do Not Disturb).
const isApple = /iPhone|iPad|iPod|Macintosh/.test(self.navigator.userAgent || '');
function readPush(e) {
  let j = {}; try { j = e.data ? e.data.json() : {}; } catch (x) { try { j = { data: { body: e.data.text() } }; } catch (y) {} }
  return j.data || j.notification || j || {};
}
self.addEventListener('push', e => {
  const d = readPush(e), call = d.kind === 'call' || (!d.kind && (d.tag || '') === 'call');
  e.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    // tell an open app, so it can play its own in-app sound
    wins.forEach(c => c.postMessage({ tpnPush: d }));
    const focused = wins.some(c => c.focused && c.visibilityState === 'visible');
    // Apple phones require every alert to be shown; elsewhere, skip it if the app is already on screen
    if (focused && !isApple && !call) return;
    if (self.navigator && navigator.setAppBadge) navigator.setAppBadge(Number(d.badge) || 1).catch(() => {});
    return self.registration.showNotification(d.title || 'TPN', {
      body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: d.tag || 'tpn',
      renotify: true, silent: false, requireInteraction: call, data: { url: d.url || '#dashboard' },
      vibrate: call ? [600, 300, 600, 300, 600, 300, 600, 300, 600] : [250, 120, 250]
    });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '#dashboard', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if (c.url.startsWith(self.registration.scope)) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return clients.openWindow(url);
  }));
});

// ---- offline shell ----
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); }); // always the newest files, never an old browser copy
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'tpn-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // the church fonts: saved on the phone after the first time
  if (e.request.method === 'GET' && /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.open('tpn-fonts').then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/version.txt')) return;
  // open instantly from the copy saved on the phone, and quietly fetch the newest copy for next time
  const fresh = fetch(e.request).then(r => { if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; });
  e.respondWith(caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' }).then(hit => {
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh.catch(() => caches.match('./index.html'));
  }));
});
