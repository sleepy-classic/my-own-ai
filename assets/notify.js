/* Classic notifications — opt-in device alerts, reliable in-app completion
   notices and the "new version ready" pill. */
(function (C) {
  'use strict';

  var PREF_KEY = 'notificationPrefs';
  var SEEN_KEY = 'notificationSeen';
  // The same string as version.json. It goes on the worker URL, so the
  // browser never reads a saved copy of an older worker.
  var VERSION = C.VERSION || '2026.12.09.23';
  var prefs = Object.assign({ system: false }, C.load(PREF_KEY, {}));
  var registrationPromise = null;
  var watched = false;
  var hadController = false;

  function save() { C.save(PREF_KEY, prefs); }
  function workerSupported() {
    return !!(navigator.serviceWorker && window.isSecureContext);
  }
  function systemSupported() {
    return !!(window.Notification && workerSupported());
  }

  /* ---------- a new build is waiting ---------- */
  function liftPill() {
    // On Chat the pill sits above the message box, so it covers no key.
    var wrap = document.querySelector('.composer-wrap');
    var chat = document.getElementById('v-chat');
    var height = wrap && chat && !chat.classList.contains('hide') ? Math.round(wrap.getBoundingClientRect().height) : 0;
    document.documentElement.style.setProperty('--update-lift', height + 'px');
  }

  function showUpdatePill() {
    var pill = document.getElementById('updatePill');
    if (!pill || !pill.classList.contains('hide')) return;
    pill.classList.remove('hide');
    liftPill();
    window.addEventListener('resize', liftPill);
    window.addEventListener('orientationchange', liftPill);
  }

  function hideUpdatePill() {
    var pill = document.getElementById('updatePill');
    if (pill) pill.classList.add('hide');
  }

  function wirePill() {
    var go = document.getElementById('updateReload');
    var no = document.getElementById('updateDismiss');
    if (go) {
      go.addEventListener('click', function () {
        // Ask the waiting worker to take over, then load the page again.
        if (navigator.serviceWorker) {
          navigator.serviceWorker.getRegistration().then(function (registration) {
            if (registration && registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
            setTimeout(function () { location.reload(); }, 350);
          }).catch(function () { location.reload(); });
        } else {
          location.reload();
        }
      });
    }
    if (no) no.addEventListener('click', hideUpdatePill);
  }

  function watchUpdates(registration) {
    if (!registration || watched || !navigator.serviceWorker) return;
    watched = true;
    if (registration.waiting && hadController) showUpdatePill();
    registration.addEventListener('updatefound', function () {
      var fresh = registration.installing;
      if (!fresh) return;
      fresh.addEventListener('statechange', function () {
        if (fresh.state === 'installed' && hadController) showUpdatePill();
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      // A new worker took over while this page was open.
      if (hadController) showUpdatePill();
    });
  }

  function registerWorker() {
    if (!workerSupported()) return Promise.resolve(null);
    if (!registrationPromise) {
      hadController = !!navigator.serviceWorker.controller;
      var scope = new URL('./', location.href).pathname;
      var script = new URL('notify-sw.js?v=' + encodeURIComponent(VERSION), location.href).toString();
      registrationPromise = navigator.serviceWorker.getRegistration(scope).then(function (existing) {
        if (existing) return existing;
        return navigator.serviceWorker.register(script, { scope: scope });
      }).then(function (registration) {
        try { watchUpdates(registration); } catch (e) { /* older browsers */ }
        return registration;
      }).catch(function (error) {
        registrationPromise = null;
        console.warn('Classic notification worker is unavailable:', error && error.message);
        return null;
      });
    }
    return registrationPromise;
  }

  function requestPermission() {
    if (!systemSupported()) {
      if (C.toast) C.toast('System notifications are not supported here. In-app completion alerts will still work.');
      return Promise.resolve(false);
    }
    if (Notification.permission === 'denied') {
      if (C.toast) C.toast('Notifications are blocked in this browser. Change the site permission in Settings.');
      return Promise.resolve(false);
    }
    // Call the permission API immediately in the tap handler; do not await worker setup first.
    return Notification.requestPermission().then(function (permission) {
      prefs.system = permission === 'granted';
      save();
      if (!prefs.system) {
        if (C.toast) C.toast('Notification permission was not granted.');
        return false;
      }
      return registerWorker().then(function (registration) {
        if (C.toast) C.toast(registration ? 'Device notifications enabled.' : 'Permission granted, but the notification worker could not start.');
        return !!registration;
      });
    }).catch(function () {
      if (C.toast) C.toast('Could not enable device notifications on this browser.');
      return false;
    });
  }

  function systemNotice(title, body, tag) {
    if (!prefs.system || !systemSupported() || Notification.permission !== 'granted') return;
    registerWorker().then(function (registration) {
      if (!registration) return;
      return registration.showNotification(title, {
        body: body,
        tag: String(tag || 'classic-work-complete'),
        renotify: true,
        icon: new URL('favicon.png', location.href).toString(),
        badge: new URL('favicon.png', location.href).toString(),
        data: { url: location.href }
      });
    }).catch(function (error) {
      console.warn('Classic could not show a device notification:', error && error.message);
    });
  }

  function completed(title, body, id, options) {
    if (C.Settings && C.Settings.get && C.Settings.get('notifyCompletion') === false) return false;
    var seen = C.load(SEEN_KEY, []);
    var key = String(id || (Date.now() + '-' + Math.random()));
    if (seen.indexOf(key) >= 0) return false;
    seen.push(key);
    C.save(SEEN_KEY, seen.slice(-80));
    var message = String(body || 'Your work is ready.').slice(0, 220);
    if (C.toast) C.toast(message);
    if ((options && options.system) || document.hidden) systemNotice(String(title || 'Classic work is finished'), message, key);
    return true;
  }

  C.Notify = {
    requestPermission: requestPermission,
    completed: completed,
    systemEnabled: function () { return !!prefs.system && systemSupported() && Notification.permission === 'granted'; },
    systemSupported: systemSupported,
    systemNotice: systemNotice,
    showUpdatePill: showUpdatePill,
    hideUpdatePill: hideUpdatePill
  };

  wirePill();
  registerWorker();
})(window.C);
