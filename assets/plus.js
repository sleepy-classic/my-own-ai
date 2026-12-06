(function (C) {
  'use strict';

  var S = C.state;
  var el = C.el;

  var PROMPTS = [
    { c: 'Website', t: 'Landing page for a coffee roastery', p: 'Build a landing page for a small coffee roastery called Ember. Warm, editorial, one accent colour, real copy.' },
    { c: 'Website', t: 'Portfolio for a photographer', p: 'Build a photographer portfolio: full-bleed images, minimal type, an about section and a contact form.' },
    { c: 'Website', t: 'SaaS pricing page', p: 'Build a pricing page for a developer tool: three tiers, a comparison table and an FAQ.' },
    { c: 'Website', t: 'Restaurant menu site', p: 'Build a restaurant site with a menu, opening hours and a reservation button. Dark, elegant, mobile-first.' },
    { c: 'Website', t: 'Personal link page', p: 'Build a single-page link hub: avatar, short bio, and a list of links with hover states.' },
    { c: 'Website', t: 'Product launch page', p: 'Build a launch page for a wireless earbud: hero, three feature blocks, specs and a preorder call to action.' },
    { c: 'Website', t: 'Wedding invitation', p: 'Build a wedding invitation page with a date countdown, the schedule and a map link.' },
    { c: 'Website', t: 'Docs landing page', p: 'Build a documentation landing page with a sidebar, search box and code samples.' },
    { c: 'Website', t: 'Gym membership site', p: 'Build a gym site: class schedule, trainers, pricing and a free-trial form.' },
    { c: 'Website', t: 'Real-estate listing', p: 'Build a property listing page with photo gallery, key facts and a viewing request form.' },
    { c: 'Game', t: 'One-thumb arcade game', p: 'Make a fast arcade game playable with one thumb: score, combo meter, restart, and juice on every hit.' },
    { c: 'Game', t: 'Endless runner', p: 'Make an endless runner on canvas: obstacles, coins, increasing speed, high score saved locally.' },
    { c: 'Game', t: 'Breakout clone', p: 'Make a breakout game with paddle, bricks, levels and a lives system.' },
    { c: 'Game', t: 'Memory match', p: 'Make a memory card game with emoji pairs, timer and a best score.' },
    { c: 'Game', t: 'Snake', p: 'Make snake with smooth movement, wrap-around walls and a speed ramp.' },
    { c: 'Game', t: 'Space shooter', p: 'Make a vertical space shooter with waves, power-ups and a boss every fifth wave.' },
    { c: 'Game', t: 'Tower defence mini', p: 'Make a tiny tower defence on a grid: place towers, waves of enemies, upgrade one tower.' },
    { c: 'Game', t: 'Rhythm tapper', p: 'Make a rhythm tapper with falling notes, timing windows and a score multiplier.' },
    { c: 'Game', t: 'Puzzle 2048', p: 'Make a 2048 clone with swipe controls and smooth tile animation.' },
    { c: 'Game', t: 'Flappy-style game', p: 'Make a flappy-style game with pipes, gravity, particles and a restart screen.' },
    { c: 'Discord bot', t: 'Welcome + moderation bot', p: 'Build a Discord bot: welcome messages, /kick, /ban, /warn and a mod-log channel.' },
    { c: 'Discord bot', t: 'Roll and poll bot', p: 'Build a Discord bot with /roll, /poll with reactions and /8ball.' },
    { c: 'Discord bot', t: 'Music queue bot', p: 'Build a Discord bot with a slash-command music queue using yt-dlp and ffmpeg. Include setup steps.' },
    { c: 'Discord bot', t: 'Ticket system', p: 'Build a Discord bot with button-based support tickets, private channels and transcripts.' },
    { c: 'Discord bot', t: 'Level and XP bot', p: 'Build a Discord bot that tracks message XP, levels users up and shows a /rank card.' },
    { c: 'Discord bot', t: 'Reminder bot', p: 'Build a Discord bot with /remind that schedules messages and survives a restart.' },
    { c: 'Discord bot', t: 'Economy bot', p: 'Build a Discord bot with a simple economy: /balance, /daily, /shop, /buy.' },
    { c: 'Discord bot', t: 'Modmail bot', p: 'Build a Discord bot that DMs a modmail thread into a channel and replies back.' },
    { c: 'Discord bot', t: 'Stats bot', p: 'Build a Discord bot that shows server stats, member counts and a leaderboard.' },
    { c: 'Discord bot', t: 'Giveaway bot', p: 'Build a Discord bot with /giveaway, entry reactions and an automatic winner.' },
    { c: 'App', t: 'Todo with local storage', p: 'Build a todo app: add, complete, filter, and persist in localStorage. Keyboard friendly.' },
    { c: 'App', t: 'Habit tracker', p: 'Build a habit tracker with a 30-day grid, streaks and localStorage.' },
    { c: 'App', t: 'Pomodoro timer', p: 'Build a pomodoro timer with work and break cycles, sound and a session counter.' },
    { c: 'App', t: 'Budget tracker', p: 'Build a budget tracker: add expenses, categories, a monthly chart and totals.' },
    { c: 'App', t: 'Markdown notes', p: 'Build a notes app with a markdown editor and live preview side by side.' },
    { c: 'App', t: 'Weather dashboard', p: 'Build a weather dashboard using the free Open-Meteo API with a city search.' },
    { c: 'App', t: 'Recipe box', p: 'Build a recipe box: add recipes, scale servings and search by ingredient.' },
    { c: 'App', t: 'Flashcards', p: 'Build a flashcard app with decks, flip animation and spaced repetition.' },
    { c: 'App', t: 'Invoice generator', p: 'Build an invoice generator: line items, tax, totals, print stylesheet.' },
    { c: 'App', t: 'QR generator', p: 'Build a QR code generator with size and colour options and a download button.' },
    { c: 'Research', t: 'Compare free AI APIs', p: 'Research the free AI API tiers available in 2026 and compare limits, with sources.' },
    { c: 'Research', t: 'Best free hosting', p: 'Research free static hosting options and compare limits, with sources.' },
    { c: 'Research', t: 'Learn a topic fast', p: 'Explain how HTTP caching works, with a practical example I can try.' },
    { c: 'Research', t: 'Audit an idea', p: 'Critique this idea and list the three biggest risks: ' },
    { c: 'Research', t: 'Find the docs', p: 'Find the official docs for the Discord.js v14 command builder and summarise the API.' },
    { c: 'Writing', t: 'Product description', p: 'Write a product description for a minimal leather wallet. 90 words, no cliches.' },
    { c: 'Writing', t: 'Release notes', p: 'Write release notes for a version that adds dark mode and fixes upload bugs.' },
    { c: 'Writing', t: 'Cold email', p: 'Write a short cold email to a local bakery offering a free website. Under 80 words.' },
    { c: 'Writing', t: 'Rewrite for clarity', p: 'Rewrite this paragraph to be clearer and shorter: ' },
    { c: 'Writing', t: 'Naming ideas', p: 'Give me 15 name ideas for a developer tool that builds websites, with a one-line reason each.' }
  ];

  var SUGGEST = [
    'Build me a landing page',
    'Make a game I can play with one thumb',
    'Build a Discord bot with slash commands',
    'Fix a bug in my workspace files',
    'Design a pricing page',
    'Explain how this project works'
  ];

  function fill(text) {
    var inp = C.$('#in');
    if (!inp) return;
    inp.value = text;
    inp.dispatchEvent(new Event('input'));
    inp.focus();
  }

  function goHome() {
    if (!C.Shell) return;
    var id = C.load('active', '');
    var a = C.load('threads', []);
    var cur = a.filter(function (t) { return t.id === id; })[0];
    if (cur && !(cur.turns || []).length) {
      C.UI.showView('chat');
      C.UI.renderThread();
      return;
    }
    C.Shell.newThread(S.proj || '');
  }

  function renderSuggest() {
    var host = C.$('#suggestRow');
    if (!host) return;
    host.textContent = '';
    var start = Math.floor(Date.now() / 60000) % SUGGEST.length;
    for (var i = 0; i < 4; i++) {
      var text = SUGGEST[(start + i) % SUGGEST.length];
      var b = el('button', 'sg-chip', text);
      b.type = 'button';
      b.onclick = function (t) { return function () { fill(t); }; }(text);
      host.appendChild(b);
    }
    var more = el('button', 'sg-chip sg-more', 'Ideas');
    more.type = 'button';
    more.onclick = openPrompts;
    host.appendChild(more);
  }

  function openPrompts() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Prompt library'));
    sheet.appendChild(el('p', 'sd', PROMPTS.length + ' starting points. Tap one to put it in the composer, then edit it.'));
    var search = el('input');
    search.placeholder = 'Filter prompts…';
    sheet.appendChild(search);
    var list = el('div', 'pl-list');
    sheet.appendChild(list);
    function paint(q) {
      list.textContent = '';
      var n = 0;
      PROMPTS.forEach(function (item) {
        if (q && (item.t + ' ' + item.p + ' ' + item.c).toLowerCase().indexOf(q) < 0) return;
        n++;
        var row = el('button', 'pl-row');
        row.type = 'button';
        row.appendChild(el('span', 'pl-cat', item.c));
        var txt = el('div', 'pl-txt');
        txt.appendChild(el('b', null, item.t));
        txt.appendChild(el('span', 'hx-sub', item.p.length > 72 ? item.p.slice(0, 69) + '…' : item.p));
        row.appendChild(txt);
        row.onclick = function () { C.UI.closeSheet(); fill(item.p); };
        list.appendChild(row);
      });
      if (!n) list.appendChild(el('div', 'hx-sub', 'Nothing matches.'));
    }
    paint('');
    search.oninput = function () { paint(search.value.trim().toLowerCase()); };
  }

  function availability(k, p) {
    if (p.keyless) return { ok: true, why: 'no key needed' };
    if (p.oauth) return { ok: C.Pollinations && C.Pollinations.connected(), why: 'connect your account' };
    if (C.keyFor({ provider: k, key: S.cfg.key, keys: S.cfg.keys })) return { ok: true, why: C.isFree({ provider: k, model: (p.models[0] || {}).id }) ? 'free' : 'key ready' };
    var label = String(p.label || '');
    var article = /^[aeiou]/i.test(label) ? 'an ' : 'a ';
    return { ok: false, why: 'needs ' + article + label + ' key' };
  }

  function openModels() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Models'));
    sheet.appendChild(el('p', 'sd', 'Grouped by provider. A model you cannot use says why — tap it to fix that.'));
    Object.keys(C.PROVIDERS).forEach(function (k) {
      var p = C.PROVIDERS[k];
      if (k === 'custom') return;
      var av = availability(k, p);
      var head = el('div', 'md-head');
      head.appendChild(el('span', 'hx-kicker', p.label));
      head.appendChild(el('span', 'md-why' + (av.ok ? ' ok' : ''), av.why));
      sheet.appendChild(head);
      (p.models || []).forEach(function (m) {
        var on = S.cfg.provider === k && S.cfg.model === m.id;
        var b = el('button', 'md-row' + (on ? ' on' : '') + (av.ok ? '' : ' locked'));
        b.type = 'button';
        var dot = el('span', 'md-dot' + (m.free || p.keyless ? ' free' : ''));
        b.appendChild(dot);
        var txt = el('div', 'md-txt');
        txt.appendChild(el('b', null, m.name));
        txt.appendChild(el('span', 'hx-sub', m.note || ''));
        b.appendChild(txt);
        b.appendChild(el('span', 'md-tag' + (m.free || p.keyless ? ' ok' : ''), m.free || p.keyless ? 'free' : 'paid'));
        b.onclick = function () {
          if (!av.ok) {
            C.UI.closeSheet();
            C.toast('You cannot use ' + m.name + ' yet — ' + av.why);
            C.UI.settings();
            return;
          }
          C.UI.closeSheet();
          S.cfg.provider = k;
          S.cfg.model = m.id;
          C.persist();
          C.UI.updateChip();
          C.UI.renderModelBar();
          C.toast('Now using ' + m.name);
        };
        sheet.appendChild(b);
      });
    });
  }

  function profileRows() {
    return [
      { t: 'Your name', s: S.cfg.name || 'not set', a: function () { C.UI.settings(); } },
      { t: 'Theme', s: C.getTheme(), a: function () { C.UI.themePicker(); } },
      { t: 'Model', s: C.modelName(S.cfg), a: openModels },
      { t: 'Connectors', s: (S.mcp || []).length + ' MCP servers', a: function () { C.UI.closeSheet(); C.UI.showView('conn'); } },
      { t: 'Memory', s: (S.mem || []).length + ' facts', a: function () { C.UI.closeSheet(); C.UI.showView('mem'); } },
      { t: 'Prompt library', s: PROMPTS.length + ' prompts', a: openPrompts },
      { t: 'Chats', s: 'all conversations', a: function () { C.Shell.openThreads(); } },
      { t: 'Guides', s: 'connect a model', a: function () { C.UI.closeSheet(); C.UI.showView('guide'); } },
      { t: 'Workspace', s: Object.keys(S.files || {}).length + ' files', a: function () { C.UI.closeSheet(); C.UI.showView('build'); } },
      { t: 'Tools', s: C.Tools.count() + ' available', a: function () { C.UI.closeSheet(); C.UI.showView('conn'); } },
      { t: 'Storage', s: storageUse(), a: function () { C.toast('Stored in this browser only'); } },
      { t: 'Export data', s: 'download a backup', a: exportData },
      { t: 'Clear this chat', s: 'keep the files', a: clearChat },
      { t: 'Delete all chats', s: 'cannot be undone', a: deleteAll },
      { t: 'Free or paid', s: C.isFree(S.cfg) ? 'currently free' : 'paid provider', a: function () { C.toast(C.isFree(S.cfg) ? 'This model is free' : 'This model bills your provider'); } },
      { t: 'Update check', s: 'version ' + version(), a: checkUpdate },
      { t: 'About Classic', s: 'one AI that builds', a: function () { C.toast('Classic — one AI, real tools'); } },
      { t: 'Source', s: 'github.com/sleepy-classic/my-own-ai', a: function () { window.open('https://github.com/sleepy-classic/my-own-ai', '_blank'); } },
      { t: 'Sign in', s: 'cloud backup', a: function () {
        C.UI.closeSheet();
        var m = C.$('#accountModal');
        if (m) m.classList.remove('hide');
        else C.toast('Sign-in is unavailable');
      } },
      { t: 'Erase everything', s: 'this device only', a: eraseAll }
    ];
  }

  function storageUse() {
    var n = 0;
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf('classic2_') === 0) n += (localStorage.getItem(k) || '').length;
      });
    } catch (e) { }
    return C.fmtBytes(n);
  }

  function exportData() {
    var blob = new Blob([JSON.stringify({
      cfg: S.cfg, turns: S.turns, files: S.files, mem: S.mem,
      lessons: S.lessons, instr: S.instr, mcp: S.mcp, threads: C.load('threads', [])
    }, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'classic-backup.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1200);
    C.toast('Backup downloaded');
  }

  function clearChat() {
    if (!confirm('Clear this conversation? Files stay.')) return;
    S.turns = [];
    C.persist();
    if (C.Shell) C.Shell.saveActive();
    C.UI.renderThread();
    C.toast('Chat cleared');
  }

  function deleteAll() {
    if (!confirm('Delete every chat in this browser?')) return;
    C.save('threads', []);
    C.save('active', '');
    S.turns = [];
    C.persist();
    C.UI.closeSheet();
    if (C.Shell) C.Shell.newThread('');
    C.toast('All chats deleted');
  }

  function eraseAll() {
    if (!confirm('Erase every key, file, memory and chat on this device?')) return;
    Object.keys(localStorage).forEach(function (k) {
      if (k.indexOf('classic2_') === 0) localStorage.removeItem(k);
    });
    location.reload();
  }

  function openProfile() {
    var other = C.$('#accountModal');
    if (other) other.classList.add('hide');
    var sheet = C.UI.openSheet();
    var head = el('div', 'pf-head');
    var av = el('div', 'pf-av', (String(S.cfg.name || 'C').trim().charAt(0) || 'C').toUpperCase());
    head.appendChild(av);
    var info = el('div', 'pf-info');
    info.appendChild(el('b', null, String(S.cfg.name || '').trim() || 'Your profile'));
    info.appendChild(el('span', 'hx-sub', C.modelName(S.cfg) + ' · ' + (C.isFree(S.cfg) ? 'free' : 'paid')));
    head.appendChild(info);
    sheet.appendChild(head);
    profileRows().forEach(function (r) {
      var row = el('button', 'pf-row');
      row.type = 'button';
      var txt = el('div', 'pf-txt');
      txt.appendChild(el('b', null, r.t));
      txt.appendChild(el('span', 'hx-sub', r.s));
      row.appendChild(txt);
      var arrow = el('span', 'pf-arrow');
      arrow.innerHTML = C.iconHTML('arrow');
      row.appendChild(arrow);
      row.onclick = r.a;
      sheet.appendChild(row);
    });
  }

  function version() {
    return C.load('ver', '2026.12.08');
  }

  function banner(text) {
    var b = C.$('#updateBanner');
    var t = C.$('#updateText');
    if (!b || !t) return;
    t.textContent = text;
    b.classList.remove('hide');
    var c = C.$('#updateClose');
    if (c) c.onclick = function () { b.classList.add('hide'); };
  }

  function checkUpdate() {
    var seen = C.load('ver', '');
    fetch('version.json?t=' + Date.now()).then(function (r) {
      if (!r.ok) throw new Error('no version file');
      return r.json();
    }).then(function (j) {
      if (!j || !j.version) throw new Error('bad version');
      C.save('ver', j.version);
      if (seen && seen !== j.version) banner('Updated to ' + j.version + (j.notes && j.notes[0] ? ' · ' + j.notes[0] : ''));
    }).catch(function () { });
  }

  function init() {
    renderSuggest();
    var orb = C.$('#orb');
    if (orb) {
      orb.style.cursor = 'pointer';
      orb.onclick = goHome;
      orb.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); } };
    }
    var profileBtn = C.$('#accountBtn');
    if (profileBtn) {
      profileBtn.onclick = function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        openProfile();
      };
    }
    var modelsBtn = C.$('#modelChip');
    if (modelsBtn) {
      modelsBtn.onclick = function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        openModels();
      };
    }
    document.addEventListener('click', function (e) {
      var chip = e.target.closest && e.target.closest('.mchip.on');
      if (!chip) return;
      e.preventDefault();
      e.stopPropagation();
      openModels();
    }, true);
    checkUpdate();
  }

  C.Plus = {
    init: init,
    openPrompts: openPrompts,
    openProfile: openProfile,
    openModels: openModels,
    renderSuggest: renderSuggest,
    checkUpdate: checkUpdate,
    prompts: PROMPTS
  };
})(window.C);
