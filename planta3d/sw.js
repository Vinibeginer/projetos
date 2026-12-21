// Service worker do Planta → 3D: torna o app instalável. Não guarda versões antigas do app (tudo vem da internet,
// assim cada atualização chega na hora); sem conexão, mostra um aviso. Os projetos ficam no navegador (localStorage).
const CACHE = 'planta3d-offline-v1';
const OFFLINE = 'offline.html';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, 'icons/icon-192.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return; // só a abertura das páginas
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});
