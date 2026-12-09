/* ============================================================
   classic / library — PDFs and links kept on this device
   Files never leave the browser. Only the excerpts you send go
   to the model, together with your message.
   ============================================================ */
(function (C) {
  'use strict';
  var DB = 'classicLibrary';
  var STORE = 'docs';
  var pdfModule = null;
  var listeners = [];

  function emit() { listeners.forEach(function (fn) { try { fn(); } catch (e) { } }); }
  function id() { return 'doc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7); }

  function db() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('This browser cannot store a library.')); return; }
      var req = indexedDB.open(DB, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(STORE, { keyPath: 'id' }); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('Library could not open.')); };
    });
  }
  function tx(mode) {
    return db().then(function (d) { return d.transaction(STORE, mode).objectStore(STORE); });
  }
  function all() {
    return tx('readonly').then(function (store) {
      return new Promise(function (resolve, reject) {
        var r = store.getAll();
        r.onsuccess = function () { resolve((r.result || []).sort(function (a, b) { return (b.added || 0) - (a.added || 0); })); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }
  function put(doc) {
    return tx('readwrite').then(function (store) {
      return new Promise(function (resolve, reject) {
        var r = store.put(doc);
        r.onsuccess = function () { resolve(doc); };
        r.onerror = function () { reject(r.error); };
      });
    }).then(function (d) { emit(); return d; });
  }
  function remove(docId) {
    return tx('readwrite').then(function (store) {
      return new Promise(function (resolve, reject) {
        var r = store.delete(docId);
        r.onsuccess = function () { resolve(); };
        r.onerror = function () { reject(r.error); };
      });
    }).then(function () { emit(); });
  }

  function enabled() { return C.load('librarySearch', true) !== false; }
  function setEnabled(on) { C.save('librarySearch', !!on); emit(); }

  /* ---------- PDF, with a vendored reader ---------- */
  async function pdfReader() {
    if (!pdfModule) {
      // The version query keeps a browser from reusing a stale cached module.
      pdfModule = await import(new URL('vendor/pdf/pdf.min.mjs?v=41038', location.href).href);
      pdfModule.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf/pdf.worker.min.mjs?v=41038', location.href).href;
    }
    return pdfModule;
  }

  async function addPdf(file, onProgress) {
    var pdfjs = await pdfReader();
    var bytes = new Uint8Array(await file.arrayBuffer());
    var doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise;
    var pages = [];
    var chars = 0;
    var max = Math.min(doc.numPages, 300);
    for (var i = 1; i <= max; i++) {
      var page = await doc.getPage(i);
      var content = await page.getTextContent();
      var text = content.items.map(function (item) { return item.str; }).join(' ').replace(/\s+/g, ' ').trim();
      if (text) { pages.push({ n: i, text: text }); chars += text.length; }
      if (onProgress) onProgress(i, max);
      if (chars > 400000) break;
    }
    if (!pages.length) throw new Error('No readable text in this PDF. It may be a scan.');
    return put({
      id: id(), kind: 'pdf', title: file.name.replace(/\.pdf$/i, '') || 'PDF',
      text: pages.map(function (p) { return p.text; }).join('\n\n'),
      pages: pages, chars: chars, added: Date.now()
    });
  }

  async function addLink(rawUrl) {
    var url = /^https?:\/\//i.test(rawUrl) ? rawUrl : 'https://' + String(rawUrl || '').trim();
    var parsed = new URL(url);
    var res = await fetch(parsed.href, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var html = await res.text();
    var dom = new DOMParser().parseFromString(html, 'text/html');
    Array.prototype.forEach.call(dom.querySelectorAll('script,style,noscript,svg,iframe'), function (n) { n.remove(); });
    var title = ((dom.querySelector('title') || {}).textContent || parsed.hostname).trim().slice(0, 120);
    var text = (dom.body ? dom.body.textContent : '').replace(/\s+/g, ' ').trim().slice(0, 200000);
    if (!text) throw new Error('That page had no readable text.');
    return put({ id: id(), kind: 'link', title: title, url: parsed.href, text: text, chars: text.length, added: Date.now() });
  }

  async function addText(title, text) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) throw new Error('Add some text first.');
    return put({
      id: id(), kind: 'text', title: String(title || '').trim().slice(0, 120) || 'Pasted text',
      text: clean.slice(0, 200000), chars: Math.min(clean.length, 200000), added: Date.now()
    });
  }

  /* ---------- search and citations ---------- */
  function tokens(q) {
    var out = [];
    String(q || '').toLowerCase().replace(/[^\p{L}\p{N}'-]+/gu, ' ').split(' ').forEach(function (t) {
      if (t.length >= 3 && out.indexOf(t) < 0) out.push(t);
    });
    return out.slice(0, 12);
  }
  function snippet(text, toks) {
    var lower = String(text || '').toLowerCase();
    var at = -1;
    toks.forEach(function (t) { var i = lower.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; });
    if (at < 0) at = 0;
    var start = Math.max(0, at - 220);
    return String(text || '').slice(start, start + 700).trim();
  }

  async function search(query, limit) {
    var docs = await all();
    var toks = tokens(query);
    if (!docs.length || !toks.length) return [];
    var hits = [];
    docs.forEach(function (d) {
      var chunks = d.pages && d.pages.length ? d.pages : [{ n: 0, text: d.text || '' }];
      chunks.forEach(function (p) {
        var hay = String(p.text || '').toLowerCase();
        var score = 0;
        toks.forEach(function (t) {
          var n = hay.split(t).length - 1;
          if (n > 0) score += Math.min(n, 8);
        });
        if (String(d.title || '').toLowerCase().indexOf(toks[0]) >= 0) score += 2;
        if (score > 0) hits.push({ docId: d.id, title: d.title, page: p.n || 0, score: score, text: p.text || '' });
      });
    });
    hits.sort(function (a, b) { return b.score - a.score; });
    return hits.slice(0, limit || 3).map(function (h) {
      return { docId: h.docId, title: h.title, page: h.page, score: h.score, excerpt: snippet(h.text, toks) };
    });
  }

  async function context(query) {
    if (!enabled()) return null;
    var hits = await search(query, 3);
    if (!hits.length) return null;
    var lines = ['LIBRARY SOURCES FROM THE USER\'S OWN FILES', 'Use these excerpts when they help. Cite the number in square brackets, for example [1]. Do not invent a source.'];
    hits.forEach(function (h, i) {
      lines.push('[' + (i + 1) + '] ' + h.title + (h.page ? ' · page ' + h.page : '') + ':\n' + h.excerpt);
    });
    return {
      text: lines.join('\n\n'),
      sources: hits.map(function (h, i) { return { ref: i + 1, title: h.title, page: h.page }; })
    };
  }

  /* ---------- panel ---------- */
  function panel() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Local library'));
    sheet.appendChild(C.el('p', 'sd', 'PDFs, links and pasted text stay in this browser. Search works with no key. Only the excerpts you send go to the model.'));
    var body = C.el('div', 'lib-body');
    sheet.appendChild(body);

    var pdfInput = document.createElement('input');
    pdfInput.type = 'file';
    pdfInput.accept = 'application/pdf,.pdf';
    pdfInput.className = 'hide';
    sheet.appendChild(pdfInput);

    var linkInput = C.el('input');
    linkInput.type = 'url';
    linkInput.placeholder = 'Paste a link, then tap Add link';
    linkInput.className = 'lib-input';
    var textTitle = C.el('input');
    textTitle.type = 'text';
    textTitle.placeholder = 'Title for pasted text';
    textTitle.className = 'lib-input hide';
    var textBody = C.el('textarea');
    textBody.placeholder = 'Paste text to keep in the library';
    textBody.className = 'lib-text hide';

    var paintSeq = 0;
    async function paint() {
      var mine = ++paintSeq;
      var docs = [];
      try { docs = await all(); } catch (e) { body.textContent = ''; body.appendChild(C.el('p', 'lm-error', 'The library could not open in this browser.')); return; }
      // Two renders can overlap when a save emits and the button also repaints.
      if (mine !== paintSeq) return;
      body.textContent = '';

      var tools = C.el('div', 'lib-tools');
      var addPdfBtn = C.el('button', 'btn sm', 'Add PDF');
      addPdfBtn.type = 'button';
      addPdfBtn.onclick = function () { pdfInput.click(); };
      var addLinkBtn = C.el('button', 'btn sm', 'Add link');
      addLinkBtn.type = 'button';
      addLinkBtn.onclick = async function () {
        var url = linkInput.value.trim();
        if (!url) { C.toast('Paste a link first.'); return; }
        addLinkBtn.disabled = true;
        addLinkBtn.textContent = 'Reading…';
        try {
          await addLink(url);
          linkInput.value = '';
          C.toast('Link saved.');
        } catch (e) {
          C.toast('Could not read that page: ' + ((e && e.message) || 'blocked'));
        }
        addLinkBtn.disabled = false;
        addLinkBtn.textContent = 'Add link';
        paint();
      };
      var pasteBtn = C.el('button', 'btn ghost sm', 'Paste text');
      pasteBtn.type = 'button';
      pasteBtn.onclick = function () {
        textTitle.classList.toggle('hide');
        textBody.classList.toggle('hide');
        pasteBtn.textContent = textBody.classList.contains('hide') ? 'Paste text' : 'Save text';
        if (!textBody.classList.contains('hide')) textBody.focus();
        else if (textTitle.value || textBody.value) {
          addText(textTitle.value, textBody.value).then(function () {
            textTitle.value = ''; textBody.value = '';
            C.toast('Text saved.');
            paint();
          }).catch(function (e) { C.toast(e.message); });
        }
      };
      tools.appendChild(addPdfBtn);
      tools.appendChild(addLinkBtn);
      body.appendChild(tools);
      body.appendChild(linkInput);
      body.appendChild(textTitle);
      body.appendChild(textBody);
      body.appendChild(pasteBtn);

      pdfInput.onchange = async function () {
        var f = pdfInput.files && pdfInput.files[0];
        pdfInput.value = '';
        if (!f) return;
        var note = C.el('p', 'lm-note', 'Reading ' + f.name + '…');
        body.insertBefore(note, body.firstChild);
        try {
          var doc = await addPdf(f, function (i, n) { note.textContent = 'Reading ' + f.name + ' · page ' + i + ' of ' + n; });
          note.textContent = 'Saved ' + doc.title + ' · ' + doc.pages.length + ' pages.';
          C.toast('PDF saved to this browser.');
        } catch (e) {
          note.className = 'lm-error';
          note.textContent = (e && e.message) || 'Could not read that PDF.';
        }
        paint();
      };

      var count = C.el('p', 'lm-foot', docs.length ? docs.length + ' item' + (docs.length === 1 ? '' : 's') + ' · search is on for each message while the library has items.' : 'The library is empty.');
      body.appendChild(count);

      if (docs.length) {
        var q = C.el('input');
        q.type = 'search';
        q.placeholder = 'Search your library';
        q.className = 'lib-input';
        if (qState.query) q.value = qState.query;
        var results = C.el('div', 'lib-results');
        q.oninput = async function () {
          qState.query = q.value;
          results.textContent = '';
          if (!q.value.trim()) return;
          var hits = await search(q.value, 5);
          if (!hits.length) { results.appendChild(C.el('p', 'lm-note', 'No matches.')); return; }
          hits.forEach(function (h) {
            var item = C.el('div', 'lib-hit');
            item.appendChild(C.el('b', null, h.title + (h.page ? ' · page ' + h.page : '')));
            item.appendChild(C.el('p', 'lib-excerpt', h.excerpt.slice(0, 240) + '…'));
            results.appendChild(item);
          });
        };
        body.appendChild(q);
        body.appendChild(results);
        if (qState.query) q.oninput();
      }

      docs.forEach(function (d) {
        var row = C.el('div', 'lib-row');
        var txt = C.el('div', 'lib-txt');
        txt.appendChild(C.el('b', null, d.title));
        txt.appendChild(C.el('span', 'hx-sub', (d.kind || 'text').toUpperCase() + (d.pages ? ' · ' + d.pages.length + ' pages' : '') + ' · ' + (C.fmtBytes ? C.fmtBytes(d.chars || 0) : (d.chars || 0) + ' chars')));
        row.appendChild(txt);
        var del = C.el('button', 'btn ghost sm', 'Delete');
        del.type = 'button';
        del.onclick = function () {
          if (!window.confirm('Delete "' + d.title + '" from this browser?')) return;
          remove(d.id).then(paint);
        };
        row.appendChild(del);
        body.appendChild(row);
      });
    }

    var qState = { query: '' };
    paint();
    var off = onChange(paint);
    var acts = C.el('div', 'sact');
    var done = C.el('button', 'btn', 'Done');
    done.type = 'button';
    done.onclick = function () { off(); C.UI.closeSheet(); };
    acts.appendChild(done);
    sheet.appendChild(acts);
  }

  function onChange(fn) {
    listeners.push(fn);
    return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  }

  C.Library = {
    all: all,
    addPdf: addPdf,
    addLink: addLink,
    addText: addText,
    remove: remove,
    search: search,
    context: context,
    enabled: enabled,
    setEnabled: setEnabled,
    panel: panel,
    onChange: onChange
  };
})(window.C);
