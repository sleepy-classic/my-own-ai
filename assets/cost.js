/* ============================================================
   classic / cost — what each reply cost, from real token counts
   ============================================================ */
(function (C) {
  'use strict';
  var KEY = 'costLog';
  var data = C.load(KEY, { total: 0, replies: 0, unknown: 0, rows: [] }) || { total: 0, replies: 0, unknown: 0, rows: [] };
  var listeners = [];

  function emit() {
    listeners.forEach(function (fn) { try { fn(); } catch (e) { } });
  }
  function save() { C.save(KEY, data); emit(); }

  // Prices come from the catalogue note: "… · $2/$10 …" is USD per million
  // input and output tokens. This keeps one source for the numbers.
  function priceFor(provider, model) {
    if (provider === 'local') return { input: 0, output: 0, free: true };
    var p = C.PROVIDERS[provider];
    if (!p) return null;
    var m = (p.models || []).filter(function (x) { return x.id === model; })[0];
    if (!m) return null;
    if (m.free) return { input: 0, output: 0, free: true };
    var hit = String(m.note || '').match(/\$([\d.]+)\s*\/\s*\$([\d.]+)/);
    if (hit) return { input: Number(hit[1]), output: Number(hit[2]), free: false };
    return null;
  }

  function calc(provider, model, usage) {
    var price = priceFor(provider, model);
    var inTok = usage && usage.input ? Number(usage.input) : 0;
    var outTok = usage && usage.output ? Number(usage.output) : 0;
    if (!usage || (!inTok && !outTok)) return { usd: null, known: false, input: 0, output: 0, free: !!(price && price.free) };
    if (!price) return { usd: null, known: false, input: inTok, output: outTok, free: false };
    var usd = (inTok / 1e6) * price.input + (outTok / 1e6) * price.output;
    return { usd: usd, known: true, input: inTok, output: outTok, free: !!price.free };
  }

  function addTurn(provider, model, usage, cost) {
    if (!cost) return;
    data.replies = (data.replies || 0) + 1;
    if (cost.known) data.total = (data.total || 0) + (cost.usd || 0);
    else data.unknown = (data.unknown || 0) + 1;
    data.rows = (data.rows || []).concat([{
      at: Date.now(), provider: provider, model: model,
      input: cost.input || 0, output: cost.output || 0,
      usd: cost.known ? cost.usd : null
    }]).slice(-100);
    save();
  }

  function usd(n) {
    if (n == null) return '—';
    if (n === 0) return '$0.00';
    if (n < 0.0001) return '<$0.0001';
    return '$' + n.toFixed(4);
  }
  function tokens(n) {
    return Number(n || 0).toLocaleString ? Number(n || 0).toLocaleString('en-US') : String(n || 0);
  }
  function line(cost) {
    if (!cost) return '';
    if (!cost.known) {
      return cost.input || cost.output ? tokens(cost.input) + ' in · ' + tokens(cost.output) + ' out · no price known' : '';
    }
    if (cost.free || (cost.usd === 0 && cost.input + cost.output > 0)) {
      return tokens(cost.input) + ' in · ' + tokens(cost.output) + ' out · no cost on this device';
    }
    return tokens(cost.input) + ' in · ' + tokens(cost.output) + ' out · ' + usd(cost.usd);
  }

  function panel() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Reply cost'));
    sheet.appendChild(C.el('p', 'sd', 'Each figure uses the token count your provider reports and the price in the model list. A model on this device reports real tokens and costs nothing.'));
    var sum = C.el('div', 'cost-sum');
    sum.appendChild(C.el('b', null, usd(data.total || 0)));
    sum.appendChild(C.el('span', 'hx-sub', (data.replies || 0) + ' replies measured here' + (data.unknown ? ' · ' + data.unknown + ' with no token count' : '')));
    sheet.appendChild(sum);

    var list = C.el('div', 'cost-list');
    (data.rows || []).slice(-12).reverse().forEach(function (r) {
      var row = C.el('div', 'cost-row');
      row.appendChild(C.el('span', 'cost-name', (C.PROVIDERS[r.provider] ? C.PROVIDERS[r.provider].label : r.provider) + ' · ' + r.model));
      row.appendChild(C.el('span', 'cost-tok', tokens(r.input) + ' / ' + tokens(r.output)));
      row.appendChild(C.el('span', 'cost-usd', r.usd == null ? '—' : usd(r.usd)));
      list.appendChild(row);
    });
    if (!(data.rows || []).length) list.appendChild(C.el('p', 'settings-empty', 'No replies measured yet. Send a message to see the first row.'));
    sheet.appendChild(list);
    sheet.appendChild(C.el('p', 'lm-foot', 'A free or keyless model shows $0.00. If a provider sends no token count, the row shows a dash. Classic never estimates.'));

    var acts = C.el('div', 'sact');
    var reset = C.el('button', 'btn ghost sm', 'Clear total');
    reset.type = 'button';
    reset.onclick = function () {
      data = { total: 0, replies: 0, unknown: 0, rows: [] };
      save();
      C.toast('Total cleared.');
      C.UI.closeSheet();
    };
    var charts = C.el('button', 'btn ghost sm', 'Open charts');
    charts.type = 'button';
    charts.onclick = function () {
      C.UI.closeSheet();
      if (C.Charts) C.Charts.open(); else C.toast('Charts could not open.');
    };
    var done = C.el('button', 'btn sm', 'Close');
    done.type = 'button';
    done.onclick = C.UI.closeSheet;
    acts.appendChild(reset);
    acts.appendChild(charts);
    acts.appendChild(done);
    sheet.appendChild(acts);
  }

  function summary() {
    var n = data.replies || 0;
    return n ? usd(data.total || 0) + ' · ' + n + ' repl' + (n === 1 ? 'y' : 'ies') + ' measured here' : 'Nothing measured yet';
  }

  C.Cost = {
    calc: calc,
    addTurn: addTurn,
    line: line,
    usd: usd,
    tokens: tokens,
    priceFor: priceFor,
    rows: function () { return (data.rows || []).slice(); },
    total: function () { return { usd: data.total || 0, replies: data.replies || 0, unknown: data.unknown || 0 }; },
    summary: summary,
    panel: panel,
    onChange: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; }
  };
})(window.C);
