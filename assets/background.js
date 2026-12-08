/* Classic background jobs — opt-in, free-only, resumable via Supabase. */
(function (C) {
  'use strict';
  if (!C || !C.state) return;

  var API_URL = 'https://lwxtgbleoysggleccprd.supabase.co/functions/v1/classic-background-api';
  var SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_FVptZb-QgFyTcqUnt25yuA_98G0Cr-K';
  var routing = !!C.load('background_routing', false);
  var enabled = false;
  var credential = null;
  var latestJobs = [];
  var busy = false;
  var pollTimer = null;
  var processed = C.load('background_processed', []);
  if (!Array.isArray(processed)) processed = [];

  function $(selector, root) { return (root || document).querySelector(selector); }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function toast(message) {
    if (C.toast) C.toast(message);
    else console.info(message);
  }
  function currentModel() {
    var cfg = C.state.cfg || {};
    return { provider: String(cfg.provider || ''), model: String(cfg.model || '') };
  }
  function eligibleModel() {
    var selected = currentModel();
    return selected.provider === 'openrouter' &&
      (selected.model === 'openrouter/free' || /^[a-z0-9][a-z0-9._/-]{2,180}:free$/.test(selected.model));
  }
  function updateButton() {
    var button = $('#backgroundModeBtn');
    if (!button) return;
    button.classList.toggle('active', routing);
    button.textContent = routing ? 'Background on' : (enabled ? 'Enable background' : 'Set up background');
    button.title = routing ? 'Background routing is on' : enabled ? 'Turn on background routing' : 'Set up optional background mode';
    button.setAttribute('aria-pressed', routing ? 'true' : 'false');
    button.title = routing
      ? 'Background mode is on. Tap to turn it off.'
      : (enabled ? 'Background key is saved. Tap to route new requests in background.' : 'Set up background mode');
  }

  async function accessToken() {
    if (!C.Auth || !C.Auth.current || !C.Auth.current()) throw new Error('Sign in to Classic before enabling background mode.');
    if (!C.Auth.getAccessToken) throw new Error('Refresh Classic to load secure account access.');
    var token = await C.Auth.getAccessToken();
    if (!token) throw new Error('Your sign-in session expired. Sign in again.');
    return token;
  }

  async function api(action, payload) {
    var token = await accessToken();
    var response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_PUBLISHABLE_KEY,
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify(Object.assign({ action: action }, payload || {}))
    });
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(data.error || 'Background service returned HTTP ' + response.status + '.');
    return data;
  }

  function setRouting(value) {
    routing = !!value && enabled;
    C.save('background_routing', routing);
    updateButton();
    if (routing) toast('New text requests will run in background.');
    else toast('Background routing is off. New requests run in this browser.');
  }

  function closeModal(modal) {
    if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
  }

  function openSettings() {
    var old = $('#backgroundSettings');
    if (old) old.remove();

    var modal = el('div', 'bg-modal');
    modal.id = 'backgroundSettings';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'bgSettingsTitle');

    var sheet = el('div', 'bg-settings-sheet');
    var head = el('div', 'bg-settings-head');
    var kicker = el('div', 'bg-kicker mono', 'CLASSIC / BACKGROUND');
    var close = el('button', 'iconbtn', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.onclick = function () { closeModal(modal); };
    head.appendChild(kicker);
    head.appendChild(close);
    sheet.appendChild(head);

    sheet.appendChild(el('h2', null, 'Keep tasks running'));
    sheet.appendChild(el('p', 'bg-settings-copy',
      'Classic can save a task to Supabase and continue it in scheduled worker runs after you close the app. Each run checkpoints its progress, so a task can take longer than one 150-second function window.'
    ));

    var disclosure = el('div', 'bg-disclosure');
    disclosure.appendChild(el('b', null, 'Your key stays local unless you enable this.'));
    disclosure.appendChild(el('p', null,
      'Pressing the button below sends the selected OpenRouter key over HTTPS. The server encrypts it with AES-GCM and stores it in a private Supabase table; the encryption key is held in Supabase Vault. When you submit a background task, its text conversation/context and current workspace snapshot are also uploaded to your Supabase project so the worker can continue after you close Classic. Review files first and remove private content. Disable background mode to delete the saved encrypted key.'
    ));
    sheet.appendChild(disclosure);

    var restrictions = el('ul', 'bg-restrictions');
    [
      'Only OpenRouter free models: openrouter/free or model IDs ending :free.',
      'No paid models and no automatic paid fallback.',
      'Free models have provider rate limits; long tasks may pause between worker cycles.',
      'Background tasks can create, read, edit and delete workspace files.',
      'Browser actions, MCP tools, local device access and attachments cannot run while the app is closed.'
    ].forEach(function (item) { restrictions.appendChild(el('li', null, item)); });
    sheet.appendChild(restrictions);

    var selected = currentModel();
    var choice = el('div', 'bg-model-choice');
    choice.appendChild(el('span', 'mono', 'CURRENT MODEL'));
    choice.appendChild(el('b', null, (C.PROVIDERS[selected.provider] || {}).label || selected.provider || 'None'));
    choice.appendChild(el('code', null, selected.model || 'No model selected'));
    var ready = eligibleModel() && !!C.keyFor(C.state.cfg);
    choice.appendChild(el('small', null, ready ? 'Free model and local key detected.' : 'Select a free OpenRouter model and save its key in Setup first.'));
    sheet.appendChild(choice);

    var save = el('button', 'btn wide bg-save-key', enabled ? 'Update encrypted background key' : 'Enable with this free model');
    save.type = 'button';
    save.disabled = !ready;
    save.onclick = async function () {
      if (busy) return;
      var model = currentModel();
      var key = C.keyFor(C.state.cfg);
      if (!eligibleModel() || !key) {
        toast('Choose a free OpenRouter model and connect its key in Setup first.');
        return;
      }
      busy = true;
      save.disabled = true;
      save.textContent = 'Encrypting and saving…';
      try {
        await api('enable', { provider: model.provider, model: model.model, key: key });
        enabled = true;
        credential = { provider: model.provider, model: model.model };
        setRouting(true);
        closeModal(modal);
        toast('Background mode enabled. Your key was saved encrypted.');
        await refresh();
      } catch (error) {
        toast(error.message || 'Could not enable background mode.');
        save.disabled = false;
        save.textContent = 'Try again';
      } finally {
        busy = false;
      }
    };
    sheet.appendChild(save);

    if (enabled) {
      var disable = el('button', 'btn ghost wide bg-disable', 'Disable and delete saved key');
      disable.type = 'button';
      disable.onclick = async function () {
        if (busy) return;
        busy = true;
        disable.disabled = true;
        disable.textContent = 'Deleting…';
        try {
          await api('disable');
          enabled = false;
          credential = null;
          setRouting(false);
          closeModal(modal);
          await refresh();
          toast('Saved background key deleted.');
        } catch (error) {
          toast(error.message || 'Could not disable background mode.');
          disable.disabled = false;
          disable.textContent = 'Try again';
        } finally {
          busy = false;
        }
      };
      sheet.appendChild(disable);
    }

    sheet.appendChild(el('p', 'bg-settings-foot',
      'Supabase Free: each Edge Function run is limited to 150 seconds. The worker saves a checkpoint and continues on later scheduled runs. Free projects may pause after prolonged inactivity.'
    ));
    modal.appendChild(sheet);
    modal.addEventListener('click', function (event) {
      if (event.target === modal) closeModal(modal);
    });
    document.body.appendChild(modal);
  }

  function bindBackgroundButton() {
    var button = $('#backgroundModeBtn');
    if (!button || button.dataset.bound === '1') return;
    button.dataset.bound = '1';
    button.addEventListener('click', function () {
      if (!enabled) {
        openSettings();
        return;
      }
      if (routing) setRouting(false);
      else if (credential && credential.provider === currentModel().provider && credential.model === currentModel().model && eligibleModel()) {
        setRouting(true);
      } else {
        openSettings();
      }
    });
    updateButton();
  }

  function renderPanel() {
    var panel = $('#backgroundJobsPanel');
    if (!panel) return;
    panel.textContent = '';
    var shown = latestJobs.filter(function (job) {
      return job.status === 'queued' || job.status === 'working' || job.status === 'failed';
    }).slice(0, 3);
    if (!shown.length) {
      panel.classList.add('hide');
      return;
    }
    panel.classList.remove('hide');

    var header = el('div', 'bg-panel-head');
    header.appendChild(el('span', 'mono', 'BACKGROUND QUEUE'));
    header.appendChild(el('span', 'bg-panel-count mono', shown.length + ' / 3'));
    panel.appendChild(header);

    shown.forEach(function (job) {
      var card = el('div', 'bg-job-card');
      var main = el('div', 'bg-job-main');
      var top = el('div', 'bg-job-top');
      top.appendChild(el('b', null, job.title || 'Classic task'));
      top.appendChild(el('span', 'bg-job-state ' + String(job.status || ''), String(job.status || 'queued').toUpperCase()));
      main.appendChild(top);
      main.appendChild(el('p', null, job.error || job.stage || 'Waiting for a worker…'));

      var track = el('div', 'bg-job-track');
      var fill = el('i');
      fill.style.width = Math.max(0, Math.min(100, Number(job.progress || 0))) + '%';
      track.appendChild(fill);
      main.appendChild(track);
      card.appendChild(main);

      if (job.status === 'queued' || job.status === 'working') {
        var cancel = el('button', 'bg-job-cancel', 'Cancel');
        cancel.type = 'button';
        cancel.onclick = async function () {
          cancel.disabled = true;
          try {
            await api('cancel', { id: job.id });
            await refresh();
          } catch (error) {
            toast(error.message || 'Could not cancel this task.');
            cancel.disabled = false;
          }
        };
        card.appendChild(cancel);
      }
      panel.appendChild(card);
    });
  }

  function addUserBubble(text) {
    var thread = $('#thread');
    if (!thread) return;
    var msg = el('div', 'msg user');
    var body = el('div', 'body');
    body.appendChild(el('div', 'bubble', text));
    msg.appendChild(body);
    thread.appendChild(msg);
    thread.scrollTop = thread.scrollHeight;
  }

  function addResultBubble(text) {
    var thread = $('#thread');
    if (!thread) return;
    var msg = el('div', 'msg ai');
    var avatar = el('div', 'avatar');
    var img = document.createElement('img');
    img.src = 'favicon.png';
    img.alt = '';
    avatar.appendChild(img);
    var body = el('div', 'body');
    var meta = el('div', 'meta');
    meta.appendChild(el('span', null, 'CLASSIC · BACKGROUND'));
    body.appendChild(meta);
    var markdown = el('div', 'md');
    if (C.md) markdown.appendChild(C.md(text));
    else markdown.textContent = text;
    body.appendChild(markdown);
    msg.appendChild(avatar);
    msg.appendChild(body);
    thread.appendChild(msg);
    thread.scrollTop = thread.scrollHeight;
  }

  async function restoreCompleted(jobSummary) {
    if (!jobSummary || processed.indexOf(jobSummary.id) >= 0) return;
    var detail = await api('get', { id: jobSummary.id });
    var job = detail.job;
    if (!job || job.status !== 'completed') return;

    var files = C.state.files || (C.state.files = {});
    Object.keys(job.workspace_changes || {}).forEach(function (path) {
      files[path] = job.workspace_changes[path];
    });
    (job.deleted_files || []).forEach(function (path) { delete files[path]; });

    if (job.result && !C.state.turns.some(function (turn) { return turn && turn.backgroundJobId === job.id; })) {
      C.state.turns.push({
        role: 'assistant',
        text: job.result,
        calls: [],
        ts: C.now ? C.now() : Date.now(),
        backgroundJobId: job.id
      });
      addResultBubble(job.result);
    }
    processed.push(job.id);
    processed = processed.slice(-60);
    C.save('background_processed', processed);
    C.persist();
    if (C.Shell && C.Shell.saveActive) C.Shell.saveActive();
    if (C.Notify && C.Notify.completed) {
      C.Notify.completed('Background work is finished', (job.title || 'Your Classic task') + ' is ready. Workspace and result restored.', 'background-' + job.id, { system: true });
    } else {
      toast('Background task completed. Workspace and result restored.');
    }
  }

  async function refresh() {
    if (!C.Auth || !C.Auth.current || !C.Auth.current()) return;
    try {
      var data = await api('status');
      enabled = !!data.enabled;
      credential = data.credential || null;
      if (!enabled && routing) {
        routing = false;
        C.save('background_routing', false);
      }
      latestJobs = Array.isArray(data.jobs) ? data.jobs : [];
      updateButton();
      renderPanel();
      if (C.Settings && C.Settings.refreshStatus) C.Settings.refreshStatus();
      for (var i = 0; i < latestJobs.length; i++) {
        if (latestJobs[i].status === 'completed') {
          try { await restoreCompleted(latestJobs[i]); }
          catch (error) { console.warn('Classic could not restore a background task:', error.message); }
        }
      }
    } catch (error) {
      console.warn('Classic background status unavailable:', error.message);
    }
  }

  async function createJob(text) {
    if (busy) return;
    if (!enabled) {
      openSettings();
      return;
    }
    if (!eligibleModel()) {
      setRouting(false);
      toast('Background mode accepts only OpenRouter free models. Switch models or use normal chat.');
      return;
    }
    if (credential && (credential.provider !== currentModel().provider || credential.model !== currentModel().model)) {
      setRouting(false);
      openSettings();
      toast('Your saved background model changed. Update the encrypted key for the selected free model.');
      return;
    }
    var attach = $('#attach');
    if (attach && !attach.classList.contains('hide')) {
      toast('Background mode supports text only. Turn BG off to send attachments.');
      return;
    }

    var s = C.state;
    var messages = (s.turns || []).filter(function (turn) {
      return turn && (turn.role === 'user' || turn.role === 'assistant') &&
        typeof turn.text === 'string' && turn.text.trim();
    }).slice(-19).map(function (turn) {
      return { role: turn.role, content: String(turn.text).slice(0, 12000) };
    });
    if (!messages.length || messages[messages.length - 1].role !== 'user') {
      messages.push({ role: 'user', content: text });
    }

    var context = C.Brain && C.Brain.sharedContext ? C.Brain.sharedContext({
      includeTurns: false,
      maxChars: 22000
    }) : '';
    var systemPrompt = [
      'You are Classic running in background mode. The user closed the app, so you only have the server-side workspace and text conversation supplied here.',
      'Build real, complete results. Use the workspace tools to inspect and edit files. Do not claim to run a browser, MCP connector, local tool, image generator, deployment or device action: those capabilities are unavailable in this worker.',
      'Use only list_files, read_file, write_file and delete_file. Save progress by doing focused file operations; each model turn is checkpointed automatically. Never write API keys, passwords, tokens or private credentials into files.',
      'The selected model is a free OpenRouter variant. Never ask for or attempt a paid model fallback.',
      '',
      'CLASSIC SHARED CONTEXT',
      context
    ].join('\n');

    busy = true;
    try {
      var payload = {
        provider: currentModel().provider,
        model: currentModel().model,
        title: text.slice(0, 90),
        system_prompt: systemPrompt,
        messages: messages,
        workspace: Object.assign({}, s.files || {})
      };
      var result = await api('create', payload);
      var composerInput = $('#in');
      if (composerInput && composerInput.value.trim() === text) {
        composerInput.value = '';
        composerInput.style.height = 'auto';
      }
      s.turns.push({
        role: 'user',
        text: text,
        display: text,
        ts: C.now ? C.now() : Date.now(),
        backgroundJobId: result.job && result.job.id
      });
      C.persist();
      if (C.Shell && C.Shell.saveActive) C.Shell.saveActive();
      addUserBubble(text);
      toast('Background task queued. You can close Classic.');
      await refresh();
    } catch (error) {
      toast(error.message || 'Could not queue the background task.');
    } finally {
      busy = false;
    }
  }

  function submitCapture(event) {
    if (!routing) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    var input = $('#in');
    var text = input && input.value.trim();
    if (busy) {
      toast('A background task is already being queued. Try again in a moment.');
      return;
    }
    var attach = $('#attach');
    if (attach && !attach.classList.contains('hide')) {
      toast('Background mode supports text only. Turn BG off to send attachments.');
      return;
    }
    if (!text) {
      toast('Background mode currently supports text requests only.');
      return;
    }
    createJob(text);
  }

  function bind() {
    bindBackgroundButton();

    var form = $('#composer');
    if (form) form.addEventListener('submit', submitCapture, true);

    refresh();
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(refresh, 18000);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) refresh();
    });
    updateButton();
  }

  C.Background = {
    refresh: refresh,
    openSettings: openSettings,
    enabled: function () { return enabled; },
    routing: function () { return routing; },
    jobs: function () { return latestJobs.slice(); },
    bindButton: bindBackgroundButton
  };

  function start() {
    if (C.Auth && C.Auth.ready && typeof C.Auth.ready.then === 'function') {
      C.Auth.ready.then(bind).catch(bind);
    } else {
      bind();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})(window.C);
