/* Classic service worker: a shell cache, the offline page and notification
   clicks. The cache name carries the app version, so a new build never reuses
   an old file. A version change also throws every old cache away. */
var VERSION = '2026.12.09.23';            // must equal version.json; the tests check it
var CACHE_PREFIX = 'classic-shell-';
var CACHE_NAME = CACHE_PREFIX + VERSION;
var OFFLINE_URL = 'offline.html';

/* Only the offline page and the small pictures are listed here. A stylesheet
   or a script is saved from the page's own request, which always carries the
   build stamp, so an old copy can never answer a new build. */
var SHELL = [
  'index.html',
  'offline.html',
  'manifest.webmanifest',
  'favicon.png',
  'apple-touch-icon.png',
  'assets/icon.svg',
  'assets/mark.png',
  'assets/orb.png',
  'assets/icon-32.png'
];

/* Save the page and the exact files it asks for, stamp included, so the app
   still opens offline and no older copy is ever used. */
function savePageAssets(cache) {
  return fetch('index.html', { cache: 'no-store' }).then(function (response) {
    if (!response || !response.ok) return null;
    var copy = response.clone();
    return response.text().then(function (html) {
      var urls = [];
      ['src="', 'href="'].forEach(function (attr) {
        var from = 0;
        while (true) {
          var at = html.indexOf(attr, from);
          if (at < 0) break;
          var start = at + attr.length;
          var end = html.indexOf('"', start);
          if (end < 0) break;
          var url = html.slice(start, end);
          if (url.indexOf('assets/') === 0) urls.push(url);
          from = end + 1;
        }
      });
      return Promise.all(urls.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
      })).then(function () { return cache.put('index.html', copy); });
    });
  }).catch(function () {});
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(SHELL.map(function (url) {
        // One missing file must not stop the worker from installing.
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
      })).then(function () { return savePageAssets(cache); });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  // Take over open pages at once, then delete every cache that is not this
  // build's cache: the old styles and scripts go with it.
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) return caches.delete(key);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  var data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'VERSION' && event.source) event.source.postMessage({ type: 'VERSION', version: VERSION });
});

function offlineResponse() {
  return new Response('<!doctype html><meta charset="utf-8"><title>Offline</title>' +
    '<body style="background:#050506;color:#f4f4f5;font:16px system-ui;padding:40px">' +
    '<h1>You are offline</h1><p>Open Classic once while online to save it for offline use.</p>' +
    '</body>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

/* The saved page is only a fallback for offline use or a proxy error. */
function fromCache() {
  return caches.match('index.html', { ignoreSearch: true }).then(function (hit) {
    return hit || caches.match(OFFLINE_URL, { ignoreSearch: true });
  }).then(function (hit) {
    return hit || offlineResponse();
  });
}

/* A page is always asked of the network first, so a new build shows on the
   first open. The copy is saved only for when the network is gone. The request
   skips the browser's own cache too: a saved page must never hide a new build. */
function navigation(request) {
  if (self.navigator && self.navigator.onLine === false) return fromCache();
  return fetch(request, { cache: 'no-store' }).then(function (response) {
    // A proxy or gateway error is not the app. Serve the saved shell instead.
    if (!response || !response.ok) return fromCache();
    if (!response.redirected) {
      var path = '';
      try { path = new URL(response.url).pathname; } catch (e) { path = ''; }
      // Never store a temporary preview bootstrap page as the app shell.
      if (path === '/' || path.slice(-11) === '/index.html') {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put('index.html', copy); }).catch(function () {});
      }
    }
    return response;
  }).catch(fromCache);
}

function asset(request, url) {
  /* The cache key is the full URL, query included. A build stamp such as
     classic.css?v=2026.12.09.23 therefore never reuses an older file. */
  var key = url.pathname + url.search;
  return caches.open(CACHE_NAME).then(function (cache) {
    return cache.match(key).then(function (hit) {
      var network = fetch(request).then(function (response) {
        if (response && response.ok) cache.put(key, response.clone()).catch(function () {});
        return response;
      }).catch(function () {
        return hit || offlineResponse();
      });
      return hit || network;
    });
  }).catch(function () {
    return fetch(request).catch(offlineResponse);
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0) return;
  if (url.pathname === '/version.json') return;
  if (request.mode === 'navigate') {
    event.respondWith(navigation(request));
    return;
  }
  event.respondWith(asset(request, url));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = event.notification.data && event.notification.data.url || './';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clients) {
    for (var i = 0; i < clients.length; i++) {
      if ('focus' in clients[i]) {
        if ('navigate' in clients[i]) clients[i].navigate(target);
        return clients[i].focus();
      }
    }
    return self.clients.openWindow(target);
  }));
});
