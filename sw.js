'use strict';
// Cache dell'app per l'uso senza rete. Cambiare VERSIONE a ogni modifica dei file dell'app (stesso
// numero dell'ultima voce di novita.js): il telefono scarica il nuovo service worker e l'app si
// blocca su "Aggiornamento necessario" finché non si aggiorna.
// Il modulo cifrato (dati.bin) invece va sempre prima in rete e poi in cache, quindi un modulo
// nuovo arriva anche senza cambiare VERSIONE.
const VERSIONE = 'incarico-v9';
const FILE = [
  './',
  'index.html',
  'stile.css',
  'app.js',
  'cifratura.js',
  'testi.js',
  'novita.js',
  'immagini.js',
  'firma.js',
  'genera-pdf.js',
  'vendor/pdf-lib.min.js',
  'manifest.webmanifest',
  'icone/icona-192.png',
  'icone/icona-512.png',
  'icone/apple-touch-icon.png',
  'icone/icona-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSIONE);
    await cache.addAll(FILE);
    try { await cache.add('dati.bin'); } catch (err) { /* in locale può mancare */ }
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const nome of await caches.keys()) if (nome !== VERSIONE) await caches.delete(nome);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'salta') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.endsWith('.bin')) {
    // modulo: prima la rete (per accorgersi delle versioni nuove), poi la copia in cache
    e.respondWith((async () => {
      const cache = await caches.open(VERSIONE);
      try {
        const r = await fetch(req);
        if (r.ok) await cache.put(url.pathname.split('/').pop() === 'dati.bin' ? 'dati.bin' : req, r.clone());
        return r;
      } catch (err) {
        const c = await cache.match(url.pathname.split('/').pop() === 'dati.bin' ? 'dati.bin' : req, { ignoreSearch: true });
        if (c) return c;
        throw err;
      }
    })());
    return;
  }

  e.respondWith((async () => {
    const cache = await caches.open(VERSIONE);
    const c = await cache.match(req, { ignoreSearch: true });
    if (c) return c;
    if (req.mode === 'navigate') {
      const indice = await cache.match('index.html');
      if (indice) return indice;
    }
    return fetch(req);
  })());
});
