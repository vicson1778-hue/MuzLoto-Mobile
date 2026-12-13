const cacheName = 'muzloto-mobile-v1';
const shellFiles = ["index.html", "winter.css", "winter.js", "mobile.js", "lyrics.js", "winter-karaoke.js", "winter-rules.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "art/host-tree.png", "art/winter-card-characters.png", "art/winter-garland-side.png", "art/winter-garland.png", "art/winter-header.png", "art/brand.svg"];
const shell = new Set(shellFiles.map(file => new URL(file, self.registration.scope).href));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...shell])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('muzloto-mobile-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  url.search = '';
  if (url.href === self.registration.scope) url.pathname += 'index.html';
  if (event.request.method !== 'GET' || !shell.has(url.href)) return;
  event.respondWith(caches.open(cacheName).then(async cache =>
    await cache.match(url.href) || fetch(event.request)));
});
