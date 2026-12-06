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
  function makeClient() {
    if (!window.supabase || !window.supabase.createClient) return null;
    return window.supabase.createClient(URL, KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  }
  function currentData() {
    var s = window.C && C.state;
    if (!s) return {};
    var cfg = Object.assign({}, s.cfg || {});
    delete cfg.key;
    delete cfg.keys;
    delete cfg.pollinationsAppKey;
    return {
      version: 1,
      turns: s.turns || [],
      files: s.files || {},
      mem: s.mem || [],
      lessons: s.lessons || [],
      instr: s.instr || '',
      proj: s.proj || '',
      mode: s.mode || 'auto',
      cfg: cfg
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
    if (result.error && force) toast('Cloud save failed: ' + result.error.message);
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
    if (hasLocalData()) {
      cloudLoadedFor = ownerId;
      await cloudSync(false);
      return;
    }
    var d = result.data.data;
    var s = C.state;
    s.turns = Array.isArray(d.turns) ? d.turns : [];
    s.files = d.files && typeof d.files === 'object' ? d.files : {};
    s.mem = Array.isArray(d.mem) ? d.mem : [];
    s.lessons = Array.isArray(d.lessons) ? d.lessons : [];
    s.instr = typeof d.instr === 'string' ? d.instr : '';
    s.proj = typeof d.proj === 'string' ? d.proj : '';
    s.mode = d.mode || 'auto';
    if (d.cfg && typeof d.cfg === 'object') {
      var safe = Object.assign({}, d.cfg);
      delete safe.key;
      delete safe.keys;
      delete safe.pollinationsAppKey;
      s.cfg = Object.assign(s.cfg, safe);
    }
    if (C.persist) C.persist();
    cloudLoadedFor = ownerId;
    if (typeof C.onCloudDataLoaded === 'function') C.onCloudDataLoaded();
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
    var gate = $('#authGate');
    if (gate) gate.classList.remove('hide');
    gateStatus(message || 'Sign in with your email to open your Classic workspace.', state || 'ready');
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
      status.textContent = 'Redirecting to GitHub…';
      location.href = '/api/auth/login';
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
    var password = $('#authUsePassword');
    if (password) password.addEventListener('click', function () {
      hideGate();
      showAuth('login');
    });
  }

  async function init() {
    bindGate();
    var params = new URLSearchParams(location.search);
    if (params.get('github') === 'connected') {
      toast('GitHub connected');
      params.delete('github');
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
    profile: function () { return profile; },
    showGate: function () { showGate(); },
    showAuth: function (mode) { showAuth(mode || 'login'); },
    showProfile: function () { if (user) showProfile(); else showGate(); },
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
    var original = C.persist;
    C.persist = function () {
      original();
      if (user) {
        clearTimeout(C._cloudSaveTimer);
        C._cloudSaveTimer = setTimeout(function () {
          cloudSync(false).catch(function () {});
        }, 1800);
      }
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
