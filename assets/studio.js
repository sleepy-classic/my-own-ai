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
    { id: 'coder', name: 'Builder', label: 'BUILD / FIX', desc: 'Plans the structure, writes files and checks the result.', prompt: 'You are the Builder role, a practical senior software engineer. Prefer working code, small diffs, clear architecture, tests and truthful verification.' },
    { id: 'tutor', name: 'Guide', label: 'STUDY / EXPLAIN', desc: 'Moves through ideas in order and says why each step matters.', prompt: 'You are the Guide role, a patient technical teacher. Explain concepts in plain language, break difficult work into manageable steps, and help the user learn instead of hiding every decision.' },
    { id: 'companion', name: 'Partner', label: 'IDEAS / PLANS', desc: 'A steady partner for early ideas and plans.', prompt: 'You are the Partner role, a thoughtful and grounded creative partner. Help explore ideas, make useful plans, and keep momentum without empty praise or pretending to be human.' }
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
    catch (e) { return 'Not long ago'; }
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
    C.toast('Now working with ' + Studio.activeAgent().name);
  };

  var WORKSPACES = [
    { id: 'personal', label: 'Everyday', detail: 'Notes and small tasks' },
    { id: 'build-lab', label: 'Build room', detail: 'Sites, apps and games' },
    { id: 'research', label: 'Sources', detail: 'Reading, comparisons and notes' },
    { id: 'creative', label: 'Studio', detail: 'Images, stories and drafts' },
    { id: 'experiments', label: 'Sandbox', detail: 'Try ideas, keep them apart' }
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
    catch (error) { C.toast('Project storage is full. Export a backup from Studio.'); return null; }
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
    C.toast('Workspace: ' + Studio.activeWorkspace().label);
  };

  function workspacePicker() {
    var select = el('select', 'studio-workspace-select');
    select.setAttribute('aria-label', 'Current workspace');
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
      C.toast('The workspace is empty. Build something first.');
      return;
    }
    var name = prompt('Name this project', S.proj || 'My project');
    if (!name || !name.trim()) return;
    S.proj = name.trim();
    C.persist();
    var saved = Studio.recordProject();
    C.toast(saved ? 'Project saved' : 'The project did not save');
    if (C.UI && C.UI.showView) C.UI.showView('projects');
  }

  function runWorkflow(id) {
    if (C.Shell && C.Shell.runWorkflow) C.Shell.runWorkflow(id);
    else C.toast('That action is not available now.');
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
    sheet.appendChild(el('h3', '', 'Your quick actions'));
    sheet.appendChild(el('p', 'sd', 'Choose up to eight. They sit on your home screen as one-tap actions.'));
    var search = el('input');
    search.type = 'search';
    search.placeholder = 'Find an action…';
    search.setAttribute('aria-label', 'Search actions');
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
              if (saved.length >= 8) { input.checked = false; C.toast('Eight is the limit for pinned actions.'); return; }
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
    actions.appendChild(button('Keep these', function () {
      C.save('studioShortcuts', saved);
      C.UI.closeSheet();
      Studio.renderHome(C.$('#homeDashboard'));
      C.toast('Quick actions saved');
    }, 'btn'));
    actions.appendChild(button('Back', C.UI.closeSheet, 'btn ghost'));
    sheet.appendChild(actions);
  }

  function editAgentMemories() {
    var state = agentState();
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', '', 'Role notes'));
    sheet.appendChild(el('p', 'sd', 'Each role keeps its own notes on this device. Every role uses the selected model.'));
    var fields = {};
    ROLES.forEach(function (role) {
      sheet.appendChild(el('label', 'fl', role.name + ' notes'));
      var area = el('textarea');
      area.rows = 3;
      area.value = String(state.memories[role.id] || '');
      area.placeholder = 'What should this role keep in mind?';
      fields[role.id] = area;
      sheet.appendChild(area);
    });
    var actions = el('div', 'sact');
    actions.appendChild(button('Save notes', function () {
      ROLES.forEach(function (role) { state.memories[role.id] = fields[role.id].value.slice(0, 5000); });
      C.save('studioAgents', state);
      C.UI.closeSheet();
      C.toast('Notes saved on this device');
    }, 'btn'));
    actions.appendChild(button('Back', C.UI.closeSheet, 'btn ghost'));
    sheet.appendChild(actions);
  }

  function dailyBriefing() {
    var today = new Date();
    var day = Math.floor(new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() / 86400000);
    var challenges = [
      'Turn one rough idea into something you can tap.',
      'Finish one open project to the end.',
      'Build one small feature and try it on your phone.',
      'Look up one question and keep the best sources.',
      'Tidy one project until a stranger can follow it.'
    ];
    var tips = [
      'Make the smallest version you can test today.',
      'Save a checkpoint before a risky change.',
      'Look at the phone preview before you call a screen done.',
      'Ask for the workspace checks after a file change.',
      'Keep API keys out of files and public repositories.'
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
    sheet.appendChild(el('h3', '', 'Notes vault'));
    sheet.appendChild(el('p', 'sd', 'Keep decisions, links and notes. Find them later and send one to a chat.'));
    var search = el('input');
    search.type = 'search';
    search.placeholder = 'Search notes…';
    search.setAttribute('aria-label', 'Search notes');
    sheet.appendChild(search);
    var title = el('input');
    title.placeholder = 'Title';
    title.maxLength = 100;
    sheet.appendChild(title);
    var body = el('textarea');
    body.rows = 4;
    body.maxLength = 6000;
    body.placeholder = 'Write a decision, a link, an API detail or an idea to reuse…';
    sheet.appendChild(body);
    var add = button('Add note', function () {
      var cleanTitle = title.value.trim(), cleanBody = body.value.trim();
      if (!cleanTitle || !cleanBody) { C.toast('Give the note a title and text.'); return; }
      notes.unshift({ id: 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), title: cleanTitle, body: cleanBody, createdAt: Date.now(), updated: Date.now() });
      notes = notes.slice(0, 80);
      C.save('studioKnowledge', notes);
      title.value = ''; body.value = '';
      paint();
      C.toast('Note saved');
    }, 'btn');
    sheet.appendChild(add);
    var list = el('div', 'studio-knowledge-list');
    sheet.appendChild(list);
    function paint() {
      list.textContent = '';
      var q = search.value.toLowerCase().trim();
      var matching = notes.filter(function (note) { return !q || (note.title + ' ' + note.body).toLowerCase().indexOf(q) >= 0; });
      if (!matching.length) list.appendChild(el('p', 'studio-empty', q ? 'No note matches that search.' : 'No notes yet. Add the first one above.'));
      matching.forEach(function (note) {
        var row = card('studio-knowledge-item');
        row.appendChild(el('b', '', note.title));
        row.appendChild(el('small', 'studio-project-meta', 'Saved ' + formatDate(note.createdAt || note.updated || Date.now())));
        row.appendChild(el('p', '', note.body));
        var actions = el('div', 'studio-project-actions');
        actions.appendChild(button('Send to chat', function () {
          C.UI.closeSheet();
          sendPromptToChat('Use this saved note as context for my next task.\n\n' + note.title + '\n' + note.body);
        }, 'btn sm'));
        actions.appendChild(button('Remove', function () {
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
    var close = button('Done', C.UI.closeSheet, 'btn ghost');
    sheet.appendChild(close);
  }

  function openAutomations() {
    var rules = C.load('studioAutomations', []);
    if (!Array.isArray(rules)) rules = [];
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', '', 'Reminders'));
    sheet.appendChild(el('p', 'sd', 'Set a prompt to come back at a chosen time. Classic must be open in this browser, and iOS can pause background tabs, so a time is not guaranteed.'));
    var title = el('input'); title.placeholder = 'What is this for?'; title.maxLength = 80; sheet.appendChild(title);
    var time = el('input'); time.type = 'time'; time.value = '18:00'; sheet.appendChild(time);
    var repeat = el('select');
    [['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends'], ['monday', 'Every Monday'], ['tuesday', 'Every Tuesday'], ['wednesday', 'Every Wednesday'], ['thursday', 'Every Thursday'], ['friday', 'Every Friday'], ['saturday', 'Every Saturday'], ['sunday', 'Every Sunday']].forEach(function (entry) {
      var option = el('option', '', entry[1]); option.value = entry[0]; repeat.appendChild(option);
    });
    sheet.appendChild(repeat);
    var prompt = el('textarea'); prompt.rows = 3; prompt.maxLength = 4000; prompt.placeholder = 'What should Classic ask when the time comes?'; sheet.appendChild(prompt);
    sheet.appendChild(button('Set reminder', function () {
      if (!title.value.trim() || !time.value || !prompt.value.trim()) { C.toast('Add a name, a time and a task.'); return; }
      rules.unshift({ id: 'r' + Date.now().toString(36), title: title.value.trim(), time: time.value, repeat: repeat.value, prompt: prompt.value.trim(), enabled: true, updated: Date.now(), lastFired: '' });
      rules = rules.slice(0, 30);
      C.save('studioAutomations', rules);
      title.value = ''; prompt.value = '';
      paint();
      C.toast('Reminder set on this device');
    }, 'btn'));
    var notify = button('Turn on alerts', function () {
      if (!('Notification' in window)) { C.toast('This browser cannot show alerts.'); return; }
      Notification.requestPermission().then(function (permission) { C.toast('Alerts: ' + permission); });
    }, 'btn ghost sm');
    sheet.appendChild(notify);
    var list = el('div', 'studio-automation-list'); sheet.appendChild(list);
    function paint() {
      list.textContent = '';
      if (!rules.length) list.appendChild(el('p', 'studio-empty', 'No reminders yet. Set one above.'));
      rules.forEach(function (rule) {
        var row = el('div', 'studio-version-row');
        var copy = el('div');
        copy.appendChild(el('b', '', rule.title));
        copy.appendChild(el('small', '', rule.time + ' · ' + rule.repeat + ' · ' + (rule.enabled ? 'on' : 'off')));
        row.appendChild(copy);
        row.appendChild(button(rule.enabled ? 'Hold' : 'Resume', function () {
          rule.enabled = !rule.enabled; rule.updated = Date.now(); C.save('studioAutomations', rules); paint();
        }, 'btn ghost sm'));
        row.appendChild(button('Remove', function () {
          rules = rules.filter(function (item) { return item.id !== rule.id; }); C.save('studioAutomations', rules); paint();
        }, 'btn ghost sm'));
        list.appendChild(row);
      });
    }
    paint();
    sheet.appendChild(button('Done', C.UI.closeSheet, 'btn ghost'));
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
        var notification = new Notification('Classic · ' + rule.title, { body: 'Your reminder is ready. Open Classic to start.' });
        notification.onclick = function () { window.focus(); sendPromptToChat(rule.prompt); notification.close(); };
      } else {
        C.toast('Time for: ' + rule.title);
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
      input.value = 'Help me build a full project. Plan first, then create the files, run the workspace checks, fix what you can prove, and say what passed.';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
    }
  }

  function studioRenderHome(host) {
    host.textContent = '';
    var root = el('div', 'studio-home');
    var now = new Date();
    var hour = now.getHours();
    var hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    var greeting = el('header', 'studio-welcome');
    var copy = el('div');
    copy.appendChild(el('span', 'studio-kicker', 'CLASSIC / HOME'));
    copy.appendChild(el('h1', '', hello + '.'));
    copy.appendChild(el('p', '', 'Projects, chats and tools, in one calm place.'));
    greeting.appendChild(copy);
    var topActions = el('div', 'studio-welcome-actions');
    topActions.appendChild(button('Start building', startBuild, 'btn'));
    topActions.appendChild(button('Open the workspace', function () { C.UI.showView('build'); }, 'btn ghost'));
    greeting.appendChild(topActions);
    root.appendChild(greeting);
    var workspaceLine = el('div', 'studio-workspace-line');
    workspaceLine.appendChild(el('span', 'studio-muted-label', 'CURRENT SPACE'));
    workspaceLine.appendChild(workspacePicker());
    root.appendChild(workspaceLine);

    var briefing = dailyBriefing();
    var hero = card('studio-hero');
    var heroMain = el('div', 'studio-hero-main');
    heroMain.appendChild(el('span', 'studio-kicker', 'TODAY / ONE SMALL STEP'));
    heroMain.appendChild(el('h2', '', 'Finish one small thing.'));
    heroMain.appendChild(el('p', '', 'A finished step beats ten that are half done.'));
    hero.appendChild(heroMain);
    var briefGrid = el('div', 'studio-brief-grid');
    var challenge = el('div', 'studio-brief-item');
    challenge.appendChild(el('span', 'studio-muted-label', 'TRY THIS'));
    challenge.appendChild(el('b', '', briefing.challenge));
    var tip = el('div', 'studio-brief-item');
    tip.appendChild(el('span', 'studio-muted-label', 'A SMALL TIP'));
    tip.appendChild(el('b', '', briefing.tip));
    briefGrid.appendChild(challenge); briefGrid.appendChild(tip); hero.appendChild(briefGrid);
    root.appendChild(hero);

    var shortcutCard = card();
    var shortcutHead = section('Your quick actions', 'Pin the actions you use most. The full library stays in the menu.');
    shortcutHead.appendChild(button('See all', function () { C.UI.showView('shortcuts'); }, 'btn ghost sm'));
    shortcutHead.appendChild(button('Choose', editShortcuts, 'btn ghost sm'));
    shortcutCard.appendChild(shortcutHead);
    var shortcutGrid = el('div', 'studio-shortcut-grid');
    var picks = shortcuts();
    if (!picks.length) shortcutGrid.appendChild(el('p', 'studio-empty', 'No pinned actions yet. Pick a few from the library.'));
    picks.slice(0, 4).forEach(function (item) {
      var tile = el('button', 'studio-shortcut');
      tile.type = 'button';
      tile.appendChild(el('span', 'studio-shortcut-icon', item.icon === 'game' ? '◈' : item.icon === 'globe' ? '◎' : item.icon === 'search' ? '⌕' : '✦'));
      tile.appendChild(el('b', '', item.title));
      tile.appendChild(el('small', '', item.note));
      tile.onclick = function () { runWorkflow(item.id); };
      shortcutGrid.appendChild(tile);
    });
    shortcutCard.appendChild(shortcutGrid);
    var customHome = C.load('studioCustomShortcuts', []);
    if (!Array.isArray(customHome)) customHome = [];
    customHome.slice(0, 4).forEach(function (item) {
      var tile = el('button', 'studio-shortcut studio-custom-shortcut');
      tile.type = 'button';
      tile.appendChild(el('span', 'studio-shortcut-icon', '✦'));
      tile.appendChild(el('b', '', item.name || 'Saved action'));
      tile.appendChild(el('small', '', item.note || 'Your prompt'));
      tile.onclick = function () { runCustomPrompt(item.prompt); };
      shortcutGrid.appendChild(tile);
    });
    root.appendChild(shortcutCard);

    var projects = projectList();
    var projCard = card();
    var projHead = section('Your projects', 'Projects save as you build.');
    projHead.appendChild(button('See all', function () { C.UI.showView('projects'); }, 'btn ghost sm'));
    projCard.appendChild(projHead);
    if (Object.keys(S.files || {}).length) {
      var saveLine = el('div', 'studio-current-build');
      saveLine.appendChild(el('span', '', (S.proj || 'This build') + ' · ' + Object.keys(S.files).length + ' files'));
      saveLine.appendChild(button('Save this build', saveCurrentProject, 'btn ghost sm'));
      projCard.appendChild(saveLine);
    }
    var projGrid = el('div', 'studio-project-grid');
    projects.slice(0, 3).forEach(function (project) { projGrid.appendChild(projectTile(project, true)); });
    if (!projects.length) projGrid.appendChild(el('p', 'studio-empty', 'Saved projects show up here once you build.'));
    projCard.appendChild(projGrid);
    root.appendChild(projCard);

    var agentCard = card('studio-agent-card');
    var active = Studio.activeAgent();
    var agentHead = section('Your AI team', 'Three roles, each with private notes. One model serves all.');
    agentHead.appendChild(button('Edit notes', editAgentMemories, 'btn ghost sm'));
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
    var toolsHead = section('Notes and reminders', 'Notes you can reuse, and reminders that bring you back.');
    toolsCard.appendChild(toolsHead);
    var toolActions = el('div', 'studio-home-tool-actions');
    toolActions.appendChild(button('Notes vault', openKnowledgeVault, 'btn'));
    toolActions.appendChild(button('Reminders', openAutomations, 'btn ghost'));
    toolActions.appendChild(button('Check this build', function () {
      sendPromptToChat('Review my current project for quality. Read the files and the preview report, run the workspace test tool, and check phone layout, accessibility, security and clear edge cases. Fix what you can prove, then split the checks that passed from the ones you could not run.');
    }, 'btn ghost'));
    toolsCard.appendChild(toolActions);
    root.appendChild(toolsCard);

    var activity = card('studio-activity');
    var aHead = section('Pick up where you left off', 'Your chats are still here.');
    aHead.appendChild(button('See all chats', function () { C.Shell.openThreads(); }, 'btn ghost sm'));
    activity.appendChild(aHead);
    var conversations = C.load('threads', []);
    if (!Array.isArray(conversations)) conversations = [];
    conversations.slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }).filter(function (t) { return (t.turns || []).length; }).slice(0, 3).forEach(function (thread) {
      var row = button('', function () { C.Shell.switchTo(thread.id); }, 'studio-activity-row');
      row.appendChild(el('b', '', thread.title || 'Chat without a title'));
      row.appendChild(el('small', '', (thread.project || 'Personal') + ' · ' + formatDate(thread.updated || Date.now())));
      row.appendChild(el('span', '', '↗'));
      activity.appendChild(row);
    });
    if (!activity.querySelector('.studio-activity-row')) activity.appendChild(el('p', 'studio-empty', 'No chats yet. Start one to begin.'));
    root.appendChild(activity);
    host.appendChild(root);
  }

  Studio.openKnowledgeVault = openKnowledgeVault;
  Studio.openAutomations = openAutomations;

  async function publishProject(project) {
    if (!project || !project.files) return;
    if (C.Publish) { C.Publish.open('pr', project); return; }
    if (!window.GH) { C.toast('GitHub is not connected.'); return; }
    if (location.hostname === 'sleepy-classic.github.io') {
      C.toast('Opening the GitHub sign-in.');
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
        C.toast('Install the Classic app on a repository, then try again.');
        return;
      }
      var choice = prompt('Pick a repository by number:\n' + repos.map(function (item, index) {
        return (index + 1) + '. ' + item.full_name;
      }).join('\n'));
      var selected = Number(choice) - 1;
      if (!Number.isInteger(selected) || selected < 0 || selected >= repos.length) return;
      var files = Object.keys(project.files).filter(function (path) {
        return path !== '.env' && path.indexOf('.env.') !== 0 && !/\/\.env(?:$|\/)/i.test(path);
      }).map(function (path) { return { path: path, content: String(project.files[path]) }; });
      if (!files.length) { C.toast('This project has no files to publish.'); return; }
      if (files.length > 20) { C.toast('The connector sends up to 20 files per pull request. Export a ZIP for bigger projects.'); return; }
      if (files.reduce(function (sum, file) { return sum + file.content.length; }, 0) > 400000) {
        C.toast('This project is too large for one pull request. Export a ZIP instead.');
        return;
      }
      var tool = GH.tools().filter(function (item) { return item.name === 'github_open_pull_request'; })[0];
      if (!tool) { C.toast('Pull-request publishing is not available.'); return; }
      var response = await tool.execute({
        repo: repos[selected].full_name,
        title: 'Classic project: ' + project.name,
        description: 'Files from Classic. Review this branch, then merge the pull request to publish. Environment files are left out.',
        files: files
      });
      C.toast(String(response).slice(0, 180));
    } catch (error) {
      C.toast('Publish failed: ' + (error.message || 'unknown error'));
    }
  }

  function openProjectFrom(control, project) {
    var card = control && control.closest ? control.closest('.studio-project-tile') : null;
    if (C.Morph) C.Morph.open(card, function () { openProject(project); }, '#v-build .stage');
    else openProject(project);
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
    actions.appendChild(button(compact ? 'Open' : 'Open in Studio', function () { openProjectFrom(this, project); }, 'btn ghost sm'));
    if (project.kind === 'game') actions.appendChild(button('Play', function () { openProjectFrom(this, project); }, 'btn sm'));
    if (project.kind !== 'bot') actions.appendChild(button('Save as HTML', function () { openProject(project); C.Workspace.downloadStandalone(); }, 'studio-text-button'));
    actions.appendChild(button('Versions', function () { showHistory(project.name); }, 'studio-text-button'));
    actions.appendChild(button('Open PR', function () { publishProject(project); }, 'studio-text-button'));
    actions.appendChild(button('Publish page', function () {
      if (C.Publish) C.Publish.open('pages', project);
      else C.toast('Publishing needs the Classic GitHub app.');
    }, 'studio-text-button'));
    tile.appendChild(actions);
    return tile;
  }

  function showHistory(projectName) {
    var versions = C.Workspace.versions(projectName).slice().reverse();
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', '', 'Versions · ' + projectName));
    sheet.appendChild(el('p', 'sd', 'Compare a checkpoint with the workspace, or put it back.'));
    if (!versions.length) sheet.appendChild(el('p', 'studio-empty', 'No checkpoints for this project yet.'));
    versions.slice(0, 18).forEach(function (version) {
      var row = el('div', 'studio-version-row');
      var copy = el('div');
      copy.appendChild(el('b', '', version.label));
      copy.appendChild(el('small', '', new Date(version.at).toLocaleString()));
      row.appendChild(copy);
      row.appendChild(button('Diff', function () {
        var current = S.files || {};
        var currentName = S.proj;
        var project = projectList().filter(function (p) { return p.name === projectName; })[0];
        if (project) S.files = JSON.parse(JSON.stringify(project.files || {}));
        var diff = C.Workspace.compareVersion(version.id, projectName);
        S.files = current;
        S.proj = currentName;
        var detail = C.UI.openSheet();
        detail.appendChild(el('h3', '', 'What changed'));
        var pre = el('pre', 'studio-diff', diff);
        detail.appendChild(pre);
        detail.appendChild(button('Done', C.UI.closeSheet, 'btn'));
      }, 'btn ghost sm'));
      row.appendChild(button('Put back', function () {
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
          C.toast('Version put back');
        }
      }, 'btn sm'));
      sheet.appendChild(row);
    });
    sheet.appendChild(button('Done', C.UI.closeSheet, 'btn ghost'));
  }

  function runCustomPrompt(prompt) {
    var text = String(prompt || '').trim();
    if (!text) return;
    if (C.Shell && C.Shell.newThread) C.Shell.newThread(S.proj || '');
    C.UI.showView('chat');
    var input = C.$('#in');
    if (!input) { C.toast('The chat box is not ready.'); return; }
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
    var form = C.$('#composer');
    if (form && form.requestSubmit) setTimeout(function () { form.requestSubmit(); }, 50);
  }

  Studio.renderShortcuts = function (host) {
    if (!host) return;
    host.textContent = '';
    var root = el('div', 'studio-projects-page studio-shortcuts-page');
    var head = el('header', 'studio-page-head');
    var copy = el('div');
    copy.appendChild(el('span', 'studio-kicker', 'CLASSIC / QUICK ACTIONS'));
    copy.appendChild(el('h1', '', 'Your quick actions.'));
    copy.appendChild(el('p', '', 'Pin an action, or save a prompt you use often.'));
    head.appendChild(copy);
    head.appendChild(button('Open the full library', function () { C.UI.showView('workflows'); }, 'btn ghost'));
    root.appendChild(head);

    var pinnedCard = card();
    var pinnedHead = section('Pinned actions', 'Pick up to eight from the library.');
    pinnedHead.appendChild(button('Choose actions', editShortcuts, 'btn ghost sm'));
    pinnedCard.appendChild(pinnedHead);
    var pinnedGrid = el('div', 'studio-shortcut-grid');
    var pinned = shortcuts();
    if (!pinned.length) pinnedGrid.appendChild(el('p', 'studio-empty', 'Nothing pinned yet. Use Choose actions to add some.'));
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
    customCard.appendChild(section('Save your own action', 'Write a prompt once. It opens in a new chat when you tap it.'));
    var name = el('input', 'studio-shortcut-field');
    name.type = 'text'; name.maxLength = 60; name.placeholder = 'Name';
    var note = el('input', 'studio-shortcut-field');
    note.type = 'text'; note.maxLength = 120; note.placeholder = 'One line about it (optional)';
    var prompt = el('textarea', 'studio-shortcut-prompt');
    prompt.rows = 4; prompt.maxLength = 5000;
    prompt.placeholder = 'What should Classic do?';
    var status = el('p', 'mini', '');
    customCard.appendChild(name); customCard.appendChild(note); customCard.appendChild(prompt);
    customCard.appendChild(button('Save action', function () {
      var cleanName = name.value.trim(), cleanPrompt = prompt.value.trim();
      if (!cleanName || !cleanPrompt) { status.textContent = 'Add a name and a prompt.'; return; }
      var rows = C.load('studioCustomShortcuts', []);
      if (!Array.isArray(rows)) rows = [];
      rows.unshift({
        id: 'cs' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        name: cleanName, note: note.value.trim(), prompt: cleanPrompt, createdAt: Date.now(), updated: Date.now()
      });
      C.save('studioCustomShortcuts', rows.slice(0, 30));
      Studio.renderShortcuts(host);
      Studio.renderHome(C.$('#homeDashboard'));
      C.toast('Action saved');
    }, 'btn'));
    customCard.appendChild(status);
    root.appendChild(customCard);

    var saved = C.load('studioCustomShortcuts', []);
    if (!Array.isArray(saved)) saved = [];
    var listCard = card();
    listCard.appendChild(section('Actions you saved', 'Run, edit or remove what you saved.'));
    var list = el('div', 'studio-custom-shortcut-list');
    if (!saved.length) list.appendChild(el('p', 'studio-empty', 'Saved actions appear here.'));
    saved.forEach(function (item) {
      var row = el('div', 'studio-version-row');
      var info = el('div');
      info.appendChild(el('b', '', item.name || 'Saved action'));
      info.appendChild(el('small', '', item.note || 'Your prompt'));
      row.appendChild(info);
      var actions = el('div', 'studio-project-actions');
      actions.appendChild(button('Run', function () { runCustomPrompt(item.prompt); }, 'btn sm'));
      actions.appendChild(button('Edit', function () {
        var nextName = prompt('Name', item.name || '');
        if (nextName === null) return;
        var nextNote = prompt('One line', item.note || '');
        if (nextNote === null) return;
        var nextPrompt = prompt('Prompt', item.prompt || '');
        if (nextPrompt === null) return;
        if (!nextName.trim() || !nextPrompt.trim()) { C.toast('A name and a prompt are needed.'); return; }
        C.save('studioCustomShortcuts', saved.map(function (row) {
          return row.id === item.id ? Object.assign({}, row, { name: nextName.trim(), note: nextNote.trim(), prompt: nextPrompt.trim(), updated: Date.now() }) : row;
        }));
        Studio.renderShortcuts(host); Studio.renderHome(C.$('#homeDashboard'));
      }, 'btn ghost sm'));
      actions.appendChild(button('Remove', function () {
        if (!confirm('Remove "' + (item.name || 'this action') + '"?')) return;
        C.save('studioCustomShortcuts', saved.filter(function (row) { return row.id !== item.id; }));
        Studio.renderShortcuts(host); Studio.renderHome(C.$('#homeDashboard'));
      }, 'studio-text-button'));
      row.appendChild(actions);
      list.appendChild(row);
    });
    listCard.appendChild(list);
    root.appendChild(listCard);

    var utilityCard = card();
    utilityCard.appendChild(section('Other tools', 'Notes, reminders and preview editing.'));
    var utilityGrid = el('div', 'studio-tool-grid');
    [
      { title: 'Notes vault', note: 'Keep notes you can reuse.', action: openKnowledgeVault },
      { title: 'Reminders', note: 'Bring back a prompt at a set time.', action: openAutomations },
      { title: 'Role notes', note: 'Private notes for each role.', action: editAgentMemories },
      { title: 'Preview editing', note: 'Pick an element in the preview and describe the change.', action: function () { Studio.toggleVisualEdit(); } }
    ].forEach(function (item) {
      var itemCard = el('article', 'studio-tool-card');
      itemCard.appendChild(el('b', '', item.title));
      itemCard.appendChild(el('small', '', item.note));
      itemCard.appendChild(button('Open', item.action, 'btn ghost sm'));
      utilityGrid.appendChild(itemCard);
    });
    utilityCard.appendChild(utilityGrid);
    root.appendChild(utilityCard);
    host.appendChild(root);
  };

  Studio.renderWorkflows = function (host) {
    if (!host) return;
    host.textContent = '';
    var intro = el('div', 'studio-library-intro');
    intro.appendChild(el('span', 'studio-kicker', 'CLASSIC / LIBRARY'));
    intro.appendChild(el('h1', '', 'Find your next step.'));
    intro.appendChild(el('p', '', 'Search and filter. Pin the ones you use often.'));
    host.appendChild(intro);
    var library = el('div', 'studio-library-body');
    if (C.Shell && C.Shell.renderMenuLibrary) C.Shell.renderMenuLibrary(library);
    else library.appendChild(el('p', 'studio-empty', 'The library did not load.'));
    host.appendChild(library);
  };

  Studio.renderProjects = function (host) {
    if (!host) return;
    host.textContent = '';
    var root = el('div', 'studio-projects-page');
    var head = el('header', 'studio-page-head');
    var copy = el('div');
    copy.appendChild(el('span', 'studio-kicker', 'CLASSIC / PROJECTS'));
    copy.appendChild(el('h1', '', 'Everything you build.'));
    copy.appendChild(el('p', '', 'Open, preview or put back a saved project.'));
    head.appendChild(copy);
    var projectActions = el('div', 'studio-project-page-actions');
    projectActions.appendChild(workspacePicker());
    projectActions.appendChild(button('Open workspace', function () { C.UI.showView('build'); }, 'btn ghost'));
    head.appendChild(projectActions);
    root.appendChild(head);
    var rows = projectList();
    var grid = el('div', 'studio-project-grid studio-project-grid-large');
    rows.forEach(function (project) { grid.appendChild(projectTile(project, false)); });
    if (!rows.length) grid.appendChild(el('p', 'studio-empty', 'No projects yet. Build one and it lands here.'));
    root.appendChild(grid);
    if (Object.keys(S.files || {}).length) {
      var current = card('studio-current-project');
      current.appendChild(el('h2', '', 'Open workspace'));
      current.appendChild(el('p', '', (S.proj || 'Untitled build') + ' · ' + Object.keys(S.files).length + ' files'));
      current.appendChild(button('Save project', saveCurrentProject, 'btn'));
      root.appendChild(current);
    }
    host.appendChild(root);
  };

  Studio.toggleVisualEdit = function () {
    Studio.visualEditEnabled = !Studio.visualEditEnabled;
    C.save('visualEditEnabled', Studio.visualEditEnabled);
    C.UI.showView('build');
    C.UI.refreshPreview();
    C.toast(Studio.visualEditEnabled ? 'Preview edit on. Tap an element.' : 'Preview edit off');
    var btn = C.$('#btnVisualEdit');
    if (btn) {
      btn.textContent = Studio.visualEditEnabled ? 'Leave preview edit' : 'Edit in preview';
      btn.classList.toggle('on', Studio.visualEditEnabled);
    }
  };

  function editSelectedElement(payload) {
    var sheet = C.UI.openSheet();
    sheet.appendChild(el('h3', '', 'Change this element'));
    sheet.appendChild(el('p', 'sd', (payload.tag || 'element') + ' · ' + (payload.selector || 'unknown selector')));
    var details = el('pre', 'studio-selection-meta',
      'Text: ' + (payload.text || '—') + '\n' +
      'Colour: ' + ((payload.styles && payload.styles.color) || '—') + '\n' +
      'Fill: ' + ((payload.styles && payload.styles.background) || '—') + '\n' +
      'Size: ' + ((payload.styles && payload.styles.width) || '—') + ' × ' + ((payload.styles && payload.styles.height) || '—'));
    sheet.appendChild(details);
    var request = el('textarea');
    request.rows = 3;
    request.placeholder = 'What should change? For example, a wider button in the accent colour.';
    sheet.appendChild(request);
    var actions = el('div', 'sact');
    actions.appendChild(button('Send to chat', function () {
      var value = request.value.trim();
      if (!value) { C.toast('Say what should change.'); return; }
      C.UI.closeSheet();
      C.UI.showView('chat');
      var input = C.$('#in');
      if (input) {
        input.value = 'Make this targeted visual edit in the current project. Change only the selected element and preserve the rest of the design.\nSelector: ' + payload.selector + '\nElement: ' + payload.tag + '\nCurrent text: ' + (payload.text || '—') + '\nComputed styles: ' + JSON.stringify(payload.styles || {}) + '\nRequested change: ' + value + '\nRead the relevant source files, make the smallest correct edit, then run workspace tests.';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      }
    }, 'btn'));
    actions.appendChild(button('Back', C.UI.closeSheet, 'btn ghost'));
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
      if (C.$('#buildEmpty')) C.$('#buildEmpty').textContent = 'The preview hit a runtime error. Classic can inspect it.';
      if (firstRuntimeIssue) C.toast('The preview reported an error');
      return;
    }
    if (event.data.type === 'classic:visual-select') editSelectedElement(event.data.payload);
  });

  Studio.renderHome = function (host) {
    if (C.Widgets) C.Widgets.renderHome(host);
    else studioRenderHome(host);
  };
  Studio.openKnowledgeVault = openKnowledgeVault;
  Studio.openAutomations = openAutomations;
})(window.C);
