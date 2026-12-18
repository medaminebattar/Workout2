/* ==========================================================================
   Service Worker — Asymétrie · Suivi
   Stratégie : cache-first pour la coquille de l'app (fonctionnement hors ligne
   total), avec mise à jour forcée du cache lors d'un changement de version.
   Change CACHE_VERSION à chaque modification de l'app pour forcer la MAJ.
   ========================================================================== */
const CACHE_VERSION = 'asym-v2.5.1';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon-32.png'
];

/* ---------- Installation : pré-cache frais (bypass cache HTTP) ---------- */
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_VERSION)
      .then(c => Promise.all(
        SHELL.map(url =>
          fetch(new Request(url, { cache: 'reload' }))
            .then(res => { if (res && res.ok) return c.put(url, res); })
            .catch(err => console.warn('[SW] précache ignoré', url, err))
        )
      ))
      .then(() => self.skipWaiting())
  );
});

/* ---------- Activation : purge des anciens caches ---------- */
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* ---------- Requêtes ---------- */
self.addEventListener('fetch', e => {
  const req = e.request;

  // On ne gère que les GET de même origine
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  // Navigation : réseau d'abord sans cache HTTP périmé, repli hors ligne
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then(c => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  // Ressources : cache d'abord, réseau en repli, puis mise en cache
  e.respondWith(
    caches.match(req).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
    })
  );
});

/* ---------- Message depuis la page (forcer la MAJ) ---------- */
self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});