/* Classic offline — install prompt, service worker state and offline readiness. */
(function (C) {
  'use strict';

  var state = {
    supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    online: typeof navigator === 'undefined' || navigator.onLine !== false,
    ready: false,
    installable: false,
    installed: !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || !!navigator.standalone
  };
  var listeners = [];
  var deferredPrompt = null;
  var readyAnnounced = false;

  function emit() {
    listeners.forEach(function (fn) { try { fn(state); } catch (e) { } });
  }
  function toast(message) { if (C.toast) C.toast(message); }

  function checkReady() {
    if (!state.supported || !window.caches) return Promise.resolve(false);
    return window.caches.keys().then(function (keys) {
      var hit = keys.some(function (key) { return key.indexOf('classic-shell-') === 0; });
      if (hit !== state.ready) { state.ready = hit; emit(); }
      return hit;
    }).catch(function () { return false; });
  }

  function steps(title, items) {
    if (!C.UI || !C.UI.openSheet) { toast(items[0]); return; }
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, title));
    sheet.appendChild(C.el('p', 'sd', 'This browser has no install button for Classic. Use the browser menu instead.'));
    var list = C.el('ol', 'st5-steps');
    items.forEach(function (item) { list.appendChild(C.el('li', null, item)); });
    sheet.appendChild(list);
    var row = C.el('div', 'sact');
    var done = C.el('button', 'btn', 'Done');
    done.type = 'button';
    done.onclick = C.UI.closeSheet;
    row.appendChild(done);
    sheet.appendChild(row);
  }

  function install() {
    if (state.installed) {
      toast('Classic is already installed on this device.');
      return Promise.resolve(false);
    }
    if (deferredPrompt) {
      var prompt = deferredPrompt;
      deferredPrompt = null;
      state.installable = false;
      emit();
      return prompt.prompt().then(function () {
        return prompt.userChoice;
      }).then(function (choice) {
        var accepted = !!choice && choice.outcome === 'accepted';
        toast(accepted ? 'Installing Classic…' : 'Install was dismissed.');
        return accepted;
      }).catch(function () {
        toast('The install prompt is unavailable. Use your browser menu.');
        return false;
      });
    }
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
      steps('Add Classic to your Home Screen', [
        'Tap the Share button in Safari.',
        'Choose Add to Home Screen.',
        'Open Classic once while online to save it for offline use.'
      ]);
      return Promise.resolve(false);
    }
    if (/android/i.test(navigator.userAgent)) {
      steps('Install Classic', [
        'Open the browser menu (three dots).',
        'Choose Install app or Add to Home screen.',
        'Open Classic once while online to save it for offline use.'
      ]);
      return Promise.resolve(false);
    }
    toast('Open your browser menu and choose Install app.');
    return Promise.resolve(true);
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredPrompt = event;
    state.installable = true;
    emit();
  });
  window.addEventListener('appinstalled', function () {
    state.installed = true;
    state.installable = false;
    deferredPrompt = null;
    emit();
    toast('Classic is installed on this device.');
  });
  window.addEventListener('online', function () {
    state.online = true;
    emit();
    checkReady();
    toast('Back online.');
  });
  window.addEventListener('offline', function () {
    state.online = false;
    emit();
    toast('You are offline. Chats saved in this browser still open.');
  });

  if (state.supported) {
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      checkReady().then(function (ready) {
        if (ready && !readyAnnounced) {
          readyAnnounced = true;
          toast('Classic is saved for offline use.');
        }
      });
    });
    navigator.serviceWorker.ready.then(checkReady).catch(function () { });
  }
  checkReady();

  C.Offline = {
    state: function () { return state; },
    install: install,
    checkReady: checkReady,
    onChange: function (fn) {
      if (typeof fn !== 'function') return function () { };
      listeners.push(fn);
      return function () {
        var i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      };
    }
  };
})(window.C);
