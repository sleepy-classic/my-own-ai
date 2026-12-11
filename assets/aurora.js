/* ============================================================
   classic / aurora — the live background
   One canvas behind every view. Slow graphite light with one
   accent bloom that moves with the screen: soft drifting blobs,
   thin flowing lines and a grain layer.
   Cheap on a phone: the light itself is painted about once a
   second, and the scroll and touch parallax is a compositor
   transform, so no frame repaints the canvas. The loop stops for
   a hidden tab, an open sheet and reduced motion (the still CSS
   gradient in .ambient stays).
   ============================================================ */
(function (C) {
  'use strict';
  if (!C) return;

  var FRAME_MS = 1000 / 30;   /* the transform may move 30 times a second */
  var SCENE_MS = 1000;        /* the slow light itself changes once a second */
  var MAX_DPR = 1.5;          /* resolution ceiling, in device pixels */
  var MAX_PIXELS = 1200000;   /* the phone never paints more than this */
  var SOFT = 0.45;            /* the soft light needs no more than this */
  var PAD = 64;               /* room for the parallax around the screen */

  var canvas = null, ctx = null;
  var W = 360, H = 640, dpr = 1;
  var raf = 0, last = 0, running = false, sceneAt = 0;
  var lastX = null, lastY = null;
  var view = 'menu';
  var parallax = 0;
  var px = 0.5, py = 0.5, tx = 0.5, ty = 0.5;
  var glow = { x: 0.82, y: 0.14 };
  var baseGrad = null, baseKey = '';
  var colors = {
    ink0: [5, 7, 11], ink1: [8, 11, 17],
    accent: [95, 244, 207], iris: [138, 123, 255],
    light: false
  };

  /* The one accent bloom moves to a different place on each view. */
  var VIEWS = {
    menu: [0.82, 0.14], chat: [0.18, 0.70], build: [0.84, 0.46],
    workflows: [0.78, 0.26], projects: [0.22, 0.32], shortcuts: [0.5, 0.20],
    conn: [0.24, 0.52], mem: [0.62, 0.24], guide: [0.72, 0.38],
    settings: [0.20, 0.20]
  };

  /* ---------- small colour helpers ---------- */
  function parseColor(value, fallback) {
    var s = String(value || '').trim();
    if (s.charAt(0) === '#') {
      if (s.length === 4) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
      return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
    }
    var m = s.match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : fallback;
  }
  function rgb(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function mix(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  }

  function readColors() {
    var root = document.documentElement;
    if (!root) return;
    var cs = window.getComputedStyle(root);
    var theme = root.getAttribute('data-theme') || 'graphite';
    colors = {
      ink0: parseColor(cs.getPropertyValue('--ink-0'), [5, 7, 11]),
      ink1: parseColor(cs.getPropertyValue('--ink-1'), [8, 11, 17]),
      accent: parseColor(cs.getPropertyValue('--accent'), [95, 244, 207]),
      iris: parseColor(cs.getPropertyValue('--iris'), [138, 123, 255]),
      light: theme === 'pearl'
    };
  }

  function liteMode() {
    return document.documentElement.getAttribute('data-fx') === 'lite';
  }

  /* ---------- preference and pause rules ---------- */
  function motionReduced() {
    if (C.Motion && C.Motion.reduced) return C.Motion.reduced();
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function preferenceOff() {
    var root = document.documentElement;
    return motionReduced() ||
      root.classList.contains('reduce-motion') ||
      root.getAttribute('data-saver') === '1' ||
      root.classList.contains('data-saver');
  }
  function sheetOpen() {
    try {
      return !!document.querySelector(
        '.modal:not(.hide), .menu-modal:not(.hide), .bg-modal, ' +
        '.auth-gate:not(.hide), .onboard:not(.hide)'
      );
    } catch (e) { return false; }
  }

  /* ---------- size: never more than 1.5 device pixels ---------- */
  function resize() {
    if (!canvas) return;
    var w = Math.max(300, document.documentElement.clientWidth || window.innerWidth || 360);
    var h = Math.max(320, window.innerHeight || 640);
    var ratio = Math.min(window.devicePixelRatio || 1, MAX_DPR) * SOFT;
    if (w * h * ratio * ratio > MAX_PIXELS) ratio = Math.sqrt(MAX_PIXELS / (w * h));
    dpr = ratio; W = w; H = h;
    canvas.width = Math.round((w + PAD * 2) * dpr);
    canvas.height = Math.round((h + PAD * 2) * dpr);
    canvas.style.left = -PAD + 'px';
    canvas.style.top = -PAD + 'px';
    canvas.style.width = (w + PAD * 2) + 'px';
    canvas.style.height = (h + PAD * 2) + 'px';
    baseGrad = null;
    sceneAt = 0;
    lastX = lastY = null;
    if (!running) draw(performance.now() / 1000);
  }

  /* ---------- the slow light ---------- */
  function blob(cx, cy, r, colour, alpha) {
    if (r <= 0) return;
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, rgba(colour, alpha));
    g.addColorStop(0.45, rgba(colour, alpha * 0.42));
    g.addColorStop(1, rgba(colour, 0));
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  function renderScene(t) {
    if (!ctx) return;
    var w = W, h = H;
    var light = colors.light;
    var target = VIEWS[view] || VIEWS.menu;
    glow.x += (target[0] - glow.x) * 0.2;
    glow.y += (target[1] - glow.y) * 0.2;

    ctx.setTransform(dpr, 0, 0, dpr, PAD * dpr, PAD * dpr);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    var key = w + 'x' + h + ':' + light + ':' + colors.accent.join(',') + ':' + colors.iris.join(',');
    if (!baseGrad || baseKey !== key) {
      baseGrad = ctx.createLinearGradient(0, 0, w * 0.18, h);
      baseGrad.addColorStop(0, rgb(mix(colors.ink0, colors.iris, light ? 0.035 : 0.13)));
      baseGrad.addColorStop(0.52, rgb(colors.ink0));
      baseGrad.addColorStop(1, rgb(mix(colors.ink0, colors.accent, light ? 0.045 : 0.10)));
      baseKey = key;
    }
    ctx.fillStyle = baseGrad;
    ctx.fillRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2);

    var m = Math.max(w, h);
    ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
    blob(glow.x * w, glow.y * h, m * 0.64, colors.accent, light ? 0.15 : 0.27);
    blob(
      w * (0.18 + Math.sin(t * 0.045) * 0.05),
      h * (0.78 + Math.cos(t * 0.038) * 0.05),
      m * 0.50, colors.iris, light ? 0.13 : 0.19
    );
    blob(
      w * (0.72 + Math.cos(t * 0.032) * 0.06),
      h * (0.46 + Math.sin(t * 0.050) * 0.06),
      m * 0.42, colors.accent, light ? 0.08 : 0.13
    );

    /* thin flowing lines */
    ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
    ctx.strokeStyle = rgba(colors.accent, light ? 0.10 : 0.085);
    ctx.lineWidth = 1.2;
    for (var i = 0; i < 3; i++) {
      var y = h * (0.22 + i * 0.27) + Math.sin(t * 0.05 + i * 1.7) * h * 0.035;
      var step = w / 3;
      ctx.beginPath();
      ctx.moveTo(-10, y);
      for (var s = 1; s <= 3; s++) {
        var x1 = -10 + step * (s - 0.66), y1 = y + Math.sin(t * 0.045 + i + s) * h * 0.028;
        var x2 = -10 + step * (s - 0.33), y2 = y + Math.cos(t * 0.050 + i + s) * h * 0.030;
        ctx.bezierCurveTo(x1, y1, x2, y2, -10 + step * s, y);
      }
      ctx.stroke();
    }
    sceneAt = t;
  }

  /* ---------- one frame: move the light, repaint it rarely ---------- */
  function draw(seconds) {
    if (!ctx) return;
    var t = seconds || 0;
    var lite = liteMode();
    var ease = lite ? 0 : 1;

    px += (tx - px) * 0.05;
    py += (ty - py) * 0.05;
    var ox = (px - 0.5) * 26 * ease;
    var oy = (py - 0.5) * 18 * ease + parallax * (lite ? 0.5 : 1);

    if (!sceneAt || t - sceneAt >= SCENE_MS / 1000) renderScene(t);

    var x = Math.round(ox * 10) / 10;
    var y = Math.round(oy * 10) / 10;
    if (x !== lastX || y !== lastY) {
      canvas.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      lastX = x;
      lastY = y;
    }
  }

  /* ---------- the loop ---------- */
  function loop(now) {
    raf = 0;
    if (!running) return;
    if (!last) last = now;
    if (now - last >= FRAME_MS - 1) {
      last = now;
      draw(now / 1000);
    }
    raf = window.requestAnimationFrame(loop);
  }

  function start() {
    if (running || !ctx) return;
    running = true;
    last = 0;
    if (!raf) raf = window.requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
  }
  function clear() {
    if (!ctx || !canvas) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  /* The one place that decides: draw, freeze, or clear. */
  function sync() {
    if (!canvas || !ctx) return;
    if (preferenceOff()) { stop(); clear(); return; }
    if (document.hidden || sheetOpen()) { stop(); return; }
    start();
  }

  /* ---------- view, scroll and touch ---------- */
  function setView(name) {
    if (name && VIEWS[name]) view = name;
  }
  function hookView() {
    if (!C.UI || !C.UI.showView || C.UI.showView._aurora) return;
    var base = C.UI.showView;
    var wrapped = function (name) {
      var out = base.apply(this, arguments);
      setView(name);
      return out;
    };
    wrapped._aurora = true;
    C.UI.showView = wrapped;
  }

  function onScroll(e) {
    var t = e && e.target;
    var depth = 0;
    if (t && t.scrollTop && t !== document && t !== document.documentElement && t !== document.body) {
      depth += t.scrollTop;
    }
    depth += window.scrollY || window.pageYOffset || 0;
    parallax = Math.max(-46, Math.min(46, depth * 0.06));
  }
  function onPointer(e) {
    if (typeof e.clientX !== 'number') return;
    tx = e.clientX / Math.max(1, window.innerWidth);
    ty = e.clientY / Math.max(1, window.innerHeight);
  }

  function debounce(fn, ms) {
    var id = 0;
    return function () {
      if (id) window.clearTimeout(id);
      id = window.setTimeout(function () { id = 0; fn(); }, ms);
    };
  }

  function refresh() {
    readColors();
    resize();
    if (!running) draw(performance.now() / 1000);
    sync();
  }

  /* ---------- boot ---------- */
  function boot() {
    canvas = document.getElementById('aurora');
    if (!canvas) return;
    try {
      ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    } catch (e) { ctx = canvas.getContext('2d'); }
    if (!ctx) return;

    readColors();
    hookView();
    resize();

    document.addEventListener('visibilitychange', sync);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('resize', debounce(resize, 140), { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', debounce(resize, 140), { passive: true });
    }

    if (window.MutationObserver) {
      new MutationObserver(sync).observe(document.body, {
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'hidden', 'aria-hidden'],
        subtree: false
      });
      new MutationObserver(function () { readColors(); resize(); sync(); }).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'data-fx', 'data-saver', 'class']
      });
    }

    if (C.Motion && C.Motion.apply) {
      var apply = C.Motion.apply;
      C.Motion.apply = function () {
        apply.apply(this, arguments);
        readColors();
        sync();
      };
    }

    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-view]') : null;
      if (!btn) return;
      setView(btn.getAttribute('data-view'));
    }, true);

    sync();
  }

  C.Aurora = {
    start: function () { sync(); },
    stop: stop,
    refresh: refresh,
    setView: setView,
    paused: function () { return !running; },
    view: function () { return view; },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})(window.C);
