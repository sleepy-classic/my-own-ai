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
    { id: 'general', title: 'Basics', note: 'Where Classic opens and how the workspace fits your screen.' },
    { id: 'appearance', title: 'Look and motion', note: 'Set the surface, the text size and how things move.' },
    { id: 'chat', title: 'Chat and input', note: 'Decide how you write and how replies arrive.' },
    { id: 'ai', title: 'Models and tools', note: 'Providers, keys, tools and the local model.' },
    { id: 'background', title: 'Background tasks', note: 'Work that keeps going after the tab closes.' },
    { id: 'reminders', title: 'Alerts and reminders', note: 'Sign-in state, reminders and finished work.' },
    { id: 'privacy', title: 'Account and data', note: 'Profile, memory and what stays on this device.' }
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
      announce('Saved.');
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
      ? 'Enter sends · Shift + Enter starts a new line'
      : 'Enter starts a new line · press Send to send';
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
    else announce('Provider settings cannot open right now.');
  }
  function openTheme() {
    if (C.UI && C.UI.themePicker) C.UI.themePicker();
    else announce('The theme picker cannot open right now.');
  }
  function openProfile() {
    if (C.Auth && C.Auth.current && C.Auth.current() && C.Auth.showProfile) C.Auth.showProfile();
    else if (C.Auth && C.Auth.showGate) C.Auth.showGate();
    else announce('Account controls cannot open right now.');
  }
  function openConnectors() {
    if (C.UI && C.UI.showView) C.UI.showView('conn');
  }
  function openMind() {
    if (C.UI && C.UI.showView) C.UI.showView('mem');
  }
  function openAutomations() {
    if (C.Automations && C.Automations.open) C.Automations.open();
    else announce('Automations cannot open in this session.');
  }
  function openGitHub() {
    if (!window.GH || typeof window.GH.login !== 'function') {
      announce('GitHub sign-in cannot start. Open Classic again while online.');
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
        if (enabled) announce('System alerts are on.');
      });
    } else {
      announce('This browser does not offer system alerts.');
    }
  }
  function openFreeModels() {
    window.open('https://openrouter.ai/models?free=true', '_blank', 'noopener,noreferrer');
  }
  function openLocalModel() {
    if (C.Local && C.Local.manager) C.Local.manager();
    else announce('The local model cannot open in this session.');
  }
  function openTrust() {
    if (C.Trust && C.Trust.panel) C.Trust.panel();
    else announce('The trust log cannot open in this session.');
  }
  function openHealth() {
    if (C.Health && C.Health.panel) C.Health.panel();
    else announce('The health board cannot open in this session.');
  }
  function openCost() {
    if (C.Cost && C.Cost.panel) C.Cost.panel();
    else announce('The cost meter cannot open in this session.');
  }
  function openLibrary() {
    if (C.Library && C.Library.panel) C.Library.panel();
    else announce('The library cannot open in this session.');
  }
  function paintLibrary() {
    var host = $('#settingsLibraryStatus');
    if (!host) return;
    host.textContent = '';
    if (!C.Library) { host.appendChild(C.el('span', null, 'The library cannot open in this browser.')); return; }
    C.Library.all().then(function (docs) {
      host.textContent = '';
      host.appendChild(C.el('span', 'settings-status-dot' + (docs.length ? ' active' : ' ready')));
      host.appendChild(C.el('span', null, docs.length ? docs.length + ' item' + (docs.length === 1 ? '' : 's') + ' saved here · search ' + (C.Library.enabled() ? 'on' : 'off') : 'Empty · PDFs and links stay here'));
    }).catch(function () { host.textContent = 'The library cannot open in this browser.'; });
  }
  function paintTrust() {
    var host = $('#settingsTrustStatus');
    if (!host) return;
    var list = C.Trust ? C.Trust.entries() : [];
    host.textContent = '';
    var last = list[list.length - 1];
    host.appendChild(C.el('span', 'settings-status-dot' + (last ? ' active' : ' ready')));
    host.appendChild(C.el('span', null, list.length ? list.length + ' calls recorded · last ' + (last.host || 'unknown') : 'No calls yet'));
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
      ? failing + ' model' + (failing === 1 ? '' : 's') + ' failing · Classic uses a working one'
      : 'All healthy · ' + ready + ' of ' + total + ' models ready'));
  }
  function paintCost() {
    var host = $('#settingsCostStatus');
    if (!host) return;
    host.textContent = 'Total so far: ' + (C.Cost ? C.Cost.summary() : 'no data');
  }
  function paintLocal() {
    var host = $('#settingsLocalStatus');
    if (!host) return;
    if (!C.Local) { host.textContent = 'The local model cannot open in this browser.'; return; }
    host.textContent = 'Reading the local model…';
    Promise.all([C.Local.summary(), C.Local.isSaved(C.Local.activeId())]).then(function (r) {
      host.textContent = '';
      host.appendChild(C.el('span', 'settings-status-dot' + (r[1] ? ' active' : ' ready')));
      host.appendChild(C.el('span', null, r[0]));
    }).catch(function () {
      host.textContent = 'The local model cannot report its state.';
    });
  }
  function privacyOverview() {
    var sheet = C.UI.openSheet();
    sheet.appendChild(C.el('h3', null, 'What stays on this device'));
    sheet.appendChild(C.el('p', 'sd', 'A short map of the main kinds of data in Classic.'));
    var notes = [
      ['Provider keys', 'Keys for regular providers stay in this browser and are left out of account sync. Do not paste them into chat or project files.'],
      ['Background key', 'A key goes to Supabase Vault only after you turn on Background Mode. Turn the mode off later to delete that saved key.'],
      ['Account data', 'When you sign in, supported profile, workspace and conversation data can sync through your account.'],
      ['Local settings', 'Every choice on this page is saved in this browser, on this device.']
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
    if (!window.confirm('Reset the interface settings on this device? Your account, chats, files and keys stay.')) return;
    prefs = Object.assign({}, DEFAULTS);
    save();
    C.setTheme('graphite');
    apply();
    render();
    announce('Settings reset. Chats and keys were not touched.');
  }
  function renderQueue(container) {
    container.textContent = '';
    if (!C.Background) {
      container.appendChild(C.el('p', 'settings-empty', 'The background service is not loaded.'));
      return;
    }
    var enabled = C.Background.enabled();
    var routing = C.Background.routing();
    var status = C.el('div', 'settings-status');
    var indicator = C.el('span', 'settings-status-dot' + (routing ? ' active' : enabled ? ' ready' : ''));
    status.appendChild(indicator);
    status.appendChild(C.el('span', null, routing ? 'Routing is on' : enabled ? 'Key saved · routing is off' : 'Background mode is off'));
    container.appendChild(status);
    var jobs = C.Background.jobs ? C.Background.jobs() : [];
    var list = C.el('div', 'settings-queue-list');
    var recent = jobs.slice(0, 5);
    if (!recent.length) list.appendChild(C.el('p', 'settings-empty', 'Nothing in the queue. Text tasks you hand over appear here.'));
    recent.forEach(function (job) {
      var item = C.el('div', 'settings-queue-item');
      var title = C.el('div', 'settings-queue-title');
      title.appendChild(C.el('b', null, job.title || 'Classic job'));
      title.appendChild(C.el('span', 'settings-job-state ' + String(job.status || ''), String(job.status || 'queued').toUpperCase()));
      item.appendChild(title);
      item.appendChild(C.el('p', null, job.error || job.stage || 'Progress is saved in the queue.'));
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
        C.Background.enabled() ? 'Key saved · routing off' : 'Off';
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
      !current || !current.supported ? 'This browser cannot keep an offline copy.' :
        current.ready ? 'Ready offline · the app shell is stored here.' :
          'Making the offline copy. Keep Classic open while you are online.'));
  }

  function render() {
    var host = $('#settingsContent');
    if (!host) return;
    host.textContent = '';
    var s = section(host, SECTION_DEFS[0]);
    addSelect(s, 'Start on', 'Pick the screen you land on when you come back.', get('startPage'), [
      {value:'menu',label:'Home'}, {value:'chat',label:'Chat'}, {value:'build',label:'Studio'}
    ], function (value) { set('startPage', value); }, 'Start page');
    addToggle(s, 'compact', 'Compact layout', 'Use less space in lists, panels and settings.');
    addToggle(s, 'largeText', 'Bigger text', 'Make labels easier to read without zooming the page.');
    addToggle(s, 'localIndicator', 'Show the session tag', 'Keep the local session label in the top bar.');
    addAction(s, 'Memory', 'Review saved facts, lessons and standing instructions.', 'Open memory', openMind);
    addAction(s, 'Schedules and reminders', 'See the work Classic repeats for you.', 'Open schedules', openAutomations);
    addAction(s, 'Panel sizes', 'Move the file panel, change its width or resize the preview. Drag the divider, or use the arrow keys on it. The layout stays in this browser.', 'Reset panels', function () {
      if (C.Panels) C.Panels.reset(); else announce('The panel layout did not load.');
    });
    addAction(s, 'Guided tour', 'A short walk through the composer, send, model chip, palette and your chats. You can skip it, and it will not start again by itself.', 'Start the tour', function () {
      if (C.Tour) { C.Tour.start(); C.UI.closeSheet(); } else announce('The tour did not load.');
    });

    s = section(host, SECTION_DEFS[1]);
    addAction(s, 'Theme', 'Pick one of the built-in Classic themes.', 'Choose theme', openTheme);
    addAction(s, 'Light or dark', 'Swap between Pearl and your last dark theme with a soft cross-fade.', 'Switch now', function () {
      C.toggleLightDark();
    });
    addToggle(s, 'smoothScroll', 'Smooth section jumps', 'Glide between settings groups instead of jumping.');
    addToggle(s, 'reduceMotion', 'Reduce motion always', 'Classic already follows your phone. Turn this on to calm motion even when the phone allows it.');
    addToggle(s, 'highContrast', 'Higher contrast', 'Stronger lines and clearer secondary text.');
    addToggle(s, 'ambient', 'Ambient light', 'Show the soft glow behind the workspace.');

    s = section(host, SECTION_DEFS[2]);
    addToggle(s, 'enterToSend', 'Enter sends', 'When this is on, Shift + Enter makes a new line.');
    addToggle(s, 'autoScroll', 'Follow new replies', 'Stay at the end of the conversation unless you scroll away.');
    addToggle(s, 'focusComposer', 'Put the cursor in the box', 'The composer is ready when you open Chat.');
    addAction(s, 'Focus mode', 'Hide the bars and the model strip and keep only the conversation. Press Esc to leave.', 'Enter focus', function () {
      if (C.UI && C.UI.focusMode) C.UI.focusMode(true);
    });
    addToggle(s, 'modelPicker', 'Show the model strip', 'Keep the model choices above the conversation.');
    addToggle(s, 'readAloud', 'Read replies out loud', 'Use the device voice when a reply finishes.');
    addToggle(s, 'haptics', 'Vibration', 'A short tap on supported browsers. iPhone Safari does not offer vibration to web pages.');
    addToggle(s, 'sound', 'Sound cues', 'A small sound when you send and when a reply ends. Off by default.');
    addToggle(s, 'voiceMode', 'Voice mode', 'Speak each reply, then listen again. Use Stop in the voice bar to end speech.');
    addSelect(s, 'Starter cards', 'The language of the twelve starter cards on an empty chat.',
      C.Starter ? C.Starter.lang() : 'en',
      [{ value: 'en', label: 'English' }, { value: 'de', label: 'Deutsch' }],
      function (value) { if (C.Starter) C.Starter.setLang(value); },
      'Starter card language');

    s = section(host, SECTION_DEFS[3]);
    addAction(s, 'Provider and key', 'Choose the provider, add a key and pick a model. Keys stay on this device by default.', 'Open AI settings', openProvider, 'primary');
    addAction(s, 'Local model', 'Run a small model inside the browser. No key. SmolLM2 135M is 120 MB for slower phones; Qwen2.5 0.5B is 490 MB for better writing. A download starts only when you tap.', 'Manage local model', openLocalModel, 'primary');
    var localStatus = C.el('div', 'settings-status');
    localStatus.id = 'settingsLocalStatus';
    localStatus.textContent = 'Reading the local model…';
    s.appendChild(localStatus);
    addAction(s, 'Trust log', 'Each network call: host, status, time and size. No keys, no prompts. Export it as JSON.', 'Open trust log', openTrust);
    var trustStatus = C.el('div', 'settings-status');
    trustStatus.id = 'settingsTrustStatus';
    s.appendChild(trustStatus);
    addAction(s, 'Model health', 'See which models work and which fail. After a failure Classic moves to a working one.', 'Open health board', openHealth);
    var healthStatus = C.el('div', 'settings-status');
    healthStatus.id = 'settingsHealthStatus';
    s.appendChild(healthStatus);
    addAction(s, 'Cost meter', 'What each reply costs from real token counts, plus a running total on this device.', 'Open cost meter', openCost);
    addAction(s, 'Your numbers', 'Tokens and cost, counted in this browser. Nothing new leaves the device.', 'Open charts', function () { if (C.Charts) C.Charts.open(); else announce('The charts did not load.'); });
    var costStatus = C.el('div', 'settings-status');
    costStatus.id = 'settingsCostStatus';
    s.appendChild(costStatus);
    addToggle(s, 'autoRepair', 'Fix preview errors', 'When the preview throws an error, show the change and fix it. Stops after three tries. Files that touch security wait for you.');
    addAction(s, 'Model arena', 'One prompt, two models. Pick the better answer; the win board stays in this browser.', 'Open arena', function () { if (C.Arena) C.Arena.open(); else announce('The model arena did not load.'); });
    addAction(s, 'Skill gallery', 'A short list. Add a skill with one tap and use it from the message box.', 'Open skills', function () { if (C.Skills) C.Skills.open(); else announce('Skills did not load.'); });
    addAction(s, 'Your week', 'Seven days on this device: chats, top model, reminders and skills. No email.', 'Open recap', function () { if (C.Recap) C.Recap.open(); else announce('The recap did not load.'); });
    addAction(s, 'Hosted demo', 'Send one prompt to the Supabase function. The provider key stays on the server, which caps each browser and the total spend.', 'Try the demo', function () { if (C.Demo) C.Demo.open(); else announce('The demo did not load.'); });
    addAction(s, 'Schedules', 'Save a schedule in plain words, such as “every weekday at 8, summarise my feeds”. The Supabase worker can run them once the schedules migration is applied.', 'Open schedules', function () { if (C.Schedules) C.Schedules.open(); else announce('Schedules did not load.'); });
    addAction(s, 'Sources', 'Keep PDFs, links and text in this browser. Replies cite what they use, and only those lines reach the model.', 'Open library', openLibrary, 'primary');
    var libraryStatus = C.el('div', 'settings-status');
    libraryStatus.id = 'settingsLibraryStatus';
    libraryStatus.textContent = 'Reading the library…';
    s.appendChild(libraryStatus);
    addToggle(s, 'librarySearch', 'Search the library on each message', 'When the library has items, Classic adds the closest excerpts and cites them. Turn this off to send your message alone.');
    addAction(s, 'Free model list', 'Open the current OpenRouter free catalogue in a new tab.', 'Browse free models', openFreeModels);
    addAction(s, 'Web search settings', 'Choose the search provider and add its key if you want one on this device.', 'Manage search', openProvider);
    addAction(s, 'Tool connections', 'See which tools are connected and what they can reach.', 'Open connectors', openConnectors);

    s = section(host, SECTION_DEFS[4]);
    var bgStatus = row('Background mode', 'Free OpenRouter text tasks can keep running after you close Classic.', actionControl('Set up background mode', function () {
      if (C.Background && C.Background.openSettings) C.Background.openSettings();
    }, 'primary'));
    s.appendChild(bgStatus);
    var bgButton = backgroundButton;
    if (!bgButton) {
      bgButton = C.el('button', 'btn bg-mode-btn settings-bg-button', 'Turn on background mode');
      bgButton.type = 'button';
      bgButton.id = 'backgroundModeBtn';
      bgButton.setAttribute('aria-label', 'Background mode');
      bgButton.setAttribute('aria-pressed', 'false');
      backgroundButton = bgButton;
    }
    bgButton.classList.add('settings-bg-button');
    var bgAction = row('Background routing', 'Choose whether new text prompts use the saved background worker.', bgButton);
    s.appendChild(bgAction);
    if (C.Background && C.Background.bindButton) C.Background.bindButton();
    var bgInfo = C.el('div', 'settings-info');
    bgInfo.appendChild(C.el('b', null, 'Before you turn it on'));
    bgInfo.appendChild(C.el('p', null, 'Background mode is optional. It saves the OpenRouter free-model key, encrypted, in Supabase Vault, and only after you confirm. Free plans have per-run limits and can pause after a long idle period.'));
    s.appendChild(bgInfo);
    var bgState = C.el('div', 'settings-status');
    bgState.id = 'settingsBackgroundStatus';
    bgState.textContent = 'Reading background status…';
    s.appendChild(bgState);
    addToggle(s, 'queueInChat', 'Show progress in Chat', 'Keep the live queue panel above your conversation.');
    var queuePreview = C.el('div', 'settings-queue-preview');
    queuePreview.id = 'settingsQueuePreview';
    s.appendChild(queuePreview);
    addAction(s, 'Refresh status', 'Read the latest queue state from Supabase.', 'Refresh queue', function () {
      if (C.Background && C.Background.refresh) C.Background.refresh().then(refreshStatus);
    });

    s = section(host, SECTION_DEFS[5]);
    var githubConnected = !!(window.GH && window.GH.on);
    addAction(s, 'Plain-word reminders', 'Write “remind me in a week to connect github” or “remind me tomorrow at 9 to run the tests”. They stay in this browser and appear while the app is open.', 'Open reminders', function () {
      if (C.Reminders) C.Reminders.open(); else announce('Reminders did not load.');
    }, 'primary');
    addAction(s, 'GitHub sign-in', githubConnected
      ? 'GitHub is connected. Classic can use the repositories you allow.'
      : 'Connect GitHub so Classic can read repositories and prepare pull requests.',
      githubConnected ? 'View connection' : 'Sign in to GitHub', openGitHub, 'primary');
    addAction(s, 'Account sync', C.Auth && C.Auth.current && C.Auth.current()
      ? 'Your account is connected and can sync supported workspace data.'
      : 'Sign in to carry supported chats, profile and workspace data between devices.',
      C.Auth && C.Auth.current && C.Auth.current() ? 'Open account' : 'Sign in', openProfile);
    addAction(s, 'Connect a model', 'Add a provider key or choose a keyless model before you build.', 'Open model settings', openProvider);
    addToggle(s, 'notifyCompletion', 'Tell me when work ends', 'Show an alert in the app when a chat or a background task finishes.');
    addAction(s, 'System notifications', 'Let iOS or the browser show an alert while Classic runs in the background. Alerts when the app is fully closed need a push service.', 'Allow notifications', enableDeviceNotifications);
    addAction(s, 'Backup habit', 'Export your chats and workspace now and then.', 'Export backup', function () {
      if (C.Plus && C.Plus.exportData) C.Plus.exportData();
      else announce('Backup export cannot run right now.');
    });
    addAction(s, 'Review reminders', 'Open your schedules and repeating reminders.', 'Open reminders', openAutomations);
    var offlineStatus = C.el('div', 'settings-status');
    offlineStatus.id = 'settingsOfflineStatus';
    s.appendChild(offlineStatus);
    addAction(s, 'Install Classic', state.installed
      ? 'Classic is on this device and opens like an app.'
      : 'Add Classic to your Home Screen. It opens like an app and works offline after the first visit.',
      state.installed ? 'Installed' : 'Install app', function () {
        if (C.Offline && C.Offline.install) C.Offline.install();
        else announce('This browser cannot install the app.');
      }, 'primary');

    s = section(host, SECTION_DEFS[6]);
    addAction(s, 'Rooms', 'Private rooms of up to five people on your Classic account. There are no public rooms and no discovery.', 'Open rooms', function () { if (C.Rooms) C.Rooms.open(); else announce('Rooms did not load.'); });
    addAction(s, 'Profile', 'Sign in, check your details or change them.', 'Open profile', openProfile);
    addAction(s, 'Backup', 'Download chats, workspace and memory as JSON.', 'Export backup', function () {
      if (C.Plus && C.Plus.exportData) C.Plus.exportData();
      else announce('Backup export cannot run right now.');
    });
    addAction(s, 'Privacy overview', 'See what stays in this browser and what can sync.', 'Read privacy', privacyOverview);
    addAction(s, 'Reset settings', 'Put the visual and chat settings back to default on this device.', 'Reset', resetPreferences, 'danger');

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
            announce(error && error.message ? error.message : 'That action did not finish.');
          });
        } catch (error) {
          announce(error && error.message ? error.message : 'That action did not finish.');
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
