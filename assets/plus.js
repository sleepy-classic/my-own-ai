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
    'Design a pricing page'
  ];

  function fill(text) {
    var inp = C.$('#in');
    if (!inp) return;
    inp.value = text;
    inp.dispatchEvent(new Event('input'));
    inp.focus();
  }

  function goHome() {
    if (C.Shell) C.Shell.goHome();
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
    var more = el('button', 'sg-chip sg-more', 'All prompts');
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
    var prov = C.PROVIDERS[S.cfg.provider] || {};
    var ready = !!C.keyFor(S.cfg) || !!prov.keyless || (prov.oauth && C.Pollinations && C.Pollinations.connected());
    return [
      { g: 'ACCOUNT' },
      { t: 'Your name', s: String(S.cfg.name || '').trim() || 'not set', a: function () { C.UI.settings(); } },
      { t: 'Model', s: C.modelName(S.cfg), a: openModels },
      { t: 'Connection', s: ready ? 'ready' : 'needs a key', a: openSettings },
      { t: 'Email', s: C.Auth && C.Auth.current() ? C.Auth.current().email : 'not signed in', a: function () {
        C.UI.closeSheet();
        if (C.Auth && C.Auth.current()) C.Auth.showProfile();
        else if (C.Auth) C.Auth.showGate();
      } },
      { t: 'Connect Home Screen app', s: 'Pair this iPhone app with your signed-in browser', a: function () {
        C.UI.closeSheet();
        if (C.Auth && C.Auth.current() && C.Auth.showHandoffCode) C.Auth.showHandoffCode();
        else if (C.Auth) C.Auth.showGate();
      } },
      { g: 'PLAN' },
      { t: 'Your plan', s: C.Tiers ? C.Tiers.label() : 'Free', a: function () {
        C.UI.closeSheet();
        openPlans();
      } },
      { g: 'THIS DEVICE' },
      { t: 'Theme', s: C.getTheme(), a: function () { C.UI.themePicker(); } },
      { t: 'Chats', s: 'all conversations', a: function () { C.Shell.openThreads(); } },
      { t: 'Connectors', s: (S.mcp || []).length + ' MCP servers', a: function () { C.UI.closeSheet(); C.UI.showView('conn'); } },
      { t: 'Memory', s: (S.mem || []).length + ' facts', a: function () { C.UI.closeSheet(); C.UI.showView('mem'); } },
      { t: 'Prompt library', s: PROMPTS.length + ' prompts', a: openPrompts },
      { t: 'Workspace', s: Object.keys(S.files || {}).length + ' files', a: function () { C.UI.closeSheet(); C.UI.showView('build'); } },
      { t: 'Tools', s: C.Tools.count() + ' available', a: function () { C.UI.closeSheet(); C.UI.showView('conn'); } },
      { t: 'Storage', s: storageUse(), a: function () { C.toast('Stored in this browser only'); } },
      { g: 'ABOUT' },
      { t: 'Version', s: version(), a: checkUpdate },
      { t: 'Update check', s: 'look for a newer build', a: checkUpdate },
      { t: 'Source', s: 'github.com/sleepy-classic/my-own-ai', a: function () { window.open('https://github.com/sleepy-classic/my-own-ai', '_blank'); } },
      { t: 'Licence', s: 'source-available, all rights reserved', a: function () { C.toast('Viewing only — no reuse'); } },
      { t: 'Sign out', s: 'end your Classic account session', a: function () {
        C.UI.closeSheet();
        if (C.Auth) C.Auth.signOut();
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
      if (r.g) {
        sheet.appendChild(el('div', 'pf-cat', r.g));
        return;
      }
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

  function openMenu() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Menu'));
    sheet.appendChild(el('p', 'sd', 'Every part of Classic in one place. Pick a category.'));
    var a = C.load('threads', []);
    if (!Array.isArray(a)) a = [];
    var cats = [
      { g: 'START', rows: [
        { t: 'Home', s: 'greeting and widgets', a: function () { C.UI.closeSheet(); goHome(); } },
        { t: 'New chat', s: 'start from a blank composer', a: function () { C.UI.closeSheet(); C.Shell.newThread(S.proj || ''); } },
        { t: 'Chats', s: a.length + ' saved conversations', a: function () { C.UI.closeSheet(); C.Shell.openThreads(); } }
      ] },
      { g: 'WORK', rows: [
        { t: 'Workspace', s: Object.keys(S.files || {}).length + ' files, previewed live', a: function () { C.UI.closeSheet(); C.UI.showView('build'); } },
        { t: 'Connectors', s: (S.mcp || []).length + ' MCP servers', a: function () { C.UI.closeSheet(); C.UI.showView('conn'); } },
        { t: 'Prompt library', s: PROMPTS.length + ' starting points', a: function () { C.UI.closeSheet(); openPrompts(); } }
      ] },
      { g: 'MIND', rows: [
        { t: 'Memory', s: (S.mem || []).length + ' facts about you', a: function () { C.UI.closeSheet(); C.UI.showView('mem'); } },
        { t: 'Guides', s: 'connect a model step by step', a: function () { C.UI.closeSheet(); C.UI.showView('guide'); } },
        { t: 'Tools', s: C.Tools.count() + ' available to the model', a: function () { C.UI.closeSheet(); C.UI.showView('conn'); } }
      ] },
      { g: 'AUTOMATIONS', rows: [
        { t: 'Reminders and checklist', s: 'runs while a Classic tab is open', a: function () { C.UI.closeSheet(); C.Automations.open(); } },
        { t: 'Notifications', s: ('Notification' in window && Notification.permission === 'granted') ? 'on' : 'off — turn them on', a: function () { C.UI.closeSheet(); C.Automations.open(); } }
      ] },
      { g: 'THIS DEVICE', rows: [
        { t: 'Profile', s: 'name, account and sync', a: function () { C.UI.closeSheet(); openProfile(); } },
        { t: 'Theme', s: C.getTheme() + ' right now', a: function () { C.UI.closeSheet(); if (C.Settings) C.Settings.open('appearance'); else C.UI.themePicker(); } },
        { t: 'Settings', s: 'models, appearance and workspace', a: function () { C.UI.closeSheet(); if (C.Settings) C.Settings.open('general'); else openSettings(); } }
      ] }
    ];
    cats.forEach(function (cat) {
      sheet.appendChild(el('div', 'st-cat', cat.g));
      cat.rows.forEach(function (r) {
        var row = el('button', 'st-row');
        row.type = 'button';
        var txt = el('div', 'st-txt');
        txt.appendChild(el('b', null, r.t));
        txt.appendChild(el('span', 'hx-sub', r.s));
        row.appendChild(txt);
        var arrow = el('span', 'pf-arrow');
        arrow.innerHTML = C.iconHTML('arrow');
        row.appendChild(arrow);
        row.onclick = r.a;
        sheet.appendChild(row);
      });
    });
  }

  function specialistChoices() {
    var out = [];
    Object.keys(C.PROVIDERS).forEach(function (k) {
      if (k === 'custom' || k === 'instant') return;
      var p = C.PROVIDERS[k];
      if (!p.keyless && !C.keyFor({ provider: k, keys: S.cfg.keys || {}, key: '' })) return;
      (p.models || []).forEach(function (m) { out.push({ provider: k, model: m.id, label: p.label + ' · ' + m.name }); });
    });
    return out;
  }

  function openTeam() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Model team'));
    sheet.appendChild(el('p', 'sd', 'Classic leads every chat. It can hand a design, code or review sub-task to a specialist model you choose here. Only models with a saved key are listed.'));
    S.cfg.team = S.cfg.team || {};
    var choices = specialistChoices();
    [['design', 'Design', 'layout, look, copy'], ['code', 'Code', 'writing and fixing files'], ['review', 'Review', 'bugs, gaps, risks']].forEach(function (r) {
      sheet.appendChild(el('div', 'st-cat', r[1].toUpperCase() + ' · ' + r[2]));
      var sel = el('select');
      sel.className = 'sel';
      var none = el('option', null, 'Off — Classic does it itself');
      none.value = '';
      sel.appendChild(none);
      choices.forEach(function (c, i) {
        var o = el('option', null, c.label);
        o.value = String(i);
        sel.appendChild(o);
      });
      var cur = S.cfg.team[r[0]];
      sel.value = '';
      choices.forEach(function (c, i) {
        if (cur && cur.provider === c.provider && cur.model === c.model) sel.value = String(i);
      });
      sel.onchange = function () {
        var c = choices[Number(sel.value)];
        if (c) S.cfg.team[r[0]] = { provider: c.provider, model: c.model };
        else delete S.cfg.team[r[0]];
        C.persist();
        C.toast(r[1] + ' specialist ' + (c ? 'set to ' + c.label : 'turned off'));
      };
      sheet.appendChild(sel);
    });
    if (!choices.length) sheet.appendChild(el('p', 'mini', 'Save a key for a provider in Setup first, then come back here.'));
  }

  function openPlans() {
    var sheet = C.UI.openSheet();
    var current = C.Tiers ? C.Tiers.current() : 'free';
    var enforced = C.Tiers && C.Tiers.source() === 'server';
    sheet.appendChild(el('h3', null, 'Your plan'));
    sheet.appendChild(el('p', 'sd', enforced
      ? 'Free covers everything you need to build. Pro adds the tools that save time every day.'
      : 'This copy runs on its own, with no server, so every feature is unlocked and there is nothing to buy here.'));
    var tiers = [
      { id: 'free', name: 'Free', note: 'Chat, workspace, verifier, 3 version snapshots, 1 project.' },
      { id: 'pro', name: 'Pro', note: 'Per-file diff review, unlimited projects, publish, full history, auto routing, cost meter, prompt enhancer, project brief, team presets.' }
    ];
    if (!enforced) {
      tiers = [{ id: 'owner', name: 'Owner of this copy', note: 'Every feature on. A self-hosted copy has no server to check a plan against, so nothing is locked.' }];
    }
    tiers.forEach(function (t) {
      var row = el('div', 'st-row' + (t.id === current ? ' on' : ''));
      var txt = el('div', 'st-txt');
      txt.appendChild(el('b', null, t.name + (t.id === current ? ' · current' : '')));
      txt.appendChild(el('span', 'hx-sub', t.note));
      row.appendChild(txt);
      sheet.appendChild(row);
    });
    var paid = C.Tiers && C.Tiers.isPaid && C.Tiers.isPaid();
    if (enforced && !paid) {
      sheet.appendChild(el('div', 'st-cat', 'UNLOCK PRO'));
      sheet.appendChild(el('p', 'mini', 'Paste the licence code you were sent after paying, or the Stripe checkout id (cs_…) once payment is complete. It is checked on the server and cannot be faked here.'));
      var codeIn = el('input');
      codeIn.placeholder = 'PRO-XXXXXX-… or cs_…';
      codeIn.autocomplete = 'off';
      codeIn.spellcheck = false;
      sheet.appendChild(codeIn);
      var ur = el('div', 'sact');
      var unlock = el('button', 'btn sm', 'Unlock Pro');
      unlock.onclick = function () {
        var v = codeIn.value.trim();
        if (!v) { codeIn.focus(); return; }
        unlock.disabled = true;
        unlock.textContent = 'Checking…';
        C.Tiers.redeem(v).then(function () {
          C.UI.closeSheet();
          C.toast('Pro unlocked');
        }).catch(function (e) {
          unlock.disabled = false;
          unlock.textContent = 'Unlock Pro';
          C.toast(e.message || 'That did not unlock Pro');
        });
      };
      ur.appendChild(unlock);
      sheet.appendChild(ur);
    }
    if (enforced && paid) {
      var lic = C.Tiers.licence && C.Tiers.licence();
      sheet.appendChild(el('p', 'mini', 'Pro is active on this account' +
        (lic && lic.kind ? ' (' + lic.kind + ')' : '') + ', verified by the server.'));
    }
    sheet.appendChild(el('p', 'mini', enforced
      ? 'Your plan comes from your account on the server, so it cannot be changed in this browser. Only the owner sets plans there.'
      : 'This copy has no server, so the plan above is a local switch and is not enforced: anyone can open Pro here. Real plans need the app hosted with its server and the owner set in the server environment.'));
    if (C.Tiers && C.Tiers.isOwner()) {
      sheet.appendChild(el('div', 'st-cat', 'OWNER'));
      sheet.appendChild(el('p', 'mini', 'You are the owner on this server. Pro comes from the PRO_LOGINS environment variable, owner from OWNER_LOGIN, and gift codes are signed by the server. Plans are changed where the server runs, never from this browser.'));
      var gr = el('div', 'sact');
      var make = el('button', 'btn ghost sm', 'Create a gift code');
      make.onclick = function () {
        make.disabled = true;
        make.textContent = 'Creating…';
        fetch('api/gift', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            make.disabled = false;
            make.textContent = 'Create a gift code';
            if (!j || !j.code) throw new Error((j && j.error) || 'No code returned');
            C.copy(j.code);
            C.toast('Gift code copied: ' + j.code);
          })
          .catch(function (e) {
            make.disabled = false;
            make.textContent = 'Create a gift code';
            C.toast(e.message || 'Could not create a code');
          });
      };
      gr.appendChild(make);
      sheet.appendChild(gr);
    }
  }

  function openSettings() {
    var sheet = C.UI.openSheet();
    var p = C.PROVIDERS[S.cfg.provider] || {};
    var key = C.keyFor(S.cfg) || '';
    var ready = !!key || !!p.keyless || (p.oauth && C.Pollinations && C.Pollinations.connected());
    sheet.appendChild(el('h3', null, 'Setup'));
    sheet.appendChild(el('p', 'sd', 'Everything here stays in this browser. Three things matter: a model, a key, and how it looks.'));

    sheet.appendChild(el('div', 'st-cat', '01 · MODEL'));
    var modelRow = el('button', 'st-row');
    modelRow.type = 'button';
    var mtxt = el('div', 'st-txt');
    mtxt.appendChild(el('b', null, C.modelName(S.cfg)));
    mtxt.appendChild(el('span', 'hx-sub', (p.label || 'no provider') + ' · ' + (C.isFree(S.cfg) ? 'free model' : 'paid model')));
    modelRow.appendChild(mtxt);
    modelRow.appendChild(el('span', 'st-pill' + (C.isFree(S.cfg) ? ' ok' : ''), C.isFree(S.cfg) ? 'FREE' : 'PAID'));
    modelRow.onclick = openModels;
    sheet.appendChild(modelRow);

    sheet.appendChild(el('div', 'st-cat', '02 · KEY'));
    var state = el('div', 'st-state' + (ready ? ' ok' : ''));
    state.appendChild(el('span', 'st-dot'));
    state.appendChild(el('span', null, ready ? (p.keyless ? 'No key needed for ' + (p.label || 'this provider') : 'Key ready for ' + (p.label || 'this provider')) : 'No key yet — pick a provider and paste one'));
    sheet.appendChild(state);
    var keyIn = el('input');
    keyIn.type = 'password';
    keyIn.placeholder = p.hint || 'paste your key';
    keyIn.value = p.oauth ? (S.cfg.pollinationsAppKey || '') : key;
    keyIn.autocomplete = 'off';
    keyIn.spellcheck = false;
    sheet.appendChild(keyIn);
    var row = el('div', 'sact');
    var save = el('button', 'btn sm', 'Save key');
    save.onclick = function () {
      if (p.oauth) S.cfg.pollinationsAppKey = keyIn.value.trim();
      else C.setKey(S.cfg, S.cfg.provider, keyIn.value.trim());
      C.persist();
      C.UI.updateChip();
      C.UI.renderModelBar();
      openSettings();
      C.toast('Key saved');
    };
    row.appendChild(save);
    if (p.keys) {
      var get = el('a', 'btn ghost sm', 'Get a key');
      get.href = p.keys;
      get.target = '_blank';
      get.rel = 'noopener noreferrer';
      row.appendChild(get);
    }
    sheet.appendChild(row);
    if (p.keys) {
      sheet.appendChild(el('p', 'mini', p.keys.replace(/^https?:\/\//, '') + ' — open it, create a key, paste it above. ' +
        (p.oauth ? 'This one connects your account.' : 'Free tiers are rate-limited, paid keys bill per token.')));
    }

    sheet.appendChild(el('div', 'st-cat', '03 · LOOK'));
    var team = el('button', 'st-row');
    team.type = 'button';
    var ttxt = el('div', 'st-txt');
    ttxt.appendChild(el('b', null, 'Model team'));
    var teamBits = ['design', 'code', 'review'].filter(function (r) { return S.cfg.team && S.cfg.team[r]; }).length;
    ttxt.appendChild(el('span', 'hx-sub', teamBits ? teamBits + ' of 3 specialists set' : 'let Classic hand off design, code and review'));
    team.appendChild(ttxt);
    team.appendChild(el('span', 'st-pill', 'EDIT'));
    team.onclick = openTeam;
    sheet.appendChild(team);
    var look = el('button', 'st-row');
    look.type = 'button';
    var ltxt = el('div', 'st-txt');
    ltxt.appendChild(el('b', null, 'Theme'));
    ltxt.appendChild(el('span', 'hx-sub', C.getTheme() + ' · black and grey by default'));
    look.appendChild(ltxt);
    look.appendChild(el('span', 'st-pill', 'CHANGE'));
    look.onclick = function () { C.UI.themePicker(); };
    sheet.appendChild(look);

    sheet.appendChild(el('div', 'st-cat', '04 · AUTOMATIONS'));
    var auto = el('button', 'st-row');
    auto.type = 'button';
    var atxt = el('div', 'st-txt');
    atxt.appendChild(el('b', null, 'Reminders and checklist'));
    atxt.appendChild(el('span', 'hx-sub', 'notifications, reminders, a daily checklist'));
    auto.appendChild(atxt);
    auto.appendChild(el('span', 'st-pill', 'OPEN'));
    auto.onclick = function () { C.UI.closeSheet(); C.Automations.open(); };
    sheet.appendChild(auto);

    var art = el('button', 'st-row');
    art.type = 'button';
    var artxt = el('div', 'st-txt');
    artxt.appendChild(el('b', null, 'Artifacts'));
    artxt.appendChild(el('span', 'hx-sub', 'preview, copy or download anything built'));
    art.appendChild(artxt);
    art.appendChild(el('span', 'st-pill', 'OPEN'));
    art.onclick = function () { C.UI.closeSheet(); C.Artifacts.open(); };
    sheet.appendChild(art);

    sheet.appendChild(el('div', 'st-cat', '05 · DATA'));
    [['Your name', String(S.cfg.name || '').trim() || 'not set', function () {
      var name = prompt('What should Classic call you?', String(S.cfg.name || ''));
      if (name === null) return;
      S.cfg.name = name.trim().slice(0, 32);
      C.persist();
      openSettings();
    }], ['Export a backup', 'conversations, files, memory', exportData],
      ['Clear this chat', 'keep the files', clearChat],
      ['Delete all chats', 'cannot be undone', deleteAll],
      ['Erase everything', 'this device only', eraseAll]].forEach(function (o) {
      var r = el('button', 'st-row');
      r.type = 'button';
      var t = el('div', 'st-txt');
      t.appendChild(el('b', null, o[0]));
      t.appendChild(el('span', 'hx-sub', o[1]));
      r.appendChild(t);
      var arrow = el('span', 'pf-arrow');
      arrow.innerHTML = C.iconHTML('arrow');
      r.appendChild(arrow);
      r.onclick = o[2];
      sheet.appendChild(r);
    });

    sheet.appendChild(el('div', 'st-cat', '06 · ABOUT'));
    sheet.appendChild(el('p', 'mini', 'Classic ' + version() + ' — one AI, real tools. Source-available, all rights reserved.'));
    var about = el('div', 'sact');
    var upd = el('button', 'btn ghost sm', 'Check for updates');
    upd.onclick = checkUpdate;
    var guide = el('button', 'btn ghost sm', 'How to connect');
    guide.onclick = function () { C.UI.closeSheet(); C.UI.showView('guide'); };
    about.appendChild(upd);
    about.appendChild(guide);
    sheet.appendChild(about);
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
    if (profileBtn) profileBtn.onclick = function () {
      if (C.Auth && C.Auth.current()) openProfile();
      else if (C.Auth) C.Auth.showGate();
    };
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
    C.$$('.railbtn[data-act]').forEach(function (b) {
      var act = b.dataset.act;
      b.onclick = function (e) {
        if (e) e.preventDefault();
        if (act === 'menu') openMenu();
        else openSettings();
      };
    });
    var skip = C.$('#authSkip');
    if (skip) skip.onclick = function () {
      if (C.Auth && C.Auth.skipGate) C.Auth.skipGate();
      else C.$('#authGate').classList.add('hide');
    };
    checkUpdate();
  }

  C.Plus = {
    init: init,
    openPrompts: openPrompts,
    openProfile: openProfile,
    openModels: openModels,
    openTeam: openTeam,
    openSettings: openSettings,
    openPlans: openPlans,
    openMenu: openMenu,
    renderSuggest: renderSuggest,
    exportData: exportData,
    checkUpdate: checkUpdate,
    prompts: PROMPTS
  };
})(window.C);
