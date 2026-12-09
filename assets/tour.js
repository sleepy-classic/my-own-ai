/* ============================================================
   classic / tour — the first-run tour (Stage 13, feature 38)
   Six short steps that point at the real buttons. Skip ends it,
   Finish ends it, and it never starts by itself again after that
   (tourDone). Settings and the palette can show it again.
   Works with a keyboard and reads well on a phone.
   ============================================================ */
(function (C) {
  'use strict';

  var KEY = 'tourDone';
  var STEPS = [
    {
      sel: '#in',
      title: 'Write here',
      text: 'Type what you want to build. Plain words are enough: a site, a game, a fix.'
    },
    {
      sel: '#send',
      title: 'Send it',
      text: 'This sends your message. Classic writes real files and runs them in the preview.'
    },
    {
      sel: '#modelChip',
      title: 'Pick the model',
      text: 'The model chip shows the engine in use. Tap it to change the model or add a key.'
    },
    {
      sel: '#palBtn',
      title: 'The command palette',
      text: 'Every screen and action is here. Try Ctrl K, or this button.'
    },
    {
      sel: '#threadsBtn',
      title: 'Your chats',
      text: 'Past chats are saved in this browser. Open them here.'
    },
    {
      sel: null,
      title: 'That is the tour',
      text: 'You can open it again from Settings → Show the first-run tour.'
    }
  ];

  var root = null, hole = null, card = null, titleEl = null, textEl = null, kicker = null, step = 0, onKey = null, onResize = null;

  function done() { return !!C.load(KEY, false); }
  function setDone() { C.save(KEY, true); }

  function reduced() {
    if (document.documentElement.getAttribute('data-motion') === 'reduced') return true;
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  function build() {
    if (root) return;
    root = C.el('div', 'tour');
    root.id = 'tour';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'tourTitle');
    hole = C.el('div', 'tour-hole');
    card = C.el('div', 'tour-card');
    kicker = C.el('span', 'tour-kicker mono', '');
    titleEl = C.el('h3', null, '');
    titleEl.id = 'tourTitle';
    textEl = C.el('p', 'tour-text', '');
    card.appendChild(kicker);
    card.appendChild(titleEl);
    card.appendChild(textEl);

    var acts = C.el('div', 'tour-acts');
    var skip = C.el('button', 'linky', 'Skip');
    skip.type = 'button';
    skip.id = 'tourSkip';
    skip.onclick = function () { finish('Tour skipped.'); };
    var back = C.el('button', 'btn ghost sm', 'Back');
    back.type = 'button';
    back.id = 'tourBack';
    back.onclick = function () { show(step - 1); };
    var next = C.el('button', 'btn sm', 'Next');
    next.type = 'button';
    next.id = 'tourNext';
    next.onclick = function () { show(step + 1); };
    acts.appendChild(skip);
    acts.appendChild(back);
    acts.appendChild(next);
    card.appendChild(acts);
    root.appendChild(hole);
    root.appendChild(card);
    document.body.appendChild(root);

    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); finish('Tour skipped.'); }
      else if (e.key === 'Tab') {
        var list = [skip, back, next].filter(function (b) { return !b.disabled; });
        var i = list.indexOf(document.activeElement);
        e.preventDefault();
        var n = e.shiftKey ? (i <= 0 ? list.length - 1 : i - 1) : (i >= list.length - 1 ? 0 : i + 1);
        list[n].focus();
      }
    });

    onResize = function () { if (root) place(); };
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', onResize, { passive: true, capture: true });
  }

  function target() {
    var s = STEPS[step].sel;
    return s ? document.querySelector(s) : null;
  }

  function place() {
    var t = target();
    var pad = 6;
    if (!t) {
      hole.style.display = 'none';
      card.classList.add('center');
      card.style.left = '';
      card.style.top = '';
      card.style.right = '';
      card.style.bottom = '';
      return;
    }
    var r = t.getBoundingClientRect();
    if (!r.width || !r.height) {
      hole.style.display = 'none';
      card.classList.add('center');
      return;
    }
    card.classList.remove('center');
    hole.style.display = 'block';
    hole.style.left = (r.left - pad) + 'px';
    hole.style.top = (r.top - pad) + 'px';
    hole.style.width = (r.width + pad * 2) + 'px';
    hole.style.height = (r.height + pad * 2) + 'px';

    var phone = window.innerWidth <= 760;
    if (phone) {
      card.style.left = '12px';
      card.style.right = '12px';
      card.style.width = 'auto';
      // Put the card on the other half of the screen from the target.
      if (r.top > window.innerHeight * 0.5) {
        card.style.top = '12px';
        card.style.bottom = 'auto';
      } else {
        card.style.bottom = '12px';
        card.style.top = 'auto';
      }
      return;
    }
    var cw = 330;
    var left = Math.min(window.innerWidth - cw - 16, Math.max(16, r.left + r.width / 2 - cw / 2));
    var below = r.bottom + 14;
    var cardH = card.offsetHeight || 190;
    var top = below + cardH > window.innerHeight - 16 ? Math.max(16, r.top - cardH - 14) : below;
    card.style.left = left + 'px';
    card.style.right = 'auto';
    card.style.width = cw + 'px';
    card.style.top = top + 'px';
    card.style.bottom = '';
  }

  function show(i) {
    if (i >= STEPS.length) { finish('Tour finished.'); return; }
    if (i < 0) i = 0;
    step = i;
    var s = STEPS[i];
    kicker.textContent = 'FIRST RUN · ' + (i + 1) + ' OF ' + STEPS.length;
    titleEl.textContent = s.title;
    textEl.textContent = s.text;
    var back = document.getElementById('tourBack');
    var next = document.getElementById('tourNext');
    if (back) back.style.visibility = i === 0 ? 'hidden' : 'visible';
    if (next) next.textContent = i === STEPS.length - 1 ? 'Finish' : 'Next';
    if (root) root.classList.remove('has-hole');
    if (s.sel) {
      var t = document.querySelector(s.sel);
      if (t && t.getBoundingClientRect().width) {
        if (root) root.classList.add('has-hole');
        try { t.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) { }
      }
    }
    if (!reduced()) root.classList.add('tour-move');
    place();
    requestAnimationFrame(place);
    var nextBtn = document.getElementById('tourNext');
    if (nextBtn) nextBtn.focus({ preventScroll: true });
  }

  function finish(message) {
    setDone();
    if (root) {
      root.remove();
      root = null;
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    }
    if (message) C.toast(message);
  }

  function start() {
    build();
    if (C.UI && C.UI.showView) C.UI.showView('chat');
    if (!reduced()) root.classList.add('tour-move');
    show(0);
  }

  var autoTimer = null, autoTries = 0;

  function blocked() {
    var modal = document.getElementById('modal');
    if (modal && !modal.classList.contains('hide')) return true;
    var pal = document.getElementById('pal');
    if (pal && !pal.classList.contains('hide')) return true;
    var onboard = document.getElementById('onboard');
    if (onboard && !onboard.classList.contains('hide')) return true;
    return false;
  }

  function autoStart() {
    if (root || done()) return;
    if (blocked()) {
      if (autoTries++ < 10) autoTimer = setTimeout(autoStart, 1200);
      return;
    }
    start();
  }

  function maybe() {
    if (root || done()) return false;
    clearTimeout(autoTimer);
    autoTries = 0;
    if (blocked()) {
      autoTimer = setTimeout(autoStart, 1200);
      return false;
    }
    start();
    return true;
  }

  C.Tour = { maybe: maybe, start: start, finish: finish, done: done, steps: STEPS };
})(window.C);
