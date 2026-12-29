const cacheName = 'connect-words-standalone-v19';
const assets = ['./index.html', './ladder.html', './ladder.js?v=6', './style.css?v=theme2', './dungeon.css?v=2', './dungeon.css?v=5', './ladder-rules.mjs?v=3', './style.css', './game.html', './editor.html', './editor.js', './game.js?v=bot-level1', './bot-policy.mjs?v=2', './rules.mjs', './library.mjs', './words.mjs', './dictionary.txt', './vocabulary.json', './cefr-j.json', './countries.json', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('connect-words-') && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (event.request.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.match('./index.html')));
    return;
  }
  if (event.request.mode === 'navigate' && ['/game', '/game.html'].includes(url.pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.match('./game.html')));
    return;
  }
  if (event.request.mode === 'navigate' && ['/editor', '/editor.html'].includes(url.pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.match('./editor.html')));
    return;
  }
  if (event.request.mode === 'navigate' && url.pathname === '/ladder.html') {
    event.respondWith(fetch(event.request).catch(() => caches.match('./ladder.html')));
    return;
  }
  event.respondWith(caches.match(event.request).then(saved => saved || fetch(event.request)));
});

