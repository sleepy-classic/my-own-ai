(function (C) {
  'use strict';

  var S = C.state;
  var THREADS = 'threads';
  var ACTIVE = 'active';
  var atHome = false;

  function uid() { return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function list() {
    var a = C.load(THREADS, null);
    if (!Array.isArray(a)) a = [];
    return a;
  }
  function store(a) { C.save(THREADS, a.slice(0, 60)); }

  function titleOf(turns) {
    for (var i = 0; i < turns.length; i++) {
      if (turns[i].role === 'user') {
        var t = String(turns[i].display || turns[i].text || '').replace(/\s+/g, ' ').trim();
        if (t) return t.length > 46 ? t.slice(0, 43) + '…' : t;
      }
    }
    return 'New chat';
  }

  function activeId() {
    var id = C.load(ACTIVE, '');
    var a = list();
    if (id && a.some(function (t) { return t.id === id; })) return id;
    return a.length ? a[0].id : '';
  }

  function migrate() {
    var a = list();
    if (a.length) return a;
    var id = uid();
    a = [{
      id: id,
      title: titleOf(S.turns || []),
      turns: S.turns || [],
      files: S.files || {},
      project: S.proj || '',
      updated: Date.now()
    }];
    store(a);
    C.save(ACTIVE, id);
    return a;
  }

  function saveActive() {
    var a = migrate();
    var id = activeId();
    var t = a.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    t.turns = (S.turns || []).slice(-80);
    t.files = S.files || {};
    t.project = S.proj || '';
    t.title = titleOf(t.turns);
    t.updated = Date.now();
    a.sort(function (x, y) { return (y.updated || 0) - (x.updated || 0); });
    store(a);
    C.save(ACTIVE, id);
  }

  function newThread(project) {
    saveActive();
    atHome = false;
    document.body.classList.remove('on-home');
    var id = uid();
    var a = list();
    a.unshift({ id: id, title: 'New chat', turns: [], files: {}, project: project || '', updated: Date.now() });
    store(a);
    C.save(ACTIVE, id);
    S.turns = [];
    S.files = {};
    S.proj = project || '';
    C.persist();
    if (C.UI) {
      C.UI.showView('chat');
      C.UI.renderThread();
      C.UI.renderFiles();
      C.UI.refreshPreview();
    }
    var inp = C.$('#in');
    if (inp) setTimeout(function () { inp.focus(); }, 120);
  }

  function switchTo(id) {
    var cur = activeId();
    if (id === cur && !atHome) { C.UI.showView('chat'); return; }
    saveActive();
    atHome = false;
    document.body.classList.remove('on-home');
    var a = list();
    var t = a.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    C.save(ACTIVE, id);
    S.turns = t.turns || [];
    S.files = t.files || {};
    S.proj = t.project || '';
    C.persist();
    C.UI.showView('chat');
    C.UI.renderThread();
    C.UI.renderFiles();
    C.UI.refreshPreview();
  }

  function removeThread(id) {
    var a = list().filter(function (t) { return t.id !== id; });
    store(a);
    if (!a.length) { newThread(''); return; }
    if (id === activeId()) switchTo(a[0].id);
    else renderThreads();
  }

  function renameThread(id, name) {
    var a = list();
    a.forEach(function (t) { if (t.id === id) t.title = name || t.title; });
    store(a);
    renderThreads();
  }

  function greeting() {
    var name = String(S.cfg.name || '').trim();
    return {
      a: 'Hello' + (name ? ', ' + name : ''),
      b: 'Good to see you. What are we building today?'
    };
  }

  function markSeen() {
    C.save('seen_at', Date.now());
  }

  function ago(ts) {
    var d = Math.floor((Date.now() - ts) / 1000);
    if (d < 60) return 'just now';
    if (d < 3600) return Math.floor(d / 60) + 'm ago';
    if (d < 86400) return Math.floor(d / 3600) + 'h ago';
    if (d < 172800) return 'yesterday';
    return Math.floor(d / 86400) + 'd ago';
  }

  function projects() {
    var map = {};
    list().forEach(function (t) {
      var name = String(t.project || '').trim();
      if (!name) return;
      if (!map[name]) map[name] = { name: name, threads: 0, updated: 0, lastId: '', lastTitle: '' };
      map[name].threads++;
      if ((t.updated || 0) >= map[name].updated) {
        map[name].updated = t.updated || 0;
        map[name].lastId = t.id;
        map[name].lastTitle = t.title || 'New chat';
      }
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.updated - a.updated; });
  }

  function el(tag, cls, text) { return C.el(tag, cls, text); }

  function greetingNode(text) {
    var h = el('h1', 'hx-title');
    Array.prototype.forEach.call(text, function (ch, i) {
      var s = el('span', 'ch', ch === ' ' ? '\u00a0' : ch);
      s.style.setProperty('--i', i);
      h.appendChild(s);
    });
    return h;
  }

  function continueCard() {
    var a = list().slice().sort(function (x, y) { return (y.updated || 0) - (x.updated || 0); });
    var t = a.filter(function (x) { return (x.turns || []).length; })[0];
    if (!t) return null;
    var card = el('button', 'hx-continue');
    card.type = 'button';
    var left = el('div', 'hx-c-left');
    left.appendChild(el('span', 'hx-kicker', t.project ? 'WORK ON YOUR PROJECT' : 'PICK UP WHERE YOU LEFT OFF'));
    left.appendChild(el('b', 'hx-c-title', t.project ? t.project : t.title));
    left.appendChild(el('span', 'hx-c-sub', t.title + ' · ' + ago(t.updated)));
    card.appendChild(left);
    var arrow = el('span', 'hx-c-arrow');
    arrow.innerHTML = C.iconHTML('arrow');
    card.appendChild(arrow);
    card.onclick = function () { switchTo(t.id); };
    return card;
  }

  function statTile(label, value, sub) {
    var d = el('div', 'hx-tile');
    d.appendChild(el('span', 'hx-kicker', label));
    d.appendChild(el('b', 'hx-val', value));
    if (sub) d.appendChild(el('span', 'hx-sub', sub));
    return d;
  }

  function threadRow(t) {
    var r = el('div', 'hx-row');
    var ic = el('span', 'hx-row-ic');
    ic.innerHTML = C.iconHTML('chat');
    r.appendChild(ic);
    var open = el('button', 'hx-row-open');
    open.type = 'button';
    var txt = el('div', 'hx-row-txt');
    txt.appendChild(el('b', null, t.title));
    txt.appendChild(el('span', 'hx-sub', (t.project || 'Personal') + ' · ' + ago(t.updated || Date.now())));
    open.appendChild(txt);
    open.onclick = function () { switchTo(t.id); };
    r.appendChild(open);
    var rename = el('button', 'hx-row-del');
    rename.type = 'button';
    rename.innerHTML = C.iconHTML('save');
    rename.title = 'Rename chat';
    rename.onclick = function (e) {
      e.stopPropagation();
      var name = prompt('Rename this chat', t.title);
      if (name && name.trim()) renameThread(t.id, name.trim());
    };
    r.appendChild(rename);
    var del = el('button', 'hx-row-del');
    del.type = 'button';
    del.innerHTML = C.iconHTML('trash');
    del.title = 'Delete chat';
    del.onclick = function (e) {
      e.stopPropagation();
      if (confirm('Delete "' + t.title + '"?')) removeThread(t.id);
    };
    r.appendChild(del);
    return r;
  }

  var MENU_COMMANDS = [
    { id: 'new-chat', group: 'START', title: 'New chat', note: 'Open a fresh conversation', icon: 'plus' },
    { id: 'new-project', group: 'START', title: 'New project', note: 'Give a set of chats a home', icon: 'box' },
    { id: 'continue', group: 'START', title: 'Continue last chat', note: 'Pick up your latest work', icon: 'refresh' },
    { id: 'chats', group: 'START', title: 'All conversations', note: 'Browse every saved chat', icon: 'chat' },
    { id: 'search-chats', group: 'START', title: 'Search conversations', note: 'Find a chat by its title or text', icon: 'search' },
    { id: 'projects', group: 'WORK', title: 'Your projects', note: 'Jump to your project overview', icon: 'grid' },
    { id: 'search-projects', group: 'WORK', title: 'Find a project', note: 'Search your project list', icon: 'search' },
    { id: 'website', group: 'CREATE', title: 'Build a website', note: 'Start with a website brief', icon: 'globe' },
    { id: 'game', group: 'CREATE', title: 'Make a game', note: 'Create a playable browser game', icon: 'game' },
    { id: 'bot', group: 'CREATE', title: 'Build a Discord bot', note: 'Start a bot with real commands', icon: 'bot' },
    { id: 'research', group: 'CREATE', title: 'Research a topic', note: 'Explore a question with sources', icon: 'search' },
    { id: 'writing', group: 'CREATE', title: 'Write something', note: 'Draft, explain or refine text', icon: 'file' },
    { id: 'brainstorm', group: 'CREATE', title: 'Brainstorm ideas', note: 'Turn a rough thought into a plan', icon: 'spark' },
    { id: 'prompts', group: 'CREATE', title: 'Prompt library', note: 'Start from a ready-made brief', icon: 'grid' },
    { id: 'workspace', group: 'WORK', title: 'Workspace', note: 'Open your files and live preview', icon: 'code' },
    { id: 'files', group: 'WORK', title: 'Browse files', note: 'Inspect and edit project files', icon: 'file' },
    { id: 'preview', group: 'WORK', title: 'Live preview', note: 'See what your workspace runs', icon: 'play' },
    { id: 'export-project', group: 'WORK', title: 'Export project', note: 'Download the current workspace', icon: 'download' },
    { id: 'models', group: 'AI & TOOLS', title: 'Model library', note: 'Choose an AI model', icon: 'spark' },
    { id: 'provider', group: 'AI & TOOLS', title: 'Connect an AI provider', note: 'Add or update an API key', icon: 'key' },
    { id: 'connection', group: 'AI & TOOLS', title: 'Connection status', note: 'Check the selected model and key', icon: 'check' },
    { id: 'connectors', group: 'AI & TOOLS', title: 'Connectors', note: 'Manage your MCP servers', icon: 'plug' },
    { id: 'tools', group: 'AI & TOOLS', title: 'Tool directory', note: 'Browse built-in and connected tools', icon: 'grid' },
    { id: 'guides', group: 'LEARN', title: 'Guides & tutorials', note: 'Learn how to connect and build', icon: 'file' },
    { id: 'memory', group: 'PERSONAL', title: 'Your memory', note: 'Review what Classic remembers', icon: 'brain' },
    { id: 'refine-memory', group: 'PERSONAL', title: 'Refine memory', note: 'Improve saved preferences', icon: 'spark' },
    { id: 'profile', group: 'PERSONAL', title: 'Account & profile', note: 'Manage your Classic identity', icon: 'check' },
    { id: 'edit-name', group: 'PERSONAL', title: 'Edit your name', note: 'Change your welcome greeting', icon: 'save' },
    { id: 'themes', group: 'PERSONAL', title: 'Appearance & themes', note: 'Choose the look of Classic', icon: 'palette' },
    { id: 'backup', group: 'PERSONAL', title: 'Download a backup', note: 'Keep a copy of chats and files', icon: 'download' }
  ];

  var MENU_FILTERS = ['ALL', 'START', 'CREATE', 'WORK', 'AI & TOOLS', 'PERSONAL', 'LEARN'];

  function launchPrompt(prompt) {
    newThread(S.proj || '');
    var input = C.$('#in');
    if (!input) return;
    input.value = prompt;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  }

  function runMenuCommand(id) {
    if (id === 'new-chat') return newThread('');
    if (id === 'new-project') {
      var projectName = prompt('Name your project');
      if (projectName && projectName.trim()) newThread(projectName.trim());
      return;
    }
    if (id === 'continue') {
      var latest = list().slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); })
        .filter(function (item) { return (item.turns || []).length; })[0];
      if (latest) switchTo(latest.id);
      else newThread('');
      return;
    }
    if (id === 'chats') return openThreads();
    if (id === 'search-chats') {
      openThreads('');
      setTimeout(function () { var input = C.$('.sheet .hx-list-search'); if (input) input.focus(); }, 70);
      return;
    }
    if (id === 'projects') {
      var section = C.$('#menuProjects');
      if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (id === 'search-projects') {
      openProjects('');
      setTimeout(function () { var input = C.$('.sheet .hx-list-search'); if (input) input.focus(); }, 70);
      return;
    }
    if (id === 'website') return launchPrompt('Build a complete, polished, responsive website. Start by understanding the audience and purpose, then create the actual files and a working preview.');
    if (id === 'game') return launchPrompt('Create a playable browser game with clear controls, a satisfying gameplay loop, scoring, restart and polished feedback.');
    if (id === 'bot') return launchPrompt('Build a Discord bot with useful slash commands, safe permission checks, clear setup instructions and a complete project structure.');
    if (id === 'research') return launchPrompt('Research this topic carefully, compare trustworthy sources, separate facts from assumptions and provide useful source links: ');
    if (id === 'writing') return launchPrompt('Help me write and improve this. Keep the wording natural and clear: ');
    if (id === 'brainstorm') return launchPrompt('Help me brainstorm strong, original ideas. First explore different directions, then explain the best ones and why they work.');
    if (id === 'prompts') return C.Plus && C.Plus.openPrompts();
    if (id === 'workspace' || id === 'files' || id === 'preview') return C.UI.showView('build');
    if (id === 'export-project') return C.Workspace.download();
    if (id === 'models') return C.Plus && C.Plus.openModels();
    if (id === 'provider') return C.Plus && C.Plus.openSettings();
    if (id === 'connection') {
      var provider = C.PROVIDERS[S.cfg.provider] || {};
      var ready = !!provider.keyless || !!C.keyFor(S.cfg) || (provider.oauth && C.Pollinations && C.Pollinations.connected());
      C.toast(ready ? (provider.label || 'AI provider') + ' is connected · ' + C.modelName(S.cfg) : 'No API connection for ' + (provider.label || 'the selected provider') + ' yet.');
      return;
    }
    if (id === 'connectors' || id === 'tools') return C.UI.showView('conn');
    if (id === 'guides') return C.UI.showView('guide');
    if (id === 'memory') return C.UI.showView('mem');
    if (id === 'refine-memory') {
      C.UI.showView('mem');
      setTimeout(function () { var b = C.$('#btnEvolve'); if (b) b.click(); }, 80);
      return;
    }
    if (id === 'profile') return C.Auth && (C.Auth.current() ? C.Auth.showProfile() : C.Auth.showGate());
    if (id === 'edit-name') return C.Plus && C.Plus.openSettings();
    if (id === 'themes') return C.UI.themePicker();
    if (id === 'backup') return C.Plus && C.Plus.exportData ? C.Plus.exportData() : C.toast('Backup export is unavailable.');
  }

  function renderMenuCommands(host) {
    var section = el('section', 'menu-command-center');
    var head = el('div', 'menu-command-head');
    var intro = el('div', '');
    intro.appendChild(el('div', 'hx-kicker', 'COMMAND CENTRE'));
    intro.appendChild(el('h2', '', 'Everything starts here'));
    intro.appendChild(el('p', '', 'Thirty useful shortcuts for creating, organising and configuring your workspace.'));
    head.appendChild(intro);
    head.appendChild(el('span', 'menu-command-count', '30 ACTIONS'));
    section.appendChild(head);

    var searchWrap = el('label', 'menu-search');
    searchWrap.appendChild(C.icon('search'));
    var search = el('input');
    search.type = 'search';
    search.placeholder = 'Search actions, models, projects…';
    search.setAttribute('aria-label', 'Search Menu actions');
    searchWrap.appendChild(search);
    section.appendChild(searchWrap);

    var filters = el('div', 'menu-filters');
    var activeFilter = 'ALL';
    MENU_FILTERS.forEach(function (name) {
      var button = el('button', 'menu-filter' + (name === activeFilter ? ' on' : ''), name === 'AI & TOOLS' ? 'AI & tools' : name.charAt(0) + name.slice(1).toLowerCase());
      button.type = 'button';
      button.onclick = function () {
        activeFilter = name;
        filters.querySelectorAll('.menu-filter').forEach(function (item) { item.classList.remove('on'); });
        button.classList.add('on');
        paint();
      };
      filters.appendChild(button);
    });
    section.appendChild(filters);

    var results = el('div', 'menu-command-grid');
    var empty = el('div', 'menu-no-results hide', 'No matching actions. Try another search.');
    section.appendChild(results);
    section.appendChild(empty);
    var count = el('div', 'menu-results-count', 'Showing 30');
    section.appendChild(count);

    function paint() {
      results.textContent = '';
      var query = search.value.toLowerCase().trim();
      var visible = MENU_COMMANDS.filter(function (item) {
        var matchGroup = activeFilter === 'ALL' || item.group === activeFilter;
        var matchQuery = !query || (item.title + ' ' + item.note + ' ' + item.group).toLowerCase().indexOf(query) >= 0;
        return matchGroup && matchQuery;
      });
      visible.forEach(function (item, index) {
        var card = el('button', 'menu-action-card');
        card.type = 'button';
        card.style.setProperty('--menu-index', index);
        var icon = el('span', 'menu-action-icon');
        icon.innerHTML = C.iconHTML(item.icon);
        card.appendChild(icon);
        var copy = el('span', 'menu-action-copy');
        copy.appendChild(el('b', '', item.title));
        copy.appendChild(el('small', '', item.note));
        card.appendChild(copy);
        var arrow = el('span', 'menu-action-arrow');
        arrow.innerHTML = C.iconHTML('arrow');
        card.appendChild(arrow);
        card.onclick = function () { runMenuCommand(item.id); };
        results.appendChild(card);
      });
      empty.classList.toggle('hide', !!visible.length);
      count.textContent = 'Showing ' + visible.length + (visible.length === 1 ? ' action' : ' actions');
    }
    search.addEventListener('input', paint);
    paint();
    host.appendChild(section);
  }

  function renderHome(host) {
    atHome = true;
    document.body.classList.add('on-home');
    host.textContent = '';
    var ambient = el('div', 'menu-ambient');
    ambient.setAttribute('aria-hidden', 'true');
    for (var sparkle = 0; sparkle < 14; sparkle++) {
      var star = el('i', 'menu-star');
      star.style.setProperty('--star-x', ((sparkle * 37 + 11) % 97) + '%');
      star.style.setProperty('--star-y', ((sparkle * 53 + 7) % 91) + '%');
      star.style.setProperty('--star-delay', ((sparkle % 7) * -0.8) + 's');
      ambient.appendChild(star);
    }
    host.appendChild(ambient);
    var g = greeting();
    var wrap = el('div', 'hx-home menu-home-content');

    var hero = el('div', 'hx-hero menu-hero');
    hero.appendChild(greetingNode(g.a));
    hero.appendChild(el('p', 'hx-sub-line', g.b));
    wrap.appendChild(hero);

    var continuation = continueCard();
    if (continuation) wrap.appendChild(continuation);

    renderMenuCommands(wrap);

    var homeActions = el('div', 'hx-home-actions');
    var newChat = el('button', 'btn', 'New chat');
    newChat.type = 'button';
    newChat.onclick = function () { newThread(''); };
    var newProject = el('button', 'btn ghost', 'New project');
    newProject.type = 'button';
    newProject.onclick = function () {
      var name = prompt('Name your project');
      if (name && name.trim()) newThread(name.trim());
    };
    homeActions.appendChild(newChat);
    homeActions.appendChild(newProject);
    wrap.appendChild(homeActions);

    var live = el('div', 'hx-live');
    var clockCard = el('div', 'hx-clock');
    var ring = el('div', 'hx-ring');
    ring.innerHTML = '<svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="44"/><circle class="prg" cx="50" cy="50" r="44"/></svg>';
    clockCard.appendChild(ring);
    var ctext = el('div', 'hx-clock-txt');
    var hhmm = el('div', 'hx-time', '--:--');
    var secs = el('span', 'hx-secs', ':--');
    hhmm.appendChild(secs);
    ctext.appendChild(el('span', 'hx-kicker', 'LOCAL TIME'));
    ctext.appendChild(hhmm);
    var dateLine = el('span', 'hx-sub', '');
    ctext.appendChild(dateLine);
    clockCard.appendChild(ctext);
    live.appendChild(clockCard);

    var dayCard = el('div', 'hx-tile hx-date');
    dayCard.appendChild(el('span', 'hx-kicker', 'TODAY'));
    var dayBig = el('b', 'hx-val', '');
    dayCard.appendChild(dayBig);
    var daySub = el('span', 'hx-sub', '');
    dayCard.appendChild(daySub);
    live.appendChild(dayCard);

    var batteryCard = el('div', 'hx-tile hx-bat');
    batteryCard.appendChild(el('span', 'hx-kicker', 'THIS DEVICE'));
    var batVal = el('b', 'hx-val', 'online');
    batteryCard.appendChild(batVal);
    var batSub = el('span', 'hx-sub', '');
    batteryCard.appendChild(batSub);
    live.appendChild(batteryCard);
    wrap.appendChild(live);

    function paintClock() {
      var menuView = C.$('#v-menu');
      if (!clockCard.isConnected || document.hidden || !menuView || menuView.classList.contains('hide')) { clearInterval(timer); return; }
      var n = new Date();
      var pad = function (v) { return v < 10 ? '0' + v : String(v); };
      hhmm.firstChild.nodeValue = pad(n.getHours()) + ':' + pad(n.getMinutes());
      secs.textContent = ':' + pad(n.getSeconds());
      dateLine.textContent = n.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
      dayBig.textContent = n.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
      daySub.textContent = n.toLocaleDateString(undefined, { weekday: 'long' });
      var prg = ring.querySelector('.prg');
      if (prg) prg.style.strokeDashoffset = (276.46 * (1 - n.getSeconds() / 60)).toFixed(2);
    }
    var timer = setInterval(paintClock, 1000);
    setTimeout(paintClock, 30);

    var a = list();
    var files = Object.keys(S.files || {}).length;
    var msgs = a.reduce(function (n, t) { return n + (t.turns || []).filter(function (x) { return x.role === 'user'; }).length; }, 0);
    var grid = el('div', 'hx-grid');
    grid.appendChild(statTile('MODEL', C.modelName(S.cfg), C.isFree(S.cfg) ? 'free' : 'paid'));
    grid.appendChild(statTile('CHATS', String(a.length), a.length === 1 ? 'conversation' : 'conversations'));
    grid.appendChild(statTile('FILES', String(files), files ? 'in your workspace' : 'workspace empty'));
    grid.appendChild(statTile('MESSAGES', String(msgs), 'all chats'));
    wrap.appendChild(grid);

    var start = el('div', 'hx-start');
    [
      { t: 'Website', p: 'Build me a landing page for a small coffee roastery called Ember. Warm, editorial, no clutter.' },
      { t: 'Game', p: 'Make me a fast arcade game I can play with one thumb on my phone. Add a combo meter.' },
      { t: 'Discord bot', p: 'Build a Discord bot for a small gaming server: welcome messages, /roll and /poll.' },
      { t: 'Research', p: 'Research the best free tools for a solo developer in 2026, with sources.' }
    ].forEach(function (o) {
      var b = el('button', 'hx-startbtn', o.t);
      b.type = 'button';
      b.onclick = function () {
        newThread(S.proj || '');
        var inp = C.$('#in');
        if (!inp) return;
        inp.value = o.p;
        inp.dispatchEvent(new Event('input'));
        inp.focus();
      };
      start.appendChild(b);
    });
    wrap.appendChild(start);

    var projectItems = projects();
    var projectSection = el('div', 'hx-section');
    projectSection.id = 'menuProjects';
    var projectHead = el('div', 'hx-sec-head');
    projectHead.appendChild(el('div', 'hx-kicker', 'YOUR PROJECTS'));
    var allProjects = el('button', 'hx-more', 'View all');
    allProjects.type = 'button';
    allProjects.onclick = openProjects;
    projectHead.appendChild(allProjects);
    projectSection.appendChild(projectHead);
    if (!projectItems.length) {
      var emptyProject = el('div', 'hx-project-empty');
      emptyProject.appendChild(el('b', null, 'No projects yet'));
      emptyProject.appendChild(el('span', null, 'Create a project to keep its chats and files together.'));
      var startProject = el('button', 'chip', 'Create project');
      startProject.type = 'button';
      startProject.onclick = function () {
        var name = prompt('Name your project');
        if (name && name.trim()) newThread(name.trim());
      };
      emptyProject.appendChild(startProject);
      projectSection.appendChild(emptyProject);
    } else {
      projectItems.slice(0, 3).forEach(function (project) {
        var row = el('button', 'hx-project-row');
        row.type = 'button';
        row.appendChild(el('span', 'hx-project-mark', 'P'));
        var copy = el('span', 'hx-project-copy');
        copy.appendChild(el('b', null, project.name));
        copy.appendChild(el('small', null, project.threads + (project.threads === 1 ? ' chat' : ' chats') + ' · ' + project.lastTitle));
        row.appendChild(copy);
        row.appendChild(el('span', 'hx-c-arrow', '›'));
        row.onclick = function () { if (project.lastId) switchTo(project.lastId); };
        projectSection.appendChild(row);
      });
    }
    wrap.appendChild(projectSection);

    var recent = list().slice().sort(function (x, y) { return (y.updated || 0) - (x.updated || 0); }).slice(0, 5);
    if (recent.length) {
      var sec = el('div', 'hx-section');
      var head = el('div', 'hx-sec-head');
      head.appendChild(el('div', 'hx-kicker', 'KEEP GOING'));
      var all = el('button', 'hx-more', 'See all');
      all.type = 'button';
      all.onclick = openThreads;
      head.appendChild(all);
      sec.appendChild(head);
      recent.forEach(function (t) { sec.appendChild(threadRow(t)); });
      wrap.appendChild(sec);
    }

    host.appendChild(wrap);
  }

  if (navigator.getBattery) {
    navigator.getBattery().then(function (b) {
      var card = document.querySelector('.hx-bat');
      if (!card) return;
      function paint() {
        var v = Math.round(b.level * 100);
        card.querySelector('.hx-val').textContent = v + '%';
        var deviceName = String(S.cfg.name || '').trim();
        card.querySelector('.hx-sub').textContent = b.charging
          ? 'charging' + (deviceName ? ' · ' + deviceName : '')
          : 'battery' + (deviceName ? ' · ' + deviceName : '');
      }
      paint();
      b.addEventListener('levelchange', paint);
      b.addEventListener('chargingchange', paint);
    }).catch(function () { });
  }

  function renderThreads(initialQuery) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Chats & threads'));
    sheet.appendChild(el('p', 'sd', 'Your conversations are saved in this browser. Search them or start a new one.'));
    var search = el('input', 'hx-list-search');
    search.type = 'search';
    search.placeholder = 'Search chats or project names…';
    search.value = initialQuery || '';
    sheet.appendChild(search);
    var a = list().slice().sort(function (x, y) { return (y.updated || 0) - (x.updated || 0); });
    var cur = activeId();
    var rows = [];
    if (!a.length) sheet.appendChild(el('div', 'hx-sub', 'No chats yet.'));
    a.forEach(function (t) {
      var row = threadRow(t);
      if (t.id === cur) row.classList.add('on');
      row.setAttribute('data-search', (t.title + ' ' + (t.project || 'Personal')).toLowerCase());
      sheet.appendChild(row);
      rows.push(row);
    });
    search.oninput = function () {
      var q = search.value.toLowerCase().trim();
      rows.forEach(function (row) {
        row.hidden = q && row.getAttribute('data-search').indexOf(q) < 0;
      });
    };
    if (search.value) search.oninput();
    var actions = el('div', 'sact');
    var newChatButton = el('button', 'btn', 'New chat');
    newChatButton.onclick = function () { C.UI.closeSheet(); newThread(S.proj || ''); };
    var newProjectButton = el('button', 'btn ghost', 'New project');
    newProjectButton.onclick = function () {
      C.UI.closeSheet();
      var name = prompt('Name your project');
      if (name && name.trim()) newThread(name.trim());
    };
    actions.appendChild(newChatButton);
    actions.appendChild(newProjectButton);
    sheet.appendChild(actions);
  }

  function renderProjects(initialQuery) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', null, 'Projects'));
    sheet.appendChild(el('p', 'sd', 'Each project groups its own chats and workspace files.'));
    var search = el('input', 'hx-list-search');
    search.type = 'search';
    search.placeholder = 'Search projects…';
    search.value = initialQuery || '';
    sheet.appendChild(search);
    var host = el('div', 'hx-project-list');
    sheet.appendChild(host);
    var items = projects();
    function paint() {
      host.textContent = '';
      var q = search.value.toLowerCase().trim();
      var visible = items.filter(function (p) {
        return !q || (p.name + ' ' + p.lastTitle).toLowerCase().indexOf(q) >= 0;
      });
      if (!visible.length) host.appendChild(el('div', 'hx-project-empty', 'No matching projects.'));
      visible.forEach(function (p) {
        var row = el('button', 'hx-project-row');
        row.type = 'button';
        row.appendChild(el('span', 'hx-project-mark', 'P'));
        var copy = el('span', 'hx-project-copy');
        copy.appendChild(el('b', null, p.name));
        copy.appendChild(el('small', null, p.threads + (p.threads === 1 ? ' chat' : ' chats') + ' · ' + p.lastTitle));
        row.appendChild(copy);
        row.appendChild(el('span', 'hx-c-arrow', '›'));
        row.onclick = function () { if (p.lastId) switchTo(p.lastId); };
        host.appendChild(row);
      });
    }
    search.oninput = paint;
    paint();
    var actions = el('div', 'sact');
    var make = el('button', 'btn', 'New project');
    make.onclick = function () {
      C.UI.closeSheet();
      var name = prompt('Name your project');
      if (name && name.trim()) newThread(name.trim());
    };
    actions.appendChild(make);
    sheet.appendChild(actions);
  }

  function openProjects(query) { renderProjects(query || ''); }

  function openThreads(query) { renderThreads(query || ''); }

  function paintPreview() {
    var frame = C.$('#pvFrame');
    var empty = C.$('#pvEmpty');
    var url = C.$('#pvUrl');
    if (!frame) return;
    var html = C.Workspace.assemble();
    var entry = C.Workspace.entry();
    if (url) url.textContent = entry || 'preview';
    if (!html) {
      frame.hidden = true;
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    frame.hidden = false;
    frame.srcdoc = html;
  }

  function togglePreview() {
    var panel = C.$('#inlinePreview');
    if (!panel) return;
    var open = panel.classList.toggle('open');
    var btn = C.$('#previewBtn');
    if (btn) btn.classList.toggle('on', open);
    if (open) paintPreview();
  }

  function initIntro() {
    var node = C.$('#intro');
    if (!node) { markSeen(); return; }
    var g = greeting();
    var a = C.$('#introA'), b = C.$('#introB');
    if (a) a.textContent = g.a;
    if (b) b.textContent = g.b;
    document.documentElement.classList.add('intro-lock');
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      node.classList.add('out');
      document.documentElement.classList.remove('intro-lock');
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 620);
    }
    node.onclick = finish;
    setTimeout(finish, 1500);
  }

  function init() {
    migrate();
    if (!S.turns || !S.turns.length) {
      var a = list();
      var id = activeId();
      var t = a.filter(function (x) { return x.id === id; })[0];
      if (t && (t.turns || []).length) {
        S.turns = t.turns;
        S.files = t.files || S.files;
        S.proj = t.project || '';
        if (C.UI) C.UI.renderThread();
      }
    }
    initIntro();
    atHome = true;
    document.body.classList.add('on-home');
    if (C.UI) {
      C.UI.showView('menu');
      C.UI.renderThread();
    }

    var prev = C.$('#previewBtn');
    if (prev) prev.onclick = togglePreview;
    var pvClose = C.$('#pvClose');
    if (pvClose) pvClose.onclick = togglePreview;
    var pvReload = C.$('#pvReload');
    if (pvReload) pvReload.onclick = paintPreview;
    var threadsBtn = C.$('#threadsBtn');
    if (threadsBtn) threadsBtn.onclick = openThreads;
    var newChatBtn = C.$('#newChatBtn');
    if (newChatBtn) newChatBtn.onclick = function () { newThread(S.proj || ''); };
    if (C.Plus) C.Plus.init();

    document.addEventListener('click', function (e) {
      var panel = e.target.closest && e.target.closest('.activity-panel');
      if (!panel) return;
      if (e.target.closest('.activity-toggle')) return;
      panel.classList.toggle('collapsed');
    });

    window.addEventListener('pagehide', saveActive);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { saveActive(); markSeen(); }
    });
  }

  function goHome() {
    saveActive();
    atHome = true;
    document.body.classList.add('on-home');
    C.UI.showView('menu');
  }

  C.Shell = {
    init: init,
    renderHome: renderHome,
    saveActive: saveActive,
    newThread: newThread,
    switchTo: switchTo,
    openThreads: openThreads,
    openProjects: openProjects,
    removeThread: removeThread,
    renameThread: renameThread,
    greeting: greeting,
    projects: projects,
    goHome: goHome,
    isHome: function () { return atHome; }
  };
})(window.C);
