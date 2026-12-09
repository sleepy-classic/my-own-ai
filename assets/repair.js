/* ============================================================
   classic / repair — catch a preview error, show a diff, fix it
   ============================================================ */
(function (C) {
  'use strict';
  var MAX_PASSES = 3;
  var KEY = 'autoRepair';
  var enabled = C.load(KEY, true) !== false;
  var passes = 0;
  var running = false;
  var lastKey = '';
  var lastAt = 0;
  var busy = false;

  function setEnabled(value) {
    enabled = !!value;
    C.save(KEY, enabled);
  }

  function isSensitive(path, next, before) {
    if (/(^|\/)(auth|login|security|crypto|secret|secrets|keys?|env|payment|billing|server|api)(\.|\/|$)/i.test(path)) return true;
    var old = String(before || '').split('\n');
    var added = String(next || '').split('\n').filter(function (line) { return old.indexOf(line) < 0; }).join('\n');
    return /(api[_-]?key|secret|password|passwd|bearer\s|document\.cookie|eval\(|new Function|innerHTML\s*=|localStorage|sessionStorage|access_token|private[_-]?key)/i.test(added);
  }

  function entryPath() {
    return C.Workspace && C.Workspace.entry ? C.Workspace.entry() : 'index.html';
  }

  function pathFor(payload) {
    var files = C.state.files || {};
    var src = String((payload && payload.source) || '');
    var names = Object.keys(files);
    var hit = names.filter(function (p) { return src && src.indexOf(p) >= 0; })[0];
    if (hit) return hit;
    var base = src.split('?')[0].split('/').pop();
    var byBase = names.filter(function (p) { return base && p.split('/').pop() === base; })[0];
    return byBase || entryPath();
  }

  function diffRows(before, after) {
    var a = String(before || '').split('\n');
    var b = String(after || '').split('\n');
    var setA = {}, setB = {};
    a.forEach(function (l) { setA[l] = (setA[l] || 0) + 1; });
    b.forEach(function (l) { setB[l] = (setB[l] || 0) + 1; });
    var out = [], i = 0, j = 0, guard = 0;
    while ((i < a.length || j < b.length) && guard++ < 3000) {
      if (i < a.length && j < b.length && a[i] === b[j]) { out.push({ t: ' ', s: a[i] }); i++; j++; continue; }
      if (j < b.length && (setA[b[j]] || 0) <= (setB[b[j]] || 0) - 1) { out.push({ t: '+', s: b[j] }); setB[b[j]]--; j++; continue; }
      if (i < a.length) { out.push({ t: '-', s: a[i] }); i++; continue; }
      if (j < b.length) { out.push({ t: '+', s: b[j] }); j++; }
    }
    return out;
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function apply(path, code) {
    C.state.files[path] = code;
    if (C.persist) C.persist();
    if (C.UI && C.UI.refreshPreview) C.UI.refreshPreview();
    if (C.Workspace && C.Workspace.renderFiles) C.Workspace.renderFiles();
  }

  async function start(payload) {
    if (!enabled || running || busy) return;
    if (passes >= MAX_PASSES) {
      C.toast('Repair stopped after ' + MAX_PASSES + ' passes. Check the preview error by hand.');
      return;
    }
    if (!C.state.files || !Object.keys(C.state.files).length) return;
    var path = pathFor(payload);
    var before = String(C.state.files[path] == null ? '' : C.state.files[path]);
    if (!before) return;

    running = true;
    busy = true;
    passes++;
    var label = 'Repair ' + passes + ' of ' + MAX_PASSES;
    C.toast(label + ' · reading the preview error');

    try {
      var errorText = (payload.kind || 'error') + ': ' + (payload.message || 'unknown') +
        (payload.source ? ' (' + payload.source + ':' + (payload.line || 0) + ')' : '') +
        (payload.stack ? '\n' + payload.stack : '');
      var other = Object.keys(C.state.files).filter(function (p) { return p !== path; }).join(', ');
      var cfg = C.state.cfg;
      var t0 = Date.now();
      var res;
      try {
        res = await C.Providers.run({
          system: 'You repair one file of a small web page. Reply with only the complete corrected file inside one fenced code block. Keep the design and all unrelated code unchanged. Do not add secrets or network calls.',
          turns: [{
            role: 'user',
            text: 'The live preview reported this error:\n' + errorText +
              '\n\nFile to fix: ' + path + '\nOther files: ' + (other || 'none') +
              '\n\nCurrent content of ' + path + ':\n' + before
          }],
          onText: function () { }
        });
      } finally {
        var ms = Date.now() - t0;
        if (C.Health) C.Health.record(cfg.provider, cfg.model, !!res, res ? '' : 'Repair request failed', ms);
        if (C.Cost && res && res.usage) {
          var cost = C.Cost.calc(cfg.provider, cfg.model, res.usage);
          C.Cost.addTurn(cfg.provider, cfg.model, res.usage, cost);
        }
      }
      var match = String((res && res.text) || '').match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/);
      if (!match) {
        C.toast(label + ' · the model did not return a file');
        return;
      }
      var next = match[1].replace(/\s+$/, '') + '\n';
      if (next === before) {
        C.toast(label + ' · no change was proposed');
        return;
      }

      var dangerous = isSensitive(path, next, before);
      await showDiff(path, before, next, dangerous);
    } catch (e) {
      C.toast(label + ' · ' + ((e && e.message) || 'repair failed'));
    } finally {
      running = false;
      busy = false;
    }
  }

  function showDiff(path, before, next, dangerous) {
    return new Promise(function (resolve) {
      var sheet = C.UI.openSheet();
      sheet.appendChild(C.el('h3', null, 'Repair ' + path));
      sheet.appendChild(C.el('p', 'sd', dangerous
        ? 'This edit touches security-sensitive code. Classic will not apply it for you. Review the diff and apply it yourself.'
        : 'Review the diff. Classic applies a normal repair after a short delay unless you reject it.'));

      var card = C.el('div', 'diff-card');
      var head = C.el('div', 'diff-head');
      head.appendChild(C.el('b', null, path));
      var rows = diffRows(before, next);
      var added = rows.filter(function (r) { return r.t === '+'; }).length;
      var removed = rows.filter(function (r) { return r.t === '-'; }).length;
      head.appendChild(C.el('span', 'diff-stat', '+' + added + ' −' + removed));
      card.appendChild(head);
      var body = C.el('div', 'diff-body');
      var shown = 0;
      rows.forEach(function (r) {
        if (r.t === ' ' && shown > 0) { shown++; return; }
        if (r.t === ' ' && shown === 0) { shown = 1; return; }
        if (shown > 160) return;
        shown++;
        var line = C.el('div', 'diff-line ' + (r.t === '+' ? 'add' : r.t === '-' ? 'del' : ''));
        line.appendChild(C.el('span', 'diff-sign', r.t));
        line.appendChild(C.el('span', 'diff-text', r.s === '' ? ' ' : r.s));
        body.appendChild(line);
      });
      card.appendChild(body);

      var acts = C.el('div', 'diff-acts');
      var keep = C.el('button', 'btn sm', dangerous ? 'Apply anyway' : 'Apply now');
      keep.type = 'button';
      var drop = C.el('button', 'btn ghost sm', 'Reject');
      drop.type = 'button';
      var state = C.el('p', 'lm-foot', dangerous ? 'Waiting for you.' : 'Applying in 2 seconds…');
      var settled = false;
      var timer = null;

      function finish(ok) {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        keep.disabled = true;
        drop.disabled = true;
        if (ok) apply(path, next);
        state.textContent = ok ? 'Applied. Classic will check the preview again.' : 'Rejected. The file is unchanged.';
        C.toast(ok ? 'Repair applied.' : 'Repair rejected.');
        setTimeout(function () { C.UI.closeSheet(); resolve(ok); }, 650);
      }
      keep.onclick = function () { finish(true); };
      drop.onclick = function () { finish(false); };
      acts.appendChild(keep);
      acts.appendChild(drop);
      card.appendChild(acts);
      card.appendChild(state);
      sheet.appendChild(card);

      if (!dangerous) {
        // Reduced motion does not change the safety delay; it only removes animation.
        timer = setTimeout(function () { finish(true); }, 2000);
      }
    });
  }

  function init() {
    window.addEventListener('message', function (event) {
      if (!event.data || event.data.type !== 'classic:runtime-error' || !event.data.payload) return;
      var payload = event.data.payload;
      var k = (payload.message || '') + '|' + (payload.source || '') + '|' + (payload.line || 0);
      if (k === lastKey && Date.now() - lastAt < 5000) return;
      lastKey = k;
      lastAt = Date.now();
      if (passes >= MAX_PASSES) return;
      setTimeout(function () { start(payload); }, 1200);
    });
  }

  C.Repair = {
    init: init,
    start: start,
    enabled: function () { return enabled; },
    setEnabled: setEnabled,
    passes: function () { return passes; },
    reset: function () { passes = 0; lastKey = ''; }
  };
  init();
})(window.C);
