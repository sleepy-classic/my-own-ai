(function (C) {
  'use strict';

  var S = C.state;
  var KEY = 'widgets';
  var DEFAULTS = ['clock', 'weather', 'activity', 'usage', 'model', 'workspace', 'orbit', 'quote'];
  var CATALOG = {
    clock: { label: 'Local time', group: 'core', size: 'wide' },
    weather: { label: 'Weather', group: 'core', size: 'normal' },
    activity: { label: 'Activity · 14 days', group: 'core', size: 'normal' },
    usage: { label: 'Usage', group: 'core', size: 'normal' },
    model: { label: 'Model status', group: 'core', size: 'normal' },
    workspace: { label: 'Workspace size', group: 'core', size: 'normal' },
    battery: { label: 'Battery', group: 'system', size: 'normal' },
    network: { label: 'Network', group: 'system', size: 'normal' },
    storage: { label: 'Storage used', group: 'system', size: 'normal' },
    zones: { label: 'Time zones', group: 'system', size: 'normal' },
    todo: { label: 'To-do', group: 'productivity', size: 'wide' },
    notes: { label: 'Notes', group: 'productivity', size: 'wide' },
    pomodoro: { label: 'Pomodoro', group: 'productivity', size: 'normal' },
    quote: { label: 'Daily quote', group: 'productivity', size: 'normal' },
    streak: { label: 'Habit streak', group: 'productivity', size: 'normal' },
    orbit: { label: 'Orbit clock', group: 'live', size: 'wide' },
    aurora: { label: 'Aurora', group: 'live', size: 'wide' },
    particles: { label: 'Particle field', group: 'live', size: 'wide' },
    ticker: { label: 'Typing ticker', group: 'live', size: 'wide' },
    actions: { label: 'Quick actions', group: 'core', size: 'wide' },
    recent: { label: 'Keep going', group: 'core', size: 'normal' },
    projects: { label: 'Your projects', group: 'core', size: 'normal' }
  };
  var QUOTES = [
    'Small finished steps beat large unfinished plans.',
    'Ship the version you can test today.',
    'Make it work, then make it right, then make it fast.',
    'Read the error before you guess at the fix.',
    'Clarity is the feature users notice first.'
  ];
  var TICKER = ['Build a website', 'Make a game', 'Write a Discord bot', 'Research a topic', 'Fix a bug', 'Design a page'];
  var CIRC = 276.46;

  function openStudio(name) {
    var fn = C.Studio && C.Studio[name];
    if (typeof fn === 'function') fn();
  }

  function actionsBody() {
    var wrap = el('div', 'wd-actions');
    [
      ['Start a build', function () { C.Shell.newThread(S.proj || ''); C.UI.showView('chat'); }],
      ['Knowledge Vault', function () { openStudio('openKnowledgeVault'); }],
      ['Automations', function () { openStudio('openAutomations'); }],
      ['All chats', function () { C.Shell.openThreads(); }]
    ].forEach(function (a) {
      var b = el('button', 'chip', a[0]);
      b.type = 'button';
      b.onclick = a[1];
      wrap.appendChild(b);
    });
    return wrap;
  }

  function recentBody() {
    var list = C.load('threads', []);
    if (!Array.isArray(list)) list = [];
    var recent = list.filter(function (t) { return (t.turns || []).length; })
      .sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }).slice(0, 3);
    var wrap = el('div', 'wd-recent');
    if (!recent.length) {
      wrap.appendChild(el('div', 'wd-sub', 'No conversations yet. Start a build to begin.'));
      return wrap;
    }
    recent.forEach(function (t) {
      var row = el('button', 'wd-recent-row');
      row.type = 'button';
      row.appendChild(el('b', null, t.title || 'Untitled chat'));
      row.appendChild(el('small', null, (t.project || 'Personal') + ' · ' + C.humanTime(t.updated || Date.now())));
      row.onclick = function () { C.Shell.switchTo(t.id); };
      wrap.appendChild(row);
    });
    return wrap;
  }

  function projectsBody() {
    var wrap = el('div', 'wd-recent');
    var projects = C.load('studioProjects', []);
    if (!Array.isArray(projects) || !projects.length) {
      wrap.appendChild(el('div', 'wd-sub', 'Your saved projects appear here after you build something.'));
      return wrap;
    }
    projects.slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }).slice(0, 3).forEach(function (p) {
      var row = el('button', 'wd-recent-row');
      row.type = 'button';
      row.appendChild(el('b', null, p.name || 'Project'));
      row.appendChild(el('small', null, (p.fileCount || 0) + ' files · ' + C.humanTime(p.updated || Date.now())));
      row.onclick = function () { C.UI.showView('build'); };
      wrap.appendChild(row);
    });
    return wrap;
  }

  var BODIES = {
    clock: clockBody, weather: weatherBody, activity: activityBody, usage: usageBody,
    model: modelBody, workspace: workspaceBody, battery: batteryBody, network: networkBody,
    storage: storageBody, zones: zonesBody, todo: todoBody, notes: notesBody,
    pomodoro: pomodoroBody, quote: quoteBody, streak: streakBody,
    orbit: orbitBody, aurora: auroraBody, particles: particlesBody, ticker: tickerBody,
    actions: actionsBody, recent: recentBody, projects: projectsBody
  };

  function el(tag, cls, text) { return C.el(tag, cls, text); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function layout() {
    var saved = C.load(KEY, null);
    if (!saved || !Array.isArray(saved.order)) return { order: DEFAULTS.slice(), hidden: [] };
    var order = saved.order.filter(function (id) { return CATALOG[id]; });
    return { order: order, hidden: Array.isArray(saved.hidden) ? saved.hidden : [] };
  }
  function saveLayout(state) { C.save(KEY, state); }

  function tile(id, state, body) {
    var meta = CATALOG[id];
    var t = el('section', 'wd wd-' + id + (meta.size === 'wide' ? ' wd-wide' : ''));
    t.dataset.widget = id;
    var head = el('div', 'wd-head');
    head.appendChild(el('span', 'wd-title', meta.label));
    var hide = el('button', 'wd-x', '×');
    hide.type = 'button';
    hide.title = 'Hide widget';
    hide.setAttribute('aria-label', 'Hide ' + meta.label);
    hide.onclick = function () {
      state.hidden.push(id);
      state.order = state.order.filter(function (x) { return x !== id; });
      saveLayout(state);
      renderHome(C.$('#homeDashboard'));
    };
    head.appendChild(hide);
    t.appendChild(head);
    t.appendChild(body);
    return t;
  }

  function clockBody() {
    var wrap = el('div', 'wd-clock');
    var ring = el('div', 'wd-ring');
    ring.innerHTML = '<svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="44"/>' +
      '<circle class="prg" cx="50" cy="50" r="44" stroke-dasharray="' + CIRC + '"/></svg>';
    var time = el('div', 'wd-time', '--:--');
    var date = el('div', 'wd-sub', '');
    wrap.appendChild(ring);
    var txt = el('div', 'wd-clock-txt');
    txt.appendChild(time);
    txt.appendChild(date);
    wrap.appendChild(txt);
    var prg = ring.querySelector('.prg');
    return { node: wrap, tick: function (n) {
      time.textContent = pad(n.getHours()) + ':' + pad(n.getMinutes()) + ':' + pad(n.getSeconds());
      date.textContent = n.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
      if (prg) prg.style.strokeDashoffset = (CIRC * (1 - n.getSeconds() / 60)).toFixed(2);
    } };
  }

  var WX = {
    0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog',
    51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle', 61: 'Rain', 63: 'Rain', 65: 'Heavy rain',
    71: 'Snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers',
    95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm'
  };

  function weatherBody() {
    var body = el('div', 'wd-weather');
    var c = C.load('wx', null);
    if (c && Date.now() - c.t < 18e5) {
      body.appendChild(el('div', 'wd-big', Math.round(c.d.t) + c.d.u));
      body.appendChild(el('div', 'wd-sub', (WX[c.d.c] || 'Unsettled') + ' · wind ' + Math.round(c.d.w) + ' ' + c.d.s));
      return body;
    }
    body.appendChild(el('div', 'wd-sub', 'Opt-in. Your location is rounded and sent only to Open-Meteo, a free weather service with no account.'));
    var b = el('button', 'chip', 'Enable weather');
    b.type = 'button';
    b.onclick = function () { loadWeather(b, body); };
    body.appendChild(b);
    return body;
  }

  function loadWeather(btn, body) {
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
          body.textContent = '';
          body.appendChild(el('div', 'wd-big', Math.round(d.t) + d.u));
          body.appendChild(el('div', 'wd-sub', (WX[d.c] || 'Unsettled') + ' · wind ' + Math.round(d.w) + ' ' + d.s));
        })
        .catch(function () { btn.textContent = 'Enable weather'; C.toast('Could not load the weather'); });
    }, function () {
      btn.textContent = 'Enable weather';
      C.toast('Location was not allowed');
    }, { timeout: 12000, maximumAge: 600000, enableHighAccuracy: false });
  }

  function activityBody() {
    var a = C.load('activity', {});
    var days = [];
    for (var i = 13; i >= 0; i--) {
      var d = new Date(Date.now() - i * 864e5);
      days.push(a[d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()] || { m: 0 });
    }
    var max = 1;
    days.forEach(function (x) { if (x.m > max) max = x.m; });
    var spark = el('div', 'wd-spark');
    days.forEach(function (x, idx) {
      var bar = el('i');
      bar.style.height = Math.max(8, Math.round(x.m / max * 100)) + '%';
      if (idx === 13) bar.className = 'hot';
      spark.appendChild(bar);
    });
    return spark;
  }

  function usageBody() {
    var a = C.load('activity', {}), m = 0, t = 0;
    Object.keys(a).forEach(function (k) { m += a[k].m; t += a[k].t; });
    var wrap = el('div', 'wd-usage');
    wrap.appendChild(el('div', 'wd-big', String(m)));
    wrap.appendChild(el('div', 'wd-sub', 'messages · ' + t + ' tool calls · ' + (C.state.mem || []).length + ' memories'));
    return wrap;
  }

  function modelBody() {
    var free = C.isFree(S.cfg);
    var ready = !!C.keyFor(S.cfg) || C.keyless(S.cfg);
    var wrap = el('div', 'wd-model');
    wrap.appendChild(el('div', 'wd-big wd-sm', C.modelName(S.cfg)));
    var pill = el('span', 'pill ' + (free ? 'ok' : 'off'), free ? 'free' : 'paid');
    wrap.appendChild(pill);
    wrap.appendChild(el('div', 'wd-sub', (C.PROVIDERS[S.cfg.provider] || {}).label + ' · ' + (ready ? 'ready' : 'needs a key')));
    return wrap;
  }

  function workspaceBody() {
    var files = Object.keys(S.files || {});
    var bytes = files.reduce(function (n, k) { return n + String(S.files[k]).length; }, 0);
    var wrap = el('div');
    wrap.appendChild(el('div', 'wd-big', String(files.length)));
    wrap.appendChild(el('div', 'wd-sub', files.length ? C.fmtBytes(bytes) + ' in your workspace' : 'nothing built yet'));
    return wrap;
  }

  function storageBody() {
    var n = 0;
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf('classic2_') === 0) n += (localStorage.getItem(k) || '').length;
      });
    } catch (e) { }
    var wrap = el('div');
    wrap.appendChild(el('div', 'wd-big', C.fmtBytes(n)));
    wrap.appendChild(el('div', 'wd-sub', 'stored in this browser'));
    return wrap;
  }

  function networkBody() {
    var wrap = el('div');
    var conn = navigator.connection || {};
    wrap.appendChild(el('div', 'wd-big wd-sm', navigator.onLine ? 'Online' : 'Offline'));
    wrap.appendChild(el('div', 'wd-sub', (conn.effectiveType ? conn.effectiveType.toUpperCase() + ' · ' : '') + (conn.downlink ? conn.downlink + ' Mbps' : 'connection details unavailable')));
    return wrap;
  }

  function batteryBody() {
    var wrap = el('div');
    var big = el('div', 'wd-big', '—');
    var sub = el('div', 'wd-sub', 'not available on this device');
    wrap.appendChild(big);
    wrap.appendChild(sub);
    if (navigator.getBattery) {
      navigator.getBattery().then(function (b) {
        function paint() {
          big.textContent = Math.round(b.level * 100) + '%';
          sub.textContent = b.charging ? 'charging' : 'on battery';
        }
        paint();
        b.addEventListener('levelchange', paint);
        b.addEventListener('chargingchange', paint);
      }).catch(function () { });
    }
    return wrap;
  }

  function zonesBody() {
    var wrap = el('div', 'wd-zones');
    var zones = [['Local', undefined], ['New York', 'America/New_York'], ['London', 'Europe/London'], ['Tokyo', 'Asia/Tokyo']];
    zones.forEach(function (z) {
      var row = el('div', 'wd-zone');
      row.appendChild(el('span', null, z[0]));
      var out = el('b', null, '');
      row.appendChild(out);
      wrap.appendChild(row);
      function paint() {
        try {
          out.textContent = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: z[1] });
        } catch (e) { out.textContent = '—'; }
      }
      paint();
      zoneTimers.push(paint);
    });
    return wrap;
  }
  var zoneTimers = [];

  function todoBody(state) {
    var key = 'widget_todo';
    var items = C.load(key, []);
    if (!Array.isArray(items)) items = [];
    var wrap = el('div', 'wd-todo');
    var list = el('div');
    function paint() {
      list.textContent = '';
      items.forEach(function (it, i) {
        var row = el('label', 'wd-todo-row' + (it.done ? ' done' : ''));
        var box = el('input');
        box.type = 'checkbox';
        box.checked = !!it.done;
        box.onchange = function () { items[i].done = box.checked; C.save(key, items); paint(); };
        row.appendChild(box);
        row.appendChild(el('span', null, it.text));
        list.appendChild(row);
      });
      if (!items.length) list.appendChild(el('div', 'wd-sub', 'Nothing on the list.'));
    }
    var form = el('form', 'wd-form');
    var input = el('input');
    input.placeholder = 'Add a task';
    input.maxLength = 120;
    var add = el('button', 'chip', 'Add');
    add.type = 'submit';
    form.appendChild(input);
    form.appendChild(add);
    form.onsubmit = function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text) return;
      items.push({ text: text, done: false });
      C.save(key, items.slice(-50));
      input.value = '';
      paint();
    };
    wrap.appendChild(form);
    wrap.appendChild(list);
    paint();
    return wrap;
  }

  function notesBody() {
    var key = 'widget_notes';
    var wrap = el('div', 'wd-notes');
    var area = el('textarea');
    area.placeholder = 'A quick note…';
    area.maxLength = 2000;
    area.value = C.load(key, '') || '';
    area.oninput = function () { C.save(key, area.value); };
    wrap.appendChild(area);
    return wrap;
  }

  var pomo = { running: false, left: 25 * 60, timer: null };
  function pomodoroBody() {
    var wrap = el('div', 'wd-pomo');
    var big = el('div', 'wd-big', '25:00');
    var btn = el('button', 'chip', 'Start');
    btn.type = 'button';
    function paint() {
      big.textContent = pad(Math.floor(pomo.left / 60)) + ':' + pad(pomo.left % 60);
      btn.textContent = pomo.running ? 'Pause' : 'Start';
    }
    btn.onclick = function () {
      if (pomo.running) { clearInterval(pomo.timer); pomo.running = false; }
      else {
        pomo.running = true;
        pomo.timer = setInterval(function () {
          pomo.left = Math.max(0, pomo.left - 1);
          if (pomo.left === 0) { clearInterval(pomo.timer); pomo.running = false; pomo.left = 25 * 60; C.toast('Pomodoro done — take a break'); }
          paint();
        }, 1000);
      }
      paint();
    };
    paint();
    wrap.appendChild(big);
    wrap.appendChild(btn);
    return wrap;
  }

  function quoteBody() {
    var day = Math.floor(Date.now() / 864e5);
    var wrap = el('div', 'wd-quote');
    wrap.appendChild(el('p', null, '“' + QUOTES[day % QUOTES.length] + '”'));
    return wrap;
  }

  function streakBody() {
    var a = C.load('activity', {});
    var streak = 0;
    for (var i = 0; i < 365; i++) {
      var d = new Date(Date.now() - i * 864e5);
      var v = a[d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()];
      if (v && v.m > 0) streak++;
      else if (i > 0) break;
    }
    var wrap = el('div');
    wrap.appendChild(el('div', 'wd-big', String(streak)));
    wrap.appendChild(el('div', 'wd-sub', streak === 1 ? 'day in a row' : 'days in a row'));
    return wrap;
  }

  function orbitBody() {
    var wrap = el('div', 'wd-orbit');
    wrap.innerHTML = '<span class="wd-orb-core"></span><span class="wd-orb-ring r1"></span><span class="wd-orb-ring r2"></span><span class="wd-orb-dot"></span>';
    return wrap;
  }

  function auroraBody() {
    var wrap = el('div', 'wd-aurora');
    wrap.appendChild(el('i'));
    wrap.appendChild(el('i'));
    return wrap;
  }

  function particlesBody() {
    var wrap = el('div', 'wd-particles');
    for (var i = 0; i < 18; i++) {
      var p = el('i');
      p.style.left = ((i * 37 + 11) % 97) + '%';
      p.style.top = ((i * 53 + 7) % 91) + '%';
      p.style.animationDelay = (-(i % 6) * 0.9) + 's';
      wrap.appendChild(p);
    }
    return wrap;
  }

  function tickerBody() {
    var wrap = el('div', 'wd-ticker');
    var word = el('b', null, TICKER[0]);
    wrap.appendChild(word);
    var n = 0;
    var t = setInterval(function () {
      if (!wrap.isConnected) { clearInterval(t); return; }
      n = (n + 1) % TICKER.length;
      word.textContent = TICKER[n];
    }, 2600);
    return wrap;
  }

  function greetingLine() {
    var h = new Date().getHours();
    var word = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night';
    var name = String(S.cfg.name || '').trim();
    return word + (name ? ', ' + name : '');
  }

  var clockTick = null;

  function renderHome(host) {
    if (!host) return;
    host.textContent = '';
    zoneTimers = [];
    clockTick = null;
    document.body.classList.add('on-home');
    var state = layout();
    var wrap = el('div', 'wd-home');

    var hero = el('section', 'wd-hero');
    var copy = el('div', 'wd-hero-copy');
    copy.appendChild(el('p', 'wd-hero-kicker', 'YOUR WORKSPACE'));
    copy.appendChild(el('h1', 'wd-hello', greetingLine()));
    copy.appendChild(el('p', 'wd-hello-sub', 'Turn an idea into something real. Classic writes the files, runs them and keeps the work here.'));
    var acts = el('div', 'wd-hero-actions');
    var start = el('button', 'btn wd-hero-start', 'Start a chat');
    start.type = 'button';
    start.onclick = function () {
      if (!C.UI) return;
      C.UI.showView('chat');
      setTimeout(function () { var i = C.$('#in'); if (i) i.focus(); }, 120);
    };
    var studio = el('button', 'btn ghost wd-hero-studio', 'Open Studio');
    studio.type = 'button';
    studio.onclick = function () { if (C.UI) C.UI.showView('build'); };
    acts.appendChild(start);
    acts.appendChild(studio);
    copy.appendChild(acts);

    var visual = el('div', 'wd-hero-visual');
    var canvas = el('canvas', 'wd-hero-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    var fallback = el('div', 'wd-hero-fallback hide');
    fallback.setAttribute('aria-hidden', 'true');
    visual.appendChild(canvas);
    visual.appendChild(fallback);
    hero.appendChild(copy);
    hero.appendChild(visual);
    wrap.appendChild(hero);

    var grid = el('div', 'wd-grid');
    state.order.forEach(function (id) {
      var made = BODIES[id]();
      if (made && made.tick) clockTick = made.tick;
      var body = made && made.node ? made.node : made;
      grid.appendChild(tile(id, state, body));
    });
    wrap.appendChild(grid);

    var bar = el('div', 'wd-bar');
    var add = el('button', 'chip wd-add', 'Add widget');
    add.type = 'button';
    add.onclick = function () { openPicker(state); };
    var reset = el('button', 'chip', 'Reset layout');
    reset.type = 'button';
    reset.onclick = function () { C.save(KEY, null); renderHome(host); };
    bar.appendChild(add);
    bar.appendChild(reset);
    wrap.appendChild(bar);

    host.appendChild(wrap);
    if (C.Hero) C.Hero.mount(host, wrap.querySelector('.wd-hero-canvas'), wrap.querySelector('.wd-hero-fallback'));
    if (clockTick) clockTick(new Date());
    startTimer(host);
  }

  var timer = null;
  function startTimer(host) {
    if (timer) clearInterval(timer);
    timer = setInterval(function () {
      if (!host.isConnected || !document.querySelector('.wd-home')) { clearInterval(timer); timer = null; return; }
      var n = new Date();
      if (clockTick) clockTick(n);
      zoneTimers.forEach(function (f) { f(); });
    }, 1000);
  }

  function openPicker(state) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Widgets'));
    sheet.appendChild(el('p', 'sd', 'Choose what shows on your home screen. Hidden widgets stay here until you add them back.'));
    var groups = { core: 'CORE', system: 'THIS DEVICE', productivity: 'PRODUCTIVITY', live: 'LIVE' };
    Object.keys(groups).forEach(function (g) {
      sheet.appendChild(el('div', 'st-cat', groups[g]));
      Object.keys(CATALOG).forEach(function (id) {
        if (CATALOG[id].group !== g) return;
        var on = state.order.indexOf(id) >= 0;
        var row = el('button', 'st-row' + (on ? ' on' : ''));
        row.type = 'button';
        var txt = el('div', 'st-txt');
        txt.appendChild(el('b', null, CATALOG[id].label));
        txt.appendChild(el('span', 'hx-sub', on ? 'shown' : 'hidden'));
        row.appendChild(txt);
        row.appendChild(el('span', 'st-pill' + (on ? ' ok' : ''), on ? 'ON' : 'ADD'));
        row.onclick = function () {
          if (on) state.order = state.order.filter(function (x) { return x !== id; });
          else state.order.push(id);
          saveLayout(state);
          C.UI.closeSheet();
          renderHome(C.$('#homeDashboard'));
        };
        sheet.appendChild(row);
      });
    });
  }

  C.Widgets = { renderHome: renderHome, catalog: CATALOG };
  C.Shell = C.Shell || {};
  C.Shell.renderHome = renderHome;
})(window.C);
