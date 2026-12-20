'use strict';

/* PriceMemory service worker.
   Network-first for the app shell (so a new deploy is picked up on the
   next online load, with no manual cache-version bump to forget),
   falling back to the cache when offline. Only this app's own shell
   files are intercepted or cached, and only this app's own caches are
   ever deleted — other apps on the same origin keep theirs. */

var CACHE_NAME = 'pricememory-v3';
var APP_SHELL = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) {
          var ours = key.indexOf('pricememory-') === 0;
          return ours && key !== CACHE_NAME ? caches.delete(key) : undefined;
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

/** Path of a request relative to this worker's scope, or null if outside. */
function shellPath(request) {
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return null;
  var scopePath = new URL(self.registration.scope).pathname;
  if (url.pathname.indexOf(scopePath) !== 0) return null;
  var rel = url.pathname.slice(scopePath.length);
  return APP_SHELL.indexOf(rel) !== -1 || rel === '' ? rel : null;
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  if (shellPath(request) === null) return; // not our shell: never intercept

  event.respondWith(
    fetch(request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    }).catch(function () {
      // Offline: serve the cached shell; navigations get the app itself.
      return caches.match(request, { ignoreSearch: true }).then(function (cached) {
        if (cached) return cached;
        if (request.mode === 'navigate') return caches.match('index.html');
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      });
    })
  );
});
