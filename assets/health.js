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
    if (ok) {
      row.ok++;
      row.streak = 0;
      row.lastError = '';
      if (typeof ms === 'number') row.lastMs = ms;
    } else {
      row.fail++;
      row.streak++;
      row.lastError = String(error || 'Request failed').slice(0, 160);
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
    sheet.appendChild(C.el('h3', null, 'Provider health'));
    sheet.appendChild(C.el('p', 'sd', 'Classic records each result. A model with two failures in a row is marked failing, and the next request uses a healthy model.'));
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
        list.appendChild(C.el('p', 'settings-empty', 'No models are configured yet.'));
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
        txt.appendChild(C.el('span', 'hx-sub', (C.PROVIDERS[r.provider].label || r.provider) + ' · ' + (!r.ready ? 'needs a key' : st === 'failing' ? 'failing' : st === 'warning' ? 'last call failed' : st === 'healthy' ? 'healthy' : 'no calls yet')));
        var i = info(r.provider, r.model);
        if (i && i.lastError) txt.appendChild(C.el('span', 'health-err', i.lastError));
        row.appendChild(txt);
        var right = C.el('div', 'health-right');
        if (i && i.lastMs) right.appendChild(C.el('span', 'health-ms', i.lastMs + ' ms'));
        if (st === 'failing') {
          var use = C.el('button', 'btn sm', cfg.provider === r.provider && cfg.model === r.model ? 'In use' : 'Use');
          use.type = 'button';
          use.disabled = cfg.provider === r.provider && cfg.model === r.model;
          use.onclick = function () {
            C.state.cfg.provider = r.provider;
            C.state.cfg.model = r.model;
            C.persist();
            if (C.UI && C.UI.updateChip) C.UI.updateChip();
            C.toast('Model set to ' + r.name + '.');
            paint();
          };
          right.appendChild(use);
        }
        row.appendChild(right);
        list.appendChild(row);
      });
      list.appendChild(C.el('p', 'lm-foot', 'Health is stored in this browser. A success clears the warning.'));
    }
    paint();
    var off = onChange(paint);
    var done = C.el('button', 'btn', 'Done');
    done.type = 'button';
    done.onclick = function () { off(); C.UI.closeSheet(); };
    var acts = C.el('div', 'sact');
    acts.appendChild(done);
    sheet.appendChild(acts);
  }

  C.Health = {
    record: record,
    state: state,
    info: info,
    isFailing: isFailing,
    nextHealthy: nextHealthy,
    panel: panel,
    onChange: onChange
  };
})(window.C);
