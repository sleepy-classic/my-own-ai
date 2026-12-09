/* Classic notifications — opt-in device alerts and reliable in-app completion notices. */
(function (C) {
  'use strict';

  var PREF_KEY = 'notificationPrefs';
  var SEEN_KEY = 'notificationSeen';
  var prefs = Object.assign({ system: false }, C.load(PREF_KEY, {}));
  var registrationPromise = null;

  function save() { C.save(PREF_KEY, prefs); }
  function workerSupported() {
    return !!(navigator.serviceWorker && window.isSecureContext);
  }
  function systemSupported() {
    return !!(window.Notification && workerSupported());
  }
  function registerWorker() {
    if (!workerSupported()) return Promise.resolve(null);
    if (!registrationPromise) {
      var scope = new URL('./', location.href).pathname;
      var script = new URL('notify-sw.js', location.href).toString();
      registrationPromise = navigator.serviceWorker.getRegistration(scope).then(function (existing) {
        if (existing) return existing;
        return navigator.serviceWorker.register(script, { scope: scope });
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
    systemNotice: systemNotice
  };

  registerWorker();
})(window.C);
