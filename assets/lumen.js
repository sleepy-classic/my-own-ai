/* ============================================================
   classic / lumen — the motion and menu layer for design system v2
   Reveals, dock lens, magnetic actions, scroll state, lite mode.
   Every effect has a reduced-motion path and a cheap off switch.
   ============================================================ */
(function (C) {
  'use strict';

  var root = document.documentElement;
  var LITE_KEY = 'fxLite';
  var lite = false;
  var reduced = false;
  var observers = [];
  var menuReturn = null;

  function $ (sel, scope) { return (scope || document).querySelector(sel); }
  function $$ (sel, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(sel)); }
  function save (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function load (k, fallback) {
    try { var v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
  }

  function motionReduced () {
    if (C.Motion && C.Motion.reduced) return C.Motion.reduced();
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function applyLite (on, persist) {
    lite = !!on;
    if (lite) root.setAttribute('data-fx', 'lite');
    else root.removeAttribute('data-fx');
    if (persist) save(LITE_KEY, lite);
    paintFxLabel();
  }

  function paintFxLabel () {
    var b = $('#fxToggle');
    if (b) b.textContent = 'Motion: ' + (lite ? 'lite' : 'full');
    var d = $('#fxToggleDock');
    if (d) d.setAttribute('aria-pressed', lite ? 'true' : 'false');
  }

  /* ---------- scroll reveals, blur to clear ---------- */
  function reveal (scope) {
    var nodes = $$('[data-reveal]', scope || document);
    if (!nodes.length) return;
    if (lite || reduced || !('IntersectionObserver' in window)) {
      nodes.forEach(function (n) { n.classList.add('is-in'); });
      return;
    }
    nodes.forEach(function (n) { if (n.dataset.revealBound === '1') return; n.dataset.revealBound = '1'; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var n = entry.target;
        var stagger = parseFloat(n.dataset.revealDelay || '0');
        if (stagger) n.style.transitionDelay = stagger + 'ms';
        n.classList.add('is-in');
        io.unobserve(n);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    nodes.forEach(function (n) { if (!n.classList.contains('is-in')) io.observe(n); });
    observers.push(io);
  }

  function resetReveals (scope) {
    $$('[data-reveal]', scope || document).forEach(function (n) { n.classList.remove('is-in'); });
  }

  /* ---------- dock lens ---------- */
  function moveLens () {
    var dock = $('#dock');
    var lens = $('#dockLens');
    if (!dock || !lens) return;
    var active = $('.dockbtn.on', dock);
    if (!active) { lens.style.opacity = '0'; return; }
    var rect = active.getBoundingClientRect();
    var base = dock.getBoundingClientRect();
    lens.style.width = Math.round(rect.width) + 'px';
    lens.style.transform = 'translateX(' + Math.round(rect.left - base.left - 6) + 'px)';
    lens.style.opacity = '1';
  }

  function syncDock () {
    var dock = $('#dock');
    if (!dock) return;
    var btns = $$('.dockbtn[data-view]', dock);
    var onView = null;
    ['menu', 'chat', 'build', 'workflows', 'projects', 'shortcuts', 'conn', 'mem', 'guide', 'settings'].forEach(function (v) {
      var el = $('#v-' + v);
      if (el && !el.classList.contains('hide')) onView = v;
    });
    /* secondary screens stay inside the dock: More carries them */
    var primary = ['menu', 'chat', 'build', 'workflows'];
    var more = $('#moreBtn');
    btns.forEach(function (b) {
      var match = b.dataset.view === onView;
      b.classList.toggle('on', match);
      if (match) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (more) more.classList.toggle('on', !!onView && primary.indexOf(onView) < 0);
    moveLens();
  }

  /* ---------- magnetic actions (fine pointers only) ---------- */
  function magnets () {
    if (lite || reduced) return;
    if (!window.matchMedia || !window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    $$('.magnet').forEach(function (el) {
      if (el.dataset.magnetBound === '1') return;
      el.dataset.magnetBound = '1';
      var raf = 0, tx = 0, ty = 0;
      function paint () {
        raf = 0;
        el.style.transform = tx || ty ? 'translate3d(' + tx + 'px,' + ty + 'px,0)' : '';
      }
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        tx = Math.max(-6, Math.min(6, (e.clientX - (r.left + r.width / 2)) * 0.12));
        ty = Math.max(-5, Math.min(5, (e.clientY - (r.top + r.height / 2)) * 0.16));
        if (!raf) raf = requestAnimationFrame(paint);
      });
      el.addEventListener('pointerleave', function () {
        tx = 0; ty = 0;
        if (!raf) raf = requestAnimationFrame(paint);
      });
    });
  }

  /* ---------- bar scroll state + progress ---------- */
  var progress = null;
  function ensureProgress () {
    if (progress) return progress;
    var bar = $('#appBar');
    if (!bar) return null;
    progress = document.createElement('span');
    progress.className = 'bar-progress';
    progress.setAttribute('aria-hidden', 'true');
    bar.appendChild(progress);
    return progress;
  }

  function scrollerOf (node) {
    while (node && node !== document.body) {
      if (node.scrollHeight > node.clientHeight + 8 && node.scrollTop > 0) return node;
      if (node.classList && (node.classList.contains('menu-scroll') || node.classList.contains('thread') ||
        node.classList.contains('settings-scroll') || node.classList.contains('studio-scroll') ||
        node.classList.contains('scroll') || node.classList.contains('buildgrid'))) {
        return node.scrollHeight > node.clientHeight + 8 ? node : null;
      }
      node = node.parentNode;
    }
    return null;
  }

  var scrollRaf = 0;
  function onScroll (e) {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(function () {
      scrollRaf = 0;
      var t = e && e.target;
      var depth = 0, ratio = 0;
      if (t && t.scrollTop !== undefined) {
        depth = t.scrollTop || 0;
        var max = Math.max(1, (t.scrollHeight || 0) - (t.clientHeight || 0));
        ratio = Math.min(1, depth / max);
      } else {
        depth = window.scrollY || 0;
      }
      document.body.classList.toggle('is-scrolled', depth > 8);
      var p = ensureProgress();
      if (p) p.style.transform = 'scaleX(' + Math.max(0, ratio).toFixed(3) + ')';
      if (depth > 8) p && p.classList.add('on'); else p && p.classList.remove('on');
    });
  }

  /* ---------- Home Screen hint (iPhone Safari only, once) ---------- */
  function homeScreenHint () {
    var hint = document.getElementById('homeHint');
    if (!hint) return;
    var ua = navigator.userAgent || '';
    var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var standalone = !!navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    if (!ios || standalone) { hint.remove(); return; }
    if (load('a2hsDismissed', null) === 1) { hint.remove(); return; }
    hint.classList.remove('hide');
  }

  /* ---------- menu sheet ---------- */
  var menu = null;
  function menuEls () {
    return {
      modal: $('#menuSheet'),
      panel: $('#menuSheet .menu-panel'),
      button: $('#moreBtn')
    };
  }

  function openMenu (trigger) {
    var m = menuEls();
    if (!m.modal) return;
    menuReturn = trigger || m.button || document.activeElement;
    m.modal.classList.remove('hide');
    if (m.button) m.button.setAttribute('aria-expanded', 'true');
    document.body.classList.add('menu-open');
    var first = $('#menuClose', m.modal);
    (first || m.modal).focus({ preventScroll: true });
    if (C.Haptics) { try { C.Haptics.tap && C.Haptics.tap(); } catch (e) {} }
  }

  function closeMenu () {
    var m = menuEls();
    if (!m.modal || m.modal.classList.contains('hide')) return;
    m.modal.classList.add('hide');
    if (m.button) m.button.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open');
    if (menuReturn && menuReturn.focus) { try { menuReturn.focus({ preventScroll: true }); } catch (e) { menuReturn.focus(); } }
    menuReturn = null;
  }

  function trap (event) {
    if (event.key !== 'Tab') return;
    var m = menuEls();
    if (!m.modal || m.modal.classList.contains('hide')) return;
    var items = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', m.modal)
      .filter(function (n) { return n.offsetParent !== null && !n.disabled; });
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  var OPEN = {
    arena: function () { return C.Arena && C.Arena.open(); },
    schedules: function () { return C.Schedules && C.Schedules.open(); },
    reminders: function () { return C.Reminders && C.Reminders.open(); },
    rooms: function () { return C.Rooms && C.Rooms.open(); },
    skills: function () { return C.Skills && C.Skills.open(); },
    recap: function () { return C.Recap && C.Recap.open(); },
    library: function () { return C.Library && C.Library.panel(); },
    templates: function () { return C.Templates && C.Templates.open(); },
    charts: function () { return C.Charts && C.Charts.open(); },
    demo: function () { return C.Demo && C.Demo.open(); },
    trust: function () { return C.Trust && C.Trust.open && C.Trust.open(); }
  };

  function goView (name) {
    closeMenu();
    if (!name) return;
    if (name === 'settings' && C.Settings) C.Settings.open('general');
    else C.UI.showView(name);
    window.setTimeout(function () { afterView(); }, 60);
  }

  function afterView () {
    syncDock();
    homeScreenHint();
    var host = document.activeElement && document.activeElement.closest ? document.activeElement.closest('.menu-scroll, .thread, .scroll, .studio-scroll, .settings-scroll') : null;
    if (host) host.scrollTop = 0;
    var scrollers = $$('.menu-scroll, .thread');
    var visible = scrollers.filter(function (n) { return n.offsetParent !== null; })[0];
    if (visible) visible.scrollTop = 0;
    reveal();
    magnets();
    paintFxLabel();
  }

  /* ---------- view transitions stay interruptible ---------- */
  function wrapShowView () {
    if (!C.UI || !C.UI.showView || C.UI.showView._lumen) return;
    var original = C.UI.showView;
    var wrapped = function (name) {
      var out = original.apply(this, arguments);
      window.requestAnimationFrame(function () { afterView(); });
      return out;
    };
    wrapped._lumen = true;
    C.UI.showView = wrapped;
  }

  /* ---------- frame budget: the quiet off switch ---------- */
  function measure () {
    if (load(LITE_KEY, null) === true) { applyLite(true, false); return; }
    if (reduced) return;
    var frames = 0, total = 0, last = 0, slow = 0;
    function tick (t) {
      if (last) {
        var d = t - last;
        if (d > 0 && d < 260) { total += d; frames++; if (d > 24) slow++; }
      }
      last = t;
      if (frames < 80) { requestAnimationFrame(tick); return; }
      var avg = total / Math.max(1, frames);
      if (avg > 22 && slow > frames * 0.35) applyLite(true, true);
    }
    window.requestAnimationFrame(tick);
  }

  /* ---------- boot ---------- */
  function boot () {
    root.classList.add('fx-ready');
    applyLite(load(LITE_KEY, false) === true, false);
    reduced = motionReduced();
    if (reduced) applyLite(false, false);
    root.setAttribute('data-motion', reduced ? 'reduced' : 'full');

    $$('[data-ic]').forEach(function (n) { if (C.paintIcons) C.paintIcons(n.parentNode || document); });

    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', function () { moveLens(); syncDock(); }, { passive: true });
    if (C.Motion && C.Motion.apply) {
      var baseApply = C.Motion.apply;
      C.Motion.apply = function () { baseApply(); reduced = motionReduced(); syncDock(); };
    }

    var more = $('#moreBtn');
    if (more) more.addEventListener('click', function () { openMenu(more); });
    var close = $('#menuClose');
    if (close) close.addEventListener('click', closeMenu);
    var sheet = $('#menuSheet');
    if (sheet) {
      sheet.addEventListener('click', function (e) { if (e.target === sheet) closeMenu(); });
      sheet.addEventListener('keydown', trap);
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeMenu(); }
    });

    $$('#menuSheet [data-view]').forEach(function (b) {
      b.addEventListener('click', function () { goView(b.dataset.view); });
    });
    $$('#menuSheet [data-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        var fn = OPEN[b.dataset.open];
        closeMenu();
        if (!fn || !fn()) C.toast && C.toast('That tool is not available right now.');
        window.setTimeout(afterView, 80);
      });
    });

    var dock = $('#dock');
    if (dock) {
      dock.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var items = $$('.dockbtn', dock);
        var i = items.indexOf(document.activeElement);
        if (i < 0) return;
        e.preventDefault();
        var next = items[(i + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length];
        next.focus();
      });
      dock.addEventListener('click', function () { window.setTimeout(function () { syncDock(); moveLens(); }, 40); });
    }

    var fx = document.getElementById('fxToggle');
    document.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('#fxToggle, #fxToggleDock');
      if (!btn) return;
      applyLite(!lite, true);
      C.toast && C.toast(lite ? 'Lite motion on, for slower devices' : 'Full motion on');
      reveal();
    });

    syncDock();
    moveLens();
    reveal();
    magnets();
    paintFxLabel();
    homeScreenHint();
    window.requestAnimationFrame(function () { measure(); });
  }

  C.Lumen = {
    boot: boot,
    reveal: function (scope) { reveal(scope); },
    reset: function (scope) { resetReveals(scope); },
    refresh: function () {
      syncDock(); moveLens(); reveal(); magnets(); paintFxLabel();
      /* the scroll line belongs to the view being scrolled, never to the next one */
      if (progress) { progress.style.transform = 'scaleX(0)'; progress.classList.remove('on'); }
    },
    lite: function () { return lite; },
    setLite: function (on) { applyLite(on, true); reveal(); },
    openMenu: openMenu,
    closeMenu: closeMenu
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.C);
