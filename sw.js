'use strict';
// Guarda la app en el equipo para que abra sin internet.
// Primero intenta traer la versión nueva de internet (así las actualizaciones se ven al abrir la app);
// si no hay conexión, usa la copia guardada.
const CACHE = 'cem-dj-movil-15';
const FILES = ['./', 'index.html', 'app.js', 'metadata.js', 'styles.css', 'manifest.webmanifest', 'logo.jpg', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('cem-dj-movil-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.headers.has('range')) return; // Leave native audio range requests untouched.
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
    try {
      const res = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', signal: ctl.signal });
      if (res.ok) e.waitUntil(cache.put(req, res.clone()));
      if (!res.ok) return (await cache.match(req, { ignoreSearch: true })) || res;
      return res;
    } catch {
      return (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await cache.match('index.html') : null) || Response.error();
    } finally { clearTimeout(t); }
  })());
});
