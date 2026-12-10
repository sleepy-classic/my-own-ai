/* ============================================================
   classic / finish — offline, install, share, deep links, print,
   empty states, first run, help, feedback, retry and a11y.
   Static files only. No build step, no server.
   ============================================================ */
(function (C) {
  'use strict';

  var $ = C.$;
  var K = { intro: 'introDone', notes: 'feedbackNotes', share: 'sharedOnce' };

  /* ---------------- share target: a link or text from the phone ---------------- */
  function shareIntake() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return false; }
    var text = q.get('text') || '';
    var url = q.get('url') || '';
    var title = q.get('title') || '';
    if (!text && !url) return false;
    var body = [title, text, url].filter(Boolean).join('\n');
    try {
      var inp = $('#in');
      if (inp) {
        inp.value = body;
        inp.dispatchEvent(new Event('input'));
        if (C.Composer && C.Composer.setText) C.Composer.setText(body);
        C.toast('Shared into Classic. Send it when you are ready.');
      }
    } catch (e) { }
    return true;
  }

  /* ---------------- deep links: #chat=<id>, #screen=<name> ---------------- */
  var SCREENS = {
    space: function () { if (C.Space) C.Space.open(); },
    threads: function () { if (C.Shell) C.Shell.openThreads(); },
    help: function () { help(); },
    feedback: function () { feedback(); },
    reminders: function () { if (C.Reminders) C.Reminders.open(); },
    schedules: function () { if (C.Schedules) C.Schedules.open(); }
  };

  function deepLink() {
    var hash = String(location.hash || '').replace(/^#/, '');
    if (!hash) return false;
    var p = new URLSearchParams(hash);
    var id = p.get('chat');
    if (id) {
      setTimeout(function () {
        if (C.Shell && C.Shell.switchTo) C.Shell.switchTo(id);
      }, 400);
      return true;
    }
    var name = p.get('screen');
    if (name && SCREENS[name]) {
      setTimeout(SCREENS[name], 400);
      return true;
    }
    return false;
  }

  /* ---------------- print, or save as a PDF ---------------- */
  function printChat() {
    var thread = $('#thread');
    if (!thread || !thread.textContent.trim()) { C.toast('There is no chat to print yet.'); return; }
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Print or save as a PDF'));
    sheet.appendChild(C.el('p', 'sd', 'The print window opens with only this chat on the page. Choose "Save as PDF" there to keep a file.'));
    var acts = C.el('div', 'sact');
    var go = C.el('button', 'btn primary', 'Open the print window');
    go.type = 'button';
    go.onclick = function () { C.UI.closeSheet(); setTimeout(function () { window.print(); }, 120); };
    var back = C.el('button', 'btn ghost', 'Close');
    back.type = 'button';
    back.onclick = function () { C.UI.closeSheet(); };
    acts.appendChild(go); acts.appendChild(back);
    sheet.appendChild(acts);
  }

  /* ---------------- empty states ---------------- */
  function emptyState(host, title, sub, actionLabel, action) {
    if (!host) return null;
    var box = C.el('div', 'empty-state');
    box.appendChild(C.el('b', null, title));
    if (sub) box.appendChild(C.el('span', 'empty-sub', sub));
    if (actionLabel && action) {
      var b = C.el('button', 'btn ghost sm', actionLabel);
      b.type = 'button';
      b.onclick = action;
      box.appendChild(b);
    }
    host.appendChild(box);
    return box;
  }

  /* ---------------- first run ---------------- */
  var STEPS = [
    { k: 'ASK', t: 'Say what you want', d: 'Write one plain sentence. Classic answers with real text, or builds a page when you ask for one.' },
    { k: 'PICK', t: 'Pick a model', d: 'Tap the model name above the chat. A model on this device needs no key.' },
    { k: 'KEEP', t: 'Keep what you make', d: 'Chats stay in this browser. Pins, folders and saved prompts are in Personal space.' }
  ];

  function intro(force) {
    if (!force && C.load(K.intro, false)) return false;
    var wrap = C.el('div', 'intro');
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'A short look at Classic');
    var card = C.el('div', 'intro-card');
    var step = 0;
    var kicker = C.el('p', 'intro-kicker');
    var head = C.el('h3');
    var body = C.el('p', 'intro-body');
    var dots = C.el('div', 'intro-dots');
    card.appendChild(kicker); card.appendChild(head); card.appendChild(body); card.appendChild(dots);
    var acts = C.el('div', 'intro-acts');
    var next = C.el('button', 'btn primary', 'Next');
    next.type = 'button';
    var skip = C.el('button', 'btn ghost', 'Skip');
    skip.type = 'button';
    acts.appendChild(next); acts.appendChild(skip);
    card.appendChild(acts);
    wrap.appendChild(card);

    function paint() {
      var s = STEPS[step];
      kicker.textContent = s.k + ' · ' + (step + 1) + ' OF ' + STEPS.length;
      head.textContent = s.t;
      body.textContent = s.d;
      dots.textContent = '';
      STEPS.forEach(function (_, i) {
        var d = C.el('span', 'intro-dot' + (i === step ? ' on' : ''));
        dots.appendChild(d);
      });
      next.textContent = step === STEPS.length - 1 ? 'Start' : 'Next';
    }
    function close() {
      C.save(K.intro, true);
      wrap.classList.add('intro-out');
      setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 180);
      document.removeEventListener('keydown', key);
    }
    function key(e) { if (e.key === 'Escape') close(); }
    next.onclick = function () {
      if (step < STEPS.length - 1) { step++; paint(); return; }
      close();
    };
    skip.onclick = close;
    // A tap on the dark part closes it too, so it can never trap a finger.
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    document.addEventListener('keydown', key);
    paint();
    document.body.appendChild(wrap);
    setTimeout(function () { try { next.focus(); } catch (e) { } }, 60);
    return true;
  }

  /* ---------------- help ---------------- */
  function help() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'What Classic can do'));
    sheet.appendChild(C.el('p', 'sd', 'Short list, plain words. Tap a line to try it when it has a next step.'));
    var list = C.el('div', 'help-list');
    var rows = [
      ['Ask in your own words', 'Write one sentence. You get an answer, or files when you ask for a page or a game.'],
      ['Pick a model', 'A key for a provider goes in Settings. A model on this device needs no key.'],
      ['Keep a chat', 'Chats save in this browser. Pins, folders and search are in the side list.'],
      ['Save a prompt', 'Personal space holds prompts with tags, and templates with {{fields}}.'],
      ['Set a reminder', 'Write "remind me in a week to call Sam". It shows when the app is open.'],
      ['Schedule a call', 'A schedule runs on the server with the tab closed. One-off notes stay as reminders.'],
      ['Tools on a reply', 'Summarise, translate, change the tone, make cards, make a quiz, read a link or a PDF.'],
      ['Two models at once', 'Answer tools → Two models runs one prompt on both and shows the time each took.'],
      ['Look and feel', 'Themes, text size, density, motion and a data saver live in Personal space → Look.'],
      ['Offline', 'The app shell and the offline page are saved. Saved chats show when there is no network.'],
      ['Print a chat', 'Chat options → Print or save as a PDF opens the print window with only that chat.'],
      ['Share a link in', 'On Android, share a link to Classic and it lands in the message box.'],
      ['Shortcuts', 'Press ? on a keyboard for the list.'],
      ['Feedback', 'A note stays on this device. Nothing is sent anywhere.']
    ];
    rows.forEach(function (r) {
      var box = C.el('div', 'help-row');
      box.appendChild(C.el('b', null, r[0]));
      box.appendChild(C.el('span', null, r[1]));
      list.appendChild(box);
    });
    sheet.appendChild(list);
    var acts = C.el('div', 'sact');
    var space = C.el('button', 'btn', 'Open Personal space');
    space.type = 'button';
    space.onclick = function () { C.UI.closeSheet(); if (C.Space) C.Space.open(); };
    var note = C.el('button', 'btn ghost', 'Send feedback');
    note.type = 'button';
    note.onclick = function () { C.UI.closeSheet(); feedback(); };
    acts.appendChild(space); acts.appendChild(note);
    sheet.appendChild(acts);
  }

  /* ---------------- feedback: local only ---------------- */
  function feedback() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Feedback'));
    sheet.appendChild(C.el('p', 'sd', 'Write what worked or what did not. Copy it, or keep it on this device. There is no server to send it to.'));
    var box = C.el('textarea', 'sp-input');
    box.rows = 5;
    box.placeholder = 'What should change?';
    sheet.appendChild(box);
    var acts = C.el('div', 'sact');
    var copy = C.el('button', 'btn', 'Copy my note');
    copy.type = 'button';
    copy.onclick = function () {
      if (!box.value.trim()) { C.toast('Write the note first.'); return; }
      C.copy(box.value);
      C.toast('Copied');
    };
    var keep = C.el('button', 'btn ghost', 'Keep it here');
    keep.type = 'button';
    keep.onclick = function () {
      if (!box.value.trim()) { C.toast('Write the note first.'); return; }
      var all = C.load(K.notes, []);
      if (!Array.isArray(all)) all = [];
      all.unshift({ at: Date.now(), text: box.value.trim() });
      C.save(K.notes, all.slice(0, 50));
      C.toast('Kept on this device');
      C.UI.closeSheet();
    };
    acts.appendChild(copy); acts.appendChild(keep);
    sheet.appendChild(acts);
    var kept = C.load(K.notes, []);
    if (Array.isArray(kept) && kept.length) {
      sheet.appendChild(C.el('div', 'sectlabel mono', 'KEPT ON THIS DEVICE'));
      kept.slice(0, 5).forEach(function (n) {
        var row = C.el('div', 'sp-item');
        var main = C.el('div', 'sp-item-main');
        main.appendChild(C.el('b', null, n.text.slice(0, 80)));
        main.appendChild(C.el('span', 'sp-sub', new Date(n.at).toLocaleDateString()));
        row.appendChild(main);
        sheet.appendChild(row);
      });
    }
  }

  /* ---------------- retry on a failed network call ---------------- */
  function retryBar(message, fn) {
    var bar = C.el('div', 'retry-bar');
    bar.setAttribute('role', 'status');
    bar.appendChild(C.el('span', 'retry-text', message || 'The network call did not finish.'));
    var b = C.el('button', 'btn ghost sm', 'Try again');
    b.type = 'button';
    b.onclick = function () {
      bar.remove();
      if (fn) fn();
    };
    bar.appendChild(b);
    var host = $('.composer-wrap') || document.body;
    host.appendChild(bar);
    return bar;
  }

  /* ---------------- accessibility pass ---------------- */
  function a11y() {
    var fixed = 0;
    Array.prototype.forEach.call(document.querySelectorAll('button, [role="button"]'), function (b) {
      var label = (b.getAttribute('aria-label') || '').trim();
      var title = (b.getAttribute('title') || '').trim();
      if (!label && title) { b.setAttribute('aria-label', title); label = title; fixed++; }
      var name = label || title;
      if (!name) {
        var txt = (b.textContent || '').trim();
        var ic = b.querySelector('[data-ic]');
        if (!txt && ic) name = 'Button ' + String(ic.getAttribute('data-ic') || '').replace(/-/g, ' ');
        if (!txt && !ic) name = 'Button';
        if (!txt) { b.setAttribute('aria-label', name); fixed++; }
      }
      if (!b.getAttribute('type')) b.setAttribute('type', 'button');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.ic'), function (s) {
      if (!s.hasAttribute('aria-hidden')) s.setAttribute('aria-hidden', 'true');
    });
    return fixed;
  }

  /* ---------------- performance numbers, from this browser ---------------- */
  function perf() {
    var out = { files: 0, transfer: 0, decoded: 0, heaviest: null, firstPaint: null, domReady: null, load: null };
    try {
      (performance.getEntriesByType('resource') || []).forEach(function (r) {
        var size = Number(r.transferSize) || Number(r.encodedBodySize) || 0;
        out.files++;
        out.transfer += size;
        out.decoded += Number(r.decodedBodySize) || size;
        if (!out.heaviest || size > out.heaviest.size) out.heaviest = { name: String(r.name).split('/').pop(), size: size };
      });
      var paint = (performance.getEntriesByType('paint') || []).filter(function (p) { return p.name === 'first-contentful-paint'; })[0];
      if (paint) out.firstPaint = Math.round(paint.startTime);
      var nav = performance.timing;
      if (nav) {
        out.domReady = nav.domContentLoadedEventEnd ? nav.domContentLoadedEventEnd - nav.navigationStart : null;
        out.load = nav.loadEventEnd ? nav.loadEventEnd - nav.navigationStart : null;
      }
    } catch (e) { }
    return out;
  }

  function kb(n) { return (Number(n || 0) / 1024).toFixed(1) + ' KB'; }

  function perfSheet() {
    var p = perf();
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Speed on this device'));
    sheet.appendChild(C.el('p', 'sd', 'Read from this browser now. Numbers differ by network and phone.'));
    var list = C.el('div', 'help-list');
    [
      ['First paint', p.firstPaint == null ? 'not reported' : p.firstPaint + ' ms'],
      ['Page ready', p.domReady == null ? 'not reported' : p.domReady + ' ms'],
      ['Files loaded', String(p.files)],
      ['Data moved', kb(p.transfer)],
      ['Heaviest file', p.heaviest ? p.heaviest.name + ' · ' + kb(p.heaviest.size) : 'not reported']
    ].forEach(function (r) {
      var box = C.el('div', 'help-row');
      box.appendChild(C.el('b', null, r[0]));
      box.appendChild(C.el('span', null, r[1]));
      list.appendChild(box);
    });
    sheet.appendChild(list);
  }

  /* ---------------- start ---------------- */
  function start() {
    try { a11y(); } catch (e) { }
    try { shareIntake(); } catch (e) { }
    try { deepLink(); } catch (e) { }
    window.addEventListener('hashchange', function () { deepLink(); });
    if (!C.load(K.intro, false)) {
      setTimeout(function () {
        var threads = C.load('threads', []);
        if (!Array.isArray(threads) || !threads.length) intro(false);
      }, 1500);
    }
  }

  C.Finish = {
    start: start,
    help: help,
    feedback: feedback,
    intro: intro,
    printChat: printChat,
    emptyState: emptyState,
    retryBar: retryBar,
    a11y: a11y,
    perf: perf,
    perfSheet: perfSheet,
    shareIntake: shareIntake,
    deepLink: deepLink
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window.C);
