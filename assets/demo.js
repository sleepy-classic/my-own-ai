/* ============================================================
   classic / demo — the capped hosted model call (Stage 11)
   Calls the Supabase Edge Function classic-chat. The provider key is an
   Edge Function secret: this file sends no key and can read no key.
   The server enforces the daily per-browser cap, the total spend cap,
   and no tools / no images. Every reply here carries a SAMPLE badge.
   ============================================================ */
(function (C) {
  'use strict';

  var URL = 'https://lwxtgbleoysggleccprd.supabase.co';
  var KEY = 'sb_publishable_FVptZb-QgFyTcqUnt25yuA_98G0Cr-K';
  var VISITOR = 'demoVisitor';
  var MODELS = [
    { id: 'meta-llama/llama-3.3-8b-instruct:free', name: 'Llama 3.3 8B (free)' },
    { id: 'google/gemma-3-27b-it:free', name: 'Gemma 3 27B (free)' }
  ];

  function visitor() {
    var v = C.load(VISITOR, '');
    if (!v || String(v).length < 8) {
      v = (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : 'v-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      C.save(VISITOR, v);
    }
    return v;
  }

  function run(prompt, model) {
    var text = String(prompt || '').trim();
    if (!text) return Promise.resolve({ ok: false, message: 'Add a question first.' });
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 60000) : null;
    return fetch(URL + '/functions/v1/classic-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: KEY },
      body: JSON.stringify({ prompt: text.slice(0, 1200), model: model, visitor: visitor() }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.text().then(function (body) {
        var data = null;
        try { data = body ? JSON.parse(body) : null; } catch (e) { data = null; }
        if (!r.ok || !data || !data.text) {
          return {
            ok: false,
            status: r.status,
            code: data && data.error,
            message: (data && data.message) || ('No answer this time (HTTP ' + r.status + ').')
          };
        }
        return { ok: true, text: data.text, model: data.model || model, used: data.used, limit: data.limit };
      });
    }).catch(function () {
      if (timer) clearTimeout(timer);
      return { ok: false, code: 'offline', message: 'This demo is not on yet. The owner must add the provider key as a Supabase secret and deploy classic-chat.' };
    });
  }

  function open() {
    var sheet = C.UI.openSheet();
    sheet.classList.add('demo-sheet');
    var head = C.el('div', 'demo-head');
    head.appendChild(C.el('h3', null, 'A hosted answer'));
    head.appendChild(C.el('span', 'demo-badge', 'SAMPLE'));
    sheet.appendChild(head);
    sheet.appendChild(C.el('p', 'sd', 'One short call that runs on Supabase. The owner key stays on the server, so this page never sees it.'));

    var limits = C.el('div', 'demo-limits');
    limits.appendChild(C.el('b', null, 'What the server allows'));
    limits.appendChild(C.el('span', null, '5 calls a day for this browser · $1.00 in total · no tools · no images. When the cap is reached you get a message, not a bill.'));
    sheet.appendChild(limits);

    var modelRow = C.el('label', 'fl', 'Model');
    var select = C.el('select', 'demo-select');
    MODELS.forEach(function (m) {
      var o = C.el('option', null, m.name);
      o.value = m.id;
      select.appendChild(o);
    });
    modelRow.appendChild(select);
    sheet.appendChild(modelRow);

    var input = C.el('textarea', 'demo-input');
    input.rows = 3;
    input.maxLength = 1200;
    input.placeholder = 'One short question, for example: what is row-level security?';
    sheet.appendChild(input);

    var runRow = C.el('div', 'sact');
    var go = C.el('button', 'btn', 'Send');
    go.type = 'button';
    go.disabled = true;
    var note = C.el('span', 'mini', 'The reply is marked SAMPLE and is not saved to your chats.');
    runRow.appendChild(go);
    runRow.appendChild(note);
    sheet.appendChild(runRow);

    var status = C.el('p', 'mini demo-status', '');
    var out = C.el('div', 'demo-out');
    sheet.appendChild(status);
    sheet.appendChild(out);

    input.oninput = function () { go.disabled = !input.value.trim(); };
    input.onkeydown = function (e) {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go.click(); }
    };

    go.onclick = function () {
      var prompt = input.value.trim();
      if (!prompt) return;
      go.disabled = true;
      go.textContent = 'Sending…';
      status.textContent = 'One question goes to the Supabase function. No key leaves this page.';
      status.className = 'mini demo-status';
      out.textContent = '';
      run(prompt, select.value).then(function (res) {
        go.disabled = false;
        go.textContent = 'Send';
        if (!res.ok) {
          status.textContent = res.message;
          status.className = 'mini demo-status demo-bad';
          if (res.code === 'not_configured' || res.status === 404) {
            status.textContent = 'This demo is not on yet. The owner must add the provider key as a Supabase secret, run the demo caps migration, and deploy classic-chat.';
          }
          return;
        }
        status.textContent = 'Sample call · ' + (res.used || '?') + ' of ' + (res.limit || '?') + ' used today in this browser.';
        status.className = 'mini demo-status demo-ok';
        var card = C.el('div', 'demo-reply');
        var top = C.el('div', 'demo-reply-head');
        top.appendChild(C.el('span', 'demo-badge', 'SAMPLE'));
        top.appendChild(C.el('span', 'mini', res.model || select.value));
        card.appendChild(top);
        card.appendChild(C.el('div', 'demo-text', res.text));
        var again = C.el('button', 'btn ghost sm', 'Copy');
        again.type = 'button';
        again.onclick = function () { C.copy(res.text); };
        card.appendChild(again);
        out.appendChild(card);
      });
    };

    var foot = C.el('div', 'sact');
    var close = C.el('button', 'btn ghost', 'Close');
    close.type = 'button';
    close.onclick = function () { C.UI.closeSheet(); };
    foot.appendChild(close);
    sheet.appendChild(foot);
    setTimeout(function () { input.focus(); }, 60);
  }

  C.Demo = { open: open, run: run, models: MODELS, visitor: visitor };
})(window.C);
