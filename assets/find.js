/* ============================================================
   classic / find — find a word in the open chat
   A small glass bar under the top bar. It hides the messages
   that do not match, counts the matches and steps through them.
   Escape or the close button returns to the last place.
   ============================================================ */
(function (C) {
  'use strict';

  var bar = null, field = null, count = null;
  var hits = [], index = 0, savedTop = 0, savedPage = 0, open = false;

  function messages() {
    return C.$$('#thread .msg');
  }

  function matches(list, query) {
    var needle = String(query || '').trim().toLowerCase();
    if (!needle) return [];
    return (list || []).filter(function (m) {
      return String((m && m.textContent) || '').toLowerCase().indexOf(needle) >= 0;
    });
  }

  function stepIndex(current, total, delta) {
    if (!total) return 0;
    return ((current + delta) % total + total) % total;
  }

  function countText(current, total) {
    if (!total) return '0 of 0';
    return (current + 1) + ' of ' + total;
  }

  function paint() {
    var all = messages();
    var query = field ? field.value : '';
    var found = matches(all, query);
    all.forEach(function (m) { m.classList.remove('find-hit'); });
    if (!String(query).trim()) {
      all.forEach(function (m) { m.classList.remove('find-hide'); });
      hits = [];
      index = 0;
      if (count) count.textContent = '';
      return;
    }
    all.forEach(function (m) { m.classList.toggle('find-hide', found.indexOf(m) < 0); });
    hits = found;
    if (index >= hits.length) index = Math.max(0, hits.length - 1);
    if (count) count.textContent = countText(index, hits.length);
    if (hits[index]) {
      hits[index].classList.add('find-hit');
      try { hits[index].scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* older engines */ }
    }
  }

  function step(delta) {
    if (!hits.length) return;
    index = stepIndex(index, hits.length, delta);
    paint();
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }

  function close() {
    if (!open) return;
    open = false;
    document.removeEventListener('keydown', onKey);
    messages().forEach(function (m) { m.classList.remove('find-hide', 'find-hit'); });
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
    bar = null; field = null; count = null;
    hits = []; index = 0;
    var thread = document.getElementById('thread');
    if (thread) thread.scrollTop = savedTop;
    try { window.scrollTo(0, savedPage); } catch (e) { /* older engines */ }
  }

  function openBar() {
    if (open) {
      if (field) { field.focus(); field.select(); }
      return;
    }
    var host = document.getElementById('v-chat');
    if (!host) return;
    var thread = document.getElementById('thread');
    savedTop = thread ? thread.scrollTop : 0;
    savedPage = window.scrollY || 0;

    bar = C.el('div', 'find-bar');
    bar.setAttribute('role', 'search');
    bar.setAttribute('aria-label', 'Find in this chat');
    field = C.el('input', 'find-input');
    field.type = 'search';
    field.placeholder = 'Find in this chat';
    field.setAttribute('aria-label', 'Find in this chat');
    field.autocomplete = 'off';
    count = C.el('span', 'find-count mono');
    count.setAttribute('aria-live', 'polite');
    bar.appendChild(field);
    bar.appendChild(count);

    function arrow(icon, label, delta) {
      var b = C.el('button', 'find-btn');
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.innerHTML = C.iconHTML(icon);
      b.onclick = function () { step(delta); };
      return b;
    }
    bar.appendChild(arrow('up', 'Previous match', -1));
    bar.appendChild(arrow('down', 'Next match', 1));

    var shut = C.el('button', 'find-btn');
    shut.type = 'button';
    shut.setAttribute('aria-label', 'Close find');
    shut.innerHTML = C.iconHTML('x');
    shut.onclick = close;
    bar.appendChild(shut);

    field.oninput = function () { index = 0; paint(); };
    field.onkeydown = function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        step(e.shiftKey ? -1 : 1);
      }
    };

    host.insertBefore(bar, host.firstChild);
    open = true;
    document.addEventListener('keydown', onKey);
    setTimeout(function () { if (field) field.focus(); }, 30);
  }

  C.Find = {
    open: openBar,
    close: close,
    matches: matches,
    stepIndex: stepIndex,
    countText: countText,
    isOpen: function () { return open; }
  };
})(window.C);
