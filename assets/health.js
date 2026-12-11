/* ============================================================
   classic / health — which models answer and which fail
   ============================================================ */
(function (C) {
  'use strict';
  var KEY = 'healthBoard';
  var store = C.load(KEY, {}) || {};
  var listeners = [];

  function key(provider, model) { return provider + ':' + model; }
  function emit() {
    listeners.forEach(function (fn) { try { fn(); } catch (e) { } });
  }
  function onChange(fn) {
    listeners.push(fn);
    return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  }
  function save() { C.save(KEY, store); emit(); }

  function record(provider, model, ok, error, ms) {
    if (!provider || !model) return;
    var k = key(provider, model);
    var row = store[k] || { ok: 0, fail: 0, streak: 0 };
    row.at = Date.now();
    row.last = ok ? 'ok' : 'fail';
    if (ok) {
      row.ok++;
      row.streak = 0;
      row.lastError = '';
      if (typeof ms === 'number') row.lastMs = ms;
    } else {
      row.fail++;
      row.streak++;
      row.lastError = String(error || 'The request failed').slice(0, 160);
    }
    store[k] = row;
    save();
  }

  function state(provider, model) {
    var row = store[key(provider, model)];
    if (!row) return 'unknown';
    return row.streak >= 2 ? 'failing' : (row.streak === 1 ? 'warning' : 'healthy');
  }

  function info(provider, model) {
    return store[key(provider, model)] || null;
  }

  /* The small dot next to every model in the picker:
     ok   — the last call on this device answered within the last hour
     bad  — the last call on this device failed
     idle — no call here, or the last good one is older than an hour */
  var HOUR = 60 * 60 * 1000;
  function dot(provider, model) {
    var row = store[key(provider, model)];
    if (!row || !row.at) return 'idle';
    var last = row.last || (row.streak ? 'fail' : 'ok');
    if (last === 'fail') return 'bad';
    return Date.now() - row.at < HOUR ? 'ok' : 'idle';
  }

  function isFailing(provider, model) {
    return state(provider, model) === 'failing';
  }

  // The next model with a key that is not known to fail.
  function nextHealthy(currentProvider, currentModel, usable) {
    var pool = (usable || []).slice();
    var healthy = pool.filter(function (m) {
      return !(m.provider === currentProvider && m.model === currentModel) && !isFailing(m.provider, m.model);
    });
    if (!healthy.length) return null;
    healthy.sort(function (a, b) {
      var sa = store[key(a.provider, a.model)], sb = store[key(b.provider, b.model)];
      return (sb ? sb.ok : 0) - (sa ? sa.ok : 0);
    });
    return healthy[0];
  }

  function panel() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Model status'));
    sheet.appendChild(C.el('p', 'sd', 'Classic notes every answer. Two failures in a row mark a model as failing, and the next request moves to a model that works.'));
    var list = C.el('div', 'health-list');
    sheet.appendChild(list);

    function paint() {
      list.textContent = '';
      var cfg = C.state.cfg;
      var rows = [];
      Object.keys(C.PROVIDERS).forEach(function (p) {
        var prov = C.PROVIDERS[p];
        (prov.models || []).forEach(function (m) {
          if (!m || !m.id) return;
          var ready = C.keyless(Object.assign({}, C.state.cfg, { provider: p, model: m.id })) || !!C.keyFor(Object.assign({}, C.state.cfg, { provider: p, model: m.id }));
          rows.push({ provider: p, model: m.id, name: m.name, ready: ready });
        });
      });
      if (!rows.length) {
        list.appendChild(C.el('p', 'settings-empty', 'No models are ready. Add a key in Settings to see one here.'));
        return;
      }
      rows.sort(function (a, b) { return Number(b.ready) - Number(a.ready); });
      rows.slice(0, 40).forEach(function (r) {
        var st = state(r.provider, r.model);
        var row = C.el('div', 'health-row');
        var dot = C.el('span', 'settings-status-dot' + (st === 'healthy' ? ' active' : st === 'warning' ? ' ready' : ''));
        if (st === 'failing') dot.className = 'settings-status-dot bad';
        row.appendChild(dot);
        var txt = C.el('div', 'health-txt');
        txt.appendChild(C.el('b', null, r.name));
        txt.appendChild(C.el('span', 'hx-sub', (C.PROVIDERS[r.provider].label || r.provider) + ' · ' + (!r.ready ? 'no key yet' : st === 'failing' ? 'failing' : st === 'warning' ? 'the last call failed' : st === 'healthy' ? 'working' : 'not used yet')));
        var i = info(r.provider, r.model);
        if (i && i.lastError) txt.appendChild(C.el('span', 'health-err', i.lastError));
        row.appendChild(txt);
        var right = C.el('div', 'health-right');
        if (i && i.lastMs) right.appendChild(C.el('span', 'health-ms', i.lastMs + ' ms'));
        if (st === 'failing') {
          var use = C.el('button', 'btn sm', cfg.provider === r.provider && cfg.model === r.model ? 'Active' : 'Switch');
          use.type = 'button';
          use.disabled = cfg.provider === r.provider && cfg.model === r.model;
          use.onclick = function () {
            C.state.cfg.provider = r.provider;
            C.state.cfg.model = r.model;
            C.persist();
            if (C.UI && C.UI.updateChip) C.UI.updateChip();
            C.toast('Now on ' + r.name + '.');
            paint();
          };
          right.appendChild(use);
        }
        row.appendChild(right);
        list.appendChild(row);
      });
      list.appendChild(C.el('p', 'lm-foot', 'Results stay in this browser. One success clears a warning.'));
    }
    paint();
    var off = onChange(paint);
    var done = C.el('button', 'btn', 'Close');
    done.type = 'button';
    done.onclick = function () { off(); C.UI.closeSheet(); };
    var acts = C.el('div', 'sact');
    acts.appendChild(done);
    sheet.appendChild(acts);
  }

  C.Health = {
    record: record,
    state: state,
    dot: dot,
    info: info,
    isFailing: isFailing,
    nextHealthy: nextHealthy,
    panel: panel,
    onChange: onChange
  };
})(window.C);
