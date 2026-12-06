/* ============================================================
   classic / home — the welcome dashboard, live widgets, and the
   iPhone shell (keyboard-safe viewport, chat-first layout)
   ============================================================ */
(function (C) {
  'use strict';

  /* ---------- icons this file adds to the set ---------- */
  var ICONS = {
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.5a3.5 3.5 0 0 1 0 7z"/>',
    bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
    msg: '<path d="M4 6h16v10H8l-4 4z"/>',
    tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.4-.6-.6-2.4z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-1 5.8V16a3 3 0 0 0 4 2.8V4z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 1 5.8V16a3 3 0 0 1-4 2.8V4z"/>'
  };
  var baseIcon = C.iconHTML;
  C.iconHTML = function (n) {
    if (!ICONS[n]) return baseIcon(n);
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + ICONS[n] + '</svg>';
  };

  /* ---------- viewport: the app always fits what is visible ----------
     When the keyboard opens, iOS shrinks the visual viewport but keeps the
     page where it was, which pushed the composer off screen. We size the app
     to the visual viewport and pin the page to the top. */
  function fit() {
    var vv = window.visualViewport;
    var h = vv ? vv.height : window.innerHeight;
    document.documentElement.style.setProperty('--vh', Math.round(h) + 'px');
    var open = vv ? (window.innerHeight - vv.height > 140) : false;
    document.body.classList.toggle('kb', open);
    if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) {
      window.scrollTo(0, 0);
    }
  }
  fit();
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fit);
    window.visualViewport.addEventListener('scroll', fit);
  }
  addEventListener('resize', fit);
  addEventListener('orientationchange', function () { setTimeout(fit, 200); });
  document.addEventListener('focusin', function () { fit(); setTimeout(fit, 250); setTimeout(fit, 600); });
  document.addEventListener('focusout', function () { setTimeout(fit, 150); setTimeout(fit, 500); });

  /* ---------- last visit: drives the greeting ---------- */
  var lastHidden = C.load('seen_at', 0);
  var gapMs = lastHidden ? Date.now() - lastHidden : null;
  function markHidden() {
    lastHidden = Date.now();
    C.save('seen_at', lastHidden);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) markHidden();
    else if (lastHidden) gapMs = Date.now() - lastHidden;
  });
  addEventListener('pagehide', markHidden);

  /* ---------- activity, counted per day ---------- */
  function keyOf(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function bump(kind) {
    var a = C.load('activity', {});
    var k = keyOf(new Date());
    var d = a[k] || { m: 0, t: 0 };
    if (kind === 'tools') d.t += 1; else d.m += 1;
    a[k] = d;
    var keys = Object.keys(a).sort();
    while (keys.length > 60) delete a[keys.shift()];
    C.save('activity', a);
    refresh(true);
  }
  function days(n) {
    var a = C.load('activity', {}), out = [];
    for (var i = n - 1; i >= 0; i--) {
      out.push(a[keyOf(new Date(Date.now() - i * 864e5))] || { m: 0, t: 0 });
    }
    return out;
  }
  function totals() {
    var a = C.load('activity', {}), m = 0, t = 0;
    Object.keys(a).forEach(function (k) { m += a[k].m; t += a[k].t; });
    return { m: m, t: t };
  }

  /* ---------- greeting: time of day, and how long you were away ---------- */
  function timeWord(h) {
    if (h < 5) return 'Still up';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    if (h < 22) return 'Good evening';
    return 'Good night';
  }
  function greeting() {
    var name = (C.state.cfg.name || '').trim();
    var who = name ? ', ' + name : '';
    var day = 864e5, hour = 36e5;
    if (gapMs === null) {
      return { l1: 'Hello' + who, l2: 'Nice to meet you. Ask for anything: a site, a game, a bot.' };
    }
    if (gapMs > 3 * day) return { l1: 'Welcome back' + who, l2: 'It has been a while. How have you been?' };
    if (gapMs > day) return { l1: 'Welcome back' + who, l2: 'How have you been?' };
    if (gapMs < hour) return { l1: 'Back already' + who, l2: 'Pick up where you left off.' };
    return { l1: timeWord(new Date().getHours()) + who, l2: 'What are we building today?' };
  }

  /* ---------- helpers ---------- */
  var refs = {};
  var root = null, timer = null, tick = 0;
  var CIRC = 276.46; // 2 * pi * 44

  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function ago(ts) { return ts ? C.humanTime(ts) : 'never'; }
  function fillInput(text) {
    var i = document.getElementById('in');
    if (!i) return;
    i.value = text;
    i.dispatchEvent(new Event('input'));
    i.focus();
  }
  function splitChars(node, text) {
    Array.prototype.forEach.call(text, function (c, k) {
      var s = C.el('span', 'ch', c === ' ' ? '\u00a0' : c);
      s.style.setProperty('--i', k);
      node.appendChild(s);
    });
  }
  function countUp(node, to) {
    if (!node) return;
    var start = performance.now(), dur = 900;
    function step(now) {
      var p = Math.min(1, (now - start) / dur);
      node.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* 3D tilt and a light that follows the pointer (mouse only, so touch stays calm) */
  function tiltable(w) {
    w.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = w.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      w.style.setProperty('--mx', (x * 100) + '%');
      w.style.setProperty('--my', (y * 100) + '%');
      w.style.transform = 'perspective(900px) rotateX(' + ((0.5 - y) * 6).toFixed(2) +
        'deg) rotateY(' + ((x - 0.5) * 8).toFixed(2) + 'deg)';
    });
    w.addEventListener('pointerleave', function () { w.style.transform = ''; });
    return w;
  }
  function box(cls, d) {
    var w = C.el('div', 'w ' + cls);
    w.style.setProperty('--d', d);
    return tiltable(w);
  }
  function head(label, icon) {
    var h = C.el('div', 'wl');
    h.appendChild(C.el('span', null, label));
    if (icon) h.appendChild(C.icon(icon));
    return h;
  }

  /* ---------- widgets ---------- */
  function clockW() {
    var w = box('w-clock', 0);
    var ring = C.el('div', 'ring');
    ring.innerHTML = '<svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="44"/>' +
      '<circle class="prg" cx="50" cy="50" r="44" stroke-dasharray="' + CIRC + '" stroke-dashoffset="' + CIRC + '"/></svg>';
    var txt = C.el('div', 'clkwrap');
    txt.appendChild(C.el('div', 'wl', 'local time'));
    refs.clk = C.el('div', 'clk');
    refs.day = C.el('div', 'wsub');
    txt.appendChild(refs.clk);
    txt.appendChild(refs.day);
    refs.prg = ring.querySelector('.prg');
    w.appendChild(ring);
    w.appendChild(txt);
    return w;
  }

  var WX = {
    0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog',
    51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 61: 'Rain', 63: 'Rain', 65: 'Heavy rain',
    71: 'Snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers',
    95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm'
  };
  function showWeather(body, d) {
    body.textContent = '';
    body.appendChild(C.el('div', 'wv', Math.round(d.t) + d.u));
    body.appendChild(C.el('div', 'wsub', (WX[d.c] || 'Unsettled') + ' · wind ' + Math.round(d.w) + ' ' + d.s));
    var again = C.el('button', 'chip', 'Refresh');
    again.style.marginTop = '12px';
    again.onclick = function () { C.save('wx', null); paintWeather(body); };
    body.appendChild(again);
  }
  function paintWeather(body) {
    body.textContent = '';
    var c = C.load('wx', null);
    if (c && Date.now() - c.t < 18e5) return showWeather(body, c.d);
    body.appendChild(C.el('div', 'wsub',
      'Opt-in. Your location is rounded and sent only to Open-Meteo, a free weather service with no account.'));
    var b = C.el('button', 'chip', 'Enable weather');
    b.style.marginTop = '12px';
    b.onclick = function () { loadWeather(body, b); };
    body.appendChild(b);
  }
  function loadWeather(body, btn) {
    if (!navigator.geolocation) { C.toast('This device has no location'); return; }
    btn.textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(function (p) {
      var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + p.coords.latitude.toFixed(2) +
        '&longitude=' + p.coords.longitude.toFixed(2) +
        '&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto';
      fetch(url)
        .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
        .then(function (j) {
          var d = {
            t: j.current.temperature_2m, u: j.current_units.temperature_2m,
            c: j.current.weather_code, w: j.current.wind_speed_10m, s: j.current_units.wind_speed_10m
          };
          C.save('wx', { t: Date.now(), d: d });
          showWeather(body, d);
        })
        .catch(function () { btn.textContent = 'Enable weather'; C.toast('Could not load the weather'); });
    }, function () {
      btn.textContent = 'Enable weather';
      C.toast('Location was not allowed');
    }, { timeout: 12000, maximumAge: 600000, enableHighAccuracy: false });
  }
  function weatherW() {
    var w = box('w-wx', 1);
    w.appendChild(head('weather', 'cloud'));
    var body = C.el('div');
    w.appendChild(body);
    paintWeather(body);
    return w;
  }

  function activityW() {
    var w = box('w-act', 2);
    w.appendChild(head('activity · 14 days', 'bolt'));
    refs.spark = C.el('div', 'spark');
    for (var i = 0; i < 14; i++) refs.spark.appendChild(C.el('i'));
    w.appendChild(refs.spark);
    return w;
  }

  function statBox(label) {
    var s = C.el('div', 'stat');
    var b = C.el('b', null, '0');
    s.appendChild(b);
    s.appendChild(C.el('span', null, label));
    return { box: s, num: b };
  }
  function usageW() {
    var w = box('w-use', 3);
    w.appendChild(head('usage', 'msg'));
    refs.msgBig = C.el('div', 'wv', '0');
    w.appendChild(refs.msgBig);
    w.appendChild(C.el('div', 'wsub', 'messages sent, all time'));
    var st = C.el('div', 'stats');
    var a = statBox('tool calls'), b = statBox('memories');
    refs.stTools = a.num; refs.stMem = b.num;
    st.appendChild(a.box);
    st.appendChild(b.box);
    w.appendChild(st);
    return w;
  }

  function workspaceW() {
    var w = box('w-ws', 4);
    w.appendChild(head('workspace', 'folder'));
    refs.wsFiles = C.el('div', 'wv', '0');
    refs.wsSub = C.el('div', 'wsub');
    w.appendChild(refs.wsFiles);
    w.appendChild(refs.wsSub);
    var b = C.el('button', 'chip', 'Open workspace');
    b.style.marginTop = '12px';
    b.onclick = function () {
      var n = document.querySelector('.railbtn[data-view="build"]');
      if (n) n.click();
    };
    w.appendChild(b);
    return w;
  }

  function modelW() {
    var w = box('w-model', 5);
    w.appendChild(head('model', 'cpu'));
    refs.mName = C.el('div', 'wv wv-sm', '');
    refs.mSub = C.el('div', 'wsub');
    refs.mPill = C.el('span', 'pill');
    var row = C.el('div', 'mrow');
    var b = C.el('button', 'chip', 'Switch');
    b.onclick = function () {
      var m = document.getElementById('modelChip');
      if (m) m.click();
    };
    row.appendChild(refs.mPill);
    row.appendChild(b);
    w.appendChild(refs.mName);
    w.appendChild(refs.mSub);
    w.appendChild(row);
    return w;
  }

  function actionsW() {
    var w = box('w-actions', 6);
    w.appendChild(head('start something', 'bolt'));
    var acts = C.el('div', 'acts');
    [
      { ic: 'globe', t: 'Website', p: 'Build me a landing page for a small coffee roastery called Ember. Warm, editorial, no clutter.' },
      { ic: 'game', t: 'Game', p: 'Make me a fast arcade game I can play with one thumb on my phone. Add a combo meter.' },
      { ic: 'bot', t: 'Discord bot', p: 'Build a Discord bot for a small gaming server: welcome messages, a /roll command and a /poll command.' },
      { ic: 'search', t: 'Research', p: 'Research the best free tools for a solo developer in 2026, with sources, and summarise them.' }
    ].forEach(function (o) {
      var b = C.el('button', 'act');
      b.appendChild(C.icon(o.ic));
      b.appendChild(C.el('span', null, o.t));
      b.onclick = function () { fillInput(o.p); };
      acts.appendChild(b);
    });
    w.appendChild(acts);
    return w;
  }

  /* ---------- live data ---------- */
  function paintData() {
    var cfg = C.state.cfg, files = C.state.files || {};
    var names = Object.keys(files);
    var bytes = names.reduce(function (n, k) { return n + String(files[k]).length; }, 0);

    var sp = days(14), max = 1;
    sp.forEach(function (x) { if (x.m > max) max = x.m; });
    if (refs.spark) Array.prototype.forEach.call(refs.spark.children, function (b, i) {
      b.style.height = Math.max(8, Math.round(sp[i].m / max * 100)) + '%';
      b.className = i === 13 ? 'hot' : '';
    });

    var tot = totals();
    if (refs.msgBig) refs.msgBig.textContent = String(tot.m);
    if (refs.stTools) refs.stTools.textContent = String(tot.t);
    if (refs.stMem) refs.stMem.textContent = String((C.state.mem || []).length);

    if (refs.wsFiles) refs.wsFiles.textContent = String(names.length);
    if (refs.wsSub) refs.wsSub.textContent = names.length
      ? C.fmtBytes(bytes) + ' · edited ' + ago(C.load('touched', 0))
      : 'nothing built yet';

    var free = C.isFree(cfg), prov = C.PROVIDERS[cfg.provider] || {};
    if (refs.mName) refs.mName.textContent = C.modelName(cfg);
    if (refs.mSub) refs.mSub.textContent = (prov.label || '') + ' · ' +
      (C.keyFor(cfg) || C.keyless(cfg) ? 'ready' : 'needs a key');
    if (refs.mPill) {
      refs.mPill.textContent = free ? 'free' : 'paid';
      refs.mPill.className = 'pill ' + (free ? 'ok' : 'off');
    }
  }

  function paintLive() {
    var on = navigator.onLine;
    if (refs.live) {
      refs.live.classList.toggle('off', !on);
      refs.liveTxt.textContent = on ? 'online' : 'offline';
    }
  }

  function refresh(full) {
    if (!root || !root.isConnected) return;
    var n = new Date();
    if (refs.clk) refs.clk.innerHTML = pad(n.getHours()) + ':' + pad(n.getMinutes()) +
      '<small>:' + pad(n.getSeconds()) + '</small>';
    if (refs.prg) refs.prg.style.strokeDashoffset = (CIRC * (1 - n.getSeconds() / 60)).toFixed(2);
    var dayText = n.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
    if (refs.day) refs.day.textContent = dayText;
    if (refs.date) refs.date.textContent = dayText;
    paintLive();
    if (full) paintData();
  }

  function liveDot() {
    var s = C.el('span', 'live');
    s.appendChild(C.el('i'));
    refs.liveTxt = C.el('span', null, 'online');
    s.appendChild(refs.liveTxt);
    refs.live = s;
    return s;
  }

  /* ---------- the dashboard ---------- */
  function build() {
    var g = greeting();
    var r = C.el('div', 'welcome home');

    var hero = C.el('div', 'hero');
    var l1 = C.el('h1', 'hl1');
    splitChars(l1, g.l1);
    hero.appendChild(l1);
    hero.appendChild(C.el('p', 'hl2', g.l2));
    var meta = C.el('div', 'hmeta');
    meta.appendChild(liveDot());
    refs.date = C.el('span', null, '');
    meta.appendChild(refs.date);
    hero.appendChild(meta);
    r.appendChild(hero);

    var grid = C.el('div', 'wgrid');
    grid.appendChild(clockW());
    grid.appendChild(weatherW());
    grid.appendChild(activityW());
    grid.appendChild(usageW());
    grid.appendChild(workspaceW());
    grid.appendChild(modelW());
    grid.appendChild(actionsW());
    r.appendChild(grid);
    return r;
  }

  function render(host) {
    if (timer) clearInterval(timer);
    refs = {};
    root = build();
    host.appendChild(root);
    requestAnimationFrame(function () {
      refresh(true);
      countUp(refs.msgBig, totals().m);
    });
    timer = setInterval(function () {
      tick++;
      if (!root || !root.isConnected) { clearInterval(timer); timer = null; return; }
      refresh(tick % 15 === 0);
    }, 1000);
  }

  addEventListener('online', function () { paintLive(); });
  addEventListener('offline', function () { paintLive(); });

  C.Home = {
    render: render,
    bump: bump,
    refresh: function () { refresh(true); }
  };
})(window.C);
