// Service worker: funciona sin conexión y recibe las notificaciones push
const VERSION = 'pm-v1';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'vendor/supabase.js', 'js/app.js', 'js/store.js', 'js/dates.js', 'js/planner.js', 'js/notify.js', 'js/parse.js', 'js/config.js', 'icons/icon-192.png', 'icons/badge.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // primero la red (para recibir mejoras), si no hay conexión, la copia guardada
    e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com/.test(url.host)) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res; })));
  }
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Planing Me', body: e.data && e.data.text() }; }
  const opts = {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag,
    icon: 'icons/icon-192.png', badge: 'icons/badge.png',
    data: { url: d.url || './', key: d.tag },
    actions: d.tag ? [{ action: 'snooze', title: 'Posponer 10 min' }, { action: 'done', title: 'Hecho' }] : [],
  };
  e.waitUntil(self.registration.showNotification(d.title || 'Planing Me', opts));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const key = e.notification.data && e.notification.data.key;
  const type = e.action || 'open';
  const target = new URL(key ? `./?open=${encodeURIComponent(key)}&action=${type}` : './', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = all.find((x) => x.url.startsWith(self.registration.scope));
    if (c) { await c.focus(); if (key) c.postMessage({ type, key }); return; }
    await self.clients.openWindow(target);
  })());
});
