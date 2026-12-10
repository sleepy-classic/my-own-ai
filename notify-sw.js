/* Classic service worker: app-shell cache, offline page and notification clicks.
   Bump CACHE_VERSION whenever a shell file changes. An installed app keeps the
   old shell until the version changes. */
var CACHE_PREFIX = 'classic-shell-';
var CACHE_VERSION = '2026-12-10-final-11';
var RUNTIME_CACHE = 'classic-runtime-v1';
var RUNTIME_ORIGIN = 'https://cdn.jsdelivr.net';
var CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
var OFFLINE_URL = 'offline.html';

var SHELL = [
  'index.html',
  'offline.html',
  'manifest.webmanifest',
  'favicon.png',
  'apple-touch-icon.png',
  'assets/icon.svg',
  'assets/classic.css',
  'assets/hero.jpg',
  'assets/mark.png',
  'assets/orb.png',
  'assets/icon-32.png',
  'assets/views.css',
  'assets/sheets.css',
  'assets/lumen.js',
  'assets/core.js',
  'assets/notify.js',
  'assets/offline.js',
  'assets/local-model.js',
  'assets/trust.js',
  'assets/health.js',
  'assets/cost.js',
  'assets/repair.js',
  'assets/voice.js',
  'assets/camera.js',
  'assets/library.js',
  'assets/templates.js',
  'assets/share.js',
  'assets/fullscreen.js',
  'assets/github-publish.js',
  'assets/arena.js',
  'assets/schedules.js',
  'assets/reminders.js',
  'assets/demo.js',
  'assets/skills.js',
  'assets/rooms.js',
  'assets/recap.js',
  'assets/panels.js',
  'assets/charts.js',
  'assets/tour.js',
  'assets/brain.js',
  'assets/providers.js',
  'github-connect.js',
  'assets/tools.js',
  'assets/workspace.js',
  'assets/home.js',
  'assets/stage4.js',
  'assets/chatpro.js',
  'assets/answertools.js',
  'assets/space.js',
  'assets/finish.js',
  'assets/app.js',
  'assets/shell.js',
  'assets/studio.js',
  'assets/plus.js',
  'assets/widgets.js',
  'assets/tiers.js',
  'assets/votes.js',
  'assets/council.js',
  'assets/automations.js',
  'assets/background.js',
  'assets/settings.js',
  'assets/auth.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(SHELL.map(function (url) {
        // One missing file must not stop the worker from installing.
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME) return caches.delete(key);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function offlineResponse() {
  return new Response('<!doctype html><meta charset="utf-8"><title>Offline</title>' +
    '<body style="background:#050506;color:#f4f4f5;font:16px system-ui;padding:40px">' +
    '<h1>You are offline</h1><p>Open Classic once while online to save it for offline use.</p>' +
    '</body>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

function fromCache() {
  return caches.match('index.html', { ignoreSearch: true }).then(function (hit) {
    return hit || caches.match(OFFLINE_URL, { ignoreSearch: true });
  }).then(function (hit) {
    return hit || offlineResponse();
  });
}

function navigation(request) {
  if (self.navigator && self.navigator.onLine === false) return fromCache();
  return fetch(request).then(function (response) {
    // A proxy or gateway error is not the app. Serve the saved shell instead.
    if (!response || !response.ok) return fromCache();
    if (!response.redirected) {
      var path = '';
      try { path = new URL(response.url).pathname; } catch (e) { path = ''; }
      // Never store a temporary preview bootstrap page as the app shell.
      if (path === '/' || /\/index\.html$/.test(path)) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put('index.html', copy); }).catch(function () {});
      }
    }
    return response;
  }).catch(fromCache);
}

function asset(request, url) {
  // The cache key is the full URL, query included. A build stamp such as
  // classic.css?v=20261209-final-5 therefore never reuses an older file.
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
  // The local model library and its CPU runtime are kept for offline use.
  if (url.origin === RUNTIME_ORIGIN && url.pathname.indexOf('/npm/@huggingface/transformers') >= 0) {
    event.respondWith(caches.open(RUNTIME_CACHE).then(function (cache) {
      return cache.match(request).then(function (hit) {
        if (hit) return hit;
        return fetch(request).then(function (response) {
          if (response && response.ok) cache.put(request, response.clone()).catch(function () {});
          return response;
        });
      });
    }).catch(function () { return fetch(request); }));
    return;
  }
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
