/* ============================================================
   classic / answer tools — summaries, translation, tone,
   links, PDF text, calculation, tables, cards, quiz and a
   length and cost estimate. Static, no build step.
   ============================================================ */
(function (C) {
  'use strict';

  var S = C.state;

  function models() {
    var out = [];
    Object.keys(C.PROVIDERS).forEach(function (k) {
      if (k === 'custom') return;
      var p = C.PROVIDERS[k];
      if (p.oauth) return;
      if (!p.keyless && !C.keyFor({ provider: k, key: S.cfg.key, keys: S.cfg.keys })) return;
      (p.models || []).forEach(function (m) {
        if (m && m.id) out.push({ provider: k, model: m.id, name: m.name || m.id });
      });
    });
    return out;
  }

  function cfgFor(m) {
    var cfg = {};
    Object.keys(S.cfg).forEach(function (k) { cfg[k] = S.cfg[k]; });
    cfg.provider = m.provider;
    cfg.model = m.model;
    return cfg;
  }

  function ask(system, user, onText, cfg) {
    var o = {
      system: system,
      turns: [{ role: 'user', text: user }],
      tools: [],
      onText: onText || null
    };
    if (cfg) o.cfg = cfg;
    return C.Providers.run(o);
  }

  function outSheet(title, note) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, title));
    if (note) sheet.appendChild(C.el('p', 'sd', note));
    var out = C.el('pre', 'ans-out');
    out.textContent = 'Working…';
    sheet.appendChild(out);
    var acts = C.el('div', 'sact');
    var copy = C.el('button', 'btn ghost', 'Copy');
    copy.type = 'button';
    copy.onclick = function () { C.copy(out.textContent); C.toast('Copied'); };
    var close = C.el('button', 'btn', 'Close');
    close.type = 'button';
    close.onclick = function () { C.UI.closeSheet(); };
    acts.appendChild(copy);
    acts.appendChild(close);
    sheet.appendChild(acts);
    return { sheet: sheet, out: out };
  }

  function fail(out, e) {
    var msg = String((e && e.message) || 'The model did not answer.');
    out.textContent = 'This did not run. ' + msg;
  }

  function answerTurn(turn) {
    return String((turn && turn.text) || '');
  }

  function clipped(text, n) {
    var s = String(text || '');
    return s.length > n ? s.slice(0, n) + '\n\n…[cut for length]' : s;
  }

  /* ---------- 26-28: one prompt, two models, side by side ---------- */
  function compare(prompt) {
    var all = models();
    if (all.length < 2) {
      C.toast('Add a second model in Settings to compare.');
      return;
    }
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Two models, one prompt'));
    sheet.appendChild(C.el('p', 'sd', 'Both answers come back at the same time. Each shows its model name and the time it took.'));
    var box = C.el('textarea', 'ans-input');
    box.rows = 3;
    box.placeholder = 'Write one prompt for both models…';
    box.value = prompt || '';
    sheet.appendChild(box);
    var picks = C.el('div', 'ans-picks');
    function pick(defaultIndex) {
      var sel = C.el('select', 'ans-select');
      all.forEach(function (m, i) {
        var o = C.el('option', null, m.name + ' · ' + (C.PROVIDERS[m.provider] ? C.PROVIDERS[m.provider].label : m.provider));
        o.value = String(i);
        if (i === defaultIndex) o.selected = true;
        sel.appendChild(o);
      });
      picks.appendChild(sel);
      return sel;
    }
    var a = pick(0);
    var b = pick(1);
    sheet.appendChild(picks);
    var cols = C.el('div', 'ans-cols');
    sheet.appendChild(cols);
    var run = C.el('button', 'btn primary', 'Run both');
    run.type = 'button';
    sheet.appendChild(run);

    function column(m) {
      var col = C.el('div', 'ans-col');
      var head = C.el('div', 'ans-col-head');
      head.appendChild(C.el('b', null, m.name));
      head.appendChild(C.el('span', 'ans-time', 'waiting'));
      col.appendChild(head);
      var out = C.el('pre', 'ans-out');
      out.textContent = '';
      col.appendChild(out);
      cols.appendChild(col);
      return { head: head.querySelector('.ans-time'), out: out };
    }

    run.onclick = function () {
      var text = box.value.trim();
      if (!text) { C.toast('Write a prompt first.'); return; }
      cols.textContent = '';
      run.disabled = true;
      var ma = all[Number(a.value)], mb = all[Number(b.value)];
      var viewA = column(ma), viewB = column(mb);
      function go(m, view) {
        var start = Date.now();
        view.out.textContent = '';
        return ask('You answer the user directly and completely. No preamble.', text, function (t) {
          view.out.textContent = t;
        }, cfgFor(m)).then(function (res) {
          var ms = Date.now() - start;
          view.head.textContent = (ms / 1000).toFixed(1) + ' s';
          view.out.textContent = String((res && res.text) || view.out.textContent || '');
        }).catch(function (e) {
          view.head.textContent = 'stopped';
          view.out.textContent = 'No answer. ' + String((e && e.message) || 'unknown error');
        });
      }
      Promise.all([go(ma, viewA), go(mb, viewB)]).then(function () { run.disabled = false; });
    };
  }

  /* ---------- 29-30: summarise ---------- */
  function summarizeChat() {
    var turns = (S.turns || []).filter(function (t) {
      return (t.role === 'user' || t.role === 'assistant') && (t.text || t.display);
    });
    if (!turns.length) { C.toast('This chat has no messages yet.'); return; }
    var body = turns.map(function (t) {
      return (t.role === 'assistant' ? 'Classic: ' : 'You: ') + String(t.text || t.display || '').slice(0, 4000);
    }).join('\n\n');
    var view = outSheet('Summary of this chat', 'Short points: what was asked, what was decided, what is left.');
    ask('You write a short, factual summary. Use short sentences and a few bullets. Do not add anything that is not in the text.', clipped(body, 16000), function (t) {
      view.out.textContent = t;
    }).then(function (res) {
      view.out.textContent = String((res && res.text) || view.out.textContent);
    }).catch(function (e) { fail(view.out, e); });
  }

  function selectedText() {
    try {
      var s = window.getSelection ? String(window.getSelection().toString()) : '';
      return s.trim();
    } catch (e) { return ''; }
  }

  function summarizeSelection() {
    var s = selectedText();
    if (s.length < 20 || s.length < 0) {
      C.toast('Select some text on the page first.');
      return;
    }
    var view = outSheet('Summary of the selected text');
    ask('You write a short, factual summary of the text the user gives you. Use short sentences. Add nothing that is not in the text.', clipped(s, 16000), function (t) {
      view.out.textContent = t;
    }).then(function (res) { view.out.textContent = String((res && res.text) || view.out.textContent); })
      .catch(function (e) { fail(view.out, e); });
  }

  /* ---------- 31: translate ---------- */
  var LANGS = ['English', 'Spanish', 'French', 'German', 'Italian', 'Portuguese', 'Dutch', 'Polish', 'Turkish', 'Arabic', 'Hindi', 'Japanese', 'Chinese', 'Korean', 'Russian', 'Ukrainian'];

  function translate(turn) {
    var text = answerTurn(turn) || selectedText();
    if (!text) { C.toast('Pick a reply or select some text first.'); return; }
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Translate'));
    sheet.appendChild(C.el('p', 'sd', 'The reply is translated into the language you pick. Code and names stay as they are.'));
    var sel = C.el('select', 'ans-select');
    LANGS.forEach(function (l) {
      var o = C.el('option', null, l);
      o.value = l;
      sel.appendChild(o);
    });
    sheet.appendChild(sel);
    var go = C.el('button', 'btn primary', 'Translate');
    go.type = 'button';
    sheet.appendChild(go);
    var out = C.el('pre', 'ans-out');
    sheet.appendChild(out);
    go.onclick = function () {
      go.disabled = true;
      out.textContent = 'Working…';
      ask('You are a careful translator. Translate into ' + sel.value + '. Keep code, file names and product names unchanged. Output only the translation.',
        clipped(text, 16000), function (t) { out.textContent = t; })
        .then(function (res) { out.textContent = String((res && res.text) || out.textContent); go.disabled = false; })
        .catch(function (e) { fail(out, e); go.disabled = false; });
    };
  }

  /* ---------- 41-44: tone ---------- */
  var TONES = [
    { id: 'shorter', label: 'Shorter', rule: 'Cut it to about half the length. Keep every fact. Remove repetition.' },
    { id: 'simpler', label: 'Simpler', rule: 'Use short sentences and common words. Keep the meaning and the steps.' },
    { id: 'formal', label: 'More formal', rule: 'Use a calm, formal tone. No slang and no exclamation marks.' },
    { id: 'friendly', label: 'More friendly', rule: 'Use a warm, friendly tone. Keep it short and clear. No hype.' }
  ];

  function tone(turn, id) {
    var text = answerTurn(turn) || selectedText();
    if (!text) { C.toast('Pick a reply or select some text first.'); return; }
    var t = TONES.filter(function (x) { return x.id === id; })[0] || TONES[0];
    var view = outSheet('Rewrite: ' + t.label.toLowerCase(), 'The same answer with a new tone. Nothing is added.');
    ask('You rewrite text. ' + t.rule + ' Output only the rewritten text, with the same markdown shape.', clipped(text, 16000), function (x) {
      view.out.textContent = x;
    }).then(function (res) { view.out.textContent = String((res && res.text) || view.out.textContent); })
      .catch(function (e) { fail(view.out, e); });
  }

  /* ---------- 32-33: read a link ---------- */
  function stripHtml(html) {
    return String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function readLink(initial) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Read a link'));
    sheet.appendChild(C.el('p', 'sd', 'Classic fetches the page here in your browser. A site can refuse this. When it does, the page says so and asks for the text instead.'));
    var input = C.el('input', 'ans-input');
    input.type = 'url';
    input.placeholder = 'https://…';
    input.value = initial || '';
    sheet.appendChild(input);
    var go = C.el('button', 'btn primary', 'Read this page');
    go.type = 'button';
    sheet.appendChild(go);
    var out = C.el('pre', 'ans-out');
    out.textContent = '';
    sheet.appendChild(out);
    var askBtn = C.el('button', 'btn ghost hide', 'Ask about this page');
    askBtn.type = 'button';
    sheet.appendChild(askBtn);
    var page = '';

    go.onclick = function () {
      var url = input.value.trim();
      if (!/^https?:\/\//i.test(url)) { C.toast('Use a link that starts with http or https.'); return; }
      out.textContent = 'Reading…';
      askBtn.classList.add('hide');
      var stop = new AbortController();
      var timer = setTimeout(function () { stop.abort(); }, 9000);
      fetch(url, { mode: 'cors', signal: stop.signal, credentials: 'omit' })
        .then(function (r) {
          if (!r.ok) throw new Error('The site answered with ' + r.status + '.');
          return r.text();
        })
        .then(function (html) {
          clearTimeout(timer);
          page = stripHtml(html).slice(0, 12000);
          if (page.length < 40) throw new Error('The page has no readable text.');
          out.textContent = page.slice(0, 4000) + (page.length > 4000 ? '\n\n…' : '');
          askBtn.classList.remove('hide');
        })
        .catch(function (e) {
          clearTimeout(timer);
          var why = e && e.name === 'AbortError' ? 'The server took too long.' : String((e && e.message) || 'The fetch failed.');
          out.textContent = 'This page cannot be read here. ' + why +
            '\n\nA site can block a direct fetch from a browser. Open the page, copy the text and paste it into the chat.';
        });
    };
    askBtn.onclick = function () {
      if (!page) return;
      C.UI.closeSheet();
      if (C.UI.sendUserText) {
        C.UI.sendUserText('Read this page and answer from it. If it is not enough, say what is missing.\n\nURL: ' + input.value.trim() + '\n\n' + page);
      }
    };
    if (initial) go.onclick();
  }

  /* ---------- 34: read a PDF ---------- */
  function pdfCandidates(bytes) {
    // Text is inside stream ... endstream. Many PDFs use FlateDecode.
    var out = [];
    var head = '';
    for (var i = 0; i < bytes.length; i++) head += String.fromCharCode(bytes[i]);
    // Latin-1 string with the same byte positions keeps indices simple.
    var latin = '';
    var CH = 8192;
    for (var k = 0; k < head.length; k += CH) {
      latin += String.fromCharCode.apply(null, Array.prototype.slice.call(bytes.subarray(k, k + CH)));
    }
    var re = /stream\r?\n/g, m;
    while ((m = re.exec(latin)) && out.length < 40) {
      var start = m.index + m[0].length;
      var end = latin.indexOf('endstream', start);
      if (end < 0) break;
      out.push(bytes.subarray(start, end));
    }
    return out;
  }

  function pdfTextFromString(s) {
    var parts = [];
    var re = /\((?:\\.|[^\\()])*\)\s*Tj|\[((?:[^\]]|\][^T])*)\]\s*TJ/g, m;
    while ((m = re.exec(s))) {
      var chunk = m[1] || m[0];
      var words = chunk.match(/\((?:\\.|[^\\()])*\)/g) || [];
      var line = words.map(function (w) { return w.slice(1, -1).replace(/\\([()\\])/g, '$1'); }).join('');
      if (!m[1]) line = chunk.replace(/^\(|\)\s*Tj$/g, '').replace(/\\([()\\])/g, '$1');
      if (line.trim()) parts.push(line);
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  async function pdfText(file) {
    var bytes = new Uint8Array(await file.arrayBuffer());
    var latin = '';
    for (var i = 0; i < bytes.length; i += 8192) {
      latin += String.fromCharCode.apply(null, Array.prototype.slice.call(bytes.subarray(i, i + 8192)));
    }
    var plain = pdfTextFromString(latin);
    if (plain.length > 40) return plain;
    if (typeof DecompressionStream !== 'function') return '';
    var streams = pdfCandidates(bytes);
    var all = [];
    for (var j = 0; j < streams.length && all.join(' ').length < 40000; j++) {
      try {
        var ds = new DecompressionStream('deflate');
        var buf = await new Response(new Blob([streams[j]]).stream().pipeThrough(ds)).arrayBuffer();
        var text = new TextDecoder('latin1').decode(buf);
        var got = pdfTextFromString(text);
        if (got) all.push(got);
      } catch (e) { /* not a flate stream, or not text */ }
    }
    return all.join(' ').replace(/\s+/g, ' ').trim();
  }

  function readFile(kind) {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = kind === 'pdf' ? 'application/pdf,.pdf' : 'image/*';
    input.onchange = function () {
      var f = input.files && input.files[0];
      if (!f) return;
      if (kind === 'image') {
        if (!C.Composer || !C.Composer.addFiles) { C.toast('Attach the image with the clip button.'); return; }
        C.Composer.addFiles([f]);
        C.toast('Image attached. Pick a model that can see images.');
        return;
      }
      var sheet = C.UI.openSheet();
      sheet.appendChild(C.el('h3', null, 'Read a PDF'));
      sheet.appendChild(C.el('p', 'sd', f.name));
      var out = C.el('pre', 'ans-out');
      out.textContent = 'Reading the file…';
      sheet.appendChild(out);
      var acts = C.el('div', 'sact');
      var use = C.el('button', 'btn primary hide', 'Send the text to the chat');
      use.type = 'button';
      acts.appendChild(use);
      sheet.appendChild(acts);
      pdfText(f).then(function (text) {
        if (!text || text.length < 30) {
          out.textContent = 'This PDF has no text this browser can read. It may be a scan. Open it, copy the text, and paste it into the chat.';
          return;
        }
        out.textContent = text.slice(0, 8000) + (text.length > 8000 ? '\n\n…' : '');
        use.classList.remove('hide');
        use.onclick = function () {
          C.UI.closeSheet();
          if (C.UI.sendUserText) C.UI.sendUserText('Here is the text from ' + f.name + '. Read it and answer.\n\n' + text.slice(0, 24000));
        };
      }).catch(function () {
        out.textContent = 'This PDF cannot be read here. Open it, copy the text, and paste it into the chat.';
      });
    };
    input.click();
  }

  /* ---------- 36: calculator with the working ---------- */
  function calcTool() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Calculator'));
    sheet.appendChild(C.el('p', 'sd', 'Numbers only. The working shows each top-level term, then the result.'));
    var input = C.el('input', 'ans-input');
    input.type = 'text';
    input.placeholder = '(1200 * 1.19) / 3';
    input.inputMode = 'text';
    sheet.appendChild(input);
    var go = C.el('button', 'btn primary', 'Work it out');
    go.type = 'button';
    sheet.appendChild(go);
    var out = C.el('pre', 'ans-out');
    out.textContent = '';
    sheet.appendChild(out);

    function term(expr) {
      return C.Tools.call('calculate', { expression: expr }).then(function (r) {
        return String(r.content || '');
      });
    }

    go.onclick = function () {
      var src = input.value.trim();
      if (!src) { C.toast('Write an expression.'); return; }
      out.textContent = 'Working…';
      var terms = src.replace(/\([^()]*\)/g, function (g) { return g; });
      var parts = src.match(/[+\-]?[^+\-]+/g) || [src];
      var clean = parts.map(function (p) { return p.trim(); }).filter(Boolean);
      var lines = ['Expression: ' + src];
      Promise.all(clean.map(term)).then(function (results) {
        results.forEach(function (r, i) { lines.push('Term ' + (i + 1) + ': ' + r); });
        return term(src);
      }).then(function (all) {
        lines.push('');
        lines.push('Rule: brackets and functions first, then * / %, then + and -.');
        lines.push('Result: ' + all);
        out.textContent = lines.join('\n');
      }).catch(function (e) {
        out.textContent = String((e && e.message) || 'This expression cannot be worked out.');
      });
    };
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go.onclick(); } });
  }

  /* ---------- 37: tables ---------- */
  function findTables(text) {
    var lines = String(text || '').split('\n');
    var tables = [], current = [];
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].trim();
      if (l.charAt(0) === '|' && l.charAt(l.length - 1) === '|') current.push(l);
      else {
        if (current.length >= 2) tables.push(current.slice());
        current = [];
      }
    }
    if (current.length >= 2) tables.push(current.slice());
    return tables;
  }

  function cells(line) {
    return line.replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
  }

  function tableSheet(turn) {
    var text = answerTurn(turn);
    var found = findTables(text);
    if (!found.length) { C.toast('No table in this reply.'); return; }
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Tables in this reply'));
    found.forEach(function (block) {
      var header = cells(block[0]);
      var body = block.slice(1).filter(function (l) { return !/^\|?[\s:\-|]+\|?$/.test(l); });
      var table = C.el('table', 'ans-table');
      var thead = C.el('thead');
      var hr = C.el('tr');
      header.forEach(function (h) { var th = C.el('th', null, h); hr.appendChild(th); });
      thead.appendChild(hr);
      table.appendChild(thead);
      var tbody = C.el('tbody');
      body.forEach(function (l) {
        var tr = C.el('tr');
        cells(l).forEach(function (c) { tr.appendChild(C.el('td', null, c)); });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      var wrap = C.el('div', 'ans-tablewrap');
      wrap.appendChild(table);
      sheet.appendChild(wrap);
    });
  }

  /* ---------- 38: flashcards ---------- */
  function parseJSON(text) {
    var s = String(text || '');
    var a = s.indexOf('['), b = s.lastIndexOf(']');
    if (a >= 0 && b > a) {
      try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { }
    }
    return null;
  }

  function flashcards(turn) {
    var text = answerTurn(turn) || selectedText();
    if (!text) { C.toast('Pick a reply first.'); return; }
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Flashcards'));
    var status = C.el('p', 'sd', 'Making cards…');
    sheet.appendChild(status);
    var host = C.el('div', 'ans-cards');
    sheet.appendChild(host);
    ask('You make study cards. Reply with JSON only, an array of 8 objects: {"front":"a short question","back":"a short answer"}. No other text.', clipped(text, 12000)).then(function (res) {
      var cards = parseJSON(res && res.text);
      if (!cards || !cards.length) { status.textContent = 'The model did not send cards. Try again.'; return; }
      status.textContent = cards.length + ' cards. Tap a card to turn it.';
      cards.slice(0, 20).forEach(function (c, i) {
        var card = C.el('button', 'ans-card');
        card.type = 'button';
        var front = C.el('span', 'ans-card-face', String(c.front || ''));
        var back = C.el('span', 'ans-card-face ans-card-back hide', String(c.back || ''));
        card.appendChild(C.el('span', 'ans-card-no', String(i + 1)));
        card.appendChild(front);
        card.appendChild(back);
        card.onclick = function () { front.classList.toggle('hide'); back.classList.toggle('hide'); };
        host.appendChild(card);
      });
    }).catch(function (e) { status.textContent = 'This did not run. ' + String((e && e.message) || ''); });
  }

  /* ---------- 39-40: quiz ---------- */
  function quiz(turn, topic) {
    var text = turn ? answerTurn(turn) : String(topic || '');
    if (!text) { C.toast('Pick a reply or write a topic.'); return; }
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Quiz'));
    var status = C.el('p', 'sd', 'Making questions…');
    sheet.appendChild(status);
    var host = C.el('div', 'ans-quiz');
    sheet.appendChild(host);
    ask('You write a quiz. Reply with JSON only, an array of 5 objects: {"q":"question","options":["a","b","c","d"],"answer":0}. "answer" is the index of the correct option. No other text.', clipped(text, 12000)).then(function (res) {
      var items = parseJSON(res && res.text);
      if (!items || !items.length) { status.textContent = 'The model did not send questions. Try again.'; return; }
      var score = 0, done = 0;
      status.textContent = items.length + ' questions. Pick one answer for each.';
      items.slice(0, 10).forEach(function (q) {
        var block = C.el('div', 'ans-q');
        block.appendChild(C.el('b', null, String(q.q || '')));
        var opts = C.el('div', 'ans-opts');
        var answered = false;
        (q.options || []).forEach(function (o, idx) {
          var b = C.el('button', 'ans-opt', String(o));
          b.type = 'button';
          b.onclick = function () {
            if (answered) return;
            answered = true;
            done++;
            var right = Number(q.answer) === idx;
            if (right) { score++; b.classList.add('ok'); }
            else {
              b.classList.add('bad');
              var good = opts.children[Number(q.answer)];
              if (good) good.classList.add('ok');
            }
            status.textContent = 'Score ' + score + ' of ' + done + ' answered.';
          };
          opts.appendChild(b);
        });
        block.appendChild(opts);
        host.appendChild(block);
      });
    }).catch(function (e) { status.textContent = 'This did not run. ' + String((e && e.message) || ''); });
  }

  /* ---------- 45: fold a long answer ---------- */
  function fold(md) {
    if (!md || md.dataset.folded) return;
    if (md.scrollHeight < 420) return;
    md.dataset.folded = '1';
    md.classList.add('md-fold');
    var b = C.el('button', 'md-fold-btn', 'Show the whole answer');
    b.type = 'button';
    var open = false;
    b.onclick = function () {
      open = !open;
      md.classList.toggle('md-fold', !open);
      b.textContent = open ? 'Show less' : 'Show the whole answer';
    };
    md.parentNode.insertBefore(b, md.nextSibling);
  }

  /* ---------- 46: source list ---------- */
  function sources(host, turn) {
    var text = answerTurn(turn);
    var re = /https?:\/\/[^\s)\]"'<>]+/g, m, seen = {}, list = [];
    while ((m = re.exec(text)) && list.length < 12) {
      var u = m[0].replace(/[.,;:]+$/, '');
      if (!seen[u]) { seen[u] = 1; list.push(u); }
    }
    if (!list.length) return;
    var box = C.el('div', 'ans-sources');
    box.appendChild(C.el('span', 'ans-src-k', 'LINKS IN THIS ANSWER'));
    list.forEach(function (u) {
      var a = C.el('a', 'ans-src', u.replace(/^https?:\/\//, '').slice(0, 48));
      a.href = u;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      box.appendChild(a);
    });
    host.appendChild(box);
  }

  /* ---------- 47-49: length and cost before send ---------- */
  function estimate() {
    var host = C.$('#ansEst');
    if (!host) return;
    var input = C.$('#in');
    var text = input ? input.value : '';
    if (!text.trim()) { host.textContent = ''; host.classList.add('hide'); return; }
    var chars = text.length;
    var tokens = Math.max(1, Math.ceil(chars / 4));
    var price = C.Cost && C.Cost.priceFor ? C.Cost.priceFor(S.cfg.provider, S.cfg.model) : null;
    var label = '~' + tokens.toLocaleString() + ' tokens in this message';
    if (!price) label += ' · price not known for this model';
    else if (price.free) label += ' · no cost on this device';
    else label += ' · about $' + ((tokens / 1e6) * price.input).toFixed(5) + ' to send';
    host.textContent = label;
    host.classList.remove('hide');
  }

  /* ---------- 50: the tools sheet ---------- */
  function toolsSheet(turn) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Answer tools'));
    sheet.appendChild(C.el('p', 'sd', 'Tools that work on a reply, on the open chat, or on a file you add.'));
    var grid = C.el('div', 'ans-grid');
    function item(icon, label, note, fn) {
      var b = C.el('button', 'ans-tool');
      b.type = 'button';
      var ic = C.el('span', 'ic');
      ic.innerHTML = C.iconHTML(icon);
      b.appendChild(ic);
      var t = C.el('span', 'ans-tool-copy');
      t.appendChild(C.el('b', null, label));
      t.appendChild(C.el('span', null, note));
      b.appendChild(t);
      b.onclick = function () { C.UI.closeSheet(); fn(); };
      grid.appendChild(b);
    }
    item('spark', 'Two models', 'One prompt, both answers', function () { compare(''); });
    item('file', 'Summarise the chat', 'Short points from this chat', summarizeChat);
    item('search', 'Summarise selected text', 'Select text first', summarizeSelection);
    item('globe', 'Read a link', 'Answer from a page', function () { readLink(''); });
    item('file', 'Read a PDF', 'Text from a PDF file', function () { readFile('pdf'); });
    item('image', 'Read an image', 'Attach it for a vision model', function () { readFile('image'); });
    item('code', 'Calculator', 'With the working', calcTool);
    item('brain', 'Quiz by topic', 'Five questions', function () {
      var topic = prompt('Quiz topic');
      if (topic && topic.trim()) quiz(null, topic.trim());
    });
    if (turn) {
      item('list', 'Table from this reply', 'Render a pipe table', function () { tableSheet(turn); });
      item('brain', 'Flashcards from this reply', 'Eight cards', function () { flashcards(turn); });
      item('check', 'Quiz from this reply', 'Five questions', function () { quiz(turn); });
      item('globe', 'Translate this reply', 'Pick a language', function () { translate(turn); });
    }
    sheet.appendChild(grid);
  }

  /* ---------- after a reply is painted ---------- */
  function afterTurn(host, md, turn) {
    if (!host || !turn) return;
    fold(md);
    sources(host, turn);
    var row = C.el('div', 'ans-row');
    var b = C.el('button', 'ma-btn');
    b.type = 'button';
    var ic = C.el('span', 'ic');
    ic.innerHTML = C.iconHTML('spark');
    b.appendChild(ic);
    b.appendChild(C.el('span', 'ma-label', 'Tools'));
    b.onclick = function () { toolsSheet(turn); };
    row.appendChild(b);
    host.appendChild(row);
  }

  C.Answer = {
    compare: compare,
    summarizeChat: summarizeChat,
    summarizeSelection: summarizeSelection,
    translate: translate,
    tone: tone,
    readLink: readLink,
    readFile: readFile,
    calcTool: calcTool,
    tableSheet: tableSheet,
    flashcards: flashcards,
    quiz: quiz,
    fold: fold,
    sources: sources,
    estimate: estimate,
    toolsSheet: toolsSheet,
    afterTurn: afterTurn,
    findTables: findTables,
    pdfText: pdfText,
    stripHtml: stripHtml
  };
})(window.C);
