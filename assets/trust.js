/* ============================================================
   classic / trust — a log of every network call
   Host, path, status, time and size only. No keys, no prompts,
   no headers and no query strings are ever stored.
   ============================================================ */
(function (C) {
  'use strict';
  var KEY = 'trustLog';
  var MAX = 300;
  var log = C.load(KEY, []) || [];
  var listeners = [];

  function emit() {
    listeners.forEach(function (fn) { try { fn(); } catch (e) { } });
  }
  function save() { C.save(KEY, log); emit(); }
  function hostOf(url) {
    try { return new URL(url, location.href).host; } catch (e) { return String(url || '').slice(0, 80); }
  }
  function pathOf(url) {
    try { return new URL(url, location.href).pathname.slice(0, 90); } catch (e) { return ''; }
  }
  function isStatic(url, method) {
    if (method !== 'GET') return false;
    if (/^(blob|data):/i.test(url)) return true;
    try {
      var u = new URL(url, location.href);
      if (u.origin !== location.origin) return false;
      return u.pathname === '/' || /\.(js|css|png|jpe?g|svg|webp|ico|woff2?|webmanifest|html?)$/i.test(u.pathname);
    } catch (e) { return true; }
  }
  function add(entry) {
    log.push(entry);
    if (log.length > MAX) log = log.slice(-MAX);
    save();
  }

  var original = window.fetch;
  if (original && !original.__classicTrust) {
    var wrapped = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      if (isStatic(url, method)) return original.apply(this, arguments);
      var started = (window.performance && performance.now) ? performance.now() : Date.now();
      var entry = { at: Date.now(), host: hostOf(url), path: pathOf(url), method: method, status: 0, ms: 0, size: null };
      return original.apply(this, arguments).then(function (res) {
        entry.status = res.status;
        entry.ms = Math.round(((window.performance && performance.now) ? performance.now() : Date.now()) - started);
        var len = res.headers && res.headers.get ? Number(res.headers.get('content-length')) : 0;
        if (len > 0) entry.size = len;
        add(entry);
        // Read a copy in the background for a real byte size. The response the
        // caller gets is untouched, so streaming still works.
        if (!entry.size && res.body && res.clone) {
          try {
            res.clone().arrayBuffer().then(function (buf) {
              entry.size = buf.byteLength;
              save();
            }).catch(function () { });
          } catch (e) { }
        }
        return res;
      }).catch(function (err) {
        entry.status = 0;
        entry.ms = Math.round(((window.performance && performance.now) ? performance.now() : Date.now()) - started);
        entry.error = 'The request did not complete';
        add(entry);
        throw err;
      });
    };
    wrapped.__classicTrust = true;
    window.fetch = wrapped;
  }

  function formatTime(at) {
    try {
      var d = new Date(at);
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
    } catch (e) { return ''; }
  }
  function statusText(e) {
    if (!e.status) return 'FAILED';
    return String(e.status);
  }

  function panel() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Network log'));
    sheet.appendChild(C.el('p', 'sd', 'Every request this browser sends, with its host, status, time and size. Classic never records keys, prompts, headers or query strings.'));
    var body = C.el('div', 'trust-list');
    sheet.appendChild(body);
    var entries = log.slice().reverse();

    function paint() {
      body.textContent = '';
      if (!entries.length) {
        body.appendChild(C.el('p', 'settings-empty', 'Nothing logged yet. Send a message or run a tool to fill the first row.'));
        return;
      }
      var table = C.el('div', 'trust-table');
      var head = C.el('div', 'trust-row head');
      ['At', 'Host', 'Code', 'Took', 'Size'].forEach(function (h) { head.appendChild(C.el('span', null, h)); });
      table.appendChild(head);
      entries.slice(0, 120).forEach(function (e) {
        var row = C.el('div', 'trust-row' + (e.status ? '' : ' bad'));
        row.appendChild(C.el('span', 'trust-dim', formatTime(e.at)));
        row.appendChild(C.el('span', 'trust-host', e.host + (e.path && e.path !== '/' ? e.path : '')));
        row.appendChild(C.el('span', 'trust-status', statusText(e)));
        row.appendChild(C.el('span', 'trust-dim', e.ms + ' ms'));
        row.appendChild(C.el('span', 'trust-dim', e.size == null ? '—' : (C.fmtBytes ? C.fmtBytes(e.size) : e.size + ' B')));
        table.appendChild(row);
      });
      body.appendChild(table);
      body.appendChild(C.el('p', 'lm-foot', 'Last ' + Math.min(120, entries.length) + ' of ' + entries.length + ' calls. This browser keeps the newest ' + MAX + '.'));
    }
    paint();

    var acts = C.el('div', 'sact');
    var exp = C.el('button', 'btn sm', 'Save log');
    exp.type = 'button';
    exp.onclick = function () { C.Trust.exportLog(); };
    var clear = C.el('button', 'btn ghost sm', 'Erase log');
    clear.type = 'button';
    clear.onclick = function () {
      log = [];
      save();
      entries = [];
      paint();
      C.toast('Log erased.');
    };
    var done = C.el('button', 'btn ghost sm', 'Close');
    done.type = 'button';
    done.onclick = C.UI.closeSheet;
    acts.appendChild(exp);
    acts.appendChild(clear);
    acts.appendChild(done);
    sheet.appendChild(acts);
  }

  function exportLog() {
    try {
      var payload = {
        app: 'Classic',
        kind: 'trust-log',
        exportedAt: new Date().toISOString(),
        note: 'Host, path, status, time and size. No keys, prompts, headers or query strings are stored.',
        entries: log
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'classic-trust-log-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      C.toast('Log saved to a file.');
    } catch (e) {
      C.toast('The log could not be saved.');
    }
  }

  C.Trust = {
    entries: function () { return log.slice(); },
    clear: function () { log = []; save(); },
    exportLog: exportLog,
    panel: panel,
    onChange: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; }
  };
})(window.C);
