/* ============================================================
   classic / charts — animated cost and token charts
   (Stage 13, feature 34). It reads the existing cost meter data
   (localStorage costLog, through C.Cost.rows) and draws with plain
   DOM and one inline SVG. No library.
   ============================================================ */
(function (C) {
  'use strict';

  function rows() {
    if (C.Cost && C.Cost.rows) return C.Cost.rows();
    var data = C.load('costLog', null);
    return data && Array.isArray(data.rows) ? data.rows : [];
  }

  function animates() {
    if (document.documentElement.getAttribute('data-motion') === 'reduced') return false;
    try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false; } catch (e) { }
    return true;
  }

  function tokens(n) {
    return Number(n || 0).toLocaleString ? Number(n || 0).toLocaleString('en-US') : String(n || 0);
  }
  function usd(n) {
    if (C.Cost && C.Cost.usd) return C.Cost.usd(n);
    return '$' + Number(n || 0).toFixed(4);
  }

  function summary() {
    var list = rows();
    var out = { input: 0, output: 0, replies: list.length, free: 0, spend: 0 };
    list.forEach(function (r) {
      out.input += Number(r.input || 0);
      out.output += Number(r.output || 0);
      if (r.usd === 0) out.free++;
      if (typeof r.usd === 'number') out.spend += r.usd;
    });
    return out;
  }

  function tokenChart(host) {
    var list = rows().slice(-12);
    var box = C.el('section', 'chart-block');
    var head = C.el('div', 'chart-head');
    head.appendChild(C.el('b', null, 'Tokens per reply'));
    head.appendChild(C.el('span', 'mini', 'last ' + list.length + ' replies'));
    box.appendChild(head);

    if (!list.length) {
      box.appendChild(C.el('p', 'mini', 'No replies measured yet. Send a message and this chart fills in.'));
      return box;
    }

    var max = Math.max.apply(null, list.map(function (r) { return Number(r.input || 0) + Number(r.output || 0); }).concat([1]));
    var plot = C.el('div', 'chart-bars');
    plot.setAttribute('role', 'img');
    plot.setAttribute('aria-label', 'Token counts for the last ' + list.length + ' replies');
    list.forEach(function (r, i) {
      var total = Number(r.input || 0) + Number(r.output || 0);
      var bar = C.el('div', 'chart-bar');
      bar.title = (r.model || 'reply') + ' · ' + tokens(r.input) + ' in + ' + tokens(r.output) + ' out';
      var stack = C.el('div', 'chart-stack');
      stack.style.height = Math.max(2, (total / max) * 100) + '%';
      var outPart = C.el('i', 'chart-out');
      outPart.style.height = (total ? (Number(r.output || 0) / total) * 100 : 0) + '%';
      var inPart = C.el('i', 'chart-in');
      inPart.style.height = (total ? (Number(r.input || 0) / total) * 100 : 0) + '%';
      stack.appendChild(outPart);
      stack.appendChild(inPart);
      bar.appendChild(stack);
      plot.appendChild(bar);
    });
    box.appendChild(plot);

    var axis = C.el('div', 'chart-axis');
    axis.appendChild(C.el('span', null, tokens(max) + ' max'));
    axis.appendChild(C.el('span', null, 'input + output'));
    box.appendChild(axis);
    return box;
  }

  function spendChart(host) {
    var box = C.el('section', 'chart-block');
    var head = C.el('div', 'chart-head');
    head.appendChild(C.el('b', null, 'Spend by day'));
    head.appendChild(C.el('span', 'mini', 'last 7 days'));
    box.appendChild(head);

    var days = [];
    var day = new Date();
    day.setHours(0, 0, 0, 0);
    for (var i = 6; i >= 0; i--) {
      var d = new Date(day.getTime() - i * 86400000);
      days.push({ label: d.toLocaleDateString(undefined, { weekday: 'short' }), key: d.toDateString(), usd: 0, tokens: 0 });
    }
    rows().forEach(function (r) {
      var key = new Date(r.at).toDateString();
      days.forEach(function (d) {
        if (d.key !== key) return;
        if (typeof r.usd === 'number') d.usd += r.usd;
        d.tokens += Number(r.input || 0) + Number(r.output || 0);
      });
    });
    var max = Math.max.apply(null, days.map(function (d) { return d.usd; }).concat([0]));
    var maxTok = Math.max.apply(null, days.map(function (d) { return d.tokens; }).concat([1]));
    var plot = C.el('div', 'chart-days');
    days.forEach(function (d) {
      var col = C.el('div', 'chart-day');
      var barBox = C.el('div', 'chart-day-bar');
      var bar = C.el('i');
      if (max > 0) bar.style.height = Math.max(2, (d.usd / max) * 100) + '%';
      else bar.style.height = (d.tokens ? Math.max(3, (d.tokens / maxTok) * 46) : 0) + '%';
      bar.title = d.label + ' · ' + (d.usd ? usd(d.usd) : 'free') + ' · ' + tokens(d.tokens) + ' tokens';
      barBox.appendChild(bar);
      col.appendChild(barBox);
      col.appendChild(C.el('span', 'chart-day-label', d.label));
      plot.appendChild(col);
    });
    box.appendChild(plot);
    if (!max) box.appendChild(C.el('p', 'mini', 'Free models this week. The bars show token volume.'));
    return box;
  }

  function open() {
    var sheet = C.UI.openSheet();
    sheet.classList.remove('chart-animate');
    sheet.classList.add('charts-sheet');
    sheet.appendChild(C.el('h3', null, 'Usage charts'));
    sheet.appendChild(C.el('p', 'sd', 'Built from the cost meter in this browser. Token counts come from the provider; cost comes from the catalogue price.'));

    var s = summary();
    var sum = C.el('div', 'chart-sum');
    var cell = function (label, value) {
      var c = C.el('div', 'chart-cell');
      c.appendChild(C.el('b', null, value));
      c.appendChild(C.el('span', null, label));
      return c;
    };
    sum.appendChild(cell('spend', usd(s.spend)));
    sum.appendChild(cell('replies', String(s.replies)));
    sum.appendChild(cell('tokens in', tokens(s.input)));
    sum.appendChild(cell('tokens out', tokens(s.output)));
    sheet.appendChild(sum);

    var body = C.el('div', 'chart-body');
    body.appendChild(tokenChart(body));
    body.appendChild(spendChart(body));
    sheet.appendChild(body);

    if (!s.replies) {
      sheet.appendChild(C.el('p', 'mini', 'The charts stay empty until the provider reports token counts. A free model shows a real $0.00.'));
    }

    var foot = C.el('div', 'sact');
    var cost = C.el('button', 'btn ghost sm', 'Open cost meter');
    cost.type = 'button';
    cost.onclick = function () { C.UI.closeSheet(); if (C.Cost) C.Cost.panel(); };
    var close = C.el('button', 'btn ghost', 'Close');
    close.type = 'button';
    close.onclick = C.UI.closeSheet;
    foot.appendChild(cost);
    foot.appendChild(close);
    sheet.appendChild(foot);

    // Animate after the first paint. Reduced motion gets the final state at once.
    if (animates()) {
      requestAnimationFrame(function () {
        if (sheet.isConnected) sheet.classList.add('chart-animate');
      });
    }
  }

  C.Charts = { open: open, summary: summary, rows: rows };
})(window.C);
