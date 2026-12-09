/* ============================================================
   classic / arena — one prompt, two models, one winner
   Wins stay in this browser. A table for a later sync exists in
   supabase/migrations/20261211_arena_votes.sql, but this screen
   never needs it and never calls it.
   ============================================================ */
(function (C) {
  'use strict';

  var SCORES = 'arenaScores';
  var MAX_CHARS = 14000;

  function key(m) { return m.provider + '/' + m.model; }

  function models() {
    var list = (C.Council && C.Council.connected ? C.Council.connected() : []).slice();
    var cfg = C.state && C.state.cfg;
    if (cfg && cfg.provider && cfg.model) {
      var cur = { provider: cfg.provider, model: cfg.model, name: C.modelName ? C.modelName(cfg) : cfg.model, label: '' };
      var seen = list.some(function (m) { return key(m) === key(cur); });
      if (!seen) list.unshift(cur);
    }
    return list.filter(function (m) { return m && m.provider && m.model; });
  }

  function scores() {
    var s = C.load(SCORES, {});
    return s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  }
  function saveScores(s) { C.save(SCORES, s); }

  function record(winner, a, b) {
    var s = scores();
    function touch(m, field) {
      var k = key(m);
      var row = s[k] || { w: 0, l: 0, t: 0, name: m.name || m.model };
      row.name = m.name || m.model;
      row[field]++;
      row.at = Date.now();
      s[k] = row;
    }
    if (winner === 'a') { touch(a, 'w'); touch(b, 'l'); }
    else if (winner === 'b') { touch(b, 'w'); touch(a, 'l'); }
    else { touch(a, 't'); touch(b, 't'); }
    saveScores(s);
  }

  function ask(m, prompt) {
    var cfg = {
      provider: m.provider,
      model: m.model,
      key: C.state.cfg.key,
      keys: C.state.cfg.keys,
      base: '',
      temp: 0.7,
      maxTokens: 1200
    };
    return C.Providers.run({
      cfg: cfg,
      system: 'You are ' + (m.name || m.model) + ', taking part in a side-by-side test. Answer the prompt fully and directly. Do not mention other models.',
      turns: [{ role: 'user', text: prompt }],
      tools: [],
      onText: null
    }).then(function (res) {
      return { text: String((res && res.text) || '').trim() };
    }).catch(function (error) {
      return { error: String((error && error.message) || 'The request did not complete.') };
    });
  }

  function open() {
    var list = models();
    var sheet = C.UI.openSheet();
    sheet.classList.add('arena-sheet');
    sheet.appendChild(C.el('h3', null, 'Model duel'));
    sheet.appendChild(C.el('p', 'sd', 'Give two models the same prompt. Read both answers, then choose the better one. The score stays on this device.'));

    if (list.length < 2) {
      sheet.appendChild(C.el('p', 'sd', 'This needs two models. Add a key for a second provider, or choose another model, then come back.'));
      var only = C.el('div', 'sact');
      var manage = C.el('button', 'btn', 'Open AI settings');
      manage.type = 'button';
      manage.onclick = function () { C.UI.closeSheet(); if (C.Settings) C.Settings.open('ai'); };
      only.appendChild(manage);
      var shut = C.el('button', 'btn ghost', 'Close');
      shut.type = 'button';
      shut.onclick = C.UI.closeSheet;
      only.appendChild(shut);
      sheet.appendChild(only);
      return;
    }

    var picks = C.el('div', 'arena-picks');
    var selA = C.el('select');
    var selB = C.el('select');
    [selA, selB].forEach(function (sel) {
      sel.setAttribute('aria-label', 'Pick a model');
      list.forEach(function (m) {
        var o = C.el('option', null, m.name + (m.label ? ' · ' + m.label : ''));
        o.value = key(m);
        sel.appendChild(o);
      });
    });
    selA.value = key(list[0]);
    selB.value = key(list[1 >= list.length ? 0 : 1]);
    function ensureDistinct(changed) {
      if (selA.value !== selB.value) return;
      var other = list.filter(function (m) { return key(m) !== changed.value; })[0];
      if (other) changed.value = key(other);
    }
    selA.onchange = function () { ensureDistinct(selB); };
    selB.onchange = function () { ensureDistinct(selA); };
    var pair = C.el('div', 'arena-pair');
    var colA = C.el('label', 'arena-pick');
    colA.appendChild(C.el('span', 'fl', 'First model'));
    colA.appendChild(selA);
    var colB = C.el('label', 'arena-pick');
    colB.appendChild(C.el('span', 'fl', 'Second model'));
    colB.appendChild(selB);
    pair.appendChild(colA);
    pair.appendChild(colB);
    picks.appendChild(pair);
    sheet.appendChild(picks);

    var prompt = C.el('textarea', 'arena-prompt');
    prompt.rows = 3;
    prompt.placeholder = 'One prompt for both, like “Write three lines about rain.”';
    sheet.appendChild(prompt);

    var bar = C.el('div', 'sact');
    var sendBtn = C.el('button', 'btn', 'Ask both');
    sendBtn.type = 'button';
    var closeBtn = C.el('button', 'btn ghost', 'Close');
    closeBtn.type = 'button';
    closeBtn.onclick = C.UI.closeSheet;
    bar.appendChild(sendBtn);
    bar.appendChild(closeBtn);
    sheet.appendChild(bar);

    var status = C.el('p', 'mini', '');
    sheet.appendChild(status);

    var grid = C.el('div', 'arena-grid');
    var cols = {};
    [['a', 'First model'], ['b', 'Second model']].forEach(function (side) {
      var col = C.el('div', 'arena-col');
      var head = C.el('div', 'arena-head');
      var name = C.el('b', null, side[1]);
      head.appendChild(name);
      var better = C.el('button', 'btn ghost sm', 'This one is better');
      better.type = 'button';
      better.disabled = true;
      better.onclick = function () { vote(side[0]); };
      head.appendChild(better);
      col.appendChild(head);
      var body = C.el('div', 'arena-answer');
      body.appendChild(C.el('p', 'mini', 'No answer yet.'));
      col.appendChild(body);
      grid.appendChild(col);
      cols[side[0]] = { col: col, name: name, better: better, body: body, model: null, text: '' };
    });
    sheet.appendChild(grid);

    var tieRow = C.el('div', 'arena-tie');
    var tie = C.el('button', 'btn ghost sm', 'Neither is better');
    tie.type = 'button';
    tie.disabled = true;
    tie.onclick = function () { vote('tie'); };
    tieRow.appendChild(tie);
    sheet.appendChild(tieRow);

    var board = C.el('div', 'arena-board');
    sheet.appendChild(board);
    paintBoard(board);

    var busy = false;
    var voted = true;

    function chosen() {
      var a = list.filter(function (m) { return key(m) === selA.value; })[0];
      var b = list.filter(function (m) { return key(m) === selB.value; })[0];
      return { a: a, b: b };
    }

    function paintAnswers(a, b) {
      cols.a.model = a; cols.b.model = b;
      cols.a.name.textContent = a.name || a.model;
      cols.b.name.textContent = b.name || b.model;
    }
    paintAnswers(chosen().a, chosen().b);
    selA.onchange = function () { ensureDistinct(selB); paintAnswers(chosen().a, chosen().b); resetVote(); };
    selB.onchange = function () { ensureDistinct(selA); paintAnswers(chosen().a, chosen().b); resetVote(); };

    function resetVote() {
      voted = false;
      cols.a.better.disabled = true;
      cols.b.better.disabled = true;
      tie.disabled = true;
    }

    function fill(side, result) {
      var c = cols[side];
      c.body.textContent = '';
      if (result.error) {
        c.body.appendChild(C.el('p', 'arena-error', 'This model did not answer: ' + result.error));
        c.col.classList.add('bad');
        return;
      }
      c.text = result.text;
      c.col.classList.remove('bad');
      c.body.appendChild(C.md(result.text.length > MAX_CHARS ? result.text.slice(0, MAX_CHARS) + '\n\n[cut for length here]' : result.text));
      if (result.text.length > MAX_CHARS) c.body.appendChild(C.el('p', 'mini', 'The answer is longer than this panel. Choose from what you can read.'));
    }

    function vote(winner) {
      if (voted || busy) return;
      var pairNow = chosen();
      record(winner, pairNow.a, pairNow.b);
      voted = true;
      cols.a.better.disabled = true;
      cols.b.better.disabled = true;
      tie.disabled = true;
      cols.a.col.classList.toggle('win', winner === 'a');
      cols.b.col.classList.toggle('win', winner === 'b');
      status.textContent = winner === 'tie' ? 'Saved as a tie.' : (winner === 'a' ? pairNow.a.name : pairNow.b.name) + ' takes the win.';
      paintBoard(board);
      C.toast('Your pick is saved here.');
    }

    sendBtn.onclick = function () {
      if (busy) return;
      var text = prompt.value.trim();
      if (!text) { prompt.focus(); status.textContent = 'Write the prompt first.'; return; }
      var pairNow = chosen();
      if (!pairNow.a || !pairNow.b) { status.textContent = 'Choose two different models.'; return; }
      if (key(pairNow.a) === key(pairNow.b)) { status.textContent = 'Choose two different models.'; return; }
      busy = true;
      resetVote();
      sendBtn.disabled = true;
      status.textContent = 'Asking both…';
      cols.a.col.classList.remove('win', 'bad');
      cols.b.col.classList.remove('win', 'bad');
      cols.a.body.textContent = '';
      cols.b.body.textContent = '';
      cols.a.body.appendChild(C.el('p', 'mini', 'Thinking…'));
      cols.b.body.appendChild(C.el('p', 'mini', 'Thinking…'));
      Promise.all([ask(pairNow.a, text), ask(pairNow.b, text)]).then(function (res) {
        fill('a', res[0]);
        fill('b', res[1]);
        busy = false;
        sendBtn.disabled = false;
        var okA = !res[0].error, okB = !res[1].error;
        status.textContent = okA && okB ? 'Both answers are here. Choose the better one.'
          : okA || okB ? 'One model did not answer. You can still choose the other one, or try again.'
          : 'Neither model answered. Check your keys in settings, then try again.';
        cols.a.better.disabled = !okA;
        cols.b.better.disabled = !okB;
        tie.disabled = !(okA && okB);
        voted = false;
      });
    };
    setTimeout(function () { prompt.focus(); }, 60);
  }

  function paintBoard(host) {
    host.textContent = '';
    var s = scores();
    var rows = Object.keys(s).map(function (k) {
      return { key: k, name: s[k].name || k, w: s[k].w || 0, l: s[k].l || 0, t: s[k].t || 0 };
    }).filter(function (r) { return r.w + r.l + r.t > 0; })
      .sort(function (a, b) { return (b.w - a.w) || (a.l - b.l) || a.name.localeCompare(b.name); });

    var head = C.el('div', 'sectlabel mono', 'SCORES ON THIS DEVICE');
    var clear = C.el('button', 'linky', 'Clear');
    clear.type = 'button';
    clear.onclick = function () {
      if (!window.confirm('Clear every score on this device?')) return;
      saveScores({});
      paintBoard(host);
      C.toast('Scores cleared.');
    };
    head.appendChild(clear);
    host.appendChild(head);
    host.appendChild(C.el('p', 'lm-foot', 'Scores never leave this device. No account is needed, and nothing is sent to a server.'));
    if (!rows.length) {
      host.appendChild(C.el('p', 'mini', 'No picks yet. Choose a winner after the first pair of answers.'));
      return;
    }
    var list = C.el('div', 'arena-rows');
    rows.slice(0, 10).forEach(function (r, i) {
      var row = C.el('div', 'arena-row');
      row.appendChild(C.el('span', 'arena-rank mono', String(i + 1)));
      row.appendChild(C.el('b', null, r.name));
      row.appendChild(C.el('span', 'arena-score mono', r.w + 'W · ' + r.l + 'L' + (r.t ? ' · ' + r.t + 'T' : '')));
      list.appendChild(row);
    });
    host.appendChild(list);
  }

  C.Arena = { open: open, scores: scores };
})(window.C);
