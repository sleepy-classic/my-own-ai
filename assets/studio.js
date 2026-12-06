/* ============================================================
   classic / studio — command centre, shortcuts, projects, roles
   ============================================================ */
(function (C) {
  'use strict';

  var S = C.state;
  var Studio = C.Studio = { visualEditEnabled: !!C.load('visualEditEnabled', false), runtimeErrors: [] };
  Studio.runtimeReport = function () {
    if (!Studio.runtimeErrors.length) return '';
    return Studio.runtimeErrors.slice(-5).map(function (item) {
      return '[' + item.kind + '] ' + item.message + (item.source ? ' (' + item.source + ':' + item.line + ':' + item.column + ')' : '') + (item.stack ? '\n' + item.stack : '');
    }).join('\n\n');
  };
  Studio.clearRuntimeReport = function () { Studio.runtimeErrors = []; };
  var DEFAULT_SHORTCUTS = ['website', 'game', 'research', 'bot'];
  var ROLES = [
    { id: 'coder', name: 'Coder', label: 'BUILD / DEBUG', desc: 'Plans architecture, writes files and verifies changes.', prompt: 'You are Coder, a practical senior software engineer. Prefer working code, small diffs, clear architecture, tests and truthful verification.' },
    { id: 'tutor', name: 'Tutor', label: 'LEARN / EXPLAIN', desc: 'Teaches step by step and explains the reasoning.', prompt: 'You are Tutor, a patient technical teacher. Explain concepts in plain language, break difficult work into manageable steps, and help the user learn instead of hiding every decision.' },
    { id: 'companion', name: 'Companion', label: 'IDEAS / SUPPORT', desc: 'A thoughtful creative partner for ideas and planning.', prompt: 'You are Companion, a thoughtful and grounded creative partner. Help explore ideas, make useful plans, and keep momentum without empty praise or pretending to be human.' }
  ];

  function el(tag, cls, value) { return C.el(tag, cls, value); }
  function button(label, fn, cls) {
    var b = el('button', cls || 'btn ghost sm', label);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  function section(title, note) {
    var head = el('div', 'studio-section-head');
    var left = el('div');
    left.appendChild(el('h2', '', title));
    if (note) left.appendChild(el('p', '', note));
    head.appendChild(left);
    return head;
  }
  function card(cls) { return el('section', 'studio-card' + (cls ? ' ' + cls : '')); }
  function formatDate(ts) {
    try { return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
    catch (e) { return 'Recently'; }
  }
  function agentState() {
    var state = C.load('studioAgents', {});
    if (!state || typeof state !== 'object') state = {};
    state.active = ROLES.some(function (role) { return role.id === state.active; }) ? state.active : 'coder';
    state.memories = state.memories && typeof state.memories === 'object' ? state.memories : {};
    return state;
  }
  Studio.activeAgent = function () {
    var state = agentState();
    return ROLES.filter(function (role) { return role.id === state.active; })[0] || ROLES[0];
  };
  Studio.agentPrompt = function () {
    var state = agentState();
    var role = Studio.activeAgent();
    var memory = String(state.memories[role.id] || '').trim();
    return role.prompt + (memory ? '\nPrivate notes saved for this role:\n' + memory : '') +
      '\nThis role has separate saved notes. The currently selected provider/model remains the shared inference engine unless the user changes it in Setup.';
  };
  Studio.setAgent = function (id) {
    if (!ROLES.some(function (role) { return role.id === id; })) return;
    var state = agentState();
    state.active = id;
    C.save('studioAgents', state);
    if (document.body.classList.contains('on-home')) Studio.renderHome(C.$('#homeDashboard'));
    C.toast('Switched to ' + Studio.activeAgent().name);
  };

  var WORKSPACES = [
    { id: 'personal', label: 'Personal', detail: 'Everyday ideas and notes' },
    { id: 'build-lab', label: 'Build Lab', detail: 'Websites, apps and games' },
    { id: 'research', label: 'Research', detail: 'Sources, comparisons and plans' },
    { id: 'creative', label: 'Creative', detail: 'Visuals, stories and concepts' },
    { id: 'experiments', label: 'Experiments', detail: 'Try things without clutter' }
  ];
  Studio.activeWorkspace = function () {
    var id = C.load('studioWorkspace', 'build-lab');
    return WORKSPACES.filter(function (workspace) { return workspace.id === id; })[0] || WORKSPACES[1];
  };
  function projectList(all) {
    var rows = C.load('studioProjects', []);
    if (!Array.isArray(rows)) return [];
    if (all) return rows;
    var active = Studio.activeWorkspace().id;
    return rows.filter(function (row) { return (row.workspace || 'build-lab') === active; });
  }
  Studio.recordProject = function () {
    var files = S.files || {};
    if (!Object.keys(files).length) return null;
    var name = String(S.proj || 'Untitled project').trim() || 'Untitled project';
    var rows = projectList(true);
    var workspaceId = Studio.activeWorkspace().id;
    var existing = rows.filter(function (row) { return row.name === name && (row.workspace || 'build-lab') === workspaceId; })[0];
    var kind = Object.keys(files).some(function (p) { return /(^|\/)game\.js$/i.test(p); }) ? 'game' :
      Object.keys(files).some(function (p) { return /discord/i.test(p) || p === 'package.json' && /discord\.js/.test(files[p] || ''); }) ? 'bot' : 'app';
    var item = {
      id: existing ? existing.id : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: name,
      workspace: workspaceId,
      kind: kind,
      files: JSON.parse(JSON.stringify(files)),
      updated: Date.now(),
      fileCount: Object.keys(files).length,
      thumbnail: kind === 'game' ? 'GAME' : kind === 'bot' ? 'BOT' : 'APP'
    };
    rows = [item].concat(rows.filter(function (row) { return row.id !== item.id; })).slice(0, 30);
    try { C.save('studioProjects', rows.slice(0, 20)); }
    catch (error) { C.toast('Project library storage is full. Export a project backup from Studio.'); return null; }
    return item;
  };

  function openProject(project) {
    if (!project || !project.files) return;
    S.proj = project.name || 'Untitled project';
    S.files = JSON.parse(JSON.stringify(project.files));
    C.persist();
    if (C.onFilesChanged) C.onFilesChanged();
    C.UI.showView('build');
    C.UI.refreshPreview();
  }
  Studio.setWorkspace = function (id) {
    if (!WORKSPACES.some(function (workspace) { return workspace.id === id; })) return;
    if (Studio.activeWorkspace().id === id) return;
    if (C.Shell && C.Shell.saveActive) C.Shell.saveActive();
    if (Object.keys(S.files || {}).length) Studio.recordProject();
    C.save('studioWorkspace', id);
    var next = projectList()[0];
    if (next) openProject(next);
    else {
      S.files = {};
      S.proj = '';
      C.persist();
      if (C.onFilesChanged) C.onFilesChanged();
      C.UI.showView('menu');
    }
    if (C.$('#homeDashboard')) Studio.renderHome(C.$('#homeDashboard'));
    if (C.$('#projectDashboard') && !C.$('#v-projects').classList.contains('hide')) Studio.renderProjects(C.$('#projectDashboard'));
    C.toast('Switched to ' + Studio.activeWorkspace().label);
  };

  function workspacePicker() {
    var select = el('select', 'studio-workspace-select');
    select.setAttribute('aria-label', 'Active workspace');
    WORKSPACES.forEach(function (workspace) {
      var option = el('option', '', workspace.label);
      option.value = workspace.id;
      option.selected = workspace.id === Studio.activeWorkspace().id;
      select.appendChild(option);
    });
    select.onchange = function () { Studio.setWorkspace(select.value); };
    return select;
  }

  function saveCurrentProject() {
    if (!Object.keys(S.files || {}).length) {
      C.toast('Build something in Studio first.');
      return;
    }
    var name = prompt('Save this project as', S.proj || 'My project');
    if (!name || !name.trim()) return;
    S.proj = name.trim();
    C.persist();
    var saved = Studio.recordProject();
    C.toast(saved ? 'Saved to your project library' : 'Could not save this project');
    if (C.UI && C.UI.showView) C.UI.showView('projects');
  }

  function runWorkflow(id) {
    if (C.Shell && C.Shell.runWorkflow) C.Shell.runWorkflow(id);
    else C.toast('This workflow is unavailable right now.');
  }
  function shortcuts() {
    var saved = C.load('studioShortcuts', null);
    if (!Array.isArray(saved)) saved = DEFAULT_SHORTCUTS.slice();
    var all = C.Shell && C.Shell.workflows ? C.Shell.workflows() : [];
    return saved.map(function (id) { return all.filter(function (item) { return item.id === id; })[0]; }).filter(Boolean).slice(0, 8);
  }
  function editShortcuts() {
    var workflows = C.Shell && C.Shell.workflows ? C.Shell.workflows() : [];
    var saved = C.load('studioShortcuts', null);
    if (!Array.isArray(saved)) saved = DEFAULT_SHORTCUTS.slice();
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', '', 'Personal shortcuts'));
    sheet.appendChild(el('p', 'sd', 'Pick up to eight workflows. They become your one-tap actions on the Command Centre.'));
    var search = el('input');
    search.type = 'search';
    search.placeholder = 'Search workflows…';
    search.setAttribute('aria-label', 'Search workflows');
    sheet.appendChild(search);
    var list = el('div', 'studio-shortcut-picker');
    sheet.appendChild(list);
    function paint() {
      list.textContent = '';
      var q = search.value.toLowerCase().trim();
      workflows.filter(function (item) { return !q || (item.title + ' ' + item.note + ' ' + item.group).toLowerCase().indexOf(q) >= 0; })
        .slice(0, 45).forEach(function (item) {
          var row = el('label', 'studio-picker-row');
          var input = el('input');
          input.type = 'checkbox';
          input.checked = saved.indexOf(item.id) >= 0;
          input.onchange = function () {
            if (input.checked) {
              if (saved.length >= 8) { input.checked = false; C.toast('You can pin up to eight shortcuts.'); return; }
              saved.push(item.id);
            } else saved = saved.filter(function (id) { return id !== item.id; });
          };
          row.appendChild(input);
          var copy = el('span', '');
          copy.appendChild(el('b', '', item.title));
          copy.appendChild(el('small', '', item.note));
          row.appendChild(copy);
          list.appendChild(row);
        });
    }
    search.oninput = paint;
    paint();
    var actions = el('div', 'sact');
    actions.appendChild(button('Save shortcuts', function () {
      C.save('studioShortcuts', saved);
      C.UI.closeSheet();
      Studio.renderHome(C.$('#homeDashboard'));
      C.toast('Shortcuts updated');
    }, 'btn'));
    actions.appendChild(button('Cancel', C.UI.closeSheet, 'btn ghost'));
    sheet.appendChild(actions);
  }

  function editAgentMemories() {
    var state = agentState();
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', '', 'AI role memories'));
    sheet.appendChild(el('p', 'sd', 'Each role keeps its own notes in this browser. The selected model is shared across roles.'));
    var fields = {};
    ROLES.forEach(function (role) {
      sheet.appendChild(el('label', 'fl', role.name + ' memory'));
      var area = el('textarea');
      area.rows = 3;
      area.value = String(state.memories[role.id] || '');
      area.placeholder = 'Notes this role should remember…';
      fields[role.id] = area;
      sheet.appendChild(area);
    });
    var actions = el('div', 'sact');
    actions.appendChild(button('Save memories', function () {
      ROLES.forEach(function (role) { state.memories[role.id] = fields[role.id].value.slice(0, 5000); });
      C.save('studioAgents', state);
      C.UI.closeSheet();
      C.toast('Role memories saved on this device');
    }, 'btn'));
    actions.appendChild(button('Cancel', C.UI.closeSheet, 'btn ghost'));
    sheet.appendChild(actions);
  }

  function dailyBriefing() {
    var today = new Date();
    var day = Math.floor(new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() / 86400000);
    var challenges = [
      'Turn one rough idea into a playable prototype.',
      'Give one existing project a clear finishing touch.',
      'Build a small feature and test it on your phone.',
      'Research one idea and save the best sources.',
      'Clean up one project so someone else can understand it.'
    ];
    var tips = [
      'Start with the smallest version you can actually test.',
      'Save a version before making a risky change.',
      'Check the mobile preview before calling a screen finished.',
      'Ask the AI to run its workspace checks after file changes.',
      'Keep API keys out of project files and public repositories.'
    ];
    return { challenge: challenges[day % challenges.length], tip: tips[(day + 2) % tips.length] };
  }

  function sendPromptToChat(text) {
    C.UI.showView('chat');
    var input = C.$('#in');
    if (!input) return;
    input.value = String(text || '');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  }

  function openKnowledgeVault() {
    var notes = C.load('studioKnowledge', []);
    if (!Array.isArray(notes)) notes = [];
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', '', 'Knowledge Vault'));
    sheet.appendChild(el('p', 'sd', 'Save project decisions, useful references and notes. Search them later and add selected notes to a chat.'));
    var search = el('input');
    search.type = 'search';
    search.placeholder = 'Search saved knowledge…';
    search.setAttribute('aria-label', 'Search the Knowledge Vault');
    sheet.appendChild(search);
    var title = el('input');
    title.placeholder = 'Note title';
    title.maxLength = 100;
    sheet.appendChild(title);
    var body = el('textarea');
    body.rows = 4;
    body.maxLength = 6000;
    body.placeholder = 'Write a project decision, reference, API detail or reusable idea…';
    sheet.appendChild(body);
    var add = button('Save note', function () {
      var cleanTitle = title.value.trim(), cleanBody = body.value.trim();
      if (!cleanTitle || !cleanBody) { C.toast('Add a title and note first.'); return; }
      notes.unshift({ id: 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), title: cleanTitle, body: cleanBody, createdAt: Date.now(), updated: Date.now() });
      notes = notes.slice(0, 80);
      C.save('studioKnowledge', notes);
      title.value = ''; body.value = '';
      paint();
      C.toast('Saved to Knowledge Vault');
    }, 'btn');
    sheet.appendChild(add);
    var list = el('div', 'studio-knowledge-list');
    sheet.appendChild(list);
    function paint() {
      list.textContent = '';
      var q = search.value.toLowerCase().trim();
      var matching = notes.filter(function (note) { return !q || (note.title + ' ' + note.body).toLowerCase().indexOf(q) >= 0; });
      if (!matching.length) list.appendChild(el('p', 'studio-empty', q ? 'No saved notes match that search.' : 'Your vault is empty. Save your first reusable note above.'));
      matching.forEach(function (note) {
        var row = card('studio-knowledge-item');
        row.appendChild(el('b', '', note.title));
        row.appendChild(el('small', 'studio-project-meta', 'Saved ' + formatDate(note.createdAt || note.updated || Date.now())));
        row.appendChild(el('p', '', note.body));
        var actions = el('div', 'studio-project-actions');
        actions.appendChild(button('Use in chat', function () {
          C.UI.closeSheet();
          sendPromptToChat('Use this saved Knowledge Vault note as context for my next task.\n\n' + note.title + '\n' + note.body);
        }, 'btn sm'));
        actions.appendChild(button('Delete', function () {
          notes = notes.filter(function (item) { return item.id !== note.id; });
          C.save('studioKnowledge', notes);
          paint();
        }, 'btn ghost sm'));
        row.appendChild(actions);
        list.appendChild(row);
      });
    }
    search.oninput = paint;
    paint();
    var close = button('Close', C.UI.closeSheet, 'btn ghost');
    sheet.appendChild(close);
  }

  function openAutomations() {
    var rules = C.load('studioAutomations', []);
    if (!Array.isArray(rules)) rules = [];
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', '', 'Automation reminders'));
    sheet.appendChild(el('p', 'sd', 'Create recurring prompts that appear as reminders. Classic must be open in this browser at the scheduled time; iOS may pause background tabs, so these are not server-side or guaranteed push automations.'));
    var title = el('input'); title.placeholder = 'Reminder name'; title.maxLength = 80; sheet.appendChild(title);
    var time = el('input'); time.type = 'time'; time.value = '18:00'; sheet.appendChild(time);
    var repeat = el('select');
    [['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends'], ['monday', 'Every Monday'], ['tuesday', 'Every Tuesday'], ['wednesday', 'Every Wednesday'], ['thursday', 'Every Thursday'], ['friday', 'Every Friday'], ['saturday', 'Every Saturday'], ['sunday', 'Every Sunday']].forEach(function (entry) {
      var option = el('option', '', entry[1]); option.value = entry[0]; repeat.appendChild(option);
    });
    sheet.appendChild(repeat);
    var prompt = el('textarea'); prompt.rows = 3; prompt.maxLength = 4000; prompt.placeholder = 'What should Classic help you work on when this reminder appears?'; sheet.appendChild(prompt);
    sheet.appendChild(button('Save reminder', function () {
      if (!title.value.trim() || !time.value || !prompt.value.trim()) { C.toast('Complete the name, time and task first.'); return; }
      rules.unshift({ id: 'r' + Date.now().toString(36), title: title.value.trim(), time: time.value, repeat: repeat.value, prompt: prompt.value.trim(), enabled: true, updated: Date.now(), lastFired: '' });
      rules = rules.slice(0, 30);
      C.save('studioAutomations', rules);
      title.value = ''; prompt.value = '';
      paint();
      C.toast('Reminder saved on this device');
    }, 'btn'));
    var notify = button('Enable notifications', function () {
      if (!('Notification' in window)) { C.toast('This browser does not support notifications.'); return; }
      Notification.requestPermission().then(function (permission) { C.toast('Notification permission: ' + permission); });
    }, 'btn ghost sm');
    sheet.appendChild(notify);
    var list = el('div', 'studio-automation-list'); sheet.appendChild(list);
    function paint() {
      list.textContent = '';
      if (!rules.length) list.appendChild(el('p', 'studio-empty', 'No reminders yet. Add one above.'));
      rules.forEach(function (rule) {
        var row = el('div', 'studio-version-row');
        var copy = el('div');
        copy.appendChild(el('b', '', rule.title));
        copy.appendChild(el('small', '', rule.time + ' · ' + rule.repeat + ' · ' + (rule.enabled ? 'enabled' : 'paused')));
        row.appendChild(copy);
        row.appendChild(button(rule.enabled ? 'Pause' : 'Enable', function () {
          rule.enabled = !rule.enabled; rule.updated = Date.now(); C.save('studioAutomations', rules); paint();
        }, 'btn ghost sm'));
        row.appendChild(button('Delete', function () {
          rules = rules.filter(function (item) { return item.id !== rule.id; }); C.save('studioAutomations', rules); paint();
        }, 'btn ghost sm'));
        list.appendChild(row);
      });
    }
    paint();
    sheet.appendChild(button('Close', C.UI.closeSheet, 'btn ghost'));
  }

  function automationDayMatches(repeat, day) {
    if (repeat === 'daily') return true;
    if (repeat === 'weekdays') return day >= 1 && day <= 5;
    if (repeat === 'weekends') return day === 0 || day === 6;
    return ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].indexOf(repeat) === day;
  }
  function checkAutomations() {
    if (document.hidden) return;
    var now = new Date();
    var hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    var date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    var rules = C.load('studioAutomations', []);
    if (!Array.isArray(rules) || !rules.length) return;
    var changed = false;
    rules.forEach(function (rule) {
      if (!rule.enabled || rule.time !== hhmm || rule.lastFired === date || !automationDayMatches(rule.repeat, now.getDay())) return;
      rule.lastFired = date;
      rule.updated = Date.now();
      changed = true;
      if ('Notification' in window && Notification.permission === 'granted') {
        var notification = new Notification('Classic · ' + rule.title, { body: 'Your scheduled task is ready. Open Classic to start.' });
        notification.onclick = function () { window.focus(); sendPromptToChat(rule.prompt); notification.close(); };
      } else {
        C.toast('Reminder: ' + rule.title);
      }
    });
    if (changed) C.save('studioAutomations', rules);
  }
  setInterval(checkAutomations, 30000);
  document.addEventListener('visibilitychange', checkAutomations);

  function startBuild() {
    C.Shell.newThread(S.proj || '');
    C.UI.showView('chat');
    var input = C.$('#in');
    if (input) {
      input.value = 'Help me build a complete project. Start with a short plan, then create the actual files, run the workspace checks, fix issues you can verify, and summarize what passed.';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
    }
  }

  Studio.renderHome = function (host) {
    if (!host) return;
    host.textContent = '';
    var root = el('div', 'studio-home');
    var now = new Date();
    var hour = now.getHours();
    var hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    var greeting = el('header', 'studio-welcome');
    var copy = el('div');
    copy.appendChild(el('span', 'studio-kicker', 'CLASSIC / COMMAND CENTRE'));
    copy.appendChild(el('h1', '', hello + '.'));
    copy.appendChild(el('p', '', 'Your next build, saved projects and AI team — in one focused space.'));
    greeting.appendChild(copy);
    var topActions = el('div', 'studio-welcome-actions');
    topActions.appendChild(button('Start a build', startBuild, 'btn'));
    topActions.appendChild(button('Open Studio', function () { C.UI.showView('build'); }, 'btn ghost'));
    greeting.appendChild(topActions);
    root.appendChild(greeting);
    var workspaceLine = el('div', 'studio-workspace-line');
    workspaceLine.appendChild(el('span', 'studio-muted-label', 'ACTIVE WORKSPACE'));
    workspaceLine.appendChild(workspacePicker());
    root.appendChild(workspaceLine);

    var briefing = dailyBriefing();
    var hero = card('studio-hero');
    var heroMain = el('div', 'studio-hero-main');
    heroMain.appendChild(el('span', 'studio-kicker', 'TODAY / YOUR DAILY BRIEFING'));
    heroMain.appendChild(el('h2', '', 'Make progress you can show.'));
    heroMain.appendChild(el('p', '', 'A small, finished step is more useful than ten half-started ideas.'));
    hero.appendChild(heroMain);
    var briefGrid = el('div', 'studio-brief-grid');
    var challenge = el('div', 'studio-brief-item');
    challenge.appendChild(el('span', 'studio-muted-label', 'TODAY’S CHALLENGE'));
    challenge.appendChild(el('b', '', briefing.challenge));
    var tip = el('div', 'studio-brief-item');
    tip.appendChild(el('span', 'studio-muted-label', 'ONE USEFUL TIP'));
    tip.appendChild(el('b', '', briefing.tip));
    briefGrid.appendChild(challenge); briefGrid.appendChild(tip); hero.appendChild(briefGrid);
    root.appendChild(hero);

    var shortcutCard = card();
    var shortcutHead = section('Your shortcuts', 'Pin the actions you use most. The full workflow catalogue lives elsewhere.');
    shortcutHead.appendChild(button('Edit shortcuts', editShortcuts, 'btn ghost sm'));
    shortcutCard.appendChild(shortcutHead);
    var shortcutGrid = el('div', 'studio-shortcut-grid');
    var picks = shortcuts();
    if (!picks.length) shortcutGrid.appendChild(el('p', 'studio-empty', 'No shortcuts yet. Add a few workflows to make this area yours.'));
    picks.forEach(function (item) {
      var tile = el('button', 'studio-shortcut');
      tile.type = 'button';
      tile.appendChild(el('span', 'studio-shortcut-icon', item.icon === 'game' ? '◈' : item.icon === 'globe' ? '◎' : item.icon === 'search' ? '⌕' : '✦'));
      tile.appendChild(el('b', '', item.title));
      tile.appendChild(el('small', '', item.note));
      tile.onclick = function () { runWorkflow(item.id); };
      shortcutGrid.appendChild(tile);
    });
    shortcutCard.appendChild(shortcutGrid);
    root.appendChild(shortcutCard);

    var projects = projectList();
    var projCard = card();
    var projHead = section('Your project library', 'Games and apps saved automatically as you build.');
    projHead.appendChild(button('All projects', function () { C.UI.showView('projects'); }, 'btn ghost sm'));
    projCard.appendChild(projHead);
    if (Object.keys(S.files || {}).length) {
      var saveLine = el('div', 'studio-current-build');
      saveLine.appendChild(el('span', '', (S.proj || 'Current workspace') + ' · ' + Object.keys(S.files).length + ' files'));
      saveLine.appendChild(button('Save current build', saveCurrentProject, 'btn ghost sm'));
      projCard.appendChild(saveLine);
    }
    var projGrid = el('div', 'studio-project-grid');
    projects.slice(0, 3).forEach(function (project) { projGrid.appendChild(projectTile(project, true)); });
    if (!projects.length) projGrid.appendChild(el('p', 'studio-empty', 'Your saved projects will appear here as soon as you build something.'));
    projCard.appendChild(projGrid);
    root.appendChild(projCard);

    var agentCard = card('studio-agent-card');
    var active = Studio.activeAgent();
    var agentHead = section('Your AI team', 'Separate roles and private notes; one shared connected model.');
    agentHead.appendChild(button('Edit role memories', editAgentMemories, 'btn ghost sm'));
    agentCard.appendChild(agentHead);
    var roleGrid = el('div', 'studio-role-grid');
    ROLES.forEach(function (role) {
      var tile = el('button', 'studio-role' + (role.id === active.id ? ' is-active' : ''));
      tile.type = 'button';
      tile.appendChild(el('span', 'studio-muted-label', role.label));
      tile.appendChild(el('b', '', role.name));
      tile.appendChild(el('small', '', role.desc));
      tile.setAttribute('aria-pressed', role.id === active.id ? 'true' : 'false');
      tile.onclick = function () { Studio.setAgent(role.id); };
      roleGrid.appendChild(tile);
    });
    agentCard.appendChild(roleGrid);
    root.appendChild(agentCard);

    var toolsCard = card();
    var toolsHead = section('Your knowledge and automations', 'Reusable project knowledge and reminders that keep useful work moving.');
    toolsCard.appendChild(toolsHead);
    var toolActions = el('div', 'studio-home-tool-actions');
    toolActions.appendChild(button('Knowledge Vault', openKnowledgeVault, 'btn'));
    toolActions.appendChild(button('Automation reminders', openAutomations, 'btn ghost'));
    toolActions.appendChild(button('Review current build', function () {
      sendPromptToChat('Run a quality review of my current project. Inspect the files and preview runtime report, use the workspace test tool, check mobile layout, accessibility, security, and likely edge cases. Fix verified issues, then separate checks that passed from checks you could not run.');
    }, 'btn ghost'));
    toolsCard.appendChild(toolActions);
    root.appendChild(toolsCard);

    var activity = card('studio-activity');
    var aHead = section('Pick up where you left off', 'Your conversation history stays available.');
    aHead.appendChild(button('All chats', function () { C.Shell.openThreads(); }, 'btn ghost sm'));
    activity.appendChild(aHead);
    var conversations = C.load('threads', []);
    if (!Array.isArray(conversations)) conversations = [];
    conversations.slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }).filter(function (t) { return (t.turns || []).length; }).slice(0, 3).forEach(function (thread) {
      var row = button('', function () { C.Shell.switchTo(thread.id); }, 'studio-activity-row');
      row.appendChild(el('b', '', thread.title || 'Untitled chat'));
      row.appendChild(el('small', '', (thread.project || 'Personal') + ' · ' + formatDate(thread.updated || Date.now())));
      row.appendChild(el('span', '', '↗'));
      activity.appendChild(row);
    });
    if (!activity.querySelector('.studio-activity-row')) activity.appendChild(el('p', 'studio-empty', 'No conversations yet. Start a build to begin.'));
    root.appendChild(activity);
    host.appendChild(root);
  };

  async function publishProject(project) {
    if (!project || !project.files) return;
    if (!window.GH) { C.toast('GitHub integration is unavailable.'); return; }
    if (location.hostname === 'sleepy-classic.github.io') {
      C.toast('Opening the secure GitHub publishing session on Render.');
      GH.login();
      return;
    }
    try {
      var connected = await GH.status();
      if (!connected) { GH.login(); return; }
      var result = await GH.repos();
      var repos = result.repos || [];
      if (!repos.length) {
        if (result.installUrl) window.open(result.installUrl, '_blank', 'noopener');
        C.toast('Install the Classic GitHub App on a repository, then publish again.');
        return;
      }
      var choice = prompt('Choose the destination repository number:\n' + repos.map(function (item, index) {
        return (index + 1) + '. ' + item.full_name;
      }).join('\n'));
      var selected = Number(choice) - 1;
      if (!Number.isInteger(selected) || selected < 0 || selected >= repos.length) return;
      var files = Object.keys(project.files).filter(function (path) {
        return path !== '.env' && path.indexOf('.env.') !== 0 && !/\/\.env(?:$|\/)/i.test(path);
      }).map(function (path) { return { path: path, content: String(project.files[path]) }; });
      if (!files.length) { C.toast('There are no publishable project files.'); return; }
      if (files.length > 20) { C.toast('This GitHub connector supports up to 20 files per pull request. Export the project ZIP for a larger project.'); return; }
      if (files.reduce(function (sum, file) { return sum + file.content.length; }, 0) > 400000) {
        C.toast('This project is too large for one GitHub pull request. Export the project ZIP instead.');
        return;
      }
      var tool = GH.tools().filter(function (item) { return item.name === 'github_open_pull_request'; })[0];
      if (!tool) { C.toast('GitHub pull-request publishing is unavailable.'); return; }
      var response = await tool.execute({
        repo: repos[selected].full_name,
        title: 'Publish Classic project: ' + project.name,
        description: 'Project files exported from Classic AI. Review the changes in this branch and merge the pull request to publish. Environment files are excluded.',
        files: files
      });
      C.toast(String(response).slice(0, 180));
    } catch (error) {
      C.toast('Could not publish project: ' + (error.message || 'unknown error'));
    }
  }

  function projectTile(project, compact) {
    var tile = el('article', 'studio-project-tile');
    var thumb = el('div', 'studio-project-thumb ' + (project.kind || 'app'));
    thumb.appendChild(el('span', '', project.thumbnail || String(project.kind || 'APP').toUpperCase()));
    thumb.appendChild(el('i', '', project.fileCount + ' FILES'));
    tile.appendChild(thumb);
    var title = el('b', 'studio-project-name', project.name);
    tile.appendChild(title);
    tile.appendChild(el('small', 'studio-project-meta', 'Updated ' + formatDate(project.updated)));
    var actions = el('div', 'studio-project-actions');
    actions.appendChild(button(compact ? 'Open' : 'Open in Studio', function () { openProject(project); }, 'btn ghost sm'));
    if (project.kind === 'game') actions.appendChild(button('Play', function () { openProject(project); }, 'btn sm'));
    if (project.kind !== 'bot') actions.appendChild(button('Export HTML', function () { openProject(project); C.Workspace.downloadStandalone(); }, 'studio-text-button'));
    actions.appendChild(button('History', function () { showHistory(project.name); }, 'studio-text-button'));
    actions.appendChild(button('Publish PR', function () { publishProject(project); }, 'studio-text-button'));
    tile.appendChild(actions);
    return tile;
  }

  function showHistory(projectName) {
    var versions = C.Workspace.versions(projectName).slice().reverse();
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', '', 'Version history · ' + projectName));
    sheet.appendChild(el('p', 'sd', 'Each saved checkpoint can be compared with the current workspace or restored.'));
    if (!versions.length) sheet.appendChild(el('p', 'studio-empty', 'No version snapshots have been recorded for this project yet.'));
    versions.slice(0, 18).forEach(function (version) {
      var row = el('div', 'studio-version-row');
      var copy = el('div');
      copy.appendChild(el('b', '', version.label));
      copy.appendChild(el('small', '', new Date(version.at).toLocaleString()));
      row.appendChild(copy);
      row.appendChild(button('Compare', function () {
        var current = S.files || {};
        var currentName = S.proj;
        var project = projectList().filter(function (p) { return p.name === projectName; })[0];
        if (project) S.files = JSON.parse(JSON.stringify(project.files || {}));
        var diff = C.Workspace.compareVersion(version.id, projectName);
        S.files = current;
        S.proj = currentName;
        var detail = C.UI.openSheet();
        detail.appendChild(el('h3', '', 'Changes from this version'));
        var pre = el('pre', 'studio-diff', diff);
        detail.appendChild(pre);
        detail.appendChild(button('Close', C.UI.closeSheet, 'btn'));
      }, 'btn ghost sm'));
      row.appendChild(button('Restore', function () {
        var project = projectList().filter(function (p) { return p.name === projectName; })[0];
        if (project) S.files = JSON.parse(JSON.stringify(project.files || {}));
        var restored = C.Workspace.restoreVersion(version.id, projectName);
        if (restored) {
          var rows = projectList();
          var current = rows.filter(function (p) { return p.name === projectName; })[0];
          if (current) { current.files = JSON.parse(JSON.stringify(S.files)); current.updated = Date.now(); current.fileCount = Object.keys(S.files).length; C.save('studioProjects', rows); }
          C.UI.closeSheet();
          C.UI.showView('build');
          C.UI.refreshPreview();
          C.toast('Version restored');
        }
      }, 'btn sm'));
      sheet.appendChild(row);
    });
    sheet.appendChild(button('Close', C.UI.closeSheet, 'btn ghost'));
  }

  function runCustomPrompt(prompt) {
    if (!prompt || !String(prompt).trim()) return;
    if (C.Shell && C.Shell.newThread) C.Shell.newThread('');
    C.UI.showView('chat');
    var input = C.$('#in');
    if (!input) return;
    input.value = String(prompt);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    var form = C.$('#composer');
    if (form && form.requestSubmit) setTimeout(function () { form.requestSubmit(); }, 60);
    else input.focus();
  }

  Studio.renderShortcuts = function (host) {
    if (!host) return;
    host.textContent = '';
    var root = el('div', 'studio-projects-page');
    var head = el('header', 'studio-page-head');
    var copy = el('div');
    copy.appendChild(el('span', 'studio-kicker', 'CLASSIC / PERSONAL ACTIONS'));
    copy.appendChild(el('h1', '', 'Your shortcuts.'));
    copy.appendChild(el('p', '', 'Pin the actions you repeat, create your own one-tap prompts, and keep useful notes close to your work.'));
    head.appendChild(copy);
    head.appendChild(button('Edit pinned workflows', editShortcuts, 'btn ghost'));
    root.appendChild(head);

    var pinnedCard = card();
    pinnedCard.appendChild(section('Pinned workflows', 'Your eight most useful actions, one tap away.'));
    var pinnedGrid = el('div', 'studio-shortcut-grid');
    var pinned = shortcuts();
    if (!pinned.length) pinnedGrid.appendChild(el('p', 'studio-empty', 'No pinned workflows yet. Use Edit pinned workflows to choose from the 100-item library.'));
    pinned.forEach(function (item) {
      var tile = el('button', 'studio-shortcut');
      tile.type = 'button';
      tile.appendChild(el('span', 'studio-shortcut-icon', item.icon === 'game' ? '◈' : item.icon === 'globe' ? '◎' : item.icon === 'search' ? '⌕' : '✦'));
      tile.appendChild(el('b', '', item.title));
      tile.appendChild(el('small', '', item.note));
      tile.onclick = function () { runWorkflow(item.id); };
      pinnedGrid.appendChild(tile);
    });
    pinnedCard.appendChild(pinnedGrid);
    root.appendChild(pinnedCard);

    var customCard = card();
    customCard.appendChild(section('Create a custom shortcut', 'Save your own prompt as a reusable action on this device.'));
    var customName = el('input', 'studio-shortcut-field');
    customName.type = 'text';
    customName.maxLength = 60;
    customName.placeholder = 'Shortcut name';
    var customNote = el('input', 'studio-shortcut-field');
    customNote.type = 'text';
    customNote.maxLength = 120;
    customNote.placeholder = 'Short description';
    var customPrompt = el('textarea', 'studio-shortcut-prompt');
    customPrompt.rows = 4;
    customPrompt.maxLength = 5000;
    customPrompt.placeholder = 'What should Classic do when you tap this shortcut?';
    var customStatus = el('p', 'mini', '');
    customCard.appendChild(customName);
    customCard.appendChild(customNote);
    customCard.appendChild(customPrompt);
    customCard.appendChild(button('Save custom shortcut', function () {
      var name = customName.value.trim(), promptText = customPrompt.value.trim();
      if (!name || !promptText) { customStatus.textContent = 'Add a name and a prompt first.'; return; }
      var rows = C.load('studioCustomShortcuts', []);
      if (!Array.isArray(rows)) rows = [];
      rows.unshift({ id: 'cs' + Date.now().toString(36), name: name, note: customNote.value.trim(), prompt: promptText, createdAt: Date.now() });
      C.save('studioCustomShortcuts', rows.slice(0, 30));
      Studio.renderShortcuts(host);
      C.toast('Custom shortcut saved');
    }, 'btn'));
    customCard.appendChild(customStatus);
    var customRows = C.load('studioCustomShortcuts', []);
    if (!Array.isArray(customRows)) customRows = [];
    var customGrid = el('div', 'studio-shortcut-grid');
    customRows.forEach(function (item) {
      var tile = el('article', 'studio-shortcut studio-custom-shortcut');
      tile.appendChild(el('b', '', item.name));
      tile.appendChild(el('small', '', item.note || 'Custom action'));
      var actions = el('div', 'studio-project-actions');
      actions.appendChild(button('Run', function () { runCustomPrompt(item.prompt); }, 'btn sm'));
      actions.appendChild(button('Delete', function () {
        C.save('studioCustomShortcuts', customRows.filter(function (row) { return row.id !== item.id; }));
        Studio.renderShortcuts(host);
      }, 'studio-text-button'));
      tile.appendChild(actions);
      customGrid.appendChild(tile);
    });
    if (customRows.length) customCard.appendChild(customGrid);
    root.appendChild(customCard);

    var vaultCard = card();
    vaultCard.appendChild(section('Knowledge vault', 'Save decisions, notes and reusable context for future chats.'));
    var noteTitle = el('input', 'studio-shortcut-field');
    noteTitle.placeholder = 'Note title';
    noteTitle.maxLength = 80;
    var noteBody = el('textarea', 'studio-shortcut-prompt');
    noteBody.rows = 4;
    noteBody.maxLength = 4000;
    noteBody.placeholder = 'Save project decisions, useful facts or instructions…';
    vaultCard.appendChild(noteTitle);
    vaultCard.appendChild(noteBody);
    vaultCard.appendChild(button('Save note', function () {
      if (!noteTitle.value.trim() || !noteBody.value.trim()) { C.toast('Add a title and note first.'); return; }
      var notes = C.load('studioKnowledge', []);
      if (!Array.isArray(notes)) notes = [];
      notes.unshift({ id: 'kn' + Date.now().toString(36), title: noteTitle.value.trim(), body: noteBody.value.trim(), at: Date.now() });
      C.save('studioKnowledge', notes.slice(0, 40));
      Studio.renderShortcuts(host);
      C.toast('Note saved to your local Knowledge Vault');
    }, 'btn'));
    var notes = C.load('studioKnowledge', []);
    if (!Array.isArray(notes)) notes = [];
    notes.slice(0, 12).forEach(function (note) {
      var row = el('div', 'studio-version-row');
      var copy = el('div');
      copy.appendChild(el('b', '', note.title));
      copy.appendChild(el('small', '', formatDate(note.at || Date.now())));
      row.appendChild(copy);
      row.appendChild(button('Use in chat', function () {
        runCustomPrompt('Use this saved knowledge as context for my next task.\\n\\n' + note.title + '\\n' + note.body);
      }, 'btn ghost sm'));
      row.appendChild(button('Delete', function () {
        C.save('studioKnowledge', notes.filter(function (item) { return item.id !== note.id; }));
        Studio.renderShortcuts(host);
      }, 'studio-text-button'));
      vaultCard.appendChild(row);
    });
    root.appendChild(vaultCard);

    var automationCard = card();
    automationCard.appendChild(section('Automation builder', 'Create lightweight daily reminders. They run while Classic is open in this browser.'));
    var reminderName = el('input', 'studio-shortcut-field');
    reminderName.placeholder = 'Reminder name';
    reminderName.maxLength = 60;
    var reminderTime = el('input', 'studio-shortcut-field');
    reminderTime.type = 'time';
    reminderTime.setAttribute('aria-label', 'Reminder time');
    var reminderText = el('textarea', 'studio-shortcut-prompt');
    reminderText.rows = 2;
    reminderText.placeholder = 'What should Classic remind you to do?';
    automationCard.appendChild(reminderName);
    automationCard.appendChild(reminderTime);
    automationCard.appendChild(reminderText);
    automationCard.appendChild(button('Save daily reminder', function () {
      if (!reminderName.value.trim() || !reminderTime.value || !reminderText.value.trim()) {
        C.toast('Complete the reminder name, time and message.');
        return;
      }
      var reminders = C.load('studioReminders', []);
      if (!Array.isArray(reminders)) reminders = [];
      reminders.unshift({ id: 'rem' + Date.now().toString(36), name: reminderName.value.trim(), time: reminderTime.value, message: reminderText.value.trim(), enabled: true });
      C.save('studioReminders', reminders.slice(0, 20));
      Studio.renderShortcuts(host);
      C.toast('Daily reminder saved');
    }, 'btn'));
    var reminders = C.load('studioReminders', []);
    if (!Array.isArray(reminders)) reminders = [];
    reminders.forEach(function (reminder) {
      var row = el('div', 'studio-version-row');
      var copy = el('div');
      copy.appendChild(el('b', '', reminder.time + ' · ' + reminder.name));
      copy.appendChild(el('small', '', reminder.message));
      row.appendChild(copy);
      row.appendChild(button('Delete', function () {
        C.save('studioReminders', reminders.filter(function (item) { return item.id !== reminder.id; }));
        Studio.renderShortcuts(host);
      }, 'studio-text-button'));
      automationCard.appendChild(row);
    });
    automationCard.appendChild(el('p', 'mini', 'For reliable reminders, keep this page open and allow notifications. iOS may pause background web apps, so browser reminders are not a guaranteed server-side scheduler.'));
    automationCard.appendChild(button('Enable notifications', function () {
      if (!('Notification' in window)) { C.toast('Notifications are not available in this browser.'); return; }
      Notification.requestPermission().then(function (permission) { C.toast('Notification permission: ' + permission); });
    }, 'btn ghost'));
    root.appendChild(automationCard);
    host.appendChild(root);
  };

  function startReminderClock() {
    if (Studio._reminderTimer) return;
    Studio._reminderTimer = setInterval(function () {
      if (document.hidden) return;
      var now = new Date();
      var time = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      var day = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      var reminders = C.load('studioReminders', []);
      if (!Array.isArray(reminders)) return;
      var changed = false;
      reminders.forEach(function (item) {
        if (!item.enabled || item.time !== time || item.lastFired === day) return;
        item.lastFired = day;
        changed = true;
        if ('Notification' in window && Notification.permission === 'granted') new Notification(item.name, { body: item.message });
        else C.toast('Reminder: ' + item.name);
      });
      if (changed) C.save('studioReminders', reminders);
    }, 30000);
  }
  startReminderClock();

  Studio.renderWorkflows = function (host) {
    if (!host) return;
    host.textContent = '';
    var intro = el('div', 'studio-library-intro');
    intro.appendChild(el('span', 'studio-kicker', 'CLASSIC / WORKFLOW LIBRARY'));
    intro.appendChild(el('h1', '', 'One hundred ways to get moving.'));
    intro.appendChild(el('p', '', 'Search, filter and favourite the actions you need. Pin repeat actions back to your Command Centre.'));
    host.appendChild(intro);
    var library = el('div', 'studio-library-body');
    if (C.Shell && C.Shell.renderMenuLibrary) C.Shell.renderMenuLibrary(library);
    else library.appendChild(el('p', 'studio-empty', 'The workflow library is unavailable.'));
    host.appendChild(library);
  };

  Studio.renderProjects = function (host) {
    if (!host) return;
    host.textContent = '';
    var root = el('div', 'studio-projects-page');
    var head = el('header', 'studio-page-head');
    var copy = el('div');
    copy.appendChild(el('span', 'studio-kicker', 'CLASSIC / PROJECT LIBRARY'));
    copy.appendChild(el('h1', '', 'Everything you build, in one place.'));
    copy.appendChild(el('p', '', 'Open, preview and restore your saved games and apps.'));
    head.appendChild(copy);
    var projectActions = el('div', 'studio-project-page-actions');
    projectActions.appendChild(workspacePicker());
    projectActions.appendChild(button('Open current Studio', function () { C.UI.showView('build'); }, 'btn ghost'));
    head.appendChild(projectActions);
    root.appendChild(head);
    var rows = projectList();
    var grid = el('div', 'studio-project-grid studio-project-grid-large');
    rows.forEach(function (project) { grid.appendChild(projectTile(project, false)); });
    if (!rows.length) grid.appendChild(el('p', 'studio-empty', 'No saved projects yet. Build something in Studio and it will appear here.'));
    root.appendChild(grid);
    if (Object.keys(S.files || {}).length) {
      var current = card('studio-current-project');
      current.appendChild(el('h2', '', 'Current workspace'));
      current.appendChild(el('p', '', (S.proj || 'Untitled project') + ' · ' + Object.keys(S.files).length + ' files'));
      current.appendChild(button('Save to project library', saveCurrentProject, 'btn'));
      root.appendChild(current);
    }
    host.appendChild(root);
  };

  Studio.toggleVisualEdit = function () {
    Studio.visualEditEnabled = !Studio.visualEditEnabled;
    C.save('visualEditEnabled', Studio.visualEditEnabled);
    C.UI.showView('build');
    C.UI.refreshPreview();
    C.toast(Studio.visualEditEnabled ? 'Visual edit enabled · tap an element in the preview' : 'Visual edit disabled');
    var btn = C.$('#btnVisualEdit');
    if (btn) {
      btn.textContent = Studio.visualEditEnabled ? 'Exit visual edit' : 'Visual edit';
      btn.classList.toggle('on', Studio.visualEditEnabled);
    }
  };

  function editSelectedElement(payload) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', '', 'Edit selected element'));
    sheet.appendChild(el('p', 'sd', (payload.tag || 'element') + ' · ' + (payload.selector || 'unknown selector')));
    var details = el('pre', 'studio-selection-meta',
      'Text: ' + (payload.text || '—') + '\n' +
      'Color: ' + ((payload.styles && payload.styles.color) || '—') + '\n' +
      'Background: ' + ((payload.styles && payload.styles.background) || '—') + '\n' +
      'Size: ' + ((payload.styles && payload.styles.width) || '—') + ' × ' + ((payload.styles && payload.styles.height) || '—'));
    sheet.appendChild(details);
    var request = el('textarea');
    request.rows = 3;
    request.placeholder = 'Describe the change, e.g. make this button wider and change its colour.';
    sheet.appendChild(request);
    var actions = el('div', 'sact');
    actions.appendChild(button('Send to Classic', function () {
      var value = request.value.trim();
      if (!value) { C.toast('Describe the visual change first.'); return; }
      C.UI.closeSheet();
      C.UI.showView('chat');
      var input = C.$('#in');
      if (input) {
        input.value = 'Make this targeted visual edit in the current project. Change only the selected element and preserve the rest of the design.\nSelector: ' + payload.selector + '\nElement: ' + payload.tag + '\nCurrent text: ' + (payload.text || '—') + '\nComputed styles: ' + JSON.stringify(payload.styles || {}) + '\nRequested change: ' + value + '\nRead the relevant source files, make the smallest correct edit, then run workspace tests.';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      }
    }, 'btn'));
    actions.appendChild(button('Cancel', C.UI.closeSheet, 'btn ghost'));
    sheet.appendChild(actions);
  }

  window.addEventListener('message', function (event) {
    var preview = C.$('#preview'), inline = C.$('#pvFrame');
    if (!preview || (event.source !== preview.contentWindow && (!inline || event.source !== inline.contentWindow))) return;
    if (!event.data || !event.data.payload) return;
    if (event.data.type === 'classic:runtime-error') {
      var firstRuntimeIssue = Studio.runtimeErrors.length === 0;
      Studio.runtimeErrors.push(event.data.payload);
      Studio.runtimeErrors = Studio.runtimeErrors.slice(-20);
      if (C.$('#buildEmpty')) C.$('#buildEmpty').textContent = 'Preview reported a runtime error. Classic can inspect it with inspect_preview_runtime.';
      if (firstRuntimeIssue) C.toast('Preview runtime error detected');
      return;
    }
    if (event.data.type === 'classic:visual-select') editSelectedElement(event.data.payload);
  });

  // Preserve existing navigation and build/chat functionality while moving the
  // 100-item catalogue into its own view.
  if (C.Shell) C.Shell.renderHome = Studio.renderHome;
})(window.C);
