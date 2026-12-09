/* ============================================================
   classic / settings — one place for workspace preferences
   ============================================================ */
(function (C) {
  'use strict';
  var $ = C.$, $$ = C.$$;
  var backgroundButton = $('#backgroundModeBtn');
  var DEFAULTS = {
    startPage: 'menu',
    compact: false,
    largeText: false,
    localIndicator: true,
    ambient: false,
    smoothScroll: true,
    reduceMotion: false,
    highContrast: false,
    enterToSend: false,
    autoScroll: true,
    focusComposer: false,
    modelPicker: true,
    readAloud: false,
    haptics: false,
    sound: false,
    queueInChat: true,
    notifyCompletion: true,
    autoRepair: true,
    voiceMode: false,
    librarySearch: true
  };
  DEFAULTS.readAloud = !!(C.state && C.state.speak);
  var prefs = Object.assign({}, DEFAULTS, C.load('uiSettings', {}));
  if (C.Sound) prefs.sound = C.Sound.on();
  var SECTION_DEFS = [
    { id: 'general', title: 'General', note: 'How Classic opens and fits your workspace.' },
    { id: 'appearance', title: 'Appearance & motion', note: 'Choose a look and control movement.' },
    { id: 'chat', title: 'Chat & input', note: 'Shape how you write and follow conversations.' },
    { id: 'ai', title: 'AI models & tools', note: 'Manage providers, models and connected tools.' },
    { id: 'background', title: 'Background tasks', note: 'Review saved work and opt in to remote processing.' },
    { id: 'reminders', title: 'Reminders & notifications', note: 'Keep account setup, GitHub and finished work visible.' },
    { id: 'privacy', title: 'Privacy & account', note: 'Manage your profile, memory and local data.' }
  ];
  var state = { installed: !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || !!navigator.standalone };
  var initialized = false;
  var actionCallbacks = Object.create(null), selectCallbacks = Object.create(null);
  var actionIndex = 0, selectIndex = 0;

  function get(key) {
    return Object.prototype.hasOwnProperty.call(prefs, key) ? prefs[key] : DEFAULTS[key];
  }
  function save() { C.save('uiSettings', prefs); }
  function announce(message) { if (C.toast) C.toast(message); }
  function haptic() {
    if (get('haptics') && navigator.vibrate) {
      try { navigator.vibrate(8); } catch (e) {}
    }
  }
  function set(key, value, quiet) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key)) return;
    prefs[key] = value;
    save();
    if (key === 'sound' && C.Sound) C.Sound.set(value);
    apply();
    if (!quiet) {
      haptic();
      announce('Saved ' + key.replace(/([A-Z])/g, ' $1').toLowerCase());
    }
    refreshStatus();
  }
  function apply() {
    var root = document.documentElement;
    var body = document.body;
    if (!root || !body) return;
    root.classList.toggle('settings-no-smooth-scroll', !get('smoothScroll'));
    root.classList.toggle('settings-reduce-motion', get('reduceMotion'));
    if (C.Sound) prefs.sound = C.Sound.on();
    if (C.Repair) C.Repair.setEnabled(!!get('autoRepair'));
    if (C.Voice) C.Voice.setMode(!!get('voiceMode'));
    if (C.Library) C.Library.setEnabled(!!get('librarySearch'));
    if (C.Motion) C.Motion.apply();
    body.classList.toggle('settings-compact', get('compact'));
    body.classList.toggle('settings-large-text', get('largeText'));
    body.classList.toggle('settings-high-contrast', get('highContrast'));
    body.classList.toggle('settings-ambient', get('ambient'));
    body.classList.toggle('settings-hide-local', !get('localIndicator'));
    var chat = $('#v-chat');
    if (chat) chat.classList.toggle('settings-hide-modelbar', !get('modelPicker'));
    var queue = $('#backgroundJobsPanel');
    if (queue) queue.classList.toggle('settings-queue-hidden', !get('queueInChat'));
    var speak = !!get('readAloud');
    if (C.state) {
      C.state.speak = speak;
      C.state.cfg.speak = speak;
      if (typeof C.persist === 'function') C.persist();
    }
    var scrollHint = $('#hint');
    if (scrollHint) scrollHint.textContent = get('enterToSend')
      ? 'Enter sends · Shift + Enter adds a line'
      : 'Enter adds a line · use Send to send';
  }
  function row(title, description, control, extraClass) {
    var el = C.el('div', 'settings-row' + (extraClass ? ' ' + extraClass : ''));
    var copy = C.el('div', 'settings-row-copy');
    copy.appendChild(C.el('div', 'settings-row-title', title));
    copy.appendChild(C.el('div', 'settings-row-description', description));
    el.appendChild(copy);
    if (control) {
      var slot = C.el('div', 'settings-row-control');
      slot.appendChild(control);
      el.appendChild(slot);
    }
    return el;
  }
  function toggleControl(key, title, description) {
    var b = C.el('button', 'settings-switch' + (get(key) ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', get(key) ? 'true' : 'false');
    b.setAttribute('aria-label', title);
    b.appendChild(C.el('span', 'settings-switch-thumb'));
    b.dataset.settingsPref = key;
    return b;
  }
  function addToggle(host, key, title, description) {
    host.appendChild(row(title, description, toggleControl(key, title, description)));
  }
  function actionControl(label, callback, kind) {
    var b = C.el('button', 'settings-action' + (kind ? ' ' + kind : ''));
    b.type = 'button';
    b.appendChild(C.el('span', null, label));
    b.appendChild(C.el('span', 'settings-action-arrow', '↗'));
    var actionId = 'a' + (++actionIndex);
    actionCallbacks[actionId] = callback;
    b.dataset.settingsAction = actionId;
    return b;
  }
  function addAction(host, title, description, label, callback, kind) {
    host.appendChild(row(title, description, actionControl(label, callback, kind)));
  }
  function selectControl(value, options, onChange, label) {
    var select = C.el('select', 'settings-select');
    select.setAttribute('aria-label', label || 'Choose a value');
    options.forEach(function (item) {
      var option = C.el('option', null, item.label);
      option.value = item.value;
      option.selected = item.value === value;
      select.appendChild(option);
    });
    var selectId = 's' + (++selectIndex);
    selectCallbacks[selectId] = onChange;
    select.dataset.settingsSelect = selectId;
    return select;
  }
  function addSelect(host, title, description, value, options, onChange, aria) {
    host.appendChild(row(title, description, selectControl(value, options, onChange, aria)));
  }
  function heading(host, title, note) {
    var h = C.el('div', 'settings-section-heading');
    h.appendChild(C.el('h2', null, title));
    if (note) h.appendChild(C.el('p', null, note));
    host.appendChild(h);
  }
  function section(container, def) {
    var el = C.el('section', 'settings-section');
    el.id = 'settings-' + def.id;
    el.dataset.settingsSection = def.id;
    heading(el, def.title, def.note);
    container.appendChild(el);
    return el;
  }
  function openProvider() {
    if (C.UI && C.UI.settings) C.UI.settings();
    else announce('Provider setup is unavailable right now.');
  }
  function openTheme() {
    if (C.UI && C.UI.themePicker) C.UI.themePicker();
    else announce('Theme selection is unavailable right now.');
  }
  function openProfile() {
    if (C.Auth && C.Auth.current && C.Auth.current() && C.Auth.showProfile) C.Auth.showProfile();
    else if (C.Auth && C.Auth.showGate) C.Auth.showGate();
    else announce('Account controls are unavailable right now.');
  }
  function openConnectors() {
    if (C.UI && C.UI.showView) C.UI.showView('conn');
  }
  function openMind() {
    if (C.UI && C.UI.showView) C.UI.showView('mem');
  }
  function openAutomations() {
    if (C.Automations && C.Automations.open) C.Automations.open();
    else announce('Automation tools are not available in this session.');
  }
  function openGitHub() {
    if (!window.GH || typeof window.GH.login !== 'function') {
      announce('GitHub sign-in is unavailable. Reopen Classic while online.');
      return;
    }
    if (window.GH.on && window.GH.user) {
      announce('GitHub is connected as ' + (window.GH.user.login || 'your account') + '.');
      return;
    }
    window.GH.login();
  }
  function enableDeviceNotifications() {
    if (C.Notify && C.Notify.requestPermission) {
      C.Notify.requestPermission().then(function (enabled) {
        if (enabled) announce('Device notifications enabled.');
      });
    } else {
      announce('Device notifications are not supported in this browser.');
    }
  }
  function openFreeModels() {
    window.open('https://openrouter.ai/models?free=true', '_blank', 'noopener,noreferrer');
  }
  function openLocalModel() {
    if (C.Local && C.Local.manager) C.Local.manager();
    else announce('The local model is not available in this session.');
  }
  function openTrust() {
    if (C.Trust && C.Trust.panel) C.Trust.panel();
    else announce('The trust log is not available in this session.');
  }
  function openHealth() {
    if (C.Health && C.Health.panel) C.Health.panel();
    else announce('The health board is not available in this session.');
  }
  function openCost() {
    if (C.Cost && C.Cost.panel) C.Cost.panel();
    else announce('The cost meter is not available in this session.');
  }
  function openLibrary() {
    if (C.Library && C.Library.panel) C.Library.panel();
    else announce('The library is not available in this session.');
  }
  function paintLibrary() {
    var host = $('#settingsLibraryStatus');
    if (!host) return;
    host.textContent = '';
    if (!C.Library) { host.appendChild(C.el('span', null, 'The library is not available in this browser.')); return; }
    C.Library.all().then(function (docs) {
      host.textContent = '';
      host.appendChild(C.el('span', 'settings-status-dot' + (docs.length ? ' active' : ' ready')));
      host.appendChild(C.el('span', null, docs.length ? docs.length + ' item' + (docs.length === 1 ? '' : 's') + ' saved in this browser · search ' + (C.Library.enabled() ? 'on' : 'off') : 'Empty · PDFs and links stay on this device'));
    }).catch(function () { host.textContent = 'The library is not available in this browser.'; });
  }
  function paintTrust() {
    var host = $('#settingsTrustStatus');
    if (!host) return;
    var list = C.Trust ? C.Trust.entries() : [];
    host.textContent = '';
    var last = list[list.length - 1];
    host.appendChild(C.el('span', 'settings-status-dot' + (last ? ' active' : ' ready')));
    host.appendChild(C.el('span', null, list.length ? list.length + ' calls logged · last ' + (last.host || 'unknown') : 'No calls logged yet'));
  }
  function paintHealth() {
    var host = $('#settingsHealthStatus');
    if (!host) return;
    var names = Object.keys(C.PROVIDERS || {});
    var failing = 0, total = 0, ready = 0;
    names.forEach(function (p) {
      ((C.PROVIDERS[p] || {}).models || []).forEach(function (m) {
        if (!m || !m.id) return;
        total++;
        if (C.keyless(Object.assign({}, C.state.cfg, { provider: p, model: m.id })) || C.keyFor(Object.assign({}, C.state.cfg, { provider: p, model: m.id }))) ready++;
        if (C.Health && C.Health.state(p, m.id) === 'failing') failing++;
      });
    });
    host.textContent = '';
    host.appendChild(C.el('span', 'settings-status-dot' + (!failing ? ' active' : '')));
    host.appendChild(C.el('span', null, failing
      ? failing + ' model' + (failing === 1 ? '' : 's') + ' marked failing · Classic switches to a healthy one'
      : 'No failing models · ' + ready + ' of ' + total + ' models ready'));
  }
  function paintCost() {
    var host = $('#settingsCostStatus');
    if (!host) return;
    host.textContent = 'Cost total: ' + (C.Cost ? C.Cost.summary() : 'not available');
  }
  function paintLocal() {
    var host = $('#settingsLocalStatus');
    if (!host) return;
    if (!C.Local) { host.textContent = 'The local model is not available in this browser.'; return; }
    host.textContent = 'Checking the local model…';
    Promise.all([C.Local.summary(), C.Local.isSaved(C.Local.activeId())]).then(function (r) {
      host.textContent = '';
      host.appendChild(C.el('span', 'settings-status-dot' + (r[1] ? ' active' : ' ready')));
      host.appendChild(C.el('span', null, r[0]));
    }).catch(function () {
      host.textContent = 'Local model status is not available.';
    });
  }
  function privacyOverview() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'Privacy in Classic'));
    sheet.appendChild(C.el('p', 'sd', 'Here is how the current app handles the main categories of data.'));
    var notes = [
      ['Provider API keys', 'Regular provider keys stay in this browser and are excluded from account cloud sync. Never paste them into chat or project files.'],
      ['Background model key', 'A key is sent to Supabase Vault only after you explicitly enable Background Mode. You can turn it off later to delete the saved background key.'],
      ['Account data', 'When signed in, supported profile, workspace and conversation data can sync through your Classic account.'],
      ['Local preferences', 'Settings on this page are saved in this browser on this device.']
    ];
    notes.forEach(function (item) {
      var block = C.el('div', 'settings-privacy-note');
      block.appendChild(C.el('b', null, item[0]));
      block.appendChild(C.el('p', null, item[1]));
      sheet.appendChild(block);
    });
    var actions = C.el('div', 'sact');
    var done = C.el('button', 'btn', 'Done');
    done.type = 'button';
    done.onclick = C.UI.closeSheet;
    actions.appendChild(done);
    sheet.appendChild(actions);
  }
  function resetPreferences() {
    if (!window.confirm('Reset only this device’s interface settings? Your account, chats, files and API keys will not be deleted.')) return;
    prefs = Object.assign({}, DEFAULTS);
    save();
    C.setTheme('graphite');
    apply();
    render();
    announce('Interface settings reset. Your chats and keys were left untouched.');
  }
  function renderQueue(container) {
    container.textContent = '';
    if (!C.Background) {
      container.appendChild(C.el('p', 'settings-empty', 'Background task service is not loaded.'));
      return;
    }
    var enabled = C.Background.enabled();
    var routing = C.Background.routing();
    var status = C.el('div', 'settings-status');
    var indicator = C.el('span', 'settings-status-dot' + (routing ? ' active' : enabled ? ' ready' : ''));
    status.appendChild(indicator);
    status.appendChild(C.el('span', null, routing ? 'Background routing is on' : enabled ? 'Encrypted background key saved · routing off' : 'Background mode is off'));
    container.appendChild(status);
    var jobs = C.Background.jobs ? C.Background.jobs() : [];
    var list = C.el('div', 'settings-queue-list');
    var recent = jobs.slice(0, 5);
    if (!recent.length) list.appendChild(C.el('p', 'settings-empty', 'No background tasks yet. Queued work will appear here after you submit a text task.'));
    recent.forEach(function (job) {
      var item = C.el('div', 'settings-queue-item');
      var title = C.el('div', 'settings-queue-title');
      title.appendChild(C.el('b', null, job.title || 'Classic task'));
      title.appendChild(C.el('span', 'settings-job-state ' + String(job.status || ''), String(job.status || 'queued').toUpperCase()));
      item.appendChild(title);
      item.appendChild(C.el('p', null, job.error || job.stage || 'Progress saved to the background queue.'));
      if (job.status === 'working' || job.status === 'queued') {
        var track = C.el('div', 'settings-progress');
        var bar = C.el('i');
        bar.style.width = Math.max(0, Math.min(100, Number(job.progress || 0))) + '%';
        track.appendChild(bar);
        item.appendChild(track);
      }
      list.appendChild(item);
    });
    container.appendChild(list);
  }
  function refreshStatus() {
    var status = $('#settingsBackgroundStatus');
    var queue = $('#settingsQueuePreview');
    if (status && C.Background) {
      var text = C.Background.routing() ? 'Routing on' :
        C.Background.enabled() ? 'Saved securely · routing off' : 'Not enabled';
      status.textContent = text;
    }
    if (queue) renderQueue(queue);
  }
  function paintOffline() {
    var host = $('#settingsOfflineStatus');
    if (!host) return;
    var current = C.Offline && C.Offline.state ? C.Offline.state() : null;
    host.textContent = '';
    var dot = C.el('span', 'settings-status-dot' + (current && current.ready ? ' active' : current && current.supported ? ' ready' : ''));
    host.appendChild(dot);
    host.appendChild(C.el('span', null,
      !current || !current.supported ? 'Offline app is not supported in this browser.' :
        current.ready ? 'Ready offline · the app shell is saved on this device.' :
          'Preparing the offline copy. Keep Classic open while online.'));
  }

  function render() {
    var host = $('#settingsContent');
    if (!host) return;
    host.textContent = '';
    var s = section(host, SECTION_DEFS[0]);
    addSelect(s, 'Open Classic on', 'Choose the default section for your next visit.', get('startPage'), [
      {value:'menu',label:'Home'}, {value:'chat',label:'Chat'}, {value:'build',label:'Workspace'}
    ], function (value) { set('startPage', value); }, 'Start page');
    addToggle(s, 'compact', 'Compact workspace', 'Tighten spacing in lists, panels and settings rows.');
    addToggle(s, 'largeText', 'Larger interface text', 'Increase the size of interface labels without zooming the page.');
    addToggle(s, 'localIndicator', 'Show local session indicator', 'Keep the LOCAL SESSION label visible in the top bar.');
    addAction(s, 'Mind & memory', 'Open saved memories, learned feedback and instructions.', 'Open Mind', openMind);
    addAction(s, 'Automations & reminders', 'Review your saved recurring workflows.', 'Open automations', openAutomations);
    addAction(s, 'Panel layout', 'The file panel can move to either side and change width; the chat preview can change height. Drag a divider, or use the arrow keys on it. The layout stays in this browser.', 'Reset panel layout', function () {
      if (C.Panels) C.Panels.reset(); else announce('The panel layout did not load.');
    });
    addAction(s, 'First-run tour', 'Point at the composer, the send button, the model chip, the palette and your chats. Skippable, and it does not start itself again after you finish it.', 'Show the tour', function () {
      if (C.Tour) { C.Tour.start(); C.UI.closeSheet(); } else announce('The tour did not load.');
    });

    s = section(host, SECTION_DEFS[1]);
    addAction(s, 'Theme and accent', 'Choose from the built-in Classic themes.', 'Choose theme', openTheme);
    addAction(s, 'Light or dark', 'Switch between the light Pearl theme and your last dark theme, with a cross-fade.', 'Switch theme', function () {
      C.toggleLightDark();
    });
    addToggle(s, 'smoothScroll', 'Smooth scrolling', 'Use gentle scrolling when moving between settings sections.');
    addToggle(s, 'reduceMotion', 'Always reduce motion', 'Classic follows your phone setting by default. Turn this on to reduce motion even when the phone allows it.');
    addToggle(s, 'highContrast', 'High contrast', 'Strengthen borders and secondary text for easier reading.');
    addToggle(s, 'ambient', 'Ambient background', 'Show the subtle animated background behind the workspace.');

    s = section(host, SECTION_DEFS[2]);
    addToggle(s, 'enterToSend', 'Press Enter to send', 'When enabled, Shift + Enter inserts a new line.');
    addToggle(s, 'autoScroll', 'Follow the latest reply', 'Keep the chat pinned to new output unless you scroll away.');
    addToggle(s, 'focusComposer', 'Focus the message box on Chat', 'Place the cursor in the composer when you open Chat.');
    addAction(s, 'Focus mode', 'Hide the rail and model strip and keep only the conversation. Press Esc to exit.', 'Enter focus mode', function () {
      if (C.UI && C.UI.focusMode) C.UI.focusMode(true);
    });
    addToggle(s, 'modelPicker', 'Show the model selector in Chat', 'Hide or show the model strip above the conversation.');
    addToggle(s, 'readAloud', 'Read replies aloud', 'Use the device speech voice for completed assistant messages.');
    addToggle(s, 'haptics', 'Haptic feedback', 'Use a short vibration on supported browsers. iPhone Safari does not expose vibration to web pages.');
    addToggle(s, 'sound', 'Sound effects', 'Short cues when a message sends or a reply finishes. Off by default.');
    addToggle(s, 'voiceMode', 'Voice mode', 'Speak each reply and listen again after it ends. The voice bar has a Stop button for speech that is still playing.');

    s = section(host, SECTION_DEFS[3]);
    addAction(s, 'Provider, API key and model', 'Manage the active provider and choose a model. Keys stay local by default.', 'Manage AI', openProvider, 'primary');
    addAction(s, 'Local model', 'Run a small model in this browser. No key. SmolLM2 135M is 120 MB for slow phones; Qwen2.5 0.5B is 490 MB for better writing. A download starts only after you tap.', 'Manage local model', openLocalModel, 'primary');
    var localStatus = C.el('div', 'settings-status');
    localStatus.id = 'settingsLocalStatus';
    localStatus.textContent = 'Checking the local model…';
    s.appendChild(localStatus);
    addAction(s, 'Trust log', 'Every network call with host, status, time and size. No keys or prompts. The log exports as a JSON file.', 'Open trust log', openTrust);
    var trustStatus = C.el('div', 'settings-status');
    trustStatus.id = 'settingsTrustStatus';
    s.appendChild(trustStatus);
    addAction(s, 'Provider health', 'See which models are healthy or failing. Classic switches to a healthy model after a failure.', 'Open health board', openHealth);
    var healthStatus = C.el('div', 'settings-status');
    healthStatus.id = 'settingsHealthStatus';
    s.appendChild(healthStatus);
    addAction(s, 'Cost meter', 'The cost of each reply from real token counts, and a running total in this browser.', 'Open cost meter', openCost);
    addAction(s, 'Usage charts', 'Animated cost and token charts from the cost meter in this browser. No new data leaves the device.', 'Open charts', function () { if (C.Charts) C.Charts.open(); else announce('The charts did not load.'); });
    var costStatus = C.el('div', 'settings-status');
    costStatus.id = 'settingsCostStatus';
    s.appendChild(costStatus);
    addToggle(s, 'autoRepair', 'Repair preview errors', 'Catch a runtime error in the preview, show a diff and fix it. Stops after three passes. Security-sensitive files wait for you.');
    addAction(s, 'Model arena', 'Send one prompt to two models, pick the better answer, and keep a win board in this browser.', 'Open arena', function () { if (C.Arena) C.Arena.open(); else announce('The model arena did not load.'); });
    addAction(s, 'Skill gallery', 'A short curated list. Install a skill with one tap and use it from the message box.', 'Open skills', function () { if (C.Skills) C.Skills.open(); else announce('Skills did not load.'); });
    addAction(s, 'Weekly recap', 'A short recap of this browser’s last seven days: chats, top model, reminders and skills. No email.', 'Open recap', function () { if (C.Recap) C.Recap.open(); else announce('The recap did not load.'); });
    addAction(s, 'Capped demo', 'Send one prompt to the hosted Supabase function. The provider key stays on the server, and the server caps each browser and the total spend.', 'Try the demo', function () { if (C.Demo) C.Demo.open(); else announce('The demo did not load.'); });
    addAction(s, 'Schedules', 'Save plain-word schedules such as “every weekday at 8, summarise my feeds”. The Supabase worker can run them after the schedules migration is applied.', 'Open schedules', function () { if (C.Schedules) C.Schedules.open(); else announce('Schedules did not load.'); });
    addAction(s, 'Local library', 'Add PDFs, links and pasted text. They stay in this browser. Search cites the source in replies; only the excerpts you send go to the model.', 'Open library', openLibrary, 'primary');
    var libraryStatus = C.el('div', 'settings-status');
    libraryStatus.id = 'settingsLibraryStatus';
    libraryStatus.textContent = 'Checking the library…';
    s.appendChild(libraryStatus);
    addToggle(s, 'librarySearch', 'Search my library on each message', 'When the library has items, Classic adds the best matching excerpts and cites them. Turn this off to send your message alone.');
    addAction(s, 'Browse free models', 'Open the current OpenRouter free-model catalogue in a new tab.', 'Browse models', openFreeModels);
    addAction(s, 'Search provider and API settings', 'Configure web search provider and its optional browser-local key.', 'Manage search', openProvider);
    addAction(s, 'MCP connectors', 'Manage connected tools and their access state.', 'Open connectors', openConnectors);

    s = section(host, SECTION_DEFS[4]);
    var bgStatus = row('Background mode', 'Eligible free OpenRouter text tasks can continue while Classic is closed.', actionControl('Manage background mode', function () {
      if (C.Background && C.Background.openSettings) C.Background.openSettings();
    }, 'primary'));
    s.appendChild(bgStatus);
    var bgButton = backgroundButton;
    if (!bgButton) {
      bgButton = C.el('button', 'btn bg-mode-btn settings-bg-button', 'Set up background mode');
      bgButton.type = 'button';
      bgButton.id = 'backgroundModeBtn';
      bgButton.setAttribute('aria-label', 'Background mode');
      bgButton.setAttribute('aria-pressed', 'false');
      backgroundButton = bgButton;
    }
    bgButton.classList.add('settings-bg-button');
    var bgAction = row('Background routing control', 'Toggle whether new text prompts use the saved background worker.', bgButton);
    s.appendChild(bgAction);
    if (C.Background && C.Background.bindButton) C.Background.bindButton();
    var bgInfo = C.el('div', 'settings-info');
    bgInfo.appendChild(C.el('b', null, 'Before enabling'));
    bgInfo.appendChild(C.el('p', null, 'Background mode is optional. It stores the chosen OpenRouter free-model key encrypted in Supabase Vault only after you confirm. Free plans have per-run limits and may pause after prolonged inactivity.'));
    s.appendChild(bgInfo);
    var bgState = C.el('div', 'settings-status');
    bgState.id = 'settingsBackgroundStatus';
    bgState.textContent = 'Checking background status…';
    s.appendChild(bgState);
    addToggle(s, 'queueInChat', 'Show task progress in Chat', 'Keep the live background queue panel visible above your conversation.');
    var queuePreview = C.el('div', 'settings-queue-preview');
    queuePreview.id = 'settingsQueuePreview';
    s.appendChild(queuePreview);
    addAction(s, 'Refresh task status', 'Reload the latest saved queue state from Supabase.', 'Refresh queue', function () {
      if (C.Background && C.Background.refresh) C.Background.refresh().then(refreshStatus);
    });

    s = section(host, SECTION_DEFS[5]);
    var githubConnected = !!(window.GH && window.GH.on);
    addAction(s, 'Plain-word reminders', 'Write “remind me in a week to connect github” or “remind me tomorrow at 9 to run the tests”. Reminders stay in this browser and show when the app is open.', 'Open reminders', function () {
      if (C.Reminders) C.Reminders.open(); else announce('Reminders did not load.');
    }, 'primary');
    addAction(s, 'GitHub sign-in', githubConnected
      ? 'GitHub is connected. Classic can use the repositories you authorize.'
      : 'Connect GitHub so Classic can read repositories and prepare pull requests.',
      githubConnected ? 'View connection' : 'Sign in to GitHub', openGitHub, 'primary');
    addAction(s, 'Classic account sync', C.Auth && C.Auth.current && C.Auth.current()
      ? 'Your Classic account is connected and can sync supported workspace data.'
      : 'Sign in to sync supported chats, profile and workspace data across devices.',
      C.Auth && C.Auth.current && C.Auth.current() ? 'Open account' : 'Sign in to Classic', openProfile);
    addAction(s, 'Connect an AI model', 'Add a provider key or choose a keyless model before building.', 'Manage AI model', openProvider);
    addToggle(s, 'notifyCompletion', 'Notify me when work is done', 'Show an in-app alert when a chat or background task finishes.');
    addAction(s, 'Enable device notifications', 'Allow iOS or your browser to show a system alert while Classic is running in the background. Fully closed-app push alerts need a push service.', 'Enable notifications', enableDeviceNotifications);
    addAction(s, 'Weekly backup reminder', 'Make a habit of exporting your chats and workspace regularly.', 'Export backup', function () {
      if (C.Plus && C.Plus.exportData) C.Plus.exportData();
      else announce('Backup export is unavailable right now.');
    });
    addAction(s, 'Review saved reminders', 'Open your scheduled workflows and recurring reminders.', 'Open reminders', openAutomations);
    var offlineStatus = C.el('div', 'settings-status');
    offlineStatus.id = 'settingsOfflineStatus';
    s.appendChild(offlineStatus);
    addAction(s, 'Install Classic', state.installed
      ? 'Classic is installed on this device and opens like an app.'
      : 'Add Classic to your home screen. It opens like an app and works without a network after the first visit.',
      state.installed ? 'Installed' : 'Install app', function () {
        if (C.Offline && C.Offline.install) C.Offline.install();
        else announce('Install is not available in this browser.');
      }, 'primary');

    s = section(host, SECTION_DEFS[6]);
    addAction(s, 'Rooms', 'Invite-only rooms of up to five people, on your Classic account. No public rooms and no discovery.', 'Open rooms', function () { if (C.Rooms) C.Rooms.open(); else announce('Rooms did not load.'); });
    addAction(s, 'Account and profile', 'Sign in, review your profile or manage account details.', 'Open profile', openProfile);
    addAction(s, 'Export a backup', 'Download your chats, workspace and memory data as JSON.', 'Export backup', function () {
      if (C.Plus && C.Plus.exportData) C.Plus.exportData();
      else announce('Backup export is unavailable right now.');
    });
    addAction(s, 'Privacy overview', 'See which data stays in this browser and what can sync.', 'Review privacy', privacyOverview);
    addAction(s, 'Reset interface settings', 'Restore the default visual and chat preferences on this device.', 'Reset settings', resetPreferences, 'danger');

    paintOffline();
    paintLocal();
    paintTrust();
    paintHealth();
    paintCost();
    paintLibrary();
    if (C.Library && C.Library.onChange && !render.libBound) {
      render.libBound = true;
      C.Library.onChange(paintLibrary);
    }
    if (C.Trust && C.Trust.onChange && !render.trustBound) {
      render.trustBound = true;
      C.Trust.onChange(paintTrust);
    }
    if (C.Health && C.Health.onChange && !render.healthBound) {
      render.healthBound = true;
      C.Health.onChange(paintHealth);
    }
    if (C.Cost && C.Cost.onChange && !render.costBound) {
      render.costBound = true;
      C.Cost.onChange(paintCost);
    }
    if (C.Offline && C.Offline.onChange && !render.offlineBound) {
      render.offlineBound = true;
      C.Offline.onChange(function () { paintOffline(); });
    }
    if (C.Local && C.Local.onChange && !render.localBound) {
      render.localBound = true;
      C.Local.onChange(paintLocal);
    }
    if (C.Offline && C.Offline.checkReady) C.Offline.checkReady();
    apply();
    refreshStatus();
    bindSearch();
    bindNavigation();
  }
  function bindSearch() {
    var input = $('#settingsSearch');
    if (!input || input.dataset.bound) return;
    input.dataset.bound = '1';
    input.addEventListener('input', function () {
      var query = input.value.toLowerCase().trim();
      $$('.settings-row', $('#settingsContent')).forEach(function (el) {
        var text = el.textContent.toLowerCase();
        el.classList.toggle('settings-search-hidden', !!query && text.indexOf(query) < 0);
      });
      $('.settings-section', $('#settingsContent')).forEach(function (el) {
        var visible = $$('.settings-row:not(.settings-search-hidden)', el).length;
        el.classList.toggle('settings-section-empty', !!query && !visible);
      });
    });
  }
  function navigateSection(id, selectedTab) {
    var target = $('#settings-' + id);
    var scroll = $('#settingsScroll');
    if (!target) return;
    $$('.settings-tab').forEach(function (tab) {
      var active = tab === selectedTab || tab.dataset.settingsTarget === id;
      tab.classList.toggle('active', active);
      if (active) tab.setAttribute('aria-current', 'location');
      else tab.removeAttribute('aria-current');
    });
    if (scroll) {
      var top = target.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop;
      scroll.scrollTo({ top: Math.max(0, top - 8), behavior: get('smoothScroll') && !get('reduceMotion') ? 'smooth' : 'auto' });
    } else {
      target.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
    haptic();
  }
  function bindNavigation() {
    var root = $('#v-settings');
    if (!root || root.dataset.interactionsBound === '1') return;
    root.dataset.interactionsBound = '1';
    root.addEventListener('click', function (event) {
      var tab = event.target.closest ? event.target.closest('.settings-tab') : null;
      if (tab && root.contains(tab)) {
        event.preventDefault();
        navigateSection(tab.dataset.settingsTarget, tab);
        return;
      }
      var toggle = event.target.closest ? event.target.closest('.settings-switch[data-settings-pref]') : null;
      if (toggle && root.contains(toggle)) {
        event.preventDefault();
        var key = toggle.dataset.settingsPref;
        var next = !get(key);
        set(key, next);
        toggle.classList.toggle('on', next);
        toggle.setAttribute('aria-checked', next ? 'true' : 'false');
        return;
      }
      var action = event.target.closest ? event.target.closest('[data-settings-action]') : null;
      if (action && root.contains(action)) {
        event.preventDefault();
        var callback = actionCallbacks[action.dataset.settingsAction];
        if (typeof callback !== 'function') return;
        try {
          var result = callback();
          if (result && typeof result.catch === 'function') result.catch(function (error) {
            announce(error && error.message ? error.message : 'That action could not be completed.');
          });
        } catch (error) {
          announce(error && error.message ? error.message : 'That action could not be completed.');
        }
      }
    });
    root.addEventListener('change', function (event) {
      var select = event.target.closest ? event.target.closest('select[data-settings-select]') : null;
      if (!select || !root.contains(select)) return;
      var callback = selectCallbacks[select.dataset.settingsSelect];
      if (typeof callback === 'function') callback(select.value);
    });
  }
  function open(sectionId) {
    if (C.UI && C.UI.showView) C.UI.showView('settings');
    if (!initialized) init(true);
    var id = sectionId || 'general';
    var target = $('#settings-' + id);
    if (target) {
      var tab = $('.settings-tab[data-settings-target="' + id + '"]');
      if (tab) tab.click();
      else navigateSection(id, null);
    }
  }
  function init(skipLanding) {
    if (initialized) return;
    initialized = true;
    render();
    var page = get('startPage');
    if (!skipLanding && page && page !== 'menu' && C.UI && C.UI.showView) C.UI.showView(page);
    apply();
  }

  C.Settings = {
    init:init,
    open:open,
    get:get,
    set:set,
    apply:apply,
    render:render,
    refreshStatus:refreshStatus,
    haptic:haptic
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, {once:true});
  } else {
    init();
  }
})(window.C);
