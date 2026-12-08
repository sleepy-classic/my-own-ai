/* Classic Accounts — required email sign-in + private cloud sync.
   Provider API keys intentionally remain local and are never uploaded. */
(function () {
  'use strict';

  var URL = 'https://lwxtgbleoysggleccprd.supabase.co';
  var KEY = 'sb_publishable_FVptZb-QgFyTcqUnt25yuA_98G0Cr-K';
  var PENDING_NAME = 'classic_auth_pending_name';
  var client = null, user = null, profile = null, timer = null, busy = false;
  var refreshing = null, cloudLoadedFor = null, hydratingUser = null;
  var readySettled = false, resolveReady;
  var ready = new Promise(function (resolve) { resolveReady = resolve; });

  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function toast(s) { if (window.C && C.toast) C.toast(s); }
  function resolveBoot(result) {
    if (readySettled) return;
    readySettled = true;
    resolveReady(result || { user: user, error: null });
  }
  // iOS copies first-party cookies into a Home Screen web app when it is installed.
  // localStorage is isolated between Safari and the installed app, so keep Supabase's
  // refreshable session in a small set of same-origin cookies instead.
  var AUTH_STORAGE_KEY = 'sb-lwxtgbleoysggleccprd-auth-token';
  var AUTH_COOKIE_PREFIX = '__Host-classic-auth';
  var AUTH_COOKIE_CHUNK = 3000;
  var AUTH_COOKIE_MAX = 6;
  var AUTH_COOKIE_AGE = 34560000;

  function readCookies() {
    var out = {};
    String(document.cookie || '').split(';').forEach(function (part) {
      var i = part.indexOf('=');
      if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    });
    return out;
  }
  function writeCookie(name, value, maxAge) {
    document.cookie = name + '=' + value + '; Path=/; Max-Age=' + maxAge + '; SameSite=Lax; Secure';
  }
  function encodeStorage(value) {
    var bytes = new TextEncoder().encode(String(value));
    var binary = '';
    for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  }
  function decodeStorage(value) {
    var base64 = String(value).replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) base64 += '=';
    var binary = atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function cookieStorageSet(key, value) {
    var encoded = encodeStorage(value);
    var count = Math.max(1, Math.ceil(encoded.length / AUTH_COOKIE_CHUNK));
    if (count > AUTH_COOKIE_MAX) throw new Error('Your sign-in session is too large to store safely in this browser.');
    var old = readCookies();
    Object.keys(old).forEach(function (name) {
      if (name.indexOf(AUTH_COOKIE_PREFIX + '-') === 0 && name !== AUTH_COOKIE_PREFIX + '-count') {
        writeCookie(name, '', 0);
      }
    });
    for (var i = 0; i < count; i++) {
      writeCookie(AUTH_COOKIE_PREFIX + '-' + i, encoded.slice(i * AUTH_COOKIE_CHUNK, (i + 1) * AUTH_COOKIE_CHUNK), AUTH_COOKIE_AGE);
    }
    writeCookie(AUTH_COOKIE_PREFIX + '-count', String(count), AUTH_COOKIE_AGE);
  }
  function cookieStorageGet(key) {
    var cookies = readCookies();
    var count = Number(cookies[AUTH_COOKIE_PREFIX + '-count'] || 0);
    if (count > 0 && count <= AUTH_COOKIE_MAX) {
      var encoded = '';
      for (var i = 0; i < count; i++) {
        if (typeof cookies[AUTH_COOKIE_PREFIX + '-' + i] !== 'string') {
          encoded = '';
          break;
        }
        encoded += cookies[AUTH_COOKIE_PREFIX + '-' + i];
      }
      if (encoded) {
        try { return decodeStorage(encoded); } catch (error) {
          console.warn('Classic cookie session could not be decoded:', error.message);
        }
      }
    }
    // Upgrade sessions from the previous localStorage-based release in place.
    try {
      var legacy = localStorage.getItem(key);
      if (legacy) {
        cookieStorageSet(key, legacy);
        return legacy;
      }
    } catch (error) {
      console.warn('Classic could not migrate the old local session:', error.message);
    }
    return null;
  }
  var cookieAuthStorage = {
    getItem: function (key) { return cookieStorageGet(key); },
    setItem: function (key, value) { cookieStorageSet(key, value); },
    removeItem: function (key) {
      var old = readCookies();
      Object.keys(old).forEach(function (name) {
        if (name.indexOf(AUTH_COOKIE_PREFIX + '-') === 0) writeCookie(name, '', 0);
      });
      try { localStorage.removeItem(key); } catch (error) { }
    }
  };

  function makeClient() {
    if (!window.supabase || !window.supabase.createClient) return null;
    return window.supabase.createClient(URL, KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: cookieAuthStorage,
        storageKey: AUTH_STORAGE_KEY
      }
    });
  }
  function collectStudioData() {
    var studio = {
      workspace: C.load('studioWorkspace', 'build-lab'),
      projects: [],
      agents: C.load('studioAgents', {}),
      shortcuts: C.load('studioShortcuts', null),
      customShortcuts: [],
      knowledge: [],
      automations: [],
      visualEditEnabled: !!C.load('visualEditEnabled', false),
      versions: []
    };
    var projectRows = C.load('studioProjects', []);
    var customShortcutRows = C.load('studioCustomShortcuts', []);
    var knowledgeRows = C.load('studioKnowledge', []);
    var automationRows = C.load('studioAutomations', []);
    studio.customShortcuts = (Array.isArray(customShortcutRows) ? customShortcutRows.slice(0, 30) : []).map(function (item) {
      return {
        id: String(item.id || '').slice(0, 80),
        name: String(item.name || '').slice(0, 60),
        note: String(item.note || '').slice(0, 120),
        prompt: String(item.prompt || '').slice(0, 5000),
        createdAt: item.createdAt || 0,
        updated: item.updated || item.createdAt || 0
      };
    }).filter(function (item) { return item.id && item.name && item.prompt; });
    studio.knowledge = (Array.isArray(knowledgeRows) ? knowledgeRows.slice(0, 50) : []).map(function (note) {
      return { id: note.id, title: String(note.title || '').slice(0, 100), body: String(note.body || '').slice(0, 1800), createdAt: note.createdAt || 0, updated: note.updated || note.createdAt || 0 };
    });
    studio.automations = (Array.isArray(automationRows) ? automationRows.slice(0, 20) : []).map(function (rule) {
      return { id: rule.id, title: String(rule.title || '').slice(0, 80), time: String(rule.time || '').slice(0, 5), repeat: String(rule.repeat || 'daily'), prompt: String(rule.prompt || '').slice(0, 1600), enabled: !!rule.enabled, updated: rule.updated || 0, lastFired: String(rule.lastFired || '') };
    });
    var projectBudget = 300000;
    (Array.isArray(projectRows) ? projectRows.slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }) : []).forEach(function (project) {
      if (!project || !project.files || typeof project.files !== 'object') return;
      var safeProject = Object.assign({}, project, { files: {} });
      Object.keys(project.files).forEach(function (path) {
        // Never sync common private key/config files as project assets.
        if (/(^|\/)\.env(?:$|\.)|(^|\/)(?:id_rsa|id_ed25519|credentials\.json|secrets?\.json)$/i.test(path)) return;
        safeProject.files[path] = String(project.files[path]);
      });
      safeProject.fileCount = Object.keys(safeProject.files).length;
      var encoded;
      try { encoded = JSON.stringify(safeProject); } catch (e) { return; }
      if (encoded.length > 150000 || encoded.length > projectBudget) return;
      studio.projects.push(safeProject);
      projectBudget -= encoded.length;
    });
    var versionBudget = 140000;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!key || key.indexOf('classic2_studioVersions:') !== 0) continue;
        var rows;
        try { rows = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { rows = []; }
        if (!Array.isArray(rows) || !rows.length) continue;
        var recent = rows.slice(-3);
        var value = { key: key.slice('classic2_'.length), rows: recent };
        var size = JSON.stringify(value).length;
        if (size > versionBudget) continue;
        studio.versions.push(value);
        versionBudget -= size;
      }
    } catch (e) { /* Storage enumeration can be unavailable in private browsing. */ }
    return studio;
  }
  function currentData() {
    var s = window.C && C.state;
    if (!s) return {};
    if (C.Shell && typeof C.Shell.saveActive === 'function') C.Shell.saveActive();
    var cfg = Object.assign({}, s.cfg || {});
    delete cfg.key;
    delete cfg.keys;
    delete cfg.pollinationsAppKey;
    return {
      version: 2,
      turns: s.turns || [],
      files: s.files || {},
      mem: s.mem || [],
      lessons: s.lessons || [],
      instr: s.instr || '',
      proj: s.proj || '',
      mode: s.mode || 'auto',
      threads: C.load('threads', []),
      active: C.load('active', ''),
      cfg: cfg,
      studio: collectStudioData()
    };
  }
  function hasLocalData() {
    return !!(window.C && C.state &&
      ((C.state.turns || []).length || Object.keys(C.state.files || {}).length));
  }
  async function cloudSync(force) {
    if (!client || !user || !window.C || !C.state) return;
    var payload = currentData();
    var result = await client.from('user_data').upsert({
      user_id: user.id,
      data: payload,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    if (result.error) {
      if (force) {
        toast('Cloud save failed: ' + result.error.message);
        throw result.error;
      }
      return false;
    }
    return true;
  }
  function mergeRows(localRows, remoteRows, idKey) {
    var byId = Object.create(null);
    (Array.isArray(remoteRows) ? remoteRows : []).forEach(function (item) {
      if (item == null) return;
      var id = idKey ? (typeof item === 'object' ? item[idKey] : null) : (typeof item === 'object' ? JSON.stringify(item) : String(item));
      if (id == null) return;
      byId[String(id)] = item;
    });
    (Array.isArray(localRows) ? localRows : []).forEach(function (item) {
      if (item == null) return;
      var id = idKey ? (typeof item === 'object' ? item[idKey] : null) : (typeof item === 'object' ? JSON.stringify(item) : String(item));
      if (id == null) return;
      var key = String(id);
      var existing = byId[key];
      if (!existing || (Number(item.updated) || 0) >= (Number(existing.updated) || 0)) byId[key] = item;
    });
    return Object.keys(byId).map(function (key) { return byId[key]; });
  }

  async function loadCloud() {
    if (!client || !user) return;
    var ownerId = user.id;
    var result = await client.from('user_data')
      .select('data,updated_at')
      .eq('user_id', ownerId)
      .maybeSingle();
    if (result.error) {
      toast('Could not load cloud data: ' + result.error.message);
      return;
    }
    if (cloudLoadedFor === ownerId || !user || user.id !== ownerId) return;

    if (!result.data || !result.data.data) {
      cloudLoadedFor = ownerId;
      await cloudSync(true);
      return;
    }

    var d = result.data.data;
    var s = C.state;
    var localThreads = C.load('threads', []);
    var remoteThreads = Array.isArray(d.threads) ? d.threads : [];
    var mergedThreads = mergeRows(localThreads, remoteThreads, 'id')
      .sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); })
      .slice(0, 60);
    var localActive = C.load('active', '');
    var remoteActive = d.active || '';
    var chosenActive = mergedThreads.some(function (t) { return t.id === localActive; })
      ? localActive
      : mergedThreads.some(function (t) { return t.id === remoteActive; })
        ? remoteActive
        : (mergedThreads[0] && mergedThreads[0].id) || '';

    C.save('threads', mergedThreads);
    if (chosenActive) C.save('active', chosenActive);

    var activeThread = mergedThreads.filter(function (t) { return t.id === chosenActive; })[0];
    var localTurns = Array.isArray(s.turns) ? s.turns : [];
    var newestTs = function (turns) {
      return (turns || []).reduce(function (m, t) { return Math.max(m, Number(t && t.ts) || 0); }, 0);
    };
    if (activeThread) {
      var cloudTurns = Array.isArray(activeThread.turns) ? activeThread.turns : [];
      var keepLocal = localTurns.length && newestTs(localTurns) >= newestTs(cloudTurns);
      s.turns = keepLocal ? localTurns : cloudTurns;
      s.files = activeThread.files && typeof activeThread.files === 'object' ? activeThread.files : {};
      s.proj = activeThread.project || '';
    } else {
      s.turns = localTurns.length ? localTurns : (Array.isArray(d.turns) ? d.turns : []);
      s.files = Object.assign({}, d.files && typeof d.files === 'object' ? d.files : {}, s.files || {});
      s.proj = s.proj || d.proj || '';
    }

    if (activeThread) {
      activeThread.turns = s.turns;
      activeThread.files = s.files;
      activeThread.project = s.proj;
      activeThread.updated = Math.max(activeThread.updated || 0, newestTs(s.turns));
      C.save('threads', mergedThreads);
    }
    s.mem = mergeRows(s.mem, d.mem, null);
    s.lessons = mergeRows(s.lessons, d.lessons, null);
    s.instr = s.instr || (typeof d.instr === 'string' ? d.instr : '');
    s.mode = s.mode || d.mode || 'auto';
    if (d.cfg && typeof d.cfg === 'object') {
      var safe = Object.assign({}, d.cfg, s.cfg || {});
      delete safe.key;
      delete safe.keys;
      delete safe.pollinationsAppKey;
      s.cfg = safe;
    }

    // Merge Studio's project library and role settings as account data too.
    // Provider/API keys are deliberately excluded from this cloud payload.
    if (d.studio && typeof d.studio === 'object') {
      var studio = d.studio;
      var localProjects = C.load('studioProjects', []);
      var cloudProjects = Array.isArray(studio.projects) ? studio.projects : [];
      var mergedProjects = mergeRows(localProjects, cloudProjects, 'id')
        .sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); })
        .slice(0, 20);
      if (mergedProjects.length) C.save('studioProjects', mergedProjects);

      var localAgents = C.load('studioAgents', {});
      var cloudAgents = studio.agents && typeof studio.agents === 'object' ? studio.agents : {};
      var localMemories = localAgents.memories && typeof localAgents.memories === 'object' ? localAgents.memories : {};
      var cloudMemories = cloudAgents.memories && typeof cloudAgents.memories === 'object' ? cloudAgents.memories : {};
      C.save('studioAgents', {
        active: localAgents.active || cloudAgents.active || 'coder',
        memories: Object.assign({}, cloudMemories, localMemories)
      });

      if (!C.load('studioWorkspace', null) && studio.workspace) C.save('studioWorkspace', studio.workspace);
      if (!Array.isArray(C.load('studioShortcuts', null)) && Array.isArray(studio.shortcuts)) C.save('studioShortcuts', studio.shortcuts);
      var localCustomShortcuts = C.load('studioCustomShortcuts', []);
      var cloudCustomShortcuts = Array.isArray(studio.customShortcuts) ? studio.customShortcuts : [];
      C.save('studioCustomShortcuts', mergeRows(localCustomShortcuts, cloudCustomShortcuts, 'id')
        .sort(function (a, b) { return (b.updated || b.createdAt || 0) - (a.updated || a.createdAt || 0); }).slice(0, 30));
      var localKnowledge = C.load('studioKnowledge', []);
      var cloudKnowledge = Array.isArray(studio.knowledge) ? studio.knowledge : [];
      C.save('studioKnowledge', mergeRows(localKnowledge, cloudKnowledge, 'id').sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }).slice(0, 80));
      var localAutomations = C.load('studioAutomations', []);
      var cloudAutomations = Array.isArray(studio.automations) ? studio.automations : [];
      C.save('studioAutomations', mergeRows(localAutomations, cloudAutomations, 'id').slice(0, 30));
      if (C.load('visualEditEnabled', null) === null && typeof studio.visualEditEnabled === 'boolean') C.save('visualEditEnabled', studio.visualEditEnabled);

      (Array.isArray(studio.versions) ? studio.versions : []).forEach(function (item) {
        if (!item || typeof item.key !== 'string' || item.key.indexOf('studioVersions:') !== 0 || !Array.isArray(item.rows)) return;
        var localRows = C.load(item.key, []);
        var mergedVersions = mergeRows(localRows, item.rows, 'id')
          .sort(function (a, b) { return (a.at || 0) - (b.at || 0); })
          .slice(-12);
        C.save(item.key, mergedVersions);
      });
    }

    cloudLoadedFor = ownerId;
    if (C.persist) C.persist();
    if (typeof C.onCloudDataLoaded === 'function') C.onCloudDataLoaded();
    // Send the merged result back so chats created on either device survive.
    await cloudSync(false);
  }

  function emailName(address) {
    var email = String(address || '').trim();
    var part = email.split('@')[0] || 'Classic';
    return part.replace(/[._+-]+/g, ' ').replace(/\b\w/g, function (x) { return x.toUpperCase(); });
  }
  function pendingName() {
    try { return (localStorage.getItem(PENDING_NAME) || '').trim(); }
    catch (e) { return ''; }
  }
  function applyName(name) {
    if (!window.C || !C.state || !C.state.cfg) return;
    var clean = String(name || '').trim().slice(0, 32);
    if (!clean) return;
    if (C.state.cfg.name !== clean) {
      C.state.cfg.name = clean;
      C.persist();
    }
  }
  function setAccountButton() {
    var button = $('#accountBtn');
    if (!button) return;
    if (user) {
      button.textContent = (profile && (profile.display_name || profile.username)) ||
        (C.state && C.state.cfg && C.state.cfg.name) || 'Account';
      button.title = user.email || 'Your Classic account';
    } else {
      button.textContent = 'Sign in';
      button.title = 'Sign in with your email';
    }
  }
  function gateStatus(message, state) {
    var gate = $('#authGate');
    var status = $('#authStatus');
    var retry = $('#authRetry');
    if (gate) {
      gate.classList.remove('checking', 'sending', 'failed', 'waiting', 'form-error');
      if (state) gate.classList.add(state);
    }
    if (retry) retry.classList.toggle('hide', state !== 'failed');
    if (status) status.textContent = message || '';
  }

  function handoffEndpoint() {
    // The installed Home Screen app is hosted on GitHub Pages (static hosting);
    // its API requests must reach the Node service on Render.
    return location.hostname === 'sleepy-classic.github.io'
      ? 'https://classic-ai-wzjy.onrender.com/api/auth/handoff'
      : '/api/auth/handoff';
  }

  function withTimeout(promise, ms, message) {
    var timer;
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        timer = setTimeout(function () { reject(new Error(message || 'The request timed out.')); }, ms);
      })
    ]).finally(function () { clearTimeout(timer); });
  }
  function showGate(message, state) {
    if (C.load('gate_skip', false)) { hideGate(); return; }
    var gate = $('#authGate');
    if (gate) gate.classList.remove('hide');
    gateStatus(message || 'Sign in with your email to open your Classic workspace.', state || 'ready');
  }
  function skipGate() {
    C.save('gate_skip', true);
    hideGate();
    if (C.Shell && C.Shell.isHome && C.UI) C.UI.renderThread();
  }
  function hideGate() {
    var gate = $('#authGate');
    if (gate) gate.classList.add('hide');
  }

  async function hydrateAccount(account) {
    if (!client || !account || hydratingUser === account.id) return;
    hydratingUser = account.id;
    try {
      var queried = await client.from('profiles').select('*').eq('id', account.id).maybeSingle();
      if (queried.error) throw queried.error;
      profile = queried.data || null;

      var localName = pendingName();
      var meta = account.user_metadata || {};
      var name = localName ||
        (profile && (profile.display_name || profile.username)) ||
        meta.display_name || meta.full_name ||
        emailName(account.email);

      if (!profile || localName) {
        var saved = await client.from('profiles').upsert({
          id: account.id,
          display_name: name,
          username: profile && profile.username || null,
          bio: profile && profile.bio || '',
          avatar_url: profile && profile.avatar_url || null,
          updated_at: new Date().toISOString()
        }).select('*').single();
        if (!saved.error && saved.data) profile = saved.data;
      }

      if (localName) {
        try {
          var updated = await client.auth.updateUser({ data: { display_name: name, full_name: name } });
          if (updated.error) console.warn('Could not update account display name:', updated.error.message);
        } catch (e) {
          console.warn('Could not update account display name:', e.message);
        }
        try { localStorage.removeItem(PENDING_NAME); } catch (e) { }
      }

      if (user && user.id === account.id) {
        applyName((profile && profile.display_name) || name);
        setAccountButton();
        if (typeof C.onAccountProfileLoaded === 'function') C.onAccountProfileLoaded(profile);
        await loadCloud();
        // Keep the signed-in profile name as the greeting name after cloud restore.
        applyName((profile && profile.display_name) || name);
        if (typeof C.onAccountProfileLoaded === 'function') C.onAccountProfileLoaded(profile);
      }
    } catch (error) {
      console.warn('Classic account sync could not finish:', error && error.message);
      applyName(pendingName() || (account.user_metadata && (account.user_metadata.display_name || account.user_metadata.full_name)) || emailName(account.email));
    } finally {
      if (hydratingUser === account.id) hydratingUser = null;
    }
  }

  async function refresh() {
    if (!client) return null;
    if (refreshing) return refreshing;
    refreshing = (async function () {
      var result = await withTimeout(client.auth.getSession(), 7000, 'Account check took too long. You can still sign in below.');
      if (result.error) throw result.error;
      var nextUser = result.data && result.data.session && result.data.session.user || null;
      if ((user && nextUser && user.id !== nextUser.id) || (!nextUser && user)) {
        cloudLoadedFor = null;
        profile = null;
      }
      user = nextUser;

      if (user) {
        var meta = user.user_metadata || {};
        var name = pendingName() || (profile && (profile.display_name || profile.username)) ||
          meta.display_name || meta.full_name || emailName(user.email);
        applyName(name);
        hideGate();
        setAccountButton();
        if (timer) clearInterval(timer);
        timer = setInterval(function () { cloudSync(false).catch(function () {}); }, 30000);
        hydrateAccount(user).catch(function (error) {
          console.warn('Classic account hydration failed:', error && error.message);
        });
      } else {
        if (timer) clearInterval(timer);
        timer = null;
        showGate();
        setAccountButton();
      }
      return user;
    })().finally(function () { refreshing = null; });
    return refreshing;
  }

  function field(parent, label, type, placeholder, value) {
    var wrap = el('label', 'account-field');
    wrap.appendChild(el('span', 'fl', label));
    var input = el('input');
    input.type = type || 'text';
    input.placeholder = placeholder || '';
    input.value = value || '';
    input.autocomplete = type === 'password' ? 'current-password' : 'off';
    wrap.appendChild(input);
    parent.appendChild(wrap);
    return input;
  }
  function button(parent, label, cls, fn) {
    var b = el('button', 'btn ' + (cls || ''), label);
    b.type = 'button';
    b.addEventListener('click', fn);
    parent.appendChild(b);
    return b;
  }

  function showAuth(mode) {
    var old = $('#accountModal');
    if (old) old.remove();
    var m = el('div', 'modal account-modal');
    m.id = 'accountModal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    var panel = el('div', 'sheet account-sheet');
    m.appendChild(panel);
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      if (e.target === m) {
        m.remove();
        if (!user) showGate();
      }
    });
    panel.appendChild(el('div', 'account-kicker mono', 'CLASSIC IDENTITY'));
    panel.appendChild(el('h2', '', mode === 'signup' ? 'Create your account' : 'Welcome back'));
    panel.appendChild(el('p', 'sub', 'Your profile, conversations and workspace can follow you between devices.'));
    var name = mode === 'signup' ? field(panel, 'Display name', 'text', 'How should Classic call you?') : null;
    var email = field(panel, 'Email address', 'email', 'you@example.com');
    var pass = field(panel, 'Password', 'password', 'At least 8 characters');
    var status = el('p', 'account-status', '');
    panel.appendChild(status);
    var submit = button(panel, mode === 'signup' ? 'Create account' : 'Sign in', '', async function () {
      if (busy || !client) return;
      busy = true;
      submit.disabled = true;
      submit.textContent = 'Please wait…';
      status.textContent = '';
      try {
        var result = mode === 'signup'
          ? await client.auth.signUp({
              email: email.value.trim(),
              password: pass.value,
              options: { data: { display_name: name.value.trim(), full_name: name.value.trim() }, emailRedirectTo: location.origin + location.pathname }
            })
          : await client.auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
        if (result.error) throw result.error;
        if (mode === 'signup' && !result.data.session) {
          status.textContent = 'Check your email to confirm your account, then return here to sign in.';
          submit.textContent = 'Account created';
        } else {
          m.remove();
          await refresh();
          toast(mode === 'signup' ? 'Account created' : 'Signed in');
        }
      } catch (error) {
        status.textContent = error.message || 'Authentication failed';
      } finally {
        busy = false;
        submit.disabled = false;
        if (submit.textContent === 'Please wait…') submit.textContent = mode === 'signup' ? 'Create account' : 'Sign in';
      }
    });
    button(panel, 'Continue with Google', 'ghost', async function () {
      if (!client) return;
      status.textContent = 'Opening Google…';
      var result = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
      if (result.error) status.textContent = result.error.message;
    });
    button(panel, 'Connect GitHub', 'ghost', function () {
      if (!window.GH || typeof window.GH.login !== 'function') {
        status.textContent = 'GitHub connection is unavailable right now. Refresh Classic and try again.';
        return;
      }
      status.textContent = 'Redirecting to GitHub…';
      window.GH.login();
    });
    var switcher = el('p', 'account-switch');
    switcher.appendChild(document.createTextNode(mode === 'signup' ? 'Already have an account? ' : 'New to Classic? '));
    var switchButton = el('button', 'linky', mode === 'signup' ? 'Sign in' : 'Create one');
    switchButton.type = 'button';
    switchButton.onclick = function () { showAuth(mode === 'signup' ? 'login' : 'signup'); };
    switcher.appendChild(switchButton);
    panel.appendChild(switcher);
    panel.appendChild(el('p', 'account-foot', 'Email sign-in uses a one-time link. Your model API keys stay on this device.'));
  }

  async function createHandoffCode() {
    if (!client || !user) throw new Error('Sign in before connecting another device.');
    // Save the current workspace before moving this session to the Home Screen app.
    await cloudSync(true);
    var result = await client.auth.getSession();
    if (result.error) throw result.error;
    var session = result.data && result.data.session;
    if (!session || !session.access_token || !session.refresh_token) throw new Error('Your sign-in session is not ready. Sign in again and retry.');
    var response = await withTimeout(fetch(handoffEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        action: 'create',
        access_token: session.access_token,
        refresh_token: session.refresh_token
      })
    }), 12000, 'Could not create a device code. Try again.');
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok || !data.code) throw new Error(data.error || 'Could not create a device code.');
    if (data.browser_session && data.browser_session.access_token && data.browser_session.refresh_token) {
      var rotated = await client.auth.setSession(data.browser_session);
      if (rotated.error) throw rotated.error;
      await refresh();
    }
    return data;
  }

  async function finishHandoffTransfer(status) {
    if (finishingHandoffTransfer) return;
    finishingHandoffTransfer = true;
    try {
      await cloudSync(true);
      if (timer) clearInterval(timer);
      timer = null;
      clearTimeout(C._cloudSaveTimer);
      // Do not call auth.signOut(): that would revoke the refresh token the
      // Home Screen app has just received. Clear only this Safari container.
      cookieAuthStorage.removeItem(AUTH_STORAGE_KEY);
      user = null;
      profile = null;
      cloudLoadedFor = null;
      setAccountButton();
      if (status) status.textContent = 'Session transferred. Open your Home Screen app and enter the copied code. This browser is signing out; sign in again here later if you also want a separate browser session.';
      location.replace(location.origin + location.pathname + '?handoff=transferred');
    } catch (error) {
      finishingHandoffTransfer = false;
      if (status) status.textContent = 'Could not save your workspace before transfer: ' + (error.message || 'try again');
    }
  }

  var finishingHandoffTransfer = false;

  function showHandoffCode() {
    var modal = el('div', 'modal account-modal');
    modal.id = 'handoffModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    var panel = el('div', 'sheet account-sheet');
    modal.appendChild(panel);
    document.body.appendChild(modal);
    modal.addEventListener('click', function (event) { if (event.target === modal) modal.remove(); });
    panel.appendChild(el('div', 'account-kicker mono', 'DEVICE CONNECTION'));
    panel.appendChild(el('h2', '', 'Move sign-in to your Home Screen app'));
    panel.appendChild(el('p', 'sub', 'Create a one-time code here, then enter it in Classic on your iPhone Home Screen. Copying the code transfers this sign-in to that app. You can sign in again here afterward for a separate browser session.'));
    var status = el('p', 'account-status', 'The code expires after 10 minutes and can only be used once. Keep this page open until you have copied it.');
    panel.appendChild(status);
    var code = el('div', 'handoff-code hide', '');
    code.setAttribute('aria-live', 'polite');
    panel.appendChild(code);
    var manualFinish = button(panel, 'I copied it manually — finish transfer', 'ghost', async function () {
      await finishHandoffTransfer(status);
    });
    manualFinish.classList.add('hide');

    var create = button(panel, 'Create one-time code', '', async function () {
      if (finishingHandoffTransfer) return;
      create.disabled = true;
      create.textContent = 'Creating code…';
      status.textContent = 'Saving your workspace and securing the account session…';
      try {
        var data = await createHandoffCode();
        code.textContent = data.code;
        code.classList.remove('hide');
        copy.classList.remove('hide');
        manualFinish.classList.remove('hide');
        status.textContent = 'Copy this code, then open the Home Screen app and choose “Connect using a code from your browser”. Copying transfers the session out of this browser.';
        create.textContent = 'Create a new code';
        create.disabled = false;
      } catch (error) {
        status.textContent = error.message || 'Could not create a device code.';
        create.textContent = 'Try again';
        create.disabled = false;
      }
    });

    var copy = button(panel, 'Copy code and transfer sign-in', '', async function () {
      var value = code.textContent.trim();
      if (!value) return;
      try {
        var copied = false;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(value);
          copied = true;
        } else {
          var input = el('textarea');
          input.value = value;
          panel.appendChild(input);
          input.select();
          copied = document.execCommand('copy');
          input.remove();
        }
        if (!copied) throw new Error('Copy was blocked. Press and hold the code, then use the manual transfer button.');
        await finishHandoffTransfer(status);
      } catch (error) {
        status.textContent = error.message || 'Copy was blocked. Press and hold the code, then use the manual transfer button.';
        manualFinish.classList.remove('hide');
      }
    });
    copy.classList.add('hide');

    panel.appendChild(el('p', 'account-foot', 'The code is valid for 10 minutes and works once. After transfer, sign in again in Safari if you want both the browser and Home Screen app active separately.'));
  }

  function showPairCodeForm() {
    var modal = el('div', 'modal account-modal');
    modal.id = 'pairCodeModal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    var panel = el('div', 'sheet account-sheet');
    modal.appendChild(panel);
    document.body.appendChild(modal);
    modal.addEventListener('click', function (event) { if (event.target === modal) modal.remove(); });
    panel.appendChild(el('div', 'account-kicker mono', 'DEVICE CONNECTION'));
    panel.appendChild(el('h2', '', 'Connect this Home Screen app'));
    panel.appendChild(el('p', 'sub', 'On the browser where you are already signed in, open Account → Connect Home Screen app and create a one-time code.'));
    var codeInput = field(panel, 'One-time code', 'text', 'Paste the 16-character code');
    codeInput.autocomplete = 'one-time-code';
    codeInput.inputMode = 'text';
    codeInput.maxLength = 16;
    codeInput.style.textTransform = 'uppercase';
    var status = el('p', 'account-status', '');
    panel.appendChild(status);
    var submit = button(panel, 'Connect this app', '', async function () {
      if (busy) return;
      var code = codeInput.value.replace(/[^a-f0-9]/gi, '').toUpperCase();
      if (!/^[A-F0-9]{16}$/.test(code)) {
        status.textContent = 'Enter the complete 16-character code.';
        codeInput.focus();
        return;
      }
      busy = true;
      submit.disabled = true;
      submit.textContent = 'Connecting…';
      status.textContent = 'Verifying the one-time code…';
      try {
        var response = await withTimeout(fetch(handoffEndpoint(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ action: 'redeem', code: code })
        }), 12000, 'The code request timed out. Create a new code and try again.');
        var data = await response.json().catch(function () { return {}; });
        if (!response.ok || !data.access_token || !data.refresh_token) throw new Error(data.error || 'The code is invalid or has expired.');
        var connected = await client.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token
        });
        if (connected.error) throw connected.error;
        modal.remove();
        await refresh();
        if (typeof C.onAuthReady === 'function') C.onAuthReady(user);
        toast('Home Screen app connected');
      } catch (error) {
        status.textContent = error.message || 'Could not connect this app.';
      } finally {
        busy = false;
        submit.disabled = false;
        submit.textContent = 'Connect this app';
      }
    });
    var cancel = button(panel, 'Cancel', 'ghost', function () { modal.remove(); });
    cancel.style.marginTop = '8px';
  }

  function showProfile() {
    var p = $('#accountModal');
    if (p) p.remove();
    var panel = el('div', 'modal account-modal');
    panel.id = 'accountModal';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    var sheet = el('div', 'sheet account-sheet');
    panel.appendChild(sheet);
    document.body.appendChild(panel);
    panel.addEventListener('click', function (e) { if (e.target === panel) panel.remove(); });
    var avatar = profile && profile.avatar_url;
    var head = el('div', 'account-profile-head');
    var img = el('div', 'account-avatar', (profile && profile.display_name || user && user.email || 'C').slice(0, 1).toUpperCase());
    if (avatar) {
      img.textContent = '';
      img.style.backgroundImage = 'url("' + avatar.replace(/"/g, '%22') + '")';
    }
    head.appendChild(img);
    var meta = el('div', '');
    meta.appendChild(el('div', 'account-kicker mono', 'SIGNED IN'));
    meta.appendChild(el('h2', '', profile && profile.display_name || user.email));
    meta.appendChild(el('p', 'sub', user.email || ''));
    head.appendChild(meta);
    sheet.appendChild(head);

    var display = field(sheet, 'Display name', 'text', 'Your name', profile && profile.display_name || C.state.cfg.name);
    var username = field(sheet, 'Username', 'text', 'classic_user', profile && profile.username);
    var bio = field(sheet, 'Bio', 'text', 'A little about you', profile && profile.bio);
    var photo = field(sheet, 'Profile picture URL (optional)', 'url', 'https://…', profile && profile.avatar_url);
    var file = el('input', 'account-file');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/webp';
    var uploadLabel = el('label', 'account-field');
    uploadLabel.appendChild(el('span', 'fl', 'Upload profile picture (max 2 MB)'));
    uploadLabel.appendChild(file);
    sheet.appendChild(uploadLabel);
    var status = el('p', 'account-status', '');
    sheet.appendChild(status);

    button(sheet, 'Save profile', '', async function () {
      var un = username.value.trim().toLowerCase();
      if (un && !/^[a-z0-9_]{3,24}$/.test(un)) {
        status.textContent = 'Username must be 3–24 characters: letters, numbers or underscores.';
        return;
      }
      var avatarUrl = photo.value.trim();
      if (file.files[0]) {
        var f = file.files[0];
        if (f.size > 2097152) { status.textContent = 'Image must be 2 MB or smaller.'; return; }
        var ext = f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg';
        var path = user.id + '/' + Date.now() + '.' + ext;
        var upload = await client.storage.from('classic-avatars').upload(path, f, { upsert: true, contentType: f.type });
        if (upload.error) { status.textContent = upload.error.message; return; }
        avatarUrl = client.storage.from('classic-avatars').getPublicUrl(path).data.publicUrl;
      }
      try {
        var saved = await client.from('profiles').upsert({
          id: user.id,
          username: un || null,
          display_name: display.value.trim(),
          bio: bio.value.trim(),
          avatar_url: avatarUrl || null,
          updated_at: new Date().toISOString()
        }).select('*').single();
        if (saved.error) throw saved.error;
        profile = saved.data;
        var updated = await client.auth.updateUser({ data: { display_name: display.value.trim(), full_name: display.value.trim() } });
        if (updated.error) throw updated.error;
        applyName(display.value.trim());
        setAccountButton();
        showProfile();
        toast('Profile saved');
      } catch (error) {
        status.textContent = error.message || 'Could not save profile';
      }
    });

    button(sheet, 'Connect Home Screen app', 'ghost', showHandoffCode);
    button(sheet, 'Sync this device to your account', 'ghost', async function () {
      await cloudSync(true);
    });
    button(sheet, 'Sign out', 'ghost', signOut);
    sheet.appendChild(el('p', 'account-foot', 'Your provider API keys stay on this device. Classic never uploads them to your account.'));
  }

  async function signOut() {
    if (!client) return;
    try {
      try { await cloudSync(false); } catch (syncError) {
        console.warn('Cloud data could not sync before sign-out:', syncError && syncError.message);
      }
      var result = await client.auth.signOut();
      if (result.error) throw result.error;
      if ($('#accountModal')) $('#accountModal').remove();
      cloudLoadedFor = null;
      profile = null;
      user = null;
      await refresh();
      toast('Signed out');
    } catch (error) {
      toast('Could not sign out: ' + (error.message || 'unknown error'));
    }
  }

  function bindGate() {
    var form = $('#authForm');
    var email = $('#authEmail');
    var displayName = $('#authDisplayName');
    var send = $('#authSendLink');
    var retry = $('#authRetry');
    if (form) form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (busy) return;
      if (!client) {
        gateStatus('Account service is unavailable. Refresh the page and try again.', 'failed');
        return;
      }
      var address = email && email.value.trim();
      if (!address || !email.checkValidity()) {
        gateStatus('Enter a valid email address to continue.', 'failed');
        if (email) email.focus();
        return;
      }
      var name = displayName ? displayName.value.trim().slice(0, 32) : '';
      busy = true;
      if (send) { send.disabled = true; send.textContent = 'Sending link…'; }
      gateStatus('Sending your secure sign-in link…', 'sending');
      try {
        try { localStorage.setItem(PENDING_NAME, name); } catch (e) { }
        var result = await withTimeout(client.auth.signInWithOtp({
          email: address,
          options: {
            emailRedirectTo: location.origin + location.pathname,
            shouldCreateUser: true,
            data: name ? { display_name: name, full_name: name } : {}
          }
        }), 15000, 'Email sign-in is taking too long. Check your connection and try again.');
        if (result.error) throw result.error;
        gateStatus('Check your inbox for the sign-in link. Open it on this device to continue into Classic.', 'waiting');
        if (send) send.textContent = 'Send another link';
      } catch (error) {
        gateStatus(error.message || 'Could not send your sign-in link. Try again.', 'form-error');
        if (send) send.textContent = 'Try again';
      } finally {
        busy = false;
        if (send) send.disabled = false;
      }
    });
    if (retry) retry.addEventListener('click', async function () {
      gateStatus('Checking your account…', 'checking');
      try {
        await refresh();
        if (!user) showGate('Enter your email and we’ll send you a secure sign-in link.', 'ready');
      } catch (error) {
        showGate('Could not connect to the account service: ' + (error.message || 'unknown error'), 'failed');
      }
    });
    // Capture the returning-account action at document level. This survives
    // mobile overlay/touch event handling and prevents parent handlers eating the tap.
    if (!document.documentElement.dataset.classicLoginTapBound) {
      document.documentElement.dataset.classicLoginTapBound = '1';
      document.addEventListener('click', function (event) {
        var target = event.target && event.target.closest
          ? event.target.closest('#authExistingLogin') : null;
        if (!target) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        if (target.disabled) return;
        hideGate();
        showAuth('login');
      }, true);
    }
    var password = $('#authUsePassword');
    if (password) password.addEventListener('click', function () {
      hideGate();
      showAuth('login');
    });
    var pair = $('#authUsePairCode');
    if (pair) pair.addEventListener('click', function () { showPairCodeForm(); });
  }

  async function init() {
    bindGate();
    var params = new URLSearchParams(location.search);
    var handoffTransferred = params.get('handoff') === 'transferred';
    if (params.get('github') === 'connected') {
      toast('GitHub connected');
      params.delete('github');
    }
    if (handoffTransferred) params.delete('handoff');
    if (location.search) {
      var clean = location.pathname + (params.toString() ? '?' + params.toString() : '') + location.hash;
      history.replaceState({}, '', clean);
    }
    try {
      client = makeClient();
    } catch (error) {
      showGate('The account service could not start: ' + (error.message || 'unknown error'), 'failed');
      resolveBoot({ user: null, error: error });
      return;
    }
    if (!client) {
      showGate('The account service did not load. Check your connection and refresh the page.', 'failed');
      resolveBoot({ user: null, error: new Error('Supabase client unavailable') });
      return;
    }
    try {
      client.auth.onAuthStateChange(function (event, session) {
        var next = session && session.user || null;
        if (user && (!next || user.id !== next.id)) {
          cloudLoadedFor = null;
          profile = null;
        }
        user = next;
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED' || event === 'SIGNED_OUT') {
          setTimeout(function () {
            refresh().then(function (signedIn) {
              if (signedIn && typeof C.onAuthReady === 'function') C.onAuthReady(signedIn);
            }).catch(function (error) {
              showGate('Could not restore your sign-in: ' + (error.message || 'unknown error'), 'failed');
            });
          }, 0);
        }
      });
      gateStatus('Checking your account…', 'checking');
      await refresh();
      if (!user && handoffTransferred) {
        showGate('Your sign-in was moved to the Home Screen app. Enter your email again here if you want a separate Safari session.', 'ready');
      }
      resolveBoot({ user: user, error: null });
      if (user && typeof C.onAuthReady === 'function') C.onAuthReady(user);
    } catch (error) {
      console.warn('Classic could not restore the account session:', error && error.message);
      user = null;
      showGate('Could not check your account. Retry, or sign in with your email below.', 'failed');
      resolveBoot({ user: null, error: error });
    }
  }

  C.Auth = {
    ready: ready,
    current: function () { return user; },
    getAccessToken: async function () {
      if (!client) return null;
      var result = await client.auth.getSession();
      if (result.error) throw result.error;
      return result.data && result.data.session ? result.data.session.access_token : null;
    },
    profile: function () { return profile; },
    showGate: function () { showGate(); },
    skipGate: function () { skipGate(); },
    showAuth: function (mode) { showAuth(mode || 'login'); },
    showProfile: function () { if (user) showProfile(); else showGate(); },
    showHandoffCode: showHandoffCode,
    showPairCodeForm: showPairCodeForm,
    createHandoffCode: createHandoffCode,
    signOut: signOut
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  // Wrap persistence only after the account client is initialized; model keys are excluded above.
  function hookCloudPersistence() {
    if (!window.C || !C.persist || C._authPersistHooked) return;
    C._authPersistHooked = true;
    function scheduleCloudSync() {
      if (!user) return;
      clearTimeout(C._cloudSaveTimer);
      C._cloudSaveTimer = setTimeout(function () {
        cloudSync(false).catch(function () {});
      }, 1800);
    }
    var original = C.persist;
    C.persist = function () {
      original();
      scheduleCloudSync();
    };
    var originalSave = C.save;
    C.save = function (key, value) {
      var result = originalSave(key, value);
      if (/^(studioProjects|studioWorkspace|studioAgents|studioShortcuts|studioKnowledge|studioAutomations|visualEditEnabled)$/.test(String(key)) ||
          String(key).indexOf('studioVersions:') === 0) scheduleCloudSync();
      return result;
    };
  }
  var hookTimer = setInterval(function () {
    if (window.C && C.persist) {
      clearInterval(hookTimer);
      hookCloudPersistence();
    }
  }, 50);
  window.addEventListener('pagehide', function () {
    if (user) cloudSync(false).catch(function () {});
  });
})();
